import { photoTime, type BatchPhoto } from './batch-model';
import { loadPicture, manualFields, type OcrEngine, type Region } from './ocr';

/** 읽은 사진 한 장과 확인용 그림. 원본 사진은 들고 있지 않는다. */
export type Photo = BatchPhoto & {
  name: string;
  /** 연결한 폴더에서 온 사진이면 그 파일의 열쇠 */
  source?: string;
  found: boolean;
  /** 확인용 작은 그림(전체 사진, 메소 칸, 조각 칸) */
  thumb: string;
  crops: { meso: string; fragment: string };
};

export async function fingerprint(file: File) {
  const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('');
}
function thumbnail(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 240 / image.width);
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.8);
}
export async function readPhoto(ocr: OcrEngine, file: File, id: string, regions: Region[] | null) {
  const { image, url } = await loadPicture(file);
  try {
    const fields = regions ? manualFields(image, regions) : await ocr.detect(image);
    // 인벤토리가 없는 사진(레벨업 자동 촬영 등)은 숫자를 읽지 않고 뺀다.
    const found = !!(fields.meso || fields.fragment);
    const result = found ? await ocr.read(image, fields, () => {}) : null;
    const crop = (box: Region | null) => (box ? ocr.rawCrop(image, box).toDataURL() : '');
    const photo: Photo = {
      id,
      name: file.name,
      time: photoTime(file.name, file.lastModified),
      meso: result?.meso ?? '',
      fragment: result?.fragment ?? '',
      uncertain: !!result && (result.assisted || result.fragmentIssue !== null),
      excluded: !found,
      found,
      thumb: thumbnail(image),
      crops: { meso: crop(fields.meso), fragment: crop(fields.fragment) },
    };
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const two = (n: number) => String(n).padStart(2, '0');
/** 사진 시각을 12.28 14:05처럼 적는다. */
export const clock = (time: number) => {
  const d = new Date(time);
  return `${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
