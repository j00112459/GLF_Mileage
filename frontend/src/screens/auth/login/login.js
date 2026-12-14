import { accounts } from '../../../shared/demo-data.js';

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
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const account = Object.values(accounts).find(({ id, password: secret }) =>
      loginId.value.trim() === id && password.value === secret);
    if (account) {
      onLogin(account.view, form.elements.remember.checked);
    } else {
      showError(true);
      password.focus();
    }
  });
}
