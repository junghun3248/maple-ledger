import test from 'node:test';
import assert from 'node:assert/strict';
import {
  choices,
  expectation,
  gradeSteps,
  hitChance,
  luck,
  partsOf,
  poolsOf,
  statValue,
  type Plan,
} from '@/features/potential/model';
import { resetCost } from '@/features/income/enhancement-model';
import { seededRandom } from '@/features/starforce/model';

const plan: Plan = { mode: 'potential', part: 'ring', level: 160, from: 4, target: {} };
const close = (a: number, b: number, tolerance: number, label = '') =>
  assert.ok(Math.abs(a - b) <= tolerance, `${label} ${a} vs ${b}`);

test('every pool adds up to 100% and matches the official table', () => {
  for (const mode of ['potential', 'additional'] as const)
    for (const { key } of partsOf(mode))
      for (const level of [160, 250])
        for (const pool of Object.values(poolsOf(mode, key, level)))
          close(
            pool.reduce((s, [, w]) => s + w, 0),
            100,
            0.05,
            key,
          );
  // 공식 표: 모자 200제 첫 줄 쿨감 -2초 4.8780%, 250제 무기 STR 13%
  const hat = new Map(poolsOf('potential', 'hat', 200).legend);
  assert.equal(hat.get('스킬 재사용 대기시간 -2초'), 4.878);
  assert.ok(new Map(poolsOf('potential', 'weapon', 250).legend).has('STR +13%'));
  assert.ok(new Map(poolsOf('potential', 'weapon', 200).legend).has('STR +12%'));
});

test('option text is read as the right stat', () => {
  assert.equal(statValue('올스탯 +9%', 'main'), 9);
  assert.equal(statValue('DEX +12%', 'main'), 0);
  assert.equal(statValue('STR +20', 'main'), 0);
  assert.equal(statValue('캐릭터 기준 9레벨 당 STR +2 (최대 300레벨)', 'main'), 0);
  assert.equal(statValue('공격력 +32', 'attack'), 0);
  assert.equal(statValue('몬스터 방어율 무시 +40%', 'useful'), 1);
  assert.equal(statValue('데미지 +12%', 'boss'), 0);
});

test('chances match hand calculation from the official line odds', () => {
  const ring = poolsOf('potential', 'ring', 160);
  const p = (pool: [string, number][], text: string) => new Map(pool).get(text)! / 100;
  // 메소 획득량 세 줄(60%)은 레전드리 풀에만 있다
  const meso = p(ring.legend, '메소 획득량 +20%');
  close(hitChance(plan, { meso: 60 }), meso * (meso * 0.2) * (meso * 0.05), 1e-9);
  // 주스탯 36%: STR 12% 세 줄
  const str = p(ring.legend, 'STR +12%');
  close(hitChance(plan, { main: 36 }), str ** 3 * 0.01, 1e-9);
  assert.equal(hitChance(plan, {}), 1);
  assert.equal(hitChance(plan, { meso: 60, main: 9 }), 0);
});

test('capped options are removed and the rest re-weighted', () => {
  // 모자: 첫 줄이 <쓸만한> 스킬이면 다음 줄에는 <쓸만한> 스킬이 나오지 않는다
  const hat = { mode: 'potential' as const, part: 'hat', level: 200 };
  const { legend, unique } = poolsOf('potential', 'hat', 200);
  const rows = (prime: number) => [
    ...legend.map(([t, w]) => [t, (w / 100) * prime] as const),
    ...unique.map(([t, w]) => [t, (w / 100) * (1 - prime)] as const),
  ];
  const cool = (t: string) => Number(/대기시간 -(\d)초/.exec(t)?.[1] ?? 0);
  const kind = (t: string) => (/^<쓸만한/.test(t) ? 's' : /데미지의 \d+% 무시/.test(t) ? 'd' : '');
  let expected = 0;
  for (const [a, pa] of rows(1)) {
    const second = rows(0.2).filter(([t]) => !(kind(a) === 's' && kind(t) === 's'));
    const sum2 = second.reduce((s, [, w]) => s + w, 0);
    for (const [b, pb] of second) {
      const third = rows(0.05).filter(([t]) => {
        const k = kind(t);
        if (k === 's') return kind(a) !== 's' && kind(b) !== 's';
        return !(k === 'd' && kind(a) === 'd' && kind(b) === 'd');
      });
      const sum3 = third.reduce((s, [, w]) => s + w, 0);
      for (const [c, pc] of third)
        if (cool(a) + cool(b) + cool(c) >= 3) expected += ((pa * pb) / sum2) * (pc / sum3);
    }
  }
  close(hitChance(hat, { cooldown: 3 }), expected, 1e-6);
});

test('grade up stops at the guaranteed count, and that roll also counts as a try', () => {
  const steps = gradeSteps({ ...plan, from: 1 });
  assert.equal(steps.length, 3);
  close(steps[0].tries, (1 - 0.85 ** 10) / 0.15, 1e-9);
  close(steps[2].tries, 55.6, 0.2, '유니크 → 레전드리');
  assert.equal(steps[2].cost, resetCost('potential', 160, 3));
  const target = { main: 27 };
  const legendary = expectation({ ...plan, target });
  const unique = expectation({ ...plan, from: 3, target });
  close(legendary.tries, 1 / legendary.chance, 1e-6);
  close(unique.option.tries, legendary.tries - 1, 1e-6);
  assert.equal(expectation(plan).meso, 0, '이미 레전드리고 원하는 옵션이 없으면 0');
  assert.equal(expectation({ ...plan, from: 3 }).option.meso, 0);
});

test('choices list only what the part can roll', () => {
  const keys = (part: string, mode: Plan['mode'] = 'potential') =>
    choices({ mode, part, level: 160 }).map((s) => s.key);
  assert.ok(keys('hat').includes('cooldown') && !keys('ring').includes('cooldown'));
  assert.ok(keys('gloves').includes('critDamage') && !keys('hat').includes('critDamage'));
  assert.ok(keys('emblem').includes('attack') && !keys('emblem').includes('boss'));
  assert.ok(keys('ring').includes('meso') && keys('ring').includes('drop'));
  assert.deepEqual(
    partsOf('additional').map((p) => p.key),
    ['weapon', 'hat', 'ring'],
  );
  const main = choices({ mode: 'potential', part: 'ring', level: 160 })[0];
  assert.equal(main.values.at(-1), 36);
});

test('sampled spread agrees with the average', () => {
  const full: Plan = { ...plan, from: 1, target: { main: 27 } };
  const random = seededRandom(7);
  const { median, unlucky } = luck(full, 20000, random);
  const { meso } = expectation(full);
  assert.ok(median < meso && meso < unlucky);
  // 기하분포: 레전드리에서 시작하면 중앙값 ≈ ln2 × 평균, 90% ≈ ln10 × 평균
  const only = { ...full, from: 4 };
  const spread = luck(only, 20000, seededRandom(11));
  const mean = expectation(only).meso;
  close(spread.median / mean, Math.log(2), 0.03);
  close(spread.unlucky / mean, Math.log(10), 0.08);
});
