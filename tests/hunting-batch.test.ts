import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pairMinutes,
  pairPhotos,
  pairReasons,
  pairRecord,
  photoTime,
  type BatchPhoto,
} from '../features/hunting/batch-model';
import { ledgerRecordSchema } from '../contracts/ledger/schema';

const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();
const photo = (id: string, time: number, meso = '100', fragment = '10'): BatchPhoto => ({
  id,
  time,
  meso,
  fragment,
  uncertain: false,
  excluded: false,
});
const ids = (pairs: { before: BatchPhoto; after: BatchPhoto }[]) =>
  pairs.map((p) => p.before.id + p.after.id);

test('the capture time comes from the file name when it has one', () => {
  const shot = new Date(2026, 11, 28, 9, 58, 7).getTime();
  assert.equal(photoTime('스크린샷 2026-12-28 095807.png', 1), shot);
  assert.equal(photoTime('Maple_261228_095807.jpg', 1), shot);
  assert.equal(photoTime('Screenshot_20261228-095807.png', 1), shot);
  assert.equal(photoTime('image.png', 1), 1);
  // 시각이 될 수 없는 숫자는 무시한다.
  assert.equal(photoTime('Maple_261399_995807.jpg', 1), 1);
  assert.equal(photoTime('1234567890123456.png', 1), 1);
});

test('photos pair in order, and leaving one out re-pairs the rest', () => {
  const list = ['a', 'b', 'c', 'd', 'e'].map((id, i) => photo(id, at(28, 10 + i)));
  const pairs = pairPhotos(list, 'pairs');
  assert.deepEqual(ids(pairs.pairs), ['ab', 'cd']);
  assert.equal(pairs.single?.id, 'e');
  list[1].excluded = true;
  assert.deepEqual(ids(pairPhotos(list, 'pairs').pairs), ['ac', 'de']);
  assert.equal(pairPhotos(list, 'pairs').single, null);
  assert.deepEqual(ids(pairPhotos(list, 'chain').pairs), ['ac', 'cd', 'de']);
  assert.equal(pairPhotos([list[0]], 'chain').single?.id, 'a');
  assert.deepEqual(pairPhotos([], 'chain'), { pairs: [], single: null });
});

test('a hunt past midnight keeps its start date and real length', () => {
  const pair = {
    before: photo('a', at(28, 23, 30)),
    after: photo('b', at(29, 1, 30), '300', '12'),
  };
  assert.equal(pairMinutes(pair), 120);
  const record = pairRecord(pair, 'x', pairMinutes(pair));
  assert.equal(record.date, '2026-12-28');
  assert.equal(ledgerRecordSchema.safeParse(record).success, true);
  assert.deepEqual(pairReasons(pair, []), []);
  assert.deepEqual(pairReasons(pair, [record]), ['이미 같은 기록이 있어요.']);
});

test('doubtful pairs are not selected by default', () => {
  const before = photo('a', at(28, 10), '500', '10');
  assert.equal(pairReasons({ before, after: photo('b', at(28, 11), '', '11') }, []).length, 1);
  assert.equal(pairReasons({ before, after: photo('b', at(28, 11), '400', '11') }, []).length, 1);
  assert.equal(pairReasons({ before, after: photo('b', at(28, 9), '600', '11') }, []).length, 1);
  const late = { before, after: photo('b', at(30, 10), '600', '11') };
  assert.equal(pairReasons(late, []).length, 1);
  assert.equal(pairMinutes(late), null);
  const unsure = { ...photo('b', at(28, 11), '600', '11'), uncertain: true };
  assert.equal(pairReasons({ before, after: unsure }, []).length, 1);
});
