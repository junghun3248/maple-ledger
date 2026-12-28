import { SCHEDULER_HISTORY_DAYS } from '@/contracts/boss/nexon';
import type { BossDefinition, BossState, Character, Run } from '@/contracts/boss/state';
import { boardRuns, validState, weekKey } from './model';
import { schedulerSelection, type SchedulerRow } from './scheduler';

type Period = 'week' | 'month';
const BATCH = 8;
const WEEKLY_LIMIT = 12;

export interface PastResponse {
  ocid: string;
  error?: string;
  status?: number;
  bosses?: SchedulerRow[];
}
/** 한 주(또는 한 달)에서 캐릭터가 마지막으로 접속한 날의 스케줄러 상태 */
export interface PastSnapshot {
  ocid: string;
  date: string;
  periods: Period[];
  bosses: SchedulerRow[];
}
export interface RecoveryRow {
  key: string;
  kind: 'add' | 'clear';
  characterId: string;
  character: string;
  period: Period;
  cycle: string;
  run: Run;
}
export interface KeptRow {
  key: string;
  character: string;
  cycle: string;
  period: Period;
  name: string;
  difficulty: string;
  reason: string;
}

/** 어제부터 14일 전까지, 최근 날짜가 먼저 */
export function recoveryDays(today: string) {
  const base = Date.parse(today + 'T00:00:00Z');
  return Array.from({ length: SCHEDULER_HISTORY_DAYS }, (_, i) =>
    new Date(base - (i + 1) * 86400000).toISOString().slice(0, 10),
  );
}

const cycleKey = (date: string, period: Period) =>
  period === 'week' ? weekKey(date) : date.slice(0, 7);

/** 그 날짜로 확인할 수 있는, 이미 끝난 주·달. 진행 중인 주·달은 기존 동기화가 맡는다. */
export function closedPeriods(date: string, today: string): Period[] {
  return (['week', 'month'] as const).filter((p) => cycleKey(date, p) !== cycleKey(today, p));
}

/**
 * 끝난 주·달마다 캐릭터의 마지막 접속일 상태를 찾는다.
 * 접속하지 않은 날은 결과가 비어 있으므로 하루씩 거슬러 가고, 찾은 주·달은 더 조회하지 않는다.
 */
export async function collectPast(
  ocids: string[],
  today: string,
  request: (date: string, ocids: string[]) => Promise<PastResponse[]>,
  progress: (done: number, total: number) => void = () => {},
) {
  const snapshots: PastSnapshot[] = [];
  const failed = new Map<string, string>();
  const found = new Set<string>();
  const foundKey = (ocid: string, date: string, p: Period) => `${ocid}|${p}|${cycleKey(date, p)}`;
  const missing = (ocid: string, date: string) =>
    closedPeriods(date, today).filter((p) => !found.has(foundKey(ocid, date, p)));
  const days = recoveryDays(today).filter((day) => closedPeriods(day, today).length);
  for (const [index, date] of days.entries()) {
    progress(index, days.length);
    const waiting = ocids.filter((ocid) => !failed.has(ocid) && missing(ocid, date).length);
    for (let i = 0; i < waiting.length; i += BATCH) {
      const responses = await request(date, waiting.slice(i, i + BATCH));
      for (const response of responses) {
        if (response.error || !response.bosses) {
          failed.set(response.ocid, response.error || '조회하지 못했어요.');
          continue;
        }
        if (!response.bosses.length) continue;
        const periods = missing(response.ocid, date);
        for (const p of periods) found.add(foundKey(response.ocid, date, p));
        snapshots.push({ ocid: response.ocid, date, periods, bosses: response.bosses });
      }
      // 호출 한도에 걸리면 남은 날짜를 더 조회하지 않고, 찾은 것만 보여 준다.
      if (responses.some((r) => r.status === 429)) {
        for (const ocid of ocids)
          if (!failed.has(ocid) && days.slice(index).some((d) => missing(ocid, d).length))
            failed.set(ocid, '넥슨 API 호출 한도에 도달했어요.');
        return { snapshots, failed };
      }
    }
  }
  return { snapshots, failed };
}

/** 같은 보스의 예전 기록 중 날짜가 가장 가까운 것에서 파티 인원과 수수료를 가져온다. */
function nearestRun(character: Character, boss: BossDefinition, date: string) {
  const distance = (run: Run) => Math.abs(Date.parse(run.date) - Date.parse(date));
  return character.runs
    .filter((r) => r.name === boss.name && r.difficulty === boss.difficulty)
    .sort((a, b) => distance(a) - distance(b))[0];
}

/**
 * 넥슨에는 클리어로 남아 있지만 정산표에 빠진 보스를 찾는다.
 * 직접 바꾼 기록과 난이도가 다른 기록은 건드리지 않고 kept로만 알린다.
 */
export function recoveryRows(
  state: BossState,
  snapshots: PastSnapshot[],
  catalog: BossDefinition[],
  newId: () => string = () => crypto.randomUUID(),
) {
  const rows: RecoveryRow[] = [],
    kept: KeptRow[] = [];
  for (const character of state.characters) {
    for (const snapshot of snapshots.filter((s) => s.ocid === character.nexonId)) {
      const cleared = schedulerSelection(snapshot.bosses, catalog).selected.filter(
        (b) => b.complete,
      );
      for (const period of snapshot.periods) {
        const current = boardRuns(character, snapshot.date, period);
        const cycle = cycleKey(snapshot.date, period);
        let count = current.length;
        for (const boss of cleared.filter((b) => b.period === period)) {
          const base = {
            key: [character.id, period, cycle, boss.name].join('|'),
            character: character.name,
            period,
            cycle,
          };
          const keep = (reason: string) =>
            kept.push({ ...base, name: boss.name, difficulty: boss.difficulty, reason });
          const same = current.filter((r) => r.name === boss.name);
          const exact = same.find((r) => r.difficulty === boss.difficulty);
          if (exact) {
            if (exact.cleared) continue;
            if (exact.clearedBy === 'manual') keep('직접 미클리어로 바꾼 기록이에요');
            else
              rows.push({
                ...base,
                kind: 'clear',
                characterId: character.id,
                run: { ...exact, cleared: true, clearedBy: 'api' },
              });
            continue;
          }
          if (same.length) {
            keep(`정산표에는 ${same[0].difficulty}로 있어요`);
            continue;
          }
          if (period === 'week' && count >= WEEKLY_LIMIT) {
            keep('이미 그 주에 12마리가 있어요');
            continue;
          }
          count++;
          const prior = nearestRun(character, boss, snapshot.date);
          rows.push({
            ...base,
            kind: 'add',
            characterId: character.id,
            run: {
              id: newId(),
              name: boss.name,
              difficulty: boss.difficulty,
              period,
              date: snapshot.date,
              party: prior?.party ?? 1,
              crystal: String(boss.price),
              fee: prior?.fee ?? 500,
              soloRatio: prior?.soloRatio,
              ratioMinutes: prior?.ratioMinutes,
              cleared: true,
              clearedBy: 'api',
              drops: [],
            },
          });
        }
      }
    }
  }
  return { rows, kept };
}

/** 고른 항목을 최신 정산표와 다시 비교해 넣는다. 저장 한도를 넘으면 null을 돌려준다. */
export function applyRecovery(
  state: BossState,
  snapshots: PastSnapshot[],
  catalog: BossDefinition[],
  chosen: ReadonlySet<string>,
  newId?: () => string,
) {
  const next = structuredClone(state);
  const rows = recoveryRows(state, snapshots, catalog, newId).rows.filter((r) => chosen.has(r.key));
  for (const row of rows) {
    const character = next.characters.find((c) => c.id === row.characterId);
    if (!character) continue;
    if (row.kind === 'add') character.runs.push(row.run);
    else character.runs = character.runs.map((r) => (r.id === row.run.id ? row.run : r));
  }
  return validState(next) ? { state: next, applied: rows.length } : null;
}

/** 사이트의 분당 조회 제한(30번)에 걸리지 않게, 1분 안에 보낸 요청이 많으면 기다릴 시간을 준다. */
export function requestDelay(sent: number[], now: number, limit = 26, window = 61000) {
  const recent = sent.filter((time) => now - time < window);
  return recent.length < limit ? 0 : window - (now - recent[recent.length - limit]);
}
