import { expect, type Locator, type Page } from '@playwright/test';

const storeUi = {
  navigation: '本機操作畫面',
  actions: { store: '門市待揀', buyer: '買方購買', refresh: '重新整理待揀清單', detail: '查看待揀明細' },
  regions: { list: '待揀清單', detail: '待揀明細' },
  empty: '目前沒有待揀要求',
  headings: { buyer: '門市購買練習', store: '門市待揀' },
  endpoint: '/api/store/picking-requests',
  columns: { accepted: '受理件數', reserved: '有效保留件數' },
} as const;

/** Local read-only store view, not staff authentication. Navigation retains the original buyer page. */
export class StorePickingPage {
  private readonly navigation: Locator;
  private readonly storeButton: Locator;
  private readonly buyerButton: Locator;
  private readonly listRegion: Locator;
  private readonly detailRegion: Locator;
  private readonly refreshButton: Locator;

  constructor(private readonly page: Page) {
    this.navigation = page.getByRole('navigation', { name: storeUi.navigation, exact: true });
    this.storeButton = this.navigation.getByRole('button', { name: storeUi.actions.store, exact: true });
    this.buyerButton = this.navigation.getByRole('button', { name: storeUi.actions.buyer, exact: true });
    this.listRegion = page.getByRole('region', { name: storeUi.regions.list, exact: true });
    this.detailRegion = page.getByRole('region', { name: storeUi.regions.detail, exact: true });
    this.refreshButton = this.listRegion.getByRole('button', { name: storeUi.actions.refresh, exact: true });
  }

  async showStore(): Promise<void> {
    await this.readList(() => this.storeButton.click());
    await expect(this.listRegion).toBeVisible();
    await expect(this.page.getByRole('heading', { name: storeUi.headings.buyer, exact: true })).toBeHidden();
  }

  async showBuyer(): Promise<void> {
    await this.buyerButton.click();
    await expect(this.page.getByRole('heading', { name: storeUi.headings.buyer, exact: true })).toBeVisible();
    await expect(this.page.getByRole('heading', { name: storeUi.headings.store, exact: true })).toBeHidden();
  }

  async expectEmpty(): Promise<void> {
    await expect(this.listRegion.getByText(storeUi.empty, { exact: true })).toBeVisible();
  }

  async expectRequest(id: string, buyerId: number, itemCount: number): Promise<void> {
    const row = this.listRegion.getByRole('listitem').filter({ hasText: id });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(`買方 ${buyerId}`);
    await expect(row).toContainText(`${itemCount} 種商品`);
  }

  async viewDetail(id: string): Promise<void> {
    await this.listRegion.getByRole('button', { name: `${storeUi.actions.detail} ${id}`, exact: true }).click();
    await expect(this.detailRegion).toBeVisible();
    await expect(this.detailRegion.getByText(id, { exact: true })).toBeVisible();
  }

  async expectItem(name: string, unitPrice: number, accepted: number, reserved: number): Promise<void> {
    const row = this.detailRegion.getByRole('row').filter({ has: this.page.getByRole('cell', { name, exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row.getByRole('cell', { name: `NT$ ${unitPrice}`, exact: true })).toBeVisible();
    await expect(this.detailRegion.getByRole('columnheader', { name: storeUi.columns.accepted, exact: true })).toBeVisible();
    await expect(this.detailRegion.getByRole('columnheader', { name: storeUi.columns.reserved, exact: true })).toBeVisible();
    await expect(row.getByRole('cell')).toHaveText([name, `NT$ ${unitPrice}`, String(accepted), String(reserved)]);
  }

  async refresh(): Promise<void> { await this.readList(() => this.refreshButton.click()); }

  private async readList(trigger: () => Promise<void>): Promise<void> {
    const completed = this.page.waitForResponse(response =>
      response.request().method() === 'GET' && new URL(response.url()).pathname === storeUi.endpoint);
    const [response] = await Promise.all([completed, trigger()]);
    expect(response.status()).toBe(200);
    expect(await response.finished()).toBeNull();
  }
}
