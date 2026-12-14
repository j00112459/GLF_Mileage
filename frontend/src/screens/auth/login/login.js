import { authenticate } from '../../../shared/demo-store.js';

export function bindLogin(root, onLogin) {
  const form = root.querySelector('#login-form');
  const loginId = form.elements.loginId;
  const password = form.elements.password;
  const error = root.querySelector('#login-error');

  function showError(visible) {
    error.hidden = !visible;
    if (visible) {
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
      const account = await authenticate(loginId.value, password.value);
      if (account) onLogin(account, form.elements.remember.checked);
      else {
        showError(true);
        password.focus();
      }
    } catch {
      showError(true);
    } finally {
      submit.disabled = false;
    }
  });
}
