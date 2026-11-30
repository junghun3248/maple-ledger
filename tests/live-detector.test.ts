import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clockMask,
  findFixedIcon,
  FIXED_MIN,
  dropSpecks,
  iconAtScale,
  nearBox,
  scalePixels,
  uiScales,
  trimMask,
  upperHalf,
  glyphMask,
  type Pixels,
} from '@/features/hunting/live/detectors/template';
import {
  ALERT_AT,
  initialCountdown,
  parseSeconds,
  RUNE_ALERT_AT,
  track,
  type Seen,
} from '@/features/hunting/live/detectors/countdown';

type Paint = (x: number, y: number) => number[] | null;
function image(width: number, height: number, ...layers: Paint[]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let color = [0, 0, 0];
      for (const layer of layers) color = layer(x, y) ?? color;
      data.set([...color, 255], (y * width + x) * 4);
    }
  return { width, height, data };
}
const rect =
  (x0: number, y0: number, x1: number, y1: number, color: number[]): Paint =>
  (x, y) =>
    x >= x0 && x <= x1 && y >= y0 && y <= y1 ? color : null;

const BLACK = [10, 10, 10];
const WHITE = [250, 250, 250];
const YELLOW = [255, 220, 20];
test('the digit mask fills whole strokes, not just their outlines', () => {
  // 테두리가 있는 3px 두께 흰 획: 가운데 픽셀도 글자로 채워져야 Tesseract가 읽기 좋다.
  const digit = image(12, 12, () => [40, 60, 90], rect(2, 2, 9, 9, BLACK), rect(3, 3, 8, 8, WHITE));
  const glyph = glyphMask(digit, { x: 0, y: 0, w: 12, h: 12 });
  assert.equal(glyph.total, 36);
  assert.equal(glyph.mask[5 * 12 + 5], 1, 'stroke centre is filled');
  // 테두리 없는 밝은 그림은 글자가 아니다.
  const plain = image(12, 12, () => [40, 60, 90], rect(3, 3, 8, 8, WHITE));
  assert.equal(glyphMask(plain, { x: 0, y: 0, w: 12, h: 12 }).total, 0);
});

test('remaining time text becomes seconds only in the shape each timer shows', () => {
  // 야누스 "m:ss"
  assert.equal(parseSeconds('1:11', 'clock'), 71);
  // 버프 "분+초" 표시도 같은 모양
  assert.equal(parseSeconds('2:37', 'clock'), 157);
  assert.equal(parseSeconds(' 0:09\n', 'clock'), 9);
  for (const misread of ['410', '.4', '1.1', '60', '0', '1:75', '1:1:1', ''])
    assert.equal(parseSeconds(misread, 'clock'), null, misread);
  // 1분 아래로 남으면 초만 "36"(사용자 화면의 야누스·버프)
  assert.equal(parseSeconds('36', 'clock'), 36);
  assert.equal(parseSeconds('9', 'clock'), 9);
  // 버프 초 "45"(1~59)
  assert.equal(parseSeconds('45', 'seconds'), 45);
  assert.equal(parseSeconds('60', 'seconds'), null);
  assert.equal(parseSeconds('0:45', 'seconds'), null);
});

/** 0.5초마다 프레임을 넣고 알림이 난 시각(초)을 모은다. */
function simulate(frames: (t: number) => Seen, until: number, alertAt?: number) {
  let state = initialCountdown;
  const alerts: number[] = [];
  for (let ms = 0; ms <= until * 1000; ms += 500) {
    const result = track(state, frames(ms / 1000), ms, alertAt);
    state = result.state;
    if (result.alert) alerts.push(ms / 1000);
  }
  return alerts;
}
// 1초마다 읽는 야누스 시계. 다시 쓰면 start가 바뀐다.
const janus =
  (duration: number, starts: number[], misread?: (t: number) => number | null) =>
  (t: number): Seen => {
    const start = Math.max(...starts.filter((s) => s <= t));
    const left = duration - (t - start);
    if (left <= 0) return { icon: false };
    const reading = Number.isInteger(t) ? (misread?.(t) ?? Math.floor(left)) : undefined;
    return { icon: true, seconds: reading };
  };

test('timers alert once ten seconds before the end', () => {
  assert.deepEqual(simulate(janus(71, [0]), 90), [61]);
});

test('reusing before the end does not alert, and the next cycle alerts again', () => {
  // 40초에 다시 써서 71초로 늘어남 → 그때는 알리지 않고 40+61=101초에 알린다.
  assert.deepEqual(simulate(janus(71, [0, 40]), 130), [101]);
});

test('a single misread does not trigger the alert', () => {
  assert.deepEqual(
    simulate(
      janus(71, [0], (t) => (t === 20 ? 8 : null)),
      50,
    ),
    [],
  );
});

test('watching starts late: under 15 seconds left stays quiet', () => {
  assert.deepEqual(simulate(janus(12, [0]), 20), []);
});

/** 70초 남은 버프. 60초 넘게 남으면 흰 분 숫자, 그 아래는 노란 초 숫자, 5초 남으면 숫자가 사라진다. */
const buffFrames =
  (opts: { readable: boolean; yellowSeen: boolean; from?: number }) =>
  (t: number): Seen => {
    const left = 70 - (t + (opts.from ?? 0));
    if (left <= 0) return { icon: false };
    if (left > 60) return { icon: true, long: true, number: true };
    if (left <= 5) return { icon: true, long: false, number: false };
    return {
      icon: true,
      long: false,
      number: opts.yellowSeen,
      seconds: opts.readable && Number.isInteger(t) ? Math.floor(left) : undefined,
    };
  };

test('buffs alert ten seconds before the end, never at the one-minute switch', () => {
  // 노란 초 숫자를 읽을 수 있을 때
  assert.deepEqual(simulate(buffFrames({ readable: true, yellowSeen: true }), 80), [60]);
  // 실제 게임처럼 노란 초 숫자를 못 읽고 숫자로도 못 알아볼 때: 흰 분 숫자가 사라진 때를 59초로 잡는다.
  const alerts = simulate(buffFrames({ readable: false, yellowSeen: false }), 80);
  assert.equal(alerts.length, 1, 'one alert only');
  assert.ok(alerts[0] >= 59 && alerts[0] <= 61, `10 seconds left, not 60 (${alerts[0]})`);
});

test('when watching starts under a minute with an unreadable time, buffs stay quiet', () => {
  // 남은 시간을 모르면 엉뚱한 때 울리지 않도록 알리지 않는다(야누스와 같다).
  assert.deepEqual(simulate(buffFrames({ readable: false, yellowSeen: true, from: 30 }), 50), []);
  // 초 숫자를 읽을 수 있으면 10초 전에 알린다.
  assert.deepEqual(simulate(buffFrames({ readable: true, yellowSeen: true, from: 30 }), 50), [30]);
});

test('white digits over a yellow icon ring keep only the digits', () => {
  // 야누스처럼 아이콘 그림(노란 고리)이 숫자 테두리에 닿아 있어도 고리는 숫자가 아니다.
  const janus = image(
    20,
    14,
    () => [75, 111, 208],
    rect(0, 0, 19, 3, [224, 208, 112]),
    rect(4, 4, 15, 12, BLACK),
    rect(6, 6, 7, 10, WHITE),
    rect(11, 6, 13, 10, WHITE),
  );
  const glyph = glyphMask(janus, { x: 0, y: 0, w: 20, h: 14 });
  assert.equal(glyph.yellow, false);
  assert.equal(glyph.total, 10 + 15, 'two white strokes only');
});

test('a stray misread does not move the countdown', () => {
  // 1초마다 53, 52, …를 읽다가 한 번 엉뚱한 숫자 11.6을 읽어도 추정은 그대로다.
  let state = initialCountdown;
  for (let t = 0; t <= 4; t++)
    state = track(state, { icon: true, seconds: 53 - t }, t * 1000).state;
  const stray = track(state, { icon: true, seconds: 11.6 }, 5000);
  assert.equal(stray.alert, false);
  assert.equal(Math.round(stray.remaining ?? 0), 48);
});

test('masks are trimmed to the text before reading', () => {
  const mask = new Uint8Array(6 * 4);
  mask[1 * 6 + 2] = 1;
  mask[2 * 6 + 4] = 1;
  assert.deepEqual(trimMask(mask, 6, 4), { mask: Uint8Array.from([1, 0, 0, 0, 0, 1]), w: 3, h: 2 });
  assert.equal(trimMask(new Uint8Array(4), 2, 2), null);
});

test('a cut-off first seconds digit (59 read as 9, 8, …) does not alert at one minute', () => {
  // 70초 남은 버프: 1분 아래로 바뀌면 두 자리 초 숫자의 앞자리가 잘려 끝자리만 읽힌다.
  const frames = (t: number): Seen => {
    const left = 70 - t;
    if (left <= 0) return { icon: false };
    if (left > 60) return { icon: true, long: true, number: true };
    const shown = Math.floor(left);
    return {
      icon: true,
      long: false,
      number: true,
      seconds: Number.isInteger(t) ? shown % 10 || null : undefined,
    };
  };
  const alerts = simulate(frames, 80);
  assert.equal(alerts.length, 1, 'one alert only');
  assert.ok(alerts[0] >= 59, `not at one minute (${alerts[0]})`);
});

test('clock time is read inside the whole icon: yellow digits only, no white stack count or orange background', () => {
  // 32×32 아이콘(검은 테두리) 위 노란 "3:2" 모양, 왼쪽 아래 흰 겹침 수, 아이콘 밖은 주황 배경
  const ORANGE = [235, 150, 60];
  const pixels = image(
    48,
    40,
    rect(0, 0, 47, 39, ORANGE),
    rect(8, 4, 39, 35, BLACK),
    rect(10, 6, 37, 33, [90, 120, 200]),
    rect(13, 14, 33, 22, BLACK),
    rect(14, 15, 16, 21, YELLOW),
    rect(19, 16, 19, 17, YELLOW),
    rect(19, 19, 19, 20, YELLOW),
    rect(22, 15, 24, 21, YELLOW),
    rect(26, 15, 32, 21, YELLOW),
    rect(10, 28, 15, 33, BLACK),
    rect(11, 29, 14, 32, WHITE),
    rect(36, 33, 36, 33, YELLOW),
  );
  const { total, trimmed } = clockMask(pixels, { x: 8, y: 4, w: 32, h: 32 });
  assert.ok(trimmed);
  assert.ok(total >= 20);
  // 노란 글자 줄(14~32, 15~21)만 남는다: 흰 겹침 수·주황 배경·외딴 점은 빠진다.
  assert.equal(trimmed.h, 7);
  assert.equal(trimmed.w, 19);
});

test('single-pixel specks are dropped but two-pixel colon dots stay', () => {
  const mask = new Uint8Array(5 * 5);
  mask[0] = 1;
  mask[2 * 5 + 2] = 1;
  mask[3 * 5 + 2] = 1;
  const out = dropSpecks(mask, 5, 5);
  assert.equal(out[0], 0);
  assert.equal(out[2 * 5 + 2], 1);
  assert.equal(out[3 * 5 + 2], 1);
});

test('buff icons are searched only in the upper half, so the skill bar copy is ignored', () => {
  const icon = image(8, 8, rect(0, 0, 7, 7, [200, 40, 200]), rect(2, 2, 5, 5, WHITE));
  const top = upperHalf(100, 80);
  assert.deepEqual(top, { x: 0, y: 0, w: 100, h: 40 });
  // 같은 그림이 아래쪽(스킬 칸)에만 있으면 위쪽 절반에서는 찾지 못한다.
  const screen = image(100, 80, rect(70, 60, 77, 67, [200, 40, 200]), rect(72, 62, 75, 65, WHITE));
  const upper = { width: 100, height: 40, data: screen.data.slice(0, 100 * 40 * 4) };
  assert.ok(findFixedIcon(upper, icon).score < FIXED_MIN);
});

test('after finding the icon only its surroundings are searched, clipped to the upper half', () => {
  const top = upperHalf(100, 80);
  assert.deepEqual(nearBox({ x: 40, y: 10 }, 8, 8, top), { x: 24, y: 0, w: 40, h: 34 });
  assert.deepEqual(nearBox({ x: 92, y: 32 }, 8, 8, top), { x: 76, y: 16, w: 24, h: 24 });
});

test('a changed minute number over the bottom-left of the icon rim does not hide the icon', () => {
  // 템플릿을 자를 때 왼쪽 아래 테두리가 분 숫자("23") 외곽선으로 검었다. 지금 화면에서는 "3:01"이 떠서
  // 그 자리가 검지 않다(사용자 화면 2026-11-30). 테두리 검사는 그 1/4을 보지 않는다.
  const pattern: Paint = (x, y) =>
    x >= 3 && x <= 28 && y >= 3 && y <= 28
      ? [(x * 7 + y * 3) % 200, (x * 5) % 180, (y * 9) % 160]
      : null;
  const template = image(32, 32, rect(0, 0, 31, 31, BLACK), pattern);
  const screen = image(
    32,
    32,
    rect(0, 0, 31, 31, BLACK),
    pattern,
    rect(0, 16, 15, 31, [90, 120, 140]),
  );
  const found = findFixedIcon(screen, template);
  assert.ok(found.score >= FIXED_MIN, String(found.score));
  assert.deepEqual([found.x, found.y], [0, 0]);
});

test('a full-screen game is searched at the stretched scale too', () => {
  assert.deepEqual(uiScales(1366), [1]);
  assert.deepEqual(uiScales(1920), [1, 1920 / 1366]);
  // 1366×768 게임을 1920×1080 전체 화면으로 띄우면 32px 아이콘이 45px로 커진다(사용자 노트북 2026-11-30).
  const pattern: Paint = (x, y) =>
    x >= 3 && x <= 28 && y >= 3 && y <= 28
      ? [(x * 7 + y * 3) % 200, (x * 5) % 180, (y * 9) % 160]
      : null;
  const small = image(32, 32, rect(0, 0, 31, 31, BLACK), pattern);
  const big = scalePixels(small, 1920 / 1366);
  assert.equal(big.width, 45);
  const screen = image(
    200,
    80,
    () => [70, 40, 110],
    (x, y) => {
      if (x < 120 || x >= 165 || y < 10 || y >= 55) return null;
      const i = ((y - 10) * 45 + x - 120) * 4;
      return [big.data[i], big.data[i + 1], big.data[i + 2]];
    },
  );
  // 1배 그림으로는 못 찾고, 늘린 배율의 그림으로 찾는다.
  assert.ok(findFixedIcon(screen, small).score < FIXED_MIN);
  const atScale = iconAtScale([{ pixels: small, scale: 1 }], 1920 / 1366);
  const found = findFixedIcon(screen, atScale);
  assert.ok(found.score >= FIXED_MIN, String(found.score));
  assert.deepEqual([found.x, found.y], [120, 10]);
  // 여러 배율로 잘라 둔 그림이 있으면 찾을 배율에 가까운 쪽을 쓴다.
  assert.equal(
    iconAtScale(
      [
        { pixels: small, scale: 1 },
        { pixels: big, scale: 1920 / 1366 },
      ],
      1.4,
    ),
    big,
  );
});

test('the rune cooldown alerts once as it ends, not ten seconds early', () => {
  // 4:40(280초) 남은 쿨타임 아이콘 → 2초 남은 278초에 한 번 "룬 쓸 수 있어요"
  assert.deepEqual(simulate(janus(280, [0]), 320, RUNE_ALERT_AT), [278]);
});

test('fixed icons are matched by shape, so a darker background behind the see-through icon still matches', () => {
  // 32×32 아이콘: 검은 테두리 + 안쪽 무늬. 반투명이라 배경이 어두우면 같은 그림이 전체적으로 어둡게 보인다.
  const pattern =
    (dim: number): Paint =>
    (x, y) =>
      x >= 3 && x <= 28 && y >= 3 && y <= 28
        ? [((x * 7 + y * 3) % 90) + 100 * dim, ((x * 5) % 70) + 90 * dim, ((y * 9) % 80) + 80 * dim]
        : null;
  const outline = rect(0, 0, 31, 31, BLACK);
  const template = image(32, 32, outline, pattern(1));
  const screen = image(
    120,
    40,
    () => [60, 40, 30],
    // 다른 아이콘(같은 테두리, 다른 무늬)
    (x, y) =>
      x >= 4 && x <= 35 && y >= 4 && y <= 35
        ? x === 4 || x === 35 || y === 4 || y === 35
          ? BLACK
          : [((x * 13) % 200) + 20, ((y * 11) % 200) + 20, 90]
        : null,
    // 찾을 아이콘: 70~101, 4~35, 더 어두운 배경 위
    (x, y) =>
      x >= 70 && x <= 101 && y >= 4 && y <= 35
        ? (template.data.slice(
            ((y - 4) * 32 + x - 70) * 4,
            ((y - 4) * 32 + x - 70) * 4 + 3,
          ) as unknown as number[])
        : null,
  );
  // 어둡게(반투명 + 어두운 배경)
  for (let y = 4; y <= 35; y++)
    for (let x = 73; x <= 98; x++) {
      const i = (y * 120 + x) * 4;
      if (y >= 7 && y <= 32)
        for (let c = 0; c < 3; c++) screen.data[i + c] = Math.round(screen.data[i + c] * 0.6);
    }
  const found = findFixedIcon(screen, template);
  assert.deepEqual([found.x, found.y], [70, 4]);
  assert.ok(found.score >= FIXED_MIN);
});

test('an icon whose time was never read alerts once when it disappears', () => {
  // 아이콘은 계속 보이지만 시간 글자를 못 읽음 → 60초에 사라지면 그때 한 번 알린다(사라짐 판정 2초).
  let state = initialCountdown;
  const alerts: number[] = [];
  for (let ms = 0; ms <= 90_000; ms += 500) {
    const result = track(state, { icon: ms < 60_000 }, ms, ALERT_AT, true);
    state = result.state;
    if (result.alert) alerts.push(ms / 1000);
  }
  assert.deepEqual(alerts, [62]);
});

test('no second alert on disappearance right after the ten-second warning', () => {
  let state = initialCountdown;
  const alerts: number[] = [];
  for (let ms = 0; ms <= 100_000; ms += 500) {
    const t = ms / 1000;
    const left = 71 - t;
    const seen =
      left > 0
        ? { icon: true, seconds: Number.isInteger(t) ? Math.floor(left) : undefined }
        : { icon: false };
    const result = track(state, seen, ms, ALERT_AT, true);
    state = result.state;
    if (result.alert) alerts.push(t);
  }
  assert.deepEqual(alerts, [61]);
});
