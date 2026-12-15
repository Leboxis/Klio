// swipeui:text-morph@1.1.0
import { I18nManager, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  LinearTransition,
} from 'react-native-reanimated';
import { Text } from '@/components/swipeui/ui/text';
import { segmentMotionText, requiresWholeText } from '@/components/swipeui/lib/text-segments';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
export type TextMorphProps = {
  /** Next complete label; unchanged character slots retain identity. */
  text: string;
  /** Shared morph feel. */
  motion?: MotionOverride;
  /**
   * Lets characters wrap onto more lines when space runs out. Turn it off inside controls that
   * size to their label, such as buttons, so the label keeps one line.
   * @default true
   */
  wrap?: boolean;
  /** Root classes. */
  className?: string;
  /** Text role classes. @default 'text-body' */
  textClassName?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** Per-character label replacement with intrinsic width transitions; shaped text uses a complete-run fade. */
export function TextMorph({
  text,
  motion: override,
  wrap = true,
  className,
  textClassName = 'text-body',
  style,
  testID,
}: TextMorphProps) {
  const motion = useMotion('morph', override);
  const whole = requiresWholeText(text, I18nManager.isRTL);
  const layout = LinearTransition.springify()
    .duration(motion.spring.duration)
    .dampingRatio(motion.spring.dampingRatio);
  return (
    <View accessible accessibilityLabel={text} className={className} style={style} testID={testID}>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        className={wrap ? 'flex-row flex-wrap' : 'flex-row'}
        style={{ direction: whole ? undefined : 'ltr' }}
      >
        {segmentMotionText(text, 'character', I18nManager.isRTL).map((part, index) => (
          <Animated.View
            key={`${index}:${part}`}
            layout={layout}
            entering={(whole || motion.reduced
              ? FadeIn.duration(motion.fade.duration)
              : FadeInDown.duration(motion.spring.duration)
            ).delay(Math.min(index * motion.stagger, motion.maxStagger))}
            exiting={
              whole || motion.reduced
                ? FadeOut.duration(motion.exit.duration)
                : FadeOutUp.duration(motion.exit.duration)
            }
          >
            <Text className={textClassName}>{part}</Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
