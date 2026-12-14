import { shortDate, won } from '../../../shared/demo-data.js';
import { balanceFor, listRequests, memberById, setRequestStatus, statusLabels } from '../../../shared/demo-store.js';
import { escapeText } from '../../../shared/ui.js';
import { getCollection } from './games.js';

const labels = {
  approved: '사용 요청을 승인할까요?',
  rejected: '사용 요청을 거절할까요?',
  cancelled: '사용 승인을 취소할까요?',
};

const actionButton = (status, label, style = 'secondary') =>
  `<button class="button ${style}" type="button" data-action="${status}">${label}</button>`;

function requestCard(row) {
  const name = escapeText(memberById(row.memberId)?.nickname ?? '회원');
  const day = row.completedAt ?? row.createdAt;
  const buttons = row.status === 'pending'
    ? actionButton('rejected', '거절', 'danger-soft') + actionButton('approved', '승인', 'primary')
    : row.status === 'approved' ? actionButton('cancelled', '승인 취소', 'danger-soft') : '';
  return `<article class="panel processing-card" data-id="${row.id}">
    <div class="request-person"><strong>${name}</strong><span class="tag ${row.status}">${statusLabels[row.status]}</span>
    <p class="muted">${day ? shortDate(day) + ' · ' : ''}보유 ${won(balanceFor(row.memberId))}</p></div>
    <strong class="request-value amount">${won(row.amount)}</strong>
    ${buttons ? '<div class="decision-actions">' + buttons + '</div>' : ''}
  </article>`;
}

export function bindProcessing(root) {
  const queue = root.querySelector('#processing-queue');
  const history = root.querySelector('#processing-history');
  const feedback = root.querySelector('#processing-feedback');
  const dialog = root.querySelector('.admin-dialog');
  const submit = root.querySelector('#decision-submit');
  let chosen;
  root.querySelector('#collection-count').textContent = '예시 경기 ' + getCollection().length + '건';

  function render() {
    const rows = listRequests();
    queue.innerHTML = rows.filter((row) => row.status === 'pending').map(requestCard).join('') ||
      '<p class="panel empty">승인 대기 중인 요청이 없어요.</p>';
    history.innerHTML = rows.filter((row) => row.status !== 'pending').map(requestCard).join('') ||
      '<p class="panel empty">아직 처리한 요청이 없어요.</p>';
  }

  root.querySelector('.processing-page').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const request = listRequests().find((row) => row.id === button.closest('[data-id]').dataset.id);
    if (!request) return;
    const status = button.dataset.action;
    const name = memberById(request.memberId)?.nickname ?? '회원';
    const copy = {
      approved: name + '님의 잔액에서 ' + won(request.amount) + '이 차감돼요.',
      rejected: name + '님의 보유 적립금은 그대로예요.',
      cancelled: '차감된 ' + won(request.amount) + '이 ' + name + '님의 잔액에 돌아가요.',
    };
    chosen = { request, status };
    root.querySelector('#decision-title').textContent = labels[status];
    root.querySelector('#decision-copy').textContent = copy[status];
    submit.textContent = statusLabels[status];
    submit.className = status === 'approved' ? 'button primary' : 'button danger-soft';
    dialog.showModal();
  });

  root.querySelector('#decision-close').addEventListener('click', () => dialog.close());
  root.querySelector('#decision-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!chosen || submit.disabled) return;
    submit.disabled = true;
    try {
      const result = await setRequestStatus(chosen.request.id, chosen.status);
      feedback.textContent = result.error ?? statusLabels[chosen.status] + ' 처리가 완료됐어요.';
      render();
      dialog.close();
      feedback.focus();
    } catch {
      feedback.textContent = '처리를 완료하지 못했어요. 다시 시도해 주세요.';
      dialog.close();
      feedback.focus();
    } finally {
      submit.disabled = false;
    }
  });
  render();
}
