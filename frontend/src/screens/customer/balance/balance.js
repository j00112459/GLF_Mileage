import { accounts, balanceOf, pendingRequest, recordRules, shortDate, signedWon, transactions, won } from '../../../shared/demo-data.js';
import { bindFilters, drawIcons } from '../../../shared/ui.js';
import { bindRequest } from '../redemption-request/request.js';

export function bindBalance(root) {
  const nickname = accounts.customer.id;
  const balance = balanceOf(nickname);
  const rows = transactions.filter((row) => row.nickname === nickname);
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
    const items = rows.filter((row) => filter === 'all' || row.kind === filter);
    history.innerHTML = items.map((row) => `
      <li>
        <span class="history-icon ${row.kind}" data-icon="${row.kind === 'earn' ? 'down' : 'up'}"></span>
        <div><strong>${row.course ?? row.detail}</strong>
          <p class="meta"><time datetime="${row.date}">${shortDate(row.date)}</time>${row.course ? ' · ' + row.detail : ''}</p>
        </div>
        <strong class="amount ${row.kind === 'earn' ? 'credit' : ''}">${signedWon(row.amount)}</strong>
      </li>`).join('') || '<li class="empty">해당 내역이 없어요.</li>';
    drawIcons(history);
  }

  function showPending() {
    const request = pendingRequest();
    const button = root.querySelector('#open-request');
    const status = root.querySelector('#request-status');
    button.disabled = Boolean(request);
    if (request) button.textContent = '사용 요청 접수 완료';
    status.tabIndex = -1;
    status.innerHTML = request ? `
      <div class="pending-card">
        <div class="pending-detail"><strong>적립금 사용 요청</strong><span>요청 금액 <b class="amount">${won(request.amount)}</b></span></div>
        <span class="tag pending"><span data-icon="schedule"></span>&nbsp;승인 대기</span>
      </div>` : '';
    drawIcons(status);
  }

  bindFilters(root, showHistory);
  bindRequest(root, balance, showPending);
  showHistory('all');
  showPending();
}
