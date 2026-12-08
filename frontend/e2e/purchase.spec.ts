import type { PurchaseApi } from './api/purchase-api';
import type { PurchaseReceipt } from '../src/app/purchase/models/purchase-types';
import { test, expect } from './fixtures/app.fixture';

const rice = { productId: 101, name: '示範白米' } as const;
const twoRice = { items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80 }] } as const;

async function expectOneReservation(api: PurchaseApi, receipt: PurchaseReceipt): Promise<void> {
  const catalog = await api.products();
  expect(catalog.items.find(item => item.productId === 101)?.availableQuantity).toBe(18);
  expect(await api.receipt(receipt.id)).toEqual(receipt);
}

test.describe('白米2件已進入確認頁，尚未送出', () => {
  test.beforeEach(async ({ purchase, traffic }) => {
    // Observe traffic before opening the page; setup must not hide an accidental automatic POST.
    await purchase.open();
    await purchase.selectProduct(rice, 2);
    await purchase.reviewPurchase();
    await purchase.expectConfirmationTotal('160');
    expect(traffic.postCount).toBe(0);
  });

  test('確認後才建立購買要求並保留完整件數', async ({ purchase, traffic, api }) => {
    const created = await traffic.observeSubmission(() => purchase.submitPurchase());
    expect(created.status).toBe(201);
    expect(created.identity.body).toEqual(twoRice);
    expect(created.receipt.items[0]?.acceptedQuantity).toBe(2);
    await purchase.expectFirstReceipt(created.receipt.id, rice, 2, 2);
    expect(traffic.postCount).toBe(1);
    await expectOneReservation(api, created.receipt);
  });

  test('真提交後丟失回應，reload不自動送單，手動以原意圖恢復', async ({ purchase, traffic, api }) => {
    // This method proves the real 201 before dropping only browser delivery, never backend execution.
    const original = await traffic.loseCommittedResponse(() => purchase.submitPurchase());
    expect(original.status).toBe(201);
    expect(original.identity.body).toEqual(twoRice);
    expect(original.receipt.items[0]?.acceptedQuantity).toBe(2);
    await purchase.expectUncertain();
    expect(traffic.postCount).toBe(1);
    await expectOneReservation(api, original.receipt);

    await purchase.reloadForRecovery();
    expect(traffic.postCount).toBe(1);
    const recovered = await traffic.observeRecovery(() => purchase.confirmOriginalIntent());
    expect(recovered.identity).toEqual(original.identity);
    expect(recovered.status).toBe(200);
    expect(recovered.receipt).toEqual(original.receipt);
    await purchase.expectFirstReceipt(original.receipt.id, rice, 2, 2);
    expect(traffic.postCount).toBe(2);
    await expectOneReservation(api, original.receipt);
  });
});
