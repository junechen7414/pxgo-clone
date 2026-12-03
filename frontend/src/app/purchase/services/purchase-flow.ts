import { computed, DestroyRef, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IntentStorage } from './intent-storage';
import { ApiResult, PurchaseApi } from './purchase-api';
import { ApiError, ConfirmedPurchase, isPositiveInteger, ProductList, PurchaseIntent,
  PurchaseReceipt } from '../models/purchase-types';

export const NEW_INTENT_KEY = new InjectionToken<() => string>('new purchase intent key', {
  providedIn: 'root', factory: () => () => crypto.randomUUID(),
});

export type PurchaseState =
  | { readonly kind: 'editing' }
  | { readonly kind: 'confirming'; readonly purchase: ConfirmedPurchase }
  | { readonly kind: 'sending'; readonly intent: PurchaseIntent }
  | { readonly kind: 'uncertain'; readonly intent: PurchaseIntent }
  | { readonly kind: 'stopped'; readonly intent: PurchaseIntent | null }
  | { readonly kind: 'rejected'; readonly intent: PurchaseIntent; readonly problem: ApiError }
  | { readonly kind: 'receipt'; readonly intent: PurchaseIntent; readonly receipt: PurchaseReceipt };

/**
 * 一個頁面實例的購買流程；由頁面提供，不是全域 store。
 * 使用者明確 submit/recover 才發 POST：先凍結並保存，再訂閱一次。
 * 技術失敗、取消請求或重新整理都不證明交易未提交，也不會改 key／原內容。
 */
@Injectable()
export class PurchaseFlow {
  private readonly api = inject(PurchaseApi);
  private readonly storage = inject(IntentStorage);
  private readonly newKey = inject(NEW_INTENT_KEY);
  private readonly destroyRef = inject(DestroyRef);
  private initialized = false;
  private readonly current = signal<PurchaseState>({ kind: 'editing' });
  readonly state = this.current.asReadonly();
  private readonly currentCatalog = signal<ProductList | null>(null);
  readonly catalog = this.currentCatalog.asReadonly();
  private readonly catalogPhase = signal<'loading' | 'ready' | 'error'>('loading');
  readonly productsStatus = this.catalogPhase.asReadonly();
  readonly notice = signal<string | null>(null);
  /** 只判斷啟動scope不同，不推論新DB必為空，也不自動清除或重送舊意圖。 */
  readonly previousRun = computed(() => {
    const state = this.state();
    const catalog = this.catalog();
    return state.kind !== 'sending' && 'intent' in state && state.intent !== null
      && catalog !== null && this.productsStatus() === 'ready' && !this.sameContext(state.intent, catalog);
  });

  /** 還原本分頁畫面並唯讀載入商品；絕不自動送出未確認的意圖。 */
  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    const saved = this.storage.read();
    if (saved.kind === 'blocked' || saved.kind === 'unavailable') {
      this.current.set({ kind: 'stopped', intent: null });
      this.notice.set(saved.kind === 'blocked'
        ? '本分頁恢復資料無法辨識，已停止送單；不會清除後自動另買。'
        : '無法讀取本分頁恢復資料，已停止送單；請先確認瀏覽器儲存設定。');
    } else if (saved.kind === 'saved') {
      const { intent, outcome } = saved.value;
      if (outcome.kind === 'receipt' || outcome.kind === 'rejected') {
        this.current.set({ ...outcome, intent });
      } else {
        this.current.set({ kind: outcome.kind === 'pending' ? 'uncertain' : 'stopped', intent });
      }
    }
    this.loadProducts();
  }

  /** 唯讀刷新，不修改已確認的同意價或原意圖。 */
  loadProducts(): void {
    if (this.state().kind === 'sending') return;
    this.catalogPhase.set('loading');
    this.api.products().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (result.kind === 'error') {
        this.catalogPhase.set('error');
        return;
      }
      this.currentCatalog.set(result.value);
      this.catalogPhase.set('ready');
      const state = this.state();
      if (state.kind === 'uncertain' && !this.sameContext(state.intent, result.value)) {
        this.stop(state.intent, '後端已重新啟動或切換，這是上一輪意圖；不會自動送進新環境。');
      }
    });
  }

  /**
   * 從目前商品形成確認快照，不分配 UUID。
   * 只對新要求套用讀取時的可用量上限；重播既有意圖不經此方法或重新驗量。
   * @param selection 不重複的商品與正整數件數，不能超過目前清單可用量；不接受自行提供價格。
   * @returns false 表示仍在編輯，尚未送出任何要求。
   */
  confirm(selection: readonly { productId: number; quantity: number }[]): boolean {
    const catalog = this.catalog();
    if (this.state().kind !== 'editing' || !catalog || this.productsStatus() !== 'ready') return false;
    const unique = new Set(selection.map(item => item.productId));
    if (selection.length < 1 || selection.length > 100 || unique.size !== selection.length
        || selection.some(item => !isPositiveInteger(item.quantity)
          || !catalog.items.some(product => product.productId === item.productId
            && item.quantity <= product.availableQuantity))) {
      this.notice.set('請選擇1至100種不同商品，件數須為正整數且不超過讀取時的可用量。');
      return false;
    }
    const names: Record<number, string> = {};
    const items = selection.map(item => {
      const product = catalog.items.find(product => product.productId === item.productId)!;
      names[item.productId] = product.name;
      return Object.freeze({ ...item, agreedUnitPrice: product.unitPrice });
    });
    const purchase: ConfirmedPurchase = Object.freeze({
      context: Object.freeze({ ...catalog.context }),
      request: Object.freeze({ items: Object.freeze(items) }),
      names: Object.freeze(names),
    });
    this.notice.set(null);
    this.current.set({ kind: 'confirming', purchase });
    return true;
  }

  backToEdit(): void {
    if (this.state().kind !== 'confirming') return;
    this.current.set({ kind: 'editing' });
    this.notice.set(null);
  }

  /** 首次最終確認；儲存失敗零 POST，雙擊不會建立另一個 key。 */
  submit(): void {
    const state = this.state();
    if (state.kind !== 'confirming') return;
    let intent: PurchaseIntent;
    try {
      intent = Object.freeze({ ...state.purchase, key: this.newKey() });
    } catch {
      this.notice.set('無法產生意圖識別，尚未送出。');
      return;
    }
    if (!this.storage.save(intent, { kind: 'pending' })) {
      this.notice.set('無法保存恢復資料，尚未送出；請先確認瀏覽器儲存設定。');
      return;
    }
    this.send(intent, false);
  }

  /** 不重抓同意價、不換 key；只在使用者按鈕觸發時原樣確認不明結果。 */
  recover(): void {
    const state = this.state();
    if (state.kind !== 'uncertain') return;
    const catalog = this.catalog();
    if (!catalog || this.productsStatus() !== 'ready') {
      this.notice.set('請先重新載入商品，確認目前開發環境；原意圖尚未重送。');
      return;
    }
    if (!this.sameContext(state.intent, catalog)) {
      this.stop(state.intent, '目前不是原開發環境，已停止重送；請人工核對原環境。');
      return;
    }
    this.send(state.intent, true);
  }

  /** 唯讀查已知 receipt；失敗不覆蓋已保存的首次結果。 */
  refreshReceipt(): void {
    const state = this.state();
    if (state.kind !== 'receipt') return;
    if (!this.catalog() || this.catalog()!.context.buyerId !== state.intent.context.buyerId) {
      this.notice.set('請確認固定買方仍相同；保留本分頁已知結果，不向其他買方查詢。');
      return;
    }
    this.api.receipt(state.intent, state.receipt.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (this.state() !== state) return;
      if (result.kind === 'error') {
        this.notice.set('目前無法從後端確認，仍顯示本分頁已保存的首次結果；不代表原要求未成立。');
        return;
      }
      this.current.set({ ...state, receipt: result.value });
      this.saveReceipt(state.intent, result.value);
    });
  }

  /**
   * 使用者明確放棄本分頁的上一輪恢復資料，開始目前啟動的測試，不發任何POST／不產key。
   * 只有成功讀到不同scope且有完整原意圖時可用；同scope衝突、損毀資料與清除失敗維持停止。
   * 不會取消舊要求或釋放保留；即使scope不同，明示沿用同DB仍可能有原購買紀錄。
   */
  startNewTest(): void {
    if (!this.previousRun()) return;
    if (!this.storage.clear()) {
      this.notice.set('無法清除本分頁的上一輪恢復紀錄，尚未開始新測試。');
      return;
    }
    this.current.set({ kind: 'editing' });
    this.notice.set('已開始本輪測試；未取消舊要求或釋放保留，尚未送出新的購買。');
  }

  /**
   * 結果已知且使用者刻意另買時，先重新讀取並核對開發環境，再清除舊紀錄。
   * 等待、讀取失敗、scope 改變或清除失敗都保留原意圖；不允許跳過不明結果。
   */
  startAnother(): void {
    const state = this.state();
    if ((state.kind !== 'receipt' && state.kind !== 'rejected')
        || this.productsStatus() !== 'ready' || this.previousRun()) return;
    this.catalogPhase.set('loading');
    this.notice.set('正在核對目前開發環境，舊意圖仍保留。');
    this.api.products().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      const current = this.state();
      if ((current.kind !== 'receipt' && current.kind !== 'rejected') || current.intent !== state.intent) return;
      if (result.kind === 'error') {
        this.catalogPhase.set('error');
        this.notice.set('無法確認目前開發環境，保留原結果與恢復紀錄；請重新整理後再試。');
        return;
      }
      this.currentCatalog.set(result.value);
      this.catalogPhase.set('ready');
      if (!this.sameContext(state.intent, result.value)) {
        this.notice.set('後端已重新啟動或切換，這是上一輪意圖；請明確開始新一輪測試。');
        return;
      }
      if (!this.storage.clear()) {
        this.notice.set('無法清理本分頁舊紀錄，尚未開始另一購買意圖。');
        return;
      }
      this.current.set({ kind: 'editing' });
      this.notice.set(null);
    });
  }

  private send(intent: PurchaseIntent, wasUncertain: boolean): void {
    this.notice.set(null);
    this.current.set({ kind: 'sending', intent });
    this.api.submit(intent).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result =>
      this.receive(intent, result, wasUncertain));
  }

  private receive(intent: PurchaseIntent, result: ApiResult<PurchaseReceipt>, wasUncertain: boolean): void {
    if (result.kind === 'ok') {
      this.current.set({ kind: 'receipt', intent, receipt: result.value });
      this.saveReceipt(intent, result.value);
      return;
    }
    if (result.status === 409) {
      this.stop(intent, result.problem?.code === 'LOCAL_DEVELOPMENT_CONTEXT_CHANGED'
        ? '開發環境已重啟或切換，已停止重送；不會改用新 token 或新 key。'
        : '原意圖發生衝突，已停止送單；不會自動換 key 再買一次。');
      return;
    }
    const definiteRejection = !wasUncertain && result.problem
      && ((result.status === 400 && result.problem.code === 'INVALID_REQUEST')
        || (result.status === 403 && result.problem.code === 'BUYER_INELIGIBLE'));
    if (definiteRejection && result.problem) {
      this.current.set({ kind: 'rejected', intent, problem: result.problem });
      if (!this.storage.save(intent, { kind: 'rejected', problem: result.problem })) {
        this.notice.set('本次明確拒絕結果未能保存；重新整理後仍可能需要確認原意圖。');
      }
      return;
    }
    this.current.set({ kind: 'uncertain', intent });
    this.notice.set('尚未取得可確認的結果，不能認定送單失敗。請保留本分頁，以原意圖確認。');
  }

  private stop(intent: PurchaseIntent, message: string): void {
    this.current.set({ kind: 'stopped', intent });
    this.notice.set(message);
    this.storage.save(intent, { kind: 'stopped' });
  }

  private saveReceipt(intent: PurchaseIntent, receipt: PurchaseReceipt): void {
    this.notice.set(this.storage.save(intent, { kind: 'receipt', receipt })
      ? null : '已收到首次結果，但無法保存至本分頁；請記下紀錄 ID，勿當成送單失敗重買。');
  }

  private sameContext(intent: PurchaseIntent, catalog: ProductList): boolean {
    return intent.context.buyerId === catalog.context.buyerId
      && intent.context.scopeToken.toLowerCase() === catalog.context.scopeToken.toLowerCase();
  }
}
