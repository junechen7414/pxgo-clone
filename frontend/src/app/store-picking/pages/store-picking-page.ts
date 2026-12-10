import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, untracked } from '@angular/core';
import { StorePickingFlow } from '../services/store-picking-flow';

/** Local read-only view, activated by the root navigation and retained while the buyer page is shown. */
@Component({
  selector: 'app-store-picking-page',
  imports: [DatePipe, DecimalPipe],
  providers: [StorePickingFlow],
  templateUrl: './store-picking-page.html',
  styleUrl: './store-picking-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorePickingPage {
  readonly active = input(true);
  protected readonly flow = inject(StorePickingFlow);

  constructor() {
    effect(() => {
      if (this.active()) untracked(() => this.flow.activate());
    });
  }
}
