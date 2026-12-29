import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('장비 그림 목록과 파일이 서로 맞는다', () => {
  const icons: Record<string, number> = JSON.parse(readFileSync('public/equip-icons.json', 'utf8'));
  const listed = [...new Set(Object.values(icons))].map((id) => `${id}.png`).sort();
  assert.deepEqual(readdirSync('public/equip-icons').sort(), listed);
  assert.ok(icons['에테르넬 메이지로브']);
  assert.ok(icons['데이브레이크 펜던트']);
});
