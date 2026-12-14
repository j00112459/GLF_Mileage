import { accounts, minimumRequest, nicknames, transactions } from './demo-data.js';

const stateKey = 'round-rewards-demo.state';
const admin = { id: 'admin', nickname: accounts.admin.id, view: 'admin' };
const seedMembers = nicknames.map((nickname, index) => ({
  id: nickname, nickname, phoneSuffix: ['1234', '5678', '9012'][index], view: 'customer',
}));
export const statusLabels = { pending: '승인 대기', approved: '승인', rejected: '거절', cancelled: '승인 취소' };
let memoryState;

function readState() {
  try {
    if (memoryState) return memoryState;
    const saved = localStorage.getItem(stateKey);
    if (saved) return JSON.parse(saved);
    const previous = JSON.parse(localStorage.getItem('round-rewards-demo.request'));
    const requests = Number.isSafeInteger(previous?.amount) && previous.amount >= minimumRequest
      ? [{ id: 'legacy', memberId: accounts.customer.id, amount: previous.amount, status: 'pending' }]
      : [];
    return { members: seedMembers, requests };
  } catch {
    return memoryState ?? { members: seedMembers, requests: [] };
  }
}

function change(action) {
  const perform = () => {
    const state = structuredClone(readState());
    const result = action(state);
    if (result.error) return result;
    try {
      localStorage.setItem(stateKey, JSON.stringify(state));
      memoryState = undefined;
    } catch {
      memoryState = state;
    }
    return result;
  };
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(stateKey, perform) : Promise.resolve().then(perform);
}

export const listMembers = () => readState().members;
export const memberById = (id) => id === admin.id ? admin : listMembers().find((member) => member.id === id);

export function normalizedName(nickname) {
  return nickname.normalize('NFC').trim().toLowerCase();
}

function validateName(name, members, ownId) {
  if (!name || name.length > 30) return '닉네임을 1~30자로 입력해 주세요.';
  const normalized = normalizedName(name);
  if (normalized === admin.nickname || members.some((member) =>
    member.id !== ownId && normalizedName(member.nickname) === normalized)) return '이미 사용 중인 닉네임이에요.';
  return '';
}

async function digest(password, salt) {
  const encode = (value) => new TextEncoder().encode(value);
  const key = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encode(salt), iterations: 120000,
  }, key, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function authenticate(nickname, password) {
  const name = normalizedName(nickname);
  if (name === admin.nickname) return password === accounts.admin.password ? admin : null;
  const member = listMembers().find((item) => normalizedName(item.nickname) === name);
  if (!member) return null;
  if (member.passwordHash) return await digest(password, member.salt) === member.passwordHash ? member : null;
  return member.id === accounts.customer.id && password === accounts.customer.password ? member : null;
}

export async function registerMember({ nickname, phoneSuffix, password }) {
  const name = nickname.normalize('NFC').trim();
  if (!/^\d{4}$/.test(phoneSuffix)) return { error: '전화번호 뒤 4자리를 입력해 주세요.' };
  if (password.length < 8 || password.length > 72) return { error: '비밀번호를 8~72자로 입력해 주세요.' };
  const initialError = validateName(name, listMembers());
  if (initialError) return { error: initialError };
  const salt = crypto.randomUUID();
  const passwordHash = await digest(password, salt);
  return change((state) => {
    const error = validateName(name, state.members);
    if (error) return { error };
    const member = { id: crypto.randomUUID(), nickname: name, phoneSuffix, salt, passwordHash, view: 'customer' };
    state.members.push(member);
    return { member };
  });
}

export function changeNickname(id, phoneSuffix, nickname) {
  const name = nickname.normalize('NFC').trim();
  return change((state) => {
    const member = state.members.find((item) => item.id === id && item.phoneSuffix === phoneSuffix);
    if (!member) return { error: '전화번호 뒤 4자리를 다시 확인해 주세요.' };
    const error = validateName(name, state.members, id);
    if (error) return { error };
    member.nickname = name;
    return { member };
  });
}

export const listRequests = () => readState().requests;
export const latestRequest = (memberId) => listRequests().find((request) => request.memberId === memberId);

const seoulDate = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16);
const initialLedger = transactions.map((row) => ({ ...row, memberId: row.nickname }));

function ledgerRows(requests) {
  return [...requests.flatMap((request) => {
    const base = { memberId: request.memberId, course: null };
    const debit = { ...base, date: request.approvedAt, kind: 'spend', detail: '매장 결제', amount: -request.amount };
    if (request.status === 'approved') return [debit];
    if (request.status === 'cancelled') {
      return [{ ...base, date: request.completedAt, kind: 'refund', detail: '사용 승인 취소', amount: request.amount }, debit];
    }
    return [];
  }), ...initialLedger];
}

function memberBalance(memberId, requests) {
  return ledgerRows(requests).reduce((sum, row) => sum + (row.memberId === memberId ? row.amount : 0), 0);
}

export function balanceFor(memberId) {
  return memberBalance(memberId, listRequests());
}

export function getTransactions(memberId) {
  const state = readState();
  const currentNames = new Map(state.members.map(({ id, nickname }) => [id, nickname]));
  return ledgerRows(state.requests)
    .filter((row) => memberId === undefined || row.memberId === memberId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((row) => ({ ...row, nickname: currentNames.get(row.memberId) ?? row.memberId }));
}

export function submitRequest(memberId, amount) {
  return change((state) => {
    if (!state.members.some((member) => member.id === memberId)) return { error: '회원을 찾을 수 없어요.' };
    if (state.requests.some((row) => row.memberId === memberId && row.status === 'pending')) {
      return { error: '이미 승인 대기 중인 요청이 있어요.' };
    }
    if (!Number.isSafeInteger(amount) || amount < minimumRequest || amount > memberBalance(memberId, state.requests)) {
      return { error: '최소 사용금액과 보유 적립금을 다시 확인해 주세요.' };
    }
    const request = { id: crypto.randomUUID(), memberId, amount, status: 'pending', createdAt: seoulDate() };
    state.requests.unshift(request);
    return { request };
  });
}

export function setRequestStatus(id, status) {
  return change((state) => {
    const request = state.requests.find((item) => item.id === id);
    const allowed = { approved: 'pending', rejected: 'pending', cancelled: 'approved' };
    if (!request || request.status !== allowed[status]) return { error: '이미 처리됐거나 찾을 수 없는 요청이에요.' };
    if (status === 'approved' && request.amount > memberBalance(request.memberId, state.requests)) {
      return { error: '보유 적립금이 부족해 승인할 수 없어요.' };
    }
    request.status = status;
    request.completedAt = seoulDate();
    if (status === 'approved') request.approvedAt = request.completedAt;
    return { request };
  });
}
