import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, JsonPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule,
  ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { PurchaseFlow } from '../services/purchase-flow';
import { Product, PurchaseIntent, RequestedItem, isPositiveInteger, MAX_REQUEST_ITEMS } from '../models/purchase-types';
import { purchasePresentation } from './purchase-presentation';

type ProductControls = FormGroup<{
  selected: FormControl<boolean>;
  quantity: FormControl<number | null>;
}>;

const positiveInteger: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  isPositiveInteger(control.value) ? null : { positiveInteger: true };

/**
 * 唯一購買頁面：表單只持有編輯內容，確認後交給 {@link PurchaseFlow} 凍結。
 * signals 更新非同步畫面；表單的 valueChanges 只通知顯示，不觸發 POST。
 * 不自行決定重試、產生 UUID 或把正常逐項排除當成系統故障。
 */
@Component({
  selector: 'app-purchase-page',
  imports: [ReactiveFormsModule, DatePipe, DecimalPipe, JsonPipe],
  providers: [PurchaseFlow],
  templateUrl: './purchase-page.html',
  styleUrl: './purchase-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchasePage {
  readonly flow = inject(PurchaseFlow);
  private readonly destroyRef = inject(DestroyRef);
  readonly rows = new FormArray<ProductControls>([]);
  readonly form = new FormGroup({ items: this.rows });
  readonly submittedForm = signal(false);
  readonly maxRequestItems = MAX_REQUEST_ITEMS;
  private readonly copyFeedback = signal<{ readonly intent: PurchaseIntent; readonly message: string } | null>(null);
  readonly clipboardNotice = computed(() => {
    const feedback = this.copyFeedback();
    return feedback?.intent === this.intent() ? feedback?.message ?? null : null;
  });
  private readonly formVersion = signal(0);
  private readonly displayedProducts = signal<readonly Product[]>([]);
  private formScope: string | null = null;
  readonly products = this.displayedProducts.asReadonly();
  readonly selectedCount = computed(() => {
    this.formVersion();
    return this.rows.controls.filter(row => row.controls.selected.value).length;
  });
  readonly intent = computed(() => {
    const state = this.flow.state();
    return 'intent' in state ? state.intent : null;
  });
  readonly confirmedItems = computed(() => {
    const state = this.flow.state();
    return state.kind === 'confirming' ? state.purchase.request.items : [];
  });
  /** 只用確認快照加總，不重新取價；不是受理或最終應付金額。 */
  readonly confirmationTotal = computed(() => this.confirmedItems()
    .reduce((total, item) => total + this.subtotal(item), 0n));
  readonly subtotal = purchasePresentation.subtotal;
  readonly formatAmount = purchasePresentation.formatAmount;
  readonly reasonText = purchasePresentation.reasonText;
  readonly errorSummary = purchasePresentation.errorSummary;
  readonly fieldText = purchasePresentation.fieldText;

  constructor() {
    this.rows.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formVersion.update(version => version + 1);
    });
    effect(() => {
      const catalog = this.flow.catalog();
      if (catalog && this.flow.state().kind === 'editing'
          && (this.products() !== catalog.items || this.formScope !== catalog.context.scopeToken)) {
        this.replaceForm(catalog.items, catalog.context.scopeToken);
      }
    });
    this.flow.initialize();
  }

  /** 未勾選或讀取時已缺貨的商品不參與要求；不能因勾選而開放零庫存件數。 */
  select(index: number): void {
    const row = this.rows.at(index);
    if (row.controls.selected.value && this.products()[index]!.availableQuantity > 0) {
      row.controls.quantity.enable();
    } else {
      row.controls.quantity.disable();
    }
  }

  /** 僅建立確認快照；真正 POST 必須另按「確認並送出」。 */
  review(): void {
    this.submittedForm.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.selectedCount() < 1 || this.selectedCount() > this.maxRequestItems) return;
    const selection = this.products().flatMap((product, index) => {
      const row = this.rows.at(index).getRawValue();
      return row.selected && row.quantity !== null
        ? [{ productId: product.productId, quantity: row.quantity }] : [];
    });
    this.flow.confirm(selection);
  }

  name(item: RequestedItem): string {
    const state = this.flow.state();
    if (state.kind === 'confirming') return state.purchase.names[item.productId] ?? `商品 ${item.productId}`;
    return this.intent()?.names[item.productId] ?? `商品 ${item.productId}`;
  }

  quantityInvalid(index: number): boolean {
    const quantity = this.rows.at(index).controls.quantity;
    return quantity.enabled && quantity.invalid && (quantity.dirty || quantity.touched || this.submittedForm());
  }

  /** 只在無效輸入時就地提示，不截短使用者輸入，也不把讀取上限當供應保證。 */
  quantityMessage(index: number): string {
    const quantity = this.rows.at(index).controls.quantity;
    return quantity.hasError('max')
      ? `目前最多可選 ${this.products()[index]!.availableQuantity} 件。`
      : '請輸入有效的正整數件數。';
  }

  fieldLabel(path: string): string {
    return purchasePresentation.fieldLabel(path, this.intent(), item => this.name(item));
  }

  /** 複製恢復材料不是另行送單；剪貼簿受阻時仍可展開並手動選取。 */
  async copyIntent(intent: PurchaseIntent): Promise<void> {
    try {
      await navigator.clipboard.writeText(JSON.stringify(intent, null, 2));
      this.copyFeedback.set({ intent, message: '已複製原意圖；這不是新增送單，也不是永久備份。' });
    } catch {
      this.copyFeedback.set({ intent, message: '無法使用剪貼簿，請展開原意圖內容後手動複製。' });
    }
  }

  private replaceForm(products: readonly Product[], scope: string): void {
    const previous = new Map(this.formScope === scope ? this.products().map((product, index) =>
      [product.productId, this.rows.at(index).getRawValue()] as const) : []);
    this.formScope = scope;
    this.submittedForm.set(false);
    this.rows.clear({ emitEvent: false });
    for (const product of products) {
      const value = previous.get(product.productId);
      const inStock = product.availableQuantity > 0;
      const selected = inStock && (value?.selected ?? false);
      this.rows.push(new FormGroup({
        selected: new FormControl({ value: selected, disabled: !inStock }, { nonNullable: true }),
        quantity: new FormControl<number | null>({ value: inStock ? (value?.quantity ?? 1) : null, disabled: !selected },
          [Validators.required, positiveInteger, Validators.max(product.availableQuantity)]),
      }), { emitEvent: false });
    }
    this.displayedProducts.set(products);
    this.formVersion.update(version => version + 1);
  }
}
