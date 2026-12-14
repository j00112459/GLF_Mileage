import { registerMember } from '../../../shared/demo-store.js';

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
      const result = await registerMember(Object.fromEntries(new FormData(form)));
      if (result.member) {
        onRegister(result.member);
        return;
      }
      error.textContent = result.error;
    } catch {
      error.textContent = '가입을 완료하지 못했어요. 다시 시도해 주세요.';
    } finally {
      submit.disabled = false;
    }
    error.hidden = false;
  });
}
