// swipeui:icon-button@2.1.0
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
/** Shared selection intent; controlled owners remain authoritative. */
export function useIconButton({
  selected,
  defaultSelected = false,
  onSelectedChange,
  toggle,
  disabled,
  haptics = true,
}: {
  selected?: boolean;
  defaultSelected?: boolean;
  onSelectedChange?: (value: boolean) => void;
  toggle: boolean;
  disabled?: boolean;
  haptics?: boolean;
}) {
  const [value, setValue] = useControllableState({
    value: selected,
    defaultValue: defaultSelected,
    onChange: onSelectedChange,
  });
  const feedback = useHaptics(haptics);
  const activate = () => {
    if (disabled) return;
    if (toggle) {
      setValue(!value);
      feedback.selection();
    } else feedback.impact();
  };
  return { selected: value, activate };
}
