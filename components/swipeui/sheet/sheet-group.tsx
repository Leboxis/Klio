// swipeui:sheet@1.8.1
import { Children, isValidElement, memo } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { cn } from '@/components/swipeui/lib/cn';
import { SheetGlyph } from '@/components/swipeui/sheet/sheet-icons';

/** Measured on iOS 26 sheets, in points (full scale). */
const EDGE = 16;
/**
 * Grouped cards: 26 corners, 16 apart. Rows are 51.33 tall (154 px at 3×), 54 with a glyph and
 * 71.67 (215 px) with a description; the 1 point separator sits inside a row's foot, as in iOS
 * lists, so it adds nothing to the pitch.
 */
const GROUP_RADIUS = 26;
const GROUP_GAP = 16;
const SEPARATOR = 1;
const ROW = 154 / 3;
const ROW_GLYPH = 54;
const ROW_TALL = 215 / 3;
/**
 * Row text starts 20 inside the card, or at 53 after a glyph that fills a 20 point square at 22
 * (drawn glyphs keep a margin in their grid, so they render at 26 from 19).
 */
const ROW_TEXT = 20;
const GLYPH_START = 19;
const GLYPH_TEXT = 53;

/** The gap between grouped cards. */
export const SHEET_GROUP_GAP = GROUP_GAP;
/** The separator inset for rows with a leading glyph. */
export const SHEET_GLYPH_INSET = GLYPH_TEXT;

/** The preset's card corners as a number, capped, so the grouped cards still follow the preset. */
function useCardRadius(max: number) {
  const value = Number.parseFloat(String(useCSSVariable('--radius-card') ?? ''));
  return Number.isFinite(value) ? Math.min(max, value) : max;
}

/**
 * A grouped card of rows, 16 from the sheet's sides, with separators between its rows that start
 * at the rows' text.
 */
export function SheetGroup({
  children,
  inset = ROW_TEXT,
  testID,
}: {
  children: ReactNode;
  /** Where the separators start, from the card's leading edge. @default 20 */
  inset?: number;
  testID?: string;
}) {
  const radius = useCardRadius(GROUP_RADIUS);
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View
      testID={testID}
      className="ios:border-continuous overflow-hidden bg-card"
      style={{ borderRadius: radius, marginHorizontal: EDGE }}
    >
      {rows.map((row, index) => (
        <View key={row.key ?? index}>
          {row}
          {index < rows.length - 1 ? (
            <View
              pointerEvents="none"
              className="absolute bottom-0 bg-border"
              style={{ height: SEPARATOR, start: inset, end: ROW_TEXT }}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

export type SheetRowProps = {
  /** Handed to `onPress`, so one stable handler serves every row of a list. */
  id?: string;
  title: string;
  /** A second line in the muted colour; the row grows to 71.67. */
  description?: string;
  /** A glyph before the title, drawn at 26 points; the separators start at `SHEET_GLYPH_INSET`. */
  icon?: ReactNode;
  /** Muted text at the trailing end, such as the current choice. */
  value?: string;
  /** Shows › at the trailing end, for a row that opens a page. @default false */
  chevron?: boolean;
  /** Draws a check in the accent at the trailing end, and announces the row as selected. */
  checked?: boolean;
  /** A small capsule after the title, such as a `SheetBadge`. */
  badge?: ReactNode;
  /** Something custom at the trailing end, such as a switch. */
  trailing?: ReactNode;
  /** Makes the row a button; gets the row's `id`. */
  onPress?: (id: string | undefined) => void;
  /** The row's spoken name. @default the title, description and value */
  accessibilityLabel?: string;
  testID?: string;
};

/** One row of a grouped card. */
export const SheetRow = memo(function SheetRow({
  id,
  title,
  description,
  icon,
  value,
  chevron = false,
  checked,
  badge,
  trailing,
  onPress,
  accessibilityLabel,
  testID,
}: SheetRowProps) {
  const body = (
    <>
      {icon ? <View style={{ position: 'absolute', start: GLYPH_START }}>{icon}</View> : null}
      <View className="min-w-0 flex-1" style={{ gap: 4 }}>
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <Text numberOfLines={1} className="shrink">
            {title}
          </Text>
          {badge}
        </View>
        {description ? (
          <Text variant="footnote" numberOfLines={2} className="text-muted-foreground">
            {description}
          </Text>
        ) : null}
      </View>
      {value ? <Text className="ms-3 text-muted-foreground">{value}</Text> : null}
      {trailing}
      {checked ? (
        <View className="ms-3">
          <SheetGlyph name="check" size={24} strokeWidth={1.8} tint="--color-primary" />
        </View>
      ) : null}
      {chevron ? (
        <View className="ms-2">
          <SheetGlyph name="chevron-right" size={16} tint="--color-muted-foreground" />
        </View>
      ) : null}
    </>
  );
  const frame = {
    minHeight: description ? ROW_TALL : icon ? ROW_GLYPH : ROW,
    paddingStart: icon ? GLYPH_TEXT : ROW_TEXT,
    paddingEnd: ROW_TEXT,
    paddingVertical: description ? 12 : 0,
  };
  const spoken = accessibilityLabel ?? [title, description, value].filter(Boolean).join(', ');
  return onPress ? (
    <Pressable
      accessibilityLabel={spoken}
      accessibilityState={checked === undefined ? undefined : { selected: checked }}
      onPress={() => onPress(id)}
      haptics={false}
      testID={testID}
      className="min-h-0 flex-row items-center rounded-none"
      style={frame}
    >
      {body}
    </Pressable>
  ) : (
    <View
      accessible={!trailing}
      accessibilityLabel={trailing ? undefined : spoken}
      testID={testID}
      className="flex-row items-center"
      style={frame}
    >
      {body}
    </View>
  );
});

/** A small capsule after a row's title: muted, or in the warning colour with its glyph. */
export function SheetBadge({
  label,
  tone = 'muted',
}: {
  label: string;
  /** @default 'muted' */
  tone?: 'muted' | 'warning';
}) {
  return (
    <View
      className={cn(
        'flex-row items-center rounded-full px-2',
        tone === 'warning' ? 'bg-warning/20' : 'bg-secondary',
      )}
      style={{ height: 20, gap: 4 }}
    >
      {tone === 'warning' ? (
        <SheetGlyph name="warning" size={12} strokeWidth={2} tint="--color-warning" />
      ) : null}
      <Text
        numberOfLines={1}
        variant="caption-1"
        className={cn(
          'shrink',
          'font-medium',
          tone === 'warning' ? 'text-warning' : 'text-muted-foreground',
        )}
      >
        {label}
      </Text>
    </View>
  );
}

/** A note under a card, 12 below it and inset like its rows, in the footnote role. */
export function SheetFootnote({ children }: { children: string }) {
  return (
    <Text
      variant="footnote"
      className="text-muted-foreground"
      style={{ marginTop: -4, marginHorizontal: EDGE + ROW_TEXT }}
    >
      {children}
    </Text>
  );
}
