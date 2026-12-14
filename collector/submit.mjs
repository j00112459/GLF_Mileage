import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

async function main() {
  const filename = process.argv[2];
  const key = process.env.GLF_COLLECTOR_KEY;
  if (!filename || !key || !process.env.GLF_API_ORIGIN) {
    throw new Error('GLF_API_ORIGIN과 GLF_COLLECTOR_KEY를 설정하고 수집 JSON 파일을 지정해 주세요.');
  }
  const base = new URL(process.env.GLF_API_ORIGIN);
  if (base.username || base.password || (base.protocol !== 'https:' &&
      !(base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)))) {
    throw new Error('수집 API 주소는 HTTPS 또는 로컬 HTTP여야 해요.');
  }
  const input = JSON.parse(await readFile(filename, 'utf8'));
  const kind = { GAMES: 'games', COURSES: 'courses' }[input.type];
  const rows = input[kind];
  const { sourceCount, checkedCount } = input;
  if (!['games', 'courses'].includes(kind) || !Array.isArray(rows) || !Number.isSafeInteger(sourceCount) ||
      checkedCount !== rows.length || checkedCount > sourceCount) throw new Error('목록과 확인 건수를 검토해 주세요.');
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  async function post(path, body, headers = {}) {
    const response = await fetch(new URL('/api/collector/' + path, base), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error('수집 API ' + response.status + ' · ' + data.error);
    return data;
  }
  const run = await post('runs', {
    type: input.type, targetDate: input.targetDate, bootstrap: input.bootstrap === true,
  }, { 'Idempotency-Key': fingerprint });
  if (run.status !== 'RUNNING') {
    console.log(JSON.stringify(run, null, 2));
    if (run.status === 'FAILED') process.exitCode = 1;
    return;
  }
  for (let i = 0; i < rows.length; i += 40) {
    await post('runs/' + run.runId + '/' + kind, { [kind]: rows.slice(i, i + 40) });
  }
  const completed = input.result !== 'FAILED' && sourceCount === checkedCount;
  const final = await post('runs/' + run.runId + '/finish', {
    result: completed ? 'COMPLETE' : 'FAILED', sourceCount, checkedCount,
    reason: completed ? undefined : input.reason ?? 'INCOMPLETE_CAPTURE',
  });
  console.log(JSON.stringify(final, null, 2));
  if (!completed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
