// swipeui:field@2.5.0
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { TextInputProps, TextStyle } from 'react-native';
import { useSharedValue, withSpring, withTiming, ReduceMotion } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride, MotionRole } from '@/components/swipeui/lib/motion';

// Read from TextInput's own props: React Native 0.86 types blur as `BlurEvent`,
// 0.88 as `TextInputFocusEvent`, so a fixed import breaks one of the supported SDKs.
type FocusEvent = Parameters<NonNullable<TextInputProps['onFocus']>>[0];
type BlurEvent = Parameters<NonNullable<TextInputProps['onBlur']>>[0];

export type UseFieldFocusOptions = {
  /** A disabled field never reports focus. */
  disabled?: boolean;
  /** Called after focus is recorded. */
  onFocus?: (event: FocusEvent) => void;
  /** Called after blur is recorded. */
  onBlur?: (event: BlurEvent) => void;
};

/** Tracks whether an input is focused and returns the handlers to spread onto it. */
export function useFieldFocus({ disabled = false, onFocus, onBlur }: UseFieldFocusOptions = {}) {
  const [focused, setFocused] = useState(false);
  return {
    focused: focused && !disabled,
    handlers: {
      onFocus: (event: FocusEvent) => {
        setFocused(true);
        onFocus?.(event);
      },
      onBlur: (event: BlurEvent) => {
        setFocused(false);
        onBlur?.(event);
      },
    },
  };
}

/**
 * On the web, removes the browser's own focus outline while the field draws its ring, so
 * there is one focus indicator. Native platforms have no outline.
 */
export function webInputStyle(ringShown: boolean): TextStyle | undefined {
  return Platform.OS === 'web' && ringShown ? WEB_NO_OUTLINE : undefined;
}

// React Native's types omit `none`, but the browser's `auto` focus ring ignores a zero width.
const WEB_NO_OUTLINE = { outlineStyle: 'none', outlineWidth: 0 } as unknown as TextStyle;

/**
 * Counts errors: the number goes up once each time a new, non-empty error arrives, and never
 * for the error present at mount. Shakes and error haptics follow the count.
 */
export function useErrorPulse(error: string | undefined): number {
  const [seen, setSeen] = useState({ error, pulse: 0 });
  if (seen.error !== error) {
    const next = { error, pulse: error ? seen.pulse + 1 : seen.pulse };
    setSeen(next);
    return next.pulse;
  }
  return seen.pulse;
}

/**
 * A 0–1 value that follows `target` on a motion role. Under Reduce Motion it cross-fades on the
 * short fade timing instead of travelling, so opacity changes stay visible.
 */
export function useFieldProgress(target: number, role: MotionRole, override?: MotionOverride) {
  const motion = useMotion(role, override);
  const value = useSharedValue(target);
  useEffect(() => {
    value.set(
      motion.reduced
        ? withTiming(target, { ...motion.fade, reduceMotion: ReduceMotion.Never })
        : withSpring(target, motion.spring),
    );
  }, [target, motion, value]);
  return value;
}
