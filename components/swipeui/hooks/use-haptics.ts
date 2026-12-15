// swipeui:use-haptics@1.1.0
import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { usePresetHaptics } from '@/components/swipeui/lib/haptics-context';

export type ImpactStyle = 'light' | 'medium' | 'heavy' | 'soft' | 'rigid';
export type NotificationType = 'success' | 'warning' | 'error';

/** What `useHaptics` returns. Every call is fire-and-forget and never throws. */
export type HapticsApi = {
  /** Whether feedback plays. */
  enabled: boolean;
  /** A light tick for changing a selection, such as switching tabs or segments. */
  selection: () => void;
  /**
   * A tap for pressing something.
   * @default the preset's style ('light' without a provider)
   */
  impact: (style?: ImpactStyle) => void;
  /** The outcome of a task, such as a purchase succeeding or failing. */
  notification: (type: NotificationType) => void;
};

const IMPACT: Record<ImpactStyle, Haptics.ImpactFeedbackStyle> = {
  light: Haptics.ImpactFeedbackStyle.Light,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  heavy: Haptics.ImpactFeedbackStyle.Heavy,
  soft: Haptics.ImpactFeedbackStyle.Soft,
  rigid: Haptics.ImpactFeedbackStyle.Rigid,
};

const NOTIFICATION: Record<NotificationType, Haptics.NotificationFeedbackType> = {
  success: Haptics.NotificationFeedbackType.Success,
  warning: Haptics.NotificationFeedbackType.Warning,
  error: Haptics.NotificationFeedbackType.Error,
};

function play(feedback: () => Promise<void>) {
  // Devices without a haptic engine reject; feedback is optional, so stay silent.
  feedback().catch(() => {});
}

/**
 * Haptic feedback with an off switch. Components pass their `haptics` prop
 * straight through, so buyers can turn feedback off per component.
 *
 * @param enabled Whether feedback plays.
 * @example
 * const haptics = useHaptics(props.haptics ?? true);
 * <Pressable onPress={() => { haptics.impact(); onPress?.(); }} />
 */
export function useHaptics(enabled = true): HapticsApi {
  const presetStyle = usePresetHaptics();
  const active = enabled && presetStyle !== 'off';
  const defaultStyle = presetStyle === 'off' ? 'light' : presetStyle;
  return useMemo(
    () => ({
      enabled: active,
      selection: () => {
        if (active) play(() => Haptics.selectionAsync());
      },
      impact: (style = defaultStyle) => {
        if (active) play(() => Haptics.impactAsync(IMPACT[style]));
      },
      notification: (type) => {
        if (active) play(() => Haptics.notificationAsync(NOTIFICATION[type]));
      },
    }),
    [active, defaultStyle],
  );
}
