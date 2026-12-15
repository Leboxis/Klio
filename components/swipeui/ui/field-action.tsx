// swipeui:field@2.5.0
import { Platform } from 'react-native';
import type { Insets } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Pressable } from '@/components/swipeui/ui/pressable';
import type { PressableProps } from '@/components/swipeui/ui/pressable';
import { useField } from '@/components/swipeui/ui/field-context';
import { FIELD_ICON_SIZE, fieldColorVariables } from '@/components/swipeui/ui/field-styles';
import type { FieldIcon, FieldSize, FieldTone } from '@/components/swipeui/ui/field-styles';

/**
 * Accessories fill the field's inner height (its 1pt borders included), so they never make the
 * field taller; this slop brings every touch target to at least 44pt.
 */
const HIT_SLOP: Record<FieldSize, Insets> = {
  sm: { top: 5, bottom: 5, left: 4, right: 4 },
  md: { top: 1, bottom: 1 },
  lg: { top: 0, bottom: 0 },
};

/**
 * On the web a mousedown moves focus out of the input before the press lands, which would hide a
 * clear button shown only while editing. Native taps leave focus alone.
 */
const KEEP_FOCUS: object =
  Platform.OS === 'web'
    ? { onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

/** Accessories press in a little more than buttons, so a small glyph still answers the thumb. */
const ACTION_MOTION: MotionOverride = { pressScale: 0.9 };

const ACTION_SIZE: Record<FieldSize, string> = {
  sm: 'min-w-9',
  md: 'min-w-11',
  lg: 'min-w-11',
};

export type FieldActionProps = Omit<PressableProps, 'children'> & {
  /** The glyph: a node, or a function given the state colour and size. */
  icon: FieldIcon;
  /** The action's spoken name, such as "Clear text" or "Show password". */
  accessibilityLabel: string;
  /** Which edge of the field it sits at; it reaches toward that edge. @default 'end' */
  edge?: 'start' | 'end';
  /** @default the enclosing Field's, or 'md' */
  size?: FieldSize;
  /** The icon colour's state. @default 'neutral' (muted) */
  tone?: FieldTone;
  /** Press feel. @default the app's feel with a 0.9 press scale */
  motion?: MotionOverride;
  /** On the web, keep focus in the input while the accessory is pressed. @default true */
  keepFocus?: boolean;
};

/**
 * A 44pt accessory inside a field: clear, reveal, steppers, a currency menu. Pressing it keeps the
 * keyboard up and focus in the input, and it never adds its own haptic unless asked.
 */
export function FieldAction({
  icon,
  edge = 'end',
  size: sizeProp,
  tone = 'neutral',
  disabled,
  haptics = false,
  hitSlop,
  motion,
  className,
  accessibilityRole,
  keepFocus = true,
  ...props
}: FieldActionProps) {
  const field = useField();
  const size = sizeProp ?? field?.size ?? 'md';
  const colour = useCSSVariable(fieldColorVariables(disabled ? 'disabled' : tone).icon);
  const iconSize = FIELD_ICON_SIZE[size];
  const color = typeof colour === 'string' ? colour : '';
  return (
    <Pressable
      {...(keepFocus ? KEEP_FOCUS : {})}
      {...props}
      accessibilityRole={accessibilityRole ?? 'button'}
      disabled={disabled}
      haptics={haptics}
      motion={motion ?? ACTION_MOTION}
      hitSlop={hitSlop ?? HIT_SLOP[size]}
      className={cn(
        'min-h-0 items-center justify-center self-stretch rounded-full disabled:opacity-100',
        ACTION_SIZE[size],
        edge === 'end' ? '-me-2.5' : '-ms-2.5',
        className,
      )}
    >
      {typeof icon === 'function' ? icon({ color, size: iconSize }) : icon}
    </Pressable>
  );
}
