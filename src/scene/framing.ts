/**
 * How much further back the camera sits on narrow screens, so the bearing still fits.
 * 1 on wide screens (aspect >= 1.6), growing as the screen gets taller, capped at 3.
 */
export function frameScale(aspect: number): number {
  return aspect < 1.6 ? Math.min(3, Math.pow(1.6 / aspect, 0.78)) : 1;
}

/**
 * Shift the rendered image so the bearing clears the text card:
 * on phones the scene moves up (card sits below), on wide screens it moves right (card sits left).
 * Returns the offset in pixels for PerspectiveCamera.setViewOffset.
 */
export function viewOffset(width: number, height: number): { x: number; y: number } {
  return width / height < 1.25 ? { x: 0, y: height * 0.22 } : { x: -width * 0.06, y: 0 };
}
