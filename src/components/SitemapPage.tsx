import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Map, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import type { InfoPageSlug } from '../utils/infoPages';
import {
  buildSitemapSections,
  filterSitemapSections,
  isStoreReviewsEnabled,
  type SitemapLinkItem,
} from '../utils/sitemap';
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
  const { products, reviews, storeSettings, isAdminCloudSynced } = useStore();
  const [query, setQuery] = useState('');

  const storeReviewCount = useMemo(
    () => reviews.filter((r) => r.scope === 'store').length,
    [reviews]
  );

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

  const visibleSections = useMemo(
    () => filterSitemapSections(sections, query),
    [sections, query]
  );

  const totalLinks = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.links.length, 0),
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
      const targetId = item.target.productId;
      const found = products.find((p) => p.id === targetId);
      if (found) {
        onOpenProduct(found);
      } else {
        onNavigate('catalog', 'All');
      }
    }
  };

  return (
    <main data-testid="sitemap-page" className="bg-white w-full min-h-[75vh] overflow-x-clip">
      {/* Header & Breadcrumb */}
      <div className="border-b border-[#EFEFEF] bg-[#FAFAFA]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-12">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-[11px] tracking-[0.16em] uppercase text-[#737373]"
            >
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('front');
                }}
                className="hover:text-[#111111] transition-colors"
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
                className="hover:text-[#111111] transition-colors"
              >
                Store
              </a>
              <span aria-hidden="true">/</span>
              <span className="text-[#111111] font-medium">Site Map</span>
            </nav>

            <a
              href="/store"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:underline underline-offset-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Storefront</span>
            </a>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373] inline-flex items-center gap-2">
                <Map className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                <span>BELVARAW RAW FASHION HUB DIRECTORY</span>
              </p>
              <h1
                className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]"
                style={{ textWrap: 'balance' }}
              >
                Complete Website Site Map
              </h1>
              <p className="text-sm text-[#525252] leading-relaxed">
                Every storefront page, clothing department, live product, client care guide, and legal policy connected in one index ({totalLinks} active destinations).
              </p>
            </div>

            {/* Live Directory Filter */}
            <div className="w-full lg:w-80 shrink-0">
              <label htmlFor="sitemap-filter-input" className="sr-only">
                Filter site map pages
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="sitemap-filter-input"
                  data-testid="sitemap-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter pages, categories, or products..."
                  className="w-full h-11 pl-10 pr-9 bg-white border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#8A8A8A] focus:outline-none focus:border-[#111111]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear site map filter"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#111111] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Sitemap Directory */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16">
        {visibleSections.length === 0 ? (
          <div className="py-16 px-6 text-center border border-[#EAEAEA] bg-[#FAFAFA] space-y-4">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]">
              No Matching Pages Found
            </p>
            <p className="text-sm text-[#525252]">
              No site map entries match &ldquo;{query.trim()}&rdquo;. Clear the filter to browse all {totalLinks} pages.
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-6 py-2.5 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] cursor-pointer"
            >
              Show All Pages
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-10 gap-y-14">
            {visibleSections.map((section) => (
              <section
                key={section.id}
                aria-labelledby={`sitemap-sec-${section.id}`}
                data-testid={`sitemap-section-${section.id}`}
                className="space-y-5"
              >
                <div className="pb-4 border-b border-[#111111]">
                  <p className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#737373]">
                    {section.eyebrow}
                  </p>
                  <h2
                    id={`sitemap-sec-${section.id}`}
                    className="font-display text-lg font-semibold tracking-[-0.01em] text-[#111111] mt-1"
                  >
                    {section.title}
                  </h2>
                  <p className="text-xs text-[#525252] mt-1 leading-relaxed">
                    {section.description}
                  </p>
                </div>

                {section.links.length === 0 ? (
                  <p className="text-xs text-[#737373] py-2">
                    No active items in this section right now.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F0F0F0]">
                    {section.links.map((item) => (
                      <li key={item.id} className="py-3.5 first:pt-1">
                        <a
                          href={item.path}
                          target={item.target.kind === 'external' ? '_blank' : undefined}
                          rel={item.target.kind === 'external' ? 'noopener noreferrer' : undefined}
                          onClick={(e) => handleLinkClick(e, item)}
                          data-testid={`sitemap-link-${item.id}`}
                          className="group block space-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-[#111111] group-hover:underline underline-offset-4 transition-colors">
                              {item.label}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[#737373] tabular-nums">
                              {typeof item.count === 'number' && (
                                <span>{item.count}</span>
                              )}
                              <ArrowUpRight
                                className="w-3.5 h-3.5 text-[#737373] group-hover:text-[#111111] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                          <p className="text-xs text-[#525252] leading-relaxed">
                            {item.description}
                          </p>
                          <p className="text-[11px] font-mono text-[#8A8A8A] truncate">
                            {item.path}
                          </p>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
