import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StorePickingFlow } from './store-picking-flow';
import { pickingDetail, pickingIds, pickingList, pickingListItem } from '../../../../testing/store-picking-data';

const endpoint = '/api/store/picking-requests';

describe('門市待揀頁面流程', () => {
  let flow: StorePickingFlow;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), StorePickingFlow] });
    flow = TestBed.inject(StorePickingFlow);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function listRequest(page = 0): TestRequest { return http.expectOne(`${endpoint}?page=${page}&size=20`); }
  function openList(): void {
    flow.activate();
    listRequest().flush(pickingList());
  }
  function openDetail(): void {
    openList();
    flow.select(pickingIds.first);
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush(pickingDetail());
  }

  it('建立實例不發送請求；明確啟用後區分載入與空資料', () => {
    expect(flow.listState()).toEqual({ kind: 'idle' });
    http.expectNone(request => request.url === endpoint);
    flow.activate();
    expect(flow.listState()).toEqual({ kind: 'loading' });
    listRequest().flush(pickingList({ items: [] }));
    expect(flow.listState()).toEqual({ kind: 'empty' });
    expect(flow.canPreviousPage()).toBe(false);
    expect(flow.canNextPage()).toBe(false);
    http.expectNone(request => request.method !== 'GET');
  });

  it('讀取失敗不是空資料，只有手動重新整理才再查一次', () => {
    flow.activate();
    listRequest().flush('failure', { status: 500, statusText: 'Error' });
    expect(flow.listState()).toEqual({ kind: 'error', status: 500 });
    http.expectNone(request => request.url === endpoint);
    flow.refresh();
    expect(flow.listState()).toEqual({ kind: 'loading' });
    listRequest().flush(pickingList());
    expect(flow.listState()).toEqual({ kind: 'ready', list: pickingList() });
  });

  it('翻頁受hasNext控制，較後空頁仍可返回，換頁清除舊明細', () => {
    flow.activate();
    listRequest().flush(pickingList({ items: Array.from({ length: 20 }, (_, i) => pickingListItem(i + 1)), hasNext: true }));
    expect(flow.canNextPage()).toBe(true);
    flow.select('00000000-0000-4000-8000-000000000001');
    const oldDetail = http.expectOne(`${endpoint}/00000000-0000-4000-8000-000000000001`);
    flow.nextPage();
    expect(oldDetail.cancelled).toBe(true);
    expect(flow.selectedId()).toBeNull();
    expect(flow.detailState()).toEqual({ kind: 'none' });
    listRequest(1).flush(pickingList({ page: 1, items: [] }));
    expect(flow.page()).toBe(1);
    expect(flow.listState()).toEqual({ kind: 'empty' });
    expect(flow.canPreviousPage()).toBe(true);
    flow.nextPage();
    http.expectNone(`${endpoint}?page=2&size=20`);
    flow.previousPage();
    listRequest().flush(pickingList());
    expect(flow.page()).toBe(0);
  });

  it('再次刷新取消較早清單請求，不讓舊結果覆蓋新結果', () => {
    flow.activate();
    const old = listRequest();
    flow.refresh();
    expect(old.cancelled).toBe(true);
    listRequest().flush(pickingList());
    expect(flow.listState()).toEqual({ kind: 'ready', list: pickingList() });
  });

  it('快速選取不同ID取消前次明細，最後選取者才可更新畫面', () => {
    openList();
    flow.select(pickingIds.first);
    const old = http.expectOne(`${endpoint}/${pickingIds.first}`);
    flow.select(pickingIds.second);
    expect(old.cancelled).toBe(true);
    expect(flow.detailState()).toEqual({ kind: 'loading', id: pickingIds.second });
    const detail = pickingDetail({ id: pickingIds.second, buyerId: 2 });
    http.expectOne(`${endpoint}/${pickingIds.second}`).flush(detail);
    expect(flow.selectedId()).toBe(pickingIds.second);
    expect(flow.detailState()).toEqual({ kind: 'ready', detail });
  });

  it('404明細不抹掉已載清單，也不冒充供應完成或取消', () => {
    openList();
    flow.select(pickingIds.first);
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush('missing', { status: 404, statusText: 'Not Found' });
    expect(flow.detailState()).toEqual({ kind: 'not-found', id: pickingIds.first });
    expect(flow.listState()).toEqual({ kind: 'ready', list: pickingList() });
  });

  it('明細重新讀取失敗時不把舊資料冒充最新，可單獨重讀', () => {
    openDetail();
    flow.refreshDetail();
    expect(flow.detailState()).toEqual({ kind: 'loading', id: pickingIds.first });
    http.expectOne(`${endpoint}/${pickingIds.first}`).error(new ProgressEvent('error'));
    expect(flow.detailState()).toEqual({ kind: 'error', id: pickingIds.first, status: 0 });
    flow.refreshDetail();
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush(pickingDetail());
    expect(flow.detailState()).toEqual({ kind: 'ready', detail: pickingDetail() });
    http.expectNone(request => request.url === endpoint);
  });

  it('重新切入刷新清單與仍選中的明細，不輪詢或自動POST', () => {
    openDetail();
    flow.activate();
    listRequest().flush(pickingList());
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush(pickingDetail());
    expect(flow.detailState()).toEqual({ kind: 'ready', detail: pickingDetail() });
    http.expectNone(request => request.url.startsWith(endpoint) || request.method === 'POST');
  });

  it('只允許選取目前成功清單內的要求', () => {
    flow.select(pickingIds.unknown);
    openList();
    flow.select(pickingIds.unknown);
    http.expectNone(`${endpoint}/${pickingIds.unknown}`);
    expect(flow.selectedId()).toBeNull();
  });

  it('銷毀頁面流程時取消尚未完成的GET', () => {
    flow.activate();
    const waiting = listRequest();
    TestBed.resetTestingModule();
    expect(waiting.cancelled).toBe(true);
  });
});
