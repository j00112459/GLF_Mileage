import { shortDate, statusLabels, won } from '../../../shared/format.js';
import { api } from '../../../shared/api.js';
import { escapeText } from '../../../shared/ui.js';

const decisions = { approved: 'APPROVE', rejected: 'REJECT', cancelled: 'CANCEL' };

const labels = {
  approved: '사용 요청을 승인할까요?',
  rejected: '사용 요청을 거절할까요?',
  cancelled: '사용 승인을 취소할까요?',
};

const actionButton = (status, label, style = 'secondary') =>
  `<button class="button ${style}" type="button" data-action="${status}">${label}</button>`;

function requestCard(row) {
  const name = escapeText(row.nickname);
  const day = row.completedAt ?? row.createdAt;
  const buttons = row.status === 'pending'
    ? actionButton('rejected', '거절', 'danger-soft') + actionButton('approved', '승인', 'primary')
    : row.status === 'approved' ? actionButton('cancelled', '승인 취소', 'danger-soft') : '';
  return `<article class="panel processing-card" data-id="${row.id}">
    <div class="request-person"><strong>${name}</strong><span class="tag ${row.status}">${statusLabels[row.status]}</span>
    <p class="muted">${day ? shortDate(day) + ' · ' : ''}보유 ${won(row.balance)}</p></div>
    <strong class="request-value amount">${won(row.amount)}</strong>
    ${buttons ? '<div class="decision-actions">' + buttons + '</div>' : ''}
  </article>`;
}

export async function bindProcessing(root) {
  const queue = root.querySelector('#processing-queue');
  const history = root.querySelector('#processing-history');
  const feedback = root.querySelector('#processing-feedback');
  const dialog = root.querySelector('.admin-dialog');
  const submit = root.querySelector('#decision-submit');
  let chosen;
  let rows = [];

  async function render() {
    rows = await api.adminRequests();
    queue.innerHTML = rows.filter((row) => row.status === 'pending').map(requestCard).join('') ||
      '<p class="panel empty">승인 대기 중인 요청이 없어요.</p>';
    history.innerHTML = rows.filter((row) => row.status !== 'pending').map(requestCard).join('') ||
      '<p class="panel empty">아직 처리한 요청이 없어요.</p>';
  }

  root.querySelector('.processing-page').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const request = rows.find((row) => row.id === button.closest('[data-id]').dataset.id);
    if (!request) return;
    const status = button.dataset.action;
    const name = request.nickname;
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
      await api.decide(chosen.request.id, decisions[chosen.status]);
      feedback.textContent = statusLabels[chosen.status] + ' 처리가 완료됐어요.';
      try {
        await render();
      } catch {
        feedback.textContent += ' 목록을 다시 보려면 화면을 새로고침해 주세요.';
      }
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      submit.disabled = false;
      dialog.close();
      feedback.focus();
    }
  });
  const [, games, runs, reviews] = await Promise.all([render(), api.games(), api.syncRuns(), api.gameReviews()]);
  const latest = runs.find((run) => run.type === 'GAMES');
  const states = { RUNNING: '수집 중', COMPLETE: '수집 완료', FAILED: '수집 실패' };
  root.querySelector('#collection-count').textContent = latest
    ? latest.targetDate + ' · ' + states[latest.status] + ' · 확인 필요 ' + reviews.length + '건'
    : '수집 이력 없음 · 표시할 경기 ' + games.length + '건';
}
