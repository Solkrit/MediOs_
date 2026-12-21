import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const apiSource = (await readFile(new URL('../src/services/apiService.js', import.meta.url), 'utf8'))
  .replaceAll('import.meta.env', '({ VITE_API_BASE_URL: "https://api.test" })');
const apiUrl = `data:text/javascript;base64,${Buffer.from(apiSource).toString('base64')}`;
const source = (await readFile(new URL('../src/services/serverReadiness.js', import.meta.url), 'utf8'))
  .replace("'./apiService.js'", JSON.stringify(apiUrl));
const { createServerReadiness } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const healthy = () => new Response(JSON.stringify({ status: 'ok', database: 'up' }));

test('warm server needs just one read-only health request', async () => {
  let requests = 0;
  await createServerReadiness({ fetcher: async (url, options) => {
    requests++; assert.equal(url, 'https://api.test/health');
    assert.equal(options.method, 'GET'); assert.equal(options.cache, 'no-store');
    assert.equal(options.body, undefined); assert.equal(options.headers, undefined);
    return healthy();
  } })();
  assert.equal(requests, 1);
});

test('cold startup beyond 15 seconds retries only health until the database is ready', async () => {
  let clock = 0, requests = 0; const sleeps = [];
  const ready = createServerReadiness({ now: () => clock, sleep: async ms => { sleeps.push(ms); clock += ms; }, fetcher: async () => {
    requests++; clock += 10000;
    if (requests === 1) return new Response('<html>Starting the service</html>');
    if (requests === 2) throw new TypeError('Temporarily unreachable');
    if (requests === 3) return new Response(JSON.stringify({ status: 'ok', database: 'down' }));
    if (requests === 4) return new Response('Starting', { status: 502 });
    return healthy();
  } });
  await ready();
  assert.equal(requests, 5); assert.ok(clock > 15000 && clock < 120000);
  assert.deepEqual(sleeps, [2000, 2000, 2000, 2000]);
});

test('startup failure stops at the two-minute deadline and permits a fresh retry', async () => {
  let clock = 0, healthyNow = false, requests = 0;
  const ready = createServerReadiness({ now: () => clock, sleep: async ms => { clock += ms; }, fetcher: async () => {
    requests++; clock += Math.min(15000, 120000 - clock);
    return healthyNow ? healthy() : new Response('Unavailable', { status: 503 });
  } });
  await assert.rejects(ready(), /taking too long.*try signing in again/);
  assert.equal(clock, 120000); assert.ok(requests < 10);
  healthyNow = true;
  await ready();
});

test('permanent endpoint and permission errors fail immediately instead of polling', async () => {
  for (const response of [new Response('Not found', { status: 404 }), new Response('Forbidden', { status: 403 })]) {
    let requests = 0;
    await assert.rejects(createServerReadiness({ fetcher: async () => { requests++; return response; } })(), /API address/);
    assert.equal(requests, 1);
  }
});

test('a hanging health attempt is aborted after 15 seconds and only health is retried', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = 0, requests = 0, firstSignal;
  const ready = createServerReadiness({ now: () => clock, sleep: async ms => { clock += ms; }, fetcher: async (_url, options) => {
    requests++;
    if (requests > 1) return healthy();
    firstSignal = options.signal;
    return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  } });
  const waiting = ready();
  clock = 15000;
  t.mock.timers.tick(15000);
  await waiting;
  assert.equal(firstSignal.aborted, true); assert.equal(requests, 2);
});

test('cancelling a pending health request aborts its fetch without another request', async () => {
  const controller = new AbortController(); let requests = 0, cancelled = false;
  const ready = createServerReadiness({ fetcher: (_url, options) => new Promise((_resolve, reject) => {
    requests++;
    options.signal.addEventListener('abort', () => { cancelled = true; reject(options.signal.reason); }, { once: true });
    queueMicrotask(() => controller.abort());
  }) });
  await assert.rejects(ready({ signal: controller.signal }));
  assert.equal(requests, 1); assert.equal(cancelled, true);
});

test('an already cancelled wait never contacts the server', async () => {
  let requests = 0; const controller = new AbortController(); controller.abort();
  await assert.rejects(createServerReadiness({ fetcher: async () => { requests++; return healthy(); } })({ signal: controller.signal }));
  assert.equal(requests, 0);
});
