// swipeui:selection-core@1.1.1
import { useCallback, useEffect, useRef } from 'react';
import { I18nManager } from 'react-native';
import { foldText } from '@/components/swipeui/lib/match-options';

/** A key event from React Native (`nativeEvent.key`) or the web (`key`). */
export type SelectionKeyEvent = {
  key?: string;
  nativeEvent?: { key?: string };
  preventDefault?: () => void;
  stopPropagation?: () => void;
};

/** The pressed key's name, from either event shape. */
export function keyOf(event: SelectionKeyEvent) {
  return event.nativeEvent?.key ?? event.key ?? '';
}

/** Which arrows move the active item. */
export type RovingOrientation = 'vertical' | 'horizontal' | 'both';

export type RovingKeysOptions = {
  /** How many items. */
  count: number;
  /** The active (focused) item, or -1. */
  active: number;
  /** Moves the active item. */
  onActiveChange: (index: number) => void;
  /** Chooses the active item (Enter or Space). */
  onSelect?: (index: number) => void;
  /** Escape. */
  onEscape?: () => void;
  /** Which arrows move. @default 'vertical' */
  orientation?: RovingOrientation;
  /** Arrows wrap from the last item to the first. @default true */
  wrap?: boolean;
  /** Items the keys skip. */
  isDisabled?: (index: number) => boolean;
  /** Reverse left and right. @default I18nManager.isRTL */
  rtl?: boolean;
  /** How far PageUp and PageDown jump. @default 5 */
  pageSize?: number;
};

/** The next enabled index from `from`, moving by `step` and wrapping when asked; -1 when none. */
function step(
  count: number,
  from: number,
  by: number,
  wrap: boolean,
  isDisabled: (index: number) => boolean,
) {
  if (count === 0) return -1;
  const direction = by > 0 ? 1 : -1;
  let index = from < 0 ? (direction > 0 ? -1 : count) : from;
  let remaining = Math.abs(by);
  let last = -1;
  for (let tries = 0; tries < count * 2 && remaining > 0; tries += 1) {
    index += direction;
    if (index < 0 || index >= count) {
      if (!wrap || Math.abs(by) > 1) break;
      index = (index + count) % count;
    }
    if (!isDisabled(index)) {
      last = index;
      remaining -= 1;
    }
  }
  return last;
}

/** The first (or last) enabled index; -1 when every item is disabled. */
function edge(count: number, last: boolean, isDisabled: (index: number) => boolean) {
  for (let i = 0; i < count; i += 1) {
    const index = last ? count - 1 - i : i;
    if (!isDisabled(index)) return index;
  }
  return -1;
}

const NEVER = () => false;

/**
 * Keyboard movement for one focus stop over a group (roving tabindex). Arrows move the active item
 * and skip disabled ones, wrapping by default; Home and End jump to the ends; PageUp and PageDown
 * move five; Enter and Space choose; Escape escapes. Left and right swap in right-to-left layouts.
 * Returns the key handler and the tab index for each item (0 for the active one, -1 for the rest).
 */
export function useRovingKeys({
  count,
  active,
  onActiveChange,
  onSelect,
  onEscape,
  orientation = 'vertical',
  wrap = true,
  isDisabled = NEVER,
  rtl = I18nManager.isRTL,
  pageSize = 5,
}: RovingKeysOptions) {
  const handleKey = useCallback(
    (key: string): boolean => {
      const next = (by: number) => step(count, active, by, wrap, isDisabled);
      const horizontal = orientation !== 'vertical';
      const vertical = orientation !== 'horizontal';
      let target: number;
      if (key === 'ArrowDown' && vertical) target = next(1);
      else if (key === 'ArrowUp' && vertical) target = next(-1);
      else if (key === 'ArrowRight' && horizontal) target = next(rtl ? -1 : 1);
      else if (key === 'ArrowLeft' && horizontal) target = next(rtl ? 1 : -1);
      else if (key === 'Home') target = edge(count, false, isDisabled);
      else if (key === 'End') target = edge(count, true, isDisabled);
      else if (key === 'PageDown') target = next(pageSize);
      else if (key === 'PageUp') target = next(-pageSize);
      else if ((key === 'Enter' || key === ' ') && onSelect) {
        if (active >= 0 && !isDisabled(active)) onSelect(active);
        return true;
      } else if (key === 'Escape' && onEscape) {
        onEscape();
        return true;
      } else return false;
      if (target >= 0 && target !== active) onActiveChange(target);
      return true;
    },
    [
      active,
      count,
      isDisabled,
      onActiveChange,
      onEscape,
      onSelect,
      orientation,
      pageSize,
      rtl,
      wrap,
    ],
  );
  const onKeyDown = useCallback(
    (event: SelectionKeyEvent) => {
      if (handleKey(keyOf(event))) {
        event.preventDefault?.();
        event.stopPropagation?.();
      }
    },
    [handleKey],
  );
  const tabIndex = useCallback(
    (index: number): 0 | -1 => {
      const focusable = active >= 0 ? active : edge(count, false, isDisabled);
      return index === focusable ? 0 : -1;
    },
    [active, count, isDisabled],
  );
  return { handleKey, onKeyDown, tabIndex };
}

export type TypeaheadOptions = {
  /** Item labels, in order. */
  labels: readonly string[];
  /** The active item, so a repeated letter moves to the next match. */
  active: number;
  /** Moves to a matched item. */
  onMatch: (index: number) => void;
  /** Items the search skips. */
  isDisabled?: (index: number) => boolean;
  /** How long typed letters stay in the buffer, in milliseconds (content timing). @default 500 */
  timeout?: number;
  /** Off switch. @default true */
  enabled?: boolean;
};

/**
 * Type-ahead: typing letters jumps to the next item whose label starts with them, ignoring case and
 * accents. Repeating one letter cycles through the items starting with it. The buffer clears after
 * `timeout`. Returns a key handler that reports whether it used the key.
 */
export function useTypeahead({
  labels,
  active,
  onMatch,
  isDisabled = NEVER,
  timeout = 500,
  enabled = true,
}: TypeaheadOptions) {
  const buffer = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const handleKey = useCallback(
    (key: string): boolean => {
      if (!enabled || key.length !== 1 || key === ' ' || labels.length === 0) return false;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        buffer.current = '';
      }, timeout);
      const typed = foldText(buffer.current + key);
      buffer.current += key;
      // One letter typed again and again cycles through the items starting with it.
      const repeated = typed.length > 1 && [...typed].every((char) => char === typed[0]);
      const needle = repeated ? typed.slice(0, 1) : typed;
      const startAt = repeated || typed.length === 1 ? active + 1 : Math.max(0, active);
      for (let i = 0; i < labels.length; i += 1) {
        const index = (startAt + i) % labels.length;
        if (!isDisabled(index) && foldText(labels[index] ?? '').startsWith(needle)) {
          if (index !== active) onMatch(index);
          return true;
        }
      }
      return true;
    },
    [active, enabled, isDisabled, labels, onMatch, timeout],
  );
  const onKeyDown = useCallback(
    (event: SelectionKeyEvent) => {
      if (handleKey(keyOf(event))) event.preventDefault?.();
    },
    [handleKey],
  );
  return { handleKey, onKeyDown };
}
