// swipeui:segmented-control@2.3.0
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { I18nManager } from 'react-native';
import type { ScrollView, View } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSharedValue } from 'react-native-reanimated';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import {
  keyOf,
  nextEnabled,
  useItemFrames,
  usePressDragRelease,
  useRovingKeys,
  useSelectionHaptics,
  useSelectionHighlight,
  useTypeahead,
} from '@/components/swipeui/lib/selection-core';
import { useSegmentDrag } from '@/components/swipeui/ui/use-segment-drag';
import type { SegmentedControlProps } from '@/components/swipeui/ui/segmented-control';
/** Shared state, measured geometry, intent and keyboard/held navigation for segments. */
export function useSegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
  const {
    options,
    value,
    defaultValue,
    onValueChange,
    disabled = false,
    haptics,
    motion,
    sizing = 'equal',
    grabAnywhere = true,
    stretch = true,
    typeahead = true,
    swipeToCycle = false,
    onIntent,
  } = props;
  const [selected, setSelected] = useControllableState<T | undefined>({
    value,
    defaultValue: defaultValue ?? options.find((o) => !o.disabled)?.value,
    onChange: (v) => {
      if (v !== undefined) onValueChange?.(v);
    },
  });
  const [width, setWidth] = useState(0),
    [natural, setNatural] = useState<Record<number, number>>({});
  const index = options.findIndex((o) => o.value === selected),
    feedback = useSelectionHaptics(haptics);
  const pending = useRef(false),
    intent = useRef<T | null>(null),
    refs = useRef(new Map<number, ComponentRef<typeof View>>());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const blocked = useSharedValue(false);
  const widths = useMemo(() => {
    const intrinsic = options.map((_, i) => Math.max(88, natural[i] ?? 88));
    return sizing === 'fit'
      ? intrinsic
      : intrinsic.map(() => Math.max((width - 4) / Math.max(1, options.length), ...intrinsic));
  }, [natural, options, sizing, width]);
  const total = widths.reduce((a, b) => a + b, 0);
  const { frames: measured, onItemLayout } = useItemFrames(options.length);
  const frames = useMemo(() => {
    return widths.map((w, i) => {
      const x = widths.slice(0, i).reduce((a, b) => a + b, 0);
      const frame = measured[i] ?? {
        x: I18nManager.isRTL ? total - x - w : x,
        y: 0,
        width: w,
        height: 44,
      };
      return frame;
    });
  }, [measured, total, widths]);
  const highlight = useSelectionHighlight({ frames, index, motion });
  const sendIntent = useCallback(
    (i: number) => {
      const option = options[i];
      if (!option || disabled || option.disabled) return;
      intent.current = option.value;
      onIntent?.(option.value);
    },
    [disabled, options, onIntent],
  );
  const pick = useCallback(
    (i: number, held = false) => {
      const option = options[i];
      if (!option || disabled || option.disabled) return;
      if (intent.current !== option.value) onIntent?.(option.value);
      intent.current = null;
      if (option.value === selected) return;
      pending.current = !held;
      if (held) feedback.detent.selection();
      setSelected(option.value);
    },
    [disabled, feedback, options, onIntent, selected, setSelected],
  );
  const settled = useCallback(() => {
    if (pending.current) feedback.select.selection();
    pending.current = false;
  }, [feedback]);
  const legacy = useSegmentDrag(
    Math.max(0, index),
    widths[0] ?? 0,
    options.length,
    (i) => pick(i),
    settled,
    disabled || sizing === 'fit',
    motion,
    props.testID,
    blocked,
  );
  const setDragging = highlight.setDragging;
  const endHold = useCallback(() => {
    blocked.set(false);
    setDragging(false);
  }, [blocked, setDragging]);
  const hold = usePressDragRelease({
    enabled: grabAnywhere && !disabled,
    coordinates: 'local',
    delay: props.holdDelay ?? 350,
    onOpen: (i) => {
      blocked.set(true);
      highlight.setDragging(stretch);
      pick(i, true);
    },
    onHover: (i) => pick(i, true),
    onPick: (i) => {
      pick(i, true);
      endHold();
    },
    onCancel: endHold,
    testID: props.testID,
  });
  const setHoldFrames = hold.setFrames;
  useEffect(() => {
    setHoldFrames(frames.map((frame, i) => ({ ...frame, index: i })));
  }, [frames, setHoldFrames]);
  const focus = useCallback(
    (i: number) => {
      pick(i);
      refs.current.get(i)?.focus();
    },
    [pick],
  );
  const keys = useRovingKeys({
    count: options.length,
    active: index,
    onActiveChange: focus,
    onSelect: (i) => pick(i),
    orientation: 'horizontal',
    isDisabled: (i) => disabled || Boolean(options[i]?.disabled),
  });
  const letters = useTypeahead({
    labels: options.map((o) => o.label),
    active: index,
    onMatch: focus,
    isDisabled: (i) => disabled || Boolean(options[i]?.disabled),
    enabled: typeahead,
  });
  const frame = frames[index];
  useEffect(() => {
    if (frame && width > 0)
      scroll.current?.scrollTo({
        x: Math.max(0, frame.x + frame.width / 2 - width / 2),
        animated: false,
      });
  }, [frame, width]);
  const cycle = useCallback(
    (direction: 1 | -1) => {
      const next = nextEnabled(options, index, direction);
      if (next >= 0) pick(next);
    },
    [index, options, pick],
  );
  const latestCycle = useRef(cycle);
  useEffect(() => {
    latestCycle.current = cycle;
  }, [cycle]);
  const step = useCallback((direction: 1 | -1) => latestCycle.current(direction), []);
  const rtl = I18nManager.isRTL;
  /* eslint-disable react-hooks/refs -- step runs on RN after release, never during recognizer registration. */
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(swipeToCycle && !disabled)
        .activeOffsetX([-24, 24])
        .failOffsetY([-12, 12])
        .onEnd((event, success) => {
          if (success && Math.abs(event.translationX) >= 24)
            scheduleOnRN(step, ((event.translationX < 0 ? 1 : -1) * (rtl ? -1 : 1)) as 1 | -1);
        }),
    [disabled, rtl, step, swipeToCycle],
  );
  /* eslint-enable react-hooks/refs */
  const gesture = useMemo(
    () =>
      swipeToCycle
        ? Gesture.Race(hold.gesture, swipe)
        : Gesture.Simultaneous(legacy.gesture, hold.gesture),
    [hold.gesture, legacy.gesture, swipe, swipeToCycle],
  );
  return {
    selected,
    index,
    width,
    setWidth,
    widths,
    total,
    frames,
    onItemLayout,
    highlight,
    legacy,
    hold,
    gesture,
    swipe,
    cycle,
    refs,
    scroll,
    keys,
    sendIntent,
    pick,
    onKeyDown: (event: Parameters<typeof keys.onKeyDown>[0]) => {
      if (keys.handleKey(keyOf(event))) event.preventDefault?.();
      else letters.onKeyDown(event);
    },
    measure: (i: number, w: number) =>
      setNatural((old) => (Math.abs((old[i] ?? 0) - w) < 0.1 ? old : { ...old, [i]: w })),
  };
}
