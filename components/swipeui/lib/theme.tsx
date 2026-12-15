// swipeui:theme@2.0.0
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { ScopedTheme, ScopedVariables, Uniwind, useCSSVariable, useUniwind } from 'uniwind';
import { MotionProvider } from '@/components/swipeui/lib/motion';
import type { MotionFeel } from '@/components/swipeui/lib/motion';
import { PresetHapticsContext, usePresetHaptics } from '@/components/swipeui/lib/haptics-context';
import type { PresetHaptics } from '@/components/swipeui/lib/haptics-context';

export type { PresetHaptics } from '@/components/swipeui/lib/haptics-context';
export type ThemeScheme = 'light' | 'dark' | 'system';
export type ResolvedScheme = Exclude<ThemeScheme, 'system'>;
export type ThemeVariables = Record<`--${string}`, string | number>;
export type ThemeOverrides = {
  all?: ThemeVariables;
  light?: ThemeVariables;
  dark?: ThemeVariables;
};

/** Default behavior accompanies CSS, not fonts or a runtime component package. */
export const PRESET_DEFAULTS: Record<string, { motion: MotionFeel; haptics: PresetHaptics }> = {
  cinema: { motion: 'snappy', haptics: 'rigid' },
  ride: { motion: 'smooth', haptics: 'light' },
  tempo: { motion: 'bouncy', haptics: 'soft' },
  cupertino: { motion: 'springy', haptics: 'light' },
  ink: { motion: 'smooth', haptics: 'light' },
};

export type ThemeState = {
  preset: string;
  scheme: ThemeScheme;
  resolvedScheme: ResolvedScheme;
  setPreset: (preset: string) => void;
  setScheme: (scheme: ThemeScheme) => void;
};
type ThemeContextValue = ThemeState & { basePreset: string; overrides: ThemeOverrides | undefined };
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);
type NativeTheme = ComponentProps<typeof ScopedTheme>['theme'];

export type ThemeMaterial = 'preset' | 'solid' | 'glass';
export type ThemeSurfaceRole =
  'action' | 'group' | 'field' | 'card' | 'menu' | 'sheet' | 'navigation' | 'feedback';
export type ThemeSurfaceTone = 'success' | 'destructive' | 'warning' | 'info';
/** Render over the authored fill, or use a light tint behind authored foreground. */
export type ThemeSurfaceTreatment = 'over-fill' | 'wash';
export type ThemeSurfaceRenderer = (
  role: ThemeSurfaceRole,
  radiusClass: string,
  tone?: ThemeSurfaceTone,
  treatment?: ThemeSurfaceTreatment,
) => ReactElement | null;

const MaterialContext = createContext<{
  material?: ThemeMaterial;
  renderSurface?: ThemeSurfaceRenderer;
} | null>(null);

/** Sets material for a subtree without switching its palette. */
export function ThemeMaterialScope({
  material,
  renderSurface,
  children,
}: {
  material?: ThemeMaterial;
  renderSurface?: ThemeSurfaceRenderer;
  children: ReactNode;
}) {
  const parent = useContext(MaterialContext);
  return (
    <MaterialContext.Provider
      value={{
        material: material ?? parent?.material,
        renderSurface: renderSurface ?? parent?.renderSurface,
      }}
    >
      {children}
    </MaterialContext.Provider>
  );
}

/** Carries a subtree’s resolved setting to a separate overlay host. */
export function useThemeMaterial() {
  const context = useContext(MaterialContext);
  const configured = useCSSVariable('--swipeui-material');
  const preference = context?.material;
  const material: ThemeMaterial =
    preference && preference !== 'preset' ? preference : configured === 'glass' ? 'glass' : 'solid';
  return { material, renderSurface: context?.renderSurface };
}

/** The component owns placement, radius, foreground and interaction. */
export function useThemeSurface(
  role: ThemeSurfaceRole,
  radiusClass: string,
  enabled = true,
  tone?: ThemeSurfaceTone,
  treatment?: ThemeSurfaceTreatment,
) {
  const { material, renderSurface } = useThemeMaterial();
  if (!enabled || material !== 'glass' || !renderSurface) return null;
  return treatment
    ? renderSurface(role, radiusClass, tone, treatment)
    : renderSurface(role, radiusClass, tone);
}

/** The CLI records the base name in CSS; a file without one is treated as the Ink default. */
function useBasePreset() {
  const value = useCSSVariable('--swipeui-base-preset');
  return typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value) ? value : 'ink';
}

/** Resolve only registered themes; a typo must not silently select a different palette. */
export function resolveThemeName(
  preset: string,
  scheme: ResolvedScheme,
  basePreset: string,
): NativeTheme {
  const name = preset === basePreset ? scheme : `${preset}-${scheme}`;
  if (!new Set<string>(Uniwind.themes).has(name))
    throw new Error(
      `Theme "${name}" is not registered. Run npx @swipeui/cli theme add ${preset} and restart Metro with --clear.`,
    );
  return name as NativeTheme;
}

/** Props seed local choices; changing a prop explicitly replaces the corresponding choice. */
function useChoice<T>(input: T) {
  const [choice, setChoice] = useState({ input, value: input });
  if (choice.input !== input) setChoice({ input, value: input });
  const setValue = useCallback((value: T) => setChoice({ input, value }), [input]);
  return [choice.input === input ? choice.value : input, setValue] as const;
}

/** Scheme-specific values win over `all`; native length overrides are stored as points. */
export function themeVariables(
  overrides: ThemeOverrides | undefined,
  scheme: ResolvedScheme,
): ThemeVariables {
  const values = { ...overrides?.all, ...overrides?.[scheme] };
  for (const [name, value] of Object.entries(values)) {
    if (
      !/^--[a-z][a-z0-9-]*$/.test(name) ||
      (typeof value !== 'string' && typeof value !== 'number') ||
      (typeof value === 'number' && !Number.isFinite(value))
    )
      throw new Error('Theme overrides need CSS variable names and finite numbers or strings.');
    if (
      Platform.OS !== 'web' &&
      /^--(?:radius|spacing|text)-/.test(name) &&
      typeof value === 'string' &&
      /^-?\d+(?:\.\d+)?px$/.test(value)
    )
      values[name as `--${string}`] = Number.parseFloat(value);
  }
  return values;
}

export type ThemeProviderProps = {
  children: ReactNode;
  /** Initial preset; subsequent choices belong to the app. @default the CSS base preset */
  preset?: string;
  /** Initial scheme. @default 'system' */
  scheme?: ThemeScheme;
  /** Base preset name for a hand-authored CSS file without CLI metadata. @default the CSS base preset */
  basePreset?: string;
  /** App motion character. @default the preset's feel */
  motion?: MotionFeel;
  /** Default haptic style; off disables all feedback. @default the preset's style */
  haptics?: PresetHaptics;
  /** Runtime values over the theme file; existing values are restored on cleanup. @default undefined */
  overrides?: ThemeOverrides;
  /** Override the file's material for this subtree. @default 'preset' */
  material?: ThemeMaterial;
  /** Optional decorative renderer for component-owned surface slots. */
  renderSurface?: ThemeSurfaceRenderer;
};

/** Coordinates Uniwind, motion and haptics. Persistence is the caller's responsibility. */
export function ThemeProvider({
  children,
  preset,
  scheme = 'system',
  basePreset: baseProp,
  motion,
  haptics,
  overrides,
  material,
  renderSurface,
}: ThemeProviderProps) {
  const cssBase = useBasePreset();
  const basePreset = baseProp ?? cssBase;
  const [selectedPreset, setPreset] = useChoice(preset ?? basePreset);
  const [selectedScheme, setScheme] = useChoice(scheme);
  const systemScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const resolvedScheme = selectedScheme === 'system' ? systemScheme : selectedScheme;
  const name = resolveThemeName(selectedPreset, resolvedScheme, basePreset);
  const defaults = PRESET_DEFAULTS[selectedPreset] ?? PRESET_DEFAULTS.ink;
  const parentHaptics = usePresetHaptics();
  const hapticStyle = parentHaptics === 'off' ? 'off' : (haptics ?? defaults?.haptics ?? 'light');
  const variables = useMemo(
    () => themeVariables(overrides, resolvedScheme),
    [overrides, resolvedScheme],
  );

  useEffect(() => {
    Uniwind.setTheme(
      selectedPreset === basePreset && selectedScheme === 'system' ? 'system' : name,
    );
  }, [name, selectedPreset, selectedScheme, basePreset]);

  useEffect(() => {
    if (Object.keys(variables).length === 0) return undefined;
    const previous: ThemeVariables = {};
    for (const variable of Object.keys(variables)) {
      const value = Uniwind.getCSSVariable(variable);
      if (typeof value !== 'string' && typeof value !== 'number')
        throw new Error(`Define ${variable} in the theme file before overriding it.`);
      previous[variable as `--${string}`] = value;
    }
    Uniwind.updateCSSVariables(name, variables);
    return () => Uniwind.updateCSSVariables(name, previous);
  }, [name, variables]);

  const value = useMemo(
    () => ({
      preset: selectedPreset,
      scheme: selectedScheme,
      resolvedScheme,
      setPreset,
      setScheme,
      basePreset,
      overrides,
    }),
    [selectedPreset, selectedScheme, resolvedScheme, setPreset, setScheme, basePreset, overrides],
  );
  return (
    <ThemeContext.Provider value={value}>
      <PresetHapticsContext.Provider value={hapticStyle}>
        <MotionProvider feel={motion ?? defaults?.motion ?? 'smooth'}>
          <ThemeMaterialScope material={material} renderSurface={renderSurface}>
            {children}
          </ThemeMaterialScope>
        </MotionProvider>
      </PresetHapticsContext.Provider>
    </ThemeContext.Provider>
  );
}

/** The provider owns custom-preset system tracking; base schemes also work without a provider. */
export function useTheme(): ThemeState {
  const context = useContext(ThemeContext);
  const basePreset = useBasePreset();
  const { theme, hasAdaptiveThemes } = useUniwind();
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const fallbackScheme = theme === 'dark' || String(theme).endsWith('-dark') ? 'dark' : 'light';
  const resolvedScheme = hasAdaptiveThemes ? system : fallbackScheme;
  const fallback = useMemo<ThemeState>(
    () => ({
      preset: basePreset,
      scheme: hasAdaptiveThemes ? 'system' : resolvedScheme,
      resolvedScheme,
      setPreset: (next) => Uniwind.setTheme(resolveThemeName(next, resolvedScheme, basePreset)),
      setScheme: (next) => Uniwind.setTheme(next),
    }),
    [basePreset, hasAdaptiveThemes, resolvedScheme],
  );
  return context ?? fallback;
}

export type ThemeScopeProps = {
  children: ReactNode;
  /** Installed preset for this subtree. @default the parent preset */
  preset?: string;
  /** Local scheme; system follows the device. @default the parent scheme */
  scheme?: ThemeScheme;
  /** Optional local motion character. @default the scoped preset's feel */
  motion?: MotionFeel;
};

/** Scopes themes and runtime overrides without mutating the app-wide Uniwind theme. */
export function ThemeScope({ children, preset, scheme, motion }: ThemeScopeProps) {
  const parent = useContext(ThemeContext);
  const fallback = useTheme();
  const cssBase = useBasePreset();
  const [selectedPreset, setPreset] = useChoice(preset ?? fallback.preset);
  const [selectedScheme, setScheme] = useChoice(scheme ?? fallback.scheme);
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const resolvedScheme = selectedScheme === 'system' ? system : selectedScheme;
  const basePreset = parent?.basePreset ?? cssBase;
  const name = resolveThemeName(selectedPreset, resolvedScheme, basePreset);
  const defaults = PRESET_DEFAULTS[selectedPreset] ?? PRESET_DEFAULTS.ink;
  const parentHaptics = usePresetHaptics();
  const variables = useMemo(
    () => themeVariables(parent?.overrides, resolvedScheme),
    [parent?.overrides, resolvedScheme],
  );
  const value = useMemo(
    () => ({
      preset: selectedPreset,
      scheme: selectedScheme,
      resolvedScheme,
      setPreset,
      setScheme,
      basePreset,
      overrides: parent?.overrides,
    }),
    [
      selectedPreset,
      selectedScheme,
      resolvedScheme,
      setPreset,
      setScheme,
      basePreset,
      parent?.overrides,
    ],
  );
  return (
    <ScopedTheme theme={name}>
      <ScopedVariables variables={variables}>
        <ThemeContext.Provider value={value}>
          <PresetHapticsContext.Provider
            value={parentHaptics === 'off' ? 'off' : (defaults?.haptics ?? 'light')}
          >
            <MotionProvider feel={motion ?? defaults?.motion ?? 'smooth'}>
              {children}
            </MotionProvider>
          </PresetHapticsContext.Provider>
        </ThemeContext.Provider>
      </ScopedVariables>
    </ScopedTheme>
  );
}
