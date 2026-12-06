import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { STOREFRONT_DESIGN_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import { useScrollAutoIndex } from '../hooks/useScrollAutoIndex';
import type { Product } from '../types';
import { ComboBuilderSection } from './ComboBuilderSection';
import { ProductCard } from './ProductCard';
import { ReviewsSection } from './ReviewsSection';
import { ScrollCrossfadeImageStack } from './ScrollCrossfadeImageStack';
import type { AppView } from './Navbar';

interface StorefrontHomeProps {
  onQuickView: (product: Product, preferredColor?: string) => void;
  onOpenProduct: (product: Product, preferredColor?: string) => void;
  onNavigate: (view: AppView, category?: string) => void;
  onComboAdded: () => void;
}

const HERO_CAMPAIGNS = [
  {
    id: 'hero-edition-26',
    chapter: '01 / EDITION 26',
    eyebrow: 'BELVARAW RAW FASHION HUB · SIGNATURE EDITION 26 · WORLDWIDE',
    headline: 'Architectural Clothes, Luxury Bags & Footwear',
    cta: 'Explore All Products',
    targetCategory: 'All',
    image: STOREFRONT_DESIGN_IMAGES.heroAtelier,
    alt: 'Belvaraw Raw Fashion Hub Signature 26 Editorial Campaign',
  },
  {
    id: 'hero-atelier-croc',
    chapter: '02 / BAGS & LEATHER',
    eyebrow: 'BELVARAW LEATHER STUDIO · STRUCTURED TOTES & OUTERWEAR',
    headline: 'Sculpted Croc-Embossed Leather, Luxury Bags & Outerwear',
    cta: 'Shop Luxury Bags',
    targetCategory: 'Bags',
    image: STOREFRONT_DESIGN_IMAGES.heroMinimalRack,
    alt: 'Belvaraw Raw Fashion Hub Minimalist Atelier Editorial',
  },
  {
    id: 'hero-tracksuits',
    chapter: '03 / FOOTWEAR & SETS',
    eyebrow: 'MONOCHROME UNIFORM · RUNWAY BOOTS & TRACKSUITS',
    headline: 'Heavyweight Cotton Sets & Hand-Lasted Footwear',
    cta: 'Shop Shoes & Footwear',
    targetCategory: 'Shoes',
    image: STOREFRONT_DESIGN_IMAGES.heroConcreteGallery,
    alt: 'Belvaraw Raw Fashion Hub Architectural Flagship Editorial',
  },
];

const MARQUEE_ITEMS = [
  'BELVARAW RAW FASHION HUB',
  'SIGNATURE EDITION 26',
  'LUXURY CLOTHES, BAGS & SHOES',
  'SMALL-RUN CRAFTSMANSHIP',
  'WORLDWIDE EXPRESS DELIVERY',
  'ATELIER LEATHER & FOOTWEAR',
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
    id: 'cat-shorts',
    label: 'SHORTS',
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
    autoIntervalMs: 6800 + cardIndex * 650,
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
  onComboAdded,
}: StorefrontHomeProps) {
  const { products } = useStore();
  const [heroIndex, setHeroIndex] = useState(0);
  const [stripOffset, setStripOffset] = useState(0);
  const [visibleFeaturedCount, setVisibleFeaturedCount] = useState(FEATURED_STEP);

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
    autoIntervalMs: 7200,
  });

  const splitTracksuitsIdx = useScrollAutoIndex({
    containerRef: splitBannerRef,
    imageCount: SPLIT_TRACKSUITS_IMAGES.length,
    staggerOffset: 0.25,
    autoIntervalMs: 7800,
  });

  const crocSpotlightIdx = useScrollAutoIndex({
    containerRef: crocBannerRef,
    imageCount: ATELIER_CROC_IMAGES.length,
    staggerOffset: 0.1,
    autoIntervalMs: 7500,
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_CAMPAIGNS.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, []);

  const activeHero = HERO_CAMPAIGNS[heroIndex];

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

  return (
    <main className="bg-white w-full overflow-x-clip">
      {/* 1. Animated Multi-Frame Editorial Hero Campaign */}
      <section
        aria-label="Storefront Hero Campaign"
        className="relative w-full h-[72vh] min-h-[520px] max-h-[760px] overflow-hidden bg-[#141414]"
      >
        <img
          key={activeHero.id}
          src={activeHero.image}
          alt={activeHero.alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center animate-rfh-kenburns"
        />
        {/* Subtle sweeping editorial light sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-rfh-sheen"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/30 to-black/15"
          aria-hidden="true"
        />
        <div className="absolute inset-0 max-w-[1440px] mx-auto px-4 sm:px-8 flex flex-col justify-end pb-12 sm:pb-16">
          <div key={`copy-${activeHero.id}`} className="animate-rfh-fade-up">
            <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-white/85 mb-3">
              {activeHero.eyebrow}
            </p>
            <h1
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-[-0.02em] text-white max-w-2xl leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              {activeHero.headline}
            </h1>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('catalog', activeHero.targetCategory)}
                className="group inline-flex items-center gap-2.5 px-8 py-3.5 bg-white text-[#111111] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#F3F3F3] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>{activeHero.cta}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </button>
            </div>
          </div>

          {/* Animated Hero Chapter Indicators */}
          <div className="mt-9 grid grid-cols-3 gap-3 sm:gap-5 max-w-xl">
            {HERO_CAMPAIGNS.map((slide, idx) => {
              const isActive = idx === heroIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setHeroIndex(idx)}
                  aria-label={`View campaign ${slide.chapter}`}
                  aria-current={isActive ? 'true' : undefined}
                  className="text-left group cursor-pointer focus:outline-none"
                >
                  <span
                    className={`block text-[10px] font-medium tracking-[0.18em] uppercase mb-2 transition-colors ${
                      isActive ? 'text-white' : 'text-white/55 group-hover:text-white/85'
                    }`}
                  >
                    {slide.chapter}
                  </span>
                  <div className="h-[2px] w-full bg-white/25 overflow-hidden">
                    {isActive && (
                      <div
                        key={`progress-${slide.id}-${heroIndex}`}
                        className="h-full w-full bg-white animate-rfh-progress"
                      />
                    )}
                  </div>
                </button>
              );
            })}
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
      <section
        aria-labelledby="sliding-reel-heading"
        className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-14 pb-8 border-b border-[#EFEFEF]"
      >
        <div className="flex items-center justify-between gap-4 mb-7">
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#737373] mb-1">
              SIGNATURE SHOWCASE
            </p>
            <h2
              id="sliding-reel-heading"
              className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-[#111111]"
            >
              NEW RELEASES SLIDER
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12">
          {displayedFeatured.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onQuickView={onQuickView}
              onOpenProduct={onOpenProduct}
            />
          ))}
        </div>

        {/* LOAD MORE Button */}
        {remainingFeatured > 0 && (
          <div className="mt-12 flex flex-col items-center gap-3">
            <p className="text-xs text-[#737373] tabular-nums">
              Showing {displayedFeatured.length} of {orderedFeaturedPool.length} editions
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
      <ComboBuilderSection onQuickView={onQuickView} onComboAdded={onComboAdded} />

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
                01 / DROP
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
                02 / SERIES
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
        aria-label="Atelier Croc Leather Campaign"
        className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-2 pb-6"
      >
        <div className="group relative w-full min-h-[340px] sm:min-h-[420px] overflow-hidden bg-[#141414]">
          <ScrollCrossfadeImageStack
            images={ATELIER_CROC_IMAGES}
            activeIndex={crocSpotlightIdx}
            alt="Atelier Croc Embossed Leather Outerwear Editorial"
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
                CAPSULE SPOTLIGHT · LIMITED RUN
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
              ATELIER CROC LEATHER
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-white/80 leading-relaxed max-w-md">
              Embossed croc-grain finishes cut in structured proportions with tonal hardware—engineered to anchor every silhouette.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'Outerwear')}
                className="inline-flex items-center gap-2.5 px-7 py-3 bg-white text-[#111111] text-[11px] font-semibold tracking-[0.18em] uppercase hover:bg-[#F3F3F3] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>Explore Outerwear</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </div>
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
                aria-label="Slide women editions left"
                className="w-8 h-8 border border-[#D4D4D4] inline-flex items-center justify-center hover:border-[#111111] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => slideTrack(womenSliderRef, 1)}
                aria-label="Slide women editions right"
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

      {/* 8. ACCESSORIES Sliding Showcase */}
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

      {/* 9. STORE CLIENT REVIEWS & STAR RATINGS */}
      <ReviewsSection scope="store" />
    </main>
  );
}
