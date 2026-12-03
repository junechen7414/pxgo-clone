/**
 * 本畫面消費的 HTTP 型別；當前契約仍以後端產生的 OpenAPI 為準。
 * 不產生 SDK；網路與儲存輸入必須先經形狀檢查，不能只靠 TypeScript 斷言。
 */
export interface DevelopmentContext {
  readonly buyerId: number;
  readonly scopeToken: string;
}

export interface Product {
  readonly productId: number;
  readonly name: string;
  readonly unitPrice: number;
  /** 讀取當下的帳面量減保留量，只供新要求選量，送單仍須重新檢查。 */
  readonly availableQuantity: number;
}

export interface ProductList {
  readonly context: DevelopmentContext;
  readonly items: readonly Product[];
}

export interface RequestedItem {
  readonly productId: number;
  readonly quantity: number;
  readonly agreedUnitPrice: number;
}

export interface PurchaseRequest {
  readonly items: readonly RequestedItem[];
}

export interface ReceiptItem extends RequestedItem {
  readonly acceptedQuantity: number;
  /** 未知的新原因仍視為排除，不誤認為受理。 */
  readonly reason: string | null;
  readonly acceptedName: string | null;
  readonly acceptedUnitPrice: number | null;
  readonly observedUnitPrice: number | null;
}

export interface PurchaseReceipt {
  readonly id: string;
  readonly submittedAt: string;
  readonly items: readonly ReceiptItem[];
}

export interface FieldProblem {
  readonly field: string;
  readonly code: string;
  readonly message: string;
}

export interface ApiError {
  readonly code: string;
  readonly message: string;
  readonly errors: readonly FieldProblem[] | null;
}

/** 確認畫面的固定內容；顯示名稱不會放入 HTTP request。 */
export interface ConfirmedPurchase {
  readonly context: DevelopmentContext;
  readonly request: PurchaseRequest;
  readonly names: Readonly<Record<number, string>>;
}

/** 一個 key 永遠綁這一份內容；技術失敗不得換 key 或更新同意價。 */
export interface PurchaseIntent extends ConfirmedPurchase {
  readonly key: string;
}

export const INTEGER_MAX = 2_147_483_647;
export const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= INTEGER_MAX;
}

export function isContext(value: unknown): value is DevelopmentContext {
  return isRecord(value) && isPositiveInteger(value['buyerId'])
    && typeof value['scopeToken'] === 'string' && UUID.test(value['scopeToken']);
}

export function isRequest(value: unknown): value is PurchaseRequest {
  if (!isRecord(value) || !Array.isArray(value['items'])) return false;
  const items: unknown[] = value['items'];
  return items.length >= 1 && items.length <= 100
    && items.every(item => isRecord(item) && isPositiveInteger(item['productId'])
      && isPositiveInteger(item['quantity']) && isPositiveInteger(item['agreedUnitPrice']))
    && new Set(items.map(item => (item as RequestedItem).productId)).size === items.length;
}

/** 只接受可供畫面安全使用的商品資料，不將格式不明的回應當作空清單。 */
export function isProductList(value: unknown): value is ProductList {
  return isRecord(value) && isContext(value['context']) && Array.isArray(value['items'])
    && value['items'].every((item: unknown) => isRecord(item)
      && isPositiveInteger(item['productId']) && typeof item['name'] === 'string'
      && item['name'].trim().length > 0 && isPositiveInteger(item['unitPrice'])
      && (item['availableQuantity'] === 0 || isPositiveInteger(item['availableQuantity'])))
    && new Set(value['items'].map((item: Product) => item.productId)).size === value['items'].length;
}

/** 檢查受理／排除必要欄位；實際保留與價格規則仍由後端負責。 */
export function isReceipt(value: unknown): value is PurchaseReceipt {
  if (!isRecord(value) || typeof value['id'] !== 'string' || !UUID.test(value['id'])
      || typeof value['submittedAt'] !== 'string' || !Number.isFinite(Date.parse(value['submittedAt']))
      || !isRequest(value)) return false;
  return value.items.every(item => {
    if (!isRecord(item)) return false;
    if (item['acceptedQuantity'] === item['quantity']) {
      return item['reason'] === null && typeof item['acceptedName'] === 'string'
        && item['acceptedName'].trim().length > 0 && item['acceptedUnitPrice'] === item['agreedUnitPrice']
        && item['observedUnitPrice'] === null;
    }
    return item['acceptedQuantity'] === 0 && typeof item['reason'] === 'string'
      && item['reason'].length > 0 && item['acceptedName'] === null && item['acceptedUnitPrice'] === null
      && (item['reason'] === 'PRICE_CHANGED'
        ? isPositiveInteger(item['observedUnitPrice'])
        : item['observedUnitPrice'] === null);
  });
}

/** 回應也須對得上原要求；重播可維持首次排列，不以陣列 index 比較。 */
export function receiptMatches(receipt: PurchaseReceipt, request: PurchaseRequest): boolean {
  return receipt.items.length === request.items.length && receipt.items.every(answer =>
    request.items.some(item => item.productId === answer.productId
      && item.quantity === answer.quantity && item.agreedUnitPrice === answer.agreedUnitPrice));
}

export function isApiError(value: unknown): value is ApiError {
  return isRecord(value) && typeof value['code'] === 'string' && typeof value['message'] === 'string'
    && (value['errors'] === null || (Array.isArray(value['errors'])
      && value['errors'].every((field: unknown) => isRecord(field) && typeof field['field'] === 'string'
        && typeof field['code'] === 'string' && typeof field['message'] === 'string')));
}
