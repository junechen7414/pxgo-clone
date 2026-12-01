import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { ApiError, isApiError, isProductList, isReceipt, ProductList, PurchaseIntent,
  PurchaseReceipt, receiptMatches } from '../models/purchase-types';

export type ApiResult<T> =
  | { readonly kind: 'ok'; readonly value: T }
  | { readonly kind: 'error'; readonly status: number; readonly problem: ApiError | null };

/**
 * 少數 HTTP 操作的 interface，不持有意圖、不自動重試。
 * Observable 每次訂閱都可能發出請求；送單只能由流程命令訂閱一次。
 * 泛型不驗證網路資料，因此成功形狀無法辨識時也回 error，由呼叫者保留原意圖。
 * 最多等待15秒以免畫面無限忙碌；取消等待不是資料庫 rollback 或未成立的證據。
 */
@Injectable({ providedIn: 'root' })
export class PurchaseApi {
  private readonly http = inject(HttpClient);

  products(): Observable<ApiResult<ProductList>> {
    return this.http.get<unknown>('/api/products').pipe(
      map(value => isProductList(value) ? { kind: 'ok' as const, value } : this.invalidResponse()),
      timeout(15_000),
      catchError(error => of(this.failure(error))),
    );
  }

  /**
   * @param intent 固定的 key、同意價與本機 scope；不能由此方法另產 key。
   * @returns 首次或重播 receipt，或不能據以推斷未提交的失敗資訊。
   */
  submit(intent: PurchaseIntent): Observable<ApiResult<PurchaseReceipt>> {
    return this.http.post<unknown>('/api/purchase-submissions', intent.request, {
      headers: { 'Idempotency-Key': intent.key, 'Local-Development-Scope': intent.context.scopeToken },
    }).pipe(
      map(value => isReceipt(value) && receiptMatches(value, intent.request)
        ? { kind: 'ok' as const, value } : this.invalidResponse()),
      timeout(15_000),
      catchError(error => of(this.failure(error))),
    );
  }

  /** 唯讀查自己的已知紀錄；404不證明別的開發環境沒有保存。 */
  receipt(intent: PurchaseIntent, id: string): Observable<ApiResult<PurchaseReceipt>> {
    return this.http.get<unknown>(`/api/purchase-submissions/${encodeURIComponent(id)}`).pipe(
      map(value => isReceipt(value) && value.id === id && receiptMatches(value, intent.request)
        ? { kind: 'ok' as const, value } : this.invalidResponse()),
      timeout(15_000),
      catchError(error => of(this.failure(error))),
    );
  }

  private invalidResponse(): ApiResult<never> {
    return { kind: 'error', status: 0, problem: null };
  }

  private failure(error: unknown): ApiResult<never> {
    return error instanceof HttpErrorResponse
      ? { kind: 'error', status: error.status, problem: isApiError(error.error) ? error.error : null }
      : this.invalidResponse();
  }
}
