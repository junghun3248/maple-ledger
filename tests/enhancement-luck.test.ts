// 강화 이력을 평균과 비교하는 계산 테스트. 실제 API 응답은 쓰지 않고 합성 이력만 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import { normalizeEnhancement } from '@/server/ledger/enhancement-history';
import {
  gradeLuck,
  guessRestore,
  itemLuck,
  optionLuck,
  starforceLuck,
  type LuckSettings,
} from '@/features/income/enhancement-luck';
import { GRADE_UP, hitChance } from '@/features/potential/model';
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

const reset = (i: number, grade: number, gradeAfter: number, more = {}) =>
  ({
    id: 'p' + i,
    kind: 'potential',
    item: '모자',
    character: 'fixture',
    at: at(i),
    level: 200,
    grade,
    gradeAfter,
    additional: false,
    rolls: 1,
    stack: 1,
    miracle: false,
    part: '모자',
    options: [],
    ...more,
  }) as EnhancementRow;

test('grade ups count the guarantee stack and average out to zero', () => {
  // 보장 직전에서 시작해 한 번에 오르면 이득이 없다.
  const [sure] = gradeLuck([reset(0, 3, 3, { stack: 106 }), reset(1, 3, 4)]);
  assert.equal(sure.tries, 2);
  assert.ok(Math.abs(sure.gain) < sure.spent * 0.02);
  const [first] = gradeLuck([reset(0, 3, 4)]);
  assert.ok(first.gain > first.spent * 50, 'one roll to legendary is a big gain');
  const random = seededRandom(5);
  const [p, limit] = GRADE_UP.potential[2];
  let gain = 0;
  let spent = 0;
  for (let run = 0; run < 1500; run++) {
    const rows: EnhancementRow[] = [];
    for (let n = 1; ; n++) {
      const up = n >= limit || random() < p;
      rows.push(reset(n, 3, up ? 4 : 3, { stack: n }));
      if (up) break;
    }
    const [g] = gradeLuck(rows);
    gain += g.gain;
    spent += g.spent;
  }
  assert.ok(Math.abs(gain / spent) < 0.06, String(gain / spent));
});

test('legendary rolls show the rarest result for the chosen stat', () => {
  const rows = [
    reset(0, 4, 4, { options: ['LUK +12%', 'LUK +9%', '올스탯 +6%'] }),
    reset(1, 4, 4, { options: ['STR +12%', 'STR +12%', 'STR +12%'] }),
  ];
  const [luk] = optionLuck(rows, 'LUK');
  assert.equal(luk.tries, 2);
  assert.equal(luk.best?.name, 'LUK 27%');
  assert.equal(
    luk.best?.chance,
    hitChance({ mode: 'potential', part: 'hat', level: 200 }, { main: 27 }),
  );
  assert.equal(optionLuck(rows, 'STR')[0].best?.name, 'STR 36%');
  assert.equal(optionLuck([{ ...rows[0], part: '모르는 부위' }], 'LUK')[0].best, null);
});

test('results are grouped by item with the success rate of each star', () => {
  const rows = [
    star(0, 17, 'keep'),
    star(1, 17, 'success'),
    star(2, 18, 'destroy'),
    star(3, 12, 'success', { item: '장갑' }),
    reset(4, 3, 4),
    reset(5, 4, 4),
    reset(6, 4, 4, { item: '반지' }),
  ];
  const s = { ...settings, levels: { 모자: 200, 장갑: 200 } };
  const stars = starforceLuck(rows, s);
  const grades = gradeLuck(rows);
  const items = itemLuck(stars, grades, optionLuck(rows, 'STR'));
  assert.deepEqual(items.map((i) => i.item).sort(), ['모자', '반지', '장갑'].sort());
  const hat = items.find((i) => i.item === '모자')!;
  assert.deepEqual(
    hat.star!.steps.map((x) => [x.star, x.tries, x.success, x.destroys]),
    [
      [17, 2, 1, 0],
      [18, 1, 0, 1],
    ],
  );
  const chance = stepRate(17, { ...options, event: 'none' }).success;
  assert.ok(Math.abs(hat.star!.steps[0].chance / 2 - chance) < 1e-12);
  const stepSum = hat.star!.steps.reduce((sum, x) => sum + x.spent, 0);
  assert.ok(Math.abs(stepSum - hat.star!.spent) < 1);
  assert.equal(hat.gain, hat.star!.gain + hat.grades[0].gain);
  assert.equal(hat.options.length, 1);
  assert.equal(items.find((i) => i.item === '반지')!.gain, null, 'only legendary option rolls');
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
      upgrade_guarantee_count: 5,
      miracle_time_flag: '미라클 타임 미적용',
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
    [potential.gradeAfter, potential.stack, potential.miracle, potential.options?.length],
    [4, 5, false, 3],
  );
});
