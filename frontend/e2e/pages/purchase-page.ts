import { expect, type Locator, type Page } from '@playwright/test';
import { isIntent, type PurchaseIntent } from '../../src/app/purchase/models/purchase-types';

const purchaseUi = {
  regions: { selection: '選擇商品與件數', confirmation: '確認本次購買要求',
    uncertain: '還不能確定是否已受理', receipt: '首次受理結果', intent: '本次原意圖' },
  actions: { select: '選擇此商品', review: '檢視購買要求', submit: '確認並送出', recover: '確認原購買意圖' },
  fields: { quantity: '件數' },
  text: { total: '要求總計', expandIntent: '展開原意圖內容（不是後端紀錄 ID）', intentJson: /"key"\s*:/,
    supplyNotice: '受理僅表示帳面保留，尚未確認供應。全部排除也會保存首次結果；不是系統失敗。' },
} as const;

export interface ProductChoice { readonly productId: number; readonly name: string }

/** UI intent only: HTTP observations and fault injection belong to PurchaseTraffic, not this POM. */
export class PurchasePage {
  private readonly selectionRegion: Locator;
  private readonly confirmationRegion: Locator;
  private readonly uncertainRegion: Locator;
  private readonly receiptRegion: Locator;
  private readonly intentRegion: Locator;
  private readonly reviewButton: Locator;
  private readonly submitButton: Locator;
  private readonly recoverButton: Locator;

  constructor(private readonly page: Page) {
    this.selectionRegion = page.getByRole('region', { name: purchaseUi.regions.selection, exact: true });
    this.confirmationRegion = page.getByRole('region', { name: purchaseUi.regions.confirmation, exact: true });
    this.uncertainRegion = page.getByRole('region', { name: purchaseUi.regions.uncertain, exact: true });
    this.receiptRegion = page.getByRole('region', { name: purchaseUi.regions.receipt, exact: true });
    this.intentRegion = page.getByRole('region', { name: purchaseUi.regions.intent, exact: true });
    this.reviewButton = this.selectionRegion.getByRole('button', { name: purchaseUi.actions.review, exact: true });
    this.submitButton = this.confirmationRegion.getByRole('button', { name: purchaseUi.actions.submit, exact: true });
    this.recoverButton = this.uncertainRegion.getByRole('button', { name: purchaseUi.actions.recover, exact: true });
  }

  async open(): Promise<void> {
    await this.page.goto('/');
    await expect(this.selectionRegion).toBeVisible();
  }

  async selectProduct(product: ProductChoice, quantity: number): Promise<void> {
    const group = this.productGroup(product);
    await group.getByRole('checkbox', { name: purchaseUi.actions.select, exact: true }).check();
    await group.getByRole('spinbutton', { name: purchaseUi.fields.quantity, exact: true }).fill(String(quantity));
  }

  async reviewPurchase(): Promise<void> {
    await this.reviewButton.click();
    await expect(this.confirmationRegion).toBeVisible();
  }

  async expectConfirmationTotal(formattedAmount: string): Promise<void> {
    await expect(this.confirmationRegion.getByText(purchaseUi.text.total, { exact: true })).toBeVisible();
    // The visible total is distinct from list items, whose copy includes “小計”. No test ID is needed.
    await expect(this.confirmationRegion.getByText(`NT$ ${formattedAmount}`, { exact: true })).toBeVisible();
  }

  async submitPurchase(): Promise<void> { await this.submitButton.click(); }
  async expectUncertain(): Promise<void> { await expect(this.uncertainRegion).toBeVisible(); }

  /** Same page/context keeps sessionStorage; ready recovery also proves the catalog read completed. */
  async reloadForRecovery(): Promise<void> {
    await this.page.reload();
    await expect(this.uncertainRegion).toBeVisible();
    await expect(this.recoverButton).toBeEnabled();
  }

  async confirmOriginalIntent(): Promise<void> { await this.recoverButton.click(); }

  async expectFirstReceipt(id: string, product: ProductChoice, requested: number, accepted: number): Promise<void> {
    await expect(this.receiptRegion).toBeVisible();
    await expect(this.receiptRegion.getByText(id, { exact: true })).toBeVisible();
    const item = this.receiptRegion.getByRole('listitem').filter({
      has: this.page.getByText(product.name, { exact: true }),
    });
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(`要求 ${requested} 件 · 受理 ${accepted} 件`);
    await expect(this.receiptRegion.getByText(purchaseUi.text.supplyNotice, { exact: true })).toBeVisible();
  }

  /** Read visible recovery material, without touching browser storage or issuing another purchase. */
  async expectOriginalIntent(original: PurchaseIntent): Promise<void> {
    await expect(this.intentRegion.getByText(original.key, { exact: true })).toBeVisible();
    // Chromium exposes native summary as a disclosure, not a button; its visible label is the stable locator.
    await this.intentRegion.getByText(purchaseUi.text.expandIntent, { exact: true }).click();
    // The JSON block is visible text, not an editable control or a new storage interface.
    const serialized = this.intentRegion.getByText(purchaseUi.text.intentJson);
    await expect(serialized).toBeVisible();
    const value: unknown = JSON.parse(await serialized.innerText());
    expect(isIntent(value)).toBe(true);
    expect(value).toEqual(original);
    await this.intentRegion.getByText(purchaseUi.text.expandIntent, { exact: true }).click();
  }

  private productGroup(product: ProductChoice): Locator {
    return this.selectionRegion.getByRole('group', { name: `${product.name} 商品 ${product.productId}`, exact: true });
  }
}
