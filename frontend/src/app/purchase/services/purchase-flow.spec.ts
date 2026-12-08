import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PurchaseFlow, NEW_INTENT_KEY } from './purchase-flow';
import { SESSION_STORAGE } from './intent-storage';

import { acceptedReceipt, productCatalog, testIdentity } from '../../../../testing/purchase-data';
import { MemoryStorage } from '../../../../testing/memory-storage';

const KEY = testIdentity.key;
const SCOPE = testIdentity.scope;
const catalog = productCatalog();
const receipt = acceptedReceipt();

describe('購買流程的原意圖恢復', () => {
  let http: HttpTestingController;
  let flow: PurchaseFlow;
  let memory: Map<string, string>;
  let storage: MemoryStorage;
  let keyCount: number;

  beforeEach(() => {
    storage = new MemoryStorage();
    memory = storage.entries;
    keyCount = 0;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), PurchaseFlow,
        { provide: SESSION_STORAGE, useValue: () => storage },
        { provide: NEW_INTENT_KEY, useValue: () => { keyCount++; return KEY; } }],
    });
    http = TestBed.inject(HttpTestingController);
    flow = TestBed.inject(PurchaseFlow);
  });

  afterEach(() => http.verify());

  function load() {
    flow.initialize();
    http.expectOne('/api/products').flush(catalog);
  }

  function confirm() {
    flow.confirm([{ productId: 101, quantity: 2 }]);
    expect(flow.state().kind).toBe('confirming');
  }

  it('保存後才送出，雙擊只有一個 POST 並得到首次結果', () => {
    load();
    confirm();
    expect(keyCount).toBe(0);
    flow.submit();
    flow.submit();
    const request = http.expectOne('/api/purchase-submissions');
    expect(memory.size).toBe(1);
    expect(request.request.headers.get('Idempotency-Key')).toBe(KEY);
    expect(request.request.headers.get('Local-Development-Scope')).toBe(SCOPE);
    expect(request.request.body).toEqual({ items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80 }] });
    request.flush(receipt, { status: 201, statusText: 'Created' });
    expect(flow.state()).toMatchObject({ kind: 'receipt', receipt });
    expect(keyCount).toBe(1);
  });

  it('恢復資料首次寫入失敗時不送單、不丟掉確認內容', () => {
    load();
    confirm();
    storage.writesFail = true;
    flow.submit();
    http.expectNone('/api/purchase-submissions');
    expect(flow.state().kind).toBe('confirming');
    expect(flow.notice()).toContain('尚未送出');
  });

  it('後端可能已提交但回應遺失，reload不自動送、手動確認沿用原內容與key', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    expect(flow.state().kind).toBe('uncertain');

    const restored = TestBed.runInInjectionContext(() => new PurchaseFlow());
    restored.initialize();
    http.expectOne('/api/products').flush({ ...catalog,
      items: [{ productId: 101, name: '重試時已更名', unitPrice: 99, availableQuantity: 0 }] });
    http.expectNone('/api/purchase-submissions');
    restored.recover();
    const retry = http.expectOne('/api/purchase-submissions');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(KEY);
    expect(retry.request.body.items[0].agreedUnitPrice).toBe(80);
    retry.flush(receipt);
    expect(restored.state()).toMatchObject({ kind: 'receipt', receipt });
    expect(keyCount).toBe(1);
  });

  it.each([500, 503])('HTTP %s 保留原意圖且不自動重試', status => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush({ code: 'PURCHASING_FAILED', message: 'retry', errors: null },
      { status, statusText: 'Unavailable' });
    expect(flow.state()).toMatchObject({ kind: 'uncertain', intent: { key: KEY } });
    http.expectNone('/api/purchase-submissions');
  });

  it('成功狀態卻缺必要結果也屬不明，不能回編輯另買', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush({ id: receipt.id });
    flow.startAnother();
    expect(flow.state().kind).toBe('uncertain');
    expect(keyCount).toBe(1);
  });

  it('已知結果保存失敗仍顯示receipt，不將成功說成失敗', () => {
    load();
    confirm();
    flow.submit();
    storage.writesFail = true;
    http.expectOne('/api/purchase-submissions').flush(receipt);
    expect(flow.state()).toMatchObject({ kind: 'receipt', receipt });
    expect(flow.notice()).toContain('已收到首次結果');
  });

  it('全部排除也是已保存結果，不是系統失敗', () => {
    load();
    confirm();
    flow.submit();
    const excluded = { ...receipt, items: [{ ...receipt.items[0], acceptedQuantity: 0,
      reason: 'INSUFFICIENT_STOCK', acceptedName: null, acceptedUnitPrice: null }] };
    http.expectOne('/api/purchase-submissions').flush(excluded);
    expect(flow.state()).toMatchObject({ kind: 'receipt', receipt: excluded });
  });

  it('首次明確400可修正，若先有不明結果則後續400不能證明原要求未成立', () => {
    load();
    confirm();
    flow.submit();
    const problem = { code: 'INVALID_REQUEST', message: 'Check fields', errors: null };
    http.expectOne('/api/purchase-submissions').flush(problem, { status: 400, statusText: 'Bad Request' });
    expect(flow.state().kind).toBe('rejected');
    flow.startAnother();
    http.expectOne('/api/products').flush(catalog);
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    flow.recover();
    http.expectOne('/api/purchase-submissions').flush(problem, { status: 400, statusText: 'Bad Request' });
    expect(flow.state().kind).toBe('uncertain');
  });

  it('環境重啟後停止舊意圖，不更新scope再送，也不自動另買', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    const restored = TestBed.runInInjectionContext(() => new PurchaseFlow());
    restored.initialize();
    http.expectOne('/api/products').flush({ ...catalog,
      context: { ...catalog.context, scopeToken: testIdentity.rotatedScope } });
    restored.recover();
    restored.startAnother();
    expect(restored.state()).toMatchObject({ kind: 'stopped', intent: { key: KEY, context: { scopeToken: SCOPE } } });
    http.expectNone('/api/purchase-submissions');
  });

  it('只有scope確實改變並由使用者明確開始新測試，才清除舊分頁意圖；不發送任何要求', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    const original = memory.get('pxgo.purchase-intent.v1');
    const restored = TestBed.runInInjectionContext(() => new PurchaseFlow());
    restored.initialize();
    http.expectOne('/api/products').flush({ ...catalog,
      context: { ...catalog.context, scopeToken: testIdentity.rotatedScope } });
    expect(restored.previousRun()).toBe(true);
    expect(memory.get('pxgo.purchase-intent.v1')).toBeTruthy();
    expect(original).toContain(KEY);
    restored.startNewTest();
    expect(restored.state().kind).toBe('editing');
    expect(memory.size).toBe(0);
    expect(keyCount).toBe(1);
    http.expectNone('/api/purchase-submissions');
    http.expectNone('/api/products');
  });

  it('新環境讀取成功前不能清除舊意圖，清除失敗也不開始新測試', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    const restored = TestBed.runInInjectionContext(() => new PurchaseFlow());
    restored.initialize();
    const products = http.expectOne('/api/products');
    const original = memory.get('pxgo.purchase-intent.v1');
    restored.startNewTest();
    expect(restored.state().kind).toBe('uncertain');
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    products.flush({ ...catalog,
      context: { ...catalog.context, scopeToken: testIdentity.rotatedScope } });
    storage.clearsFail = true;
    restored.startNewTest();
    expect(restored.state()).toMatchObject({ kind: 'stopped', intent: { key: KEY } });
    expect(memory.size).toBe(1);
    http.expectNone('/api/purchase-submissions');
  });

  it('同scope的409不可利用開始新測試丟掉衝突紀錄', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush({ code: 'SUBMISSION_CONTENT_CONFLICT', message: 'conflict', errors: null },
      { status: 409, statusText: 'Conflict' });
    flow.startNewTest();
    expect(flow.previousRun()).toBe(false);
    expect(flow.state().kind).toBe('stopped');
    expect(memory.size).toBe(1);
    http.expectNone('/api/purchase-submissions');
  });

  it('還原已知receipt時標示上一輪，不將舊結果當本輪且不自動查詢或送單', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush(receipt);
    const restored = TestBed.runInInjectionContext(() => new PurchaseFlow());
    restored.initialize();
    http.expectOne('/api/products').flush({ ...catalog,
      context: { ...catalog.context, scopeToken: testIdentity.rotatedScope } });
    expect(restored.previousRun()).toBe(true);
    expect(restored.state()).toMatchObject({ kind: 'receipt', receipt, intent: { key: KEY } });
    restored.startAnother();
    expect(restored.state().kind).toBe('receipt');
    restored.startNewTest();
    expect(restored.state().kind).toBe('editing');
    http.expectNone('/api/purchase-submissions');
    http.expectNone(`/api/purchase-submissions/${receipt.id}`);
  });

  it('還原已知結果但當前環境尚未確認或讀取失敗時，不可先另買清掉舊紀錄', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush(receipt);
    const original = memory.get('pxgo.purchase-intent.v1');
    const restored = TestBed.runInInjectionContext(() => new PurchaseFlow());
    restored.initialize();
    const products = http.expectOne('/api/products');
    restored.startAnother();
    expect(restored.state().kind).toBe('receipt');
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    products.error(new ProgressEvent('error'));
    restored.startAnother();
    expect(restored.state().kind).toBe('receipt');
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    http.expectNone('/api/purchase-submissions');
    http.expectNone('/api/products');
  });

  it.each(['receipt', 'rejected'] as const)('另買前先核對新讀取的環境，不能憑舊清單清除%s紀錄', outcome => {
    load();
    confirm();
    flow.submit();
    const request = http.expectOne('/api/purchase-submissions');
    if (outcome === 'receipt') {
      request.flush(receipt);
    } else {
      request.flush({ code: 'BUYER_INELIGIBLE', message: 'Unavailable buyer', errors: null },
        { status: 403, statusText: 'Forbidden' });
    }
    const original = memory.get('pxgo.purchase-intent.v1');
    flow.startAnother();
    const refreshed = http.expectOne('/api/products');
    expect(flow.state().kind).toBe(outcome);
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    refreshed.flush({ ...catalog,
      context: { ...catalog.context, scopeToken: testIdentity.rotatedScope } });
    expect(flow.previousRun()).toBe(true);
    expect(flow.state().kind).toBe(outcome);
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    expect(keyCount).toBe(1);
    flow.startAnother();
    http.expectNone('/api/products');
    flow.startNewTest();
    expect(flow.state().kind).toBe('editing');
    expect(memory.size).toBe(0);
    http.expectNone('/api/purchase-submissions');
  });

  it('另買核對等待時忽略重按，讀取或清除失敗都保留已知結果', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush(receipt);
    const original = memory.get('pxgo.purchase-intent.v1');
    flow.startAnother();
    flow.startAnother();
    http.expectOne('/api/products').error(new ProgressEvent('error'));
    expect(flow.state().kind).toBe('receipt');
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    flow.loadProducts();
    http.expectOne('/api/products').flush(catalog);
    storage.clearsFail = true;
    flow.startAnother();
    http.expectOne('/api/products').flush(catalog);
    expect(flow.state().kind).toBe('receipt');
    expect(memory.get('pxgo.purchase-intent.v1')).toBe(original);
    expect(keyCount).toBe(1);
    http.expectNone('/api/purchase-submissions');
  });

  it('缺貨或超過讀取可用量不能建立新意圖，但不改變送單契約', () => {
    load();
    expect(flow.confirm([{ productId: 101, quantity: 999999 }])).toBe(false);
    flow.loadProducts();
    http.expectOne('/api/products').flush({ ...catalog, items: [{ ...catalog.items[0], availableQuantity: 0 }] });
    expect(flow.confirm([{ productId: 101, quantity: 1 }])).toBe(false);
    expect(flow.state().kind).toBe('editing');
    expect(keyCount).toBe(0);
    http.expectNone('/api/purchase-submissions');
  });

  it('scope檢查與POST間環境更換仍由409停止，而不是換key', () => {
    load();
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush({ code: 'LOCAL_DEVELOPMENT_CONTEXT_CHANGED', message: 'changed', errors: null },
      { status: 409, statusText: 'Conflict' });
    expect(flow.state()).toMatchObject({ kind: 'stopped', intent: { key: KEY } });
    flow.recover();
    http.expectNone('/api/purchase-submissions');
  });

  it('保存的內容損毀時不清除紀錄後另買', () => {
    memory.set('pxgo.purchase-intent.v1', '{broken');
    load();
    flow.confirm([{ productId: 101, quantity: 2 }]);
    flow.submit();
    expect(flow.state()).toMatchObject({ kind: 'stopped', intent: null });
    expect(memory.get('pxgo.purchase-intent.v1')).toBe('{broken');
    http.expectNone('/api/purchase-submissions');
  });

  it('另買可用狀態與命令一致，fresh GET完成前仍保留原結果', () => {
    load();
    expect(flow.canStartAnother()).toBe(false);
    confirm();
    flow.submit();
    http.expectOne('/api/purchase-submissions').flush(receipt);
    expect(flow.canStartAnother()).toBe(true);
    flow.startAnother();
    expect(flow.canStartAnother()).toBe(false);
    http.expectOne('/api/products').flush(catalog);
    expect(flow.state().kind).toBe('editing');
    expect(flow.canStartAnother()).toBe(false);
    http.expectNone('/api/purchase-submissions');
  });

  it.each([1, 100, 101])('選取%s種商品時在確認邊界驗證上限且不產生意圖', count => {
    flow.initialize();
    const items = Array.from({ length: count }, (_, index) => ({
      productId: index + 1, name: `商品${index + 1}`, unitPrice: 80, availableQuantity: 20,
    }));
    http.expectOne('/api/products').flush({ ...catalog, items });
    expect(flow.confirm(items.map(item => ({ productId: item.productId, quantity: 1 })))).toBe(count <= 100);
    expect(keyCount).toBe(0);
    http.expectNone('/api/purchase-submissions');
  });

  it('不接受空白、重複商品、小數或超過int32範圍的要求', () => {
    load();
    for (const selection of [[], [{ productId: 101, quantity: 0 }], [{ productId: 101, quantity: 1.5 }],
      [{ productId: 101, quantity: 2_147_483_648 }], [{ productId: 101, quantity: 1 }, { productId: 101, quantity: 1 }]]) {
      expect(flow.confirm(selection)).toBe(false);
    }
    expect(flow.state().kind).toBe('editing');
    expect(keyCount).toBe(0);
  });
});
