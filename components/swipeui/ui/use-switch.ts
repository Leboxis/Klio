// swipeui:switch@2.1.0
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, I18nManager } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useAsyncAction } from '@/components/swipeui/hooks/use-async-action';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { useSelectionHaptics } from '@/components/swipeui/lib/selection-core';
import { useMotion } from '@/components/swipeui/lib/motion';
import { useMotionValue } from '@/components/swipeui/lib/use-motion-value';
import type { SwitchProps } from '@/components/swipeui/ui/switch';

/** Switch value, optimistic persistence, thumb movement and tap-versus-drag ownership. */
export function useSwitch(props: SwitchProps, travel: number) {
  const {
    checked: checkedProp,
    value,
    defaultChecked,
    defaultValue = false,
    onValueChange,
    onCheckedChange,
    disabled = false,
    haptics,
    motion,
    draggable = true,
    stretch = true,
    minPending = 450,
    messages,
    testID,
  } = props;
  const [committed, setCommitted] = useControllableState({
    value: checkedProp ?? value,
    defaultValue: defaultChecked ?? defaultValue,
    onChange: onValueChange,
  });
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [revision, setRevision] = useState(0);
  const checked = optimistic ?? committed;
  const feedback = useSelectionHaptics(haptics);
  const errorFeedback = useHaptics(
    haptics !== false && (typeof haptics !== 'object' || haptics.error !== false),
  );
  const pendingFeedback = useRef(false);
  const fail = useCallback(() => {
    pendingFeedback.current = false;
    setOptimistic(null);
    setRevision((n) => n + 1);
    errorFeedback.notification('error');
    AccessibilityInfo.announceForAccessibility(messages?.error ?? 'Could not update setting');
  }, [errorFeedback, messages?.error]);
  const action = useAsyncAction(
    async (pending: Promise<void>, next: boolean) => {
      await pending;
      return next;
    },
    {
      minPending,
      onSuccess: (next) => {
        setCommitted(next);
        setOptimistic(null);
      },
      onError: fail,
    },
  );
  const busy = action.status === 'pending';
  const toggle = useMotion('toggle', motion);
  const dragMotion = useMotion('drag', motion);
  const onSettled = useCallback(() => {
    if (pendingFeedback.current) feedback.toggle.selection();
    pendingFeedback.current = false;
  }, [feedback]);
  const offset = useMotionValue(checked ? travel : 0, 'toggle', motion, onSettled);
  const previousChecked = useRef(checked);
  const pressed = useSharedValue(0);
  const start = useSharedValue(0);
  const active = useSharedValue(false);
  const consumed = useRef(false);
  useEffect(() => {
    const changed = previousChecked.current !== checked;
    previousChecked.current = checked;
    if (!changed && revision > 0 && (checkedProp !== undefined || value !== undefined)) {
      offset.set(withSpring(checked ? travel : 0, toggle.spring));
    }
  }, [checked, checkedProp, offset, revision, toggle, travel, value]);
  const request = useCallback(
    (next: boolean) => {
      if (disabled || busy || next === checked) {
        setRevision((n) => n + 1);
        return;
      }
      try {
        const result = onCheckedChange?.(next);
        pendingFeedback.current = true;
        if (result && typeof result.then === 'function') {
          setOptimistic(next);
          void action.run(result, next);
        } else setCommitted(next);
      } catch {
        fail();
      }
      setRevision((n) => n + 1);
    },
    [action, busy, checked, disabled, fail, onCheckedChange, setCommitted],
  );
  const latestRequest = useRef(request);
  useEffect(() => {
    latestRequest.current = request;
  }, [request]);
  const dispatchRequest = useCallback((next: boolean) => latestRequest.current(next), []);
  const resetPress = useCallback(() => {
    consumed.current = false;
    pressed.set(stretch && !toggle.reduced ? 1 : 0);
  }, [pressed, stretch, toggle.reduced]);
  const release = useCallback(() => pressed.set(withSpring(0, toggle.spring)), [pressed, toggle]);
  const tap = useCallback(() => {
    if (!consumed.current) request(!checked);
  }, [checked, request]);
  const activate = useCallback(() => {
    consumed.current = false;
    request(!checked);
  }, [checked, request]);
  const markDrag = useCallback(() => {
    consumed.current = true;
  }, []);
  const rtl = I18nManager.isRTL;
  /* eslint-disable react-hooks/refs -- callbacks only read the touch gate when invoked after a gesture, never while registering the recognizers. */
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(draggable && !disabled && !busy)
        .activeOffsetX([-6, 6])
        .failOffsetY([-12, 12])
        .withTestId(testID ? `${testID}-drag` : 'switch-drag')
        .onStart(() => {
          active.set(true);
          start.set(offset.get());
          scheduleOnRN(markDrag);
        })
        .onUpdate((event) => {
          offset.set(
            Math.max(
              0,
              Math.min(travel, start.get() + (rtl ? -event.translationX : event.translationX)),
            ),
          );
        })
        .onEnd((event, success) => {
          if (!success) return;
          const end = Math.max(
            0,
            Math.min(travel, start.get() + (rtl ? -event.translationX : event.translationX)),
          );
          const next = end >= travel / 2;
          offset.set(withSpring(next ? travel : 0, dragMotion.spring));
          scheduleOnRN(dispatchRequest, next);
        })
        .onFinalize((_event, success) => {
          if (!active.get()) return;
          active.set(false);
          pressed.set(withSpring(0, toggle.spring));
          if (!success) offset.set(withSpring(checked ? travel : 0, toggle.spring));
        }),
    [
      active,
      busy,
      checked,
      disabled,
      dragMotion,
      draggable,
      markDrag,
      offset,
      pressed,
      dispatchRequest,
      rtl,
      start,
      testID,
      toggle,
      travel,
    ],
  );
  /* eslint-enable react-hooks/refs */
  return {
    checked,
    busy,
    offset,
    pressed,
    gesture,
    tap,
    activate,
    resetPress,
    release,
    reduced: toggle.reduced,
  };
}
