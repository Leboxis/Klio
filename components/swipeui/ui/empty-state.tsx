// swipeui:empty-state@2.1.0
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/swipeui/ui/button';
import { Text } from '@/components/swipeui/ui/text';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { cn } from '@/components/swipeui/lib/cn';
import { FeedbackGlyph } from '@/components/swipeui/lib/feedback-core';
import { Avatar } from '@/components/swipeui/ui/avatar';
import type { AvatarProps } from '@/components/swipeui/ui/avatar';
export const EMPTY_STATE_PRESETS = {
  'offline-user': {
    title: 'User is offline',
    description: 'They’ll see your message when they’re back.',
    icon: 'offline',
  },
  'no-teammates': {
    title: 'Your team starts here',
    description: 'Invite someone to build something together.',
    icon: 'team',
  },
  'no-matches': {
    title: 'No matches found',
    description: 'Try a different search or clear your filters.',
    icon: 'search',
  },
  'empty-inbox': {
    title: 'A little quiet here',
    description: 'New messages will appear in your inbox.',
    icon: 'inbox',
  },
  'no-files': {
    title: 'Room for your first file',
    description: 'Upload a file to keep everything together.',
    icon: 'files',
  },
  'load-failed': {
    title: 'Couldn’t load your data',
    description: 'Check your connection, then give it another try.',
    icon: 'retry',
  },
} as const;
export type EmptyStatePreset = keyof typeof EMPTY_STATE_PRESETS;
export type EmptyStateProps = (
  { preset: EmptyStatePreset; title?: string } | { preset?: undefined; title: string }
) & {
  /** Card or transparent composition. @default 'elevated' */
  appearance?: 'elevated' | 'transparent';
  /** Person used by the offline preset; the caller owns the image. @default undefined */
  person?: Pick<AvatarProps, 'name' | 'source'>;
  /** Helpful next-step instructions. */
  description?: string | null;
  /** Decorative illustration; keep important meaning in the text. */
  illustration?: ReactNode;
  /** Primary next step. */
  action?: { label: string; onPress: () => void };
  /** Optional secondary route. */
  secondaryAction?: { label: string; onPress: () => void };
  /** Shared fade/press feel. */
  motion?: MotionOverride;
  /** Action haptics. @default true */
  haptics?: boolean;
  /** Root classes. */
  className?: string;
  /** Native layout escape hatch. */
  style?: StyleProp<ViewStyle>;
  /** Root ID. */
  testID?: string;
};
/** An intrinsic, wrapping empty-state layout with optional illustration and meaningful next actions. */
export function EmptyState({
  preset,
  title: customTitle,
  description: customDescription,
  appearance = 'elevated',
  person,
  illustration,
  action,
  secondaryAction,
  motion: override,
  haptics = true,
  className,
  style,
  testID,
}: EmptyStateProps) {
  const content = preset ? EMPTY_STATE_PRESETS[preset] : undefined;
  const title = customTitle ?? content?.title ?? '';
  const description = customDescription === undefined ? content?.description : customDescription;
  const art =
    illustration ??
    (preset === 'offline-user' ? (
      <Avatar name={person?.name ?? 'User'} source={person?.source} size="lg" status="offline" />
    ) : content ? (
      <View className="size-16 items-center justify-center rounded-full bg-foreground/5">
        <FeedbackGlyph name={content.icon} size={32} />
      </View>
    ) : undefined);
  const motion = useMotion('layout', override);
  const glass = useThemeSurface('card', 'rounded-card', appearance === 'elevated');
  return (
    <Animated.View
      entering={glass ? undefined : FadeIn.duration(motion.fade.duration)}
      className={cn(
        'relative items-center gap-4 px-6 py-8',
        appearance === 'elevated' && 'rounded-card shadow-card',
        appearance === 'elevated' && !glass && 'bg-card',
        className,
      )}
      style={style}
      testID={testID}
    >
      {glass}
      {art ? (
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {art}
        </View>
      ) : null}
      <Text accessibilityRole="header" className="text-center font-display text-title-2">
        {title}
      </Text>
      {description ? (
        <Text className="text-center text-body text-muted-foreground">{description}</Text>
      ) : null}
      <View className="flex-row flex-wrap justify-center gap-2">
        {action ? (
          <Button motion={override} haptics={haptics} onPress={action.onPress}>
            {action.label}
          </Button>
        ) : null}
        {secondaryAction ? (
          <Button
            variant="ghost"
            motion={override}
            haptics={haptics}
            onPress={secondaryAction.onPress}
          >
            {secondaryAction.label}
          </Button>
        ) : null}
      </View>
    </Animated.View>
  );
}
