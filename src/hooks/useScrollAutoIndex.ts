import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  computeScrollAutoImageIndex,
  DEFAULT_AUTO_IMAGE_INTERVAL_MS,
  SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS,
  shouldCommitImageAdvance,
} from '../utils/scrollGallery';

interface UseScrollAutoImageOptions {
  /** Ref to the section or container being scrolled through */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Number of images in the cycle */
  imageCount: number;
  /** Optional stagger (0..1) so neighboring tiles shift at staggered scroll positions */
  staggerOffset?: number;
  /** Slow auto-advance interval while visible in viewport (ms). Defaults to 11000ms. */
  autoIntervalMs?: number;
  /** Minimum cooldown between scroll-driven image changes (ms). Defaults to 2800ms. */
  minChangeIntervalMs?: number;
}

/**
 * Tracks gentle vertical scroll traversal through an element AND slow periodic
 * rotation while visible in the viewport, throttled with a calm cooldown so
 * scrolling through the page never causes rapid image changes.
 */
export function useScrollAutoIndex({
  containerRef,
  imageCount,
  staggerOffset = 0,
  autoIntervalMs = DEFAULT_AUTO_IMAGE_INTERVAL_MS,
  minChangeIntervalMs = SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS,
}: UseScrollAutoImageOptions): number {
  const [scrollTick, setScrollTick] = useState(0);
  const [autoTick, setAutoTick] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  const scrollTickRef = useRef(0);
  const lastChangeAtRef = useRef(0);
  const initializedRef = useRef(false);

  // Track visibility so background offscreen timers never waste work
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef]);

  // Listen to passive scroll events with cooldown so fast scrolling never flickers images
  useEffect(() => {
    if (imageCount <= 1) return;
    let rafId = 0;

    const updateFromScroll = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nextIdx = computeScrollAutoImageIndex({
        rectTop: rect.top,
        rectHeight: rect.height,
        viewportHeight: window.innerHeight || 900,
        imageCount,
        staggerOffset,
        autoTick: 0,
      });

      if (!initializedRef.current) {
        initializedRef.current = true;
        scrollTickRef.current = nextIdx;
        setScrollTick(nextIdx);
        return;
      }

      if (nextIdx === scrollTickRef.current) return;

      const now = Date.now();
      if (!shouldCommitImageAdvance(lastChangeAtRef.current, now, minChangeIntervalMs)) {
        return;
      }

      lastChangeAtRef.current = now;
      scrollTickRef.current = nextIdx;
      setScrollTick(nextIdx);
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateFromScroll);
    };

    updateFromScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [containerRef, imageCount, staggerOffset, minChangeIntervalMs]);

  // Very calm auto-cycle while section is visible in viewport
  useEffect(() => {
    if (!isVisible || imageCount <= 1 || autoIntervalMs <= 0) return;
    const effectiveInterval = Math.max(autoIntervalMs, 8500);
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (!shouldCommitImageAdvance(lastChangeAtRef.current, now, Math.max(minChangeIntervalMs, 3500))) {
        return;
      }
      lastChangeAtRef.current = now;
      setAutoTick((prev) => prev + 1);
    }, effectiveInterval);
    return () => window.clearInterval(timer);
  }, [isVisible, imageCount, autoIntervalMs, minChangeIntervalMs]);

  if (imageCount <= 1) return 0;
  return (scrollTick + autoTick) % imageCount;
}
