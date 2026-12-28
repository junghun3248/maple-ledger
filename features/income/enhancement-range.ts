import {
  earliestReset,
  ENHANCEMENT_FROM,
  enhancementKinds,
} from '@/contracts/ledger/enhancement-schema';
const MAX_DAYS = 92;
export function shiftDay(date: string, days: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length <= MAX_DAYS; d = shiftDay(d, 1)) out.push(d);
  return out;
}

export function historyRange(from: string, to: string, today: string) {
  const valid = [from, to].every(
    (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && shiftDay(d, 0) === d,
  );
  const days = valid ? daysBetween(from, to) : [];
  const error =
    !valid || from > to || to > today || from < earliestReset(today)
      ? '최근 2년 안에서 날짜 범위를 확인해 주세요.'
      : days.length > MAX_DAYS
        ? '한 번에 92일까지 불러올 수 있어요.'
        : '';
  const requests = error
    ? []
    : days.flatMap((date) =>
        enhancementKinds
          .filter((kind) => kind !== 'starforce' || date >= ENHANCEMENT_FROM)
          .map((kind) => ({ date, kind })),
      );
  return { error, requests, days: days.length };
}
