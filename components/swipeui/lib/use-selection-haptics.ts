// swipeui:selection-core@1.1.1
import { useMemo } from 'react';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import type { HapticsApi } from '@/components/swipeui/hooks/use-haptics';
import { resolveSelectionHaptics } from '@/components/swipeui/lib/selection-types';
import type { SelectionHaptics } from '@/components/swipeui/lib/selection-types';

/** One haptics channel per part, each with its own off switch. */
export type SelectionHapticsApi = {
  /** Choosing an option, or crossing a row while dragging. */
  select: HapticsApi;
  /** A check, switch or toggle changing. */
  toggle: HapticsApi;
  /** A step, mark or detent. */
  detent: HapticsApi;
  /** A refused choice or a drag stopping at an end. */
  limit: HapticsApi;
  /** Clearing the value. */
  clear: HapticsApi;
};

/**
 * Per-part haptics from a `haptics` prop that is a switch or a settings object. Each part is its own
 * `useHaptics`, so turning one off never silences another, and the preset's haptics setting still
 * applies to all of them.
 */
export function useSelectionHaptics(
  haptics: boolean | SelectionHaptics | undefined,
): SelectionHapticsApi {
  const enabled = resolveSelectionHaptics(haptics);
  const select = useHaptics(enabled.select);
  const toggle = useHaptics(enabled.toggle);
  const detent = useHaptics(enabled.detent);
  const limit = useHaptics(enabled.limit);
  const clear = useHaptics(enabled.clear);
  return useMemo(
    () => ({ select, toggle, detent, limit, clear }),
    [select, toggle, detent, limit, clear],
  );
}
