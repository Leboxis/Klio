// swipeui:menu@1.8.1
export type MenuEngine = 'native' | 'javascript';
/** Native iOS owns opening/dismissal; Android exposes a controlled DropdownMenu. */
export const MENU_SUPPORT = {
  controlledOpen: {
    nativeIOS: false,
    nativeAndroid: true,
    javascript: true,
    note: 'SwiftUI has no programmatic open API; use javascript for controlled visibility.',
  },
  onOpenChange: {
    nativeIOS: false,
    nativeAndroid: true,
    javascript: true,
    note: 'SwiftUI does not expose complete opening/dismissal callbacks.',
  },
  motion: {
    nativeIOS: false,
    nativeAndroid: false,
    javascript: true,
    note: 'Native appearance and motion are system-owned.',
  },
  trigger: {
    nativeIOS: false,
    nativeAndroid: false,
    javascript: true,
    note: 'Native menus draw a text trigger; use javascript for a custom trigger or action icons.',
  },
  activation: {
    nativeIOS: true,
    nativeAndroid: true,
    javascript: true,
    note: 'Native tap uses Menu/DropdownMenu, long press uses ContextMenu/combinedClickable.',
  },
} as const;
/** Pure support diagnostics; messages contain option names, never caller content. */
export function unsupportedMenuProps(
  props: {
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: unknown;
    motion?: unknown;
    trigger?: unknown;
  },
  engine: MenuEngine,
  platform: string,
): string[] {
  if (engine === 'javascript') return [];
  const messages: string[] = [];
  if (platform === 'ios' && (props.open !== undefined || props.defaultOpen))
    messages.push(MENU_SUPPORT.controlledOpen.note);
  if (platform === 'ios' && props.onOpenChange !== undefined)
    messages.push(MENU_SUPPORT.onOpenChange.note);
  if (props.motion !== undefined) messages.push(MENU_SUPPORT.motion.note);
  if (props.trigger != null) messages.push(MENU_SUPPORT.trigger.note);
  return messages;
}
