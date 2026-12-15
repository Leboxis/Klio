// swipeui:hold-to-confirm@2.0.1
import { useState } from 'react';
import { I18nManager, View } from 'react-native';
import Animated, { LayoutAnimationConfig, useAnimatedStyle } from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { Button, buttonColorVariables } from '@/components/swipeui/ui/button';
import type { ButtonProps } from '@/components/swipeui/ui/button';
import { IconMorph } from '@/components/swipeui/ui/icon-morph';
import { Text } from '@/components/swipeui/ui/text';
import { cn } from '@/components/swipeui/lib/cn';
import { useHoldToConfirm } from '@/components/swipeui/ui/use-hold-to-confirm';
import type { HoldOptions } from '@/components/swipeui/ui/use-hold-to-confirm';
export type HoldToConfirmProps = Omit<
  ButtonProps,
  | 'children'
  | 'onPress'
  | 'onPressIn'
  | 'onPressOut'
  | 'haptics'
  | 'loading'
  | 'onAccessibilityAction'
  | 'accessibilityActions'
> &
  HoldOptions & {
    /** Visible resting action label. */
    label: string;
    /** Successful action label. @default 'Confirmed' */
    confirmedLabel?: string;
    /** Pending action label. @default 'Confirming' */
    pendingLabel?: string;
    /** Failed action label; a fresh hold retries. @default 'Hold to retry' */
    failureLabel?: string;
    /** Show the tone fill independently of the safety clock. @default true */
    holdFill?: boolean;
    /** Draw the completion check independently of text feedback. @default true */
    completionIcon?: boolean;
  };
/** A continuous hold, cancellable before its deadline, with async outcome on the control. */
export function HoldToConfirm({
  label,
  confirmedLabel = 'Confirmed',
  pendingLabel = 'Confirming',
  failureLabel = 'Hold to retry',
  holdFill = true,
  completionIcon = true,
  onConfirm,
  holdDuration,
  confirmed: controlled,
  defaultConfirmed,
  onConfirmedChange,
  holdTicks,
  tickInterval,
  minPending,
  onError,
  disabled,
  haptics,
  motion,
  variant = 'outline',
  tone = 'destructive',
  shape = 'preset',
  className,
  style,
  testID,
  onBlur,
  ...props
}: HoldToConfirmProps) {
  const hold = useHoldToConfirm({
    onConfirm,
    holdDuration,
    confirmed: controlled,
    defaultConfirmed,
    onConfirmedChange,
    holdTicks,
    tickInterval,
    minPending,
    onError,
    disabled,
    haptics,
    motion,
  });
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const fill = useAnimatedStyle(() => ({
    width: Math.max(0, Math.min(1, hold.progress.get())) * frame.width,
  }));
  const done = hold.confirmed || hold.status === 'success';
  const colors = buttonColorVariables({ variant, tone: done ? 'success' : tone });
  const fillColor = String(useCSSVariable(colors.fill) ?? 'transparent');
  const ink = String(useCSSVariable(colors.label) ?? 'currentColor');
  const text = done
    ? confirmedLabel
    : hold.status === 'error'
      ? failureLabel
      : hold.status === 'pending'
        ? pendingLabel
        : label;
  return (
    <View
      className={cn(
        'self-start overflow-hidden',
        shape === 'pill' ? 'rounded-full' : 'rounded-control',
        className,
      )}
      style={style}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setFrame((old) => (old.width === width && old.height === height ? old : { width, height }));
      }}
    >
      <Button
        {...props}
        testID={testID}
        variant={variant}
        tone={done ? 'success' : hold.status === 'error' ? 'destructive' : tone}
        shape={shape}
        disabled={disabled || done}
        disabledStyle={!disabled && done ? 'dim' : props.disabledStyle}
        className={!disabled && done ? 'opacity-100 disabled:opacity-100' : undefined}
        loading={hold.status === 'pending'}
        loadingLabel={pendingLabel}
        haptics={false}
        motion={motion}
        accessibilityLabel={props.accessibilityLabel ?? text}
        accessibilityHint={hold.reader ? 'Activate to confirm' : 'Press and hold to confirm'}
        accessibilityActions={[{ name: 'confirm', label: `Confirm ${label}` }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'confirm') void hold.confirm();
        }}
        onPress={() => {
          if (hold.reader) void hold.confirm();
        }}
        onPressIn={hold.begin}
        onPressOut={() => {
          if (hold.status !== 'pending' && !done) hold.cancel();
        }}
        onBlur={(e) => {
          hold.cancel();
          onBlur?.(e);
        }}
      >
        <View className="items-center justify-center">
          <LayoutAnimationConfig skipEntering skipExiting>
            {holdFill && !done && (
              <Animated.View
                pointerEvents="none"
                testID={testID ? `${testID}-fill` : undefined}
                style={[
                  {
                    position: 'absolute',
                    left: I18nManager.isRTL ? undefined : '50%',
                    right: I18nManager.isRTL ? '50%' : undefined,
                    marginLeft: I18nManager.isRTL ? undefined : -frame.width / 2,
                    marginRight: I18nManager.isRTL ? -frame.width / 2 : undefined,
                    top: '50%',
                    marginTop: -frame.height / 2,
                    height: frame.height,
                    backgroundColor: fillColor,
                    opacity: 0.18,
                    borderRadius: shape === 'pill' ? 9999 : 0,
                  },
                  fill,
                ]}
              />
            )}
            <View className="flex-row items-center justify-center gap-2">
              {done && completionIcon && (
                <IconMorph name="plus-check" state color={ink} motion={motion} />
              )}
              <Text className="shrink">{text}</Text>
            </View>
          </LayoutAnimationConfig>
        </View>
      </Button>
    </View>
  );
}
