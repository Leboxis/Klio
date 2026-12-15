// swipeui:overlay-host@1.5.0
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type { GestureResponderEvent, StyleProp, TextInput, ViewStyle } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useCSSVariable } from 'uniwind';
import { ThemeMaterialScope, useThemeMaterial } from '@/components/swipeui/lib/theme';
import type { ThemeSurfaceTone } from '@/components/swipeui/lib/theme';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
/** A native node supporting accessibility focus restoration. */
export type OverlayFocusRef = RefObject<
  ComponentRef<typeof View> | ComponentRef<typeof TextInput> | null
>;
export type OverlayPortalProps = {
  /** Visibility intent; exit retention is owned by the host. */ open: boolean;
  /** Portal content, including its visible dismissal action. */ children: ReactNode;
  /** Trap accessibility within this entry. @default true */ modal?: boolean;
  /** Native window presentation, or the current scope's window for continuous held gestures. Modal accessibility/dismissal still follows modal. @default 'window' */ presentation?:
    'window' | 'inline';
  /** Allows backdrop/back/escape dismissal. @default true */ dismissible?: boolean;
  /** Requests a close; controlled callers own the final visibility. */ onDismiss?: () => void;
  /** Visual layer behind the panel, below the dismiss target. */
  backdropContent?: ReactNode;
  /** Hide the scrim while keeping outside dismissal and modal focus. */
  clearBackdrop?: boolean;
  /** Allow a decoration such as the anchor pointer to extend outside the panel. */
  contentOverflowVisible?: boolean;
  /** Classes for the outer surface, such as an outline shared with a pointer. */
  contentClassName?: string;
  /** Material may replace the component-owned panel for these overlays. */
  surfaceRole?: 'menu' | 'sheet';
  /** Semantic Glass tint for the panel. */
  surfaceTone?: ThemeSurfaceTone;
  /** Layout position. @default 'center' */ placement?: 'center' | 'bottom' | 'anchor' | 'free';
  /** Anchor/free content geometry in window coordinates. */ contentStyle?: StyleProp<ViewStyle>;
  /** First accessible node inside modal content. */ initialFocusRef?: OverlayFocusRef;
  /** Trigger to restore after dismissal. */ returnFocusRef?: OverlayFocusRef;
  /** Shared overlay character. */ motion?: MotionOverride;
  /** Disable content fading for native glass descendants. Backdrop still fades. @default true */ animateOpacity?: boolean;
  /** Root identifier. */ testID?: string;
};
type EntryRequest = OverlayPortalProps & {
  id: string;
  revision: number;
  scope: string;
  surface?: ReactNode;
};
type Entry = EntryRequest & { visibilityRevision: number };
type Dispatch = {
  upsert: (entry: EntryRequest) => void;
  remove: (id: string, revision?: number) => void;
};
const DispatchContext = createContext<Dispatch | null>(null);
const EntriesContext = createContext<readonly Entry[]>([]);
const ScopeContext = createContext('root');
/** Focus an explicitly supplied native target; composed overlays share the SDK-compatible adapter. */
export function focusOverlay(ref?: OverlayFocusRef) {
  const node = ref?.current;
  if (!node) return;
  node.focus?.();
  // SDK 57 still exposes accessibility focus through a native react tag.
  const tag = findNodeHandle(node);
  if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
}
/** One shared compositor near the app root, inside SafeAreaProvider. */
export function OverlayProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<readonly Entry[]>([]);
  const current = useRef<readonly Entry[]>([]);
  const upsert = useCallback((entry: EntryRequest) => {
    const found = current.current.findIndex((value) => value.id === entry.id);
    if (found < 0 && !entry.open) return;
    const next = [...current.current];
    const previous = next[found];
    const registered = {
      ...entry,
      visibilityRevision:
        previous?.open === entry.open ? previous.visibilityRevision : entry.revision,
    };
    if (found < 0) next.push(registered);
    else next[found] = registered;
    current.current = next;
    setEntries(next);
  }, []);
  const remove = useCallback((id: string, revision?: number) => {
    const existing = current.current.find((value) => value.id === id);
    if (
      !existing ||
      (revision !== undefined && (existing.open || existing.visibilityRevision !== revision))
    )
      return;
    const wasTop =
      [...current.current]
        .reverse()
        .find((value) => value.scope === existing.scope && value.modal !== false)?.id === id;
    const next = current.current.filter((value) => value.id !== id);
    current.current = next;
    setEntries(next);
    if (wasTop) {
      const restoreFocus = () => {
        const topEntry = [...current.current]
          .reverse()
          .find((value) => value.scope === existing.scope && value.modal !== false);
        focusOverlay(topEntry?.initialFocusRef ?? existing.returnFocusRef);
      };
      // The browser keeps the trigger outside the focus trap until the window unmounts.
      if (Platform.OS === 'web') requestAnimationFrame(restoreFocus);
      else restoreFocus();
    }
  }, []);
  const dispatch = useMemo(() => ({ upsert, remove }), [upsert, remove]);
  const modal = entries.some((entry) => entry.scope === 'root' && entry.modal !== false);
  return (
    <DispatchContext.Provider value={dispatch}>
      <EntriesContext.Provider value={entries}>
        <View
          style={{ flex: 1 }}
          onStartShouldSetResponderCapture={
            Platform.OS === 'web'
              ? undefined
              : (event) => {
                  dismissOutsideInline(entries, 'root', event);
                  return false;
                }
          }
        >
          <View
            style={{ flex: 1 }}
            accessibilityElementsHidden={modal}
            importantForAccessibility={modal ? 'no-hide-descendants' : 'auto'}
          >
            {children}
          </View>
          <OverlayHost scope="root" />
        </View>
      </EntriesContext.Provider>
    </DispatchContext.Provider>
  );
}
/** Put inside each native presentation's content to register overlays in that window. */
export function OverlayScope({ children }: { children: ReactNode }) {
  const id = useId();
  const entries = useContext(EntriesContext);
  const dispatch = useContext(DispatchContext);
  if (!dispatch) throw new Error('OverlayScope requires OverlayProvider.');
  const modal = entries.some((entry) => entry.scope === id && entry.modal !== false);
  return (
    <ScopeContext.Provider value={id}>
      <View
        style={{ flex: 1 }}
        onStartShouldSetResponderCapture={
          Platform.OS === 'web'
            ? undefined
            : (event) => {
                dismissOutsideInline(entries, id, event);
                return false;
              }
        }
      >
        <View
          style={{ flex: 1 }}
          accessibilityElementsHidden={modal}
          importantForAccessibility={modal ? 'no-hide-descendants' : 'auto'}
        >
          {children}
        </View>
        <OverlayHost scope={id} />
      </View>
    </ScopeContext.Provider>
  );
}
/** Declarative registration. Non-modal content falls back in place without a provider, for legacy ToastHost usage. */
export function OverlayPortal({
  open,
  children,
  modal = true,
  presentation = 'window',
  dismissible,
  onDismiss,
  placement,
  backdropContent,
  clearBackdrop,
  contentOverflowVisible,
  contentClassName,
  surfaceRole,
  surfaceTone,
  contentStyle,
  initialFocusRef,
  returnFocusRef,
  motion,
  animateOpacity = true,
  testID,
}: OverlayPortalProps) {
  const dispatch = useContext(DispatchContext);
  const scope = useContext(ScopeContext);
  const id = useId();
  const revision = useRef(0);
  const { material, renderSurface } = useThemeMaterial();
  const surface =
    material === 'glass' && surfaceRole
      ? renderSurface?.(surfaceRole, 'rounded-sheet', surfaceTone)
      : null;
  useLayoutEffect(() => {
    if (!dispatch) return;
    revision.current += 1;
    dispatch.upsert({
      dismissible,
      onDismiss,
      placement,
      backdropContent,
      clearBackdrop,
      contentOverflowVisible,
      contentClassName,
      contentStyle,
      initialFocusRef,
      returnFocusRef,
      motion,
      animateOpacity: animateOpacity && !surface,
      surface,
      testID,
      open,
      children: renderSurface ? (
        <ThemeMaterialScope material={material} renderSurface={renderSurface}>
          {children}
        </ThemeMaterialScope>
      ) : (
        children
      ),
      modal,
      presentation,
      id,
      revision: revision.current,
      scope,
    });
  }, [
    dispatch,
    scope,
    id,
    open,
    children,
    modal,
    presentation,
    onDismiss,
    dismissible,
    placement,
    backdropContent,
    clearBackdrop,
    contentOverflowVisible,
    contentClassName,
    contentStyle,
    initialFocusRef,
    returnFocusRef,
    motion,
    animateOpacity,
    material,
    renderSurface,
    surface,
    testID,
  ]);
  useEffect(() => () => dispatch?.remove(id), [dispatch, id]);
  if (!dispatch) {
    if (modal && open) throw new Error('Modal overlays require OverlayProvider.');
    return open ? children : null;
  }
  return null;
}
const AnimatedBackdrop = Animated.createAnimatedComponent(Pressable);
function HostedEntry({
  entry,
  top,
  windowModal,
  remove,
}: {
  entry: Entry;
  top: boolean;
  windowModal: boolean;
  remove: Dispatch['remove'];
}) {
  const motion = useMotion('overlay', entry.motion);
  const progress = useSharedValue(0);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [hostHeight, setHostHeight] = useState(0);
  // Anchored content arrives in window coordinates; the frame it sits in starts below any header
  // and inside the safe-area padding, so measure that frame and convert.
  const frameRef = useRef<ComponentRef<typeof View>>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const scrim = useCSSVariable('--color-scrim');
  const finish = useCallback(
    () => remove(entry.id, entry.visibilityRevision),
    [remove, entry.id, entry.visibilityRevision],
  );
  useEffect(() => {
    if (entry.open) progress.set(withSpring(1, motion.spring));
    else
      progress.set(
        withTiming(0, motion.exit, (done) => {
          if (done) scheduleOnRN(finish);
        }),
      );
    return () => cancelAnimation(progress);
  }, [entry.open, motion.spring, motion.exit, progress, finish]);
  useEffect(() => {
    if (!top || !entry.open || entry.modal === false) return;
    const frame = requestAnimationFrame(() => focusOverlay(entry.initialFocusRef));
    return () => cancelAnimationFrame(frame);
  }, [top, entry.open, entry.modal, entry.initialFocusRef]);
  const animateOpacity = entry.animateOpacity !== false;
  const freePlacement = entry.placement === 'free';
  const style = useAnimatedStyle(() => ({
    opacity: !animateOpacity ? 1 : Math.max(0, Math.min(1, progress.get())),
    transform: [{ scale: motion.reduced || freePlacement ? 1 : 0.96 + 0.04 * progress.get() }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, progress.get())),
  }));
  const dismiss = () => {
    if (top && entry.dismissible !== false && entry.open) entry.onDismiss?.();
  };
  // On web the window handles Escape. The inline handler is for overlays without a window.
  const handleAccessibilityEscape = Platform.OS === 'web' && windowModal ? undefined : dismiss;
  const placement = entry.placement ?? 'center';
  if (placement === 'free')
    return (
      <Animated.View
        pointerEvents={entry.modal !== false && (!top || !entry.open) ? 'none' : 'box-none'}
        accessibilityViewIsModal={top && entry.modal !== false}
        accessibilityElementsHidden={entry.modal !== false && (!top || !entry.open)}
        importantForAccessibility={
          entry.modal !== false && (!top || !entry.open) ? 'no-hide-descendants' : 'auto'
        }
        onAccessibilityEscape={handleAccessibilityEscape}
        style={[
          { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
          entry.modal !== false ? backdropStyle : undefined,
        ]}
        testID={entry.testID}
      >
        {entry.children}
      </Animated.View>
    );

  return (
    <View
      pointerEvents={top && entry.open ? 'box-none' : 'none'}
      role={entry.presentation === 'inline' && entry.modal !== false ? 'dialog' : undefined}
      accessibilityViewIsModal={top && entry.modal !== false}
      accessibilityElementsHidden={!top || !entry.open}
      importantForAccessibility={top && entry.open ? 'auto' : 'no-hide-descendants'}
      onAccessibilityEscape={handleAccessibilityEscape}
      style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
      testID={entry.testID}
    >
      {entry.modal !== false ? (
        <AnimatedBackdrop
          accessible={false}
          importantForAccessibility="no"
          onPress={dismiss}
          style={[
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor:
                !entry.clearBackdrop && typeof scrim === 'string' ? scrim : undefined,
            },
            backdropStyle,
          ]}
          testID={entry.testID ? `${entry.testID}-backdrop` : undefined}
        >
          {entry.backdropContent ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              {entry.backdropContent}
            </View>
          ) : null}
        </AnimatedBackdrop>
      ) : null}
      <KeyboardAvoidingView
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{
          flex: 1,
          justifyContent: placement === 'bottom' ? 'flex-end' : 'center',
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 16,
          paddingHorizontal: 16,
        }}
      >
        <View
          pointerEvents="box-none"
          ref={frameRef}
          onLayout={(event) => {
            setHostHeight(event.nativeEvent.layout.height);
            frameRef.current?.measureInWindow((x, y) =>
              setOrigin((current) =>
                current && current.x === x && current.y === y ? current : { x, y },
              ),
            );
          }}
          style={{ flex: 1, justifyContent: placement === 'bottom' ? 'flex-end' : 'center' }}
        >
          <Animated.View
            testID={entry.testID ? `${entry.testID}-content` : undefined}
            className={`rounded-sheet ${entry.surface ? 'bg-transparent' : 'bg-card'} shadow-floating ${entry.contentOverflowVisible ? '' : 'overflow-hidden'} ${entry.contentClassName ?? ''}`}
            style={[
              {
                flexShrink: 1,
                maxHeight: Math.max(
                  0,
                  Math.min(height - insets.top - insets.bottom - 32, hostHeight || height),
                ),
                width: '100%',
                alignSelf: 'center',
              },
              placement === 'anchor' ? { position: 'absolute' } : { maxWidth: 480 },
              placement === 'anchor' ? toHost(entry.contentStyle, origin) : entry.contentStyle,
              style,
            ]}
          >
            {entry.surface}
            {entry.children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
/** Converts anchored window coordinates into the hosting frame; hidden until that frame is measured. */
function toHost(
  contentStyle: StyleProp<ViewStyle>,
  origin: { x: number; y: number } | null,
): StyleProp<ViewStyle> {
  if (!origin) return [contentStyle, { opacity: 0 }];
  const flat = StyleSheet.flatten(contentStyle) ?? {};
  return {
    ...flat,
    ...(typeof flat.left === 'number' ? { left: flat.left - origin.x } : null),
    ...(typeof flat.top === 'number' ? { top: flat.top - origin.y } : null),
  };
}
function OverlayHost({ scope }: { scope: string }) {
  const all = useContext(EntriesContext);
  const dispatch = useContext(DispatchContext);
  const entries = all.filter((entry) => entry.scope === scope);
  const top = [...entries].reverse().find((entry) => entry.modal !== false);
  // An inline menu inside an existing window modal must keep that window in place too.
  const windowModal = entries.some(
    (entry) => entry.modal !== false && entry.presentation !== 'inline',
  );
  useEffect(() => {
    if (!top || windowModal || top.presentation !== 'inline' || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (top.open && top.dismissible !== false) top.onDismiss?.();
      return true;
    });
    return () => subscription.remove();
  }, [top, windowModal]);
  if (!dispatch || !entries.length) return null;
  const content = (
    <>
      {entries.map((entry) => (
        <HostedEntry
          key={entry.id}
          entry={entry}
          top={entry.modal === false || entry.id === top?.id}
          windowModal={windowModal}
          remove={dispatch.remove}
        />
      ))}
    </>
  );
  if (!windowModal)
    return (
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
      >
        {content}
      </View>
    );
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (top?.open && top.dismissible !== false) top.onDismiss?.();
      }}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>{content}</GestureHandlerRootView>
    </Modal>
  );
}

/** Observe native outside touches without claiming the responder or covering an editable anchor. */
function dismissOutsideInline(
  entries: readonly Entry[],
  scope: string,
  event: GestureResponderEvent,
) {
  if (Platform.OS === 'web') return;
  const entry = [...entries].reverse().find((item) => item.scope === scope && item.open);
  if (
    !entry ||
    entry.modal !== false ||
    entry.dismissible === false ||
    !entry.onDismiss ||
    entry.placement !== 'anchor'
  )
    return;
  const { pageX: x, pageY: y } = event.nativeEvent;
  const frame = StyleSheet.flatten(entry.contentStyle);
  if (
    !frame ||
    typeof frame.left !== 'number' ||
    typeof frame.top !== 'number' ||
    typeof frame.width !== 'number' ||
    typeof frame.maxHeight !== 'number'
  )
    return;
  if (
    x >= frame.left &&
    x <= frame.left + frame.width &&
    y >= frame.top &&
    y <= frame.top + frame.maxHeight
  )
    return;
  const dismiss = entry.onDismiss;
  const anchor = entry.returnFocusRef?.current;
  if (anchor?.measureInWindow) {
    anchor.measureInWindow((left, top, width, height) => {
      if (x < left || x > left + width || y < top || y > top + height) dismiss();
    });
  } else dismiss();
}
