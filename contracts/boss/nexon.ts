import { z } from 'zod';
import { characterImageSchema } from './schema';
export const nexonCharacterSchema = z.object({
  ocid: z.string(),
  name: z.string(),
  world: z.string(),
  job: z.string(),
  level: z.number(),
  image: characterImageSchema.optional(),
  combatPower: z.number().optional(),
});
export type NexonCharacter = z.infer<typeof nexonCharacterSchema>;
/** 지난 스케줄러 상태를 조회할 날짜(KST). 넥슨은 요청일 기준 14일 전까지만 돌려준다. */
export const SCHEDULER_HISTORY_DAYS = 14;
export const schedulerDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
export const schedulerSchema = z.object({
  ocid: z.string(),
  date: z.string().nullable().optional(),
  error: z.string().optional(),
  image: characterImageSchema.optional(),
  bosses: z
    .array(
      z.object({
        name: z.string(),
        difficulty: z.string(),
        cycle: z.string(),
        registered: z.boolean(),
        complete: z.boolean().optional(),
        order: z.number().optional(),
      }),
    )
    .optional(),
});
