// swipeui:tab-bar-core@1.5.0
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet } from 'react-native';
import type { ReactNode } from 'react';
import { useCSSVariable } from 'uniwind';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';

/** A route in the tab navigator's state. */
export type TabBarRoute = { key: string; name: string; params?: object };

/** Where a label sits relative to its icon, as the navigators describe it. */
export type TabBarLabelPosition = 'beside-icon' | 'below-icon';

/** What `tabBarIcon` receives. */
export type TabBarIconProps = { focused: boolean; color: string; size: number };

/** What `tabBarLabel` receives when it's a function. */
export type TabBarLabelProps = {
  focused: boolean;
  color: string;
  position: TabBarLabelPosition;
  children: string;
};

/** The screen options a SwipeUI tab bar reads. Both navigators' options satisfy it. */
export type TabBarScreenOptions = {
  title?: string;
  tabBarLabel?: string | ((props: TabBarLabelProps) => ReactNode);
  tabBarIcon?: (props: TabBarIconProps) => ReactNode;
  tabBarBadge?: number | string;
  tabBarAccessibilityLabel?: string;
  tabBarButtonTestID?: string;
  tabBarShowLabel?: boolean;
  tabBarHideOnKeyboard?: boolean;
  /** Only `display: 'none'` is read; it hides the bar for that screen. */
  tabBarStyle?: unknown;
};

/** The event a bar emits; the navigator answers whether a listener prevented it. */
export type TabBarEvent = {
  type: 'tabPress' | 'tabLongPress';
  target: string;
  canPreventDefault?: true;
};

/** The navigators return an event object; only events that can be prevented carry `defaultPrevented`. */
type EmitResult = unknown;

// Method syntax keeps these structural types assignable from both navigators' generic helpers.
/** React Navigation 7 passes `navigation`. */
export type TabBarNavigation = {
  emit(event: TabBarEvent): EmitResult;
  navigate(name: string, params?: object): void;
};

/** Expo Router 58 passes `emitter` and `navigateToTab`. */
export type TabBarEmitter = { emit(event: TabBarEvent): EmitResult };

type TabBarCommonProps = {
  /** Local motion feel or spring override. @default the app feel */
  motion?: MotionOverride;
  state: { index: number; routes: readonly TabBarRoute[] };
  descriptors: Record<string, { options: TabBarScreenOptions }>;
  insets: { top: number; right: number; bottom: number; left: number };
};

/**
 * The props a navigator hands its `tabBar`. Spread them straight into any
 * SwipeUI bar: `tabBar={(props) => <TabBarBasic {...props} />}`.
 */
export type TabBarProps = TabBarCommonProps &
  (
    | { navigation: TabBarNavigation; emitter?: never; navigateToTab?: never }
    | { emitter: TabBarEmitter; navigateToTab(routeKey: string): void; navigation?: never }
  );

/** One tab, ready to render. */
export type TabBarItem = {
  key: string;
  /** The route name, for example `index` or `profile`. */
  name: string;
  index: number;
  /** The label as text: `tabBarLabel` when it's a string, else `title`, else the route name. */
  label: string;
  /** Renders `tabBarLabel` when the screen passes a function, so bars can honour it. */
  renderLabel?: (props: TabBarLabelProps) => ReactNode;
  /** Renders the screen's `tabBarIcon`, if it has one. */
  renderIcon?: (props: TabBarIconProps) => ReactNode;
  badge?: number | string;
  /** False when the screen sets `tabBarShowLabel: false`. */
  showLabel: boolean;
  isFocused: boolean;
  /** Emits `tabPress`, then navigates with a selection tick unless prevented or already focused. */
  onPress: () => void;
  /** Like `onPress` without the tick, for gestures that already gave their own feedback. */
  onSelect: () => void;
  onLongPress: () => void;
  /** Spread on the pressable: role, selected state, label and test ID. */
  accessibility: {
    accessibilityRole: 'tab';
    accessibilityState: { selected: boolean };
    accessibilityLabel: string;
    testID?: string;
  };
};

/** The built-in wording a tab bar speaks. Replace any of it to translate or reword. */
export type TabBarMessages = {
  /**
   * What a screen reader hears for a tab with a numeric badge.
   * @default (label, count) => `${label}, ${count} new`
   */
  badgeCount?: (label: string, count: number) => string;
};

export type UseTabBarOptions = {
  /** Replaces the built-in spoken wording, such as the badge count. */
  messages?: TabBarMessages;
  /** Indicator bars call onSelectionSettled after the selected position lands. @default false */
  deferSelectionHaptics?: boolean;
  /**
   * Hides the bar while the keyboard is open. A screen's `tabBarHideOnKeyboard` wins.
   * @default true
   */
  hideOnKeyboard?: boolean;
  /**
   * Plays a selection tick when the tab changes.
   * @default true
   */
  haptics?: boolean;
};

export type TabBarModel = {
  items: TabBarItem[];
  /** Complete deferred feedback after an accepted tab press. */
  onSelectionSettled: () => void;
  activeIndex: number;
  /** True when the focused screen hides the bar or the keyboard is open. */
  hidden: boolean;
  /** The safe-area insets the navigator measured. Pad the bar by `insets.bottom`. */
  insets: TabBarCommonProps['insets'];
  /** Spread on the bar's container. */
  containerProps: { accessibilityRole: 'tablist' };
};

/**
 * What a screen reader hears for a tab: its label, then the badge. Numbers
 * read as "3 new"; text badges such as "New" read as they are.
 */
export function tabAccessibilityLabel(
  label: string,
  badge?: number | string,
  messages?: TabBarMessages,
): string {
  if (badge === undefined || badge === '') return label;
  if (typeof badge !== 'number') return `${label}, ${badge}`;
  return messages?.badgeCount ? messages.badgeCount(label, badge) : `${label}, ${badge} new`;
}

/**
 * How far content should stay clear of the bottom edge under a floating bar:
 * the bottom safe-area inset, the gap under the bar and the bar's own height.
 *
 * @example
 * const clearance = floatingTabBarHeight(useSafeAreaInsets().bottom, 56);
 */
export function floatingTabBarHeight(bottomInset: number, barHeight: number, gap = 8): number {
  return Math.max(0, bottomInset) + gap + barHeight;
}

function isDisplayNone(style: unknown): boolean {
  // Animated values can't be flattened; a hidden bar is always a plain `display: 'none'`.
  const flat = StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]) as
    { display?: unknown } | undefined;
  return flat?.display === 'none';
}

/** The tab colours as values, for the navigators' `tabBarIcon({ color })` and native colour props. */
export type TabColors = { active: string; inactive: string };

/**
 * Reads the `tab-active` and `tab-inactive` tokens as colour values, following
 * the theme. Icon libraries need a colour string, not a class.
 */
export function useTabColors(): TabColors {
  const [active, inactive] = useCSSVariable(['--color-tab-active', '--color-tab-inactive']);
  // init always defines both tokens; without them icons fall back to their own default colour.
  return { active: String(active ?? ''), inactive: String(inactive ?? '') };
}

/** True while the software keyboard is open. iOS reports it before it animates in. */
export function useKeyboardVisible(enabled = true): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subscriptions = [
      Keyboard.addListener(show, () => setVisible(true)),
      Keyboard.addListener(hide, () => setVisible(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [enabled]);
  return enabled && visible;
}

/**
 * The headless model behind every SwipeUI tab bar. It reads the navigator's
 * props (Expo Router or React Navigation), emits `tabPress` and `tabLongPress`
 * like the built-in bars, navigates unless a listener prevents it, plays a
 * selection haptic on change and hides the bar for the keyboard or
 * `tabBarStyle: { display: 'none' }`.
 *
 * @example
 * function MyTabBar(props: TabBarProps) {
 *   const { items, hidden, insets, containerProps } = useTabBar(props);
 *   if (hidden) return null;
 *   return (
 *     <View {...containerProps} style={{ paddingBottom: insets.bottom }}>
 *       {items.map((item) => (
 *         <Pressable key={item.key} {...item.accessibility} onPress={item.onPress}>
 *           <Text>{item.label}</Text>
 *         </Pressable>
 *       ))}
 *     </View>
 *   );
 * }
 */
export function useTabBar(props: TabBarProps, options: UseTabBarOptions = {}): TabBarModel {
  const { state, descriptors, insets } = props;
  const feedback = useHaptics(options.haptics ?? true);
  const focusedRoute = state.routes[state.index];
  const pendingFeedback = useRef<string | undefined>(undefined);
  const onSelectionSettled = useCallback(() => {
    if (pendingFeedback.current !== undefined && pendingFeedback.current === focusedRoute?.key)
      feedback.selection();
    pendingFeedback.current = undefined;
  }, [focusedRoute?.key, feedback]);
  const focusedOptions = focusedRoute ? descriptors[focusedRoute.key]?.options : undefined;
  const hideOnKeyboard = focusedOptions?.tabBarHideOnKeyboard ?? options.hideOnKeyboard ?? true;
  const keyboardVisible = useKeyboardVisible(hideOnKeyboard);

  const emit = (event: TabBarEvent): EmitResult =>
    props.navigation ? props.navigation.emit(event) : props.emitter.emit(event);
  const isPrevented = (result: EmitResult) =>
    typeof result === 'object' &&
    result !== null &&
    (result as { defaultPrevented?: unknown }).defaultPrevented === true;
  const navigate = (route: TabBarRoute) => {
    if (props.navigation) props.navigation.navigate(route.name, route.params);
    else props.navigateToTab(route.key);
  };

  const select = (route: TabBarRoute, isFocused: boolean, tick: boolean) => {
    const event = emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!isFocused && !isPrevented(event)) {
      if (tick) {
        if (options.deferSelectionHaptics) pendingFeedback.current = route.key;
        else feedback.selection();
      }
      navigate(route);
    }
  };

  const items = state.routes.map((route, index): TabBarItem => {
    const screen = descriptors[route.key]?.options ?? {};
    const isFocused = index === state.index;
    const label =
      typeof screen.tabBarLabel === 'string' ? screen.tabBarLabel : (screen.title ?? route.name);
    const badge = screen.tabBarBadge;
    return {
      key: route.key,
      name: route.name,
      index,
      label,
      renderLabel: typeof screen.tabBarLabel === 'function' ? screen.tabBarLabel : undefined,
      renderIcon: screen.tabBarIcon,
      badge,
      showLabel: screen.tabBarShowLabel ?? true,
      isFocused,
      onPress: () => select(route, isFocused, true),
      onSelect: () => select(route, isFocused, false),
      onLongPress: () => {
        emit({ type: 'tabLongPress', target: route.key });
      },
      accessibility: {
        accessibilityRole: 'tab',
        accessibilityState: { selected: isFocused },
        accessibilityLabel:
          screen.tabBarAccessibilityLabel ?? tabAccessibilityLabel(label, badge, options.messages),
        testID: screen.tabBarButtonTestID,
      },
    };
  });

  const containerProps = useMemo(() => ({ accessibilityRole: 'tablist' as const }), []);

  return {
    items,
    activeIndex: state.index,
    onSelectionSettled,
    hidden: isDisplayNone(focusedOptions?.tabBarStyle) || (hideOnKeyboard && keyboardVisible),
    insets,
    containerProps,
  };
}
