// swipeui:hold-to-confirm@2.0.1
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { ReduceMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useAsyncAction } from '@/components/swipeui/hooks/use-async-action';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
export type HoldOptions = {
  /** Called once per complete intentional hold; may return a promise. */
  onConfirm: () => void | Promise<void>;
  /** Safety threshold in milliseconds, independent of motion. @default 1000 */
  holdDuration?: number;
  /** Controlled completion; change back to false to allow another confirmation. @default undefined */
  confirmed?: boolean;
  /** Initial uncontrolled completion. @default false */
  defaultConfirmed?: boolean;
  /** Receives successful completion. @default undefined */
  onConfirmedChange?: (confirmed: boolean) => void;
  /** Show haptic detents while held. @default true */
  holdTicks?: boolean;
  /** Milliseconds between detents. @default 200 */
  tickInterval?: number;
  /** Minimum pending visibility in milliseconds. @default 450 */
  minPending?: number;
  /** Reports failed confirmation work. @default undefined */
  onError?: (error: unknown) => void;
  /** Prevent confirmation and cancel an active hold. @default false */
  disabled?: boolean;
  /** Global feedback or independent press/hold/result switches. @default true */
  haptics?:
    | boolean
    | {
        /** Impact at the start of a deliberate hold. @default true */
        press?: boolean;
        /** Selection detents during the hold. @default true */
        hold?: boolean;
        /** Success or error outcome notification. @default true */
        result?: boolean;
      };
  /** Motion feel; never shortens the safety threshold. @default app feel */
  motion?: MotionOverride;
};
/** Intent clock stays in refs; UI progress is meaningful even with reduced motion. */
export function useHoldToConfirm({
  onConfirm,
  holdDuration = 1000,
  confirmed: controlled,
  defaultConfirmed = false,
  onConfirmedChange,
  holdTicks = true,
  tickInterval = 200,
  minPending,
  onError,
  disabled = false,
  haptics = true,
  motion,
}: HoldOptions) {
  if (
    !Number.isFinite(holdDuration) ||
    holdDuration <= 0 ||
    !Number.isFinite(tickInterval) ||
    tickInterval <= 0
  )
    throw new RangeError('Hold clocks must be finite and positive');
  const [confirmed, setConfirmed] = useControllableState({
    value: controlled,
    defaultValue: defaultConfirmed,
    onChange: onConfirmedChange,
  });
  const [reader, setReader] = useState(false);
  const active = useRef(false),
    lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    ticks = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const progress = useSharedValue(confirmed ? 1 : 0);
  const { spring, reduced } = useMotion('morph', motion);
  const { timing } = useMotion('number', motion);
  const feedback = useHaptics(haptics !== false);
  const enabled = (part: 'press' | 'hold' | 'result') =>
    haptics !== false && (typeof haptics !== 'object' || haptics[part] !== false);
  const cancel = useCallback(() => {
    active.current = false;
    clearTimeout(timer.current);
    clearInterval(ticks.current);
    progress.set(reduced ? 0 : withSpring(0, spring));
  }, [progress, reduced, spring]);
  const action = useAsyncAction(
    async () => {
      await onConfirm();
    },
    {
      minPending,
      onSuccess: () => {
        setConfirmed(true);
        if (enabled('result')) feedback.notification('success');
        AccessibilityInfo.announceForAccessibility('Confirmed');
      },
      onError: (error) => {
        if (enabled('result')) feedback.notification('error');
        AccessibilityInfo.announceForAccessibility('Confirmation failed. Try again');
        onError?.(error);
      },
    },
  );
  const prior = useRef(confirmed);
  useEffect(() => {
    if (prior.current && !confirmed) {
      action.reset();
      progress.set(0);
    }
    prior.current = confirmed;
  }, [confirmed, action, progress]);
  useEffect(() => {
    let alive = true;
    // react-native-web reports a reader as enabled for every pointer user. The shortcut is native-only.
    if (Platform.OS !== 'web')
      void AccessibilityInfo.isScreenReaderEnabled().then((value) => {
        if (alive) setReader(value);
      });
    const readerChange =
      Platform.OS !== 'web'
        ? AccessibilityInfo.addEventListener('screenReaderChanged', setReader)
        : undefined;
    const background = AppState.addEventListener('change', (value) => {
      if (value !== 'active') cancel();
    });
    const blur = Platform.OS === 'android' ? AppState.addEventListener('blur', cancel) : undefined;
    return () => {
      alive = false;
      readerChange?.remove();
      background.remove();
      blur?.remove();
      cancel();
    };
  }, [cancel]);
  useEffect(() => {
    cancel();
    return cancel;
  }, [disabled, confirmed, holdDuration, tickInterval, holdTicks, haptics, cancel]);
  const confirm = async () => {
    if (disabled || confirmed || lock.current) return;
    lock.current = true;
    cancel();
    progress.set(1);
    try {
      await action.run();
    } finally {
      lock.current = false;
    }
  };
  const begin = () => {
    if (disabled || reader || confirmed || lock.current) return;
    cancel();
    active.current = true;
    if (enabled('press')) feedback.impact();
    // This duration represents deliberate hold time, not decorative motion.
    progress.set(
      withTiming(1, { ...timing, duration: holdDuration, reduceMotion: ReduceMotion.Never }),
    );
    if (holdTicks)
      ticks.current = setInterval(() => {
        if (active.current && enabled('hold')) feedback.selection();
      }, tickInterval);
    timer.current = setTimeout(() => {
      if (active.current) void confirm();
    }, holdDuration);
  };
  return { progress, status: action.status, confirmed, reader, begin, cancel, confirm };
}
