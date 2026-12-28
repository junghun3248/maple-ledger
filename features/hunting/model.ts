import type { LedgerRecord } from '@/contracts/ledger/request';
export { dateKey, money } from '@/lib/ledger/format';
import { money } from '@/lib/ledger/format';
export const delta = (r: LedgerRecord, k: 'm' | 'f') =>
  BigInt(r[k === 'm' ? 'am' : 'af']) - BigInt(r[k === 'm' ? 'bm' : 'bf']);
export const total = (rows: LedgerRecord[], k: 'm' | 'f') =>
  rows.reduce((n, r) => n + delta(r, k), 0n);
export const signed = (n: bigint) => (n > 0n ? '+' : '') + money(n);
/** 이어서 사냥할 때 쓸 직전 기록. 날짜가 가장 늦은 기록이고, 같은 날이면 나중에 저장한 기록이다. */
export function latestRecord(records: LedgerRecord[]) {
  return records.reduce<LedgerRecord | null>(
    (last, r) => (last && last.date > r.date ? last : r),
    null,
  );
}
type EntryValues = Pick<LedgerRecord, 'bm' | 'am' | 'bf' | 'af'>;
/** 한 번의 사냥으로 보기 어려운 증가량. 자릿수를 잘못 읽은 경우를 잡기 위한 값이다. */
const HUGE_MESO = 5000000000n;
const HUGE_FRAGMENTS = 1000n;
/** 저장 전에 사용자가 한 번 더 확인해야 하는 이유. 비어 있으면 버튼 한 번으로 저장한다. */
export function reviewReasons(values: EntryValues, uncertain: boolean) {
  const reasons = uncertain ? ['사진에서 읽은 숫자가 확실하지 않아요.'] : [];
  const change = (before: string, after: string) => {
    const [b, a] = [before, after].map((v) => v.replace(/,/g, ''));
    return /^\d{1,16}$/.test(b) && /^\d{1,16}$/.test(a) ? BigInt(a) - BigInt(b) : 0n;
  };
  const meso = change(values.bm, values.am),
    fragments = change(values.bf, values.af);
  if (meso < 0n) reasons.push('메소가 사냥 전보다 줄었어요.');
  if (meso >= HUGE_MESO) reasons.push('메소가 50억 넘게 늘었어요.');
  if (fragments < 0n) reasons.push('조각이 사냥 전보다 줄었어요.');
  if (fragments >= HUGE_FRAGMENTS) reasons.push('조각이 1,000개 넘게 늘었어요.');
  return reasons;
}
export function compact(n: bigint) {
  const a = n < 0n ? -n : n;
  return (
    (n < 0n ? '-' : n > 0n ? '+' : '') +
    (a >= 100000000n
      ? `${Number(a / 1000000n) / 100}억`
      : a >= 10000n
        ? `${a / 10000n}만`
        : String(a))
  );
}
