import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { DEFAULT_PAGE_SIZE, isStorePickingDetail, isStorePickingList,
  type StorePickingDetail, type StorePickingList } from '../models/store-picking-types';

export type PickingResult<T> = { readonly kind: 'ok'; readonly value: T }
  | { readonly kind: 'error'; readonly status: number };
export type PickingDetailResult = PickingResult<StorePickingDetail> | { readonly kind: 'not-found' };
const endpoint = '/api/store/picking-requests';
const deadlineMs = 15_000;

/** GET-only interface; no buyer intent, authentication claim, storage, automatic retry or mutation. */
@Injectable({ providedIn: 'root' })
export class StorePickingApi {
  private readonly http = inject(HttpClient);

  /** A successful HTTP status is not enough: the data must match the requested page and consumed contract. */
  list(page = 0, size = DEFAULT_PAGE_SIZE): Observable<PickingResult<StorePickingList>> {
    return this.http.get<unknown>(endpoint, { params: { page, size } }).pipe(
      map((value): PickingResult<StorePickingList> => isStorePickingList(value) && value.page === page && value.size === size
        ? { kind: 'ok', value } : { kind: 'error', status: 0 }),
      timeout(deadlineMs),
      catchError(error => of({ kind: 'error' as const, status: this.status(error) })),
    );
  }

  /** Only 404 means no current pending detail; it says nothing about deletion, cancellation or supply. */
  detail(id: string): Observable<PickingDetailResult> {
    return this.http.get<unknown>(`${endpoint}/${encodeURIComponent(id)}`).pipe(
      map((value): PickingDetailResult => isStorePickingDetail(value) && value.id === id
        ? { kind: 'ok', value } : { kind: 'error', status: 0 }),
      timeout(deadlineMs),
      catchError(error => {
        const status = this.status(error);
        return of<PickingDetailResult>(status === 404 ? { kind: 'not-found' } : { kind: 'error', status });
      }),
    );
  }

  private status(error: unknown): number { return error instanceof HttpErrorResponse ? error.status : 0; }
}
