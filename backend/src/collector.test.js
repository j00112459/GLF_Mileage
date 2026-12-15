import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from './api.js';
import { sqlitePersistence } from './sqlite.js';

test('SQLite restart, collector authorization, KST and historic course rules, duplicate awards, and review queue', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'round-rewards-'));
  const db = join(dir, 'test.sqlite');
  const secret = 'collector-integration-test';
  let store = sqlitePersistence(db);
  let api = createApi(store, { collectorKey: secret });

  async function call(path, body, { key, cookie, auth = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) headers.Authorization = 'Bearer ' + secret;
    if (key) headers['Idempotency-Key'] = key;
    if (cookie) headers.Cookie = cookie;
    const result = await api(new Request('http://localhost/api' + path, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body),
    }));
    return { status: result.status, data: await result.json(), cookie: result.headers.get('set-cookie')?.split(';')[0] };
  }
  const collect = (path, body, key) => call('/collector/runs' + path, body, { key });
  async function start(type, targetDate, key, bootstrap) {
    const result = await collect('', { type, targetDate, bootstrap }, key);
    assert.ok([200, 201].includes(result.status), JSON.stringify(result.data));
    return result.data.runId;
  }
  const finish = (id, n) => collect('/' + id + '/finish', { result: 'COMPLETE', sourceCount: n, checkedCount: n });
  const course = { sourceCourseId: 'course-a', courseName: '예시 CC', courseDifficulty: 4.5, greenDifficulty: 5 };
  const game = { sourceGameId: 'first', sourceCourseId: 'course-a', courseName: '예시 CC',
    startedAt: '2026-12-14T23:00:00+09:00', endedAt: '2026-12-15T01:00:00+09:00', completedNormally: true,
    completedHoles: 18, participants: [
      { nickname: '주말골*', records: [2, 1, 0, 0] },
      { nickname: '미가입', records: [1, 0, 0, 0] },
      { nickname: '게스트', guest: true, records: [1, 0, 0, 0] },
    ] };

  try {
    assert.equal((await call('/collector/runs', { targetDate: '2026-12-14', type: 'GAMES' }, { key: 'denied', auth: false })).status, 401);
    const seed = await start('COURSES', '2026-12-08', 'seed', true);
    assert.equal((await collect('/' + seed + '/courses', { courses: [course] })).status, 200);
    assert.equal((await finish(seed, 1)).status, 200);
    assert.equal((await collect('', { type: 'COURSES', targetDate: '2026-12-15' }, 'early')).status, 409);
    const monday = await start('GAMES', '2026-12-14', 'monday');
    assert.equal(await start('GAMES', '2026-12-14', 'monday'), monday);
    const uploads = await Promise.all([1, 2].map(() => collect('/' + monday + '/games', { games: [game] })));
    assert.ok(uploads.every((row) => row.status === 200));
    assert.equal(uploads.reduce((sum, row) => sum + row.data.awarded, 0), 1);
    assert.equal(uploads.reduce((sum, row) => sum + row.data.duplicate, 0), 1);
    assert.equal((await finish(monday, 2)).status, 409);
    assert.equal((await finish(monday, 1)).status, 200);

    const update = await start('COURSES', '2026-12-15', 'updated-course');
    assert.equal((await collect('/' + update + '/courses', { courses: [{ ...course, greenDifficulty: 3.5 }] })).status, 200);
    assert.equal((await finish(update, 1)).status, 200);
    const late = await start('GAMES', '2026-12-14', 'late-rounds');
    const lateResult = await collect('/' + late + '/games', { games: [
      { ...game, sourceGameId: 'late' },
      { ...game, sourceGameId: 'early-end', completedNormally: false, completedHoles: 9 },
    ] });
    assert.deepEqual(lateResult.data, { awarded: 1, duplicate: 0, excluded: 4, needsReview: 1 });
    const tuesday = await start('GAMES', '2026-12-15', 'tuesday');
    const tuesdayResult = await collect('/' + tuesday + '/games', { games: [{
      ...game, sourceGameId: 'ineligible-course', startedAt: '2026-12-15T10:00:00+09:00', endedAt: '2026-12-15T12:00:00+09:00',
    }] });
    assert.equal(tuesdayResult.data.excluded, 3);
    const failure = await start('GAMES', '2026-12-16', 'failure');
    const empty = await start('GAMES', '2026-12-17', 'empty');
    assert.equal((await collect('/' + failure + '/finish', { result: 'FAILED', sourceCount: 1, checkedCount: 0 })).data.status, 'FAILED');
    assert.equal((await finish(empty, 0)).data.status, 'COMPLETE');

    const customer = await call('/auth/login', { identifier: '주말골퍼', password: 'round1234' });
    const admin = await call('/auth/login', { identifier: 'admin', password: 'admin1234' });
    assert.equal(customer.status, 200);
    assert.equal(admin.status, 200);
    store.close();
    store = sqlitePersistence(db);
    api = createApi(store, { collectorKey: secret });
    assert.equal((await call('/me', undefined, { cookie: customer.cookie })).data.balance, 7800);
    assert.equal((await call('/admin/game-reviews', undefined, { cookie: customer.cookie })).status, 403);
    const reviews = await call('/admin/game-reviews?gameDate=2026-12-14', undefined, { cookie: admin.cookie });
    assert.equal(reviews.data.length, 2);
    assert.ok(reviews.data.every(({ reason }) => reason === 'MEMBER_UNKNOWN'));
    assert.equal((await call('/admin/sync-runs?targetDate=2026-12-16', undefined, { cookie: admin.cookie })).data[0].status, 'FAILED');
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});
