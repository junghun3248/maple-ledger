import { z } from 'zod';
import type { NexonCharacter } from '@/contracts/boss/nexon';
import { ledgerRequest, errorMessage } from '@/lib/ledger/api';
const powersSchema = z.object({
  results: z.array(
    z.object({
      ocid: z.string(),
      combatPower: z.number().optional(),
      error: z.string().optional(),
    }),
  ),
});
/** 마지막으로 고른 월드들. 예전에는 월드 하나를 문자열로 저장했으므로 그것도 읽는다. */
export const WORLD_STORAGE = 'maple-boss-nexon-world';
export function savedWorlds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((w): w is string => typeof w === 'string');
  } catch {}
  return [raw];
}
// Filter before batching: worlds that are not chosen must never incur character/stat requests.
// 챌린저스 서버 기간처럼 여러 월드를 한 번에 고를 수 있도록 월드 목록도 받는다.
export async function loadWorldCharacters(
  roster: NexonCharacter[],
  world: string | string[],
  apiKey: string,
  control: { active: () => boolean; progress: (done: number, total: number) => void },
  request: typeof ledgerRequest = ledgerRequest,
) {
  const seen = new Set<string>();
  const chosen = new Set((Array.isArray(world) ? world : [world]).filter(Boolean));
  const all = roster.filter((c) => {
    if (!chosen.has(c.world) || seen.has(c.ocid)) return false;
    seen.add(c.ocid);
    return true;
  });
  const qualified: NexonCharacter[] = [];
  let failed = 0;
  const errors = new Set<string>();
  for (let i = 0; i < all.length; i += 8) {
    if (!control.active()) break;
    control.progress(i, all.length);
    const group = all.slice(i, i + 8);
    try {
      const response = powersSchema.parse(
        await request('nexon-powers', { apiKey, ocids: group.map((c) => c.ocid) }),
      );
      if (!control.active()) break;
      for (const c of group) {
        const result = response.results.find((r) => r.ocid === c.ocid);
        if (!result || result.error || result.combatPower === undefined) {
          failed++;
          errors.add(result?.error || '전투력 정보를 받지 못했어요.');
          continue;
        }
        if (result.combatPower > 10000000)
          qualified.push({ ...c, combatPower: result.combatPower });
      }
    } catch (error) {
      errors.add(errorMessage(error));
      failed += group.length;
    }
  }
  return { qualified, failed, errors: [...errors] };
}
