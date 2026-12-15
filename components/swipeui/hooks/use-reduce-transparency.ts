// swipeui:use-reduce-transparency@1.0.0
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the user turned on Reduce Transparency (iOS Settings → Accessibility
 * → Display & Text Size). Glass and blur surfaces switch to a solid
 * `surface-elevated` background when it's on. It updates live, and it is
 * always false on Android, which has no such setting.
 *
 * @example
 * const reduceTransparency = useReduceTransparency();
 * const glass = Platform.OS === 'ios' && glassAvailable && !reduceTransparency;
 */
export function useReduceTransparency(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (active) setEnabled(value);
      })
      // Platforms without the setting reject or resolve false; treat both as off.
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      setEnabled,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return enabled;
}
