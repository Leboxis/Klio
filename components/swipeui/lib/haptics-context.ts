// swipeui:theme@2.0.0
import { createContext, useContext } from 'react';

export type PresetHaptics = 'soft' | 'light' | 'rigid' | 'off';
/** Shared with use-haptics; the theme library never imports a native haptics package. */
export const PresetHapticsContext = createContext<PresetHaptics>('light');
export function usePresetHaptics() {
  return useContext(PresetHapticsContext);
}
