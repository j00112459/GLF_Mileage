import { api } from '../../../shared/api.js';
import { normalizedName } from '../../../shared/format.js';

export function bindMembers(root) {
  const search = root.querySelector('#member-search');
  const selection = root.querySelector('#member-selection');
  const options = root.querySelector('#member-options');
  const editor = root.querySelector('#nickname-editor');
  const form = root.querySelector('#nickname-form');
  const error = root.querySelector('#nickname-error');
  const save = form.querySelector('[type="submit"]');
  let selected;
  let searchVersion = 0;

  function choose(member) {
    selected = member;
    editor.hidden = !member;
    form.reset();
    error.hidden = true;
    if (member) {
      selection.textContent = member.nickname + '님을 선택했어요.';
      form.elements.phoneSuffix.focus();
    }
  }

  search.addEventListener('input', () => {
    searchVersion++;
    choose(null);
    options.replaceChildren();
    selection.textContent = '변경할 회원을 검색해 주세요.';
  });

  search.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    const version = ++searchVersion;
    const query = normalizedName(search.elements.nickname.value);
    choose(null);
    options.replaceChildren();
    let members;
    try {
      members = query ? await api.findMembers(query) : [];
    } catch (failure) {
      if (version === searchVersion) selection.textContent = failure.message;
      return;
    }
    if (version !== searchVersion) return;
    const exact = members.find(({ nickname }) => normalizedName(nickname) === query);
    if (exact || members.length === 1) {
      choose(exact ?? members[0]);
      return;
    }
    selection.textContent = members.length ? '변경할 회원을 선택해 주세요.' : '일치하는 닉네임이 없어요.';
    for (const member of members) {
      const button = document.createElement('button');
      button.className = 'button secondary';
      button.type = 'button';
      button.textContent = member.nickname;
      button.addEventListener('click', () => choose(member));
      options.append(button);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selected || save.disabled) return;
    error.hidden = true;
    save.disabled = true;
    search.elements.nickname.disabled = true;
    try {
      const { nickname } = await api.rename(selected.id, {
        phoneLast4: form.elements.phoneSuffix.value, newNickname: form.elements.nickname.value,
      });
      choose(null);
      options.replaceChildren();
      search.elements.nickname.value = nickname;
      selection.textContent = nickname + '(으)로 닉네임을 변경했어요.';
      selection.focus();
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      save.disabled = false;
      search.elements.nickname.disabled = false;
    }
  });
}
