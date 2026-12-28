import { resetCost } from '@/features/income/enhancement-model';
import data from './pools.json' with { type: 'json' };

/**
 * 잠재능력·에디셔널 메소 재설정 기대 비용.
 * - 옵션 확률(pools.json): 넥슨 공식 확률형 아이템 안내의 레전드리 표. 줄마다 레전드리/유니크 풀로 나눠 저장한다.
 * - 등급 상승 확률·보장 횟수: 같은 안내의 `잠재능력 재설정`, `에디셔널 잠재능력 재설정` 값.
 * - 1회 비용: 강화 비용 기록과 같은 resetCost.
 */
export type Mode = 'potential' | 'additional';
export type Pool = [text: string, weight: number][];
type Pools = { legend: Pool; unique: Pool };
const source = data as unknown as {
  parts: Record<Mode, Record<string, [number, number]>>;
  pools: Pools[];
};

export const GRADES = ['레어', '에픽', '유니크', '레전드리'];
const LEGENDARY = 4;

/** 옵션 표가 같은 부위는 하나로 묶었다. key는 pools.json의 부위 이름 */
export const PARTS = [
  { key: 'weapon', name: '무기' },
  { key: 'secondary', name: '보조무기' },
  { key: 'emblem', name: '엠블렘' },
  { key: 'hat', name: '모자' },
  { key: 'top', name: '상의' },
  { key: 'bottom', name: '하의' },
  { key: 'shoes', name: '신발' },
  { key: 'gloves', name: '장갑' },
  { key: 'cape', name: '망토·어깨·벨트' },
  { key: 'ring', name: '장신구' },
  { key: 'heart', name: '기계 심장' },
] as const;
export type PartKey = (typeof PARTS)[number]['key'];
/** 에디셔널은 공식 표를 확인한 부위만 계산한다. 장신구 중에서는 반지만 확인했다. */
export const partsOf = (mode: Mode): { key: PartKey; name: string }[] =>
  PARTS.filter((p) => p.key in source.parts[mode]).map((p) =>
    mode === 'additional' && p.key === 'ring' ? { ...p, name: '반지' } : p,
  );

/** 1회 비용이 달라지는 장비 레벨 구간의 대표 레벨 */
export const LEVELS = [
  { level: 150, name: '120~159' },
  { level: 160, name: '160~199' },
  { level: 200, name: '200~249' },
  { level: 250, name: '250' },
];

/** 등급 상승 [확률, 보장 횟수]: 레어→에픽, 에픽→유니크, 유니크→레전드리 */
export const GRADE_UP: Record<Mode, [number, number][]> = {
  potential: [
    [0.15, 10],
    [0.035, 42],
    [0.014, 107],
  ],
  additional: [
    [0.02381, 62],
    [0.009804, 152],
    [0.007, 214],
  ],
};
/** 레전드리 장비의 둘째·셋째 줄이 레전드리 옵션일 확률 */
const PRIME: Record<Mode, [number, number]> = {
  potential: [0.2, 0.05],
  additional: [0.004975, 0.004975],
};

export function poolsOf(mode: Mode, part: string, level: number): Pools {
  const index = source.parts[mode][part];
  if (!index) throw Error('부위를 확인해 주세요.');
  return source.pools[index[level > 200 ? 1 : 0]];
}

/** 목표로 고를 수 있는 값. 줄마다 더한 합계로 비교한다. */
export const STATS = [
  { key: 'main', name: '주스탯(올스탯 포함)', unit: '%' },
  { key: 'all', name: '올스탯', unit: '%' },
  { key: 'hp', name: '최대 HP', unit: '%' },
  { key: 'attack', name: '공격력(마력)', unit: '%' },
  { key: 'boss', name: '보스 데미지', unit: '%' },
  { key: 'ignore', name: '방어율 무시 줄 수', unit: '줄' },
  { key: 'useful', name: '공·보공·방무 줄 수', unit: '줄' },
  { key: 'critDamage', name: '크리티컬 데미지', unit: '%' },
  { key: 'cooldown', name: '쿨타임 감소', unit: '초' },
  { key: 'meso', name: '메소 획득량', unit: '%' },
  { key: 'drop', name: '아이템 드롭률', unit: '%' },
] as const;
export type StatKey = (typeof STATS)[number]['key'];
export type Target = Partial<Record<StatKey, number>>;

/** 주스탯은 STR, 공격력(마력)은 공격력으로 계산한다. 네 스탯과 공격력·마력은 확률이 서로 같다. */
export function statValue(text: string, key: StatKey) {
  const read = (pattern: RegExp) => Number(pattern.exec(text)?.[1] ?? 0);
  const all = /^올스탯 \+(\d+)%$/;
  const attack = /^공격력 \+(\d+)%$/;
  const boss = /^보스 몬스터 데미지 \+(\d+)%$/;
  const ignore = /^몬스터 방어율 무시 \+(\d+)%$/;
  switch (key) {
    case 'main':
      return read(/^STR \+(\d+)%$/) || read(all);
    case 'all':
      return read(all);
    case 'hp':
      return read(/^최대 HP \+(\d+)%$/);
    case 'attack':
      return read(attack);
    case 'boss':
      return read(boss);
    case 'ignore':
      return ignore.test(text) ? 1 : 0;
    case 'useful':
      return attack.test(text) || boss.test(text) || ignore.test(text) ? 1 : 0;
    case 'critDamage':
      return read(/^크리티컬 데미지 \+(\d+)%$/);
    case 'cooldown':
      return read(/^스킬 재사용 대기시간 -(\d+)초$/);
    case 'meso':
      return read(/^메소 획득량 \+(\d+)%$/);
    case 'drop':
      return read(/^아이템 드롭률 \+(\d+)%$/);
  }
}

/** 세 줄에 나올 수 있는 최대 개수가 정해진 옵션(공식 안내) */
const LIMITS: [RegExp, number][] = [
  [/^<쓸만한 .+>/, 1],
  [/^피격 후 무적시간/, 1],
  [/데미지의 \d+% 무시$/, 2],
  [/초간 무적$/, 2],
];
const limitOf = (text: string) => LIMITS.findIndex(([pattern]) => pattern.test(text));

type Outcome = { p: number; values: number[]; limit: number };
/** 목표에 같은 영향을 주는 옵션을 합친다. */
function group(pool: Pool, weight: number, keys: StatKey[], into: Map<string, Outcome>) {
  const total = pool.reduce((sum, [, w]) => sum + w, 0);
  for (const [text, w] of pool) {
    const values = keys.map((key) => statValue(text, key));
    const limit = limitOf(text);
    const id = values.join() + '|' + limit;
    const old = into.get(id);
    const p = (w / total) * weight;
    if (old) old.p += p;
    else into.set(id, { p, values, limit });
  }
}

export type Spec = { mode: Mode; part: string; level: number };
/** 세 줄의 조합마다 확률과 값의 합을 돌려준다. */
function walk(
  { mode, part, level }: Spec,
  keys: StatKey[],
  visit: (p: number, v: number[]) => void,
) {
  const pools = poolsOf(mode, part, level);
  const lines = [1, ...PRIME[mode]].map((prime) => {
    const outcomes = new Map<string, Outcome>();
    group(pools.legend, prime, keys, outcomes);
    if (prime < 1) group(pools.unique, 1 - prime, keys, outcomes);
    return [...outcomes.values()];
  });
  const next = (index: number, p: number, sums: number[], used: number[]) => {
    if (index === lines.length) return visit(p, sums);
    // 개수 제한을 채운 옵션을 빼고 나머지 확률을 다시 나눈다.
    const open = lines[index].filter((o) => o.limit < 0 || used[o.limit] < LIMITS[o.limit][1]);
    const total = open.reduce((sum, o) => sum + o.p, 0);
    for (const o of open)
      next(
        index + 1,
        (p * o.p) / total,
        sums.map((v, i) => v + o.values[i]),
        o.limit < 0 ? used : used.map((n, i) => (i === o.limit ? n + 1 : n)),
      );
  };
  next(
    0,
    1,
    keys.map(() => 0),
    LIMITS.map(() => 0),
  );
}

/** 재설정 한 번에 목표를 모두 만족할 확률(레전드리 등급) */
export function hitChance(spec: Spec, target: Target) {
  const wanted = STATS.filter((s) => (target[s.key] ?? 0) > 0);
  if (!wanted.length) return 1;
  const needs = wanted.map((s) => target[s.key]!);
  let chance = 0;
  walk(
    spec,
    wanted.map((s) => s.key),
    (p, sums) => {
      if (sums.every((v, i) => v >= needs[i])) chance += p;
    },
  );
  return chance;
}

/** 이 부위에서 목표로 고를 수 있는 값(작은 것부터). 나오지 않는 능력치는 뺀다. */
export function choices(spec: Spec) {
  return STATS.flatMap((stat) => {
    const values = new Set<number>();
    walk(spec, [stat.key], (_, [v]) => v > 0 && values.add(v));
    return values.size ? [{ ...stat, values: [...values].sort((a, b) => a - b) }] : [];
  });
}

/** 등급 상승까지 남은 평균 재설정 횟수. stack은 이미 쌓인 보장 횟수, boost는 미라클 타임의 확률 배수 */
export function remainingTries(mode: Mode, grade: number, stack: number, boost = 1) {
  const [p, limit] = GRADE_UP[mode][grade - 1];
  const chance = Math.min(1, p * boost);
  return (1 - (1 - chance) ** Math.max(1, limit - stack)) / chance;
}

export type Plan = Spec & { from: number; target: Target };
export type GradeStep = { from: number; tries: number; cost: number; meso: number };

/** 등급 상승: 보장 횟수째에는 반드시 오른다고 보고 평균 횟수를 구한다. */
export function gradeSteps({ mode, level, from }: Plan): GradeStep[] {
  return GRADE_UP[mode].slice(from - 1).map((_, i) => {
    const tries = remainingTries(mode, from + i, 0);
    const cost = resetCost(mode, level, from + i);
    return { from: from + i, tries, cost, meso: tries * cost };
  });
}

export function expectation(plan: Plan) {
  const steps = gradeSteps(plan);
  const chance = hitChance(plan, plan.target);
  const cost = resetCost(plan.mode, plan.level, LEGENDARY);
  const wantsOption = Object.values(plan.target).some((v) => v > 0);
  // 레전드리로 오르는 순간의 옵션도 한 번의 기회다. 이미 레전드리면 첫 재설정부터 센다.
  const tries = !wantsOption || !chance ? 0 : 1 / chance - (steps.length ? 1 : 0);
  const option = { tries, cost, meso: tries * cost };
  return {
    chance,
    steps,
    option,
    tries: steps.reduce((sum, s) => sum + s.tries, 0) + tries,
    meso: steps.reduce((sum, s) => sum + s.meso, 0) + option.meso,
  };
}

/** 성공 확률 p인 시도가 처음 성공할 때까지의 횟수를 난수 하나로 뽑는다. */
const sample = (p: number, random: () => number) =>
  p >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - random()) / Math.log(1 - p)));

/** 여러 번 뽑아 절반이 끝나는 비용과 운 나쁜 10%의 비용을 구한다. */
export function luck(plan: Plan, runs = 20000, random = Math.random) {
  const { steps, option, chance } = expectation(plan);
  const totals = Array.from({ length: runs }, () => {
    let total = 0;
    for (const step of steps) {
      const [p, limit] = GRADE_UP[plan.mode][step.from - 1];
      total += Math.min(limit, sample(p, random)) * step.cost;
    }
    if (option.tries > 0) total += (sample(chance, random) - (steps.length ? 1 : 0)) * option.cost;
    return total;
  }).sort((a, b) => a - b);
  return { median: totals[Math.floor(runs * 0.5)], unlucky: totals[Math.floor(runs * 0.9)] };
}
