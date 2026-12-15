// swipeui:text-field@2.0.3
import { forwardRef, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { AccessibilityInfo, I18nManager, Keyboard, TextInput, View } from 'react-native';
import { MAX_FONT_SIZE_MULTIPLIER } from '@/components/swipeui/lib/tokens';
import type { LayoutChangeEvent, StyleProp, TextInputProps, TextStyle, ViewStyle } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import {
  Field,
  FieldAction,
  FieldGlyph,
  FieldLabel,
  FieldMessage,
  FieldShake,
  FieldSurface,
  FIELD_ICON_SIZE,
  FIELD_MESSAGES,
  fieldColorVariables,
  fieldLabelVariants,
  fieldTextVariants,
  resolveFieldHaptics,
  useErrorPulse,
  useField,
  useFieldFocus,
  useFieldProgress,
  webInputStyle,
} from '@/components/swipeui/ui/field';
import type {
  FieldAppearance,
  FieldCount,
  FieldDisabledStyle,
  FieldFocusRing,
  FieldHaptics,
  FieldIcon,
  FieldLabelPlacement,
  FieldMessageMorph,
  FieldMessages,
  FieldRequiredIndicator,
  FieldShape,
  FieldSize,
  FieldStatus,
  FieldTone,
} from '@/components/swipeui/ui/field';
import { ButtonSpinner } from '@/components/swipeui/ui/button';
import { Text } from '@/components/swipeui/ui/text';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { cn } from '@/components/swipeui/lib/cn';

/** Native editable instance, compatible with both supported React Native ref shapes. */
export type TextFieldRef = ComponentRef<typeof TextInput>;
/** When the clear button shows: never, while typing, when not typing, or whenever there's text. */
export type TextFieldClearButton = 'never' | 'while-editing' | 'unless-editing' | 'always';
/** A character counter: off, always shown, or shown from 80% of `maxLength`. */
export type TextFieldCounter = boolean | 'near-limit';

/** Gap, in points, between an inside label and the field's top and bottom edges. */
const INSIDE_EDGE = 6;
/** Counters announce and warn from this share of the limit. */
const WARN_LIMIT = 0.9;

export type TextFieldProps = Omit<
  TextInputProps,
  'style' | 'className' | 'value' | 'defaultValue' | 'onChangeText'
> & {
  /** Visible label, or inherit an enclosing Field. */
  label?: string;
  /** Instructions under the field; an error or success message replaces it. */
  helper?: string;
  /** Validation message: a destructive ring, an alert glyph, one shake and an error haptic. */
  error?: string;
  /** Confirmation under the field, such as "Username available", in the success colour. */
  success?: string;
  /** `validating` shows a spinner and reports busy; `valid` draws a check on. An error implies `invalid`. @default 'idle' */
  status?: FieldStatus;
  /** Required; "Required" is spoken, and `requiredIndicator` marks the label. The app owns validation. @default false */
  required?: boolean;
  /** How a required label is marked: a muted asterisk, the word, or nothing. @default 'asterisk' */
  requiredIndicator?: FieldRequiredIndicator;
  /** Show a muted "Optional" after the label. @default false */
  optionalIndicator?: boolean;
  /** Disable editing and accessory actions. @default false */
  disabled?: boolean;
  /** `muted` lightens the fill and text without opacity; `dim` lowers the field to 50%. @default 'muted' */
  disabledStyle?: FieldDisabledStyle;
  /** The surface: `filled` (a soft fill), `outline` (a hairline), `underline` or `ghost` (no fill until focused). @default 'filled' */
  appearance?: FieldAppearance;
  /** Height: `sm` 36pt, `md` 44pt, `lg` 52pt. @default 'md' */
  size?: FieldSize;
  /** `preset` follows your preset's control radius; `pill` is a capsule. @default 'preset' */
  shape?: FieldShape;
  /** `above`, `inset` (small, inside at the top), `floating` (rests centred like a hint and rises on focus or once there's a value) or `hidden` (spoken only). @default 'above' */
  labelPlacement?: FieldLabelPlacement;
  /** The focus indicator: a primary ring with a soft halo, the ring alone, or none. @default 'halo' */
  focusRing?: FieldFocusRing;
  /** How a changed message arrives: rises in, letter by letter, or at once. @default 'fade' */
  messageMorph?: FieldMessageMorph;
  /** Keep one line of room under the field so forms don't move as messages appear. @default false */
  reserveMessageSpace?: boolean;
  /** Controlled text. */
  value?: string;
  /** Initial uncontrolled text. @default '' */
  defaultValue?: string;
  /** Reports changed text, including clearing and undo. */
  onValueChange?: (value: string) => void;
  /** Native-compatible text callback, in addition to onValueChange. */
  onChangeText?: (value: string) => void;
  /** Decorative rendering for an unfocused value; the native text remains the accessible/editable source. */
  displayValue?: ReactNode;
  /** Decorative prefix or an accessible accessory, drawn first. */
  prefix?: ReactNode;
  /** Accessible trailing accessory, drawn last. */
  suffix?: ReactNode;
  /** A leading icon: a node, or a function given the state colour and size. It turns primary while focused. */
  leadingIcon?: FieldIcon;
  /** A trailing icon: a node, or a function given the state colour and size. */
  trailingIcon?: FieldIcon;
  /** 1.x switch: `true` means `clearButton="always"`. @default false */
  clearable?: boolean;
  /** When a "Clear text" button shows. @default 'never' (or 'always' with `clearable`) */
  clearButton?: TextFieldClearButton;
  /** After clearing, the button becomes "Undo clear" for a moment. Phones have no ⌘Z. @default true */
  undoClear?: boolean;
  /** How long undo stays, in milliseconds. @default 4000 */
  undoClearWindow?: number;
  /** A rolling character counter under the field, using `maxLength`; amber near the limit, red at it. @default false */
  counter?: TextFieldCounter;
  /** Caret and selection in the primary colour. @default true */
  tintCaret?: boolean;
  /** The leading icon turns primary while focused (`focus`) or stays muted (`none`). @default 'focus' */
  iconTint?: 'focus' | 'none';
  /** Shake once for each new error. Reduce Motion keeps it still. @default true */
  shakeOnError?: boolean;
  /** Built-in strings, for translation. @default FIELD_MESSAGES (English) */
  messages?: Partial<FieldMessages>;
  /** Ref focused when Return is pressed; otherwise a single-line field dismisses. */
  nextRef?: RefObject<TextFieldRef | null>;
  /** All feedback, or each part: `{ clear, error, valid, limit, focus }`. @default true (clear, error and limit) */
  haptics?: boolean | FieldHaptics;
  /** Ring, label and message motion. @default the app feel */
  motion?: MotionOverride;
  /** Classes on the outer field. */
  className?: string;
  /** Classes on the field surface. */
  controlClassName?: string;
  /** Classes on the editable text. */
  inputClassName?: string;
  /** Outer field style. */
  style?: StyleProp<ViewStyle>;
  /** Native editable text style. */
  inputStyle?: TextInputProps['style'];
};

/**
 * Labelled text entry on the shared field language: a soft filled surface with a primary ring and
 * halo on focus, inside or floating labels, icons, clear with undo, a rolling counter, validation
 * states and messages that rise in. Forwards the native input ref and moves Return to `nextRef`.
 */
export const TextField = forwardRef<TextFieldRef, TextFieldProps>(function TextField(
  {
    label,
    helper,
    error,
    success,
    status,
    required,
    requiredIndicator,
    optionalIndicator,
    disabled,
    disabledStyle,
    appearance,
    size,
    shape,
    labelPlacement,
    focusRing,
    messageMorph,
    reserveMessageSpace,
    messages,
    motion,
    counter = false,
    value,
    defaultValue = '',
    onValueChange,
    onChangeText,
    className,
    style,
    ...props
  },
  ref,
) {
  const outer = useField();
  const generated = useId();
  const [text, setText] = useControllableState({
    value,
    defaultValue,
    onChange: (next) => {
      onValueChange?.(next);
      onChangeText?.(next);
    },
  });
  const max = props.maxLength;
  const count: FieldCount | undefined = counter
    ? { count: text.length, max, mode: counter === 'near-limit' ? 'near-limit' : 'always' }
    : undefined;
  const nested = label === undefined && outer !== undefined;
  const report = nested ? outer.reportCount : undefined;
  const length = text.length;
  useEffect(() => {
    if (!report) return;
    report(
      counter
        ? { count: length, max, mode: counter === 'near-limit' ? 'near-limit' : 'always' }
        : undefined,
    );
  }, [report, counter, length, max]);
  useEffect(() => () => report?.(undefined), [report]);
  const shared = {
    appearance,
    size,
    shape,
    labelPlacement,
    focusRing,
    disabledStyle,
    disabled,
    motion,
    messages,
    status,
  };
  const partID = props.testID ? `${props.testID}-field` : undefined;
  if (label !== undefined)
    return (
      <Field
        label={label}
        helper={helper}
        error={error}
        success={success}
        status={status}
        required={required}
        requiredIndicator={requiredIndicator}
        optionalIndicator={optionalIndicator}
        disabled={disabled}
        disabledStyle={disabledStyle}
        appearance={appearance}
        size={size}
        shape={shape}
        labelPlacement={labelPlacement}
        focusRing={focusRing}
        messageMorph={messageMorph}
        reserveMessageSpace={reserveMessageSpace}
        count={count}
        messages={messages}
        motion={motion}
        className={className}
        style={style}
        testID={partID}
      >
        <TextFieldControl {...props} {...shared} text={text} onText={setText} counter={counter} ref={ref} />
      </Field>
    );
  const standaloneId = `swipeui-text-field-${generated}`;
  const description = error || success || helper;
  const showMessage =
    !nested && Boolean(description || count || reserveMessageSpace);
  const merged = { ...FIELD_MESSAGES, ...messages };
  return (
    <View
      className={cn(!nested && disabled && disabledStyle === 'dim' && 'opacity-50', className)}
      style={style}
      testID={partID}
    >
      <TextFieldControl
        {...props}
        {...shared}
        text={text}
        onText={setText}
        counter={counter}
        error={nested ? undefined : error}
        standalone={nested ? undefined : { id: standaloneId, description }}
        ref={ref}
      />
      {showMessage ? (
        <FieldMessage
          id={standaloneId}
          helper={helper}
          error={error}
          success={success}
          count={count}
          morph={messageMorph}
          reserveSpace={reserveMessageSpace}
          messages={merged}
          motion={motion}
          testID={partID}
        />
      ) : null}
    </View>
  );
});

type ControlProps = Omit<
  TextFieldProps,
  | 'label'
  | 'helper'
  | 'success'
  | 'required'
  | 'requiredIndicator'
  | 'optionalIndicator'
  | 'messageMorph'
  | 'reserveMessageSpace'
  | 'value'
  | 'defaultValue'
  | 'onValueChange'
  | 'onChangeText'
  | 'className'
  | 'style'
> & {
  text: string;
  onText: (next: string) => void;
  /** Set when there is no Field around the control. */
  standalone?: { id: string; description?: string };
};

const TextFieldControl = forwardRef<TextFieldRef, ControlProps>(function TextFieldControl(
  {
    text,
    onText,
    standalone,
    error: errorProp,
    status: statusProp,
    disabled,
    disabledStyle: disabledStyleProp,
    appearance: appearanceProp,
    size: sizeProp,
    shape: shapeProp,
    labelPlacement: placementProp,
    focusRing: focusRingProp,
    messages: messagesProp,
    motion: motionProp,
    counter = false,
    displayValue,
    prefix,
    suffix,
    leadingIcon,
    trailingIcon,
    clearable = false,
    clearButton,
    undoClear = true,
    undoClearWindow = 4000,
    tintCaret = true,
    iconTint = 'focus',
    shakeOnError = true,
    editable = true,
    nextRef,
    haptics,
    inputStyle,
    inputClassName,
    controlClassName,
    onFocus,
    onBlur,
    onSubmitEditing,
    accessibilityLabel,
    accessibilityHint,
    accessibilityState,
    returnKeyType,
    placeholder,
    multiline,
    selectionColor,
    cursorColor,
    testID,
    ...props
  },
  forwardedRef,
) {
  const field = useField();
  const appearance = appearanceProp ?? field?.appearance ?? 'filled';
  const size = sizeProp ?? field?.size ?? 'md';
  const shape = shapeProp ?? field?.shape ?? 'preset';
  const focusRing = focusRingProp ?? field?.focusRing ?? 'halo';
  const disabledStyle = disabledStyleProp ?? field?.disabledStyle ?? 'muted';
  const motion = motionProp ?? field?.motion;
  const messages = useMemo(
    () => ({ ...FIELD_MESSAGES, ...field?.messages, ...messagesProp }),
    [field?.messages, messagesProp],
  );
  const blocked = Boolean(disabled || field?.disabled);
  const inactive = blocked || !editable;
  const error = field ? field.error : errorProp;
  const status: FieldStatus = error ? 'invalid' : (statusProp ?? field?.status ?? 'idle');
  const invalid = status === 'invalid';
  const placement: FieldLabelPlacement = field ? (placementProp ?? field.labelPlacement) : 'above';
  const inside = Boolean(field) && (placement === 'inset' || placement === 'floating');
  const feedback = resolveFieldHaptics(haptics);
  const clearFeedback = useHaptics(feedback.clear);
  const errorFeedback = useHaptics(feedback.error);
  const validFeedback = useHaptics(feedback.valid);
  const limitFeedback = useHaptics(feedback.limit);
  const focusFeedback = useHaptics(feedback.focus);
  const { focused, handlers } = useFieldFocus({
    disabled: inactive,
    onFocus: (event) => {
      focusFeedback.selection();
      onFocus?.(event);
    },
    onBlur,
  });
  const local = useRef<TextFieldRef>(null);
  const pulse = useErrorPulse(error);
  const lastPulse = useRef(pulse);
  useEffect(() => {
    if (pulse === lastPulse.current) return;
    lastPulse.current = pulse;
    if (pulse > 0) errorFeedback.notification('error');
  }, [pulse, errorFeedback]);
  const lastStatus = useRef(status);
  useEffect(() => {
    if (status === 'valid' && lastStatus.current !== 'valid') {
      validFeedback.notification('success');
      if (!field?.success) AccessibilityInfo.announceForAccessibility(messages.valid);
    }
    lastStatus.current = status;
  }, [status, validFeedback, field?.success, messages.valid]);
  const max = props.maxLength;
  const band = !max ? 0 : text.length >= max ? 2 : text.length >= max * WARN_LIMIT ? 1 : 0;
  const lastBand = useRef(band);
  useEffect(() => {
    if (band > lastBand.current && max) {
      if (band === 2) limitFeedback.notification('warning');
      if (counter)
        AccessibilityInfo.announceForAccessibility(
          band === 2 ? messages.limit : messages.remaining(max - text.length),
        );
    }
    lastBand.current = band;
  }, [band, max, counter, limitFeedback, messages, text.length]);

  const mode: TextFieldClearButton = clearButton ?? (clearable ? 'always' : 'never');
  const [undo, setUndo] = useState<string | undefined>(undefined);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(undoTimer.current), []);
  const canClear =
    !inactive &&
    text.length > 0 &&
    (mode === 'always' ||
      (mode === 'while-editing' && focused) ||
      (mode === 'unless-editing' && !focused));
  const canUndo = undoClear && mode !== 'never' && undo !== undefined && !text && !inactive;
  const clear = () => {
    const previous = text;
    onText('');
    clearFeedback.impact('light');
    local.current?.focus();
    if (!undoClear) return;
    setUndo(previous);
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(undefined), undoClearWindow);
    AccessibilityInfo.announceForAccessibility(messages.cleared);
  };
  const restore = () => {
    if (undo === undefined) return;
    onText(undo);
    setUndo(undefined);
    clearTimeout(undoTimer.current);
    clearFeedback.selection();
    local.current?.focus();
  };

  const tone: FieldTone = blocked
    ? 'disabled'
    : invalid
      ? 'invalid'
      : focused && iconTint === 'focus'
        ? 'focus'
        : 'neutral';
  const [iconColour, mutedColour, caretColour, successColour] = useCSSVariable([
    fieldColorVariables(tone).icon,
    '--color-muted-foreground',
    fieldColorVariables(tone).caret,
    '--color-success',
  ]);
  const iconSize = FIELD_ICON_SIZE[size];
  const icon = (value: FieldIcon | undefined) =>
    typeof value === 'function' ? value({ color: String(iconColour), size: iconSize }) : value;
  const [labelBand, setLabelBand] = useState(0);
  const [wrapperHeight, setWrapperHeight] = useState(0);
  const raised = focused || text.length > 0 || (displayValue != null && displayValue !== false);
  const displaysValue = displayValue != null && displayValue !== false && !focused;
  const part = (name: string) => (testID ? `${testID}-${name}` : undefined);
  const hint =
    accessibilityHint ??
    (field
      ? field.required
        ? `${field.description ? field.description + '. ' : ''}${messages.required}`
        : field.description
      : standalone?.description);
  const insidePadding: TextStyle | undefined = inside
    ? { paddingTop: INSIDE_EDGE + labelBand, paddingBottom: INSIDE_EDGE }
    : undefined;
  const iconBox = inside ? { paddingTop: labelBand } : undefined;
  const metrics: TextStyle = multiline
    ? { includeFontPadding: false, textAlignVertical: 'top' }
    : { includeFontPadding: false, paddingVertical: 0, textAlignVertical: 'center' };
  const leading = icon(leadingIcon);
  const trailing = icon(trailingIcon);
  return (
    <FieldShake pulse={pulse} enabled={shakeOnError} motion={motion}>
      <FieldSurface
        appearance={appearance}
        size={size}
        shape={shape}
        focused={focused}
        status={status}
        disabled={blocked}
        disabledStyle={disabledStyle}
        focusRing={focusRing}
        tall={inside}
        multiline={Boolean(multiline)}
        motion={motion}
        className={controlClassName}
        testID={part('surface')}
      >
        {prefix}
        {leading != null ? (
          <View
            accessible={false}
            pointerEvents="none"
            className={cn('justify-center', (inside || multiline) && 'self-stretch')}
            style={multiline && !inside ? { paddingTop: 12 } : iconBox}
          >
            {leading}
          </View>
        ) : null}
        <View
          className="min-w-0 flex-1 self-stretch"
          testID={part('input-box')}
          onLayout={
            inside
              ? (event: LayoutChangeEvent) => setWrapperHeight(event.nativeEvent.layout.height)
              : undefined
          }
        >
          <TextInput
            maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.text}
            {...props}
            multiline={multiline}
            underlineColorAndroid={props.underlineColorAndroid ?? 'transparent'}
            selectionColor={selectionColor ?? (tintCaret ? String(caretColour) : undefined)}
            cursorColor={cursorColor ?? (tintCaret ? String(caretColour) : undefined)}
            ref={(node) => {
              local.current = node;
              if (typeof forwardedRef === 'function') forwardedRef(node);
              else if (forwardedRef) forwardedRef.current = node;
            }}
            nativeID={props.nativeID ?? field?.id ?? standalone?.id}
            accessibilityLabel={accessibilityLabel ?? field?.label}
            accessibilityLabelledBy={
              field && placement === 'above' ? `${field.id}-label` : props.accessibilityLabelledBy
            }
            accessibilityHint={hint || undefined}
            accessibilityState={{
              ...accessibilityState,
              disabled: inactive,
              busy: status === 'validating' || accessibilityState?.busy,
            }}
            aria-invalid={invalid || undefined}
            editable={!inactive}
            value={text}
            placeholder={placement === 'floating' && inside && !raised ? undefined : placeholder}
            onChangeText={(next) => {
              if (inactive) return;
              if (undo !== undefined) {
                setUndo(undefined);
                clearTimeout(undoTimer.current);
              }
              onText(next);
            }}
            returnKeyType={returnKeyType ?? (nextRef ? 'next' : multiline ? 'default' : 'done')}
            testID={testID}
            className={cn(
              fieldTextVariants({ size, disabled: blocked, disabledStyle }),
              multiline && 'py-2.5',
              inputClassName,
              displaysValue && 'text-transparent',
            )}
            style={[metrics, insidePadding, webInputStyle(focusRing !== 'none'), inputStyle]}
            onFocus={handlers.onFocus}
            onBlur={handlers.onBlur}
            onSubmitEditing={(event) => {
              if (inactive) return;
              onSubmitEditing?.(event);
              if (event.isDefaultPrevented?.()) return;
              if (nextRef) nextRef.current?.focus();
              else if (!multiline && props.submitBehavior !== 'submit') Keyboard.dismiss();
            }}
          />
          {displaysValue ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="absolute inset-0 justify-center"
              style={insidePadding}
            >
              {displayValue}
            </View>
          ) : null}
          {inside && field ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="absolute inset-x-0 top-0 flex-row"
              style={{ paddingTop: INSIDE_EDGE }}
            >
              <CaptionBand onMeasure={setLabelBand} testID={part('label-band')} />
              {placement === 'inset' ? (
                <FieldLabel placement="inset" tone={labelTone(blocked, invalid, focused)} />
              ) : (
                <FloatingLabel
                  id={field.id}
                  label={field.label}
                  mark={field.required && field.requiredIndicator === 'asterisk' ? ' *' : ''}
                  raised={raised}
                  tone={labelTone(blocked, invalid, focused)}
                  band={labelBand}
                  height={wrapperHeight}
                  motion={motion}
                  testID={part('label')}
                />
              )}
            </View>
          ) : null}
        </View>
        {status === 'validating' ? (
          <View accessible={false} className="justify-center" style={iconBox}>
            <ButtonSpinner color={String(mutedColour)} size={iconSize} motion={motion} testID={part('spinner')} />
          </View>
        ) : status === 'valid' ? (
          <View accessible={false} className="justify-center" style={iconBox}>
            <FieldGlyph name="check" color={String(successColour)} size={iconSize} motion={motion} testID={part('valid')} />
          </View>
        ) : null}
        {canClear ? (
          <FieldAction
            icon={<FieldGlyph name="clear" size={iconSize} />}
            accessibilityLabel={messages.clear}
            size={size}
            style={iconBox}
            onPress={clear}
            testID={part('clear')}
          />
        ) : canUndo ? (
          <FieldAction
            icon={({ color, size: glyph }) => <FieldGlyph name="undo" color={color} size={glyph} />}
            accessibilityLabel={messages.undoClear}
            size={size}
            tone="focus"
            style={iconBox}
            onPress={restore}
            testID={part('undo')}
          />
        ) : null}
        {trailing != null ? (
          <View
            accessible={false}
            pointerEvents="none"
            className="justify-center"
            style={iconBox}
          >
            {trailing}
          </View>
        ) : null}
        {suffix}
      </FieldSurface>
    </FieldShake>
  );
});

function labelTone(disabled: boolean, invalid: boolean, focused: boolean): FieldTone {
  if (disabled) return 'disabled';
  if (invalid) return 'invalid';
  return focused ? 'focus' : 'neutral';
}

/** Measures one line of the small label style, so inside labels scale with Dynamic Type. */
function CaptionBand({
  onMeasure,
  testID,
}: {
  onMeasure: (height: number) => void;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute start-0 top-0"
      style={{ opacity: 0 }}
      onLayout={(event) => onMeasure(event.nativeEvent.layout.height)}
    >
      <Text className="text-caption-1 font-medium">Ag</Text>
    </View>
  );
}

/**
 * A label that rests on the field's vertical centre and rises to the top edge, shrinking to the small label
 * size, on focus or once there's a value. It travels on the morph role; under Reduce Motion it
 * cross-fades between the two places.
 */
function FloatingLabel({
  id,
  label,
  mark,
  raised,
  tone,
  band,
  height,
  motion,
  testID,
}: {
  id: string;
  label: string;
  mark: string;
  raised: boolean;
  tone: FieldTone;
  band: number;
  height: number;
  motion?: MotionOverride;
  testID?: string;
}) {
  const morph = useMotion('morph', motion);
  const [box, setBox] = useState<{ width: number; height: number } | undefined>(undefined);
  const progress = useFieldProgress(raised ? 1 : 0, 'morph', motion);
  const fade = useSharedValue(1);
  const lastRaised = useRef(raised);
  useEffect(() => {
    // Under Reduce Motion the label moves at once and fades in at its new place.
    if (lastRaised.current === raised) return;
    lastRaised.current = raised;
    if (!morph.reduced) return;
    fade.set(0);
    fade.set(withTiming(1, { ...morph.fade, reduceMotion: ReduceMotion.Never }));
  }, [raised, morph, fade]);
  const ready = box !== undefined && band > 0 && height > 0;
  const scale = ready ? band / box.height : 1;
  const direction = I18nManager.isRTL ? 1 : -1;
  const raisedX = ready ? (direction * box.width * (1 - scale)) / 2 : 0;
  const raisedY = ready ? (-box.height * (1 - scale)) / 2 : 0;
  // At rest the label is the field's hint, so it sits on the field's vertical centre.
  const restY = ready ? height / 2 - (INSIDE_EDGE + box.height / 2) : 0;
  const reduced = morph.reduced;
  const style = useAnimatedStyle(() => {
    const p = reduced ? (raised ? 1 : 0) : progress.get();
    return {
      opacity: ready ? fade.get() : 0,
      transform: [
        { translateX: raisedX * p },
        { translateY: restY + (raisedY - restY) * p },
        { scale: 1 - (1 - scale) * p },
      ],
    };
  });
  return (
    <Animated.View
      style={style}
      className="min-w-0 shrink"
      testID={testID ? `${testID}-motion` : undefined}
    >
      <View
        testID={testID ? `${testID}-box` : undefined}
        onLayout={(event) =>
          setBox({
            width: event.nativeEvent.layout.width,
            height: event.nativeEvent.layout.height,
          })
        }
      >
        <Text
          nativeID={`${id}-label`}
          numberOfLines={1}
          className={fieldLabelVariants({ placement: 'floating', tone })}
          testID={testID}
        >
          {label}
          {mark ? (
            <Text
              accessible={false}
              className={tone === 'disabled' ? 'text-muted-foreground' : 'text-destructive'}
            >
              {mark}
            </Text>
          ) : null}
        </Text>
      </View>
    </Animated.View>
  );
}
