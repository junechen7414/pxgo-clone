import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PurchasePage } from './purchase-page';
import { SESSION_STORAGE } from '../services/intent-storage';

const catalog = {
  context: { buyerId: 1, scopeToken: '887151c4-6a92-423b-9972-c5044d0bb017' },
  items: [{ productId: 101, name: '畫面測試白米', unitPrice: 80 }],
};

describe('購買畫面（zoneless）', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    const memory = new Map<string, string>();
    TestBed.configureTestingModule({
      imports: [PurchasePage],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: SESSION_STORAGE, useValue: () => ({
          getItem: (key: string) => memory.get(key) ?? null,
          setItem: (key: string, value: string) => memory.set(key, value),
          removeItem: (key: string) => memory.delete(key),
        }) }],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('真正從表單確認後才送單，非同步結果自動更新畫面', async () => {
    const fixture = TestBed.createComponent(PurchasePage);
    await fixture.whenStable();
    http.expectOne('/api/products').flush(catalog);
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('畫面測試白米');
    const selected = view.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    selected.click();
    await fixture.whenStable();
    const quantity = view.querySelector<HTMLInputElement>('input[type=number]')!;
    expect(quantity.disabled).toBe(false);
    quantity.value = '2';
    quantity.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    view.querySelector<HTMLButtonElement>('[data-testid=review]')!.click();
    await fixture.whenStable();
    expect(view.textContent).toContain('確認本次購買要求');
    http.expectNone('/api/purchase-submissions');
    view.querySelector<HTMLButtonElement>('[data-testid=submit]')!.click();
    await fixture.whenStable();
    const request = http.expectOne('/api/purchase-submissions');
    expect(request.request.body.items).toEqual([{ productId: 101, quantity: 2, agreedUnitPrice: 80 }]);
    request.flush({
      id: 'aaf810ab-27c6-4996-a0d9-eefec5239047', submittedAt: '2026-11-30T08:00:00Z',
      items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80, acceptedQuantity: 2,
        acceptedName: '受理快照白米', acceptedUnitPrice: 80, observedUnitPrice: null, reason: null }],
    }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(view.textContent).toContain('首次受理結果');
    expect(view.textContent).toContain('受理快照白米');
    expect(view.textContent).toContain('尚未確認供應');
  });

  it('商品載入自動取現價，不提供額外手動讀價按鈕', async () => {
    const fixture = TestBed.createComponent(PurchasePage);
    await fixture.whenStable();
    http.expectOne('/api/products').flush(catalog);
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).not.toContain('重新讀取現價');
    expect(view.textContent).toContain('畫面測試白米');
    http.expectNone('/api/purchase-submissions');
  });

  it('確認畫面以凍結的同意價顯示各項小計及要求總計，尚不送單', async () => {
    const fixture = TestBed.createComponent(PurchasePage);
    await fixture.whenStable();
    http.expectOne('/api/products').flush({ ...catalog, items: [
      { productId: 101, name: '畫面測試白米', unitPrice: 80 },
      { productId: 102, name: '畫面測試雞蛋', unitPrice: 60 },
    ] });
    await fixture.whenStable();
    fixture.componentInstance.flow.confirm([
      { productId: 101, quantity: 2 }, { productId: 102, quantity: 3 },
    ]);
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('[data-subtotal-product="101"]')?.textContent).toContain('NT$ 160');
    expect(view.querySelector('[data-subtotal-product="102"]')?.textContent).toContain('NT$ 180');
    expect(view.querySelector('[data-testid="confirmation-total"]')?.textContent).toContain('NT$ 340');
    expect(view.textContent).toContain('不是最終應付金額');
    http.expectNone('/api/purchase-submissions');
  });

  it('確認後即使唯讀資料更新，也不重新計價或更動已同意的總計', async () => {
    const fixture = TestBed.createComponent(PurchasePage);
    await fixture.whenStable();
    http.expectOne('/api/products').flush(catalog);
    await fixture.whenStable();
    fixture.componentInstance.flow.confirm([{ productId: 101, quantity: 2 }]);
    await fixture.whenStable();
    fixture.componentInstance.flow.loadProducts();
    http.expectOne('/api/products').flush({ ...catalog,
      items: [{ productId: 101, name: '稍後名稱', unitPrice: 100 }] });
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('[data-subtotal-product="101"]')?.textContent).toContain('NT$ 160');
    expect(view.querySelector('[data-testid="confirmation-total"]')?.textContent).toContain('NT$ 160');
    expect(view.textContent).toContain('畫面測試白米');
    http.expectNone('/api/purchase-submissions');
  });

  it('合法int32件數及單價的乘加超過number安全範圍仍精確顯示', async () => {
    const fixture = TestBed.createComponent(PurchasePage);
    await fixture.whenStable();
    http.expectOne('/api/products').flush({ ...catalog, items: [
      { productId: 101, name: '大數量商品甲', unitPrice: 2_147_483_647 },
      { productId: 102, name: '大數量商品乙', unitPrice: 2_147_483_647 },
    ] });
    await fixture.whenStable();
    fixture.componentInstance.flow.confirm([
      { productId: 101, quantity: 2_147_483_647 },
      { productId: 102, quantity: 2_147_483_647 },
    ]);
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('[data-subtotal-product="101"]')?.textContent)
      .toContain('NT$ 4,611,686,014,132,420,609');
    expect(view.querySelector('[data-testid="confirmation-total"]')?.textContent)
      .toContain('NT$ 9,223,372,028,264,841,218');
    http.expectNone('/api/purchase-submissions');
  });
});
