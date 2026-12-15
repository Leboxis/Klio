// swipeui:icon-morph@2.0.2
import { defineIconMorph } from '@/components/swipeui/ui/icon-morph-geometry';
import type { IconMorphFrame, IconMorphPrimitive } from '@/components/swipeui/ui/icon-morph-geometry';

// Every coordinate below was drawn for SwipeUI. No external icon paths or brand marks.
const line = (x: number, y: number, ex: number, ey: number): IconMorphPrimitive => [
  'line',
  x,
  y,
  ex,
  ey,
];
const arc = (x: number, y: number, r: number, start: number, end: number): IconMorphPrimitive => [
  'arc',
  x,
  y,
  r,
  start,
  end,
];
const dot = (x: number, y: number, r: number): IconMorphPrimitive => ['dot', x, y, r];
const point = (x = 12, y = 12) => line(x, y, x, y);
const polygon = (points: readonly (readonly [number, number])[]): IconMorphFrame =>
  points.map(([x, y], i) => {
    const next = points[(i + 1) % points.length] ?? [x, y];
    return line(x, y, next[0], next[1]);
  });
const pair = (a: IconMorphFrame, b: IconMorphFrame, mirrorInRTL = false, fill = false) =>
  defineIconMorph({ frames: [a, b], mirrorInRTL, fill });
const plus = [line(5, 12, 19, 12), line(12, 5, 12, 19)] as const;
const close = [line(6, 6, 18, 18), line(6, 18, 18, 6)] as const;
const check = [line(5, 12, 10, 17), line(10, 17, 20, 6)];
const play = polygon([
  [7, 4],
  [19, 12],
  [7, 20],
]);
const speaker = polygon([
  [4, 9],
  [8, 9],
  [12, 5],
  [12, 19],
  [8, 15],
  [4, 15],
]);
const volume = (level: number): IconMorphFrame => [
  ...speaker,
  arc(12, 12, level > 0 ? 4 : 0, -50, 50),
  arc(12, 12, level > 1 ? 8 : 0, -50, 50),
  level === 0 ? line(17, 9, 22, 15) : point(12, 12),
  level === 0 ? line(17, 15, 22, 9) : point(12, 12),
];
const bell: IconMorphFrame = [
  arc(12, 9, 5, 180, 360),
  line(17, 9, 18, 17),
  line(18, 17, 6, 17),
  line(6, 17, 7, 9),
  arc(12, 18, 2, 20, 160),
  point(6, 17),
];
const heart: IconMorphFrame = [
  arc(8, 9, 4, 180, 360),
  arc(16, 9, 4, 180, 360),
  line(20, 9, 20, 11),
  line(20, 11, 12, 20),
  line(12, 20, 4, 11),
  line(4, 11, 4, 9),
];
const star = polygon([
  [12, 3],
  [14.8, 8.7],
  [21, 9.6],
  [16.5, 14],
  [17.5, 20.5],
  [12, 17.5],
  [6.5, 20.5],
  [7.5, 14],
  [3, 9.6],
  [9.2, 8.7],
]);
const bookmark = polygon([
  [6, 4],
  [18, 4],
  [18, 21],
  [12, 17],
  [6, 21],
]);
const eye: IconMorphFrame = [
  arc(12, 15, 9, 215, 325),
  arc(12, 9, 9, 35, 145),
  dot(12, 12, 2.5),
  point(14.5, 12),
];
const mic: IconMorphFrame = [
  arc(12, 7, 3, 180, 360),
  line(15, 7, 15, 12),
  arc(12, 12, 3, 0, 180),
  line(9, 12, 9, 7),
  arc(12, 11, 7, 0, 180),
  line(12, 18, 12, 21),
  line(9, 21, 15, 21),
  point(12, 21),
];
// The open shackle's free leg sits outside the body, with a visible gap even
// after round caps add half a stroke at each end. The other leg stays attached.
const lock = (open: boolean): IconMorphFrame => [
  arc(open ? 18 : 11, open ? 6 : 8, 4, 180, 360),
  line(open ? 14 : 7, open ? 6 : 8, open ? 14 : 7, 11),
  line(open ? 22 : 15, open ? 6 : 8, open ? 22 : 15, open ? 9 : 11),
  ...polygon([
    [4, 11],
    [18, 11],
    [18, 21],
    [4, 21],
  ]),
  line(11, 15, 11, 17),
];
const grid = [
  ...polygon([
    [4, 4],
    [9, 4],
    [9, 9],
    [4, 9],
  ]),
  ...polygon([
    [15, 4],
    [20, 4],
    [20, 9],
    [15, 9],
  ]),
  ...polygon([
    [4, 15],
    [9, 15],
    [9, 20],
    [4, 20],
  ]),
  ...polygon([
    [15, 15],
    [20, 15],
    [20, 20],
    [15, 20],
  ]),
];
const list: IconMorphFrame = [
  line(4, 6, 5, 6),
  point(),
  point(),
  point(),
  line(9, 6, 20, 6),
  point(),
  point(),
  point(),
  line(4, 12, 5, 12),
  line(9, 12, 20, 12),
  point(),
  point(),
  line(4, 18, 5, 18),
  line(9, 18, 20, 18),
  point(),
  point(),
];
const corners = (inward: boolean): IconMorphFrame => {
  const a = inward ? 9 : 4,
    b = inward ? 4 : 9,
    c = 24 - a,
    e = 24 - b;
  return [
    line(a, b, a, a),
    line(a, a, b, a),
    line(e, a, c, a),
    line(c, a, c, b),
    line(c, e, c, c),
    line(c, c, e, c),
    line(b, c, a, c),
    line(a, c, a, e),
  ];
};
const panel = (open: boolean): IconMorphFrame => [
  ...polygon([
    [3, 4],
    [21, 4],
    [21, 20],
    [3, 20],
  ]),
  line(open ? 15 : 8, 4, open ? 15 : 8, 20),
  line(open ? 7 : 12, 9, open ? 10 : 15, 12),
  line(open ? 10 : 15, 12, open ? 7 : 12, 15),
];

/** Twenty-five original pairs and three sequences, all with equal topology per definition. */
export const ICON_MORPHS = {
  'menu-close': pair(
    [line(4, 6, 20, 6), line(4, 12, 20, 12), line(4, 18, 20, 18)],
    [close[0], point(), close[1]],
  ),
  'menu-back': pair(
    [line(4, 6, 20, 6), line(4, 12, 20, 12), line(4, 18, 20, 18)],
    [line(11, 5, 4, 12), line(4, 12, 20, 12), line(4, 12, 11, 19)],
    true,
  ),
  'plus-close': pair(plus, close),
  'plus-minus': pair(plus, [plus[0], point()]),
  'plus-check': pair(plus, check),
  'chevron-down-up': pair(
    [line(5, 9, 12, 16), line(12, 16, 19, 9)],
    [line(5, 15, 12, 8), line(12, 8, 19, 15)],
    true,
  ),
  'chevron-right-down': pair(
    [line(9, 5, 16, 12), line(16, 12, 9, 19)],
    [line(5, 9, 12, 16), line(12, 16, 19, 9)],
    true,
  ),
  'arrow-down-check': pair(
    [line(12, 3, 12, 19), line(5, 12, 12, 19), line(12, 19, 19, 12)],
    [point(10, 17), ...check],
    true,
  ),
  'copy-check': pair(
    [
      ...polygon([
        [9, 9],
        [20, 9],
        [20, 20],
        [9, 20],
      ]),
      line(5, 15, 4, 15),
      line(4, 15, 4, 4),
      line(4, 4, 15, 4),
    ],
    [...check, point(20, 6), point(20, 6), point(5, 12), point(5, 12), point(5, 12)],
  ),
  'play-pause': pair(play, [line(8, 5, 8, 19), line(16, 5, 16, 19), line(8, 19, 8, 5)]),
  'play-stop': pair(
    [...play, point(7, 4)],
    polygon([
      [5, 5],
      [19, 5],
      [19, 19],
      [5, 19],
    ]),
  ),
  'volume-mute': pair(volume(2), volume(0)),
  'mic-off': pair(mic, [...mic.slice(0, -1), line(3, 3, 21, 21)]),
  'eye-off': pair(eye, [...eye.slice(0, -1), line(3, 3, 21, 21)]),
  'lock-unlock': pair(lock(false), lock(true)),
  'bell-off': pair(bell, [...bell.slice(0, -1), line(3, 3, 21, 21)]),
  'heart-filled': pair(heart, heart, false, true),
  'star-filled': pair(star, star, false, true),
  'bookmark-filled': pair(bookmark, bookmark, false, true),
  'sun-moon': pair(
    [
      arc(12, 12, 4, 0, 180),
      arc(12, 12, 4, 180, 360),
      ...Array.from({ length: 8 }, (_, i) => {
        const t = (i * Math.PI) / 4;
        return line(
          12 + 7 * Math.cos(t),
          12 + 7 * Math.sin(t),
          12 + 9 * Math.cos(t),
          12 + 9 * Math.sin(t),
        );
      }),
    ],
    [
      arc(12, 12, 9, 0, 270),
      arc(21, 3, 9, 180, 90),
      ...Array.from({ length: 8 }, (_, i) => {
        // Fold rays onto the final crescent, rather than into an isolated centre dot.
        const angle = ((i === 7 ? 3 : i) * Math.PI) / 4;
        return point(
          (i === 7 ? 21 : 12) + 9 * Math.cos(angle),
          (i === 7 ? 3 : 12) + 9 * Math.sin(angle),
        );
      }),
    ],
  ),
  'search-close': pair(
    [dot(10, 10, 6), line(15, 15, 21, 21), point(15, 15)],
    [dot(12, 12, 0), ...close],
  ),
  'list-grid': pair(list, grid),
  'sort-up-down': pair(
    [
      line(7, 20, 7, 4),
      line(3, 8, 7, 4),
      line(7, 4, 11, 8),
      line(15, 7, 21, 7),
      line(15, 12, 19, 12),
      line(15, 17, 17, 17),
    ],
    [
      line(7, 4, 7, 20),
      line(3, 16, 7, 20),
      line(7, 20, 11, 16),
      line(15, 7, 17, 7),
      line(15, 12, 19, 12),
      line(15, 17, 21, 17),
    ],
    true,
  ),
  'expand-collapse': pair(corners(false), corners(true)),
  'panel-open-close': pair(panel(true), panel(false), true),
  'wifi-levels': defineIconMorph({
    frames: [0, 1, 2, 3].map((level) => [
      dot(12, 19, 0.75),
      arc(12, 20, level > 0 ? 5 : 0, 230, 310),
      arc(12, 20, level > 1 ? 10 : 0, 230, 310),
      arc(12, 20, level > 2 ? 15 : 0, 230, 310),
    ]),
  }),
  'volume-levels': defineIconMorph({ frames: [volume(0), volume(1), volume(2)] }),
  'battery-levels': defineIconMorph({
    frames: [0, 1, 2, 3, 4].map((level) => [
      ...polygon([
        [3, 6],
        [19, 6],
        [19, 18],
        [3, 18],
      ]),
      line(22, 10, 22, 14),
      ...Array.from({ length: 4 }, (_, i) =>
        line(6 + i * 3, level > i ? 9 : 18, 6 + i * 3, level > i ? 15 : 18),
      ),
    ]),
  }),
} as const;

/** A built-in morph or level sequence. */
export type IconMorphName = keyof typeof ICON_MORPHS;
