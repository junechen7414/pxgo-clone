import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from './app';
import { PurchasePage } from './purchase/pages/purchase-page';
import { SESSION_STORAGE } from './purchase/services/intent-storage';
import { MemoryStorage } from '../../testing/memory-storage';
import { productCatalog } from '../../testing/purchase-data';

const pickingEndpoint = '/api/store/picking-requests';

describe('本機 Angular 入口', () => {
  let fixture: ComponentFixture<App>;
  let http: HttpTestingController;
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    TestBed.configureTestingModule({
      imports: [App], providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: SESSION_STORAGE, useValue: () => storage }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
  });
  afterEach(() => http.verify());

  async function openBuyer(): Promise<PurchasePage> {
    await fixture.whenStable();
    http.expectOne('/api/products').flush(productCatalog());
    await fixture.whenStable();
    return fixture.debugElement.query(By.directive(PurchasePage)).componentInstance;
  }

  async function navigate(name: string): Promise<void> {
    const view: HTMLElement = fixture.nativeElement;
    const button = [...view.querySelectorAll<HTMLButtonElement>('nav button')]
      .find(candidate => candidate.textContent?.trim() === name);
    if (!button) throw new Error(`Missing navigation action: ${name}`);
    button.click();
    await fixture.whenStable();
  }

  function answerStoreList(): void {
    const request = http.expectOne(request => request.url === pickingEndpoint);
    expect(request.request.method).toBe('GET');
    request.flush({ items: [], page: 0, size: 20, hasNext: false });
  }

  it('呈現購買頁並以後端讀取商品，不顯示 CLI 示範頁', async () => {
    await fixture.whenStable();
    http.expectOne('/api/products').flush({ ...productCatalog(), items: [] });
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('h1')?.textContent).toBe('門市購買練習');
    expect(view.textContent).toContain('目前沒有可售商品');
    http.expectNone(request => request.url === pickingEndpoint);
  });

  it.each(['editing', 'confirming', 'uncertain'] as const)(
    '切換門市前後保留同一個購買頁與%s狀態，不清資料或自動POST', async kind => {
      const buyer = await openBuyer();
      const firstRow = buyer.rows.at(0);
      firstRow.controls.selected.setValue(true);
      buyer.select(0);
      firstRow.controls.quantity.setValue(2);
      if (kind !== 'editing') buyer.flow.confirm([{ productId: 101, quantity: 2 }]);
      if (kind === 'uncertain') {
        buyer.flow.submit();
        http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
      }
      await fixture.whenStable();
      const state = buyer.flow.state();
      expect(state.kind).toBe(kind);
      const saved = [...storage.entries];
      const form = buyer.form.getRawValue();
      const readStorage = vi.spyOn(storage, 'getItem');
      const writeStorage = vi.spyOn(storage, 'setItem');
      const clearStorage = vi.spyOn(storage, 'removeItem');
      http.expectNone(request => request.url === pickingEndpoint);

      await navigate('門市待揀');
      answerStoreList();
      await fixture.whenStable();
      const buyerHost: HTMLElement = fixture.debugElement.query(By.directive(PurchasePage)).nativeElement;
      expect(buyerHost.parentElement?.hidden).toBe(true);
      expect(fixture.nativeElement.textContent).toContain('目前沒有待揀要求');
      http.expectNone(request => request.method !== 'GET');

      await navigate('買方購買');
      expect(fixture.debugElement.query(By.directive(PurchasePage)).componentInstance).toBe(buyer);
      expect(buyerHost.parentElement?.hidden).toBe(false);
      expect(buyer.flow.state()).toBe(state);
      expect(buyer.form.getRawValue()).toEqual(form);
      expect([...storage.entries]).toEqual(saved);
      expect(readStorage).not.toHaveBeenCalled();
      expect(writeStorage).not.toHaveBeenCalled();
      expect(clearStorage).not.toHaveBeenCalled();
      http.expectNone('/api/products');
      http.expectNone('/api/purchase-submissions');

      await navigate('門市待揀');
      answerStoreList();
      await fixture.whenStable();
      http.expectNone(request => request.url === pickingEndpoint);
      http.expectNone(request => request.method !== 'GET');
      expect(readStorage).not.toHaveBeenCalled();
      expect(writeStorage).not.toHaveBeenCalled();
      expect(clearStorage).not.toHaveBeenCalled();
    });
});
