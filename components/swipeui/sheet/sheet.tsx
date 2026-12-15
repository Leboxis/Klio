// swipeui:sheet@1.8.1
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { MAX_FONT_SIZE_MULTIPLIER } from '@/components/swipeui/lib/tokens';
import type { ComponentProps, ComponentRef, ReactElement, ReactNode, RefObject } from 'react';
import type { StyleProp, TextInputProps, ViewStyle } from 'react-native';
import { BottomSheet, RNHostView } from '@expo/ui';
import type { SnapPoint } from '@expo/ui';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetModalProvider,
  BottomSheetScrollView,
  BottomSheetTextInput,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps, BottomSheetBackgroundProps } from '@gorhom/bottom-sheet';
import Animated, { ReduceMotion, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCSSVariable } from 'uniwind';
import { BlurView } from 'expo-blur';
import { interactiveDismissDisabled } from '@expo/ui/swift-ui/modifiers';
import { useReduceTransparency } from '@/components/swipeui/hooks/use-reduce-transparency';
import { focusOverlay, OverlayPortal } from '@/components/swipeui/lib/overlay-host';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useThemeSurface } from '@/components/swipeui/lib/theme';
import { cn } from '@/components/swipeui/lib/cn';
import { Text } from '@/components/swipeui/ui/text';
import { unsupportedSheetProps } from '@/components/swipeui/sheet/sheet-support';
import type { SheetEngine } from '@/components/swipeui/sheet/sheet-support';

export { SHEET_SUPPORT, unsupportedSheetProps } from '@/components/swipeui/sheet/sheet-support';
export type { SheetEngine, SheetSupport, SheetSupportedProp } from '@/components/swipeui/sheet/sheet-support';

/**
 * Where a sheet can rest: `half`, `full`, a percentage of the screen such as
 * `'40%'`, or a height in points.
 */
export type SheetSnapPoint = 'half' | 'full' | `${number}%` | number;

export type SheetProps = {
  /** Whether the sheet is showing (controlled). */
  open?: boolean;
  /**
   * Whether the sheet starts open (uncontrolled).
   * @default false
   */
  defaultOpen?: boolean;
  /** Called when the sheet opens or is dismissed, including by a swipe or the back button. */
  onOpenChange?: (open: boolean) => void;
  /**
   * `native` presents the platform's own sheet through `@expo/ui` (SwiftUI on
   * iOS, Material 3 on Android). `gorhom` draws it in JavaScript with
   * `@gorhom/bottom-sheet`, for custom snap behaviour, keyboard handling and
   * snap events. See `SHEET_SUPPORT` for what each supports.
   * @default 'native'
   */
  engine?: SheetEngine;
  /** Choose a themed edge-attached sheet or an inset system sheet. Omit for existing platform defaults. */
  presentation?: 'attached' | 'detached';
  /** Treatment behind an attached sheet. @default 'dim' */
  backdropStyle?: 'dim' | 'blur';
  /** Strength of the blur behind the sheet. @default 45 */
  blurIntensity?: number;
  /** Android view containing the content behind the sheet. */
  blurTarget?: ComponentProps<typeof BlurView>['blurTarget'];
  /** Where accessibility focus returns after dismissal. */
  returnFocusRef?: RefObject<ComponentRef<typeof View> | null>;

  /** Overlay spring override for gorhom; native uses platform motion. @default the app feel */
  motion?: MotionOverride;
  /** Where the sheet can rest, smallest first. Leave it out to fit the content. */
  snapPoints?: readonly SheetSnapPoint[];
  /**
   * Size a detached sheet to its content instead of half the screen, so it holds only the content
   * and its padding. Detached without `snapPoints` only. @default false
   */
  fitContent?: boolean;
  /** Gives SheetScrollView a bounded body between explicit snap points. @default false */
  scrollable?: boolean;
  /** The snap point the sheet opens at. `gorhom` only. */
  initialSnapIndex?: number;
  /**
   * Whether a swipe down, a tap outside or the back button closes the sheet.
   * @default true
   */
  dismissible?: boolean;
  /**
   * Shows the drag handle at the top.
   * @default true
   */
  showHandle?: boolean;
  /**
   * Dims the screen behind the sheet.
   * @default true
   */
  backdrop?: boolean;
  /** How the sheet moves for the keyboard. `gorhom` only. */
  keyboardBehavior?: 'interactive' | 'extend' | 'fillParent';
  /** Called with the snap point index after the sheet settles. `gorhom` only. */
  onSnapChange?: (index: number) => void;
  /** A heading at the top of the sheet, read as a header by screen readers. */
  title?: string;
  /** The sheet's name for screen readers when it has no visible `title`. */
  label?: string;
  /**
   * Compatibility prop; sheets now use only the drag handle. @deprecated
   * @default false
   */
  closeButton?: boolean;
  /** Compatibility prop retained with closeButton. @deprecated */
  closeLabel?: string;
  /** Fixed content above the scrolling body. */
  header?: ReactNode;
  /** Fixed content below the scrolling body. */
  footer?: ReactNode;
  children?: ReactNode;
  /** Classes merged over the content container. */
  className?: string;
  /** Style escape hatch for the content container. */
  style?: StyleProp<ViewStyle>;
  /** The content gets `testID`; the native sheet `${testID}-sheet`. */
  testID?: string;
};

const SheetEngineContext = createContext<SheetEngine>('native');

/**
 * Hosts `gorhom` sheets above the rest of the app. Put it once near the root,
 * inside `GestureHandlerRootView` and `SafeAreaProvider`. Native sheets don't
 * need it.
 *
 * @example
 * <GestureHandlerRootView style={{ flex: 1 }}>
 *   <SheetProvider>
 *     <Stack />
 *   </SheetProvider>
 * </GestureHandlerRootView>
 */
export function SheetProvider({ children }: { children: ReactNode }) {
  return <BottomSheetModalProvider>{children}</BottomSheetModalProvider>;
}

/**
 * A scroll view that scrolls inside the sheet and hands the drag back to the
 * sheet at its top edge, with either engine.
 */
export function SheetScrollView({
  children,
  ...props
}: ComponentProps<typeof ScrollView> & { children: ReactNode }) {
  const engine = useContext(SheetEngineContext);
  return engine === 'gorhom' ? (
    <BottomSheetScrollView showsVerticalScrollIndicator={false} {...props}>
      {children}
    </BottomSheetScrollView>
  ) : (
    <ScrollView showsVerticalScrollIndicator={false} nestedScrollEnabled {...props}>
      {children}
    </ScrollView>
  );
}

/** Text input that participates in the sheet’s keyboard movement. */
export function SheetTextInput(props: TextInputProps) {
  const engine = useContext(SheetEngineContext);
  return engine === 'gorhom' ? (
    <BottomSheetTextInput maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.text} {...props} />
  ) : (
    <TextInput maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER.text} {...props} />
  );
}

function nativeSnapPoint(point: SheetSnapPoint): SnapPoint {
  if (point === 'half' || point === 'full') return point;
  if (typeof point === 'number') return { height: point };
  return { fraction: Number.parseFloat(point) / 100 };
}

function gorhomSnapPoint(point: SheetSnapPoint): string | number {
  if (point === 'half') return '50%';
  if (point === 'full') return '100%';
  return point;
}

type EngineProps = Omit<SheetProps, 'open' | 'defaultOpen' | 'onOpenChange' | 'engine'> & {
  open: boolean;
  onClose: () => void;
  background: string;
  handle: string;
  /** Hairline along a solid sheet's top edge, so it never blends into a canvas of the same colour. */
  edge: string;
  /** Colour of the soft shadow a solid sheet casts upward. */
  shade: string;
  content: React.ReactElement;
  /** The themed glass layer, drawn behind the whole sheet (handle included), or null for solid. */
  surface: ReactElement | null;
};

/** iOS 26 draws its system sheets in Liquid Glass when the sheet keeps its own background. */
function systemGlassSheet() {
  return Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 26;
}

function NativeSheet({
  open,
  onClose,
  snapPoints,
  dismissible = true,
  showHandle = true,
  backdrop = true,
  backdropStyle,
  blurIntensity = 45,
  blurTarget,
  background,
  presentation,
  fitContent = false,
  content,
  surface,
  testID,
}: EngineProps) {
  const reduce = useReduceTransparency();
  // A fitted detached sheet hands the system no detents, so it sizes itself to the content.
  const fitted = presentation === 'detached' && fitContent && !snapPoints?.length;
  const behind =
    presentation === 'detached' &&
    backdrop &&
    backdropStyle === 'blur' &&
    !reduce &&
    (Platform.OS !== 'android' || (Number(Platform.Version) >= 31 && blurTarget != null));
  return (
    <>
      {behind ? (
        <OverlayPortal open={open} modal={false} placement="free">
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <BlurView
              style={StyleSheet.absoluteFill}
              intensity={blurIntensity}
              blurTarget={blurTarget}
              blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
            />
          </View>
        </OverlayPortal>
      ) : null}
      <BottomSheet
        isPresented={open}
        onDismiss={onClose}
        snapPoints={
          snapPoints?.map(nativeSnapPoint) ??
          (presentation === 'detached' && !fitted ? ['half'] : undefined)
        }
        showDragIndicator={showHandle}
        contentPadding={0}
        // Glass hands the whole sheet to the system material on iOS 26, so the glass reaches every
        // edge of the native sheet; elsewhere the theme colour is the solid fallback.
        containerColor={
          (presentation === 'detached' && Platform.OS === 'web') || (surface && systemGlassSheet())
            ? undefined
            : background
        }
        modifiers={
          presentation === 'detached' && Platform.OS === 'ios' && !dismissible
            ? [interactiveDismissDisabled()]
            : undefined
        }
        shouldDismissOnBackPress={dismissible}
        shouldDismissOnClickOutside={dismissible}
        // Android only: a transparent scrim still blocks touches behind the sheet.
        scrimColor={backdrop ? undefined : 'transparent'}
        testID={testID ? `${testID}-sheet` : undefined}
      >
        <RNHostView
          matchContents={
            !snapPoints?.length && (presentation !== 'detached' || fitted)
              ? { vertical: true }
              : false
          }
        >
          {content}
        </RNHostView>
      </BottomSheet>
    </>
  );
}

function BlurBackdrop({
  animatedIndex,
  style,
  dismissible,
  scrim,
  intensity,
  blurTarget,
  onClose,
}: BottomSheetBackdropProps & {
  dismissible: boolean;
  scrim?: string;
  intensity: number;
  blurTarget?: SheetProps['blurTarget'];
  onClose: () => void;
}) {
  const animated = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, animatedIndex.get() + 1)),
  }));
  return (
    <Animated.View
      style={[style, animated]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <BlurView
        style={StyleSheet.absoluteFill}
        intensity={intensity}
        blurTarget={blurTarget}
        blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: scrim, opacity: 0.45 }]} />
      <Pressable
        accessible={false}
        style={StyleSheet.absoluteFill}
        onPress={dismissible ? onClose : undefined}
      />
    </Animated.View>
  );
}

function GorhomSheet({
  motion: override,
  open,
  onClose,
  snapPoints,
  scrollable = false,
  initialSnapIndex,
  dismissible = true,
  showHandle = true,
  backdrop = true,
  backdropStyle = 'dim',
  blurIntensity = 45,
  blurTarget,
  keyboardBehavior,
  onSnapChange,
  background,
  handle,
  edge,
  shade,
  content,
  surface,
  title,
  label,
}: EngineProps) {
  const ref = useRef<BottomSheetModal>(null);
  // Sheets open on the select role: a little quicker than overlays, so a picker feels at hand.
  const motion = useMotion('select', override);
  const radius = Number.parseFloat(String(useCSSVariable('--radius-sheet') ?? ''));
  const insets = useSafeAreaInsets();
  const presented = useRef(false);
  const reducedTransparency = useReduceTransparency();
  const scrim = useCSSVariable('--color-scrim');
  const canBlur =
    backdropStyle === 'blur' &&
    !reducedTransparency &&
    (Platform.OS !== 'android' || (Number(Platform.Version) >= 31 && blurTarget != null));

  // Dismissing a gorhom modal that was never presented leaves it unable to present (it never
  // mounts), so a sheet that starts closed only dismisses after it has been shown.
  useEffect(() => {
    if (open) {
      presented.current = true;
      ref.current?.present();
    } else if (presented.current) {
      presented.current = false;
      ref.current?.dismiss();
    }
  }, [open]);

  // gorhom's modal doesn't listen for Android's back button; native sheets do. (No back button on the web.)
  useEffect(() => {
    if (!open || !dismissible || Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [open, dismissible, onClose]);

  // The glass sits in gorhom's background slot so it spans the handle and the bottom inset, not
  // just the content. The surface is a pure render of fixed arguments, so the slot is rebuilt only
  // when glass turns on or off, never per render (which would remount the native glass view).
  const glass = surface !== null;
  const backgroundComponent = useMemo(() => {
    if (!surface) return undefined;
    const layer = surface;
    return function SheetGlassBackground({ style }: BottomSheetBackgroundProps) {
      return (
        <View pointerEvents="none" style={style}>
          {layer}
        </View>
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glass]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) =>
      canBlur ? (
        <BlurBackdrop
          {...props}
          dismissible={dismissible}
          scrim={typeof scrim === 'string' ? scrim : undefined}
          intensity={blurIntensity}
          blurTarget={blurTarget}
          onClose={onClose}
        />
      ) : (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          pressBehavior={dismissible ? 'close' : 'none'}
        />
      ),
    [blurIntensity, blurTarget, canBlur, dismissible, onClose, scrim],
  );

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={snapPoints?.map(gorhomSnapPoint)}
      enableDynamicSizing={snapPoints === undefined}
      index={initialSnapIndex ?? 0}
      enablePanDownToClose={dismissible}
      enableOverDrag={false}
      onDismiss={() => {
        presented.current = false;
        onClose();
      }}
      onChange={
        onSnapChange
          ? (index) => {
              if (index >= 0) onSnapChange(index);
            }
          : undefined
      }
      accessibilityLabel={title ?? label}
      keyboardBehavior={keyboardBehavior}
      handleComponent={showHandle ? undefined : null}
      backdropComponent={backdrop ? renderBackdrop : undefined}
      backgroundComponent={backgroundComponent}
      backgroundStyle={{
        backgroundColor: background,
        // A theme can define the radius as a CSS expression the web can't parse; leave it to the sheet then.
        borderRadius: Number.isFinite(radius) ? radius : undefined,
        // A solid sheet over a canvas of the same colour (white on white, near-black on black,
        // or with no dim behind it) still reads as a raised layer: a hairline along its top and
        // sides and a soft upward shadow. Glass carries its own edge.
        ...(surface
          ? null
          : {
              borderColor: edge,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderLeftWidth: StyleSheet.hairlineWidth,
              borderRightWidth: StyleSheet.hairlineWidth,
              shadowColor: shade,
              shadowOffset: { width: 0, height: -2 },
              shadowOpacity: 0.45,
              shadowRadius: 16,
              elevation: 16,
            }),
      }}
      animationConfigs={motion.spring}
      handleIndicatorStyle={{ backgroundColor: handle }}
      topInset={insets.top}
      overrideReduceMotion={motion.reduced ? ReduceMotion.Always : ReduceMotion.System}
    >
      {scrollable && snapPoints?.length ? (
        // A static content view also registers itself as the active scrollable.
        // Leave registration to SheetScrollView in a bounded, scrolling sheet.
        <View className="min-h-0 flex-1" style={{ paddingBottom: insets.bottom }}>
          {content}
        </View>
      ) : (
        <BottomSheetView style={{ paddingBottom: insets.bottom }}>{content}</BottomSheetView>
      )}
    </BottomSheetModal>
  );
}

/**
 * Present compact tasks and scrolling content from the bottom of the screen.
 * Use `open` and `onOpenChange` for controlled visibility. Place one
 * `SheetProvider` inside the gesture root for attached sheets.
 *
 * @example
 * const [open, setOpen] = useState(false);
 * <Button onPress={() => setOpen(true)}>Filters</Button>
 * <Sheet open={open} onOpenChange={setOpen} title="Filters" snapPoints={['half', 'full']}>
 *   <FilterList />
 * </Sheet>
 */
export function Sheet({
  open,
  defaultOpen = false,
  onOpenChange,
  engine: legacyEngine = 'native',
  presentation,
  returnFocusRef,
  title,
  label,
  header,
  footer,
  children,
  className,
  style,
  testID,
  ...props
}: SheetProps) {
  const [isOpen, setOpen] = useControllableState({
    value: open,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const engine =
    presentation === 'detached' ? 'native' : presentation === 'attached' ? 'gorhom' : legacyEngine;
  const onClose = useCallback(() => setOpen(false), [setOpen]);
  const wasOpen = useRef(false);
  useEffect(() => {
    const closing = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (closing && returnFocusRef) {
      const frame = requestAnimationFrame(() => focusOverlay(returnFocusRef));
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [isOpen, returnFocusRef]);
  // Sheets are a raised layer, so they take the popover role (lifted above the canvas in dark
  // schemes) in both presentations.
  const [background, handle, edge, shade] = useCSSVariable([
    '--color-popover',
    '--color-muted-foreground',
    '--color-border',
    '--color-scrim',
  ]);

  const warnings = unsupportedSheetProps(props, engine, Platform.OS);
  const warningKey = warnings.map((warning) => warning.prop).join(',');
  useEffect(() => {
    if (!__DEV__ || warningKey === '') return;
    for (const warning of unsupportedSheetProps(props, engine, Platform.OS)) {
      console.warn(
        `Sheet: "${warning.prop}" isn't supported by the ${engine} engine here. ${warning.note}`,
      );
    }
    // Warn once per combination, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, warningKey]);

  const surface = useThemeSurface(
    'sheet',
    'rounded-none rounded-t-sheet',
    // Not gated on `open`: the glass must stay through the dismiss animation instead of
    // flipping to solid as the sheet slides away. Nothing mounts while the sheet is closed.
    Platform.OS !== 'web',
  );
  const content = (
    <SheetEngineContext.Provider value={engine}>
      <View
        accessibilityViewIsModal
        accessibilityLabel={title ? undefined : label}
        onAccessibilityEscape={props.dismissible === false ? undefined : onClose}
        className={cn(
          'relative gap-3 px-4 pb-4 pt-2',
          props.scrollable && props.snapPoints?.length && 'min-h-0 flex-1',
          className,
        )}
        style={style}
        testID={testID}
      >
        {title ? (
          <Text variant="headline" accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {header ? <View className="shrink-0">{header}</View> : null}
        {props.scrollable ? <View className="min-h-0 flex-1">{children}</View> : children}
        {footer ? <View className="shrink-0">{footer}</View> : null}
      </View>
    </SheetEngineContext.Provider>
  );

  const engineProps: EngineProps = {
    ...props,
    presentation,
    title,
    label,
    open: isOpen,
    onClose,
    background: surface && engine === 'gorhom' ? 'transparent' : String(background ?? ''),
    handle: String(handle ?? ''),
    edge: String(edge ?? 'transparent'),
    shade: String(shade ?? 'transparent'),
    content,
    surface,
    testID,
  };
  return engine === 'gorhom' ? <GorhomSheet {...engineProps} /> : <NativeSheet {...engineProps} />;
}
