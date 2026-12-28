import { enhancementCost } from './enhancement-model';
import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';

export type CubeUse = {
  id: string;
  at: string;
  /** 쓴 큐브 이름 또는 메소 재설정 */
  cube: string;
  count: number;
  /** 결과 등급(1 레어 ~ 4 레전드리). 읽지 못하면 비운다. */
  grade?: number;
  up: boolean;
  /** 결과 옵션. 한 번에 여러 번 돌렸으면 세 줄씩 나뉜다. */
  options: string[][];
};
export type CubeCount = { cube: string; count: number };
export type CubeItem = {
  id: string;
  item: string;
  character: string;
  part: string;
  level?: number;
  spent: number;
  total: number;
  cubes: CubeCount[];
  /** 마지막으로 돌린 뒤의 등급(윗잠, 에디) */
  grade?: number;
  additionalGrade?: number;
  ups: number;
  /** 최근 것부터 */
  uses: CubeUse[];
};

export const cubeName = (row: EnhancementRow) =>
  row.cube ?? (row.additional ? '에디셔널 메소 재설정' : '메소 재설정');

export function countCubes(uses: CubeCount[]): CubeCount[] {
  const counts = new Map<string, number>();
  for (const { cube, count } of uses) counts.set(cube, (counts.get(cube) ?? 0) + count);
  return [...counts]
    .map(([cube, count]) => ({ cube, count }))
    .sort((a, b) => b.count - a.count || a.cube.localeCompare(b.cube));
}

/** 큐브와 메소 재설정 이력을 장비별로 묶는다. 많이 돌린 장비가 먼저 온다. */
export function cubeItems(rows: EnhancementRow[]): CubeItem[] {
  const items = new Map<string, CubeItem>();
  const newestFirst = rows
    .filter((r) => r.kind !== 'starforce')
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  for (const row of newestFirst) {
    const id = JSON.stringify([row.character, row.item]);
    const found: CubeItem = items.get(id) ?? {
      id,
      item: row.item,
      character: row.character,
      part: '',
      spent: 0,
      total: 0,
      cubes: [],
      ups: 0,
      uses: [],
    };
    const lines = row.options ?? [];
    const size = Math.ceil(lines.length / (row.rolls ?? 1)) || 1;
    const options: string[][] = [];
    for (let i = 0; i < lines.length; i += size) options.push(lines.slice(i, i + size));
    const up = gradeUp(row);
    found.uses.push({
      id: row.kind + row.id,
      at: row.at,
      cube: cubeName(row),
      count: row.rolls ?? 1,
      grade: row.gradeAfter,
      up,
      options,
    });
    found.part ||= row.part ?? '';
    found.level ??= row.level;
    found.spent += resetSpend(row);
    found.total += row.rolls ?? 1;
    if (up) found.ups++;
    if (row.additional) found.additionalGrade ??= row.gradeAfter;
    else found.grade ??= row.gradeAfter;
    items.set(id, found);
  }
  return [...items.values()]
    .map((item) => ({ ...item, cubes: countCubes(item.uses) }))
    .sort((a, b) => b.total - a.total);
}

export const gradeUp = (r: EnhancementRow) => Boolean(r.grade && r.gradeAfter === r.grade + 1);
const resetSpend = (r: EnhancementRow) =>
  r.kind === 'potential'
    ? (enhancementCost(r, { levels: {}, pc: false, mvp: 0, huntIncluded: false }) ?? 0)
    : 0;
export type CubeFilter = {
  item: string;
  character: string;
  cube: string;
  hideSuspicious: boolean;
  upOnly: boolean;
};
export function filterCubes(rows: EnhancementRow[], f: CubeFilter) {
  return rows.filter(
    (r) =>
      r.kind !== 'starforce' &&
      (!f.item || f.item === r.item) &&
      (!f.character || f.character === r.character) &&
      (!f.cube || cubeName(r) === f.cube) &&
      (!f.hideSuspicious || !cubeName(r).includes('수상한')) &&
      (!f.upOnly || gradeUp(r)),
  );
}
function grades() {
  return [1, 2, 3, 4].map((grade) => ({ grade, normal: 0, additional: 0, tries: 0, ups: 0 }));
}
export function cubeSummary(rows: EnhancementRow[]) {
  const totals = grades();
  const details = new Map<string, ReturnType<typeof grades>>();
  let spent = 0;
  const uses: CubeCount[] = [];
  for (const row of rows) {
    if (row.kind === 'starforce') continue;
    const cube = cubeName(row),
      count = row.rolls ?? 1;
    spent += resetSpend(row);
    uses.push({ cube, count });
    const byCube = details.get(cube) ?? grades();
    details.set(cube, byCube);
    if (!row.grade) continue;
    for (const entry of [totals[row.grade - 1], byCube[row.grade - 1]]) {
      entry[row.additional ? 'additional' : 'normal'] += count;
      if (row.boosted || !row.gradeAfter || row.grade === 4) continue;
      entry.tries += count;
      if (gradeUp(row)) entry.ups++;
    }
  }
  return { spent, totals, details, counts: countCubes(uses) };
}
export function sortCubeItems(items: CubeItem[], order: string) {
  return [...items].sort((a, b) =>
    order === 'recent'
      ? Date.parse(b.uses[0].at) - Date.parse(a.uses[0].at)
      : order === 'spent'
        ? b.spent - a.spent
        : b.total - a.total,
  );
}
