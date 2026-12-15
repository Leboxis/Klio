// swipeui:theme-switch@2.0.0
import { useEffect, useState } from 'react';
import {
  I18nManager,
  Modal,
  Platform,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useCSSVariable } from 'uniwind';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useTheme, useThemeSurface } from '@/components/swipeui/lib/theme';
import type { ThemeScheme } from '@/components/swipeui/lib/theme';
import { ICON_MORPHS, IconMorph, defineIconMorph } from '@/components/swipeui/ui/icon-morph';
import type { IconMorphPrimitive } from '@/components/swipeui/ui/icon-morph';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';

const SCHEMES = ['light', 'dark', 'system'] as const;
const LABELS = { light: 'Light', dark: 'Dark', system: 'System' };
const line = (x: number, y: number, ex: number, ey: number): IconMorphPrimitive => [
  'line',
  x,
  y,
  ex,
  ey,
];
/**
 * Sun, moon and screen in one morph: the sun's rays fold into the crescent, then open out into the
 * screen's frame and stand. Frames share the sun-moon pair's slots so every step morphs.
 */
const SCHEME_MORPH = defineIconMorph({
  frames: [
    ICON_MORPHS['sun-moon'].frames[0] ?? [],
    ICON_MORPHS['sun-moon'].frames[1] ?? [],
    [
      ['arc', 12, 10.5, 0, 0, 180],
      ['arc', 12, 10.5, 0, 180, 360],
      line(3, 5, 21, 5),
      line(21, 5, 21, 16),
      line(21, 16, 3, 16),
      line(3, 16, 3, 5),
      line(12, 16, 12, 20),
      line(8, 20, 16, 20),
      line(12, 20, 12, 20),
      line(12, 20, 12, 20),
    ],
  ],
});

export type ThemeSwitchProps = {
  /** A sliding three-way choice, or one round button whose icon morphs through the schemes. @default 'slider' */
  appearance?: 'slider' | 'icon-cycle';
  /**
   * A full-screen change when Light and Dark actually flip: a `ripple` that grows from the press,
   * or `bars` that rise across the screen and lift away. Reduce Motion switches at once.
   * @default 'none'
   */
  transition?: 'none' | 'ripple' | 'bars';
  /** Name of the scheme control. @default 'Colour scheme' */
  accessibilityLabel?: string;
  /** Override the visible and spoken scheme names. */
  messages?: Partial<Record<ThemeScheme, string>>;
  /** Disable changing the scheme. @default false */
  disabled?: boolean;
  /** Selection feedback when the chosen scheme changes. @default true */
  haptics?: boolean;
  /** Per-component feel. @default the app's feel (smooth without a provider) */
  motion?: MotionOverride;
  /** Classes merged over the control. @default undefined */
  className?: string;
  /** Native control styles. @default undefined */
  style?: StyleProp<ViewStyle>;
  /** Base ID; radio options append -light, -dark and -system. @default undefined */
  testID?: string;
};

/** Choose Light, Dark or System through the active theme provider. */
export function ThemeSwitch({
  appearance = 'slider',
  transition = 'none',
  accessibilityLabel = 'Colour scheme',
  messages,
  disabled = false,
  haptics = true,
  motion,
  className,
  style,
  testID,
}: ThemeSwitchProps) {
  const theme = useTheme();
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const feedback = useHaptics(haptics);
  const cycle = appearance === 'icon-cycle';
  const glass = useThemeSurface(
    cycle ? 'action' : 'group',
    cycle ? 'rounded-full' : 'rounded-control',
    !disabled,
  );
  const [trackWidth, setTrackWidth] = useState(0);
  const [foreground] = useCSSVariable(['--color-foreground']);
  const wave = useThemeTransition(motion);
  const label = (scheme: ThemeScheme) => messages?.[scheme] ?? LABELS[scheme];
  const choose = (scheme: ThemeScheme, event?: GestureResponderEvent) => {
    if (theme.scheme === scheme) return;
    feedback.selection();
    const resolve = (s: ThemeScheme) => (s === 'system' ? system : s);
    const flips = resolve(scheme) !== resolve(theme.scheme);
    if (
      transition === 'none' ||
      !flips ||
      wave.reduced ||
      !event ||
      typeof foreground !== 'string'
    ) {
      theme.setScheme(scheme);
      return;
    }
    const scroll = globalThis as { scrollX?: number; scrollY?: number };
    // The current text colour is the closest match to the next appearance's background.
    wave.start({
      kind: transition,
      x: event.nativeEvent.pageX - (Platform.OS === 'web' ? (scroll.scrollX ?? 0) : 0),
      y: event.nativeEvent.pageY - (Platform.OS === 'web' ? (scroll.scrollY ?? 0) : 0),
      color: foreground,
      apply: () => theme.setScheme(scheme),
    });
  };
  if (cycle) {
    const next = SCHEMES[(SCHEMES.indexOf(theme.scheme) + 1) % SCHEMES.length] ?? 'light';
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${accessibilityLabel}: ${label(theme.scheme)}`}
          accessibilityHint={label(next)}
          disabled={disabled}
          haptics={false}
          motion={motion}
          className={cn(
            'relative h-11 w-11 items-center justify-center self-center rounded-full',
            !glass && 'bg-muted',
            className,
          )}
          onPress={(event) => choose(next, event)}
          style={style}
          testID={testID}
        >
          {glass}
          <IconMorph
            name={SCHEME_MORPH}
            state={SCHEMES.indexOf(theme.scheme)}
            size={22}
            color={String(foreground)}
            motion={motion}
            testID={testID ? `${testID}-icon` : undefined}
          />
        </Pressable>
        {wave.element}
      </>
    );
  }
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={cn('relative rounded-control p-1', !glass && 'bg-muted', className)}
      style={style}
      testID={testID}
    >
      {glass}
      <View
        className="relative flex-row"
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      >
        <SlidingSelection scheme={theme.scheme} segmentWidth={trackWidth / 3} motion={motion} />
        {SCHEMES.map((scheme) => {
          const checked = theme.scheme === scheme;
          return (
            <Pressable
              key={scheme}
              accessibilityRole="radio"
              accessibilityLabel={label(scheme)}
              accessibilityState={{ checked }}
              disabled={disabled}
              haptics={false}
              motion={motion}
              className="min-h-11 flex-1 items-center justify-center rounded-control px-2"
              testID={testID ? `${testID}-${scheme}` : undefined}
              onPress={(event) => choose(scheme, event)}
            >
              <Text className={checked ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                {label(scheme)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {wave.element}
    </View>
  );
}

function SlidingSelection({
  scheme,
  segmentWidth,
  motion,
}: {
  scheme: ThemeScheme;
  segmentWidth: number;
  motion?: MotionOverride;
}) {
  const feel = useMotion('select', motion);
  const target = SCHEMES.indexOf(scheme);
  const position = useSharedValue(target);
  const isRTL = I18nManager.isRTL;
  useEffect(() => {
    position.set(feel.reduced ? target : withTiming(target, feel.timing));
    return () => cancelAnimation(position);
  }, [feel, target, position]);
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: (isRTL ? 2 - position.get() : position.get()) * segmentWidth }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute inset-y-0 left-0 rounded-control bg-accent"
      style={[{ width: segmentWidth }, indicator]}
    />
  );
}

type Wave = {
  kind: 'ripple' | 'bars';
  x: number;
  y: number;
  color: string;
  apply: () => void;
};
/** Runs one full-screen transition: cover, switch the scheme underneath, then reveal. */
function useThemeTransition(motion?: MotionOverride) {
  const [wave, setWave] = useState<Wave | null>(null);
  const reduced = useMotion('morph', motion).reduced;
  return {
    reduced,
    start: (next: Wave) => setWave((current) => current ?? next),
    element: wave ? (
      <ThemeTransitionLayer wave={wave} motion={motion} onDone={() => setWave(null)} />
    ) : null,
  };
}

const BARS = 6;
const STAGGER = 0.12;
function ThemeTransitionLayer({
  wave,
  motion,
  onDone,
}: {
  wave: Wave;
  motion?: MotionOverride;
  onDone: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const feel = useMotion('morph', motion);
  // 0 → 1 covers the screen; the scheme switches; 1 → 2 reveals the new appearance.
  const progress = useSharedValue(0);
  useEffect(() => {
    const finish = () => onDone();
    const reveal = () => {
      wave.apply();
      progress.set(
        withTiming(2, feel.timing, (done) => {
          if (done) scheduleOnRN(finish);
        }),
      );
    };
    progress.set(
      withTiming(1, feel.timing, (done) => {
        if (done) scheduleOnRN(reveal);
      }),
    );
    return () => cancelAnimation(progress);
    // One run per mounted layer; the wave never changes while it plays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reach = Math.max(
    Math.hypot(wave.x, wave.y),
    Math.hypot(width - wave.x, wave.y),
    Math.hypot(wave.x, height - wave.y),
    Math.hypot(width - wave.x, height - wave.y),
  );
  const ripple = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p <= 1 ? 1 : 2 - p,
      transform: [{ scale: Math.min(1, p) }],
    };
  });
  const content =
    wave.kind === 'ripple' ? (
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: wave.x - reach,
            top: wave.y - reach,
            width: reach * 2,
            height: reach * 2,
            borderRadius: reach,
            backgroundColor: wave.color,
          },
          ripple,
        ]}
      />
    ) : (
      Array.from({ length: BARS }, (_, i) => (
        <Bar
          key={i}
          index={i}
          width={width}
          height={height}
          color={wave.color}
          progress={progress}
        />
      ))
    );
  const layer = (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={
        Platform.OS === 'web'
          ? // react-native-web keeps a fixed layer above the page; its Modal can lose its portal.
            ({
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 9999,
              overflow: 'hidden',
            } as unknown as ViewStyle)
          : { flex: 1, overflow: 'hidden' }
      }
      testID="theme-transition"
    >
      {content}
    </View>
  );
  return Platform.OS === 'web' ? (
    layer
  ) : (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent>
      {layer}
    </Modal>
  );
}

function Bar({
  index,
  width,
  height,
  color,
  progress,
}: {
  index: number;
  width: number;
  height: number;
  color: string;
  progress: ReturnType<typeof useSharedValue<number>>;
}) {
  const size = Math.ceil(width / BARS) + 1;
  const lift = useAnimatedStyle(() => {
    const p = progress.get();
    const span = 1 + STAGGER * (BARS - 1);
    const local = (t: number) => Math.max(0, Math.min(1, t * span - index * STAGGER));
    // Rise from below to cover, then keep rising to uncover, each bar a beat after the last.
    return {
      transform: [{ translateY: p <= 1 ? height * (1 - local(p)) : -height * local(p - 1) }],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left: index * (width / BARS),
          width: size,
          height,
          backgroundColor: color,
        },
        lift,
      ]}
    />
  );
}
