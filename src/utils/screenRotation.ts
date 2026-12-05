export type ScreenRotationDeg = 0 | 90 | 180 | 270;

export function normalizeScreenRotation(value: unknown): ScreenRotationDeg {
  const num = Number(value);
  if (num === 90 || num === 180 || num === 270) return num;
  return 0;
}

export function getActiveScreenRotation(): ScreenRotationDeg {
  if (typeof document === 'undefined') return 0;
  return normalizeScreenRotation(document.documentElement.dataset.screenRotation);
}

/**
 * Maps screen-space pointer deltas (dx, dy) into the rotated viewport's
 * local horizontal (+dx = local right) and vertical (+dy = local down) axes.
 */
export function toRotatedDelta(
  dx: number,
  dy: number,
  deg: ScreenRotationDeg,
): { dx: number; dy: number } {
  switch (deg) {
    case 90:
      return { dx: dy, dy: -dx };
    case 180:
      return { dx: -dx, dy: -dy };
    case 270:
      return { dx: -dy, dy: dx };
    default:
      return { dx, dy };
  }
}

/**
 * Converts a screen client point into Three.js normalized device coordinates
 * (x in [-1, 1] left-to-right, y in [-1, 1] bottom-to-top) inside a CSS-rotated rect.
 */
export function clientPointToNormalizedLocal(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  deg: ScreenRotationDeg,
): { x: number; y: number } {
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const { dx: localX, dy: localY } = toRotatedDelta(clientX - cx, clientY - cy, deg);

  const isQuarterTurn = deg === 90 || deg === 270;
  const localWidth = Math.max(1, isQuarterTurn ? rect.height : rect.width);
  const localHeight = Math.max(1, isQuarterTurn ? rect.width : rect.height);

  return {
    x: (localX / localWidth) * 2,
    y: -(localY / localHeight) * 2,
  };
}
