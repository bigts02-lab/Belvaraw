import React, { useMemo } from 'react';
import { ArrowLeft, EyeOff, ShieldCheck, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { InfoPageSlug } from '../utils/infoPages';
import { computeReviewStats } from '../utils/reviewsLogic';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import type { AppView } from './Navbar';
import { PageConnectStrip } from './PageConnectStrip';
import { ReviewsSection } from './ReviewsSection';

interface StoreReviewsPageProps {
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
}

export function StoreReviewsPage({
  onNavigate,
  onOpenInfoPage,
}: StoreReviewsPageProps) {
  const { reviews, storeSettings, isAdminCloudSynced } = useStore();
  const reviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);

  const storeReviews = useMemo(
    () => reviews.filter((r) => r.scope === 'store'),
    [reviews]
  );
  const stats = useMemo(() => computeReviewStats(storeReviews), [storeReviews]);

  return (
    <main data-testid="store-reviews-page" className="bg-white w-full min-h-[75vh] overflow-x-clip">
      {/* Editorial Page Header & Breadcrumb */}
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
              <span className="text-[#111111] font-medium">Store Reviews</span>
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

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                BELVARAW RAW FASHION HUB · CLIENT IMPRESSIONS
              </p>
              <h1
                className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]"
                style={{ textWrap: 'balance' }}
              >
                Store Reviews &amp; Ratings
              </h1>
              <p className="text-sm text-[#525252] leading-relaxed">
                Read genuine feedback about Belvaraw Raw Fashion Hub quality, sizing, packaging, and worldwide delivery — kept on its own dedicated page separate from individual product reviews.
              </p>
            </div>

            {reviewsEnabled && stats.count > 0 && (
              <div className="flex items-center gap-4 shrink-0 border border-[#EAEAEA] bg-white px-5 py-3.5">
                <div>
                  <p className="font-display text-2xl font-semibold text-[#111111] tabular-nums leading-none">
                    {stats.averageRating.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-[#737373]">/ 5.0</span>
                  </p>
                  <p className="text-[11px] tracking-[0.1em] uppercase text-[#737373] mt-1 tabular-nums">
                    {stats.count} store {stats.count === 1 ? 'review' : 'reviews'}
                  </p>
                </div>
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(stats.averageRating)
                          ? 'fill-[#111111] text-[#111111]'
                          : 'text-[#D4D4D4]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content: Live Store Reviews OR Admin-Disabled Notice */}
      {reviewsEnabled ? (
        <ReviewsSection scope="store" />
      ) : (
        <section
          data-testid="store-reviews-disabled-state"
          className="max-w-[1440px] mx-auto px-4 sm:px-8 py-20"
        >
          <div className="max-w-xl mx-auto border border-[#EAEAEA] bg-[#FAFAFA] p-8 sm:p-10 text-center space-y-5">
            <div className="w-11 h-11 mx-auto border border-[#D4D4D4] bg-white inline-flex items-center justify-center">
              <EyeOff className="w-5 h-5 text-[#525252]" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                Store Reviews Are Currently Hidden
              </h2>
              <p className="text-sm text-[#525252] leading-relaxed">
                Storefront reviews have been temporarily turned off by the store administrator. You can still browse our clothing catalog, view product pages, or reach our studio team directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href="/catalog"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('catalog', 'All');
                }}
                className="px-6 py-3 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] transition-colors"
              >
                Shop All Products
              </a>
              <a
                href="/contact"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenInfoPage('contact');
                }}
                className="px-6 py-3 border border-[#111111] text-[#111111] text-xs font-medium tracking-[0.16em] uppercase hover:bg-white transition-colors"
              >
                Contact Studio
              </a>
              {isAdminCloudSynced && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="inline-flex items-center gap-1.5 px-5 py-3 border border-[#D4D4D4] bg-white text-[#111111] text-xs font-medium tracking-[0.14em] uppercase hover:border-[#111111] cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Manage in Admin</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <PageConnectStrip
        currentPageKey="reviews"
        onNavigate={onNavigate}
        onOpenInfoPage={onOpenInfoPage}
      />
    </main>
  );
}
