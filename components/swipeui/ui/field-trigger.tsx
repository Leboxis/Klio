// swipeui:field@2.5.0
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Pressable } from '@/components/swipeui/ui/pressable';
import type { PressableProps } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { useField } from '@/components/swipeui/ui/field-context';
import { FieldGlyph } from '@/components/swipeui/ui/field-glyphs';
import { FieldSurface } from '@/components/swipeui/ui/field-surface';
import { FIELD_ICON_SIZE, fieldColorVariables, fieldTextVariants } from '@/components/swipeui/ui/field-styles';
import type {
  FieldAppearance,
  FieldDisabledStyle,
  FieldFocusRing,
  FieldIcon,
  FieldShape,
  FieldSize,
  FieldStatus,
} from '@/components/swipeui/ui/field-styles';
import { useFieldProgress } from '@/components/swipeui/ui/use-field-focus';

/** Triggers don't scale when pressed; the ring answers instead. */
const STILL: MotionOverride = { pressScale: 1 };
/**
 * The field text style grows to fill an input's row. A trigger's text sits in a column instead, so
 * it keeps its own height and the column centres it; growing would pin the glyphs to the top on iOS.
 */
const CENTRED_TEXT = { flex: 0 } as const;

export type FieldTriggerProps = Omit<PressableProps, 'children' | 'style' | 'className'> & {
  /** The chosen value. Strings are drawn in the field's text style; omit it to show the placeholder. */
  value?: ReactNode;
  /** Shown, muted, when there is no value. */
  placeholder?: string;
  /** Whether the picker it opens is showing: the ring shows and the chevron turns. @default false */
  open?: boolean;
  /** A leading icon: a node, or a function given the state colour and size. */
  leadingIcon?: FieldIcon;
  /** Content before the chevron, such as a clear button or a count. */
  trailing?: ReactNode;
  /** Draw the chevron that turns while open. @default true */
  chevron?: boolean;
  /** @default the enclosing Field's, or 'filled' */
  appearance?: FieldAppearance;
  /** @default the enclosing Field's, or 'md' */
  size?: FieldSize;
  /** @default the enclosing Field's, or 'preset' */
  shape?: FieldShape;
  /** @default the enclosing Field's status */
  status?: FieldStatus;
  /** @default the enclosing Field's, or 'muted' */
  disabledStyle?: FieldDisabledStyle;
  /** @default the enclosing Field's, or 'halo' */
  focusRing?: FieldFocusRing;
  /** Ring and chevron motion (toggle role). @default the app's feel */
  motion?: MotionOverride;
  /** Classes on the pressable wrapper. */
  className?: string;
  /** Classes on the surface. */
  controlClassName?: string;
  /** Classes on the value text. */
  textClassName?: string;
  /** Wrapper style. */
  style?: StyleProp<ViewStyle>;
};

/**
 * A field that opens something instead of taking text: a select, a date, a country. The value sits
 * at the start, the placeholder is muted, and while `open` the focus ring shows and the chevron
 * turns. Named "<label>, <value>" and reports `expanded`.
 */
export function FieldTrigger({
  value,
  placeholder,
  open = false,
  leadingIcon,
  trailing,
  chevron = true,
  appearance,
  size: sizeProp,
  shape,
  status,
  disabled: disabledProp,
  disabledStyle: disabledStyleProp,
  focusRing,
  motion: motionProp,
  className,
  controlClassName,
  textClassName,
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
  ...props
}: FieldTriggerProps) {
  const field = useField();
  const size = sizeProp ?? field?.size ?? 'md';
  const disabled = Boolean(disabledProp ?? field?.disabled);
  const disabledStyle = disabledStyleProp ?? field?.disabledStyle ?? 'muted';
  const motion = motionProp ?? field?.motion;
  const invalid = (status ?? field?.status) === 'invalid';
  const tone = disabled ? 'disabled' : invalid ? 'invalid' : open ? 'focus' : 'neutral';
  const [iconColour, chevronColour] = useCSSVariable([
    fieldColorVariables(tone).icon,
    fieldColorVariables(disabled ? 'disabled' : 'neutral').icon,
  ]);
  const iconSize = FIELD_ICON_SIZE[size];
  const hasValue = value !== undefined && value !== null && value !== '';
  const spoken = typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
  const name =
    accessibilityLabel ??
    [field?.label, spoken ?? (hasValue ? undefined : placeholder)].filter(Boolean).join(', ');
  const part = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  return (
    <Pressable
      {...props}
      haptics={props.haptics ?? true}
      motion={STILL}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={name || undefined}
      accessibilityHint={accessibilityHint ?? field?.description}
      accessibilityState={{ ...accessibilityState, expanded: open, disabled }}
      hitSlop={props.hitSlop ?? (size === 'sm' ? { top: 4, bottom: 4 } : undefined)}
      className={cn('min-h-0 min-w-0 rounded-none disabled:opacity-100', className)}
      style={style}
      testID={testID}
    >
      <FieldSurface
        appearance={appearance}
        size={size}
        shape={shape}
        status={status}
        focused={open}
        disabled={disabled}
        disabledStyle={disabledStyle}
        focusRing={focusRing}
        motion={motion}
        className={controlClassName}
        testID={part('surface')}
      >
        {leadingIcon ? (
          <View accessible={false} pointerEvents="none">
            {typeof leadingIcon === 'function'
              ? leadingIcon({ color: String(iconColour), size: iconSize })
              : leadingIcon}
          </View>
        ) : null}
        <View className="min-w-0 flex-1 justify-center" pointerEvents="none">
          {hasValue && typeof value !== 'string' && typeof value !== 'number' ? (
            value
          ) : (
            <Text
              numberOfLines={1}
              className={cn(
                fieldTextVariants({ size, disabled, disabledStyle }),
                'self-auto',
                !hasValue && 'text-muted-foreground',
                textClassName,
              )}
              style={CENTRED_TEXT}
              testID={part('value')}
            >
              {hasValue ? String(value) : (placeholder ?? '')}
            </Text>
          )}
        </View>
        {trailing}
        {chevron ? (
          <TriggerChevron
            open={open}
            color={String(chevronColour)}
            size={iconSize}
            motion={motion}
            testID={part('chevron')}
          />
        ) : null}
      </FieldSurface>
    </Pressable>
  );
}

/** The chevron turns half a turn while open, on the toggle role. */
function TriggerChevron({
  open,
  color,
  size,
  motion,
  testID,
}: {
  open: boolean;
  color: string;
  size: number;
  motion?: MotionOverride;
  testID?: string;
}) {
  const reduced = useMotion('toggle', motion).reduced;
  const progress = useFieldProgress(open ? 1 : 0, 'toggle', motion);
  // Turning is travel: under Reduce Motion the chevron simply points the other way.
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(reduced ? (open ? 1 : 0) : progress.get()) * 180}deg` }],
  }));
  return (
    <Animated.View pointerEvents="none" accessible={false} style={style} testID={testID}>
      <FieldGlyph name="chevron" color={color} size={size} />
    </Animated.View>
  );
}
