import { MAX_REQUEST_ITEMS, type FieldProblem, type PurchaseIntent, type RequestedItem } from '../models/purchase-types';

const reasonLabels = new Map<string, string>([
  ['PRODUCT_NOT_FOUND', '商品已不存在'],
  ['NOT_SALEABLE', '商品目前不可售'],
  ['PRICE_CHANGED', '單價已變更，本次未受理'],
  ['INSUFFICIENT_STOCK', '可用量不足，本次整項未受理'],
]);
const errorSummaries = new Map<string, string>([
  ['INVALID_REQUEST', '購買要求未通過檢查，請修正後建立新的意圖。'],
  ['BUYER_INELIGIBLE', '目前固定買方不能提出新的購買要求。'],
]);
const fieldMessages = new Map<string, string>([
  ['REQUIRED', '此欄位必填'],
  ['POSITIVE_INTEGER_REQUIRED', '請輸入有效的正整數'],
  ['ITEM_COUNT_OUT_OF_RANGE', `一次請選擇1至${MAX_REQUEST_ITEMS}種商品`],
  ['DUPLICATE_PRODUCT', '同一商品只能出現一次'],
]);
const fieldLabels = new Map<string, string>([
  ['quantity', '件數'], ['agreedUnitPrice', '同意價'], ['productId', '商品'],
]);
const itemField = /^items\[(\d+)\]\.(quantity|productId|agreedUnitPrice)$/;
const integerAmount = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });

/** Rendering only; accepting, retrying and keeping the original intent belong to PurchaseFlow. */
export const purchasePresentation = {
  reasonText(reason: string | null): string {
    if (reason === null) return '已受理・帳面保留';
    return reasonLabels.get(reason) ?? '本次未受理，原因請洽門市';
  },
  errorSummary(code: string): string {
    return errorSummaries.get(code) ?? '目前無法完成操作，請保留原意圖並確認結果。';
  },
  fieldText(field: FieldProblem): string {
    return fieldMessages.get(field.code) ?? '此欄位內容無效，請檢查';
  },
  fieldLabel(path: string, intent: PurchaseIntent | null, name: (item: RequestedItem) => string): string {
    const match = itemField.exec(path);
    if (!match) return '商品清單';
    const item = intent?.request.items[Number(match[1])];
    const label = fieldLabels.get(match[2] ?? '');
    return item && label ? `${name(item)}・${label}` : '商品清單';
  },
  /** Legal int32 operands can exceed number's exact range when multiplied; never serialize bigint. */
  subtotal(item: RequestedItem): bigint {
    return BigInt(item.quantity) * BigInt(item.agreedUnitPrice);
  },
  formatAmount(amount: bigint): string {
    return integerAmount.format(amount);
  },
} as const;
