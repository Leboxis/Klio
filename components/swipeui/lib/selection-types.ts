// swipeui:selection-core@1.1.1
import type { FieldIcon } from '@/components/swipeui/ui/field';

/**
 * One option, shared by every list, chip, segment, toggle and radio in the selection family.
 * Only `value` and `label` are required; every other field is optional decoration or behaviour.
 */
export type SelectionOption<T extends string = string> = {
  /** Unique identifier, reported by `onValueChange`. */
  value: T;
  /** The visible and spoken name. */
  label: string;
  /** A second line under the label (rows and cards). */
  description?: string;
  /** A trailing value, such as a UTC offset, a count or a price. */
  detail?: string;
  /** A leading icon: a node, or a function given the state colour and size. */
  icon?: FieldIcon;
  /** Extra search terms and aliases ("NYC" for New York). */
  keywords?: readonly string[];
  /** Can't be chosen. Skipped by keys, paint and cycling. */
  disabled?: boolean;
  /** Why it can't be chosen: shown under the label and spoken as the hint. */
  disabledReason?: string;
  /** The key of the group heading it sits under. */
  group?: string;
  /** A short tag after the label, such as "Popular" or "Save 20%". */
  badge?: string;
};

/** A group heading. Options name it through their `group` key; headings show in this order. */
export type SelectionGroup = {
  /** The key options use in `group`. */
  key: string;
  /** The visible heading. */
  label: string;
};

/** Where a picker shows its options: an anchored popover, a sheet, or chosen from the list. */
export type SelectionPresentation = 'auto' | 'popover' | 'sheet';

/** Haptic feedback for each part of a selection control. */
export type SelectionHaptics = {
  /** A selection tick when an option is chosen, or a row is crossed while dragging. @default true */
  select?: boolean;
  /** A selection tick when a check, switch or toggle changes. @default true */
  toggle?: boolean;
  /** A selection tick on a step, a mark or a detent. @default true */
  detent?: boolean;
  /** A warning when a limit refuses a choice or an end stops a drag. @default true */
  limit?: boolean;
  /** A light tap when the value is cleared. @default false */
  clear?: boolean;
};

export const SELECTION_HAPTICS: Required<SelectionHaptics> = {
  select: true,
  toggle: true,
  detent: true,
  limit: true,
  clear: false,
};

/** Turns the `haptics` prop (a switch or per-part settings) into a setting for each part. */
export function resolveSelectionHaptics(
  haptics: boolean | SelectionHaptics | undefined,
): Required<SelectionHaptics> {
  if (haptics === false)
    return { select: false, toggle: false, detent: false, limit: false, clear: false };
  if (haptics === undefined || haptics === true) return SELECTION_HAPTICS;
  return { ...SELECTION_HAPTICS, ...haptics };
}

/** Every built-in string in the selection family, so it can be translated. */
export type SelectionMessages = {
  /** Shown and announced when a search finds nothing. */
  noMatches: string;
  /** Announced when a search settles. */
  results: (count: number) => string;
  /** The search field's label. */
  search: string;
  /** The search field's placeholder. */
  searchPlaceholder: string;
  /** The clear button's name. */
  clear: string;
  /** Announced after clearing. */
  cleared: string;
  /** The bulk "select everything" row. */
  selectAll: string;
  /** The bulk "clear everything" row. */
  clearAll: string;
  /** The apply button, with the number chosen. */
  done: (count: number) => string;
  /** The cancel button. */
  cancel: string;
  /** The overflow count after visible chips. */
  more: (count: number) => string;
  /** Announced when a limit refuses a choice. */
  limit: (max: number) => string;
  /** Spoken after a disabled option's name when it has no reason. */
  unavailable: string;
  /** The hint on a trigger that can be swiped to the previous or next option. */
  cycleHint: string;
  /** The hint on a trigger that can be held, dragged and released. */
  holdHint: string;
  /** The screen reader action that steps to the next option. */
  nextOption: string;
  /** The screen reader action that steps to the previous option. */
  previousOption: string;
};

export const SELECTION_MESSAGES: SelectionMessages = {
  noMatches: 'No matches',
  results: (count) => `${count} ${count === 1 ? 'result' : 'results'}`,
  search: 'Find an option',
  searchPlaceholder: 'Search',
  clear: 'Clear selection',
  cleared: 'Selection cleared',
  selectAll: 'Select all',
  clearAll: 'Clear',
  done: (count) => (count > 0 ? `Done (${count})` : 'Done'),
  cancel: 'Cancel',
  more: (count) => `+${count} more`,
  limit: (max) => `You can choose up to ${max}`,
  unavailable: 'Unavailable',
  cycleHint: 'Swipe left or right to change',
  holdHint: 'Hold and drag to choose',
  nextOption: 'Next option',
  previousOption: 'Previous option',
};

/** Merges a partial `messages` prop over the English defaults. */
export function resolveSelectionMessages(
  messages: Partial<SelectionMessages> | undefined,
): SelectionMessages {
  return messages ? { ...SELECTION_MESSAGES, ...messages } : SELECTION_MESSAGES;
}

/** The index of the next enabled option from `from` in `step` direction, or -1. Wraps when asked. */
export function nextEnabled(
  options: readonly Pick<SelectionOption, 'disabled'>[],
  from: number,
  step: 1 | -1,
  wrap = false,
): number {
  const count = options.length;
  if (count === 0) return -1;
  let index = from;
  for (let tries = 0; tries < count; tries += 1) {
    index += step;
    if (index < 0 || index >= count) {
      if (!wrap) return -1;
      index = (index + count) % count;
    }
    if (!options[index]?.disabled) return index;
  }
  return -1;
}
