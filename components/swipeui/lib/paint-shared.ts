// swipeui:selection-core@1.1.1
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { ItemFrame } from '@/components/swipeui/lib/use-selection-highlight';

/** The item under a point in the container's coordinates, or -1. */
export function paintIndexAt(
  frames: readonly (ItemFrame | undefined)[],
  blocked: readonly boolean[],
  x: number,
  y: number,
) {
  'worklet';
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i];
    if (
      frame &&
      x >= frame.x &&
      x < frame.x + frame.width &&
      y >= frame.y &&
      y < frame.y + frame.height
    )
      return blocked[i] ? -1 : i;
  }
  return -1;
}

/** Whether a paint run turns items on or off. The first item decides. */
export type PaintMode = 'select' | 'clear';

export type PaintSelectOptions = {
  /** Whether painting is available. */
  enabled: boolean;
  /** Item frames in the container's coordinates (the shared copy from `useItemFrames`). */
  frames: SharedValue<readonly (ItemFrame | undefined)[]>;
  /** Items the paint skips (disabled), in order. */
  blocked?: readonly boolean[];
  /** How long the finger rests before painting starts, in milliseconds (content timing). A plain vertical pan is the page scroll, so painting starts from a hold. @default 300 */
  delay?: number;
  /** Whether an item is on now; the first item painted decides the mode from it. */
  isSelected: (index: number) => boolean;
  /** Paint an item: turn it on (`select`) or off (`clear`). Called once per item per run. */
  onPaint: (index: number, mode: PaintMode) => void;
  /** A run started on an item. */
  onPaintStart?: (index: number, mode: PaintMode) => void;
  /** The run ended. */
  onPaintEnd?: () => void;
  /** Gesture test identifier. */
  testID?: string;
};

/** The JavaScript side both gesture implementations share: the mode and one call per new item. */
export function usePaintCallbacks({
  isSelected,
  onPaint,
  onPaintStart,
  onPaintEnd,
}: Pick<PaintSelectOptions, 'isSelected' | 'onPaint' | 'onPaintStart' | 'onPaintEnd'>) {
  const [painting, setPainting] = useState(false);
  const latest = useRef({ isSelected, onPaint, onPaintStart, onPaintEnd });
  useEffect(() => {
    latest.current = { isSelected, onPaint, onPaintStart, onPaintEnd };
  }, [isSelected, onPaint, onPaintEnd, onPaintStart]);
  const mode = useRef<PaintMode | null>(null);
  const seen = useRef(new Set<number>());
  const enter = useCallback((index: number) => {
    if (index < 0 || seen.current.has(index)) return;
    seen.current.add(index);
    if (mode.current === null) {
      mode.current = latest.current.isSelected(index) ? 'clear' : 'select';
      setPainting(true);
      latest.current.onPaintStart?.(index, mode.current);
    }
    latest.current.onPaint(index, mode.current);
  }, []);
  const end = useCallback(() => {
    const started = mode.current !== null;
    mode.current = null;
    seen.current = new Set();
    setPainting(false);
    if (started) latest.current.onPaintEnd?.();
  }, []);
  return { painting, enter, end };
}
