// swipeui:sheet@1.8.1
import type { Platform } from 'react-native';

/** The engines behind `Sheet`. */
export type SheetEngine = 'native' | 'gorhom';

/** Where a feature works: everywhere, nowhere, or on one platform only. */
export type SheetSupport = 'yes' | 'no' | 'ios' | 'android';

/** The props whose support differs between engines, with what each engine does. */
export const SHEET_SUPPORT = {
  motion: {
    native: 'no',
    gorhom: 'yes',
    note: 'Native sheets use platform animation and accessibility settings; use gorhom for a custom motion feel.',
  },
  snapPoints: {
    native: 'yes',
    gorhom: 'yes',
    note: 'Native sheets on Android rest at half or full only; other points snap to the nearest.',
  },
  initialSnapIndex: {
    native: 'no',
    gorhom: 'yes',
    note: 'Native sheets open at their first snap point.',
  },
  dismissible: {
    native: 'android',
    gorhom: 'yes',
    note: 'An iOS native sheet can always be swiped down; `dismissible={false}` only blocks the back button and outside taps on Android.',
  },
  backdrop: {
    native: 'android',
    gorhom: 'yes',
    note: 'iOS always dims behind a native sheet; Android can make the scrim transparent.',
  },
  keyboardBehavior: {
    native: 'no',
    gorhom: 'yes',
    note: 'Native sheets move for the keyboard on their own.',
  },
  onSnapChange: {
    native: 'no',
    gorhom: 'yes',
    note: 'Native sheets only report being dismissed.',
  },
} as const satisfies Record<string, { native: SheetSupport; gorhom: SheetSupport; note: string }>;

export type SheetSupportedProp = keyof typeof SHEET_SUPPORT;

/** The props whose value means "turn this on", so `dismissible={true}` never warns. */
type SheetPropValues = {
  motion?: unknown;
  snapPoints?: unknown;
  initialSnapIndex?: number;
  dismissible?: boolean;
  backdrop?: boolean;
  keyboardBehavior?: unknown;
  onSnapChange?: unknown;
};

function isUsed(prop: SheetSupportedProp, props: SheetPropValues): boolean {
  if (prop === 'dismissible') return props.dismissible === false;
  if (prop === 'backdrop') return props.backdrop === false;
  return props[prop] !== undefined;
}

function supported(support: SheetSupport, platform: typeof Platform.OS): boolean {
  return support === 'yes' || support === platform;
}

/**
 * The props this sheet sets that its engine can't honour on this platform,
 * each with the reason. `Sheet` logs them once in development.
 */
export function unsupportedSheetProps(
  props: SheetPropValues,
  engine: SheetEngine,
  platform: typeof Platform.OS,
): { prop: SheetSupportedProp; note: string }[] {
  return (Object.keys(SHEET_SUPPORT) as SheetSupportedProp[])
    .filter((prop) => isUsed(prop, props) && !supported(SHEET_SUPPORT[prop][engine], platform))
    .map((prop) => ({ prop, note: SHEET_SUPPORT[prop].note }));
}
