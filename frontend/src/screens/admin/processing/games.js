import { shortDate, won } from '../../../shared/format.js';
import { api } from '../../../shared/api.js';
import { escapeText } from '../../../shared/ui.js';

export async function bindGames(root) {
  const [games, reviews] = await Promise.all([api.games(), api.gameReviews()]);
  const reasons = { COURSE_UNKNOWN: '과거 코스 난이도 확인 필요', MEMBER_UNKNOWN: '경기 당시 닉네임 확인 필요' };
  root.querySelector('#game-reviews').innerHTML = reviews.map((row) => `
    <article class="panel processing-card">
      <div><h2>${escapeText(row.course)}</h2>
      <p class="muted">${shortDate(row.startedAt)} · ${escapeText(row.nickname)}</p>
      <p>${reasons[row.reason]}</p></div>
    </article>`).join('') || '<p class="empty">확인이 필요한 경기가 없어요.</p>';
  root.querySelector('#game-records').innerHTML = games.map((row) => `
    <article class="panel processing-card">
      <div><h2>${escapeText(row.course)}</h2><p class="muted">${shortDate(row.date)} · ${escapeText(row.nickname)}</p>
      <p>${escapeText(row.detail)}</p></div><strong class="amount credit">+${won(row.amount)}</strong>
    </article>`).join('') || '<p class="empty">표시할 경기 기록이 없어요.</p>';
}
