// swipeui:list-row@2.4.0
import { memo } from 'react';
import { SwipeActions } from '@/components/swipeui/ui/swipe-actions';
import type { SwipeAction } from '@/components/swipeui/ui/swipe-actions';
import { Pressable } from '@/components/swipeui/ui/pressable';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import type { ReactNode } from 'react';
import { I18nManager, View } from 'react-native';
import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { cn } from '@/components/swipeui/lib/cn';
import { Text } from '@/components/swipeui/ui/text';

export type ListRowProps = {
  /** Align the trailing slot with the top text line. @default 'center' */ trailingAlignment?:
    'center' | 'top';
  /** Show persistent swipe action alternatives. Accessibility actions remain. @default true */ showSwipeActionButtons?: boolean;
  /** Keep non-gesture swipe alternatives beside or below the row. @default 'inline' */ swipeActionLayout?:
    'inline' | 'below';
  /** Resting surface; grouped rows normally stay plain. @default 'plain' */
  appearance?: 'plain' | 'filled';
  /** Vertical spacing; both retain a 44pt minimum. @default 'regular' */
  density?: 'regular' | 'compact';
  /** Actions at logical start, also exposed as named buttons. */
  startActions?: readonly SwipeAction[];
  /** Actions at logical end, also exposed as named buttons. */
  endActions?: readonly SwipeAction[];
  /** Whether a full swipe commits. @default true */
  fullSwipe?: boolean;
  /** Receives asynchronous swipe failures. */
  onSwipeError?: (error: unknown) => void;
  /** The main line. It names the row for screen readers even when `titleContent` draws it. */
  title: string;
  /**
   * Draws the main line instead of the plain `title`, such as a search match highlighted inside
   * it. `title` still provides the spoken name. @default undefined
   */
  titleContent?: ReactNode;
  /** A second, quieter line. */
  subtitle?: string;
  /**
   * Caps the plain `subtitle` at this many lines, ending in an ellipsis, as a message preview does.
   * @default undefined (no limit)
   */
  subtitleLines?: number;
  /**
   * Draws the second line instead of the plain `subtitle`, such as read ticks before a message
   * preview. `subtitle` still provides the spoken text. @default undefined
   */
  subtitleContent?: ReactNode;
  /**
   * Width of each revealed swipe action, in points.
   * @default 80
   */
  swipeActionWidth?: number;
  /**
   * What each revealed swipe action shows: its label, or its `icon` above the label.
   * @default 'label'
   */
  swipeRevealLayout?: 'label' | 'icon-label';
  /**
   * The row's resting surface while it has swipe actions. It covers the revealed actions, so keep
   * it opaque, such as `bg-background` for a row on the screen's background.
   * @default 'bg-card'
   */
  swipeSurfaceClassName?: string;
  /** Shown before the text, such as an icon or `Avatar`. */
  leading?: ReactNode;
  /** Shown after the text, such as a value, `Badge` or `Switch`. */
  trailing?: ReactNode;
  /**
   * Shows a chevron at the end, pointing the reading direction.
   * @default true when `onPress` is set
   */
  chevron?: boolean;
  /** Makes the row pressable, announced as a button. */
  onPress?: (event: GestureResponderEvent) => void;
  /** Optional secondary action when holding a pressable row. @default undefined */
  onLongPress?: (event: GestureResponderEvent) => void;
  /** Prevent primary and swipe activation. @default false */
  disabled?: boolean;
  /**
   * Plays a selection tick on press.
   * @default true
   */
  haptics?: boolean;
  /** Local motion feel or spring override. @default the app feel */
  motion?: MotionOverride;
  /** Overrides the label read by screen readers for pressable rows (title and subtitle by default). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Classes merged over the row. */
  className?: string;
  /** Style escape hatch for the row. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const ROW = 'rounded-none min-h-11 flex-row items-center gap-3 px-4';

/**
 * A row for lists and settings screens, with optional leading and trailing
 * content. Rows with `onPress` highlight when pressed.
 *
 * @example
 * <ListRow title="Notifications" subtitle="On" onPress={openNotifications} />
 * <ListRow title="Dark mode" trailing={<Switch accessibilityLabel="Dark mode" />} />
 */
function ListRowContent({
  appearance = 'plain',
  trailingAlignment = 'center',
  startActions = [],
  endActions = [],
  onSwipeError,
  density = 'regular',
  title,
  titleContent,
  subtitle,
  subtitleLines,
  subtitleContent,
  leading,
  trailing,
  chevron,
  onPress,
  onLongPress,
  disabled,
  haptics = true,
  motion: motionOverride,
  accessibilityLabel,
  accessibilityHint,
  className,
  style,
  testID,
}: ListRowProps) {
  const feedback = useHaptics(haptics);
  const showChevron = chevron ?? onPress !== undefined;
  const label = accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title);
  const content = (
    <>
      {leading}
      <View className="min-w-0 flex-1 gap-0.5">
        {titleContent ?? <Text className="font-semibold">{title}</Text>}
        {subtitleContent != null ? (
          subtitleContent
        ) : subtitle ? (
          <Text
            variant="subheadline"
            numberOfLines={subtitleLines}
            className="text-muted-foreground"
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing != null ? (
        <View className={cn('shrink-0', trailingAlignment === 'top' && 'self-start')}>
          {trailing}
        </View>
      ) : null}
      {showChevron ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID={testID ? `${testID}-chevron` : undefined}
          className="size-4 shrink-0 items-center justify-center"
          style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
        >
          <View className="size-1.5 -rotate-45 border-b-2 border-r-2 border-muted-foreground" />
        </View>
      ) : null}
    </>
  );

  if (!onPress && !onLongPress) {
    // Not grouped for screen readers, so a trailing Switch or button stays reachable.
    return (
      <View
        className={cn(
          ROW,
          density === 'compact' ? 'py-2' : 'py-3',
          appearance === 'filled' && 'rounded-control bg-foreground/5',
          disabled && 'opacity-50',
          className,
        )}
        style={style}
        testID={testID}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      haptics={false}
      motion={motionOverride}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityActions={[...startActions, ...endActions]
        .filter((action) => !action.disabled)
        .map((action) => ({ name: action.id, label: action.label }))}
      onAccessibilityAction={(event) => {
        if (disabled) return;
        const action = [...startActions, ...endActions].find(
          (candidate) => candidate.id === event.nativeEvent.actionName && !candidate.disabled,
        );
        if (action)
          void Promise.resolve()
            .then(action.onPress)
            .catch((error: unknown) => onSwipeError?.(error));
      }}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onLongPress={onLongPress}
      onPress={(event) => {
        feedback.selection();
        onPress?.(event);
      }}
      className={cn(
        ROW,
        density === 'compact' ? 'py-2' : 'py-3',
        appearance === 'filled' && 'rounded-control bg-foreground/5',
        'active:bg-foreground/5 disabled:opacity-50',
        className,
      )}
      style={style}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}

/** Memoized settings/list row with optional logical-edge swipe actions. Existing props and defaults are preserved. */
export const ListRow = memo(function ListRow({
  swipeActionLayout = 'inline',
  showSwipeActionButtons = true,
  startActions = [],
  endActions = [],
  fullSwipe = true,
  onSwipeError,
  swipeActionWidth,
  swipeRevealLayout,
  swipeSurfaceClassName = 'bg-card',
  ...props
}: ListRowProps) {
  if (!startActions.length && !endActions.length) return <ListRowContent {...props} />;
  return (
    <SwipeActions
      actionLayout={swipeActionLayout}
      showActionButtons={showSwipeActionButtons}
      className="rounded-none"
      contentClassName={swipeSurfaceClassName}
      actionWidth={swipeActionWidth}
      revealLayout={swipeRevealLayout}
      startActions={startActions}
      endActions={endActions}
      fullSwipe={fullSwipe}
      disabled={props.disabled}
      motion={props.motion}
      haptics={props.haptics}
      onError={onSwipeError}
      testID={props.testID ? `${props.testID}-swipe` : undefined}
    >
      <ListRowContent
        {...props}
        startActions={startActions}
        endActions={endActions}
        onSwipeError={onSwipeError}
      />
    </SwipeActions>
  );
});
