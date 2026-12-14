import { shortDate, signedWon, statusLabels, won } from '../../../shared/format.js';
import { api } from '../../../shared/api.js';
import { bindFilters, drawIcons, escapeText } from '../../../shared/ui.js';
import { bindRequest } from '../redemption-request/request.js';

export async function bindBalance(root) {
  const [summary, rows, requests] = await Promise.all([api.balance(), api.transactions(), api.requests()]);
  root.querySelector('#customer-name').textContent = summary.nickname;
  root.querySelector('#customer-balance').textContent = won(summary.balance);
  root.querySelector('#customer-total-earned').textContent = won(summary.totalEarned);
  root.querySelector('#customer-records').innerHTML = summary.records.map(({ name, count }) =>
    `<div><dt>${escapeText(name)}</dt><dd>${count}개</dd></div>`).join('');

  function showHistory(filter) {
    const history = root.querySelector('#customer-history');
    const items = rows.filter((row) => filter === 'all' || row.kind === filter || (filter === 'spend' && row.kind === 'refund'));
    history.innerHTML = items.map((row) => `
      <li>
        <span class="history-icon ${row.kind}" data-icon="${row.amount > 0 ? 'down' : 'up'}"></span>
        <div><strong>${escapeText(row.course ?? row.detail)}</strong>
          <p class="meta"><time datetime="${escapeText(row.date)}">${shortDate(row.date)}</time>${row.course ? ' · ' + escapeText(row.detail) : ''}</p>
        </div>
        <strong class="amount ${row.amount > 0 ? 'credit' : ''}">${signedWon(row.amount)}</strong>
      </li>`).join('') || '<li class="empty">해당 내역이 없어요.</li>';
    drawIcons(history);
  }

  function showPending(request) {
    const button = root.querySelector('#open-request');
    const status = root.querySelector('#request-status');
    button.disabled = request?.status === 'pending';
    if (button.disabled) button.textContent = '사용 요청 접수 완료';
    status.tabIndex = -1;
    status.innerHTML = request ? `
      <div class="pending-card ${request.status}">
        <div class="pending-detail"><strong>적립금 사용 요청</strong><span>요청 금액 <b class="amount">${won(request.amount)}</b></span></div>
        <span class="tag ${request.status}">${statusLabels[request.status]}</span>
      </div>` : '';
  }

  bindFilters(root, showHistory);
  bindRequest(root, summary, showPending);
  showHistory('all');
  showPending(requests[0]);
}
