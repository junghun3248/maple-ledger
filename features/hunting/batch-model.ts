import type { LedgerRecord } from '@/contracts/ledger/request';
import { dateKey, reviewReasons } from './model';

/** 여러 장 등록에서 읽은 사진 한 장. 숫자는 쉼표 없는 문자열이고, 못 읽으면 빈 문자열이다. */
export interface BatchPhoto {
  id: string;
  time: number;
  meso: string;
  fragment: string;
  uncertain: boolean;
  excluded: boolean;
}
/** 한 번에 다룰 수 있는 사진 수 */
export const MAX_PHOTOS = 40;
/** pairs: 사냥마다 전·후 두 장. chain: 쉬지 않고 이어서 사냥해 앞 사냥의 후 사진이 다음 사냥의 전 사진이 된다. */
export type PairMode = 'pairs' | 'chain';
export type PhotoPair = { before: BatchPhoto; after: BatchPhoto };

/**
 * 사진을 찍은 시각. 파일 이름에 날짜와 시각이 있으면 그 값을, 없으면 파일 수정 시각을 쓴다.
 * 메신저로 옮긴 사진처럼 수정 시각이 촬영 시각과 다를 수 있어 이름을 먼저 본다.
 */
export function photoTime(name: string, modified: number) {
  const m =
    name.match(
      /(?<!\d)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[ _T-]+(\d{2})[-_.:]?(\d{2})[-_.:]?(\d{2})(?!\d)/,
    ) ?? name.match(/(?<!\d)(\d{2})(\d{2})(\d{2})[ _-](\d{2})(\d{2})(\d{2})(?!\d)/);
  if (!m) return modified;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  const time = new Date(year < 100 ? 2000 + year : year, month - 1, day, hour, minute, second);
  const valid =
    time.getMonth() === month - 1 &&
    time.getDate() === day &&
    time.getHours() === hour &&
    time.getMinutes() === minute &&
    time.getSeconds() === second;
  return valid ? time.getTime() : modified;
}

/** 목록 순서대로 짝을 짓는다. 짝이 없는 마지막 사진은 single로 돌려준다. */
export function pairPhotos(photos: BatchPhoto[], mode: PairMode) {
  const used = photos.filter((p) => !p.excluded);
  const pairs: PhotoPair[] = [];
  const step = mode === 'pairs' ? 2 : 1;
  for (let i = 0; i + 1 < used.length; i += step)
    pairs.push({ before: used[i], after: used[i + 1] });
  const paired = mode === 'pairs' ? used.length % 2 === 0 : used.length !== 1;
  return { pairs, single: paired ? null : used[used.length - 1] };
}

/**
 * 저장한 뒤 더 볼 필요 없는 사진. 뺀 사진과, 들어간 짝이 모두 저장된 사진이다.
 * 이어서 사냥할 때 마지막 사진은 다음 사냥의 전 사진이 되므로 남긴다.
 */
export function settledPhotos<T extends BatchPhoto>(
  photos: T[],
  mode: PairMode,
  saved: PhotoPair[],
) {
  const { pairs, single } = pairPhotos(photos, mode);
  const isSaved = ({ before, after }: PhotoPair) =>
    saved.some((s) => s.before.id === before.id && s.after.id === after.id);
  const keep = new Set<string>();
  if (single) keep.add(single.id);
  for (const pair of pairs)
    if (!isSaved(pair)) {
      keep.add(pair.before.id);
      keep.add(pair.after.id);
    }
  if (mode === 'chain' && pairs.length) keep.add(pairs[pairs.length - 1].after.id);
  return photos.filter((p) => p.excluded || !keep.has(p.id));
}

const DAY = 1440;
/** 두 사진 사이의 분. 기록할 수 있는 범위(1~1440분)를 벗어나면 비워 둔다. */
export function pairMinutes({ before, after }: PhotoPair) {
  const minutes = Math.round((after.time - before.time) / 60000);
  return minutes >= 1 && minutes <= DAY ? minutes : null;
}

const isAmount = (v: string) => /^\d{1,16}$/.test(v);
export const pairReady = ({ before, after }: PhotoPair) =>
  [before.meso, before.fragment, after.meso, after.fragment].every(isAmount);

/** 저장 전에 사용자가 봐야 하는 이유. 비어 있으면 처음부터 저장 대상으로 고른다. */
export function pairReasons(pair: PhotoPair, records: LedgerRecord[]) {
  const { before, after } = pair;
  if (!pairReady(pair)) return ['못 읽은 숫자가 있어요. 위에서 직접 적어 주세요.'];
  const entry = { bm: before.meso, am: after.meso, bf: before.fragment, af: after.fragment };
  const reasons = reviewReasons(entry, before.uncertain || after.uncertain);
  if (after.time < before.time) reasons.push('찍은 순서가 거꾸로예요.');
  if (after.time - before.time > DAY * 60000)
    reasons.push('두 사진 사이가 하루를 넘어요. 짝이 맞는지 봐 주세요.');
  const date = dateKey(new Date(before.time));
  if (
    records.some(
      (r) =>
        r.date === date &&
        BigInt(r.bm) === BigInt(entry.bm) &&
        BigInt(r.am) === BigInt(entry.am) &&
        BigInt(r.bf) === BigInt(entry.bf) &&
        BigInt(r.af) === BigInt(entry.af),
    )
  )
    reasons.push('이미 같은 기록이 있어요.');
  return reasons;
}

/** 사냥 날짜는 시작(사냥 전) 사진을 찍은 날이다. 자정을 넘겨도 시작한 날에 기록한다. */
export function pairRecord(pair: PhotoPair, id: string, minutes: number | null): LedgerRecord {
  return {
    id,
    date: dateKey(new Date(pair.before.time)),
    bm: pair.before.meso,
    am: pair.after.meso,
    bf: pair.before.fragment,
    af: pair.after.fragment,
    memo: '',
    minutes,
  };
}
