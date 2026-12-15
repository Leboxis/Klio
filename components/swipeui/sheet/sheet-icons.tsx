// swipeui:sheet@1.8.1
import { I18nManager } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';

/**
 * One drawn glyph on a 24-point grid: `stroke` paths draw the line, `solid` shapes take the full
 * colour (the warning's dot).
 */
export type SheetGlyphShape = { stroke?: readonly string[]; solid?: readonly string[] };

/** The sheet's own glyphs: close and back in its header, a check, a chevron and a warning in rows. */
export const SHEET_ICONS = {
  close: { stroke: ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'] },
  back: { stroke: ['M14.5 5.5 8 12l6.5 6.5'] },
  check: { stroke: ['M4.5 12.5l5 5L19.5 6.5'] },
  'chevron-right': { stroke: ['M9.5 5.5 16 12l-6.5 6.5'] },
  warning: {
    stroke: ['M12 4 21 19.5H3z', 'M12 10v4.5'],
    solid: ['M12 16a1 1 0 1 1 0 2a1 1 0 1 1 0-2z'],
  },
} as const satisfies Record<string, SheetGlyphShape>;

export type SheetIconName = keyof typeof SHEET_ICONS;

/** Glyphs that point one way, so they mirror in right-to-left layouts. */
const DIRECTIONAL: ReadonlySet<SheetIconName> = new Set<SheetIconName>(['back', 'chevron-right']);

export type SheetGlyphProps = {
  name: SheetIconName;
  /** A resolved colour; wins over `tint`. */
  color?: string;
  /** A CSS colour variable. @default '--color-foreground' */
  tint?: string;
  /** Rendered size in points. @default 24 */
  size?: number;
  /** Line weight on the 24-point grid. @default 1.6 */
  strokeWidth?: number;
  testID?: string;
};

/**
 * A drawn sheet glyph. Directional glyphs mirror in right-to-left layouts, and every glyph stays out
 * of the accessibility tree: label the control that holds it.
 */
export function SheetGlyph({
  name,
  color,
  tint = '--color-foreground',
  size = 24,
  strokeWidth = 1.6,
  testID,
}: SheetGlyphProps) {
  const value = useCSSVariable(tint);
  const ink = color ?? (typeof value === 'string' ? value : 'transparent');
  const icon: SheetGlyphShape = SHEET_ICONS[name];
  const mirror = I18nManager.isRTL && DIRECTIONAL.has(name);
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={mirror ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      {(icon.solid ?? []).map((d) => (
        <Path key={`s${d}`} d={d} fill={ink} />
      ))}
      {(icon.stroke ?? []).map((d) => (
        <Path
          key={d}
          d={d}
          stroke={ink}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
