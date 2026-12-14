import { shortDate, won } from '../../../shared/format.js';
import { api } from '../../../shared/api.js';
import { escapeText } from '../../../shared/ui.js';

export async function bindGames(root) {
  const games = await api.games();
  root.querySelector('#game-records').innerHTML = games.map((row) => `
    <article class="panel processing-card">
      <div><h2>${escapeText(row.course)}</h2><p class="muted">${shortDate(row.date)} · ${escapeText(row.nickname)}</p>
      <p>${escapeText(row.detail)}</p></div><strong class="amount credit">+${won(row.amount)}</strong>
    </article>`).join('') || '<p class="empty">표시할 경기 기록이 없어요.</p>';
}
