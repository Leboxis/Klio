// swipeui:selection-core@1.1.1
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

/**
 * An item's frame inside its container, in points, as `onLayout` reports it. Frames are physical
 * (x from the left edge), so the highlight that reads them lives in a left-to-right overlay.
 */
export type ItemFrame = { x: number; y: number; width: number; height: number };

const sameFrame = (a: ItemFrame | undefined, b: ItemFrame | undefined) =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

/**
 * Measured frames for a row of items. `onItemLayout(i)` goes on each item's plain inner view
 * (never one with a `layout` transition: iOS doesn't report its new frame). JavaScript reads the
 * React copy (`frames`); worklets read the shared copy (`framesSV`). Never write the shared copy
 * and read it back on JavaScript in the same tick: on a device the write lands later.
 */
export function useItemFrames(count?: number) {
  const [all, setFrames] = useState<readonly (ItemFrame | undefined)[]>([]);
  const frames = useMemo(() => (count === undefined ? all : all.slice(0, count)), [all, count]);
  const framesSV = useSharedValue<readonly (ItemFrame | undefined)[]>(frames);
  useEffect(() => {
    framesSV.set(frames);
  }, [frames, framesSV]);
  const setFrame = useCallback((index: number, frame: ItemFrame) => {
    setFrames((current) => {
      if (sameFrame(current[index], frame)) return current;
      const next = [...current];
      next[index] = frame;
      return next;
    });
  }, []);
  const onItemLayout = useCallback(
    (index: number) => (event: LayoutChangeEvent) => {
      const { x, y, width, height } = event.nativeEvent.layout;
      setFrame(index, { x, y, width, height });
    },
    [setFrame],
  );
  return { frames, framesSV, onItemLayout, setFrame };
}

/** `glide` moves one highlight between items; `none` draws nothing. */
export type SelectionHighlightMode = 'glide' | 'none';

/** The animated values a highlight view reads. */
export type SelectionHighlightValues = {
  x: SharedValue<number>;
  y: SharedValue<number>;
  width: SharedValue<number>;
  height: SharedValue<number>;
  opacity: SharedValue<number>;
  grow: SharedValue<number>;
  stretch: SharedValue<number>;
};

export type SelectionHighlightOptions = {
  /** Item frames, in order. */
  frames: readonly (ItemFrame | undefined)[];
  /** The highlighted item, or -1 for none. */
  index: number;
  /** `glide` or `none`. @default 'glide' */
  mode?: SelectionHighlightMode;
  /** Local motion override. @default the app's feel */
  motion?: MotionOverride;
};

/** The scale a highlight grows from when it first appears, so it lands in place. */
const APPEAR_SCALE = 0.96;

/**
 * One highlight that glides between measured items on the `select` spring when the highlighted
 * item changes, and snaps without animating when only the layout changed (a rotation, a Dynamic
 * Type change, a resize, new results). It appears in place, growing slightly, rather than sliding
 * in from a corner. `setDragging` stretches it on the `drag` spring while a finger moves it. Reduce
 * Motion makes it jump and drops the stretch; the fade stays.
 */
export function useSelectionHighlight({
  frames,
  index,
  mode = 'glide',
  motion: override,
}: SelectionHighlightOptions) {
  const select = useMotion('select', override);
  const drag = useMotion('drag', override);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const opacity = useSharedValue(0);
  const grow = useSharedValue(1);
  const stretch = useSharedValue(0);
  const last = useRef<{ index: number; shown: boolean }>({ index: -1, shown: false });
  const frame = index >= 0 ? frames[index] : undefined;
  const fx = frame?.x;
  const fy = frame?.y;
  const fw = frame?.width;
  const fh = frame?.height;
  useEffect(() => {
    const previous = last.current;
    if (
      mode === 'none' ||
      fx === undefined ||
      fy === undefined ||
      fw === undefined ||
      fh === undefined
    ) {
      if (previous.shown) opacity.set(withTiming(0, select.exit));
      last.current = { index, shown: false };
      return;
    }
    // A new item glides; the same item whose frame moved is a layout change, so it snaps.
    const glide = previous.shown && previous.index !== index && !select.reduced;
    if (glide) {
      x.set(withSpring(fx, select.spring));
      y.set(withSpring(fy, select.spring));
      width.set(withSpring(fw, select.spring));
      height.set(withSpring(fh, select.spring));
    } else {
      for (const value of [x, y, width, height]) cancelAnimation(value);
      x.set(fx);
      y.set(fy);
      width.set(fw);
      height.set(fh);
    }
    if (!previous.shown) {
      grow.set(select.reduced ? 1 : APPEAR_SCALE);
      grow.set(withSpring(1, select.spring));
      opacity.set(withTiming(1, select.fade));
    }
    last.current = { index, shown: true };
  }, [fx, fy, fw, fh, grow, height, index, mode, opacity, select, width, x, y]);
  const setDragging = useCallback(
    (dragging: boolean) => {
      if (drag.reduced) stretch.set(0);
      else stretch.set(withSpring(dragging ? 1 : 0, drag.spring));
    },
    [drag, stretch],
  );
  const values: SelectionHighlightValues = useMemo(
    () => ({ x, y, width, height, opacity, grow, stretch }),
    [grow, height, opacity, stretch, width, x, y],
  );
  return { values, setDragging };
}

/** How far a dragged highlight stretches along its axis. */
const STRETCH = 0.04;

/**
 * The highlight's animated style. Call it from the highlight view itself (a leaf), so only that
 * view re-renders on the web while it moves. `axis` is the direction it stretches while dragged.
 */
export function useSelectionHighlightStyle(
  { x, y, width, height, opacity, grow, stretch }: SelectionHighlightValues,
  axis: 'x' | 'y' = 'y',
) {
  return useAnimatedStyle(() => {
    const s = 1 + STRETCH * stretch.get();
    return {
      opacity: opacity.get(),
      width: width.get(),
      height: height.get(),
      transform: [
        { translateX: x.get() },
        { translateY: y.get() },
        { scaleX: (axis === 'x' ? s : 1) * grow.get() },
        { scaleY: (axis === 'y' ? s : 1) * grow.get() },
      ],
    };
  });
}
