// swipeui:skeleton@2.2.0
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useAmbientMotion } from '@/components/swipeui/hooks/use-ambient-motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
export type SkeletonProps = {
  /** Intrinsic placeholder width; otherwise fills its parent. */
  width?: number | `${number}%`;
  /** Intrinsic placeholder height. @default 16 */
  height?: number;
  /** Shape. @default 'rectangle' */
  variant?: 'rectangle' | 'circle' | 'text';
  /** Caller viewability/navigation override. @default true */
  active?: boolean;
  /** Shared ambient feel. */
  motion?: MotionOverride;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** Decorative placeholder with a token sweep that pauses offscreen, in the background and for Reduce Motion. */
export function Skeleton({
  width,
  height = 16,
  variant = 'rectangle',
  active = true,
  motion,
  className,
  style,
  testID,
}: SkeletonProps) {
  const { ref, phase, reduced } = useAmbientMotion(active, motion);
  const shimmer = useAnimatedStyle(() => ({
    left: `${phase.get() * 140 - 40}%`,
    opacity: reduced ? 0 : 1,
  }));
  return (
    <Animated.View
      ref={ref}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className={cn(
        'overflow-hidden bg-muted',
        variant === 'circle' ? 'rounded-full' : 'rounded-control',
        variant === 'text' && 'my-1',
        className,
      )}
      style={[{ width: width ?? (variant === 'circle' ? height : '100%'), height }, style]}
      testID={testID}
    >
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: '40%' }, shimmer]}>
        <View className="flex-1 bg-foreground/5" />
      </Animated.View>
    </Animated.View>
  );
}

/** Ready-made loading compositions; supply one accessible label for the whole placeholder. */
export type SkeletonLayoutProps = Pick<
  SkeletonProps,
  'active' | 'motion' | 'className' | 'style' | 'testID'
> & {
  /** Content layout. @default 'profile' */
  preset?: 'profile' | 'feed' | 'list' | 'stats';
  /** Optional card surface. @default 'elevated' */
  appearance?: 'elevated' | 'transparent';
  /** Spoken loading purpose. @default 'Loading content' */
  label?: string;
};
export function SkeletonLayout({
  preset = 'profile',
  appearance = 'elevated',
  label = 'Loading content',
  active,
  motion,
  className,
  style,
  testID,
}: SkeletonLayoutProps) {
  const glass = useThemeSurface('card', 'rounded-card', appearance === 'elevated');
  const item = (width: SkeletonProps['width'], height = 16) => (
    <Skeleton width={width} height={height} active={active} motion={motion} />
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      className={cn(
        'relative w-full gap-4 p-6',
        appearance === 'elevated' && 'rounded-card shadow-card',
        appearance === 'elevated' && !glass && 'bg-card',
        className,
      )}
      style={style}
      testID={testID}
    >
      {glass}
      {preset === 'list' ? (
        [0, 1, 2].map((i) => (
          <View key={i} className="flex-row items-center gap-3">
            <Skeleton variant="circle" height={44} active={active} motion={motion} />
            <View className="flex-1 gap-2">
              {item('70%')}
              {item('45%', 12)}
            </View>
          </View>
        ))
      ) : (
        <>
          {preset === 'profile' || preset === 'feed' ? (
            <View className="flex-row items-center gap-3">
              <Skeleton variant="circle" height={48} active={active} motion={motion} />
              <View className="flex-1 gap-2">
                {item('65%')}
                {item('40%', 12)}
              </View>
            </View>
          ) : (
            item('40%')
          )}
          {preset === 'feed' ? (
            <>
              {item('100%')}
              {item('85%')}
              {item('100%', 144)}
              <View className="mt-3 flex-row gap-6">
                {item(20, 20)}
                {item(20, 20)}
                {item(20, 20)}
                <View className="flex-1" />
                {item(20, 20)}
              </View>
            </>
          ) : preset === 'stats' ? (
            <>
              {item('55%', 40)}
              {item('65%')}
              {item('100%', 8)}
            </>
          ) : (
            <>
              <View className="gap-1">
                {item('100%')}
                {item('100%')}
                {item('45%')}
              </View>
              <View className="flex-row gap-5">
                {item(20, 20)}
                {item(20, 20)}
                {item(20, 20)}
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
}
