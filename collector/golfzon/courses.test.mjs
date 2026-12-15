import assert from 'node:assert/strict';
import test from 'node:test';
import { compilePages, parseCourse } from './courses.mjs';

test('keeps course and green half-stars separate', () => {
  const value = parseCourse({ name: '예시 코스', href: '/course/detail/100', courseClass: 'star_s9', greenClass: 'star_s7' });
  assert.deepEqual(value, { sourceCourseId: '100', courseName: '예시 코스', courseDifficulty: 4.5, greenDifficulty: 3.5 });
});

test('fails when the course or the green rating is missing', () => {
  assert.throws(() => parseCourse({ name: '예시', href: '/course/detail/100', courseClass: 'star_s8' }));
});


function row(id) {
  return { name: '샘플 ' + id, href: '/course/detail/' + id, courseClass: 'star_s8', greenClass: 'star_s9' };
}

test('compiles every numbered page, including a shorter last page', () => {
  const pages = [{ number: 1, rows: [row(1), row(2)] }, { number: 2, rows: [row(3)] }];
  assert.equal(compilePages(pages, 2).courses.length, 3);
});

test('rejects missing pages, duplicate IDs and partial middle pages', () => {
  assert.throws(() => compilePages([{ number: 1, rows: [row(1)] }], 2));
  assert.throws(() => compilePages([{ number: 1, rows: [row(1)] }, { number: 3, rows: [row(2)] }]));
  assert.throws(() => compilePages([{ number: 1, rows: [row(1)] }, { number: 2, rows: [row(1)] }]));
  assert.throws(() => compilePages([
    { number: 1, rows: [row(1), row(2)] }, { number: 2, rows: [row(3)] }, { number: 3, rows: [row(4)] },
  ]));
});
