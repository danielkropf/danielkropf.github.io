import assert from 'node:assert/strict';

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, v),
  removeItem: (k) => storage.delete(k),
};
let row = null, transform = (data) => data, writes = 0;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), body = opts.body ? JSON.parse(opts.body) : null, method = opts.method || 'GET';
  const res = (value, status = 200) => new Response(JSON.stringify(value), { status });
  if (u.pathname.startsWith('/auth/v1/token'))
    return res({ access_token: 'mock', refresh_token: 'mock', expires_at: Date.now() / 1000 + 3600, user: { id: 'user-A' } });
  assert.equal(opts.headers.Authorization, 'Bearer mock');
  if (method === 'GET') return res(row ? [row] : []);
  if (method === 'POST') {
    if (row) return res({ message: 'duplicate' }, 409);
    row = { ...body };
  } else if (method === 'PATCH') {
    if (!row || u.searchParams.get('revision') !== 'eq.' + row.revision) return res([]);
    row = { ...row, ...body };
  } else throw Error('Unexpected request');
  ++writes;
  return res(transform([structuredClone(row)]), method === 'POST' ? 201 : 200);
};
const client = async (name) => {
  const api = await import('./cloud-sync.js?client=' + name);
  api.config.url = 'https://mock.invalid';
  api.config.key = 'test-public';
  return api;
};
const a = await client('A');
await a.authenticate('test@example.invalid', 'mock-only');
assert.equal(await a.pull(), null);
assert.equal(await a.push({ profile: {}, run: { phase: 'prep', wave: 2 } }), 1);
const b = await client('B');
assert.equal((await b.pull()).run.wave, 2);
assert.equal(await a.push({ profile: {}, run: { phase: 'battle', wave: 3 } }), 2);
await assert.rejects(b.push({ profile: {}, run: { phase: 'prep', wave: 2 } }), /Outro dispositivo/);
assert.equal((await b.pull()).run.wave, 3);
assert.equal(await b.push({ profile: {}, run: { phase: 'prep', wave: 3 } }), 3);
console.log('PASS mock cloud: synchronized checkpoint, rejected stale writer, resumed revision');

const payload = { profile: {}, run: { phase: 'battle', rev: 6, wave: 4 } };
for (const badEcho of [
  ([r]) => [{ ...r, user_id: 'different' }],
  ([r]) => [{ ...r, payload: null }],
  ([r]) => [{ ...r, payload: { ...r.payload, run: { ...r.payload.run, rev: 5 } } }],
  ([r]) => [{ ...r, revision: r.revision - 1 }],
  ([r]) => [r, r],
]) {
  transform = badEcho;
  await assert.rejects(b.push(payload), /confirmar/);
  await assert.rejects(b.push(payload), /Carregue/);
  assert.deepEqual(await b.pull(), payload);
}
transform = ([r]) => [{ ...r, payload: { run: r.payload.run, profile: r.payload.profile } }];
await b.push(payload);
console.log('PASS incomplete, wrong or ambiguous acknowledgements never authorize the next write');

const count = writes;
await assert.rejects(b.push(payload, () => false), /alterada/);
await a.authenticate('test@example.invalid', 'mock-only');
assert.equal(b.currentSession(), false);
await assert.rejects(b.push(payload), /Sessão alterada/);
await assert.rejects(b.pull(), /Sessão alterada/);
await assert.rejects(b.logout(), /Sessão alterada/);
assert.equal(writes, count);
assert.equal(a.currentSession(), true);
console.log('PASS fresh login invalidates stale actions even for the same user');
