// swipeui:chip@2.0.0
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text, TextClassContext } from '@/components/swipeui/ui/text';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useMotionValue } from '@/components/swipeui/lib/use-motion-value';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';
import { SelectionGlyph, useSelectionHaptics } from '@/components/swipeui/lib/selection-core';
import type { SelectionHaptics } from '@/components/swipeui/lib/selection-core';

/** How much a chip stands out, in the button language: a soft wash, a fill, a hairline or nothing. */
export type ChipVariant = 'tinted' | 'solid' | 'outline' | 'ghost';
/** The colour family a chip is drawn in. */
export type ChipTone = 'neutral' | 'primary' | 'destructive' | 'success';
/** `sm` 28pt, `md` 32pt, `lg` 40pt tall; every size keeps a 44pt touch target. */
export type ChipSize = 'sm' | 'md' | 'lg';
/** `preset` follows the preset's control corners (like Button); `pill` is a capsule. */
export type ChipShape = 'pill' | 'preset';
/** An icon: a node, or a function given the label colour and the icon size. */
export type ChipIcon = ReactNode | ((props: { color: string; size: number }) => ReactNode);

export const CHIP_VARIANTS = ['tinted', 'solid', 'outline', 'ghost'] as const;
export const CHIP_TONES = ['neutral', 'primary', 'destructive', 'success'] as const;

const SURFACE: Record<ChipVariant, Record<ChipTone, string>> = {
  tinted: {
    neutral: 'bg-foreground/8',
    primary: 'bg-primary/15',
    destructive: 'bg-destructive/15',
    success: 'bg-success/15',
  },
  solid: {
    neutral: 'bg-secondary',
    primary: 'bg-primary',
    destructive: 'bg-destructive',
    success: 'bg-success',
  },
  outline: {
    neutral: 'border border-border',
    primary: 'border border-primary/50',
    destructive: 'border border-destructive/50',
    success: 'border border-success/50',
  },
  ghost: { neutral: '', primary: '', destructive: '', success: '' },
};
const ON_SURFACE: Record<ChipTone, [string, string]> = {
  neutral: ['text-foreground', '--color-foreground'],
  primary: ['text-primary', '--color-primary'],
  destructive: ['text-destructive', '--color-destructive'],
  success: ['text-success', '--color-success'],
};
const ON_FILL: Record<ChipTone, [string, string]> = {
  neutral: ['text-secondary-foreground', '--color-secondary-foreground'],
  primary: ['text-primary-foreground', '--color-primary-foreground'],
  destructive: ['text-destructive-foreground', '--color-destructive-foreground'],
  success: ['text-success-foreground', '--color-success-foreground'],
};
const HEIGHT: Record<ChipSize, string> = {
  sm: 'min-h-7 px-2.5',
  md: 'min-h-8 px-3',
  lg: 'min-h-10 px-4',
};
const LABEL: Record<ChipSize, string> = {
  sm: 'text-footnote',
  md: 'text-subheadline',
  lg: 'text-body',
};
const ICON: Record<ChipSize, number> = { sm: 14, md: 16, lg: 18 };
/** Touch slop that brings each size up to 44pt. */
const SLOP: Record<ChipSize, number> = { sm: 8, md: 6, lg: 2 };
const GAP = 6;

/** A chip's surface and label classes, and the label colour's variable, for a look and state. */
export function chipLook(
  variant: ChipVariant,
  tone: ChipTone,
  disabled: boolean,
): { surface: string; text: string; colorVar: string } {
  if (disabled)
    return {
      surface:
        variant === 'outline' ? 'border border-border' : variant === 'ghost' ? '' : 'bg-muted',
      text: 'text-muted-foreground',
      colorVar: '--color-muted-foreground',
    };
  const [text, colorVar] = variant === 'solid' ? ON_FILL[tone] : ON_SURFACE[tone];
  return { surface: SURFACE[variant][tone], text, colorVar };
}

export type ChipProps = {
  /** The label. Strings are wrapped in `Text`. */
  children: ReactNode;
  /** An icon before the label: a node, or a function given `{ color, size }`. A ticked toggle shows its check here instead. */
  icon?: ChipIcon;
  /** 1.x name for `icon` (a node). */
  leading?: ReactNode;
  /** Content after the label, such as a count. */
  trailing?: ReactNode;
  /** Whether it is selected (controlled). Setting any selection prop makes the chip a toggle. */
  selected?: boolean;
  /** Whether it starts selected (uncontrolled toggle). */
  defaultSelected?: boolean;
  /** Called with the new state when the user toggles it. */
  onSelectedChange?: (selected: boolean) => void;
  /** Called on every press, toggle or not. */
  onPress?: (event: GestureResponderEvent) => void;
  /** Called on a long press (Chip group uses it for "only this"). */
  onLongPress?: (event: GestureResponderEvent) => void;
  /** The look at rest (and for plain chips): `tinted`, `solid`, `outline` or `ghost`. @default 'tinted' */
  variant?: ChipVariant;
  /** The colour family at rest. @default 'neutral' */
  tone?: ChipTone;
  /** A selected toggle's look. @default 'solid' */
  selectedVariant?: ChipVariant;
  /** A selected toggle's colour family. @default 'primary' */
  selectedTone?: ChipTone;
  /** `sm` 28pt, `md` 32pt, `lg` 40pt, each with a 44pt touch target. @default 'md' */
  size?: ChipSize;
  /** `preset` (the preset's control corners, like Button) or `pill` (a capsule). @default 'preset' */
  shape?: ChipShape;
  /** A selected toggle draws a check on before its label, which slides over to make room. @default true */
  check?: boolean;
  /** No pressing. @default false */
  disabled?: boolean;
  /** Haptics: a switch, or per part (`toggle` for a toggle, `select` for a plain press). @default true */
  haptics?: boolean | SelectionHaptics;
  /** Check, press and colour motion. @default the app's feel */
  motion?: MotionOverride;
  /** Overrides the label read by screen readers. */
  accessibilityLabel?: string;
  /** Spoken hint, such as why it's disabled. */
  accessibilityHint?: string;
  /** Classes merged over the chip. */
  className?: string;
  /** Style escape hatch for the chip. */
  style?: StyleProp<ViewStyle>;
  /** Identifier; the check appends `-check`. */
  testID?: string;
};

/**
 * A compact chip in the button language: variants, tones, sizes and shapes like Button. It is a
 * toggle when any selection prop is set (a check draws on and the label slides over to make room)
 * and a plain button otherwise.
 *
 * @example
 * <Chip defaultSelected onSelectedChange={setVegan}>Vegan</Chip>
 */
export function Chip({
  children,
  icon,
  leading,
  trailing,
  selected,
  defaultSelected,
  onSelectedChange,
  onPress,
  onLongPress,
  variant = 'tinted',
  tone = 'neutral',
  selectedVariant = 'solid',
  selectedTone = 'primary',
  size = 'md',
  shape = 'preset',
  check = true,
  disabled = false,
  haptics,
  motion,
  accessibilityLabel,
  accessibilityHint,
  className,
  style,
  testID,
}: ChipProps) {
  const toggle =
    selected !== undefined || defaultSelected !== undefined || onSelectedChange !== undefined;
  const [isSelected, setSelected] = useControllableState({
    value: selected,
    defaultValue: defaultSelected ?? false,
    onChange: onSelectedChange,
  });
  const feedback = useSelectionHaptics(haptics);
  const active = toggle && isSelected;
  const look = active
    ? chipLook(selectedVariant, selectedTone, disabled)
    : chipLook(variant, tone, disabled);
  const [color] = useCSSVariable([look.colorVar]);
  const shown = icon ?? leading;
  const iconSize = ICON[size];
  const slop = SLOP[size];
  return (
    <TextClassContext.Provider value={look.text}>
      <Pressable
        haptics={false}
        motion={motion}
        accessibilityRole={toggle ? 'togglebutton' : 'button'}
        accessibilityLabel={
          accessibilityLabel ??
          (typeof children === 'string' || typeof children === 'number'
            ? String(children)
            : undefined)
        }
        accessibilityHint={accessibilityHint}
        accessibilityState={toggle ? { checked: active, disabled } : { disabled }}
        disabled={disabled}
        hitSlop={{ top: slop, bottom: slop }}
        onPress={(event) => {
          if (toggle) {
            feedback.toggle.selection();
            setSelected(!isSelected);
          } else feedback.select.impact();
          onPress?.(event);
        }}
        onLongPress={onLongPress}
        className={cn(
          'flex-row items-center self-start disabled:opacity-100',
          HEIGHT[size],
          shape === 'pill' ? 'rounded-full' : 'rounded-control',
          look.surface,
          className,
        )}
        style={style}
        testID={testID}
      >
        <ChipMark
          on={toggle && check && active}
          icon={shown}
          color={String(color)}
          size={iconSize}
          motion={motion}
          testID={testID ? `${testID}-check` : undefined}
        />
        {typeof children === 'string' || typeof children === 'number' ? (
          <Text numberOfLines={1} className={cn(LABEL[size], 'font-medium', look.text)}>
            {children}
          </Text>
        ) : (
          children
        )}
        {trailing ? <View className="ms-1.5">{trailing}</View> : null}
      </Pressable>
    </TextClassContext.Provider>
  );
}

/**
 * The slot before the label. Without an icon it opens from nothing as the check draws on, sliding
 * the label over; with an icon, the check takes the icon's place.
 */
function ChipMark({
  on,
  icon,
  color,
  size,
  motion,
  testID,
}: {
  on: boolean;
  icon?: ChipIcon;
  color: string;
  size: number;
  motion?: MotionOverride;
  testID?: string;
}) {
  const progress = useMotionValue(on ? 1 : 0, 'toggle', motion);
  const slot = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progress.get()));
    return { width: icon ? size + GAP : p * (size + GAP) };
  });
  const iconFade = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, Math.max(0, progress.get())),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="justify-center overflow-hidden"
      style={[{ height: size }, slot]}
    >
      {icon ? (
        <Animated.View className="absolute start-0" style={iconFade}>
          {typeof icon === 'function' ? icon({ color, size }) : icon}
        </Animated.View>
      ) : null}
      <View className="absolute start-0">
        <SelectionGlyph
          name="check"
          active={on}
          color={color}
          size={size}
          strokeWidth={3}
          motion={motion}
          testID={testID}
        />
      </View>
    </Animated.View>
  );
}
