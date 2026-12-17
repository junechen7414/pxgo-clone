/** Read-only local store data. A pending item is accepted and still reserved, never a supply guarantee. */
export interface StorePickingListItem {
  readonly id: string;
  readonly buyerId: number;
  readonly submittedAt: string;
  readonly pendingItemCount: number;
}
export interface StorePickingList {
  readonly items: readonly StorePickingListItem[];
  readonly page: number;
  readonly size: number;
  readonly hasNext: boolean;
}
export interface StorePickingDetailItem {
  readonly productId: number;
  readonly acceptedName: string;
  readonly acceptedUnitPrice: number;
  readonly acceptedQuantity: number;
  readonly reservedQuantity: number;
}
export interface StorePickingDetail {
  readonly id: string;
  readonly buyerId: number;
  readonly submittedAt: string;
  readonly items: readonly StorePickingDetailItem[];
}

export const DEFAULT_PAGE_SIZE = 20;
const integerMax = 2_147_483_647;
const maximumItems = 100;
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;
const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;

/** Accept only the consumed JSON contract; unknown or inconsistent data is a failure, not an empty page. */
export function isStorePickingList(value: unknown): value is StorePickingList {
  if (!record(value) || !Number.isInteger(value['page']) || typeof value['page'] !== 'number'
      || value['page'] < 0 || value['page'] > integerMax || !positive(value['size']) || value['size'] > 100
      || value['page'] * value['size'] > integerMax || typeof value['hasNext'] !== 'boolean'
      || !Array.isArray(value['items'])) return false;
  const items: unknown[] = value['items'];
  if (items.length > value['size'] || (value['hasNext'] && items.length !== value['size'])
      || !items.every(isListItem)) return false;
  return new Set(items.map(item => item.id)).size === items.length;
}

/** Validate saved names/prices and current positive reservations independently from the immutable buyer receipt. */
export function isStorePickingDetail(value: unknown): value is StorePickingDetail {
  if (!identity(value) || !Array.isArray(value['items'])) return false;
  const items: unknown[] = value['items'];
  if (items.length < 1 || items.length > maximumItems || !items.every(isDetailItem)) return false;
  return new Set(items.map(item => item.productId)).size === items.length;
}

function isListItem(value: unknown): value is StorePickingListItem {
  return identity(value) && positive(value['pendingItemCount']) && value['pendingItemCount'] <= maximumItems;
}
function isDetailItem(value: unknown): value is StorePickingDetailItem {
  return record(value) && positive(value['productId']) && typeof value['acceptedName'] === 'string'
    && value['acceptedName'].trim().length > 0 && positive(value['acceptedUnitPrice'])
    && positive(value['acceptedQuantity']) && positive(value['reservedQuantity'])
    && value['reservedQuantity'] <= value['acceptedQuantity'];
}
function identity(value: unknown): value is Record<string, unknown> & { id: string; buyerId: number; submittedAt: string } {
  return record(value) && typeof value['id'] === 'string' && uuid.test(value['id'])
    && positive(value['buyerId']) && isInstant(value['submittedAt']);
}
function isInstant(value: unknown): value is string {
  if (typeof value !== 'string' || !instant.test(value)) return false;
  const time = Date.parse(value);
  // Date.parse can normalize impossible dates. Keep nanosecond input, but reject a changed calendar date/time.
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
}

// Deliberately self-contained: this decoder also runs in Node's native .ts HTTP gate, without Angular's resolver.
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= integerMax;
}
