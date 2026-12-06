import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import { calculateProductTotalStock } from '../utils/inventoryLogic';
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
  const { formatStorePrice } = useStore();
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [isRevealed, setIsRevealed] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const totalStock = calculateProductTotalStock(product.sizeStock);
  const isSoldOut = totalStock === 0;
  const activeColor = product.colors[selectedColorIdx] ?? product.colors[0];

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
      data-quickview-revealed={isRevealed ? 'true' : 'false'}
      className="group flex flex-col select-none min-w-0 animate-rfh-fade-up"
    >
      {/* Studio Image Frame */}
      <div className="relative aspect-square w-full bg-[#F6F6F6] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenProduct(product, activeColor?.name)}
          aria-label={`View full page for ${product.name}`}
          className="block w-full h-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
        >
          <GarmentVisual
            product={product}
            colorHex={activeColor?.hex}
            accentHex={activeColor?.accentHex}
          />
        </button>

        {/* Top-Right SOLD OUT Tag */}
        {isSoldOut && (
          <span className="pointer-events-none absolute top-3 right-3 bg-[#8A8A8A] text-white text-[10px] font-medium tracking-[0.14em] uppercase px-2.5 py-1">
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
        <h3
          aria-hidden={!isRevealed}
          className={`text-[12px] sm:text-[13px] font-medium tracking-[0.06em] uppercase text-[#111111] leading-snug transition-opacity duration-150 ${
            isRevealed ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            tabIndex={isRevealed ? 0 : -1}
            onClick={() => onOpenProduct(product, activeColor?.name)}
            className="hover:underline underline-offset-4 cursor-pointer"
          >
            {product.name}
          </button>
        </h3>

        <p className="text-[13px] text-[#3F3F46] tabular-nums">
          {formatStorePrice(product.price)}
        </p>

        {/* Immediately swaps from "Available in X colors" to circular color indicators when Quick View is active */}
        {product.colors.length > 1 && (
          <div className="mt-1 min-h-[24px] flex items-center justify-center">
            {isRevealed ? (
              <div
                className="flex items-center justify-center gap-2.5"
                role="group"
                aria-label={`Color options for ${product.name}`}
              >
                {product.colors.map((color, idx) => {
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
                Available in {product.colors.length} colors
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
