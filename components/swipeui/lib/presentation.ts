// swipeui:selection-core@1.1.1
import type { SelectionPresentation } from '@/components/swipeui/lib/selection-types';

/** The most options `auto` shows in a popover; longer lists get a sheet. */
export const POPOVER_LIMIT = 7;

export type ResolvePresentationOptions = {
  /** What the item asked for. @default 'auto' */
  presentation?: SelectionPresentation;
  /** How many options the list holds. */
  count: number;
  /** Whether the list has a search field. Search needs the keyboard, so `auto` uses a sheet. */
  searchable?: boolean;
  /** The most options `auto` puts in a popover. @default 7 */
  popoverLimit?: number;
};

/**
 * Picks a popover or a sheet. An explicit `popover` or `sheet` wins. `auto` gives a popover for
 * short lists without search (7 options or fewer, anchored under the trigger) and a sheet for long
 * or searchable ones, where the list can scroll and the keyboard has room.
 */
export function resolvePresentation({
  presentation = 'auto',
  count,
  searchable = false,
  popoverLimit = POPOVER_LIMIT,
}: ResolvePresentationOptions): 'popover' | 'sheet' {
  if (presentation !== 'auto') return presentation;
  return !searchable && count <= popoverLimit ? 'popover' : 'sheet';
}
