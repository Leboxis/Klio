// swipeui:metric-card@2.4.0
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { useId, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { I18nManager, View } from 'react-native';
import type { GestureResponderEvent, LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { cva } from 'class-variance-authority';
import { useReduceTransparency } from '@/components/swipeui/hooks/use-reduce-transparency';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { AnimatedCounter } from '@/components/swipeui/ui/animated-counter';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { useMetricTrend } from '@/components/swipeui/card/use-metric-trend';

export {
  TREND_MIN_SPAN,
  TREND_POINTS,
  blendPoints,
  normalizeSeries,
  trendPaths,
  useMetricTrend,
} from '@/components/swipeui/card/use-metric-trend';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Which way the metric moved. It tints the chip and is never inferred from the sign. */
export type MetricTrend = 'up' | 'down' | 'neutral';
export type MetricCardSurface = 'raised' | 'outline' | 'filled';

export const metricCardVariants = cva('min-w-0 max-w-full rounded-sheet bg-card p-6', {
  variants: {
    surface: {
      raised: 'border border-border/50 shadow-raised',
      outline: 'border border-border',
      filled: 'bg-muted',
    },
  },
  defaultVariants: { surface: 'raised' },
});

/** The chip's soft tint and text colour for each trend, from theme tokens. */
export const METRIC_TREND_CLASSES: Record<MetricTrend, { chip: string; text: string }> = {
  up: { chip: 'bg-success/15', text: 'text-success' },
  down: { chip: 'bg-destructive/15', text: 'text-destructive' },
  neutral: { chip: 'bg-muted', text: 'text-muted-foreground' },
};

export type MetricCardProps = {
  /** What the number measures, in muted text at the top start. */
  title: string;
  /**
   * The value. A number is formatted with `locale` and `precision` and counts to each new value;
   * a string is shown exactly as you pass it (you format money, units and abbreviations).
   */
  value: number | string;
  /** The change, exactly as it should read in the chip, such as "−2.1%" or "+340". */
  change?: string;
  /** Which way it moved: tints the chip green, red or grey. Never inferred from a minus sign. @default 'neutral' */
  trend?: MetricTrend;
  /**
   * How screen readers hear the trend word before the change. The sign is dropped after a word, so
   * "−2.1%" with `down` reads "down 2.1%". @default { up: 'up', down: 'down', neutral: '' }
   */
  trendLabels?: Partial<Record<MetricTrend, string>>;
  /** A muted line under the value, such as "Compared with the last 90 days". */
  description?: string;
  /** Shows the change as a chip at the top end. @default true when `change` is set */
  chip?: boolean;
  /**
   * Numeric values count from the previous value on the number role. Strings always swap at once,
   * and Reduce Motion shows the new value at once. @default true
   */
  animateValue?: boolean;
  /** Decimal places for a numeric value, from 0 to 6. @default 0 */
  precision?: number;
  /** Number locale for a numeric value. @default the device locale */
  locale?: string;
  /**
   * The metric's history, oldest first, such as one value per day of the range. It's drawn as a
   * trend line behind the card's content, edge to edge, scaled so its lowest value sits near the
   * bottom and its highest near the top. Pass the new range's numbers to morph the line.
   */
  series?: readonly number[];
  /** Draws the trend line behind the content. @default true when `series` has two or more numbers */
  trendLine?: boolean;
  /** A soft wash under the trend line, fading toward the bottom. Off under Reduce Transparency. @default true */
  trendLineFill?: boolean;
  /**
   * The line grows in on first appearance and morphs to each new series with the value's count.
   * Reduce Motion shows the new line at once. @default true
   */
  animateTrendLine?: boolean;
  /** Your own small chart under the description; decorative and hidden from screen readers. */
  sparkline?: ReactNode;
  /**
   * A decorative layer behind the text and above the card fill (solid or Glass), clipped to the
   * card and aligned to its bottom, such as a full-width background Sparkline. Hidden from screen
   * readers and touches pass through. @default undefined
   */
  backdrop?: ReactNode;
  /** Content under everything else, such as a View report button; it keeps its own focus. */
  footer?: ReactNode;
  /** Surface treatment. `raised` adds the deeper layered shadow and a hairline. @default 'raised' */
  surface?: MetricCardSurface;
  /** Decorative replacement for the card fill. It receives the card’s bounds. @default undefined */
  surfaceBackground?: ReactElement;
  /** Opens the metric's detail. Without it the card is a static surface. */
  onPress?: (event: GestureResponderEvent) => void;
  /** Prevents pressing and dims the card. @default false */
  disabled?: boolean;
  /** A light haptic tap when pressed. @default true */
  haptics?: boolean;
  /** Motion for the press and the value's count. @default the app's feel */
  motion?: MotionOverride;
  /** What a screen reader announces. @default the title, value, change and description, joined */
  accessibilityLabel?: string;
  /** Says what pressing does, such as "Opens the users report". */
  accessibilityHint?: string;
  /** Classes merged over the card. */
  className?: string;
  /** Native style escape hatch for the card. */
  style?: StyleProp<ViewStyle>;
  /** Root identifier; parts add `-chip`, `-value`, `-description` and `-trend`. */
  testID?: string;
};

const TREND_TOKEN: Record<MetricTrend, `--color-${string}`> = {
  up: '--color-success',
  down: '--color-destructive',
  neutral: '--color-muted-foreground',
};

/**
 * The background trend line: the series drawn edge to edge behind the content, tinted by the
 * trend, with an optional soft wash under it. Mirrors in right-to-left layouts so time still
 * runs toward the reading end.
 */
function TrendLine({
  series,
  trend,
  fill,
  animate,
  motion,
  testID,
}: {
  series: readonly number[];
  trend: MetricTrend;
  fill: boolean;
  animate: boolean;
  motion?: MotionOverride;
  testID?: string;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const id = `mc${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const color = useCSSVariable(TREND_TOKEN[trend]);
  const stroke = typeof color === 'string' ? color : undefined;
  const reduceTransparency = useReduceTransparency();
  const trendLine = useMetricTrend({
    series,
    width: size.width,
    height: size.height,
    animate,
    motion,
  });
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-0 overflow-hidden rounded-sheet ios:border-continuous"
      style={I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
      onLayout={onLayout}
      testID={testID}
    >
      {size.width > 0 && trendLine.visible ? (
        <Svg width={size.width} height={size.height} accessible={false}>
          {fill && !reduceTransparency ? (
            <>
              <Defs>
                <LinearGradient id={id} x1={0} y1={0} x2={0} y2={1}>
                  <Stop offset="0" stopColor={stroke} stopOpacity={0.16} />
                  <Stop offset="1" stopColor={stroke} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <AnimatedPath animatedProps={trendLine.areaProps} fill={`url(#${id})`} />
            </>
          ) : null}
          <AnimatedPath
            animatedProps={trendLine.lineProps}
            fill="none"
            stroke={stroke}
            strokeOpacity={0.55}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/** The number as the card shows it: grouped by locale with a fixed number of decimals. */
export function formatMetricValue(value: number, precision = 0, locale?: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(value);
}

/** The change as spoken: the trend word, then the change without its leading sign. */
export function spokenChange(
  change: string,
  trend: MetricTrend,
  labels: Partial<Record<MetricTrend, string>> = {},
): string {
  const word = { up: 'up', down: 'down', neutral: '', ...labels }[trend];
  if (!word) return change;
  return `${word} ${change.replace(/^[+−–-]\s*/, '')}`;
}

/**
 * A key number with its trend: the title at the top start, a tinted trend chip at the top end, a
 * very large value that counts to each new number, and a muted description, over an optional
 * trend line of the metric's history that morphs with each range. Put range controls,
 * such as a 7D / 30D / 90D segmented control, outside the card.
 *
 * @example
 * <MetricCard title="Quarterly active users" value={21870} change="−2.1%" trend="down" description="Compared with the last 90 days" />
 */
export function MetricCard({
  title,
  value,
  change,
  trend = 'neutral',
  trendLabels,
  description,
  chip,
  animateValue = true,
  precision = 0,
  locale,
  series,
  trendLine,
  trendLineFill = true,
  animateTrendLine = true,
  sparkline,
  backdrop,
  footer,
  surface = 'raised',
  surfaceBackground,
  onPress,
  disabled = false,
  haptics = true,
  motion,
  accessibilityLabel,
  accessibilityHint,
  className,
  style,
  testID,
}: MetricCardProps) {
  if (!Number.isInteger(precision) || precision < 0 || precision > 6)
    throw new RangeError('MetricCard precision must be a whole number from 0 to 6.');
  const numeric = typeof value === 'number';
  const shown = numeric ? formatMetricValue(value, precision, locale) : value;
  const showChip = (chip ?? Boolean(change)) && Boolean(change);
  const tint = METRIC_TREND_CLASSES[trend];
  const label =
    accessibilityLabel ??
    [title, shown, change ? spokenChange(change, trend, trendLabels) : undefined, description]
      .filter(Boolean)
      .join(', ');
  const valueClass = 'font-display text-large-title font-semibold text-foreground';
  // A footer may hold its own buttons, so the details become the card's element instead.
  const grouped = !footer;
  const glass = useThemeSurface('card', 'rounded-sheet');
  const fill = surfaceBackground ?? glass;
  const customFill = fill != null && !(onPress && disabled);
  const showTrendLine = (trendLine ?? true) && (series?.length ?? 0) >= 2;

  const details = (
    <>
      <View className="flex-row items-start justify-between gap-3">
        <Text className="min-w-0 flex-1 text-callout text-muted-foreground">{title}</Text>
        {showChip ? (
          <View
            className={cn('rounded-full px-3 py-1', tint.chip)}
            testID={testID ? `${testID}-chip` : undefined}
          >
            <Text className={cn('text-footnote font-semibold', tint.text)}>{change}</Text>
          </View>
        ) : null}
      </View>
      <View className="mt-6" testID={testID ? `${testID}-value` : undefined}>
        {numeric && animateValue ? (
          <AnimatedCounter
            value={value}
            precision={precision}
            locale={locale}
            motion={motion}
            textClassName={valueClass}
          />
        ) : (
          <Text className={valueClass}>{shown}</Text>
        )}
      </View>
      {description ? (
        <Text
          className="mt-2 text-subheadline text-muted-foreground"
          testID={testID ? `${testID}-description` : undefined}
        >
          {description}
        </Text>
      ) : null}
    </>
  );

  const body = (
    <>
      {customFill ? (
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={cn('absolute inset-0 overflow-hidden', 'rounded-sheet')}
          testID={testID ? `${testID}-background` : undefined}
        >
          {fill}
        </View>
      ) : null}
      {backdrop ? (
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute inset-0 justify-end overflow-hidden rounded-sheet"
          testID={testID ? `${testID}-backdrop` : undefined}
        >
          {backdrop}
        </View>
      ) : null}
      {showTrendLine && series ? (
        <TrendLine
          series={series}
          trend={trend}
          fill={trendLineFill}
          animate={animateTrendLine}
          motion={motion}
          testID={testID ? `${testID}-trend` : undefined}
        />
      ) : null}
      {grouped ? (
        details
      ) : (
        <View accessible accessibilityLabel={label}>
          {details}
        </View>
      )}
      {sparkline ? (
        <View
          className="mt-4"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {sparkline}
        </View>
      ) : null}
      {footer ? <View className="mt-4">{footer}</View> : null}
    </>
  );

  const classes = cn(
    metricCardVariants({ surface: customFill ? null : surface }),
    customFill && 'bg-transparent',
    className,
  );
  if (!onPress)
    return (
      <View
        accessible={grouped}
        accessibilityLabel={grouped ? label : undefined}
        className={classes}
        style={style}
        testID={testID}
      >
        {body}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      haptics={haptics}
      motion={motion}
      accessible={grouped}
      accessibilityLabel={grouped ? label : undefined}
      accessibilityHint={accessibilityHint}
      className={classes}
      style={style}
      testID={testID}
    >
      {body}
    </Pressable>
  );
}
