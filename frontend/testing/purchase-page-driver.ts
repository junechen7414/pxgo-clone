import type { ComponentFixture } from '@angular/core/testing';
import type { HttpTestingController } from '@angular/common/http/testing';
import type { PurchasePage } from '../src/app/purchase/pages/purchase-page';
import type { ProductList } from '../src/app/purchase/models/purchase-types';

const elements = {
  product: (id: number) => `fieldset[data-product-id="${id}"]`,
  selection: 'input[type=checkbox]',
  quantity: 'input[type=number]',
  fieldError: '[id^="quantity-error-"]',
  subtotal: (id: number) => `[data-subtotal-product="${id}"]`,
  total: '[data-testid="confirmation-total"]',
} as const;

/** TestBed uses DOM events, not Playwright locators; keep that mechanical wiring out of each case. */
export class PurchasePageDriver {
  readonly view: HTMLElement;

  constructor(readonly fixture: ComponentFixture<PurchasePage>) { this.view = fixture.nativeElement; }

  async load(http: HttpTestingController, catalog: ProductList): Promise<void> {
    await this.fixture.whenStable();
    http.expectOne('/api/products').flush(catalog);
    await this.fixture.whenStable();
  }

  selection(id = 101): HTMLInputElement { return this.requiredInput(id, elements.selection); }
  quantity(id = 101): HTMLInputElement { return this.requiredInput(id, elements.quantity); }
  get error(): Element | null { return this.view.querySelector(elements.fieldError); }
  get total(): string | null { return this.view.querySelector(elements.total)?.textContent ?? null; }
  subtotal(id: number): string | null { return this.view.querySelector(elements.subtotal(id))?.textContent ?? null; }

  async select(id = 101): Promise<void> {
    this.selection(id).click();
    await this.fixture.whenStable();
  }

  async enterQuantity(value: string, id = 101): Promise<void> {
    const quantity = this.quantity(id);
    quantity.value = value;
    quantity.dispatchEvent(new Event('input', { bubbles: true }));
    await this.fixture.whenStable();
  }

  async clickAction(name: string): Promise<void> {
    const buttons = [...this.view.querySelectorAll<HTMLButtonElement>('button')]
      .filter(button => button.textContent?.trim() === name);
    if (buttons.length !== 1) throw new Error(`Expected one action “${name}”, found ${buttons.length}`);
    buttons[0]?.click();
    await this.fixture.whenStable();
  }

  private requiredInput(id: number, selector: string): HTMLInputElement {
    const input = this.view.querySelector<HTMLInputElement>(`${elements.product(id)} ${selector}`);
    if (!input) throw new Error(`Missing product ${id} input ${selector}`);
    return input;
  }
}
