import { kindLabel, shortDate, signedWon, won } from '../../../shared/demo-data.js';
import { bindFilters, drawIcons, escapeText } from '../../../shared/ui.js';

import { balanceFor, getTransactions, listMembers, normalizedName } from '../../../shared/demo-store.js';

const tag = ({ kind }) => `<span class="tag ${kind}">${kindLabel(kind)}</span>`;
const time = ({ date }) => `<time datetime="${date}">${shortDate(date)}</time>`;
const amount = ({ amount: value }) =>
  `<strong class="amount ${value > 0 ? 'credit' : ''}">${signedWon(value)}</strong>`;

function desktopTable(rows, headingId) {
  return `<table class="transaction-table" aria-labelledby="${headingId}">
    <thead><tr><th scope="col">일시</th><th scope="col">닉네임</th><th scope="col">구분</th><th scope="col">코스</th><th scope="col">기록·사유</th><th scope="col">금액</th></tr></thead>
    <tbody>${rows.map((row) => `<tr>
      <td class="amount muted">${time(row)}</td><td><strong>${escapeText(row.nickname)}</strong></td><td>${tag(row)}</td>
      <td>${row.course ?? '—'}</td><td>${row.detail}</td><td>${amount(row)}</td>
    </tr>`).join('')}</tbody>
  </table>`;
}

function mobileCards(rows) {
  return `<ul class="transaction-cards" role="list">${rows.map((row) => `
    <li class="panel transaction-card">
      <header><div><strong>${escapeText(row.nickname)}</strong>${tag(row)}</div>${amount(row)}</header>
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
    const members = listMembers().filter(({ nickname }) => normalizedName(nickname).includes(query));
    const exact = members.find(({ nickname }) => normalizedName(nickname) === query);
    const selected = exact ?? (members.length === 1 ? members[0] : null);
    const rows = (selected ? getTransactions(selected.id) : query ? [] : getTransactions())
      .filter((row) => filter === 'all' || row.kind === filter || (filter === 'spend' && row.kind === 'refund'));
    reset.hidden = !query && !search.value;
    matches.innerHTML = '';
    heading.textContent = query ? '회원 거래 내역' : '전체 거래 내역';
    if (query && selected) {
      matches.innerHTML = `<div class="member-results"><div class="member-balance">
        <span data-icon="wallet"></span><div><span>보유 적립금</span>
        <strong class="amount">${won(balanceFor(selected.id))}</strong></div></div></div>`;
      drawIcons(matches);
    } else if (query && members.length) {
      const options = document.createElement('div');
      options.className = 'member-options';
      for (const member of members) {
        const button = document.createElement('button');
        button.className = 'button secondary';
        button.type = 'button';
        button.textContent = member.nickname;
        button.addEventListener('click', () => {
          search.value = member.nickname;
          applySearch();
          search.focus();
        });
        options.append(button);
      }
      matches.append(options);
    } else if (query) {
      matches.innerHTML = '<p class="search-empty">일치하는 닉네임이 없어요.</p>';
    }
    root.querySelector('#transaction-count').textContent = rows.length + '건';
    container.innerHTML = rows.length
      ? desktopTable(rows, heading.id) + mobileCards(rows)
      : '<p class="empty">표시할 거래 내역이 없어요.</p>';
  }

  function applySearch() {
    query = normalizedName(search.value);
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
