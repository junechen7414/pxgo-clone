import { computed, DestroyRef, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IntentStorage } from './intent-storage';
import { ApiResult, PurchaseApi } from './purchase-api';
import { ApiError, ConfirmedPurchase, isPositiveInteger, MAX_REQUEST_ITEMS, ProductList,
  PurchaseIntent, PurchaseReceipt } from '../models/purchase-types';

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

type FailedPurchase = Extract<ApiResult<PurchaseReceipt>, { kind: 'error' }>;
const notice = {
  unreadableStorage: '本分頁恢復資料無法辨識，已停止送單；不會清除後自動另買。',
  unavailableStorage: '無法讀取本分頁恢復資料，已停止送單；請先確認瀏覽器儲存設定。',
  restoredEnvironmentChanged: '後端已重新啟動或切換，這是上一輪意圖；不會自動送進新環境。',
  invalidSelection: `請選擇1至${MAX_REQUEST_ITEMS}種不同商品，件數須為正整數且不超過讀取時的可用量。`,
  keyUnavailable: '無法產生意圖識別，尚未送出。',
  pendingNotSaved: '無法保存恢復資料，尚未送出；請先確認瀏覽器儲存設定。',
  recoveryEnvironmentUnknown: '請先重新載入商品，確認目前開發環境；原意圖尚未重送。',
  recoveryEnvironmentChanged: '目前不是原開發環境，已停止重送；請人工核對原環境。',
  buyerChanged: '請確認固定買方仍相同；保留本分頁已知結果，不向其他買方查詢。',
  receiptRefreshFailed: '目前無法從後端確認，仍顯示本分頁已保存的首次結果；不代表原要求未成立。',
  newTestNotCleared: '無法清除本分頁的上一輪恢復紀錄，尚未開始新測試。',
  newTestStarted: '已開始本輪測試；未取消舊要求或釋放保留，尚未送出新的購買。',
  checkingAnotherPurchase: '正在核對目前開發環境，舊意圖仍保留。',
  anotherEnvironmentUnknown: '無法確認目前開發環境，保留原結果與恢復紀錄；請重新整理後再試。',
  anotherEnvironmentChanged: '後端已重新啟動或切換，這是上一輪意圖；請明確開始新一輪測試。',
  anotherNotCleared: '無法清理本分頁舊紀錄，尚未開始另一購買意圖。',
  contextConflict: '開發環境已重啟或切換，已停止重送；不會改用新 token 或新 key。',
  contentConflict: '原意圖發生衝突，已停止送單；不會自動換 key 再買一次。',
  rejectionNotSaved: '本次明確拒絕結果未能保存；重新整理後仍可能需要確認原意圖。',
  uncertain: '尚未取得可確認的結果，不能認定送單失敗。請保留本分頁，以原意圖確認。',
  receiptNotSaved: '已收到首次結果，但無法保存至本分頁；請記下紀錄 ID，勿當成送單失敗重買。',
} as const;

/**
 * 一個頁面實例的購買流程；由頁面提供，不是全域 store。
 * 明確 submit/recover 才POST：先凍結並保存，再訂閱一次。
 * 技術失敗、取消等待或reload不代表交易未提交，也不會改key／原內容。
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
  private readonly currentNotice = signal<string | null>(null);
  readonly notice = this.currentNotice.asReadonly();

  /** 只判斷scope不同，不推論新DB為空，也不自動清除或重送舊意圖。 */
  readonly previousRun = computed(() => {
    const state = this.state();
    const catalog = this.catalog();
    return state.kind !== 'sending' && 'intent' in state && state.intent !== null
      && catalog !== null && this.productsStatus() === 'ready' && !this.sameContext(state.intent, catalog);
  });
  /** 畫面與命令共用的另買入口；真正清除前仍須fresh GET核對scope。 */
  readonly canStartAnother = computed(() => {
    const state = this.state();
    return (state.kind === 'receipt' || state.kind === 'rejected')
      && this.productsStatus() === 'ready' && !this.previousRun();
  });

  /** 還原本分頁並唯讀載入商品；絕不自動POST。 */
  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    const saved = this.storage.read();
    if (saved.kind === 'blocked' || saved.kind === 'unavailable') {
      this.current.set({ kind: 'stopped', intent: null });
      this.currentNotice.set(saved.kind === 'blocked' ? notice.unreadableStorage : notice.unavailableStorage);
    } else if (saved.kind === 'saved') {
      const { intent, outcome } = saved.value;
      if (outcome.kind === 'receipt' || outcome.kind === 'rejected') this.current.set({ ...outcome, intent });
      else this.current.set({ kind: outcome.kind === 'pending' ? 'uncertain' : 'stopped', intent });
    }
    this.loadProducts();
  }

  /** 唯讀刷新，不修改已確認的同意價或原意圖。 */
  loadProducts(): void {
    if (this.state().kind === 'sending') return;
    this.catalogPhase.set('loading');
    this.api.products().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (result.kind === 'error') { this.catalogPhase.set('error'); return; }
      this.applyCatalog(result.value);
      const state = this.state();
      if (state.kind === 'uncertain' && !this.sameContext(state.intent, result.value)) {
        this.stop(state.intent, notice.restoredEnvironmentChanged);
      }
    });
  }

  /**
   * 建立確認快照，不分配key／不POST；新要求才驗目前可用量，原意圖重播不經此方法。
   * @param selection 不重複的商品與正整數件數，不接受自行提供價格。
   * @returns false 表示尚未完成確認，仍未送出要求。
   */
  confirm(selection: readonly { productId: number; quantity: number }[]): boolean {
    const catalog = this.catalog();
    if (this.state().kind !== 'editing' || !catalog || this.productsStatus() !== 'ready') return false;
    const unique = new Set(selection.map(item => item.productId));
    if (selection.length < 1 || selection.length > MAX_REQUEST_ITEMS || unique.size !== selection.length
        || selection.some(item => !isPositiveInteger(item.quantity)
          || !catalog.items.some(product => product.productId === item.productId
            && item.quantity <= product.availableQuantity))) {
      this.currentNotice.set(notice.invalidSelection);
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
      request: Object.freeze({ items: Object.freeze(items) }), names: Object.freeze(names),
    });
    this.currentNotice.set(null);
    this.current.set({ kind: 'confirming', purchase });
    return true;
  }

  backToEdit(): void {
    if (this.state().kind !== 'confirming') return;
    this.current.set({ kind: 'editing' });
    this.currentNotice.set(null);
  }

  /** 首次最終確認；儲存失敗零POST，雙擊不建立另一key。 */
  submit(): void {
    const state = this.state();
    if (state.kind !== 'confirming') return;
    let intent: PurchaseIntent;
    try { intent = Object.freeze({ ...state.purchase, key: this.newKey() }); }
    catch { this.currentNotice.set(notice.keyUnavailable); return; }
    if (!this.storage.save(intent, { kind: 'pending' })) {
      this.currentNotice.set(notice.pendingNotSaved); return;
    }
    this.send(intent, false);
  }

  /** 不重抓同意價、不換key；只在明確按鈕觸發時原樣確認不明結果。 */
  recover(): void {
    const state = this.state();
    if (state.kind !== 'uncertain') return;
    const catalog = this.catalog();
    if (!catalog || this.productsStatus() !== 'ready') {
      this.currentNotice.set(notice.recoveryEnvironmentUnknown); return;
    }
    if (!this.sameContext(state.intent, catalog)) {
      this.stop(state.intent, notice.recoveryEnvironmentChanged); return;
    }
    this.send(state.intent, true);
  }

  /** 唯讀查已知receipt；失敗不覆蓋已保存的首次結果。 */
  refreshReceipt(): void {
    const state = this.state();
    if (state.kind !== 'receipt') return;
    if (this.catalog()?.context.buyerId !== state.intent.context.buyerId) {
      this.currentNotice.set(notice.buyerChanged); return;
    }
    this.api.receipt(state.intent, state.receipt.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (this.state() !== state) return;
      if (result.kind === 'error') { this.currentNotice.set(notice.receiptRefreshFailed); return; }
      this.current.set({ ...state, receipt: result.value });
      this.saveReceipt(state.intent, result.value);
    });
  }

  /**
   * 明確放棄本分頁上一輪恢復材料，不產key／不POST，也不取消舊要求或釋放保留。
   * 只有讀到不同scope且有完整原意圖時可用；清除失敗仍保留。
   */
  startNewTest(): void {
    if (!this.previousRun()) return;
    if (!this.storage.clear()) { this.currentNotice.set(notice.newTestNotCleared); return; }
    this.current.set({ kind: 'editing' });
    this.currentNotice.set(notice.newTestStarted);
  }

  /** 結果已知且刻意另買：先fresh GET核scope，等待／失敗／scope改變都不丟原意圖。 */
  startAnother(): void {
    const state = this.state();
    if (!this.canStartAnother() || (state.kind !== 'receipt' && state.kind !== 'rejected')) return;
    this.catalogPhase.set('loading');
    this.currentNotice.set(notice.checkingAnotherPurchase);
    this.api.products().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      const current = this.state();
      if ((current.kind !== 'receipt' && current.kind !== 'rejected') || current.intent !== state.intent) return;
      if (result.kind === 'error') {
        this.catalogPhase.set('error'); this.currentNotice.set(notice.anotherEnvironmentUnknown); return;
      }
      this.applyCatalog(result.value);
      if (!this.sameContext(state.intent, result.value)) {
        this.currentNotice.set(notice.anotherEnvironmentChanged); return;
      }
      if (!this.storage.clear()) { this.currentNotice.set(notice.anotherNotCleared); return; }
      this.current.set({ kind: 'editing' });
      this.currentNotice.set(null);
    });
  }

  private applyCatalog(catalog: ProductList): void {
    this.currentCatalog.set(catalog);
    this.catalogPhase.set('ready');
  }

  private send(intent: PurchaseIntent, wasUncertain: boolean): void {
    this.currentNotice.set(null);
    this.current.set({ kind: 'sending', intent });
    this.api.submit(intent).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result =>
      this.receive(intent, result, wasUncertain));
  }

  private receive(intent: PurchaseIntent, result: ApiResult<PurchaseReceipt>, wasUncertain: boolean): void {
    if (result.kind === 'ok') {
      this.current.set({ kind: 'receipt', intent, receipt: result.value });
      this.saveReceipt(intent, result.value); return;
    }
    if (result.status === 409) {
      this.stop(intent, result.problem?.code === 'LOCAL_DEVELOPMENT_CONTEXT_CHANGED'
        ? notice.contextConflict : notice.contentConflict); return;
    }
    if (this.isDefiniteRejection(result, wasUncertain) && result.problem) {
      this.current.set({ kind: 'rejected', intent, problem: result.problem });
      if (!this.storage.save(intent, { kind: 'rejected', problem: result.problem })) {
        this.currentNotice.set(notice.rejectionNotSaved);
      }
      return;
    }
    this.current.set({ kind: 'uncertain', intent });
    this.currentNotice.set(notice.uncertain);
  }

  private isDefiniteRejection(result: FailedPurchase, wasUncertain: boolean): boolean {
    return !wasUncertain && result.problem !== null
      && ((result.status === 400 && result.problem.code === 'INVALID_REQUEST')
        || (result.status === 403 && result.problem.code === 'BUYER_INELIGIBLE'));
  }

  private stop(intent: PurchaseIntent, message: string): void {
    this.current.set({ kind: 'stopped', intent });
    this.currentNotice.set(message);
    this.storage.save(intent, { kind: 'stopped' });
  }

  private saveReceipt(intent: PurchaseIntent, receipt: PurchaseReceipt): void {
    this.currentNotice.set(this.storage.save(intent, { kind: 'receipt', receipt }) ? null : notice.receiptNotSaved);
  }

  private sameContext(intent: PurchaseIntent, catalog: ProductList): boolean {
    return intent.context.buyerId === catalog.context.buyerId
      && intent.context.scopeToken.toLowerCase() === catalog.context.scopeToken.toLowerCase();
  }
}
