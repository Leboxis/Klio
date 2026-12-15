// swipeui:selection-core@1.1.1
import { useState } from 'react';

/** Which way a value moved: 1 to a later option, -1 to an earlier one, 0 when it first appears. */
export type RollDirection = 1 | -1 | 0;

/** The direction between two option indexes. A missing index (no value) counts as before the first. */
export function rollDirection(previous: number, next: number): RollDirection {
  if (previous === next) return 0;
  if (previous < 0) return 1;
  if (next < 0) return -1;
  return next > previous ? 1 : -1;
}

/**
 * Remembers the last index and reports which way the latest change went, so a rolling label can
 * come up from below for a later option and down from above for an earlier one. The first render
 * reports 0. Computed during render (no effect), so the label that mounts with the change already
 * knows its direction.
 */
export function useDirection(index: number): RollDirection {
  const [state, setState] = useState<{ index: number; direction: RollDirection }>({
    index,
    direction: 0,
  });
  if (state.index !== index) {
    const next = { index, direction: rollDirection(state.index, index) };
    setState(next);
    return next.direction;
  }
  return state.direction;
}
