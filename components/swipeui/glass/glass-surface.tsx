// swipeui:glass-surface@1.1.1
import { useMemo } from 'react';
import type { ComponentRef, RefObject } from 'react';
import { Platform, View } from 'react-native';
import type { ViewProps } from 'react-native';
import { BlurView } from 'expo-blur';
import {
  GlassView,
  GlassContainer,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import { useCSSVariable, useUniwind, withUniwind } from 'uniwind';
import { useReduceTransparency } from '@/components/swipeui/hooks/use-reduce-transparency';
import { cn } from '@/components/swipeui/lib/cn';

// Map only `className`. Uniwind's automatic mapping treats every prop ending in `Style` as a
// style and wraps it in an array, so `glassEffectStyle` reached iOS as `[undefined, 'regular']`,
// the native module rejected it and no glass was drawn.
const StyledGlassView = withUniwind(GlassView, { style: { fromClassName: 'className' } });

/** The surface a glass bar can draw. */
export type GlassMaterial = 'glass' | 'blur' | 'opaque';

/** What decides the material, gathered so the choice can be tested on its own. */
export type GlassMaterialInput = {
  requested: GlassMaterial | 'auto';
  /** iOS 26+ with both expo-glass-effect checks passing. */
  glassSupported: boolean;
  /** The system's Reduce Transparency setting. */
  reduceTransparency: boolean;
  platform: typeof Platform.OS;
  /** Android only blurs content inside a `BlurTargetView`. */
  hasBlurTarget: boolean;
};

/**
 * The material a glass bar draws: Liquid Glass where supported, then blur
 * where it really blurs, then the opaque `surface-elevated` fallback. Reduce
 * Transparency always wins, and a forced material still falls back when the
 * device can't draw it.
 */
export function resolveGlassMaterial({
  requested,
  glassSupported,
  reduceTransparency,
  platform,
  hasBlurTarget,
}: GlassMaterialInput): GlassMaterial {
  if (reduceTransparency || requested === 'opaque') return 'opaque';
  const blurWorks = platform === 'ios' || (platform === 'android' && hasBlurTarget);
  if (requested !== 'blur' && glassSupported) return 'glass';
  return blurWorks ? 'blur' : 'opaque';
}

/** Liquid Glass needs iOS 26 and the runtime API; early iOS 26 betas lack the API and crash. */
function useGlassSupported(): boolean {
  return useMemo(
    () => Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable(),
    [],
  );
}

export type GlassSurfaceProps = ViewProps & {
  /** Preferred material; unsupported choices fall back. @default 'auto' */
  material?: GlassMaterial | 'auto';
  /** Native glass style. @default 'regular' */
  glassStyle?: 'regular' | 'clear';
  /** Enables native touch feedback. @default false */
  isInteractive?: boolean;
  /**
   * Washes native glass with the `glass-tint` token. The token is mostly opaque, so a tinted
   * surface reads as a flat panel; leave it off for the clear, refracting Liquid Glass look.
   * @default false
   */
  tinted?: boolean;
  /** Android requires a BlurTargetView ref for real blur. */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  /** Blur strength. @default 60 */
  blurIntensity?: number;
  /** Token classes on the surface. */
  className?: string;
};

/** Shared native material policy; accessibility always overrides a requested material. */
export function useGlassMaterial(
  material: GlassMaterial | 'auto' = 'auto',
  hasBlurTarget = false,
): GlassMaterial {
  const glassSupported = useGlassSupported();
  const reduceTransparency = useReduceTransparency();
  return resolveGlassMaterial({
    requested: material,
    glassSupported,
    reduceTransparency,
    platform: Platform.OS,
    hasBlurTarget,
  });
}

/**
 * Native Liquid Glass, functioning blur, or an opaque token surface.
 * Native glass is untinted by default, like the system's bars, so it refracts what scrolls under it.
 * No implicit padding or safe-area inset. Never fade native glass or its ancestors.
 * @example <GlassSurface className="rounded-card p-4"><Text>Now playing</Text></GlassSurface>
 */
export function GlassSurface({
  material: requested = 'auto',
  glassStyle = 'regular',
  isInteractive = false,
  tinted = false,
  blurTarget,
  blurIntensity = 60,
  className,
  style,
  children,
  ...props
}: GlassSurfaceProps) {
  const material = useGlassMaterial(requested, blurTarget !== undefined);
  const tint = useCSSVariable('--color-glass-tint');
  const { theme } = useUniwind();
  const scheme = theme === 'dark' || String(theme).endsWith('-dark') ? 'dark' : 'light';
  if (material === 'glass')
    return (
      <StyledGlassView
        {...props}
        glassEffectStyle={glassStyle}
        isInteractive={isInteractive}
        colorScheme={scheme}
        tintColor={tinted && typeof tint === 'string' ? tint : undefined}
        className={cn('rounded-card', className)}
        style={style}
      >
        {children}
      </StyledGlassView>
    );
  if (material === 'blur')
    return (
      <View
        {...props}
        className={cn('overflow-hidden rounded-card border border-border', className)}
        style={style}
      >
        <BlurView
          intensity={blurIntensity}
          tint={scheme}
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
          pointerEvents="none"
        />
        {children}
      </View>
    );
  return (
    <View
      {...props}
      className={cn(
        'rounded-card border border-border bg-surface-elevated shadow-floating',
        className,
      )}
      style={style}
    >
      {children}
    </View>
  );
}

export type GlassSurfaceGroupProps = ViewProps & {
  /** Distance at which neighboring glass surfaces merge. */
  spacing?: number;
};

/** Merging group on supported iOS; an ordinary layout View for all fallbacks. */
export function GlassSurfaceGroup({ spacing, ...props }: GlassSurfaceGroupProps) {
  const material = useGlassMaterial();
  return material === 'glass' ? (
    <GlassContainer {...props} spacing={spacing} />
  ) : (
    <View {...props} />
  );
}
