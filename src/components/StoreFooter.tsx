import React from 'react';
import { ArrowUpRight, Globe, Map, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { INFO_PAGES, type InfoPageSlug } from '../utils/infoPages';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import { getVisibleSocialLinks } from '../utils/socialLinks';
import { BelvarawLogo } from './BelvarawLogo';
import type { AppView } from './Navbar';
import { SocialLinksBar } from './SocialLinksBar';

interface StoreFooterProps {
  onNavigate?: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

export function StoreFooter({ onNavigate, onOpenInfoPage }: StoreFooterProps) {
  const { displayCurrency, detectedLocation, storeSettings } = useStore();
  const clientCarePages = INFO_PAGES.filter((p) => p.group === 'Client Care');
  const brandPages = INFO_PAGES.filter((p) => p.group === 'Brand & Studio' || p.group === 'Legal');
  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);
  const visibleSocials = getVisibleSocialLinks(storeSettings.contact);
  const year = new Date().getFullYear();

  return (
    <footer
      data-testid="store-footer"
      className="bg-[#0A0A0A] text-white border-t border-white/10 animate-rfh-fade-in"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-14 sm:pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8 items-start">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-5">
            <div className="flex items-center gap-3.5">
              <BelvarawLogo size="md" tone="light" />
              <div>
                <p
                  className="font-editorial text-2xl font-semibold tracking-[0.26em] uppercase text-white leading-none"
                  style={{ fontFamily: 'var(--font-editorial)' }}
                >
                  BELVARAW
                </p>
                <p className="text-[10px] tracking-[0.32em] uppercase text-white/55 mt-1.5">
                  RAW FASHION HUB
                </p>
              </div>
            </div>
            <p className="text-xs sm:text-[13px] text-white/65 leading-relaxed max-w-md">
              Modern clothing, genuine leather bags, and everyday footwear crafted with quality fabrics and dispatched worldwide with live tracking.
            </p>

            {/* Admin-Controlled Social Buttons — only rendered when a link is provided or button is enabled */}
            {visibleSocials.length > 0 && (
              <div className="pt-1 space-y-2.5" data-testid="footer-social-section">
                <p className="text-[10px] font-medium tracking-[0.22em] uppercase text-white/50">
                  Connect With Us
                </p>
                <SocialLinksBar contact={storeSettings.contact} variant="dark" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-5 pt-2 text-[11px] text-white/60">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-white/80" aria-hidden="true" />
                <span>
                  {detectedLocation.regionLabel} · {displayCurrency}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-white/80" aria-hidden="true" />
                <span>Quality Guaranteed</span>
              </span>
            </div>
          </div>

          {/* Client Care */}
          <div className="md:col-span-3 space-y-3.5">
            <h2 className="text-[11px] font-semibold tracking-[0.2em] uppercase text-white">
              Client Care
            </h2>
            <ul className="space-y-2.5 text-xs text-white/65">
              {clientCarePages.map((page) => (
                <li key={page.slug}>
                  <button
                    type="button"
                    onClick={() => onOpenInfoPage(page.slug)}
                    className="hover:text-white hover:translate-x-1 transition-all duration-200 cursor-pointer text-left"
                  >
                    {page.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* House & Directory */}
          <div className="md:col-span-4 space-y-3.5">
            <h2 className="text-[11px] font-semibold tracking-[0.2em] uppercase text-white">
              House &amp; Directory
            </h2>
            <ul className="space-y-2.5 text-xs text-white/65">
              {brandPages.map((page) => (
                <li key={page.slug}>
                  <button
                    type="button"
                    onClick={() => onOpenInfoPage(page.slug)}
                    className="hover:text-white hover:translate-x-1 transition-all duration-200 cursor-pointer text-left"
                  >
                    {page.label}
                  </button>
                </li>
              ))}
              {storeReviewsEnabled && onNavigate && (
                <li>
                  <a
                    href="/reviews"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('reviews');
                    }}
                    data-testid="footer-store-reviews-link"
                    className="inline-block hover:text-white hover:translate-x-1 transition-all duration-200"
                  >
                    Store Reviews
                  </a>
                </li>
              )}
            </ul>

            {onNavigate && (
              <div className="pt-3">
                <a
                  href="/sitemap"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('sitemap');
                  }}
                  data-testid="footer-sitemap-link"
                  className="group inline-flex items-center gap-2.5 px-4 py-2.5 border border-white/25 bg-white/[0.04] text-white text-[11px] font-medium tracking-[0.18em] uppercase hover:bg-white hover:text-[#0A0A0A] hover:border-white transition-all duration-200"
                >
                  <Map className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Site Map</span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </a>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-white/50">
          <p>© {year} Belvaraw Raw Fashion Hub. All rights reserved.</p>
          <p className="tracking-[0.14em] uppercase text-white/45">
            {storeSettings.contact.cityCountry || 'Lagos, Nigeria'} · Worldwide Express
          </p>
        </div>
      </div>
    </footer>
  );
}
