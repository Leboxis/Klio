// swipeui:icon-morph@2.0.2
/** Original 24-unit primitives. Angles use degrees, clockwise from the right. */
export type IconMorphPrimitive =
  | readonly ['line', number, number, number, number]
  | readonly ['arc', number, number, number, number, number]
  | readonly ['dot', number, number, number];
/** One icon's ordered primitives. Keep the same kinds in the same slots in every frame. */
export type IconMorphFrame = readonly IconMorphPrimitive[];
export type IconMorphDefinition = {
  /** Two or more frames with matching primitive kinds and counts. */
  frames: readonly IconMorphFrame[];
  /** Fade a fill into the last frame, using its outline. @default false */
  fill?: boolean;
  /** Mirror the entire definition in right-to-left layouts. @default false */
  mirrorInRTL?: boolean;
};

/** Checks topology and numeric geometry in development; returns the definition unchanged. */
export function defineIconMorph<const T extends IconMorphDefinition>(definition: T): T {
  if (__DEV__) {
    const fail = (reason: string): never => {
      throw new Error(
        `defineIconMorph: ${reason}. All frames must share topology on a 24-unit grid.`,
      );
    };
    const first = definition.frames[0];
    if (definition.frames.length < 2 || !first?.length)
      fail('provide at least two non-empty frames');
    definition.frames.forEach((frame, index) => {
      if (frame.length !== first?.length) fail(`frame ${index} has a different primitive count`);
      frame.forEach((primitive, slot) => {
        const kind = primitive[0];
        const length = kind === 'line' ? 5 : kind === 'arc' ? 6 : kind === 'dot' ? 4 : 0;
        if (!length || primitive.length !== length || kind !== first?.[slot]?.[0])
          fail(`frame ${index}, primitive ${slot} has a different kind or arity`);
        if (
          !primitive.slice(1).every((value) => typeof value === 'number' && Number.isFinite(value))
        )
          fail(`frame ${index}, primitive ${slot} needs finite coordinates`);
        if ((kind === 'arc' || kind === 'dot') && primitive[3] < 0)
          fail(`frame ${index}, primitive ${slot} has a negative radius`);
      });
    });
  }
  return definition;
}

/** Finite, clamped frame index. Boolean true selects the last frame of a sequence. */
export function iconMorphState(state: boolean | number, count: number): number {
  'worklet';
  const value = typeof state === 'boolean' ? (state ? count - 1 : 0) : state;
  return Number.isFinite(value) ? Math.max(0, Math.min(count - 1, value)) : 0;
}

/** Interpolates primitives into an SVG path inside the caller's UI-thread worklet. */
export function iconMorphGeometry(definition: IconMorphDefinition, position: number) {
  'worklet';
  const value = iconMorphState(position, definition.frames.length);
  const index = Math.min(definition.frames.length - 2, Math.floor(value));
  const from = definition.frames[index];
  const to = definition.frames[index + 1];
  const t = value - index;
  let d = '';
  let length = 0;
  let endX = NaN;
  let endY = NaN;
  const move = (x: number, y: number) => {
    // Connect adjacent strokes so the same geometry also forms a fillable outline.
    d += Math.abs(x - endX) < 0.0001 && Math.abs(y - endY) < 0.0001 ? '' : `M${x},${y}`;
  };
  for (let slot = 0; slot < (from?.length ?? 0); slot += 1) {
    const a = from?.[slot];
    const b = to?.[slot];
    if (!a || !b) continue;
    const p: number[] = [];
    for (let j = 1; j < a.length; j += 1) {
      const start = a[j] as number;
      p.push(start + ((b[j] as number) - start) * t);
    }
    const [x, y, z, u, v] = p as [number, number, number, number, number];
    if (a[0] === 'line') {
      const segmentLength = Math.hypot(z - x, u - y);
      // Native SVG may paint a round cap for a move-only subpath. Omit the entire
      // collapsed primitive, including its move; leave the last real endpoint intact.
      if (segmentLength < 0.0001) continue;
      length += segmentLength;
      move(x, y);
      d += `L${z},${u}`;
      endX = z;
      endY = u;
    } else {
      const [cx, cy, r] = p as [number, number, number];
      const start = a[0] === 'dot' ? 0 : u;
      const end = a[0] === 'dot' ? 360 : v;
      if (r < 0.0001 || Math.abs(end - start) < 0.0001) continue;
      length += ((Math.abs(end - start) * Math.PI) / 180) * r;
      const angle = (start * Math.PI) / 180;
      move(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
      endX = cx + r * Math.cos(angle);
      endY = cy + r * Math.sin(angle);
      // Two arcs make complete circles possible and avoid a large-arc flag discontinuity.
      for (let half = 1; r > 0 && half <= 2; half += 1) {
        const theta = ((start + ((end - start) * half) / 2) * Math.PI) / 180;
        endX = cx + r * Math.cos(theta);
        endY = cy + r * Math.sin(theta);
        d += `A${r},${r} 0 ${Math.abs(end - start) > 360 ? 1 : 0},${end >= start ? 1 : 0} ${endX},${endY}`;
      }
    }
  }
  return { d, length };
}

/** SVG path only, useful for authored-frame assertions and previews. */
export function iconMorphPath(definition: IconMorphDefinition, position: number): string {
  'worklet';
  return iconMorphGeometry(definition, position).d;
}
