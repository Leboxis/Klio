// swipeui:usage-meter@4.1.0
import { useState } from 'react';
import { I18nManager, View } from 'react-native';
import { Badge } from '@/components/swipeui/ui/badge';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { SlotText } from '@/components/swipeui/ui/slot-text';
import { cn } from '@/components/swipeui/lib/cn';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { useMotionValue } from '@/components/swipeui/lib/use-motion-value';
import { Text } from '@/components/swipeui/ui/text';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
export type UsageSegment = {
  /** Stable category identifier. */
  id: string;
  /** Human-readable category name. */
  label: string;
  /** Non-negative usage in the same unit as limit. */
  value: number;
};
export type UsageMeterProps = {
  /** Animate changing values. @default true */ animateValue?: boolean;
  /** Animate segment proportions. @default true */ animateSegments?: boolean;
  /** Crossfade the allowance tag when its state changes. @default true */
  animateStatus?: boolean;
  /** Show the written category breakdown. @default true */
  showLegend?: boolean;
  /** Allow direct bar inspection; the legend remains independent. @default true */ inspectBar?: boolean;
  /** Card or transparent surface. @default 'elevated' */
  appearance?: 'elevated' | 'transparent';
  /** Enable category inspection without modifying usage. @default true */
  interactive?: boolean;
  /** Controlled inspected category; null shows the total. @default undefined */
  selectedSegment?: string | null;
  /** Initial inspected category. @default null */
  defaultSelectedSegment?: string | null;
  /** Category selection intent. */
  onSelectedSegmentChange?: (id: string | null) => void;
  /** Translated allowance statuses. */
  messages?: {
    within?: string;
    near?: string;
    exceeded?: string;
    allowance?: (limit: string, unit: string) => string;
    category?: (label: string, value: string, percentage: string) => string;
  };
  /** Named allowance. */
  label: string;
  /** Positive allowance. */
  limit: number;
  /** Ordered contributions; labels carry meaning beyond colour. */
  segments: readonly UsageSegment[];
  /** Formatted unit suffix, such as 'GB'. @default '' */
  unit?: string;
  /** Locale for numeric labels. */
  locale?: string;
  /** Warning fraction. @default 0.9 */
  warningAt?: number;
  /** Shared number feel. */
  motion?: MotionOverride;
  /** Action haptics. @default true */
  haptics?: boolean;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
const COLORS = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5'] as const;
function UsageSlice({
  fraction,
  index,
  motion,
  dimmed,
  animate,
}: {
  dimmed?: boolean;
  fraction: number;
  index: number;
  motion?: MotionOverride;
  animate: boolean;
}) {
  const progress = useMotionValue(fraction, 'number', animate ? motion : 'none');
  const fill = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(1, progress.get())) * 100}%`,
  }));
  return (
    <Animated.View
      className={cn(COLORS[index % COLORS.length], dimmed && 'opacity-40')}
      style={fill}
    />
  );
}
/** Written category breakdown and total progress expose near-limit and exceeded states without colour dependence. */
export function UsageMeter({
  animateValue = true,
  animateSegments = true,
  animateStatus = true,
  showLegend = true,
  inspectBar = true,
  label,
  appearance = 'elevated',
  interactive = true,
  selectedSegment,
  defaultSelectedSegment = null,
  onSelectedSegmentChange,
  messages,
  limit,
  segments,
  unit = '',
  locale,
  warningAt = 0.9,
  motion,
  haptics = true,
  className,
  style,
  testID,
}: UsageMeterProps) {
  if (
    !Number.isFinite(limit) ||
    limit <= 0 ||
    !Number.isFinite(warningAt) ||
    warningAt < 0 ||
    warningAt > 1 ||
    segments.some((segment) => !Number.isFinite(segment.value) || segment.value < 0)
  )
    throw new RangeError(
      'UsageMeter requires a positive finite limit and non-negative contributions.',
    );
  const [barWidth, setBarWidth] = useState(0);
  const statusMotion = useMotion('morph', motion);
  const [selected, select] = useControllableState({
    value: selectedSegment,
    defaultValue: defaultSelectedSegment,
    onChange: onSelectedSegmentChange,
  });
  if (new Set(segments.map((segment) => segment.id)).size !== segments.length)
    throw new RangeError('UsageMeter needs unique category IDs.');
  const inspected = segments.find((segment) => segment.id === selected);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
  const state = total > limit ? 'exceeded' : total / limit >= warningAt ? 'near' : 'within';
  const status =
    messages?.[state] ??
    { exceeded: 'Limit exceeded', near: 'Near limit', within: 'Within allowance' }[state];
  const tint = { exceeded: 'destructive', near: 'warning', within: 'success' } as const;
  const statusTransition = animateStatus && !statusMotion.reduced;
  const glass = useThemeSurface('card', 'rounded-card', appearance === 'elevated');
  return (
    <View
      className={cn(
        'relative p-5',
        appearance === 'elevated' && 'rounded-card shadow-raised',
        appearance === 'elevated' && !glass && 'bg-card',
        className,
      )}
      style={style}
      testID={testID}
    >
      {glass}
      <View className="gap-2">
        <View className="flex-row flex-wrap items-start gap-x-3 gap-y-2">
          <Text className="min-w-0 flex-1 basis-24 text-subheadline font-semibold text-muted-foreground">
            {label}
          </Text>
          <View
            accessibilityLiveRegion="polite"
            className="relative ms-auto max-w-full"
            testID={testID ? `${testID}-status` : undefined}
          >
            <LayoutAnimationConfig skipEntering skipExiting>
              <Animated.View
                key={state}
                entering={
                  statusTransition ? FadeIn.duration(statusMotion.fade.duration) : undefined
                }
                exiting={
                  statusTransition ? FadeOut.duration(statusMotion.fade.duration) : undefined
                }
              >
                <Badge soft variant={tint[state]} className="rounded-full px-2.5 py-1">
                  {status}
                </Badge>
              </Animated.View>
            </LayoutAnimationConfig>
          </View>
        </View>
        <View className="flex-row flex-wrap items-baseline gap-2">
          <SlotText
            wrap
            text={format.format(inspected?.value ?? total)}
            motion={animateValue ? motion : 'none'}
            textClassName="font-display text-title-1 font-semibold"
          />
          {unit ? <Text className="text-subheadline text-muted-foreground">{unit}</Text> : null}
        </View>
        <Text className="text-footnote text-muted-foreground">
          {inspected
            ? `${inspected.label} · ${percent.format(inspected.value / limit)}`
            : (messages?.allowance?.(format.format(limit), unit) ??
              `of ${format.format(limit)} ${unit}`.trim())}
        </Text>
        <Pressable
          disabled={!interactive || !inspectBar}
          haptics={haptics}
          motion={motion}
          accessibilityRole="progressbar"
          accessibilityLabel={`${label}: ${status}`}
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(Math.min(1, total / limit) * 100),
            text: status,
          }}
          className="min-h-11 justify-center disabled:opacity-100"
          testID={testID ? `${testID}-bar` : undefined}
          onPress={(event) => {
            const target = event.nativeEvent.locationX;
            // Layout is captured on the bar, not inferred from a device width.
            const fraction = Number.isFinite(target)
              ? Math.max(0, Math.min(1, target / Math.max(1, barWidth)))
              : 1;
            const ratio = I18nManager.isRTL ? 1 - fraction : fraction;
            let accumulated = 0;
            const slice = segments.find((segment) => {
              accumulated += segment.value / Math.max(limit, total);
              return segment.value > 0 && ratio <= accumulated;
            });
            select(slice?.id ?? null);
          }}
        >
          <View
            onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID={testID ? `${testID}-track` : undefined}
            className="h-2.5 flex-row overflow-hidden rounded-full bg-muted"
          >
            {segments.map((segment, index) => (
              <UsageSlice
                key={segment.id}
                fraction={segment.value / Math.max(limit, total)}
                index={index}
                motion={motion}
                animate={animateSegments}
                dimmed={Boolean(inspected && inspected.id !== segment.id)}
              />
            ))}
          </View>
        </Pressable>
        {showLegend &&
          segments.map((segment, index) => (
            <Pressable
              key={segment.id}
              disabled={!interactive}
              haptics={haptics}
              accessibilityLabel={
                messages?.category?.(
                  segment.label,
                  `${format.format(segment.value)} ${unit}`.trim(),
                  percent.format(segment.value / limit),
                ) ??
                `${segment.label}, ${format.format(segment.value)} ${unit}, ${percent.format(segment.value / limit)} of allowance`
              }
              accessibilityState={{ selected: selected === segment.id }}
              onPress={() => select(selected === segment.id ? null : segment.id)}
              motion={motion}
              className={cn(
                'min-h-11 flex-row flex-wrap content-center items-center justify-between gap-2 rounded-control px-2 disabled:opacity-100',
                selected === segment.id && 'bg-foreground/5',
              )}
            >
              <View className="min-w-0 flex-1 flex-row items-center gap-2">
                <View className={`size-2 rounded-full ${COLORS[index % COLORS.length]}`} />
                <Text className="min-w-0 shrink text-subheadline">{segment.label}</Text>
              </View>
              <Text className="text-subheadline text-muted-foreground">
                {format.format(segment.value)} {unit}
              </Text>
            </Pressable>
          ))}
      </View>
    </View>
  );
}
