import { photoTime } from './batch-model';

/** 연결한 폴더에서 이미 처리한 사진. 열쇠는 fileKey, 값은 파일 수정 시각이다. */
export type Handled = Record<string, number>;
type FileInfo = { name: string; size: number; lastModified: number };

const DAY = 86400000;
const KEEP_DAYS = 14;
/** 게임이 아직 쓰고 있는 파일을 읽지 않도록 기다리는 시간 */
const SETTLE_MS = 1500;

export const isPictureName = (name: string) => /\.(png|jpe?g|webp)$/i.test(name);
export const fileKey = (f: FileInfo) => [f.name, f.size, f.lastModified].join('|');

/**
 * 파일을 열지 않고 이름의 날짜만으로 연결 전 사진인지 판단한다.
 * 이름의 시각은 시간대가 다를 수 있어 하루 여유를 둔다. 이름에 날짜가 없으면 false.
 */
export const oldByName = (name: string, since: number) =>
  photoTime(name, Number.POSITIVE_INFINITY) < since - DAY;

/** skip: 볼 필요 없음, wait: 다음에 다시 확인, read: 읽을 사진 */
export function judgeFile(file: FileInfo, since: number, handled: Handled, now: number) {
  if (file.lastModified < since || fileKey(file) in handled) return 'skip';
  if (!file.size || Math.abs(now - file.lastModified) < SETTLE_MS) return 'wait';
  return 'read';
}

/** 처리 목록이 끝없이 늘지 않게 14일이 지난 항목을 지우고, 그 사진을 다시 읽지 않도록 기준 시각도 옮긴다. */
export function pruneHandled(since: number, handled: Handled, now: number) {
  const next = Math.max(since, now - KEEP_DAYS * DAY);
  return {
    since: next,
    handled: Object.fromEntries(Object.entries(handled).filter(([, time]) => time >= next)),
  };
}
