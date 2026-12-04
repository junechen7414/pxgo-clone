import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http, { type Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, type BrowserContext, type Page, type Route } from '@playwright/test';

export { expect } from '@playwright/test';

interface PurchaseRoute {
  started: boolean;
  observed: boolean;
  completed: Promise<Error | null>;
}

/** One test owns the page and the real application; no existing development server is used. */
interface App {
  readonly page: Page;
  readonly backendUrl: string;
  /** Forwarding, aborting and checking the real purchase response remain explicit in the test. */
  routePurchase(handler: (route: Route) => Promise<void>): Promise<void>;
  waitForPurchaseRoute(): Promise<void>;
}

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.dirname(frontend);
const distribution = path.join(frontend, 'dist/frontend/browser');
const jar = path.join(root, 'backend/build/libs/pxgo-backend-0.0.1-SNAPSHOT.jar');
const delay = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds));
const asError = (error: unknown): Error => error instanceof Error ? error : new Error(String(error));

async function within<T>(operation: Promise<T>, milliseconds: number, description: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${description} exceeded ${milliseconds}ms`)), milliseconds);
    })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** A tiny same-origin server for the production build, not a second application framework. */
function applicationServer(backendUrl: string): Server {
  return http.createServer((request, response) => {
    const requested = request.url ?? '/';
    if (requested.startsWith('/api/')) {
      const upstream = http.request(backendUrl + requested, {
        method: request.method,
        headers: { ...request.headers, host: new URL(backendUrl).host },
      }, incoming => {
        response.writeHead(incoming.statusCode ?? 502, incoming.headers);
        incoming.on('error', error => response.destroy(error));
        incoming.pipe(response);
      });
      upstream.setTimeout(10_000, () => upstream.destroy(new Error('Owned backend request timed out')));
      upstream.on('error', () => {
        if (response.headersSent) response.destroy();
        else { response.writeHead(502); response.end(); }
      });
      request.on('aborted', () => upstream.destroy());
      request.on('error', error => upstream.destroy(error));
      request.pipe(upstream);
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405); response.end(); return;
    }
    let pathname: string;
    try { pathname = decodeURIComponent(new URL(requested, 'http://127.0.0.1').pathname); }
    catch { response.writeHead(400); response.end(); return; }
    const file = path.resolve(distribution, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!file.startsWith(distribution + path.sep)) {
      response.writeHead(403); response.end(); return;
    }
    fs.readFile(file, (error, contents) => {
      if (error) { response.writeHead(404); response.end(); return; }
      const media: Record<string, string> = {
        '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
      };
      response.writeHead(200, { 'Content-Type': media[path.extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : contents);
    });
  });
}

export const test = base.extend<{ app: App }>({
  app: [async ({ browser }, use, testInfo) => {
    let child: ChildProcess | undefined;
    let exited: { code: number | null; signal: NodeJS.Signals | null } | undefined;
    let closed = false;
    let launchError: Error | undefined;
    let server: Server | undefined;
    let serverError: Error | undefined;
    let context: BrowserContext | undefined;
    let page: Page | undefined;
    let tracing = false;
    let output: number | undefined;
    let directory: string | undefined;
    let logPath: string | undefined;
    let jdbcUrl: string | undefined;
    let primaryFailure: Error | undefined;
    const cleanupFailures: Error[] = [];
    const routes: PurchaseRoute[] = [];
    const pageErrors: Error[] = [];

    const cleanup = async (label: string, operation: () => void | Promise<void>) => {
      try { await operation(); }
      catch (error) { cleanupFailures.push(new Error(label, { cause: error })); }
    };

    try {
      assert.ok(fs.existsSync(jar), 'Build the backend first: backend/gradlew -p backend bootJar');
      assert.ok(fs.existsSync(path.join(distribution, 'index.html')),
        'Build Angular first: npm --prefix frontend run build');
      const parent = process.env['CLAUDE_JOB_DIR']
        ? path.join(process.env['CLAUDE_JOB_DIR'], 'tmp') : os.tmpdir();
      directory = fs.mkdtempSync(path.join(parent, 'pxgo-e2e-'));
      const home = path.join(directory, 'home');
      const temporary = path.join(directory, 'temporary');
      fs.mkdirSync(home);
      fs.mkdirSync(temporary);
      jdbcUrl = `jdbc:h2:file:${path.join(directory, 'pxgo').replaceAll('\\', '/')};DB_CLOSE_ON_EXIT=FALSE`;
      logPath = path.join(directory, 'backend.log');
      execFileSync('javac', ['--add-modules', 'jdk.attach', '-d', directory,
        path.join(frontend, 'integration/StopBackend.java')], { timeout: 30_000, stdio: 'pipe', windowsHide: true });
      output = fs.openSync(logPath, 'wx');
      child = spawn('java', [`-Duser.home=${home}`, `-Djava.io.tmpdir=${temporary}`, '-jar', jar,
        '--spring.profiles.active=local-dev', `--spring.datasource.url=${jdbcUrl}`,
        '--server.address=127.0.0.1', '--server.port=0', '--spring.application.admin.enabled=true'], {
        cwd: root, stdio: ['ignore', output, output], windowsHide: true,
      });
      child.once('error', error => { launchError = error; });
      child.once('exit', (code, signal) => { exited = { code, signal }; });
      child.once('close', () => { closed = true; });

      const deadline = Date.now() + 120_000;
      let backendUrl: string | undefined;
      while (Date.now() < deadline) {
        if (launchError) throw launchError;
        assert.equal(exited, undefined, `Owned backend exited before readiness: ${JSON.stringify(exited)}`);
        const text = fs.readFileSync(logPath, 'utf8');
        const port = /Tomcat started on port (\d+) \(http\)/.exec(text)?.[1];
        if (port) {
          const candidate = `http://127.0.0.1:${port}`;
          try {
            const response = await fetch(`${candidate}/actuator/health`, { signal: AbortSignal.timeout(1_500) });
            if (response.ok && (await response.json() as { status?: unknown }).status === 'UP') {
              backendUrl = candidate; break;
            }
          } catch { /* Readiness is bounded and owned-process exit is checked each iteration. */ }
        }
        await delay(100);
      }
      assert.ok(backendUrl, `Owned backend readiness deadline; inspect ${logPath}`);
      server = applicationServer(backendUrl);
      server.on('error', error => { serverError = error; });
      await within(new Promise<void>((resolve, reject) => {
        server!.once('error', reject);
        server!.listen(0, '127.0.0.1', resolve);
      }), 10_000, 'Owned frontend listen');
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      context = await browser.newContext({ baseURL: `http://127.0.0.1:${address.port}`,
        viewport: { width: 1280, height: 960 }, locale: 'zh-TW' });
      context.setDefaultTimeout(10_000);
      context.setDefaultNavigationTimeout(15_000);
      await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
      tracing = true;
      page = await context.newPage();
      page.on('pageerror', error => pageErrors.push(error));
      const ownedPage = page;
      const app: App = {
        page, backendUrl,
        async routePurchase(handler) {
          const previous = routes.at(-1);
          assert.ok(!previous || previous.observed, 'Observe the previous purchase route before registering another');
          let finish!: (error: Error | null) => void;
          const completed = new Promise<Error | null>(resolve => { finish = resolve; });
          const tracked: PurchaseRoute = { started: false, observed: false, completed };
          routes.push(tracked);
          await ownedPage.route('**/api/purchase-submissions', async route => {
            tracked.started = true;
            try {
              assert.equal(route.request().method(), 'POST');
              await handler(route);
              finish(null);
            } catch (error) {
              const failure = asError(error);
              try { await route.abort('failed'); } catch { /* Already completed or context closed. */ }
              finish(failure);
            }
          }, { times: 1 });
        },
        async waitForPurchaseRoute() {
          const route = routes.at(-1);
          assert.ok(route, 'No purchase route has been registered');
          const error = await within(route.completed, 15_000, 'Purchase route completion');
          route.observed = true;
          if (error) throw error;
        },
      };
      await use(app);
      assert.equal(exited, undefined, 'Owned backend unexpectedly exited during the browser test');
      if (serverError) throw serverError;
      assert.deepEqual(pageErrors.map(error => error.message), [], 'Unexpected browser application errors');
    } catch (error) {
      primaryFailure = asError(error);
    } finally {
      // Every stage is independent: a diagnostic failure must never skip normal backend shutdown.
      for (const route of routes) {
        if (route.started) await cleanup('Settle purchase route', async () => {
          const error = await within(route.completed, 15_000, 'Outstanding purchase route');
          if (error && !route.observed) throw error;
        });
      }
      const failed = Boolean(primaryFailure) || testInfo.status !== testInfo.expectedStatus;
      if (failed && page && !page.isClosed()) await cleanup('Capture failure screenshot', async () => {
        await page!.screenshot({ path: testInfo.outputPath('failure.png'), fullPage: true, timeout: 5_000 });
      });
      if (context && tracing) await cleanup('Stop browser trace', async () => {
        await within(context!.tracing.stop(failed ? { path: testInfo.outputPath('trace.zip') } : undefined),
          10_000, 'Browser trace stop');
      });
      if (context) await cleanup('Close owned browser context', async () => {
        await within(context!.close(), 10_000, 'Browser context close');
      });
      if (server) await cleanup('Close owned frontend server', async () => {
        const stopped = new Promise<void>((resolve, reject) => {
          server!.close(error => error ? reject(error) : resolve());
        });
        server!.closeAllConnections();
        await within(stopped, 10_000, 'Frontend close');
      });
      if (child && !launchError) {
        if (!exited) await cleanup('Request normal owned backend shutdown', () => {
          assert.ok(child!.pid && directory && jdbcUrl);
          execFileSync('java', ['--add-modules', 'jdk.attach', '-cp', directory, 'StopBackend',
            String(child!.pid), jdbcUrl], { timeout: 45_000, stdio: 'pipe', windowsHide: true });
        });
        await cleanup('Verify normal owned backend exit', async () => {
          const deadline = Date.now() + 30_000;
          while (!closed && Date.now() < deadline) await delay(100);
          assert.ok(closed, `Owned JVM PID ${child!.pid} still running; retained diagnostics: ${directory}`);
          assert.equal(exited?.code, 0, `Owned backend exit: ${JSON.stringify(exited)}`);
          const log = fs.readFileSync(logPath!, 'utf8');
          assert.match(log, /Graceful shutdown complete/);
          assert.match(log, /Shutdown completed\./);
          console.log(`Owned backend PID ${child!.pid}: Spring/Hikari normal shutdown, exit 0`);
        });
      }
      if (output !== undefined) {
        const descriptor = output;
        await cleanup('Close diagnostic log descriptor', () => fs.closeSync(descriptor));
      }
      if (logPath && fs.existsSync(logPath)) await cleanup('Save backend diagnostics', async () => {
        const report = testInfo.outputPath('backend.log');
        fs.mkdirSync(path.dirname(report), { recursive: true });
        fs.copyFileSync(logPath!, report);
        await testInfo.attach('owned-backend-log', { path: report, contentType: 'text/plain' });
      });
      if (primaryFailure && cleanupFailures.length) {
        throw new AggregateError([primaryFailure, ...cleanupFailures], 'E2E setup/test and cleanup failed');
      }
      if (primaryFailure) throw primaryFailure;
      if (cleanupFailures.length) throw new AggregateError(cleanupFailures, 'E2E cleanup failed');
    }
  // Setup and teardown share this budget; leave room to stop normally after readiness times out.
  }, { timeout: 360_000 }],
});
