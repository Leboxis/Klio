// swipeui:tab-bar-basic@1.2.0
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { cn } from '@/components/swipeui/lib/cn';
import { TabBarTab } from '@/components/swipeui/tab-bar/tab-bar-tab';
import { useTabBar, useTabColors } from '@/components/swipeui/tab-bar/use-tab-bar';
import type { TabBarMessages, TabBarProps } from '@/components/swipeui/tab-bar/use-tab-bar';

/** Which tabs show their label under the icon. */
export type TabBarLabelVisibility = 'always' | 'selected' | 'never';

const ICON_SIZE = 24;

export type TabBarBasicProps = TabBarProps & {
  /**
   * Which tabs show a label. Hidden labels are still read by screen readers.
   * @default 'always'
   */
  labelVisibility?: TabBarLabelVisibility;
  /**
   * Draws the hairline along the top edge that separates the bar from scrolling content.
   * @default true
   */
  divider?: boolean;
  /**
   * Plays a selection tick when the tab changes.
   * @default true
   */
  haptics?: boolean;
  /**
   * Hides the bar while the keyboard is open. A screen's `tabBarHideOnKeyboard` wins.
   * @default true
   */
  hideOnKeyboard?: boolean;
  /** Replaces the built-in spoken wording, such as "Inbox, 3 new". */
  messages?: TabBarMessages;
  /** Classes merged over the bar. */
  className?: string;
  /** Style escape hatch for the bar. */
  style?: StyleProp<ViewStyle>;
  /** The bar gets `testID`; each tab `${testID}-${routeName}` unless its screen sets `tabBarButtonTestID`. */
  testID?: string;
};

/**
 * A clean, standard tab bar: icons with labels below, the active tab in the
 * `tab-active` colour, and badges on the icon. It works as the `tabBar` of
 * Expo Router's `Tabs` and React Navigation's bottom tabs, and pads itself
 * for the home indicator and Android's gesture bar.
 *
 * @example
 * // app/(tabs)/_layout.tsx, with Tabs from expo-router/js-tabs
 * <Tabs tabBar={(props) => <TabBarBasic {...props} />} screenOptions={{ headerShown: false }} />
 */
export function TabBarBasic({
  labelVisibility = 'always',
  divider = true,
  haptics = true,
  hideOnKeyboard = true,
  messages,
  className,
  style,
  testID,
  motion: motionOverride,
  ...props
}: TabBarBasicProps) {
  const { items, hidden, insets, containerProps } = useTabBar(props, {
    haptics,
    hideOnKeyboard,
    messages,
  });
  const colors = useTabColors();
  if (hidden) return null;

  return (
    <View
      {...containerProps}
      className={cn('flex-row bg-surface', divider && 'border-t border-border', className)}
      style={[
        // Safe-area insets are physical edges, so they stay left and right in right-to-left layouts.
        { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
        style,
      ]}
      testID={testID}
    >
      {items.map((item) => (
        <TabBarTab
          key={item.key}
          item={item}
          motion={motionOverride}
          color={item.isFocused ? colors.active : colors.inactive}
          iconSize={ICON_SIZE}
          showLabel={
            labelVisibility === 'always' || (labelVisibility === 'selected' && item.isFocused)
          }
          className="min-h-12 gap-0.5 pt-1.5 pb-1"
          labelClassName="font-medium"
          testID={testID}
        />
      ))}
    </View>
  );
}
