// swipeui:toast@5.1.3
import { useId, useState } from 'react';
import { Platform, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { Text } from '@/components/swipeui/ui/text';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { ToastIcon } from '@/components/swipeui/ui/toast-icon';
import { useMotionValue } from '@/components/swipeui/lib/use-motion-value';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
// Small painted offsets soften the glyphs on native too; transparent text shadows can vanish.
const BLUR_OFFSETS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
/** Measured text keeps the same wrapping column while expanding from a faded preview. */
export function ToastDetails({
  description,
  expandable,
  previewLines = 2,
  fade = true,
  blur = true,
  messages = { more: 'More details', less: 'Less details' },
  motion,
  onInteraction,
  testID,
}: {
  description: string;
  expandable?: boolean;
  previewLines?: number;
  fade?: boolean;
  blur?: boolean;
  messages?: { more: string; less: string };
  motion?: MotionOverride;
  onInteraction?: (active: boolean) => void;
  testID?: string;
}) {
  if (!Number.isInteger(previewLines) || previewLines < 1 || previewLines > 8)
    throw new RangeError('Toast previewLines must be between 1 and 8.');
  const [expanded, setExpanded] = useState(false);
  const [fullHeight, setFullHeight] = useState(0);
  const [previewHeight, setPreviewHeight] = useState(0);
  const gradientId = `toast-detail-${useId().replace(/:/g, '')}`;
  const [surface, foreground, muted] = useCSSVariable([
    '--color-card',
    '--color-foreground',
    '--color-muted-foreground',
  ]);
  const canExpand = Boolean(expandable && previewHeight && fullHeight > previewHeight + 1);
  const measured = fullHeight > 0 && previewHeight > 0;
  const target = canExpand && !expanded ? previewHeight : fullHeight;
  const height = useMotionValue(target, 'layout', motion);
  const clip = useAnimatedStyle(() =>
    measured ? { height: Math.max(Math.min(fullHeight, previewHeight), height.get()) } : {},
  );
  return (
    <View className="w-full min-w-0">
      {expandable ? (
        <>
          <Text
            className="absolute inset-x-0 top-0 text-subheadline opacity-0"
            testID={testID ? `${testID}-full-measure` : undefined}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            onLayout={
              Platform.OS === 'web'
                ? (event) => {
                    const { width, height } = event.nativeEvent.layout;
                    if (width > 0 && height > 0) setFullHeight(height);
                  }
                : undefined
            }
            onTextLayout={
              Platform.OS !== 'web'
                ? (event) => {
                    const last = event.nativeEvent.lines.at(-1);
                    if (last && last.height > 0) setFullHeight(last.y + last.height);
                    const preview =
                      event.nativeEvent.lines[
                        Math.min(previewLines, event.nativeEvent.lines.length) - 1
                      ];
                    if (preview && preview.height > 0) setPreviewHeight(preview.y + preview.height);
                  }
                : undefined
            }
          >
            {description}
          </Text>
          {Platform.OS === 'web' ? (
            <Text
              className="absolute inset-x-0 top-0 text-subheadline opacity-0"
              testID={testID ? `${testID}-measure` : undefined}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              onLayout={(event) => {
                if (event.nativeEvent.layout.height > 0)
                  setPreviewHeight(event.nativeEvent.layout.height);
              }}
            >
              {Array.from({ length: previewLines }, () => 'M').join('\n')}
            </Text>
          ) : null}
        </>
      ) : null}
      <Animated.View
        className="overflow-hidden"
        style={expandable ? clip : undefined}
        testID={testID ? `${testID}-clip` : undefined}
      >
        <Text
          className="text-subheadline text-muted-foreground"
          numberOfLines={expandable && !expanded && !measured ? previewLines : undefined}
          testID={testID}
        >
          {description}
        </Text>
        {canExpand && !expanded && (fade || blur) ? (
          <View
            className="absolute inset-x-0 bottom-0 overflow-hidden"
            style={{ height: previewHeight / previewLines }}
            pointerEvents="none"
            accessible={false}
            testID={testID ? `${testID}-fade` : undefined}
          >
            {blur ? (
              <View className="absolute inset-0 bg-card">
                {BLUR_OFFSETS.map(([x, y], index) => (
                  <Text
                    key={index}
                    className="absolute inset-x-0 text-subheadline"
                    accessible={false}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={{
                      top: -(previewHeight - previewHeight / previewLines) + y,
                      transform: [{ translateX: x }],
                      color: String(muted),
                      opacity: 0.22,
                    }}
                  >
                    {description}
                  </Text>
                ))}
              </View>
            ) : null}
            {fade ? (
              <Svg
                width="100%"
                height="100%"
                accessible={false}
                style={{ position: 'absolute', top: 0, left: 0 }}
              >
                <Defs>
                  <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={String(surface)} stopOpacity={0} />
                    <Stop offset="1" stopColor={String(surface)} stopOpacity={0.65} />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
              </Svg>
            ) : null}
          </View>
        ) : null}
      </Animated.View>
      {canExpand ? (
        <Pressable
          className="-mt-1 min-h-11 items-start justify-center self-start px-0"
          accessibilityLabel={expanded ? messages.less : messages.more}
          accessibilityState={{ expanded }}
          onFocus={() => onInteraction?.(true)}
          onBlur={() => onInteraction?.(false)}
          motion={motion}
          onPress={() => setExpanded(!expanded)}
        >
          <View className="flex-row items-center gap-2">
            <Text className="shrink text-footnote font-semibold">
              {expanded ? messages.less : messages.more}
            </Text>
            <ToastIcon kind={expanded ? 'up' : 'down'} color={String(foreground)} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
