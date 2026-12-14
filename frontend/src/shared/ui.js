import flag from '@material-symbols/svg-400/rounded/flag.svg';
import wallet from '@material-symbols/svg-400/rounded/account_balance_wallet.svg';
import person from '@material-symbols/svg-400/rounded/person.svg';
import schedule from '@material-symbols/svg-400/rounded/schedule.svg';
import search from '@material-symbols/svg-400/rounded/search.svg';
import logout from '@material-symbols/svg-400/rounded/logout.svg';
import down from '@material-symbols/svg-400/rounded/arrow_downward.svg';
import up from '@material-symbols/svg-400/rounded/arrow_upward.svg';
import close from '@material-symbols/svg-400/rounded/close.svg';
import forward from '@material-symbols/svg-400/rounded/arrow_forward.svg';
import dashboard from '@material-symbols/svg-400/rounded/space_dashboard.svg';

const icons = { flag, wallet, person, schedule, search, logout, down, up, close, forward, dashboard };

export function drawIcons(root) {
  root.querySelectorAll('[data-icon]:empty').forEach((host) => {
    const image = document.createElement('span');
    image.className = 'symbol';
    image.style.setProperty('--icon', 'url("' + icons[host.dataset.icon] + '")');
    host.setAttribute('aria-hidden', 'true');
    host.append(image);
  });
}

export function bindFilters(root, onChange) {
  const buttons = root.querySelectorAll('[data-filter]');
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      buttons.forEach((other) => other.setAttribute('aria-pressed', other === button));
      onChange(button.dataset.filter);
    });
  });
}

export const escapeText = (value) => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
