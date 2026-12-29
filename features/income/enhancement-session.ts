import type { EnhancementRow } from '@/contracts/ledger/enhancement-schema';

/** 방금 조회한 이력과 계산 조건 */
export type EnhancementSession = {
  rows: EnhancementRow[];
  equipped: Record<string, number>;
  typed: Record<string, number>;
  mvp: number;
  pc: boolean;
};

let recent: { book: string; session: EnhancementSession } | null = null;

/**
 * 조회한 이력을 이 탭의 메모리에만 둔다. 내 강화 기록에서 조회한 것을 수입·목표에서 다시 조회하지 않고
 * 반영하는 데 쓰며, 새로고침하면 사라진다. 다른 기록장의 것은 주지 않는다.
 */
export const recentEnhancements = (book: string) => (recent?.book === book ? recent.session : null);
export function keepEnhancements(book: string, session: EnhancementSession | null) {
  recent = session && { book, session };
}
