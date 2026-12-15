// swipeui:progress@3.0.0
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { Text } from '@/components/swipeui/ui/text';
import { useMotionValue } from '@/components/swipeui/lib/use-motion-value';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
import { useAmbientMotion } from '@/components/swipeui/hooks/use-ambient-motion';
export type ProgressProps = {
  /** Rainbow finish on segmented progress. @default true */
  completionEffect?: boolean;
  /** Pulse the completed colours. @default true */
  completionPulse?: boolean;
  /** Repeat the finish wave while complete. @default false */
  completionLoop?: boolean;
  /** Caller viewability override for ambient motion. @default true */
  active?: boolean;
  /** Fraction complete, clamped to 0–1. */
  value: number;
  /** Shape. @default 'linear' */
  variant?: 'linear' | 'circular' | 'segmented';
  /** Segment count, integer 1–40. @default 5 */
  segments?: number;
  /** Circle diameter in points. @default 64 */
  size?: number;
  /** Spoken purpose. @default 'Progress' */
  label?: string;
  /** Show numeric completion beside the track. @default false */
  showValue?: boolean;
  /** Shared number motion. */
  motion?: MotionOverride;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
function Segment({
  index,
  count,
  progress,
  wave,
  complete,
  colors,
  pulse,
}: {
  wave: ReturnType<typeof useMotionValue>;
  complete: boolean;
  colors: string[];
  pulse: boolean;
  index: number;
  count: number;
  progress: ReturnType<typeof useMotionValue>;
}) {
  const fill = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(1, progress.get() * count - index)) * 100}%`,
  }));
  const rainbow = useAnimatedStyle(() => {
    const t = (wave.get() + index / count) % 1;
    return {
      backgroundColor: interpolateColor(t, [0, 0.25, 0.5, 0.75, 1], colors),
      opacity: wave.get() >= 1 ? 0 : pulse ? 0.65 + 0.35 * Math.sin(t * Math.PI) : 1,
    };
  });
  return (
    <View className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
      <Animated.View className="h-full rounded-full bg-primary" style={fill} />
      {complete ? (
        <Animated.View className="absolute inset-0 rounded-full" style={rainbow} />
      ) : null}
    </View>
  );
}
/** Determinate progress whose linear fill, SVG stroke or segments animate on UI. */
export function Progress({
  value,
  completionEffect = true,
  completionPulse = true,
  completionLoop = false,
  active = true,
  variant = 'linear',
  segments = 5,
  size = 64,
  label = 'Progress',
  showValue,
  motion,
  className,
  style,
  testID,
}: ProgressProps) {
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(size) ||
    size < 24 ||
    !Number.isInteger(segments) ||
    segments < 1 ||
    segments > 40
  )
    throw new RangeError('Progress requires a finite value, size >= 24 and 1–40 segments.');
  const clamped = Math.max(0, Math.min(1, value));
  const progress = useMotionValue(clamped, 'number', motion);
  const {
    ref: ambientRef,
    phase,
    reduced,
  } = useAmbientMotion(
    active && variant === 'segmented' && clamped === 1 && completionEffect,
    motion,
    { linear: true, cycles: completionLoop ? -1 : 1 },
  );
  const rainbowColors = useCSSVariable([
    '--color-info',
    '--color-success',
    '--color-warning',
    '--color-chart-5',
    '--color-info',
  ]).map(String);
  const fill = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(1, progress.get())) * 100}%`,
  }));
  const circle = useAnimatedProps(() => ({
    strokeDashoffset: 2 * Math.PI * 26 * (1 - Math.max(0, Math.min(1, progress.get()))),
  }));
  const colors = useCSSVariable(['--color-primary', '--color-muted']);
  return (
    <View
      ref={ambientRef}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      className={cn('gap-2', className)}
      style={style}
      testID={testID}
    >
      {variant === 'circular' ? (
        <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
          <Circle cx={32} cy={32} r={26} fill="none" stroke={String(colors[1])} strokeWidth={6} />
          <AnimatedCircle
            cx={32}
            cy={32}
            r={26}
            fill="none"
            stroke={String(colors[0])}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 26}
            animatedProps={circle}
            rotation={-90}
            origin="32, 32"
          />
        </Svg>
      ) : variant === 'segmented' ? (
        <View className="flex-row gap-1">
          {Array.from({ length: segments }, (_, index) => (
            <Segment
              key={index}
              index={index}
              count={segments}
              progress={progress}
              wave={phase}
              complete={clamped === 1 && completionEffect && !reduced}
              colors={rainbowColors}
              pulse={completionPulse}
            />
          ))}
        </View>
      ) : (
        <View className="h-2 overflow-hidden rounded-full bg-muted">
          <Animated.View className="h-full rounded-full bg-primary" style={fill} />
        </View>
      )}
      {showValue ? (
        <Text accessible={false} className="text-footnote text-muted-foreground">
          {Math.round(clamped * 100)}%
        </Text>
      ) : null}
    </View>
  );
}
