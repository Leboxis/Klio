// swipeui:menu@1.8.1
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import { useCSSVariable } from 'uniwind';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import {
  Host as SwiftHost,
  Menu as SwiftMenu,
  ContextMenu,
  Button as SwiftButton,
  Text as SwiftText,
} from '@expo/ui/swift-ui';
import { disabled as swiftDisabled, frame } from '@expo/ui/swift-ui/modifiers';
import {
  Host as ComposeHost,
  DropdownMenu,
  DropdownMenuItem,
  Text as ComposeText,
} from '@expo/ui/jetpack-compose';
import { combinedClickable, defaultMinSize } from '@expo/ui/jetpack-compose/modifiers';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { Popover } from '@/components/swipeui/overlay/popover';
import { Sheet } from '@/components/swipeui/sheet/sheet';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { IconMorph } from '@/components/swipeui/ui/icon-morph';
import type { PopoverAlign, PopoverSide, PopoverViewport } from '@/components/swipeui/overlay/popover';
import type { LayoutRectangle } from 'react-native';
import { Button, BUTTON_ICON_SIZE } from '@/components/swipeui/ui/button';
import { Text as MenuText } from '@/components/swipeui/ui/text';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import type { ButtonIcon } from '@/components/swipeui/ui/button';
import type { ComponentRef, ReactNode } from 'react';
import { unsupportedMenuProps } from '@/components/swipeui/overlay/menu-support';
import type { MenuEngine } from '@/components/swipeui/overlay/menu-support';
export { MENU_SUPPORT, unsupportedMenuProps } from '@/components/swipeui/overlay/menu-support';
export type { MenuEngine } from '@/components/swipeui/overlay/menu-support';
export type MenuAction = {
  /** Stable unique identity. */ id: string;
  /** Visible and spoken action name. */ label: string;
  /** Prevent activation. */ disabled?: boolean;
  /** Destructive appearance. */ destructive?: boolean;
  /** Supporting text in a custom action row. */ description?: string;
  /** A nested action collection for this item. */ children?: readonly MenuAction[];
  /** Optional heading for a contiguous group of anchored actions. */ group?: string;
  /** Leading icon in the JavaScript engine: a node or a function given `{ color, size }`. Native menus ignore it. */ icon?: ButtonIcon;
  /**
   * The current choice among options: a check at the row's end, announced as checked. The
   * JavaScript engine and the iOS system menu draw it; Android's system menu can't, so use the
   * JavaScript engine there when the check matters.
   * @default undefined
   */
  checked?: boolean;
};
/** Clipped physical window frame for a JavaScript action row. */
export type MenuActionFrame = {
  /** Action identity. */ id: string;
  /** Physical x. */ x: number;
  /** Physical y. */ y: number;
  /** Visible width. */ width: number;
  /** Visible height. */ height: number;
};
export type MenuProps = {
  /** JavaScript modal focus/backdrop, independent of window presentation. @default true */ modal?: boolean;
  /** JavaScript panel alignment. @default 'auto' */ align?: PopoverAlign;
  /** Preferred physical edge of the trigger. */ side?: PopoverSide;
  /** Omit visual dimming with outside dismissal intact. */ clearBackdrop?: boolean;
  /** JavaScript trigger press character, independent of panel motion. @default motion */ triggerMotion?: MotionOverride;
  /** Highlighted row during a composed drag; does not select it. @default undefined */ activeAction?: string;
  /** Reports visible row frames after placement or scrolling; empty when closed. JavaScript only. @default undefined */ onActionFramesChange?: (
    frames: readonly MenuActionFrame[],
  ) => void;
  /** Visible trigger label and menu heading. */ triggerLabel: string;
  /** Custom trigger content for the JavaScript engine, such as a chevron; `triggerLabel` still names it. */ trigger?: ReactNode;
  /** Trigger classes for the JavaScript engine, replacing its default padding. */ triggerClassName?: string;
  /** Panel width in the JavaScript engine, kept inside the screen. @default 240 */ width?: number;
  /** Available actions. */ actions: readonly MenuAction[];
  /** Reports an accepted action; business operations belong to the caller. */ onSelect: (
    id: string,
  ) => void;
  /** System menu or shared JavaScript popover. @default 'native' */ engine?: MenuEngine;
  /** Surface used to present the same action collection. */
  mode?: 'system' | 'anchored' | 'action-sheet';
  /** Adds a Cancel action to a bottom action sheet. @default true */
  showCancel?: boolean;
  /** Localized menu action labels. */
  messages?: { cancel?: string; back?: string };
  /** Trigger convention. @default 'tap' */ activation?: 'tap' | 'longPress';
  /** Controlled visibility; unsupported on native iOS. */ open?: boolean;
  /** Initial visibility; unsupported on native iOS. @default false */ defaultOpen?: boolean;
  /** Visibility events; unsupported on native iOS. */ onOpenChange?: (open: boolean) => void;
  /** Disable trigger and actions. */ disabled?: boolean;
  /** Selection feedback. */ haptics?: boolean;
  /** JavaScript overlay/press character; native uses system motion. */ motion?: MotionOverride;
  /** Trigger wrapper classes. */ className?: string;
  /** Keep content in this scope's window for held gestures, or use a native modal window. @default 'window' */ presentation?:
    'window' | 'inline';
  /** Root identifier. */ testID?: string;
};
const warned = new Set<string>();
/** A single action contract over native platform menus and the shared anchored popover engine. */
export function Menu({
  modal = true,
  align = 'auto',
  side,
  clearBackdrop,
  triggerMotion,
  activeAction,
  onActionFramesChange,
  triggerLabel,
  trigger,
  triggerClassName,
  width = 240,
  actions,
  onSelect,
  engine: legacyEngine = 'native',
  mode,
  showCancel = true,
  messages,
  activation = 'tap',
  open,
  defaultOpen = false,
  onOpenChange,
  disabled,
  haptics,
  motion,
  className,
  presentation = 'window',
  testID,
}: MenuProps) {
  const engine = mode === 'system' ? 'native' : mode ? 'javascript' : legacyEngine;
  const [visible, setVisible] = useControllableState({
    value: open,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [levels, setLevels] = useState<readonly MenuAction[]>([]);
  const [previousVisible, setPreviousVisible] = useState(visible);
  if (previousVisible !== visible) {
    setPreviousVisible(visible);
    if (!visible) setLevels([]);
  }
  const level = levels.at(-1);
  const parentLevel = levels.at(-2);
  const [parentHeight, measureParent] = useState(0);
  const [childHeight, measureChild] = useState(0);
  const panelMotion = useMotion('overlay', motion);
  const sheetTrigger = useRef<ComponentRef<typeof View>>(null);
  const menuFocus = useRef<ComponentRef<typeof View>>(null);
  const rowNamespace = useId();
  const returnTo = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || (!level && !returnTo.current)) return undefined;
    const frame = requestAnimationFrame(() => {
      const previous = returnTo.current;
      returnTo.current = undefined;
      const host = menuFocus.current as unknown as {
        ownerDocument?: {
          getElementById(id: string): { focus(): void } | null;
        };
      } | null;
      const item = previous
        ? host?.ownerDocument?.getElementById(`${rowNamespace}-${previous}`)
        : undefined;
      if (item) item.focus();
      else menuFocus.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [level, rowNamespace, visible]);

  const [viewport, setViewport] = useState<PopoverViewport | null>(null);
  const [rows, setRows] = useState<Record<string, LayoutRectangle>>({});
  const rowLayout = useCallback((id: string, frame: LayoutRectangle) => {
    setRows((current) => {
      const old = current[id];
      return old &&
        old.x === frame.x &&
        old.y === frame.y &&
        old.width === frame.width &&
        old.height === frame.height
        ? current
        : { ...current, [id]: frame };
    });
  }, []);
  useEffect(() => {
    if (!onActionFramesChange) return;
    onActionFramesChange(
      !visible || disabled || !viewport
        ? []
        : actions.flatMap((action) => {
            const row = rows[action.id];
            if (!row || action.disabled) return [];
            const x = Math.max(viewport.x, viewport.x + row.x);
            const y = Math.max(viewport.y, viewport.y + row.y - viewport.scrollY);
            const right = Math.min(viewport.x + viewport.width, viewport.x + row.x + row.width);
            const bottom = Math.min(
              viewport.y + viewport.height,
              viewport.y + row.y + row.height - viewport.scrollY,
            );
            return right > x && bottom > y
              ? [{ id: action.id, x, y, width: right - x, height: bottom - y }]
              : [];
          }),
    );
  }, [actions, disabled, onActionFramesChange, rows, viewport, visible]);
  const feedback = useHaptics(haptics);
  const [destructive, foreground, muted, primary] = useCSSVariable([
    '--color-destructive',
    '--color-foreground',
    '--color-muted-foreground',
    '--color-primary',
  ]);
  useEffect(() => {
    if (!__DEV__) return;
    for (const note of unsupportedMenuProps(
      { open, defaultOpen, onOpenChange, motion, trigger },
      engine,
      Platform.OS,
    )) {
      const key = `${engine}:${Platform.OS}:${note}`;
      if (!warned.has(key)) {
        warned.add(key);
        console.warn(`SwipeUI Menu: ${note}`);
      }
    }
  }, [open, defaultOpen, onOpenChange, motion, trigger, engine]);
  if (new Set(actions.map((action) => action.id)).size !== actions.length)
    throw new RangeError('Menu requires unique action identifiers.');
  const select = (action: MenuAction) => {
    if (disabled || action.disabled) return;
    if (action.children?.length) {
      measureChild(0);
      setLevels([...levels, action]);
      feedback.selection();
      return;
    }
    if (engine === 'javascript' || Platform.OS === 'android') setVisible(false);
    onSelect(action.id);
    feedback.selection();
  };
  function renderActions(items: readonly MenuAction[], passive = false) {
    return items.map((action, index) => {
      const groupStart = action.group && action.group !== items[index - 1]?.group;
      return (
        <View
          key={action.id}
          collapsable={false}
          onLayout={
            onActionFramesChange
              ? (event) => rowLayout(action.id, event.nativeEvent.layout)
              : undefined
          }
          testID={testID ? `${testID}-${action.id}-row` : undefined}
        >
          {groupStart ? (
            <MenuText
              variant="subheadline"
              className={
                index > 0
                  ? 'mx-3 mt-2 border-t border-border pb-1 pt-3 text-muted-foreground'
                  : 'px-3 pb-1 pt-1 text-muted-foreground'
              }
            >
              {action.group}
            </MenuText>
          ) : null}
          <Pressable
            accessibilityRole={passive ? undefined : 'menuitem'}
            nativeID={
              Platform.OS === 'web' && !passive ? `${rowNamespace}-${action.id}` : undefined
            }
            tabIndex={passive ? -1 : undefined}
            accessibilityLabel={action.label}
            accessibilityHint={action.description}
            testID={testID ? `${testID}-${action.id}` : undefined}
            className={`flex-row items-center gap-3 px-3 py-2 active:bg-foreground/8${activeAction === action.id && !action.disabled ? ' bg-accent' : ''}`}
            accessibilityState={{
              selected: activeAction === action.id || undefined,
              expanded: action.children?.length ? level?.id === action.id : undefined,
              ...(action.checked === undefined ? {} : { checked: action.checked }),
            }}
            disabled={disabled || action.disabled}
            motion={motion}
            haptics={false}
            onPress={() => select(action)}
          >
            {action.icon ? (
              <View
                pointerEvents="none"
                className={`h-6 w-5 shrink-0 items-center justify-center${action.description ? ' self-start' : ''}`}
              >
                {typeof action.icon === 'function'
                  ? action.icon({
                      color: String((action.destructive ? destructive : foreground) ?? ''),
                      size: BUTTON_ICON_SIZE.md,
                    })
                  : action.icon}
              </View>
            ) : null}
            <View className="min-w-0 flex-1 gap-0.5">
              <MenuText
                className={action.destructive ? 'font-semibold text-destructive' : 'font-semibold'}
              >
                {action.label}
              </MenuText>
              {action.description ? (
                <MenuText variant="caption-1" className="text-muted-foreground">
                  {action.description}
                </MenuText>
              ) : null}
            </View>
            {action.checked ? (
              <IconMorph
                name="plus-check"
                state
                effects={false}
                size={18}
                color={String(primary ?? '')}
                testID={testID ? `${testID}-${action.id}-check` : undefined}
              />
            ) : null}
            {action.children?.length ? (
              <IconMorph
                name="chevron-down-up"
                state={level?.id === action.id}
                effects={false}
                size={18}
                color={String(muted ?? '')}
                motion={motion}
              />
            ) : null}
          </Pressable>
        </View>
      );
    });
  }
  function back() {
    returnTo.current = level?.id;
    measureChild(0);
    setLevels(levels.slice(0, -1));
  }
  const submenuEntry = panelMotion.reduced
    ? FadeIn.duration(panelMotion.fade.duration)
    : FadeInDown.duration(panelMotion.fade.duration).withInitialValues({
        opacity: 0,
        transform: [{ translateY: -7 }],
      });
  const submenuSurface = useThemeSurface('menu', 'rounded-card', Boolean(level));
  const menu =
    engine === 'javascript' ? (
      <View
        ref={menuFocus}
        accessibilityRole="menu"
        tabIndex={-1}
        accessibilityLabel={triggerLabel}
        style={level && childHeight ? { minHeight: childHeight + 24 } : undefined}
      >
        <View
          pointerEvents={level ? 'none' : 'auto'}
          accessibilityElementsHidden={Boolean(level)}
          importantForAccessibility={level ? 'no-hide-descendants' : 'auto'}
          className={level ? 'gap-1 pb-2 pt-1 opacity-35' : 'gap-1 pb-2 pt-1'}
          onLayout={(event) => measureParent(event.nativeEvent.layout.height)}
        >
          {parentLevel ? (
            <MenuText variant="subheadline" className="px-3 text-muted-foreground">
              {parentLevel.label}
            </MenuText>
          ) : null}
          {renderActions(parentLevel?.children ?? actions, Boolean(level))}
        </View>
        {level ? (
          <>
            <Pressable
              accessible={false}
              tabIndex={-1}
              className="absolute inset-0"
              motion="none"
              haptics={false}
              onPress={back}
              testID={testID ? `${testID}-submenu-backdrop` : undefined}
            />
            <Animated.View
              key={level.id}
              entering={submenuSurface ? undefined : submenuEntry}
              exiting={submenuSurface ? undefined : FadeOut.duration(panelMotion.exit.duration)}
              className={`absolute inset-x-0 z-10 gap-1 rounded-card p-2 shadow-floating ${submenuSurface ? 'bg-transparent' : 'bg-card'}`}
              style={{ top: childHeight ? Math.max(12, (parentHeight - childHeight) / 2) : 24 }}
              onLayout={(event) => measureChild(event.nativeEvent.layout.height)}
            >
              {submenuSurface}
              <Button
                accessibilityRole="menuitem"
                variant="ghost"
                className="justify-start"
                accessibilityLabel={messages?.back ?? 'Back to actions'}
                onPress={back}
              >
                <View className="flex-row items-center gap-3">
                  <IconMorph
                    name="chevron-down-up"
                    state
                    effects={false}
                    size={18}
                    color={String(muted ?? '')}
                    motion={motion}
                  />
                  <MenuText variant="headline" className="shrink">
                    {level.label}
                  </MenuText>
                </View>
              </Button>
              {renderActions(level.children ?? [])}
            </Animated.View>
          </>
        ) : null}
      </View>
    ) : null;
  if (mode === 'action-sheet') {
    return (
      <View className={className}>
        <Pressable
          ref={sheetTrigger}
          accessibilityLabel={triggerLabel}
          disabled={disabled}
          className={
            triggerClassName ?? 'items-center justify-center rounded-full bg-foreground/8 px-4 py-2'
          }
          onPress={() => setVisible(true)}
        >
          {trigger ?? <MenuText className="font-semibold text-primary">{triggerLabel}</MenuText>}
        </Pressable>
        <Sheet
          presentation="attached"
          open={visible}
          onOpenChange={setVisible}
          label={triggerLabel}
          returnFocusRef={sheetTrigger}
          motion={motion}
          testID={testID}
        >
          {menu}
          {showCancel ? (
            <Button variant="tinted" tone="neutral" onPress={() => setVisible(false)}>
              {messages?.cancel ?? 'Cancel'}
            </Button>
          ) : null}
        </Sheet>
      </View>
    );
  }
  if (engine === 'javascript')
    return (
      <Popover
        presentation={presentation}
        initialFocusRef={mode === 'anchored' && Platform.OS === 'web' ? menuFocus : undefined}
        modal={modal}
        align={align}
        side={side}
        clearBackdrop={clearBackdrop}
        triggerMotion={triggerMotion}
        onViewportChange={onActionFramesChange ? setViewport : undefined}
        triggerLabel={triggerLabel}
        trigger={trigger}
        triggerClassName={triggerClassName}
        title={triggerLabel}
        showTitle={false}
        // Escape, the Android back gesture and the VoiceOver escape gesture all dismiss a menu.
        closeButton="never"
        density="compact"
        width={width}
        open={visible}
        onOpenChange={(next) => {
          if (!next && level) back();
          else setVisible(next);
        }}
        activation={activation}
        disabled={disabled}
        motion={motion}
        haptics={haptics}
        className={className}
        testID={testID}
      >
        {menu}
      </Popover>
    );
  if (Platform.OS === 'ios') {
    const items = actions.map((action) => (
      <SwiftButton
        key={action.id}
        label={action.label}
        {...(action.checked ? { systemImage: 'checkmark' as const } : {})}
        role={action.destructive ? 'destructive' : 'default'}
        modifiers={[swiftDisabled(Boolean(disabled || action.disabled))]}
        onPress={() => select(action)}
      />
    ));
    return (
      <View className={className} testID={testID}>
        <SwiftHost matchContents>
          {activation === 'longPress' ? (
            <ContextMenu modifiers={[swiftDisabled(Boolean(disabled))]}>
              <ContextMenu.Trigger>
                <SwiftText modifiers={[frame({ minWidth: 44, minHeight: 44 })]}>
                  {triggerLabel}
                </SwiftText>
              </ContextMenu.Trigger>
              <ContextMenu.Items>{items}</ContextMenu.Items>
            </ContextMenu>
          ) : (
            <SwiftMenu
              label={
                <SwiftText modifiers={[frame({ minWidth: 44, minHeight: 44 })]}>
                  {triggerLabel}
                </SwiftText>
              }
              modifiers={[swiftDisabled(Boolean(disabled))]}
            >
              {items}
            </SwiftMenu>
          )}
        </SwiftHost>
      </View>
    );
  }
  if (Platform.OS === 'android')
    return (
      <View className={className} testID={testID}>
        <ComposeHost matchContents>
          <DropdownMenu expanded={visible && !disabled} onDismissRequest={() => setVisible(false)}>
            <DropdownMenu.Trigger>
              <ComposeText
                modifiers={[
                  defaultMinSize({ minWidth: 48, minHeight: 48 }),
                  combinedClickable({
                    onClick: () => {
                      if (!disabled && activation === 'tap') setVisible(true);
                    },
                    onLongClick: () => {
                      if (!disabled) setVisible(true);
                    },
                  }),
                ]}
              >
                {triggerLabel}
              </ComposeText>
            </DropdownMenu.Trigger>
            <DropdownMenu.Items>
              {actions.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  enabled={!disabled && !action.disabled}
                  elementColors={
                    action.destructive && typeof destructive === 'string'
                      ? { textColor: destructive }
                      : undefined
                  }
                  onClick={() => select(action)}
                >
                  <DropdownMenuItem.Text>
                    <ComposeText>{action.label}</ComposeText>
                  </DropdownMenuItem.Text>
                </DropdownMenuItem>
              ))}
            </DropdownMenu.Items>
          </DropdownMenu>
        </ComposeHost>
      </View>
    );
  throw new Error(
    'Native Menu supports iOS and Android. Use engine="javascript" for browser specimens.',
  );
}
