const DAY_MS = 86_400_000;
const koreaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const isoDate = (date) => date.toISOString().slice(0, 10);
const missing = (value) => /^[-–—\s]*$/.test(value ?? '');
const normalize = (value) => value.trim().normalize('NFC');

export function yesterday(now = new Date()) {
  return isoDate(new Date(Date.parse(koreaDate.format(now)) - DAY_MS));
}

export function parseRound({ info, profiles, scorecard }, expectedId) {
  const match = /^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\s+(\d{2}:\d{2})\s*[~～]\s*(\d{2}:\d{2})$/.exec(info['게임시간']);
  const sourceGameId = info['게임 번호'];
  const completedHoles = Number(info['홀 수']);
  const courseLabel = info['일반경기'];
  const courseName = courseLabel?.slice(courseLabel.indexOf('-') + 1).trim();
  if (!match || sourceGameId !== expectedId || !courseName || !Number.isInteger(completedHoles) ||
      completedHoles < 1 || completedHoles > 18 || !scorecard.length) {
    throw new Error('경기 번호·시각·코스·홀 수·스코어카드를 확인할 수 없습니다.');
  }

  const [, year, month, day, start, end] = match;
  const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  const endDate = end < start ? isoDate(new Date(Date.parse(date) + DAY_MS)) : date;
  const startedAt = date + 'T' + start + ':00+09:00';
  const endedAt = endDate + 'T' + end + ':00+09:00';
  if (!Number.isFinite(Date.parse(startedAt)) || !Number.isFinite(Date.parse(endedAt))) {
    throw new Error('경기 시작 또는 종료 시각을 확인할 수 없습니다.');
  }

  const [{ holes: pars }, ...playerRows] = scorecard;
  if ((completedHoles === 18 && (pars.length !== 18 || pars.some((par) => !/^[3-6]$/.test(par)))) || !playerRows.length) {
    throw new Error('파 기준표 또는 참가자 스코어를 확인할 수 없습니다.');
  }

  const participants = playerRows.map(({ nickname, holes }) => {
    if (!nickname) throw new Error('스코어카드 닉네임을 확인할 수 없습니다.');
    const comparable = profiles.filter((row) => normalize(row.nickname) === normalize(nickname));
    const player = comparable.length === 1 ? comparable[0] : undefined;
    const hasScoreForEveryHole = holes.length === 18 && holes.every((score) => /^[1-9]\d*$/.test(score));
    const completedNormally = completedHoles === 18 && Boolean(player) && hasScoreForEveryHole;
    const guest = Boolean(player) && [player.handicap, player.averageTime, player.region].every(missing);
    const records = [0, 0, 0, 0];
    if (completedNormally && !guest) {
      for (const [index, score] of holes.entries()) {
        const strokes = Number(score);
        const underPar = Number(pars[index]) - strokes;
        if (strokes === 1) records[2]++;
        else if (underPar === 1) records[0]++;
        else if (underPar === 2) records[1]++;
        else if (underPar === 3) records[3]++;
      }
    }
    return { nickname, records, guest, completedNormally };
  });

  return { sourceGameId, courseName, startedAt, endedAt, completedNormally: completedHoles === 18, completedHoles, participants };
}
