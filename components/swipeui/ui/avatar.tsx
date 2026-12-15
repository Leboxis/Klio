// swipeui:avatar@1.2.0
import { cva } from 'class-variance-authority';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Image, View } from 'react-native';
import type { ImageSourcePropType, StyleProp, ViewStyle } from 'react-native';
import { cn } from '@/components/swipeui/lib/cn';
import { Text } from '@/components/swipeui/ui/text';

export type AvatarSize = 'sm' | 'md' | 'lg';

export const avatarVariants = cva(
  'items-center justify-center overflow-hidden rounded-full bg-muted',
  {
    variants: {
      size: {
        sm: 'size-8',
        md: 'size-10',
        lg: 'size-14',
      },
    },
    defaultVariants: { size: 'md' },
  },
);

const INITIALS_TEXT: Record<AvatarSize, string> = {
  sm: 'text-caption-1',
  md: 'text-subheadline',
  lg: 'text-title-3',
};

/** Up to two initials from a name: "Ada Lovelace" → "AL". Handles emoji and non-Latin scripts. */
export function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toLocaleUpperCase() ?? '')
    .join('');
}

export type AvatarProps = {
  /** The person's name: read by screen readers and used for the initials. */
  name: string;
  /** Optional presence indicator outside the image clip. @default undefined */
  status?: 'online' | 'offline' | 'away' | 'busy';
  /** Translated presence label. @default status */
  statusLabel?: string;
  /** The photo. While it is missing, loading fails or it is undefined, the initials show. */
  source?: ImageSourcePropType;
  /**
   * The diameter: `sm` 32pt, `md` 40pt, `lg` 56pt. For a larger profile photo, add a size class
   * such as `size-28` and pass large initials as `fallback`.
   * @default 'md'
   */
  size?: AvatarSize;
  /**
   * Drawn instead of the initials while there's no photo, such as a person glyph for a contact
   * with no picture. The name is still read by screen readers.
   * @default undefined (the initials)
   */
  fallback?: ReactNode;
  /** Classes merged over the size. */
  className?: string;
  /** Style escape hatch for the container. */
  style?: StyleProp<ViewStyle>;
  /** The container's test ID; the photo gets `${testID}-image`. */
  testID?: string;
};

/**
 * A round photo with an initials fallback.
 *
 * @example
 * <Avatar name="Ada Lovelace" source={{ uri: user.photoUrl }} />
 */
export function Avatar({
  name,
  source,
  status,
  statusLabel = status,
  size = 'md',
  fallback,
  className,
  style,
  testID,
}: AvatarProps) {
  // Remember which source failed, so a new source gets a fresh attempt.
  const [failedSource, setFailedSource] = useState<ImageSourcePropType>();
  const showImage = source !== undefined && failedSource !== source;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={statusLabel ? `${name}, ${statusLabel}` : name}
      className={cn(avatarVariants({ size }), 'overflow-visible', className)}
      style={style}
      testID={testID}
    >
      <View className="size-full items-center justify-center overflow-hidden rounded-full">
        {showImage ? (
          <Image
            source={source}
            onError={() => setFailedSource(source)}
            accessibilityIgnoresInvertColors
            className="size-full"
            testID={testID ? `${testID}-image` : undefined}
          />
        ) : fallback != null ? (
          fallback
        ) : (
          <Text
            className={cn('font-semibold text-muted-foreground', INITIALS_TEXT[size])}
            maxFontSizeMultiplier={1}
          >
            {initialsOf(name)}
          </Text>
        )}
      </View>
      {status ? (
        <View
          testID={testID ? `${testID}-status` : undefined}
          className={cn(
            'absolute size-3 rounded-full border-2 border-card',
            {
              online: 'bg-success',
              offline: 'bg-destructive',
              away: 'bg-warning',
              busy: 'bg-destructive',
            }[status],
          )}
          style={{ bottom: size === 'lg' ? '4%' : 0, end: size === 'lg' ? '4%' : 0 }}
        />
      ) : null}
    </View>
  );
}
