// swipeui:fade-in-view@1.2.0
import type { ScrollView } from 'react-native';
import { useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
/** Attach viewportRef and onScroll to an Animated.ScrollView with scrollEventThrottle=16; share them with reveal children. */
export function useFadeInViewScroll() {
  const viewportRef = useAnimatedRef<ScrollView>();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
    },
  });
  return { scrollY, onScroll, viewportRef };
}
