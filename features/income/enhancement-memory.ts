import { z } from 'zod';
import { MAIN_STATS } from './enhancement-luck';
import { MVP_DISCOUNTS } from './enhancement-model';

const MAX_LEVELS = 300;
const isLevel = (v: number) => Number.isInteger(v) && v >= 10 && v <= 250;
const memorySchema = z.object({
  mvp: z.number().refine((v) => MVP_DISCOUNTS.includes(v)),
  pc: z.boolean(),
  levels: z.record(z.string(), z.number().refine(isLevel)),
  // 평균과 비교할 때 쓴 주스탯과 같은 장비 가격. 예전 저장값에는 없다.
  stat: z.enum(MAIN_STATS).optional(),
  prices: z.record(z.string(), z.number().min(0)).optional(),
});
/** 강화 비용을 반영할 때 쓴 할인과 직접 입력한 장비 레벨 */
export type EnhancementMemory = z.infer<typeof memorySchema>;

const memoryKey = (book: string) => 'maple-enhance-settings-v1:' + encodeURIComponent(book);

/** 지난번 조건. 기록장마다 따로 두고 이 기기에만 저장한다. 없거나 깨졌으면 null. */
export function readEnhancementMemory(storage: Pick<Storage, 'getItem'>, book: string) {
  try {
    const raw = storage.getItem(memoryKey(book));
    return raw ? memorySchema.parse(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * 이번 조건을 기억한다. 장착 장비에서 자동으로 찾은 레벨(found)은 다음에도 자동으로 찾으므로 빼고,
 * 직접 입력한 레벨만 예전 값에 더한다. 너무 많아지면 오래된 것부터 지운다.
 */
export function writeEnhancementMemory(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  book: string,
  next: EnhancementMemory,
  found: Record<string, number>,
) {
  const typed = Object.entries(next.levels).filter(([item, v]) => !found[item] && isLevel(v));
  const names = new Set(typed.map(([item]) => item));
  const saved = readEnhancementMemory(storage, book);
  const old = Object.entries(saved?.levels || {}).filter(
    ([item]) => !names.has(item) && !found[item],
  );
  const levels = Object.fromEntries([...old, ...typed].slice(-MAX_LEVELS));
  const prices = Object.fromEntries(
    Object.entries({ ...saved?.prices, ...next.prices }).slice(-MAX_LEVELS),
  );
  const { mvp, pc, stat = saved?.stat } = next;
  try {
    storage.setItem(
      memoryKey(book),
      JSON.stringify({ mvp, pc, levels, stat, ...(Object.keys(prices).length && { prices }) }),
    );
  } catch {}
}
