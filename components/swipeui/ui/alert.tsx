// swipeui:alert@3.2.2
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { Button } from '@/components/swipeui/ui/button';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';
import { FeedbackGlyph, resolveFeedback } from '@/components/swipeui/lib/feedback-core';
import type { FeedbackContent, FeedbackTone } from '@/components/swipeui/lib/feedback-core';
import { Dialog } from '@/components/swipeui/overlay/dialog';
import type { DialogProps } from '@/components/swipeui/overlay/dialog';

const TONE_TEXT: Record<FeedbackTone, string> = {
  neutral: 'text-foreground',
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-destructive',
};
const TONE_BORDER: Record<FeedbackTone, string> = {
  neutral: 'border-border',
  info: 'border-info',
  success: 'border-success',
  warning: 'border-warning',
  error: 'border-destructive',
};
const TONE_FILL: Record<FeedbackTone, string> = {
  neutral: 'bg-foreground',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-destructive',
};
const ON_TONE: Record<FeedbackTone, string> = {
  neutral: 'text-background',
  info: 'text-info-foreground',
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  error: 'text-destructive-foreground',
};
export type AlertProps = FeedbackContent & {
  /** Compact title row with a reserved cross slot and no Dismiss pill. @default false */
  compact?: boolean;
  /** Surface treatment. @default 'filled' */
  appearance?: 'filled' | 'tinted' | 'outline';
  /** Outline follows the title tone or stays neutral. @default 'tone' */
  outlineTone?: 'tone' | 'neutral';
  /** Leading semantic accent. @default false */
  accent?: boolean;
  /** Render the leading icon. @default true */
  showIcon?: boolean;
  /** Render the title. @default true */
  showTitle?: boolean;
  /** Render supporting content; banners always stay compact. @default true */
  showDescription?: boolean;
  /** Decorative icon; null also hides it. */
  icon?: ReactNode;
  /** Inline card or a solid compact pushing banner. @default 'inline' */
  variant?: 'inline' | 'banner';
  /** Optional named corrective action. */
  action?: { label: string; onPress: () => void };
  /** Dismiss callback, shared by the independently enabled controls. */
  onDismiss?: () => void;
  /** Show the semantic Dismiss pill when a callback exists. @default true */
  showDismiss?: boolean;
  /** Show a circular cross when a callback exists. @default false */
  showClose?: boolean;
  /** Caller-owned wording for the pill and accessible close action. @default 'Dismiss' */
  dismissLabel?: string;
  /** Optional text-column width; title and detail wrap within the same column. */
  contentWidth?: ViewStyle['width'];
  /** Banner lifetime in milliseconds; 0 persists. @default 1800 for banner, 0 for inline */
  duration?: number;
  /** Whether visible. @default true */
  visible?: boolean;
  /** Shared overlay/layout/press motion. */
  motion?: MotionOverride;
  /** Action haptics. @default true */
  haptics?: boolean;
  /** Root classes. */
  className?: string;
  /** Native dimensions, padding and layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** Wrapping inline status or compact banner; the icon and text column keep their leading anchors. */
export function Alert({
  preset,
  compact = false,
  title: customTitle,
  description: customDescription,
  icon,
  variant = 'inline',
  tone: customTone,
  appearance = 'filled',
  outlineTone = 'tone',
  accent = false,
  showIcon = true,
  showTitle = true,
  showDescription = true,
  action,
  onDismiss,
  showDismiss = true,
  showClose = false,
  dismissLabel = 'Dismiss',
  contentWidth,
  duration = variant === 'banner' ? 1800 : 0,
  visible = true,
  motion: override,
  haptics = true,
  className,
  style,
  testID,
}: AlertProps) {
  if (!Number.isFinite(duration) || duration < 0)
    throw new RangeError('Alert duration must be finite and non-negative.');
  const { title, description, tone, glyph } = resolveFeedback({
    preset,
    title: customTitle,
    description: customDescription,
    tone: customTone,
  } as FeedbackContent);
  const banner = variant === 'banner';
  const filled = banner || appearance === 'tinted';
  const glass = useThemeSurface(
    'feedback',
    banner ? 'rounded-none' : 'rounded-card',
    true,
    undefined,
    filled ? 'over-fill' : undefined,
  );
  const detailed = !compact && !banner && showDescription && Boolean(description);
  const motion = useMotion('overlay', override);
  const onColor = String(
    useCSSVariable(
      banner && tone === 'success'
        ? '--color-info-foreground'
        : tone === 'neutral'
          ? '--color-background'
          : tone === 'error'
            ? '--color-destructive-foreground'
            : `--color-${tone}-foreground`,
    ),
  );
  const bannerInk = tone === 'success' ? 'text-info-foreground' : ON_TONE[tone];
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);
  const [expired, setExpired] = useState<string>();
  const [wasVisible, setWasVisible] = useState(visible);
  const identity = `${title}:${description ?? ''}:${duration}`;
  if (wasVisible !== visible) {
    setWasVisible(visible);
    setExpired(undefined);
  }
  const [height, setHeight] = useState(0);
  const reveal = useSharedValue(0);
  useEffect(() => {
    if (!visible || !duration) return;
    const timer = setTimeout(() => {
      setExpired(identity);
      dismissRef.current?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [visible, identity, duration]);
  const shown = visible && (!duration || expired !== identity);
  useEffect(() => {
    reveal.set(withTiming(shown ? 1 : 0, shown ? motion.timing : motion.exit));
  }, [shown, motion.timing, motion.exit, reveal]);
  const frame = useAnimatedStyle(() => ({ height: height * reveal.get() }));
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: (reveal.get() - 1) * height }],
  }));
  const leading =
    showIcon && icon !== null
      ? (icon ?? (
          <FeedbackGlyph
            name={glyph ?? tone}
            tone={tone}
            size={banner ? 18 : 24}
            strokeWidth={banner ? 2.5 : undefined}
            color={banner ? onColor : undefined}
          />
        ))
      : null;
  const content = (
    <View className={cn('flex-row gap-3', detailed ? 'items-start' : 'items-center')}>
      {leading ? (
        <View
          className="h-6 w-6 shrink-0 items-center justify-center"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {leading}
        </View>
      ) : null}
      <View
        className="min-w-0 flex-1 gap-1"
        style={
          contentWidth === undefined
            ? undefined
            : { width: contentWidth, flexGrow: 0, flexBasis: 'auto' }
        }
        accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      >
        {showTitle ? (
          <Text
            accessibilityRole={tone === 'error' ? 'alert' : 'header'}
            className={cn(
              banner ? 'text-footnote font-bold' : 'font-semibold',
              banner ? bannerInk : TONE_TEXT[tone],
            )}
          >
            {title}
          </Text>
        ) : null}
        {detailed ? (
          <Text className="text-subheadline text-muted-foreground">{description}</Text>
        ) : null}
      </View>
      {banner && action ? (
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11 shrink-0 px-2"
          textClassName={bannerInk}
          motion={override}
          haptics={haptics}
          onPress={action.onPress}
        >
          {action.label}
        </Button>
      ) : null}
      {(onDismiss && (showDismiss || showClose)) || compact || banner ? (
        <View className={cn('shrink-0 flex-row gap-2', detailed ? 'items-start' : 'items-center')}>
          {showDismiss && !compact && !banner && onDismiss ? (
            <Pressable
              className="min-h-11 shrink-0 justify-start"
              onPress={onDismiss}
              haptics={haptics}
              motion={override}
              accessibilityLabel={`${dismissLabel} ${title}`}
            >
              <View
                className={cn('h-9 items-center justify-center rounded-full px-3', TONE_FILL[tone])}
              >
                <Text
                  numberOfLines={1}
                  className={cn('text-footnote font-semibold', ON_TONE[tone])}
                >
                  {dismissLabel}
                </Text>
              </View>
            </Pressable>
          ) : null}
          {(compact || banner) && !(showClose && onDismiss) ? <View className="h-11 w-11" /> : null}
          {showClose && onDismiss ? (
            <Pressable
              className={cn(
                'h-11 w-11 shrink-0 items-end',
                detailed ? 'justify-start' : 'justify-center',
              )}
              onPress={onDismiss}
              haptics={haptics}
              motion={override}
              accessibilityLabel={`Close ${title}`}
            >
              <View
                className={cn(
                  'h-7 w-7 items-center justify-center rounded-full',
                  banner ? 'bg-card' : 'bg-foreground/8',
                )}
              >
                <FeedbackGlyph
                  name="close"
                  size={banner ? 14 : 16}
                  strokeWidth={banner ? 2.5 : undefined}
                />
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  const surface = cn(
    'gap-3',
    banner ? 'px-3 py-1' : compact ? 'px-4 py-2' : 'p-4',
    banner ? cn('w-full', TONE_FILL[tone]) : 'rounded-card bg-card',
    !banner && appearance === 'filled' && 'shadow-card',
    !banner &&
      appearance === 'outline' &&
      cn('border', TONE_BORDER[outlineTone === 'neutral' ? 'neutral' : tone]),
    !banner &&
      appearance === 'tinted' &&
      {
        neutral: 'bg-foreground/5',
        info: 'bg-info/10',
        success: 'bg-success/10',
        warning: 'bg-warning/10',
        error: 'bg-destructive/10',
      }[tone],
    accent && cn('border-s-4', TONE_BORDER[tone]),
    glass && !filled && 'bg-transparent',
    className,
  );
  if (banner)
    return (
      <Animated.View
        style={frame}
        className="w-full overflow-hidden"
        pointerEvents={shown ? 'auto' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
        testID={testID ? `${testID}-frame` : undefined}
      >
        <Animated.View
          className={surface}
          style={[{ position: 'absolute', top: 0, left: 0, right: 0 }, slide, style]}
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          testID={testID}
        >
          {glass}
          {content}
        </Animated.View>
      </Animated.View>
    );
  if (!shown) return null;
  return (
    <Animated.View
      entering={glass ? undefined : FadeIn.duration(motion.fade.duration)}
      exiting={glass ? undefined : FadeOut.duration(motion.exit.duration)}
      layout={LinearTransition.springify()
        .duration(motion.spring.duration)
        .dampingRatio(motion.spring.dampingRatio)}
      className={surface}
      style={style}
      testID={testID}
    >
      {glass}
      {content}
      {action ? (
        <Button
          variant="outline"
          className="self-end"
          motion={override}
          haptics={haptics}
          onPress={action.onPress}
        >
          {action.label}
        </Button>
      ) : null}
    </Animated.View>
  );
}

/** Preset-aware blocking message, using the existing focus-managed Dialog. */
export type AlertDialogProps = Omit<DialogProps, 'title' | 'description' | 'tone'> &
  FeedbackContent;
export function AlertDialog({ preset, title, description, tone, ...props }: AlertDialogProps) {
  const content = resolveFeedback({ preset, title, description, tone } as FeedbackContent);
  const materialTone =
    content.tone === 'error'
      ? 'destructive'
      : content.tone === 'neutral'
        ? undefined
        : content.tone;
  return (
    <Dialog
      {...props}
      title={content.title}
      description={content.description ?? undefined}
      materialTone={props.materialTone ?? materialTone}
    />
  );
}
