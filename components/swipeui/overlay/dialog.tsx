// swipeui:dialog@2.3.2
import type { ThemeSurfaceTone } from '@/components/swipeui/lib/theme';
import { useEffect, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { textScale } from '@/components/swipeui/lib/tokens';
import { OverlayPortal } from '@/components/swipeui/lib/overlay-host';
import type { OverlayFocusRef } from '@/components/swipeui/lib/overlay-host';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { Button } from '@/components/swipeui/ui/button';
import type { ButtonProps } from '@/components/swipeui/ui/button';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
export type DialogAction = {
  /** Stable action identity. */ id: string;
  /** Visible and spoken action name. */ label: string;
  /** Caller-owned operation; rejection keeps the dialog open. */ onPress?: () => void | Promise<void>;
  /** Destructive appearance. */ destructive?: boolean;
  /** Prevent this action. */ disabled?: boolean;
  /** Override the button's appearance. */ variant?: ButtonProps['variant'];
  /** Override the button's size. */ size?: ButtonProps['size'];
  /** Button surface utility classes. */ className?: string;
  /** Button label utility classes. */ textClassName?: string;
};
export type DialogProps = {
  /** Visible title and initial accessibility focus. */ title: string;
  /** Supporting message. */ description?: string;
  /** Optional decorative icon for the subject of the dialog. */
  icon?: ReactNode;
  /** Optional body, such as an input field or the terms scroll region. */
  children?: ReactNode;
  /** Position body copy and the inline footer. @default 'center' */
  contentAlign?: 'start' | 'center';
  /** Display the optional close control in the header. @default false */
  showClose?: boolean;
  /** Use a plain corner control. @default 'tinted' */ closeStyle?: 'plain' | 'tinted';
  /** Optional field or control to focus when the dialog opens. Defaults to the heading. */ initialFocusRef?: OverlayFocusRef;
  /** Secondary action appearance. @default 'ghost' */
  secondaryVariant?: 'ghost' | 'outline';
  /** Render actions as capsules. @default false */
  pillActions?: boolean;
  /** Keep the header and actions outside a caller-provided scroll region. @default false */
  fixedActions?: boolean;
  /** Optional custom visual backdrop. Outside dismissal continues to work. */
  backdropContent?: ReactNode;
  /** Hide the dim surface so a custom backdrop is visible. @default false */
  clearBackdrop?: boolean;
  /** Actions; successful completion closes the dialog. */ actions: readonly DialogAction[];
  /** Surface location; ActionSheet uses sheet. @default 'alert' */ presentation?:
    'alert' | 'sheet';
  /** Semantic Glass tint for the panel. */
  materialTone?: ThemeSurfaceTone;
  /** Native visual convention. @default 'ios' */ tone?: 'ios' | 'material';
  /** Controlled visibility. */ open?: boolean;
  /** Initial visibility. @default false */ defaultOpen?: boolean;
  /** Reports visibility intent. */ onOpenChange?: (open: boolean) => void;
  /** Optional built-in trigger. */ triggerLabel?: string;
  /** Built-in trigger appearance. @default 'plain' */
  triggerStyle?: 'plain' | 'tinted';
  /** Action arrangement. @default 'stacked' */ actionLayout?: 'stacked' | 'inline';
  /** Permit backdrop/back/escape dismissal. @default true */ dismissible?: boolean;
  /** Action emphasized in the dialog. Defaults to the first enabled action. */
  primaryActionId?: string;
  /** Localized submission and failure text. */
  messages?: { pending?: string; actionError?: string; close?: string };
  /** Error handler; operations are never logged. */ onActionError?: (error: unknown) => void;
  /** Disable trigger/actions. */ disabled?: boolean;
  /** Action feedback. */ haptics?: boolean;
  /** Shared overlay/press character. */ motion?: MotionOverride;
  /** Trigger wrapper classes. */ className?: string;
  /** Root identifier. */ testID?: string;
};
/** iOS-style alert content with independent, named actions and asynchronous failure retention. */
export function Dialog({
  title,
  materialTone,
  description,
  icon,
  children,
  contentAlign = 'center',
  showClose = false,
  closeStyle = 'tinted',
  initialFocusRef,
  secondaryVariant = 'ghost',
  pillActions = false,
  fixedActions = false,
  backdropContent,
  clearBackdrop,
  actions,
  presentation = 'alert',
  tone = 'ios',
  open,
  defaultOpen = false,
  onOpenChange,
  triggerLabel,
  actionLayout = 'stacked',
  triggerStyle = 'plain',
  dismissible = true,
  onActionError,
  primaryActionId,
  messages,
  disabled,
  haptics,
  motion,
  className,
  testID,
}: DialogProps) {
  const [visible, setVisible] = useControllableState({
    value: open,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(visible);
  if (previousOpen !== visible) {
    setPreviousOpen(visible);
    if (!visible) {
      setPendingId(null);
      setFailed(false);
    }
  }
  const busy = pendingId !== null;
  const primary = primaryActionId ?? actions.find((action) => !action.disabled)?.id;
  const fontScale = textScale(useWindowDimensions().fontScale);
  const inline =
    fontScale < 1.5 &&
    actionLayout === 'inline' &&
    actions.length === 2 &&
    actions.every((action) => action.label.length < 16);

  const running = useRef(false);
  const alive = useRef(true);
  const revision = useRef(0);
  useEffect(() => {
    if (!visible) {
      revision.current += 1;
      running.current = false;
    }
  }, [visible]);
  const stillCurrent = (attempt: number) => alive.current && revision.current === attempt;

  const heading = useRef<ComponentRef<typeof View>>(null);
  const trigger = useRef<ComponentRef<typeof View>>(null);
  // A mounted ref prevents late promises from changing an unmounted disclosure.
  // Async actions remain caller-owned and are not canceled on their behalf.
  const perform = async (action: DialogAction) => {
    if (disabled || action.disabled || running.current) return;
    running.current = true;
    const attempt = revision.current;
    setFailed(false);
    try {
      const result = action.onPress?.();
      if (result) {
        setPendingId(action.id);
        await result;
      }
      if (stillCurrent(attempt)) setVisible(false);
    } catch (error) {
      if (stillCurrent(attempt)) {
        setFailed(true);
        onActionError?.(error);
      }
    } finally {
      if (stillCurrent(attempt)) {
        running.current = false;
        setPendingId(null);
      }
    }
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  if (new Set(actions.map((action) => action.id)).size !== actions.length)
    throw new RangeError('Dialog requires unique action identifiers.');
  const start = contentAlign === 'start' || tone === 'material';
  const header = (
    <View className="gap-3">
      {showClose ? (
        <Pressable
          accessibilityLabel={messages?.close ?? 'Close'}
          disabled={busy}
          className={
            closeStyle === 'plain'
              ? 'absolute -end-2 -top-2 z-10 items-center justify-center'
              : 'items-center justify-center self-end rounded-full bg-foreground/8'
          }
          onPress={() => setVisible(false)}
        >
          <View
            className={`items-center justify-center ${closeStyle === 'plain' ? 'h-3 w-3' : 'h-4 w-4'}`}
          >
            <View
              className={`absolute h-0.5 rotate-45 rounded-full bg-muted-foreground ${closeStyle === 'plain' ? 'w-3' : 'w-4'}`}
            />
            <View
              className={`absolute h-0.5 -rotate-45 rounded-full bg-muted-foreground ${closeStyle === 'plain' ? 'w-3' : 'w-4'}`}
            />
          </View>
        </Pressable>
      ) : null}
      {icon ? (
        <View className={start ? 'self-start' : 'self-center'} accessible={false}>
          {icon}
        </View>
      ) : null}
      <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title}>
        <Text
          variant="title-3"
          className={start ? 'text-start font-semibold' : 'text-center font-semibold'}
        >
          {title}
        </Text>
      </View>
      {description ? (
        <Text
          className={
            start ? 'text-start text-muted-foreground' : 'text-center text-muted-foreground'
          }
        >
          {description}
        </Text>
      ) : null}
    </View>
  );
  const footer = (
    <>
      {failed ? (
        <Text
          accessibilityRole="alert"
          variant="subheadline"
          className={start ? 'text-start text-destructive' : 'text-center text-destructive'}
        >
          {messages?.actionError ?? 'Could not complete the action. Try again.'}
        </Text>
      ) : null}
      {actions.length ? (
        <View
          className={
            inline
              ? start
                ? 'flex-row flex-wrap justify-end gap-2'
                : 'flex-row flex-wrap justify-center gap-2'
              : actions.length === 1
                ? 'items-center gap-2'
                : 'gap-2'
          }
        >
          {actions.map((action) => (
            <Button
              key={action.id}
              disabled={disabled || busy || action.disabled}
              variant={
                action.variant ??
                (action.destructive
                  ? 'destructive'
                  : action.id === primary
                    ? 'default'
                    : secondaryVariant)
              }
              size={action.size}
              textClassName={action.textClassName}
              shape={pillActions ? 'pill' : undefined}
              loading={pendingId === action.id}
              haptics={haptics}
              motion={motion}
              className={`${tone === 'material' ? 'justify-start' : ''} ${action.className ?? ''}`}
              onPress={() => {
                void perform(action);
              }}
              testID={testID ? `${testID}-${action.id}` : undefined}
            >
              {pendingId === action.id ? (messages?.pending ?? action.label) : action.label}
            </Button>
          ))}
        </View>
      ) : null}
    </>
  );
  return (
    <View className={className}>
      {triggerLabel ? (
        <Pressable
          ref={trigger}
          disabled={disabled}
          motion={motion}
          haptics={haptics}
          onPress={() => setVisible(true)}
          className={
            triggerStyle === 'tinted'
              ? 'items-center justify-center self-center rounded-full bg-foreground/8 px-4 py-3'
              : 'px-4 py-3'
          }
        >
          <Text className={triggerStyle === 'tinted' ? 'font-semibold text-primary' : undefined}>
            {triggerLabel}
          </Text>
        </Pressable>
      ) : null}
      <OverlayPortal
        placement={presentation === 'sheet' ? 'bottom' : 'center'}
        open={visible}
        surfaceRole="sheet"
        surfaceTone={materialTone}
        dismissible={dismissible && !busy}
        backdropContent={backdropContent}
        clearBackdrop={clearBackdrop}
        onDismiss={() => setVisible(false)}
        initialFocusRef={initialFocusRef ?? heading}
        returnFocusRef={trigger}
        motion={motion}
        testID={testID}
      >
        {fixedActions ? (
          <View className="min-h-0 shrink gap-4 p-5">
            {header}
            {children}
            {footer}
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={
              pillActions ? { padding: 20, gap: 16 } : { padding: 16, gap: 12 }
            }
          >
            {header}
            {children}
            {footer}
          </ScrollView>
        )}
      </OverlayPortal>
    </View>
  );
}
