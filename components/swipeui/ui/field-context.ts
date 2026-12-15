// swipeui:field@2.5.0
import { createContext, useContext } from 'react';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import type {
  FieldAlign,
  FieldAppearance,
  FieldDisabledStyle,
  FieldFocusRing,
  FieldLabelPlacement,
  FieldMessages,
  FieldRequiredIndicator,
  FieldShape,
  FieldSize,
  FieldStatus,
} from '@/components/swipeui/ui/field-styles';

/** A character count shown at the end of the message row. */
export type FieldCount = {
  /** Characters typed. */
  count: number;
  /** The limit, usually the input's `maxLength`. */
  max?: number;
  /** `always` shows the counter; `near-limit` shows it from 80% of the limit. */
  mode: 'always' | 'near-limit';
};

/** Shared label, description and look values consumed by a field's control. */
export type FieldContextValue = {
  /** Stable native identifier for the editable control. */
  id: string;
  /** Visible label, also used as the control's spoken name. */
  label: string;
  /** Error, success or helper text, used as the control's spoken hint. */
  description?: string;
  /** An error is present, or `status` is `invalid`. */
  invalid: boolean;
  /** Whether editing and associated actions are unavailable. */
  disabled: boolean;
  /** Whether the application requires a value. */
  required: boolean;
  /** The current error message, if any. */
  error?: string;
  /** The current success message, if any. */
  success?: string;
  /** Validation state shown on the control. */
  status: FieldStatus;
  /** Surface look the control should draw; undefined lets the control choose. */
  appearance?: FieldAppearance;
  /** Control size; undefined lets the control choose. */
  size?: FieldSize;
  /** Control shape; undefined lets the control choose. */
  shape?: FieldShape;
  /** Where the label is drawn. `inset` and `floating` are drawn by the control. */
  labelPlacement: FieldLabelPlacement;
  /** Where the label and message sit across the row. Optional so hand-built contexts keep working. */
  align?: FieldAlign;
  /** Focus indicator; undefined lets the control choose. */
  focusRing?: FieldFocusRing;
  /** How a disabled field looks. */
  disabledStyle: FieldDisabledStyle;
  /** How a required field is marked. */
  requiredIndicator: FieldRequiredIndicator;
  /** Whether an optional field shows "Optional" after its label. */
  optionalIndicator: boolean;
  /** Built-in strings. */
  messages: FieldMessages;
  /** Motion override shared with the control. */
  motion?: MotionOverride;
  /** Lets a control nested without its own label report its character count. */
  reportCount?: (count: FieldCount | undefined) => void;
};

export const FieldContext = createContext<FieldContextValue | undefined>(undefined);

/** Read an optional enclosing Field; standalone controls may supply their own label. */
export function useField(): FieldContextValue | undefined {
  return useContext(FieldContext);
}
