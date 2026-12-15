// swipeui:use-ambient-motion@1.1.1
import { useEffect, useState } from 'react';
import { AppState, useWindowDimensions } from 'react-native';
import type { View } from 'react-native';
import {
  cancelAnimation,
  measure,
  useAnimatedReaction,
  useAnimatedRef,
  useFrameCallback,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
/** Shared ambient lifecycle. Measures viewport intersection at most four times a second on UI. */
export function useAmbientMotion(
  active = true,
  override?: MotionOverride,
  options?: {
    /** Constant angular velocity. @default false */ linear?: boolean;
    /** Playback rate. @default 1 */ speed?: number;
    /** Repeat count; -1 loops. @default -1 */ cycles?: number;
  },
) {
  const motion = useMotion('ambient', override);
  // The reaction below takes plain values only: the motion object's CSS easing can't be copied
  // to the UI thread.
  const { timing, fade } = motion;
  const ref = useAnimatedRef<View>();
  const phase = useSharedValue(0);
  const visible = useSharedValue(false);
  const sampled = useSharedValue(-Infinity);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setForeground(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  const enabled = active && foreground && !motion.reduced;
  const speed = options?.speed ?? 1;
  const cycles = options?.cycles ?? -1;
  const linear = options?.linear ?? false;
  const frame = useFrameCallback((info) => {
    if (info.timestamp - sampled.get() < 250) return;
    sampled.set(info.timestamp);
    const bounds = measure(ref);
    visible.set(
      Boolean(
        bounds &&
        bounds.pageY < height &&
        bounds.pageY + bounds.height > 0 &&
        bounds.pageX < width &&
        bounds.pageX + bounds.width > 0,
      ),
    );
  }, false);
  useEffect(() => {
    frame.setActive(enabled);
    return () => frame.setActive(false);
  }, [frame, enabled]);
  useAnimatedReaction(
    () => (enabled && visible.get() ? timing.duration / speed : active ? -1 : 0),
    (running, previous) => {
      if (running === previous) return;
      cancelAnimation(phase);
      if (running > 0)
        phase.set(
          withRepeat(
            withTiming(cycles === 1 || !linear ? 1 : phase.get() + 1, {
              ...timing,
              duration: running,
              ...(linear ? { easing: fade.easing } : {}),
            }),
            cycles,
            false,
          ),
        );
      else if (cycles !== 1 || running === 0) phase.set(0);
    },
  );
  useEffect(() => () => cancelAnimation(phase), [phase]);
  return { ref, phase, visible, reduced: motion.reduced };
}
