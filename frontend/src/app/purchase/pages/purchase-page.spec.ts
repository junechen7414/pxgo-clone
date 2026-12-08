import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PurchasePage } from './purchase-page';
import { SESSION_STORAGE } from '../services/intent-storage';
import { MemoryStorage } from '../../../../testing/memory-storage';
import { productCatalog, testIdentity } from '../../../../testing/purchase-data';
import { PurchasePageDriver } from '../../../../testing/purchase-page-driver';
import type { ProductList } from '../models/purchase-types';

describe('購買畫面（zoneless）', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    const storage = new MemoryStorage();
    TestBed.configureTestingModule({
      imports: [PurchasePage],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: SESSION_STORAGE, useValue: () => storage }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function open(catalog: ProductList = productCatalog('畫面測試白米')): Promise<PurchasePageDriver> {
    const driver = new PurchasePageDriver(TestBed.createComponent(PurchasePage));
    await driver.load(http, catalog);
    return driver;
  }

  it('真正從表單確認後才送單，非同步結果自動更新畫面', async () => {
    const page = await open();
    expect(page.view.textContent).toContain('畫面測試白米');
    await page.select();
    expect(page.quantity().disabled).toBe(false);
    await page.enterQuantity('2');
    await page.clickAction('檢視購買要求');
    expect(page.view.textContent).toContain('確認本次購買要求');
    http.expectNone('/api/purchase-submissions');
    await page.clickAction('確認並送出');
    const request = http.expectOne('/api/purchase-submissions');
    expect(request.request.body.items).toEqual([{ productId: 101, quantity: 2, agreedUnitPrice: 80 }]);
    request.flush({
      id: 'aaf810ab-27c6-4996-a0d9-eefec5239047', submittedAt: '2026-11-30T08:00:00Z',
      items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80, acceptedQuantity: 2,
        acceptedName: '受理快照白米', acceptedUnitPrice: 80, observedUnitPrice: null, reason: null }],
    }, { status: 201, statusText: 'Created' });
    await page.fixture.whenStable();
    expect(page.view.textContent).toContain('首次受理結果');
    expect(page.view.textContent).toContain('受理快照白米');
    expect(page.view.textContent).toContain('尚未確認供應');
  });

  it('商品載入自動取現價，不提供額外手動讀價按鈕', async () => {
    const page = await open();
    expect(page.view.textContent).not.toContain('重新讀取現價');
    expect(page.view.textContent).toContain('畫面測試白米');
    http.expectNone('/api/purchase-submissions');
  });

  it('確認畫面以凍結的同意價顯示各項小計及要求總計，尚不送單', async () => {
    const page = await open({ ...productCatalog(), items: [
      { productId: 101, name: '畫面測試白米', unitPrice: 80, availableQuantity: 20 },
      { productId: 102, name: '畫面測試雞蛋', unitPrice: 60, availableQuantity: 3 },
    ] });
    page.fixture.componentInstance.flow.confirm([
      { productId: 101, quantity: 2 }, { productId: 102, quantity: 3 },
    ]);
    await page.fixture.whenStable();
    expect(page.subtotal(101)).toContain('NT$ 160');
    expect(page.subtotal(102)).toContain('NT$ 180');
    expect(page.total).toContain('NT$ 340');
    expect(page.view.textContent).toContain('不是最終應付金額');
    http.expectNone('/api/purchase-submissions');
  });

  it('確認後即使唯讀資料更新，也不重新計價或更動已同意的總計', async () => {
    const page = await open();
    const flow = page.fixture.componentInstance.flow;
    flow.confirm([{ productId: 101, quantity: 2 }]);
    await page.fixture.whenStable();
    flow.loadProducts();
    http.expectOne('/api/products').flush({ ...productCatalog(),
      items: [{ productId: 101, name: '稍後名稱', unitPrice: 100, availableQuantity: 0 }] });
    await page.fixture.whenStable();
    expect(page.subtotal(101)).toContain('NT$ 160');
    expect(page.total).toContain('NT$ 160');
    expect(page.view.textContent).toContain('畫面測試白米');
    http.expectNone('/api/purchase-submissions');
  });

  it('輸入999999超過可用量時立即就地提示，不等blur或確認也不截短輸入', async () => {
    const page = await open({ ...productCatalog(),
      items: [{ productId: 101, name: '畫面測試白米', unitPrice: 80, availableQuantity: 1 }] });
    expect(page.view.textContent).toContain('目前最多可選 1 件');
    await page.select();
    const quantity = page.quantity();
    expect(quantity.max).toBe('1');
    await page.enterQuantity('999999');
    expect(quantity.value).toBe('999999');
    expect(quantity.getAttribute('aria-invalid')).toBe('true');
    expect(page.error?.textContent).toContain('目前最多可選 1 件');
    expect(page.fixture.componentInstance.flow.state().kind).toBe('editing');
    await page.clickAction('檢視購買要求');
    expect(page.fixture.componentInstance.flow.state().kind).toBe('editing');
    http.expectNone('/api/purchase-submissions');
    await page.enterQuantity('1');
    expect(page.error).toBeNull();
    quantity.stepUp();
    quantity.dispatchEvent(new Event('input', { bubbles: true }));
    expect(quantity.value).toBe('1');
    await page.clickAction('檢視購買要求');
    expect(page.fixture.componentInstance.flow.state().kind).toBe('confirming');
  });

  it('沒有庫存時未操作前就可見缺貨，選取與件數停用且不顯示可買1件', async () => {
    const page = await open({ ...productCatalog(),
      items: [{ productId: 101, name: '畫面測試白米', unitPrice: 80, availableQuantity: 0 }] });
    expect(page.view.textContent).toContain('暫無庫存');
    expect(page.selection().disabled).toBe(true);
    expect(page.quantity().disabled).toBe(true);
    expect(page.quantity().value).toBe('');
    expect(page.error).toBeNull();
    http.expectNone('/api/purchase-submissions');
  });

  it('明確開始新一輪測試會重建未選取表單，不沿用上一輪勾選', async () => {
    const page = await open();
    await page.select();
    await page.clickAction('檢視購買要求');
    await page.clickAction('確認並送出');
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    page.fixture.componentInstance.flow.loadProducts();
    http.expectOne('/api/products').flush({ ...productCatalog(),
      context: { buyerId: 1, scopeToken: testIdentity.rotatedScope } });
    await page.fixture.whenStable();
    expect(page.view.textContent).toContain('這是上一輪的測試資料');
    await page.clickAction('開始新一輪測試');
    expect(page.selection().checked).toBe(false);
    expect(page.quantity().value).toBe('1');
    expect(page.view.textContent).not.toContain('這是上一輪的測試資料');
    http.expectNone('/api/purchase-submissions');
  });

  it('每個商品以穩定名稱分組，選取與件數保有各自標籤', async () => {
    const page = await open();
    const group = page.view.querySelector('fieldset');
    expect(group?.querySelector('legend')?.textContent).toContain('畫面測試白米');
    expect(page.selection().labels?.[0]?.textContent?.trim()).toBe('選擇此商品');
    expect(page.quantity().labels?.[0]?.textContent?.trim()).toBe('件數');
    expect(page.selection().getAttribute('aria-describedby')).toBe('stock-101');
  });

  it('顯示未知錯誤碼與欄位時仍有安全可讀的fallback', async () => {
    const driver = await open();
    const page = driver.fixture.componentInstance;
    expect(page.reasonText(null)).toBe('已受理・帳面保留');
    expect(page.reasonText('FUTURE_REASON')).toBe('本次未受理，原因請洽門市');
    expect(page.reasonText('constructor')).toBe('本次未受理，原因請洽門市');
    expect(page.errorSummary('constructor')).toBe('目前無法完成操作，請保留原意圖並確認結果。');
    expect(page.fieldText({ field: 'unknown', code: 'constructor', message: 'ignored wire copy' }))
      .toBe('此欄位內容無效，請檢查');
    page.flow.confirm([{ productId: 101, quantity: 2 }]);
    page.flow.submit();
    http.expectOne('/api/purchase-submissions').flush({ code: 'INVALID_REQUEST', message: 'invalid', errors: null },
      { status: 400, statusText: 'Bad Request' });
    expect(page.fieldLabel('items[0].quantity')).toBe('畫面測試白米・件數');
    expect(page.fieldLabel('items[0].agreedUnitPrice')).toBe('畫面測試白米・同意價');
    expect(page.fieldLabel('items[99].quantity')).toBe('商品清單');
    expect(page.fieldLabel('constructor')).toBe('商品清單');
  });

  it('複製回饋屬於頁面局部狀態，不覆蓋流程通知', async () => {
    const driver = await open();
    const page = driver.fixture.componentInstance;
    page.flow.confirm([{ productId: 101, quantity: 2 }]);
    page.flow.submit();
    http.expectOne('/api/purchase-submissions').error(new ProgressEvent('error'));
    const state = page.flow.state();
    if (state.kind !== 'uncertain') throw new Error('Expected a preserved uncertain intent');
    const originalNotice = page.flow.notice();
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      await page.copyIntent(state.intent);
      await driver.fixture.whenStable();
      expect(writeText).toHaveBeenCalledWith(JSON.stringify(state.intent, null, 2));
      expect(page.flow.notice()).toBe(originalNotice);
      expect(driver.view.textContent).toContain('已複製原意圖');
      writeText.mockRejectedValueOnce(new Error('Clipboard blocked'));
      await page.copyIntent(state.intent);
      await driver.fixture.whenStable();
      expect(page.flow.notice()).toBe(originalNotice);
      expect(driver.view.textContent).toContain('無法使用剪貼簿');
      http.expectNone('/api/purchase-submissions');
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('合法int32件數及單價的乘加超過number安全範圍仍精確顯示', async () => {
    const page = await open({ ...productCatalog(), items: [
      { productId: 101, name: '大數量商品甲', unitPrice: 2_147_483_647, availableQuantity: 2_147_483_647 },
      { productId: 102, name: '大數量商品乙', unitPrice: 2_147_483_647, availableQuantity: 2_147_483_647 },
    ] });
    page.fixture.componentInstance.flow.confirm([
      { productId: 101, quantity: 2_147_483_647 }, { productId: 102, quantity: 2_147_483_647 },
    ]);
    await page.fixture.whenStable();
    expect(page.subtotal(101)).toContain('NT$ 4,611,686,014,132,420,609');
    expect(page.total).toContain('NT$ 9,223,372,028,264,841,218');
    http.expectNone('/api/purchase-submissions');
  });
});
