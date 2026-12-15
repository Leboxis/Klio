// swipeui:field@2.5.0
import { cva } from 'class-variance-authority';
import { useCSSVariable } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import { BUTTON_ICON_SIZE } from '@/components/swipeui/ui/button';
import type { ButtonIcon, ButtonIconProps } from '@/components/swipeui/ui/button';

/** How a field's surface looks at rest: a soft fill, a hairline, a bottom line, or nothing until focused. */
export type FieldAppearance = 'filled' | 'outline' | 'underline' | 'ghost';
/** `sm` 36pt, `md` 44pt, `lg` 52pt, matching the button sizes. */
export type FieldSize = 'sm' | 'md' | 'lg';
/** `preset` follows the preset's control radius; `pill` is a capsule. */
export type FieldShape = 'preset' | 'pill';
/** Where the label sits: above the field, inside it at the top, inside it rising on focus, or spoken only. */
export type FieldLabelPlacement = 'above' | 'inset' | 'floating' | 'hidden';
/** Validation state shown on the field: checking, looks good, or invalid. */
export type FieldStatus = 'idle' | 'validating' | 'valid' | 'invalid';
/** The focus indicator: a primary ring with a soft halo, the ring alone, or nothing. */
export type FieldFocusRing = 'halo' | 'ring' | 'none';
/** `muted` lightens the fill and text without opacity; `dim` lowers the whole field to 50%. */
export type FieldDisabledStyle = 'muted' | 'dim';
/** How the asterisk, a word, or nothing marks a required field. */
export type FieldRequiredIndicator = 'asterisk' | 'word' | 'none';
/** How a changed helper, error or success message arrives. */
export type FieldMessageMorph = 'fade' | 'characters' | 'none';
/** Where the label and message sit: along the start edge, or centred over a centred control. */
export type FieldAlign = 'start' | 'center' | 'end';
/** The colour family an icon, ring or label uses for the field's current state. */
export type FieldTone = 'neutral' | 'focus' | 'invalid' | 'valid' | 'disabled';
/** A node, or a function that receives the state colour and an icon size. */
export type FieldIcon = ButtonIcon;
/** What an icon render function receives. */
export type FieldIconProps = ButtonIconProps;

export const FIELD_APPEARANCES = ['filled', 'outline', 'underline', 'ghost'] as const;
export const FIELD_SIZES = ['sm', 'md', 'lg'] as const;
export const FIELD_LABEL_PLACEMENTS = ['above', 'inset', 'floating', 'hidden'] as const;
export const FIELD_ALIGNS = ['start', 'center', 'end'] as const;

/** Row classes that place the label and message for each alignment. */
export const FIELD_ALIGN_ROW: Record<FieldAlign, string> = {
  start: 'justify-start',
  center: 'justify-center',
  end: 'justify-end',
};

/** Icon sizes, in points, for each field size (the same as buttons). */
export const FIELD_ICON_SIZE: Record<FieldSize, number> = BUTTON_ICON_SIZE;

/** Every built-in string, so fields can be translated. */
export type FieldMessages = {
  /** The clear button's name. */
  clear: string;
  /** The undo button's name, shown after clearing. */
  undoClear: string;
  /** Announced after clearing when undo is available. */
  cleared: string;
  /** Spoken in the hint, and shown by `requiredIndicator="word"`. */
  required: string;
  /** Shown after the label by `optionalIndicator`. */
  optional: string;
  /** Spoken while `status` is `validating`. */
  validating: string;
  /** Spoken when `status` becomes `valid`. */
  valid: string;
  /** The visible counter text. */
  counter: (count: number, max?: number) => string;
  /** Announced when the remaining characters drop under 10%. */
  remaining: (left: number) => string;
  /** Announced when the limit is reached. */
  limit: string;
};

export const FIELD_MESSAGES: FieldMessages = {
  clear: 'Clear text',
  undoClear: 'Undo clear',
  cleared: 'Text cleared. Undo is available.',
  required: 'Required',
  optional: 'Optional',
  validating: 'Checking',
  valid: 'Looks good',
  counter: (count, max) => (max === undefined ? String(count) : `${count}/${max}`),
  remaining: (left) => `${left} ${left === 1 ? 'character' : 'characters'} left`,
  limit: 'Character limit reached',
};

/** Haptic feedback for each part of a field. */
export type FieldHaptics = {
  /** A light tap when the clear or undo button is pressed. @default true */
  clear?: boolean;
  /** An error notification when a new error appears. @default true */
  error?: boolean;
  /** A success notification when `status` becomes `valid`. @default false */
  valid?: boolean;
  /** A warning notification when the character limit is reached. @default true */
  limit?: boolean;
  /** A selection tick when the field gains focus. @default false */
  focus?: boolean;
};

export const FIELD_HAPTICS: Required<FieldHaptics> = {
  clear: true,
  error: true,
  valid: false,
  limit: true,
  focus: false,
};

/** Turns the `haptics` prop (a switch or per-part settings) into a setting for each part. */
export function resolveFieldHaptics(
  haptics: boolean | FieldHaptics | undefined,
): Required<FieldHaptics> {
  if (haptics === false)
    return { clear: false, error: false, valid: false, limit: false, focus: false };
  if (haptics === undefined || haptics === true) return FIELD_HAPTICS;
  return { ...FIELD_HAPTICS, ...haptics };
}

/** Shape and size; colours come from the appearance tables. */
const frame = cva('min-w-0 flex-row items-center ios:border-continuous', {
  variants: {
    size: {
      sm: 'min-h-control-sm gap-2 px-3',
      md: 'min-h-control-md gap-2 px-3.5',
      lg: 'min-h-control-lg gap-2.5 px-4',
    },
    shape: { preset: 'rounded-control', pill: 'rounded-full px-4' },
    tall: { true: 'min-h-control-lg', false: '' },
    underline: { true: 'rounded-none px-0.5', false: '' },
    multiline: { true: 'items-start', false: '' },
  },
  defaultVariants: { size: 'md', shape: 'preset', tall: false, underline: false, multiline: false },
});

/** Every appearance keeps a 1pt border (transparent when unseen), so sizes never shift. */
const SURFACE: Record<FieldAppearance, { rest: string; muted: string }> = {
  filled: {
    rest: 'border border-transparent bg-foreground/8',
    muted: 'border border-transparent bg-foreground/5',
  },
  outline: { rest: 'border border-input', muted: 'border border-input/50' },
  underline: { rest: 'border-b border-input', muted: 'border-b border-input/50' },
  ghost: { rest: 'border border-transparent', muted: 'border border-transparent' },
};

const RING: Record<'focus' | 'invalid', string> = {
  focus: 'border-ring',
  invalid: 'border-destructive',
};

const RING_FILL: Record<'focus' | 'invalid', string> = {
  focus: 'bg-ring',
  invalid: 'bg-destructive',
};

const TONE_TEXT: Record<FieldTone, string> = {
  neutral: 'text-muted-foreground',
  focus: 'text-primary',
  invalid: 'text-destructive',
  valid: 'text-success',
  disabled: 'text-muted-foreground',
};

const TONE_VAR: Record<FieldTone, string> = {
  neutral: '--color-muted-foreground',
  focus: '--color-primary',
  invalid: '--color-destructive',
  valid: '--color-success',
  disabled: '--color-muted-foreground',
};

export type FieldStyleOptions = {
  /** @default 'filled' */
  appearance?: FieldAppearance;
  /** @default 'md' */
  size?: FieldSize;
  /** @default 'preset' */
  shape?: FieldShape;
  /** Room for a label inside the field (`inset` and `floating`). @default false */
  tall?: boolean;
  /** Several lines: content aligns to the top. @default false */
  multiline?: boolean;
  /** Draws the disabled look. @default false */
  disabled?: boolean;
  /** @default 'muted' */
  disabledStyle?: FieldDisabledStyle;
};

/** Surface classes for an appearance, size and shape. Shared by every field in the family. */
export function fieldVariants({
  appearance = 'filled',
  size = 'md',
  shape = 'preset',
  tall = false,
  multiline = false,
  disabled = false,
  disabledStyle = 'muted',
}: FieldStyleOptions = {}) {
  const underline = appearance === 'underline';
  const muted = disabled && disabledStyle === 'muted';
  return cn(
    frame({ size, shape, tall, underline, multiline }),
    muted ? SURFACE[appearance].muted : SURFACE[appearance].rest,
  );
}

/** Classes for the editable text. */
export function fieldTextVariants({
  size = 'md',
  disabled = false,
  disabledStyle = 'muted',
}: Pick<FieldStyleOptions, 'size' | 'disabled' | 'disabledStyle'> = {}) {
  return cn(
    'min-w-0 flex-1 self-stretch font-sans text-foreground placeholder:text-muted-foreground',
    size === 'sm' ? 'text-subheadline' : 'text-body',
    disabled && disabledStyle === 'muted' && 'text-muted-foreground',
  );
}

/** Classes for a label in each placement and state. */
export function fieldLabelVariants({
  placement = 'above',
  tone = 'neutral',
}: {
  placement?: FieldLabelPlacement;
  tone?: FieldTone;
} = {}) {
  if (placement === 'above')
    return cn(
      'text-subheadline font-semibold',
      tone === 'disabled' ? 'text-muted-foreground' : 'text-foreground',
    );
  if (placement === 'inset') return cn('text-caption-1 font-medium', TONE_TEXT[tone]);
  return cn('text-body', TONE_TEXT[tone]);
}

/** Text classes for a tone (icons drawn as text, counters, glyph labels). */
export function fieldToneText(tone: FieldTone) {
  return TONE_TEXT[tone];
}

/** The ring's border colour class for focus or an error. */
export function fieldRingClass(tone: 'focus' | 'invalid') {
  return RING[tone];
}

/** The underline bar's fill class for focus or an error. */
export function fieldRingFillClass(tone: 'focus' | 'invalid') {
  return RING_FILL[tone];
}

/** CSS variables for icons and the caret in each state; read them with `useCSSVariable`. */
export function fieldColorVariables(tone: FieldTone) {
  return { icon: TONE_VAR[tone], caret: '--color-primary' };
}

/** Reads a radius token as points, following one `var(--radius-*)` reference. */
export function radiusPoints(values: readonly unknown[]): number | undefined {
  const [control, ...scale] = values;
  const named: Record<string, unknown> = {
    '--radius-sm': scale[0],
    '--radius-md': scale[1],
    '--radius-lg': scale[2],
    '--radius-xl': scale[3],
  };
  const read = (value: unknown): number | undefined => {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string') return undefined;
    const reference = /^var\((--radius-[a-z]+)\)$/.exec(value.trim());
    if (reference?.[1]) return read(named[reference[1]]);
    const points = /^(\d+(?:\.\d+)?)px$/.exec(value.trim());
    return points?.[1] ? Number(points[1]) : undefined;
  };
  return read(control);
}

/** The preset's control radius, in points (10 when the theme can't be read). */
export function useControlRadius(): number {
  const radii = useCSSVariable([
    '--radius-control',
    '--radius-sm',
    '--radius-md',
    '--radius-lg',
    '--radius-xl',
  ]);
  return (Array.isArray(radii) ? radiusPoints(radii) : undefined) ?? 10;
}

/**
 * The control radius, held to the card radius. A fully round control radius suits a single-line
 * control; on a taller box it draws a pill.
 */
export function groupRadius(control: number, card: number): number {
  return Math.max(0, Math.min(control, card));
}

/**
 * The radius for a box that can hold more than one line: a group of rows, a selectable card or a
 * row with a description. It is the preset's control radius, held to its card radius, in points.
 */
export function useGroupRadius(): number {
  const radii = useCSSVariable([
    '--radius-control',
    '--radius-card',
    '--radius-sm',
    '--radius-md',
    '--radius-lg',
    '--radius-xl',
  ]);
  if (!Array.isArray(radii)) return 10;
  const [control, card, ...scale] = radii;
  return groupRadius(radiusPoints([control, ...scale]) ?? 10, radiusPoints([card, ...scale]) ?? 14);
}
