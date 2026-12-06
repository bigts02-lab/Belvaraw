import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product, ReviewScope } from '../types';
import { computeReviewStats, formatReviewDateTime } from '../utils/reviewsLogic';

interface ReviewsSectionProps {
  scope: ReviewScope;
  product?: Product;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

export function ReviewsSection({ scope, product }: ReviewsSectionProps) {
  const { reviews, addReview, user, savedShippingInfo, detectedLocation } = useStore();

  const defaultAuthor =
    user?.displayName?.trim() || savedShippingInfo?.customerName?.trim() || '';
  const defaultLocation =
    savedShippingInfo?.city && savedShippingInfo?.country
      ? `${savedShippingInfo.city}, ${savedShippingInfo.country}`
      : savedShippingInfo?.country || detectedLocation.regionLabel || '';

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [authorName, setAuthorName] = useState<string>(defaultAuthor);
  const [location, setLocation] = useState<string>(defaultLocation);
  const [title, setTitle] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [showAll, setShowAll] = useState<boolean>(false);

  useEffect(() => {
    if (!authorName && defaultAuthor) setAuthorName(defaultAuthor);
  }, [authorName, defaultAuthor]);

  useEffect(() => {
    if (!location && defaultLocation) setLocation(defaultLocation);
  }, [location, defaultLocation]);

  const scopedReviews = useMemo(() => {
    return reviews
      .filter((r) =>
        scope === 'store'
          ? r.scope === 'store'
          : r.scope === 'product' && r.productId === product?.id
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [reviews, scope, product?.id]);

  const stats = useMemo(() => computeReviewStats(scopedReviews), [scopedReviews]);
  const visibleReviews = showAll ? scopedReviews : scopedReviews.slice(0, 6);
  const displayedRating = hoverRating ?? rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await addReview({
        scope,
        productId: scope === 'product' ? product?.id : undefined,
        authorName,
        location,
        rating,
        title,
        comment,
      });
      if (!result.ok) {
        setFormError(result.error || 'Please check your review details and try again.');
        return;
      }
      setTitle('');
      setComment('');
      setRating(5);
    } finally {
      setSubmitting(false);
    }
  };

  const sectionId = scope === 'product' ? 'product-reviews' : 'store-reviews';
  const headingText = scope === 'product' ? 'PRODUCT REVIEWS' : 'CLIENT REVIEWS';
  const subtitleText =
    scope === 'product' && product
      ? `Rate ${product.name} and share your fit, finish, and delivery impression.`
      : 'Verified client impressions on Belvaraw Raw Fashion Hub quality & worldwide delivery.';

  return (
    <section
      id={sectionId}
      aria-labelledby={`${sectionId}-heading`}
      data-testid={`${sectionId}-section`}
      className={
        scope === 'store'
          ? 'max-w-[1440px] mx-auto px-4 sm:px-8 py-14 sm:py-20 border-t border-[#EFEFEF]'
          : 'mt-16 pt-14 border-t border-[#EAEAEA]'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373] mb-2">
            {scope === 'product' ? 'RATINGS & IMPRESSIONS' : 'BELVARAW COLLECTORS'}
          </p>
          <h2
            id={`${sectionId}-heading`}
            className="font-display text-xl sm:text-2xl font-medium tracking-[0.06em] uppercase text-[#111111]"
          >
            {headingText}
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-1.5 max-w-xl">
            {subtitleText}
          </p>
        </div>

        {stats.count > 0 && (
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="flex items-center justify-end gap-1.5">
                <span
                  data-testid={`${sectionId}-avg-rating`}
                  className="font-display text-2xl font-semibold text-[#111111] tabular-nums"
                >
                  {stats.averageRating.toFixed(1)}
                </span>
                <span className="text-xs text-[#737373]">/ 5.0</span>
              </div>
              <p className="text-[11px] tracking-[0.1em] uppercase text-[#737373] tabular-nums">
                Based on {stats.count} {stats.count === 1 ? 'review' : 'reviews'}
              </p>
            </div>
            <div className="flex items-center gap-0.5" aria-label={`Average rating ${stats.averageRating} out of 5`}>
              {STAR_VALUES.map((star) => (
                <Star
                  key={star}
                  className={`w-4 h-4 ${
                    star <= Math.round(stats.averageRating)
                      ? 'fill-[#111111] text-[#111111]'
                      : 'text-[#D4D4D4]'
                  }`}
                  aria-hidden="true"
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-12 items-start">
        {/* Left Column: Rating Breakdown + Write a Review Form */}
        <div className="lg:col-span-5 space-y-6">
          {stats.count > 0 && (
            <div className="border border-[#EAEAEA] p-5 space-y-2.5 bg-[#FAFAFA]">
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#111111] mb-3">
                Rating Breakdown
              </p>
              {[5, 4, 3, 2, 1].map((star) => {
                const count = stats.distribution[star as 1 | 2 | 3 | 4 | 5];
                const pct = stats.count > 0 ? Math.round((count / stats.count) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-3 text-xs">
                    <span className="w-12 text-[#525252] tabular-nums shrink-0">
                      {star} {star === 1 ? 'star' : 'stars'}
                    </span>
                    <div className="flex-1 h-1.5 bg-[#E5E5E5] overflow-hidden">
                      <div
                        className="h-full bg-[#111111] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-[#737373] tabular-nums shrink-0">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="border border-[#E5E5E5] p-6 bg-white space-y-4"
            aria-label={scope === 'product' ? 'Write a product review' : 'Write a store review'}
          >
            <div>
              <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]">
                {scope === 'product' ? 'Rate & Review This Piece' : 'Add Your Store Review'}
              </h3>
              <p className="text-xs text-[#737373] mt-1">
                Select your star rating and share your experience.
              </p>
            </div>

            {/* Interactive Star Selector */}
            <div>
              <span className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-2">
                Your Rating ({displayedRating} {displayedRating === 1 ? 'Star' : 'Stars'})
              </span>
              <div
                className="flex items-center gap-1.5"
                role="radiogroup"
                aria-label="Select star rating"
                onMouseLeave={() => setHoverRating(null)}
              >
                {STAR_VALUES.map((star) => {
                  const active = star <= displayedRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                      data-testid={`${sectionId}-star-${star}`}
                      onMouseEnter={() => setHoverRating(star)}
                      onClick={() => setRating(star)}
                      className="w-10 h-10 border border-[#E5E5E5] hover:border-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer bg-white"
                    >
                      <Star
                        className={`w-4 h-4 transition-colors ${
                          active ? 'fill-[#111111] text-[#111111]' : 'text-[#CCCCCC]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor={`${sectionId}-author`}
                  className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                >
                  Your Name *
                </label>
                <input
                  id={`${sectionId}-author`}
                  data-testid={`${sectionId}-author-input`}
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="e.g. Chidi Okonkwo"
                  className="w-full h-10 px-3 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${sectionId}-location`}
                  className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                >
                  Location *
                </label>
                <input
                  id={`${sectionId}-location`}
                  data-testid={`${sectionId}-location-input`}
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Lagos, Nigeria"
                  className="w-full h-10 px-3 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`${sectionId}-title`}
                className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
              >
                Review Headline (Optional)
              </label>
              <input
                id={`${sectionId}-title`}
                data-testid={`${sectionId}-title-input`}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Heavyweight fit and fast dispatch"
                className="w-full h-10 px-3 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label
                htmlFor={`${sectionId}-comment`}
                className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
              >
                Your Review *
              </label>
              <textarea
                id={`${sectionId}-comment`}
                data-testid={`${sectionId}-comment-input`}
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  scope === 'product'
                    ? 'Share details about the silhouette, material weight, sizing, or delivery...'
                    : 'Share your experience shopping with Belvaraw Raw Fashion Hub...'
                }
                className="w-full p-3 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111] resize-none"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs text-[#DC2626]">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid={`${sectionId}-submit-btn`}
              className="w-full h-11 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Review'}
            </button>
          </form>
        </div>

        {/* Right Column: Published Reviews List */}
        <div className="lg:col-span-7">
          {scopedReviews.length === 0 ? (
            <div className="border border-dashed border-[#D4D4D4] p-10 text-center bg-[#FAFAFA]">
              <div className="flex items-center justify-center gap-1 mb-3">
                {STAR_VALUES.map((star) => (
                  <Star key={star} className="w-4 h-4 text-[#D4D4D4]" aria-hidden="true" />
                ))}
              </div>
              <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111]">
                No reviews yet
              </p>
              <p className="text-xs text-[#737373] mt-1.5 max-w-sm mx-auto">
                Be the first collector to rate and review{' '}
                {scope === 'product' && product ? product.name : 'Belvaraw Raw Fashion Hub'}.
              </p>
            </div>
          ) : (
            <div className="space-y-4" data-testid={`${sectionId}-list`}>
              {visibleReviews.map((rev) => (
                <article
                  key={rev.id}
                  data-testid="review-item"
                  className="border border-[#EAEAEA] p-5 sm:p-6 bg-white"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-sm font-semibold text-[#111111]">
                          {rev.authorName}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 text-xs text-[#737373]"
                          aria-label={`Location ${rev.location}`}
                        >
                          <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{rev.location}</span>
                        </span>
                      </div>
                      <time
                        dateTime={rev.createdAt}
                        className="block text-[11px] text-[#737373] mt-1 tabular-nums"
                      >
                        {formatReviewDateTime(rev.createdAt)}
                      </time>
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      aria-label={`Rated ${rev.rating} out of 5 stars`}
                    >
                      {STAR_VALUES.map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= rev.rating
                              ? 'fill-[#111111] text-[#111111]'
                              : 'text-[#DCDCDC]'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </div>

                  {rev.title && (
                    <h4 className="mt-3 text-sm font-medium text-[#111111]">{rev.title}</h4>
                  )}
                  <p className="mt-2 text-sm text-[#3F3F46] leading-relaxed">{rev.comment}</p>
                </article>
              ))}

              {scopedReviews.length > 6 && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="px-6 py-2.5 border border-[#111111] text-xs font-medium tracking-[0.16em] uppercase text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                  >
                    {showAll ? 'Show Fewer Reviews' : `View All ${scopedReviews.length} Reviews`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
