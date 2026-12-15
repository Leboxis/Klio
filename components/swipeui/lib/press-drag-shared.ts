// swipeui:selection-core@1.1.1
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ItemFrame } from '@/components/swipeui/lib/use-selection-highlight';

/** An option row's visible frame in window coordinates, with its index in the list. */
export type PressDragFrame = ItemFrame & { index: number };

/** The row under a window point, or -1. Physical coordinates, so it works in right-to-left too. */
export function pressDragIndexAt(frames: readonly PressDragFrame[], x: number, y: number) {
  'worklet';
  for (let i = 0; i < frames.length; i += 1) {
    const row = frames[i];
    if (row && x >= row.x && x < row.x + row.width && y >= row.y && y < row.y + row.height)
      return row.index;
  }
  return -1;
}

export type PressDragReleaseOptions = {
  /** Whether hold, drag and release is available. */
  enabled: boolean;
  /** How long the finger rests before the list opens, in milliseconds (content timing). @default 350 */
  delay?: number;
  /** The hold completed: open the list in the current window, without a modal handoff, while the finger is down. Gets the index under the finger when the hold started, or -1. */
  onOpen: (index: number) => void;
  /** The finger moved onto a row (its index), or off every row (-1). Fires once per change. */
  onHover?: (index: number) => void;
  /** Released over a row: pick it. */
  onPick: (index: number) => void;
  /** Released outside every row, or the touch was cancelled. */
  onCancel?: () => void;
  /** `window` hit-tests frames in window coordinates (a list in an overlay); `local` in the gesture view's own coordinates (a grid under the finger). @default 'window' */
  coordinates?: 'window' | 'local';
  /** Gesture test identifier. */
  testID?: string;
};

/** The JavaScript side both gesture implementations share. */
export function usePressDragCallbacks({
  onOpen,
  onHover,
  onPick,
  onCancel,
}: Pick<PressDragReleaseOptions, 'onOpen' | 'onHover' | 'onPick' | 'onCancel'>) {
  const [holding, setHolding] = useState(false);
  const [hovered, setHovered] = useState(-1);
  // The gesture keeps one set of callbacks for its whole life (a new set mid-hold reconfigures
  // the native recognizer and drops the touch), so they reach the latest props through this.
  const latest = useRef({ onOpen, onHover, onPick, onCancel });
  useEffect(() => {
    latest.current = { onOpen, onHover, onPick, onCancel };
  }, [onCancel, onHover, onOpen, onPick]);
  const consumed = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const begin = useCallback((index: number) => {
    if (!alive.current) return;
    consumed.current = true;
    setHolding(true);
    setHovered(index);
    latest.current.onOpen(index);
  }, []);
  const cross = useCallback((index: number) => {
    if (!alive.current) return;
    setHovered(index);
    latest.current.onHover?.(index);
  }, []);
  const finish = useCallback((index: number, success: boolean) => {
    if (!alive.current) return;
    setHolding(false);
    setHovered(-1);
    if (success && index >= 0) latest.current.onPick(index);
    else latest.current.onCancel?.();
  }, []);
  /** Call from the trigger's press-in: a new touch hasn't been used by a hold yet. */
  const resetPress = useCallback(() => {
    consumed.current = false;
  }, []);
  /** Whether the current touch opened the list by holding, so its press must not toggle it. */
  const wasConsumed = useCallback(() => consumed.current, []);
  return { holding, hovered, begin, cross, finish, resetPress, wasConsumed };
}
