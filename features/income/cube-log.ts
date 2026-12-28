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
  total: number;
  cubes: CubeCount[];
  /** 마지막으로 돌린 뒤의 등급(윗잠, 에디) */
  grade?: number;
  additionalGrade?: number;
  ups: number;
  /** 최근 것부터 */
  uses: CubeUse[];
};

const cubeName = (row: EnhancementRow) =>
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
    .filter((r) => r.kind === 'cube' || (r.kind === 'potential' && r.rolls))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  for (const row of newestFirst) {
    const id = JSON.stringify([row.character, row.item]);
    const found = items.get(id) ?? {
      id,
      item: row.item,
      character: row.character,
      part: '',
      total: 0,
      cubes: [],
      ups: 0,
      uses: [],
    };
    const lines = row.options ?? [];
    const size = Math.ceil(lines.length / (row.rolls ?? 1)) || 1;
    const options: string[][] = [];
    for (let i = 0; i < lines.length; i += size) options.push(lines.slice(i, i + size));
    const up = Boolean(row.grade && row.gradeAfter && row.gradeAfter > row.grade);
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
