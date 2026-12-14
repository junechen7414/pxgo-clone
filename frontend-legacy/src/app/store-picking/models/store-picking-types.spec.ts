import { isStorePickingDetail, isStorePickingList } from './store-picking-types';
import {
  pickingDetail, pickingDetailItem, pickingIds, pickingList, pickingListItem,
} from '../../../../testing/store-picking-data';

describe('門市待揀的外部輸入契約', () => {
  describe('待揀清單', () => {
    it('接受契約形狀：空頁、剛好滿頁的最後一頁、有下一頁，並容許新增欄位', () => {
      expect(isStorePickingList(pickingList())).toBe(true);
      expect(isStorePickingList({ ...pickingList(), futureField: 'forward compatible' })).toBe(true);
      expect(isStorePickingList(pickingList({ items: [], page: 3 }))).toBe(true);
      expect(isStorePickingList(pickingList({ size: 2, hasNext: false }))).toBe(true);
      expect(isStorePickingList(pickingList({ size: 2, hasNext: true }))).toBe(true);
    });

    it('頁碼乘大小恰為 int32 上限內時有效，超過時無效', () => {
      // 21,474,836 × 100 = 2,147,483,600 fits; 21,474,837 × 100 = 2,147,483,700 does not.
      expect(isStorePickingList(pickingList({ items: [], page: 21_474_836, size: 100 }))).toBe(true);
      expect(isStorePickingList(pickingList({ items: [], page: 21_474_837, size: 100 }))).toBe(false);
    });

    it.each([
      ['不是物件', null],
      ['是陣列', []],
      ['是代理回的 HTML', '<html>proxy failure</html>'],
    ])('回應%s不是清單', (_, body) => {
      expect(isStorePickingList(body)).toBe(false);
    });

    it.each([
      ['頁碼為負數', { page: -1 }],
      ['頁碼不是整數', { page: 1.5 }],
      ['大小為 0', { size: 0 }],
      ['大小超過 100', { size: 101 }],
      ['本頁筆數多於大小', { size: 1 }],
      ['hasNext 為真但本頁未滿', { hasNext: true }],
      ['hasNext 不是布林', { hasNext: 'false' }],
      ['要求 ID 重複', { items: [pickingListItem(1), pickingListItem(1)] }],
      ['缺少 items', { items: undefined }],
    ])('%s時不是有效清單', (_, patch) => {
      expect(isStorePickingList({ ...pickingList(), ...patch })).toBe(false);
    });

    it.each([
      ['ID 不是標準格式', { id: 'not-a-uuid' }],
      ['ID 不是小寫標準格式', { id: pickingIds.first.toUpperCase() }],
      ['買方為 0', { buyerId: 0 }],
      ['買方超過 int32', { buyerId: 2_147_483_648 }],
      ['時間沒有 Z', { submittedAt: '2026-11-30T08:00:00' }],
      ['時間月份不存在', { submittedAt: '2026-13-30T08:00:00Z' }],
      ['待揀種類數為 0', { pendingItemCount: 0 }],
      ['待揀種類數超過 100', { pendingItemCount: 101 }],
      ['待揀種類數是小數', { pendingItemCount: 1.5 }],
    ])('清單項目的%s時不被接受', (_, patch) => {
      expect(isStorePickingList({ ...pickingList(), items: [{ ...pickingListItem(1), ...patch }] })).toBe(false);
    });
  });

  describe('待揀明細', () => {
    it('接受契約形狀：保留量可小於受理量，也可等於；容許新增欄位', () => {
      expect(isStorePickingDetail(pickingDetail())).toBe(true);
      expect(isStorePickingDetail({ ...pickingDetail(), futureField: 'forward compatible' })).toBe(true);
      expect(isStorePickingDetail(pickingDetail({ items: [pickingDetailItem(1, { acceptedQuantity: 5, reservedQuantity: 5 })] })))
        .toBe(true);
    });

    it('剛好 100 種商品有效，101 種無效', () => {
      const lines = (count: number) => Array.from({ length: count }, (_, index) => pickingDetailItem(index + 1));
      expect(isStorePickingDetail(pickingDetail({ items: lines(100) }))).toBe(true);
      expect(isStorePickingDetail(pickingDetail({ items: lines(101) }))).toBe(false);
    });

    it.each([
      ['ID 不是標準格式', { id: 'nope' }],
      ['買方為 0', { buyerId: 0 }],
      ['時間不是 ISO instant', { submittedAt: 'yesterday' }],
      ['沒有任何待揀行', { items: [] }],
      ['商品重複', { items: [pickingDetailItem(101), pickingDetailItem(101)] }],
      ['items 不是陣列', { items: 'none' }],
    ])('明細%s時無效', (_, patch) => {
      expect(isStorePickingDetail({ ...pickingDetail(), ...patch })).toBe(false);
    });

    it.each([
      ['保留量超過受理量', { acceptedQuantity: 2, reservedQuantity: 3 }],
      ['保留量為 0（已無有效保留的行不應出現）', { reservedQuantity: 0 }],
      ['受理量為 0', { acceptedQuantity: 0, reservedQuantity: 0 }],
      ['受理單價為 0', { acceptedUnitPrice: 0 }],
      ['受理單價是小數', { acceptedUnitPrice: 80.5 }],
      ['商品 ID 為 0', { productId: 0 }],
      ['受理名稱是空白', { acceptedName: '  ' }],
      ['受理名稱不是字串', { acceptedName: null }],
    ])('明細行的%s時無效', (_, patch) => {
      expect(isStorePickingDetail({ ...pickingDetail(), items: [{ ...pickingDetailItem(101), ...patch }] })).toBe(false);
    });
  });
});
