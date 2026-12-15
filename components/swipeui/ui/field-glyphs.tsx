// swipeui:field@2.5.0
import { useEffect } from 'react';
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The affordances fields draw themselves. They are part of the field, not an icon set. */
export type FieldGlyphName = 'clear' | 'check' | 'alert' | 'chevron' | 'undo';

export const FIELD_GLYPHS = ['clear', 'check', 'alert', 'chevron', 'undo'] as const;

/** Length of the check stroke on the 24-unit grid, for the draw-on dash. */
const CHECK_LENGTH = 20;
const CHECK_PATH = 'M5.5 12.5L10 17L18.5 7.5';

export type FieldGlyphProps = {
  /** Which glyph. */
  name: FieldGlyphName;
  /** Stroke colour. @default the muted foreground colour */
  color?: string;
  /** Size in points. @default 18 */
  size?: number;
  /** The check draws its stroke on when it appears (morph role). @default true */
  draw?: boolean;
  /** Local motion override for the draw-on. */
  motion?: MotionOverride;
  /** Test identifier. */
  testID?: string;
};

/**
 * Small stroke glyphs drawn for SwipeUI on a 24-unit grid: a filled clear circle, a check that
 * draws on, an alert, a chevron and an undo arrow. Always decorative; the control around them
 * carries the name.
 */
export function FieldGlyph({ name, color, size = 18, draw = true, motion, testID }: FieldGlyphProps) {
  const [muted, background] = useCSSVariable(['--color-muted-foreground', '--color-background']);
  const stroke = color ?? String(muted);
  const svg = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    accessible: false,
  } as const;
  if (name === 'check')
    return <CheckGlyph color={stroke} size={size} draw={draw} motion={motion} testID={testID} />;
  return (
    <Svg {...svg} testID={testID}>
      {name === 'clear' ? (
        <>
          <Circle cx={12} cy={12} r={9} fill={stroke} fillOpacity={0.55} />
          <Path
            d="M9.25 9.25L14.75 14.75M14.75 9.25L9.25 14.75"
            stroke={String(background)}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </>
      ) : null}
      {name === 'alert' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} stroke={stroke} strokeWidth={2} />
          <Path d="M12 7.75V12.75" stroke={stroke} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={12} cy={16.25} r={1.15} fill={stroke} />
        </>
      ) : null}
      {name === 'chevron' ? (
        <Path
          d="M6.5 9.5L12 15L17.5 9.5"
          stroke={stroke}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {name === 'undo' ? (
        <>
          <Path
            d="M9 14L4.5 9.5L9 5"
            stroke={stroke}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M4.5 9.5H14.5C17 9.5 19 11.5 19 14C19 16.5 17 18.5 14.5 18.5H11"
            stroke={stroke}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </>
      ) : null}
    </Svg>
  );
}

/** The check, drawn on along its stroke; under Reduce Motion it fades in instead. */
function CheckGlyph({
  color,
  size,
  draw,
  motion: override,
  testID,
}: {
  color: string;
  size: number;
  draw: boolean;
  motion?: MotionOverride;
  testID?: string;
}) {
  const morph = useMotion('morph', override);
  const animate = draw && !morph.reduced;
  const progress = useSharedValue(animate ? 0 : 1);
  const opacity = useSharedValue(draw && morph.reduced ? 0 : 1);
  useEffect(() => {
    if (animate) progress.set(withSpring(1, morph.spring));
    else progress.set(1);
    if (draw && morph.reduced)
      opacity.set(withTiming(1, { ...morph.fade, reduceMotion: ReduceMotion.Never }));
  }, [animate, draw, morph, progress, opacity]);
  const stroke = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - progress.get()),
  }));
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View style={fade} testID={testID}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
        <AnimatedPath
          animatedProps={stroke}
          d={CHECK_PATH}
          stroke={color}
          strokeWidth={2.25}
          strokeDasharray={CHECK_LENGTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}
