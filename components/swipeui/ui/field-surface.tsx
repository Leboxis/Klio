// swipeui:field@2.5.0
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useField } from '@/components/swipeui/ui/field-context';
import { fieldRingClass, fieldRingFillClass, fieldVariants, radiusPoints } from '@/components/swipeui/ui/field-styles';
import type {
  FieldAppearance,
  FieldDisabledStyle,
  FieldFocusRing,
  FieldShape,
  FieldSize,
  FieldStatus,
} from '@/components/swipeui/ui/field-styles';
import { useFieldProgress } from '@/components/swipeui/ui/use-field-focus';

/** How strong the halo is at its fullest. */
const HALO_OPACITY = 0.22;
/** How far the halo reaches beyond the field's edge, in points. */
const HALO_REACH = 4;
/** Every surface has a 1pt border; the ring and halo are positioned from it. */
const BORDER = 1;
/** The halo starts a touch smaller and settles to full size. */
const HALO_START_SCALE = 0.98;
/** A pill's radius: large enough for any height. */
const PILL_RADIUS = 9999;

export type FieldSurfaceProps = {
  /** The control: an input, a value, cells, tags. */
  children?: ReactNode;
  /** @default the enclosing Field's, or 'filled' */
  appearance?: FieldAppearance;
  /** @default the enclosing Field's, or 'md' */
  size?: FieldSize;
  /** @default the enclosing Field's, or 'preset' */
  shape?: FieldShape;
  /** Shows the focus ring and halo. @default false */
  focused?: boolean;
  /** `invalid` shows a destructive ring even without focus. @default the enclosing Field's status */
  status?: FieldStatus;
  /** Draws the disabled look and hides the focus ring. @default the enclosing Field's */
  disabled?: boolean;
  /** @default the enclosing Field's, or 'muted' */
  disabledStyle?: FieldDisabledStyle;
  /** The focus indicator. @default the enclosing Field's, or 'halo' */
  focusRing?: FieldFocusRing;
  /** Room for a label inside the surface (`inset` and `floating` labels). @default false */
  tall?: boolean;
  /** Several lines of content: aligns content to the top. @default false */
  multiline?: boolean;
  /** Ring and halo motion (toggle role). @default the app's feel */
  motion?: MotionOverride;
  /** Classes merged over the surface. */
  className?: string;
  /** Native style escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Measures the surface (a plain view, safe to measure). */
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Root identifier; parts append `-ring`, `-halo`, `-underline` and `-fill`. */
  testID?: string;
};

/**
 * The box every field draws on: text inputs, code cells, picker triggers and tag boxes. Filled by
 * default, with a primary ring and a soft halo while focused and a destructive ring when invalid.
 * The halo is a border view, not a shadow, so it draws the same on iOS, Android and the web.
 */
export function FieldSurface({
  children,
  appearance: appearanceProp,
  size: sizeProp,
  shape: shapeProp,
  focused = false,
  status: statusProp,
  disabled: disabledProp,
  disabledStyle: disabledStyleProp,
  focusRing: focusRingProp,
  tall = false,
  multiline = false,
  motion: motionProp,
  className,
  style,
  onLayout,
  testID,
}: FieldSurfaceProps) {
  const field = useField();
  const appearance = appearanceProp ?? field?.appearance ?? 'filled';
  const size = sizeProp ?? field?.size ?? 'md';
  const shape = shapeProp ?? field?.shape ?? 'preset';
  const focusRing = focusRingProp ?? field?.focusRing ?? 'halo';
  const disabledStyle = disabledStyleProp ?? field?.disabledStyle ?? 'muted';
  const disabled = Boolean(disabledProp ?? field?.disabled);
  const status = statusProp ?? field?.status ?? 'idle';
  const invalid = status === 'invalid';
  const motion = motionProp ?? field?.motion;
  const [fieldRadius, controlRadius, ...radiusScale] = useCSSVariable([
    '--radius-field',
    '--radius-control',
    '--radius-sm',
    '--radius-md',
    '--radius-lg',
    '--radius-xl',
  ]);
  const points = radiusPoints([fieldRadius, ...radiusScale]);
  const radius = points ?? radiusPoints([controlRadius, ...radiusScale]) ?? 10;
  const outer = appearance === 'underline' ? 0 : shape === 'pill' ? PILL_RADIUS : radius;
  const radiusClass =
    appearance === 'underline'
      ? 'rounded-none'
      : shape === 'pill'
        ? 'rounded-full'
        : points !== undefined
          ? 'rounded-field'
          : 'rounded-control';
  // Filled and outlined fields take the material; underline and ghost stay bare by design.
  const surface = useThemeSurface(
    'field',
    radiusClass,
    (appearance === 'filled' || appearance === 'outline') && !disabled,
  );
  const active = focused && !disabled;
  const tone = invalid ? 'invalid' : 'focus';
  const ringShown = !disabled && (invalid || (active && focusRing !== 'none'));
  const haloShown = active && focusRing === 'halo' && appearance !== 'underline';
  const part = (name: string) => (testID ? `${testID}-${name}` : undefined);
  return (
    <View
      className={cn(
        'relative',
        fieldVariants({ appearance, size, shape, tall, multiline, disabled, disabledStyle }),
        radiusClass,
        surface && 'bg-transparent',
        className,
      )}
      style={style}
      onLayout={onLayout}
      testID={testID}
    >
      {surface}
      {appearance === 'ghost' ? (
        <FieldFill shown={active} radiusClass={radiusClass} motion={motion} testID={part('fill')} />
      ) : null}
      {focusRing === 'halo' && appearance !== 'underline' ? (
        <FieldHalo
          shown={haloShown}
          tone={tone}
          radius={outer}
          motion={motion}
          testID={part('halo')}
        />
      ) : null}
      {appearance === 'underline' ? (
        <FieldUnderline shown={ringShown} tone={tone} motion={motion} testID={part('underline')} />
      ) : (
        <FieldRing
          shown={ringShown}
          tone={tone}
          radiusClass={radiusClass}
          motion={motion}
          testID={part('ring')}
        />
      )}
      {children}
    </View>
  );
}

type LayerProps = { shown: boolean; motion?: MotionOverride; testID?: string };

/** The 1pt ring over the surface's border, fading in on the toggle role. */
export function FieldRing({
  shown,
  tone,
  radiusClass,
  motion,
  testID,
}: LayerProps & { tone: 'focus' | 'invalid'; radiusClass: string }) {
  const progress = useFieldProgress(shown ? 1 : 0, 'toggle', motion);
  const style = useAnimatedStyle(() => ({ opacity: progress.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      className={cn('absolute border', radiusClass, fieldRingClass(tone))}
      style={[{ top: -BORDER, bottom: -BORDER, left: -BORDER, right: -BORDER }, style]}
      testID={testID}
    />
  );
}

/** A soft band just outside the ring, concentric with it, that settles in while focused. */
export function FieldHalo({
  shown,
  tone,
  radius,
  motion,
  testID,
}: LayerProps & { tone: 'focus' | 'invalid'; radius: number }) {
  const reduced = useMotion('toggle', motion).reduced;
  const progress = useFieldProgress(shown ? 1 : 0, 'toggle', motion);
  const style = useAnimatedStyle(() => ({
    opacity: progress.get() * HALO_OPACITY,
    transform: [
      { scale: reduced ? 1 : HALO_START_SCALE + (1 - HALO_START_SCALE) * progress.get() },
    ],
  }));
  const reach = BORDER + HALO_REACH;
  return (
    <Animated.View
      pointerEvents="none"
      className={cn('absolute', fieldRingClass(tone))}
      style={[
        {
          top: -reach,
          bottom: -reach,
          left: -reach,
          right: -reach,
          borderWidth: HALO_REACH,
          borderRadius: radius >= PILL_RADIUS ? PILL_RADIUS : radius + HALO_REACH,
        },
        style,
      ]}
      testID={testID}
    />
  );
}

/** For the underline appearance: a 2pt bar that grows from the centre over the bottom line. */
export function FieldUnderline({
  shown,
  tone,
  motion,
  testID,
}: LayerProps & { tone: 'focus' | 'invalid' }) {
  const reduced = useMotion('toggle', motion).reduced;
  const progress = useFieldProgress(shown ? 1 : 0, 'toggle', motion);
  const style = useAnimatedStyle(() => ({
    opacity: reduced ? progress.get() : 1,
    transform: [{ scaleX: reduced ? 1 : progress.get() }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      className={cn('absolute inset-x-0 h-0.5', fieldRingFillClass(tone))}
      style={[{ bottom: -BORDER }, style]}
      testID={testID}
    />
  );
}

/** For the ghost appearance: the soft fill appears only while focused. */
export function FieldFill({
  shown,
  radiusClass,
  motion,
  testID,
}: LayerProps & { radiusClass: string }) {
  const progress = useFieldProgress(shown ? 1 : 0, 'toggle', motion);
  const style = useAnimatedStyle(() => ({ opacity: progress.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      className={cn('absolute inset-0 bg-foreground/8', radiusClass)}
      style={style}
      testID={testID}
    />
  );
}

export type FieldShakeProps = {
  /** Shakes once each time this number goes up (see `useErrorPulse`). */
  pulse: number;
  /** Turn the shake off. @default true */
  enabled?: boolean;
  /** Shake timing comes from the press role. */
  motion?: MotionOverride;
  /** What shakes. */
  children: ReactNode;
  /** Classes on the wrapper. */
  className?: string;
  /** Test identifier. */
  testID?: string;
};

/** A short sideways shake for a new error; Reduce Motion keeps it still. */
export function FieldShake({
  pulse,
  enabled = true,
  motion,
  children,
  className,
  testID,
}: FieldShakeProps) {
  const { reduced, timing } = useMotion('press', motion);
  const progress = useSharedValue(1);
  const last = useRef(pulse);
  useEffect(() => {
    if (pulse === last.current) return;
    last.current = pulse;
    if (pulse <= 0 || !enabled || reduced) return;
    cancelAnimation(progress);
    progress.set(0);
    progress.set(withTiming(1, timing));
  }, [pulse, enabled, reduced, timing, progress]);
  useEffect(() => () => cancelAnimation(progress), [progress]);
  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          enabled && !reduced
            ? Math.sin(progress.get() * Math.PI * 6) * (1 - progress.get()) * 4
            : 0,
      },
    ],
  }));
  return (
    <Animated.View className={className} style={style} testID={testID}>
      {children}
    </Animated.View>
  );
}
