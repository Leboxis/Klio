// swipeui:swipe-actions@1.3.0
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { cn } from '@/components/swipeui/lib/cn';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useSwipeActions } from '@/components/swipeui/ui/use-swipe-actions';

export type SwipeAction = {
  /** Semantic reveal colour: neutral, warning, or the accent (`primary`). @default 'default' */ tone?:
    'default' | 'warning' | 'primary';
  /** Optional original icon, shown by compact inline alternatives and by `revealLayout="icon-label"`. */ icon?: ReactNode;
  /** Unique action identifier, also used as the accessibility action name. */
  id: string;
  /** Spoken and visible action name. */
  label: string;
  /** Application action; a rejected promise closes the row and calls onError. */
  onPress: () => void | Promise<void>;
  /** Destructive appearance. @default false */
  destructive?: boolean;
  /** Prevent this action. @default false */
  disabled?: boolean;
};
export type SwipeActionsProps = {
  /** Keep visible non-gesture alternatives; named accessibility actions always remain. @default true */ showActionButtons?: boolean;
  /** Place non-gesture alternatives below or beside the row. @default 'below' */ actionLayout?:
    'below' | 'inline';
  /** Opaque resting content surface, covering the revealed actions. @default 'bg-background' */ contentClassName?: string;
  /** Row content. If it contains controls, omit accessibilityLabel to keep them separate. */
  children: ReactNode;
  /** Actions revealed at the logical start edge. @default [] */
  startActions?: readonly SwipeAction[];
  /** Actions revealed at the logical end edge. @default [] */
  endActions?: readonly SwipeAction[];
  /** Full swipe commits the first enabled-edge action. @default true */
  fullSwipe?: boolean;
  /** Width per action in points. @default 80 */
  actionWidth?: number;
  /**
   * What each revealed action shows: its label, or its `icon` above the label, as a messenger's
   * More and Archive do. Actions without an icon show the label alone.
   * @default 'label'
   */
  revealLayout?: 'label' | 'icon-label';
  /** Disables gestures and actions. @default false */
  disabled?: boolean;
  /** Spoken summary for a row with no nested controls. */
  accessibilityLabel?: string;
  /** Selection/outcome feedback. @default true */
  haptics?: boolean;
  /** Local shared drag spring. @default the app feel */
  motion?: MotionOverride;
  /** Receives action failures. */
  onError?: (error: unknown) => void;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root identifier; actions append -action-<id>. */
  testID?: string;
};

/** Horizontal actions yield to vertical scrolling and remain available as labelled buttons. */
export function SwipeActions({
  actionLayout = 'below',
  showActionButtons = true,
  contentClassName = 'bg-background',
  children,
  startActions = [],
  endActions = [],
  fullSwipe = true,
  actionWidth = 80,
  revealLayout = 'label',
  disabled,
  accessibilityLabel,
  haptics = true,
  motion,
  onError,
  className,
  style,
  testID,
}: SwipeActionsProps) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const alive = useRef(true);
  const feedback = useHaptics(haptics);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function perform(action: SwipeAction | undefined) {
    if (!action || disabled || action.disabled || running.current) return;
    running.current = true;
    setBusy(true);
    swipe.close();
    feedback.impact();
    try {
      await action.onPress();
    } catch (error) {
      if (alive.current) onError?.(error);
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const swipe = useSwipeActions({
    startCount: startActions.length,
    endCount: endActions.length,
    actionWidth: Math.max(44, actionWidth),
    disabled: disabled || busy,
    canFullStart: fullSwipe && Boolean(startActions[0] && !startActions[0].disabled),
    canFullEnd: fullSwipe && Boolean(endActions[0] && !endActions[0].disabled),
    onFullSwipe: (side) => {
      void perform((side === 'start' ? startActions : endActions)[0]);
    },
    motion,
    testID,
  });
  const { close } = swipe;
  useEffect(() => {
    if (disabled) close();
  }, [disabled, close]);
  function actions(items: readonly SwipeAction[], side: 'start' | 'end') {
    return (
      <Animated.View
        importantForAccessibility={swipe.openSide === side ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={swipe.openSide !== side}
        style={[
          { position: 'absolute', top: 0, bottom: 0, [side]: 0, flexDirection: 'row' },
          swipe.revealStyle,
        ]}
      >
        {items.map((action) => (
          <Pressable
            key={action.id}
            accessibilityLabel={action.label}
            disabled={disabled || busy || action.disabled}
            motion={motion}
            haptics={false}
            onPress={() => {
              void perform(action);
            }}
            testID={testID ? `${testID}-action-${action.id}` : undefined}
            style={{ width: Math.max(44, actionWidth) }}
            className={cn(
              'items-center justify-center rounded-none px-2',
              revealLayout === 'icon-label' && action.icon != null && 'gap-1',
              action.destructive
                ? 'bg-destructive'
                : action.tone === 'warning'
                  ? 'bg-warning'
                  : action.tone === 'primary'
                    ? 'bg-primary'
                    : 'bg-secondary',
            )}
          >
            {revealLayout === 'icon-label' && action.icon != null ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
              >
                {action.icon}
              </View>
            ) : null}
            <Text
              variant={revealLayout === 'icon-label' ? 'subheadline' : undefined}
              numberOfLines={1}
              className={
                action.destructive
                  ? 'text-destructive-foreground'
                  : action.tone === 'warning'
                    ? 'text-warning-foreground'
                    : action.tone === 'primary'
                      ? 'text-primary-foreground'
                      : 'text-secondary-foreground'
              }
            >
              {action.label}
            </Text>
          </Pressable>
        ))}
      </Animated.View>
    );
  }
  const allActions = [...startActions, ...endActions];
  const surface = (
    <>
      {actions(startActions, 'start')}
      {actions(endActions, 'end')}
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View
          style={swipe.style}
          onLayout={(event) => swipe.setWidth(event.nativeEvent.layout.width)}
          accessible={Boolean(accessibilityLabel)}
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ disabled: Boolean(disabled || busy), busy }}
          accessibilityActions={allActions
            .filter((action) => !action.disabled)
            .map((action) => ({ name: action.id, label: action.label }))}
          onAccessibilityAction={(event) => {
            void perform(allActions.find((action) => action.id === event.nativeEvent.actionName));
          }}
        >
          <View className={contentClassName}>{children}</View>
        </Animated.View>
      </GestureDetector>
    </>
  );
  return (
    <View
      style={style}
      className={cn(
        'overflow-hidden rounded-control',
        actionLayout === 'inline' && 'flex-row items-stretch',
        className,
      )}
      testID={testID}
    >
      {actionLayout === 'inline' ? (
        <View className="min-w-0 flex-1 overflow-hidden">{surface}</View>
      ) : (
        surface
      )}
      {showActionButtons && !accessibilityLabel ? (
        <View
          className={
            actionLayout === 'inline'
              ? 'max-w-1/2 flex-row flex-wrap items-center bg-card'
              : 'flex-row flex-wrap'
          }
        >
          {allActions.map((action) => (
            <Pressable
              key={action.id}
              accessibilityLabel={action.label}
              disabled={disabled || busy || action.disabled}
              motion={motion}
              haptics={false}
              className={
                actionLayout === 'inline'
                  ? 'items-center justify-center px-2 active:bg-foreground/5'
                  : undefined
              }
              style={actionLayout === 'inline' ? { maxWidth: 80 } : undefined}
              onPress={() => {
                void perform(action);
              }}
            >
              {actionLayout === 'inline' && action.icon ? (
                action.icon
              ) : (
                <Text
                  className={
                    actionLayout === 'inline'
                      ? 'text-footnote text-muted-foreground'
                      : 'text-subheadline text-primary'
                  }
                >
                  {action.label}
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
