import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { EDITORIAL_IMAGES } from '../data/catalog';
import type { Product } from '../types';
import {
  computeActiveSampleIndex,
  resolveSampleStepAction,
  shouldAutoCloseOnScrollPastLastSample,
} from '../utils/fullscreenViewerLogic';
import { buildProductSlides } from '../utils/inventoryLogic';
import { GarmentVisual } from './GarmentVisual';

interface FullScreenProductViewerProps {
  product: Product | null;
  initialColor?: string;
  initialSlideIndex?: number;
  onClose: () => void;
}

export function FullScreenProductViewer({
  product,
  initialColor,
  initialSlideIndex = 0,
  onClose,
}: FullScreenProductViewerProps) {
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [samplesPanelVisible, setSamplesPanelVisible] = useState<boolean>(true);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const lastIndexReachedAtRef = useRef<number>(0);
  const closingRef = useRef<boolean>(false);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const activeColorIdx = useMemo(() => {
    if (!product) return 0;
    const idx = product.colors.findIndex((c) => c.name === selectedColor);
    return idx >= 0 ? idx : 0;
  }, [product, selectedColor]);

  const slides = useMemo(() => {
    if (!product) return [];
    const fallbackCampaign =
      product.category === 'Tracksuits'
        ? EDITORIAL_IMAGES.tracksuits
        : product.category === 'Outerwear'
          ? EDITORIAL_IMAGES.newReleases
          : EDITORIAL_IMAGES.lookbookSet;
    return buildProductSlides(product, activeColorIdx, fallbackCampaign);
  }, [product, activeColorIdx]);

  const triggerSafeClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!product) return;
    closingRef.current = false;
    const defaultColor = initialColor || product.colors[0]?.name || '';
    setSelectedColor(defaultColor);
    setSamplesPanelVisible(true);

    const boundedStart = Math.max(0, initialSlideIndex);
    setActiveIndex(boundedStart);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => {
      const el = scrollerRef.current;
      if (el) {
        const vh = el.clientHeight || window.innerHeight;
        el.scrollTo({ top: boundedStart * vh, behavior: 'auto' });
      }
    });

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [product, initialColor, initialSlideIndex]);

  useEffect(() => {
    if (slides.length > 0 && activeIndex === slides.length - 1) {
      lastIndexReachedAtRef.current = Date.now();
    }
  }, [activeIndex, slides.length]);

  // Automatically close when user scrolls past the last sample into the exit zone
  useEffect(() => {
    if (!product || !scrollerRef.current || !sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            triggerSafeClose();
          }
        }
      },
      {
        root: scrollerRef.current,
        threshold: [0.35, 0.6],
      }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [product, slides.length, triggerSafeClose]);

  const scrollToSample = useCallback(
    (index: number) => {
      const el = scrollerRef.current;
      const bounded = Math.max(0, Math.min(slides.length - 1, index));
      setActiveIndex(bounded);
      if (el) {
        const vh = el.clientHeight || window.innerHeight;
        el.scrollTo({ top: bounded * vh, behavior: 'smooth' });
      }
    },
    [slides.length]
  );

  const stepSample = useCallback(
    (direction: -1 | 1) => {
      const decision = resolveSampleStepAction(activeIndex, slides.length, direction);
      if (decision.type === 'auto_close') {
        triggerSafeClose();
      } else if (decision.type === 'goto') {
        scrollToSample(decision.index);
      }
    },
    [activeIndex, slides.length, scrollToSample, triggerSafeClose]
  );

  // Escape closes, arrow keys slide through samples (and close past last sample)
  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        triggerSafeClose();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stepSample(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepSample(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [product, stepSample, triggerSafeClose]);

  const handleScrollerScroll = () => {
    const el = scrollerRef.current;
    if (!el || slides.length === 0) return;
    const vh = el.clientHeight || window.innerHeight;
    const nextIdx = computeActiveSampleIndex(el.scrollTop, vh, slides.length);
    if (nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }

    if (
      shouldAutoCloseOnScrollPastLastSample({
        scrollTop: el.scrollTop,
        viewportHeight: vh,
        sampleCount: slides.length,
        thresholdRatio: 0.22,
      })
    ) {
      triggerSafeClose();
    }
  };

  // Deliberate wheel scroll down/right while already on the last sample auto-closes
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (slides.length === 0) return;
    const isScrollingForward = e.deltaY > 28 || e.deltaX > 28;
    if (isScrollingForward && activeIndex === slides.length - 1) {
      if (Date.now() - lastIndexReachedAtRef.current > 240) {
        triggerSafeClose();
      }
    }
  };

  // Horizontal swipe slides samples left/right; upward swipe past last sample auto-closes
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;

    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        stepSample(1);
      } else {
        stepSample(-1);
      }
      return;
    }

    if (dy < -65 && activeIndex === slides.length - 1) {
      if (Date.now() - lastIndexReachedAtRef.current > 200) {
        triggerSafeClose();
      }
    }
  };

  if (!product || slides.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen image viewer for ${product.name}`}
      data-testid="fullscreen-product-viewer"
      className="fixed inset-0 z-[70] w-screen h-[100dvh] bg-[#F6F6F6] text-[#111111] overflow-hidden select-none"
    >
      {/* Top-Left Whisper-Quiet Toggle to Hide / Show Left Samples Strip */}
      <button
        type="button"
        onClick={() => setSamplesPanelVisible((v) => !v)}
        data-testid="toggle-samples-rail-btn"
        aria-label={samplesPanelVisible ? 'Hide product samples' : 'Show product samples'}
        title={samplesPanelVisible ? 'Hide samples' : 'Show samples'}
        className="fixed top-4 left-4 sm:top-6 sm:left-6 z-30 w-9 h-9 bg-white/75 hover:bg-white text-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer backdrop-blur-sm"
      >
        {samplesPanelVisible ? (
          <PanelLeftClose className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
        ) : (
          <PanelLeftOpen className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
        )}
      </button>

      {/* Top-Right Minimal Thin Close Button (Matching Editorial Studio Reference) */}
      <button
        type="button"
        onClick={triggerSafeClose}
        aria-label="Close full-screen image view"
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 w-9 h-9 text-[#111111]/80 hover:text-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer"
      >
        <X className="w-5 h-5 stroke-[1.25]" aria-hidden="true" />
      </button>

      {/* Floating Left-Side Product Samples Thumbnail Rail (Hideable) */}
      {samplesPanelVisible && (
        <aside
          aria-label="Product samples"
          data-testid="fullscreen-samples-rail"
          className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-2 max-h-[76dvh] overflow-y-auto no-scrollbar py-1"
        >
          {slides.map((slide, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => scrollToSample(idx)}
                aria-label={`View sample ${idx + 1}: ${slide.label}`}
                aria-current={isSelected ? 'true' : undefined}
                className={`w-12 h-14 sm:w-14 sm:h-[72px] bg-[#F7F7F5] overflow-hidden shrink-0 cursor-pointer transition-all ${
                  isSelected
                    ? 'border border-[#111111] opacity-100'
                    : 'border border-transparent opacity-70 hover:opacity-100 hover:border-[#999999]'
                }`}
              >
                <GarmentVisual
                  product={product}
                  colorHex={slide.colorHex}
                  accentHex={slide.accentHex}
                  imageSrcOverride={slide.imageUrl}
                  viewMode={slide.viewMode}
                  compact
                />
              </button>
            );
          })}
        </aside>
      )}

      {/* Full-Viewport Seamless Editorial Image Stream */}
      <div
        ref={scrollerRef}
        onScroll={handleScrollerScroll}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        data-testid="fullscreen-sample-scroller"
        className="w-full h-full overflow-y-auto no-scrollbar snap-y snap-proximity"
      >
        {slides.map((slide, idx) => (
          <section
            key={slide.id}
            aria-label={`Product sample ${idx + 1} of ${slides.length}: ${slide.label}`}
            className="w-full h-[100dvh] snap-start flex items-center justify-center relative"
          >
            <div
              className={`w-full h-full flex items-center justify-center transition-[padding] duration-200 ${
                samplesPanelVisible ? 'pl-16 pr-3 sm:pl-20 sm:pr-6 md:px-0' : ''
              }`}
            >
              <GarmentVisual
                product={product}
                colorHex={slide.colorHex}
                accentHex={slide.accentHex}
                imageSrcOverride={slide.imageUrl}
                viewMode={slide.viewMode}
                fit="contain"
                className="w-full h-full"
              />
            </div>
          </section>
        ))}

        {/* Silent Auto-Close Exit Zone Below the Last Sample */}
        <div
          ref={sentinelRef}
          data-testid="fullscreen-exit-sentinel"
          className="w-full h-[55dvh] snap-start"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
