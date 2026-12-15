// swipeui:sheet@1.8.1
import { useCallback, useEffect, useRef } from 'react';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

/**
 * Closes a sheet, then runs `action` once the sheet has slid away, so what the action changes (a
 * pick, an attachment, the camera) appears after the sheet has gone. The system sheet reports no end
 * to its exit, so this waits the overlay role's exit time, which follows the motion feel.
 */
export function useSheetCloseThen(onOpenChange: (open: boolean) => void, motion?: MotionOverride) {
  const { exit } = useMotion('overlay', motion);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback(
    (action?: () => void) => {
      onOpenChange(false);
      clearTimeout(timer.current);
      if (action) timer.current = setTimeout(action, exit.duration);
    },
    [onOpenChange, exit.duration],
  );
}
