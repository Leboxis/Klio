// swipeui:text@1.2.0
import { cva } from 'class-variance-authority';
import { createContext, useContext } from 'react';
import { Text as NativeText } from 'react-native';
import type { TextProps as NativeTextProps } from 'react-native';
import { cn } from '@/components/swipeui/lib/cn';
import { MAX_FONT_SIZE_MULTIPLIER } from '@/components/swipeui/lib/tokens';

/**
 * Classes a parent passes to every `Text` inside it, such as a button's label
 * colour. The text's own `className` still wins.
 */
export const TextClassContext = createContext<string | undefined>(undefined);

export const textVariants = cva('font-sans text-foreground', {
  variants: {
    variant: {
      'large-title': 'font-display text-large-title',
      'title-1': 'font-display text-title-1',
      'title-2': 'font-display text-title-2',
      'title-3': 'font-display text-title-3',
      headline: 'text-headline font-semibold',
      body: 'text-body',
      callout: 'text-callout',
      subheadline: 'text-subheadline',
      footnote: 'text-footnote',
      'caption-1': 'text-caption-1',
      'caption-2': 'text-caption-2',
    },
  },
  defaultVariants: { variant: 'body' },
});

export type TextVariant =
  | 'large-title'
  | 'title-1'
  | 'title-2'
  | 'title-3'
  | 'headline'
  | 'body'
  | 'callout'
  | 'subheadline'
  | 'footnote'
  | 'caption-1'
  | 'caption-2';

const HEADINGS: ReadonlySet<TextVariant> = new Set([
  'large-title',
  'title-1',
  'title-2',
  'title-3',
]);

export type TextProps = Omit<NativeTextProps, 'className' | 'maxFontSizeMultiplier'> & {
  /**
   * A style from the iOS type scale. Sizes follow the user's text size setting,
   * up to the text limit.
   * @default 'body'
   */
  variant?: TextVariant;
  /** Classes merged over the variant and any inherited classes. */
  className?: string;
  /**
   * How far the user's text size setting can enlarge this text. Pass `0` for
   * no limit, or `1` to keep a glyph (an emoji, initials in a circle) at its
   * drawn size.
   * @default MAX_FONT_SIZE_MULTIPLIER.text
   */
  maxFontSizeMultiplier?: number;
};

/**
 * Text on the SwipeUI type scale. Titles are announced as headings; pass
 * `accessibilityRole` to change that. Font scaling stays on: text grows with
 * the user's text size setting up to the text limit
 * (`MAX_FONT_SIZE_MULTIPLIER.text`), then stops, so layouts hold.
 *
 * @example
 * <Text variant="title-2">Settings</Text>
 */
export function Text({
  variant = 'body',
  className,
  accessibilityRole,
  maxFontSizeMultiplier = MAX_FONT_SIZE_MULTIPLIER.text,
  ...props
}: TextProps) {
  const inherited = useContext(TextClassContext);
  return (
    <NativeText
      accessibilityRole={accessibilityRole ?? (HEADINGS.has(variant) ? 'header' : undefined)}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      className={cn(textVariants({ variant }), inherited, className)}
      {...props}
    />
  );
}
