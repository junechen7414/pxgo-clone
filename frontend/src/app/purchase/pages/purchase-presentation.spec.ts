import { purchasePresentation as presentation } from './purchase-presentation';
import { purchaseIntent } from '../../../../testing/purchase-data';

describe('購買畫面純顯示契約', () => {
  it.each([
    ['PRODUCT_NOT_FOUND', '商品已不存在'],
    ['NOT_SALEABLE', '商品目前不可售'],
    ['PRICE_CHANGED', '單價已變更，本次未受理'],
    ['INSUFFICIENT_STOCK', '可用量不足，本次整項未受理'],
    ['constructor', '本次未受理，原因請洽門市'],
  ])('排除碼 %s 使用已知文案或安全fallback', (code, expected) => {
    expect(presentation.reasonText(code)).toBe(expected);
  });

  it('受理與明確拒絕的文案不混為供應保證或系統故障', () => {
    expect(presentation.reasonText(null)).toBe('已受理・帳面保留');
    expect(presentation.errorSummary('INVALID_REQUEST')).toContain('修正後建立新的意圖');
    expect(presentation.errorSummary('BUYER_INELIGIBLE')).toContain('不能提出新的購買要求');
    expect(presentation.errorSummary('FUTURE_CODE')).toContain('保留原意圖');
  });

  it.each([
    ['REQUIRED', '此欄位必填'], ['POSITIVE_INTEGER_REQUIRED', '請輸入有效的正整數'],
    ['ITEM_COUNT_OUT_OF_RANGE', '一次請選擇1至100種商品'], ['DUPLICATE_PRODUCT', '同一商品只能出現一次'],
    ['constructor', '此欄位內容無效，請檢查'],
  ])('欄位碼 %s 不直接顯示後端未審核文案', (code, expected) => {
    expect(presentation.fieldText({ code, field: 'items', message: 'wire message' })).toBe(expected);
  });

  it('欄位路徑僅對應目前原意圖，無效路徑仍可讀', () => {
    const intent = purchaseIntent();
    const name = () => '測試白米';
    expect(presentation.fieldLabel('items[0].productId', intent, name)).toBe('測試白米・商品');
    expect(presentation.fieldLabel('items[0].quantity', null, name)).toBe('商品清單');
    expect(presentation.fieldLabel('items[1].quantity', intent, name)).toBe('商品清單');
    expect(presentation.fieldLabel('__proto__', intent, name)).toBe('商品清單');
  });

  it('int32乘積以bigint精確呈現，不先轉成number', () => {
    const amount = presentation.subtotal({ productId: 1, quantity: 2_147_483_647, agreedUnitPrice: 2_147_483_647 });
    expect(amount).toBe(4_611_686_014_132_420_609n);
    expect(presentation.formatAmount(amount)).toBe('4,611,686,014,132,420,609');
  });
});
