import { changeNickname, listMembers, normalizedName } from '../../../shared/demo-store.js';

export function bindMembers(root) {
  const search = root.querySelector('#member-search');
  const selection = root.querySelector('#member-selection');
  const options = root.querySelector('#member-options');
  const editor = root.querySelector('#nickname-editor');
  const form = root.querySelector('#nickname-form');
  const error = root.querySelector('#nickname-error');
  const save = form.querySelector('[type="submit"]');
  let selected;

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
    choose(null);
    options.replaceChildren();
    selection.textContent = '변경할 회원을 검색해 주세요.';
  });

  search.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = normalizedName(search.elements.nickname.value);
    choose(null);
    options.replaceChildren();
    const members = query ? listMembers().filter(({ nickname }) => normalizedName(nickname).includes(query)) : [];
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
    try {
      const result = await changeNickname(selected.id, form.elements.phoneSuffix.value, form.elements.nickname.value);
      if (result.error) {
        error.textContent = result.error;
        error.hidden = false;
        return;
      }
      const nickname = result.member.nickname;
      choose(null);
      options.replaceChildren();
      search.elements.nickname.value = nickname;
      selection.textContent = nickname + '(으)로 닉네임을 변경했어요.';
      selection.focus();
    } catch {
      error.textContent = '닉네임을 변경하지 못했어요. 다시 시도해 주세요.';
      error.hidden = false;
    } finally {
      save.disabled = false;
    }
  });
}
