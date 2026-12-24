import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProductsApi } from './products-api';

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

  it('建構後沒有發出任何請求', () => {
    http.expectNone('/api/products');
  });

  it('成功時回傳整份有效清單', async () => {
    const result = api.load();
    http.expectOne('/api/products').flush({ items: [validItem] });
    expect(await result).toEqual([validItem]);
  });

  it('空清單是成功，不是錯誤', async () => {
    const result = api.load();
    http.expectOne('/api/products').flush({ items: [] });
    expect(await result).toEqual([]);
  });

  it.each([
    ['缺欄位', { items: [{ productId: 1, name: '蘋果', unitPrice: 30 }] }],
    ['重複 ID', { items: [validItem, { ...validItem, name: '香蕉' }] }],
    ['空白名稱', { items: [{ ...validItem, name: '   ' }] }],
    ['負的可用量', { items: [{ ...validItem, availableQuantity: -1 }] }],
    ['items 不是陣列', { items: 'x' }],
    ['最外層不是物件', [validItem]],
  ])('格式不符整份拒絕：%s', async (_label, body) => {
    const result = api.load();
    http.expectOne('/api/products').flush(body);
    await expect(result).rejects.toThrow();
  });

  it('HTTP 500 拒絕，不回傳空清單', async () => {
    const result = api.load();
    http.expectOne('/api/products').flush('error', { status: 500, statusText: 'Server Error' });
    await expect(result).rejects.toThrow();
  });

  it('回應不是 JSON 時拒絕', async () => {
    const result = api.load();
    http.expectOne('/api/products').flush('<html>proxy failure</html>');
    await expect(result).rejects.toThrow();
  });

  it('每次 load() 都重新請求，不讀快取', async () => {
    const first = api.load();
    http.expectOne('/api/products').flush({ items: [validItem] });
    await first;
    const second = api.load();
    http.expectOne('/api/products').flush({ items: [] });
    expect(await second).toEqual([]);
  });
});
