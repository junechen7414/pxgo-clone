import assert from 'node:assert/strict';
import fs from 'node:fs';
import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { within } from './cleanup';

// This file lives in frontend/e2e/runtime: `../..` is the frontend project that holds the production build.
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const distribution = path.join(frontend, 'dist', 'frontend', 'browser');

const LISTEN_TIMEOUT_MS = 10_000;
const CLOSE_TIMEOUT_MS = 10_000;
const UPSTREAM_TIMEOUT_MS = 10_000;

const MEDIA_TYPES: ReadonlyMap<string, string> = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.json', 'application/json'],
  ['.ico', 'image/x-icon'],
  ['.png', 'image/png'],
  ['.woff2', 'font/woff2'],
]);

/** A bare status answer; a response that is already streaming can only be dropped. */
function respond(response: ServerResponse, status: number): void {
  if (response.writableEnded) return;
  if (response.headersSent) {
    response.destroy();
    return;
  }
  response.writeHead(status);
  response.end();
}

/** GET/HEAD of one file inside the production build; paths that resolve outside it are refused. */
function serveStatic(request: IncomingMessage, response: ServerResponse, target: string): void {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    respond(response, 405);
    return;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(target, 'http://127.0.0.1').pathname);
  } catch {
    respond(response, 400);
    return;
  }
  const file = path.resolve(distribution, `.${pathname === '/' ? '/index.html' : pathname}`);
  if (pathname.includes('\0') || !file.startsWith(distribution + path.sep)) {
    respond(response, 403);
    return;
  }
  fs.readFile(file, (error, contents) => {
    if (error) {
      respond(response, 404);
      return;
    }
    response.writeHead(200, {
      'Content-Type': MEDIA_TYPES.get(path.extname(file).toLowerCase()) ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(request.method === 'HEAD' ? undefined : contents);
  });
}

/**
 * A same-origin HTTP server owned by one browser test: it serves the Angular production build from
 * `frontend/dist/frontend/browser` and forwards `/api/` requests to the owned backend, so no development server is
 * involved. It is a test harness, not an application server: static answers are GET/HEAD only with
 * `Cache-Control: no-store`, unknown paths are 404 (there is no single-page-app fallback), and `/api/` requests get one
 * upstream attempt with a 10s inactivity limit, no retries, and the backend's status and headers untouched.
 *
 * The constructor only allocates a server that is not listening yet; `start()` binds an OS-assigned port on
 * 127.0.0.1. Always pair `start()` with `close()`, which is also safe after a failed or missing `start()`:
 *
 * ```ts
 * const frontend = new FrontendServer(backend.url);
 * try {
 *   await frontend.start();
 *   // browse to frontend.url
 *   frontend.assertRunning();
 * } finally {
 *   await frontend.close();
 * }
 * ```
 */
export class FrontendServer {
  private readonly upstream: URL;
  private readonly server: Server;
  private baseUrl: string | undefined;
  private serverError: Error | undefined;

  /** @param backendUrl Base URL of the owned backend, normally `OwnedBackend.url`. */
  constructor(backendUrl: string) {
    this.upstream = new URL(backendUrl);
    this.server = http.createServer((request, response) => {
      const target = request.url ?? '/';
      if (target.startsWith('/api/')) this.proxy(request, response, target);
      else serveStatic(request, response, target);
    });
    // A late server error must not become an unhandled 'error' event; assertRunning() reports it instead.
    this.server.on('error', error => { this.serverError ??= error; });
  }

  /** Base URL such as `http://127.0.0.1:54321`; throws until `start()` has succeeded. */
  get url(): string {
    assert.ok(this.baseUrl, 'Start the owned frontend server before using its URL');
    return this.baseUrl;
  }

  /** Checks that the production build exists, then listens on 127.0.0.1 port 0 within 10s. Call once. */
  async start(): Promise<void> {
    assert.ok(fs.existsSync(path.join(distribution, 'index.html')),
      'Build Angular first: npm --prefix frontend run build');
    await within(new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', resolve);
    }), LISTEN_TIMEOUT_MS, 'Owned frontend listen');
    const address = this.server.address();
    assert.ok(address && typeof address !== 'string', 'Owned frontend server reported no TCP address');
    this.baseUrl = `http://127.0.0.1:${address.port}`;
  }

  /** Throws if the server recorded an error or is not listening; call after the test body ran. */
  assertRunning(): void {
    if (this.serverError) {
      throw new Error(`Owned frontend server failed: ${this.serverError.message}`, { cause: this.serverError });
    }
    assert.ok(this.server.listening, 'Owned frontend server is not listening');
  }

  /**
   * Stops listening, drops every open connection (including an in-flight proxied request) and waits up to 10s for this
   * server's own close callback. A server that never listened needs nothing, so a second call is a no-op. Problems
   * reject with a readable error instead of crashing the worker.
   */
  async close(): Promise<void> {
    if (!this.server.listening) return;
    const closed = new Promise<void>((resolve, reject) => {
      this.server.close(error => error ? reject(error) : resolve());
    });
    this.server.closeAllConnections();
    await within(closed, CLOSE_TIMEOUT_MS, 'Owned frontend close');
  }

  private proxy(request: IncomingMessage, response: ServerResponse, target: string): void {
    const upstream = http.request(new URL(target, this.upstream), {
      method: request.method,
      headers: { ...request.headers, host: this.upstream.host },
    }, incoming => {
      response.writeHead(incoming.statusCode ?? 502, incoming.headers);
      incoming.on('error', () => response.destroy());
      incoming.pipe(response);
    });
    upstream.setTimeout(UPSTREAM_TIMEOUT_MS, () => {
      upstream.destroy(new Error(`Owned backend did not answer within ${UPSTREAM_TIMEOUT_MS}ms`));
    });
    upstream.on('error', () => respond(response, 502));
    response.on('close', () => {
      if (!response.writableFinished) upstream.destroy(); // The browser went away or the server is closing.
    });
    request.on('error', error => upstream.destroy(error));
    request.pipe(upstream);
  }
}
