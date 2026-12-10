import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { InfoPageSlug } from '../utils/infoPages';
import { getCatalogPath, isStoreReviewsEnabled } from '../utils/sitemap';
import type { AppView } from './Navbar';

interface PageConnectStripProps {
  currentPageKey:
    | 'home'
    | 'catalog'
    | 'product'
    | 'reviews'
    | 'sitemap'
    | 'account'
    | InfoPageSlug;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

interface QuickDestination {
  key: string;
  label: string;
  href: string;
  action: () => void;
}

export function PageConnectStrip({
  currentPageKey,
  onNavigate,
  onOpenInfoPage,
}: PageConnectStripProps) {
  const { storeSettings } = useStore();
  const reviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);

  const destinations: QuickDestination[] = [
    {
      key: 'home',
      label: 'Storefront Home',
      href: '/store',
      action: () => onNavigate('home'),
    },
    {
      key: 'catalog',
      label: 'All Products',
      href: '/catalog',
      action: () => onNavigate('catalog', 'All'),
    },
    {
      key: 'dept-men',
      label: 'Men',
      href: getCatalogPath('Men'),
      action: () => onNavigate('catalog', 'Men'),
    },
    {
      key: 'dept-women',
      label: 'Women',
      href: getCatalogPath('Women'),
      action: () => onNavigate('catalog', 'Women'),
    },
    {
      key: 'dept-bags',
      label: 'Leather Bags',
      href: getCatalogPath('Bags'),
      action: () => onNavigate('catalog', 'Bags'),
    },
    {
      key: 'dept-shoes',
      label: 'Shoes',
      href: getCatalogPath('Shoes'),
      action: () => onNavigate('catalog', 'Shoes'),
    },
    ...(reviewsEnabled
      ? [
          {
            key: 'reviews',
            label: 'Store Reviews',
            href: '/reviews',
            action: () => onNavigate('reviews'),
          },
        ]
      : []),
    {
      key: 'track-order',
      label: 'Track Order',
      href: '/track-order',
      action: () => onOpenInfoPage('track-order'),
    },
    {
      key: 'size-guide',
      label: 'Size & Fit Guide',
      href: '/size-guide',
      action: () => onOpenInfoPage('size-guide'),
    },
    {
      key: 'shipping',
      label: 'Shipping',
      href: '/shipping',
      action: () => onOpenInfoPage('shipping'),
    },
    {
      key: 'about',
      label: 'About Belvaraw',
      href: '/about',
      action: () => onOpenInfoPage('about'),
    },
    {
      key: 'contact',
      label: 'Contact Studio',
      href: '/contact',
      action: () => onOpenInfoPage('contact'),
    },
    {
      key: 'account',
      label: 'My Account',
      href: '/account',
      action: () => onNavigate('account'),
    },
    {
      key: 'sitemap',
      label: 'Full Site Map',
      href: '/sitemap',
      action: () => onNavigate('sitemap'),
    },
  ].filter((item) => item.key !== currentPageKey);

  return (
    <section
      aria-label="Explore other pages"
      data-testid="page-connect-strip"
      className="border-t border-[#EFEFEF] bg-[#FAFAFA]"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.22em] uppercase text-[#737373]">
              CONTINUE EXPLORING
            </p>
            <h2 className="font-display text-sm font-semibold tracking-[0.06em] uppercase text-[#111111] mt-1">
              Explore Belvaraw Pages
            </h2>
          </div>

          {currentPageKey !== 'sitemap' && (
            <a
              href="/sitemap"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('sitemap');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.14em] uppercase text-[#111111] underline underline-offset-4 hover:text-[#525252] transition-colors self-start sm:self-auto"
            >
              <span>View Complete Site Map</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        <nav
          aria-label="Connected website pages"
          className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs text-[#525252]"
        >
          {destinations.map((dest) => (
            <a
              key={dest.key}
              href={dest.href}
              onClick={(e) => {
                e.preventDefault();
                dest.action();
              }}
              className="rfh-link-underline py-1 text-[#3F3F46] hover:text-[#111111] transition-colors whitespace-nowrap"
            >
              {dest.label}
            </a>
          ))}
        </nav>
      </div>
    </section>
  );
}
