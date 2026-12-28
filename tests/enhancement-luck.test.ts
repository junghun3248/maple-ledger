// 강화 이력을 평균과 비교하는 계산 테스트. 실제 API 응답은 쓰지 않고 합성 이력만 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enhancementResponseSchema,
  type EnhancementRow,
} from '@/contracts/ledger/enhancement-schema';
import { normalizeEnhancement } from '@/server/ledger/enhancement-history';
import { guessRestore, starforceLuck, type LuckSettings } from '@/features/income/enhancement-luck';
import { cubeItems } from '@/features/income/cube-log';
import { enhancementCost } from '@/features/income/enhancement-model';
import { expectation, seededRandom, stepRate } from '@/features/starforce/model';

const settings: LuckSettings = {
  levels: { 모자: 200 },
  mvp: 0,
  pc: false,
  huntIncluded: false,
  restoreTo: 12,
  prices: {},
};
const at = (i: number) => new Date(Date.UTC(2026, 10, 1) + i * 1000).toISOString();
const star = (i: number, stars: number, result: EnhancementRow['result'], more = {}) =>
  ({
    id: String(i),
    kind: 'starforce',
    item: '모자',
    character: 'fixture',
    at: at(i),
    stars,
    discount: 0,
    safeguard: false,
    result,
    destroyCut: 0,
    restoreCut: 0,
    sure: false,
    ...more,
  }) as EnhancementRow;
const options = {
  level: 200, from: 12, to: 18, event: 'none' as const, mvp: 0, pc: false,
  safeguardStars: [], restoreTo: 12, optimize: false, itemPrice: 0,
}; // prettier-ignore

test('the expected meso of a finished item is the calculator value, whatever happened on the way', () => {
  const straight = [12, 13, 14, 15, 16, 17].map((s, i) => star(i, s, 'success'));
  const [lucky] = starforceLuck([...straight].reverse(), settings);
  const exact = expectation(options).meso;
  assert.ok(Math.abs(lucky.expected / exact - 1) < 1e-9);
  assert.deepEqual([lucky.from, lucky.to, lucky.tries, lucky.destroys], [12, 18, 6, 0]);
  assert.ok(lucky.gain > 0);
  // 16성에서 한 번 터지고 다시 올라와도 평균은 같고 쓴 메소만 늘어난다.
  const path = [12, 13, 14, 15].map((s, i) => star(i, s, 'success'));
  const again = [12, 13, 14, 15, 16, 17].map((s, i) => star(10 + i, s, 'success'));
  const [broken] = starforceLuck([...path, star(5, 16, 'destroy'), ...again], settings);
  assert.ok(Math.abs(broken.expected / exact - 1) < 1e-9);
  assert.ok(broken.spent > lucky.spent);
  assert.equal(broken.destroys, 1);
});

test('gains average out to zero over many random attempts', () => {
  for (const [restoreTo, price, extra] of [
    [12, 0, {}],
    [18, 5e8, {}],
    [12, 1e9, { discount: 0.3, destroyCut: 0.3, restoreCut: 0.2 }],
  ] as const) {
    const s = { ...settings, restoreTo, prices: { 모자: price } };
    const random = seededRandom(7);
    const rows: EnhancementRow[] = [];
    let now = 15;
    for (let i = 0; i < 60000; i++) {
      const rate = stepRate(now, { ...options, event: 'none' });
      const roll = random();
      const cut = 'destroyCut' in extra ? 0.7 : 1;
      const result =
        roll < rate.success
          ? 'success'
          : roll < rate.success + rate.destroy * cut
            ? 'destroy'
            : 'keep';
      rows.push(star(i, now, result, extra));
      if (result === 'success') now = now === 19 ? 15 : now + 1;
      if (result === 'destroy') now = 15;
    }
    const [total] = starforceLuck(rows, s);
    assert.ok(
      Math.abs(total.gain / total.spent) < 0.03,
      `${restoreTo}: ${total.gain / total.spent}`,
    );
  }
});

test('the restore star is read from the attempt after a destroy', () => {
  assert.equal(guessRestore([star(0, 17, 'destroy'), star(1, 12, 'success')]), 12);
  assert.equal(guessRestore([star(1, 18, 'keep'), star(0, 20, 'destroy')]), 18);
});

test('each star keeps its own tries, destroys and chance', () => {
  const rows = [star(0, 17, 'keep'), star(1, 17, 'success'), star(2, 18, 'destroy')];
  const [hat] = starforceLuck(rows, settings);
  assert.deepEqual(
    hat.steps.map((x) => [x.star, x.tries, x.success, x.destroys]),
    [
      [17, 2, 1, 0],
      [18, 1, 0, 1],
    ],
  );
  const chance = stepRate(17, { ...options, event: 'none' }).success;
  assert.ok(Math.abs(hat.steps[0].chance / 2 - chance) < 1e-12);
  const stepSum = hat.steps.reduce((sum, x) => sum + x.spent, 0);
  assert.ok(Math.abs(stepSum - hat.spent) < 1);
});

test('cube history keeps the cube name and is grouped by item', () => {
  const cube = (id: string, more: object = {}) =>
    normalizeEnhancement(
      {
        ...raw,
        id,
        date_create: `2026-11-10T10:00:0${id}+09:00`,
        cube_type: '블랙 큐브',
        item_level: 200,
        item_equipment_part: '모자',
        before_potential_option: [{ value: 'STR +9%', grade: '유니크' }],
        after_potential_option: [
          { value: 'STR +9%', grade: '유니크' },
          { value: 'DEX +6%', grade: '에픽' },
          { value: 'LUK +6%', grade: '에픽' },
        ],
        ...more,
      },
      'cube',
    );
  const legend = { after_potential_option: [{ value: 'STR +12%', grade: '레전드리' }] };
  const additional = {
    cube_type: '화이트 에디셔널 큐브',
    before_additional_potential_option: [{ value: 'STR +1', grade: '레어' }],
    after_additional_potential_option: [{ value: 'STR +2', grade: '레어' }],
  };
  const meso = normalizeEnhancement(
    {
      ...raw,
      id: 'm',
      target_item: '장갑',
      item_level: 200,
      potential_type: '잠재능력',
      before_potential_option: [{ value: 'a', grade: '레전드리' }],
      after_potential_option: Array.from({ length: 9 }, (_, i) => ({
        value: `옵션${i}`,
        grade: '레전드리',
      })),
    },
    'potential',
  );
  const rows = [cube('1'), cube('2'), cube('3', legend), cube('4', additional), meso];
  assert.ok(enhancementResponseSchema.safeParse({ rows, cursor: '' }).success);
  const [hat, gloves] = cubeItems(rows);
  assert.deepEqual(hat.cubes, [
    { cube: '블랙 큐브', count: 3 },
    { cube: '화이트 에디셔널 큐브', count: 1 },
  ]);
  assert.deepEqual(
    [hat.item, hat.part, hat.total, hat.ups, hat.grade, hat.additionalGrade],
    ['모자', '모자', 4, 1, 4, 1],
  );
  assert.deepEqual(
    hat.uses.map((u) => u.up),
    [false, true, false, false],
    'newest first',
  );
  assert.deepEqual(gloves.cubes, [{ cube: '메소 재설정', count: 3 }]);
  assert.deepEqual(gloves.uses[0].options[2], ['옵션6', '옵션7', '옵션8']);
  assert.deepEqual(
    rows.map((r) => enhancementCost(r, settings) === null),
    [true, true, true, true, false],
    'cubes cost no meso',
  );
});

const raw = {
  id: 'h',
  date_create: '2026-11-10T10:00:00+09:00',
  target_item: '모자',
  character_name: 'fixture',
};
test('results are read from the history and unclear ones only leave the comparison', () => {
  const base = {
    ...raw,
    before_starforce_count: 17,
    after_starforce_count: 18,
    item_upgrade_result: '성공',
    starforce_event_list: [
      { destroy_decrease_rate: '30%', recovery_cost_discount_rate: '20', starforce_event_range: '0~21' },
      { success_rate: '100', starforce_event_range: '5,10,15' },
    ],
  }; // prettier-ignore
  const row = normalizeEnhancement(base, 'starforce');
  assert.deepEqual(
    [row.result, row.destroyCut, row.restoreCut, row.sure],
    ['success', 0.3, 0.2, false],
  );
  const read = (more: object) => normalizeEnhancement({ ...base, ...more }, 'starforce');
  assert.equal(read({ item_upgrade_result: '파괴', after_starforce_count: 12 }).result, 'destroy');
  assert.equal(
    read({ item_upgrade_result: '실패(유지)', after_starforce_count: 17 }).result,
    'keep',
  );
  assert.equal(read({ before_starforce_count: 15, after_starforce_count: 16 }).sure, true);
  const unclear = read({ starforce_event_list: [{ plus_value: 1 }] });
  assert.equal(unclear.result, undefined);
  assert.equal(unclear.excluded, undefined, 'cost still counts');
  const potential = normalizeEnhancement(
    {
      ...raw,
      item_level: 200,
      potential_type: '잠재능력',
      item_equipment_part: '모자',
      before_potential_option: [{ value: 'STR +9%', grade: '유니크' }],
      after_potential_option: [
        { value: 'STR +12%', grade: '레전드리' },
        { value: 'STR +9%', grade: '유니크' },
        { value: 'STR +9%', grade: '유니크' },
      ],
    },
    'potential',
  );
  assert.deepEqual(
    [potential.gradeAfter, potential.part, potential.options?.length],
    [4, '모자', 3],
  );
});
