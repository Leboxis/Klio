// swipeui:segmented-control@2.3.0
/* eslint-disable react-hooks/refs -- Hook bundles carry refs; current is read only by event callbacks, never while rendering. */
import { I18nManager, Platform, ScrollView, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useCSSVariable } from 'uniwind';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import type {
  SelectionOption,
  SelectionHaptics,
  SelectionMessages,
} from '@/components/swipeui/lib/selection-core';
import { useControlRadius } from '@/components/swipeui/ui/field';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { useSegmentedControl } from '@/components/swipeui/ui/use-segmented-control';
export type SegmentedControlOption<T extends string = string> = SelectionOption<T> & {
  /** Overrides the spoken label. */ accessibilityLabel?: string;
};
export type SegmentedControlProps<T extends string = string> = {
  /** Segments in reading order. */ options: readonly SegmentedControlOption<T>[];
  /** Controlled value. */ value?: T;
  /** Initial value. @default first enabled option */ defaultValue?: T;
  /** Reports a selection. */ onValueChange?: (value: T) => void;
  /** Prefetch intent before a selection. */ onIntent?: (value: T) => void;
  /** Equal widths or natural content widths; overflow scrolls. @default 'equal' */ sizing?:
    'equal' | 'fit';
  /** Stretch the held highlight. @default true */ stretch?: boolean;
  /** Hold anywhere to pick along the strip. @default true */ grabAnywhere?: boolean;
  /** Hold delay in milliseconds. @default 350 */ holdDelay?: number;
  /** Swipe to step through enabled choices. @default false */ swipeToCycle?: boolean;
  /** Typed label navigation. @default true */ typeahead?: boolean;
  /** Preserve 1.x tabs, or use choice-radio semantics. @default 'tablist' */ accessibilityRole?:
    'tablist' | 'radiogroup';
  /** Group name. */ accessibilityLabel?: string;
  /** Disable all options. @default false */ disabled?: boolean;
  /** Per-event feedback. @default true */ haptics?: boolean | SelectionHaptics;
  /** Shared motion. @default app feel */ motion?: MotionOverride;
  /** Built-in hints. @default English */ messages?: Partial<SelectionMessages>;
  /** Root classes. */ className?: string;
  /** Use a capsule for the selection highlight. @default 'preset' */ indicatorShape?:
    'preset' | 'pill';
  /** Root style. */ style?: StyleProp<ViewStyle>;
  /** Identifier; options append their value. */ testID?: string;
};
/** Measured segments with intent, natural-width overflow and held selection. */
export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
  const {
    options,
    disabled = false,
    accessibilityRole = 'tablist',
    accessibilityLabel,
    className,
    style,
    testID,
    messages,
  } = props;
  const glass = useThemeSurface('group', 'rounded-control', !disabled);
  const control = useSegmentedControl(props),
    radius = useControlRadius(),
    [foreground, primary] = useCSSVariable(['--color-foreground', '--color-primary']);
  return (
    <View
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={
        props.swipeToCycle ? [{ name: 'increment' }, { name: 'decrement' }] : undefined
      }
      onAccessibilityAction={(event) =>
        control.cycle(event.nativeEvent.actionName === 'increment' ? 1 : -1)
      }
      onLayout={(event) => control.setWidth(event.nativeEvent.layout.width)}
      onKeyDown={control.onKeyDown as never}
      className={cn(
        'relative rounded-control p-0.5',
        !glass && 'bg-foreground/8',
        disabled && 'opacity-50',
        className,
      )}
      style={style}
      testID={testID}
    >
      {glass}
      <ScrollView
        horizontal
        ref={control.scroll}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ direction: 'ltr' }}
      >
        <GestureDetector gesture={control.gesture}>
          <View
            className="relative flex-row"
            style={{ width: control.total, direction: I18nManager.isRTL ? 'rtl' : 'ltr' }}
          >
            {control.width > 0 && control.index >= 0 ? (
              <View pointerEvents="none" className="absolute inset-0" style={{ direction: 'ltr' }}>
                <SegmentIndicator
                  control={control}
                  radius={props.indicatorShape === 'pill' ? 999 : Math.max(0, radius - 2)}
                  testID={testID ? `${testID}-indicator` : undefined}
                />
              </View>
            ) : null}
            {options.map((option, i) => {
              const selected = control.selected === option.value,
                unavailable = disabled || Boolean(option.disabled);
              const content = (
                <>
                  <View accessible={false}>
                    {typeof option.icon === 'function'
                      ? option.icon({ color: String(selected ? primary : foreground), size: 18 })
                      : option.icon}
                  </View>
                  <Text
                    variant="subheadline"
                    numberOfLines={1}
                    className={cn(
                      'shrink-0',
                      selected ? 'font-semibold text-primary' : 'text-muted-foreground',
                    )}
                  >
                    {option.label}
                  </Text>
                  {option.badge ? (
                    <Text className="shrink-0 text-caption-1 text-muted-foreground">
                      {option.badge}
                    </Text>
                  ) : null}
                </>
              );
              return (
                <View
                  key={option.value}
                  onLayout={control.onItemLayout(i)}
                  style={{ width: control.widths[i] }}
                >
                  <Pressable
                    ref={(node) => {
                      if (node) control.refs.current.set(i, node);
                      else control.refs.current.delete(i);
                    }}
                    accessibilityRole={accessibilityRole === 'radiogroup' ? 'radio' : 'tab'}
                    accessibilityLabel={option.accessibilityLabel ?? option.label}
                    accessibilityHint={
                      unavailable
                        ? (option.disabledReason ?? messages?.unavailable)
                        : option.description
                    }
                    accessibilityState={{
                      ...(accessibilityRole === 'radiogroup'
                        ? { checked: selected }
                        : { selected }),
                      disabled: unavailable,
                    }}
                    disabled={unavailable}
                    tabIndex={Platform.OS === 'web' ? control.keys.tabIndex(i) : undefined}
                    onPressIn={() => {
                      control.hold.resetPress();
                      control.sendIntent(i);
                    }}
                    onPress={() => {
                      if (!control.hold.wasConsumed()) control.pick(i);
                    }}
                    haptics={false}
                    motion={{ pressScale: 1 }}
                    testID={testID ? `${testID}-${option.value}` : undefined}
                    className="min-h-control-md flex-row items-center justify-center gap-2 px-3 py-2 disabled:opacity-100"
                  >
                    {content}
                  </Pressable>
                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    className="absolute left-0 top-0 size-0 overflow-hidden"
                  >
                    <View className="absolute left-0 top-0" style={{ width: 10000 }}>
                      <View
                        onLayout={(event) => control.measure(i, event.nativeEvent.layout.width)}
                        className="flex-row items-center gap-2 self-start px-3"
                      >
                        <Text
                          variant="subheadline"
                          numberOfLines={1}
                          className="shrink-0 font-semibold"
                        >
                          {option.label}
                          {option.badge ? `  ${option.badge}` : ''}
                        </Text>
                        {option.icon ? <View className="size-5" /> : null}
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </GestureDetector>
      </ScrollView>
    </View>
  );
}
function SegmentIndicator<T extends string>({
  control,
  radius,
  testID,
}: {
  control: ReturnType<typeof useSegmentedControl<T>>;
  radius: number;
  testID?: string;
}) {
  const style = useAnimatedStyle(() => ({
    width: control.highlight.values.width.get(),
    height: control.highlight.values.height.get(),
    transform: [
      {
        translateX:
          control.hold.holding || control.widths.some((w) => w !== control.widths[0])
            ? control.highlight.values.x.get()
            : I18nManager.isRTL
              ? control.total - (control.widths[0] ?? 0) - control.legacy.offset.get()
              : control.legacy.offset.get(),
      },
      { scaleX: 1 + control.highlight.values.stretch.get() * 0.04 },
    ],
  }));
  const frame = control.frames[control.index];
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width: frame?.width ?? 0,
          height: frame?.height ?? 44,
          borderRadius: radius,
        },
        style,
      ]}
      testID={testID}
    >
      <View className="flex-1 bg-card shadow-card" style={{ borderRadius: radius }} />
    </Animated.View>
  );
}
