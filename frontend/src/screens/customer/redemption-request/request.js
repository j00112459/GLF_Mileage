import { minimumRequest, pendingRequest, savePendingRequest, won } from '../../../shared/demo-data.js';

export function bindRequest(root, balance, onRequest) {
  const dialog = root.querySelector('#request-dialog');
  const open = root.querySelector('#open-request');
  const form = root.querySelector('#request-form');
  const amount = root.querySelector('#request-amount');
  const error = root.querySelector('#request-error');
  root.querySelector('#request-balance').textContent = won(balance);
  root.querySelector('#request-minimum').textContent = won(minimumRequest);

  function setError(message = '') {
    error.hidden = !message;
    error.textContent = message;
    amount.setAttribute('aria-invalid', Boolean(message));
  }

  open.addEventListener('click', () => {
    if (pendingRequest()) {
      onRequest();
      return;
    }
    form.reset();
    setError();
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

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = amount.value.trim().replaceAll(',', '');
    const requested = /^\d+$/.test(value) ? Number(value) : NaN;
    if (!Number.isSafeInteger(requested) || requested < minimumRequest) {
      setError(won(minimumRequest) + ' 이상의 금액을 입력해 주세요.');
      amount.focus();
      return;
    }
    if (requested > balance) {
      setError('보유 적립금 ' + won(balance) + '까지 요청할 수 있어요.');
      amount.focus();
      return;
    }
    savePendingRequest(requested);
    dialog.close();
    onRequest();
    root.querySelector('#request-status').focus();
  });
}
