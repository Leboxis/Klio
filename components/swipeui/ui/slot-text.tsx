// swipeui:slot-text@1.2.2
import { useEffect } from 'react';
import { I18nManager, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  LinearTransition,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '@/components/swipeui/ui/text';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';
import { segmentMotionText, requiresWholeText } from '@/components/swipeui/lib/text-segments';

export type SlotTextProps = {
  /** Complete display text; no numeric conversion occurs. */
  text: string;
  /** Local number/morph character. @default the app feel */
  motion?: MotionOverride;
  /** Allow reels to wrap; turn off for countdowns and prices inside controls. @default true */
  wrap?: boolean;
  /** Root classes. */
  className?: string;
  /** Text role classes. @default font-mono text-body */
  textClassName?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root identifier. */
  testID?: string;
};
/** Exact text rolls on staggered reels; joined scripts and RTL preserve a whole shaped text run. */
export function SlotText({
  text,
  motion: override,
  wrap = true,
  className,
  textClassName,
  style,
  testID,
}: SlotTextProps) {
  const motion = useMotion('number', override);
  const shaped = requiresWholeText(text, I18nManager.isRTL);
  const characters = segmentMotionText(text, 'character', I18nManager.isRTL);
  const layoutMotion = useMotion('layout', override);
  const layout = LinearTransition.springify()
    .duration(layoutMotion.spring.duration)
    .dampingRatio(layoutMotion.spring.dampingRatio);
  return (
    <View
      accessible={Boolean(text.trim())}
      accessibilityLabel={text}
      className={className}
      style={style}
      testID={testID}
    >
      {shaped ? (
        <ShapedRun text={text} wrap={wrap} textClassName={textClassName} motion={motion} />
      ) : (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={wrap ? 'flex-row flex-wrap' : 'flex-row flex-nowrap items-center'}
          style={{ direction: 'ltr' }}
        >
          {characters.map((character, index) => (
            <View key={`${index}:${character}`} className="shrink-0 overflow-hidden">
              <Animated.View
                layout={layout}
                entering={(motion.reduced
                  ? FadeIn.duration(motion.fade.duration)
                  : FadeInDown.duration(motion.timing.duration).easing(motion.timing.easing)
                ).delay(Math.min(index * motion.stagger, motion.maxStagger))}
                exiting={
                  motion.reduced
                    ? FadeOut.duration(motion.fade.duration)
                    : FadeOutUp.duration(motion.exit.duration).easing(motion.exit.easing)
                }
              >
                <Text
                  className={cn('font-mono text-body', textClassName)}
                  numberOfLines={wrap ? undefined : 1}
                  ellipsizeMode={wrap ? undefined : 'clip'}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {!wrap && character === ' ' ? '\u00a0' : character}
                </Text>
              </Animated.View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** A stable container keeps outgoing Arabic runs out of the reel row and never clips shaping. */
function ShapedRun({
  text,
  wrap,
  textClassName,
  motion,
}: {
  text: string;
  wrap: boolean;
  textClassName?: string;
  motion: ReturnType<typeof useMotion>;
}) {
  const progress = useSharedValue(1);
  useEffect(() => {
    if (motion.reduced) progress.set(1);
    else {
      progress.set(0);
      progress.set(withTiming(1, motion.timing));
    }
    return () => cancelAnimation(progress);
  }, [text, motion.reduced, motion.timing, progress]);
  const reel = useAnimatedStyle(() => {
    const value = progress.get();
    return { opacity: value, transform: [{ translateY: (1 - value) * 16 }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="min-w-0 max-w-full"
      style={reel}
    >
      <Text
        className={cn('font-mono text-body', textClassName)}
        numberOfLines={wrap ? undefined : 1}
        ellipsizeMode={wrap ? undefined : 'clip'}
      >
        {text}
      </Text>
    </Animated.View>
  );
}
