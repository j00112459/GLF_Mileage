import { timingSafeEqual } from 'node:crypto';
import { ApiError, createRewardsStore, initialState } from './rewards-store.js';
import { collector } from './collector.js';

const cookieName = 'round_rewards_session';
function send(status, data, headers = {}) {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}
function cookie(token, maxAge, secure) {
  const lifetime = maxAge === null ? '' : '; Max-Age=' + maxAge;
  return cookieName + '=' + token + '; HttpOnly; SameSite=Strict; Path=/api' + lifetime + (secure ? '; Secure' : '');
}
async function json(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? '')) throw new ApiError(415, 'JSON 요청이 필요해요.');
  let content = '';
  let size = 0;
  const decoder = new TextDecoder();
  const reader = req.body?.getReader();
  if (reader) {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 262144) {
        await reader.cancel();
        throw new ApiError(413, '요청이 너무 커요.');
      }
      content += decoder.decode(value, { stream: true });
    }
  }
  try {
    const object = JSON.parse(content + decoder.decode());
    if (!object || Array.isArray(object) || typeof object !== 'object') throw new Error();
    return object;
  } catch {
    throw new ApiError(400, '요청 형식을 확인해 주세요.');
  }
}
function dispatch(req, state, body, options) {
  const { pathname, searchParams: query, protocol } = new URL(req.url);
  const route = req.method + ' ' + pathname;
  const secure = (options.secure ?? protocol === 'https:') && protocol === 'https:';
  const token = req.headers.get('cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const store = createRewardsStore(state);
  const collect = collector(state, options.eagleReward);
  if (pathname.startsWith('/api/collector/')) {
    const expected = Buffer.from('Bearer ' + (options.collectorKey ?? ''));
    const supplied = Buffer.from(req.headers.get('authorization') ?? '');
    if (!options.collectorKey || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      throw new ApiError(401, '수집기 인증이 필요해요.');
    }
    if (route === 'POST /api/collector/runs') {
      const result = collect.start(body, req.headers.get('idempotency-key'));
      return send(result.replay ? 200 : 201, result.run);
    }
    const match = /^\/api\/collector\/runs\/([^/]+)\/(games|courses|finish)$/.exec(pathname);
    if (req.method === 'POST' && match) {
      const [, encodedId, action] = match;
      return send(200, collect[action](decodeURIComponent(encodedId), action === 'finish' ? body : body[action]));
    }
    throw new ApiError(404, '요청한 수집기 API가 없어요.');
  }
  if (route === 'POST /api/auth/register') return send(201, store.register(body));
  if (route === 'POST /api/auth/login') {
    const result = store.login(body);
    store.logout(token);
    return send(200, result.account, { 'Set-Cookie': cookie(result.token, result.maxAge, secure) });
  }
  if (route === 'POST /api/auth/logout') {
    store.logout(token);
    return send(204, null, { 'Set-Cookie': cookie('', 0, secure) });
  }
  if (route === 'GET /api/auth/session') return send(200, store.session(token));
  if (!pathname.startsWith('/api/me') && !pathname.startsWith('/api/admin/')) {
    throw new ApiError(404, '요청한 API가 없어요.');
  }
  const account = store.session(token);
  const role = pathname.startsWith('/api/admin/') ? 'admin' : 'customer';
  if (account.role !== role) throw new ApiError(403, '이 화면에 접근할 권한이 없어요.');

  if (route === 'GET /api/me') return send(200, store.summary(account.id));
  if (route === 'GET /api/me/transactions') return send(200, store.transactions(account.id, query.get('type') ?? 'ALL'));
  if (route === 'GET /api/me/redemptions') return send(200, store.requests(account.id, query.get('status')?.toLowerCase()));
  if (route === 'POST /api/me/redemptions') {
    const { replay, request } = store.submit(account.id, body.amount, req.headers.get('idempotency-key'));
    return send(replay ? 200 : 201, request);
  }
  if (route === 'GET /api/admin/members') return send(200, store.findMembers(query.get('nickname') ?? ''));
  if (route === 'GET /api/admin/transactions') {
    return send(200, store.transactions(query.get('memberId') ?? undefined, query.get('type') ?? 'ALL'));
  }
  if (route === 'GET /api/admin/redemptions') return send(200, store.requests(null, query.get('status')?.toLowerCase() ?? 'pending'));
  if (route === 'GET /api/admin/games') return send(200, store.games());
  if (route === 'GET /api/admin/sync-runs') return send(200, collect.runs(query.get('type'), query.get('targetDate')));
  if (route === 'GET /api/admin/game-reviews') return send(200, collect.reviews(query.get('gameDate'), query.get('reason')));

  const details = /^\/api\/admin\/members\/([^/]+)$/.exec(pathname);
  if (details && req.method === 'GET') return send(200, store.summary(decodeURIComponent(details[1])));
  const rename = /^\/api\/admin\/members\/([^/]+)\/nickname$/.exec(pathname);
  if (rename && req.method === 'PATCH') {
    return send(200, store.rename(decodeURIComponent(rename[1]), body));
  }
  const decision = /^\/api\/admin\/redemptions\/([^/]+)\/decision$/.exec(pathname);
  if (decision && req.method === 'POST') {
    return send(200, store.decide(decodeURIComponent(decision[1]), (body).decision));
  }
  throw new ApiError(404, '요청한 API가 없어요.');
}

export function createApi(persistence, options = {}) {
  let seed;
  return async (request) => {
    try {
      const mutate = request.method !== 'GET' && request.method !== 'HEAD';
      const origin = request.headers.get('origin');
      if (mutate && (request.headers.get('sec-fetch-site') === 'cross-site' || (origin && origin !== new URL(request.url).origin))) {
        throw new ApiError(403, '허용되지 않은 요청 출처예요.');
      }
      const body = mutate ? await json(request) : null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const record = await persistence.load();
        if (!record) seed ??= initialState(options);
        const state = record?.state ?? structuredClone(seed);
        const result = dispatch(request, state, body, options);
        if (!mutate || await persistence.save(record?.version ?? null, state)) return result;
      }
      throw new ApiError(503, '다른 요청을 처리 중이에요. 다시 시도해 주세요.');
    } catch (error) {
      if (!(error instanceof ApiError) && !(error instanceof URIError)) console.error(error);
      return send(error.status ?? (error instanceof URIError ? 400 : 500),
        { error: error instanceof ApiError ? error.message : '요청을 처리하지 못했어요.' });
    }
  };
}
