import { test, expect } from './fixtures/app.fixture';

const rice = { productId: 101, name: '示範白米' } as const;

test.describe('門市唯讀待揀與買方畫面切換', () => {
  test.beforeEach(async ({ purchase, traffic, storePicking }) => {
    await purchase.open();
    await storePicking.showStore();
    await storePicking.expectEmpty();
    await storePicking.showBuyer();
    expect(traffic.postCount).toBe(0);
  });

  test('真送單後查詢清單與明細，刷新不改首次結果或重複保留', async ({ purchase, traffic, storePicking, api }) => {
    await purchase.selectProduct(rice, 2);
    await purchase.reviewPurchase();
    await purchase.expectConfirmationTotal('160');
    expect(traffic.postCount).toBe(0);
    const created = await traffic.observeSubmission(() => purchase.submitPurchase());
    expect(created.status).toBe(201);
    await purchase.expectFirstReceipt(created.receipt.id, rice, 2, 2);

    await storePicking.showStore();
    await storePicking.expectRequest(created.receipt.id, 1, 1);
    await storePicking.viewDetail(created.receipt.id);
    await storePicking.expectItem('示範白米', 80, 2, 2);
    await storePicking.refresh();
    await storePicking.expectRequest(created.receipt.id, 1, 1);
    await storePicking.showBuyer();
    await purchase.expectFirstReceipt(created.receipt.id, rice, 2, 2);
    await purchase.expectOriginalIntent({ key: created.identity.key,
      context: { buyerId: 1, scopeToken: created.identity.scope },
      request: created.identity.body, names: { 101: rice.name } });
    expect(traffic.postCount).toBe(1);
    expect(await api.receipt(created.receipt.id)).toEqual(created.receipt);
    const catalog = await api.products();
    expect(catalog.items.find(item => item.productId === 101)?.availableQuantity).toBe(18);
  });
});
