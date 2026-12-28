import test from 'node:test';
import assert from 'node:assert/strict';
import { ledgerRecordSchema, saveLedgerSchema } from '../contracts/ledger/schema.ts';
import { delta, latestRecord, reviewReasons, total } from '../features/hunting/model.ts';
const record = {
  id: 'one',
  date: '2026-10-25',
  bm: '9999999999999998',
  am: '9999999999999999',
  bf: '898',
  af: '900',
  memo: '',
  minutes: 60,
};
test('large meso values remain exact and fragments are calculated independently', () => {
  assert.equal(delta(record, 'm'), 1n);
  assert.equal(delta(record, 'f'), 2n);
  assert.equal(total([record, { ...record, id: 'two', bm: '200', am: '100' }], 'm'), -99n);
});
test('invalid dates, negative counts, and duplicate record ids cannot be saved', () => {
  assert.equal(ledgerRecordSchema.safeParse({ ...record, date: '2026-02-30' }).success, false);
  assert.equal(ledgerRecordSchema.safeParse({ ...record, af: '-1' }).success, false);
  assert.equal(
    saveLedgerSchema.safeParse({ book: 'a', revision: 1, records: [record, record] }).success,
    false,
  );
  assert.equal(
    saveLedgerSchema.safeParse({ book: 'a', revision: 1, records: [record] }).success,
    true,
  );
  // 기록장 이름은 생성 시 길이 제한이 없으므로 긴 이름도 저장할 수 있어야 한다.
  assert.equal(
    saveLedgerSchema.safeParse({ book: 'x'.repeat(300), revision: 1, records: [record] }).success,
    true,
  );
});
test('the next hunt continues from the latest dated record, and the later save wins on the same day', () => {
  assert.equal(latestRecord([]), null);
  const rows = [
    { ...record, id: 'new-day', date: '2026-12-28' },
    { ...record, id: 'new-day-later', date: '2026-12-28' },
    // 백업 복원처럼 옛 기록이 뒤에 붙어도 고르지 않는다.
    { ...record, id: 'restored', date: '2026-10-01' },
  ];
  assert.equal(latestRecord(rows).id, 'new-day-later');
});
test('a normal hunt saves with one button, while doubtful numbers ask for a check', () => {
  const normal = { bm: '1,000,000,000', am: '1,350,000,000', bf: '100', af: '118' };
  assert.deepEqual(reviewReasons(normal, false), []);
  assert.deepEqual(reviewReasons({ bm: '', am: '', bf: '', af: '' }, false), []);
  assert.equal(reviewReasons(normal, true).length, 1);
  assert.equal(reviewReasons({ ...normal, am: '900,000,000' }, false).length, 1);
  assert.equal(reviewReasons({ ...normal, am: '13,500,000,000' }, false).length, 1);
  assert.equal(reviewReasons({ ...normal, af: '18' }, false).length, 1);
  assert.equal(reviewReasons({ ...normal, af: '1,180' }, false).length, 1);
});
