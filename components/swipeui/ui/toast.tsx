// swipeui:toast@5.1.3
import { ThemeMaterialScope, useThemeSurface } from '@/components/swipeui/lib/theme';
import { OverlayPortal } from '@/components/swipeui/lib/overlay-host';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Platform,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  FadeOutUp,
  LinearTransition,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useCSSVariable } from 'uniwind';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { ToastDetails } from '@/components/swipeui/ui/toast-details';
import { ToastIcon } from '@/components/swipeui/ui/toast-icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/swipeui/ui/button';
import { Text } from '@/components/swipeui/ui/text';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';
import { useToastGesture } from '@/components/swipeui/ui/use-toast-gesture';
import { FeedbackGlyph, resolveFeedback } from '@/components/swipeui/lib/feedback-core';
import type { FeedbackContent } from '@/components/swipeui/lib/feedback-core';
export type ToastMessage = FeedbackContent & {
  /** Content-width pill or notification card. @default 'card' */
  appearance?: 'card' | 'pill';
  /** Expand long supporting text inline. @default false */
  expandable?: boolean;
  /** Preview line count before expansion. @default 2 */
  detailPreviewLines?: number;
  /** Fade the final preview line. @default true */
  detailFade?: boolean;
  /** Blur the final preview line independently of its fade. @default true */
  detailBlur?: boolean;
  /** Caller wording for inline details. */
  detailMessages?: { more: string; less: string };
  /** Exit direction, independently of the safe-area placement. @default 'fade' */
  exitDirection?: 'fade' | 'up';
  /** Show a close control; pills offer an accessibility dismiss action. @default true for cards */
  showDismiss?: boolean;
  /** Leading status symbol; null hides it. @default a symbol matching tone */
  icon?: ReactNode;
  /** Optional action; defaults to persistent until manually dismissed. */
  action?: { label: string; onPress: () => void };
  /** Functional visibility time; 0 persists. Pauses for accessibility/interaction/background. @default 1800, or 0 with an action */
  duration?: number;
};
export type ToastEntry = ToastMessage & { id: string; revision: number };
type ToastContextValue = {
  entries: readonly ToastEntry[];
  show: (message: ToastMessage) => string;
  dismiss: (id: string) => void;
  update: (id: string, message: Partial<ToastMessage>) => void;
  clear: () => void;
  register: (id: string) => () => void;
};
const ToastContext = createContext<ToastContextValue | null>(null);
/** Router-independent queue; put one provider and one ToastHost/ToastStack beside the navigator. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ToastEntry[]>([]);
  const prefix = useId();
  const serial = useRef(0);
  const host = useRef<string | null>(null);
  const show = useCallback(
    (message: ToastMessage) => {
      if (
        message.duration !== undefined &&
        (!Number.isFinite(message.duration) || message.duration < 0)
      )
        throw new RangeError('Toast duration must be finite and non-negative.');
      const id = `${prefix}-${++serial.current}`;
      setEntries((current) => [...current, { ...message, id, revision: 0 }]);
      return id;
    },
    [prefix],
  );
  const dismiss = useCallback(
    (id: string) => setEntries((current) => current.filter((entry) => entry.id !== id)),
    [],
  );
  const update = useCallback((id: string, message: Partial<ToastMessage>) => {
    if (
      message.duration !== undefined &&
      (!Number.isFinite(message.duration) || message.duration < 0)
    )
      throw new RangeError('Toast duration must be finite and non-negative.');
    setEntries((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, ...message, revision: entry.revision + 1 } : entry,
      ),
    );
  }, []);
  const clear = useCallback(() => setEntries([]), []);
  const register = useCallback((id: string) => {
    if (host.current && host.current !== id)
      throw new Error('Use one ToastHost or ToastStack per ToastProvider.');
    host.current = id;
    return () => {
      if (host.current === id) host.current = null;
    };
  }, []);
  const context = useMemo(
    () => ({ entries, show, dismiss, update, clear, register }),
    [entries, show, dismiss, update, clear, register],
  );
  return <ToastContext.Provider value={context}>{children}</ToastContext.Provider>;
}
/** Enqueue, update and dismiss notifications without importing either router. */
function useToastContext() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast requires ToastProvider.');
  return context;
}
/** Enqueue, update or dismiss notifications using the root provider. */
export function useToast() {
  const { show, dismiss, update, clear } = useToastContext();
  return useMemo(() => ({ show, dismiss, update, clear }), [show, dismiss, update, clear]);
}
function useToastPause() {
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  // Native waits for its initial accessibility query before automatic expiry.
  const [reader, setReader] = useState<boolean | null>(Platform.OS === 'web' ? false : null);
  useEffect(() => {
    let active = true;
    // RN Web always returns true here; browsers cannot detect assistive technology.
    // Web keyboard focus pauses the controls instead; native retains screen-reader persistence.
    if (Platform.OS !== 'web')
      void AccessibilityInfo.isScreenReaderEnabled()
        .then((value) => {
          if (active) setReader(value);
        })
        .catch(() => {
          if (active) setReader(true);
        });
    const screenReader =
      Platform.OS === 'web'
        ? undefined
        : AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    const app = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => {
      active = false;
      screenReader?.remove();
      app.remove();
    };
  }, []);
  return !foreground || reader !== false;
}
function useToastExpiry(duration: number, paused: boolean, onDismiss: () => void) {
  const remaining = useRef(duration);
  useEffect(() => {
    remaining.current = duration;
  }, [duration]);
  useEffect(() => {
    if (paused || duration === 0) return;
    const started = Date.now();
    const timer = setTimeout(onDismiss, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [duration, paused, onDismiss]);
}
export type ToastProps = ToastMessage & {
  /** Stack body expansion; separate from message actions. @default undefined */
  onExpand?: (expanded?: boolean) => void;
  /** Current stack expansion for its named toggle. @default false */
  stackExpanded?: boolean;
  /** Notify the host when an interaction pauses automatic collapse. */
  onInteractionChange?: (active: boolean) => void;
  /** Dismissal handler for close, swipe and expiry. */
  onDismiss: () => void;
  /** Pause expiration, for example while a stack is expanded. @default false */
  paused?: boolean;
  /** Announce and give feedback when revealed by a stack. @default true */
  announce?: boolean;
  /** Feedback when shown. @default true */
  haptics?: boolean;
  /** Shared overlay/press motion. */
  motion?: MotionOverride;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** Non-modal notification. Screen-reader users get persistent content and named action/dismiss controls. */
export function Toast({
  preset,
  title: customTitle,
  description: customDescription,
  icon,
  action,
  tone: customTone,
  appearance = 'card',
  exitDirection = 'fade',
  showDismiss = appearance === 'card',
  expandable = false,
  detailPreviewLines = 2,
  detailFade = true,
  detailBlur = true,
  detailMessages,
  duration = action ? 0 : 1800,
  onDismiss,
  onExpand,
  stackExpanded = false,
  onInteractionChange,
  paused,
  announce = true,
  haptics = true,
  motion: override,
  className,
  style,
  testID,
}: ToastProps) {
  if (!Number.isFinite(duration) || duration < 0)
    throw new RangeError('Toast duration must be finite and non-negative.');
  const {
    title,
    description: detail,
    tone,
    glyph,
  } = resolveFeedback({
    preset,
    title: customTitle,
    description: customDescription,
    tone: customTone,
  } as FeedbackContent);
  const description = appearance === 'pill' ? undefined : detail;
  const glassTone = tone === 'error' ? 'destructive' : tone === 'neutral' ? undefined : tone;
  const glass = useThemeSurface(
    'feedback',
    appearance === 'pill' ? 'rounded-full' : 'rounded-card',
    true,
    appearance === 'pill' ? undefined : glassTone,
    'wash',
  );
  const announced = useRef(false);
  const longPressed = useRef(false);
  const motion = useMotion('overlay', override);
  const layout = useMotion('layout', override);
  const feedback = useHaptics(haptics);
  const [foreground, statusColour] = useCSSVariable([
    '--color-foreground',
    tone === 'info' || tone === 'neutral'
      ? '--color-foreground'
      : tone === 'error'
        ? '--color-destructive'
        : `--color-${tone}`,
  ]);
  const iconColour = String(statusColour),
    closeColour = String(foreground);
  const [width, setWidth] = useState(0);
  const [touching, setTouching] = useState(false);
  const interact = (active: boolean) => {
    setTouching(active);
    onInteractionChange?.(active);
  };
  const lifecyclePaused = useToastPause();
  useToastExpiry(duration, Boolean(paused || touching || lifecyclePaused), onDismiss);
  const { gesture, offset } = useToastGesture(onDismiss, width, override, testID);
  const translate = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  useEffect(() => {
    if (!announce || announced.current) return;
    announced.current = true;
    if (Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility([title, description].filter(Boolean).join('. '));
    if (tone === 'success') feedback.notification('success');
    else if (tone === 'error') feedback.notification('error');
    else if (tone === 'warning') feedback.notification('warning');
    else feedback.selection();
  }, [title, description, tone, feedback, announce]);
  const titleNode = (
    <Text
      className={cn(
        'font-semibold',
        appearance === 'pill' &&
          {
            neutral: 'text-foreground',
            info: 'text-info',
            success: 'text-success',
            warning: 'text-warning',
            error: 'text-destructive',
          }[tone],
      )}
      style={{ includeFontPadding: true }}
      testID={testID ? `${testID}-title` : undefined}
    >
      {title}
    </Text>
  );
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={() => interact(true)}
        onTouchEnd={() => interact(false)}
        onTouchCancel={() => interact(false)}
        entering={glass ? undefined : FadeIn.duration(motion.fade.duration)}
        exiting={
          glass
            ? undefined
            : (exitDirection === 'up' ? FadeOutUp : FadeOut).duration(motion.exit.duration)
        }
        layout={
          expandable
            ? undefined
            : LinearTransition.springify()
                .duration(layout.spring.duration)
                .dampingRatio(layout.spring.dampingRatio)
        }
        className={cn(
          'max-w-full shrink-0 self-center justify-center overflow-hidden bg-card shadow-raised',
          appearance === 'pill'
            ? 'min-h-11 rounded-full px-4 py-2'
            : description
              ? expandable
                ? 'rounded-card px-4 pt-4 pb-0'
                : 'rounded-card px-4 py-4'
              : 'rounded-card px-3 py-2',
          description && 'w-full',
          glass && 'bg-transparent',
          className,
        )}
        style={[translate, style]}
        accessibilityActions={[
          { name: 'dismiss', label: `Dismiss ${title}` },
          ...(onExpand
            ? [
                {
                  name: stackExpanded ? 'collapse' : 'expand',
                  label: stackExpanded ? 'Collapse notifications' : 'Expand notifications',
                },
              ]
            : []),
        ]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'dismiss') onDismiss();
          else if (event.nativeEvent.actionName === 'expand') onExpand?.(true);
          else if (event.nativeEvent.actionName === 'collapse') onExpand?.(false);
        }}
        testID={testID}
      >
        {glass}
        <View
          className={cn(
            'max-w-full shrink-0 flex-row gap-3',
            description ? 'items-start' : 'items-center',
          )}
        >
          {icon !== null ? (
            <View
              accessible={false}
              className="h-6 w-6 shrink-0 items-center justify-center"
              testID={testID ? `${testID}-icon` : undefined}
            >
              {icon ??
                (glyph || tone === 'neutral' ? (
                  <FeedbackGlyph name={glyph ?? tone} tone={tone} />
                ) : (
                  <ToastIcon kind={tone} color={iconColour} />
                ))}
            </View>
          ) : null}
          <View
            accessibilityLiveRegion="polite"
            className={cn('min-w-0 gap-1', description ? 'flex-1' : 'shrink')}
          >
            {onExpand ? (
              <Pressable
                onPressIn={() => {
                  longPressed.current = false;
                }}
                onLongPress={() => {
                  longPressed.current = true;
                  onExpand(true);
                }}
                onPress={() => {
                  if (!longPressed.current) onExpand();
                }}
                onFocus={() => setTouching(true)}
                onBlur={() => setTouching(false)}
                accessibilityLabel={
                  stackExpanded ? 'Collapse notifications' : 'Expand notifications'
                }
                accessibilityHint="Long press to expand the notification stack"
                accessibilityState={{ expanded: stackExpanded }}
                className={
                  description ? 'min-h-6 min-w-0 justify-start' : 'min-h-11 min-w-0 justify-center'
                }
                hitSlop={description ? { top: 10, bottom: 10 } : undefined}
                haptics={false}
                motion={override}
              >
                {titleNode}
              </Pressable>
            ) : (
              titleNode
            )}
            {description ? (
              <ToastDetails
                description={description}
                expandable={expandable}
                previewLines={detailPreviewLines}
                fade={glass ? false : detailFade}
                blur={glass ? false : detailBlur}
                messages={detailMessages}
                motion={override}
                onInteraction={setTouching}
                testID={testID ? `${testID}-description` : undefined}
              />
            ) : null}
            {action && description ? (
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 self-start px-2"
                motion={override}
                onFocus={() => setTouching(true)}
                onBlur={() => setTouching(false)}
                onPress={() => {
                  action.onPress();
                  onDismiss();
                }}
              >
                {action.label}
              </Button>
            ) : null}
          </View>
          {action && !description ? (
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 shrink-0 self-center px-2"
              motion={override}
              onFocus={() => setTouching(true)}
              onBlur={() => setTouching(false)}
              onPress={() => {
                action.onPress();
                onDismiss();
              }}
            >
              {action.label}
            </Button>
          ) : null}
          {showDismiss ? (
            <Pressable
              haptics={false}
              onFocus={() => setTouching(true)}
              onBlur={() => setTouching(false)}
              motion={override}
              accessibilityLabel={`Dismiss ${title}`}
              className={cn(
                'h-11 w-11 shrink-0 items-end',
                description ? 'justify-start' : 'justify-center',
              )}
              onPress={onDismiss}
              testID={testID ? `${testID}-close` : undefined}
            >
              <View className="h-7 w-7 items-center justify-center rounded-full bg-foreground/8">
                <ToastIcon kind="close" color={closeColour} />
              </View>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </GestureDetector>
  );
}
export type ToastHostProps = {
  /** Single FIFO notification or a fanning stack. @default 'stack' */
  presentation?: 'single' | 'stack';
  /** Collapse an expanded stack after this idle interval; zero persists. @default 3500 */
  collapseAfter?: number;
  /** Safe-area edge. @default 'bottom' */
  placement?: 'top' | 'bottom';
  /** Initial stack expansion. @default false */
  defaultExpanded?: boolean;
  /** Maximum simultaneously displayed stack cards. @default 3 */
  maxVisible?: number;
  /** Add keyboard or navigator clearance when needed. @default 0 */
  offset?: number;
  /** Show feedback. @default true */
  haptics?: boolean;
  /** Shared overlay/press motion. */
  motion?: MotionOverride;
  /** Root classes. */
  className?: string;
  /** Root ID. */
  testID?: string;
};
/** Exactly one host above navigation; safe-area aware and pointer-transparent outside notification cards. */
export function ToastHost({
  presentation = 'stack',
  collapseAfter = 3500,
  placement = 'bottom',
  maxVisible = 3,
  defaultExpanded = false,
  offset = 0,
  haptics,
  motion,
  className,
  testID,
}: ToastHostProps) {
  const { entries, dismiss, register } = useToastContext();
  const id = useId();
  const insets = useSafeAreaInsets();
  const { height, width: windowWidth } = useWindowDimensions();
  const [frameWidth, setFrameWidth] = useState(windowWidth);
  const cardWidth = Math.max(0, Math.min(384, frameWidth - 32));
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [interacting, setInteracting] = useState(false);
  const paused = useToastPause();
  useEffect(() => {
    if (!expanded || !collapseAfter || paused || interacting) return;
    const timer = setTimeout(() => setExpanded(false), collapseAfter);
    return () => clearTimeout(timer);
  }, [expanded, collapseAfter, paused, interacting]);
  if (!Number.isFinite(collapseAfter) || collapseAfter < 0)
    throw new RangeError('Toast collapseAfter must be finite and non-negative.');
  const [frontHeight, setFrontHeight] = useState(0);
  const [frontWidth, setFrontWidth] = useState(0);
  useEffect(() => register(id), [register, id]);
  if (expanded && entries.length === 1) setExpanded(false);
  if (!Number.isInteger(maxVisible) || maxVisible < 1 || maxVisible > 10)
    throw new RangeError('Toast maxVisible must be from 1 to 10.');
  const stacked = presentation === 'stack';
  const ordered = stacked ? [...entries].reverse() : entries;
  const visible = ordered.slice(0, stacked ? (expanded ? entries.length : maxVisible) : 1);
  if (visible.length === 0) return null;
  const availableHeight = Math.max(80, height - insets.top - insets.bottom - offset - 120);
  const collapsedHeight = frontHeight + Math.max(0, visible.length - 1) * 8;
  const scrollable = expanded || collapsedHeight > availableHeight;
  const cards = visible.map((entry, index) => (
    <View
      className={cn(
        'max-w-full shrink-0 self-center',
        index > 0 && !expanded && 'bg-card shadow-raised',
        index > 0 && !expanded && (entry.appearance === 'pill' ? 'rounded-full' : 'rounded-card'),
      )}
      key={`${entry.id}-${entry.revision}`}
      testID={testID ? `${testID}-${entry.id}-frame` : undefined}
      collapsable={false}
      onLayout={
        index === 0
          ? (event) => {
              setFrontHeight(event.nativeEvent.layout.height);
              setFrontWidth(event.nativeEvent.layout.width);
            }
          : undefined
      }
      pointerEvents={expanded || index === 0 ? 'auto' : 'none'}
      accessibilityElementsHidden={!expanded && index > 0}
      importantForAccessibility={!expanded && index > 0 ? 'no-hide-descendants' : 'auto'}
      style={
        index > 0 && !expanded
          ? {
              position: 'absolute',
              [placement === 'top' ? 'top' : 'bottom']: index * 8,
              width: Math.max(0, frontWidth - index * 16),
              height: frontHeight,
              overflow: 'hidden',
              zIndex: maxVisible - index,
            }
          : {
              marginTop: index > 0 ? 8 : 0,
              zIndex: maxVisible,
              // Yoga needs a definite width before flexing the detailed text column.
              width:
                entry.appearance !== 'pill' && resolveFeedback(entry).description
                  ? cardWidth
                  : undefined,
            }
      }
    >
      <ThemeMaterialScope material={index > 0 && !expanded ? 'solid' : undefined}>
        <Toast
          {...entry}
          style={index > 0 && !expanded ? { opacity: 0 } : undefined}
          onDismiss={() => dismiss(entry.id)}
          onExpand={
            stacked && entries.length > 1 ? (next) => setExpanded(next ?? !expanded) : undefined
          }
          stackExpanded={expanded}
          onInteractionChange={setInteracting}
          announce={expanded || index === 0}
          paused={expanded || index > 0}
          motion={motion}
          haptics={haptics}
          testID={testID ? `${testID}-${entry.id}` : undefined}
        />
      </ThemeMaterialScope>
    </View>
  ));
  return (
    <OverlayPortal open modal={false} placement="free">
      <View
        pointerEvents="box-none"
        onLayout={(event) => {
          if (event.nativeEvent.layout.width > 32) setFrameWidth(event.nativeEvent.layout.width);
        }}
        className={cn('swipeui-toast-host absolute inset-x-0 items-center gap-2 px-4', className)}
        style={{ [placement]: insets[placement] + 16 + offset }}
        testID={testID}
      >
        <ScrollView showsVerticalScrollIndicator={false}
          testID={testID ? `${testID}-viewport` : undefined}
          scrollEnabled={scrollable}
          style={{
            width: cardWidth,
            flexGrow: 0,
            overflow: scrollable ? 'hidden' : 'visible',
            maxWidth: 384,
            // The first card must lay itself out before the viewport can follow its height.
            height: !expanded && frontHeight > 0 ? collapsedHeight : undefined,
            maxHeight: availableHeight,
          }}
          contentContainerStyle={{
            alignItems: 'center',
            flexShrink: 0,
            flexDirection: placement === 'bottom' && expanded ? 'column-reverse' : 'column',
            paddingTop:
              !expanded && placement === 'bottom' ? Math.max(0, visible.length - 1) * 8 : 0,
            paddingBottom:
              !expanded && placement === 'top' ? Math.max(0, visible.length - 1) * 8 : 0,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {cards}
        </ScrollView>
      </View>
    </OverlayPortal>
  );
}
