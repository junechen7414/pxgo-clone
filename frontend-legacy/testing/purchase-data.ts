import type { ProductList, PurchaseIntent, PurchaseReceipt } from '../src/app/purchase/models/purchase-types';

export const testIdentity = {
  key: '413123e6-0f2c-4ebe-9cd7-fca07bea43bb',
  scope: '887151c4-6a92-423b-9972-c5044d0bb017',
  rotatedScope: 'bc6168f8-3c10-464c-bf87-025f64735d40',
  receiptId: 'aaf810ab-27c6-4996-a0d9-eefec5239047',
} as const;

/** Each caller owns a fresh graph; one test cannot mutate another test's arrange data. */
export function productCatalog(name = '測試白米'): ProductList {
  return {
    context: { buyerId: 1, scopeToken: testIdentity.scope },
    items: [{ productId: 101, name, unitPrice: 80, availableQuantity: 20 }],
  };
}

export function purchaseIntent(): PurchaseIntent {
  return {
    key: testIdentity.key,
    context: { buyerId: 1, scopeToken: testIdentity.scope },
    request: { items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80 }] },
    names: { 101: '測試白米' },
  };
}

export function acceptedReceipt(name = '測試白米'): PurchaseReceipt {
  return {
    id: testIdentity.receiptId,
    submittedAt: '2026-11-30T08:00:00Z',
    items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80, acceptedQuantity: 2,
      reason: null, acceptedName: name, acceptedUnitPrice: 80, observedUnitPrice: null }],
  };
}
