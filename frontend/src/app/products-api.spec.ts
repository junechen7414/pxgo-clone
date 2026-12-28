import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProductsApi } from './products-api';

const PRODUCTS_URL = '/api/products';
const validItem = { productId: 1, name: '蘋果', unitPrice: 30, availableQuantity: 5 };

describe('ProductsApi', () => {
  let api: ProductsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ProductsApi);
    http = TestBed.inject(HttpTestingController);
  });
  // 確認沒有多出未被預期的請求（建構時零請求、一次 load 只一次 GET）
  afterEach(() => http.verify());

  // 呼叫 load() 並以指定內容回應該次請求，回傳 load() 的結果 Promise
  function loadWith(body: Parameters<TestRequest['flush']>[0], opts?: { status: number; statusText: string }) {
    const result = api.load();
    http.expectOne(PRODUCTS_URL).flush(body, opts);
    return result;
  }

  it('建構後沒有發出任何請求', () => {
    http.expectNone(PRODUCTS_URL);
  });

  it('成功時回傳整份有效清單', async () => {
    expect(await loadWith({ items: [validItem] })).toEqual([validItem]);
  });

  it('空清單是成功，不是錯誤', async () => {
    expect(await loadWith({ items: [] })).toEqual([]);
  });

  it.each([
    ['缺欄位', { items: [{ productId: 1, name: '蘋果', unitPrice: 30 }] }],
    ['重複 ID', { items: [validItem, { ...validItem, name: '香蕉' }] }],
    ['空白名稱', { items: [{ ...validItem, name: '   ' }] }],
    ['負的可用量', { items: [{ ...validItem, availableQuantity: -1 }] }],
    ['items 不是陣列', { items: 'x' }],
    ['最外層不是物件', [validItem]],
  ])('格式不符整份拒絕：%s', async (_label, body) => {
    await expect(loadWith(body)).rejects.toThrow();
  });

  it('HTTP 500 拒絕，不回傳空清單', async () => {
    await expect(loadWith('error', { status: 500, statusText: 'Server Error' })).rejects.toThrow();
  });

  it('回應不是 JSON 時拒絕', async () => {
    await expect(loadWith('<html>proxy failure</html>')).rejects.toThrow();
  });

  it('每次 load() 都重新請求，不讀快取', async () => {
    await loadWith({ items: [validItem] });
    expect(await loadWith({ items: [] })).toEqual([]);
  });
});
