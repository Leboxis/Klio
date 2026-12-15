// swipeui:use-controllable-state@1.0.0
import { useCallback, useState } from 'react';

export type ControllableStateOptions<T> = {
  /** The controlled value. When it is defined, the component follows it. */
  value: T | undefined;
  /** The starting value when uncontrolled. */
  defaultValue: T;
  /** Called with every new value, controlled or not. */
  onChange: ((value: T) => void) | undefined;
};

/**
 * State that works controlled (`value` + `onValueChange`) and uncontrolled
 * (`defaultValue`), like React Native's own inputs. Setting the current value
 * again doesn't call `onChange`.
 *
 * @example
 * const [checked, setChecked] = useControllableState({ value, defaultValue: false, onChange: onValueChange });
 */
export function useControllableState<T>({
  value,
  defaultValue,
  onChange,
}: ControllableStateOptions<T>): [T, (next: T) => void] {
  const [internal, setInternal] = useState(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : internal;

  const setValue = useCallback(
    (next: T) => {
      if (Object.is(next, current)) return;
      if (!controlled) setInternal(next);
      onChange?.(next);
    },
    [current, controlled, onChange],
  );

  return [current, setValue];
}
