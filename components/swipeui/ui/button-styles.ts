// swipeui:button@2.4.1
import { cva } from 'class-variance-authority';
import { cn } from '@/components/swipeui/lib/cn';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import type { ThemeSurfaceTone } from '@/components/swipeui/lib/theme';

/** How much a button stands out: a fill, a soft wash, a hairline, nothing until pressed, or text only. */
export type ButtonStyle = 'solid' | 'tinted' | 'outline' | 'ghost' | 'plain';
/** A style, or a 1.x name: `default` (solid primary), `secondary` (solid neutral) or `destructive` (solid destructive). */
export type ButtonVariant = ButtonStyle | 'default' | 'secondary' | 'destructive';
/** The colour family a style is drawn in. */
export type ButtonTone = 'primary' | 'neutral' | 'destructive' | 'success';
/** `sm` 36pt (44pt touch target), `md` 44pt, `lg` 52pt. */
export type ButtonSize = 'sm' | 'md' | 'lg';
/** `preset` and `demo` use separate theme roles; `pill` fixes the shape to a capsule. */
export type ButtonShape = 'preset' | 'pill' | 'demo' | 'square';
/** `muted` mutes the fill and label; `dim` halves the opacity, as in 1.x. */
export type ButtonDisabledStyle = 'muted' | 'dim';

export const BUTTON_STYLES = ['solid', 'tinted', 'outline', 'ghost', 'plain'] as const;
export const BUTTON_TONES = ['primary', 'neutral', 'destructive', 'success'] as const;

/** Maps a variant (including 1.x names) and an optional tone to the style and tone drawn. */
export function resolveButtonStyle(
  variant: ButtonVariant = 'solid',
  tone?: ButtonTone,
): { style: ButtonStyle; tone: ButtonTone } {
  switch (variant) {
    case 'default':
      return { style: 'solid', tone: tone ?? 'primary' };
    case 'secondary':
      return { style: 'solid', tone: tone ?? 'neutral' };
    case 'destructive':
      return { style: 'solid', tone: tone ?? 'destructive' };
    case 'outline':
    case 'ghost':
      return { style: variant, tone: tone ?? 'neutral' };
    default:
      return { style: variant, tone: tone ?? 'primary' };
  }
}

const SURFACE: Record<ButtonStyle, Record<ButtonTone, string>> = {
  solid: {
    primary: 'bg-primary',
    neutral: 'bg-secondary',
    destructive: 'bg-destructive',
    success: 'bg-success',
  },
  tinted: {
    primary: 'bg-primary/15',
    neutral: 'bg-muted',
    destructive: 'bg-destructive/15',
    success: 'bg-success/15',
  },
  outline: {
    primary: 'border border-primary/50',
    neutral: 'border border-border',
    destructive: 'border border-destructive/50',
    success: 'border border-success/50',
  },
  ghost: { primary: '', neutral: '', destructive: '', success: '' },
  plain: { primary: '', neutral: '', destructive: '', success: '' },
};

const ON_FILL: Record<ButtonTone, string> = {
  primary: 'text-primary-foreground',
  neutral: 'text-secondary-foreground',
  destructive: 'text-destructive-foreground',
  success: 'text-success-foreground',
};

const ON_SURFACE: Record<ButtonTone, string> = {
  primary: 'text-primary',
  neutral: 'text-foreground',
  destructive: 'text-destructive',
  success: 'text-success',
};

const WASH_ON_FILL: Record<ButtonTone, string> = {
  primary: 'bg-primary-foreground',
  neutral: 'bg-secondary-foreground',
  destructive: 'bg-destructive-foreground',
  success: 'bg-success-foreground',
};

const WASH_ON_SURFACE: Record<ButtonTone, string> = {
  primary: 'bg-primary',
  neutral: 'bg-foreground',
  destructive: 'bg-destructive',
  success: 'bg-success',
};

const FILL_VAR: Record<ButtonTone, string> = {
  primary: '--color-primary',
  neutral: '--color-secondary',
  destructive: '--color-destructive',
  success: '--color-success',
};

const ON_FILL_VAR: Record<ButtonTone, string> = {
  primary: '--color-primary-foreground',
  neutral: '--color-secondary-foreground',
  destructive: '--color-destructive-foreground',
  success: '--color-success-foreground',
};

const ON_SURFACE_VAR: Record<ButtonTone, string> = {
  primary: '--color-primary',
  neutral: '--color-foreground',
  destructive: '--color-destructive',
  success: '--color-success',
};

const MUTED_SURFACE: Record<ButtonStyle, string> = {
  solid: 'bg-muted',
  tinted: 'bg-muted',
  outline: 'border border-border',
  ghost: '',
  plain: '',
};

/** Icon sizes, in points, that sit with each label size. */
export const BUTTON_ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 };

/** Shape, size and width; colours come from the style tables. */
const frame = cva('min-w-0 max-w-full flex-row items-center justify-center ios:border-continuous', {
  variants: {
    size: {
      sm: 'min-h-control-sm px-3.5',
      md: 'min-h-control-md px-4',
      lg: 'min-h-control-lg px-6',
    },
    shape: {
      preset: 'rounded-control',
      pill: 'rounded-full',
      demo: 'rounded-demo-action',
      square: 'rounded-none',
    },
    block: { true: 'w-full self-stretch', false: '' },
    plain: { true: 'px-1', false: '' },
  },
  defaultVariants: { size: 'md', shape: 'preset', block: false, plain: false },
});

const label = cva('font-semibold', {
  variants: { size: { sm: 'text-subheadline', md: 'text-body', lg: 'text-body' } },
  defaultVariants: { size: 'md' },
});

/** Gaps between icons and the label for each size. */
export const BUTTON_GAP: Record<ButtonSize, string> = { sm: 'gap-1.5', md: 'gap-2', lg: 'gap-2.5' };

export type ButtonStyleOptions = {
  /** @default 'solid' */
  variant?: ButtonVariant;
  /** @default from the variant */
  tone?: ButtonTone;
  /** @default 'md' */
  size?: ButtonSize;
  /** @default 'preset' */
  shape?: ButtonShape;
  /** @default false */
  block?: boolean;
  /** Draws the disabled look. @default false */
  disabled?: boolean;
  /** @default 'muted' */
  disabledStyle?: ButtonDisabledStyle;
};

export function buttonRadiusClass(shape: ButtonShape = 'preset') {
  return shape === 'square'
    ? 'rounded-none'
    : shape === 'pill'
      ? 'rounded-full'
      : shape === 'demo'
        ? 'rounded-demo-action'
        : 'rounded-control';
}

/** Keeps terminal feedback visible even after an action locks, while ordinary disabled actions stay muted. */
export function useButtonGlass(
  options: ButtonStyleOptions,
  enabled: boolean,
  status?: ThemeSurfaceTone,
) {
  const resolved = resolveButtonStyle(options.variant, options.tone);
  const filled = resolved.style === 'solid' || resolved.style === 'tinted';
  const tone =
    status ??
    (resolved.style === 'solid' && (resolved.tone === 'success' || resolved.tone === 'destructive')
      ? resolved.tone
      : undefined);
  const surface = useThemeSurface(
    'action',
    buttonRadiusClass(options.shape),
    (enabled || status !== undefined) && (filled || resolved.style === 'outline'),
    tone,
    filled ? 'over-fill' : undefined,
  );
  return { surface, ink: options };
}

/** Container classes for a style, tone, size and shape. Shared by every button in the family. */
export function buttonVariants({
  variant,
  tone,
  size = 'md',
  shape = 'preset',
  block = false,
  disabled = false,
  disabledStyle = 'muted',
}: ButtonStyleOptions = {}) {
  const resolved = resolveButtonStyle(variant, tone);
  const muted = disabled && disabledStyle === 'muted';
  return cn(
    frame({ size, shape, block, plain: resolved.style === 'plain' }),
    muted ? MUTED_SURFACE[resolved.style] : SURFACE[resolved.style][resolved.tone],
    // Loading also disables the pressable, so only an explicit dim may lower the opacity.
    disabled && disabledStyle === 'dim' ? 'opacity-50 disabled:opacity-50' : 'disabled:opacity-100',
  );
}

/** Label classes for a style, tone and size. */
export function buttonTextVariants({
  variant,
  tone,
  size = 'md',
  disabled = false,
  disabledStyle = 'muted',
}: ButtonStyleOptions = {}) {
  const resolved = resolveButtonStyle(variant, tone);
  const colour =
    disabled && disabledStyle === 'muted'
      ? 'text-muted-foreground'
      : resolved.style === 'solid'
        ? ON_FILL[resolved.tone]
        : ON_SURFACE[resolved.tone];
  return cn(label({ size }), colour);
}

/** The wash drawn over the button while it is pressed, and its strongest opacity. */
export function buttonWash(variant?: ButtonVariant, tone?: ButtonTone) {
  const resolved = resolveButtonStyle(variant, tone);
  return resolved.style === 'solid'
    ? { className: WASH_ON_FILL[resolved.tone], opacity: 0.14 }
    : { className: WASH_ON_SURFACE[resolved.tone], opacity: 0.1 };
}

/** CSS variables for the label colour (icons and spinners) and the fill colour (glow). */
export function buttonColorVariables({
  variant,
  tone,
  disabled = false,
  disabledStyle = 'muted',
}: ButtonStyleOptions = {}) {
  const resolved = resolveButtonStyle(variant, tone);
  const label =
    disabled && disabledStyle === 'muted'
      ? '--color-muted-foreground'
      : resolved.style === 'solid'
        ? ON_FILL_VAR[resolved.tone]
        : ON_SURFACE_VAR[resolved.tone];
  return { label, fill: FILL_VAR[resolved.tone] };
}

/** Adds an alpha channel to a `#rgb` or `#rrggbb` colour; other formats return `undefined`. */
export function withAlpha(colour: unknown, alpha: number): string | undefined {
  if (typeof colour !== 'string') return undefined;
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  if (!match?.[1]) return undefined;
  const body =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((digit) => digit + digit)
          .join('')
      : match[1];
  const channel = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${body}${channel}`;
}
