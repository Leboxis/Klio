// swipeui:motion@1.2.0
import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { Easing, ReduceMotion, linear, useReducedMotion } from 'react-native-reanimated';
import { SPRING_CURVES } from '@/components/swipeui/lib/motion-curves';
import { FEEL_TOKENS, MOTION_LIMITS, springFor } from '@/components/swipeui/lib/motion-tokens';
import type { MotionFeel, MotionOverride, MotionRole } from '@/components/swipeui/lib/motion-tokens';
import { sampleSpring } from '@/components/swipeui/lib/spring-curve';

export type { MotionFeel, MotionOverride, MotionRole, MotionSpring } from '@/components/swipeui/lib/motion-tokens';
export { MOTION_FEELS, MOTION_ROLES } from '@/components/swipeui/lib/motion-tokens';

type MotionContextValue = { feel: MotionFeel; alwaysReduce: boolean; timeScale: number };
const MotionContext = createContext<MotionContextValue>({
  feel: 'smooth',
  alwaysReduce: false,
  timeScale: 1,
});

export type MotionProviderProps = {
  children: ReactNode;
  /** Character inherited by animated items. @default 'smooth' */
  feel?: MotionFeel;
  /** System preferences cannot be bypassed. @default 'system' */
  reduceMotion?: 'system' | 'always';
  /** Multiplier for durations in development only; 4 means quarter speed. @default 1 */
  timeScale?: number;
};

/** Sets app or subtree motion without adding a storage dependency. */
export function MotionProvider({
  children,
  feel,
  reduceMotion = 'system',
  timeScale,
}: MotionProviderProps) {
  const parent = useContext(MotionContext);
  const value = useMemo(
    () => ({
      feel: feel ?? parent.feel,
      alwaysReduce: parent.alwaysReduce || reduceMotion === 'always',
      timeScale:
        __DEV__ && Number.isFinite(timeScale) && (timeScale ?? 0) > 0
          ? (timeScale ?? 1)
          : parent.timeScale,
    }),
    [feel, reduceMotion, timeScale, parent],
  );
  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

/** Pure role resolution, shared with tests. Values use milliseconds. */
export function resolveMotion(
  role: MotionRole,
  override: MotionOverride | undefined,
  context: MotionContextValue,
  systemReduced: boolean,
  development = __DEV__,
) {
  const options = typeof override === 'object' ? override : undefined;
  const feel = (typeof override === 'string' ? override : options?.feel) ?? context.feel;
  const tokens = FEEL_TOKENS[feel === 'none' ? 'smooth' : feel];
  const spring = options?.spring ?? springFor(role, feel);
  if (
    !Number.isFinite(spring.duration) ||
    spring.duration < 0 ||
    !Number.isFinite(spring.dampingRatio) ||
    spring.dampingRatio <= 0
  ) {
    throw new RangeError(
      'Motion spring duration must be non-negative and dampingRatio must be positive.',
    );
  }
  const pressScale = options?.pressScale ?? tokens.pressScale;
  if (!Number.isFinite(pressScale) || pressScale <= 0 || pressScale > 1)
    throw new RangeError('Motion pressScale must be greater than zero and at most one.');
  const reduced = systemReduced || context.alwaysReduce || feel === 'none';
  const scale = development ? context.timeScale : 1;
  const clamped = role === 'toggle' || role === 'select' || reduced;
  const samples =
    SPRING_CURVES[`${spring.duration}:${spring.dampingRatio}:${clamped}`] ??
    sampleSpring(spring.dampingRatio, clamped, 121, spring.duration);
  const reduceMotion = context.alwaysReduce ? ReduceMotion.Always : ReduceMotion.System;
  const duration = reduced ? 0 : spring.duration * scale;
  const fade = reduced
    ? role === 'overlay' && feel !== 'none'
      ? MOTION_LIMITS.reducedOverlayFade
      : MOTION_LIMITS.reducedFade
    : tokens.fade;
  const fadeDuration = fade * (reduced ? 1 : scale);
  const timingDuration = reduced
    ? 0
    : (role === 'number' ? tokens.number : role === 'ambient' ? tokens.ambient : spring.duration) *
      scale;
  return {
    feel,
    reduced,
    spring: {
      duration,
      dampingRatio: spring.dampingRatio,
      overshootClamping: clamped,
      reduceMotion,
    },
    css: {
      transitionDuration: reduced ? 0 : duration * 1.5,
      transitionTimingFunction: linear(...samples),
    },
    timing: { duration: timingDuration, easing: Easing.out(Easing.cubic), reduceMotion },
    exit: {
      duration: reduced ? fadeDuration : tokens.exit * scale,
      easing: Easing.in(Easing.cubic),
      reduceMotion,
    },
    fade: { duration: fadeDuration, easing: Easing.linear, reduceMotion },
    pressScale: reduced ? 1 : pressScale,
    stagger: reduced ? 0 : MOTION_LIMITS.stagger * scale,
    maxStagger: reduced ? 0 : MOTION_LIMITS.maxStagger * scale,
    rubberBand: MOTION_LIMITS.rubberBand,
  };
}

/** Reads the app's feel, system Reduce Motion and an optional local override. */
export function useMotion(role: MotionRole, override?: MotionOverride) {
  const context = useContext(MotionContext);
  const reduced = useReducedMotion();
  return useMemo(
    () => resolveMotion(role, override, context, reduced),
    [role, override, context, reduced],
  );
}
