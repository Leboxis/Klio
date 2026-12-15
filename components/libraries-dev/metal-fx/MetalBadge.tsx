import React, { useMemo } from 'react';
import { PixelRatio, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  Blur,
  Canvas,
  Group,
  LinearGradient,
  Mask,
  Paint,
  RadialGradient,
  Rect,
  RoundedRect,
  Shader,
  Skia,
  Text,
  matchFont,
  rect,
  rrect,
  useClock,
  vec,
  type SkFont,
  type SkRuntimeEffect,
} from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';
import {
  materialUniforms,
  presetMaterial,
  sheetMapping,
  type MetalPreset,
  type MetalTheme,
} from './material';
import { LIQUID_METAL_SKSL } from './shader';

let cachedEffect: SkRuntimeEffect | null = null;
export function liquidMetalEffect(): SkRuntimeEffect {
  if (!cachedEffect) {
    const compiled = Skia.RuntimeEffect.Make(LIQUID_METAL_SKSL);
    if (!compiled) {
      throw new Error('Failed to compile LIQUID_METAL_SKSL');
    }
    cachedEffect = compiled;
  }
  return cachedEffect;
}

export function useMetalTime(paused = false) {
  const clock = useClock();
  const frozen = useSharedValue(0);
  return useDerivedValue(() => (paused ? frozen.value : clock.value / 1000));
}

function useMetalFont(size: number): SkFont {
  return useMemo(
    () =>
      matchFont({
        fontFamily: Platform.select({ ios: 'Helvetica Neue', default: 'sans-serif' }),
        fontSize: size,
        fontWeight: '600',
      }),
    [size],
  );
}

export interface MetalBadgeCore {
  r: number;
  blur: number;
  a: number;
  size: number;
}

export interface MetalBadgeProps {
  children?: string;
  preset?: MetalPreset;
  theme?: MetalTheme;
  strength?: number;
  scale?: number;
  metalOpacity?: number;
  shaderScale?: number;
  core?: MetalBadgeCore;
  gradient?: number;
  glow?: number;
  textColor?: string;
  paused?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const METAL_BADGE_DEFAULTS = {
  metalOpacity: 0.8,
  shaderScale: 1.6,
  core: { r: 46, blur: 100, a: 0.94, size: 49 } as MetalBadgeCore,
  gradient: 0,
  glow: 0.41,
};

export function MetalBadge({
  children: text = 'PRO',
  preset = 'chromatic',
  theme = 'dark',
  strength = 1,
  scale = 1,
  metalOpacity = METAL_BADGE_DEFAULTS.metalOpacity,
  shaderScale = METAL_BADGE_DEFAULTS.shaderScale,
  core = METAL_BADGE_DEFAULTS.core,
  gradient = METAL_BADGE_DEFAULTS.gradient,
  glow = METAL_BADGE_DEFAULTS.glow,
  textColor = '#18181A',
  paused = false,
  style,
}: MetalBadgeProps) {
  const font = useMetalFont(12 * scale);
  const tw = font.measureText(text).width;
  const w = Math.max(52 * scale, Math.ceil(tw + 22 * scale));
  const h = 26 * scale;
  const r = h / 2;

  const material = useMemo(() => presetMaterial(preset, theme), [preset, theme]);
  const mapping = useMemo(() => sheetMapping(w, h, shaderScale), [w, h, shaderScale]);
  const opacityMul = strength * metalOpacity * material.shaderOpacity;
  const dpr = PixelRatio.get();
  const time = useMetalTime(paused);
  const uniforms = useDerivedValue(() =>
    materialUniforms(material, mapping, time.value, opacityMul, dpr),
  );
  const metrics = font.getMetrics();
  const baseline = h / 2 + (-metrics.ascent - metrics.descent) / 2;

  const pill = rrect(rect(0, 0, w, h), r, r);
  const rx = (w * core.size) / 100;
  const ry = (h * core.size) / 100;
  const k = scale;

  return (
    <View style={[{ width: w, height: h }, style]}>
      <Canvas opaque={false} style={{ width: w, height: h }} pointerEvents="none">
        <RoundedRect rect={pill} color="white" />
        <RoundedRect rect={pill}>
          <Shader source={liquidMetalEffect()} uniforms={uniforms} />
        </RoundedRect>
        <Mask mode="alpha" mask={<RoundedRect rect={pill} color="white" />}>
          <Group
            opacity={core.a}
            transform={[
              { translateX: w / 2 },
              { translateY: h / 2 },
              { scaleY: ry / rx },
              { translateX: -w / 2 },
              { translateY: -h / 2 },
            ]}
          >
            <Rect x={-w} y={-h * 4} width={w * 3} height={h * 9}>
              <RadialGradient
                c={vec(w / 2, h / 2)}
                r={rx}
                colors={['white', 'white', 'rgba(255,255,255,0)']}
                positions={[0, core.r / 100, Math.min(1, (core.r + core.blur) / 100)]}
              />
            </Rect>
          </Group>
          <RoundedRect rect={pill}>
            <LinearGradient
              start={vec(0, 0)}
              end={vec(0, h)}
              colors={[`rgba(255,255,255,${gradient})`, 'rgba(255,255,255,0)']}
            />
          </RoundedRect>
          <Group
            layer={
              <Paint>
                <Blur blur={8.333 * 0.5 * k} />
              </Paint>
            }
          >
            <RoundedRect
              rect={pill}
              style="stroke"
              strokeWidth={8.333 * 2 * k}
              color={`rgba(255,255,255,${glow})`}
            />
            <RoundedRect
              rect={pill}
              style="stroke"
              strokeWidth={8.333 * 2 * k}
              color={`rgba(255,255,255,${glow})`}
            />
          </Group>
          <RoundedRect
            rect={pill}
            style="stroke"
            strokeWidth={0.833 * 2 * k}
            color="rgba(255,255,255,0.5)"
          />
          <Group opacity={0.78} layer>
            <RoundedRect rect={pill} color="white" />
            <RoundedRect
              rect={pill}
              color="white"
              blendMode="dstOut"
              transform={[{ translateY: 0.833 * k }]}
            />
          </Group>
        </Mask>
        <Text x={(w - tw) / 2} y={baseline} text={text} font={font} color={textColor} />
      </Canvas>
    </View>
  );
}
