/**
 * Pure scroll-progress calculation for scroll-reactive image galleries.
 * Maps an element's viewport traversal (entering from bottom -> exiting at top)
 * into a deterministic image index with optional per-card stagger.
 */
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
 * Returns the active image index (0..imageCount-1) combining:
 * - scroll progress through the viewport (cycles cleanly as user scrolls through)
 * - optional staggerOffset (0..1) so adjacent cards shift in a wave rather than identically
 * - autoTick (integer step from periodic in-view timer)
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
  // Amplify travel slightly across the visible mid-zone so scrolling through a section
  // visibly advances through every frame in the gallery.
  const scrollStep = Math.floor((progress * imageCount * 1.35 + staggerOffset * imageCount));
  const combined = scrollStep + Math.max(0, Math.floor(autoTick));
  return ((combined % imageCount) + imageCount) % imageCount;
}
