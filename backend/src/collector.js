import { ApiError, normalize } from './rewards-store.js';
import { recordRules } from './rewards-policy.js';

const bad = (message) => { throw new ApiError(400, message); };
const conflict = (message) => { throw new ApiError(409, message); };
const seoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const previous = (date) => new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
const counts = () => ({ awarded: 0, duplicate: 0, excluded: 0, needsReview: 0 });
const validKey = (key) => typeof key === 'string' && /^[\w.:-]{1,128}$/.test(key);
const validDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

function label(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 150) bad('수집 항목의 이름 또는 식별값을 확인해 주세요.');
  return value.normalize('NFC').trim();
}

function listing(rows) {
  if (!Array.isArray(rows) || rows.length > 500 || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
    bad('수집 목록은 한 요청에 최대 500건까지 보낼 수 있어요.');
  }
  return rows;
}

function time(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !validDate(value.slice(0, 10)) || !Number.isFinite(Date.parse(value))) bad('시간대가 있는 경기 시각을 입력해 주세요.');
  return new Date(value).toISOString();
}

const courseKey = (row) => row.sourceCourseId ? 'id:' + label(row.sourceCourseId) : 'name:' + normalize(label(row.courseName));

function normalizeGame(row, date) {
  const startedAt = time(row.startedAt);
  const endedAt = time(row.endedAt);
  if (endedAt < startedAt || seoul.format(new Date(startedAt)) !== date) bad('경기가 한국 시간 기준 수집일과 일치하지 않아요.');
  if (typeof row.completedNormally !== 'boolean' || !Number.isInteger(row.completedHoles) || row.completedHoles < 0 || row.completedHoles > 18) bad('정상 종료와 완료 홀 수를 확인해 주세요.');
  const key = row.sourceGameId ? 'id:' + label(row.sourceGameId) : 'room:' + label(row.roomId) + ':' + startedAt;
  const participants = listing(row.participants).map(({ nickname, records, guest, completedNormally }) => {
    if (!Array.isArray(records) || records.length !== recordRules.length || records.some((n) => !Number.isInteger(n) || n < 0 || n > 18) ||
        records.reduce((sum, n) => sum + n, 0) > 18) bad('참가자의 경기 기록을 확인해 주세요.');
    return { nickname: label(nickname), records, eligible: guest !== true && completedNormally !== false };
  });
  if (participants.length < 1 || participants.length > 24) bad('경기 참가자 수를 확인해 주세요.');
  return { key, startedAt, endedAt, courseKey: courseKey(row), course: label(row.courseName),
    completedNormally: row.completedNormally, completedHoles: row.completedHoles, participants };
}

function courseFor(state, game, date) {
  const recent = (rows) => rows.sort((a, b) => b.from.localeCompare(a.from))[0];
  const applicable = state.courses.filter((row) => row.from <= date);
  const byKey = recent(applicable.filter((row) => row.key === game.courseKey));
  if (byKey || !game.courseKey.startsWith('name:')) return byKey;
  const byName = applicable.filter((row) => normalize(row.name) === normalize(game.course));
  return new Set(byName.map((row) => row.key)).size === 1 ? recent(byName) : undefined;
}

function memberFor(state, nickname, at) {
  const name = [...normalize(nickname)];
  const masks = name.filter((char) => /[*●•]/.test(char)).length;
  if (masks && (masks !== 1 || !/[*●•]/.test(name.at(-1)) || name.length < 2)) return null;
  const active = state.nicknames.filter((row) => row.from <= at && (row.until === null || at < row.until));
  const ids = new Set(active.filter((row) => {
    const candidate = [...normalize(row.nickname)];
    return masks ? candidate.length === name.length && candidate.slice(0, -1).join('') === name.slice(0, -1).join('')
      : candidate.join('') === name.join('');
  }).map((row) => row.memberId));
  return ids.size === 1 ? [...ids][0] : null;
}

function award(state, game, result, eagleReward) {
  game.reviews = [];
  game.courseVersion ??= courseFor(state, game, game.targetDate) ?? null;
  for (const player of game.participants) {
    if (!game.completedNormally || game.completedHoles !== 18 || !player.eligible ||
        (game.courseVersion && Math.min(game.courseVersion.courseDifficulty, game.courseVersion.greenDifficulty) < 4)) {
      result.excluded++;
      continue;
    }
    const { nickname, records } = player;
    const memberId = memberFor(state, nickname, Date.parse(game.startedAt));
    const reason = !game.courseVersion ? 'COURSE_UNKNOWN' : !memberId ? 'MEMBER_UNKNOWN' : null;
    if (reason) {
      game.reviews.push({ nickname, reason });
      result.needsReview++;
      continue;
    }
    if (game.credits.some((row) => row.memberId === memberId)) {
      result.duplicate++;
      continue;
    }
    const amount = recordRules.reduce((sum, rule, i) => sum + records[i] * (i === 1 ? eagleReward : rule.value), 0);
    if (!amount) { result.excluded++; continue; }
    const detail = recordRules.map(({ name }, i) => records[i] ? name + ' ' + records[i] + '개' : '').filter(Boolean).join(' · ');
    game.credits.push({ memberId, date: game.startedAt, course: game.course, records, kind: 'earn', detail, amount, gameId: game.key });
    result.awarded++;
  }
}

export function collector(state, configuredEagle) {
  const eagleReward = configuredEagle ?? recordRules[1].value;
  if (!Number.isInteger(eagleReward) || eagleReward < 0 || eagleReward > 100000) throw new Error('Invalid GLF_EAGLE_REWARD');
  const publicRun = ({ key, seen, staged, ...run }) => ({ ...run, runId: run.id, processed: seen.length });
  function runFor(id, type) {
    const run = state.runs.find((item) => item.id === id);
    if (!run) throw new ApiError(404, '수집 작업을 찾을 수 없어요.');
    if (type && (run.type !== type || run.status !== 'RUNNING')) conflict('진행 중인 수집 작업을 확인해 주세요.');
    return run;
  }

  return {
    start({ type, targetDate, bootstrap }, key) {
      if (!validKey(key) || !validDate(targetDate) || !['GAMES', 'COURSES'].includes(type)) bad('작업 요청 키·날짜·유형을 확인해 주세요.');
      const old = state.runs.find((row) => row.key === key);
      if (old) {
        if (old.type !== type || old.targetDate !== targetDate) conflict('같은 요청 키의 작업을 바꿀 수 없어요.');
        return { replay: true, run: publicRun(old) };
      }
      if (type === 'COURSES' && !(bootstrap === true && state.courses.length === 0) &&
          (new Date(targetDate).getUTCDay() !== 2 || !state.runs.some((row) =>
            row.type === 'GAMES' && row.targetDate === previous(targetDate) && row.status === 'COMPLETE'))) {
        conflict('화요일 코스 갱신 전에 월요일 경기 수집을 완료해 주세요.');
      }
      const run = { id: crypto.randomUUID(), key, type, targetDate, seen: [], staged: [], totals: counts(),
        status: 'RUNNING', startedAt: new Date().toISOString() };
      state.runs.unshift(run);
      return { replay: false, run: publicRun(run) };
    },
    games(id, rows) {
      const run = runFor(id, 'GAMES');
      const result = counts();
      for (const fresh of listing(rows).map((row) => normalizeGame(row, run.targetDate))) {
        let game = state.games.find((row) => row.key === fresh.key);
        if (game && (game.startedAt !== fresh.startedAt || game.courseKey !== fresh.courseKey ||
            game.completedNormally !== fresh.completedNormally || game.completedHoles !== fresh.completedHoles ||
            JSON.stringify(game.participants) !== JSON.stringify(fresh.participants))) conflict('재수집한 경기 정보가 기존 데이터와 달라요.');
        if (!game) {
          game = { ...fresh, targetDate: run.targetDate, courseVersion: null, credits: [], reviews: [] };
          state.games.push(game);
        }
        if (!run.seen.includes(fresh.key)) run.seen.push(fresh.key);
        award(state, game, result, eagleReward);
      }
      for (const key of Object.keys(result)) run.totals[key] += result[key];
      return result;
    },
    courses(id, rows) {
      const run = runFor(id, 'COURSES');
      for (const row of listing(rows)) {
        const { courseDifficulty, greenDifficulty } = row;
        if (![courseDifficulty, greenDifficulty].every((n) => typeof n === 'number' && Number.isInteger(n * 2) && n >= 0.5 && n <= 5)) bad('코스와 그린의 난이도는 1~5여야 해요.');
        const next = { key: courseKey(row), name: label(row.courseName), from: run.targetDate, courseDifficulty, greenDifficulty };
        const existing = run.staged.find((item) => item.key === next.key);
        if (existing && JSON.stringify(existing) !== JSON.stringify(next)) conflict('같은 코스의 난이도가 서로 달라요.');
        if (!existing) { run.staged.push(next); run.seen.push(next.key); }
      }
      return { uploaded: run.seen.length };
    },
    finish(id, { result, sourceCount, checkedCount, reason }) {
      const run = runFor(id);
      if (!['COMPLETE', 'FAILED'].includes(result) || ![sourceCount, checkedCount].every((n) => Number.isSafeInteger(n) && n >= 0) ||
          checkedCount > sourceCount) bad('원본 목록 수와 확인 수를 검토해 주세요.');
      if (run.status !== 'RUNNING') {
        if (run.status === result && run.sourceCount === sourceCount && run.checkedCount === checkedCount) return publicRun(run);
        conflict('이미 종료된 수집 작업이에요.');
      }
      if (result === 'COMPLETE' && (sourceCount !== checkedCount || checkedCount !== run.seen.length ||
          (run.type === 'COURSES' && checkedCount === 0))) conflict('확인 수와 업로드한 고유 건수가 일치해야 완료할 수 있어요.');
      if (result === 'COMPLETE' && run.type === 'COURSES') {
        for (const next of run.staged) {
          const existing = state.courses.find((row) => row.key === next.key && row.from === next.from);
          if (existing && JSON.stringify(existing) !== JSON.stringify(next)) conflict('확정한 날짜의 코스 난이도를 덮어쓸 수 없어요.');
          if (!existing) state.courses.push(next);
        }
        for (const game of state.games.filter((row) => row.reviews.some((review) => review.reason === 'COURSE_UNKNOWN'))) {
          award(state, game, counts(), eagleReward);
        }
      }
      Object.assign(run, { status: result, sourceCount, checkedCount, finishedAt: new Date().toISOString(),
        reason: result === 'FAILED' && reason ? label(reason) : null });
      run.staged = [];
      return publicRun(run);
    },
    runs(type, date) {
      return state.runs.filter((row) => (!type || row.type === type) && (!date || row.targetDate === date)).map(publicRun);
    },
    reviews(date, reason) {
      return state.games.filter((game) => !date || game.targetDate === date).flatMap((game) =>
        game.reviews.filter((row) => !reason || row.reason === reason)
          .map((row) => ({ gameId: game.key, course: game.course, startedAt: game.startedAt, ...row })));
    },
  };
}
