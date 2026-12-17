import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isApiError, isProductList, isReceipt, receiptMatches } from '../src/app/purchase/models/purchase-types.ts';
import { isStorePickingList, isStorePickingDetail } from '../src/app/store-picking/models/store-picking-types.ts';

// Real HTTP contract check, without a schema snapshot, generator, browser or extra dependencies.
// The database and process belong to this run; nothing connects to the user's development app.
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.dirname(frontend);
const parent = process.env['CLAUDE_JOB_DIR']
  ? path.join(process.env['CLAUDE_JOB_DIR'], 'tmp') : os.tmpdir();
const directory = fs.mkdtempSync(path.join(parent, 'pxgo-http-'));
const jdbcUrl = `jdbc:h2:file:${path.join(directory, 'pxgo').replaceAll('\\', '/')};DB_CLOSE_ON_EXIT=FALSE`;
const logPath = path.join(directory, 'backend.log');
const jar = path.join(root, 'backend/build/libs/pxgo-backend-0.0.1-SNAPSHOT.jar');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', resolve);
  });
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

function checkConsumedSchema(document) {
  assert.deepEqual(Object.keys(document.paths).sort(),
    ['/api/products', '/api/purchase-submissions', '/api/purchase-submissions/{id}',
      '/api/store/picking-requests', '/api/store/picking-requests/{id}']);
  for (const endpoint of ['/api/store/picking-requests', '/api/store/picking-requests/{id}']) {
    assert.deepEqual(Object.keys(document.paths[endpoint]), ['get'], 'Store work is read-only');
    const responses = document.paths[endpoint].get.responses;
    assert.ok(responses['200'] && responses['400']);
    if (endpoint.endsWith('{id}')) assert.ok(responses['404']);
    assert.ok(responses['200'].headers['Cache-Control']);
  }
  const schemas = document.components.schemas;
  // These are the fields the small handwritten consumer reads, not a second OpenAPI document.
  for (const [name, fields] of Object.entries({
    ProductList: ['context', 'items'],
    ProductListContext: ['buyerId', 'scopeToken'],
    ProductListItem: ['productId', 'name', 'unitPrice', 'availableQuantity'],
    PurchaseReceipt: ['id', 'submittedAt', 'items'],
    PurchaseReceiptItem: ['productId', 'quantity', 'agreedUnitPrice', 'acceptedQuantity',
      'reason', 'acceptedName', 'acceptedUnitPrice', 'observedUnitPrice'],
    ApiError: ['code', 'message', 'errors'],
    InputFieldError: ['field', 'code', 'message'],
    StorePickingList: ['items', 'page', 'size', 'hasNext'],
    StorePickingListItem: ['id', 'buyerId', 'submittedAt', 'pendingItemCount'],
    StorePickingDetail: ['id', 'buyerId', 'submittedAt', 'items'],
    StorePickingDetailItem: ['productId', 'acceptedName', 'acceptedUnitPrice', 'acceptedQuantity', 'reservedQuantity'],
  })) {
    for (const field of fields) assert.ok(schemas[name]?.properties[field], `${name}.${field}`);
  }
  assert.ok(schemas.ApiError.properties.code.enum.includes('PICKING_REQUEST_NOT_FOUND'));
  const nullableReason = schemas.PurchaseReceiptItem.properties.reason;
  assert.ok(nullableReason.type.includes('null') && nullableReason.enum.includes(null));
  assert.equal(schemas.PurchaseReceipt.properties.currency, undefined);
  assert.equal(schemas.ProductListContext.properties.scopeToken.format, 'uuid');
  assert.deepEqual(Object.keys(schemas.ProductListContext.properties).sort(), ['buyerId', 'scopeToken']);
  assert.equal(schemas.ProductListItem.properties.availableQuantity.type, 'integer');
  assert.equal(Number(schemas.ProductListItem.properties.availableQuantity.minimum), 0);
  for (const field of ['productId', 'quantity', 'agreedUnitPrice']) {
    const property = schemas.PurchaseRequestItem.properties[field];
    assert.equal(property.type, 'integer');
    assert.equal(Number(property.minimum), 1);
    assert.equal(Number(property.maximum), 2_147_483_647);
  }
}

async function main() {
  assert.ok(fs.existsSync(jar), 'Build the backend bootJar first');
  execFileSync('javac', ['--add-modules', 'jdk.attach', '-d', directory,
    path.join(frontend, 'integration/StopBackend.java')], { timeout: 30000, stdio: 'pipe' });
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const log = fs.openSync(logPath, 'w');
  const app = spawn('java', ['-jar', jar, '--spring.profiles.active=local-dev',
    `--spring.datasource.url=${jdbcUrl}`, '--server.address=127.0.0.1', `--server.port=${port}`,
    '--spring.application.admin.enabled=true'], {
    cwd: root, stdio: ['ignore', log, log], windowsHide: true,
  });
  let exited, launchError;
  app.once('exit', (code, signal) => { exited = { code, signal }; });
  app.once('error', error => { launchError = error; });
  try {
    const deadline = Date.now() + 120000;
    let ready = false;
    while (Date.now() < deadline) {
      if (launchError) throw launchError;
      assert.equal(exited, undefined, `Backend exited before readiness: ${JSON.stringify(exited)}`);
      try {
        const response = await fetch(`${base}/actuator/health`, { signal: AbortSignal.timeout(1500) });
        if (response.ok && (await response.json()).status === 'UP') { ready = true; break; }
      } catch { /* readiness is bounded; process failure is checked on each iteration */ }
      await delay(200);
    }
    assert.ok(ready, `Backend readiness deadline exceeded; see ${logPath}`);
    const response = await fetch(`${base}/v3/api-docs`, { signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 200);
    checkConsumedSchema(await response.json());
    const products = await fetch(`${base}/api/products`, { signal: AbortSignal.timeout(10000) });
    assert.equal(products.status, 200);
    assert.equal(products.headers.get('Cache-Control'), 'no-store');
    const catalog = await products.json();
    assert.ok(isProductList(catalog), 'The actual frontend decoder must accept real products');
    assert.deepEqual(catalog.items.map(item => item.productId), [101, 102, 104]);
    assert.equal(catalog.context.buyerId, 1);
    assert.match(catalog.context.scopeToken, /^[\da-f-]{36}$/i);
    assert.deepEqual(Object.keys(catalog.context).sort(), ['buyerId', 'scopeToken']);
    assert.deepEqual(Object.keys(catalog.items[0]).sort(), ['availableQuantity', 'name', 'productId', 'unitPrice']);
    assert.deepEqual(catalog.items.map(item => item.availableQuantity), [20, 2, 20]);

    const item = catalog.items.find(item => item.productId === 101);
    const request = { items: [{ productId: item.productId, quantity: 2, agreedUnitPrice: item.unitPrice }] };
    const key = randomUUID();
    async function post(payload, idempotencyKey = key, scope = catalog.context.scopeToken) {
      return fetch(`${base}/api/purchase-submissions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey, 'Local-Development-Scope': scope },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(10000),
      });
    }
    const created = await post(request);
    assert.equal(created.status, 201);
    const receipt = await created.json();
    assert.ok(isReceipt(receipt) && receiptMatches(receipt, request), 'The actual frontend decoder must accept a real receipt');
    assert.equal(receipt.items[0].acceptedQuantity, 2);
    assert.equal(receipt.items[0].acceptedName, item.name);
    assert.equal(receipt.items[0].reason, null);
    assert.equal(created.headers.get('Location'), `/api/purchase-submissions/${receipt.id}`);
    const replay = await post(request);
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), receipt);
    const afterReplay = await (await fetch(`${base}/api/products`, { signal: AbortSignal.timeout(10000) })).json();
    assert.ok(isProductList(afterReplay));
    assert.equal(afterReplay.items.find(item => item.productId === 101).availableQuantity, 18);
    const get = await fetch(`${base}/api/purchase-submissions/${receipt.id}`, { signal: AbortSignal.timeout(10000) });
    assert.equal(get.status, 200);
    assert.deepEqual(await get.json(), receipt);
    const pickingResponse = await fetch(`${base}/api/store/picking-requests`, { signal: AbortSignal.timeout(10000) });
    assert.equal(pickingResponse.status, 200);
    assert.equal(pickingResponse.headers.get('Cache-Control'), 'no-store');
    const pickingList = await pickingResponse.json();
    assert.ok(isStorePickingList(pickingList), 'The store decoder must accept the real pending list');
    assert.equal(pickingList.items.length, 1, 'Replay must not create another picking request');
    assert.equal(pickingList.items[0].id, receipt.id);
    assert.equal(pickingList.items[0].pendingItemCount, 1);
    const pickingDetailResponse = await fetch(`${base}/api/store/picking-requests/${receipt.id}`,
      { signal: AbortSignal.timeout(10000) });
    assert.equal(pickingDetailResponse.status, 200);
    assert.equal(pickingDetailResponse.headers.get('Cache-Control'), 'no-store');
    const pickingDetail = await pickingDetailResponse.json();
    assert.ok(isStorePickingDetail(pickingDetail), 'The store decoder must accept the real pending detail');
    assert.equal(pickingDetail.id, receipt.id);
    assert.deepEqual(pickingDetail.items, [{ productId: 101, acceptedName: item.name, acceptedUnitPrice: item.unitPrice,
      acceptedQuantity: 2, reservedQuantity: 2 }]);
    const unknownPicking = await fetch(`${base}/api/store/picking-requests/${randomUUID()}`,
      { signal: AbortSignal.timeout(10000) });
    assert.equal(unknownPicking.status, 404);
    assert.equal((await unknownPicking.json()).code, 'PICKING_REQUEST_NOT_FOUND');
    const afterStoreReads = await (await fetch(`${base}/api/products`, { signal: AbortSignal.timeout(10000) })).json();
    assert.deepEqual(afterStoreReads, afterReplay, 'Store GETs must not change the catalog or reservation');

    const conflict = await post(request, key, randomUUID());
    assert.equal(conflict.status, 409);
    const scopeError = await conflict.json();
    assert.ok(isApiError(scopeError), 'The actual frontend decoder must accept the real error');
    assert.equal(scopeError.code, 'LOCAL_DEVELOPMENT_CONTEXT_CHANGED');
    const invalid = await post({ items: [] }, randomUUID());
    assert.equal(invalid.status, 400);
    const inputError = await invalid.json();
    assert.ok(isApiError(inputError));
    assert.equal(inputError.code, 'INVALID_REQUEST');

    const remaining = await post({ items: [{ ...request.items[0], quantity: 18 }] }, randomUUID());
    assert.equal(remaining.status, 201);
    assert.equal((await remaining.json()).items[0].acceptedQuantity, 18);
    const empty = await post({ items: [{ ...request.items[0], quantity: 1 }] }, randomUUID());
    assert.equal(empty.status, 201);
    const excluded = await empty.json();
    assert.ok(isReceipt(excluded), 'The frontend decoder must accept real excluded items with null fields');
    assert.equal(excluded.items[0].reason, 'INSUFFICIENT_STOCK');
    const soldOut = await (await fetch(`${base}/api/products`, { signal: AbortSignal.timeout(10000) })).json();
    assert.ok(isProductList(soldOut));
    assert.equal(soldOut.items.find(item => item.productId === 101).availableQuantity, 0);
    const replayAtZero = await post(request);
    assert.equal(replayAtZero.status, 200);
    assert.deepEqual(await replayAtZero.json(), receipt);
    const pendingAtZeroResponse = await fetch(`${base}/api/store/picking-requests`, { signal: AbortSignal.timeout(10000) });
    assert.equal(pendingAtZeroResponse.status, 200);
    const pendingAtZero = await pendingAtZeroResponse.json();
    assert.ok(isStorePickingList(pendingAtZero));
    assert.equal(pendingAtZero.items.length, 2, 'All-excluded requests stay out; both accepted requests remain at zero available');
    const excludedPicking = await fetch(`${base}/api/store/picking-requests/${excluded.id}`,
      { signal: AbortSignal.timeout(10000) });
    assert.equal(excludedPicking.status, 404);
    assert.equal((await excludedPicking.json()).code, 'PICKING_REQUEST_NOT_FOUND');
    console.log('HTTP integration passed: five live OpenAPI paths, store list/detail/404 and read-only stock, products, 201/200/GET, scope409, exactly-once reservation.');
  } finally {
    try {
      if (!launchError && !exited) {
        execFileSync('java', ['--add-modules', 'jdk.attach', '-cp', directory, 'StopBackend', String(app.pid), jdbcUrl],
          { timeout: 45000, stdio: 'pipe', windowsHide: true });
        const deadline = Date.now() + 30000;
        while (!exited && Date.now() < deadline) await delay(100);
      }
      if (!launchError) {
        assert.equal(exited?.code, 0, `Expected graceful backend exit; ${JSON.stringify(exited)}`);
        const text = fs.readFileSync(logPath, 'utf8');
        assert.match(text, /Graceful shutdown complete/);
        assert.match(text, /Shutdown completed\./);
        console.log('Owned Spring/Hikari process stopped normally (exit 0).');
      }
    } finally {
      fs.closeSync(log);
      // Retain only diagnostic logs in the ignored report folder; no database is copied or deleted.
      const reports = path.join(frontend, 'test-results');
      fs.mkdirSync(reports, { recursive: true });
      fs.copyFileSync(logPath, path.join(reports, 'http-backend.log'));
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
