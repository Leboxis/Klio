// swipeui:header-collapsing@1.3.2
import type { ComponentProps, ReactNode } from 'react';
import { I18nManager, View, useWindowDimensions } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { TYPE_SCALE, MAX_FONT_SIZE_MULTIPLIER, textScale } from '@/components/swipeui/lib/tokens';

const LARGE = TYPE_SCALE['large-title'];
const COMPACT = TYPE_SCALE['title-3'];
const SUBTITLE = TYPE_SCALE.subheadline;
/** Space above and below the title: 16pt expanded, 8pt collapsed. */
const PADDING_LARGE = 16;
const PADDING_COMPACT = 8;

/**
 * A UI-thread scroll position to share between a scroll view and its header.
 *
 * @example
 * const header = useHeaderScroll();
 * <HeaderCollapsing title="Library" scrollY={header.scrollY} />
 * <Animated.ScrollView onScroll={header.onScroll} scrollEventThrottle={16} />
 */
export function useHeaderScroll() {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => scrollY.set(event.contentOffset.y),
  });
  return { scrollY, onScroll };
}

export type HeaderCollapsingProps = {
  /** The title, shown and spoken in full. */
  title: string;
  /** A line under the title. By default it fades away as the header collapses. */
  subtitle?: string;
  /**
   * What the subtitle does as the header collapses: `fade` away, or `keep` it under the compact title.
   * @default 'fade'
   */
  subtitleCollapse?: 'fade' | 'keep';
  /** The `scrollY` returned by `useHeaderScroll`. */
  scrollY: SharedValue<number>;
  /**
   * How far the content scrolls, in points, before the title is fully compact.
   * @default 96
   */
  collapseDistance?: number;
  /**
   * Starts with the large title. Turn it off for a header that is always compact.
   * @default true
   */
  largeTitle?: boolean;
  /**
   * Fades in a hairline under the header once it has collapsed.
   * @default false
   */
  divider?: boolean;
  /**
   * Space above the header, in points, usually the top safe-area inset.
   * @default 0
   */
  insetTop?: number;
  /** Content before the title, such as a back button. */
  leading?: ReactNode;
  /** Content after the title, such as actions. */
  trailing?: ReactNode;
  /** Local motion feel or spring override. @default the app feel */
  motion?: MotionOverride;
  /** Classes merged over the header. */
  className?: string;
  /** Style escape hatch for the header. */
  style?: StyleProp<ViewStyle>;
  /** The header gets `testID`, the divider `${testID}-divider`. */
  testID?: string;
};

/**
 * A large title that folds into a compact bar as the content scrolls. The
 * title is scaled from its leading edge on the UI thread, so the text is laid
 * out once. Reduce Motion switches between the two sizes without travel.
 *
 * @example
 * const header = useHeaderScroll();
 * const insets = useSafeAreaInsets();
 * <HeaderCollapsing title="Library" subtitle="128 albums" divider insetTop={insets.top} scrollY={header.scrollY} />
 */
export function HeaderCollapsing({
  title,
  subtitle,
  subtitleCollapse = 'fade',
  scrollY,
  collapseDistance = 96,
  largeTitle = true,
  divider = false,
  insetTop = 0,
  leading,
  trailing,
  motion,
  className,
  style,
  testID,
}: HeaderCollapsingProps) {
  const { reduced } = useMotion('morph', motion);
  const largeToken = useCSSVariable('--text-large-title');
  const compactToken = useCSSVariable('--text-title-3');
  const number = (value: unknown, fallback: number) => {
    const parsed =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Number.parseFloat(value)
          : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
  const large = number(largeToken, LARGE.fontSize);
  const compact = number(compactToken, COMPACT.fontSize);
  const compactScale = compact / large;
  // A line's height grows with the text size, so the boxes around the title and subtitle do too.
  const scale = Math.max(1, textScale(useWindowDimensions().fontScale));
  const largeLine = LARGE.lineHeight * scale;
  const compactLine = COMPACT.lineHeight * scale;
  const subtitleLine = SUBTITLE.lineHeight * scale;
  const hasSubtitle = subtitle !== undefined && subtitle !== '';

  const progressOf = (y: number) => {
    'worklet';
    if (!largeTitle) return 1;
    const raw = Math.max(0, Math.min(1, y / Math.max(1, collapseDistance)));
    return reduced ? (raw >= 1 ? 1 : 0) : raw;
  };
  const blockStyle = useAnimatedStyle(() => ({
    paddingVertical: PADDING_LARGE + (PADDING_COMPACT - PADDING_LARGE) * progressOf(scrollY.get()),
  }));
  const rowStyle = useAnimatedStyle(() => ({
    height: largeLine + (compactLine - largeLine) * progressOf(scrollY.get()),
  }));
  const titleStyle = useAnimatedStyle(() => {
    const progress = progressOf(scrollY.get());
    return {
      transform: [
        // The title keeps its full-size box, so it is moved to the middle of the shrinking row.
        { translateY: ((compactLine - largeLine) * progress) / 2 },
        { scale: 1 + (compactScale - 1) * progress },
      ],
    };
  });
  const keepSubtitle = subtitleCollapse === 'keep';
  const subtitleStyle = useAnimatedStyle(() => {
    const progress = keepSubtitle ? 0 : progressOf(scrollY.get());
    return { opacity: 1 - progress, height: subtitleLine * (1 - progress) };
  });
  const dividerStyle = useAnimatedStyle(() => ({ opacity: progressOf(scrollY.get()) }));

  return (
    <View
      className={cn('bg-surface px-4', className)}
      style={[{ paddingTop: insetTop }, style]}
      testID={testID}
    >
      <View className="flex-row items-center gap-3">
        {leading}
        <Animated.View style={[{ flex: 1, minWidth: 0 }, blockStyle]}>
          <Animated.View style={rowStyle}>
            <Animated.Text
              maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.text}
              accessibilityRole="header"
              numberOfLines={1}
              className="font-display font-bold text-foreground"
              style={[
                {
                  // Out of the row's flow at its full height: a title laid out in the short row is clipped on iOS.
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: largeLine,
                  fontSize: large,
                  lineHeight: LARGE.lineHeight,
                  // Scaling from the leading edge keeps the title on its margin while it shrinks.
                  transformOrigin: I18nManager.isRTL ? 'right center' : 'left center',
                },
                titleStyle,
              ]}
            >
              {title}
            </Animated.Text>
          </Animated.View>
          {hasSubtitle ? (
            <Animated.Text
              maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.text}
              numberOfLines={1}
              className="text-muted-foreground"
              style={[
                { fontSize: SUBTITLE.fontSize, lineHeight: SUBTITLE.lineHeight },
                subtitleStyle,
              ]}
            >
              {subtitle}
            </Animated.Text>
          ) : null}
        </Animated.View>
        {trailing}
      </View>
      {divider ? (
        <Animated.View
          pointerEvents="none"
          testID={testID ? `${testID}-divider` : undefined}
          className="absolute inset-x-0 bottom-0 h-px bg-border"
          style={dividerStyle}
        />
      ) : null}
    </View>
  );
}

export type HeaderCollapsingScrollViewProps = Omit<
  HeaderCollapsingProps,
  'scrollY' | 'className' | 'style'
> & {
  /** The screen's content. It scrolls under the header and drives the collapse. */
  children: ReactNode;
  /** Classes merged over the header. */
  headerClassName?: string;
  /** Style for the scrolling content, such as bottom padding for a tab bar. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Extra props for the scroll view, such as `refreshControl`. `onScroll` belongs to the header. */
  scrollViewProps?: Omit<
    ComponentProps<typeof Animated.ScrollView>,
    'children' | 'onScroll' | 'contentContainerStyle'
  >;
  /** Classes merged over the screen container. */
  className?: string;
  /** Style escape hatch for the screen container. */
  style?: StyleProp<ViewStyle>;
};

/**
 * A screen with a collapsing header already wired to its scrolling content.
 * Use it for plain content. For a `FlatList` or another list, keep
 * `HeaderCollapsing` and pass `useHeaderScroll().onScroll` to the list, so
 * the list keeps recycling its rows.
 *
 * @example
 * <HeaderCollapsingScrollView title="Library" subtitle="128 albums" insetTop={insets.top}>
 *   <Albums />
 * </HeaderCollapsingScrollView>
 */
export function HeaderCollapsingScrollView({
  children,
  headerClassName,
  contentContainerStyle,
  scrollViewProps,
  className,
  style,
  testID,
  ...header
}: HeaderCollapsingScrollViewProps) {
  const { scrollY, onScroll } = useHeaderScroll();
  return (
    <View className={cn('flex-1', className)} style={style} testID={testID}>
      <HeaderCollapsing
        {...header}
        scrollY={scrollY}
        className={headerClassName}
        testID={testID ? `${testID}-header` : undefined}
      />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        {...scrollViewProps}
        onScroll={onScroll}
        contentContainerStyle={contentContainerStyle}
        testID={testID ? `${testID}-scroll` : undefined}
      >
        {children}
      </Animated.ScrollView>
    </View>
  );
}
