// swipeui:copy-button@2.2.0
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { useAsyncAction } from '@/components/swipeui/hooks/use-async-action';

/** A supplied string, or a value created only after the user presses Copy. */
export type CopyValue = string | (() => string | Promise<string>);
/** Clipboard ownership and request lifetime, separate from the control's visual feedback. */
export function useCopyButton({
  value,
  disabled,
  minPending,
  resetAfter,
  clearClipboardAfter,
  onCopy,
  onError,
}: {
  value: CopyValue;
  disabled?: boolean;
  minPending: number;
  resetAfter: number;
  clearClipboardAfter: number;
  onCopy: () => void;
  onError: (error: unknown) => void;
}) {
  if (!Number.isFinite(clearClipboardAfter) || clearClipboardAfter < 0)
    throw new RangeError('clearClipboardAfter must be finite and non-negative.');
  const owner = useRef({ mounted: false, revision: 0 });
  const busy = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearSerial = useRef(0);
  const [resolution, setResolution] = useState<{ source: CopyValue; text?: string }>({
    source: value,
  });
  if (resolution.source !== value) setResolution({ source: value });
  const resolvedValue = resolution.source === value ? resolution.text : undefined;
  const cancelClear = useCallback(() => {
    clearSerial.current += 1;
    clearTimeout(clearTimer.current);
    clearTimer.current = undefined;
  }, []);
  const operation = useCallback(async () => {
    const revision = owner.current.revision;
    const requested = typeof value === 'function' ? value() : value;
    // Keep synchronous clipboard writes in the user activation when the value is already known.
    const text = typeof requested === 'string' ? requested : await requested;
    if (!owner.current.mounted || owner.current.revision !== revision)
      throw new Error('Copy request is no longer active.');
    if (typeof text !== 'string') throw new TypeError('Copy value must resolve to a string.');
    if (!(await Clipboard.setStringAsync(text)))
      throw new Error('The clipboard did not accept the text.');
    if (!owner.current.mounted || owner.current.revision !== revision) return text;
    cancelClear();
    if (clearClipboardAfter > 0) {
      const serial = clearSerial.current;
      clearTimer.current = setTimeout(() => {
        clearTimer.current = undefined;
        // Reading is opt-in through clearClipboardAfter. Never clear another value or a newer copy.
        void (async () => {
          const current = await Clipboard.getStringAsync();
          if (
            owner.current.mounted &&
            owner.current.revision === revision &&
            clearSerial.current === serial &&
            current === text
          )
            await Clipboard.setStringAsync('');
        })().catch(() => {}); // Best effort if platform read/write permission is unavailable.
      }, clearClipboardAfter);
    }
    return text;
  }, [cancelClear, clearClipboardAfter, value]);
  const action = useAsyncAction(operation, {
    minPending,
    resetAfter,
    onSuccess: (text) => {
      setResolution({ source: value, text });
      onCopy();
    },
    onError,
  });
  const reset = action.reset;
  const run = action.run;
  useEffect(() => {
    const lifetime = owner.current;
    lifetime.mounted = true;
    busy.current = false;
    reset();
    return () => {
      lifetime.mounted = false;
      lifetime.revision += 1;
      busy.current = false;
      cancelClear();
      reset();
    };
  }, [cancelClear, reset, value]);
  const copy = useCallback(() => {
    if (disabled || busy.current || !owner.current.mounted) return;
    busy.current = true;
    const revision = owner.current.revision;
    void run().finally(() => {
      if (owner.current.revision === revision) busy.current = false;
    });
  }, [run, disabled]);
  return { ...action, copy, resolvedValue };
}
