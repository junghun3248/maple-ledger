import assert from 'node:assert/strict';
import test from 'node:test';
import { settledPhotos, type BatchPhoto } from '@/features/hunting/batch-model';
import {
  fileKey,
  isPictureName,
  judgeFile,
  oldByName,
  pruneHandled,
} from '@/features/hunting/folder-model';

const DAY = 86400000;
const now = new Date(2026, 11, 28, 12).getTime();
const file = (lastModified: number, size = 10) => ({ name: 'a.png', size, lastModified });
const photo = (id: string, excluded = false): BatchPhoto => ({
  id,
  time: 0,
  meso: '1',
  fragment: '1',
  uncertain: false,
  excluded,
});
const ids = (photos: BatchPhoto[]) => photos.map((p) => p.id).join('');

test('연결한 뒤 저장이 끝난 새 사진만 읽는다', () => {
  const since = now - 60000;
  assert.equal(judgeFile(file(since - 1), since, {}, now), 'skip');
  assert.equal(judgeFile(file(now - 5000), since, {}, now), 'read');
  assert.equal(judgeFile(file(now - 500), since, {}, now), 'wait');
  assert.equal(judgeFile(file(now - 5000, 0), since, {}, now), 'wait');
  const done = file(now - 5000);
  assert.equal(judgeFile(done, since, { [fileKey(done)]: done.lastModified }, now), 'skip');
});
test('이름의 날짜로 옛 사진을 거르고 날짜가 없으면 거르지 않는다', () => {
  assert.equal(oldByName('Maple_261201_120000.jpg', now), true);
  assert.equal(oldByName('Maple_261228_110000.jpg', now), false);
  assert.equal(oldByName('image.png', now), false);
  assert.equal(isPictureName('A.JPG'), true);
  assert.equal(isPictureName('desktop.ini'), false);
});
test('14일이 지난 처리 목록을 지우면 기준 시각도 옮긴다', () => {
  const next = pruneHandled(now - 30 * DAY, { old: now - 20 * DAY, recent: now - DAY }, now);
  assert.deepEqual(next, { since: now - 14 * DAY, handled: { recent: now - DAY } });
  assert.equal(pruneHandled(now - DAY, {}, now).since, now - DAY);
});
test('저장한 사진은 치우고, 짝을 기다리거나 저장하지 않은 사진은 남긴다', () => {
  const [a, b, c, d, e] = [...'abcde'].map((id) => photo(id));
  const x = photo('x', true);
  const pair = (before: BatchPhoto, after: BatchPhoto) => ({ before, after });
  assert.equal(ids(settledPhotos([a, b, x, c], 'pairs', [pair(a, b)])), 'abx');
  assert.equal(ids(settledPhotos([a, b, c, d], 'pairs', [pair(c, d)])), 'cd');
  assert.equal(ids(settledPhotos([a, b, c], 'chain', [pair(a, b), pair(b, c)])), 'ab');
  assert.equal(
    ids(settledPhotos([a, b, c, d, e], 'chain', [pair(a, b), pair(c, d), pair(d, e)])),
    'ad',
  );
});
