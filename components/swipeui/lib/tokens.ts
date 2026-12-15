// swipeui:tokens@1.3.0
/**
 * SwipeUI's design tokens as TypeScript values, for the places a class name
 * can't reach: Reanimated styles, native props and layout maths. The colours
 * themselves live as CSS variables in your global.css (`npx @swipeui/cli init`).
 */

/** Every colour token. Each is a `--color-<token>` CSS variable and a Tailwind colour (`bg-primary`, `text-muted-foreground`). */
export const COLOR_TOKENS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
  'border',
  'input',
  'ring',
  'surface',
  'surface-elevated',
  'glass-tint',
  'tab-active',
  'tab-inactive',
  'success',
  'success-foreground',
  'warning',
  'warning-foreground',
  'info',
  'info-foreground',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'scrim',
] as const;

export type ColorToken = (typeof COLOR_TOKENS)[number];

/**
 * The CSS variable behind a colour token. Pass it to Uniwind's
 * `useCSSVariable` when a prop needs a colour value instead of a class.
 *
 * @example
 * const tint = useCSSVariable(colorVariable('tab-active'));
 */
export function colorVariable(token: ColorToken): `--color-${ColorToken}` {
  return `--color-${token}`;
}

/** Corner radii in points, matching the `rounded-*` classes. */
export const RADIUS = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
} as const;

export type RadiusToken = keyof typeof RADIUS;

/** Default radius roles only; read CSS variables for a preset's runtime values. */
export const RADIUS_ROLES = { control: 10, card: 14, sheet: 20 } as const;
export type RadiusRole = keyof typeof RADIUS_ROLES;

/** Named font roles. Presets use system fonts; buyers can supply loaded fonts. */
export const FONT_ROLES = ['sans', 'display', 'mono'] as const;
export type FontRole = (typeof FONT_ROLES)[number];

/** Default visual heights. A 36pt control still needs a 44pt touch target. */
export const CONTROL_HEIGHT = { sm: 36, md: 44, lg: 52 } as const;
export type ControlSize = keyof typeof CONTROL_HEIGHT;

/**
 * Elevation roles, read through CSS so the preset can change their values. `raised` is the softer,
 * deeper layered lift used by premium cards.
 */
export const SHADOW_ROLES = ['card', 'floating', 'raised'] as const;
export type ShadowRole = (typeof SHADOW_ROLES)[number];

/** A text style from the type scale. */
export type TypeStyle = {
  /** Size in points at the default text size. */
  fontSize: number;
  /** Line height in points at the default text size. */
  lineHeight: number;
  fontWeight: '400' | '600' | '700';
};

/**
 * The type scale: iOS text styles at their default Dynamic Type size. Each
 * name is also a class (`text-body`, `text-headline`) that sets the size.
 */
export const TYPE_SCALE = {
  'large-title': { fontSize: 34, lineHeight: 41, fontWeight: '400' },
  'title-1': { fontSize: 28, lineHeight: 34, fontWeight: '400' },
  'title-2': { fontSize: 22, lineHeight: 28, fontWeight: '400' },
  'title-3': { fontSize: 20, lineHeight: 25, fontWeight: '400' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  'caption-1': { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  'caption-2': { fontSize: 11, lineHeight: 13, fontWeight: '400' },
} as const satisfies Record<string, TypeStyle>;

export type TypeToken = keyof typeof TYPE_SCALE;

/**
 * The text limit: how far the user's text size setting can enlarge SwipeUI
 * text. Text follows the setting up to this scale, then stops, so layouts
 * hold. `Text` applies `text` by itself; pass it as `maxFontSizeMultiplier` to
 * a raw `Text` or `TextInput`. Change a value here to move the limit for every
 * component.
 */
export const MAX_FONT_SIZE_MULTIPLIER = {
  /** Every text style. */
  text: 1.2,
  /** Tab bar labels. */
  tabLabel: 1.2,
} as const;

/**
 * The scale a layout should plan for: the system font scale, held to the text
 * limit. Use it wherever a size is multiplied by the font scale, so a box
 * grows exactly as far as its text does.
 *
 * @example
 * const row = 44 * Math.max(1, textScale(useWindowDimensions().fontScale));
 */
export function textScale(fontScale: number): number {
  if (!Number.isFinite(fontScale) || fontScale <= 0) return 1;
  return Math.min(fontScale, MAX_FONT_SIZE_MULTIPLIER.text);
}

/** The smallest touch target, in points, for anything pressable. */
export const MIN_TOUCH_TARGET = 44;
