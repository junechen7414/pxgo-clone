import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StorePickingPage } from './store-picking-page';
import { pickingDetail, pickingIds, pickingList, pickingListItem } from '../../../../testing/store-picking-data';

const endpoint = '/api/store/picking-requests';

describe('門市唯讀待揀畫面', () => {
  let fixture: ComponentFixture<StorePickingPage>;
  let http: HttpTestingController;
  let view: HTMLElement;
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StorePickingPage],
      providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StorePickingPage);
    view = fixture.nativeElement;
  });
  afterEach(() => http.verify());

  function listRequest(page = 0) { return http.expectOne(`${endpoint}?page=${page}&size=20`); }
  async function click(name: string): Promise<void> {
    const button = [...view.querySelectorAll<HTMLButtonElement>('button')]
      .find(candidate => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === name);
    if (!button) throw new Error(`Missing action: ${name}`);
    button.click();
    await fixture.whenStable();
  }
  async function loadList(): Promise<void> {
    await fixture.whenStable();
    listRequest().flush(pickingList());
    await fixture.whenStable();
  }

  it('首次啟用只讀一次，顯示本機所有測試買方及未確認供應的限制', async () => {
    await fixture.whenStable();
    expect(view.textContent).toContain('正在讀取待揀清單');
    listRequest().flush(pickingList({ items: [] }));
    await fixture.whenStable();
    expect(view.textContent).toContain('目前沒有待揀要求');
    expect(view.textContent).toContain('所有測試買方');
    expect(view.textContent).toContain('沒有正式認證');
    expect(view.textContent).toContain('尚未確認供應');
    expect(view.querySelector('[aria-labelledby="picking-list-title"]')).not.toBeNull();
    expect(view.textContent).not.toContain('正在讀取待揀清單');
    http.expectNone(request => request.url === endpoint || request.method !== 'GET');
  });

  it('清單錯誤不是空資料，重新整理後可顯示正確結果', async () => {
    await fixture.whenStable();
    listRequest().flush('proxy failure', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('無法讀取待揀清單');
    expect(view.textContent).not.toContain('目前沒有待揀要求');
    await click('重新整理待揀清單');
    listRequest().flush(pickingList());
    await fixture.whenStable();
    expect(view.textContent).toContain(pickingIds.first);
    expect(view.textContent).toContain('買方 2');
    expect(view.querySelector('[role="alert"]')).toBeNull();
  });

  it('可看固定受理快照與較少的有效保留；沒有認領或供應操作', async () => {
    await loadList();
    await click(`查看待揀明細 ${pickingIds.first}`);
    expect(view.textContent).toContain('正在讀取待揀明細');
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush(pickingDetail());
    await fixture.whenStable();
    const region = view.querySelector<HTMLElement>('[aria-labelledby="picking-detail-title"]');
    expect(region?.textContent).toContain('示範白米');
    expect(region?.textContent).toContain('NT$ 80');
    expect(region?.textContent).toContain('有效保留件數');
    const rows = [...(region?.querySelectorAll('tbody tr') ?? [])];
    expect(rows.map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent?.trim())))
      .toEqual([['示範白米', 'NT$ 80', '2', '2'], ['示範雞蛋', 'NT$ 90', '3', '1']]);
    const actions = [...view.querySelectorAll('button')].map(button => button.textContent?.trim());
    expect(actions).not.toContain('確認供應');
    expect(actions).not.toContain('取消');
    expect(actions).not.toContain('認領');
    http.expectNone(request => request.method !== 'GET');
  });

  it('明細404保留清單，與技術讀取失敗的文案分開', async () => {
    await loadList();
    await click(`查看待揀明細 ${pickingIds.first}`);
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush('missing', { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(view.textContent).toContain('目前無此待揀要求');
    expect(view.textContent).toContain('不代表原購買紀錄被刪除或取消');
    expect(view.querySelector('[aria-labelledby="picking-list-title"]')?.textContent).toContain(pickingIds.second);
    await click('重新讀取待揀明細');
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush('failed', { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(view.textContent).toContain('無法讀取待揀明細');
    expect(view.textContent).not.toContain('目前無此待揀要求');
  });

  it('較後頁無資料時仍可返回，不誤稱整個門市都沒有待揀', async () => {
    await fixture.whenStable();
    listRequest().flush(pickingList({ items: Array.from({ length: 20 }, (_, i) => pickingListItem(i + 1)), hasNext: true }));
    await fixture.whenStable();
    await click('下一頁');
    listRequest(1).flush(pickingList({ page: 1, items: [] }));
    await fixture.whenStable();
    expect(view.textContent).toContain('此頁沒有待揀要求');
    expect(view.textContent).not.toContain('目前沒有待揀要求');
    await click('上一頁');
    listRequest().flush(pickingList());
    await fixture.whenStable();
    expect(view.textContent).toContain(pickingIds.first);
  });

  it('inactive不發GET，重新啟用每次只刷新一次，不輪詢', async () => {
    fixture.componentRef.setInput('active', false);
    await fixture.whenStable();
    http.expectNone(request => request.url === endpoint);
    fixture.componentRef.setInput('active', true);
    await fixture.whenStable();
    listRequest().flush(pickingList());
    await fixture.whenStable();
    http.expectNone(request => request.url === endpoint);
    fixture.componentRef.setInput('active', false);
    await fixture.whenStable();
    fixture.componentRef.setInput('active', true);
    await fixture.whenStable();
    listRequest().flush(pickingList());
    await fixture.whenStable();
    http.expectNone(request => request.url === endpoint || request.method !== 'GET');
  });
});
