// swipeui:fade-in-view@1.2.0
import type { ReactNode } from 'react';
import { I18nManager, useWindowDimensions } from 'react-native';
import type { ScrollView, View, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useAnimatedReaction,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import type { AnimatedRef, SharedValue } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
export { useFadeInViewScroll } from '@/components/swipeui/ui/use-fade-in-view-scroll';
export type FadeInViewProps = {
  /** Shared parent scroll offset; drives UI measurements without JS scroll state. */
  scrollY: SharedValue<number>;
  /** Ref of a nested scroll viewport. Omit for a full-window scroll. @default undefined */
  viewportRef?: AnimatedRef<ScrollView>;
  /** Content remains in layout and in the accessibility tree. */
  children: ReactNode;
  /** Fraction of the viewport used as a reveal ramp. @default 0.15 */
  threshold?: number;
  /** Keep revealed after first fully visible. @default true */
  once?: boolean;
  /** Logical entrance edge; bottom preserves the original 16pt rise. @default 'bottom' */
  from?: 'bottom' | 'start' | 'end' | 'none';
  /** Nonnegative travel in points. @default 16 */
  distance?: number;
  /** Nonnegative delay in milliseconds after entry starts. Ignored with once=false. @default 0 */
  delay?: number;
  /** Shared feel; Reduce Motion makes content immediately visible. */
  motion?: MotionOverride;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** Scroll-linked opacity/travel use a separate untransformed measurement wrapper, preventing feedback loops. */
export function FadeInView({
  scrollY,
  viewportRef,
  children,
  threshold = 0.15,
  once = true,
  from = 'bottom',
  distance = 16,
  delay = 0,
  motion: override,
  className,
  style,
  testID,
}: FadeInViewProps) {
  const ref = useAnimatedRef<View>();
  const seen = useSharedValue(false);
  const { height } = useWindowDimensions();
  const motion = useMotion('list', override);
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1)
    throw new RangeError('FadeInView threshold must be in (0, 1].');
  if (!Number.isFinite(distance) || distance < 0)
    throw new RangeError('FadeInView distance must be nonnegative and finite.');
  if (!Number.isFinite(delay) || delay < 0)
    throw new RangeError('FadeInView delay must be nonnegative and finite.');
  const rtl = I18nManager.isRTL;
  const opacity = useSharedValue(1);
  const started = useSharedValue(false);
  const gate = useSharedValue(once && delay > 0 ? 0 : 1);
  useAnimatedReaction(
    () => {
      scrollY.get();
      if (motion.reduced) return 1;
      const bounds = measure(ref);
      const viewport = viewportRef ? measure(viewportRef) : undefined;
      if (!bounds || (viewportRef && !viewport)) return -1;
      const viewportHeight = viewport?.height ?? height;
      if (viewportHeight <= 0) return -1;
      const bottom = (viewport?.pageY ?? 0) + viewportHeight;
      return Math.max(0, Math.min(1, (bottom - bounds.pageY) / (viewportHeight * threshold)));
    },
    (progress) => {
      if (progress < 0) return;
      if (motion.reduced) {
        opacity.set(1);
        gate.set(1);
        return;
      }
      if (!once) {
        opacity.set(progress);
        return;
      }
      if (progress === 1) seen.set(true);
      opacity.set(seen.get() ? 1 : progress);
      if (!started.get() && progress > 0) {
        started.set(true);
        gate.set(delay > 0 ? withDelay(delay, withTiming(1, motion.timing)) : 1);
      }
    },
  );
  const reveal = useAnimatedStyle(() => {
    const visible = opacity.get() * (once ? gate.get() : 1);
    return {
      opacity: visible,
      transform:
        motion.reduced || from === 'none'
          ? []
          : from === 'bottom'
            ? [{ translateY: (1 - visible) * distance }]
            : [
                {
                  translateX:
                    (1 - visible) * distance * (from === 'start' ? -1 : 1) * (rtl ? -1 : 1),
                },
              ],
    };
  });
  return (
    <Animated.View ref={ref} className={className} style={style} testID={testID}>
      <Animated.View testID={testID ? `${testID}-content` : undefined} style={reveal}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}
