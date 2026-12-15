// swipeui:fab@2.0.4
import { useState } from 'react';
import { I18nManager, View, useWindowDimensions } from 'react-native';
import { textScale } from '@/components/swipeui/lib/tokens';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCSSVariable, useUniwind } from 'uniwind';
import { Button, BUTTON_ICON_SIZE, buttonColorVariables } from '@/components/swipeui/ui/button';
import type { ButtonProps, ButtonIcon } from '@/components/swipeui/ui/button';
import { Text } from '@/components/swipeui/ui/text';
import { cn } from '@/components/swipeui/lib/cn';
export { useFabScroll } from '@/components/swipeui/ui/use-fab';
export type FabProps = Omit<ButtonProps, 'children' | 'leadingIcon' | 'trailingIcon'> & {
  /** Decorative action node or themed render function. */
  icon: ButtonIcon;
  /** Extended action text; omit for icon only. @default undefined */
  label?: string;
  /** Required accessible action name. */
  accessibilityLabel: string;
  /** Scroll collapse/hide progress from useFabScroll, normalized 0–1. @default undefined */
  scrollProgress?: SharedValue<number>;
  /** Legacy hide progress. Providing it retains automatic hiding. @default undefined */
  hideProgress?: SharedValue<number>;
  /** Fold the label on scroll independently of hiding. @default true */
  collapseOnScroll?: boolean;
  /** Hide the complete control on scroll. @default true with legacy hideProgress, otherwise false */
  hideOnScroll?: boolean;
  /** Explicitly collapse the label independently of scroll. @default false */
  collapsed?: boolean;
  /** Optional safe placement; none leaves layout to caller. @default 'none' */
  placement?: 'none' | 'bottom-start' | 'bottom-end';
  /** Add device insets when placed. @default true */
  safeArea?: boolean;
  /** Distance from safe screen edges in points. @default 16 */
  edgeOffset?: number;
  /** Extra bottom clearance in points for a keyboard or navigation bar. @default 0 */
  bottomOffset?: number;
};
function FoldingLabel({
  label,
  progress,
  collapsed,
  motion,
  textClassName,
  testID,
}: {
  label: string;
  progress?: SharedValue<number>;
  collapsed: boolean;
  motion?: ButtonProps['motion'];
  textClassName?: string;
  testID?: string;
}) {
  const { reduced } = useMotion('layout', motion);
  const [width, setWidth] = useState(0);
  const style = useAnimatedStyle(() => {
    const p = collapsed ? 1 : Math.max(0, Math.min(1, progress?.get() ?? 0));
    const value = reduced ? Math.round(p) : p;
    return { width: width > 0 ? width * (1 - value) : undefined, opacity: 1 - value };
  });
  return (
    <Animated.View testID={testID} style={style} className="flex-row overflow-hidden">
      <View
        testID={testID ? `${testID}-measure` : undefined}
        className="shrink-0 ps-2"
        // Pin the natural width inside the clipping viewport. Collapsed layout cannot replace it.
        style={width > 0 ? { width, flexShrink: 0 } : undefined}
        onLayout={(e) => {
          const measured = e.nativeEvent.layout.width;
          if (Number.isFinite(measured) && measured > 0) setWidth((old) => old || measured);
        }}
      >
        <Text numberOfLines={1} ellipsizeMode="clip" className={textClassName}>
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}
/** Extended and icon actions share one mounted control; scroll folding and hiding are independent. */
export function Fab({
  icon,
  label,
  accessibilityLabel,
  scrollProgress,
  hideProgress,
  collapseOnScroll = true,
  hideOnScroll = hideProgress !== undefined,
  collapsed = false,
  placement = 'none',
  safeArea = true,
  edgeOffset = 16,
  bottomOffset = 0,
  size = 'lg',
  shape = 'pill',
  variant = 'solid',
  tone,
  className,
  style,
  testID,
  motion,
  textClassName,
  ...props
}: FabProps) {
  if (
    !Number.isFinite(edgeOffset) ||
    edgeOffset < 0 ||
    !Number.isFinite(bottomOffset) ||
    bottomOffset < 0
  )
    throw new RangeError('FAB offsets must be finite and nonnegative');
  const { reduced } = useMotion('layout', motion);
  const fontScale = textScale(useWindowDimensions().fontScale);
  const { theme } = useUniwind();
  const insets = useSafeAreaInsets();
  const source = hideProgress ?? scrollProgress;
  const slide = useAnimatedStyle(() => {
    const p = hideOnScroll ? Math.max(0, Math.min(1, source?.get() ?? 0)) : 0;
    return {
      opacity: 1 - (reduced ? Math.round(p) : p),
      transform: [{ translateY: reduced ? 0 : p * 96 }],
    };
  });
  const a11y = useAnimatedProps(() => {
    const hidden = hideOnScroll && (source?.get() ?? 0) >= 0.5;
    return {
      pointerEvents: hidden ? ('none' as const) : ('auto' as const),
      accessibilityElementsHidden: hidden,
      importantForAccessibility: hidden ? ('no-hide-descendants' as const) : ('auto' as const),
    };
  });
  const colors = buttonColorVariables({
    variant,
    tone,
    disabled: props.disabled,
    disabledStyle: props.disabledStyle,
  });
  const color = String(useCSSVariable(colors.label) ?? 'currentColor');
  const content = typeof icon === 'function' ? icon({ color, size: BUTTON_ICON_SIZE[size] }) : icon;
  const position =
    placement === 'none'
      ? undefined
      : {
          position: 'absolute' as const,
          bottom: edgeOffset + bottomOffset + (safeArea ? insets.bottom : 0),
          [placement === 'bottom-start' ? 'start' : 'end']:
            edgeOffset +
            (safeArea
              ? placement === 'bottom-start'
                ? I18nManager.isRTL
                  ? insets.right
                  : insets.left
                : I18nManager.isRTL
                  ? insets.left
                  : insets.right
              : 0),
        };
  return (
    <View
      testID={testID ? `${testID}-frame` : undefined}
      className={cn('self-start rounded-control', shape === 'pill' && 'rounded-full', className)}
      style={[position, style]}
    >
      <Animated.View
        testID={testID ? `${testID}-visibility` : undefined}
        animatedProps={a11y}
        style={slide}
        className={cn('rounded-control shadow-floating', shape === 'pill' && 'rounded-full')}
      >
        <Button
          {...props}
          testID={testID}
          accessibilityLabel={accessibilityLabel}
          size={size}
          shape={shape}
          variant={variant}
          tone={tone}
          motion={motion}
          textClassName={textClassName}
          className="px-0"
        >
          <View
            style={{ minWidth: { sm: 36, md: 44, lg: 52 }[size] }}
            className={cn(
              'items-center justify-center',
              size === 'lg' ? 'px-4' : 'px-2',
              I18nManager.isRTL ? 'flex-row-reverse' : 'flex-row',
            )}
          >
            {content}
            {label && (
              <FoldingLabel
                key={JSON.stringify([label, size, textClassName, fontScale, theme])}
                testID={testID ? `${testID}-label` : undefined}
                label={label}
                progress={collapseOnScroll ? scrollProgress : undefined}
                collapsed={collapsed}
                motion={motion}
                textClassName={textClassName}
              />
            )}
          </View>
        </Button>
      </Animated.View>
    </View>
  );
}
