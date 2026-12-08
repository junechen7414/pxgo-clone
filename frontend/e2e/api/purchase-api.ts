import assert from 'node:assert/strict';
import { expect, type APIRequestContext } from '@playwright/test';
import { isProductList, isReceipt, type ProductList, type PurchaseReceipt } from '../../src/app/purchase/models/purchase-types';

/** Read-only verification against this test's backend, not a test-data setup or generic SDK. */
export class PurchaseApi {
  constructor(private readonly request: APIRequestContext, private readonly backendUrl: string) {}

  async products(): Promise<ProductList> {
    const response = await this.request.get(`${this.backendUrl}/api/products`, { timeout: 10_000 });
    expect(response.status()).toBe(200);
    const value: unknown = await response.json();
    assert.ok(isProductList(value), 'Live products must match the frontend contract');
    return value;
  }

  async receipt(id: string): Promise<PurchaseReceipt> {
    const response = await this.request.get(`${this.backendUrl}/api/purchase-submissions/${encodeURIComponent(id)}`,
      { timeout: 10_000 });
    expect(response.status()).toBe(200);
    const value: unknown = await response.json();
    assert.ok(isReceipt(value), 'Live saved receipt must match the frontend contract');
    return value;
  }
}
