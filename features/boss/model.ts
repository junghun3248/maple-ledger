import type { BossDefinition, Run, BossState, Character } from '@/contracts/boss/state';
import { bossStateSchema } from '@/contracts/boss/schema';
export { dateKey, money } from '@/lib/ledger/format';
export function weekKey(date: string) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 3) % 7));
  return d.toISOString().slice(0, 10);
}
export function settle(run: Run) {
  const party = BigInt(run.party),
    crystal = run.cleared ? BigInt(run.crystal || 0) / party : 0n;
  let loot = 0n,
    remainder = 0n,
    missing = 0;
  for (const item of run.drops.filter((d) => d.selected)) {
    if (!item.price) {
      missing++;
      continue;
    }
    const gross = BigInt(item.price) * BigInt(item.qty),
      net = (gross * (10000n - BigInt(run.fee))) / 10000n;
    loot += net / party;
    remainder += net % party;
  }
  return { crystal, loot, total: crystal + loot, remainder, missing };
}
export function summarizeRuns(runs: Run[]) {
  let crystal = 0n,
    loot = 0n,
    missing = 0;
  for (const run of runs) {
    const result = settle(run);
    crystal += result.crystal;
    loot += result.loot;
    missing += result.missing;
  }
  return { crystal, loot, total: crystal + loot, missing };
}

/**
 * 주간 보스 구성에서 고른 보스를 정산표 기록으로 만든다. 같은 보스가 있으면 그 기록을 이어 쓴다.
 * 난이도를 바꾸면 이전 난이도의 클리어 표시(직접 설정 포함)는 맞지 않으므로, 넥슨 연동 캐릭터는
 * 미클리어로 되돌려 다음 조회 결과를 따르게 한다. 새로 넣는 보스도 넥슨 연동 캐릭터는 미클리어로 시작한다
 * (아직 안 깬 보스가 클리어로 보이지 않게). 연동이 없으면 예전처럼 클리어로 시작한다.
 */
export function rosterRun(
  old: Run | undefined,
  boss: Pick<BossDefinition, 'name' | 'difficulty' | 'period' | 'price'>,
  date: string,
  party: number,
  linked: boolean,
): Run {
  const same = old?.difficulty === boss.difficulty;
  const base = old || { id: crypto.randomUUID(), date, fee: 500, cleared: !linked, drops: [] };
  const run: Run = {
    ...base,
    name: boss.name,
    difficulty: boss.difficulty,
    soloRatio: same ? old?.soloRatio : undefined,
    ratioMinutes: same ? old?.ratioMinutes : undefined,
    period: boss.period,
    party: old?.party || party,
    crystal: same && old ? old.crystal : String(boss.price),
  };
  if (old && !same && linked) {
    run.cleared = false;
    delete run.clearedBy;
  }
  // 사이트에서 고른 난이도는 넥슨 동기화가 스케줄러 난이도로 되돌리지 않게 표시한다.
  if (!same) run.difficultyBy = 'manual';
  return run;
}

/** 등록한 보스를 모두 깨서 결정석을 다 팔았을 때의 내 몫(클리어 여부와 관계없이) */
export const crystalIfAllCleared = (runs: Run[]) =>
  runs.reduce((n, r) => n + BigInt(r.crystal || 0) / BigInt(r.party), 0n);

export const validState = (s: unknown): s is BossState => bossStateSchema.safeParse(s).success;
export const sumRuns = (runs: Run[]) => runs.reduce((n, r) => n + settle(r).total, 0n);

export function boardRuns(character: Character, date: string, period: 'week' | 'month' = 'week') {
  return character.runs.filter(
    (r) =>
      r.period === period &&
      (period === 'month'
        ? r.date.slice(0, 7) === date.slice(0, 7)
        : weekKey(r.date) === weekKey(date)),
  );
}
export function visibleCharacters(characters: Character[], visible: string[] | null) {
  return characters.filter((c) => !visible || visible.includes(c.id));
}

export function estimateBossSeconds(
  run: Pick<Run, 'soloRatio' | 'ratioMinutes' | 'party'>,
): number | null {
  if (!run.soloRatio || run.soloRatio <= 0) return null;
  return Math.ceil(((run.ratioMinutes ?? 20) * 60 * 100) / (run.soloRatio * run.party));
}
export function durationText(seconds: number) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes >= 60) return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
  return rest ? `${minutes}분 ${rest}초` : `${minutes}분`;
}
export function lineupTime(runs: Run[]) {
  return runs.reduce(
    (sum, run) => {
      const seconds = estimateBossSeconds(run);
      return {
        seconds: sum.seconds + (seconds ?? 0),
        missing: sum.missing + (seconds === null ? 1 : 0),
      };
    },
    { seconds: 0, missing: 0 },
  );
}
