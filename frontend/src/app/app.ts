import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

/** 只在按鈕觸發時讀取商品；signal 保存本頁的載入狀態與本次結果。 */
@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly message = signal('尚未載入商品');
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);
  private readonly http = inject(HttpClient);

  /** 手動查詢一次；開始清舊資料，結束恢復按鈕，不自動重試。 */
  async loadProducts(): Promise<void> {
    this.loading.set(true);
    this.products.set([]);
    this.message.set('載入中…');

    try {
      const data: unknown = await firstValueFrom(this.http.get('/api/products'));
      const products = readProducts(data);
      this.products.set(products);
      this.message.set(products.length === 0
        ? '目前沒有可售商品。'
        : `載入成功，共 ${products.length} 筆商品。`);
    } catch (error) {
      console.error('Error fetching products:', error);
      this.message.set('載入失敗，請稍後再試。');
    } finally {
      this.loading.set(false);
    }
  }
}

interface Product {
  readonly productId: number;
  readonly name: string;
  readonly unitPrice: number;
  readonly availableQuantity: number;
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