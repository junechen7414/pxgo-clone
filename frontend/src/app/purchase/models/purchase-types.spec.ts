import { isIntent, isPositiveInteger, isProductList, isReceipt, isRequest, receiptMatches } from './purchase-types';
import { acceptedReceipt, productCatalog, purchaseIntent } from '../../../../testing/purchase-data';

describe('購買資料的外部輸入契約', () => {
  it.each([0, 1, 100, 101])('要求含%s種商品時檢查1至100項界線', count => {
    const items = Array.from({ length: count }, (_, index) => ({
      productId: index + 1, quantity: 1, agreedUnitPrice: 80,
    }));
    expect(isRequest({ items })).toBe(count >= 1 && count <= 100);
  });

  it.each([
    [0, false], [-1, false], [1.5, false], [2_147_483_647, true], [2_147_483_648, false],
    [Number.NaN, false], ['2', false], [null, false],
  ])('正整數輸入%s不得靠型別斷言通過', (value, expected) => {
    expect(isPositiveInteger(value)).toBe(expected);
  });

  it('要求拒絕重複商品及缺少價格，不因額外欄位拒絕有效輸入', () => {
    const request = purchaseIntent().request;
    expect(isRequest({ items: [...request.items, ...request.items] })).toBe(false);
    expect(isRequest({ items: [{ productId: 101, quantity: 2 }] })).toBe(false);
    expect(isRequest({ ...request, futureField: 'forward compatible' })).toBe(true);
  });

  it('原意圖須同時有合法key、context、request與顯示名稱', () => {
    const intent = purchaseIntent();
    expect(isIntent(intent)).toBe(true);
    for (const patch of [{ key: 'invalid' }, { context: null }, { request: { items: [] } },
      { names: { 101: false } }]) expect(isIntent({ ...intent, ...patch })).toBe(false);
  });

  it('商品可用量可為0，但重複ID、空名稱或負庫存都不能當有效清單', () => {
    const catalog = productCatalog();
    const product = catalog.items[0];
    expect(isProductList({ ...catalog, items: [{ ...product, availableQuantity: 0 }] })).toBe(true);
    expect(isProductList({ ...catalog, items: [product, product] })).toBe(false);
    expect(isProductList({ ...catalog, items: [{ ...product, name: ' ' }] })).toBe(false);
    expect(isProductList({ ...catalog, items: [{ ...product, availableQuantity: -1 }] })).toBe(false);
  });

  it('受理必須完整件數與固定快照，不能默默縮量或缺名稱', () => {
    const receipt = acceptedReceipt();
    expect(isReceipt(receipt)).toBe(true);
    for (const patch of [{ acceptedQuantity: 1 }, { acceptedName: '' }, { acceptedUnitPrice: 81 },
      { reason: 'INSUFFICIENT_STOCK' }, { observedUnitPrice: 90 }]) {
      expect(isReceipt({ ...receipt, items: [{ ...receipt.items[0], ...patch }] })).toBe(false);
    }
  });

  it('異價排除須有首次觀察值，未知排除碼仍保留但不當受理', () => {
    const receipt = acceptedReceipt();
    const excluded = { ...receipt.items[0], acceptedQuantity: 0, acceptedName: null,
      acceptedUnitPrice: null, reason: 'PRICE_CHANGED', observedUnitPrice: 90 };
    expect(isReceipt({ ...receipt, items: [excluded] })).toBe(true);
    expect(isReceipt({ ...receipt, items: [{ ...excluded, observedUnitPrice: null }] })).toBe(false);
    expect(isReceipt({ ...receipt, items: [{ ...excluded, reason: 'FUTURE_REASON', observedUnitPrice: null }] })).toBe(true);
    expect(isReceipt({ ...receipt, items: [{ ...excluded, reason: '', observedUnitPrice: null }] })).toBe(false);
  });

  it('receipt以商品內容對應原要求，不要求同排列，也不接受不同同意價', () => {
    const first = acceptedReceipt();
    const originalItem = first.items[0];
    if (!originalItem) throw new Error('Accepted receipt fixture must contain an item');
    const second = { ...originalItem, productId: 102, quantity: 3, acceptedQuantity: 3,
      agreedUnitPrice: 60, acceptedUnitPrice: 60, acceptedName: '測試雞蛋' };
    const receipt = { ...first, items: [second, ...first.items] };
    const request = { items: [...purchaseIntent().request.items, { productId: 102, quantity: 3, agreedUnitPrice: 60 }] };
    expect(isReceipt(receipt)).toBe(true);
    expect(receiptMatches(receipt, request)).toBe(true);
    expect(receiptMatches(receipt, { items: [{ productId: 102, quantity: 3, agreedUnitPrice: 61 }, ...request.items.slice(0, 1)] })).toBe(false);
    expect(receiptMatches(first, request)).toBe(false);
  });
});
