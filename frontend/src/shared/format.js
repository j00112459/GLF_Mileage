const amountFormat = new Intl.NumberFormat('ko-KR');
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const won = (amount) => amountFormat.format(amount) + '원';
export const signedWon = (amount) => (amount > 0 ? '+' : '') + won(amount);
export const kindLabel = (kind) => ({ earn: '적립', spend: '사용', refund: '취소' })[kind];
export const shortDate = (date) => dateFormat.format(new Date(date)).replace('-', '.');
export const normalizedName = (name) => name.normalize('NFC').trim().toLowerCase();
export const statusLabels = { pending: '승인 대기', approved: '승인', rejected: '거절', cancelled: '승인 취소' };
