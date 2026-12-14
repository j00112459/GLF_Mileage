import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mockAccounts, mockLedger, mockMembers, mockRequests } from './mocks/rewards.fixtures.js';
import { minimumRequest, recordRules } from './rewards-policy.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const normalize = (name) => name.normalize('NFC').trim().toLowerCase();
const passwordBytes = (password, salt) => scryptSync(password, salt, 32);
const passwordRecord = (password) => {
  const salt = randomBytes(16).toString('hex');
  return { salt, passwordHash: passwordBytes(password, salt).toString('hex') };
};
const tokenKey = (token) => createHash('sha256').update(token ?? '').digest('hex');
const goodPassword = (password) => typeof password === 'string' && password.length >= 8 && password.length <= 72;
const showAccount = ({ id, nickname, role }) => ({ id, displayName: nickname, role });
const showMember = ({ id, nickname, phoneLast4 }) => ({ id, nickname, phoneLast4 });
const allowedDecisions = {
  APPROVE: ['pending', 'approved'],
  REJECT: ['pending', 'rejected'],
  CANCEL: ['approved', 'cancelled'],
};

export function initialState({ mock = true, adminPassword } = {}) {
  const members = mock ? structuredClone(mockMembers) : [];
  const admin = { id: mockAccounts.admin.id, nickname: mockAccounts.admin.id, role: 'admin' };
  if (mock) {
    Object.assign(admin, passwordRecord(mockAccounts.admin.password));
    Object.assign(members.find(({ id }) => id === mockAccounts.customer.id), passwordRecord(mockAccounts.customer.password));
  } else {
    if (!goodPassword(adminPassword) || adminPassword === mockAccounts.admin.password) {
      throw new Error('GLF_ADMIN_PASSWORD must be configured for non-demo mode.');
    }
    Object.assign(admin, passwordRecord(adminPassword));
  }
  return { members, admin, requests: mock ? structuredClone(mockRequests) : [], sessions: {},
    initialLedger: mock ? structuredClone(mockLedger) : [], games: [], courses: [], runs: [],
    nicknames: members.map(({ id, nickname }) => ({ memberId: id, nickname, from: 0, until: null })) };
}

export function createRewardsStore(state = initialState()) {
  const { members, requests, sessions, admin } = state;

  function member(id) {
    const current = members.find((entry) => entry.id === id);
    if (!current) throw new ApiError(404, '회원을 찾을 수 없어요.');
    return current;
  }

  function checkName(value, ownId) {
    const name = typeof value === 'string' ? value.normalize('NFC').trim() : '';
    if (!name || name.length > 30) throw new ApiError(400, '닉네임을 1~30자로 입력해 주세요.');
    const key = normalize(name);
    if (key === admin.id || members.some((entry) => entry.id !== ownId && normalize(entry.nickname) === key)) {
      throw new ApiError(409, '이미 사용 중인 닉네임이에요.');
    }
    return name;
  }

  function register({ nickname, phoneLast4, password }) {
    const name = checkName(nickname);
    if (typeof phoneLast4 !== 'string' || !/^\d{4}$/.test(phoneLast4)) {
      throw new ApiError(400, '전화번호 뒤 4자리를 입력해 주세요.');
    }
    if (!goodPassword(password)) throw new ApiError(400, '비밀번호를 8~72자로 입력해 주세요.');
    const account = { id: randomUUID(), nickname: name, phoneLast4, role: 'customer', ...passwordRecord(password) };
    members.push(account);
    state.nicknames.push({ memberId: account.id, nickname: name, from: Date.now(), until: null });
    return { memberId: account.id, nickname: name };
  }

  function login({ identifier, password, remember }) {
    const key = typeof identifier === 'string' && identifier.length <= 128 ? normalize(identifier) : '';
    const account = key === admin.id ? admin : members.find((entry) => normalize(entry.nickname) === key);
    if (!goodPassword(password) || !account?.passwordHash ||
      !timingSafeEqual(passwordBytes(password, account.salt), Buffer.from(account.passwordHash, 'hex'))) {
      throw new ApiError(401, '로그인 정보를 다시 확인해 주세요.');
    }
    const token = randomBytes(32).toString('hex');
    const lifetime = remember === true ? 7 * 86400 : 12 * 3600;
    const now = Date.now();
    for (const [id, session] of Object.entries(sessions)) if (session.expires <= now) delete sessions[id];
    sessions[tokenKey(token)] = { accountId: account.id, expires: now + lifetime * 1000 };
    return { token, maxAge: remember === true ? lifetime : null, account: showAccount(account) };
  }

  function session(token) {
    const active = sessions[tokenKey(token)];
    if (!active || active.expires <= Date.now()) {
      throw new ApiError(401, '다시 로그인해 주세요.');
    }
    return showAccount(active.accountId === admin.id ? admin : member(active.accountId));
  }

  function ledger() {
    const changes = requests.flatMap((entry) => {
      if (!entry.approvedAt) return [];
      const fields = { memberId: entry.memberId, requestId: entry.id, course: null };
      const debit = { ...fields, date: entry.approvedAt, kind: 'spend', detail: '매장 결제', amount: -entry.amount };
      return entry.status === 'cancelled'
        ? [{ ...fields, date: entry.completedAt, kind: 'refund', detail: '사용 승인 취소', amount: entry.amount }, debit]
        : [debit];
    });
    return [...changes, ...state.initialLedger, ...state.games.flatMap(({ credits }) => credits)].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }

  function transactions(memberId, type = 'ALL') {
    if (!['ALL', 'EARN', 'SPEND'].includes(type)) throw new ApiError(400, '거래 구분을 다시 확인해 주세요.');
    return ledger().filter((row) => (!memberId || row.memberId === memberId) &&
      (type === 'ALL' || (type === 'EARN' ? row.kind === 'earn' : row.kind !== 'earn')))
      .map((row) => ({ ...row, nickname: member(row.memberId).nickname }));
  }

  function summary(id) {
    const { nickname } = member(id);
    const rows = transactions(id);
    const earned = rows.filter((row) => row.kind === 'earn');
    const balance = rows.reduce((sum, row) => sum + row.amount, 0);
    const totalEarned = earned.reduce((sum, row) => sum + row.amount, 0);
    const records = recordRules.map(({ name }, index) => ({
      name, count: earned.reduce((sum, row) => sum + (row.records?.[index] ?? 0), 0),
    }));
    return { id, nickname, balance, totalEarned, totalSpent: totalEarned - balance, records, minimumRequest };
  }

  function submit(memberId, amount, key) {
    if (typeof key !== 'string' || !/^[\w-]{1,128}$/.test(key)) {
      throw new ApiError(400, '요청 식별값을 확인해 주세요.');
    }
    const previous = requests.find((entry) => entry.memberId === memberId && entry.key === key);
    if (previous) {
      if (previous.amount !== amount) throw new ApiError(409, '같은 요청의 금액을 변경할 수 없어요.');
      return { replay: true, request: publicRequest(previous) };
    }
    if (!Number.isSafeInteger(amount) || amount < minimumRequest || amount > summary(memberId).balance) {
      throw new ApiError(400, '최소 사용금액과 보유 적립금을 다시 확인해 주세요.');
    }
    if (requests.some((entry) => entry.memberId === memberId && entry.status === 'pending')) {
      throw new ApiError(409, '이미 승인 대기 중인 요청이 있어요.');
    }
    const request = { id: randomUUID(), memberId, key, amount, status: 'pending', createdAt: new Date().toISOString() };
    requests.unshift(request);
    return { replay: false, request: publicRequest(request) };
  }

  function publicRequest({ key, ...entry }) {
    return { ...entry, requestId: entry.id };
  }

  function decide(id, decision) {
    const transition = Object.hasOwn(allowedDecisions, decision) ? allowedDecisions[decision] : null;
    if (!transition) throw new ApiError(400, '처리 유형을 다시 확인해 주세요.');
    const request = requests.find((entry) => entry.id === id);
    if (!request) throw new ApiError(404, '요청을 찾을 수 없어요.');
    const [from, to] = transition;
    if (request.status !== from) throw new ApiError(409, '이미 처리된 요청이에요.');
    if (to === 'approved' && summary(request.memberId).balance < request.amount) {
      throw new ApiError(409, '보유 적립금이 부족해 승인할 수 없어요.');
    }
    request.status = to;
    request.completedAt = new Date().toISOString();
    if (to === 'approved') request.approvedAt = request.completedAt;
    return { ...publicRequest(request), balance: summary(request.memberId).balance };
  }

  return {
    register, login, session, transactions, summary, submit, decide,
    logout: (token) => { delete sessions[tokenKey(token)]; },
    findMembers: (query) => members.filter(({ nickname }) => normalize(nickname).includes(normalize(query))).map(showMember),
    rename(id, { phoneLast4, newNickname }) {
      const current = member(id);
      if (current.phoneLast4 !== phoneLast4) throw new ApiError(400, '전화번호 뒤 4자리를 다시 확인해 주세요.');
      const name = checkName(newNickname, id);
      if (name !== current.nickname) {
        const now = Date.now();
        state.nicknames.find((row) => row.memberId === id && row.until === null).until = now;
        current.nickname = name;
        state.nicknames.push({ memberId: id, nickname: name, from: now, until: null });
      }
      return showMember(current);
    },
    requests(id, status = 'all') {
      return requests.filter((row) => (!id || row.memberId === id) && (status === 'all' || row.status === status))
        .map((row) => id ? publicRequest(row) : ({
          ...publicRequest(row), nickname: member(row.memberId).nickname, balance: summary(row.memberId).balance,
        }));
    },
    games() {
      const rows = transactions(undefined, 'EARN');
      const day = rows[0]?.date.slice(0, 10);
      return rows.filter(({ date }) => date.startsWith(day));
    },
  };
}
