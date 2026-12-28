import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readEnhancementMemory,
  writeEnhancementMemory,
} from '../features/income/enhancement-memory';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}
test('할인과 직접 적은 레벨을 기록장마다 기억하고 예전 레벨에 더한다', () => {
  const storage = memoryStorage();
  writeEnhancementMemory(
    storage,
    '가',
    { mvp: 0.05, pc: true, levels: { 모자: 200, 자동: 250, 입력중: 2 } },
    { 자동: 250 },
  );
  assert.deepEqual(readEnhancementMemory(storage, '가'), {
    mvp: 0.05,
    pc: true,
    levels: { 모자: 200 },
  });
  assert.equal(readEnhancementMemory(storage, '나'), null);
  writeEnhancementMemory(storage, '가', { mvp: 0, pc: false, levels: { 장갑: 160 } }, {});
  assert.deepEqual(readEnhancementMemory(storage, '가'), {
    mvp: 0,
    pc: false,
    levels: { 모자: 200, 장갑: 160 },
  });
});
test('깨진 값과 저장 오류는 무시한다', () => {
  const storage = memoryStorage();
  writeEnhancementMemory(storage, '가', { mvp: 0, pc: false, levels: {} }, {});
  const [key] = storage.data.keys();
  for (const broken of ['{', '{"mvp":0.5,"pc":false,"levels":{}}']) {
    storage.data.set(key, broken);
    assert.equal(readEnhancementMemory(storage, '가'), null);
  }
  const full = {
    getItem: () => null,
    setItem() {
      throw Error('quota');
    },
  };
  assert.doesNotThrow(() =>
    writeEnhancementMemory(full, '가', { mvp: 0, pc: false, levels: {} }, {}),
  );
});
