import assert from 'node:assert/strict';
import { expect, type APIResponse, type Page, type Request, type Response, type Route } from '@playwright/test';
import { isReceipt, isRequest, receiptMatches, UUID,
  type PurchaseReceipt, type PurchaseRequest } from '../../src/app/purchase/models/purchase-types';
import { finishCleanup, within } from '../runtime/cleanup';

const purchaseEndpoint = '/api/purchase-submissions';
const purchaseRoute = `**${purchaseEndpoint}`;
const requestTimeout = 10_000;

export interface PurchaseIdentity {
  readonly key: string;
  readonly scope: string;
  readonly body: PurchaseRequest;
}
export interface PurchaseObservation {
  readonly identity: PurchaseIdentity;
  readonly status: number;
  readonly receipt: PurchaseReceipt;
}
type RouteResult = { readonly observation: PurchaseObservation } | { readonly error: unknown };
interface TrackedRoute {
  started: boolean;
  observed: boolean;
  readonly completed: Promise<RouteResult>;
}

/** Observe browser POSTs and inject delivery loss only after the real backend has committed. */
export class PurchaseTraffic {
  private count = 0;
  private readonly routes: TrackedRoute[] = [];
  private readonly onRequest = (request: Request): void => {
    if (this.isPurchase(request)) this.count++;
  };

  constructor(private readonly page: Page) { page.on('request', this.onRequest); }
  get postCount(): number { return this.count; }

  /** Arm observation before the explicit UI action; this method never sends a request itself. */
  async observeSubmission(trigger: () => Promise<void>): Promise<PurchaseObservation> {
    const response = this.page.waitForResponse(response => this.isPurchase(response.request()),
      { timeout: requestTimeout });
    // Observe rejection immediately, even when the UI action fails before the response arrives.
    const completed = response.then(value => ({ value }), error => ({ error }));
    await trigger();
    const result = await completed;
    if ('error' in result) throw result.error;
    return this.observe(result.value.request(), result.value);
  }

  /** A true 201 is decoded before aborting browser delivery. No mock or second forward is used. */
  async loseCommittedResponse(trigger: () => Promise<void>): Promise<PurchaseObservation> {
    return this.intercept(trigger, async route => {
      const response = await this.forwardOnce(route);
      const observation = await this.observe(route.request(), response);
      expect(observation.status, 'Prove a real creation before losing its response').toBe(201);
      await route.abort('failed');
      return observation;
    });
  }

  /** Forward the browser's manual retry once and deliver that actual response unchanged. */
  async observeRecovery(trigger: () => Promise<void>): Promise<PurchaseObservation> {
    return this.intercept(trigger, async route => {
      const response = await this.forwardOnce(route);
      const observation = await this.observe(route.request(), response);
      await route.fulfill({ response });
      return observation;
    });
  }

  /** The fixture waits for all started handlers before the context or backend can close. */
  async close(): Promise<void> {
    await finishCleanup(undefined, [
      ...this.routes.filter(route => route.started).map(route => ['Settle purchase route', async () => {
        const result = await within(route.completed, 15_000, 'Purchase route completion');
        if ('error' in result && !route.observed) throw result.error;
      }] as const),
      ['Remove purchase observer', () => { this.page.off('request', this.onRequest); }],
    ]);
  }

  private async intercept(trigger: () => Promise<void>,
    handler: (route: Route) => Promise<PurchaseObservation>): Promise<PurchaseObservation> {
    assert.ok(this.routes.every(route => route.observed), 'Observe the prior route before another interception');
    let finish!: (result: RouteResult) => void;
    const completed = new Promise<RouteResult>(resolve => { finish = resolve; });
    const tracked: TrackedRoute = { started: false, observed: false, completed };
    this.routes.push(tracked);
    await this.page.route(purchaseRoute, async route => {
      tracked.started = true;
      try {
        assert.ok(this.isPurchase(route.request()), 'Only a purchase POST may be intercepted');
        finish({ observation: await handler(route) });
      } catch (error) {
        try { await route.abort('failed'); } catch { /* Already fulfilled or context closed. */ }
        finish({ error });
      }
    }, { times: 1 });
    await trigger();
    const result = await within(completed, 15_000, 'Purchase route completion');
    tracked.observed = true;
    if ('error' in result) throw result.error;
    return result.observation;
  }

  private forwardOnce(route: Route): Promise<APIResponse> {
    return route.fetch({ maxRetries: 0, maxRedirects: 0, timeout: requestTimeout });
  }

  private async observe(request: Request, response: Response | APIResponse): Promise<PurchaseObservation> {
    const headers = request.headers();
    const key = headers['idempotency-key'];
    const scope = headers['local-development-scope'];
    assert.ok(key && UUID.test(key), 'Purchase must carry the original UUID key');
    assert.ok(scope && UUID.test(scope), 'Purchase must carry the original development scope');
    const body: unknown = request.postDataJSON();
    assert.ok(isRequest(body), 'Browser request must match the purchase contract');
    const receipt: unknown = await response.json();
    assert.ok(isReceipt(receipt) && receiptMatches(receipt, body), 'Real receipt must match the original request');
    return { identity: { key, scope, body }, status: response.status(), receipt };
  }

  private isPurchase(request: Request): boolean {
    return request.method() === 'POST' && new URL(request.url()).pathname === purchaseEndpoint;
  }
}
