import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { parseRound, yesterday } from './parse.mjs';

const bookingUrl = 'https://gpm.golfzonpark.com/portal/bookings';
const gameCard = '.past_game[event_id]';
const timeline = '.dhx_timeline_scrollable_data';
const detailFrame = 'iframe[name="rcash"]';
const dateLabel = /^\d{4}\.\d{2}\.\d{2} \([일월화수목금토]\)$/;

async function selectPreviousDay(page, date) {
  const dateText = page.getByText(dateLabel, { exact: true });
  await dateText.waitFor();
  const selected = (await dateText.innerText()).slice(0, 10).replaceAll('.', '-');
  if (selected === date) return;
  const today = new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
  if (selected !== today) {
    await page.getByText('오늘', { exact: true }).click();
    await page.getByText(new RegExp('^' + today.split('-').join('[.]') + ' ')).waitFor();
  }
  await page.getByText('prev', { exact: true }).click();
  await page.getByText(new RegExp('^' + date.replaceAll('-', '\\.') + ' ')).waitFor();
}

async function readInventory(page) {
  await page.locator(timeline).waitFor();
  const historyLabel = page.getByText('게임내역 보기', { exact: true });
  const historyToggle = page.locator('#history_chk');
  await historyLabel.waitFor();
  if (!(await historyToggle.isChecked())) await historyLabel.click();
  if (!(await historyToggle.isChecked())) throw new Error('게임내역 보기를 켤 수 없습니다.');
  const midnight = page.getByText('00시', { exact: true }).nth(1);
  await midnight.waitFor({ state: 'attached' });
  const cards = new Map();
  for (const hour of [...Array.from({ length: 15 }, (_, i) => String(i + 9).padStart(2, '0') + '시'), '00시']) {
    const label = hour === '00시' ? midnight : page.getByText(hour, { exact: true }).first();
    await label.scrollIntoViewIfNeeded();
    const visibleCards = await page.locator(gameCard).evaluateAll((elements) => elements.map((el) => ({
      id: el.getAttribute('event_id'),
      left: Number.parseFloat(el.style.left),
    })));
    for (const card of visibleCards) {
      if (!/^\d+$/.test(card.id) || !Number.isFinite(card.left)) throw new Error('완료 경기 카드에 게임 번호나 위치가 없습니다.');
      cards.set(card.id, card);
    }
  }
  return [...cards.values()].sort((a, b) => a.left - b.left || a.id.localeCompare(b.id));
}

async function readRound(page, id) {
  const popup = page.getByRole('heading', { name: '게임내역 상세보기', exact: true });
  const frame = page.frameLocator(detailFrame);
  await page.locator(gameCard + '[event_id="' + id + '"]').click();
  try {
    await frame.getByRole('heading', { name: '게임 정보', exact: true }).waitFor();
    const number = frame.locator('dd').filter({ hasText: new RegExp('^\\s*' + id + '\\s*$') });
    await number.waitFor();
    const info = await frame.locator('dt').evaluateAll((labels) => Object.fromEntries(labels.map((label) =>
      [label.textContent.trim(), label.nextElementSibling?.textContent.trim()])));
    const { profiles, scorecard } = await frame.locator('table').evaluateAll((tables) => {
      const findRows = (heading) => {
        const table = tables.find((candidate) => [...candidate.querySelectorAll('thead th')]
          .some((cell) => cell.textContent.trim() === heading));
        return Array.from(table?.querySelectorAll('tbody tr') ?? []);
      };
      return {
        profiles: findRows('G핸디').map(({ cells }) => ({
          nickname: cells[1]?.textContent.trim() ?? '',
          handicap: cells[3]?.textContent.trim(),
          averageTime: cells[6]?.textContent.trim(),
          region: cells[8]?.textContent.trim(),
        })),
        scorecard: findRows('총점').map(({ cells }) => ({
          nickname: cells[0]?.textContent.trim(),
          holes: Array.from(cells).slice(1, -1).map((cell) => cell.textContent.trim()),
        })),
      };
    });
    return parseRound({ info, profiles, scorecard }, id);
  } finally {
    if (await popup.isVisible()) {
      await page.locator('.Popup.large.middle a.close').click();
      await popup.waitFor({ state: 'hidden' });
    }
  }
}

export async function collectBookings(page, targetDate) {
  await selectPreviousDay(page, targetDate);
  const cards = await readInventory(page);
  const rounds = [];
  for (const { id } of cards) {
    try {
      rounds.push(await readRound(page, id));
    } catch (error) {
      throw new Error('완료 경기 ' + (rounds.length + 1) + '번째 상세 화면을 검증할 수 없습니다. 이번 수집 결과는 저장하지 않았습니다.', { cause: error });
    }
  }
  const games = rounds.filter(({ startedAt }) => startedAt.slice(0, 10) === targetDate && startedAt.slice(11, 16) >= '09:00');
  const sourceCount = games.length;
  const batch = { type: 'GAMES', targetDate, sourceCount, checkedCount: sourceCount, games };
  return { batch, cardsOpened: rounds.length };
}

async function main() {
  const flags = process.argv.slice(2);
  if (flags.some((flag) => !['--login', '--save'].includes(flag)) || (flags.includes('--login') && flags.includes('--save'))) {
    throw new Error('사용법은 node bookings.mjs [--login | --save]입니다.');
  }
  const base = process.env.LOCALAPPDATA;
  if (!base) throw new Error('Windows 매장 PC의 LOCALAPPDATA 환경 변수를 확인해 주세요.');
  const privateRoot = process.env.GLF_GOLFZON_HOME || join(base, 'GLF-Mileage', 'golfzon');
  const context = await chromium.launchPersistentContext(join(privateRoot, 'profile'), { channel: 'chrome', headless: false });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(12_000);
    await page.goto(bookingUrl, { waitUntil: 'domcontentloaded' });
    if (flags.includes('--login')) {
      const input = createInterface({ input: process.stdin, output: process.stdout });
      try {
        await input.question('열린 Chrome에서 골프존 로그인과 예약창 진입을 마친 뒤 Enter를 눌러 주세요. ');
        await page.getByText(dateLabel, { exact: true }).waitFor();
      } finally {
        input.close();
      }
      return;
    }

    const targetDate = yesterday();
    const rounds = await collectBookings(page, targetDate);
    const { games, sourceCount } = rounds.batch;
    if (flags.includes('--save')) {
      const exportDir = join(privateRoot, 'exports');
      await mkdir(exportDir, { recursive: true });
      const filename = join(exportDir, targetDate + '-games.json');
      await writeFile(filename, JSON.stringify(rounds.batch, null, 2) + '\n', { flag: 'wx' });
      console.log('수집 파일 · ' + filename);
    }
    console.log(JSON.stringify({ targetDate, cardsOpened: rounds.cardsOpened, insideWindow: sourceCount, outsideWindow: rounds.cardsOpened - sourceCount,
      differentCourses: new Set(games.map(({ courseName }) => courseName)).size }));
  } finally {
    await context.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(String(error.message).split('\n')[0]);
    process.exitCode = 1;
  });
}
