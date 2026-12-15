// swipeui:motion@1.2.0
/**
 * Normalized, zero-velocity duration-spring sampling. The stiffness search and
 * analytical response are adapted from Reanimated's springUtils.ts (4.5/4.7).
 * Custom CSS curves approximate a fresh spring; interrupted gestures must use
 * withSpring so the native animation can carry its velocity.
 *
 * MIT License
 * Copyright (c) 2016 Software Mansion <swmansion.com>
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/** Samples one second of perceptual duration (1.5 seconds wall time). */
export function sampleSpring(
  dampingRatio: number,
  clamped: boolean,
  count = 121,
  duration = 1000,
): number[] {
  if (
    !Number.isFinite(dampingRatio) ||
    dampingRatio <= 0 ||
    !Number.isFinite(duration) ||
    duration < 0 ||
    !Number.isInteger(count) ||
    count < 2
  ) {
    throw new RangeError('A spring needs positive damping and at least two samples.');
  }
  const mass = 4;
  const threshold = 6e-9;
  const fullDuration = (duration * 1.5) / 1000;
  if (duration === 0) return Array.from({ length: count }, (_, index) => (index === 0 ? 0 : 1));
  let low = Number.EPSILON;
  let high = 8000;
  let stiffness = (low + high) / 2;
  for (let i = 0; i < 100; i++) {
    stiffness = (low + high) / 2;
    const frequency = Math.sqrt(stiffness / mass) * dampingRatio;
    const envelope = Math.exp(-frequency * fullDuration);
    const displacement = (1 + frequency * fullDuration) * envelope;
    const velocity = -frequency * frequency * fullDuration * envelope;
    const fraction = displacement ** 2 + (mass * velocity ** 2) / stiffness;
    if (Math.abs(fraction - threshold) <= threshold * 1e-3) break;
    if (fraction > threshold) low = stiffness;
    else high = stiffness;
  }
  const frequency = Math.sqrt(stiffness / mass);
  const damped = frequency * Math.sqrt(Math.max(0, 1 - dampingRatio ** 2));
  let reachedTarget = false;
  return Array.from({ length: count }, (_, index) => {
    if (index === 0) return 0;
    if (index === count - 1 || reachedTarget) return 1;
    const time = (fullDuration * index) / (count - 1);
    const decay = Math.exp(-dampingRatio * frequency * time);
    const position =
      dampingRatio < 1
        ? 1 -
          decay *
            (Math.cos(damped * time) +
              (dampingRatio * frequency * Math.sin(damped * time)) / damped)
        : 1 - Math.exp(-frequency * time) * (1 + frequency * time);
    if (clamped && position >= 1) reachedTarget = true;
    return Number((clamped ? Math.min(1, Math.max(0, position)) : position).toFixed(6));
  });
}
