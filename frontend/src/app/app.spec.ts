import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('本機 Angular 入口', () => {
  it('呈現購買頁並以後端讀取商品，不顯示 CLI 示範頁', async () => {
    TestBed.configureTestingModule({
      imports: [App], providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/products').flush({
      context: { buyerId: 1, scopeToken: '887151c4-6a92-423b-9972-c5044d0bb017' }, items: [],
    });
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('h1')?.textContent).toBe('門市購買練習');
    expect(view.textContent).toContain('目前沒有可售商品');
    http.verify();
  });
});
