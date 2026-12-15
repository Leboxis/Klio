// swipeui:tab-bar-core@1.5.0
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import {
  useAnimatedScrollHandler,
  useSharedValue,
  withSpring,
  useDerivedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

/** How far, in points, the user scrolls one way before the bar changes. */
const DEFAULT_THRESHOLD = 24;

/** The scroll tracking a worklet keeps between events. */
export type MinimizeState = {
  lastY: number;
  /** Distance scrolled in the current direction: positive down, negative up. */
  travel: number;
  minimized: boolean;
};

/**
 * The next minimise state for a scroll offset. The bar minimises after
 * `threshold` points of scrolling down, expands after the same distance up,
 * and always expands at the top (including iOS overscroll). Past `maxY`, the
 * end of the content, the offset is held there, so the bounce back from the
 * bottom edge never reads as scrolling up.
 */
export function nextMinimizeState(
  state: MinimizeState,
  rawY: number,
  threshold: number,
  maxY = Number.POSITIVE_INFINITY,
): MinimizeState {
  'worklet';
  if (rawY <= 0) return { lastY: rawY, travel: 0, minimized: false };
  const y = maxY > 0 ? Math.min(rawY, maxY) : rawY;
  const delta = y - state.lastY;
  const sameDirection = delta === 0 || Math.sign(delta) === Math.sign(state.travel);
  const travel = sameDirection ? state.travel + delta : delta;
  let minimized = state.minimized;
  if (travel > threshold) minimized = true;
  else if (travel < -threshold) minimized = false;
  return { lastY: y, travel, minimized };
}

type TabBarScrollValue = {
  /** 0 when the bar is expanded, 1 when minimised; animates between them on the UI thread. */
  progress: SharedValue<number>;
  tracking: SharedValue<MinimizeState>;
  threshold: number;
  motion?: MotionOverride;
};

const TabBarScrollContext = createContext<TabBarScrollValue | null>(null);

export type TabBarScrollProviderProps = {
  children: ReactNode;
  /**
   * Points scrolled in one direction before the bar minimises or expands.
   * @default 24
   */
  threshold?: number;
  /** Motion inherited by bars unless a bar supplies an override. @default the app feel */
  motion?: MotionOverride;
};

/**
 * Shares scroll position between screens and a minimise-on-scroll tab bar.
 * Wrap the navigator, so both the screens and the `tabBar` sit inside it.
 *
 * @example
 * <TabBarScrollProvider>
 *   <Tabs tabBar={(props) => <MinimizingTabBar {...props} />} />
 * </TabBarScrollProvider>
 */
export function TabBarScrollProvider({
  children,
  threshold = DEFAULT_THRESHOLD,
  motion,
}: TabBarScrollProviderProps) {
  const progress = useSharedValue(0);
  const tracking = useSharedValue<MinimizeState>({ lastY: 0, travel: 0, minimized: false });
  return (
    <TabBarScrollContext.Provider value={{ progress, tracking, threshold, motion }}>
      {children}
    </TabBarScrollContext.Provider>
  );
}

/** Falls back to a local, never-minimised value outside a provider, so bars still render. */
function useTabBarScrollValue(): TabBarScrollValue {
  const context = useContext(TabBarScrollContext);
  const progress = useSharedValue(0);
  const tracking = useSharedValue<MinimizeState>({ lastY: 0, travel: 0, minimized: false });
  return context ?? { progress, tracking, threshold: DEFAULT_THRESHOLD };
}

/**
 * The minimise progress for a bar to animate from: 0 expanded, 1 minimised.
 * Reduce Motion makes the change instant.
 */
export function useTabBarMinimizeProgress(override?: MotionOverride): SharedValue<number> {
  const { progress, motion } = useTabBarScrollValue();
  const { spring } = useMotion('layout', override ?? motion);
  return useDerivedValue(() => withSpring(progress.get(), spring));
}

/**
 * A scroll handler for a screen's `Animated.ScrollView` or `Animated.FlatList`
 * that drives the bar's minimise progress on the UI thread.
 *
 * @example
 * const onScroll = useTabBarScrollHandler();
 * <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} />
 */
export function useTabBarScrollHandler() {
  const { progress, tracking, threshold } = useTabBarScrollValue();
  return useAnimatedScrollHandler({
    onScroll: (event) => {
      // get() and set() rather than .value, so the React Compiler can reason about the hook.
      const previous = tracking.get();
      // Some list wrappers forward partial events; without sizes there is no bottom edge to hold.
      const maxY =
        event.contentSize && event.layoutMeasurement
          ? event.contentSize.height - event.layoutMeasurement.height
          : Number.POSITIVE_INFINITY;
      const next = nextMinimizeState(previous, event.contentOffset.y, threshold, maxY);
      if (next.minimized !== previous.minimized) {
        progress.set(next.minimized ? 1 : 0);
      }
      tracking.set(next);
    },
  });
}
