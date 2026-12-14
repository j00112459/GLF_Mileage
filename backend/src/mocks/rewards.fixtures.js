export const mockAccounts = {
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

export const mockLedger = [
  ...rounds.map(([date, nickname, course, records]) => ({
    date: date + ':00+09:00', memberId: nickname, course, records, kind: 'earn',
    detail: recordRules.map(({ name }, i) => records[i] ? name + ' ' + records[i] + '개' : '').filter(Boolean).join(' · '),
    amount: recordRules.reduce((total, { value }, i) => total + records[i] * value, 0),
  })),
  { date: '2026-12-12T09:35:00+09:00', memberId: '주말골퍼', course: null, kind: 'spend', detail: '매장 결제', amount: -2000 },
].sort((first, second) => second.date.localeCompare(first.date));

const nicknames = [...new Set(mockLedger.map(({ memberId }) => memberId))];


export const mockMembers = nicknames.map((nickname, index) => ({
  id: nickname, nickname, phoneLast4: ['1234', '5678', '9012'][index], role: 'customer',
}));
export const mockRequests = [];
