import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Globe } from 'lucide-react';
import { STOREFRONT_DESIGN_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import type { InfoPageSlug } from '../utils/infoPages';
import { getCatalogPath, isStoreReviewsEnabled } from '../utils/sitemap';
import { BelvarawLogo } from './BelvarawLogo';
import type { AppView } from './Navbar';

interface FrontPageProps {
  onEnterStore: () => void;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug) => void;
}

const DESIGN_SLIDES = [
  {
    id: 'new-arrivals',
    chapter: '01',
    title: 'NEW ARRIVALS',
    headline: 'Quality Clothes, Leather Bags & Everyday Footwear.',
    subtitle: 'Well-made hoodies, tailored knitwear, genuine leather bags, and comfortable shoes shipped worldwide.',
    image: STOREFRONT_DESIGN_IMAGES.heroAtelier,
    ctaCategory: 'All',
  },
  {
    id: 'leather-bags',
    chapter: '02',
    title: 'LEATHER BAGS',
    headline: 'Durable Leather Bags Built for Daily Use.',
    subtitle: 'Structured work totes and roomy weekend travel bags made from genuine pebbled leather.',
    image: STOREFRONT_DESIGN_IMAGES.editorialBags,
    ctaCategory: 'Bags',
  },
  {
    id: 'footwear',
    chapter: '03',
    title: 'SHOES & BOOTS',
    headline: 'Comfortable Boots & Clean Everyday Sneakers.',
    subtitle: 'Lace-up leather combat boots and low-top sneakers designed for all-day comfort and long wear.',
    image: STOREFRONT_DESIGN_IMAGES.editorialBoots,
    ctaCategory: 'Shoes',
  },
  {
    id: 'outerwear',
    chapter: '04',
    title: 'OUTERWEAR',
    headline: 'Leather & Denim Jackets Made to Last.',
    subtitle: 'Heavyweight zip jackets and vintage-wash denim layers you can wear in any season.',
    image: STOREFRONT_DESIGN_IMAGES.heroRunwayDark,
    ctaCategory: 'Outerwear',
  },
  {
    id: 'tracksuits',
    chapter: '05',
    title: 'TRACKSUITS',
    headline: 'Relaxed Matching Sets for Everyday Wear.',
    subtitle: 'Soft fleece and lightweight woven tracksuits made for travel, errands, and casual days.',
    image: STOREFRONT_DESIGN_IMAGES.heroBoutique,
    ctaCategory: 'Tracksuits',
  },
];

const SLIDE_INTERVAL_MS = 8500;

export function FrontPage({ onEnterStore, onNavigate, onOpenInfoPage }: FrontPageProps) {
  const { isAdminCloudSynced, displayCurrency, storeSettings } = useStore();
  const [activeIdx, setActiveIdx] = useState(0);
  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);

  // Continuously rotate through designs automatically at a calm editorial pace
  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % DESIGN_SLIDES.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  const activeSlide = DESIGN_SLIDES[activeIdx] ?? DESIGN_SLIDES[0];

  return (
    <div className="min-h-screen w-full bg-[#0B0B0B] text-white flex flex-col relative overflow-hidden">
      {/* Continuously Rotating Full-Bleed Campaign Designs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {DESIGN_SLIDES.map((slide, idx) => {
          const isCurrent = idx === activeIdx;
          return (
            <div
              key={slide.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                isCurrent ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              <img
                key={isCurrent ? `${slide.id}-active-${activeIdx}` : slide.id}
                src={slide.image}
                alt={`Belvaraw Raw Fashion Hub ${slide.title} design`}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover object-center ${
                  isCurrent ? 'animate-rfh-kenburns' : ''
                }`}
              />
            </div>
          );
        })}
        {/* Subtle sweeping ambient sheen across hero */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/3 z-[2] w-1/3 bg-gradient-to-r from-transparent via-white/18 to-transparent animate-rfh-sheen"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 z-[2] w-[520px] h-[520px] rounded-full bg-white/8 blur-3xl animate-rfh-ambient-glow"
        />
        <div
          className="absolute inset-0 z-[2] bg-gradient-to-t from-black/88 via-black/42 to-black/52 pointer-events-none"
          aria-hidden="true"
        />
      </div>

      {/* Minimal Top Bar — Centered Belvaraw Logo + Wordmark */}
      <header className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-10 h-20 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6 animate-rfh-fade-in">
        <div className="justify-self-start flex items-center gap-3 min-w-0">
          <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] tracking-[0.18em] uppercase text-white/75 whitespace-nowrap shrink-0">
            <Globe className="w-3 h-3" aria-hidden="true" />
            Worldwide Express
          </span>
        </div>

        <div className="justify-self-center flex items-center justify-center gap-2 sm:gap-2.5 min-w-0">
          <BelvarawLogo size="sm" tone="light" />
          <span
            data-testid="frontpage-brand-title"
            className="font-editorial text-[15px] sm:text-2xl uppercase text-white whitespace-nowrap leading-none"
            style={{ fontFamily: 'var(--font-editorial)' }}
          >
            <span className="italic font-medium tracking-[0.06em] sm:tracking-[0.12em] pr-1 sm:pr-1.5">
              RAW
            </span>{' '}
            <span className="font-semibold tracking-[0.08em] sm:tracking-[0.18em]">
              FASHION HUB
            </span>
          </span>
        </div>

        <nav aria-label="Entry navigation" className="justify-self-end flex items-center gap-3.5 sm:gap-7 text-[11px] sm:text-xs tracking-[0.14em] sm:tracking-[0.16em] uppercase text-white/85 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('catalog', 'All')}
            className="rfh-link-underline hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            All Products
          </button>
          <button
            type="button"
            onClick={onEnterStore}
            className="rfh-link-underline hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Store
          </button>
          {isAdminCloudSynced && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-white border-b border-white pb-0.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin
            </button>
          )}
        </nav>
      </header>

      {/* Main Editorial Hero Content */}
      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-10 flex flex-col justify-end pb-7 sm:pb-10">
        <div className="max-w-3xl">
          <div key={activeSlide.id}>
            <p className="text-[11px] font-medium tracking-[0.28em] uppercase text-white/80 mb-3 animate-rfh-fade-up">
              BELVARAW RAW FASHION HUB · {activeSlide.title} · {displayCurrency}
            </p>
            <h1
              className="font-display text-4xl sm:text-6xl lg:text-[68px] font-semibold tracking-[-0.025em] leading-[1.03] text-white animate-rfh-hero-reveal"
              style={{ textWrap: 'balance', animationDelay: '70ms' }}
            >
              {activeSlide.headline}
            </h1>
            <p
              className="mt-4 text-sm sm:text-base text-white/80 max-w-xl leading-relaxed animate-rfh-fade-up"
              style={{ animationDelay: '150ms' }}
            >
              {activeSlide.subtitle}
            </p>
          </div>

          <div
            className="mt-7 flex flex-wrap items-center gap-3.5 animate-rfh-fade-up"
            style={{ animationDelay: '220ms' }}
          >
            <button
              type="button"
              onClick={onEnterStore}
              className="group rfh-btn-sheen inline-flex items-center gap-3 px-7 sm:px-8 py-3.5 sm:py-4 bg-white text-[#111111] text-xs font-semibold tracking-[0.2em] uppercase hover:bg-[#F3F3F3] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 cursor-pointer"
            >
              <span>Enter Storefront</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('catalog', activeSlide.ctaCategory)}
              className="group inline-flex items-center gap-2 px-6 py-3.5 sm:py-4 border border-white/50 text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-white/12 hover:border-white hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 cursor-pointer"
            >
              <span>Explore {activeSlide.title}</span>
              <ArrowUpRight
                className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Animated Slide Chapter Progress Strip */}
          <div className="mt-9 grid grid-cols-5 gap-2.5 sm:gap-4 max-w-xl">
            {DESIGN_SLIDES.map((slide, idx) => {
              const isCurrent = idx === activeIdx;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`View slide ${slide.chapter}: ${slide.title}`}
                  aria-current={isCurrent ? 'true' : undefined}
                  className="text-left group cursor-pointer focus:outline-none py-1"
                >
                  <span
                    className={`block text-[10px] font-medium tracking-[0.16em] uppercase mb-1.5 truncate transition-colors duration-300 ${
                      isCurrent ? 'text-white' : 'text-white/45 group-hover:text-white/80'
                    }`}
                  >
                    {slide.chapter}
                  </span>
                  <div className="h-[2px] w-full bg-white/25 overflow-hidden">
                    {isCurrent && (
                      <div
                        key={`front-progress-${slide.id}-${activeIdx}`}
                        className="h-full w-full bg-white animate-rfh-progress"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Bottom Connected Directory Bar */}
      <footer className="relative z-10 w-full border-t border-white/15 bg-black/45 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-10 py-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[11px] tracking-[0.14em] uppercase text-white/75">
          <nav aria-label="Explore Belvaraw pages" className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <a
              href="/store"
              onClick={(e) => {
                e.preventDefault();
                onEnterStore();
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Store
            </a>
            <a
              href="/catalog"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('catalog', 'All');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              All Products
            </a>
            <a
              href={getCatalogPath('Men')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('catalog', 'Men');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Men
            </a>
            <a
              href={getCatalogPath('Women')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('catalog', 'Women');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Women
            </a>
            {storeReviewsEnabled && (
              <a
                href="/reviews"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('reviews');
                }}
                className="hover:text-white transition-colors whitespace-nowrap"
              >
                Store Reviews
              </a>
            )}
            <a
              href="/track-order"
              onClick={(e) => {
                e.preventDefault();
                onOpenInfoPage('track-order');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Track Order
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                onOpenInfoPage('about');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              About
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                onOpenInfoPage('contact');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Contact
            </a>
            <a
              href="/account"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('account');
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Account
            </a>
          </nav>

          <a
            href="/sitemap"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('sitemap');
            }}
            data-testid="frontpage-sitemap-link"
            className="text-white hover:text-white/80 underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Site Map
          </a>
        </div>
      </footer>
    </div>
  );
}
