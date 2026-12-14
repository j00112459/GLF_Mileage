import { recordRules, shortDate, signedWon, won } from '../../../shared/demo-data.js';
import { bindFilters, drawIcons } from '../../../shared/ui.js';
import { balanceFor, getTransactions, latestRequest, statusLabels } from '../../../shared/demo-store.js';
import { bindRequest } from '../redemption-request/request.js';

export function bindBalance(root, { id, nickname }) {
  const balance = balanceFor(id);
  const rows = getTransactions(id);
  const totalEarned = rows
    .filter((row) => row.kind === 'earn')
    .reduce((total, row) => total + row.amount, 0);
  root.querySelector('#customer-name').textContent = nickname;
  root.querySelector('#customer-balance').textContent = won(balance);
  root.querySelector('#customer-total-earned').textContent = won(totalEarned);
  root.querySelector('#customer-records').innerHTML = recordRules.map(({ name }, i) => {
    const count = rows.reduce((total, row) => total + (row.records?.[i] ?? 0), 0);
    return `<div><dt>${name}</dt><dd>${count}개</dd></div>`;
  }).join('');

  function showHistory(filter) {
    const history = root.querySelector('#customer-history');
    const items = rows.filter((row) => filter === 'all' || row.kind === filter || (filter === 'spend' && row.kind === 'refund'));
    history.innerHTML = items.map((row) => `
      <li>
        <span class="history-icon ${row.kind}" data-icon="${row.amount > 0 ? 'down' : 'up'}"></span>
        <div><strong>${row.course ?? row.detail}</strong>
          <p class="meta"><time datetime="${row.date}">${shortDate(row.date)}</time>${row.course ? ' · ' + row.detail : ''}</p>
        </div>
        <strong class="amount ${row.amount > 0 ? 'credit' : ''}">${signedWon(row.amount)}</strong>
      </li>`).join('') || '<li class="empty">해당 내역이 없어요.</li>';
    drawIcons(history);
  }

  function showPending() {
    const request = latestRequest(id);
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
    drawIcons(status);
  }

  bindFilters(root, showHistory);
  bindRequest(root, id, showPending);
  showHistory('all');
  showPending();
}
