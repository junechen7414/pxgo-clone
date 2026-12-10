import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { DEFAULT_PAGE_SIZE, type StorePickingDetail, type StorePickingList } from '../models/store-picking-types';
import { StorePickingApi } from './store-picking-api';

export type PickingListState =
  | { readonly kind: 'idle' | 'loading' | 'empty' }
  | { readonly kind: 'ready'; readonly list: StorePickingList }
  | { readonly kind: 'error'; readonly status: number };
export type PickingDetailState =
  | { readonly kind: 'none' }
  | { readonly kind: 'loading' | 'not-found'; readonly id: string }
  | { readonly kind: 'ready'; readonly detail: StorePickingDetail }
  | { readonly kind: 'error'; readonly id: string; readonly status: number };

/** Page-scoped GET coordination. A new selection cancels the old read; no purchasing or storage operation is available. */
@Injectable()
export class StorePickingFlow {
  private readonly api = inject(StorePickingApi);
  private readonly currentList = signal<PickingListState>({ kind: 'idle' });
  private readonly currentDetail = signal<PickingDetailState>({ kind: 'none' });
  private readonly currentPage = signal(0);
  private readonly currentId = signal<string | null>(null);
  private listRead: Subscription | undefined;
  private detailRead: Subscription | undefined;

  readonly size = DEFAULT_PAGE_SIZE;
  readonly listState = this.currentList.asReadonly();
  readonly detailState = this.currentDetail.asReadonly();
  readonly page = this.currentPage.asReadonly();
  readonly selectedId = this.currentId.asReadonly();
  readonly canPreviousPage = computed(() => this.page() > 0 && this.listState().kind !== 'loading');
  readonly canNextPage = computed(() => {
    const state = this.listState();
    return state.kind === 'ready' && state.list.hasNext;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.listRead?.unsubscribe();
      this.detailRead?.unsubscribe();
    });
  }

  /** First entry and each later re-entry perform one refresh, without polling or creating a new flow. */
  activate(): void { this.refresh(); }

  /** Old successful data is replaced by loading, never presented as a new snapshot while its GET is pending or failed. */
  refresh(): void {
    this.loadList();
    this.refreshDetail();
  }

  previousPage(): void {
    if (this.canPreviousPage()) this.changePage(this.page() - 1);
  }

  nextPage(): void {
    if (this.canNextPage()) this.changePage(this.page() + 1);
  }

  /** Select only an item in the current successful list. The detail must independently match this ID. */
  select(id: string): void {
    const state = this.listState();
    if (state.kind !== 'ready' || !state.list.items.some(item => item.id === id)) return;
    this.currentId.set(id);
    this.loadDetail(id);
  }

  /** Re-read a selected detail even after 404; that outcome does not imply cancellation or deletion. */
  refreshDetail(): void {
    const id = this.selectedId();
    if (id !== null) this.loadDetail(id);
  }

  private changePage(page: number): void {
    this.detailRead?.unsubscribe();
    this.currentId.set(null);
    this.currentDetail.set({ kind: 'none' });
    this.currentPage.set(page);
    this.loadList();
  }

  private loadList(): void {
    this.listRead?.unsubscribe();
    this.currentList.set({ kind: 'loading' });
    this.listRead = this.api.list(this.page(), this.size).subscribe(result => {
      if (result.kind === 'error') this.currentList.set(result);
      else this.currentList.set(result.value.items.length === 0
        ? { kind: 'empty' } : { kind: 'ready', list: result.value });
    });
  }

  private loadDetail(id: string): void {
    this.detailRead?.unsubscribe();
    this.currentDetail.set({ kind: 'loading', id });
    this.detailRead = this.api.detail(id).subscribe(result => {
      if (result.kind === 'ok') this.currentDetail.set({ kind: 'ready', detail: result.value });
      else this.currentDetail.set({ ...result, id });
    });
  }
}
