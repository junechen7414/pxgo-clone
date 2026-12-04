import type { Page, Request } from '@playwright/test';
import { isProductList, isReceipt, isRequest, receiptMatches,
  type PurchaseReceipt, type PurchaseRequest } from '../src/app/purchase/models/purchase-types';
import { test, expect } from './app.fixture';

function purchasePost(request: Request): boolean {
  return request.method() === 'POST' && new URL(request.url()).pathname === '/api/purchase-submissions';
}

async function reviewTwoRice(page: Page): Promise<void> {
  await page.goto('/');
  const rice = page.locator('[data-product-id="101"]');
  await expect(rice).toBeVisible();
  await rice.getByRole('checkbox').check();
  await rice.getByRole('spinbutton').fill('2');
  await page.getByTestId('review').click();
  await expect(page.getByRole('heading', { name: '確認本次購買要求', exact: true })).toBeVisible();
  await expect(page.getByTestId('confirmation-total')).toContainText('NT$ 160');
}

async function expectSavedReceipt(page: Page, receipt: PurchaseReceipt): Promise<void> {
  await expect(page.getByRole('heading', { name: '首次受理結果', exact: true })).toBeVisible();
  await expect(page.locator('.receipt-id code')).toHaveText(receipt.id);
  await expect(page.locator('[data-result-product="101"]')).toContainText('要求 2 件 · 受理 2 件');
  await expect(page.locator('.scope-note').filter({ hasText: '受理僅表示帳面保留' }))
    .toContainText('尚未確認供應');
}

async function expectOneReservation(page: Page, backendUrl: string, receipt: PurchaseReceipt): Promise<void> {
  const productsResponse = await page.request.get(`${backendUrl}/api/products`, { timeout: 10_000 });
  expect(productsResponse.status()).toBe(200);
  const catalog: unknown = await productsResponse.json();
  expect(isProductList(catalog)).toBe(true);
  if (!isProductList(catalog)) throw new Error('The live product response was not recognized');
  expect(catalog.items.find(item => item.productId === 101)?.availableQuantity).toBe(18);
  const receiptResponse = await page.request.get(`${backendUrl}/api/purchase-submissions/${receipt.id}`, { timeout: 10_000 });
  expect(receiptResponse.status()).toBe(200);
  expect(await receiptResponse.json()).toEqual(receipt);
}

test('確認後才建立購買要求並保留完整件數', async ({ app }) => {
  const { page, backendUrl } = app;
  let posts = 0;
  page.on('request', request => { if (purchasePost(request)) posts++; });
  await reviewTwoRice(page);
  expect(posts).toBe(0);
  const responsePromise = page.waitForResponse(response => purchasePost(response.request()));
  await page.getByTestId('submit').click();
  const response = await responsePromise;
  expect(response.status()).toBe(201);
  const receipt: unknown = await response.json();
  expect(isReceipt(receipt)).toBe(true);
  if (!isReceipt(receipt)) throw new Error('The real creation receipt was not recognized');
  expect(receiptMatches(receipt, { items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80 }] })).toBe(true);
  expect(receipt.items[0]?.acceptedQuantity).toBe(2);
  await expectSavedReceipt(page, receipt);
  expect(posts).toBe(1);
  await expectOneReservation(page, backendUrl, receipt);
});

test('真提交後丟失回應，reload不自動送單，手動以原意圖恢復', async ({ app }) => {
  const { page, backendUrl } = app;
  let posts = 0;
  page.on('request', request => { if (purchasePost(request)) posts++; });
  await reviewTwoRice(page);
  expect(posts).toBe(0);

  const original: { key?: string; scope?: string; body?: PurchaseRequest; receipt?: PurchaseReceipt } = {};
  await app.routePurchase(async route => {
    const headers = route.request().headers();
    original.key = headers['idempotency-key'];
    original.scope = headers['local-development-scope'];
    const body: unknown = route.request().postDataJSON();
    expect(isRequest(body)).toBe(true);
    if (!isRequest(body)) throw new Error('Original request was not recognized');
    original.body = body;
    expect(original.key).toMatch(/^[\da-f-]{36}$/i);
    expect(original.scope).toMatch(/^[\da-f-]{36}$/i);
    const response = await route.fetch({ maxRetries: 0, maxRedirects: 0, timeout: 10_000 });
    expect(response.status()).toBe(201);
    const receipt: unknown = await response.json();
    expect(isReceipt(receipt)).toBe(true);
    if (!isReceipt(receipt)) throw new Error('The backend did not return a recognizable creation receipt');
    expect(receiptMatches(receipt, body)).toBe(true);
    original.receipt = receipt;
    // The backend has already committed. Only browser delivery is lost.
    await route.abort('failed');
  });
  await page.getByTestId('submit').click();
  await app.waitForPurchaseRoute();
  await expect(page.getByRole('heading', { name: '還不能確定是否已受理', exact: true })).toBeVisible();
  expect(posts).toBe(1);
  if (!original.receipt) throw new Error('A real 201 must be proven before testing response loss');
  await expectOneReservation(page, backendUrl, original.receipt);

  await page.reload();
  await expect(page.getByTestId('recover')).toBeEnabled();
  expect(posts).toBe(1);
  await app.routePurchase(async route => {
    expect(route.request().headers()['idempotency-key']).toBe(original.key);
    expect(route.request().headers()['local-development-scope']).toBe(original.scope);
    expect(route.request().postDataJSON()).toEqual(original.body);
    const response = await route.fetch({ maxRetries: 0, maxRedirects: 0, timeout: 10_000 });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(original.receipt);
    await route.fulfill({ response });
  });
  await page.getByTestId('recover').click();
  await app.waitForPurchaseRoute();
  await expectSavedReceipt(page, original.receipt);
  expect(posts).toBe(2);
  await expectOneReservation(page, backendUrl, original.receipt);
});
