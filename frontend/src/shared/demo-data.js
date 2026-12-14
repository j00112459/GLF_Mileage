export const accounts = {
  customer: { id: '주말골퍼', password: 'round1234', view: 'customer' },
  admin: { id: 'admin', password: 'admin1234', view: 'admin' },
};

export const minimumRequest = 2000;
export const recordRules = [
  { name: '버디', value: 200 },
  { name: '이글', value: 300 },
  { name: '홀인원', value: 1000 },
  { name: '알바트로스', value: 1000 },
];

const rounds = [
  ['2026-12-13T14:10', '주말골퍼', '스카이뷰 CC', [2, 1, 0, 0]],
  ['2026-12-13T12:20', '버디마스터', '포레스트 CC', [3, 1, 0, 0]],
  ['2026-12-13T10:40', '주말골퍼', '스카이뷰 CC', [1, 0, 0, 0]],
  ['2026-12-12T19:10', '그린웨이', '레이크힐스 CC', [1, 0, 1, 0]],
  ['2026-12-12T16:25', '주말골퍼', '포레스트 CC', [3, 0, 1, 0]],
  ['2026-12-10T20:05', '주말골퍼', '레이크힐스 CC', [0, 3, 0, 1]],
  ['2026-12-09T18:20', '버디마스터', '스카이뷰 CC', [1, 1, 1, 0]],
  ['2026-12-08T16:20', '주말골퍼', '포레스트 CC', [3, 0, 0, 1]],
  ['2026-12-06T13:40', '주말골퍼', '레이크힐스 CC', [2, 0, 1, 1]],
];

export const transactions = [
  ...rounds.map(([date, nickname, course, records]) => ({
    date, nickname, course, records, kind: 'earn',
    detail: recordRules.map(({ name }, i) => records[i] ? name + ' ' + records[i] + '개' : '').filter(Boolean).join(' · '),
    amount: recordRules.reduce((total, { value }, i) => total + records[i] * value, 0),
  })),
  { date: '2026-12-12T09:35', nickname: '주말골퍼', course: null, kind: 'spend', detail: '매장 결제', amount: -2000 },
].sort((first, second) => second.date.localeCompare(first.date));

export const nicknames = [...new Set(transactions.map(({ nickname }) => nickname))];
export const balanceOf = (nickname) => transactions
  .filter((row) => row.nickname === nickname)
  .reduce((total, row) => total + row.amount, 0);

export const won = (amount) => new Intl.NumberFormat('ko-KR').format(amount) + '원';
export const signedWon = (amount) => (amount > 0 ? '+' : '') + won(amount);
export const kindLabel = (kind) => kind === 'earn' ? '적립' : '사용';
export const shortDate = (date) => date.slice(5).replace('-', '.').replace('T', ' ');

const requestKey = 'round-rewards-demo.request';
let memoryRequest = null;

export function pendingRequest() {
  try {
    return JSON.parse(localStorage.getItem(requestKey)) ?? memoryRequest;
  } catch {
    return memoryRequest;
  }
}

export function savePendingRequest(amount) {
  if (pendingRequest()) return;
  memoryRequest = { amount };
  try {
    localStorage.setItem(requestKey, JSON.stringify(memoryRequest));
  } catch {
    // Keep the request available in this page if browser storage is disabled.
  }
}
