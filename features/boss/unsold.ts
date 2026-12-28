import type { BossState, Drop, Run } from '@/contracts/boss/state';
import { settle } from './model';

/** 얻었지만 판매가를 적지 않은 물욕템 하나 */
export interface UnsoldDrop {
  /** 기록과 물욕템을 함께 가리키는 열쇠 */
  key: string;
  character: string;
  run: Run;
  drop: Drop;
}
export interface UnsoldGroup {
  name: string;
  icon: string;
  drops: UnsoldDrop[];
}
export const unsoldKey = (runId: string, dropId: string) => JSON.stringify([runId, dropId]);

/** 칠흑 상자에서 나온 반지도 같은 아이템으로 묶는다. */
const itemName = (name: string) => name.replace(/ · 칠흑 상자$/, '');

export const countUnsold = (state: BossState) =>
  state.characters.reduce(
    (sum, c) =>
      sum +
      c.runs.reduce((n, r) => n + r.drops.filter((d) => d.selected && d.price === '').length, 0),
    0,
  );

/** 모든 캐릭터·날짜의 판매가 없는 물욕템을 아이템별로 묶는다. 최근에 얻은 것부터 보여 준다. */
export function unsoldGroups(state: BossState): UnsoldGroup[] {
  const drops = state.characters
    .flatMap((c) =>
      c.runs.flatMap((run) =>
        run.drops
          .filter((d) => d.selected && d.price === '')
          .map((drop) => ({ key: unsoldKey(run.id, drop.id), character: c.name, run, drop })),
      ),
    )
    .sort((a, b) => b.run.date.localeCompare(a.run.date));
  const groups = new Map<string, UnsoldGroup>();
  for (const row of drops) {
    const name = itemName(row.drop.name);
    const group = groups.get(name) || { name, icon: row.drop.icon, drops: [] };
    group.drops.push(row);
    groups.set(name, group);
  }
  return [...groups.values()];
}

/** 이 가격에 팔았을 때 수수료를 빼고 파티로 나눈 내 몫 */
export const unsoldShare = ({ run, drop }: UnsoldDrop, price: string) =>
  settle({ ...run, drops: [{ ...drop, price }] }).loot;

/**
 * 적은 판매가를 최신 기록에 넣는다. 그사이 다른 곳에서 판매가를 적었거나 획득을 취소한 물욕템은
 * 건드리지 않는다.
 */
export function applyPrices(state: BossState, prices: Map<string, string>) {
  let applied = 0;
  const price = (run: Run, d: Drop) => {
    const next = prices.get(unsoldKey(run.id, d.id));
    if (!next || !d.selected || d.price !== '') return d;
    applied++;
    return { ...d, price: next };
  };
  const characters = state.characters.map((c) => ({
    ...c,
    runs: c.runs.map((run) => ({ ...run, drops: run.drops.map((d) => price(run, d)) })),
  }));
  return { state: { ...state, characters }, applied };
}
