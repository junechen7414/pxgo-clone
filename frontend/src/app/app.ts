import { Component, computed, inject, signal } from '@angular/core';
import { ProductsApi, type Product } from './products-api';
import { QuantityField, type QuantityInput } from './quantity-field';

/** 只手動讀取商品；數量欄位由子元件回報輸入快照，signal 保存，computed 推導試算。 */
@Component({
  selector: 'app-root',
  imports: [QuantityField],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly message = signal('尚未載入商品');
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);
  private readonly quantityInputs = signal<Record<number, QuantityInput>>({});
  private readonly productsApi = inject(ProductsApi);

  readonly rows = computed(() => {
    const products = this.products();
    const inputs = this.quantityInputs();
    return products.map(product => ({
      product,
      ...(inputs[product.productId] ?? { raw: '0', quantity: 0, error: '' }),
    }));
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

  /** 保存子元件回報的普通輸入快照；小計仍由 computed 推導。 */
  setQuantity(productId: number, quantity: QuantityInput): void {
    this.quantityInputs.update(inputs => ({
      ...inputs,
      [productId]: quantity,
    }));
  }

  /** 手動查詢一次；開始清舊資料，結束恢復按鈕，不自動重試。 */
  async loadProducts(): Promise<void> {
    this.loading.set(true);
    this.products.set([]);
    this.quantityInputs.set({});
    this.message.set('載入中…');

    try {
      const products = await this.productsApi.load();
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