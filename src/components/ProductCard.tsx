import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import { calculateProductTotalStock } from '../utils/inventoryLogic';
import { computeReviewStats } from '../utils/reviewsLogic';
import { GarmentVisual } from './GarmentVisual';

interface ProductCardProps {
  product: Product;
  onQuickView: (product: Product, preferredColor?: string) => void;
  onOpenProduct: (product: Product, preferredColor?: string) => void;
}

export function ProductCard({
  product,
  onQuickView,
  onOpenProduct,
}: ProductCardProps) {
  const { formatStorePrice, likedProductIds, toggleProductLike, reviews } = useStore();
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [isRevealed, setIsRevealed] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const safeColors = Array.isArray(product.colors) ? product.colors : [];
  const totalStock = calculateProductTotalStock(product.sizeStock);
  const isSoldOut = totalStock === 0;
  const activeColor = safeColors[selectedColorIdx] ?? safeColors[0];
  const isLiked = likedProductIds.includes(product.id);
  const rawLikesCount = typeof product.likesCount === 'number' ? product.likesCount : 0;
  const likesCount = Math.max(isLiked ? 1 : 0, rawLikesCount);

  const productReviewStats = useMemo(() => {
    const productReviews = reviews.filter(
      (r) => r.scope === 'product' && r.productId === product.id
    );
    return computeReviewStats(productReviews);
  }, [reviews, product.id]);

  // Clear reveal when user touches/clicks outside this card
  useEffect(() => {
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setIsRevealed(false);
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, []);

  // Zero-delay instant reveal when any hand/pointer touches, enters, or scrolls over the product
  const revealImmediately = () => {
    if (!isRevealed) setIsRevealed(true);
  };

  return (
    <article
      ref={cardRef}
      onPointerEnter={revealImmediately}
      onPointerDown={revealImmediately}
      onTouchStart={revealImmediately}
      onWheel={revealImmediately}
      onMouseLeave={() => setIsRevealed(false)}
      data-product-id={product.id}
      data-sold-out={isSoldOut ? 'true' : 'false'}
      data-quickview-revealed={isRevealed ? 'true' : 'false'}
      className="group flex flex-col select-none min-w-0 animate-rfh-fade-up"
    >
      {/* Unframed Product Image */}
      <div className="relative aspect-[3/4] w-full bg-transparent overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenProduct(product, activeColor?.name)}
          aria-label={`View full page for ${product.name}`}
          className="block w-full h-full cursor-pointer transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
        >
          <GarmentVisual
            product={product}
            colorHex={activeColor?.hex}
            accentHex={activeColor?.accentHex}
            fit="contain"
          />
        </button>

        {/* Top-Left Interactive Like Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleProductLike(product.id);
          }}
          data-testid={`product-like-btn-${product.id}`}
          aria-label={isLiked ? `Unlike ${product.name}` : `Like ${product.name}`}
          aria-pressed={isLiked}
          className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 h-8 bg-white/92 backdrop-blur-xs border border-[#E5E5E5] hover:border-[#111111] hover:scale-105 active:scale-95 text-[#111111] transition-all duration-200 cursor-pointer"
        >
          <Heart
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              isLiked ? 'fill-[#111111] text-[#111111] animate-rfh-heart-bounce' : 'text-[#525252]'
            }`}
            aria-hidden="true"
          />
          {likesCount > 0 && (
            <span
              data-testid={`product-like-count-${product.id}`}
              className="text-[11px] font-medium tabular-nums text-[#111111]"
            >
              {likesCount.toLocaleString()}
            </span>
          )}
        </button>

        {/* Top-Right SOLD OUT Tag — Kept Listed in Storefront */}
        {isSoldOut && (
          <span
            data-testid={`product-sold-out-${product.id}`}
            className="pointer-events-none absolute top-3 right-3 bg-[#111111]/88 text-white text-[10px] font-medium tracking-[0.14em] uppercase px-2.5 py-1"
          >
            SOLD OUT
          </span>
        )}

        {/* Full-Width Charcoal QUICK VIEW Bar — Shows Immediately With Zero Delay */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickView(product, activeColor?.name);
          }}
          aria-label={`Quick view ${product.name}`}
          aria-hidden={!isRevealed}
          tabIndex={isRevealed ? 0 : -1}
          className={`absolute inset-x-0 bottom-0 bg-[#232323] text-white text-[11px] font-medium tracking-[0.18em] uppercase py-3 text-center transition-all duration-150 hover:bg-[#111111] cursor-pointer ${
            isRevealed
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          QUICK VIEW
        </button>
      </div>

      {/* Centered Product Metadata */}
      <div className="pt-4 pb-2 text-center flex flex-col items-center gap-1">
        <h3 className="text-[12px] sm:text-[13px] font-medium tracking-[0.06em] uppercase text-[#111111] leading-snug">
          <button
            type="button"
            onClick={() => onOpenProduct(product, activeColor?.name)}
            className="hover:underline underline-offset-4 cursor-pointer"
          >
            {product.name}
          </button>
        </h3>

        <div className="flex items-center justify-center gap-2 flex-wrap">
          <p className="text-[13px] text-[#3F3F46] tabular-nums">
            {formatStorePrice(product.price)}
          </p>
          {isSoldOut && (
            <span className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#737373]">
              · Sold Out
            </span>
          )}
        </div>

        {productReviewStats.count > 0 && (
          <div className="inline-flex items-center gap-1 text-[11px] text-[#525252] tabular-nums">
            <Star className="w-3 h-3 fill-[#111111] text-[#111111]" aria-hidden="true" />
            <span className="font-medium text-[#111111]">
              {productReviewStats.averageRating.toFixed(1)}
            </span>
            <span className="text-[#737373]">({productReviewStats.count})</span>
          </div>
        )}

        {/* Immediately swaps from "Available in X colors" to circular color indicators when Quick View is active */}
        {safeColors.length > 1 && (
          <div className="mt-1 min-h-[24px] flex items-center justify-center">
            {isRevealed ? (
              <div
                className="flex items-center justify-center gap-2.5"
                role="group"
                aria-label={`Color options for ${product.name}`}
              >
                {safeColors.map((color, idx) => {
                  const active = idx === selectedColorIdx;
                  return (
                    <button
                      key={color.name}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedColorIdx(idx);
                      }}
                      title={color.name}
                      aria-label={`Select ${color.name} color for ${product.name}`}
                      aria-pressed={active}
                      className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                        active ? 'ring-1 ring-[#111111] ring-offset-2' : 'ring-1 ring-[#D4D4D8]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full block"
                        style={{ backgroundColor: color.hex }}
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[12px] text-[#737373]">
                Available in {safeColors.length} colors
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
