import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PurchasePage } from './purchase/pages/purchase-page';

/** Client-only 根入口；購買狀態由頁面實例擁有，不預建路由或全域 store。 */
@Component({
  selector: 'app-root',
  imports: [PurchasePage],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
