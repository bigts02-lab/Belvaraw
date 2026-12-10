import React from 'react';
import { Globe, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { INFO_PAGES, type InfoPageSlug } from '../utils/infoPages';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import type { AppView } from './Navbar';

interface StoreFooterProps {
  onNavigate?: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

export function StoreFooter({ onNavigate, onOpenInfoPage }: StoreFooterProps) {
  const { displayCurrency, detectedLocation, storeSettings } = useStore();
  const clientCarePages = INFO_PAGES.filter((p) => p.group === 'Client Care');
  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);
  const year = new Date().getFullYear();

  return (
    <footer
      data-testid="store-footer"
      className="border-t border-[#EAEAEA] bg-white text-[#111111] animate-rfh-fade-in"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8 items-start">
          {/* Brand Column */}
          <div className="md:col-span-7 space-y-4">
            <div>
              <p className="font-display text-lg font-semibold tracking-[0.22em] uppercase text-[#111111]">
                BELVARAW
              </p>
              <p className="text-[10px] tracking-[0.28em] uppercase text-[#737373] mt-0.5">
                RAW FASHION HUB
              </p>
            </div>
            <p className="text-xs text-[#525252] leading-relaxed max-w-md">
              Modern clothing, genuine leather bags, and everyday footwear made with quality fabrics and shipped worldwide with live tracking.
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
                <span>Quality Guaranteed</span>
              </span>
            </div>
          </div>

          {/* Client Care */}
          <div className="md:col-span-5 space-y-3 md:justify-self-end">
            <h2 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#111111]">
              Client Care
            </h2>
            <ul className="space-y-2.5 text-xs text-[#525252]">
              {clientCarePages.map((page) => (
                <li key={page.slug}>
                  <button
                    type="button"
                    onClick={() => onOpenInfoPage(page.slug)}
                    className="hover:text-[#111111] hover:translate-x-1 transition-all duration-200 cursor-pointer text-left"
                  >
                    {page.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#EFEFEF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-[#737373]">
          <p>© {year} Belvaraw Raw Fashion Hub. All rights reserved.</p>
          <nav aria-label="Footer quick links" className="flex flex-wrap items-center gap-x-5 gap-y-2 uppercase tracking-[0.12em]">
            {storeReviewsEnabled && onNavigate && (
              <a
                href="/reviews"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('reviews');
                }}
                data-testid="footer-store-reviews-link"
                className="text-[#525252] hover:text-[#111111] transition-colors"
              >
                Store Reviews
              </a>
            )}
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                onOpenInfoPage('about');
              }}
              className="text-[#525252] hover:text-[#111111] transition-colors"
            >
              About
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                onOpenInfoPage('contact');
              }}
              className="text-[#525252] hover:text-[#111111] transition-colors"
            >
              Contact
            </a>
            {onNavigate && (
              <a
                href="/sitemap"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('sitemap');
                }}
                data-testid="footer-sitemap-link"
                className="text-[#111111] font-medium underline underline-offset-4 hover:text-[#525252] transition-colors"
              >
                Site Map
              </a>
            )}
          </nav>
        </div>
      </div>
    </footer>
  );
}
