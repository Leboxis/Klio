// swipeui:toast@5.1.3
import { useWindowDimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
/** Accepted drags travel beyond the viewport before removal; canceled drags settle back. */
export function useToastGesture(
  onDismiss: () => void,
  width: number,
  override?: MotionOverride,
  testID?: string,
) {
  const motion = useMotion('overlay', override);
  const { width: viewport } = useWindowDimensions();
  const offset = useSharedValue(0);
  const exiting = useSharedValue(false);
  const gesture = Gesture.Pan()
    .withTestId(testID ? `${testID}-pan` : 'toast-pan')
    .activeOffsetX([-12, 12])
    .failOffsetY([-16, 16])
    .onUpdate((event) => {
      if (!exiting.get()) offset.set(event.translationX);
    })
    .onEnd((event, success) => {
      if (
        success &&
        (Math.abs(event.translationX) > Math.max(72, width * 0.35) ||
          Math.abs(event.velocityX) > 900)
      ) {
        exiting.set(true);
        const direction = Math.sign(event.translationX || event.velocityX) || 1;
        offset.set(
          withTiming(direction * (viewport + width), motion.exit, (finished) => {
            'worklet';
            if (finished) scheduleOnRN(onDismiss);
          }),
        );
      }
    })
    .onFinalize((event) => {
      if (!exiting.get())
        offset.set(withSpring(0, { ...motion.spring, velocity: event.velocityX }));
    });
  return { gesture, offset };
}
