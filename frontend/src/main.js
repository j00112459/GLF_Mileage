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
import { accounts } from './shared/demo-data.js';
import { memberById } from './shared/demo-store.js';

const app = document.querySelector('#app');
const sessionKey = 'round-rewards-demo.view';
const screens = {
  login: { html: login, title: '로그인', bind: (root) => bindLogin(root, signIn) },
  register: { html: register, title: '회원가입', bind: (root) => bindRegister(root, signIn) },
  customer: { html: customer + request, title: '내 적립금', bind: bindBalance },
  admin: { html: adminHeader + admin, title: '거래 조회', bind: bindTransactions },
  processing: { html: adminHeader + processing, title: '사용 요청 처리', bind: bindProcessing },
  games: { html: adminHeader + games, title: '경기 상세', bind: bindGames },
  members: { html: adminHeader + members, title: '회원관리', bind: bindMembers },
};
let account = readSession();

function readSession() {
  try {
    const stored = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey);
    return memberById(stored === 'customer' ? accounts.customer.id : stored);
  } catch {
    return null;
  }
}

function signIn(nextAccount, remember = false) {
  account = nextAccount;
  const view = account?.view ?? 'login';
  try {
    if (account) sessionStorage.setItem(sessionKey, account.id);
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // The demo can still navigate without browser storage.
  }
  try {
    if (account && remember) localStorage.setItem(sessionKey, account.id);
    else localStorage.removeItem(sessionKey);
  } catch {
    // The current tab retains the role when persistent storage is blocked.
  }
  if (location.hash === '#' + view) render();
  else location.hash = view;
}

function render(moveFocus = true) {
  if (account) account = memberById(account.id);
  const route = location.hash.slice(1);
  const adminRoutes = ['admin', 'processing', 'games', 'members'];
  const view = account?.view === 'admin' && adminRoutes.includes(route)
    ? route : account?.view ?? (route === 'register' ? route : 'login');
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  const screen = screens[view];
  document.title = screen.title + ' | 라운드 적립';
  app.innerHTML = screen.html;
  app.querySelector('.admin-nav a[href="#' + (view === 'games' ? 'processing' : view) + '"]')?.setAttribute('aria-current', 'page');
  drawIcons(app);
  screen.bind?.(app, account);
  app.querySelector('.logout')?.addEventListener('click', () => signIn(null));
  window.scrollTo(0, 0);
  if (moveFocus) app.querySelector('#page-title').focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => render());
render(false);
