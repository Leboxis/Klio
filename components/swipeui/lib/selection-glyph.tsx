// swipeui:selection-core@1.1.1
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The marks the selection family draws itself: a check, a dash (indeterminate), a dot and a radio. */
export type SelectionGlyphName = 'check' | 'dash' | 'dot' | 'radio';

export const SELECTION_GLYPHS = ['check', 'dash', 'dot', 'radio'] as const;

/** The check and the dash share three points on the 24-unit grid, so one morphs into the other. */
const CHECK = [5.5, 12.5, 10, 17, 18.5, 7.5] as const;
const DASH = [6, 12, 12, 12, 18, 12] as const;
/** Longer than either stroke, so one dash of this length can draw the whole mark on. */
const DASH_LENGTH = 24;

export type SelectionGlyphProps = {
  /** Which mark. Switching between `check` and `dash` morphs one into the other. */
  name: SelectionGlyphName;
  /** Whether the mark shows: the check and dash draw on, the dot springs in. @default true */
  active?: boolean;
  /** Drive the mark yourself (0 hidden, 1 shown), instead of `active`. */
  progress?: SharedValue<number>;
  /** Stroke and fill colour. @default the primary colour */
  color?: string;
  /** The radio's ring colour. @default the input border colour */
  ringColor?: string;
  /** Size in points. @default 20 */
  size?: number;
  /** Stroke width on the 24-unit grid. @default 2.5 */
  strokeWidth?: number;
  /** Local motion override (toggle role). @default the app's feel */
  motion?: MotionOverride;
  /** Test identifier. */
  testID?: string;
};

/**
 * Drawn selection marks on a 24-unit grid, in the field glyphs' stroke style. A check draws itself
 * on and morphs into a dash for an indeterminate state; a dot springs in; a radio is a ring with
 * that dot. All run on the `toggle` role. Under Reduce Motion they appear without drawing or
 * springing (a short fade). Always decorative: the row or control around them carries the name
 * and the checked state.
 */
export function SelectionGlyph({
  name,
  active = true,
  progress: external,
  color,
  ringColor,
  size = 20,
  strokeWidth = 2.5,
  motion: override,
  testID,
}: SelectionGlyphProps) {
  const toggle = useMotion('toggle', override);
  const [primary, input] = useCSSVariable(['--color-primary', '--color-input']);
  const stroke = color ?? String(primary);
  const internal = useSharedValue(active ? 1 : 0);
  const shape = useSharedValue(name === 'dash' ? 1 : 0);
  useEffect(() => {
    // Under Reduce Motion the mark fades instead of drawing: opacity has no travel.
    internal.set(
      toggle.reduced
        ? withTiming(active ? 1 : 0, { ...toggle.fade, reduceMotion: ReduceMotion.Never })
        : withSpring(active ? 1 : 0, toggle.spring),
    );
  }, [active, internal, toggle]);
  useEffect(() => {
    if (name === 'check' || name === 'dash') {
      const target = name === 'dash' ? 1 : 0;
      shape.set(toggle.reduced ? target : withSpring(target, toggle.spring));
    }
  }, [name, shape, toggle]);
  const progress = external ?? internal;
  const reduced = toggle.reduced;
  if (name === 'check' || name === 'dash')
    return (
      <StrokeMark
        progress={progress}
        shape={shape}
        reduced={reduced}
        color={stroke}
        size={size}
        strokeWidth={strokeWidth}
        testID={testID}
      />
    );
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={{ width: size, height: size }}
      testID={testID}
    >
      {name === 'radio' ? (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
          <Circle cx={12} cy={12} r={9.5} stroke={ringColor ?? String(input)} strokeWidth={2} />
        </Svg>
      ) : null}
      <Dot
        progress={progress}
        reduced={reduced}
        color={stroke}
        size={size}
        radius={name === 'radio' ? 5 : 6}
        testID={testID ? `${testID}-dot` : undefined}
      />
    </View>
  );
}

/** The check/dash stroke: drawn on by `progress`, bent from check to dash by `shape`. */
function StrokeMark({
  progress,
  shape,
  reduced,
  color,
  size,
  strokeWidth,
  testID,
}: {
  progress: SharedValue<number>;
  shape: SharedValue<number>;
  reduced: boolean;
  color: string;
  size: number;
  strokeWidth: number;
  testID?: string;
}) {
  const props = useAnimatedProps(() => {
    const t = Math.min(1, Math.max(0, shape.get()));
    const p = Math.min(1, Math.max(0, progress.get()));
    const point = (i: number) => (CHECK[i] ?? 0) + ((DASH[i] ?? 0) - (CHECK[i] ?? 0)) * t;
    const [x0, y0, x1, y1, x2, y2] = [0, 1, 2, 3, 4, 5].map(point) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const length = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1);
    // Under Reduce Motion the stroke is always whole and the wrapper fades instead.
    const drawn = reduced ? 1 : p;
    return {
      d: `M${x0} ${y0}L${x1} ${y1}L${x2} ${y2}`,
      strokeDashoffset: DASH_LENGTH - drawn * length,
      // A zero-length dash would still paint its round cap as a dot.
      strokeOpacity: drawn > 0.02 ? 1 : 0,
    };
  });
  const fade = useAnimatedStyle(() => ({
    opacity: reduced ? Math.min(1, Math.max(0, progress.get())) : 1,
  }));
  return (
    <Animated.View pointerEvents="none" accessible={false} style={fade} testID={testID}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
        <AnimatedPath
          animatedProps={props}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={DASH_LENGTH}
          strokeLinecap="round"
          strokeLinejoin="round"
          testID={testID ? `${testID}-stroke` : undefined}
        />
      </Svg>
    </Animated.View>
  );
}

/** The dot: springs in from nothing (the old one shrinks out); fades under Reduce Motion. */
function Dot({
  progress,
  reduced,
  color,
  size,
  radius,
  testID,
}: {
  progress: SharedValue<number>;
  reduced: boolean;
  color: string;
  size: number;
  radius: number;
  testID?: string;
}) {
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, progress.get());
    return {
      opacity: Math.min(1, p),
      transform: [{ scale: reduced ? 1 : p }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', top: 0, left: 0, width: size, height: size }, style]}
      testID={testID}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
        <Circle cx={12} cy={12} r={radius} fill={color} />
      </Svg>
    </Animated.View>
  );
}
