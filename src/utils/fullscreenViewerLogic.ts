export interface ScrollPastEndInput {
  scrollTop: number;
  viewportHeight: number;
  sampleCount: number;
  thresholdRatio?: number;
}

/**
 * Computes which sample index is currently most visible in a full-viewport vertical sample scroller.
 */
export function computeActiveSampleIndex(
  scrollTop: number,
  viewportHeight: number,
  sampleCount: number
): number {
  if (sampleCount <= 0 || viewportHeight <= 0) return 0;
  const rawIndex = Math.round(scrollTop / viewportHeight);
  return Math.max(0, Math.min(sampleCount - 1, rawIndex));
}

/**
 * Returns true when the user has scrolled past the last product sample into the exit zone,
 * signalling that the full-screen product viewer should automatically close.
 */
export function shouldAutoCloseOnScrollPastLastSample({
  scrollTop,
  viewportHeight,
  sampleCount,
  thresholdRatio = 0.22,
}: ScrollPastEndInput): boolean {
  if (sampleCount <= 0 || viewportHeight <= 0) return false;
  const lastSampleTop = (sampleCount - 1) * viewportHeight;
  const closeThresholdTop = lastSampleTop + viewportHeight * thresholdRatio;
  return scrollTop >= closeThresholdTop;
}

export type SampleNavigationDecision =
  | { type: 'goto'; index: number }
  | { type: 'auto_close' }
  | { type: 'stay' };

/**
 * Evaluates a step/swipe gesture (+1 forward, -1 backward) inside the full-screen sample viewer.
 * Stepping forward while already viewing the last sample triggers automatic full-screen close.
 */
export function resolveSampleStepAction(
  currentIndex: number,
  sampleCount: number,
  direction: -1 | 1
): SampleNavigationDecision {
  if (sampleCount <= 0) return { type: 'auto_close' };
  if (direction === 1) {
    if (currentIndex >= sampleCount - 1) {
      return { type: 'auto_close' };
    }
    return { type: 'goto', index: currentIndex + 1 };
  }
  if (currentIndex <= 0) {
    return { type: 'stay' };
  }
  return { type: 'goto', index: currentIndex - 1 };
}
