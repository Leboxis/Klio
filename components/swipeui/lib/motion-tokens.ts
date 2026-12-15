// swipeui:motion@1.2.0
/** App-wide motion characters; `none` preserves feedback without travel. */
export type MotionFeel = 'smooth' | 'snappy' | 'springy' | 'bouncy' | 'none';
/** The job an animation performs. */
export type MotionRole =
  | 'press'
  | 'toggle'
  | 'select'
  | 'morph'
  | 'layout'
  | 'overlay'
  | 'drag'
  | 'list'
  | 'number'
  | 'ambient';
export type MotionSpring = { duration: number; dampingRatio: number };
export type MotionOverride =
  MotionFeel | { feel?: MotionFeel; spring?: MotionSpring; pressScale?: number };

export const MOTION_FEELS: readonly MotionFeel[] = [
  'smooth',
  'snappy',
  'springy',
  'bouncy',
  'none',
];
export const MOTION_ROLES: readonly MotionRole[] = [
  'press',
  'toggle',
  'select',
  'morph',
  'layout',
  'overlay',
  'drag',
  'list',
  'number',
  'ambient',
];
type ActiveFeel = Exclude<MotionFeel, 'none'>;
type SpringRole = 'press' | 'toggle' | 'select' | 'morph' | 'layout' | 'overlay';

/** Perceptual milliseconds and damping ratios; device tuning remains pending. */
export const SPRINGS = {
  smooth: {
    press: [220, 1],
    toggle: [260, 1],
    select: [340, 1],
    morph: [380, 1],
    layout: [400, 1],
    overlay: [420, 1],
  },
  snappy: {
    press: [160, 1],
    toggle: [200, 1],
    select: [260, 1],
    morph: [300, 1],
    layout: [320, 1],
    overlay: [340, 1],
  },
  springy: {
    press: [260, 0.7],
    toggle: [300, 0.85],
    select: [380, 0.82],
    morph: [420, 0.82],
    layout: [440, 0.88],
    overlay: [460, 0.85],
  },
  bouncy: {
    press: [320, 0.5],
    toggle: [340, 0.75],
    select: [420, 0.72],
    morph: [460, 0.7],
    layout: [480, 0.78],
    overlay: [500, 0.75],
  },
} as const satisfies Record<ActiveFeel, Record<SpringRole, readonly [number, number]>>;

export const FEEL_TOKENS = {
  smooth: { pressScale: 0.98, exit: 200, number: 600, ambient: 1600, fade: 150 },
  snappy: { pressScale: 0.97, exit: 160, number: 400, ambient: 1200, fade: 120 },
  springy: { pressScale: 0.96, exit: 220, number: 600, ambient: 1800, fade: 150 },
  bouncy: { pressScale: 0.94, exit: 240, number: 700, ambient: 1800, fade: 150 },
} as const;

/** Direct manipulation constants, independent of the selected feel. */
export const MOTION_LIMITS = {
  stagger: 30,
  maxStagger: 300,
  rubberBand: 0.55,
  reducedFade: 120,
  reducedOverlayFade: 150,
} as const;

export function springFor(role: MotionRole, feel: MotionFeel): MotionSpring {
  const activeFeel = feel === 'none' ? 'smooth' : feel;
  const springRole =
    role === 'drag' || role === 'list' || role === 'number' || role === 'ambient' ? 'layout' : role;
  const [duration, dampingRatio] = SPRINGS[activeFeel][springRole];
  return { duration, dampingRatio };
}
