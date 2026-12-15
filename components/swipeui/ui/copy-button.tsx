// swipeui:copy-button@2.2.0
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeInDown,
  FadeOut,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { Button, BUTTON_ICON_SIZE, buttonColorVariables } from '@/components/swipeui/ui/button';
import type { ButtonProps } from '@/components/swipeui/ui/button';
import { BUTTON_GAP, useButtonGlass } from '@/components/swipeui/ui/button-styles';
import { IconMorph } from '@/components/swipeui/ui/icon-morph';
import { Text } from '@/components/swipeui/ui/text';
import { useToast } from '@/components/swipeui/ui/toast';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useCopyButton } from '@/components/swipeui/ui/use-copy-button';
import type { CopyValue } from '@/components/swipeui/ui/use-copy-button';
export type { CopyValue } from '@/components/swipeui/ui/use-copy-button';
export type CopyButtonLabels = {
  /** Idle action label. @default 'Copy' */
  copy: string;
  /** Pending action label. @default 'Copying' */
  pending: string;
  /** Success label and announcement. @default 'Copied' */
  success: string;
  /** Failure label and announcement. @default "Couldn't copy" */
  error: string;
  /** Reveal action name. @default 'Show value' */
  reveal: string;
  /** Conceal action name. @default 'Hide value' */
  conceal: string;
  /** Success toast detail. @default 'Text copied to your clipboard.' */
  successDescription: string;
  /** Failure toast detail. @default 'Please try copying again.' */
  errorDescription: string;
  /** Spoken field label while masked. @default 'Hidden value' */
  hiddenValue: string;
  /** Field text before an async value is available. @default 'Generated on copy' */
  valuePlaceholder: string;
};
export type CopyButtonHaptics = {
  /** Success notification after copying. @default true */
  copy?: boolean;
  /** Error notification after failure. @default true */
  error?: boolean;
};
export type CopyButtonProps = Omit<
  ButtonProps,
  | 'children'
  | 'onPress'
  | 'leadingIcon'
  | 'trailingIcon'
  | 'loading'
  | 'loadingLabel'
  | 'loadingPlacement'
  | 'haptics'
  | 'labelMorph'
> & {
  /** Text, or a generator invoked only on an explicit press. */
  value: CopyValue;
  /** Labelled action, icon-only action, or value chip with a copy action at its end. @default 'button' */
  appearance?: 'button' | 'icon' | 'field';
  /** Overrides for feedback and reveal labels. @default Copy / Copying / Copied / Couldn't copy / Show value / Hide value */
  labels?: Partial<CopyButtonLabels>;
  /** Retain success or error for this many milliseconds. @default 1800 */
  resetAfter?: number;
  /** Minimum pending visibility, in milliseconds. Content timing, not motion. @default 450 */
  minPending?: number;
  /** Hide the field's text with a fixed-length mask. @default false */
  mask?: boolean;
  /** Show an eye toggle for a masked field. @default true */
  revealable?: boolean;
  /** Milliseconds after writing to check and clear only our own value, while mounted. Zero disables reads/clearing. @default 0 */
  clearClipboardAfter?: number;
  /** Animate copy to check on success; false swaps complete endpoints. @default true */
  iconMorph?: boolean;
  /** Draw the check once on success. @default true */
  effects?: boolean;
  /** Animate changed labels; the button's width follows the shared morph role. @default true */
  labelMorph?: boolean;
  /** Shake once on failure, suppressed under Reduce Motion. @default true */
  shakeOnError?: boolean;
  /** Keep space for the longest action label instead of fitting the current label. @default false */
  reserveLabelWidth?: boolean;
  /** Show a hairline between a field's reveal and copy controls. @default true */
  fieldDivider?: boolean;
  /** Outcome toast visibility in milliseconds; zero persists. @default 1800 */
  toastDuration?: number;
  /** Enqueue success/failure through the surrounding ToastProvider/ToastHost. @default false */
  toast?: boolean;
  /** Outcome haptics, globally or per copy/error feature. @default true */
  haptics?: boolean | CopyButtonHaptics;
  /** Called once after the latest successful copy. @default undefined */
  onCopy?: () => void;
  /** Clipboard or value-generation failure callback. @default undefined */
  onError?: (error: unknown) => void;
};
const DEFAULT_LABELS: CopyButtonLabels = {
  copy: 'Copy',
  pending: 'Copying',
  success: 'Copied',
  error: "Couldn't copy",
  reveal: 'Show value',
  conceal: 'Hide value',
  valuePlaceholder: 'Generated on copy',
  hiddenValue: 'Hidden value',
  successDescription: 'Text copied to your clipboard.',
  errorDescription: 'Please try copying again.',
};
const WIDTH_CLASS = { sm: 'w-control-sm', md: 'w-control-md', lg: 'w-control-lg' } as const;

// Native resolves token references to points; the web bridge retains CSS var references.
const RADIUS_TOKENS = [
  '--radius-control',
  '--radius-sm',
  '--radius-md',
  '--radius-lg',
  '--radius-xl',
  '--radius-full',
];
function insetRadius(values: readonly unknown[]) {
  let value = values[0];
  for (let depth = 0; depth < RADIUS_TOKENS.length; depth += 1) {
    if (typeof value === 'number') return Math.max(0, value - 4);
    if (typeof value !== 'string') return undefined;
    const reference = /^var\((--radius-[a-z]+)\)$/.exec(value.trim())?.[1];
    if (!reference) {
      const pixels = /^(\d+(?:\.\d+)?)px$/.exec(value.trim())?.[1];
      return pixels === undefined ? undefined : Math.max(0, Number(pixels) - 4);
    }
    value = values[RADIUS_TOKENS.indexOf(reference)];
  }
  return undefined;
}

function CopyLabel({
  label,
  labels,
  reserve,
  animate,
  motion,
}: {
  label: string;
  labels: CopyButtonLabels;
  reserve: boolean;
  animate: boolean;
  motion?: MotionOverride;
}) {
  const morph = useMotion('morph', motion);
  const enter = morph.reduced
    ? FadeIn.duration(morph.fade.duration)
    : FadeInDown.springify()
        .duration(morph.spring.duration)
        .dampingRatio(morph.spring.dampingRatio)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] });
  return (
    <View style={{ minWidth: 0, flexShrink: 1 }}>
      {reserve ? (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={{ height: 0, opacity: 0 }}
        >
          {[labels.copy, labels.pending, labels.success, labels.error].map((text, index) => (
            <Text key={index} numberOfLines={1} style={{ height: 0 }}>
              {text}
            </Text>
          ))}
        </View>
      ) : null}
      <LayoutAnimationConfig skipEntering skipExiting>
        <Animated.View
          key={animate ? label : 'label'}
          entering={animate ? enter : undefined}
          exiting={animate ? FadeOut.duration(morph.exit.duration) : undefined}
        >
          <Text numberOfLines={1} ellipsizeMode="clip">
            {label}
          </Text>
        </Animated.View>
      </LayoutAnimationConfig>
    </View>
  );
}
function CopyToast({
  status,
  labels,
  duration,
}: {
  status: string;
  labels: CopyButtonLabels;
  duration: number;
}) {
  const toast = useToast();
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current !== status && (status === 'success' || status === 'error'))
      toast.show({
        title: status === 'success' ? labels.success : labels.error,
        description: status === 'success' ? labels.successDescription : labels.errorDescription,
        duration,
        tone: status === 'success' ? 'success' : 'error',
      });
    previous.current = status;
  }, [
    duration,
    labels.error,
    labels.success,
    labels.successDescription,
    labels.errorDescription,
    status,
    toast,
  ]);
  return null;
}
function useCopyShake(failed: boolean, enabled: boolean, override?: MotionOverride) {
  const press = useMotion('press', override);
  const time = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(time);
    if (failed && enabled && !press.reduced) {
      time.set(0);
      time.set(withTiming(1, press.timing));
    } else time.set(1);
    return () => cancelAnimation(time);
  }, [enabled, failed, press, time]);
  return useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          enabled && !press.reduced ? Math.sin(time.get() * Math.PI * 6) * (1 - time.get()) * 4 : 0,
      },
    ],
  }));
}

/** Copies on demand, with shared button styling and outcome feedback on the control. */
export function CopyButton({
  value,
  appearance = 'button',
  labels: overrides,
  resetAfter = 1800,
  minPending = 450,
  mask = false,
  revealable = true,
  clearClipboardAfter = 0,
  iconMorph = true,
  effects = true,
  labelMorph = true,
  reserveLabelWidth = false,
  fieldDivider = true,
  toastDuration = 1800,
  shakeOnError = true,
  toast = false,
  haptics = true,
  onCopy,
  onError,
  variant = 'outline',
  tone,
  size = 'md',
  shape = 'preset',
  motion,
  disabled,
  className,
  style,
  testID,
  accessibilityLabel,
  ...props
}: CopyButtonProps) {
  if (!Number.isFinite(toastDuration) || toastDuration < 0)
    throw new RangeError('toastDuration must be finite and non-negative.');
  const labels = { ...DEFAULT_LABELS, ...overrides };
  const copyHaptic = useHaptics(typeof haptics === 'boolean' ? haptics : (haptics.copy ?? true));
  const errorHaptic = useHaptics(typeof haptics === 'boolean' ? haptics : (haptics.error ?? true));
  const action = useCopyButton({
    value,
    disabled,
    minPending,
    resetAfter,
    clearClipboardAfter,
    onCopy: () => {
      copyHaptic.notification('success');
      if (!toast) AccessibilityInfo.announceForAccessibility(labels.success);
      onCopy?.();
    },
    onError: (error) => {
      errorHaptic.notification('error');
      if (!toast) AccessibilityInfo.announceForAccessibility(labels.error);
      onError?.(error);
    },
  });
  const [revealState, setRevealState] = useState({ value, mask, appearance, revealed: false });
  const sameValue =
    revealState.value === value &&
    revealState.mask === mask &&
    revealState.appearance === appearance;
  if (!sameValue) setRevealState({ value, mask, appearance, revealed: false });
  const revealed = sameValue && revealState.revealed;
  const field = appearance === 'field',
    iconOnly = appearance !== 'button';
  const pending = action.status === 'pending',
    copied = action.status === 'success',
    failed = action.status === 'error';
  const label = pending
    ? labels.pending
    : copied
      ? labels.success
      : failed
        ? labels.error
        : labels.copy;
  const shake = useCopyShake(failed, shakeOnError, motion);
  const controlVariant = field ? 'ghost' : variant;
  const controlTone = failed ? 'destructive' : copied ? 'success' : field ? 'neutral' : tone;
  const { ink } = useButtonGlass(
    { variant: controlVariant, tone: controlTone, size, shape, disabled },
    !disabled,
  );
  const variables = buttonColorVariables(ink);
  const [colour, ...radii] = useCSSVariable([variables.label, ...RADIUS_TOKENS]);
  const iconColour = typeof colour === 'string' ? colour : '';
  const innerRadius = shape === 'pill' ? undefined : insetRadius(radii);
  const display = typeof value === 'string' ? value : action.resolvedValue;
  const hidden = mask && !revealed;
  const copyIcon = (
    <IconMorph
      name="copy-check"
      state={copied}
      color={iconColour}
      size={BUTTON_ICON_SIZE[size]}
      effects={effects}
      motion={iconMorph ? motion : 'none'}
      testID={testID ? `${testID}-icon` : undefined}
    />
  );
  const control = (
    <Button
      {...props}
      block={field ? false : props.block}
      variant={controlVariant}
      tone={controlTone}
      size={size}
      shape={shape}
      disabled={disabled}
      haptics={false}
      motion={motion}
      loading={pending}
      loadingPlacement={iconOnly ? 'center' : 'start'}
      accessibilityLabel={pending || copied || failed ? label : (accessibilityLabel ?? labels.copy)}
      onPress={action.copy}
      labelMorph="none"
      className={cn(iconOnly && [WIDTH_CLASS[size], 'shrink-0 px-0'], !field && className)}
      style={field ? { borderRadius: innerRadius } : style}
      hitSlop={
        props.hitSlop ??
        (iconOnly && size === 'sm' ? { top: 4, bottom: 4, left: 4, right: 4 } : undefined)
      }
      testID={field && testID ? `${testID}-copy` : testID}
    >
      {iconOnly ? (
        copyIcon
      ) : (
        <View className={cn('min-w-0 shrink flex-row items-center', BUTTON_GAP[size])}>
          {/* Keep the morph mounted while Button replaces its leading slot with a spinner. */}
          <View style={pending ? { position: 'absolute', opacity: 0 } : undefined}>{copyIcon}</View>
          <CopyLabel
            label={label}
            labels={labels}
            reserve={reserveLabelWidth}
            animate={labelMorph}
            motion={motion}
          />
        </View>
      )}
    </Button>
  );
  return (
    <Animated.View
      className={cn(
        'max-w-full',
        field || props.block ? 'self-stretch' : 'self-start',
        field && className,
      )}
      style={[shake, field && style]}
      testID={testID ? `${testID}-frame` : undefined}
    >
      {field ? (
        <View
          className={cn(
            'max-w-full flex-row items-center gap-2 bg-secondary/50 p-1',
            shape === 'pill' ? 'rounded-full' : 'rounded-control',
          )}
          testID={testID}
        >
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            accessibilityLabel={hidden ? labels.hiddenValue : (display ?? labels.valuePlaceholder)}
            className="min-w-0 flex-1 px-2 font-mono text-subheadline"
            testID={testID ? `${testID}-value` : undefined}
          >
            {hidden ? '•'.repeat(8) : (display ?? labels.valuePlaceholder)}
          </Text>
          {mask && revealable ? (
            <Button
              variant="ghost"
              tone="neutral"
              size={size}
              shape={shape}
              disabled={disabled}
              haptics={false}
              motion={motion}
              hitSlop={size === 'sm' ? { top: 4, bottom: 4, left: 4, right: 4 } : undefined}
              style={{ borderRadius: innerRadius }}
              className={cn(WIDTH_CLASS[size], 'shrink-0 px-0')}
              onPress={() => setRevealState({ value, mask, appearance, revealed: !revealed })}
              accessibilityLabel={revealed ? labels.conceal : labels.reveal}
              accessibilityState={{ expanded: revealed }}
              testID={testID ? `${testID}-reveal` : undefined}
            >
              <IconMorph
                name="eye-off"
                state={!revealed}
                color={iconColour}
                size={BUTTON_ICON_SIZE[size]}
                motion={motion}
              />
            </Button>
          ) : null}
          {mask && revealable && fieldDivider ? (
            <View
              accessible={false}
              className="h-5 w-px shrink-0 bg-border"
              testID={testID ? `${testID}-divider` : undefined}
            />
          ) : null}
          {control}
        </View>
      ) : (
        control
      )}
      {toast ? <CopyToast status={action.status} labels={labels} duration={toastDuration} /> : null}
    </Animated.View>
  );
}
