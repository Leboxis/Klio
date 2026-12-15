// swipeui:metric-card@2.4.0
import { useEffect, useMemo } from 'react';
import { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

/** Every series is resampled to this many points, so any two ranges can morph into each other. */
export const TREND_POINTS = 48;
/**
 * The smallest spread the line is scaled to, as a share of the series' average, so a near-flat
 * metric draws a near-flat line instead of stretching a tiny wobble to the full height.
 */
export const TREND_MIN_SPAN = 0.02;
/** The line's vertical band, as shares of the card's height: low values sit near the bottom. */
const BAND = { top: 0.3, bottom: 0.9 } as const;

/**
 * A series resampled to `count` evenly spaced points and scaled to 0–1, where 0 is the lowest
 * value and 1 the highest. A spread smaller than `TREND_MIN_SPAN` of the average is centred in
 * that span instead, so small changes stay small. A flat or single-value series sits in the
 * middle; non-finite values are skipped.
 */
export function normalizeSeries(series: readonly number[], count = TREND_POINTS): number[] {
  const values = series.filter((value) => Number.isFinite(value));
  if (values.length === 0) return [];
  if (values.length === 1) return Array.from({ length: count }, () => 0.5);
  const low = Math.min(...values);
  const spread = Math.max(...values) - low;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const range = Math.max(spread, Math.abs(mean) * TREND_MIN_SPAN);
  // Centre a small spread in the minimum span.
  const min = low - (range - spread) / 2;
  const last = values.length - 1;
  return Array.from({ length: count }, (_, index) => {
    const position = (index / (count - 1)) * last;
    const before = Math.floor(position);
    const after = Math.min(last, before + 1);
    const start = values[before] ?? 0;
    const value = start + ((values[after] ?? start) - start) * (position - before);
    // A flat series sits exactly in the middle.
    return spread === 0 || range === 0 ? 0.5 : (value - min) / range;
  });
}

/** Points part of the way from one shape to another; missing points hold their place. */
export function blendPoints(from: readonly number[], to: readonly number[], progress: number) {
  'worklet';
  return to.map((target, index) => {
    const start = from[index] ?? target;
    return start + (target - start) * progress;
  });
}

/**
 * The line and the area under it for points scaled 0–1, drawn edge to edge across a box of
 * `width` × `height`: the first point at the start edge, the last at the end edge, high values
 * near the top of the band. Coordinates run left to right; mirror the drawing for RTL.
 */
export function trendPaths(points: readonly number[], width: number, height: number) {
  'worklet';
  if (points.length < 2 || width <= 0 || height <= 0) return { line: '', area: '' };
  const top = height * BAND.top;
  const bottom = height * BAND.bottom;
  const step = width / (points.length - 1);
  let line = '';
  points.forEach((point, index) => {
    const x = (index * step).toFixed(1);
    const y = (bottom - point * (bottom - top)).toFixed(1);
    line += `${index === 0 ? 'M' : 'L'}${x} ${y}`;
  });
  return { line, area: `${line}L${width.toFixed(1)} ${height.toFixed(1)}L0 ${height.toFixed(1)}Z` };
}

/**
 * The background trend line's motion. When the series changes, the line morphs from wherever it
 * is to the new shape on the number role, so it moves with the value's count; on first appearance
 * it grows up from the bottom. Under Reduce Motion, or with `animate` off, it lands at once.
 */
export function useMetricTrend({
  series,
  width,
  height,
  animate,
  motion: override,
}: {
  series: readonly number[] | undefined;
  width: number;
  height: number;
  animate: boolean;
  motion?: MotionOverride;
}) {
  const motion = useMotion('number', override);
  const points = useMemo(() => normalizeSeries(series ?? []), [series]);
  // A content key, so a new array with the same numbers doesn't restart the morph.
  const key = points.map((point) => point.toFixed(4)).join(',');
  const from = useSharedValue<number[]>(points.map(() => 0));
  const to = useSharedValue<number[]>(points);
  const progress = useSharedValue(0);
  const instant = !animate || motion.reduced;
  const { timing } = motion;
  useEffect(() => {
    const next = key ? key.split(',').map(Number) : [];
    // Start from the shape on screen right now, even mid-morph.
    from.set(blendPoints(from.get(), to.get(), progress.get()));
    to.set(next);
    progress.set(0);
    progress.set(instant ? 1 : withTiming(1, timing));
  }, [key, instant, timing, from, to, progress]);
  const lineProps = useAnimatedProps(() => ({
    d: trendPaths(blendPoints(from.get(), to.get(), progress.get()), width, height).line,
  }));
  const areaProps = useAnimatedProps(() => ({
    d: trendPaths(blendPoints(from.get(), to.get(), progress.get()), width, height).area,
  }));
  return { lineProps, areaProps, visible: points.length >= 2 };
}
