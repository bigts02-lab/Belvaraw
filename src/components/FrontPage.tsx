import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Globe } from 'lucide-react';
import { STOREFRONT_DESIGN_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import type { AppView } from './Navbar';

interface FrontPageProps {
  onEnterStore: () => void;
  onNavigate: (view: AppView, category?: string) => void;
}

const DESIGN_SLIDES = [
  {
    id: 'edition-26',
    chapter: '01',
    title: 'EDITION 26',
    headline: 'Belvaraw Silhouettes. Uncompromising Craft.',
    subtitle: 'Architectural knitwear, embossed calfskin, luxury bags & footwear crafted in small runs.',
    image: STOREFRONT_DESIGN_IMAGES.heroAtelier,
    ctaCategory: 'All',
  },
  {
    id: 'luxury-bags',
    chapter: '02',
    title: 'LUXURY BAGS',
    headline: 'Structured Leather. Elevated Carry.',
    subtitle: 'Crocodile-embossed totes and architectural weekender duffles engineered in Italian calfskin.',
    image: STOREFRONT_DESIGN_IMAGES.editorialBags,
    ctaCategory: 'Bags',
  },
  {
    id: 'footwear-runway',
    chapter: '03',
    title: 'SHOES & BOOTS',
    headline: 'Sculpted Grounding. City Motion.',
    subtitle: 'Hand-lasted combat boots and bone-and-charcoal studio runners built for everyday statement.',
    image: STOREFRONT_DESIGN_IMAGES.editorialBoots,
    ctaCategory: 'Shoes',
  },
  {
    id: 'croc-outerwear',
    chapter: '04',
    title: 'ATELIER LEATHER',
    headline: 'Embossed Textures. Sculpted Form.',
    subtitle: 'Heavyweight crocodile-grain outerwear engineered for global streetwear collectors.',
    image: STOREFRONT_DESIGN_IMAGES.heroRunwayDark,
    ctaCategory: 'Outerwear',
  },
  {
    id: 'tracksuits',
    chapter: '05',
    title: 'TRACKSUITS',
    headline: 'Technical Motion. Elevated Cut.',
    subtitle: 'Paneled technical nylon and sculpted jacquard silhouettes built for effortless presence.',
    image: STOREFRONT_DESIGN_IMAGES.heroBoutique,
    ctaCategory: 'Tracksuits',
  },
];

const SLIDE_INTERVAL_MS = 8500;

export function FrontPage({ onEnterStore, onNavigate }: FrontPageProps) {
  const { isAdminCloudSynced, displayCurrency } = useStore();
  const [activeIdx, setActiveIdx] = useState(0);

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
      <div className="absolute inset-0 overflow-hidden">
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
        <div
          className="absolute inset-0 z-[2] bg-gradient-to-t from-black/88 via-black/42 to-black/52 pointer-events-none"
          aria-hidden="true"
        />
      </div>

      {/* Minimal Top Bar — NO Admin button unless signed in as verified admin */}
      <header className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-10 h-20 flex items-center justify-between gap-3 sm:gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-[11px] sm:text-sm md:text-base font-bold tracking-[0.14em] sm:tracking-[0.24em] uppercase text-white truncate">
            BELVARAW RAW FASHION HUB
          </span>
          <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] tracking-[0.18em] uppercase text-white/75 border-l border-white/25 pl-3 whitespace-nowrap shrink-0">
            <Globe className="w-3 h-3" aria-hidden="true" />
            Worldwide Express
          </span>
        </div>

        <nav aria-label="Entry navigation" className="flex items-center gap-3.5 sm:gap-7 text-[11px] sm:text-xs tracking-[0.14em] sm:tracking-[0.16em] uppercase text-white/85 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('catalog', 'All')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            All Products
          </button>
          <button
            type="button"
            onClick={onEnterStore}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-10 flex flex-col justify-end pb-5 sm:pb-7">
        <div className="max-w-3xl">
          <div key={activeSlide.id} className="animate-rfh-fade-up">
            <p className="text-[11px] font-medium tracking-[0.28em] uppercase text-white/80 mb-3">
              BELVARAW RAW FASHION HUB · {activeSlide.title} · {displayCurrency}
            </p>
            <h1
              className="font-display text-4xl sm:text-6xl lg:text-[68px] font-semibold tracking-[-0.025em] leading-[1.03] text-white"
              style={{ textWrap: 'balance' }}
            >
              {activeSlide.headline}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-white/80 max-w-xl leading-relaxed">
              {activeSlide.subtitle}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3.5">
            <button
              type="button"
              onClick={onEnterStore}
              className="inline-flex items-center gap-3 px-7 sm:px-8 py-3.5 sm:py-4 bg-white text-[#111111] text-xs font-semibold tracking-[0.2em] uppercase hover:bg-[#EAEAEA] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Enter Storefront</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('catalog', activeSlide.ctaCategory)}
              className="inline-flex items-center gap-2 px-6 py-3.5 sm:py-4 border border-white/50 text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-white/10 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Explore {activeSlide.title}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
