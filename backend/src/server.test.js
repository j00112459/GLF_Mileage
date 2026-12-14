import { once } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApiServer } from './server.js';

test('customer and admin share a server ledger with role checks and one-time decisions', async (t) => {
  const server = createApiServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';

  async function call(path, { method = 'GET', cookie, body, key } = {}) {
    const headers = new Headers();
    if (cookie) headers.set('Cookie', cookie);
    if (key) headers.set('Idempotency-Key', key);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0],
      data: response.status === 204 ? null : await response.json() };
  }

  async function login(identifier, password) {
    const response = await call('/auth/login', { method: 'POST', body: { identifier, password } });
    assert.equal(response.status, 200);
    assert.ok(response.cookie);
    assert.equal('passwordHash' in response.data, false);
    return response.cookie;
  }

  assert.equal((await call('/me')).status, 401);
  const customer = await login('주말골퍼', 'round1234');
  const admin = await login('admin', 'admin1234');
  assert.equal((await call('/me', { cookie: admin })).status, 403);
  assert.equal((await call('/admin/transactions', { cookie: customer })).status, 403);
  assert.equal((await call('/me', { cookie: customer })).data.balance, 6400);

  const submit = (amount, key) => call('/me/redemptions', { method: 'POST', cookie: customer, body: { amount }, key });
  assert.equal((await submit(1999, 'bad')).status, 400);
  assert.equal((await submit(6401, 'over')).status, 400);
  const [first, retry] = await Promise.all([submit(2000, 'same-key'), submit(2000, 'same-key')]);
  assert.deepEqual([first.status, retry.status].sort(), [200, 201]);
  assert.equal(first.data.id, retry.data.id);
  assert.equal((await submit(3000, 'same-key')).status, 409);
  assert.equal((await submit(2000, 'other-key')).status, 409);
  assert.equal((await call('/me', { cookie: customer })).data.balance, 6400);

  const decision = (value, cookie = admin, id = first.data.id) => call('/admin/redemptions/' + id + '/decision', {
    method: 'POST', cookie, body: { decision: value },
  });
  assert.equal((await decision('APPROVE', customer)).status, 403);
  const approved = await Promise.all([decision('APPROVE'), decision('APPROVE')]);
  assert.deepEqual(approved.map(({ status }) => status).sort(), [200, 409]);
  assert.equal((await call('/me', { cookie: customer })).data.balance, 4400);
  const cancelled = await Promise.all([decision('CANCEL'), decision('CANCEL')]);
  assert.deepEqual(cancelled.map(({ status }) => status).sort(), [200, 409]);
  const summary = (await call('/me', { cookie: customer })).data;
  assert.equal(summary.balance, 6400);
  assert.equal(summary.totalEarned, 8400);
  const used = (await call('/me/transactions?type=SPEND', { cookie: customer })).data;
  assert.deepEqual(used.filter((row) => row.requestId === first.data.id).map((row) => row.kind), ['refund', 'spend']);
  const rejectMe = (await submit(2000, 'reject-me')).data;
  assert.equal((await decision('REJECT', admin, rejectMe.id)).status, 200);
  assert.equal((await call('/me', { cookie: customer })).data.balance, 6400);
  assert.ok((await call('/admin/games', { cookie: admin })).data.length);

  const newAccount = { nickname: '새 손님', phoneLast4: '0001', password: 'sample-1234' };
  const register = () => call('/auth/register', { method: 'POST', body: newAccount });
  const registered = await register();
  assert.equal(registered.status, 201);
  assert.equal((await register()).status, 409);
  const newCookie = await login(newAccount.nickname, newAccount.password);
  assert.deepEqual((await call('/me/transactions', { cookie: newCookie })).data, []);
  const rename = (phoneLast4) => call('/admin/members/' + registered.data.memberId + '/nickname', {
    method: 'PATCH', cookie: admin, body: { phoneLast4, newNickname: '변경 손님' },
  });
  assert.equal((await rename('0000')).status, 400);
  assert.equal((await rename('0001')).status, 200);
  assert.equal((await call('/auth/session', { cookie: newCookie })).data.displayName, '변경 손님');
  assert.equal((await call('/auth/logout', { method: 'POST', cookie: newCookie, body: {} })).status, 204);
  assert.equal((await call('/me', { cookie: newCookie })).status, 401);
});
