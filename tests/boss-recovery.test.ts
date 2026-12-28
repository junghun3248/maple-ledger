import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRecovery,
  closedPeriods,
  collectPast,
  recoveryDays,
  recoveryRows,
  requestDelay,
  type PastSnapshot,
} from '../features/boss/boss-recovery';
import { koreaDate } from '../lib/ledger/korea-date';
import { nexonAction } from '../server/ledger/nexon';
import type { BossDefinition, BossState, Run } from '../contracts/boss/state';

const OCID = 'a'.repeat(32);
const OTHER = 'b'.repeat(32);
const catalog: BossDefinition[] = [
  { id: 'boss-1', name: '스우', difficulty: '하드', period: 'week', price: 100000000 },
  { id: 'boss-2', name: '데미안', difficulty: '하드', period: 'week', price: 90000000 },
  { id: 'boss-3', name: '검은 마법사', difficulty: '하드', period: 'month', price: 500000000 },
];
const row = (name: string, patch = {}) => ({
  name,
  difficulty: 'hard',
  cycle: name === '검은 마법사' ? 'bossMonthly' : 'bossWeekly',
  registered: true,
  complete: true,
  ...patch,
});
const run = (patch: Partial<Run> = {}): Run => ({
  id: 'run-1',
  name: '스우',
  difficulty: '하드',
  period: 'week',
  date: '2026-12-18',
  party: 1,
  crystal: '100000000',
  fee: 500,
  cleared: false,
  drops: [],
  ...patch,
});
const book = (runs: Run[]): BossState => ({
  characters: [{ id: 'c1', name: '본캐', nexonId: OCID, runs }],
});
const shot = (patch: Partial<PastSnapshot> = {}): PastSnapshot => ({
  ocid: OCID,
  date: '2026-12-22',
  periods: ['week'],
  bosses: [row('스우'), row('데미안')],
  ...patch,
});
let seq = 0;
const id = () => 'new-' + ++seq;

test('only finished weeks and months inside the last 14 days are looked up', () => {
  const days = recoveryDays('2026-12-28');
  assert.equal(days.length, 14);
  assert.equal(days[0], '2026-12-27');
  assert.equal(days[13], '2026-12-14');
  assert.deepEqual(closedPeriods('2026-12-24', '2026-12-28'), []);
  assert.deepEqual(closedPeriods('2026-12-23', '2026-12-28'), ['week']);
  // 목요일이 되면 바로 지난주가 끝난다.
  assert.deepEqual(closedPeriods('2026-12-30', '2026-12-31'), ['week']);
  // 주는 진행 중이지만 달이 끝난 날, 둘 다 끝난 날
  assert.deepEqual(closedPeriods('2026-12-31', '2027-01-01'), ['month']);
  assert.deepEqual(closedPeriods('2026-12-30', '2027-01-01'), ['week', 'month']);
});

test('walks back to the last day each character logged in and stops there', async () => {
  const asked: string[] = [];
  const result = await collectPast([OCID, OTHER], '2026-12-28', async (date, ocids) => {
    asked.push(date + ':' + ocids.map((o) => o[0]).join(''));
    return ocids.map((ocid) => ({
      ocid,
      bosses:
        (ocid === OCID && ['2026-12-23', '2026-12-15'].includes(date)) ||
        (ocid === OTHER && date === '2026-12-21')
          ? [row('스우')]
          : [],
    }));
  });
  assert.deepEqual(asked, [
    '2026-12-23:ab',
    '2026-12-22:b',
    '2026-12-21:b',
    '2026-12-16:ab',
    '2026-12-15:ab',
    '2026-12-14:b',
  ]);
  assert.deepEqual(
    result.snapshots.map((s) => [s.ocid[0], s.date]),
    [
      ['a', '2026-12-23'],
      ['b', '2026-12-21'],
      ['a', '2026-12-15'],
    ],
  );
  assert.equal(result.failed.size, 0);
});

test('a day in a closed month but open week only counts for the month', async () => {
  const { snapshots } = await collectPast([OCID], '2027-01-01', async (_, ocids) =>
    ocids.map((ocid) => ({ ocid, bosses: [row('검은 마법사')] })),
  );
  assert.deepEqual(
    snapshots.map((s) => [s.date, s.periods]),
    [
      ['2026-12-31', ['month']],
      ['2026-12-30', ['week']],
      ['2026-12-23', ['week']],
    ],
  );
  const { rows } = recoveryRows(book([]), snapshots, catalog, id);
  assert.deepEqual(
    rows.map((r) => [r.run.name, r.run.date]),
    [['검은 마법사', '2026-12-31']],
  );
});

test('a failed character is reported once, and a rate limit stops the search', async () => {
  let calls = 0;
  const failed = await collectPast([OCID, OTHER], '2026-12-28', async (_, ocids) => {
    calls++;
    return ocids.map((ocid) =>
      ocid === OCID ? { ocid, error: '권한 없음', status: 400 } : { ocid, bosses: [row('스우')] },
    );
  });
  assert.deepEqual([...failed.failed], [[OCID, '권한 없음']]);
  assert.equal(calls, 2);
  assert.equal(failed.snapshots.length, 2);

  calls = 0;
  const limited = await collectPast([OCID, OTHER], '2026-12-28', async (_, ocids) => {
    calls++;
    return ocids.map((ocid) =>
      ocid === OCID ? { ocid, error: '한도', status: 429 } : { ocid, bosses: [row('스우')] },
    );
  });
  assert.equal(calls, 1);
  assert.deepEqual([...limited.failed.keys()], [OCID, OTHER]);
  assert.equal(limited.snapshots.length, 1);
});

test('adds missing clears with the nearest party and marks unfinished ones cleared', () => {
  const state = book([run(), run({ id: 'old', name: '데미안', date: '2026-12-04', party: 3 })]);
  const { rows, kept } = recoveryRows(state, [shot()], catalog, id);
  assert.deepEqual(
    rows.map((r) => [r.kind, r.run.name, r.run.party, r.run.date, r.run.cleared]),
    [
      ['clear', '스우', 1, '2026-12-18', true],
      ['add', '데미안', 3, '2026-12-22', true],
    ],
  );
  assert.equal(kept.length, 0);
});

test('manual, other-difficulty and not-cleared rows are never changed', () => {
  const manual = book([
    run({ clearedBy: 'manual' }),
    run({ id: 'run-2', name: '데미안', difficulty: '노멀' }),
  ]);
  const { rows, kept } = recoveryRows(manual, [shot()], catalog, id);
  assert.equal(rows.length, 0);
  assert.equal(kept.length, 2);
  const none = shot({
    bosses: [row('스우', { complete: false }), row('데미안', { registered: false })],
  });
  assert.equal(recoveryRows(book([]), [none], catalog, id).rows.length, 0);
});

test('a full week of twelve bosses gets no thirteenth', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => run({ id: 'r' + i, name: '보스' + i }));
  const { rows, kept } = recoveryRows(book(twelve), [shot()], catalog, id);
  assert.equal(rows.length, 0);
  assert.equal(kept.length, 2);
});

test('applies only chosen rows to the latest state, and never twice', () => {
  const before = book([]);
  const { rows } = recoveryRows(before, [shot()], catalog, id);
  const chosen = new Set([rows[0].key]);
  const first = applyRecovery(before, [shot()], catalog, chosen, id);
  assert.equal(first?.applied, 1);
  assert.deepEqual(
    first?.state.characters[0].runs.map((r) => r.name),
    ['스우'],
  );
  assert.equal(before.characters[0].runs.length, 0);
  assert.equal(applyRecovery(first!.state, [shot()], catalog, chosen, id)?.applied, 0);
  const full = book(
    Array.from({ length: 200 }, (_, i) => run({ id: 'r' + i, name: '옛보스', date: '2026-01-02' })),
  );
  assert.equal(applyRecovery(full, [shot()], catalog, chosen, id), null);
});

test('spaces requests so the site limit of 30 a minute is not reached', () => {
  const sent = Array.from({ length: 26 }, (_, i) => i * 1000);
  assert.equal(requestDelay(sent.slice(0, 25), 25000), 0);
  assert.equal(requestDelay(sent, 26000), 35000);
  assert.equal(requestDelay(sent, 61000), 0);
});

test('server accepts only past dates and drops answers for another date', async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  const yesterday = koreaDate(Date.now() - 86400000);
  let body: unknown;
  let status = 200;
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return Response.json(body, { status });
  };
  const ask = async (date: unknown) => {
    const response = await nexonAction({
      action: 'nexon-schedulers',
      apiKey: 'test_key_'.repeat(8),
      ocids: [OCID],
      date,
    });
    const data = (await response.json()) as {
      results: { bosses: { complete: boolean }[]; error?: string }[];
    };
    return { status: response.status, data };
  };
  const contents = [
    { content_name: '스우', difficulty: 'hard', cycle: 'bossWeekly', complete_flag: 'true' },
  ];
  try {
    const old = koreaDate(Date.now() - 15 * 86400000);
    for (const bad of [koreaDate(), old, '2026-02-30', '2026-1-1&ocid=x', 5, null])
      assert.equal((await ask(bad)).status, 400);
    assert.equal(urls.length, 0);
    body = { date: yesterday, boss_contents: contents };
    assert.equal((await ask(yesterday)).data.results[0].bosses[0].complete, true);
    assert.equal(urls.length, 1);
    assert.ok(urls[0].endsWith('&date=' + yesterday));
    for (const empty of [
      {},
      { date: null, boss_contents: null },
      { date: old, boss_contents: contents },
    ]) {
      body = empty;
      assert.deepEqual((await ask(yesterday)).data.results[0].bosses, []);
    }
    status = 400;
    body = { error: { name: 'OPENAPI00009' } };
    assert.deepEqual((await ask(yesterday)).data.results[0].bosses, []);
    body = { error: { name: 'OPENAPI00005' } };
    assert.ok((await ask(yesterday)).data.results[0].error);
  } finally {
    globalThis.fetch = original;
  }
});
