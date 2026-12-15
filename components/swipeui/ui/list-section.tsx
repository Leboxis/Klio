// swipeui:list-section@2.3.0
import { Children } from 'react';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Text } from '@/components/swipeui/ui/text';
import { cn } from '@/components/swipeui/lib/cn';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
export type ListSectionProps = {
  /** Fade newly added rows in. @default false */ animateEntrance?: boolean;
  /** Animate group resizing and row reflow. @default false */ animateLayout?: boolean;
  /** Shared list motion character. */ motion?: MotionOverride;
  /** Section heading. */ title?: string;
  /** Rows; each row keeps its own accessibility target. */ children: ReactNode;
  /** Supporting text below the group. */ footer?: string;
  /** Surface treatment. @default 'inset' */ variant?: 'inset' | 'plain';
  /** Explicit surface; overrides variant. @default 'raised' for inset, 'plain' for plain */ surface?:
    'raised' | 'filled' | 'plain';
  /** Draw quiet inset separators between children. @default true */ separators?: boolean;
  /** Separator inset from each logical edge, in points. @default 16 */ separatorInset?: number;
  /**
   * Separator inset from the logical start edge only, such as lining separators up with the text
   * after an icon. The end keeps `separatorInset`. @default separatorInset
   */
  separatorInsetStart?: number;
  /** Optional independent action beside the section heading. */ headerAction?: ReactNode;
  /** Root classes. */ className?: string;
  /** Root layout escape hatch. */ style?: StyleProp<ViewStyle>;
  /** Root identifier. */ testID?: string;
};
/** A labelled group of independently accessible rows. */
export function ListSection({
  title,
  animateEntrance = false,
  animateLayout = false,
  motion: override,
  children,
  footer,
  variant = 'inset',
  surface,
  separators = true,
  separatorInset = 16,
  separatorInsetStart,
  headerAction,
  className,
  style,
  testID,
}: ListSectionProps) {
  const motion = useMotion('list', override);
  const layout =
    animateLayout && !motion.reduced
      ? LinearTransition.springify()
          .duration(motion.spring.duration)
          .dampingRatio(motion.spring.dampingRatio)
      : undefined;
  const treatment = surface ?? (variant === 'plain' ? 'plain' : 'raised');
  const glass = useThemeSurface(
    treatment === 'filled' ? 'group' : 'card',
    'rounded-card',
    treatment === 'raised' || treatment === 'filled',
  );
  const rows = Children.toArray(children);
  return (
    <View className={cn('gap-2', className)} style={style} testID={testID}>
      {title || headerAction ? (
        <View className="flex-row items-center justify-between gap-3 px-4">
          {title ? (
            <Text
              accessibilityRole="header"
              variant="subheadline"
              className="shrink font-semibold text-muted-foreground"
            >
              {title}
            </Text>
          ) : null}
          {headerAction}
        </View>
      ) : null}
      <View
        className={cn(
          'relative rounded-card',
          treatment === 'raised' && 'shadow-raised',
          treatment === 'raised' && !glass && 'bg-card',
          treatment === 'filled' && !glass && 'bg-foreground/5',
        )}
      >
        {glass}
        <Animated.View layout={layout} className="overflow-hidden rounded-card py-1">
          {rows.map((child, index) => (
            <Animated.View
              key={(child as { key?: string }).key ?? index}
              layout={layout}
              entering={
                animateEntrance && !motion.reduced
                  ? FadeIn.duration(motion.fade.duration)
                  : undefined
              }
            >
              {index > 0 && separators ? (
                <View
                  testID={testID ? `${testID}-separator-${index}` : undefined}
                  className="h-px bg-foreground/5"
                  style={{
                    marginStart: Math.max(0, separatorInsetStart ?? separatorInset),
                    marginEnd: Math.max(0, separatorInset),
                  }}
                />
              ) : null}
              {child}
            </Animated.View>
          ))}
        </Animated.View>
      </View>
      {footer ? (
        <Text variant="caption-1" className="px-4 text-muted-foreground">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}
