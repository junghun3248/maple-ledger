import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { itemIconFor } from '@/lib/ledger/item-icon';
import { jobWeaponIcon } from '@/lib/weapon-stats/job-weapon';

test('장비 그림 목록과 파일이 서로 맞는다', () => {
  const icons: Record<string, number> = JSON.parse(readFileSync('public/equip-icons.json', 'utf8'));
  const listed = [...new Set(Object.values(icons))].map((id) => `${id}.png`).sort();
  assert.deepEqual(readdirSync('public/equip-icons').sort(), listed);
  assert.ok(icons['에테르넬 메이지로브']);
  assert.ok(icons['데이브레이크 펜던트']);
});

const equips: Record<string, number> = JSON.parse(readFileSync('public/equip-icons.json', 'utf8'));
const icons = Object.fromEntries(Object.entries(equips).map(([name, id]) => [name, String(id)]));

test('목표 이름에서 장비 그림을 찾는다', () => {
  const is = (text: string, name: string) =>
    assert.equal(itemIconFor(text, icons), icons[name] ?? assert.fail(name), text);
  is('데이브레이크펜던트 22성', '데이브레이크 펜던트');
  is('에테르넬', '에테르넬 나이트헬름');
  is('에테 장갑 22성', '에테르넬 나이트글러브');
  is('아케인 신발', '아케인셰이드 나이트슈즈');
  is('앱솔랩스 어깨', '앱솔랩스 나이트숄더');
  is('루타비스', '하이네스 워리어헬름');
  is('제네시스 무기 해방', '제네시스 세이버');
  is('데티 해방', '데스티니 세이버');
  is('가엔링', '가디언 엔젤 링');
  assert.equal(itemIconFor('메소 100억 모으기', icons), undefined);
});

test('직업마다 있는 무기 그림을 준다', () => {
  const jobs = [
    '히어로',
    '비숍',
    '아크메이지(불,독)',
    '아크메이지(썬, 콜)',
    '제로',
    '렌',
    '라라',
    '카인',
  ];
  const files = new Set(Object.values(equips).map((id) => `/equip-icons/${id}.png`));
  assert.equal(jobWeaponIcon('없는 직업'), undefined);
  for (const job of jobs) assert.ok(files.has(jobWeaponIcon(job) ?? ''), job);
});

test('장비 레벨 목록에는 이름마다 레벨이 하나만 있다', () => {
  const groups: Record<string, string[]> = JSON.parse(
    readFileSync('public/equip-levels.json', 'utf8'),
  );
  const names = Object.values(groups).flat();
  assert.equal(new Set(names).size, names.length);
  assert.ok(Object.keys(groups).every((level) => Number(level) >= 10 && Number(level) <= 250));
  assert.ok(groups['140'].includes('데이브레이크 펜던트'));
  assert.ok(groups['200'].includes('아케인셰이드 나이트햇'));
  assert.ok(groups['250'].includes('에테르넬 메이지햇'));
  const missing = Object.keys(equips).filter((name) => !names.includes(name));
  assert.deepEqual(missing, []);
});
