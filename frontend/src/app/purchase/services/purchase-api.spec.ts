import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PurchaseApi } from './purchase-api';
import { PurchaseIntent } from '../models/purchase-types';

const intent: PurchaseIntent = {
  key: '413123e6-0f2c-4ebe-9cd7-fca07bea43bb',
  context: { buyerId: 1, scopeToken: '887151c4-6a92-423b-9972-c5044d0bb017' },
  request: { items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80 }] },
  names: { 101: '測試白米' },
};
const receipt = {
  id: 'aaf810ab-27c6-4996-a0d9-eefec5239047', submittedAt: '2026-11-30T08:00:00Z',
  items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80, acceptedQuantity: 2,
    reason: null, acceptedName: '測試白米', acceptedUnitPrice: 80, observedUnitPrice: null }],
};

describe('購買 HTTP interface', () => {
  let api: PurchaseApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PurchaseApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('未知逐項排除原因可安全顯示，不誤認為受理', () => {
    let result: unknown;
    api.submit(intent).subscribe(value => { result = value; });
    http.expectOne('/api/purchase-submissions').flush({ ...receipt, items: [{ ...receipt.items[0],
      acceptedQuantity: 0, reason: 'FUTURE_REASON', acceptedName: null, acceptedUnitPrice: null }] });
    expect(result).toMatchObject({ kind: 'ok', value: { items: [{ acceptedQuantity: 0, reason: 'FUTURE_REASON' }] } });
  });

  it.each([
    '<html>proxy failure</html>',
    { ...receipt, items: [{ ...receipt.items[0], productId: 999 }] },
    { ...receipt, items: [{ ...receipt.items[0], acceptedQuantity: 1 }] },
    { ...receipt, items: [{ ...receipt.items[0], acceptedUnitPrice: 81 }] },
  ])('成功狀態但不能對應原要求，不當成有效 receipt', body => {
    let result: unknown;
    api.submit(intent).subscribe(value => { result = value; });
    http.expectOne('/api/purchase-submissions').flush(body);
    expect(result).toEqual({ kind: 'error', status: 0, problem: null });
  });

  it('路由或代理回非契約錯誤時保留狀態，不要求都有 errors[]', () => {
    let result: unknown;
    api.submit(intent).subscribe(value => { result = value; });
    http.expectOne('/api/purchase-submissions').flush('<html>Unsupported</html>',
      { status: 415, statusText: 'Unsupported Media Type' });
    expect(result).toEqual({ kind: 'error', status: 415, problem: null });
  });

  it('異價回應保留首次觀察值，不更新原同意價', () => {
    let result: unknown;
    api.submit(intent).subscribe(value => { result = value; });
    http.expectOne('/api/purchase-submissions').flush({ ...receipt, items: [{ ...receipt.items[0],
      acceptedQuantity: 0, reason: 'PRICE_CHANGED', acceptedName: null, acceptedUnitPrice: null,
      observedUnitPrice: 90 }] });
    expect(result).toMatchObject({ kind: 'ok', value: { items: [{ agreedUnitPrice: 80, observedUnitPrice: 90 }] } });
    expect(intent.request.items[0]?.agreedUnitPrice).toBe(80);
  });

  it('紀錄 ID 只能用於 GET；不同紀錄的有效形狀仍拒絕', () => {
    let result: unknown;
    api.receipt(intent, receipt.id).subscribe(value => { result = value; });
    const request = http.expectOne(`/api/purchase-submissions/${receipt.id}`);
    expect(request.request.method).toBe('GET');
    request.flush({ ...receipt, id: '80fe1218-f7b8-4665-942d-5b7b1e9bd7eb' });
    expect(result).toEqual({ kind: 'error', status: 0, problem: null });
    http.expectNone('/api/purchase-submissions');
  });

  it('等待15秒無回應時取消HTTP等待並回不明結果，不自動重試', () => {
    vi.useFakeTimers();
    try {
      let result: unknown;
      api.submit(intent).subscribe(value => { result = value; });
      const request = http.expectOne('/api/purchase-submissions');
      vi.advanceTimersByTime(15_000);
      expect(result).toEqual({ kind: 'error', status: 0, problem: null });
      expect(request.cancelled).toBe(true);
      http.expectNone('/api/purchase-submissions');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([undefined, -1, 1.5, 2_147_483_648])('無效可用量 %s 不當成可購買商品', availableQuantity => {
    let result: unknown;
    api.products().subscribe(value => { result = value; });
    http.expectOne('/api/products').flush({ context: intent.context,
      items: [{ productId: 101, name: '測試商品', unitPrice: 80, availableQuantity }] });
    expect(result).toEqual({ kind: 'error', status: 0, problem: null });
  });

  it('格式不明或重複 ID 的商品不被當成空清單', () => {
    let result: unknown;
    api.products().subscribe(value => { result = value; });
    const item = { productId: 101, name: '測試商品', unitPrice: 80, availableQuantity: 20 };
    http.expectOne('/api/products').flush({ context: intent.context, items: [item, item] });
    expect(result).toEqual({ kind: 'error', status: 0, problem: null });
  });
});
