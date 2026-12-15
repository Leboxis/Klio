// swipeui:switch@2.1.0
import type { ReactNode } from 'react';
import { I18nManager, Platform, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useCSSVariable } from 'uniwind';
import type { SharedValue } from 'react-native-reanimated';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { SelectionGlyph } from '@/components/swipeui/lib/selection-core';
import type { SelectionHaptics } from '@/components/swipeui/lib/selection-core';
import { cn } from '@/components/swipeui/lib/cn';
import { Pressable } from '@/components/swipeui/ui/pressable';
import type { PressableProps } from '@/components/swipeui/ui/pressable';
import { keyOf } from '@/components/swipeui/lib/selection-core';
import type { SelectionKeyEvent } from '@/components/swipeui/lib/selection-core';
import { Text } from '@/components/swipeui/ui/text';
import { IconMorph } from '@/components/swipeui/ui/icon-morph';
import type { IconMorphName } from '@/components/swipeui/ui/icon-morph';
import { ButtonSpinner } from '@/components/swipeui/ui/button-spinner';
import { useSwitch } from '@/components/swipeui/ui/use-switch';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
export type SwitchProps = {
  /** Spoken name, overriding label. */ accessibilityLabel?: string;
  /** Supporting spoken setting description. */ accessibilityHint?: string;
  /** Visible label and default spoken name. */ label?: string;
  /** Controlled checked state; takes precedence over value. */ checked?: boolean;
  /** Legacy controlled state. */ value?: boolean;
  /** Initial checked state. @default false */ defaultChecked?: boolean;
  /** Legacy initial checked state. @default false */ defaultValue?: boolean;
  /** Legacy committed-state callback. */ onValueChange?: (value: boolean) => void;
  /** Change handler; a promise enables optimistic persistence with rollback. */ onCheckedChange?: (
    value: boolean,
  ) => void | Promise<void>;
  /** Disable interaction. @default false */ disabled?: boolean;
  /** Track geometry; touch target is always at least 44pt. @default 'md' */ size?:
    'sm' | 'md' | 'lg';
  /** Stretch the thumb while pressed. @default true */ stretch?: boolean;
  /** Drag past the midpoint to flip. @default true */ draggable?: boolean;
  /** A built-in icon morph drawn in the thumb. @default undefined */ thumbIcon?: IconMorphName;
  /** Draw on/off marks on the track. @default false */ trackLabels?: boolean;
  /** Minimum spinner visibility for asynchronous updates, in milliseconds. @default 450 */ minPending?: number;
  /** Per-event feedback. @default true */ haptics?:
    boolean | (SelectionHaptics & { error?: boolean });
  /** Local toggle and drag feel. @default app feel */ motion?: MotionOverride;
  /** Translate built-in error feedback. @default English */ messages?: {
    error?: string;
  };
  /** Root classes. */ className?: string;
  /** Root style. */ style?: StyleProp<ViewStyle>;
  /** Root identifier; thumb appends -thumb. */ testID?: string;
};
const GEOMETRY = {
  sm: { width: 48, thumb: 24, track: 'h-7 w-12', dot: 'size-6' },
  md: { width: 52, thumb: 28, track: 'h-8 w-13', dot: 'size-7' },
  lg: { width: 60, thumb: 32, track: 'h-9 w-15', dot: 'size-8' },
} as const;
/** Switch with a drawn thumb, tap/drag ownership and optimistic async rollback. */
export function Switch(props: SwitchProps) {
  const {
    label,
    accessibilityLabel,
    disabled,
    size = 'md',
    thumbIcon,
    trackLabels = false,
    motion,
    className,
    style,
    testID,
  } = props;
  const [onColour, offColour] = useCSSVariable([
    '--color-primary-foreground',
    '--color-muted-foreground',
  ]);
  const geometry = GEOMETRY[size];
  const control = useSwitch(props, geometry.width - geometry.thumb - 4);
  // Clear glass over the track's own fill, so on and off keep their colours.
  const glass = useThemeSurface('action', 'rounded-full', !disabled, undefined, 'over-fill');
  const keyboard =
    Platform.OS === 'web'
      ? ({
          onKeyDownCapture: (event: SelectionKeyEvent & { repeat?: boolean }) => {
            const key = keyOf(event);
            if (key !== ' ' && key !== 'Enter') return;
            event.preventDefault?.();
            event.stopPropagation?.();
            if (disabled || control.busy || event.repeat) return;
            control.resetPress();
            control.activate();
          },
          onKeyUpCapture: (event: SelectionKeyEvent) => {
            const key = keyOf(event);
            if (key !== ' ' && key !== 'Enter') return;
            event.preventDefault?.();
            event.stopPropagation?.();
            control.release();
          },
        } as unknown as Partial<PressableProps>)
      : {};
  return (
    <Pressable
      {...keyboard}
      haptics={false}
      motion={{ pressScale: 1 }}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={{
        checked: control.checked,
        disabled: Boolean(disabled),
        busy: control.busy,
      }}
      disabled={disabled || control.busy}
      onPressIn={control.resetPress}
      onPressOut={control.release}
      onBlur={control.release}
      onPress={control.tap}
      onAccessibilityTap={control.activate}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate') control.activate();
      }}
      className={cn('min-h-11 min-w-11 flex-row items-center gap-3', className)}
      style={style}
      testID={testID}
    >
      {label ? <Text className="shrink">{label}</Text> : null}
      <GestureDetector gesture={control.gesture}>
        <View
          testID={testID ? `${testID}-track` : undefined}
          className="min-h-11 shrink-0 justify-center"
          style={{ width: geometry.width }}
        >
          <View
            pointerEvents="none"
            style={{ direction: 'ltr' }}
            className={cn(
              'relative shrink-0 justify-center rounded-full',
              geometry.track,
              control.checked ? 'bg-primary' : 'bg-foreground/8',
            )}
          >
            {glass}
            {trackLabels ? (
              <View
                testID={testID ? `${testID}-labels` : undefined}
                className="absolute inset-0 flex-row items-center justify-between px-2"
                style={{ direction: I18nManager.isRTL ? 'rtl' : 'ltr' }}
              >
                <View style={{ transform: [{ rotate: '90deg' }] }}>
                  <SelectionGlyph name="dash" size={12} color={String(onColour)} motion={motion} />
                </View>
                <SelectionGlyph
                  name="radio"
                  active={false}
                  size={12}
                  ringColor={String(offColour)}
                  motion={motion}
                />
              </View>
            ) : null}
            <SwitchThumb
              offset={control.offset}
              pressed={control.pressed}
              reduced={control.reduced}
              travel={geometry.width - geometry.thumb - 4}
              diameter={geometry.thumb}
              className={geometry.dot}
              motion={motion}
              busy={control.busy}
              checked={control.checked}
              icon={thumbIcon}
              testID={testID ? `${testID}-thumb` : undefined}
            />
          </View>
        </View>
      </GestureDetector>
    </Pressable>
  );
}
function SwitchThumb({
  offset,
  pressed,
  reduced,
  className,
  diameter,
  travel,
  busy,
  checked,
  icon,
  motion,
  testID,
}: {
  offset: SharedValue<number>;
  pressed: SharedValue<number>;
  reduced: boolean;
  className: string;
  diameter: number;
  travel: number;
  busy: boolean;
  checked: boolean;
  icon?: IconMorphName;
  motion?: MotionOverride;
  testID?: string;
}) {
  const foreground = useCSSVariable('--color-foreground');
  const rtl = I18nManager.isRTL;
  const style = useAnimatedStyle(() => ({
    width: diameter,
    height: diameter,
    marginStart: 2,
    transform: [
      // Keep the stretched thumb inside the track at either end.
      {
        translateX:
          (rtl ? travel - offset.get() : offset.get()) +
          (reduced
            ? 0
            : pressed.get() *
              0.06 *
              diameter *
              (1 - (2 * (rtl ? travel - offset.get() : offset.get())) / travel)),
      },
      ...(reduced ? [] : [{ scaleX: 1 + pressed.get() * 0.12 }]),
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={style} testID={testID}>
      <View
        className={cn(
          'items-center justify-center rounded-full bg-background shadow-card',
          className,
        )}
      >
        {busy ? (
          <ButtonSpinner
            color={String(foreground)}
            size={16}
            motion={motion}
            testID={testID ? `${testID}-spinner` : undefined}
          />
        ) : icon ? (
          <IconMorph
            name={icon}
            state={checked}
            effects={false}
            size={16}
            motion={motion}
            testID={testID ? `${testID}-icon` : undefined}
          />
        ) : null}
      </View>
    </Animated.View>
  );
}
export type SwitchRowProps = SwitchProps & {
  /** Supporting setting explanation. */ description?: string;
  /** Caller-owned leading icon. */ icon?: ReactNode;
};
/** A whole-row switch: label, description and icon share one named switch target. */
export function SwitchRow({
  label,
  description,
  icon,
  className,
  style,
  ...props
}: SwitchRowProps) {
  return (
    <View
      className={cn('relative min-h-11 flex-row items-center gap-3 py-3', className)}
      style={style}
    >
      {icon ? (
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {icon}
        </View>
      ) : null}
      <View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="min-w-0 flex-1 gap-1 pe-16"
      >
        <View className="flex-row">
          <Text className="shrink">{label}</Text>
        </View>
        {description ? (
          <View className="flex-row">
            <Text className="shrink text-footnote text-muted-foreground">{description}</Text>
          </View>
        ) : null}
      </View>
      <Switch
        {...props}
        accessibilityLabel={props.accessibilityLabel ?? label}
        accessibilityHint={props.accessibilityHint ?? description}
        className="absolute inset-0 justify-end"
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
      />
    </View>
  );
}
