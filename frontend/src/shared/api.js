export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, headers } = {}) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method, credentials: 'same-origin',
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, '서버에 연결하지 못했어요. 실행 상태를 확인해 주세요.');
  }
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'));
    throw new ApiError(response.status, data?.error ?? '서버 응답을 확인할 수 없어요.');
  }
  return data;
}

export const api = {
  login: (body) => request('/auth/login', { method: 'POST', body }),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  session: () => request('/auth/session'),
  logout: () => request('/auth/logout', { method: 'POST', body: {} }),
  balance: () => request('/me'),
  transactions: () => request('/me/transactions'),
  requests: () => request('/me/redemptions'),
  redeem: (amount, key) => request('/me/redemptions', {
    method: 'POST', body: { amount }, headers: { 'Idempotency-Key': key },
  }),
  findMembers: (nickname) => request('/admin/members?' + new URLSearchParams({ nickname })),
  member: (id) => request('/admin/members/' + encodeURIComponent(id)),
  rename: (id, body) => request('/admin/members/' + encodeURIComponent(id) + '/nickname', { method: 'PATCH', body }),
  adminTransactions: (memberId) => request('/admin/transactions' +
    (memberId ? '?' + new URLSearchParams({ memberId }) : '')),
  adminRequests: () => request('/admin/redemptions?status=ALL'),
  decide: (id, decision) => request('/admin/redemptions/' + encodeURIComponent(id) + '/decision', {
    method: 'POST', body: { decision },
  }),
  games: () => request('/admin/games'),
  syncRuns: () => request('/admin/sync-runs'),
  gameReviews: () => request('/admin/game-reviews'),
};
