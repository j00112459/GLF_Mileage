import { shortDate, won } from '../../../shared/demo-data.js';
import { getTransactions } from '../../../shared/demo-store.js';
import { escapeText } from '../../../shared/ui.js';

export function getCollection() {
  const credits = getTransactions().filter((row) => row.kind === 'earn');
  const date = credits[0]?.date.slice(0, 10);
  return credits.filter((row) => row.date.startsWith(date));
}

export function bindGames(root) {
  root.querySelector('#game-records').innerHTML = getCollection().map((row) => `
    <article class="panel processing-card">
      <div><h2>${row.course}</h2><p class="muted">${shortDate(row.date)} · ${escapeText(row.nickname)}</p>
      <p>${row.detail}</p></div><strong class="amount credit">+${won(row.amount)}</strong>
    </article>`).join('') || '<p class="empty">표시할 경기 기록이 없어요.</p>';
}
