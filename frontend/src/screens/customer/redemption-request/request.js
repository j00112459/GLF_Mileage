import { minimumRequest, won } from '../../../shared/demo-data.js';
import { balanceFor, latestRequest, submitRequest } from '../../../shared/demo-store.js';

export function bindRequest(root, memberId, onRequest) {
  const dialog = root.querySelector('#request-dialog');
  const open = root.querySelector('#open-request');
  const form = root.querySelector('#request-form');
  const amount = root.querySelector('#request-amount');
  const error = root.querySelector('#request-error');
  const balanceLabel = root.querySelector('#request-balance');
  const submit = form.querySelector('[type="submit"]');
  root.querySelector('#request-minimum').textContent = won(minimumRequest);

  function setError(message = '') {
    error.hidden = !message;
    error.textContent = message;
    amount.setAttribute('aria-invalid', Boolean(message));
  }

  open.addEventListener('click', () => {
    if (latestRequest(memberId)?.status === 'pending') {
      onRequest();
      return;
    }
    form.reset();
    setError();
    balanceLabel.textContent = won(balanceFor(memberId));
    dialog.showModal();
    amount.focus();
  });
  root.querySelector('#close-request').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
      dialog.close();
    }
  });
  amount.addEventListener('input', () => setError());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const value = amount.value.trim().replaceAll(',', '');
    const requested = /^\d+$/.test(value) ? Number(value) : NaN;
    if (!Number.isSafeInteger(requested) || requested < minimumRequest) {
      setError(won(minimumRequest) + ' 이상의 금액을 입력해 주세요.');
      amount.focus();
      return;
    }
    const balance = balanceFor(memberId);
    if (requested > balance) {
      setError('보유 적립금 ' + won(balance) + '까지 요청할 수 있어요.');
      amount.focus();
      return;
    }
    submit.disabled = true;
    try {
      const result = await submitRequest(memberId, requested);
      if (result.error) {
        setError(result.error);
        return;
      }
      dialog.close();
      onRequest();
      root.querySelector('#request-status').focus();
    } catch {
      setError('요청을 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      submit.disabled = false;
    }
  });
}
