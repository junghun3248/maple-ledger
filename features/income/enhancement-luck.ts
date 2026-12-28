import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import {
  afterDestroy,
  expectSteps,
  resetStar,
  stepRate,
  type StarforceEvent,
  type StarforceOptions,
} from '@/features/starforce/model';
import { enhancementCost, type EnhancementSettings } from './enhancement-model';

/**
 * 스타포스 이력을 평균과 비교한다.
 * 시도마다 그때의 확률과 비용으로 "얻은 값 − 쓴 값"을 구해 더하므로, 운이 평균이면 합이 0에 가깝다.
 */
export type LuckSettings = EnhancementSettings & {
  /** 파괴되면 다시 시작하는 별(starforce 모델의 restoreTo) */
  restoreTo: number;
  /** 장비 이름별 같은 장비(노작) 1개 가격 */
  prices: Record<string, number>;
};
type Group = { id: string; item: string; character: string };
/** 별 하나에서 한 시도들. chance는 시도마다의 성공 확률을 더한 값이라 tries로 나누면 평균 확률이다. */
export type StarStep = {
  star: number;
  tries: number;
  success: number;
  destroys: number;
  chance: number;
  spent: number;
};
export type StarLuck = Group & {
  from: number;
  to: number;
  tries: number;
  destroys: number;
  /** 강화비 + 파괴 복구비 */
  spent: number;
  /** 오른 별만큼 평균적으로 드는 메소 */
  expected: number;
  gain: number;
  steps: StarStep[];
};

const byTime = (a: EnhancementRow, b: EnhancementRow) => Date.parse(a.at) - Date.parse(b.at);
const groupKey = (row: EnhancementRow) => JSON.stringify([row.character, row.item]);

function eventOf(row: EnhancementRow): StarforceEvent {
  if (row.discount && row.destroyCut) return 'shining';
  if (row.destroyCut) return 'destroy';
  return row.discount ? 'discount' : 'none';
}

/** 이력에서 파괴 뒤 다시 시작한 별을 찾는다. 복구한 적이 없으면 12성 */
export function guessRestore(rows: EnhancementRow[]) {
  const last = new Map<string, EnhancementRow>();
  let restore = 12;
  for (const row of rows.filter((r) => r.kind === 'starforce').sort(byTime)) {
    const before = last.get(groupKey(row));
    if (before?.result === 'destroy' && row.stars !== undefined && row.stars <= before.stars!)
      restore = Math.max(restore, row.stars);
    last.set(groupKey(row), row);
  }
  return restore < 15 ? 12 : Math.min(22, restore);
}

export function starforceLuck(rows: EnhancementRow[], settings: LuckSettings): StarLuck[] {
  const groups = new Map<string, StarLuck>();
  const climbs = new Map<string, number[]>();
  /** 0성부터 각 별까지의 평균 메소 */
  const climbTo = (o: StarforceOptions) => {
    const id = [o.level, o.event, o.itemPrice].join();
    let sums = climbs.get(id);
    if (!sums) {
      sums = [0];
      for (const step of expectSteps(o)) sums.push(sums.at(-1)! + step.meso);
      climbs.set(id, sums);
    }
    return sums;
  };
  for (const row of rows.filter((r) => r.kind === 'starforce' && r.result).sort(byTime)) {
    const cost = enhancementCost(row, settings);
    const star = row.stars;
    if (cost === null || star === undefined) continue;
    const options: StarforceOptions = {
      level: settings.levels[row.item],
      from: 0,
      to: 1,
      event: eventOf(row),
      mvp: settings.mvp,
      pc: settings.pc,
      safeguardStars: [],
      restoreTo: settings.restoreTo,
      optimize: false,
      itemPrice: settings.prices[row.item] ?? 0,
    };
    const choice = { safeguard: Boolean(row.safeguard), reset: resetStar(star, options.restoreTo) };
    const base = stepRate(star, { ...options, event: 'none' }, choice);
    const success = row.sure ? 1 : base.success;
    const destroy = row.sure ? 0 : base.destroy * (1 - (row.destroyCut ?? 0));
    // 파괴되면 드는 복구비와, 다시 올라와야 하는 별의 평균 메소
    const after = afterDestroy(star, { ...options, event: 'none' }, choice);
    const restore = after.meso * (1 - (row.restoreCut ?? 0)) + after.items * options.itemPrice;
    const sums = destroy > 0 || row.result === 'destroy' ? climbTo(options) : null;
    const back = sums ? sums[star] - sums[after.reset] : 0;

    const id = groupKey(row);
    const group = groups.get(id) ?? {
      id,
      item: row.item,
      character: row.character,
      from: star,
      to: star,
      tries: 0,
      destroys: 0,
      spent: 0,
      expected: 0,
      gain: 0,
      steps: [],
    };
    let step = group.steps.find((s) => s.star === star);
    if (!step) {
      step = { star, tries: 0, success: 0, destroys: 0, chance: 0, spent: 0 };
      group.steps.push(step);
      group.steps.sort((a, b) => a.star - b.star);
    }
    step.tries++;
    step.chance += success;
    step.spent += cost;
    if (row.result === 'success') step.success++;
    if (row.result === 'destroy') {
      step.destroys++;
      step.spent += restore;
    }
    group.tries++;
    group.spent += cost;
    group.to = star;
    if (row.result === 'success') {
      group.expected += (cost + destroy * (restore + back)) / success;
      group.to = star + 1;
    } else if (row.result === 'destroy') {
      group.destroys++;
      group.spent += restore;
      group.expected -= back;
      group.to = after.reset;
    }
    group.gain = group.expected - group.spent;
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => b.spent - a.spent);
}
