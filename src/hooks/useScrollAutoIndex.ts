import { useEffect, useState } from 'react';
import type React from 'react';
import { computeScrollAutoImageIndex } from '../utils/scrollGallery';

interface UseScrollAutoImageOptions {
  /** Ref to the section or container being scrolled through */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Number of images in the cycle */
  imageCount: number;
  /** Optional stagger (0..1) so neighboring tiles shift at staggered scroll positions */
  staggerOffset?: number;
  /** Auto-advance interval while visible in viewport (ms). Defaults to 3600ms. */
  autoIntervalMs?: number;
}

/**
 * Tracks both vertical scroll traversal through the element AND gentle periodic
 * rotation while the element is visible in the viewport.
 */
export function useScrollAutoIndex({
  containerRef,
  imageCount,
  staggerOffset = 0,
  autoIntervalMs = 3600,
}: UseScrollAutoImageOptions): number {
  const [scrollTick, setScrollTick] = useState(0);
  const [autoTick, setAutoTick] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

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
      { threshold: 0.08 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef]);

  // Listen to passive scroll events via requestAnimationFrame for silky-smooth updates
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
  }, [containerRef, imageCount, staggerOffset]);

  // Gentle auto-cycle while section is visible in viewport
  useEffect(() => {
    if (!isVisible || imageCount <= 1 || autoIntervalMs <= 0) return;
    const timer = window.setInterval(() => {
      setAutoTick((prev) => prev + 1);
    }, autoIntervalMs);
    return () => window.clearInterval(timer);
  }, [isVisible, imageCount, autoIntervalMs]);

  if (imageCount <= 1) return 0;
  return (scrollTick + autoTick) % imageCount;
}
