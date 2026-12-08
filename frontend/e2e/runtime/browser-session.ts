import assert from 'node:assert/strict';
import type { Browser, BrowserContext, Page, TestInfo } from '@playwright/test';
import { finishCleanup, within } from './cleanup';

/** One test's browser, application errors and diagnostic evidence; not a personal profile. */
export class BrowserSession {
  private context: BrowserContext | undefined;
  private currentPage: Page | undefined;
  private tracing = false;
  private readonly pageErrors: Error[] = [];

  constructor(private readonly browser: Browser, private readonly baseURL: string,
    private readonly testInfo: TestInfo) {}

  get page(): Page {
    assert.ok(this.currentPage, 'Start the browser session before using its page');
    return this.currentPage;
  }

  /** Call inside the fixture's try/finally: a partially opened context is still owned here. */
  async start(): Promise<void> {
    this.context = await this.browser.newContext({ baseURL: this.baseURL,
      viewport: { width: 1280, height: 960 }, locale: 'zh-TW' });
    this.context.setDefaultTimeout(10_000);
    this.context.setDefaultNavigationTimeout(15_000);
    await this.context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    this.tracing = true;
    this.currentPage = await this.context.newPage();
    this.currentPage.on('pageerror', error => this.pageErrors.push(error));
  }

  assertHealthy(): void {
    assert.deepEqual(this.pageErrors.map(error => error.message), [], 'Unexpected browser application errors');
  }

  /** Diagnostic errors never skip trace disposal or closing this test's context. */
  async close(setupFailed = false): Promise<void> {
    const context = this.context;
    const page = this.currentPage;
    const failed = setupFailed || this.pageErrors.length > 0
      || this.testInfo.status !== this.testInfo.expectedStatus;
    await finishCleanup(undefined, [
      ['Capture failure screenshot', async () => {
        if (failed && page && !page.isClosed()) {
          await page.screenshot({ path: this.testInfo.outputPath('failure.png'), fullPage: true, timeout: 5_000 });
        }
      }],
      ['Stop browser trace', async () => {
        if (context && this.tracing) {
          await within(context.tracing.stop(failed ? { path: this.testInfo.outputPath('trace.zip') } : undefined),
            10_000, 'Browser trace stop');
        }
      }],
      ['Close owned browser context', async () => {
        if (context) await within(context.close(), 10_000, 'Browser context close');
      }],
    ]);
  }
}
