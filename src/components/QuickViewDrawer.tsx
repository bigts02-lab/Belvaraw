import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import { EDITORIAL_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { Product, SizeKey } from '../types';
import {
  ALL_SIZES,
  buildProductSlides,
  calculateProductTotalStock,
  getEffectiveThreshold,
} from '../utils/inventoryLogic';
import { GarmentVisual } from './GarmentVisual';

interface QuickViewDrawerProps {
  product: Product | null;
  initialColor?: string;
  onClose: () => void;
  onBuyNow: () => void;
  onOpenFullProduct: (product: Product, preferredColor?: string) => void;
  onExpandProduct?: (product: Product, preferredColor?: string, slideIndex?: number) => void;
}

export function QuickViewDrawer({
  product,
  initialColor,
  onClose,
  onBuyNow,
  onOpenFullProduct,
  onExpandProduct,
}: QuickViewDrawerProps) {
  const { addToCart, alertSettings, formatStorePrice } = useStore();
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<SizeKey>('S');
  const [quantity, setQuantity] = useState<number>(1);
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);

  const sliderRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const dragScrollLeftRef = useRef<number>(0);
  const didDragRef = useRef<boolean>(false);

  useBodyScrollLock(Boolean(product));

  useEffect(() => {
    if (!product) return;
    const safeColors = Array.isArray(product.colors) ? product.colors : [];
    const safeStock = product.sizeStock && typeof product.sizeStock === 'object' ? product.sizeStock : ({} as Record<SizeKey, number>);
    const defaultColor = initialColor || safeColors[0]?.name || 'Default';
    setSelectedColor(defaultColor);
    const firstInStock = ALL_SIZES.find((sz) => (safeStock[sz] ?? 0) > 0) ?? 'S';
    setSelectedSize(firstInStock);
    setQuantity(1);
    setActiveSlideIdx(0);
    if (sliderRef.current) {
      sliderRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [product, initialColor]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  const activeColorIdx = useMemo(() => {
    if (!product || !Array.isArray(product.colors)) return 0;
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

  if (!product) return null;

  const safeColors = Array.isArray(product.colors) ? product.colors : [];
  const totalStock = calculateProductTotalStock(product.sizeStock);
  const selectedSizeStock = product.sizeStock?.[selectedSize] ?? 0;
  const isAllSoldOut = totalStock === 0;
  const isSizeSoldOut = selectedSizeStock === 0;
  const threshold = getEffectiveThreshold(product, alertSettings.globalThreshold);
  const activeColorObj = safeColors[activeColorIdx] ?? safeColors[0] ?? { name: 'Default', hex: '#1A1A1A' };

  const scrollToSlide = (nextIdx: number) => {
    const bounded = Math.max(0, Math.min(slides.length - 1, nextIdx));
    setActiveSlideIdx(bounded);
    const el = sliderRef.current;
    if (!el) return;
    const slideEl = el.children[bounded] as HTMLElement | undefined;
    if (slideEl) {
      el.scrollTo({ left: slideEl.offsetLeft, behavior: 'smooth' });
    }
  };

  const handleSliderScroll = () => {
    const el = sliderRef.current;
    if (!el || slides.length === 0) return;
    const width = el.clientWidth || 1;
    const idx = Math.round(el.scrollLeft / (width * 0.85));
    const bounded = Math.max(0, Math.min(slides.length - 1, idx));
    if (bounded !== activeSlideIdx) {
      setActiveSlideIdx(bounded);
    }
  };

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sliderRef.current) return;
    dragStartXRef.current = e.clientX;
    dragScrollLeftRef.current = sliderRef.current.scrollLeft;
    didDragRef.current = false;
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null || !sliderRef.current) return;
    const delta = e.clientX - dragStartXRef.current;
    if (Math.abs(delta) > 8) {
      didDragRef.current = true;
    }
    sliderRef.current.scrollLeft = dragScrollLeftRef.current - delta;
  };

  const handleDragEnd = () => {
    dragStartXRef.current = null;
  };

  const handleAdd = () => {
    if (isSizeSoldOut) return;
    const ok = addToCart(product, activeColorObj.name, selectedSize, quantity);
    if (ok) onClose();
  };

  const handleBuyItNow = () => {
    if (isSizeSoldOut) return;
    const ok = addToCart(product, activeColorObj.name, selectedSize, quantity);
    if (ok) {
      onClose();
      onBuyNow();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label={`Select options for ${product.name}`}
      data-drawer-side="left"
    >
      {/* Dimmed Backdrop on Right */}
      <div
        className="fixed inset-0 bg-black/45 animate-rfh-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* LEFT Slide-Over Panel */}
      <div className="relative z-10 w-full max-w-[540px] bg-white h-full flex flex-col overflow-y-auto overscroll-contain shadow-2xl border-r border-[#EAEAEA] animate-rfh-slide-left">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 sm:px-8 h-16 border-b border-[#EAEAEA] shrink-0">
          <h2 className="text-[13px] font-medium tracking-[0.2em] uppercase text-[#111111]">
            SELECT OPTIONS
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick view"
            className="w-9 h-9 inline-flex items-center justify-center text-[#111111] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[1.5]" />
          </button>
        </div>

        {/* Interactive Sliding Product Images Gallery (All Angles) */}
        <div className="relative bg-white border-b border-[#EFEFEF] shrink-0">
          <div
            ref={sliderRef}
            onScroll={handleSliderScroll}
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerLeave={handleDragEnd}
            aria-label="Product image slider"
            className="flex gap-2 pb-4 overflow-x-auto no-scrollbar snap-x snap-mandatory cursor-grab active:cursor-grabbing select-none"
          >
            {slides.map((slide, idx) => (
              <div
                key={slide.id}
                className="w-[84%] sm:w-[82%] aspect-[3/4] shrink-0 snap-start bg-transparent relative overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (didDragRef.current) {
                      didDragRef.current = false;
                      return;
                    }
                    onExpandProduct?.(product, activeColorObj?.name, idx);
                  }}
                  data-testid={`quickview-expand-slide-${idx}`}
                  aria-label={`Expand ${product.name} (${slide.label}) to full screen`}
                  className="block w-full h-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#111111]"
                >
                  <GarmentVisual
                    product={product}
                    colorHex={slide.colorHex}
                    accentHex={slide.accentHex}
                    imageSrcOverride={slide.imageUrl}
                    viewMode={slide.viewMode}
                    fit="contain"
                  />
                </button>
                <span className="pointer-events-none absolute top-3 left-3 bg-white/90 px-2.5 py-1 text-[10px] font-medium tracking-[0.14em] uppercase text-[#111111]">
                  {slide.label}
                </span>
              </div>
            ))}
          </div>

          {/* Slide Navigation Controls + Counter */}
          <div className="px-5 pb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Product image slides">
              {slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeSlideIdx}
                  aria-label={`View image ${idx + 1}: ${slide.label}`}
                  onClick={() => scrollToSlide(idx)}
                  className={`h-1.5 transition-all cursor-pointer ${
                    idx === activeSlideIdx ? 'w-7 bg-[#111111]' : 'w-2.5 bg-[#CFCFCF] hover:bg-[#8A8A8A]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono tabular-nums text-[#525252] mr-1">
                {activeSlideIdx + 1} / {slides.length}
              </span>
              <button
                type="button"
                onClick={() => scrollToSlide(activeSlideIdx - 1)}
                disabled={activeSlideIdx === 0}
                aria-label="Previous product image"
                className="w-8 h-8 bg-white border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:text-[#C4C4C4] disabled:border-[#EAEAEA] cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide(activeSlideIdx + 1)}
                disabled={activeSlideIdx >= slides.length - 1}
                aria-label="Next product image"
                className="w-8 h-8 bg-white border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:text-[#C4C4C4] disabled:border-[#EAEAEA] cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Purchase Details */}
        <div className="p-6 sm:p-8 flex flex-col gap-6 flex-1">
          <div>
            <p className="text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-1.5">
              {product.collection} · {product.sku}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-medium tracking-[0.04em] uppercase text-[#111111]">
              {product.name}
            </h3>

            <div className="mt-2.5 flex items-center gap-3">
              <span className="text-base text-[#111111] tabular-nums">
                {formatStorePrice(product.price)}
              </span>

              {isAllSoldOut ? (
                <span className="bg-[#8A8A8A] text-white text-[10px] font-medium tracking-[0.14em] uppercase px-3 py-1">
                  SOLD OUT
                </span>
              ) : totalStock <= threshold ? (
                <span className="text-xs font-medium text-[#B45309] tabular-nums">
                  Low Stock · {totalStock} left
                </span>
              ) : (
                <span className="text-xs text-[#525252] tabular-nums">
                  In Stock · {totalStock} available
                </span>
              )}
            </div>
          </div>

          <p className="text-sm text-[#525252] leading-relaxed">
            {product.description}
          </p>

          {/* Color Selector */}
          {product.colors.length > 1 && (
            <div>
              <div className="text-xs tracking-[0.12em] uppercase text-[#111111] mb-3">
                <span className="font-semibold">COLOR:</span>{' '}
                <span className="text-[#525252]">{activeColorObj?.name}</span>
              </div>
              <div className="flex items-center gap-3">
                {product.colors.map((c) => {
                  const active = c.name === activeColorObj?.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c.name)}
                      aria-label={`Color ${c.name}`}
                      aria-pressed={active}
                      className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        active ? 'ring-1 ring-[#111111] ring-offset-2' : 'ring-1 ring-[#D4D4D8]'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full block"
                        style={{ backgroundColor: c.hex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Size Selector Grid with Diagonal Strike-Through for Sold Out Sizes */}
          <div>
            <div className="flex items-center justify-between text-xs tracking-[0.12em] uppercase mb-3">
              <div>
                <span className="font-semibold text-[#111111]">SIZE:</span>{' '}
                <span className="text-[#525252]">{selectedSize}</span>
              </div>
              <span className="text-[11px] text-[#737373] tabular-nums">
                {isSizeSoldOut
                  ? `Size ${selectedSize} sold out`
                  : `${selectedSizeStock} unit${selectedSizeStock === 1 ? '' : 's'} in ${selectedSize}`}
              </span>
            </div>

            <div className="grid grid-cols-6 border-l border-[#D4D4D4]">
              {ALL_SIZES.map((sz) => {
                const count = product.sizeStock[sz] ?? 0;
                const soldOut = count === 0;
                const active = selectedSize === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setSelectedSize(sz);
                      setQuantity(1);
                    }}
                    aria-label={`Size ${sz}${soldOut ? ' (sold out)' : ` (${count} available)`}`}
                    aria-pressed={active}
                    className={`relative h-12 border-y border-r text-xs tracking-[0.08em] uppercase transition-colors cursor-pointer overflow-hidden ${
                      active
                        ? 'border-[#111111] z-10 ring-1 ring-[#111111] text-[#111111] font-semibold bg-white'
                        : 'border-[#D4D4D4] text-[#525252] hover:border-[#737373]'
                    } ${soldOut ? 'text-[#A3A3A3]' : ''}`}
                  >
                    <span className="relative z-10">{sz}</span>
                    {soldOut && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 w-full h-full"
                        aria-hidden="true"
                      >
                        <line
                          x1="0"
                          y1="0"
                          x2="100"
                          y2="100"
                          stroke="#D4D4D4"
                          strokeWidth="1.5"
                        />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity Stepper + Primary Action Row */}
          <div className="flex flex-col gap-3 pt-1">
            <div className="flex items-stretch gap-3">
              <div className="inline-flex items-center border border-[#111111] h-12 shrink-0">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={isSizeSoldOut || quantity <= 1}
                  aria-label="Decrease quantity"
                  className="w-10 h-full inline-flex items-center justify-center text-[#111111] disabled:text-[#A3A3A3] cursor-pointer disabled:cursor-not-allowed"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span
                  className="w-10 text-center text-sm font-medium tabular-nums select-none"
                  aria-live="polite"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.max(1, selectedSizeStock), q + 1))
                  }
                  disabled={isSizeSoldOut || quantity >= selectedSizeStock}
                  aria-label="Increase quantity"
                  className="w-10 h-full inline-flex items-center justify-center text-[#111111] disabled:text-[#A3A3A3] cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={isSizeSoldOut}
                onClick={handleAdd}
                className={`flex-1 h-12 text-xs font-medium tracking-[0.18em] uppercase transition-colors ${
                  isSizeSoldOut
                    ? 'border border-[#D4D4D4] text-[#9A9A9A] bg-white cursor-not-allowed'
                    : 'bg-[#111111] text-white hover:bg-[#2A2A2A] cursor-pointer'
                }`}
              >
                {isSizeSoldOut ? 'SOLD OUT' : 'ADD TO BAG'}
              </button>
            </div>

            <button
              type="button"
              disabled={isSizeSoldOut}
              onClick={handleBuyItNow}
              className={`w-full h-12 border text-xs font-medium tracking-[0.18em] uppercase transition-colors ${
                isSizeSoldOut
                  ? 'border-[#E5E5E5] text-[#A3A3A3] bg-white cursor-not-allowed'
                  : 'border-[#111111] text-[#111111] bg-white hover:bg-[#111111] hover:text-white cursor-pointer'
              }`}
            >
              BUY IT NOW
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullProduct(product, activeColorObj.name);
              }}
              className="mt-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs tracking-[0.14em] uppercase text-[#525252] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
            >
              <span>View Full Product Page</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
