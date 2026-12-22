// 인벤토리 수량 숫자(게임 글꼴)를 1배 화면에서 그대로 읽는다.
// 숫자는 흰색→하늘색 획에 검은 테두리가 있고, 칸 배경은 회색(선택하면 하늘색), 조각 아이콘 그림자는 진한 회색이다.
// 테두리와 획만 남기면 숫자 모양이 깨끗하게 나오므로, 사용자 화면에서 잘라 둔 숫자 모양(높이 11px)과 그대로 맞춘다.
// Tesseract는 이 작은 글꼴의 좁은 "1"을 자주 놓쳐서, 1배 화면에서는 이 방법을 먼저 쓴다.

const rows = (text) => text.trim().split(/\s+/);
const DIGITS = {
  0: rows(`..####.. .######. ######## ###..### ###..### ###..### ###..### ###..### ######## .######. ..####..`),
  1: rows(`...## .#### ##### ##### ..### ..### ..### ..### ..### ..### ..###`),
  2: rows(`..####.. .######. ######## ##...### .....### ...####. ..####.. .####... ######## ######## ########`),
  3: rows(`..####.. .######. ######## ###..### ..###### ..#####. ..###### ##...### ######## .######. ..####..`),
  4: rows(`.....### ....#### ...##### ..#####. .######. ######## ######## ######## ....###. ....###. ....###.`),
  5: rows(`######## ######## ######## ######.. #######. .####### .....### ##...### ######## .######. ..####..`),
  6: rows(`...####. ..#####. .######. ######.. #######. ######## ###..### ###..### ######## .######. ..####..`),
  7: rows(`######## ######## ######## ....###. ....###. ...###.. ...###.. ..###... ..###... .###.... .###....`),
  8: rows(`..####.. .######. ######## ###..### ######## .######. ######## ###..### ######## .######. ..####..`),
  9: rows(`..####.. .######. ######## ###..### ###..### ######## .####### ..###### .####### .######. .#####..`),
};
export const DIGIT_SHAPES = DIGITS;
const HEIGHT = 11;
const TEMPLATES = Object.entries(DIGITS).map(([digit, lines]) => ({
  digit,
  w: lines[0].length,
  bits: lines.map((line) => [...line].map((c) => (c === '#' ? 1 : 0))),
}));

/** 숫자 테두리(아주 어두움) 또는 획(흰색·하늘색)인가. 회색 칸·선택 칸의 하늘색 배경·회색 그림자·보라 빛은 아니다. */
export function digitPixel(r, g, b) {
  if (r + g + b < 150) return true;
  if (Math.min(r, g, b) >= 240) return true;
  return r >= 120 && g >= 180 && b >= 220 && Math.abs(g - b) <= 60 && g > r;
}

/**
 * pixels: { data, width, height } (RGBA). 수량 칸 둘레를 넉넉히 자른 1배 화면 조각.
 * 숫자를 읽으면 "613" 같은 문자열, 확실하지 않으면 null.
 */
export function readDigits(pixels) {
  const { data, width, height } = pixels;
  const raw = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const i = (y * width + x) * 4;
    return digitPixel(data[i], data[i + 1], data[i + 2]);
  };
  // 칸 테두리처럼 위아래로 길게 이어진 세로줄은 숫자가 아니다(숫자는 11px).
  const border = new Uint8Array(width);
  for (let x = 0; x < width; x++) {
    let run = 0;
    let longest = 0;
    for (let y = 0; y < height; y++) {
      run = raw(x, y) ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    border[x] = longest > HEIGHT + 2 ? 1 : 0;
  }
  const on = (x, y) => x >= 0 && x < width && !border[x] && raw(x, y);
  const columnOn = (x, top) => {
    for (let y = top; y < top + HEIGHT; y++) if (on(x, y)) return true;
    return false;
  };
  const mismatch = (t, left, top) => {
    let miss = 0;
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < t.w; x++) if ((on(left + x, top + y) ? 1 : 0) !== t.bits[y][x]) miss++;
    return miss / (t.w * HEIGHT);
  };
  let best = null;
  for (let top = 0; top + HEIGHT <= height; top++) {
    let x = 0;
    while (x < Math.min(6, width) && !columnOn(x, top)) x++;
    let value = '';
    let total = 0;
    // 다음 숫자 자리에 무언가 있는데 맞는 숫자가 없으면, 앞자리만 읽은 값(46 → 4)을 쓰지 않는다.
    let complete = false;
    for (let n = 0; n < 5 && x < width; n++) {
      let pick = null;
      let runnerUp = null;
      for (const t of TEMPLATES) {
        let mine = null;
        for (let dx = -1; dx <= 1; dx++) {
          const score = mismatch(t, x + dx, top);
          if (!mine || score < mine.score) mine = { t, score, left: x + dx };
        }
        if (!pick || mine.score < pick.score) {
          runnerUp = pick;
          pick = mine;
        } else if (!runnerUp || mine.score < runnerUp.score) runnerUp = mine;
      }
      if (!pick || pick.score > 0.2) {
        if (!value) complete = true;
        break;
      }
      // 다른 숫자와 거의 똑같이 맞으면(3과 8 등) 틀리게 채우지 않도록 읽지 않는다.
      if (runnerUp && runnerUp.score - pick.score < 0.03) {
        value = '';
        break;
      }
      value += pick.t.digit;
      total += pick.score;
      x = pick.left + pick.t.w;
      // 다음 숫자가 없으면(빈 열이 이어지면) 끝낸다.
      let gap = 0;
      while (x + gap < width && gap < 3 && !columnOn(x + gap, top)) gap++;
      if (gap >= 2 || x + gap >= width) {
        complete = true;
        break;
      }
      x += gap;
    }
    if (!value || !complete || value.length > 4) continue;
    const score = total / value.length;
    if (!best || value.length > best.value.length || (value.length === best.value.length && score < best.score))
      best = { value, score };
  }
  if (!best || best.score > 0.12) return null;
  return String(Number(best.value));
}
