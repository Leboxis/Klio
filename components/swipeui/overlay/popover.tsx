// swipeui:popover@1.10.1
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import {
  AccessibilityInfo,
  I18nManager,
  Keyboard,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OverlayPortal } from '@/components/swipeui/lib/overlay-host';
import type { OverlayFocusRef } from '@/components/swipeui/lib/overlay-host';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Button } from '@/components/swipeui/ui/button';
import { Text } from '@/components/swipeui/ui/text';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { placeDirectionalPopover, popoverPlacement } from '@/components/swipeui/overlay/placement';
import type { PopoverAlign, PopoverAnchor, PopoverSide } from '@/components/swipeui/overlay/placement';
export type { PopoverAlign, PopoverSide } from '@/components/swipeui/overlay/placement';
/** Window-space viewport for composed drag hit-testing, including content scrolling. */
export type PopoverViewport = {
  /** Physical window x. */ x: number;
  /** Physical window y. */ y: number;
  /** Visible width. */ width: number;
  /** Visible height. */ height: number;
  /** Vertical content offset. */ scrollY: number;
};
export type PopoverProps = {
  /** Trigger label, spoken by screen readers and shown when there is no custom trigger. */ triggerLabel: string;
  /** Custom trigger content, such as an icon; `triggerLabel` still names it. @default the label as text */ trigger?: ReactNode;
  /** Your own trigger, such as a field, drawn without Popover's pressable: Popover only anchors to it, and you open it with `open`. Pass `returnFocusRef` so focus goes back to it. @default undefined */
  anchor?: ReactNode;
  /** Where focus returns when the panel closes. @default the trigger */
  returnFocusRef?: OverlayFocusRef;
  /** What takes focus when the panel opens, such as the chosen row of a list. @default the heading */
  initialFocusRef?: OverlayFocusRef;
  /** The panel's scroll view, for scrolling a chosen row into sight. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** Classes for the trigger pressable, replacing its default padding. @default 'px-4 py-3' */ triggerClassName?: string;
  /** Heading and initial modal focus. */ title?: string;
  /** Short non-interactive help text. Enables hint behavior when supplied. */
  hint?: string;
  /** Localize the close action for an interactive popover. */
  messages?: { close?: string };
  /** Shows the title; when hidden it still names the panel for screen readers. @default true */ showTitle?: boolean;
  /** The close button: always, only while a screen reader is on, or never. @default 'always' */ closeButton?:
    'always' | 'screen-reader' | 'never';
  /** Use an accessible corner icon or a text action. @default 'text' */
  closeButtonStyle?: 'text' | 'icon';
  /** Panel spacing: roomy, or tight for menus. @default 'comfortable' */ density?:
    'comfortable' | 'compact';
  /** Which edge of the trigger the panel lines up with. @default 'auto' */ align?: PopoverAlign;
  /** Prefer below the trigger and shrink to available room, or flip automatically. @default 'auto' */
  side?: PopoverSide;
  /** Draw a pointer toward the trigger with an explicit side. */ pointer?: boolean;
  /** Keep the background visible while the popover is open. */ clearBackdrop?: boolean;
  /** Maximum panel height before scrolling. @default unlimited */
  maxContentHeight?: number;
  /** Trigger-only press character, independent of the panel. @default motion */ triggerMotion?: MotionOverride;
  /** Reports the placed, clipped window viewport; null while closed or unmeasured. @default undefined */ onViewportChange?: (
    viewport: PopoverViewport | null,
  ) => void;
  /** Body/independent controls. */ children?: ReactNode;
  /** Controlled visibility. */ open?: boolean;
  /** Initial visibility. @default false */ defaultOpen?: boolean;
  /** Reports visibility intent. */ onOpenChange?: (open: boolean) => void;
  /** Trigger convention. @default 'tap' */ activation?: 'tap' | 'longPress';
  /** Modal focus behavior. @default true */ modal?: boolean;
  /** Close action label. @default 'Close' */ closeLabel?: string;
  /** Preferred width, or `anchor` to match the trigger's width; clamped to the viewport. @default 320 */ width?:
    number | 'anchor';
  /** Disable opening. */ disabled?: boolean;
  /** Press feedback. */ haptics?: boolean;
  /** Shared overlay/press character. */ motion?: MotionOverride;
  /** Trigger wrapper classes. */ className?: string;
  /** Keep content in this scope's window for held gestures, or use a native modal window. @default 'window' */ presentation?:
    'window' | 'inline';
  /** Root identifier. */ testID?: string;
};
/** Measured trigger-anchored content with safe-area, rotation and keyboard bounds. */
export function Popover({
  triggerLabel,
  trigger,
  anchor: anchorContent,
  returnFocusRef,
  initialFocusRef,
  scrollRef,
  triggerClassName = 'px-4 py-3',
  title = triggerLabel,
  hint,
  messages,
  showTitle = true,
  closeButton = 'always',
  closeButtonStyle = 'text',
  density = 'comfortable',
  align = 'auto',
  side = 'auto',
  pointer = false,
  clearBackdrop,
  maxContentHeight = Infinity,
  children,
  triggerMotion,
  onViewportChange,
  open,
  defaultOpen = false,
  onOpenChange,
  activation = 'tap',
  modal = true,
  closeLabel = 'Close',
  width = 320,
  disabled,
  haptics,
  motion,
  className,
  presentation = 'window',
  testID,
}: PopoverProps) {
  const [visible, setVisible] = useControllableState({
    value: open,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const hintId = useId();
  const hintMode = hint !== undefined;
  const webHint = hintMode && Platform.OS === 'web';
  const interest = useRef({ hover: false, focus: false });
  const closeHintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeHintTimer.current), []);
  useEffect(() => {
    if (!webHint || !visible) return undefined;
    const web = globalThis as typeof globalThis & {
      document?: {
        addEventListener(type: 'keydown', listener: (event: { key: string }) => void): void;
        removeEventListener(type: 'keydown', listener: (event: { key: string }) => void): void;
      };
    };
    const escape = (event: { key: string }) => {
      if (event.key === 'Escape') setVisible(false);
    };
    web.document?.addEventListener('keydown', escape);
    return () => web.document?.removeEventListener('keydown', escape);
  }, [setVisible, visible, webHint]);
  function updateInterest(kind: 'hover' | 'focus', value: boolean) {
    interest.current[kind] = value;
    clearTimeout(closeHintTimer.current);
    if (disabled) return;
    if (interest.current.hover || interest.current.focus) setVisible(true);
    else closeHintTimer.current = setTimeout(() => setVisible(false), 120);
  }
  useEffect(() => {
    if (hintMode && visible && !disabled && Platform.OS !== 'web')
      AccessibilityInfo.announceForAccessibility(hint);
  }, [disabled, hint, hintMode, visible]);
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const heading = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  const [height, setHeight] = useState(240);
  const [scrollY, setScrollY] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [reader, setReader] = useState(false);
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const measure = useCallback(() => {
    anchorRef.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      if (measuredWidth <= 0 || measuredHeight <= 0) return;
      setAnchor((current) =>
        current?.x === x &&
        current.y === y &&
        current.width === measuredWidth &&
        current.height === measuredHeight
          ? current
          : { x, y, width: measuredWidth, height: measuredHeight },
      );
    });
  }, []);
  useEffect(() => {
    if (visible) measure();
  }, [visible, screen.width, screen.height, keyboardTop, measure]);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (alive) setReader(value);
      })
      .catch(() => {
        if (alive) setReader(true);
      });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    // iOS announces the keyboard before it moves, so the panel travels with it; Android only after.
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (event) =>
      setKeyboardTop(event.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboardTop(null),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (width !== 'anchor' && (!Number.isFinite(width) || width <= 0))
    throw new RangeError('Popover width must be positive.');
  const panelWidth = width === 'anchor' ? (anchor?.width ?? 0) : width;
  // Stable geometry and callbacks keep the overlay host from re-registering on every render.
  const placement = useMemo(() => {
    if (!anchor) return undefined;
    const size = { width: panelWidth, height: Math.min(height, maxContentHeight) };
    const bounds = {
      left: insets.left + 16,
      top: insets.top + 16,
      right: screen.width - insets.right - 16,
      bottom: Math.max(
        insets.top + 16,
        Math.min(
          screen.height - insets.bottom - 16,
          keyboardTop == null ? screen.height : keyboardTop - 16,
        ),
      ),
    };
    if (side !== 'auto' && side !== 'below')
      return placeDirectionalPopover(anchor, size, bounds, align, side, I18nManager.isRTL);
    return {
      panel: popoverPlacement(anchor, size, bounds, align, side, keyboardTop != null),
      side: null,
      pointer: 0,
    };
  }, [
    align,
    side,
    maxContentHeight,
    anchor,
    height,
    insets.bottom,
    insets.left,
    insets.right,
    insets.top,
    keyboardTop,
    screen.height,
    screen.width,
    panelWidth,
  ]);
  const geometry = placement?.panel;
  const pointerSide = pointer ? placement?.side : null;
  const pointerOffset = (placement?.pointer ?? 0) - 6;
  useEffect(() => {
    onViewportChange?.(
      visible && !disabled && geometry
        ? {
            x: geometry.left,
            y: geometry.top,
            width: geometry.width,
            height: geometry.maxHeight,
            scrollY,
          }
        : null,
    );
  }, [disabled, geometry, onViewportChange, scrollY, visible]);
  const dismiss = useCallback(() => setVisible(false), [setVisible]);
  const compact = density === 'compact';
  const showClose =
    !hintMode && (closeButton === 'always' || (closeButton === 'screen-reader' && reader));
  return (
    <View ref={anchorRef} collapsable={false} onLayout={measure} className={className}>
      {anchorContent !== undefined ? anchorContent : null}
      {anchorContent !== undefined ? null : (
        <Pressable
          ref={triggerRef}
          disabled={disabled}
          motion={triggerMotion ?? motion}
          haptics={haptics}
          accessibilityState={hintMode ? undefined : { expanded: visible }}
          aria-describedby={webHint && visible ? hintId : undefined}
          onHoverIn={webHint ? () => updateInterest('hover', true) : undefined}
          onHoverOut={webHint ? () => updateInterest('hover', false) : undefined}
          onFocus={webHint ? () => updateInterest('focus', true) : undefined}
          onBlur={webHint ? () => updateInterest('focus', false) : undefined}
          accessibilityActions={[{ name: 'activate', label: triggerLabel }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'activate' && !disabled) setVisible(true);
          }}
          onPress={() => {
            if (hintMode ? reader : activation === 'tap' || reader) setVisible(!visible);
          }}
          onLongPress={() => setVisible(true)}
          accessibilityLabel={trigger != null ? triggerLabel : undefined}
          className={triggerClassName}
          testID={testID ? `${testID}-trigger` : undefined}
        >
          {trigger ?? <Text>{triggerLabel}</Text>}
        </Pressable>
      )}
      <OverlayPortal
        presentation={hintMode ? 'inline' : presentation}
        open={visible && !disabled && (!hintMode || geometry !== undefined)}
        modal={hintMode ? false : modal}
        placement={geometry ? 'anchor' : 'center'}
        contentStyle={geometry}
        clearBackdrop={clearBackdrop}
        surfaceRole={hintMode || pointerSide ? undefined : 'menu'}
        contentOverflowVisible={Boolean(pointerSide)}
        contentClassName={pointerSide ? 'border border-primary/45' : undefined}
        onDismiss={dismiss}
        initialFocusRef={initialFocusRef ?? heading}
        returnFocusRef={returnFocusRef ?? (anchorContent !== undefined ? anchorRef : triggerRef)}
        motion={motion}
        testID={testID}
      >
        {pointerSide ? (
          <View
            pointerEvents="none"
            className="absolute z-10 h-3 w-3 rounded-none border-primary/45 bg-card"
            testID={testID ? `${testID}-pointer` : undefined}
            style={[
              { transform: [{ rotate: '45deg' }] },
              pointerSide === 'top'
                ? { bottom: -6, left: pointerOffset, borderRightWidth: 1, borderBottomWidth: 1 }
                : pointerSide === 'bottom'
                  ? { top: -6, left: pointerOffset, borderLeftWidth: 1, borderTopWidth: 1 }
                  : pointerSide === 'left'
                    ? { right: -6, top: pointerOffset, borderTopWidth: 1, borderRightWidth: 1 }
                    : { left: -6, top: pointerOffset, borderBottomWidth: 1, borderLeftWidth: 1 },
            ]}
          />
        ) : null}
        {showClose && closeButtonStyle === 'icon' ? (
          <Pressable
            accessibilityLabel={messages?.close ?? closeLabel}
            onPress={dismiss}
            className="absolute end-2 top-2 z-10 items-center justify-center rounded-full"
          >
            <View className="h-4 w-4 items-center justify-center">
              <View className="absolute h-0.5 w-4 rotate-45 rounded-full bg-muted-foreground" />
              <View className="absolute h-0.5 w-4 -rotate-45 rounded-full bg-muted-foreground" />
            </View>
          </Pressable>
        ) : null}
        {hintMode ? (
          <View
            nativeID={hintId}
            role={webHint ? 'tooltip' : undefined}
            onPointerEnter={webHint ? () => updateInterest('hover', true) : undefined}
            onPointerLeave={webHint ? () => updateInterest('hover', false) : undefined}
            className="px-3 py-2"
          >
            <Text variant="subheadline">{hint}</Text>
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false}
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            onScroll={
              onViewportChange
                ? (event) => setScrollY(event.nativeEvent.contentOffset.y)
                : undefined
            }
            scrollEventThrottle={16}
            onContentSizeChange={(_w, h) => setHeight((current) => (current === h ? current : h))}
            contentContainerStyle={compact ? { padding: 6, gap: 2 } : { padding: 16, gap: 12 }}
          >
            <View
              ref={heading}
              accessible
              accessibilityRole="header"
              accessibilityLabel={title}
              style={
                showTitle ? undefined : { position: 'absolute', width: 1, height: 1, opacity: 0 }
              }
            >
              {showTitle ? (
                // The wrapper is the heading; the text inside must not be a second one.
                <Text variant="title-3" accessible={false} accessibilityRole="none">
                  {title}
                </Text>
              ) : null}
            </View>
            {children}
            {showClose && closeButtonStyle === 'text' ? (
              <Button variant="ghost" motion={motion} haptics={haptics} onPress={dismiss}>
                {messages?.close ?? closeLabel}
              </Button>
            ) : null}
          </ScrollView>
        )}
      </OverlayPortal>
    </View>
  );
}
