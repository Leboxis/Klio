// swipeui:sheet@1.8.1
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { I18nManager, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { withSpring } from 'react-native-reanimated';
import type { EntryExitAnimationFunction } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Sheet, SheetScrollView } from '@/components/swipeui/sheet/sheet';
import type { SheetSnapPoint } from '@/components/swipeui/sheet/sheet';
import { SheetHeader } from '@/components/swipeui/sheet/sheet-header';
import type { SheetHeaderMessages } from '@/components/swipeui/sheet/sheet-header';

export { SheetHeader, SheetTextButton } from '@/components/swipeui/sheet/sheet-header';
export type { SheetHeaderMessages, SheetHeaderProps } from '@/components/swipeui/sheet/sheet-header';
export {
  SHEET_GLYPH_INSET,
  SHEET_GROUP_GAP,
  SheetBadge,
  SheetFootnote,
  SheetGroup,
  SheetRow,
} from '@/components/swipeui/sheet/sheet-group';
export type { SheetRowProps } from '@/components/swipeui/sheet/sheet-group';
export { SHEET_ICONS, SheetGlyph } from '@/components/swipeui/sheet/sheet-icons';
export type { SheetGlyphProps, SheetGlyphShape, SheetIconName } from '@/components/swipeui/sheet/sheet-icons';
export { useSheetCloseThen } from '@/components/swipeui/sheet/use-sheet-close-then';

/** The body starts 26 below the header. */
const CONTENT_GAP = 26;
const EDGE = 16;
/** How far a page starts to the side before it slides in, and how faint. */
const PAGE_SLIDE = 48;
const PAGE_FADE = 0.6;

export type GroupedSheetProps = {
  /** Whether the sheet is showing. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The centred title, read as a heading. */
  title: string;
  /** A pushed page shows ‹, which calls this; the first page shows ✕, which closes the sheet. */
  onBack?: () => void;
  /** Something at the header's trailing end, such as a `SheetTextButton`. */
  trailing?: ReactNode;
  /**
   * A key for the page on show: a new key slides the page in from the trailing side, and the
   * first page (`rootPage`) comes back from the leading side, as a navigation stack does.
   * @default 'main'
   */
  page?: string;
  /** The first page's key. @default 'main' */
  rootPage?: string;
  /** Content pinned under the scrolling body, such as an Attach button. */
  footer?: ReactNode;
  /** Where the sheet rests. @default ['half', 'full'] */
  snapPoints?: readonly SheetSnapPoint[];
  /**
   * Rest at this one height instead, with the footer on the sheet's visible foot and the body
   * scrolling above it. The system lays a sheet's content out taller than a half-screen detent, so
   * a footer only shows at the foot of a height the sheet knows. The sheet also reaches over the
   * home indicator, so the content runs that much further.
   */
  height?: number;
  /** Replaces the header's words. @default English */
  messages?: SheetHeaderMessages;
  /** The page slide (`layout` role). @default the app feel */
  motion?: MotionOverride;
  /** Its pages' content: `SheetGroup`s of `SheetRow`s, `SheetFootnote`s. */
  children: ReactNode;
  /** The sheet gets `testID`; its header button `-close` or `-back`. */
  testID?: string;
};

/**
 * An iOS 26 grouped sheet: the platform sheet (iOS 26 floats it at the medium detent and gives it
 * the grabber), with a glass ✕ or ‹ at the top leading edge, a centred title and an optional
 * trailing control, over a scrolling body of grouped cards. Pushed pages slide in from the trailing
 * side and back from the leading side.
 *
 * @example
 * <GroupedSheet open={open} onOpenChange={setOpen} title="Display" page={page} onBack={page === 'main' ? undefined : () => setPage('main')}>
 *   <SheetGroup>
 *     <SheetRow title="Text size" value="Large" chevron onPress={() => setPage('text')} />
 *   </SheetGroup>
 * </GroupedSheet>
 */
export function GroupedSheet({
  open,
  onOpenChange,
  title,
  onBack,
  trailing,
  page = 'main',
  rootPage = 'main',
  footer,
  snapPoints = ['half', 'full'],
  height,
  messages,
  motion: override,
  children,
  testID,
}: GroupedSheetProps) {
  const { spring, reduced } = useMotion('layout', override);
  const insets = useSafeAreaInsets();
  // A pushed page slides in from the trailing side and the first page comes back from the
  // leading side, as a navigation stack does; the page the sheet opens on doesn't move.
  const [shown, setShown] = useState({ page, moved: false, back: false });
  if (shown.page !== page) setShown({ page, moved: true, back: page === rootPage });
  const side = (I18nManager.isRTL ? -1 : 1) * (shown.back ? -1 : 1);
  const slide = useMemo<EntryExitAnimationFunction | undefined>(
    () =>
      reduced
        ? undefined
        : () => {
            'worklet';
            return {
              initialValues: { opacity: PAGE_FADE, transform: [{ translateX: side * PAGE_SLIDE }] },
              animations: {
                opacity: withSpring(1, spring),
                transform: [{ translateX: withSpring(0, spring) }],
              },
            };
          },
    [reduced, side, spring],
  );
  const entering = shown.moved ? slide : undefined;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      label={title}
      snapPoints={height ? [height] : snapPoints}
      scrollable={!height}
      style={height ? { height: height + insets.bottom } : undefined}
      className="gap-0 px-0 pb-0 pt-0"
      header={
        <SheetHeader
          title={title}
          onBack={onBack}
          onClose={() => onOpenChange(false)}
          trailing={trailing}
          messages={messages}
          testID={testID}
        />
      }
      // At a known height the footer keeps clear of the home indicator the sheet reaches over.
      footer={
        footer && height ? <View style={{ paddingBottom: insets.bottom }}>{footer}</View> : footer
      }
      testID={testID}
    >
      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: CONTENT_GAP, paddingBottom: EDGE * 2 }}
      >
        <Animated.View key={page} entering={entering} className="gap-4">
          {children}
        </Animated.View>
      </SheetScrollView>
    </Sheet>
  );
}
