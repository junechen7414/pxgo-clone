import { test as base, type TestInfo } from '@playwright/test';
import { PurchaseApi } from '../api/purchase-api';
import { PurchaseTraffic } from '../network/purchase-traffic';
import { PurchasePage } from '../pages/purchase-page';
import { StorePickingPage } from '../pages/store-picking-page';
import { BrowserSession } from '../runtime/browser-session';
import { finishCleanup } from '../runtime/cleanup';
import { FrontendServer } from '../runtime/frontend-server';
import { OwnedBackend } from '../runtime/owned-backend';

export { expect } from '@playwright/test';

interface PurchaseFixtures {
  backend: OwnedBackend;
  frontend: FrontendServer;
  session: BrowserSession;
  purchase: PurchasePage;
  storePicking: StorePickingPage;
  traffic: PurchaseTraffic;
  api: PurchaseApi;
}

/** Dependencies define teardown order: traffic → browser → frontend → backend. All are test-scoped. */
export const test = base.extend<PurchaseFixtures>({
  backend: [async ({}, use, testInfo) => {
    const backend = new OwnedBackend();
    let primary: unknown;
    try {
      await backend.start();
      await use(backend);
      backend.assertRunning();
    } catch (error) { primary = error; }
    finally {
      await finishCleanup(primary, [
        ['Stop owned backend normally', () => backend.close()],
        ['Save owned backend diagnostics', () => saveBackendLog(backend, testInfo)],
      ]);
    }
  }, { timeout: 360_000 }],

  frontend: [async ({ backend }, use) => {
    const frontend = new FrontendServer(backend.url);
    let primary: unknown;
    try {
      await frontend.start();
      await use(frontend);
      frontend.assertRunning();
    } catch (error) { primary = error; }
    finally { await finishCleanup(primary, [['Close owned frontend', () => frontend.close()]]); }
  }, { timeout: 30_000 }],

  session: [async ({ browser, frontend }, use, testInfo) => {
    const session = new BrowserSession(browser, frontend.url, testInfo);
    let primary: unknown;
    try {
      await session.start();
      await use(session);
      session.assertHealthy();
    } catch (error) { primary = error; }
    finally {
      await finishCleanup(primary, [['Close owned browser session', () => session.close(primary !== undefined)]]);
    }
  }, { timeout: 60_000 }],

  traffic: async ({ session }, use) => {
    const traffic = new PurchaseTraffic(session.page);
    let primary: unknown;
    try { await use(traffic); }
    catch (error) { primary = error; }
    finally { await finishCleanup(primary, [['Settle purchase traffic', () => traffic.close()]]); }
  },

  purchase: async ({ session }, use) => { await use(new PurchasePage(session.page)); },
  storePicking: async ({ session }, use) => { await use(new StorePickingPage(session.page)); },
  api: async ({ session, backend }, use) => { await use(new PurchaseApi(session.page.request, backend.url)); },
});

async function saveBackendLog(backend: OwnedBackend, testInfo: TestInfo): Promise<void> {
  const destination = testInfo.outputPath('backend.log');
  backend.copyLog(destination);
  await testInfo.attach('owned-backend-log', { path: destination, contentType: 'text/plain' });
}
