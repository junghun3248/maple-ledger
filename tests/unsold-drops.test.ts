import assert from 'node:assert/strict';
import test from 'node:test';
import type { BossState, Drop, Run } from '@/contracts/boss/state';
import { summarizeRuns } from '../features/boss/model';
import {
  applyPrices,
  countUnsold,
  unsoldGroups,
  unsoldKey,
  unsoldShare,
} from '../features/boss/unsold';

const drop = (id: string, name: string, price = '', selected = true): Drop => ({
  id,
  name,
  icon: '',
  selected,
  qty: 1,
  price,
});
const run = (id: string, date: string, drops: Drop[], party = 1): Run => ({
  id,
  name: '세렌',
  difficulty: '하드',
  period: 'week',
  date,
  party,
  crystal: '0',
  fee: 500,
  cleared: true,
  drops,
});
const state = (): BossState => ({
  characters: [
    {
      id: 'a',
      name: '가',
      runs: [
        run('r1', '2026-12-10', [drop('item-1', '반지'), drop('x', '안 먹음', '', false)]),
        run(
          'r2',
          '2026-12-24',
          [drop('box-item-1', '반지 · 칠흑 상자'), drop('p', '팔림', '5')],
          2,
        ),
      ],
    },
    { id: 'b', name: '나', runs: [run('r3', '2026-12-17', [drop('item-2', '벨트')])] },
  ],
});

test('판매가 없는 물욕템을 날짜와 캐릭터에 관계없이 아이템별로 모은다', () => {
  assert.equal(countUnsold(state()), 3);
  assert.deepEqual(
    unsoldGroups(state()).map((g) => [g.name, g.drops.map((d) => d.run.id)]),
    [
      ['반지', ['r2', 'r1']],
      ['벨트', ['r3']],
    ],
  );
});
test('판매가를 넣으면 수수료와 파티 인원을 뺀 몫이 합계에 더해진다', () => {
  const [ring] = unsoldGroups(state());
  assert.equal(unsoldShare(ring.drops[0], '1000000'), 475000n);
  const prices = new Map([
    [unsoldKey('r2', 'box-item-1'), '1000000'],
    [unsoldKey('r3', 'item-2'), '0'],
  ]);
  const { state: next, applied } = applyPrices(state(), prices);
  assert.equal(applied, 2);
  assert.equal(countUnsold(next), 1);
  assert.equal(summarizeRuns(next.characters.flatMap((c) => c.runs)).loot, 475002n);
});
test('이미 판매가가 있거나 획득을 취소한 물욕템은 바꾸지 않는다', () => {
  const prices = new Map([
    [unsoldKey('r2', 'p'), '9'],
    [unsoldKey('r1', 'x'), '9'],
    [unsoldKey('없음', 'x'), '9'],
  ]);
  const result = applyPrices(state(), prices);
  assert.equal(result.applied, 0);
  assert.deepEqual(result.state, state());
});
