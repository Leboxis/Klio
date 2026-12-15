// swipeui:info-card@1.2.0
import type { ReactElement, ReactNode } from 'react';
import { I18nManager, View } from 'react-native';
import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { cva } from 'class-variance-authority';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';

export type InfoCardSize = 'small' | 'medium' | 'large';
export type InfoCardSurface = 'raised' | 'outline' | 'filled';

export const infoCardVariants = cva('min-w-0 max-w-full bg-card', {
  variants: {
    size: {
      large: 'flex-row items-center gap-4 rounded-sheet p-6',
      medium: 'min-h-40 gap-3 rounded-sheet p-4',
      small: 'flex-row items-center gap-3 rounded-card px-4 py-3',
    },
    surface: {
      raised: 'border border-border/50 shadow-raised',
      outline: 'border border-border',
      filled: 'bg-muted',
    },
  },
  defaultVariants: { size: 'large', surface: 'raised' },
});

export type InfoCardProps = {
  /** The topic, shown first and read first. */
  title: string;
  /** Supporting text under the title. Large shows three lines, medium two and small one. */
  description?: string;
  /**
   * A chip: top end in large, beside the chevron in medium, before it in small. A string renders a
   * soft pill; pass any node (a Badge, a price, a status dot) for full control. @default undefined
   */
  chip?: ReactNode;
  /**
   * Leading icon or artwork: above the title in medium, at the start in small and large.
   * @default undefined
   */
  leading?: ReactNode;
  /**
   * Layout. `large` is a long, full-width row; `medium` a tile for two-column grids; `small` a
   * compact row. @default 'large'
   */
  size?: InfoCardSize;
  /** Surface treatment. `raised` adds the deeper layered shadow and a hairline. @default 'raised' */
  surface?: InfoCardSurface;
  /** Decorative replacement for the card fill. It receives the card’s bounds. @default undefined */
  surfaceBackground?: ReactElement;
  /** Show the trailing chevron that says the card opens more. @default true when `onPress` is set */
  chevron?: boolean;
  /** Prevent activation and dim the card. @default false */
  disabled?: boolean;
  /** Impact feedback when pressed. @default true */
  haptics?: boolean;
  /** Press character. @default the app's feel */
  motion?: MotionOverride;
  /** Opens the detail. Without it the card is a static surface. */
  onPress?: (event: GestureResponderEvent) => void;
  /**
   * What a screen reader announces. @default the title, description and a string chip, joined
   */
  accessibilityLabel?: string;
  /** Describes the result of pressing, such as "Opens the plan details". */
  accessibilityHint?: string;
  /** Classes merged over the surface. */
  className?: string;
  /** Native style escape hatch for the surface. */
  style?: StyleProp<ViewStyle>;
  /** Root identifier. */
  testID?: string;
};

const TITLE: Record<InfoCardSize, string> = {
  large: 'font-display text-title-3 font-semibold',
  medium: 'text-headline font-semibold',
  small: 'text-subheadline font-semibold',
};
const DESCRIPTION: Record<InfoCardSize, string> = {
  large: 'text-callout text-muted-foreground',
  medium: 'text-subheadline text-muted-foreground',
  small: 'text-footnote text-muted-foreground',
};
const LINES: Record<InfoCardSize, number> = { large: 3, medium: 2, small: 1 };

function Chevron({ size }: { size: number }) {
  const color = useCSSVariable('--color-muted-foreground');
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
    >
      <Path
        d="M9 5.5L15.5 12L9 18.5"
        fill="none"
        stroke={String(color)}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ChipSlot({ chip }: { chip: ReactNode }) {
  if (typeof chip !== 'string' && typeof chip !== 'number') return <View>{chip}</View>;
  return (
    <View className="rounded-full bg-secondary px-3 py-1">
      <Text className="text-footnote font-semibold text-secondary-foreground" numberOfLines={1}>
        {chip}
      </Text>
    </View>
  );
}

/**
 * A premium information card: a topic, its description, an optional chip and a chevron that says
 * there is more. Large is a long row, medium a grid tile and small a compact row.
 *
 * @example
 * <InfoCard title="Card" description="A token-based surface." chip="Free" onPress={open} />
 */
export function InfoCard({
  title,
  description,
  chip,
  leading,
  size = 'large',
  surface = 'raised',
  surfaceBackground,
  chevron,
  disabled,
  haptics,
  motion,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  className,
  style,
  testID,
}: InfoCardProps) {
  const showChevron = chevron ?? Boolean(onPress);
  const label =
    accessibilityLabel ??
    [title, description, typeof chip === 'string' ? chip : undefined].filter(Boolean).join(', ');
  const titleText = (
    <Text className={TITLE[size]} numberOfLines={size === 'small' ? 1 : 2}>
      {title}
    </Text>
  );
  const descriptionText = description ? (
    <Text className={DESCRIPTION[size]} numberOfLines={LINES[size]}>
      {description}
    </Text>
  ) : null;
  const chipNode = chip != null && chip !== false ? <ChipSlot chip={chip} /> : null;

  const themedSurface = useThemeSurface(
    'card',
    size === 'small' ? 'rounded-card' : 'rounded-sheet',
  );
  const fill = surfaceBackground ?? themedSurface;
  const customFill = fill != null && !(onPress && disabled);
  const details =
    size === 'medium' ? (
      <>
        {leading != null ? <View className="flex-row">{leading}</View> : null}
        <View className="gap-1">
          {titleText}
          {descriptionText}
        </View>
        {chipNode || showChevron ? (
          // The chip sits beside the chevron so titles line up across a grid row.
          <View className="mt-auto flex-row items-center gap-3">
            <View className="min-w-0 flex-1 flex-row">{chipNode}</View>
            {showChevron ? (
              <View className="size-8 items-center justify-center rounded-full bg-secondary">
                <Chevron size={16} />
              </View>
            ) : null}
          </View>
        ) : null}
      </>
    ) : (
      <>
        {leading != null ? <View>{leading}</View> : null}
        <View className={cn('min-w-0 flex-1', size === 'large' ? 'gap-1.5' : 'gap-0.5')}>
          {size === 'large' ? (
            <View className="flex-row items-start gap-3">
              <View className="min-w-0 flex-1">{titleText}</View>
              {chipNode}
            </View>
          ) : (
            titleText
          )}
          {descriptionText}
        </View>
        {size === 'small' ? chipNode : null}
        {showChevron ? (
          <View className="relative shrink-0">
            <Chevron size={size === 'large' ? 22 : 18} />
          </View>
        ) : null}
      </>
    );

  const content = customFill ? (
    <>
      <View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={cn(
          'absolute inset-0 overflow-hidden',
          size === 'small' ? 'rounded-card' : 'rounded-sheet',
        )}
        testID={testID ? `${testID}-background` : undefined}
      >
        {fill}
      </View>
      {details}
    </>
  ) : (
    details
  );
  const classes = cn(
    infoCardVariants({ size, surface: customFill ? null : surface }),
    customFill && 'bg-transparent',
    className,
  );
  if (!onPress)
    return (
      <View className={classes} style={style} testID={testID} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      haptics={haptics}
      motion={motion}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      className={classes}
      style={style}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}
