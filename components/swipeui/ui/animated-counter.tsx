// swipeui:animated-counter@1.1.2
import { useEffect, useMemo, useRef } from 'react';
import { TextInput, View } from 'react-native';
import { MAX_FONT_SIZE_MULTIPLIER } from '@/components/swipeui/lib/tokens';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import { withUniwind } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotionValue } from '@/components/swipeui/lib/use-motion-value';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { createCounterFormat, formatCounter } from '@/components/swipeui/ui/counter-format';
import type { CounterNumberStyle } from '@/components/swipeui/ui/counter-format';
export type { CounterNumberStyle } from '@/components/swipeui/ui/counter-format';
const AnimatedInput = withUniwind(Animated.createAnimatedComponent(TextInput));
export type AnimatedCounterProps = {
  /** Numeric target; use SlotText for exact preformatted money or identifiers. */
  value: number;
  /** Decimal places, from 0 to 6. @default 0 */
  precision?: number;
  /** Number style. Compact counts only within the same locale unit; unit changes hold the previous display then snap at the end. @default 'decimal' */
  format?: CounterNumberStyle;
  /** ISO currency code, required for currency format. @default undefined */
  currency?: string;
  /** Text before the formatted value, also included in the spoken label. @default '' */
  prefix?: string;
  /** Text after the formatted value, also included in the spoken label. @default '' */
  suffix?: string;
  /** Number locale. @default device locale */
  locale?: string;
  /** Locale grouping. @default true */
  useGrouping?: boolean;
  /** Spoken purpose prepended to the target value. */
  label?: string;
  /** Shared interruptible number feel. */
  motion?: MotionOverride;
  /** Root classes. */
  className?: string;
  /** Text role classes. @default 'font-mono text-title-1' */
  textClassName?: string;
  /** Native root layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** UI-thread counting and text updates; accessibility always exposes the final target rather than intermediate frames. */
export function AnimatedCounter({
  value,
  precision = 0,
  format = 'decimal',
  currency,
  prefix = '',
  suffix = '',
  locale,
  useGrouping = true,
  label,
  motion,
  className,
  textClassName = 'font-mono text-title-1',
  style,
  testID,
}: AnimatedCounterProps) {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    throw new RangeError('AnimatedCounter value must be finite and within the safe numeric range.');
  const resolved = useMemo(
    () => createCounterFormat(locale, precision, useGrouping, { format, currency, target: value }),
    [locale, precision, useGrouping, format, currency, value],
  );
  const target = prefix + formatCounter(value, resolved) + suffix;
  const previous = useRef({ resolved, target });
  const frameFormat = useSharedValue(resolved);
  const hold = useSharedValue(false);
  const heldText = useSharedValue(target);
  useEffect(() => {
    const before = previous.current;
    const compatible =
      before.resolved.scale === resolved.scale &&
      before.resolved.positivePrefix === resolved.positivePrefix &&
      before.resolved.positiveSuffix === resolved.positiveSuffix &&
      before.resolved.negativePrefix === resolved.negativePrefix &&
      before.resolved.negativeSuffix === resolved.negativeSuffix;
    heldText.set(before.target);
    hold.set(format === 'compact' && !compatible);
    frameFormat.set(resolved);
    previous.current = { resolved, target };
  }, [resolved, target, format, heldText, hold, frameFormat]);
  const progress = useMotionValue(value, 'number', motion);
  const animatedProps = useAnimatedProps(() => ({
    text:
      hold.get() && progress.get() !== value
        ? heldText.get()
        : prefix + formatCounter(progress.get(), frameFormat.get()) + suffix,
    defaultValue: target,
  }));
  return (
    <View
      accessible
      accessibilityLabel={label ? `${label}: ${target}` : target}
      className={className}
      style={style}
      testID={testID}
    >
      <AnimatedInput
        maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.text}
        testID={testID ? `${testID}-value` : undefined}
        editable={false}
        caretHidden
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        defaultValue={target}
        animatedProps={animatedProps}
        className={cn('text-foreground', textClassName)}
        style={{ padding: 0, fontVariant: ['tabular-nums'] }}
      />
    </View>
  );
}
