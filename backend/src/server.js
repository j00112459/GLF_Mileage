import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { ApiError, createRewardsStore } from './rewards-store.js';

const cookieName = 'round_rewards_session';
const tokenFrom = (req) => req.headers.cookie?.split(';').map((part) => part.trim())
  .find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);

function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(status === 204 ? undefined : JSON.stringify(data));
}

function cookie(token, maxAge) {
  const lifetime = maxAge === null ? '' : '; Max-Age=' + maxAge;
  return cookieName + '=' + token + '; HttpOnly; SameSite=Strict; Path=/api' + lifetime;
}

async function readBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    throw new ApiError(415, 'JSON 요청 본문이 필요해요.');
  }
  let size = 0;
  const parts = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 16384) {
      req.resume();
      throw new ApiError(413, '요청이 너무 커요.');
    }
    parts.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch {
    throw new ApiError(400, '요청 형식을 확인해 주세요.');
  }
}

export function createApiServer(store = createRewardsStore()) {
  return createServer(async (req, res) => {
    try {
      const { pathname, searchParams: query } = new URL(req.url, 'http://localhost');
      const route = req.method + ' ' + pathname;
      const token = tokenFrom(req);
      if (req.method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site') {
        throw new ApiError(403, '허용되지 않은 출처에서 보낸 요청이에요.');
      }
      if (route === 'POST /api/auth/register') return send(res, 201, store.register(await readBody(req)));
      if (route === 'POST /api/auth/login') {
        const result = store.login(await readBody(req));
        store.logout(token);
        return send(res, 200, result.account, { 'Set-Cookie': cookie(result.token, result.maxAge) });
      }
      if (route === 'POST /api/auth/logout') {
        await readBody(req);
        store.logout(token);
        return send(res, 204, null, { 'Set-Cookie': cookie('', 0) });
      }
      if (route === 'GET /api/auth/session') return send(res, 200, store.session(token));
      if (!pathname.startsWith('/api/me') && !pathname.startsWith('/api/admin/')) {
        throw new ApiError(404, '요청한 API가 없어요.');
      }
      const account = store.session(token);
      const role = pathname.startsWith('/api/admin/') ? 'admin' : 'customer';
      if (account.role !== role) throw new ApiError(403, '이 화면에 접근할 권한이 없어요.');

      if (route === 'GET /api/me') return send(res, 200, store.summary(account.id));
      if (route === 'GET /api/me/transactions') return send(res, 200, store.transactions(account.id, query.get('type') ?? 'ALL'));
      if (route === 'GET /api/me/redemptions') return send(res, 200, store.requests(account.id, query.get('status')?.toLowerCase()));
      if (route === 'POST /api/me/redemptions') {
        const body = await readBody(req);
        const { replay, request } = store.submit(account.id, body.amount, req.headers['idempotency-key']);
        return send(res, replay ? 200 : 201, request);
      }
      if (route === 'GET /api/admin/members') return send(res, 200, store.findMembers(query.get('nickname') ?? ''));
      if (route === 'GET /api/admin/transactions') {
        return send(res, 200, store.transactions(query.get('memberId') ?? undefined, query.get('type') ?? 'ALL'));
      }
      if (route === 'GET /api/admin/redemptions') return send(res, 200, store.requests(null, query.get('status')?.toLowerCase() ?? 'pending'));
      if (route === 'GET /api/admin/games') return send(res, 200, store.games());

      const details = /^\/api\/admin\/members\/([^/]+)$/.exec(pathname);
      if (details && req.method === 'GET') return send(res, 200, store.summary(decodeURIComponent(details[1])));
      const rename = /^\/api\/admin\/members\/([^/]+)\/nickname$/.exec(pathname);
      if (rename && req.method === 'PATCH') {
        return send(res, 200, store.rename(decodeURIComponent(rename[1]), await readBody(req)));
      }
      const decision = /^\/api\/admin\/redemptions\/([^/]+)\/decision$/.exec(pathname);
      if (decision && req.method === 'POST') {
        return send(res, 200, store.decide(decodeURIComponent(decision[1]), (await readBody(req)).decision));
      }
      throw new ApiError(404, '요청한 API가 없어요.');
    } catch (error) {
      if (!(error instanceof ApiError) && !(error instanceof URIError)) console.error(error);
      if (!res.destroyed) send(res, error.status ?? (error instanceof URIError ? 400 : 500),
        { error: error instanceof ApiError ? error.message : '요청을 처리하지 못했어요.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4100);
  createApiServer().listen(port, '127.0.0.1', () => console.log('Rewards mock API: http://127.0.0.1:' + port));
}
