// swipeui:tab-bar-icon@1.2.0
import type { ReactNode } from 'react';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { MAX_FONT_SIZE_MULTIPLIER } from '@/components/swipeui/lib/tokens';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import type { TabBarItem, TabBarLabelPosition } from '@/components/swipeui/tab-bar/use-tab-bar';
import { TabBarIcon } from '@/components/swipeui/tab-bar/tab-bar-icon';

export type TabBarTabProps = {
  /** The tab from `useTabBar`. */
  item: TabBarItem;
  /** The icon colour, usually from `useTabColors`. It is also passed to a screen's own label renderer. */
  color: string;
  /**
   * Draws the tab as selected: the filled icon and the active label. Bars pass the tab under a
   * dragging finger. The spoken selected state always follows the navigator.
   * @default item.isFocused
   */
  focused?: boolean;
  /**
   * The icon size in points.
   * @default 22
   */
  iconSize?: number;
  /**
   * Shows the label. A screen's `tabBarShowLabel: false` still hides it, and a hidden label is still spoken.
   * @default true
   */
  showLabel?: boolean;
  /**
   * Where the label sits relative to the icon.
   * @default 'below-icon'
   */
  labelPosition?: TabBarLabelPosition;
  /** Wraps the icon, for a bar that scales or moves it. */
  renderIcon?: (icon: ReactNode) => ReactNode;
  /** Local motion feel or spring override for the press. @default the app feel */
  motion?: MotionOverride;
  /** Reports the tab's measured position in its row, for a bar that draws an indicator. */
  onLayout?: (x: number, width: number) => void;
  /** Classes merged over the tab. */
  className?: string;
  /** Classes merged over the label. */
  labelClassName?: string;
  /** The bar's test ID. The tab gets `${testID}-${routeName}` unless its screen sets `tabBarButtonTestID`. */
  testID?: string;
};

/**
 * One tab, shared by SwipeUI tab bars: the screen's icon with its badge, a
 * one-line label in the tab colours, and the role, selected state and spoken
 * name from `useTabBar`. Pressing it sends `tabPress`; the bar owns haptics.
 *
 * @example
 * {items.map((item) => (
 *   <TabBarTab key={item.key} item={item} color={item.isFocused ? colors.active : colors.inactive} />
 * ))}
 */
export function TabBarTab({
  item,
  color,
  focused = item.isFocused,
  iconSize = 22,
  showLabel = true,
  labelPosition = 'below-icon',
  renderIcon,
  motion,
  onLayout,
  className,
  labelClassName,
  testID,
}: TabBarTabProps) {
  const shown = focused === item.isFocused ? item : { ...item, isFocused: focused };
  const icon = <TabBarIcon item={shown} color={color} size={iconSize} />;
  return (
    <Pressable
      {...item.accessibility}
      haptics={false}
      motion={motion}
      onPress={item.onPress}
      onLongPress={item.onLongPress}
      onLayout={
        onLayout
          ? (event) => onLayout(event.nativeEvent.layout.x, event.nativeEvent.layout.width)
          : undefined
      }
      testID={item.accessibility.testID ?? (testID ? `${testID}-${item.name}` : undefined)}
      className={cn(
        'min-h-11 min-w-11 flex-1 items-center justify-center px-1 py-2',
        labelPosition === 'beside-icon' ? 'flex-row gap-1.5' : 'gap-1',
        className,
      )}
    >
      {renderIcon ? renderIcon(icon) : icon}
      {showLabel && item.showLabel ? (
        item.renderLabel ? (
          item.renderLabel({
            focused,
            color,
            position: labelPosition,
            children: item.label,
          })
        ) : (
          <Text
            variant="caption-2"
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.tabLabel}
            className={cn(
              focused ? 'font-semibold text-tab-active' : 'text-tab-inactive',
              labelClassName,
            )}
          >
            {item.label}
          </Text>
        )
      ) : null}
    </Pressable>
  );
}
