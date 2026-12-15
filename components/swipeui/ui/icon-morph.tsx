// swipeui:icon-morph@2.0.2
import { I18nManager } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import Animated from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { ICON_MORPHS } from '@/components/swipeui/ui/icon-morph-library';
import type { IconMorphName } from '@/components/swipeui/ui/icon-morph-library';
import type { IconMorphDefinition } from '@/components/swipeui/ui/icon-morph-geometry';
import { useIconMorph } from '@/components/swipeui/ui/use-icon-morph';
import type { IconMorphEffect } from '@/components/swipeui/ui/use-icon-morph';

export { defineIconMorph } from '@/components/swipeui/ui/icon-morph-geometry';
export type {
  IconMorphDefinition,
  IconMorphFrame,
  IconMorphPrimitive,
} from '@/components/swipeui/ui/icon-morph-geometry';
export { ICON_MORPHS } from '@/components/swipeui/ui/icon-morph-library';
export type { IconMorphName } from '@/components/swipeui/ui/icon-morph-library';
const AnimatedPath = Animated.createAnimatedComponent(Path);

export type IconMorphProps = {
  /** Built-in name, or a custom definition from defineIconMorph. Takes precedence over pair. @default 'menu-close' */
  name?: IconMorphName | IconMorphDefinition;
  /** Boolean endpoint or numeric frame index (fractional values allowed). Takes precedence over active. @default false */
  state?: boolean | number;
  /** Normalized 0–1 shared value spanning the entire sequence; overrides state. No one-shots while scrubbing. @default undefined */
  progress?: SharedValue<number>;
  /** Legacy name alias. @default 'menu-close' */
  pair?: IconMorphName;
  /** Legacy state alias. @default false */
  active?: boolean;
  /** Icon width and height in points; the parent owns its touch target. @default 24 */
  size?: number;
  /** Stroke width in the 24-unit grid. @default 1.75 */
  strokeWidth?: number;
  /** Stroke colour. @default foreground token */
  color?: string;
  /** Colour of the optional fill layer. @default color */
  fillColor?: string;
  /** Heart/star burst, bell ring and check draw-on, once per state change. @default true */
  effects?: boolean;
  /** Shared motion feel or a local override. @default the app's feel (`smooth` without a provider) */
  motion?: MotionOverride;
  /** Spoken name; label the parent button instead when interactive. @default undefined (decorative) */
  accessibilityLabel?: string;
  /** Classes on the frame. @default undefined */
  className?: string;
  /** Native frame style escape hatch. @default undefined */
  style?: StyleProp<ViewStyle>;
  /** Root identifier; parts append -path, -fill, -outgoing and -burst. @default undefined */
  testID?: string;
};

/** Original icon geometry interpolated in a UI-thread worklet; no per-frame React state. */
export function IconMorph({
  name,
  pair = 'menu-close',
  state,
  active = false,
  progress,
  size = 24,
  strokeWidth = 1.75,
  color,
  fillColor,
  effects = true,
  motion,
  accessibilityLabel,
  className,
  style,
  testID,
}: IconMorphProps) {
  const foreground = useCSSVariable('--color-foreground');
  const selected = name ?? pair;
  const definition: IconMorphDefinition =
    typeof selected === 'string' ? ICON_MORPHS[selected] : selected;
  const effect: IconMorphEffect =
    typeof selected !== 'string'
      ? undefined
      : selected === 'heart-filled' || selected === 'star-filled'
        ? 'burst'
        : selected === 'bell-off'
          ? 'ring'
          : selected.endsWith('-check')
            ? 'draw'
            : undefined;
  const animation = useIconMorph({
    definition,
    state: state ?? active,
    progress,
    effects,
    effect,
    motion,
  });
  const stroke = color ?? String(foreground);
  const part = (value: string) => (testID ? `${testID}-${value}` : undefined);
  return (
    <Animated.View
      className={className}
      style={[{ width: size, height: size }, animation.ringStyle, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      testID={testID}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 24 24"
        accessible={false}
        style={{ overflow: 'visible' }}
      >
        <G
          transform={
            I18nManager.isRTL && definition.mirrorInRTL ? 'translate(24 0) scale(-1 1)' : undefined
          }
          testID={part('direction')}
        >
          {animation.reduced ? (
            <AnimatedPath
              animatedProps={animation.outgoing}
              fill={definition.fill ? (fillColor ?? stroke) : 'none'}
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              testID={part('outgoing')}
            />
          ) : null}

          {definition.fill ? (
            <AnimatedPath
              animatedProps={animation.filled}
              fill={fillColor ?? stroke}
              stroke="none"
              testID={part('fill')}
            />
          ) : null}
          <AnimatedPath
            animatedProps={animation.path}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            testID={part('path')}
          />

          <AnimatedPath
            animatedProps={animation.burst}
            fill="none"
            stroke={fillColor ?? stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            testID={part('burst')}
          />
        </G>
      </Svg>
    </Animated.View>
  );
}
