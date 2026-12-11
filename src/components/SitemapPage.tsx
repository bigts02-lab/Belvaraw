import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Compass,
  Grid,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import type { InfoPageSlug } from '../utils/infoPages';
import {
  buildSitemapSections,
  filterSitemapSections,
  isStoreReviewsEnabled,
  type SitemapLinkItem,
} from '../utils/sitemap';
import { GarmentVisual } from './GarmentVisual';
import type { AppView } from './Navbar';

interface SitemapPageProps {
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
  onOpenProduct: (product: Product) => void;
}

export function SitemapPage({
  onNavigate,
  onOpenInfoPage,
  onOpenProduct,
}: SitemapPageProps) {
  const { products, reviews, storeSettings, isAdminCloudSynced, formatStorePrice } = useStore();
  const [query, setQuery] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('all');

  const storeReviewCount = useMemo(
    () => reviews.filter((r) => r.scope === 'store').length,
    [reviews]
  );

  const productLookup = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) {
      map.set(product.id, product);
    }
    return map;
  }, [products]);

  const sections = useMemo(
    () =>
      buildSitemapSections({
        products,
        categories: storeSettings.categories,
        includeAdmin: isAdminCloudSynced,
        storeReviewsEnabled: isStoreReviewsEnabled(storeSettings.storeReviewsEnabled),
        storeReviewCount,
      }),
    [
      products,
      storeSettings.categories,
      storeSettings.storeReviewsEnabled,
      isAdminCloudSynced,
      storeReviewCount,
    ]
  );

  const filteredByQuery = useMemo(
    () => filterSitemapSections(sections, query),
    [sections, query]
  );

  const visibleSections = useMemo(() => {
    if (selectedSectionId === 'all') return filteredByQuery;
    return filteredByQuery.filter((sec) => sec.id === selectedSectionId);
  }, [filteredByQuery, selectedSectionId]);

  const totalLinks = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.links.length, 0),
    [sections]
  );

  const departmentCount = useMemo(
    () => sections.find((sec) => sec.id === 'departments')?.links.length ?? 0,
    [sections]
  );

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, item: SitemapLinkItem) => {
    if (item.target.kind === 'external') {
      return;
    }
    e.preventDefault();
    if (item.target.kind === 'view') {
      onNavigate(item.target.view, item.target.category);
      return;
    }
    if (item.target.kind === 'info') {
      onOpenInfoPage(item.target.slug);
      return;
    }
    if (item.target.kind === 'product') {
      const found = productLookup.get(item.target.productId);
      if (found) {
        onOpenProduct(found);
      } else {
        onNavigate('catalog', 'All');
      }
    }
  };

  const resetFilters = () => {
    setQuery('');
    setSelectedSectionId('all');
  };

  return (
    <main data-testid="sitemap-page" className="bg-white w-full min-h-[80vh] overflow-x-clip">
      {/* 1. Architectural Obsidian Masthead */}
      <section className="bg-[#0A0A0A] text-white border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-10 sm:pb-14">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-[11px] tracking-[0.18em] uppercase text-white/55"
            >
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('front');
                }}
                className="hover:text-white transition-colors"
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
                className="hover:text-white transition-colors"
              >
                Store
              </a>
              <span aria-hidden="true">/</span>
              <span className="text-white font-medium">Site Map</span>
            </nav>

            <a
              href="/store"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 border border-white/20 text-[11px] font-medium tracking-[0.16em] uppercase text-white hover:bg-white hover:text-[#0A0A0A] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Storefront</span>
            </a>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:items-end">
            <div className="lg:col-span-7 space-y-3.5">
              <p className="inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.26em] uppercase text-white/60">
                <Compass className="w-3.5 h-3.5 text-white/85" aria-hidden="true" />
                <span>BELVARAW · DIRECTORY INDEX</span>
              </p>
              <h1
                className="font-display text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.025em] text-white leading-[1.04]"
                style={{ textWrap: 'balance' }}
              >
                Explore Every Page &amp; Collection
              </h1>
              <p className="text-sm sm:text-base text-white/68 max-w-xl leading-relaxed">
                A structured architectural directory of every Belvaraw destination — storefront views, clothing departments, live releases, client care guides, and house policies.
              </p>
            </div>

            <div className="lg:col-span-5 space-y-5">
              {/* Architectural Search Input */}
              <div>
                <label htmlFor="sitemap-filter-input" className="sr-only">
                  Filter site map pages
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-white/50 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="sitemap-filter-input"
                    data-testid="sitemap-search-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search pages, departments, or products..."
                    className="w-full h-12 pl-11 pr-10 bg-white/[0.06] border border-white/20 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white focus:bg-white/[0.1] transition-colors"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear site map filter"
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/60 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Index Metrics */}
              <div className="grid grid-cols-3 border border-white/15 divide-x divide-white/15 bg-white/[0.02]">
                <div className="px-4 py-3">
                  <p className="font-display text-xl sm:text-2xl font-semibold text-white tabular-nums">
                    {totalLinks}
                  </p>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-white/55 mt-0.5">
                    Destinations
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="font-display text-xl sm:text-2xl font-semibold text-white tabular-nums">
                    {departmentCount}
                  </p>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-white/55 mt-0.5">
                    Departments
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="font-display text-xl sm:text-2xl font-semibold text-white tabular-nums">
                    {products.length}
                  </p>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-white/55 mt-0.5">
                    Live Pieces
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Section Filter Bar */}
      <div className="border-b border-[#EAEAEA] bg-[#FAFAFA] sticky top-16 z-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex items-center lg:flex-wrap gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedSectionId('all')}
            data-testid="sitemap-tab-all"
            className={`px-3.5 py-2 text-[10px] font-medium tracking-[0.14em] uppercase whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
              selectedSectionId === 'all'
                ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                : 'bg-white text-[#525252] border-[#E0E0E0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
            }`}
          >
            All Index ({totalLinks})
          </button>
          {sections.map((sec, idx) => {
            const active = selectedSectionId === sec.id;
            const num = String(idx + 1).padStart(2, '0');
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSelectedSectionId(sec.id)}
                data-testid={`sitemap-tab-${sec.id}`}
                className={`px-3.5 py-2 text-[10px] font-medium tracking-[0.14em] uppercase whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                  active
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-white text-[#525252] border-[#E0E0E0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                }`}
              >
                <span className="font-mono opacity-60 mr-1.5">{num}</span>
                {sec.title} ({sec.links.length})
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Editorial Directory Body */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-16">
        {visibleSections.length === 0 ? (
          <div className="py-20 px-6 text-center border border-[#E5E5E5] bg-[#FAFAFA] space-y-4">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#0A0A0A]">
              No Matching Destinations
            </p>
            <p className="text-sm text-[#525252] max-w-md mx-auto">
              No site map entries match &ldquo;{query.trim()}&rdquo;. Reset the search filter to browse all {totalLinks} destinations.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-7 py-3 bg-[#0A0A0A] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#262626] transition-colors cursor-pointer"
            >
              Show Complete Directory
            </button>
          </div>
        ) : (
          visibleSections.map((section) => {
            const sectionNumber = String(
              sections.findIndex((s) => s.id === section.id) + 1
            ).padStart(2, '0');
            const isProductsSection = section.id === 'products';

            return (
              <section
                key={section.id}
                aria-labelledby={`sitemap-sec-${section.id}`}
                data-testid={`sitemap-section-${section.id}`}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pb-14 border-b border-[#EAEAEA] last:border-b-0 last:pb-0"
              >
                {/* Left Architectural Index Column */}
                <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-36 self-start">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold tracking-[0.14em] px-2.5 py-1 bg-[#0A0A0A] text-white">
                      {sectionNumber}
                    </span>
                    <span className="text-[10px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                      {section.eyebrow.replace(/^\d+\s*·\s*/, '')}
                    </span>
                  </div>
                  <h2
                    id={`sitemap-sec-${section.id}`}
                    className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#0A0A0A]"
                  >
                    {section.title}
                  </h2>
                  <p className="text-sm text-[#525252] leading-relaxed max-w-sm">
                    {section.description}
                  </p>
                  <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#8A8A8A] pt-1">
                    {section.links.length}{' '}
                    {section.links.length === 1 ? 'Destination' : 'Destinations'}
                  </p>
                </div>

                {/* Right Cards / Visual Index Column */}
                <div className="lg:col-span-8">
                  {section.links.length === 0 ? (
                    <div className="p-8 border border-[#EAEAEA] bg-[#FAFAFA] text-sm text-[#737373]">
                      No active destinations in this section right now.
                    </div>
                  ) : isProductsSection ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {section.links.map((item) => {
                        const prod =
                          item.target.kind === 'product'
                            ? productLookup.get(item.target.productId)
                            : undefined;
                        return (
                          <a
                            key={item.id}
                            href={item.path}
                            onClick={(e) => handleLinkClick(e, item)}
                            data-testid={`sitemap-link-${item.id}`}
                            className="group flex items-center gap-4 p-3.5 border border-[#E8E8E8] bg-white hover:border-[#0A0A0A] hover:bg-[#FAFAFA] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A0A0A]"
                          >
                            {prod && (
                              <div className="w-16 h-20 bg-[#F5F5F5] shrink-0 overflow-hidden border border-[#EFEFEF]">
                                <GarmentVisual product={prod} className="w-full h-full object-cover" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-sm font-semibold text-[#0A0A0A] group-hover:underline underline-offset-4 truncate">
                                  {item.label}
                                </span>
                                <ArrowUpRight
                                  className="w-4 h-4 text-[#737373] group-hover:text-[#0A0A0A] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                                  aria-hidden="true"
                                />
                              </div>
                              <p className="text-xs text-[#666666] line-clamp-1">
                                {prod?.category ?? 'Collection Piece'}
                              </p>
                              {prod && (
                                <p className="text-xs font-mono font-medium text-[#0A0A0A] tabular-nums">
                                  {formatStorePrice(prod.price)}
                                </p>
                              )}
                            </div>
                          </a>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {section.links.map((item) => (
                        <a
                          key={item.id}
                          href={item.path}
                          target={item.target.kind === 'external' ? '_blank' : undefined}
                          rel={item.target.kind === 'external' ? 'noopener noreferrer' : undefined}
                          onClick={(e) => handleLinkClick(e, item)}
                          data-testid={`sitemap-link-${item.id}`}
                          className="group flex flex-col justify-between gap-3 p-5 border border-[#E8E8E8] bg-white hover:bg-[#0A0A0A] hover:border-[#0A0A0A] transition-all duration-250 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A0A0A]"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm font-semibold tracking-[0.01em] text-[#0A0A0A] group-hover:text-white transition-colors">
                                {item.label}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                {typeof item.count === 'number' && (
                                  <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 border border-[#E0E0E0] text-[#525252] group-hover:border-white/25 group-hover:text-white/80 transition-colors">
                                    {item.count}
                                  </span>
                                )}
                                <ArrowUpRight
                                  className="w-4 h-4 text-[#737373] group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                                  aria-hidden="true"
                                />
                              </div>
                            </div>
                            <p className="text-xs text-[#525252] group-hover:text-white/70 leading-relaxed transition-colors">
                              {item.description}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-[#F0F0F0] group-hover:border-white/15 flex items-center justify-between text-[10px] font-mono tracking-[0.12em] uppercase text-[#8A8A8A] group-hover:text-white/55 transition-colors">
                            <span className="truncate">{item.path}</span>
                            <span className="shrink-0 ml-2">Open</span>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })
        )}

        {/* 4. Bottom Quick Action Band */}
        <section className="bg-[#0A0A0A] text-white p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="inline-flex items-center gap-2 text-[10px] font-medium tracking-[0.24em] uppercase text-white/55">
              <Sparkles className="w-3.5 h-3.5 text-white/80" aria-hidden="true" />
              <span>CONTINUE EXPLORING</span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.01em]">
              Ready to browse the latest drops?
            </h2>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
              Return to the Raw Fashion Hub main showcase or explore the complete catalog across every category.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-white text-[#0A0A0A] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#EAEAEA] transition-colors cursor-pointer"
            >
              <span>Raw Fashion Hub</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('catalog', 'All')}
              className="inline-flex items-center gap-2 px-6 py-3 border border-white/25 text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Grid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Shop All Products</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
