import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { ApiError, isApiError, isProductList, isReceipt, ProductList, PurchaseIntent,
  PurchaseReceipt, receiptMatches } from '../models/purchase-types';

export type ApiResult<T> =
  | { readonly kind: 'ok'; readonly value: T }
  /** status 0 means no trustworthy HTTP result (invalid body, timeout or non-HTTP transport failure). */
  | { readonly kind: 'error'; readonly status: number; readonly problem: ApiError | null };

const endpoints = { products: '/api/products', submissions: '/api/purchase-submissions' } as const;
const headers = { intentKey: 'Idempotency-Key', developmentScope: 'Local-Development-Scope' } as const;
const responseDeadlineMs = 15_000;

/**
 * 少數HTTP操作的interface，不持有意圖、不自行重試。
 * Observable每次訂閱都可能送出請求；只有流程明確命令訂閱一次。
 * 泛型不驗證JSON，無法辨識的回應仍回error；15秒取消等待不代表交易未提交。
 */
@Injectable({ providedIn: 'root' })
export class PurchaseApi {
  private readonly http = inject(HttpClient);

  products(): Observable<ApiResult<ProductList>> {
    return this.readResponse(this.http.get<unknown>(endpoints.products), isProductList);
  }

  /** @param intent 固定的key／同意內容／scope；本方法不產生key或更新同意價。 */
  submit(intent: PurchaseIntent): Observable<ApiResult<PurchaseReceipt>> {
    return this.readResponse(this.http.post<unknown>(endpoints.submissions, intent.request, {
      headers: { [headers.intentKey]: intent.key, [headers.developmentScope]: intent.context.scopeToken },
    }), (value): value is PurchaseReceipt => isReceipt(value) && receiptMatches(value, intent.request));
  }

  /** 唯讀查自己的已知紀錄；404不證明其他環境沒有保存。 */
  receipt(intent: PurchaseIntent, id: string): Observable<ApiResult<PurchaseReceipt>> {
    return this.readResponse(this.http.get<unknown>(`${endpoints.submissions}/${encodeURIComponent(id)}`),
      (value): value is PurchaseReceipt => isReceipt(value) && value.id === id && receiptMatches(value, intent.request));
  }

  /** Share only decoding/deadline/failure mechanics, not endpoint or purchase rules. No retry operator. */
  private readResponse<T>(request: Observable<unknown>, accepts: (value: unknown) => value is T): Observable<ApiResult<T>> {
    return request.pipe(
      map((value): ApiResult<T> => accepts(value) ? { kind: 'ok', value } : this.invalidResponse()),
      timeout(responseDeadlineMs),
      catchError(error => of(this.failure(error))),
    );
  }

  private invalidResponse(): ApiResult<never> { return { kind: 'error', status: 0, problem: null }; }

  private failure(error: unknown): ApiResult<never> {
    return error instanceof HttpErrorResponse
      ? { kind: 'error', status: error.status, problem: isApiError(error.error) ? error.error : null }
      : this.invalidResponse();
  }
}
