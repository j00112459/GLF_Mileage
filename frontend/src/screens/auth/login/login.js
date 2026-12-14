import { api } from '../../../shared/api.js';

export function bindLogin(root, onLogin) {
  const form = root.querySelector('#login-form');
  const loginId = form.elements.loginId;
  const password = form.elements.password;
  const error = root.querySelector('#login-error');

  function showError(visible, message) {
    error.hidden = !visible;
    if (visible) {
      error.textContent = message;
      password.setAttribute('aria-invalid', 'true');
      password.setAttribute('aria-describedby', error.id);
    } else {
      password.removeAttribute('aria-invalid');
      password.removeAttribute('aria-describedby');
    }
  }

  form.addEventListener('input', () => showError(false));
  const submit = form.querySelector('[type="submit"]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const account = await api.login({ identifier: loginId.value, password: password.value, remember: form.elements.remember.checked });
      onLogin(account);
    } catch (failure) {
      showError(true, failure.message);
      password.focus();
    } finally {
      submit.disabled = false;
    }
  });
}
