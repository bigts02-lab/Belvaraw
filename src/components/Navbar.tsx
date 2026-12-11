import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  PackageSearch,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { useStore, type VisitorCurrencyPreference } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { getDepartmentForCategory } from '../utils/catalogFilter';
import { normalizeStoreAiConfig } from '../utils/geminiStoreLogic';
import { CURRENCY_META } from '../utils/inventoryLogic';
import type { InfoPageSlug } from '../utils/infoPages';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import type { AuthModalMode } from './AuthModal';
import { BelvarawLogo } from './BelvarawLogo';

export type AppView =
  | 'front'
  | 'home'
  | 'catalog'
  | 'product'
  | 'reviews'
  | 'sitemap'
  | 'info'
  | 'account'
  | 'admin';
export type CatalogAvailabilityFilter = 'all' | 'in_stock' | 'sold_out';
export type CatalogSortOption = 'featured' | 'price_asc' | 'price_desc';

type DepartmentPageKey = 'men' | 'women' | 'accessories';
type DrawerMenuPage = 'main' | DepartmentPageKey | 'client-services';

const DEPARTMENT_META: Record<
  DepartmentPageKey,
  { key: DepartmentPageKey; label: string; eyebrow: string; allLabel: string; allCategory: string }
> = {
  men: {
    key: 'men',
    label: 'Men',
    eyebrow: 'Men · Categories',
    allLabel: 'Shop All Men',
    allCategory: 'Men',
  },
  women: {
    key: 'women',
    label: 'Women',
    eyebrow: 'Women · Categories',
    allLabel: 'Shop All Women',
    allCategory: 'Women',
  },
  accessories: {
    key: 'accessories',
    label: 'Accessories',
    eyebrow: 'Accessories · Categories',
    allLabel: 'Shop All Accessories',
    allCategory: 'Accessories',
  },
};

const CLIENT_SERVICE_LINKS: Array<{ label: string; slug: InfoPageSlug }> = [
  { label: 'Worldwide Shipping & Delivery', slug: 'shipping' },
  { label: 'Returns & Exchanges', slug: 'returns' },
  { label: 'Size & Fit Guide', slug: 'size-guide' },
  { label: 'Authenticity & Garment Care', slug: 'authenticity' },
  { label: 'About Belvaraw Raw Fashion Hub', slug: 'about' },
  { label: 'Contact & Studio Address', slug: 'contact' },
  { label: 'Privacy Policy', slug: 'privacy' },
  { label: 'Terms of Service', slug: 'terms' },
];

interface NavbarProps {
  currentView: AppView;
  activeCategory: string;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  catalogSearch: string;
  onCatalogSearchChange: (value: string) => void;
  catalogAvailability: CatalogAvailabilityFilter;
  onCatalogAvailabilityChange: (value: CatalogAvailabilityFilter) => void;
  catalogSort: CatalogSortOption;
  onCatalogSortChange: (value: CatalogSortOption) => void;
  onResetCatalogFilters: () => void;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenBag: () => void;
  onOpenStylist?: () => void;
  onOpenInfoPage: (page: InfoPageSlug) => void;
  onOpenAuth: (mode?: AuthModalMode) => void;
}

export function Navbar({
  currentView,
  activeCategory,
  menuOpen,
  onMenuOpenChange,
  catalogSearch,
  onCatalogSearchChange,
  catalogAvailability,
  onCatalogAvailabilityChange,
  catalogSort,
  onCatalogSortChange,
  onResetCatalogFilters,
  onNavigate,
  onOpenBag,
  onOpenStylist,
  onOpenInfoPage,
  onOpenAuth,
}: NavbarProps) {
  const {
    user,
    isAdminCloudSynced,
    storeSettings,
    detectedLocation,
    currencyPreference,
    setCurrencyPreference,
    signOutAdmin,
  } = useStore();
  const [menuPage, setMenuPage] = useState<DrawerMenuPage>('main');
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  useBodyScrollLock(menuOpen);

  const hasActiveFilters =
    catalogSearch.trim().length > 0 ||
    catalogAvailability !== 'all' ||
    catalogSort !== 'featured';

  useEffect(() => {
    if (!menuOpen) {
      setMenuPage('main');
      setFiltersExpanded(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMenuOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, onMenuOpenChange]);

  const activeDepartment = getDepartmentForCategory(activeCategory, storeSettings.categories);
  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);
  const storeAiEnabled = normalizeStoreAiConfig(storeSettings.contact.aiAssistant).enabled;

  // Notice: Admin link ONLY appears after verified admin signs in; Front Page link is hidden.
  const navItems: Array<{ label: string; view: AppView; category?: string }> = [
    { label: 'Featured', view: 'home' },
    { label: 'All Products', view: 'catalog', category: 'All' },
    { label: 'Men', view: 'catalog', category: 'Men' },
    { label: 'Women', view: 'catalog', category: 'Women' },
    { label: 'Bags', view: 'catalog', category: 'Bags' },
    { label: 'Shoes', view: 'catalog', category: 'Shoes' },
    { label: 'Accessories', view: 'catalog', category: 'Accessories' },
    ...(storeReviewsEnabled ? [{ label: 'Reviews', view: 'reviews' as AppView }] : []),
    ...(isAdminCloudSynced ? [{ label: 'Admin', view: 'admin' as AppView }] : []),
  ];

  const isActive = (item: (typeof navItems)[number]) => {
    if (item.view === 'admin') return currentView === 'admin';
    if (item.view === 'home') return currentView === 'home';
    if (item.view === 'reviews') return currentView === 'reviews';
    if (currentView !== 'catalog') return false;
    if (item.category === 'All') return activeCategory === 'All';
    return activeDepartment === item.category;
  };

  const handleApplyCatalogFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (currentView !== 'catalog') {
      onNavigate('catalog', activeCategory || 'All');
    }
    onMenuOpenChange(false);
  };

  const safeCategories = Array.isArray(storeSettings.categories) ? storeSettings.categories : [];
  const detectedCurrencyMeta = CURRENCY_META[detectedLocation.currency] ?? CURRENCY_META.NGN;

  const activeDepartmentSubMenu =
    menuPage === 'men' || menuPage === 'women' || menuPage === 'accessories'
      ? {
          ...DEPARTMENT_META[menuPage],
          items: safeCategories
            .filter((c) => c && c.department === menuPage && !c.hidden)
            .sort((a, b) => a.order - b.order)
            .map((c) => ({ id: c.id, label: c.label, category: c.slug })),
        }
      : null;

  const leftNavItems = navItems.filter((item) =>
    ['Featured', 'All Products', 'Men', 'Women'].includes(item.label)
  );
  const rightNavItems = navItems.filter((item) =>
    ['Bags', 'Shoes', 'Accessories', 'Reviews', 'Admin'].includes(item.label)
  );

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-sm border-b border-[#EAEAEA] overflow-x-clip">
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 h-[68px] sm:h-[76px] grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          {/* Left Zone: Menu + Left Primary Navigation */}
          <div className="justify-self-start flex items-center gap-3 xl:gap-5 min-w-0">
            <button
              type="button"
              onClick={() => onMenuOpenChange(true)}
              aria-label="Open store menu"
              aria-expanded={menuOpen}
              data-testid="navbar-menu-button"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2 sm:px-2.5 border border-[#E5E5E5] text-[#111111] hover:border-[#111111] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline text-[11px] font-medium tracking-[0.14em] uppercase leading-none">
                Menu
              </span>
            </button>

            <nav
              aria-label="Primary navigation left"
              className="hidden xl:flex items-center gap-4 text-[11px] tracking-[0.11em] uppercase text-[#525252]"
            >
              {leftNavItems.map((item) => {
                const active = isActive(item);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onNavigate(item.view, item.category)}
                    className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b ${
                      active
                        ? 'text-[#111111] font-semibold border-[#111111]'
                        : 'border-transparent hover:text-[#111111] hover:border-[#A3A3A3]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Center Zone: Website Logo + Centered Brand Crest (RAW FASHION HUB on front storefront, BELVARAW on other pages) */}
          <div className="justify-self-center flex items-center justify-center min-w-0">
            <button
              type="button"
              onClick={() => {
                onNavigate('home');
                onMenuOpenChange(false);
              }}
              data-testid="navbar-brand-title"
              className="group relative inline-flex items-center justify-center gap-1.5 sm:gap-3 text-center text-[#111111] whitespace-nowrap cursor-pointer px-1 sm:px-3 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]"
            >
              <span
                aria-hidden="true"
                className="hidden sm:inline-block w-3 md:w-5 h-px bg-[#111111]/30 group-hover:w-6 group-hover:bg-[#111111] transition-all duration-300"
              />
              <BelvarawLogo
                size="sm"
                tone="dark"
                className="transition-transform duration-300 group-hover:scale-105"
              />
              {currentView === 'home' ? (
                <span
                  className="font-editorial uppercase text-[14px] sm:text-[22px] md:text-[25px] leading-none text-[#111111]"
                  style={{ fontFamily: 'var(--font-editorial)' }}
                >
                  <span className="italic font-medium tracking-[0.05em] sm:tracking-[0.12em] pr-1 sm:pr-1.5">
                    RAW
                  </span>{' '}
                  <span className="font-semibold tracking-[0.08em] sm:tracking-[0.18em]">
                    FASHION HUB
                  </span>
                </span>
              ) : (
                <span
                  className="font-editorial uppercase text-[19px] sm:text-[25px] md:text-[28px] font-semibold tracking-[0.2em] sm:tracking-[0.28em] leading-none text-[#111111]"
                  style={{ fontFamily: 'var(--font-editorial)' }}
                >
                  BELVARAW
                </span>
              )}
              <span
                aria-hidden="true"
                className="hidden sm:inline-block w-3 md:w-5 h-px bg-[#111111]/30 group-hover:w-6 group-hover:bg-[#111111] transition-all duration-300"
              />
            </button>
          </div>

          {/* Right Zone: Right Primary Navigation (Currency selector lives in store menu; Bag lives in moveable floating dock) */}
          <div className="justify-self-end flex items-center gap-1.5 sm:gap-3 xl:gap-4 min-w-0">
            <nav
              aria-label="Primary navigation right"
              className="hidden xl:flex items-center gap-4 text-[11px] tracking-[0.11em] uppercase text-[#525252]"
            >
              {rightNavItems.map((item) => {
                const active = isActive(item);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onNavigate(item.view, item.category)}
                    className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b ${
                      active
                        ? 'text-[#111111] font-semibold border-[#111111]'
                        : 'border-transparent hover:text-[#111111] hover:border-[#A3A3A3]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Slide-Out Store Menu Drawer (Desktop & Mobile) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start"
          role="dialog"
          aria-modal="true"
          aria-label="Belvaraw Raw Fashion Hub store menu"
          data-testid="store-menu-drawer"
        >
          <div
            className="fixed inset-0 bg-black/45 animate-rfh-fade-in"
            onClick={() => onMenuOpenChange(false)}
            aria-hidden="true"
          />

          <aside className="relative z-10 w-full max-w-[380px] bg-white h-full flex flex-col shadow-2xl border-r border-[#EAEAEA] animate-rfh-slide-left">
            {/* Drawer Header */}
            <div className="h-16 px-6 flex items-center justify-between border-b border-[#EAEAEA] shrink-0">
              {menuPage !== 'main' ? (
                <button
                  type="button"
                  onClick={() => setMenuPage('main')}
                  className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase text-[#111111] hover:opacity-75 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Back to Menu</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-2.5 font-display text-xs font-bold tracking-[0.22em] uppercase text-[#111111]">
                  <BelvarawLogo size="xs" tone="dark" />
                  <span>BELVARAW MENU</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => onMenuOpenChange(false)}
                aria-label="Close store menu"
                className="w-9 h-9 inline-flex items-center justify-center text-[#111111] hover:bg-[#F5F5F5] cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>

            {/* Drawer Scroll Body — overscroll-contain keeps background page strictly stationary */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">
              {activeDepartmentSubMenu ? (
                /* Dedicated Department Sub-Menu Page (Men / Women / Accessories) */
                <div
                  key={`dept-${activeDepartmentSubMenu.key}`}
                  aria-label={`${activeDepartmentSubMenu.label} categories submenu`}
                  className="space-y-6 animate-rfh-fade-in"
                >
                  <div>
                    <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373] mb-2">
                      {activeDepartmentSubMenu.eyebrow}
                    </p>
                    <h2 className="font-display text-base font-semibold tracking-[0.14em] uppercase text-[#111111]">
                      {activeDepartmentSubMenu.label}
                    </h2>
                  </div>

                  {/* Primary Shop All Department CTA */}
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('catalog', activeDepartmentSubMenu.allCategory);
                      onMenuOpenChange(false);
                    }}
                    className="w-full h-11 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] inline-flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>{activeDepartmentSubMenu.allLabel}</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  {/* Department Categories List (Synced live from Admin Categories) */}
                  <nav
                    aria-label={`${activeDepartmentSubMenu.label} categories`}
                    className="border-t border-[#EFEFEF] pt-4 space-y-1"
                  >
                    {activeDepartmentSubMenu.items.length === 0 ? (
                      <p className="py-3 px-3 text-xs text-[#737373]">
                        No visible categories under {activeDepartmentSubMenu.label} right now.
                      </p>
                    ) : (
                      activeDepartmentSubMenu.items.map((item) => {
                        const active = currentView === 'catalog' && activeCategory === item.category;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onNavigate('catalog', item.category);
                              onMenuOpenChange(false);
                            }}
                            className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.08em] transition-colors cursor-pointer text-left ${
                              active
                                ? 'bg-[#111111] text-white font-medium'
                                : 'text-[#3F3F46] hover:text-[#111111] hover:bg-[#F6F6F6]'
                            }`}
                          >
                            <span>{item.label}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                          </button>
                        );
                      })
                    )}
                  </nav>
                </div>
              ) : menuPage === 'client-services' ? (
                /* Dedicated Client Services Sub-Menu Page */
                <div
                  key="submenu-client-services"
                  aria-label="Track Your Order and Client Services submenu"
                  className="space-y-6 animate-rfh-fade-in"
                >
                  <div>
                    <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373] mb-2">
                      Client Services &amp; Brand
                    </p>
                    <h2 className="font-display text-base font-semibold tracking-[0.12em] uppercase text-[#111111]">
                      Track Your Order &amp; Info
                    </h2>
                  </div>

                  {/* Primary Order Tracking CTA */}
                  <button
                    type="button"
                    onClick={() => {
                      onMenuOpenChange(false);
                      onOpenInfoPage('track-order');
                    }}
                    className="w-full h-11 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] inline-flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <PackageSearch className="w-4 h-4" aria-hidden="true" />
                      <span>Track Your Order</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  {/* Sub-Menu Links List */}
                  <nav aria-label="Client services pages" className="border-t border-[#EFEFEF] pt-4 space-y-1">
                    {CLIENT_SERVICE_LINKS.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          onMenuOpenChange(false);
                          onOpenInfoPage(item.slug);
                        }}
                        className="w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.06em] text-[#3F3F46] hover:text-[#111111] hover:bg-[#F6F6F6] transition-colors cursor-pointer text-left"
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                      </button>
                    ))}
                    {storeReviewsEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          onMenuOpenChange(false);
                          onNavigate('reviews');
                        }}
                        className="w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.06em] text-[#3F3F46] hover:text-[#111111] hover:bg-[#F6F6F6] transition-colors cursor-pointer text-left"
                      >
                        <span>Store Reviews</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onMenuOpenChange(false);
                        onNavigate('sitemap');
                      }}
                      className="w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.06em] text-[#3F3F46] hover:text-[#111111] hover:bg-[#F6F6F6] transition-colors cursor-pointer text-left"
                    >
                      <span>Complete Site Map</span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                    </button>
                  </nav>
                </div>
              ) : (
                /* Main Store Menu — Top Shop Section + Generous Breathing Space + Bottom Utility Stack */
                <div key="main-menu-page" className="min-h-full flex flex-col justify-between gap-10 animate-rfh-fade-in">
                  <div className="space-y-6">
                    {/* Compact Search Bar with Collapsible Filter & Sort */}
                    <form
                      onSubmit={handleApplyCatalogFilters}
                      aria-label="Search and filter catalog"
                      className="space-y-2.5 pb-5 border-b border-[#EFEFEF]"
                    >
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search
                            className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            value={catalogSearch}
                            onChange={(e) => {
                              onCatalogSearchChange(e.target.value);
                              if (currentView !== 'catalog') {
                                onNavigate('catalog', activeCategory || 'All');
                              }
                            }}
                            placeholder="Search products or SKU..."
                            aria-label="Search products"
                            className="w-full h-10 pl-9 pr-8 border border-[#E5E5E5] text-xs text-[#111111] placeholder:text-[#8A8A8A] focus:outline-none focus:border-[#111111]"
                          />
                          {catalogSearch && (
                            <button
                              type="button"
                              onClick={() => onCatalogSearchChange('')}
                              aria-label="Clear search"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#111111] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setFiltersExpanded((prev) => !prev)}
                          aria-label="Toggle filter and sort options"
                          aria-expanded={filtersExpanded}
                          className={`h-10 px-3 border inline-flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer shrink-0 ${
                            filtersExpanded || hasActiveFilters
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : 'border-[#E5E5E5] bg-white text-[#525252] hover:border-[#111111] hover:text-[#111111]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Filter</span>
                        </button>
                      </div>

                      {filtersExpanded && (
                        <div className="space-y-2.5 pt-1 animate-rfh-fade-in">
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label="Filter by availability"
                              value={catalogAvailability}
                              onChange={(e) => {
                                onCatalogAvailabilityChange(e.target.value as CatalogAvailabilityFilter);
                                if (currentView !== 'catalog') {
                                  onNavigate('catalog', activeCategory || 'All');
                                }
                              }}
                              className="h-9 px-2.5 border border-[#E5E5E5] bg-white text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                            >
                              <option value="all">All Stock</option>
                              <option value="in_stock">In Stock Only</option>
                              <option value="sold_out">Sold Out</option>
                            </select>

                            <select
                              aria-label="Sort products"
                              value={catalogSort}
                              onChange={(e) => {
                                onCatalogSortChange(e.target.value as CatalogSortOption);
                                if (currentView !== 'catalog') {
                                  onNavigate('catalog', activeCategory || 'All');
                                }
                              }}
                              className="h-9 px-2.5 border border-[#E5E5E5] bg-white text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                            >
                              <option value="featured">Sort: Featured</option>
                              <option value="price_asc">Price: Low to High</option>
                              <option value="price_desc">Price: High to Low</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              className="flex-1 h-9 bg-[#111111] text-white text-[11px] font-medium tracking-[0.14em] uppercase hover:bg-[#2A2A2A] transition-colors cursor-pointer"
                            >
                              View Results
                            </button>
                            {hasActiveFilters && (
                              <button
                                type="button"
                                onClick={() => onResetCatalogFilters()}
                                className="h-9 px-3 border border-[#E5E5E5] text-[11px] uppercase tracking-[0.12em] text-[#525252] hover:border-[#111111] hover:text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                Reset
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </form>

                    {/* Shop Navigation — Clean Uniform List (Departments open Sub-Menu Pages) */}
                    <nav aria-label="Menu collections" className="space-y-1">
                      <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#737373] mb-2.5 px-1">
                        Shop
                      </p>

                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('home', 'All');
                          onMenuOpenChange(false);
                        }}
                        className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                          currentView === 'home'
                            ? 'bg-[#111111] text-white font-semibold'
                            : 'text-[#111111] hover:bg-[#F6F6F6]'
                        }`}
                      >
                        <span>Featured</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('catalog', 'All');
                          onMenuOpenChange(false);
                        }}
                        className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                          currentView === 'catalog' && activeCategory === 'All'
                            ? 'bg-[#111111] text-white font-semibold'
                            : 'text-[#111111] hover:bg-[#F6F6F6]'
                        }`}
                      >
                        <span>All Products</span>
                      </button>

                      {(['men', 'women', 'accessories'] as DepartmentPageKey[]).map((deptKey) => {
                        const dept = DEPARTMENT_META[deptKey];
                        const active = currentView === 'catalog' && activeDepartment === dept.allCategory;
                        return (
                          <button
                            key={dept.key}
                            type="button"
                            onClick={() => setMenuPage(dept.key)}
                            className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white font-semibold'
                                : 'text-[#111111] hover:bg-[#F6F6F6]'
                            }`}
                          >
                            <span>{dept.label}</span>
                            <ChevronRight className="w-4 h-4 opacity-60 shrink-0" aria-hidden="true" />
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('catalog', 'Bags');
                          onMenuOpenChange(false);
                        }}
                        className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                          currentView === 'catalog' && activeDepartment === 'Bags'
                            ? 'bg-[#111111] text-white font-semibold'
                            : 'text-[#111111] hover:bg-[#F6F6F6]'
                        }`}
                      >
                        <span>Bags &amp; Leather Goods</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('catalog', 'Shoes');
                          onMenuOpenChange(false);
                        }}
                        className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                          currentView === 'catalog' && activeDepartment === 'Shoes'
                            ? 'bg-[#111111] text-white font-semibold'
                            : 'text-[#111111] hover:bg-[#F6F6F6]'
                        }`}
                      >
                        <span>Shoes &amp; Footwear</span>
                      </button>
                    </nav>
                  </div>

                  {/* Bottom Account & Order Stack — Generous Clear Space Below Shop Buttons */}
                  <div
                    data-testid="menu-account-section"
                    className="mt-12 pt-9 border-t border-[#E0E0E0] space-y-2"
                  >
                    <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#737373] mb-2.5 px-1">
                      My Account &amp; Orders
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('account');
                        onMenuOpenChange(false);
                      }}
                      data-testid="menu-account-link"
                      className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                        currentView === 'account'
                          ? 'bg-[#111111] text-white font-semibold'
                          : 'text-[#111111] hover:bg-[#F6F6F6]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <UserIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>My Account &amp; Orders</span>
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-60 shrink-0" aria-hidden="true" />
                    </button>

                    {storeAiEnabled && onOpenStylist && (
                      <button
                        type="button"
                        onClick={() => {
                          onMenuOpenChange(false);
                          onOpenStylist();
                        }}
                        data-testid="menu-style-advisor-link"
                        className="w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase bg-[#0A0A0A] text-white hover:bg-[#262626] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Sparkles className="w-4 h-4 shrink-0 text-[#F5D06B]" aria-hidden="true" />
                          <span>AI Style Advisor</span>
                        </span>
                        <ChevronRight className="w-4 h-4 opacity-70 shrink-0" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setMenuPage('client-services')}
                      className="w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase text-[#111111] hover:bg-[#F6F6F6] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <PackageSearch className="w-4 h-4 shrink-0 text-[#525252]" aria-hidden="true" />
                        <span>Track Your Order</span>
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-60 shrink-0" aria-hidden="true" />
                    </button>

                    {storeReviewsEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('reviews');
                          onMenuOpenChange(false);
                        }}
                        data-testid="menu-store-reviews-link"
                        className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                          currentView === 'reviews'
                            ? 'bg-[#111111] text-white font-semibold'
                            : 'text-[#111111] hover:bg-[#F6F6F6]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Star className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Store Reviews</span>
                        </span>
                        <ChevronRight className="w-4 h-4 opacity-60 shrink-0" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('sitemap');
                        onMenuOpenChange(false);
                      }}
                      data-testid="menu-sitemap-link"
                      className={`w-full flex items-center justify-between py-2.5 px-3 text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                        currentView === 'sitemap'
                          ? 'bg-[#111111] text-white font-semibold'
                          : 'text-[#111111] hover:bg-[#F6F6F6]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Site Map</span>
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-60 shrink-0" aria-hidden="true" />
                    </button>

                    <div className="px-3 py-1 flex items-center justify-between gap-3">
                      <label
                        htmlFor="menu-currency-select"
                        className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#737373] shrink-0"
                      >
                        Currency
                      </label>
                      <select
                        id="menu-currency-select"
                        value={currencyPreference}
                        onChange={(e) =>
                          setCurrencyPreference(e.target.value as VisitorCurrencyPreference)
                        }
                        className="h-9 px-2.5 border border-[#E5E5E5] bg-white text-xs text-[#111111] focus:outline-none focus:border-[#111111] cursor-pointer"
                      >
                        <option value="auto">
                          Auto ({detectedCurrencyMeta.code} {detectedCurrencyMeta.symbol})
                        </option>
                        <option value="NGN">NGN (₦)</option>
                        <option value="USD">USD ($)</option>
                        <option value="GBP">GBP (£)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Account / Verified Admin Access Footer */}
            <div className="p-5 border-t border-[#EAEAEA] bg-[#FAFAFA] space-y-2.5 shrink-0">
              {isAdminCloudSynced && (
                <button
                  type="button"
                  onClick={() => {
                    onMenuOpenChange(false);
                    onNavigate('admin');
                  }}
                  className="w-full h-11 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Open Admin Dashboard</span>
                </button>
              )}

              {user ? (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onMenuOpenChange(false);
                      onNavigate('account');
                    }}
                    className="text-left min-w-0 flex-1 hover:underline cursor-pointer"
                  >
                    <p className="text-xs font-medium text-[#111111] truncate">
                      {user.displayName || 'Your Account'}
                    </p>
                    <p className="text-[11px] font-mono text-[#525252] truncate">
                      {user.email}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      signOutAdmin();
                      onMenuOpenChange(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4D4D4] bg-white text-[11px] uppercase tracking-[0.1em] text-[#111111] hover:border-[#111111] cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onMenuOpenChange(false);
                      onOpenAuth('signin');
                    }}
                    className="h-10 px-3 bg-[#111111] text-white text-[11px] font-medium tracking-[0.14em] uppercase hover:bg-[#2A2A2A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMenuOpenChange(false);
                      onOpenAuth('signup');
                    }}
                    className="h-10 px-3 border border-[#111111] bg-white text-[11px] font-medium tracking-[0.14em] uppercase text-[#111111] hover:bg-[#F5F5F5] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Sign Up</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
