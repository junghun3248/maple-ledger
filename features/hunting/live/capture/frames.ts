import type { Pixels } from '../detectors/template';
import type { Area } from '../session';

/** 프레임은 메모리의 캔버스에만 그리고, 저장하거나 서버로 보내지 않는다. */
export function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('이 브라우저는 화면 분석을 지원하지 않아요.');
  return ctx;
}

export function pixelsOf(canvas: HTMLCanvasElement, area: Area): Pixels {
  return context(canvas).getImageData(area.x, area.y, area.w, area.h);
}

export function cropCanvas(source: HTMLCanvasElement, area: Area) {
  const canvas = document.createElement('canvas');
  canvas.width = area.w;
  canvas.height = area.h;
  context(canvas).drawImage(source, area.x, area.y, area.w, area.h, 0, 0, area.w, area.h);
  return canvas;
}

/**
 * 저장한 아이콘 PNG를 픽셀로 바꾼다. 재획 타이머 탭은 보통 게임 뒤에 가려져 있는데,
 * 가려진 탭에서는 image.decode()가 끝나지 않으므로 createImageBitmap을 쓴다.
 */
export async function iconPixels(dataUrl: string): Promise<Pixels> {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = context(canvas);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
