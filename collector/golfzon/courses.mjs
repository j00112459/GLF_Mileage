import { chromium } from 'playwright';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const courseUrl = 'https://www.golfzon.com/course/main';
const titleSelector = '#datalist .list_info_tit a[href*="/course/detail/"]';
const pageSelector = '#miniround_paging';
const activeSelector = pageSelector + ' a.ui-state-active';
const nextGroupSelector = pageSelector + ' a.next_pageGroup:not(.hide)';

export function parseCourse({ name, href, courseClass, greenClass }) {
  const sourceCourseId = /^\/course\/detail\/(\d+)$/.exec(href)?.[1];
  const rating = (className) => {
    const stars = /(?:^|\s)star_s(10|[1-9])(?:\s|$)/.exec(className)?.[1];
    return stars ? Number(stars) / 2 : null;
  };
  const courseDifficulty = rating(courseClass);
  const greenDifficulty = rating(greenClass);
  const courseName = typeof name === 'string' ? name.normalize('NFC').trim() : '';
  if (!sourceCourseId || !courseName || courseDifficulty === null || greenDifficulty === null) {
    throw new Error('코스 ID, 이름 또는 난이도가 비어 있습니다 · ' + (courseName || href));
  }
  return { sourceCourseId, courseName, courseDifficulty, greenDifficulty };
}

export function compilePages(pages, expectedPages) {
  if (!pages.length || (expectedPages !== undefined && pages.length !== expectedPages)) {
    throw new Error('예상 페이지 수와 읽은 페이지 수가 일치하지 않습니다.');
  }
  const courses = new Map();
  const pageSize = pages[0].rows?.length;
  if (!Number.isInteger(pageSize) || pageSize === 0) throw new Error('첫 페이지에 코스가 없습니다.');

  for (const [index, { number, rows }] of pages.entries()) {
    const isLast = index === pages.length - 1;
    if (number !== index + 1 || !Array.isArray(rows) || !rows.length ||
        rows.length > pageSize || (!isLast && rows.length !== pageSize)) {
      throw new Error('코스 목록의 페이지 번호나 카드 수가 맞지 않습니다 · ' + number);
    }
    for (const row of rows) {
      const course = parseCourse(row);
      if (courses.has(course.sourceCourseId)) throw new Error('중복 코스 ID · ' + course.sourceCourseId);
      courses.set(course.sourceCourseId, course);
    }
  }
  return { courses: [...courses.values()], pages: pages.length };
}

export async function readSavedPages(dir, expectedPages) {
  const files = (await readdir(dir)).filter((entry) => /^\d+\.json$/.test(entry));
  if (files.length !== expectedPages) throw new Error('저장한 페이지 파일 수가 예상과 일치하지 않습니다.');
  const pages = [];
  for (let number = 1; number <= expectedPages; number++) {
    const json = await readFile(join(dir, number + '.json'), 'utf8');
    const rows = JSON.parse(json).map(([name, href, courseClass, greenClass]) =>
      ({ name, href, courseClass, greenClass }));
    pages.push({ number, rows });
  }
  return compilePages(pages, expectedPages);
}

export async function collectCourses(page, expectedPages) {
  await page.goto(courseUrl, { waitUntil: 'domcontentloaded' });
  const titles = page.locator(titleSelector);
  const active = page.locator(activeSelector);
  await titles.first().waitFor();
  await active.waitFor();
  const pages = [];

  for (let number = 1; ; number++) {
    if (Number(await active.innerText()) !== number) throw new Error('잘못 열린 코스 목록 페이지 · ' + number);
    const rows = await titles.evaluateAll((items) => items.map((link) => {
      const card = link.closest('li');
      return {
        name: link.textContent.trim(),
        href: link.getAttribute('href'),
        courseClass: card.querySelector('.star_point_course1 span')?.className,
        greenClass: card.querySelector('.star_point_course2 span')?.className,
      };
    }));
    if (!rows.length) throw new Error('코스가 비어 있는 페이지 · ' + number);
    pages.push({ number, rows });

    const next = page.locator(pageSelector + ' a').filter({ hasText: new RegExp('^' + (number + 1) + '$') });
    const nextGroup = page.locator(nextGroupSelector);
    if (await next.isVisible()) await next.click();
    else if (await nextGroup.isVisible()) await nextGroup.click();
    else {
      const visibleNumbers = await page.locator(pageSelector + ' a').allTextContents();
      if (Math.max(...visibleNumbers.map((label) => label.trim()).filter((label) => /^\d+$/.test(label)).map(Number)) !== number) {
        throw new Error('코스 목록의 마지막 페이지를 확인할 수 없습니다.');
      }
      break;
    }
    await page.waitForFunction(({ titleSelector, activeSelector, previous, expected }) => {
      const firstCourse = document.querySelector(titleSelector);
      return document.querySelector(activeSelector)?.textContent.trim() === String(expected) &&
        firstCourse && firstCourse.getAttribute('href') !== previous;
    }, { titleSelector, activeSelector, previous: rows[0].href, expected: number + 1 });
  }
  return compilePages(pages, expectedPages);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      save: { type: 'boolean' },
      bootstrap: { type: 'boolean' },
      'from-pages': { type: 'string' },
      'expected-pages': { type: 'string' },
      output: { type: 'string' },
    },
  });
  const date = positionals[0] ?? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const expectedPages = values['expected-pages'] === undefined ? undefined : Number(values['expected-pages']);
  if (positionals.length > 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      (expectedPages !== undefined && (!Number.isSafeInteger(expectedPages) || expectedPages < 1)) ||
      (values['from-pages'] && expectedPages === undefined)) {
    throw new Error('사용법 · node courses.mjs [YYYY-MM-DD] [--save|--output 파일] [--bootstrap] [--expected-pages 숫자] [--from-pages 폴더]');
  }

  let catalog;
  if (values['from-pages']) {
    catalog = await readSavedPages(values['from-pages'], expectedPages);
  } else {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(20_000);
      catalog = await collectCourses(page, expectedPages);
    } finally {
      await browser.close();
    }
  }

  const { courses, pages } = catalog;
  if (values.save || values.output) {
    const filename = values.output ?? join(
      process.env.GLF_GOLFZON_HOME || join(process.env.LOCALAPPDATA, 'GLF-Mileage', 'golfzon'),
      'exports', date + '-courses.json',
    );
    await mkdir(dirname(filename), { recursive: true });
    const batch = { type: 'COURSES', targetDate: date, bootstrap: values.bootstrap === true,
      sourceCount: courses.length, checkedCount: courses.length, courses };
    await writeFile(filename, JSON.stringify(batch, null, 2) + '\n', { flag: 'wx' });
    console.log('수집 파일 · ' + filename);
  }
  console.log(JSON.stringify({ date, pages, courses: courses.length,
    eligible: courses.filter(({ courseDifficulty, greenDifficulty }) => courseDifficulty >= 4 && greenDifficulty >= 4).length }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(String(error.message).split('\n')[0]);
    process.exitCode = 1;
  });
}