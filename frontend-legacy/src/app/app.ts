import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { PurchasePage } from './purchase/pages/purchase-page';
import { StorePickingPage } from './store-picking/pages/store-picking-page';

/** Local view navigation, not a role switch; keep the buyer page and its intent alive while viewing store work. */
@Component({
  selector: 'app-root',
  imports: [PurchasePage, StorePickingPage],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  readonly view = signal<'buyer' | 'store'>('buyer');
  readonly storeOpened = signal(false);

  showBuyer(): void { this.view.set('buyer'); }

  /** Construct the store page lazily once, then retain both pages when switching. No purchasing command is run. */
  showStore(): void {
    this.storeOpened.set(true);
    this.view.set('store');
  }
}
