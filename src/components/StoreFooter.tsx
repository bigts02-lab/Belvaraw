import React from 'react';
import { Globe, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { INFO_PAGES, type InfoPageSlug } from '../utils/infoPages';
import type { AppView } from './Navbar';

interface StoreFooterProps {
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

const SHOP_LINKS: Array<{ label: string; view: AppView; category?: string }> = [
  { label: 'Featured Editions', view: 'home' },
  { label: 'All Editions', view: 'catalog', category: 'All' },
  { label: 'Tops', view: 'catalog', category: 'Tops' },
  { label: 'Bottoms', view: 'catalog', category: 'Bottoms' },
  { label: 'Tracksuits', view: 'catalog', category: 'Tracksuits' },
  { label: 'Outerwear', view: 'catalog', category: 'Outerwear' },
  { label: 'Accessories', view: 'catalog', category: 'Accessories' },
];

export function StoreFooter({ onNavigate, onOpenInfoPage }: StoreFooterProps) {
  const { displayCurrency, detectedLocation } = useStore();
  const clientCarePages = INFO_PAGES.filter((p) => p.group === 'Client Care');
  const brandAndLegalPages = INFO_PAGES.filter(
    (p) => p.group === 'Brand & Studio' || p.group === 'Legal'
  );
  const year = new Date().getFullYear();

  return (
    <footer
      data-testid="store-footer"
      className="border-t border-[#EAEAEA] bg-white text-[#111111]"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <div>
              <p className="font-display text-lg font-semibold tracking-[0.22em] uppercase text-[#111111]">
                BELVARAW
              </p>
              <p className="text-[10px] tracking-[0.28em] uppercase text-[#737373] mt-0.5">
                RAW FASHION HUB
              </p>
            </div>
            <p className="text-xs text-[#525252] leading-relaxed max-w-sm">
              Independent contemporary apparel house crafting limited-edition silhouettes with numbered studio labels and worldwide tracked dispatch.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#525252]">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                <span>
                  {detectedLocation.regionLabel} · {displayCurrency}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                <span>Authenticated Studio Drops</span>
              </span>
            </div>
          </div>

          {/* Shop Links */}
          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#111111]">
              Collections
            </h2>
            <ul className="space-y-2.5 text-xs text-[#525252]">
              {SHOP_LINKS.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.view, item.category)}
                    className="hover:text-[#111111] transition-colors cursor-pointer text-left"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Client Care */}
          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#111111]">
              Client Care
            </h2>
            <ul className="space-y-2.5 text-xs text-[#525252]">
              {clientCarePages.map((page) => (
                <li key={page.slug}>
                  <button
                    type="button"
                    onClick={() => onOpenInfoPage(page.slug)}
                    className="hover:text-[#111111] transition-colors cursor-pointer text-left"
                  >
                    {page.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Studio & Legal */}
          <div className="lg:col-span-2 space-y-3">
            <h2 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#111111]">
              Studio &amp; Account
            </h2>
            <ul className="space-y-2.5 text-xs text-[#525252]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="hover:text-[#111111] transition-colors cursor-pointer text-left"
                >
                  My Account &amp; Orders
                </button>
              </li>
              {brandAndLegalPages.map((page) => (
                <li key={page.slug}>
                  <button
                    type="button"
                    onClick={() => onOpenInfoPage(page.slug)}
                    className="hover:text-[#111111] transition-colors cursor-pointer text-left"
                  >
                    {page.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#EFEFEF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-[#737373]">
          <p>© {year} Belvaraw Raw Fashion Hub. All rights reserved.</p>
          <p className="tracking-[0.08em] uppercase">Worldwide Express Dispatch · 190+ Countries</p>
        </div>
      </div>
    </footer>
  );
}
