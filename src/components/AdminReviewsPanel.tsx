import React, { useMemo, useState } from 'react';
import { ExternalLink, Eye, EyeOff, Heart, MapPin, Plus, Search, Sparkles, Star, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { ReviewScope, StoreReview } from '../types';
import { formatReviewDateTime } from '../utils/reviewsLogic';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import { GarmentVisual } from './GarmentVisual';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

interface AdminReviewsPanelProps {
  onOpenStoreReviewsPage?: () => void;
}

export function AdminReviewsPanel({ onOpenStoreReviewsPage }: AdminReviewsPanelProps) {
  const {
    products,
    reviews,
    storeSettings,
    updateStoreSettings,
    addReview,
    adminGenerateReviews,
    deleteReview,
    adminAdjustProductLikes,
    adminBoostAllProductLikes,
  } = useStore();

  const [sectionTab, setSectionTab] = useState<'reviews' | 'likes'>('reviews');
  const [togglingStoreReviews, setTogglingStoreReviews] = useState(false);

  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);
  const storeReviewCount = useMemo(
    () => reviews.filter((r) => r.scope === 'store').length,
    [reviews]
  );

  const handleToggleStoreReviewsVisibility = async () => {
    setTogglingStoreReviews(true);
    try {
      await updateStoreSettings({ storeReviewsEnabled: !storeReviewsEnabled });
    } finally {
      setTogglingStoreReviews(false);
    }
  };

  // Auto-Generator State
  const [genScope, setGenScope] = useState<ReviewScope>('store');
  const [genProductId, setGenProductId] = useState<string>(products[0]?.id ?? '');
  const [genCount, setGenCount] = useState<number>(3);
  const [genRatingMode, setGenRatingMode] = useState<'5' | '4-5' | '3-5'>('4-5');
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Custom Review Composer State (published identically as a registered user review)
  const [customScope, setCustomScope] = useState<ReviewScope>('store');
  const [customProductId, setCustomProductId] = useState<string>(products[0]?.id ?? '');
  const [customAuthor, setCustomAuthor] = useState('');
  const [customLocation, setCustomLocation] = useState('Lagos, Nigeria');
  const [customRating, setCustomRating] = useState<number>(5);
  const [customDateTime, setCustomDateTime] = useState<string>(() =>
    toLocalDateTimeInputValue(new Date())
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customComment, setCustomComment] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [customBusy, setCustomBusy] = useState(false);

  // Review Filter & Deletion
  const [reviewFilter, setReviewFilter] = useState<'all' | 'store' | 'product'>('all');
  const [pendingDeleteReview, setPendingDeleteReview] = useState<StoreReview | null>(null);

  // Product Likes State
  const [likesSearch, setLikesSearch] = useState('');
  const [customLikeInputs, setCustomLikeInputs] = useState<Record<string, string>>({});
  const [bulkLikeBusy, setBulkLikeBusy] = useState(false);

  const productNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) map.set(p.id, p.name);
    return map;
  }, [products]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (reviewFilter === 'store') return r.scope === 'store';
      if (reviewFilter === 'product') return r.scope === 'product';
      return true;
    });
  }, [reviews, reviewFilter]);

  const filteredProductsForLikes = useMemo(() => {
    const q = likesSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, likesSearch]);

  const totalCatalogLikes = useMemo(
    () =>
      products.reduce(
        (sum, p) => sum + (typeof p.likesCount === 'number' ? p.likesCount : 0),
        0
      ),
    [products]
  );

  const handleGenerateReviews = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    const targetProdId = genScope === 'product' ? genProductId || products[0]?.id : undefined;
    if (genScope === 'product' && !targetProdId) {
      setGenError('Add at least one product before generating product reviews.');
      return;
    }
    const minRating = genRatingMode === '5' ? 5 : genRatingMode === '4-5' ? 4 : 3;
    setGenBusy(true);
    try {
      const res = await adminGenerateReviews({
        scope: genScope,
        productId: targetProdId,
        count: genCount,
        minRating,
        maxRating: 5,
      });
      if (!res.ok) {
        setGenError(res.error || 'Could not generate reviews.');
      }
    } finally {
      setGenBusy(false);
    }
  };

  const handlePublishCustomReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    const targetProdId =
      customScope === 'product' ? customProductId || products[0]?.id : undefined;
    if (customScope === 'product' && !targetProdId) {
      setCustomError('Please select a product.');
      return;
    }

    setCustomBusy(true);
    try {
      const isoDate = customDateTime ? new Date(customDateTime).toISOString() : undefined;
      const res = await addReview({
        scope: customScope,
        productId: targetProdId,
        authorName: customAuthor,
        location: customLocation,
        rating: customRating,
        title: customTitle,
        comment: customComment,
        createdAt: isoDate,
      });
      if (!res.ok) {
        setCustomError(res.error || 'Please check the review fields.');
        return;
      }
      setCustomAuthor('');
      setCustomTitle('');
      setCustomComment('');
      setCustomRating(5);
      setCustomDateTime(toLocalDateTimeInputValue(new Date()));
    } finally {
      setCustomBusy(false);
    }
  };

  const handleApplyCustomLikes = async (productId: string) => {
    const raw = customLikeInputs[productId];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    await adminAdjustProductLikes(productId, parsed);
    setCustomLikeInputs((prev) => ({ ...prev, [productId]: '' }));
  };

  const handleBulkBoostLikes = async (delta: number) => {
    setBulkLikeBusy(true);
    try {
      await adminBoostAllProductLikes(delta);
    } finally {
      setBulkLikeBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Selector Bar */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div role="tablist" aria-label="Reviews and likes sections" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'reviews'}
            data-testid="admin-reviews-subtab"
            onClick={() => setSectionTab('reviews')}
            className={`h-9 px-4 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
              sectionTab === 'reviews'
                ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A]'
            }`}
          >
            1. Store &amp; Product Reviews ({reviews.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'likes'}
            data-testid="admin-likes-subtab"
            onClick={() => setSectionTab('likes')}
            className={`h-9 px-4 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
              sectionTab === 'likes'
                ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A]'
            }`}
          >
            2. Manage Product Likes ({totalCatalogLikes.toLocaleString()})
          </button>
        </div>

        <p className="text-xs text-[#475569]">
          Store reviews live on their own dedicated <span className="font-mono text-[#0A0A0A]">/reviews</span> page, separate from product page reviews.
        </p>
      </div>

      {/* Store Reviews Display Enable / Disable Control */}
      <div
        data-testid="admin-store-reviews-visibility-card"
        className="bg-white border border-[#E2E8F0] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            {storeReviewsEnabled ? (
              <Eye className="w-4 h-4 text-[#0A0A0A]" aria-hidden="true" />
            ) : (
              <EyeOff className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
            )}
            <h2 className="font-display text-sm sm:text-base font-semibold text-[#0A0A0A]">
              Store Reviews Page Display
            </h2>
            <span
              data-testid="admin-store-reviews-status"
              className={`text-[11px] font-semibold uppercase tracking-[0.1em] ${
                storeReviewsEnabled ? 'text-emerald-700' : 'text-[#64748B]'
              }`}
            >
              · {storeReviewsEnabled ? 'Enabled & Visible' : 'Hidden from Website'}
            </span>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed">
            Control whether customers can access and read the separate Store Reviews page (<span className="font-mono">/reviews</span>) and see Store Reviews links in navigation, footer, and the Site Map. Currently {storeReviewCount} store {storeReviewCount === 1 ? 'review' : 'reviews'} published.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onOpenStoreReviewsPage && (
            <button
              type="button"
              onClick={onOpenStoreReviewsPage}
              className="h-10 px-4 border border-[#CBD5E1] bg-white text-xs font-semibold uppercase tracking-[0.12em] text-[#0A0A0A] hover:border-[#0A0A0A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Open /reviews Page</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={storeReviewsEnabled}
            disabled={togglingStoreReviews}
            data-testid="admin-toggle-store-reviews-btn"
            onClick={handleToggleStoreReviewsVisibility}
            className={`h-10 px-5 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer disabled:opacity-50 ${
              storeReviewsEnabled
                ? 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
                : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
            }`}
          >
            {togglingStoreReviews
              ? 'Updating...'
              : storeReviewsEnabled
                ? 'Disable Store Reviews'
                : 'Enable & Display Store Reviews'}
          </button>
        </div>
      </div>

      {sectionTab === 'reviews' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Card A: One-Click Realistic Review Generator */}
            <form
              onSubmit={handleGenerateReviews}
              className="bg-white border border-[#E2E8F0] p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0A0A0A]" aria-hidden="true" />
                    <span>Generate Realistic Customer Reviews</span>
                  </h2>
                  <p className="text-xs text-[#64748B] mt-1">
                    Automatically creates authentic-looking reviews with customer names, cities, dates, times, and star ratings. No admin tag is ever shown.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="gen-review-scope"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Publish Target
                  </label>
                  <select
                    id="gen-review-scope"
                    data-testid="admin-gen-scope"
                    value={genScope}
                    onChange={(e) => setGenScope(e.target.value as ReviewScope)}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                  >
                    <option value="store">Storefront (Client Reviews)</option>
                    <option value="product">Specific Product</option>
                  </select>
                </div>

                {genScope === 'product' ? (
                  <div>
                    <label
                      htmlFor="gen-review-product"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Select Product
                    </label>
                    <select
                      id="gen-review-product"
                      data-testid="admin-gen-product"
                      value={genProductId || products[0]?.id || ''}
                      onChange={(e) => setGenProductId(e.target.value)}
                      className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="gen-review-rating-mode"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Star Rating Range
                    </label>
                    <select
                      id="gen-review-rating-mode"
                      value={genRatingMode}
                      onChange={(e) => setGenRatingMode(e.target.value as '5' | '4-5' | '3-5')}
                      className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                    >
                      <option value="5">5 Stars Only</option>
                      <option value="4-5">4 to 5 Stars (Natural Mix)</option>
                      <option value="3-5">3 to 5 Stars (Broad Mix)</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="gen-review-count"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Number of Reviews to Generate
                  </label>
                  <select
                    id="gen-review-count"
                    data-testid="admin-gen-count"
                    value={genCount}
                    onChange={(e) => setGenCount(Number(e.target.value))}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                  >
                    {[1, 2, 3, 5, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Review' : 'Reviews'}
                      </option>
                    ))}
                  </select>
                </div>

                {genScope === 'product' && (
                  <div>
                    <label
                      htmlFor="gen-review-rating-mode-prod"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Star Rating Range
                    </label>
                    <select
                      id="gen-review-rating-mode-prod"
                      value={genRatingMode}
                      onChange={(e) => setGenRatingMode(e.target.value as '5' | '4-5' | '3-5')}
                      className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                    >
                      <option value="5">5 Stars Only</option>
                      <option value="4-5">4 to 5 Stars (Natural Mix)</option>
                      <option value="3-5">3 to 5 Stars (Broad Mix)</option>
                    </select>
                  </div>
                )}
              </div>

              {genError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5">
                  {genError}
                </p>
              )}

              <button
                type="submit"
                disabled={genBusy}
                data-testid="admin-generate-reviews-btn"
                className="w-full h-11 bg-[#0A0A0A] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#262626] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {genBusy
                  ? 'Publishing Reviews...'
                  : `Generate & Publish ${genCount} ${genScope === 'product' ? 'Product' : 'Store'} ${
                      genCount === 1 ? 'Review' : 'Reviews'
                    }`}
              </button>
            </form>

            {/* Card B: Compose Custom Review with Date, Time & Location */}
            <form
              onSubmit={handlePublishCustomReview}
              className="bg-white border border-[#E2E8F0] p-6 space-y-4"
            >
              <div className="pb-3 border-b border-[#E2E8F0]">
                <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#0A0A0A]" aria-hidden="true" />
                  <span>Add Custom Customer Review</span>
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Write a specific review with exact customer name, location, date &amp; time, and star rating.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="custom-review-scope"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Target
                  </label>
                  <select
                    id="custom-review-scope"
                    value={customScope}
                    onChange={(e) => setCustomScope(e.target.value as ReviewScope)}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                  >
                    <option value="store">Storefront Review</option>
                    <option value="product">Product Review</option>
                  </select>
                </div>

                {customScope === 'product' ? (
                  <div>
                    <label
                      htmlFor="custom-review-product"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Product
                    </label>
                    <select
                      id="custom-review-product"
                      value={customProductId || products[0]?.id || ''}
                      onChange={(e) => setCustomProductId(e.target.value)}
                      className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A]"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="custom-review-datetime"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Date &amp; Time
                    </label>
                    <input
                      id="custom-review-datetime"
                      type="datetime-local"
                      value={customDateTime}
                      onChange={(e) => setCustomDateTime(e.target.value)}
                      className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A]"
                    />
                  </div>
                )}
              </div>

              {customScope === 'product' && (
                <div>
                  <label
                    htmlFor="custom-review-datetime-prod"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Date &amp; Time
                  </label>
                  <input
                    id="custom-review-datetime-prod"
                    type="datetime-local"
                    value={customDateTime}
                    onChange={(e) => setCustomDateTime(e.target.value)}
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="custom-review-author"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Customer Name *
                  </label>
                  <input
                    id="custom-review-author"
                    type="text"
                    required
                    value={customAuthor}
                    onChange={(e) => setCustomAuthor(e.target.value)}
                    placeholder="e.g. Amara Okafor"
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-review-location"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Location *
                  </label>
                  <input
                    id="custom-review-location"
                    type="text"
                    required
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    placeholder="e.g. London, United Kingdom"
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A]"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Star Rating ({customRating} / 5)
                </span>
                <div className="flex items-center gap-1.5">
                  {STAR_VALUES.map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setCustomRating(star)}
                      aria-label={`Set ${star} stars`}
                      className="w-9 h-9 border border-[#CBD5E1] hover:border-[#0A0A0A] inline-flex items-center justify-center cursor-pointer bg-white"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          star <= customRating
                            ? 'fill-[#0A0A0A] text-[#0A0A0A]'
                            : 'text-[#CBD5E1]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="custom-review-title"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Headline (Optional)
                </label>
                <input
                  id="custom-review-title"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Heavyweight tailoring exceeded expectations"
                  className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A]"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-review-comment"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Review Text *
                </label>
                <textarea
                  id="custom-review-comment"
                  rows={2}
                  required
                  value={customComment}
                  onChange={(e) => setCustomComment(e.target.value)}
                  placeholder="Write the customer impression..."
                  className="w-full p-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] resize-none"
                />
              </div>

              {customError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5">
                  {customError}
                </p>
              )}

              <button
                type="submit"
                disabled={customBusy}
                data-testid="admin-custom-review-submit"
                className="w-full h-11 bg-[#1D4ED8] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#1E40AF] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {customBusy ? 'Publishing...' : 'Publish Customer Review'}
              </button>
            </form>
          </div>

          {/* Published Reviews Ledger */}
          <div className="bg-white border border-[#E2E8F0]">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-sm font-semibold uppercase tracking-[0.1em] text-[#0A0A0A]">
                Published Reviews ({filteredReviews.length})
              </h3>
              <div className="flex items-center gap-1.5">
                {(['all', 'store', 'product'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReviewFilter(f)}
                    className={`h-8 px-3 text-xs font-semibold capitalize border cursor-pointer ${
                      reviewFilter === f
                        ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                        : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A]'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'store' ? 'Store' : 'Products'}
                  </button>
                ))}
              </div>
            </div>

            {filteredReviews.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#64748B]">
                No reviews published yet. Use the generator above to publish realistic store or product reviews.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {filteredReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#0A0A0A]">
                          {rev.authorName}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          {rev.location}
                        </span>
                        <span className="text-xs text-[#64748B]">
                          · {formatReviewDateTime(rev.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="inline-flex items-center gap-0.5">
                          {STAR_VALUES.map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= rev.rating
                                  ? 'fill-[#0A0A0A] text-[#0A0A0A]'
                                  : 'text-[#CBD5E1]'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                        <span className="text-[#475569] font-medium">
                          {rev.scope === 'store'
                            ? 'Storefront Review'
                            : `Product: ${
                                (rev.productId && productNameById.get(rev.productId)) ||
                                rev.productId
                              }`}
                        </span>
                      </div>

                      {rev.title && (
                        <p className="text-sm font-medium text-[#0A0A0A] pt-1">{rev.title}</p>
                      )}
                      <p className="text-sm text-[#475569] leading-relaxed">{rev.comment}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPendingDeleteReview(rev)}
                      aria-label={`Delete review by ${rev.authorName}`}
                      className="h-9 px-3 border border-[#E2E8F0] text-xs font-medium text-red-700 hover:bg-red-50 hover:border-red-300 inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: MANAGE PRODUCT LIKES */
        <div className="space-y-5">
          <div className="bg-white border border-[#E2E8F0] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={likesSearch}
                onChange={(e) => setLikesSearch(e.target.value)}
                placeholder="Search products by name, SKU, or category..."
                className="w-full h-10 pl-9 pr-3 border border-[#CBD5E1] text-sm text-[#0A0A0A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[#64748B]">
                Boost All Products:
              </span>
              {[5, 10, 25].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  disabled={bulkLikeBusy}
                  onClick={() => handleBulkBoostLikes(delta)}
                  className="h-9 px-3 bg-[#0A0A0A] text-white text-xs font-semibold hover:bg-[#262626] disabled:opacity-50 cursor-pointer"
                >
                  +{delta} All
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
            {filteredProductsForLikes.map((product) => {
              const currentLikes =
                typeof product.likesCount === 'number' ? product.likesCount : 0;
              return (
                <div
                  key={product.id}
                  data-testid={`admin-likes-row-${product.id}`}
                  className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 bg-[#F6F6F6] border border-[#E2E8F0] overflow-hidden shrink-0">
                      <GarmentVisual
                        product={product}
                        colorHex={product.colors[0]?.hex}
                        accentHex={product.colors[0]?.accentHex}
                        compact
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                        {product.name}
                      </p>
                      <p className="text-xs text-[#64748B] font-mono">
                        {product.sku} · {product.category}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center gap-1.5 px-3 h-9 bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-semibold text-[#0A0A0A] tabular-nums">
                      <Heart className="w-3.5 h-3.5 fill-[#0A0A0A] text-[#0A0A0A]" aria-hidden="true" />
                      <span data-testid={`admin-likes-count-${product.id}`}>
                        {currentLikes.toLocaleString()}
                      </span>
                    </div>

                    {[1, 5, 10, 25, 50].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        data-testid={`admin-likes-add-${inc}-${product.id}`}
                        onClick={() => adminAdjustProductLikes(product.id, currentLikes + inc)}
                        className="h-9 px-2.5 border border-[#CBD5E1] text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        +{inc}
                      </button>
                    ))}

                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={10000000}
                        aria-label={`Set exact likes for ${product.name}`}
                        value={customLikeInputs[product.id] ?? ''}
                        onChange={(e) =>
                          setCustomLikeInputs((prev) => ({
                            ...prev,
                            [product.id]: e.target.value,
                          }))
                        }
                        placeholder="Exact"
                        className="w-20 h-9 px-2 border border-[#CBD5E1] text-xs font-mono tabular-nums text-[#0A0A0A]"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyCustomLikes(product.id)}
                        className="h-9 px-3 bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] cursor-pointer"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Two-Step Delete Modal for Review Removal */}
      <TwoStepDeleteModal
        open={Boolean(pendingDeleteReview)}
        itemLabel={pendingDeleteReview ? `review by ${pendingDeleteReview.authorName}` : 'review'}
        stepOneHeadline={`Are you sure you want to delete this review by ${
          pendingDeleteReview?.authorName || 'this customer'
        }?`}
        stepOneDescription="This review will be permanently removed from the storefront and cloud database."
        confirmButtonLabel="Permanently Delete Review"
        busyButtonLabel="Deleting Review..."
        onCancel={() => setPendingDeleteReview(null)}
        onConfirmDelete={async () => {
          if (!pendingDeleteReview) return;
          await deleteReview(pendingDeleteReview.id);
          setPendingDeleteReview(null);
        }}
      />
    </div>
  );
}
