import './shared/design/app.css';
import './screens/auth/login/login.css';
import './screens/customer/balance/balance.css';
import './screens/customer/redemption-request/request.css';
import './screens/admin/transactions/transactions.css';
import './screens/admin/admin.css';
import './screens/admin/processing/processing.css';
import './screens/admin/members/members.css';

import login from './screens/auth/login/login.html?raw';
import register from './screens/auth/register/register.html?raw';
import customer from './screens/customer/balance/balance.html?raw';
import request from './screens/customer/redemption-request/request.html?raw';
import admin from './screens/admin/transactions/transactions.html?raw';
import adminHeader from './screens/admin/admin-header.html?raw';
import processing from './screens/admin/processing/processing.html?raw';
import games from './screens/admin/processing/games.html?raw';
import { bindProcessing } from './screens/admin/processing/processing.js';
import members from './screens/admin/members/members.html?raw';
import { bindMembers } from './screens/admin/members/members.js';
import { bindGames } from './screens/admin/processing/games.js';
import { bindLogin } from './screens/auth/login/login.js';
import { bindBalance } from './screens/customer/balance/balance.js';
import { bindTransactions } from './screens/admin/transactions/transactions.js';
import { drawIcons } from './shared/ui.js';
import { bindRegister } from './screens/auth/register/register.js';
import { api } from './shared/api.js';

const app = document.querySelector('#app');
const screens = {
  login: { html: login, title: '로그인', bind: (root) => bindLogin(root, signIn) },
  register: { html: register, title: '회원가입', bind: (root) => bindRegister(root, signIn) },
  customer: { html: customer + request, title: '내 적립금', bind: bindBalance },
  admin: { html: adminHeader + admin, title: '거래 조회', bind: bindTransactions },
  processing: { html: adminHeader + processing, title: '사용 요청 처리', bind: bindProcessing },
  games: { html: adminHeader + games, title: '경기 상세', bind: bindGames },
  members: { html: adminHeader + members, title: '회원관리', bind: bindMembers },
};
let account = null;

function signIn(nextAccount) {
  account = nextAccount;
  const view = account?.role ?? 'login';
  if (location.hash === '#' + view) render();
  else location.hash = view;
}

function showError(root, error) {
  const message = document.createElement('p');
  message.className = 'form-error';
  message.setAttribute('role', 'alert');
  message.textContent = error.message;
  const heading = root.querySelector('#page-title');
  if (heading) heading.after(message);
}

function render(moveFocus = true) {
  const route = location.hash.slice(1);
  const adminRoutes = ['admin', 'processing', 'games', 'members'];
  const view = account?.role === 'admin' && adminRoutes.includes(route)
    ? route : account?.role ?? (route === 'register' ? route : 'login');
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  const screen = screens[view];
  document.title = screen.title + ' | 라운드 적립';
  const root = document.createElement('div');
  root.innerHTML = screen.html;
  app.replaceChildren(root);
  root.querySelector('.admin-nav a[href="#' + (view === 'games' ? 'processing' : view) + '"]')?.setAttribute('aria-current', 'page');
  drawIcons(root);
  Promise.resolve().then(() => screen.bind?.(root)).catch((error) => showError(root, error));
  root.querySelector('.logout')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await api.logout();
      signIn(null);
    } catch (error) {
      button.disabled = false;
      showError(root, error);
    }
  });
  window.scrollTo(0, 0);
  if (moveFocus) app.querySelector('#page-title').focus({ preventScroll: true });
}

let startupError;
try {
  account = await api.session();
} catch (error) {
  if (error.status !== 401) startupError = error;
}
window.addEventListener('hashchange', () => render());
window.addEventListener('session-expired', () => signIn(null));
render(false);
if (startupError) showError(app.firstElementChild, startupError);
