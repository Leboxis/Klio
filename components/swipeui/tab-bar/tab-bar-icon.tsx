// swipeui:tab-bar-icon@1.2.0
import { View } from 'react-native';
import { Badge } from '@/components/swipeui/ui/badge';
import type { TabBarItem } from '@/components/swipeui/tab-bar/use-tab-bar';

/** Counts above 99 show as "99+"; screen readers still hear the full count from the tab's label. */
export function tabBadgeText(badge: number | string): string {
  return typeof badge === 'number' && badge > 99 ? '99+' : String(badge);
}

export type TabBarIconProps = {
  /** The tab from `useTabBar`. */
  item: TabBarItem;
  /** The icon colour, usually from `useTabColors`. */
  color: string;
  /**
   * The icon size in points.
   * @default 24
   */
  size?: number;
};

/**
 * A tab's icon with its badge at the top-end corner, shared by every SwipeUI
 * tab bar. The badge is decoration: the tab's accessibility label already
 * says "Inbox, 3 new".
 *
 * @example
 * <TabBarIcon item={item} color={item.isFocused ? colors.active : colors.inactive} />
 */
export function TabBarIcon({ item, color, size = 24 }: TabBarIconProps) {
  return (
    <View>
      {item.renderIcon?.({ focused: item.isFocused, color, size })}
      {item.badge !== undefined && item.badge !== '' ? (
        <Badge
          variant="destructive"
          className="absolute -end-2.5 -top-1 min-w-4 justify-center px-1"
        >
          {tabBadgeText(item.badge)}
        </Badge>
      ) : null}
    </View>
  );
}
