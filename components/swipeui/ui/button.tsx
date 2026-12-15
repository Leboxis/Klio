// swipeui:button@2.4.1
import { Children } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { GestureResponderEvent, Insets, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LayoutAnimationConfig,
  LinearTransition,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import type { ThemeSurfaceTone } from '@/components/swipeui/lib/theme';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Pressable } from '@/components/swipeui/ui/pressable';
import type { PressableProps } from '@/components/swipeui/ui/pressable';
import { Text, TextClassContext } from '@/components/swipeui/ui/text';
import { TextMorph } from '@/components/swipeui/ui/text-morph';
import { BUTTON_PALETTE } from '@/components/swipeui/ui/button-palette';
import type { ButtonPalette } from '@/components/swipeui/ui/button-palette';
import {
  BUTTON_GAP,
  BUTTON_ICON_SIZE,
  buttonColorVariables,
  buttonRadiusClass,
  useButtonGlass,
  buttonTextVariants,
  buttonVariants,
  buttonWash,
  resolveButtonStyle,
  withAlpha,
} from '@/components/swipeui/ui/button-styles';
import type {
  ButtonDisabledStyle,
  ButtonShape,
  ButtonSize,
  ButtonTone,
  ButtonVariant,
} from '@/components/swipeui/ui/button-styles';
import { ButtonSpinner } from '@/components/swipeui/ui/button-spinner';
import { useButtonPress } from '@/components/swipeui/ui/use-button-press';

export type {
  ButtonDisabledStyle,
  ButtonShape,
  ButtonSize,
  ButtonStyle,
  ButtonStyleOptions,
  ButtonTone,
  ButtonVariant,
} from '@/components/swipeui/ui/button-styles';
export {
  BUTTON_ICON_SIZE,
  BUTTON_STYLES,
  BUTTON_TONES,
  buttonColorVariables,
  buttonTextVariants,
  buttonVariants,
  buttonWash,
  resolveButtonStyle,
  withAlpha,
} from '@/components/swipeui/ui/button-styles';
export { BUTTON_PALETTE } from '@/components/swipeui/ui/button-palette';
export { ButtonSpinner } from '@/components/swipeui/ui/button-spinner';
export type { ButtonSpinnerProps } from '@/components/swipeui/ui/button-spinner';
export type { ButtonPalette } from '@/components/swipeui/ui/button-palette';

/** What an icon render function receives: the label colour for the button's style and a size. */
export type ButtonIconProps = {
  /** The label colour as a resolved colour value, for SVG `color` or `stroke`. */
  color: string;
  /** The icon size, in points, for the button's size. */
  size: number;
};
/** A node, or a function that receives the label colour and an icon size. */
export type ButtonIcon = ReactNode | ((props: ButtonIconProps) => ReactNode);
/** Feedback while pressed: scale, a wash over the surface, both or neither. */
export type ButtonPressEffect = 'both' | 'scale' | 'wash' | 'none';
/** How a changed label arrives. */
export type ButtonLabelMorph = 'fade' | 'characters' | 'none';
/** Where the spinner goes while loading. */
export type ButtonLoadingPlacement = 'start' | 'center';

/** Small buttons are 36pt tall; this slop keeps their touch target at 44pt. */
const HIT_SLOP: Record<ButtonSize, Insets | undefined> = {
  sm: { top: 4, bottom: 4 },
  md: undefined,
  lg: undefined,
};

/** The glow's alpha over the tone's fill colour. */
const GLOW_ALPHA = 0.45;
/** A muted disabled button also fades its label and icons a little, so it reads as unavailable. */
const MUTED_CONTENT_OPACITY = 0.7;

export type ButtonProps = Omit<PressableProps, 'children' | 'style' | 'className'> & {
  /** The label. Strings are wrapped in `Text`; other nodes inherit the label colour. */
  children: ReactNode;
  /**
   * How much the button stands out: `solid`, `tinted` (a soft wash of the tone), `outline`,
   * `ghost` (no fill until pressed) or `plain` (text only). The 1.x names `default`, `secondary`
   * and `destructive` still work as solid primary, neutral and destructive.
   * @default 'solid'
   */
  variant?: ButtonVariant;
  /**
   * The colour family: `primary`, `neutral`, `destructive` or `success`.
   * @default 'primary' for solid, tinted and plain; 'neutral' for outline and ghost
   */
  tone?: ButtonTone;
  /**
   * The height: `sm` 36pt (with a 44pt touch target), `md` 44pt, `lg` 52pt.
   * @default 'md'
   */
  size?: ButtonSize;
  /**
   * `preset` follows your preset's control radius; `pill` is a capsule.
   * @default 'preset'
   */
  shape?: ButtonShape;
  /**
   * Stretches the button to the full width of its container.
   * @default false
   */
  block?: boolean;
  /** Content before the label: a node, or a function that receives `{ color, size }`. */
  leadingIcon?: ButtonIcon;
  /** Content after the label: a node, or a function that receives `{ color, size }`. */
  trailingIcon?: ButtonIcon;
  /**
   * Slides the trailing icon a little forward while pressed, mirrored in right-to-left layouts.
   * @default false
   */
  trailingIconNudge?: boolean;
  /**
   * Shows a spinner, reports busy and ignores taps.
   * @default false
   */
  loading?: boolean;
  /** Label shown while loading; defaults to the children. */
  loadingLabel?: string;
  /**
   * Where the spinner goes: `start` replaces the leading icon; `center` hides the label and holds
   * the width.
   * @default 'start'
   */
  loadingPlacement?: ButtonLoadingPlacement;
  /** Keep string labels and loading words on one clipped line. @default false */
  singleLine?: boolean;
  /**
   * How a changed text label arrives: `fade` (the new label rises in as the old one fades),
   * `characters` (only the changed letters roll in) or `none`. The width springs to fit either way.
   * @default 'fade'
   */
  labelMorph?: ButtonLabelMorph;
  /**
   * A faint rim of light along the top edge of solid buttons.
   * @default true
   */
  highlight?: boolean;
  /**
   * A soft shadow in the tone's colour under solid buttons.
   * @default false
   */
  glow?: boolean;
  /**
   * Feedback while pressed: `both` scales and washes the surface, `scale`, `wash` or `none`.
   * Text-only buttons dim their label instead of washing.
   * @default 'both'
   */
  pressEffect?: ButtonPressEffect;
  /**
   * How a disabled button looks: `muted` mutes its fill and label; `dim` halves its opacity.
   * @default 'muted'
   */
  disabledStyle?: ButtonDisabledStyle;
  /** Keeps a completed or failed action’s Glass status visible when the control is locked. */
  glassStatus?: ThemeSurfaceTone;
  /**
   * Colours that belong to the button's material rather than the theme (the top highlight).
   * @default BUTTON_PALETTE
   */
  palette?: Partial<ButtonPalette>;
  /**
   * Plays a light impact on press.
   * @default true
   */
  haptics?: boolean;
  /**
   * The app's motion feel, or a local override for the press, label and width springs.
   * @default the app's feel (`smooth` without a provider)
   */
  motion?: MotionOverride;
  /** Classes merged over the style. */
  className?: string;
  /** Classes for the label text. */
  textClassName?: string;
  /** Style escape hatch for the container. */
  style?: StyleProp<ViewStyle>;
};

function renderIcon(icon: ButtonIcon | undefined, color: string, size: number) {
  return typeof icon === 'function' ? icon({ color, size }) : icon;
}

function withoutScale(override: MotionOverride | undefined): MotionOverride {
  return typeof override === 'string'
    ? { feel: override, pressScale: 1 }
    : { ...override, pressScale: 1 };
}

/**
 * A pressable button in five styles and four tones, with label morphs, loading and press
 * feedback. It is announced as a button, and as busy or dimmed while loading or disabled.
 *
 * @example
 * <Button onPress={save}>Save</Button>
 * <Button variant="tinted" tone="destructive" onPress={remove}>Delete</Button>
 * <Button shape="pill" trailingIcon={({ color, size }) => <ArrowRight color={color} size={size} />}>
 *   Continue
 * </Button>
 */
export function Button({
  children,
  variant = 'solid',
  tone,
  size = 'md',
  shape = 'preset',
  block = false,
  leadingIcon,
  trailingIcon,
  trailingIconNudge = false,
  loading = false,
  loadingLabel,
  loadingPlacement = 'start',
  labelMorph = 'fade',
  singleLine = false,
  highlight = true,
  glow = false,
  pressEffect = 'both',
  disabledStyle = 'muted',
  glassStatus,
  palette,
  haptics = true,
  motion: override,
  className,
  textClassName,
  style,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  hitSlop,
  accessibilityState,
  testID,
  ...props
}: ButtonProps) {
  const feedback = useHaptics(haptics);
  const morph = useMotion('morph', override);
  const inactive = Boolean(disabled);
  const resolved = resolveButtonStyle(variant, tone);
  const demoRadius = useCSSVariable('--radius-demo-action');
  const activeShape = shape === 'demo' && demoRadius == null ? 'pill' : shape;
  const options = {
    variant,
    tone,
    size,
    shape: activeShape,
    block,
    disabled: inactive,
    disabledStyle,
  };
  const radius = buttonRadiusClass(activeShape);
  const { surface } = useButtonGlass(options, !inactive, glassStatus);
  const { label: labelVariable, fill: fillVariable } = buttonColorVariables(options);
  const [labelColour, fillColour] = useCSSVariable([labelVariable, fillVariable]);
  const iconColour = typeof labelColour === 'string' ? labelColour : '';
  const iconSize = BUTTON_ICON_SIZE[size];
  const wash = buttonWash(variant, tone);
  const washes = (pressEffect === 'both' || pressEffect === 'wash') && !inactive;
  const scales = pressEffect === 'both' || pressEffect === 'scale';
  const solid = resolved.style === 'solid';
  const muted = inactive && disabledStyle === 'muted';
  const press = useButtonPress({
    wash: washes,
    washOpacity: wash.opacity,
    plain: resolved.style === 'plain',
    nudge: trailingIconNudge && trailingIcon != null,
    motion: override,
  });
  const labelClasses = buttonTextVariants(options);
  const glowColour = glow && solid && !inactive ? withAlpha(fillColour, GLOW_ALPHA) : undefined;
  const label = loading && loadingLabel ? loadingLabel : children;
  const parts = Children.toArray(label);
  const textLabel = parts.every((part) => typeof part === 'string' || typeof part === 'number')
    ? parts.join('')
    : undefined;
  const layout = LinearTransition.springify()
    .duration(morph.spring.duration)
    .dampingRatio(morph.spring.dampingRatio);
  const entering = morph.reduced
    ? FadeIn.duration(morph.fade.duration)
    : FadeInDown.springify()
        .duration(morph.spring.duration)
        .dampingRatio(morph.spring.dampingRatio)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] });
  const exiting = FadeOut.duration(morph.exit.duration);
  const part = (name: string) => (testID ? `${testID}-${name}` : undefined);
  const spinner = (
    <ButtonSpinner color={iconColour} size={iconSize} motion={override} testID={part('spinner')} />
  );
  const centred = loading && loadingPlacement === 'center';
  const leading =
    loading && loadingPlacement === 'start'
      ? spinner
      : renderIcon(leadingIcon, iconColour, iconSize);
  const trailing = renderIcon(trailingIcon, iconColour, iconSize);
  const labelNode =
    textLabel === undefined ? (
      label
    ) : labelMorph === 'characters' ? (
      <TextMorph
        wrap={false}
        text={textLabel}
        motion={override}
        textClassName={cn(labelClasses, textClassName)}
      />
    ) : (
      <Text
        numberOfLines={singleLine ? 1 : undefined}
        ellipsizeMode={singleLine ? 'clip' : undefined}
      >
        {textLabel}
      </Text>
    );
  const handlePress = (event: GestureResponderEvent) => {
    if (inactive || loading) return;
    feedback.impact();
    onPress?.(event);
  };
  return (
    <TextClassContext.Provider value={cn(labelClasses, textClassName)}>
      <Pressable
        layout={layout}
        haptics={false}
        accessibilityRole="button"
        accessibilityLabel={props.accessibilityLabel ?? textLabel}
        accessibilityState={{
          ...accessibilityState,
          busy: loading,
          disabled: inactive || loading,
        }}
        disabled={inactive || loading}
        motion={scales ? override : withoutScale(override)}
        hitSlop={hitSlop ?? HIT_SLOP[size]}
        onPress={handlePress}
        onPressIn={(event) => {
          press.onPressIn();
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          press.onPressOut();
          onPressOut?.(event);
        }}
        className={cn(buttonVariants(options), surface && 'relative', className)}
        style={[glowColour ? { boxShadow: `0px 8px 20px -6px ${glowColour}` } : undefined, style]}
        testID={testID}
        {...props}
      >
        {surface}
        {washes && resolved.style !== 'plain' ? (
          <Animated.View
            pointerEvents="none"
            className={cn('absolute inset-0', radius, wash.className)}
            style={press.washStyle}
            testID={part('wash')}
          />
        ) : null}
        {highlight && solid && !inactive && !surface ? (
          <View
            pointerEvents="none"
            className={cn('absolute inset-0', radius)}
            testID={part('highlight')}
            style={{
              borderWidth: 1,
              borderColor: 'transparent',
              borderTopColor: palette?.highlight ?? BUTTON_PALETTE.highlight,
            }}
          />
        ) : null}
        <View
          pointerEvents="none"
          accessible={false}
          className="min-w-0 max-w-full shrink"
          style={centred ? { opacity: 0 } : muted ? { opacity: MUTED_CONTENT_OPACITY } : undefined}
          testID={part('content')}
        >
          <Animated.View
            layout={layout}
            className={cn(
              'min-w-0 max-w-full shrink flex-row items-center justify-center',
              BUTTON_GAP[size],
            )}
            style={press.contentStyle}
            testID={part('inner')}
          >
            {leading}
            <LayoutAnimationConfig skipEntering skipExiting>
              <Animated.View
                key={labelMorph === 'fade' ? (textLabel ?? 'custom') : 'label'}
                entering={labelMorph === 'fade' ? entering : undefined}
                exiting={labelMorph === 'fade' ? exiting : undefined}
                style={{ flexShrink: 1, minWidth: 0 }}
              >
                {labelNode}
              </Animated.View>
            </LayoutAnimationConfig>
            {trailing != null ? (
              <Animated.View style={press.nudgeStyle} testID={part('trailing')}>
                {trailing}
              </Animated.View>
            ) : null}
          </Animated.View>
        </View>
        {centred ? (
          <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
            {spinner}
          </View>
        ) : null}
      </Pressable>
    </TextClassContext.Provider>
  );
}
