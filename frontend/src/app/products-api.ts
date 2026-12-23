import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface Product {
  readonly productId: number;
  readonly name: string;
  readonly unitPrice: number;
  readonly availableQuantity: number;
}

/** 封裝本次商品GET與回傳辨識；不保存商品、不管理畫面或自動重試。 */
@Injectable({ providedIn: 'root' })
export class ProductsApi {
  private readonly http = inject(HttpClient);

  /** 每次呼叫查詢一次；成功回傳整份有效清單，HTTP／JSON／格式失敗時Promise拒絕。 */
  async load(): Promise<Product[]> {
    const data = await firstValueFrom(this.http.get<unknown>('/api/products'));
    return readProducts(data);
  }
}

/** 先檢查整份清單；任一必要欄位不符就拒絕，不略過壞資料或當成空清單。 */
function readProducts(data: unknown): Product[] {
  if (data === null || typeof data !== 'object' || Array.isArray(data)
    || !('items' in data) || !Array.isArray(data.items)) {
    throw new Error('Invalid product list');
  }
  const items: unknown[] = data.items;
  if (!items.every(isProduct)
    || new Set(items.map(item => item.productId)).size !== items.length) {
    throw new Error('Invalid product items');
  }
  return items;
}

function isProduct(value: unknown): value is Product {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  return 'productId' in value && typeof value.productId === 'number'
    && Number.isInteger(value.productId) && value.productId > 0
    && 'name' in value && typeof value.name === 'string' && value.name.trim() !== ''
    && 'unitPrice' in value && typeof value.unitPrice === 'number'
    && Number.isInteger(value.unitPrice) && value.unitPrice > 0
    && 'availableQuantity' in value && typeof value.availableQuantity === 'number'
    && Number.isInteger(value.availableQuantity) && value.availableQuantity >= 0;
}
