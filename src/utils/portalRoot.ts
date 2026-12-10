/**
 * Returns the active modal/overlay portal container:
 * - When the desktop Phone/Tablet QA frame is active, portals inside
 *   `[data-testid="desktop-device-frame"] .mobile-app-shell` so overlays stay
 *   clipped, scaled, and rotated faithfully inside the simulated viewport.
 * - Otherwise portals directly to `document.body` so overlays are never
 *   clipped by scroll containers or transformed ancestors (ux-auditor P5).
 */
export function getModalPortalRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error('getModalPortalRoot() requires a browser document');
  }
  return (
    document.querySelector<HTMLElement>('[data-testid="desktop-device-frame"] .mobile-app-shell') ??
    document.body
  );
}
