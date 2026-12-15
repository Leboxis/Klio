// swipeui:field@2.5.0
import { useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { SlotText } from '@/components/swipeui/ui/slot-text';
import { Text } from '@/components/swipeui/ui/text';
import { TextMorph } from '@/components/swipeui/ui/text-morph';
import type { FieldCount } from '@/components/swipeui/ui/field-context';
import { FieldGlyph } from '@/components/swipeui/ui/field-glyphs';
import { FIELD_ALIGN_ROW, FIELD_MESSAGES } from '@/components/swipeui/ui/field-styles';
import type { FieldAlign, FieldMessageMorph, FieldMessages } from '@/components/swipeui/ui/field-styles';

/** `near-limit` counters appear from this share of the limit. */
const NEAR_LIMIT = 0.8;
/** Counters turn amber from this share of the limit. */
const WARN_LIMIT = 0.9;
/** How far, in points, a new message rises as it fades in. */
const RISE = 4;
/** Message glyphs are a little smaller than field icons. */
const GLYPH_SIZE = 14;

export type FieldMessageProps = {
  /** The control's identifier; the message text gets `<id>-description`. */
  id?: string;
  /** Instructions, shown when there is no error or success. */
  helper?: string;
  /** Validation message. Shown in the destructive colour with an alert glyph. */
  error?: string;
  /** Confirmation, such as "Username available". Shown in the success colour with a check. */
  success?: string;
  /** A character count shown at the end of the row. */
  count?: FieldCount;
  /** How a changed message arrives. @default 'fade' */
  morph?: FieldMessageMorph;
  /** Keep one line of room even when empty, so forms don't move. @default false */
  reserveSpace?: boolean;
  /** Where the message sits across the row; centre it under a centred control. @default 'start' */
  align?: FieldAlign;
  /** Built-in strings (the counter format). */
  messages?: FieldMessages;
  /** Local motion override: row height on layout, text on morph. */
  motion?: MotionOverride;
  /** Classes on the row. */
  className?: string;
  /** Field identifier; the row appends `-message`, the text `-description`, the counter `-counter`. */
  testID?: string;
};

/**
 * The row under a field: helper, error or success text, and an optional counter. The row's height
 * springs open and closed, and a changed message rises in as the old one fades.
 */
export function FieldMessage({
  id,
  helper,
  error,
  success,
  count,
  morph = 'fade',
  reserveSpace = false,
  align = 'start',
  messages = FIELD_MESSAGES,
  motion: override,
  className,
  testID,
}: FieldMessageProps) {
  const layout = useMotion('layout', override);
  const morphMotion = useMotion('morph', override);
  const [destructive, successColour] = useCSSVariable(['--color-destructive', '--color-success']);
  const kind = error ? 'error' : success ? 'success' : helper ? 'helper' : undefined;
  const text = error || success || helper || '';
  const counterShown =
    count !== undefined &&
    (count.mode === 'always' || (count.max !== undefined && count.count >= count.max * NEAR_LIMIT));
  const hasContent = Boolean(text) || counterShown || reserveSpace;
  const height = useSharedValue(-1);
  const measured = useRef(false);
  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    if (!measured.current) {
      measured.current = true;
      height.set(next);
    } else height.set(withSpring(next, layout.spring));
  };
  const frame = useAnimatedStyle(() =>
    height.get() < 0 ? { overflow: 'hidden' } : { height: height.get(), overflow: 'hidden' },
  );
  const entering = morphMotion.reduced
    ? FadeIn.duration(morphMotion.fade.duration)
    : FadeInDown.springify()
        .duration(morphMotion.spring.duration)
        .dampingRatio(morphMotion.spring.dampingRatio)
        .withInitialValues({ opacity: 0, transform: [{ translateY: RISE }] });
  const exiting = FadeOut.duration(morphMotion.exit.duration);
  const tone =
    kind === 'error'
      ? 'text-destructive'
      : kind === 'success'
        ? 'text-success'
        : 'text-muted-foreground';
  const part = (name: string) => (testID ? `${testID}-${name}` : undefined);
  const description = id ? `${id}-description` : undefined;
  const glyph =
    kind === 'error' ? (
      <View className="pt-0.5" accessible={false}>
        <FieldGlyph name="alert" size={GLYPH_SIZE} color={String(destructive)} />
      </View>
    ) : kind === 'success' ? (
      <View className="pt-0.5" accessible={false}>
        <FieldGlyph name="check" size={GLYPH_SIZE} color={String(successColour)} motion={override} />
      </View>
    ) : null;
  const live = kind === 'error' || kind === 'success' ? 'polite' : 'none';
  const body =
    morph === 'characters' ? (
      <View
        accessible
        accessibilityLabel={text}
        accessibilityLiveRegion={live}
        nativeID={description}
        className="min-w-0 shrink"
        testID={part('description')}
      >
        <TextMorph text={text} motion={override} textClassName={cn('text-footnote', tone)} />
      </View>
    ) : (
      <Text
        nativeID={description}
        accessibilityLiveRegion={live}
        className={cn('min-w-0 shrink text-footnote', align === 'center' && 'text-center', tone)}
        testID={part('description')}
      >
        {text}
      </Text>
    );
  return (
    <Animated.View style={frame} className={className} testID={part('message')}>
      <View
        onLayout={onLayout}
        className={cn(hasContent && 'flex-row items-start gap-3 pt-1.5')}
      >
        {hasContent ? (
          <>
            <View className="min-w-0 flex-1">
              <LayoutAnimationConfig skipEntering skipExiting>
                {text ? (
                  <Animated.View
                    key={morph === 'fade' ? `${kind}:${text}` : (kind ?? 'message')}
                    entering={morph === 'fade' ? entering : undefined}
                    exiting={morph === 'fade' ? exiting : undefined}
                    className={cn('min-w-0 flex-row items-start gap-1.5', FIELD_ALIGN_ROW[align])}
                  >
                    {glyph}
                    {body}
                  </Animated.View>
                ) : null}
              </LayoutAnimationConfig>
              {!text && reserveSpace ? (
                <Text accessible={false} className="text-footnote" style={{ opacity: 0 }}>
                  {' '}
                </Text>
              ) : null}
            </View>
            {counterShown && count ? (
              <FieldCounter count={count} messages={messages} motion={override} testID={part('counter')} />
            ) : null}
          </>
        ) : null}
      </View>
    </Animated.View>
  );
}

/** The rolling counter: muted, amber near the limit, destructive at it. Hidden from screen readers. */
function FieldCounter({
  count,
  messages,
  motion,
  testID,
}: {
  count: FieldCount;
  messages: FieldMessages;
  motion?: MotionOverride;
  testID?: string;
}) {
  const ratio = count.max ? count.count / count.max : 0;
  const tone =
    count.max !== undefined && count.count >= count.max
      ? 'text-destructive'
      : ratio >= WARN_LIMIT
        ? 'text-warning'
        : 'text-muted-foreground';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <LayoutAnimationConfig skipEntering skipExiting>
        <SlotText
          text={messages.counter(count.count, count.max)}
          wrap={false}
          motion={motion}
          textClassName={cn('font-sans text-footnote', tone)}
        />
      </LayoutAnimationConfig>
    </View>
  );
}
