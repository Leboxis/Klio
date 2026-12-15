// swipeui:badge@3.1.0
import { useCSSVariable } from 'uniwind';
import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import { cn } from '@/components/swipeui/lib/cn';
import { Text, TextClassContext } from '@/components/swipeui/ui/text';

/** Remove the white admixture in pastel semantic tokens for a saturated destructive badge.
 * The hue is derived from the caller's token; unsupported custom colour syntax passes through.
 */
function saturatedToken(value: unknown) {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) return undefined;
  const channels = [1, 3, 5].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
  const min = Math.min(...channels),
    range = Math.max(...channels) - min;
  if (!range) return value;
  return (
    '#' +
    channels
      .map((channel) =>
        Math.round(((channel - min) / range) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function brightness(value: unknown) {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
    ? [1, 3, 5].reduce((sum, offset) => sum + parseInt(value.slice(offset, offset + 2), 16), 0)
    : Infinity;
}
export type BadgeVariant =
  'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info';

export const badgeVariants = cva(
  'flex-row items-center gap-1 self-start rounded-control px-2 py-0.5',
  {
    variants: {
      variant: {
        default: 'bg-primary',
        secondary: 'bg-secondary',
        destructive: 'bg-destructive',
        outline: 'border border-border',
        success: 'bg-success',
        warning: 'bg-warning',
        info: 'bg-info',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

const BADGE_TEXT: Record<BadgeVariant, string> = {
  default: 'text-primary-foreground',
  secondary: 'text-secondary-foreground',
  destructive: 'text-destructive-foreground',
  outline: 'text-foreground',
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  info: 'text-info-foreground',
};

export type BadgeProps = Omit<ViewProps, 'children' | 'style' | 'className'> & {
  /** The content. Strings and numbers are wrapped in `Text`. */
  children: ReactNode;
  /**
   * The visual style.
   * @default 'default'
   */
  variant?: BadgeVariant;
  /** Classes merged over the variant. */
  className?: string;
  /** Classes for the label text. */
  textClassName?: string;
  /** Softer semantic surface. @default false */
  soft?: boolean;
  /** Leading status dot; the label still carries meaning. @default false */
  dot?: boolean;
  /**
   * The label's tone on the saturated `destructive` fill: `dark` for the stronger contrast, or `light` for a white count.
   * @default 'dark'
   */
  textTone?: 'dark' | 'light';
  /** Style escape hatch for the container. */
  style?: StyleProp<ViewStyle>;
};

/**
 * A small label for a status or count. Give counts an `accessibilityLabel`
 * that says what they count, such as "3 new messages".
 *
 * @example
 * <Badge variant="destructive" accessibilityLabel="3 new messages">3</Badge>
 */
export function Badge({
  children,
  variant = 'default',
  className,
  textClassName,
  soft = false,
  dot = false,
  textTone = 'dark',
  accessibilityLabel,
  style,
  ...props
}: BadgeProps) {
  const [destructive, foreground, background] = useCSSVariable([
    '--color-destructive',
    '--color-foreground',
    '--color-background',
  ]);
  const saturated = variant === 'destructive' && !soft ? saturatedToken(destructive) : undefined;
  const foregroundIsDarker = brightness(foreground) < brightness(background);
  const onDestructive = String(
    foregroundIsDarker === (textTone === 'dark') ? foreground : background,
  );
  return (
    <TextClassContext.Provider
      value={cn(
        'text-caption-1 font-semibold',
        BADGE_TEXT[variant],
        soft && 'text-foreground',
        textClassName,
      )}
    >
      <View
        accessible={accessibilityLabel !== undefined}
        accessibilityLabel={accessibilityLabel}
        className={cn(
          badgeVariants({ variant }),
          soft &&
            {
              default: 'bg-primary/10',
              secondary: 'bg-foreground/5',
              destructive: 'bg-destructive/10',
              success: 'bg-success/10',
              warning: 'bg-warning/10',
              info: 'bg-info/10',
              outline: 'bg-transparent',
            }[variant],
          className,
        )}
        {...props}
        style={[saturated ? { backgroundColor: saturated } : undefined, style]}
      >
        {dot ? (
          <View
            accessible={false}
            className={cn(
              'size-1.5 rounded-full',
              {
                default: 'bg-primary',
                secondary: 'bg-foreground',
                destructive: 'bg-destructive',
                success: 'bg-success',
                warning: 'bg-warning',
                info: 'bg-info',
                outline: 'bg-foreground',
              }[variant],
            )}
          />
        ) : null}
        {typeof children === 'string' || typeof children === 'number' ? (
          <Text variant="caption-1" style={saturated ? { color: onDestructive } : undefined}>
            {children}
          </Text>
        ) : (
          children
        )}
      </View>
    </TextClassContext.Provider>
  );
}
