import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StorePickingApi } from './store-picking-api';
import { pickingDetail, pickingIds, pickingList } from '../../../../testing/store-picking-data';

const endpoint = '/api/store/picking-requests';

describe('門市唯讀 HTTP', () => {
  let api: StorePickingApi;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(StorePickingApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('讀清單時帶明確分頁，不帶購買 key 或 scope', () => {
    let result: unknown;
    api.list().subscribe(value => { result = value; });
    const request = http.expectOne(`${endpoint}?page=0&size=20`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.keys()).toEqual([]);
    request.flush(pickingList());
    expect(result).toEqual({ kind: 'ok', value: pickingList() });
    http.expectNone(request => request.method !== 'GET');
  });

  it.each([
    '<html>failure</html>', pickingList({ page: 1 }), pickingList({ size: 19 }),
  ])('200但未知JSON或不同分頁不能當有效清單', body => {
    let result: unknown;
    api.list().subscribe(value => { result = value; });
    http.expectOne(`${endpoint}?page=0&size=20`).flush(body);
    expect(result).toEqual({ kind: 'error', status: 0 });
  });

  it('明細回應必須屬於選定ID，形狀有效也不能張冠李戴', () => {
    let result: unknown;
    api.detail(pickingIds.first).subscribe(value => { result = value; });
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush(pickingDetail({ id: pickingIds.second }));
    expect(result).toEqual({ kind: 'error', status: 0 });
  });

  it('接受真實形狀的受理快照與有效保留明細', () => {
    let result: unknown;
    api.detail(pickingIds.first).subscribe(value => { result = value; });
    const request = http.expectOne(`${endpoint}/${pickingIds.first}`);
    expect(request.request.method).toBe('GET');
    request.flush(pickingDetail());
    expect(result).toEqual({ kind: 'ok', value: pickingDetail() });
  });

  it('只有明細404是目前查無待揀；不要求框架錯誤皆為ApiError', () => {
    let detail: unknown;
    let list: unknown;
    api.detail(pickingIds.first).subscribe(value => { detail = value; });
    http.expectOne(`${endpoint}/${pickingIds.first}`).flush('not found', { status: 404, statusText: 'Not Found' });
    api.list().subscribe(value => { list = value; });
    http.expectOne(`${endpoint}?page=0&size=20`).flush('not found', { status: 404, statusText: 'Not Found' });
    expect(detail).toEqual({ kind: 'not-found' });
    expect(list).toEqual({ kind: 'error', status: 404 });
  });

  it.each([0, 400, 500, 503])('技術或輸入失敗%s不可當成空資料，也不重試', status => {
    let result: unknown;
    api.detail(pickingIds.first).subscribe(value => { result = value; });
    const request = http.expectOne(`${endpoint}/${pickingIds.first}`);
    if (status === 0) request.error(new ProgressEvent('error'));
    else request.flush('unavailable', { status, statusText: 'Unavailable' });
    expect(result).toEqual({ kind: 'error', status });
    http.expectNone(request => request.url.startsWith(endpoint));
  });

  it('15秒逾時取消GET、不自動重試、不產生POST', () => {
    vi.useFakeTimers();
    try {
      let result: unknown;
      api.list().subscribe(value => { result = value; });
      const request = http.expectOne(`${endpoint}?page=0&size=20`);
      vi.advanceTimersByTime(15_000);
      expect(result).toEqual({ kind: 'error', status: 0 });
      expect(request.cancelled).toBe(true);
      http.expectNone(request => request.url.startsWith(endpoint) || request.method === 'POST');
    } finally { vi.useRealTimers(); }
  });
});
