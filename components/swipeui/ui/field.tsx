// swipeui:field@2.5.0
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Text } from '@/components/swipeui/ui/text';
import { FieldContext, useField } from '@/components/swipeui/ui/field-context';
import type { FieldContextValue, FieldCount } from '@/components/swipeui/ui/field-context';
import { FieldMessage } from '@/components/swipeui/ui/field-message';
import { FIELD_ALIGN_ROW, FIELD_MESSAGES, fieldLabelVariants } from '@/components/swipeui/ui/field-styles';
import type {
  FieldAlign,
  FieldAppearance,
  FieldDisabledStyle,
  FieldFocusRing,
  FieldLabelPlacement,
  FieldMessageMorph,
  FieldMessages,
  FieldRequiredIndicator,
  FieldShape,
  FieldSize,
  FieldStatus,
  FieldTone,
} from '@/components/swipeui/ui/field-styles';

export { FieldContext, useField } from '@/components/swipeui/ui/field-context';
export type { FieldContextValue, FieldCount } from '@/components/swipeui/ui/field-context';
export { FieldAction } from '@/components/swipeui/ui/field-action';
export type { FieldActionProps } from '@/components/swipeui/ui/field-action';
export { FieldGlyph, FIELD_GLYPHS } from '@/components/swipeui/ui/field-glyphs';
export type { FieldGlyphName, FieldGlyphProps } from '@/components/swipeui/ui/field-glyphs';
export { FieldMessage } from '@/components/swipeui/ui/field-message';
export type { FieldMessageProps } from '@/components/swipeui/ui/field-message';
export {
  FieldFill,
  FieldHalo,
  FieldRing,
  FieldShake,
  FieldSurface,
  FieldUnderline,
} from '@/components/swipeui/ui/field-surface';
export type { FieldShakeProps, FieldSurfaceProps } from '@/components/swipeui/ui/field-surface';
export { FieldTrigger } from '@/components/swipeui/ui/field-trigger';
export type { FieldTriggerProps } from '@/components/swipeui/ui/field-trigger';
export {
  FIELD_ALIGN_ROW,
  FIELD_ALIGNS,
  FIELD_APPEARANCES,
  FIELD_HAPTICS,
  FIELD_ICON_SIZE,
  FIELD_LABEL_PLACEMENTS,
  FIELD_MESSAGES,
  FIELD_SIZES,
  fieldColorVariables,
  fieldLabelVariants,
  fieldRingClass,
  fieldRingFillClass,
  fieldTextVariants,
  fieldToneText,
  fieldVariants,
  groupRadius,
  radiusPoints,
  resolveFieldHaptics,
  useControlRadius,
  useGroupRadius,
} from '@/components/swipeui/ui/field-styles';
export type {
  FieldAlign,
  FieldAppearance,
  FieldDisabledStyle,
  FieldFocusRing,
  FieldHaptics,
  FieldIcon,
  FieldIconProps,
  FieldLabelPlacement,
  FieldMessageMorph,
  FieldMessages,
  FieldRequiredIndicator,
  FieldShape,
  FieldSize,
  FieldStatus,
  FieldStyleOptions,
  FieldTone,
} from '@/components/swipeui/ui/field-styles';
export { useErrorPulse, useFieldFocus, useFieldProgress, webInputStyle } from '@/components/swipeui/ui/use-field-focus';
export type { UseFieldFocusOptions } from '@/components/swipeui/ui/use-field-focus';

export type FieldProps = {
  /** The visible and spoken name. Placeholders never replace a label. An empty string hides it visually. */
  label: string;
  /** Additional instructions, replaced by an error or success message. */
  helper?: string;
  /** Validation message. New messages are announced, shake the control once and play an error haptic. */
  error?: string;
  /** Confirmation, such as "Username available". Replaces the helper; an error replaces it. */
  success?: string;
  /** Validation state the control shows: a spinner while `validating`, a check when `valid`. An error implies `invalid`. @default 'idle' */
  status?: FieldStatus;
  /** Whether a value is required. @default false */
  required?: boolean;
  /** How a required field is marked: a red asterisk, the word, or nothing. "Required" is always spoken. @default 'asterisk' */
  requiredIndicator?: FieldRequiredIndicator;
  /** Show a muted "Optional" after the label. @default false */
  optionalIndicator?: boolean;
  /** Disables the enclosed control through context. @default false */
  disabled?: boolean;
  /** `muted` lightens the field without opacity; `dim` lowers the whole field to 50%. @default 'muted' */
  disabledStyle?: FieldDisabledStyle;
  /** Surface look passed to the control. @default the control's own default ('filled') */
  appearance?: FieldAppearance;
  /** Control size passed to the control. @default the control's own default ('md') */
  size?: FieldSize;
  /** Control shape passed to the control. @default the control's own default ('preset') */
  shape?: FieldShape;
  /** Where the label sits. `inset` and `floating` are drawn inside the control by Text field and Field trigger. @default 'above' */
  labelPlacement?: FieldLabelPlacement;
  /** Where the label and message sit across the row. Compact controls that centre themselves (Number field, OTP input) centre these too. @default 'start' */
  align?: FieldAlign;
  /** Focus indicator passed to the control. @default the control's own default ('halo') */
  focusRing?: FieldFocusRing;
  /** How a changed message arrives. @default 'fade' */
  messageMorph?: FieldMessageMorph;
  /** Keep one line of room under the control even when there's no message. @default false */
  reserveMessageSpace?: boolean;
  /** A character count shown at the end of the message row. Text field sets this from its `counter`. */
  count?: FieldCount;
  /** Built-in strings, for translation. @default FIELD_MESSAGES (English) */
  messages?: Partial<FieldMessages>;
  /** Motion for the message row, ring and label. @default the app's feel */
  motion?: MotionOverride;
  /** Stable control identifier; generated when omitted. */
  id?: string;
  /** One editable control and optional accessory content. */
  children: ReactNode;
  /** Classes merged over the field layout. */
  className?: string;
  /** Classes merged over the label. */
  labelClassName?: string;
  /** Native style escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root test identifier; parts append -label, -message, -description and -counter. */
  testID?: string;
};

/**
 * The shared field frame: a label, the control, and a message row whose height springs as helper,
 * error and success text arrive. Controls read it with `useField` to pick up the label, hint,
 * state and look, so every input in the family behaves the same.
 */
export function Field({
  label,
  helper,
  error,
  success,
  status = 'idle',
  required = false,
  requiredIndicator = 'asterisk',
  optionalIndicator = false,
  disabled = false,
  disabledStyle = 'muted',
  appearance,
  size,
  shape,
  labelPlacement: placementProp = 'above',
  align = 'start',
  focusRing,
  messageMorph = 'fade',
  reserveMessageSpace = false,
  count,
  messages: messagesProp,
  motion,
  id,
  children,
  className,
  labelClassName,
  style,
  testID,
}: FieldProps) {
  const generated = useId();
  const controlId = id ?? `swipeui-field-${generated}`;
  const [reported, setReported] = useState<FieldCount | undefined>(undefined);
  const messages = useMemo(() => ({ ...FIELD_MESSAGES, ...messagesProp }), [messagesProp]);
  const description = error || success || helper;
  const labelPlacement: FieldLabelPlacement = label === '' ? 'hidden' : placementProp;
  const resolvedStatus: FieldStatus = error ? 'invalid' : status;
  useAnnounceOnce(error);
  useAnnounceOnce(success);
  const context = useMemo<FieldContextValue>(
    () => ({
      id: controlId,
      label,
      description,
      invalid: resolvedStatus === 'invalid',
      disabled,
      required,
      error,
      success,
      status: resolvedStatus,
      appearance,
      size,
      shape,
      labelPlacement,
      align,
      focusRing,
      disabledStyle,
      requiredIndicator,
      optionalIndicator,
      messages,
      motion,
      reportCount: setReported,
    }),
    [
      controlId,
      label,
      description,
      resolvedStatus,
      disabled,
      required,
      error,
      success,
      appearance,
      size,
      shape,
      labelPlacement,
      align,
      focusRing,
      disabledStyle,
      requiredIndicator,
      optionalIndicator,
      messages,
      motion,
    ],
  );
  const part = (name: string) => (testID ? `${testID}-${name}` : undefined);
  return (
    <FieldContext.Provider value={context}>
      <View
        className={cn(disabled && disabledStyle === 'dim' && 'opacity-50', className)}
        style={style}
        testID={testID}
      >
        {/* Above the message row, so anything a control floats below itself (a halo, a scrub ruler) covers the message instead of sitting under it. */}
        <View className="gap-2" style={CONTROL_LAYER}>
          {labelPlacement === 'above' ? (
            <FieldLabel className={labelClassName} testID={part('label')} />
          ) : null}
          {children}
        </View>
        <FieldMessage
          id={controlId}
          helper={helper}
          error={error}
          success={success}
          count={count ?? reported}
          morph={messageMorph}
          reserveSpace={reserveMessageSpace}
          align={align}
          messages={messages}
          motion={motion}
          testID={testID}
        />
      </View>
    </FieldContext.Provider>
  );
}

const CONTROL_LAYER = { zIndex: 1 } as const;

/** On iOS a live region isn't enough: announce each new message once, without moving focus. */
function useAnnounceOnce(message: string | undefined) {
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    // Android announces its live region. iOS needs an explicit announcement.
    if (message && message !== last.current && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    }
    last.current = message;
  }, [message]);
}

export type FieldLabelProps = {
  /** Where the label is drawn. @default the enclosing Field's placement */
  placement?: FieldLabelPlacement;
  /** The state colour, for labels drawn inside a control. @default 'neutral' */
  tone?: FieldTone;
  /** Show a muted "Optional" after the label. @default the enclosing Field's setting */
  optionalIndicator?: boolean;
  /** Classes merged over the label. */
  className?: string;
  /** Test identifier. */
  testID?: string;
};

/**
 * The enclosing Field's label with its required or optional mark. Controls that draw an `inset`
 * label render this inside themselves. The asterisk is decorative; "Required" is spoken in the hint.
 */
export function FieldLabel({
  placement,
  tone,
  optionalIndicator: optionalProp,
  className,
  testID,
}: FieldLabelProps) {
  const field = useField();
  if (!field) return null;
  const optionalIndicator = optionalProp ?? field.optionalIndicator;
  const where = placement ?? field.labelPlacement;
  const colour: FieldTone = tone ?? (field.disabled ? 'disabled' : 'neutral');
  const mark =
    field.required && field.requiredIndicator === 'asterisk'
      ? '*'
      : field.required && field.requiredIndicator === 'word'
        ? `(${field.messages.required})`
        : '';
  return (
    <View
      className={cn(
        'flex-row flex-wrap items-baseline gap-x-1.5',
        where === 'above' && FIELD_ALIGN_ROW[field.align ?? 'start'],
      )}
    >
      <Text
        nativeID={`${field.id}-label`}
        numberOfLines={where === 'inset' ? 1 : undefined}
        className={cn(fieldLabelVariants({ placement: where, tone: colour }), 'shrink', className)}
        testID={testID}
      >
        {field.label}
      </Text>
      {mark ? (
        <Text
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
          className={cn(
            fieldLabelVariants({ placement: where, tone: colour }),
            'font-normal',
            colour === 'disabled' ? 'text-muted-foreground' : 'text-destructive',
          )}
          testID={testID ? `${testID}-mark` : undefined}
        >
          {mark}
        </Text>
      ) : null}
      {optionalIndicator && !field.required ? (
        <Text accessible={false} className="text-footnote text-muted-foreground">
          {field.messages.optional}
        </Text>
      ) : null}
    </View>
  );
}
