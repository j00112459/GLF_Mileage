import { api } from '../../../shared/api.js';

export function bindRegister(root, onRegister) {
  const form = root.querySelector('#register-form');
  const error = root.querySelector('#register-error');
  const submit = form.querySelector('[type="submit"]');
  form.addEventListener('input', () => { error.hidden = true; });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    error.hidden = true;
    try {
      const { nickname, phoneSuffix: phoneLast4, password } = Object.fromEntries(new FormData(form));
      await api.register({ nickname, phoneLast4, password });
      const account = await api.login({ identifier: nickname, password });
      onRegister(account);
      return;
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      submit.disabled = false;
    }
    error.hidden = false;
  });
}
