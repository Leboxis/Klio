// swipeui:icon-morph@2.0.2
import { useEffect, useRef } from 'react';
import {
  cancelAnimation,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useAnimatedReaction,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { iconMorphGeometry, iconMorphPath, iconMorphState } from '@/components/swipeui/ui/icon-morph-geometry';
import type { IconMorphDefinition } from '@/components/swipeui/ui/icon-morph-geometry';

export type IconMorphEffect = 'burst' | 'ring' | 'draw' | undefined;

/** UI-thread geometry, fill and one-shots. JavaScript never reads a shared value it just wrote. */
export function useIconMorph({
  definition,
  state,
  progress,
  effect,
  effects,
  motion,
}: {
  definition: IconMorphDefinition;
  state: boolean | number;
  progress?: SharedValue<number>;
  effect: IconMorphEffect;
  effects: boolean;
  motion?: MotionOverride;
}) {
  const morph = useMotion('morph', motion);
  const toggle = useMotion('toggle', motion);
  // The reaction below takes plain values only: the motion object's CSS easing can't be copied
  // to the UI thread.
  const { reduced, fade } = morph;
  const count = definition.frames.length;
  const target = iconMorphState(state, count);
  const position = useSharedValue(target);
  const fill = useSharedValue(target / (count - 1));
  const shot = useSharedValue(1);
  const blend = useSharedValue(1);
  const previousFrame = useSharedValue(target);
  const last = useRef({ target, definition });
  useEffect(() => {
    const changed = last.current.target !== target && last.current.definition === definition;
    last.current = { target, definition };
    position.set(morph.reduced ? target : withSpring(target, morph.spring));
    fill.set(
      morph.reduced ? target / (count - 1) : withTiming(target / (count - 1), toggle.timing),
    );
    cancelAnimation(shot);
    if (
      changed &&
      effects &&
      !morph.reduced &&
      !progress &&
      effect &&
      (effect === 'ring' ? target === 0 : target === count - 1)
    ) {
      shot.set(0);
      shot.set(withTiming(1, morph.timing));
    } else shot.set(1);
  }, [count, definition, effect, effects, fill, morph, position, progress, shot, target, toggle]);

  // Quantize external scrubbing too under Reduce Motion. Only opacity changes between endpoints.
  // The explicit Never applies to the short fade only; geometry/effects still respect reduction.
  useAnimatedReaction(
    () =>
      Math.round(iconMorphState(progress ? progress.get() * (count - 1) : position.get(), count)),
    (next, previous) => {
      if (!reduced || previous === null || next === previous) return;
      previousFrame.set(previous);
      blend.set(0);
      blend.set(withTiming(1, { ...fade, reduceMotion: ReduceMotion.Never }));
    },
  );
  useEffect(
    () => () => {
      cancelAnimation(position);
      cancelAnimation(fill);
      cancelAnimation(shot);
      cancelAnimation(blend);
    },
    [blend, fill, position, shot],
  );

  const path = useAnimatedProps(() => {
    const value = iconMorphState(progress ? progress.get() * (count - 1) : position.get(), count);
    const frame = reduced ? Math.round(value) : value;
    const time = shot.get();
    const geometry = iconMorphGeometry(definition, frame);
    const length = Math.max(1, geometry.length);
    return {
      d: geometry.d,
      opacity: reduced ? blend.get() : 1,
      strokeDasharray: [length, length],
      strokeDashoffset: effects && !reduced && effect === 'draw' ? (1 - time) * length : 0,
    };
  });
  const ringStyle = useAnimatedStyle(() => {
    const time = shot.get();
    const angle =
      effect === 'ring' && effects && !reduced ? Math.sin(time * Math.PI * 6) * (1 - time) * 16 : 0;
    return { transform: [{ rotate: `${angle}deg` }] };
  });
  const outgoing = useAnimatedProps(() => ({
    d: iconMorphPath(definition, previousFrame.get()),
    opacity: reduced ? 1 - blend.get() : 0,
    fillOpacity: definition.fill ? previousFrame.get() / (count - 1) : 0,
  }));
  const filled = useAnimatedProps(() => {
    const value = progress
      ? iconMorphState(progress.get() * (count - 1), count) / (count - 1)
      : fill.get();
    return {
      d: iconMorphPath(
        definition,
        reduced
          ? Math.round(value * (count - 1))
          : iconMorphState(progress ? progress.get() * (count - 1) : position.get(), count),
      ),
      opacity: definition.fill ? (reduced ? Math.round(value) * blend.get() : value) : 0,
    };
  });
  const burst = useAnimatedProps(() => {
    const time = shot.get();
    let d = '';
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      const radius = 7 + 6 * time;
      const length = 3 * Math.sin(Math.PI * time);
      d += `M${12 + radius * Math.cos(angle)},${12 + radius * Math.sin(angle)}l${length * Math.cos(angle)},${length * Math.sin(angle)}`;
    }
    return {
      d,
      opacity:
        effects && !reduced && effect === 'burst' && time > 0 && time < 1
          ? Math.sin(Math.PI * time)
          : 0,
    };
  });
  return { path, outgoing, filled, burst, ringStyle, reduced: reduced };
}
