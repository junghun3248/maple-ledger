import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIGIT_SHAPES, readDigits } from '../features/hunting/ocr/fragment-digits.js';
import { findFragment } from '../features/hunting/ocr/field-detector.js';

const GREY = [220, 220, 220];
/** 게임 글꼴 숫자를 회색 칸 위에 흰 획으로 그린 1배 화면 조각 */
function count(text, { extra, shadow, border } = {}) {
  const width = 44,
    height = 19,
    data = new Uint8ClampedArray(width * height * 4);
  const put = (x, y, [r, g, b]) => data.set([r, g, b, 255], (y * width + x) * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(x, y, GREY);
  let left = 2;
  for (const d of text) {
    const shape = DIGIT_SHAPES[d];
    shape.forEach((line, y) =>
      [...line].forEach((c, x) => c === '#' && put(left + x, 4 + y, [255, 255, 255])),
    );
    left += shape[0].length;
  }
  if (shadow) for (let x = left + 1; x < left + 12; x++) put(x, 9, [110, 110, 110]);
  if (extra) for (let y = 4; y < 15; y++) put(left + 1, y, [255, 255, 255]);
  if (border) for (let y = 0; y < height; y++) put(0, y, [20, 20, 20]);
  return { data, width, height };
}

test('the first-slot count is read from the game digit shapes', () => {
  for (const text of ['613', '311', '178', '2045', '9', '87'])
    assert.equal(readDigits(count(text)), text, text);
});

test("the fragment icon's grey shadow and the slot border do not break the count", () => {
  assert.equal(readDigits(count('611', { shadow: true, border: true })), '611');
});

test('an unreadable mark right after the digits gives no reading instead of a shorter number', () => {
  assert.equal(readDigits(count('46', { extra: true })), null);
});

test('a selected (blue) first slot is still found next to the meso coin', () => {
  const template = JSON.parse(
    readFileSync(new URL('../public/fragment-template.json', import.meta.url), 'utf8'),
  );
  const w = 200,
    h = 460,
    data = new Uint8ClampedArray(w * h * 4).fill(200);
  const paint = (x, y, tint) => {
    for (const [dx, dy, r, g, b] of template) {
      const i = ((y + dy) * w + x + dx) * 4;
      // 선택한 칸은 파란 빛이 덮여 빨강이 크게 줄고 배경도 하늘색이 된다.
      const background = r >= 218 && r <= 230 && Math.abs(r - g) < 6;
      data.set(tint ? (background ? [70, 200, 228] : [r * 0.45, g * 0.95, b]) : [r, g, b], i);
    }
  };
  const meso = { y: 440, coin: { x: 30, y: 420, w: 12, h: 12 } };
  paint(33, 34, true); // 첫 칸(선택됨): 동전에서 오른쪽 3px, 위쪽 386px
  paint(33, 300, false); // 같은 열 아래쪽의 비슷한 아이콘
  const field = findFragment(data, w, h, template, meso);
  assert.ok(field);
  assert.equal(field.icon.y, 34);
});
