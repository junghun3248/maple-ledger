import { z } from 'zod';
import { hexaIconPattern } from '@/contracts/hexa/schema';
import { ledgerRecordSchema } from './schema';

// 넥슨 API 키는 브라우저에만 저장하고 요청마다 서버를 거쳐 넥슨으로 전달한다. 서버에는 남기지 않는다.
const apiKey = z.string().regex(/^[A-Za-z0-9_-]{32,256}$/);
export const ENHANCEMENT_FROM = '2026-10-22';
export function earliestReset(today: string) {
  const date = new Date(today);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() - 2);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}
const optionLines = z.array(z.string().max(80)).max(9).optional();
export const enhancementKinds = ['starforce', 'potential', 'cube'] as const;
export const enhancementQuerySchema = z.object({
  key: apiKey,
  date: ledgerRecordSchema.shape.date,
  kind: z.enum(enhancementKinds),
  cursor: z.string().max(2048).optional(),
});
export const enhancementRowSchema = z.object({
  id: z.string().min(1).max(180),
  kind: z.enum(enhancementKinds),
  item: z.string().max(160),
  character: z.string().max(40),
  at: z.string().datetime({ offset: true }),
  level: z.number().int().min(1).max(250).optional(),
  stars: z.number().int().min(0).max(29).optional(),
  safeguard: z.boolean().optional(),
  discount: z.number().min(0).max(1).optional(),
  grade: z.number().int().min(1).max(4).optional(),
  additional: z.boolean().optional(),
  rolls: z.number().int().min(1).max(3).optional(),
  excluded: z.string().max(150).optional(),
  /** 큐브 아이템 이력에서 쓴 큐브 이름 */
  cube: z.string().max(60).optional(),
  // 아래는 결과를 보여 줄 때만 쓴다.
  /** 스타포스 결과. 읽지 못하면 비운다. */
  result: z.enum(['success', 'keep', 'destroy']).optional(),
  /** 결과는 알지만 그때의 확률을 몰라 평균과 비교하지 않는 시도 */
  unclear: z.boolean().optional(),
  /** 이벤트 파괴 확률 감소율, 흔적 복구 할인율(0~1) */
  destroyCut: z.number().min(0).max(1).optional(),
  restoreCut: z.number().min(0).max(1).optional(),
  /** 이벤트로 성공 확률이 100%였던 시도 */
  sure: z.boolean().optional(),
  /** 재설정 뒤 등급 */
  gradeAfter: z.number().int().min(1).max(4).optional(),
  part: z.string().max(40).optional(),
  before: optionLines,
  options: optionLines,
  /** 천장·미라클 타임 또는 플래그 해석 불가 */
  boosted: z.boolean().optional(),
  starsAfter: z.number().int().min(0).max(30).optional(),
});
export type EnhancementRow = z.infer<typeof enhancementRowSchema>;
export const enhancementResponseSchema = z.object({
  rows: z.array(enhancementRowSchema).max(1000),
  cursor: z.string().max(2048),
});

// 이력에는 스타포스 장비의 레벨과 장비 그림이 없어, 현재 장착 장비에서 같은 이름으로 찾아 채운다.
export const enhancementLevelQuerySchema = z.object({
  key: apiKey,
  characters: z.array(z.string().min(1).max(40)).min(1).max(10),
});
export const enhancementLevelResponseSchema = z.object({
  levels: z.record(z.string().max(160), z.number().int().min(1).max(250)),
  icons: z.record(z.string().max(160), z.string().regex(hexaIconPattern)),
});
