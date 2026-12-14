import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRound, yesterday } from './parse.mjs';

function round() {
  return {
    info: { '게임시간': '2026. 12. 14 23:45~01:02', '게임 번호': '123456', '홀 수': '18', 일반경기: '스트로크-샘플 코스-A' },
    profiles: [
      { nickname: '정상골퍼', handicap: '1', averageTime: '25분', region: '샘플' },
      { nickname: '게스트', handicap: '-', averageTime: '—', region: '' },
      { nickname: '미완주', handicap: '4', averageTime: '-', region: '-' },
    ],
    scorecard: [
      { nickname: 'PAR', holes: ['4', '5', '3', '5', ...Array(14).fill('4')] },
      { nickname: '정상골퍼', holes: ['3', '3', '1', '2', ...Array(14).fill('4')] },
      { nickname: '게스트', holes: ['3', '3', '1', '2', ...Array(14).fill('4')] },
      { nickname: '미완주', holes: ['3', '3', '1', '2', ...Array(13).fill('4'), '0'] },
    ],
  };
}

test('KST determines the previous booking date around midnight', () => {
  assert.equal(yesterday(new Date('2026-12-14T15:01:00Z')), '2026-12-14');
  assert.equal(yesterday(new Date('2026-12-14T14:59:00Z')), '2026-12-13');
});

test('maps scorecard strokes, guests, completion and a midnight crossing', () => {
  const result = parseRound(round(), '123456');
  assert.equal(result.courseName, '샘플 코스-A');
  assert.equal(result.startedAt, '2026-12-14T23:45:00+09:00');
  assert.equal(result.endedAt, '2026-12-15T01:02:00+09:00');
  assert.deepEqual(result.participants.map(({ records }) => records), [[1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.equal(result.participants[1].guest, true);
  assert.equal(result.participants[2].completedNormally, false);
});

test('rejects another game opening or a malformed scorecard', () => {
  assert.throws(() => parseRound(round(), '654321'));
  const malformed = round();
  malformed.scorecard[0].holes.pop();
  assert.throws(() => parseRound(malformed, '123456'));
});

test('records a shorter game as ineligible even when the scorecard shows 18 columns', () => {
  const short = round();
  short.info['홀 수'] = '9';
  short.scorecard[0].holes.fill('-', 9);
  const result = parseRound(short, '123456');
  assert.equal(result.completedNormally, false);
  assert.equal(result.completedHoles, 9);
  assert.equal(result.participants.every((player) => !player.completedNormally), true);
});
