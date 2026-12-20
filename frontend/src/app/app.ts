import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

/** 只手動讀取商品；signal 保存來源，computed 推導數量與試算，不送單。 */
@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly message = signal('尚未載入商品');
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);
  private readonly quantityInputs = signal<Record<number, string>>({});
  private readonly http = inject(HttpClient);

  readonly rows = computed(() => {
    const products = this.products();
    const inputs = this.quantityInputs();
    return products.map(product => {
      const raw = inputs[product.productId] ?? '0';
      const checked = readQuantity(raw, product.availableQuantity);
      return {
        product,
        raw,
        quantity: checked.quantity,
        error: checked.error,
      };
    });
  });

  /** 任一列無效或加總不再精確時回傳 null；0 仍是合法小計。 */
  readonly subtotal = computed(() => {
    let total = 0;
    for (const row of this.rows()) {
      if (row.quantity === null) return null;
      total += row.product.unitPrice * row.quantity;
      if (!Number.isSafeInteger(total)) return null;
    }
    return total;
  });

  /** 保存數字欄位的值（含空白）；合法性與小計由 computed 推導。 */
  setQuantity(productId: number, raw: string): void {
    this.quantityInputs.update(inputs => ({
      ...inputs,
      [productId]: raw,
    }));
  }

  /** 手動查詢一次；開始清舊資料，結束恢復按鈕，不自動重試。 */
  async loadProducts(): Promise<void> {
    this.loading.set(true);
    this.products.set([]);
    this.quantityInputs.set({});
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

interface QuantityCheck {
  readonly quantity: number | null;
  readonly error: string;
}

/** 檢查數字欄位的值；空白不當成 0，不截小數或上限，0 表示未選。 */
function readQuantity(raw: string, availableQuantity: number): QuantityCheck {
  if (raw === '') {
    return { quantity: null, error: '請輸入數量，0 表示未選。' };
  }
  const quantity = Number(raw);
  if (!Number.isInteger(quantity) || quantity < 0) {
    return { quantity: null, error: '請輸入 0 或正整數。' };
  }
  if (!Number.isSafeInteger(quantity)) {
    return { quantity: null, error: '數量超出可精確表示的整數範圍。' };
  }
  if (quantity > availableQuantity) {
    return { quantity: null, error: `不可超過本次可用量 ${availableQuantity} 件。` };
  }
  return { quantity, error: '' };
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