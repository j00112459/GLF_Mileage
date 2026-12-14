import './shared/design/app.css';
import './screens/auth/login/login.css';
import './screens/customer/balance/balance.css';
import './screens/customer/redemption-request/request.css';
import './screens/admin/transactions/transactions.css';

import login from './screens/auth/login/login.html?raw';
import register from './screens/auth/register/register.html?raw';
import customer from './screens/customer/balance/balance.html?raw';
import request from './screens/customer/redemption-request/request.html?raw';
import admin from './screens/admin/transactions/transactions.html?raw';
import { bindLogin } from './screens/auth/login/login.js';
import { bindBalance } from './screens/customer/balance/balance.js';
import { bindTransactions } from './screens/admin/transactions/transactions.js';
import { drawIcons } from './shared/ui.js';

const app = document.querySelector('#app');
const sessionKey = 'round-rewards-demo.view';
const screens = {
  login: { html: login, title: '로그인', bind: (root) => bindLogin(root, signIn) },
  register: { html: register, title: '회원가입' },
  customer: { html: customer + request, title: '내 적립금', bind: bindBalance },
  admin: { html: admin, title: '거래 조회', bind: bindTransactions },
};
let role = readSession();

function readSession() {
  try {
    const stored = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey);
    return stored === 'customer' || stored === 'admin' ? stored : null;
  } catch {
    return null;
  }
}

function navigate(view, remember = false) {
  role = view === 'login' ? null : view;
  try {
    if (role) sessionStorage.setItem(sessionKey, role);
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // The demo can still navigate without browser storage.
  }
  try {
    if (role && remember) localStorage.setItem(sessionKey, role);
    else localStorage.removeItem(sessionKey);
  } catch {
    // The current tab retains the role when persistent storage is blocked.
  }
  if (location.hash === '#' + view) render();
  else location.hash = view;
}

function signIn(view, remember) {
  navigate(view, remember);
}

function render(moveFocus = true) {
  const view = role ?? (location.hash === '#register' ? 'register' : 'login');
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  const screen = screens[view];
  document.title = screen.title + ' | 라운드 적립';
  app.innerHTML = screen.html;
  drawIcons(app);
  screen.bind?.(app);
  app.querySelector('.logout')?.addEventListener('click', () => navigate('login'));
  window.scrollTo(0, 0);
  if (moveFocus) app.querySelector('#page-title').focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => render());
render(false);
