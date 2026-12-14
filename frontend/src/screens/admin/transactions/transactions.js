import { balanceOf, kindLabel, nicknames, shortDate, signedWon, transactions, won } from '../../../shared/demo-data.js';
import { bindFilters, drawIcons } from '../../../shared/ui.js';

const tag = ({ kind }) => `<span class="tag ${kind}">${kindLabel(kind)}</span>`;
const time = ({ date }) => `<time datetime="${date}">${shortDate(date)}</time>`;
const amount = ({ kind, amount: value }) =>
  `<strong class="amount ${kind === 'earn' ? 'credit' : ''}">${signedWon(value)}</strong>`;

function desktopTable(rows, headingId) {
  return `<table class="transaction-table" aria-labelledby="${headingId}">
    <thead><tr><th scope="col">일시</th><th scope="col">닉네임</th><th scope="col">구분</th><th scope="col">코스</th><th scope="col">기록·사유</th><th scope="col">금액</th></tr></thead>
    <tbody>${rows.map((row) => `<tr>
      <td class="amount muted">${time(row)}</td><td><strong>${row.nickname}</strong></td><td>${tag(row)}</td>
      <td>${row.course ?? '—'}</td><td>${row.detail}</td><td>${amount(row)}</td>
    </tr>`).join('')}</tbody>
  </table>`;
}

function mobileCards(rows) {
  return `<ul class="transaction-cards" role="list">${rows.map((row) => `
    <li class="panel transaction-card">
      <header><div><strong>${row.nickname}</strong>${tag(row)}</div>${amount(row)}</header>
      <div class="muted amount">${time(row)}</div>
      <dl><dt>코스</dt><dd>${row.course ?? '—'}</dd><dt>기록·사유</dt><dd>${row.detail}</dd></dl>
    </li>`).join('')}</ul>`;
}

export function bindTransactions(root) {
  const form = root.querySelector('#search-form');
  const search = root.querySelector('#nickname');
  const reset = root.querySelector('#reset-search');
  const matches = root.querySelector('#search-results');
  const heading = root.querySelector('#admin-history-title');
  const container = root.querySelector('#admin-history');
  let query = '';
  let filter = 'all';

  function render() {
    const members = nicknames.filter((nickname) => nickname.toLowerCase().includes(query));
    const rows = transactions.filter((row) => members.includes(row.nickname) &&
      (filter === 'all' || row.kind === filter));
    reset.hidden = !query && !search.value;
    matches.innerHTML = '';
    heading.textContent = query ? '회원 거래 내역' : '전체 거래 내역';
    if (query && members.length) {
      matches.innerHTML = `<div class="member-results">${members.map((nickname) => `
        <div class="member-balance"><span data-icon="wallet"></span><div>
          <span>${nickname} · 보유 적립금</span><strong class="amount">${won(balanceOf(nickname))}</strong>
        </div></div>`).join('')}</div>`;
      drawIcons(matches);
    } else if (query) {
      matches.innerHTML = '<p class="search-empty">일치하는 닉네임이 없어요.</p>';
    }
    root.querySelector('#transaction-count').textContent = rows.length + '건';
    container.innerHTML = rows.length
      ? desktopTable(rows, heading.id) + mobileCards(rows)
      : '<p class="empty">표시할 거래 내역이 없어요.</p>';
  }

  function applySearch() {
    query = search.value.trim().toLowerCase();
    render();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    applySearch();
  });
  search.addEventListener('input', () => {
    if (!search.value.trim() && query) applySearch();
    else reset.hidden = !query && !search.value;
  });
  reset.addEventListener('click', () => {
    form.reset();
    applySearch();
    search.focus();
  });
  bindFilters(root, (nextFilter) => {
    filter = nextFilter;
    render();
  });
  render();
}
