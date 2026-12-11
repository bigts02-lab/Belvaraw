import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, Star } from 'lucide-react';
import { STOREFRONT_DESIGN_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import { useScrollAutoIndex } from '../hooks/useScrollAutoIndex';
import type { Product } from '../types';
import { normalizeStoreAiConfig } from '../utils/geminiStoreLogic';
import type { InfoPageSlug } from '../utils/infoPages';
import { normalizeHeroVideoConfig, resolveHeroVideoSource } from '../utils/heroMedia';
import { computeReviewStats } from '../utils/reviewsLogic';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import { ComboBuilderSection } from './ComboBuilderSection';
import { ProductCard } from './ProductCard';
import { ScrollCrossfadeImageStack } from './ScrollCrossfadeImageStack';
import { ScrollReveal } from './ScrollReveal';
import type { AppView } from './Navbar';

interface StorefrontHomeProps {
  onQuickView: (product: Product, preferredColor?: string) => void;
  onOpenProduct: (product: Product, preferredColor?: string) => void;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
  onOpenStylist?: () => void;
  onComboAdded: () => void;
}

const MARQUEE_ITEMS = [
  'BELVARAW RAW FASHION HUB',
  'NEW SEASON ARRIVALS',
  'CLOTHING, LEATHER BAGS & SHOES',
  'QUALITY FABRICS & FINISH',
  'WORLDWIDE EXPRESS DELIVERY',
  'EASY 14-DAY RETURNS',
];

const CATEGORY_CARDS = [
  {
    id: 'cat-bags',
    label: 'BAGS',
    targetCategory: 'Bags',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialBags,
      STOREFRONT_DESIGN_IMAGES.editorialTote,
      STOREFRONT_DESIGN_IMAGES.heroBoutique,
    ],
  },
  {
    id: 'cat-shoes',
    label: 'SHOES',
    targetCategory: 'Shoes',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialBoots,
      STOREFRONT_DESIGN_IMAGES.heroRunwayDark,
      STOREFRONT_DESIGN_IMAGES.heroConcreteGallery,
    ],
  },
  {
    id: 'cat-jackets',
    label: 'JACKETS',
    targetCategory: 'Outerwear',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialLeather,
      STOREFRONT_DESIGN_IMAGES.editorialCoat,
      STOREFRONT_DESIGN_IMAGES.editorialSculpted,
    ],
  },
  {
    id: 'cat-women',
    label: 'WOMEN',
    targetCategory: 'Women',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialSilhouette,
      STOREFRONT_DESIGN_IMAGES.editorialLinen,
      STOREFRONT_DESIGN_IMAGES.editorialPortrait,
    ],
  },
  {
    id: 'cat-accessories',
    label: 'ACCESSORIES',
    targetCategory: 'Accessories',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialHeadwear,
      STOREFRONT_DESIGN_IMAGES.editorialTote,
      STOREFRONT_DESIGN_IMAGES.heroMinimalRack,
    ],
  },
  {
    id: 'cat-hoodies',
    label: 'HOODIES',
    targetCategory: 'Tops',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialStreet,
      STOREFRONT_DESIGN_IMAGES.editorialWardrobe,
      STOREFRONT_DESIGN_IMAGES.editorialSculpted,
    ],
  },
  {
    id: 'cat-trousers',
    label: 'TROUSERS',
    targetCategory: 'Bottoms',
    images: [
      STOREFRONT_DESIGN_IMAGES.editorialDenim,
      STOREFRONT_DESIGN_IMAGES.editorialAtelier,
      STOREFRONT_DESIGN_IMAGES.editorialStreet,
    ],
  },
  {
    id: 'cat-tracksuits',
    label: 'TRACKSUITS',
    targetCategory: 'Tracksuits',
    images: [
      STOREFRONT_DESIGN_IMAGES.heroRunwayDark,
      STOREFRONT_DESIGN_IMAGES.editorialSilhouette,
      STOREFRONT_DESIGN_IMAGES.editorialCoat,
    ],
  },
];

const SPLIT_NEW_RELEASES_IMAGES = [
  STOREFRONT_DESIGN_IMAGES.editorialAtelier,
  STOREFRONT_DESIGN_IMAGES.editorialWardrobe,
  STOREFRONT_DESIGN_IMAGES.heroMinimalRack,
];

const SPLIT_TRACKSUITS_IMAGES = [
  STOREFRONT_DESIGN_IMAGES.editorialSculpted,
  STOREFRONT_DESIGN_IMAGES.heroRunwayDark,
  STOREFRONT_DESIGN_IMAGES.editorialLinen,
];

const ATELIER_CROC_IMAGES = [
  STOREFRONT_DESIGN_IMAGES.editorialLeather,
  STOREFRONT_DESIGN_IMAGES.heroBoutique,
  STOREFRONT_DESIGN_IMAGES.heroConcreteGallery,
];

const FEATURED_STEP = 4;

interface CategoryScrollCardProps {
  card: (typeof CATEGORY_CARDS)[number];
  cardIndex: number;
  sectionRef: React.RefObject<HTMLElement | null>;
  onSelect: (category: string) => void;
}

function CategoryScrollCard({
  card,
  cardIndex,
  sectionRef,
  onSelect,
}: CategoryScrollCardProps) {
  const activeImgIdx = useScrollAutoIndex({
    containerRef: sectionRef,
    imageCount: card.images.length,
    staggerOffset: cardIndex * 0.16,
    autoIntervalMs: 12000 + cardIndex * 900,
  });

  return (
    <button
      type="button"
      onClick={() => onSelect(card.targetCategory)}
      className="group relative aspect-[3/4] overflow-hidden bg-[#1A1A1A] cursor-pointer text-center transition-transform duration-300 hover:-translate-y-1"
    >
      <ScrollCrossfadeImageStack
        images={card.images}
        activeIndex={activeImgIdx}
        alt={card.label}
        imgClassName="group-hover:scale-105"
      />
      <div
        className="absolute inset-0 z-[2] bg-black/32 group-hover:bg-black/45 transition-colors"
        aria-hidden="true"
      />
      <span className="absolute inset-0 z-[3] flex items-center justify-center text-white text-xs sm:text-sm font-semibold tracking-[0.2em] uppercase">
        {card.label}
      </span>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-[3] flex items-center gap-1"
      >
        {card.images.map((_, dotIdx) => (
          <span
            key={dotIdx}
            className={`h-[2px] transition-all duration-300 ${
              dotIdx === activeImgIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
            }`}
          />
        ))}
      </div>
    </button>
  );
}

export function StorefrontHome({
  onQuickView,
  onOpenProduct,
  onNavigate,
  onOpenStylist,
  onComboAdded,
}: StorefrontHomeProps) {
  const { products, reviews, storeSettings } = useStore();
  const [stripOffset, setStripOffset] = useState(0);
  const [visibleFeaturedCount, setVisibleFeaturedCount] = useState(FEATURED_STEP);

  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);
  const storeReviewStats = useMemo(
    () => computeReviewStats(reviews.filter((r) => r.scope === 'store')),
    [reviews]
  );

  const newDropsSliderRef = useRef<HTMLDivElement | null>(null);
  const bagsShoesSliderRef = useRef<HTMLDivElement | null>(null);
  const womenSliderRef = useRef<HTMLDivElement | null>(null);
  const accessoriesSliderRef = useRef<HTMLDivElement | null>(null);
  const categorySectionRef = useRef<HTMLElement | null>(null);
  const splitBannerRef = useRef<HTMLElement | null>(null);
  const crocBannerRef = useRef<HTMLElement | null>(null);

  const splitNewReleasesIdx = useScrollAutoIndex({
    containerRef: splitBannerRef,
    imageCount: SPLIT_NEW_RELEASES_IMAGES.length,
    staggerOffset: 0,
    autoIntervalMs: 12000,
  });

  const splitTracksuitsIdx = useScrollAutoIndex({
    containerRef: splitBannerRef,
    imageCount: SPLIT_TRACKSUITS_IMAGES.length,
    staggerOffset: 0.25,
    autoIntervalMs: 13200,
  });

  const crocSpotlightIdx = useScrollAutoIndex({
    containerRef: crocBannerRef,
    imageCount: ATELIER_CROC_IMAGES.length,
    staggerOffset: 0.1,
    autoIntervalMs: 12500,
  });

  // Use all featured products first, then remaining catalog items for rich Load More experience
  const orderedFeaturedPool = [
    ...products.filter((p) => p.featured),
    ...products.filter((p) => !p.featured),
  ];
  const displayedFeatured = orderedFeaturedPool.slice(0, visibleFeaturedCount);
  const remainingFeatured = Math.max(0, orderedFeaturedPool.length - visibleFeaturedCount);

  const slidingShowcaseProducts = products.slice(0, 8);
  const bagsAndShoesProducts = products.filter(
    (p) => p.category === 'Bags' || p.category === 'Shoes'
  );
  const womenProducts = products.filter((p) => p.category === 'Women');
  const accessoryProducts = products.filter((p) => p.category === 'Accessories');

  const visibleStripCards = CATEGORY_CARDS.slice(stripOffset, stripOffset + 4);
  const maxOffset = Math.max(0, CATEGORY_CARDS.length - 4);
  const progressPercent = maxOffset === 0 ? 100 : ((stripOffset + 1) / (maxOffset + 1)) * 100;

  const slideTrack = (ref: React.RefObject<HTMLDivElement | null>, direction: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const distance = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  const heroConfig = useMemo(
    () => normalizeHeroVideoConfig(storeSettings.contact.heroVideo),
    [storeSettings.contact.heroVideo]
  );
  const heroMedia = useMemo(
    () => resolveHeroVideoSource(heroConfig.videoUrl),
    [heroConfig.videoUrl]
  );

  return (
    <main className="bg-white w-full overflow-x-clip">
      {/* 1. Extended Full-Bleed Editorial Hero Fashion Video with Overlay Typography (No Direction Buttons) */}
      <section
        aria-label="Storefront Hero Campaign"
        data-testid="hero-video-section"
        data-hero-media-kind={heroMedia.kind}
        className="relative w-full h-[94vh] min-h-[760px] sm:h-[98vh] sm:min-h-[880px] lg:min-h-[940px] max-h-[1200px] overflow-hidden bg-[#0A0A0A]"
      >
        <img
          src={heroConfig.posterUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        {heroMedia.kind === 'native' ? (
          <video
            key={heroMedia.src}
            poster={heroConfig.posterUrl}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-label="Raw Fashion Hub seasonal runway and atelier campaign film"
            className="absolute inset-0 w-full h-full object-cover object-center"
          >
            {heroMedia.isDefault ? (
              <>
                <source src="/assets/hero-campaign.webm" type="video/webm" />
                <source src="/assets/hero-campaign.mp4" type="video/mp4" />
              </>
            ) : (
              <source src={heroMedia.src} />
            )}
          </video>
        ) : (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <iframe
              key={heroMedia.embedUrl}
              src={heroMedia.embedUrl}
              title="Raw Fashion Hub Editorial Fashion Video"
              allow="autoplay; fullscreen; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 min-w-full min-h-full w-[177.78vh] h-[56.25vw] border-0 pointer-events-none"
            />
          </div>
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/30 to-black/22 pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 h-full max-w-[1440px] mx-auto px-6 sm:px-10 flex flex-col justify-end pb-24 sm:pb-32 lg:pb-44">
          <div className="max-w-3xl animate-rfh-fade-up">
            <p
              data-testid="hero-video-eyebrow"
              className="text-[11px] sm:text-xs font-medium tracking-[0.28em] uppercase text-white/85 mb-4"
            >
              {heroConfig.eyebrow}
            </p>
            <h1
              data-testid="hero-video-headline"
              className="font-display text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-[-0.025em] text-white leading-[1.03] animate-rfh-hero-reveal"
              style={{ textWrap: 'balance' }}
            >
              {heroConfig.headline}
            </h1>
            <p
              data-testid="hero-video-subtitle"
              className="mt-5 text-sm sm:text-base lg:text-lg text-white/85 max-w-xl leading-relaxed font-normal"
            >
              {heroConfig.subtitle}
            </p>
          </div>
        </div>
      </section>

      {/* 1B. Kinetic Editorial Marquee Banner */}
      <div
        aria-hidden="true"
        className="w-full bg-[#111111] text-white border-y border-white/10 overflow-hidden py-3.5 select-none"
      >
        <div className="animate-rfh-marquee">
          {[0, 1].map((loopIdx) => (
            <div key={loopIdx} className="flex items-center shrink-0">
              {MARQUEE_ITEMS.map((item) => (
                <span
                  key={`${loopIdx}-${item}`}
                  className="inline-flex items-center gap-6 px-6 text-[11px] font-medium tracking-[0.26em] uppercase text-white/90 whitespace-nowrap"
                >
                  <span>{item}</span>
                  <span className="w-1 h-1 bg-white/45 rotate-45 inline-block" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 2. SLIDING EDITION REEL — Smooth Horizontal Storefront Product Slider */}
      {slidingShowcaseProducts.length > 0 && (
        <section
          aria-labelledby="sliding-reel-heading"
          className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-14 pb-8 border-b border-[#EFEFEF]"
        >
          <div className="flex items-center justify-between gap-4 mb-7">
            <div>
              <p className="text-[10px] tracking-[0.2em] uppercase text-[#737373] mb-1">
                JUST IN
              </p>
              <h2
                id="sliding-reel-heading"
                className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-[#111111]"
              >
                NEW ARRIVALS
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => slideTrack(newDropsSliderRef, -1)}
                aria-label="Slide new releases left"
                className="w-9 h-9 border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => slideTrack(newDropsSliderRef, 1)}
                aria-label="Slide new releases right"
                className="w-9 h-9 border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={newDropsSliderRef}
            aria-label="New releases horizontal product slider"
            className="flex gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-4"
          >
            {slidingShowcaseProducts.map((product) => (
              <div
                key={`slide-${product.id}`}
                className="w-[78%] sm:w-[44%] lg:w-[23.5%] shrink-0 snap-start"
              >
                <ProductCard
                  product={product}
                  onQuickView={onQuickView}
                  onOpenProduct={onOpenProduct}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. FEATURED Product Grid with LOAD MORE Button */}
      <section
        aria-labelledby="featured-heading"
        className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 sm:py-20"
      >
        <div className="flex items-center justify-between mb-8">
          <h2
            id="featured-heading"
            className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]"
          >
            FEATURED
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('catalog', 'All')}
            className="text-xs tracking-[0.1em] text-[#111111] underline underline-offset-4 hover:text-[#525252] cursor-pointer"
          >
            Shop All
          </button>
        </div>

        <ScrollReveal>
          {displayedFeatured.length === 0 ? (
            <div className="py-16 px-6 text-center border border-[#EFEFEF] bg-[#FAFAFA]">
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#737373] mb-2">
                New Collection Coming Soon
              </p>
              <p className="text-sm text-[#525252] max-w-md mx-auto leading-relaxed">
                Our new clothing, footwear, and bag styles are being prepared and will appear here as soon as they are added.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12">
              {displayedFeatured.map((product, idx) => (
                <div
                  key={product.id}
                  className="animate-rfh-fade-up"
                  style={{ animationDelay: `${Math.min(idx % 4, 3) * 65}ms` }}
                >
                  <ProductCard
                    product={product}
                    onQuickView={onQuickView}
                    onOpenProduct={onOpenProduct}
                  />
                </div>
              ))}
            </div>
          )}
        </ScrollReveal>

        {/* LOAD MORE Button */}
        {remainingFeatured > 0 && (
          <div className="mt-12 flex flex-col items-center gap-3">
            <p className="text-xs text-[#737373] tabular-nums">
              Showing {displayedFeatured.length} of {orderedFeaturedPool.length} products
            </p>
            <button
              type="button"
              onClick={() =>
                setVisibleFeaturedCount((prev) =>
                  Math.min(orderedFeaturedPool.length, prev + FEATURED_STEP)
                )
              }
              className="px-10 py-3.5 border border-[#111111] bg-white text-[#111111] text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#111111] hover:text-white hover:scale-[1.01] active:scale-[0.98] transition-all cursor-pointer"
            >
              Load More ({remainingFeatured} Remaining)
            </button>
          </div>
        )}
      </section>

      {/* 4. BEST WORN TOGETHER — Interactive Combo Set Builder */}
      <ScrollReveal>
        <ComboBuilderSection onQuickView={onQuickView} onComboAdded={onComboAdded} />
      </ScrollReveal>

      {/* 5. 4-Column Category Strip Carousel (Scroll Auto-Changing Pictures) */}
      <section
        ref={categorySectionRef}
        aria-label="Shop by category"
        className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-12"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {visibleStripCards.map((card, cardIndex) => (
            <CategoryScrollCard
              key={card.id}
              card={card}
              cardIndex={cardIndex}
              sectionRef={categorySectionRef}
              onSelect={(category) => onNavigate('catalog', category)}
            />
          ))}
        </div>

        {/* Progress Bar + Square Arrows */}
        <div className="mt-5 flex items-center justify-between gap-6">
          <div className="flex-1 h-[2px] bg-[#E5E5E5] overflow-hidden">
            <div
              className="h-full bg-[#111111] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setStripOffset((o) => Math.max(0, o - 1))}
              disabled={stripOffset === 0}
              aria-label="Previous categories"
              className="w-10 h-10 border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:text-[#C4C4C4] disabled:border-[#EFEFEF] cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setStripOffset((o) => Math.min(maxOffset, o + 1))}
              disabled={stripOffset >= maxOffset}
              aria-label="Next categories"
              className="w-10 h-10 border border-[#D4D4D4] inline-flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:text-[#C4C4C4] disabled:border-[#EFEFEF] cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 6. 50/50 Split Full-Bleed Animated Editorial Banners: NEW RELEASES | TRACKSUITS */}
      <section
        ref={splitBannerRef}
        aria-label="Featured campaigns"
        className="w-full py-10 sm:py-14"
      >
        <div className="grid grid-cols-1 md:grid-cols-2">
          <button
            type="button"
            onClick={() => onNavigate('catalog', 'All')}
            className="group relative aspect-[4/5] sm:aspect-[4/4.4] overflow-hidden bg-[#18181B] text-left cursor-pointer"
          >
            <ScrollCrossfadeImageStack
              images={SPLIT_NEW_RELEASES_IMAGES}
              activeIndex={splitNewReleasesIdx}
              alt="New Releases Editorial"
              imgClassName="animate-rfh-breathe"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/3 z-[2] w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-rfh-sheen"
            />
            <div
              className="absolute inset-0 z-[2] bg-gradient-to-t from-black/75 via-black/20 to-transparent transition-opacity duration-500 group-hover:from-black/85"
              aria-hidden="true"
            />
            <div className="absolute top-6 left-8 sm:top-9 sm:left-12 z-[3] flex items-center gap-3">
              <span className="text-[10px] font-medium tracking-[0.26em] uppercase text-white/75">
                01 / NEW IN
              </span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                {SPLIT_NEW_RELEASES_IMAGES.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-[2px] transition-all duration-300 ${
                      idx === splitNewReleasesIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/40'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="absolute bottom-8 left-8 sm:bottom-12 sm:left-12 right-8 z-[3] transition-transform duration-500 ease-out group-hover:-translate-y-1">
              <p className="font-display text-lg sm:text-xl font-semibold tracking-[0.2em] uppercase text-white mb-2">
                NEW RELEASES
              </p>
              <span className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-white border-b border-white/80 pb-1 group-hover:border-white">
                <span>EXPLORE NOW</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('catalog', 'Tracksuits')}
            className="group relative aspect-[4/5] sm:aspect-[4/4.4] overflow-hidden bg-[#18181B] text-left cursor-pointer"
          >
            <ScrollCrossfadeImageStack
              images={SPLIT_TRACKSUITS_IMAGES}
              activeIndex={splitTracksuitsIdx}
              alt="Tracksuits Editorial"
              imgClassName="animate-rfh-breathe"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/3 z-[2] w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-rfh-sheen"
            />
            <div
              className="absolute inset-0 z-[2] bg-gradient-to-t from-black/75 via-black/20 to-transparent transition-opacity duration-500 group-hover:from-black/85"
              aria-hidden="true"
            />
            <div className="absolute top-6 left-8 sm:top-9 sm:left-12 z-[3] flex items-center gap-3">
              <span className="text-[10px] font-medium tracking-[0.26em] uppercase text-white/75">
                02 / SETS
              </span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                {SPLIT_TRACKSUITS_IMAGES.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-[2px] transition-all duration-300 ${
                      idx === splitTracksuitsIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/40'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="absolute bottom-8 left-8 sm:bottom-12 sm:left-12 right-8 z-[3] transition-transform duration-500 ease-out group-hover:-translate-y-1">
              <p className="font-display text-lg sm:text-xl font-semibold tracking-[0.2em] uppercase text-white mb-2">
                TRACKSUITS
              </p>
              <span className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-white border-b border-white/80 pb-1 group-hover:border-white">
                <span>EXPLORE NOW</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* 6B. Full-Width Animated Atelier Croc Leather Spotlight Banner (Scroll Auto-Changing) */}
      <section
        ref={crocBannerRef}
        aria-label="Leather and Denim Outerwear Campaign"
        className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-2 pb-6"
      >
        <ScrollReveal variant="scale">
          <div className="group relative w-full min-h-[340px] sm:min-h-[420px] overflow-hidden bg-[#141414]">
            <ScrollCrossfadeImageStack
              images={ATELIER_CROC_IMAGES}
              activeIndex={crocSpotlightIdx}
              alt="Leather and Denim Outerwear Collection"
              imgClassName="animate-rfh-breathe"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/3 z-[2] w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-rfh-sheen"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 z-[2] bg-gradient-to-r from-black/85 via-black/55 to-black/20"
            />
            <div className="relative z-10 h-full min-h-[340px] sm:min-h-[420px] flex flex-col justify-end sm:justify-center p-7 sm:p-14 max-w-xl">
              <div className="flex items-center gap-3 mb-3">
                <p className="text-[10px] font-semibold tracking-[0.28em] uppercase text-white/75">
                  FEATURED COLLECTION · OUTERWEAR
                </p>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  {ATELIER_CROC_IMAGES.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-[2px] transition-all duration-300 ${
                        idx === crocSpotlightIdx ? 'w-5 bg-white' : 'w-2 bg-white/40'
                      }`}
                    />
                  ))}
                </span>
              </div>
              <h2
                className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.02em] text-white leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                LEATHER &amp; DENIM JACKETS
              </h2>
              <p className="mt-3 text-xs sm:text-sm text-white/80 leading-relaxed max-w-md">
                Durable textured leather jackets and heavyweight washed denim layers designed for everyday wear and clean layering.
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigate('catalog', 'Outerwear')}
                  className="rfh-btn-sheen inline-flex items-center gap-2.5 px-7 py-3 bg-white text-[#111111] text-[11px] font-semibold tracking-[0.18em] uppercase hover:bg-[#F3F3F3] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 cursor-pointer"
                >
                  <span>Shop Outerwear</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 6C. BAGS & SHOES Sliding Showcase */}
      {bagsAndShoesProducts.length > 0 && (
        <section
          aria-labelledby="bags-shoes-heading"
          className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16 border-b border-[#EFEFEF]"
        >
          <div className="flex items-center justify-between mb-8 gap-4">
            <h2
              id="bags-shoes-heading"
              className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]"
            >
              BAGS &amp; SHOES
            </h2>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'Bags')}
                className="text-xs tracking-[0.08em] text-[#111111] underline underline-offset-4 hover:text-[#525252] cursor-pointer"
              >
                Shop Bags
              </button>
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'Shoes')}
                className="text-xs tracking-[0.08em] text-[#111111] underline underline-offset-4 hover:text-[#525252] cursor-pointer"
              >
                Shop Shoes
              </button>
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => slideTrack(bagsShoesSliderRef, -1)}
                  aria-label="Slide bags and shoes left"
                  className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => slideTrack(bagsShoesSliderRef, 1)}
                  aria-label="Slide bags and shoes right"
                  className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={bagsShoesSliderRef}
            className="flex gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {bagsAndShoesProducts.map((product) => (
              <div
                key={product.id}
                className="w-[80%] sm:w-[46%] lg:w-[23.5%] shrink-0 snap-start"
              >
                <ProductCard
                  product={product}
                  onQuickView={onQuickView}
                  onOpenProduct={onOpenProduct}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. WOMEN Sliding Showcase */}
      {womenProducts.length > 0 && (
        <section
          aria-labelledby="women-heading"
          className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16"
        >
          <div className="flex items-center justify-between mb-8 gap-4">
            <h2
              id="women-heading"
              className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]"
            >
              WOMEN
            </h2>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'Women')}
                className="text-xs tracking-[0.08em] text-[#111111] underline underline-offset-4 hover:text-[#525252] cursor-pointer"
              >
                Shop Women
              </button>
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => slideTrack(womenSliderRef, -1)}
                  aria-label="Slide women products left"
                  className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => slideTrack(womenSliderRef, 1)}
                  aria-label="Slide women products right"
                  className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={womenSliderRef}
            className="flex gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {womenProducts.map((product) => (
              <div
                key={product.id}
                className="w-[80%] sm:w-[46%] lg:w-[31.5%] shrink-0 snap-start"
              >
                <ProductCard
                  product={product}
                  onQuickView={onQuickView}
                  onOpenProduct={onOpenProduct}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. ACCESSORIES Sliding Showcase */}
      {accessoryProducts.length > 0 && (
        <section
          aria-labelledby="accessories-heading"
          className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16 border-t border-[#EFEFEF]"
        >
          <div className="flex items-center justify-between mb-8 gap-4">
            <h2
              id="accessories-heading"
              className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]"
            >
              ACCESSORIES
            </h2>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'Accessories')}
                className="text-xs tracking-[0.08em] text-[#111111] underline underline-offset-4 hover:text-[#525252] cursor-pointer"
              >
                Shop Accessories
              </button>
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => slideTrack(accessoriesSliderRef, -1)}
                  aria-label="Slide accessories left"
                  className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => slideTrack(accessoriesSliderRef, 1)}
                  aria-label="Slide accessories right"
                  className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={accessoriesSliderRef}
            className="flex gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {accessoryProducts.map((product) => (
              <div
                key={product.id}
                className="w-[80%] sm:w-[46%] lg:w-[31.5%] shrink-0 snap-start"
              >
                <ProductCard
                  product={product}
                  onQuickView={onQuickView}
                  onOpenProduct={onOpenProduct}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8B. BELVARAW AI STYLE ADVISOR CALLOUT (Visible when enabled in Admin Store Settings) */}
      {normalizeStoreAiConfig(storeSettings.contact.aiAssistant).enabled && onOpenStylist && (
        <section
          aria-labelledby="ai-stylist-callout-heading"
          data-testid="home-ai-stylist-callout"
          className="border-t border-[#EFEFEF] bg-[#FAFAFA]"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <p className="text-[10px] font-semibold tracking-[0.24em] uppercase text-[#737373] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                <span>BELVARAW AI CONCIERGE</span>
              </p>
              <h2
                id="ai-stylist-callout-heading"
                className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.015em] text-[#111111]"
              >
                Personal Styling &amp; Outfit Curation
              </h2>
              <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
                Ask our Belvaraw Style Advisor for full outfit pairings, sizing advice, or gift recommendations drawn directly from our live catalog.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenStylist}
              data-testid="home-open-stylist-btn"
              className="inline-flex items-center justify-center gap-2.5 h-11 px-7 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F5D06B]" aria-hidden="true" />
              <span>Ask Style Advisor</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* 9. DEDICATED STORE REVIEWS CALLOUT (Only visible when enabled by Admin) */}
      {storeReviewsEnabled && (
        <section
          aria-labelledby="store-reviews-callout-heading"
          data-testid="home-store-reviews-callout"
          className="border-t border-[#EFEFEF] bg-white"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <p className="text-[10px] font-semibold tracking-[0.24em] uppercase text-[#737373]">
                VERIFIED CLIENT FEEDBACK
              </p>
              <h2
                id="store-reviews-callout-heading"
                className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.015em] text-[#111111]"
              >
                Read &amp; Share Belvaraw Store Reviews
              </h2>
              <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
                {storeReviewStats.count > 0 ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Star
                      className="w-3.5 h-3.5 fill-[#111111] text-[#111111] inline-block"
                      aria-hidden="true"
                    />
                    <strong className="text-[#111111] tabular-nums">
                      {storeReviewStats.averageRating.toFixed(1)} / 5
                    </strong>
                    <span>
                      from {storeReviewStats.count}{' '}
                      {storeReviewStats.count === 1 ? 'store review' : 'store reviews'} on our
                      dedicated Store Reviews page.
                    </span>
                  </span>
                ) : (
                  'Visit our dedicated Store Reviews page to read shopping experiences or share your own rating of Belvaraw Raw Fashion Hub.'
                )}
              </p>
            </div>

            <a
              href="/reviews"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('reviews');
              }}
              data-testid="home-open-store-reviews-link"
              className="inline-flex items-center justify-center gap-2.5 h-11 px-7 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              <span>Visit Store Reviews Page</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </section>
      )}

    </main>
  );
}
