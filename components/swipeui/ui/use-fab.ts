// swipeui:fab@2.0.4
import { useAnimatedScrollHandler, useSharedValue, withSpring } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
/** UI-thread direction hysteresis; elastic overscroll is excluded from directional travel.
 * Returned progress can independently collapse and hide a FAB.
 * @param motionOverride Shared layout feel; defaults to the app feel.
 * @param threshold Positive directional travel before changing state; defaults to 24pt.
 */
export function useFabScroll(motionOverride?: MotionOverride, threshold = 24) {
  if (!Number.isFinite(threshold) || threshold <= 0)
    throw new RangeError('FAB threshold must be finite and positive');
  const { spring } = useMotion('layout', motionOverride);
  const progress = useSharedValue(0);
  const tracking = useSharedValue({ y: 0, travel: 0 });
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      const rawY = event.contentOffset.y;
      if (!Number.isFinite(rawY)) return;
      const start = -Math.max(0, event.contentInset?.top ?? 0);
      // Native top settling may finish at a fractional/elastic offset, without a zero event.
      if (rawY <= start + 1) {
        tracking.set({ y: start, travel: 0 });
        progress.set(withSpring(0, spring));
        return;
      }
      const content = event.contentSize?.height;
      const viewport = event.layoutMeasurement?.height;
      const end =
        Number.isFinite(content) && Number.isFinite(viewport) && viewport > 0
          ? Math.max(start, content - viewport + Math.max(0, event.contentInset?.bottom ?? 0))
          : Infinity;
      const y = Math.max(start, Math.min(end, rawY));
      // A spring back from outside these bounds is not a deliberate direction change.
      if (rawY !== y) {
        tracking.set({ y, travel: 0 });
        return;
      }
      const previous = tracking.get();
      const delta = y - Math.max(start, Math.min(end, previous.y));
      if (delta === 0) return;
      const travel =
        Math.sign(delta) === Math.sign(previous.travel) ? previous.travel + delta : delta;
      if (y <= start || travel < -threshold) progress.set(withSpring(0, spring));
      else if (travel > threshold) progress.set(withSpring(1, spring));
      tracking.set({ y, travel });
    },
  });
  return { onScroll, progress };
}
