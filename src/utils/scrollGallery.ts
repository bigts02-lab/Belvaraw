/**
 * Pure scroll-progress calculation for calm, slow scroll-reactive image galleries.
 * Maps an element's viewport traversal (entering from bottom -> exiting at top)
 * into a gentle, deterministic image index without rapid flickering on scroll.
 */
export const SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS = 2800;
export const DEFAULT_AUTO_IMAGE_INTERVAL_MS = 11000;

export function computeScrollProgress(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number
): number {
  const safeViewport = Math.max(1, viewportHeight);
  const safeHeight = Math.max(1, rectHeight);
  const totalTravel = safeViewport + safeHeight;
  const raw = (safeViewport - rectTop) / totalTravel;
  return Math.max(0, Math.min(1, raw));
}

/**
 * Guard preventing rapid image swaps when the user scrolls briskly through the page.
 */
export function shouldCommitImageAdvance(
  lastChangeAtMs: number,
  nowMs: number,
  minIntervalMs: number = SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS
): boolean {
  if (lastChangeAtMs <= 0) return true;
  return nowMs - lastChangeAtMs >= Math.max(0, minIntervalMs);
}

/**
 * Returns the active image index (0..imageCount-1) with calm, slow progression:
 * - scroll progress advances slowly (at most ~1 gentle step across a full viewport pass)
 * - optional staggerOffset (0..1) offsets adjacent cards cleanly
 * - autoTick (integer step from slow periodic in-view timer)
 */
export function computeScrollAutoImageIndex(params: {
  rectTop: number;
  rectHeight: number;
  viewportHeight: number;
  imageCount: number;
  staggerOffset?: number;
  autoTick?: number;
}): number {
  const {
    rectTop,
    rectHeight,
    viewportHeight,
    imageCount,
    staggerOffset = 0,
    autoTick = 0,
  } = params;

  if (imageCount <= 1) return 0;

  const progress = computeScrollProgress(rectTop, rectHeight, viewportHeight);
  // Calm progression: scrolling across the entire viewport shifts smoothly by ~1 frame
  // instead of rapidly cycling through all images on a single scroll gesture.
  const calmScrollSpan = Math.min(1.65, Math.max(1, imageCount * 0.55));
  const scrollStep = Math.floor(progress * calmScrollSpan + staggerOffset * imageCount);
  const combined = scrollStep + Math.max(0, Math.floor(autoTick));
  return ((combined % imageCount) + imageCount) % imageCount;
}
