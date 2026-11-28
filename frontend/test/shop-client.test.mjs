import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(new URL('../src/api.ts', import.meta.url), 'utf8');
const javascript = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;

async function client(fetch, onRetry = (finish) => finish()) {
  let account = 'demo-asha';
  const context = vm.createContext({
    fetch, Headers, AbortSignal,
    setTimeout: (finish) => { onRetry(finish); },
  });
  const module = new vm.SourceTextModule(javascript, {
    context, initializeImportMeta: (meta) => { meta.env = { DEV: true }; },
  });
  await module.link((specifier) => {
    if (specifier === './runtime') return new vm.SyntheticModule(['runtime'], function () {
      this.setExport('runtime', { apiUrl: 'https://shop.example' });
    }, { context });
    assert.equal(specifier, './marketplace-api');
    return new vm.SyntheticModule(['accessToken', 'marketplaceAccount'], function () {
      this.setExport('accessToken', async () => account);
      this.setExport('marketplaceAccount', () => account);
    }, { context });
  });
  await module.evaluate();
  return { api: module.namespace, switchTo: (next) => { account = next; } };
}

test('a delayed pickup-pass response is refused after the account changes', async () => {
  let deliver;
  const { api, switchTo } = await client(() => new Promise((done) => { deliver = done; }));
  const pending = api.getMyReservations();
  await new Promise(setImmediate);
  switchTo('demo-ravi');
  deliver(Response.json([{ id: 'ashas-pass', code: '123456' }]));
  await assert.rejects(pending, (error) => error.status === 401 && /account changed/.test(error.message));
});

test('account isolation also holds while a successful response body is decoding', async () => {
  let decode;
  const { api, switchTo } = await client(async () => ({
    ok: true, json: () => new Promise((done) => { decode = done; }),
  }));
  const pending = api.getMyReservations();
  await new Promise(setImmediate);
  switchTo('demo-ravi');
  decode([{ id: 'ashas-pass', code: '123456' }]);
  await assert.rejects(pending, (error) => error.status === 401);
});

test('a throttled reservation never retries with the next account token', async () => {
  const sent = [];
  let switchAccount;
  const { api, switchTo } = await client(async (_url, options) => {
    sent.push(options.headers.get('authorization'));
    return Response.json({ error: 'Busy' }, { status: 429 });
  }, (finish) => { switchAccount(); finish(); });
  switchAccount = () => switchTo('demo-ravi');
  await assert.rejects(api.reserveItem('one-attempt', 'item-01'), (error) => error.status === 401);
  assert.deepEqual(sent, ['Bearer demo-asha']);
});

test('aborting a reservation invalidates its result even after switching back', async () => {
  let deliver;
  const { api, switchTo } = await client(() => new Promise((done) => { deliver = done; }));
  const controller = new AbortController();
  const pending = api.reserveItem('one-attempt', 'item-01', controller.signal);
  await new Promise(setImmediate);
  switchTo('demo-ravi');
  controller.abort();
  switchTo('demo-asha');
  deliver(Response.json({ id: 'one-attempt', code: '123456' }));
  await assert.rejects(pending, { name: 'AbortError' });
});

test('an aborted individual status read never starts a request', async () => {
  let requests = 0;
  const { api } = await client(async () => { requests++; return Response.json({}); });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(api.getReservation('private-pass', controller.signal), { name: 'AbortError' });
  assert.equal(requests, 0);
});

test('a same-account reservation retry keeps its original id and succeeds', async () => {
  const sent = [];
  const { api } = await client(async (_url, options) => {
    sent.push({ token: options.headers.get('authorization'), body: options.body });
    return sent.length === 1
      ? Response.json({ error: 'Busy' }, { status: 503 })
      : Response.json({ id: 'one-attempt', code: '123456' });
  });
  assert.equal((await api.reserveItem('one-attempt', 'item-01')).code, '123456');
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
});
