import { Component, signal } from '@angular/core';

/** 商品查詢的 Angular 學習起點；目前只呈現初始狀態，不自動發請求。 */
@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly message = signal('尚未載入商品');
}
