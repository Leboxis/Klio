// swipeui:selection-core@1.1.1
/**
 * The selection language: one option shape and the helpers every list, chip, segment, toggle,
 * radio, slider and calendar in the selection family composes. Import from here.
 */
export {
  SELECTION_HAPTICS,
  SELECTION_MESSAGES,
  nextEnabled,
  resolveSelectionHaptics,
  resolveSelectionMessages,
} from '@/components/swipeui/lib/selection-types';
export type {
  SelectionGroup,
  SelectionHaptics,
  SelectionMessages,
  SelectionOption,
  SelectionPresentation,
} from '@/components/swipeui/lib/selection-types';
export {
  useItemFrames,
  useSelectionHighlight,
  useSelectionHighlightStyle,
} from '@/components/swipeui/lib/use-selection-highlight';
export type {
  ItemFrame,
  SelectionHighlightMode,
  SelectionHighlightOptions,
  SelectionHighlightValues,
} from '@/components/swipeui/lib/use-selection-highlight';
export { SELECTION_GLYPHS, SelectionGlyph } from '@/components/swipeui/lib/selection-glyph';
export type { SelectionGlyphName, SelectionGlyphProps } from '@/components/swipeui/lib/selection-glyph';
export { OptionEmpty, OptionGroupHeader, OptionList, OptionRow, orderOptions } from '@/components/swipeui/lib/option-list';
export type { OptionListProps, OptionRowProps } from '@/components/swipeui/lib/option-list';
export { foldText, highlightMatch, matchOptions, rankOption } from '@/components/swipeui/lib/match-options';
export type { MatchKey, MatchOptionsSettings, MatchRank, MatchSegment } from '@/components/swipeui/lib/match-options';
export { keyOf, useRovingKeys, useTypeahead } from '@/components/swipeui/lib/use-roving-keys';
export type {
  RovingKeysOptions,
  RovingOrientation,
  SelectionKeyEvent,
  TypeaheadOptions,
} from '@/components/swipeui/lib/use-roving-keys';
export { paintIndexAt, usePaintSelect } from '@/components/swipeui/lib/use-paint-select';
export type { PaintMode, PaintSelectOptions } from '@/components/swipeui/lib/use-paint-select';
export { pressDragIndexAt, usePressDragRelease } from '@/components/swipeui/lib/use-press-drag-release';
export type { PressDragFrame, PressDragReleaseOptions } from '@/components/swipeui/lib/use-press-drag-release';
export { rollDirection, useDirection } from '@/components/swipeui/lib/use-direction';
export type { RollDirection } from '@/components/swipeui/lib/use-direction';
export { POPOVER_LIMIT, resolvePresentation } from '@/components/swipeui/lib/presentation';
export type { ResolvePresentationOptions } from '@/components/swipeui/lib/presentation';
export { useSelectionHaptics } from '@/components/swipeui/lib/use-selection-haptics';
export type { SelectionHapticsApi } from '@/components/swipeui/lib/use-selection-haptics';
