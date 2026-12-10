import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Minus,
  Plus,
  Star,
} from 'lucide-react';
import { EDITORIAL_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import type { Product, SizeKey } from '../types';
import {
  ALL_SIZES,
  buildProductSlides,
  calculateProductTotalStock,
  FREE_SHIPPING_THRESHOLD,
  getEffectiveThreshold,
  getRelatedProducts,
} from '../utils/inventoryLogic';
import type { InfoPageSlug } from '../utils/infoPages';
import { computeReviewStats, sanitizeOptionalProductUrl } from '../utils/reviewsLogic';
import { getCatalogPath } from '../utils/sitemap';
import { GarmentVisual } from './GarmentVisual';
import type { AppView } from './Navbar';
import { PageConnectStrip } from './PageConnectStrip';
import { ProductCard } from './ProductCard';
import { ReviewsSection } from './ReviewsSection';
import { ScrollReveal } from './ScrollReveal';

interface ProductDetailPageProps {
  product: Product;
  initialColor?: string;
  onBack: () => void;
  onBuyNow: () => void;
  onQuickView: (product: Product, preferredColor?: string) => void;
  onOpenProduct: (product: Product, preferredColor?: string) => void;
  onExpandProduct?: (product: Product, preferredColor?: string, slideIndex?: number) => void;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

export function ProductDetailPage({
  product,
  initialColor,
  onBack,
  onBuyNow,
  onQuickView,
  onOpenProduct,
  onExpandProduct,
  onNavigate,
  onOpenInfoPage,
}: ProductDetailPageProps) {
  const {
    products,
    addToCart,
    alertSettings,
    formatStorePrice,
    likedProductIds,
    toggleProductLike,
    reviews,
  } = useStore();
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<SizeKey>('S');
  const [quantity, setQuantity] = useState<number>(1);
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);

  const isLiked = likedProductIds.includes(product.id);
  const rawLikesCount = typeof product.likesCount === 'number' ? product.likesCount : 0;
  const likesCount = Math.max(isLiked ? 1 : 0, rawLikesCount);
  const externalLinkResult = useMemo(
    () => sanitizeOptionalProductUrl(product.externalProductUrl),
    [product.externalProductUrl]
  );
  const productReviewStats = useMemo(() => {
    const productReviews = reviews.filter(
      (r) => r.scope === 'product' && r.productId === product.id
    );
    return computeReviewStats(productReviews);
  }, [reviews, product.id]);

  const sliderRef = useRef<HTMLDivElement | null>(null);
  const relatedSliderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const defaultColor = initialColor || product.colors[0]?.name || '';
    setSelectedColor(defaultColor);
    const firstInStock = ALL_SIZES.find((sz) => (product.sizeStock[sz] ?? 0) > 0) ?? 'S';
    setSelectedSize(firstInStock);
    setQuantity(1);
    setActiveSlideIdx(0);
    if (sliderRef.current) {
      sliderRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [product.id, initialColor]);

  const activeColorIdx = useMemo(() => {
    const idx = product.colors.findIndex((c) => c.name === selectedColor);
    return idx >= 0 ? idx : 0;
  }, [product, selectedColor]);

  const slides = useMemo(() => {
    const fallbackCampaign =
      product.category === 'Tracksuits'
        ? EDITORIAL_IMAGES.tracksuits
        : product.category === 'Outerwear'
          ? EDITORIAL_IMAGES.newReleases
          : EDITORIAL_IMAGES.lookbookSet;
    return buildProductSlides(product, activeColorIdx, fallbackCampaign);
  }, [product, activeColorIdx]);

  const relatedProducts = useMemo(
    () => getRelatedProducts(products, product.id, 8),
    [products, product.id]
  );

  const slideRelated = (direction: -1 | 1) => {
    const el = relatedSliderRef.current;
    if (!el) return;
    const distance = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  const totalStock = calculateProductTotalStock(product.sizeStock);
  const selectedSizeStock = product.sizeStock[selectedSize] ?? 0;
  const isAllSoldOut = totalStock === 0;
  const isSizeSoldOut = selectedSizeStock === 0;
  const threshold = getEffectiveThreshold(product, alertSettings.globalThreshold);
  const activeColorObj = product.colors[activeColorIdx] ?? product.colors[0];

  const scrollToSlide = (nextIdx: number) => {
    const bounded = Math.max(0, Math.min(slides.length - 1, nextIdx));
    setActiveSlideIdx(bounded);
    if (sliderRef.current) {
      const target = sliderRef.current.children[bounded] as HTMLElement | undefined;
      if (target) {
        sliderRef.current.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
      }
    }
  };

  const handleSliderScroll = () => {
    const el = sliderRef.current;
    if (!el || slides.length === 0) return;
    const width = el.clientWidth || 1;
    const idx = Math.round(el.scrollLeft / width);
    const bounded = Math.max(0, Math.min(slides.length - 1, idx));
    if (bounded !== activeSlideIdx) setActiveSlideIdx(bounded);
  };

  const handleAddToBag = () => {
    if (isSizeSoldOut) return;
    addToCart(product, activeColorObj?.name || 'Default', selectedSize, quantity);
  };

  const handleBuyItNow = () => {
    if (isSizeSoldOut) return;
    const ok = addToCart(product, activeColorObj?.name || 'Default', selectedSize, quantity);
    if (ok) onBuyNow();
  };

  return (
    <main className="bg-white">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-6 pb-20">
        {/* Breadcrumb & Back */}
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-[#EFEFEF] mb-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs tracking-[0.14em] uppercase text-[#525252] hover:text-[#111111] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[11px] tracking-[0.12em] uppercase text-[#737373] truncate"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('front');
              }}
              className="hover:text-[#111111] transition-colors shrink-0"
            >
              Home
            </a>
            <span aria-hidden="true">/</span>
            <a
              href="/store"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('home');
              }}
              className="hover:text-[#111111] transition-colors shrink-0"
            >
              Store
            </a>
            <span aria-hidden="true">/</span>
            <a
              href={getCatalogPath(product.category)}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('catalog', product.category);
              }}
              className="hover:text-[#111111] transition-colors shrink-0"
            >
              {product.category}
            </a>
            <span aria-hidden="true">/</span>
            <span className="text-[#111111] truncate">{product.name}</span>
          </nav>
        </div>

        {/* Contiguous 2-Column PDP Split: Gallery Left + Sticky Purchase Module Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-start">
          {/* Left Column: Multi-Image Slider + Thumbnail Strip */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative bg-transparent overflow-hidden">
              <div
                ref={sliderRef}
                onScroll={handleSliderScroll}
                aria-label="Full product image gallery"
                className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory"
              >
                {slides.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className="w-full aspect-[3/4] max-h-[580px] shrink-0 snap-center relative"
                  >
                    <button
                      type="button"
                      onClick={() => onExpandProduct?.(product, activeColorObj?.name, idx)}
                      data-testid={`pdp-expand-slide-${idx}`}
                      aria-label={`Expand ${product.name} (${slide.label}) to full screen`}
                      className="block w-full h-full cursor-zoom-in"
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
                    <span className="pointer-events-none absolute top-4 left-4 bg-white/90 px-3 py-1 text-[10px] font-medium tracking-[0.16em] uppercase text-[#111111]">
                      {slide.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Gallery Prev / Next Overlay Controls */}
              <button
                type="button"
                onClick={() => scrollToSlide(activeSlideIdx - 1)}
                disabled={activeSlideIdx === 0}
                aria-label="Previous gallery image"
                className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 border border-[#E5E5E5] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide(activeSlideIdx + 1)}
                disabled={activeSlideIdx >= slides.length - 1}
                aria-label="Next gallery image"
                className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 border border-[#E5E5E5] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Thumbnail Strip */}
            <div
              className={`grid gap-2.5 ${
                slides.length > 4 ? 'grid-cols-4 sm:grid-cols-7' : 'grid-cols-4'
              }`}
            >
              {slides.map((slide, idx) => {
                const active = idx === activeSlideIdx;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`Select ${slide.label}`}
                    aria-pressed={active}
                    className={`aspect-[3/4] bg-transparent border transition-all duration-300 cursor-pointer overflow-hidden hover:-translate-y-0.5 ${
                      active ? 'border-[#111111]' : 'border-transparent hover:border-[#D4D4D4]'
                    }`}
                  >
                    <GarmentVisual
                      product={product}
                      colorHex={slide.colorHex}
                      accentHex={slide.accentHex}
                      imageSrcOverride={slide.imageUrl}
                      viewMode={slide.viewMode}
                      fit="contain"
                      compact
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Sticky Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div className="pb-5 border-b border-[#EFEFEF]">
              <p className="text-[11px] tracking-[0.16em] uppercase text-[#737373] mb-2">
                {product.collection} · {product.sku}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[0.04em] uppercase text-[#111111]">
                {product.name}
              </h1>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xl text-[#111111] font-medium tabular-nums">
                    {formatStorePrice(product.price)}
                  </span>
                  {isAllSoldOut ? (
                    <span className="bg-[#111111] text-white text-[10px] font-medium tracking-[0.14em] uppercase px-3 py-1">
                      SOLD OUT
                    </span>
                  ) : totalStock <= threshold ? (
                    <span className="text-xs font-medium text-[#B45309] tabular-nums">
                      Low Stock · {totalStock} units left
                    </span>
                  ) : (
                    <span className="text-xs text-[#525252] tabular-nums">
                      In Stock · {totalStock} available
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleProductLike(product.id)}
                    data-testid="pdp-like-btn"
                    aria-pressed={isLiked}
                    aria-label={isLiked ? `Unlike ${product.name}` : `Like ${product.name}`}
                    className={`inline-flex items-center gap-1.5 h-9 px-3.5 border text-xs font-medium tracking-[0.1em] uppercase transition-colors cursor-pointer ${
                      isLiked
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#D4D4D4] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${isLiked ? 'fill-white text-white' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isLiked ? 'Liked' : 'Like'}</span>
                    <span data-testid="pdp-like-count" className="tabular-nums">
                      ({likesCount.toLocaleString()})
                    </span>
                  </button>
                </div>
              </div>

              {productReviewStats.count > 0 && (
                <a
                  href="#product-reviews"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#525252] hover:text-[#111111] transition-colors"
                >
                  <Star className="w-3.5 h-3.5 fill-[#111111] text-[#111111]" aria-hidden="true" />
                  <span className="font-semibold text-[#111111] tabular-nums">
                    {productReviewStats.averageRating.toFixed(1)}
                  </span>
                  <span>
                    · {productReviewStats.count}{' '}
                    {productReviewStats.count === 1 ? 'review' : 'reviews'}
                  </span>
                </a>
              )}
            </div>

            <p className="text-sm text-[#525252] leading-relaxed">
              {product.description}
            </p>

            {/* Color Selection */}
            {product.colors.length > 1 && (
              <div>
                <div className="text-xs tracking-[0.12em] uppercase text-[#111111] mb-3">
                  <span className="font-semibold">COLOR:</span>{' '}
                  <span className="text-[#525252]">{activeColorObj?.name}</span>
                </div>
                <div
                  className="flex flex-wrap items-center gap-3"
                  role="radiogroup"
                  aria-label={`Select color for ${product.name}`}
                >
                  {product.colors.map((c) => {
                    const active = c.name === activeColorObj?.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedColor(c.name)}
                        aria-label={`Select color ${c.name}`}
                        title={c.name}
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                          active ? 'ring-1 ring-[#111111] ring-offset-2' : 'ring-1 ring-[#D4D4D8]'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full block"
                          style={{ backgroundColor: c.hex }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selection */}
            <div data-testid="pdp-size-selector">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tracking-[0.12em] uppercase mb-3">
                <div>
                  <span className="font-semibold text-[#111111]">SIZE:</span>{' '}
                  <span className="text-[#525252]">{selectedSize}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-[#737373] tabular-nums">
                    {isSizeSoldOut
                      ? `Size ${selectedSize} sold out`
                      : `${selectedSizeStock} left in ${selectedSize}`}
                  </span>
                  <a
                    href="/size-guide"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenInfoPage('size-guide');
                    }}
                    data-testid="pdp-size-guide-link"
                    className="text-[11px] text-[#111111] underline underline-offset-4 hover:text-[#525252] transition-colors"
                  >
                    Size &amp; Fit Guide
                  </a>
                </div>
              </div>

              <div
                className="grid grid-cols-6 gap-2"
                role="radiogroup"
                aria-label={`Select size for ${product.name}`}
              >
                {ALL_SIZES.map((sz) => {
                  const count = product.sizeStock[sz] ?? 0;
                  const soldOut = count === 0;
                  const active = selectedSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setSelectedSize(sz);
                        setQuantity(1);
                      }}
                      data-testid={`pdp-size-option-${sz}`}
                      aria-label={`Size ${sz}${soldOut ? ' (sold out)' : ` (${count} available)`}`}
                      className={`relative h-12 border bg-white text-xs tracking-[0.08em] uppercase transition-colors cursor-pointer overflow-hidden ${
                        active
                          ? 'border-[#111111] ring-1 ring-[#111111] text-[#111111] font-semibold'
                          : 'border-[#E5E5E5] text-[#525252] hover:border-[#111111] hover:text-[#111111]'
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

            {/* Purchase Buttons */}
            <div className="space-y-3 pt-2">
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
                  <span className="w-10 text-center text-sm font-medium tabular-nums select-none">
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
                  onClick={handleAddToBag}
                  className={`flex-1 h-12 text-xs font-medium tracking-[0.18em] uppercase transition-all duration-300 ${
                    isSizeSoldOut
                      ? 'border border-[#D4D4D4] text-[#9A9A9A] bg-white cursor-not-allowed'
                      : 'rfh-btn-sheen bg-[#111111] text-white hover:bg-[#2A2A2A] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer'
                  }`}
                >
                  {isSizeSoldOut ? 'SOLD OUT' : 'ADD TO BAG'}
                </button>
              </div>

              <button
                type="button"
                disabled={isSizeSoldOut}
                onClick={handleBuyItNow}
                className={`w-full h-12 border text-xs font-medium tracking-[0.18em] uppercase transition-all duration-300 ${
                  isSizeSoldOut
                    ? 'border-[#E5E5E5] text-[#A3A3A3] bg-white cursor-not-allowed'
                    : 'rfh-btn-sheen border-[#111111] text-[#111111] bg-white hover:bg-[#111111] hover:text-white hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer'
                }`}
              >
                BUY IT NOW
              </button>

              {externalLinkResult.ok && externalLinkResult.url && (
                <a
                  href={externalLinkResult.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="pdp-external-link"
                  className="w-full h-11 border border-[#D4D4D4] text-xs font-medium tracking-[0.16em] uppercase text-[#111111] hover:border-[#111111] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>View Product Link</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            {/* Quiet Craftsmanship & Worldwide Shipping Notes with Direct Policy Links */}
            <div className="pt-6 border-t border-[#EFEFEF] space-y-2.5 text-xs text-[#525252]">
              <p>
                <a
                  href="/shipping"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenInfoPage('shipping');
                  }}
                  className="font-medium text-[#111111] underline underline-offset-4 hover:text-[#525252]"
                >
                  Worldwide Shipping
                </a>
                : Express tracked delivery to 190+ countries. Free express shipping over {formatStorePrice(FREE_SHIPPING_THRESHOLD)}.
              </p>
              <p>
                <a
                  href="/authenticity"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenInfoPage('authenticity');
                  }}
                  className="font-medium text-[#111111] underline underline-offset-4 hover:text-[#525252]"
                >
                  Quality &amp; Garment Care
                </a>
                : Inspected before dispatch · Live store inventory tracking.
              </p>
              <p>
                <a
                  href="/returns"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenInfoPage('returns');
                  }}
                  className="font-medium text-[#111111] underline underline-offset-4 hover:text-[#525252]"
                >
                  Returns Policy
                </a>
                : 14-day unworn exchange &amp; return guarantee.
              </p>
            </div>
          </div>
        </div>

        {/* Product Reviews & Star Ratings */}
        <ScrollReveal>
          <ReviewsSection scope="product" product={product} />
        </ScrollReveal>

        {/* YOU MAY ALSO LIKE — Horizontal Sliding Product Carousel */}
        {relatedProducts.length > 0 && (
          <ScrollReveal>
            <section
              aria-labelledby="you-may-like-heading"
              className="mt-20 pt-14 border-t border-[#EAEAEA]"
            >
              <div className="flex items-center justify-between gap-4 mb-8">
                <div>
                  <h2
                    id="you-may-like-heading"
                    className="text-xs font-semibold tracking-[0.2em] uppercase text-[#111111]"
                  >
                    YOU MAY ALSO LIKE
                  </h2>
                  <p className="text-xs text-[#737373] mt-1">
                    Slide to browse more Belvaraw Raw Fashion Hub products
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => slideRelated(-1)}
                    aria-label="Slide related products left"
                    className="w-9 h-9 border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => slideRelated(1)}
                    aria-label="Slide related products right"
                    className="w-9 h-9 border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={relatedSliderRef}
                aria-label="You may also like horizontal product slider"
                className="flex gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-3"
              >
                {relatedProducts.map((rel) => (
                  <div
                    key={rel.id}
                    className="w-[78%] sm:w-[44%] lg:w-[23.5%] shrink-0 snap-start"
                  >
                    <ProductCard
                      product={rel}
                      onQuickView={onQuickView}
                      onOpenProduct={onOpenProduct}
                    />
                  </div>
                ))}
              </div>
            </section>
          </ScrollReveal>
        )}
      </div>

      <PageConnectStrip
        currentPageKey="product"
        onNavigate={onNavigate}
        onOpenInfoPage={onOpenInfoPage}
      />
    </main>
  );
}
