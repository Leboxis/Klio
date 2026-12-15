// swipeui:use-async-action@1.0.0
import { useCallback, useEffect, useRef, useState } from 'react';

/** The operation's visible lifecycle; components choose their own feedback. */
export type AsyncActionStatus = 'idle' | 'pending' | 'success' | 'error';
export type AsyncActionOptions<Result> = {
  /** Minimum visible pending time, in milliseconds. Content timing, not motion. @default 450 */
  minPending?: number;
  /** Milliseconds to keep success/error before returning to idle. @default undefined (no automatic reset) */
  resetAfter?: number;
  /** Called once for the latest successful run after minimum pending time. @default undefined */
  onSuccess?: (result: Result) => void;
  /** Called once for the latest failed run after minimum pending time. @default undefined */
  onError?: (error: unknown) => void;
};

/**
 * Runs synchronous or promise-returning work, with minimum pending time and latest-run wins.
 * `run` resolves the result on success, or undefined on failure, reset, unmount or a stale run.
 * Reset/unmount invalidate results; they do not abort the caller's underlying operation.
 * This hook owns no UI, motion, haptics or announcements.
 */
export function useAsyncAction<Args extends unknown[], Result>(
  handler: (...args: Args) => Result | Promise<Result>,
  { minPending = 450, resetAfter, onSuccess, onError }: AsyncActionOptions<Result> = {},
) {
  if (!Number.isFinite(minPending) || minPending < 0)
    throw new RangeError('useAsyncAction minPending must be finite and non-negative.');
  if (resetAfter !== undefined && (!Number.isFinite(resetAfter) || resetAfter < 0))
    throw new RangeError('useAsyncAction resetAfter must be finite and non-negative.');
  const [state, setState] = useState<{ status: AsyncActionStatus; error: unknown }>({
    status: 'idle',
    error: undefined,
  });
  const mounted = useRef(false);
  const serial = useRef(0);
  const waiters = useRef(new Map<ReturnType<typeof setTimeout>, () => void>());
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ handler, onSuccess, onError });
  useEffect(() => {
    latest.current = { handler, onSuccess, onError };
  }, [handler, onSuccess, onError]);
  const clearTimers = useCallback(() => {
    clearTimeout(resetTimer.current);
    resetTimer.current = undefined;
    for (const [timer, resolve] of waiters.current) {
      clearTimeout(timer);
      resolve();
    }
    waiters.current.clear();
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      serial.current += 1;
      clearTimers();
    };
  }, [clearTimers]);
  const reset = useCallback(() => {
    serial.current += 1;
    clearTimers();
    if (mounted.current) setState({ status: 'idle', error: undefined });
  }, [clearTimers]);
  const wait = useCallback(
    (milliseconds: number) =>
      new Promise<void>((resolve) => {
        if (milliseconds <= 0) {
          resolve();
          return;
        }
        const timer = setTimeout(() => {
          waiters.current.delete(timer);
          resolve();
        }, milliseconds);
        waiters.current.set(timer, resolve);
      }),
    [],
  );
  const run = useCallback(
    async (...args: Args): Promise<Result | undefined> => {
      if (!mounted.current) return undefined;
      const token = ++serial.current;
      clearTimers();
      const began = Date.now();
      setState({ status: 'pending', error: undefined });
      let outcome: { ok: true; result: Result } | { ok: false; error: unknown };
      try {
        outcome = { ok: true, result: await latest.current.handler(...args) };
      } catch (error) {
        outcome = { ok: false, error };
      }
      if (!mounted.current || token !== serial.current) return undefined;
      await wait(Math.max(0, minPending - (Date.now() - began)));
      if (!mounted.current || token !== serial.current) return undefined;
      setState(
        outcome.ok
          ? { status: 'success', error: undefined }
          : { status: 'error', error: outcome.error },
      );
      if (resetAfter !== undefined)
        resetTimer.current = setTimeout(() => {
          if (mounted.current && token === serial.current) reset();
        }, resetAfter);
      if (outcome.ok) {
        latest.current.onSuccess?.(outcome.result);
        return outcome.result;
      }
      latest.current.onError?.(outcome.error);
      return undefined;
    },
    [clearTimers, minPending, reset, resetAfter, wait],
  );
  return { ...state, run, reset };
}
