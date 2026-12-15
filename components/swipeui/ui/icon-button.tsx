// swipeui:icon-button@2.1.0
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  LayoutAnimationConfig,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { Button, BUTTON_ICON_SIZE, buttonColorVariables, buttonVariants } from '@/components/swipeui/ui/button';
import type {
  ButtonProps,
  ButtonVariant,
  ButtonSize,
  ButtonIcon,
  ButtonTone,
} from '@/components/swipeui/ui/button';
import { Text } from '@/components/swipeui/ui/text';
import { IconMorph } from '@/components/swipeui/ui/icon-morph';
import type { IconMorphName } from '@/components/swipeui/ui/icon-morph';
import { useButtonGlass } from '@/components/swipeui/ui/button-styles';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import { useIconButton } from '@/components/swipeui/ui/use-icon-button';
export type IconButtonVariant = ButtonVariant;
export type IconButtonSize = ButtonSize;
const SIZES = { sm: 'size-control-sm', md: 'size-control-md', lg: 'size-control-lg' };
const SHAPES = { circle: 'rounded-full', square: 'rounded-none', preset: 'rounded-control' };
/** Shared Button classes; retained as a styling export for existing consumers. */
export function iconButtonVariants({
  variant = 'ghost',
  tone,
  size = 'md',
  shape = 'circle',
}: {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ButtonSize;
  shape?: 'circle' | 'preset' | 'square';
} = {}) {
  return cn(buttonVariants({ variant, tone, size }), 'px-0', SIZES[size], SHAPES[shape]);
}
export type IconButtonProps = Omit<
  ButtonProps,
  | 'children'
  | 'shape'
  | 'accessibilityLabel'
  | 'leadingIcon'
  | 'trailingIcon'
  | 'trailingIconNudge'
  | 'block'
  | 'loadingPlacement'
> & {
  /** Where the spinner goes while loading. An icon button has no room beside its glyph, so the spinner replaces it in the centre. @default 'center' */
  loadingPlacement?: ButtonProps['loadingPlacement'];
  /** Existing icon node; primitive glyphs remain supported. @default undefined */
  children?: ReactNode;
  /** Node or color/size render function, preferred over children. @default undefined */
  icon?: ButtonIcon;
  /** Required spoken action name. */
  accessibilityLabel: string;
  /** Circular by default; preset follows theme corners, square has none. @default 'circle' */
  shape?: 'circle' | 'preset' | 'square';
  /** Controlled toggle selection. @default undefined */
  selected?: boolean;
  /** Initial uncontrolled selection; providing it enables toggle semantics. @default false */
  defaultSelected?: boolean;
  /** Receives selection requests. @default undefined */
  onSelectedChange?: (selected: boolean) => void;
  /** Alternate icon node/render function for selection, crossfaded on morph role. @default undefined */
  selectedIcon?: ButtonIcon;
  /** Authored icon pair scrubbed by selection, preferred over swapping nodes. @default undefined */
  morph?: IconMorphName;
  /** Morph one-shot effects independent of icon transition. @default true */
  effects?: boolean;
  /** Dot (true) or numeric count; undefined hides it. @default undefined */
  badge?: boolean | number;
  /** Maximum printed badge count; higher values append +. @default 99 */
  badgeCap?: number;
  /** Badge status tone. @default 'destructive' */
  badgeTone?: ButtonTone;
  /** Include the badge in the accessible name. @default true */
  announceBadge?: boolean;
};
/** Icon-only Button language with optional selection and a separately named badge. */
export function IconButton({
  children,
  icon,
  accessibilityLabel,
  shape = 'circle',
  selected: controlled,
  defaultSelected,
  onSelectedChange,
  selectedIcon,
  morph,
  effects = true,
  badge,
  badgeCap = 99,
  badgeTone = 'destructive',
  announceBadge = true,
  size = 'md',
  variant = 'ghost',
  tone,
  disabled,
  haptics = true,
  motion,
  className,
  style,
  testID,
  onPress,
  loadingPlacement = 'center',
  ...props
}: IconButtonProps) {
  const toggle =
    controlled !== undefined ||
    defaultSelected !== undefined ||
    Boolean(onSelectedChange || selectedIcon || morph);
  const { selected, activate } = useIconButton({
    selected: controlled,
    defaultSelected,
    onSelectedChange,
    toggle,
    disabled: disabled || props.loading,
    haptics,
  });
  const { ink } = useButtonGlass(
    { variant, tone, disabled, disabledStyle: props.disabledStyle },
    !disabled,
    props.glassStatus,
  );
  const vars = buttonColorVariables(ink);
  const color = String(useCSSVariable(vars.label) ?? 'currentColor');
  const renderIcon = (current: ButtonIcon | ReactNode) =>
    typeof current === 'function' ? (
      current({ color, size: BUTTON_ICON_SIZE[size] })
    ) : typeof current === 'string' || typeof current === 'number' ? (
      <Text>{current}</Text>
    ) : (
      current
    );
  const content = renderIcon(icon ?? children);
  const count =
    typeof badge === 'number'
      ? Math.max(0, Math.floor(Number.isFinite(badge) ? badge : 0))
      : undefined;
  const cap = Number.isFinite(badgeCap) ? Math.max(1, Math.floor(badgeCap)) : 99;
  const visible = badge === true || count !== undefined;
  const label =
    accessibilityLabel +
    (announceBadge && visible
      ? count === undefined
        ? ', new notification'
        : `, ${count} notifications`
      : '');
  return (
    <Button
      {...props}
      loadingPlacement={loadingPlacement}
      accessibilityLabel={label}
      accessibilityState={{ ...props.accessibilityState, selected: toggle ? selected : undefined }}
      variant={variant}
      tone={tone}
      size={size}
      shape={shape === 'circle' ? 'pill' : shape}
      disabled={disabled}
      haptics={false}
      motion={motion}
      testID={testID}
      className={cn('px-0', SIZES[size], SHAPES[shape], className)}
      style={style}
      hitSlop={
        props.hitSlop ?? (size === 'sm' ? { top: 4, bottom: 4, left: 4, right: 4 } : undefined)
      }
      onPress={(event) => {
        activate();
        onPress?.(event);
      }}
    >
      <View
        className="relative items-center justify-center"
        style={{
          width: { sm: 36, md: 44, lg: 52 }[size],
          height: { sm: 36, md: 44, lg: 52 }[size],
        }}
        testID={testID ? `${testID}-frame` : undefined}
      >
        <LayoutAnimationConfig skipEntering skipExiting>
          {morph ? (
            <IconMorph
              name={morph}
              state={selected}
              color={color}
              size={BUTTON_ICON_SIZE[size]}
              effects={effects}
              motion={motion}
              testID={testID ? `${testID}-icon` : undefined}
            />
          ) : selectedIcon ? (
            <SelectedIcon
              selected={selected}
              motion={motion}
              size={BUTTON_ICON_SIZE[size]}
              resting={content}
              active={renderIcon(selectedIcon)}
            />
          ) : (
            content
          )}
        </LayoutAnimationConfig>
        {visible && (
          <View
            pointerEvents="none"
            accessible={false}
            testID={testID ? `${testID}-badge` : undefined}
            className={cn(
              'absolute -end-1 -top-1 min-h-2 min-w-2 items-center justify-center rounded-full',
              count !== undefined && 'min-h-4 min-w-4 px-1',
              {
                primary: 'bg-primary',
                neutral: 'bg-secondary',
                destructive: 'bg-destructive',
                success: 'bg-success',
              }[badgeTone],
            )}
          >
            {count !== undefined && (
              <Text
                numberOfLines={1}
                ellipsizeMode="clip"
                style={{ flexShrink: 0 }}
                className={cn(
                  'text-caption-2',
                  badgeTone === 'neutral'
                    ? 'text-secondary-foreground'
                    : badgeTone === 'primary'
                      ? 'text-primary-foreground'
                      : badgeTone === 'success'
                        ? 'text-success-foreground'
                        : 'text-destructive-foreground',
                )}
              >
                {count > cap ? `${cap}+` : count}
              </Text>
            )}
          </View>
        )}
      </View>
    </Button>
  );
}

/** Both authored nodes retain identity during rapid toggles; only their opacity changes. */
function SelectedIcon({
  selected,
  motion,
  size,
  resting,
  active,
}: {
  selected: boolean;
  motion: ButtonProps['motion'];
  size: number;
  resting: ReactNode;
  active: ReactNode;
}) {
  const movement = useMotion('morph', motion);
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    progress.set(withTiming(selected ? 1 : 0, movement.fade));
  }, [selected, movement, progress]);
  const off = useAnimatedStyle(() => ({ opacity: 1 - progress.get() }));
  const on = useAnimatedStyle(() => ({ opacity: progress.get() }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        className="absolute inset-0 items-center justify-center"
        style={off}
        accessibilityElementsHidden={selected}
        importantForAccessibility={selected ? 'no-hide-descendants' : 'auto'}
      >
        {resting}
      </Animated.View>
      <Animated.View
        className="absolute inset-0 items-center justify-center"
        style={on}
        accessibilityElementsHidden={!selected}
        importantForAccessibility={!selected ? 'no-hide-descendants' : 'auto'}
      >
        {active}
      </Animated.View>
    </View>
  );
}
