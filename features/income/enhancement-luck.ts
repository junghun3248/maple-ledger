import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';
import {
  hitChance,
  poolsOf,
  remainingTries,
  statValue,
  type Mode,
  type Spec,
  type StatKey,
} from '@/features/potential/model';
import {
  afterDestroy,
  expectSteps,
  resetStar,
  stepRate,
  type StarforceEvent,
  type StarforceOptions,
} from '@/features/starforce/model';
import { enhancementCost, resetCost, type EnhancementSettings } from './enhancement-model';

/**
 * 강화 이력을 평균과 비교한다.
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
const groupKey = (row: EnhancementRow) =>
  JSON.stringify([row.character, row.item, Boolean(row.additional)]);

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

export type GradeLuck = Group & {
  mode: Mode;
  from: number;
  to: number;
  tries: number;
  spent: number;
  expected: number;
  gain: number;
};
const modeOf = (row: EnhancementRow): Mode => (row.additional ? 'additional' : 'potential');
const potentialRows = (rows: EnhancementRow[]) =>
  rows
    .filter((r) => r.kind === 'potential' && !r.excluded && r.gradeAfter && r.level && r.rolls)
    .sort(byTime);

/** 레전드리가 되기 전 재설정: 등급이 오르기까지의 평균 횟수와 비교한다. 쌓인 보장 횟수도 값으로 친다. */
export function gradeLuck(rows: EnhancementRow[]): GradeLuck[] {
  const groups = new Map<string, GradeLuck>();
  const stacks = new Map<string, number>();
  for (const row of potentialRows(rows)) {
    const grade = row.grade!;
    if (grade > 3) continue;
    const mode = modeOf(row);
    const rolls = row.rolls!;
    const up = row.gradeAfter! > grade;
    const cost = resetCost(mode, row.level!, grade);
    const id = groupKey(row);
    const old = groups.get(id);
    const group = old ?? {
      id,
      item: row.item,
      character: row.character,
      mode,
      from: grade,
      to: grade,
      tries: 0,
      spent: 0,
      expected: 0,
      gain: 0,
    };
    // 이력의 스택은 그 재설정까지 센 값이라, 이번에 돌린 만큼 빼면 시작할 때의 값이 된다.
    const known = old && group.to === grade ? stacks.get(id) : undefined;
    const stack = known ?? (up ? 0 : Math.max(0, (row.stack ?? 0) - rolls));
    const boost = row.miracle ? 2 : 1;
    const before = remainingTries(mode, grade, stack, boost);
    const left = up ? 0 : remainingTries(mode, grade, stack + rolls, boost);
    group.tries += rolls;
    group.spent += rolls * cost;
    group.expected += (before - left) * cost;
    group.gain = group.expected - group.spent;
    stacks.set(id, up ? 0 : stack + rolls);
    group.to = row.gradeAfter!;
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => b.spent - a.spent);
}

export const MAIN_STATS = ['STR', 'DEX', 'INT', 'LUK', 'HP'] as const;
export type MainStat = (typeof MAIN_STATS)[number];
export type OptionLuck = Group & {
  mode: Mode;
  tries: number;
  spent: number;
  /** 가장 나오기 어려웠던 결과와 그 이상이 나올 확률 */
  best: { name: string; chance: number } | null;
};

const partNames: Record<string, string> = {
  무기: 'weapon',
  보조무기: 'secondary',
  엠블렘: 'emblem',
  모자: 'hat',
  상의: 'top',
  하의: 'bottom',
  신발: 'shoes',
  장갑: 'gloves',
  망토: 'cape',
  벨트: 'belt',
  어깨장식: 'shoulder',
  얼굴장식: 'face',
  눈장식: 'eye',
  귀고리: 'earring',
  반지: 'ring',
  펜던트: 'pendant',
  기계심장: 'heart',
};
function specOf(row: EnhancementRow): Spec | null {
  const part = partNames[(row.part ?? '').replace(/\s/g, '')];
  if (!part) return null;
  const spec = { mode: modeOf(row), part, level: row.level! };
  try {
    poolsOf(spec.mode, spec.part, spec.level);
    return spec;
  } catch {
    return null;
  }
}

const wanted: { key: StatKey; show: (v: number) => string }[] = [
  { key: 'useful', show: (v) => `공·보공·방무 ${v}줄` },
  { key: 'critDamage', show: (v) => `크리티컬 데미지 ${v}%` },
  { key: 'cooldown', show: (v) => `쿨타임 감소 ${v}초` },
  { key: 'meso', show: (v) => `메소 획득량 ${v}%` },
  { key: 'drop', show: (v) => `아이템 드롭률 ${v}%` },
];

/** 레전드리에서 돌린 재설정. 무엇을 노렸는지 알 수 없어 이득·손해 대신 가장 좋은 결과의 확률을 보여 준다. */
export function optionLuck(rows: EnhancementRow[], stat: MainStat): OptionLuck[] {
  const groups = new Map<string, OptionLuck>();
  const chances = new Map<string, number>();
  const chanceOf = (spec: Spec, key: StatKey, value: number) => {
    const id = [spec.mode, spec.part, spec.level, key, value].join();
    if (!chances.has(id)) chances.set(id, hitChance(spec, { [key]: value }));
    return chances.get(id)!;
  };
  // 확률표는 네 스탯과 공격력·마력이 서로 같아 STR·공격력으로 바꿔 센다.
  const normalize = (text: string) => {
    let line = text.replace(/\s*:\s*/, ' ').trim();
    if (stat !== 'STR') line = line.replace(/^STR /, 'OTHER ').replace(`${stat} +`, 'STR +');
    if (stat === 'INT') line = line.replace(/^공격력 /, 'OTHER ').replace(/^마력 /, '공격력 ');
    return line;
  };
  const main = { key: 'main' as StatKey, show: (v: number) => `${stat} ${v}%` };
  const hp = { key: 'hp' as StatKey, show: (v: number) => `최대 HP ${v}%` };
  for (const row of potentialRows(rows)) {
    if (row.grade !== 4) continue;
    const id = groupKey(row);
    const mode = modeOf(row);
    const group = groups.get(id) ?? {
      id,
      item: row.item,
      character: row.character,
      mode,
      tries: 0,
      spent: 0,
      best: null,
    };
    group.tries += row.rolls!;
    group.spent += row.rolls! * resetCost(mode, row.level!, 4);
    const spec = specOf(row);
    const lines = row.options ?? [];
    if (spec && lines.length === row.rolls! * 3)
      for (let i = 0; i < lines.length; i += 3) {
        const set = lines.slice(i, i + 3);
        for (const { key, show } of [stat === 'HP' ? hp : main, ...wanted]) {
          const value = set.reduce(
            (sum, line) => sum + statValue(key === 'hp' ? line.trim() : normalize(line), key),
            0,
          );
          if (!value || (key === 'useful' && value < 2)) continue;
          const chance = chanceOf(spec, key, value);
          if (chance > 0 && (!group.best || chance < group.best.chance))
            group.best = { name: show(value), chance };
        }
      }
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => b.spent - a.spent);
}

export type ItemLuck = Group & {
  star: StarLuck | null;
  grades: GradeLuck[];
  options: OptionLuck[];
  spent: number;
  /** 레전드리 옵션만 돌린 장비는 비교할 평균이 없어 null */
  gain: number | null;
};
/** 스타포스·잠재 등급·레전드리 옵션 결과를 장비별로 묶는다. 많이 쓴 장비가 먼저 온다. */
export function itemLuck(
  stars: StarLuck[],
  grades: GradeLuck[],
  options: OptionLuck[],
): ItemLuck[] {
  const items = new Map<string, ItemLuck>();
  const itemOf = ({ item, character, spent }: Group & { spent: number }) => {
    const id = JSON.stringify([character, item]);
    const found = items.get(id) ?? {
      id,
      item,
      character,
      star: null,
      grades: [],
      options: [],
      spent: 0,
      gain: null,
    };
    found.spent += spent;
    items.set(id, found);
    return found;
  };
  for (const g of stars) {
    const found = itemOf(g);
    found.star = g;
    found.gain = (found.gain ?? 0) + g.gain;
  }
  for (const g of grades) {
    const found = itemOf(g);
    found.grades.push(g);
    found.gain = (found.gain ?? 0) + g.gain;
  }
  for (const g of options) itemOf(g).options.push(g);
  return [...items.values()].sort((a, b) => b.spent - a.spent);
}
