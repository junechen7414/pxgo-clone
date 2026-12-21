import { Component, input, output } from '@angular/core';

/** App 保存的普通輸入快照；不含 DOM，null 表示目前不可試算。 */
export interface QuantityInput {
  readonly raw: string;
  readonly quantity: number | null;
  readonly error: string;
}

/** 只負責單列數量互動；父層持有目前值，子層僅回報輸入。 */
@Component({
  selector: 'app-quantity-field',
  templateUrl: './quantity-field.html',
  styleUrl: './quantity-field.css',
})
export class QuantityField {
  readonly productId = input.required<number>();
  readonly productName = input.required<string>();
  readonly availableQuantity = input.required<number>();
  readonly value = input.required<QuantityInput>();
  readonly quantityChange = output<QuantityInput>();

  /** 只在原生輸入事件擷取結果並發出；不存第二份狀態或傳出 DOM。 */
  onInput(element: HTMLInputElement): void {
    this.quantityChange.emit(readQuantity(element));
  }
}

/** 原生約束是驗證來源，只額外補上 JavaScript 的安全整數保護。 */
function readQuantity(input: HTMLInputElement): QuantityInput {
  const quantity = input.valueAsNumber;
  const valid = input.validity.valid && Number.isSafeInteger(quantity);
  return {
    raw: input.value,
    quantity: valid ? quantity : null,
    error: valid ? '' : '請輸入可用量範圍內的有效整數，0 表示未選。',
  };
}
