import React, { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import { calculateProductTotalStock } from '../utils/inventoryLogic';
import { getCatalogCategoryHeading, matchesCatalogCategory } from '../utils/catalogFilter';
import type { InfoPageSlug } from '../utils/infoPages';
import { getCatalogPath } from '../utils/sitemap';
import type { AppView, CatalogAvailabilityFilter, CatalogSortOption } from './Navbar';
import { PageConnectStrip } from './PageConnectStrip';
import { ProductCard } from './ProductCard';

interface CatalogPageProps {
  initialCategory: string;
  search: string;
  availability: CatalogAvailabilityFilter;
  sortBy: CatalogSortOption;
  onResetFilters: () => void;
  onOpenMenu: () => void;
  onQuickView: (product: Product, preferredColor?: string) => void;
  onOpenProduct: (product: Product, preferredColor?: string) => void;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

const QUICK_DEPARTMENTS: Array<{ label: string; value: string }> = [
  { label: 'All Products', value: 'All' },
  { label: 'Men', value: 'Men' },
  { label: 'Women', value: 'Women' },
  { label: 'Bags', value: 'Bags' },
  { label: 'Shoes', value: 'Shoes' },
  { label: 'Accessories', value: 'Accessories' },
];

export function CatalogPage({
  initialCategory,
  search,
  availability,
  sortBy,
  onResetFilters,
  onOpenMenu,
  onQuickView,
  onOpenProduct,
  onNavigate,
  onOpenInfoPage,
}: CatalogPageProps) {
  const { products, storeSettings } = useStore();
  const [visibleCount, setVisibleCount] = useState(8);

  React.useEffect(() => {
    setVisibleCount(8);
  }, [initialCategory, search, availability, sortBy]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!matchesCatalogCategory(p, initialCategory, storeSettings.categories)) return false;
        const stock = calculateProductTotalStock(p.sizeStock);
        if (availability === 'in_stock' && stock === 0) return false;
        if (availability === 'sold_out' && stock > 0) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !p.sku.toLowerCase().includes(q) &&
          !p.collection.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        return Number(b.featured) - Number(a.featured);
      });
  }, [products, initialCategory, availability, search, sortBy, storeSettings.categories]);

  const hasCustomFilter =
    search.trim().length > 0 || availability !== 'all' || sortBy !== 'featured';
  const heading = getCatalogCategoryHeading(initialCategory, storeSettings.categories);

  return (
    <main className="bg-white w-full overflow-x-clip">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-14 min-h-[68vh]">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-[11px] tracking-[0.16em] uppercase text-[#737373] mb-5"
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
          <span className="text-[#111111] font-medium">{heading}</span>
        </nav>

        {/* Clean Page Title & Live Count (Filter & Search moved to Store Menu) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-6 border-b border-[#EAEAEA]">
          <div>
            <p className="text-[11px] tracking-[0.18em] uppercase text-[#737373] mb-1.5">
              BELVARAW RAW FASHION HUB CATALOG
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[0.04em] uppercase text-[#111111]">
              {heading}
            </h1>
            {hasCustomFilter && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#525252]">
                {search.trim() && <span>Search: &ldquo;{search.trim()}&rdquo;</span>}
                {availability !== 'all' && (
                  <span>Stock: {availability === 'in_stock' ? 'In Stock Only' : 'Sold Out'}</span>
                )}
                {sortBy !== 'featured' && (
                  <span>
                    Sort: {sortBy === 'price_asc' ? 'Price Low–High' : 'Price High–Low'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-[#111111] underline underline-offset-4 hover:text-[#525252] cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-[#525252] tabular-nums">
            Showing {filtered.length} of {products.length} products
          </p>
        </div>

        {/* Connected Department Bar */}
        <nav
          aria-label="Browse departments"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-8 mb-6 border-b border-[#F2F2F2] text-[11px] tracking-[0.14em] uppercase"
        >
          {QUICK_DEPARTMENTS.map((dept) => {
            const active = initialCategory.toLowerCase() === dept.value.toLowerCase();
            return (
              <a
                key={dept.value}
                href={getCatalogPath(dept.value)}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('catalog', dept.value);
                }}
                aria-current={active ? 'page' : undefined}
                className={`py-1 border-b transition-colors whitespace-nowrap ${
                  active
                    ? 'text-[#111111] font-semibold border-[#111111]'
                    : 'text-[#666666] border-transparent hover:text-[#111111] hover:border-[#A3A3A3]'
                }`}
              >
                {dept.label}
              </a>
            );
          })}
          <a
            href="/sitemap"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('sitemap');
            }}
            className="sm:ml-auto py-1 text-[#525252] hover:text-[#111111] underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            All Categories &amp; Site Map
          </a>
        </nav>

        {/* 4-Column Studio Grid */}
        {products.length === 0 ? (
          <div className="py-24 px-6 text-center border border-[#EFEFEF] bg-[#FAFAFA]">
            <p className="text-xs tracking-[0.18em] uppercase text-[#737373] mb-2">
              New Products Coming Soon
            </p>
            <p className="text-sm text-[#525252] max-w-md mx-auto mb-6 leading-relaxed">
              Our catalog has been cleared and is ready for new products. Fresh styles will appear here as soon as they are added.
            </p>
            <button
              type="button"
              onClick={onOpenMenu}
              className="px-6 py-3 border border-[#111111] text-[#111111] text-xs tracking-[0.16em] uppercase hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
            >
              Open Store Menu
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-24 text-center border border-[#EFEFEF]">
            <p className="text-xs tracking-[0.16em] uppercase text-[#737373] mb-2">
              No Products Found
            </p>
            <p className="text-sm text-[#525252] mb-6">
              Adjust your filters in the Store Menu or reset to browse all products.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onResetFilters}
                className="px-6 py-3 bg-[#111111] text-white text-xs tracking-[0.16em] uppercase hover:bg-[#2A2A2A] cursor-pointer"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onOpenMenu}
                className="px-6 py-3 border border-[#111111] text-[#111111] text-xs tracking-[0.16em] uppercase hover:bg-[#F5F5F5] cursor-pointer"
              >
                Open Store Menu
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12">
              {filtered.slice(0, visibleCount).map((product, idx) => (
                <div
                  key={product.id}
                  className="animate-rfh-fade-up"
                  style={{ animationDelay: `${Math.min(idx % 8, 7) * 50}ms` }}
                >
                  <ProductCard
                    product={product}
                    onQuickView={onQuickView}
                    onOpenProduct={onOpenProduct}
                  />
                </div>
              ))}
            </div>

            {filtered.length > visibleCount && (
              <div className="mt-14 flex flex-col items-center gap-3">
                <p className="text-xs text-[#737373] tabular-nums">
                  Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} products
                </p>
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 8)}
                  className="rfh-btn-sheen px-10 py-3.5 border border-[#111111] bg-white text-[#111111] text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#111111] hover:text-white hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 cursor-pointer"
                >
                  Load More ({filtered.length - visibleCount} Remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <PageConnectStrip
        currentPageKey="catalog"
        onNavigate={onNavigate}
        onOpenInfoPage={onOpenInfoPage}
      />
    </main>
  );
}
