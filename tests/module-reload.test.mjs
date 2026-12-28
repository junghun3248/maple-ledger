import test from 'node:test';
import assert from 'node:assert/strict';
import { claimModuleReload } from '../components/ledger/module-reload.ts';

test('모듈 오류는 주소가 바뀌어도 같은 탭에서 한 번만 다시 불러온다', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.equal(claimModuleReload(new Error('Failed to fetch'), storage), false);
  assert.equal(
    claimModuleReload(new Error('Failed to fetch dynamically imported module: /one.js'), storage),
    true,
  );
  assert.equal(claimModuleReload(new Error('Loading chunk 42 failed'), storage), false);
  assert.equal(claimModuleReload(new Error('Importing a module script failed.'), storage), false);
});
test('시도한 기록이 남지 않으면 자동으로 다시 불러오지 않는다', () => {
  assert.equal(
    claimModuleReload(new Error('Loading chunk 42 failed'), {
      getItem: () => null,
      setItem: () => {},
    }),
    false,
  );
});
