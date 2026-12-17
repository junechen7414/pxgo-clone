import type {
  StorePickingDetail, StorePickingDetailItem, StorePickingList, StorePickingListItem,
} from '../src/app/store-picking/models/store-picking-types';

/** Fixed ids keep failures readable; specs assert these same literals, never a value derived by the code under test. */
export const pickingIds = {
  first: '4f8c5d2e-1a6b-4c3d-9e7f-0a1b2c3d4e5f',
  second: '9b1d7e3a-5c2f-4a8b-8d6e-1f3a5c7e9b2d',
  unknown: 'c0ffee00-0000-4000-8000-000000000001',
} as const;

/** A valid list row whose id comes from `sequence`, for cases that need many or deliberately repeated rows. */
export function pickingListItem(sequence: number, patch: Partial<StorePickingListItem> = {}): StorePickingListItem {
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    buyerId: 1, submittedAt: '2026-11-30T08:00:00Z', pendingItemCount: 1,
    ...patch,
  };
}

/** Each caller owns a fresh graph; one spec cannot mutate another spec's arrange data. */
export function pickingList(patch: Partial<StorePickingList> = {}): StorePickingList {
  return {
    items: [
      { id: pickingIds.first, buyerId: 1, submittedAt: '2026-11-30T08:00:00Z', pendingItemCount: 2 },
      { id: pickingIds.second, buyerId: 2, submittedAt: '2026-11-30T08:05:30.123456Z', pendingItemCount: 1 },
    ],
    page: 0, size: 20, hasNext: false,
    ...patch,
  };
}

export function pickingDetailItem(productId: number, patch: Partial<StorePickingDetailItem> = {}): StorePickingDetailItem {
  return { productId, acceptedName: `商品${productId}`, acceptedUnitPrice: 50, acceptedQuantity: 2, reservedQuantity: 2, ...patch };
}

/** The first request's detail: one line fully reserved, one whose current reservation is below what was accepted. */
export function pickingDetail(patch: Partial<StorePickingDetail> = {}): StorePickingDetail {
  return {
    id: pickingIds.first, buyerId: 1, submittedAt: '2026-11-30T08:00:00Z',
    items: [
      { productId: 101, acceptedName: '示範白米', acceptedUnitPrice: 80, acceptedQuantity: 2, reservedQuantity: 2 },
      { productId: 104, acceptedName: '示範雞蛋', acceptedUnitPrice: 90, acceptedQuantity: 3, reservedQuantity: 1 },
    ],
    ...patch,
  };
}
