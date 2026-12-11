import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { COMBO_SETS, EDITORIAL_IMAGES } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import { useScrollAutoIndex } from '../hooks/useScrollAutoIndex';
import type { Product, SizeKey } from '../types';
import { ALL_SIZES } from '../utils/inventoryLogic';
import { GarmentVisual } from './GarmentVisual';
import { ScrollCrossfadeImageStack } from './ScrollCrossfadeImageStack';

const COMBO_EDITORIAL_GALLERIES: Record<string, string[]> = {
  'everyday-street-set': [
    EDITORIAL_IMAGES.heavyweightHoodie,
    EDITORIAL_IMAGES.relaxedJeans,
    EDITORIAL_IMAGES.everydayCap,
  ],
  'tee-and-denim': [
    EDITORIAL_IMAGES.denimJacket,
    EDITORIAL_IMAGES.classicTee,
    EDITORIAL_IMAGES.relaxedJeans,
  ],
  'sweater-and-sneakers': [
    EDITORIAL_IMAGES.newReleases,
    EDITORIAL_IMAGES.leatherSneakers,
    EDITORIAL_IMAGES.lookbookSet,
  ],
  'women-workwear': [
    EDITORIAL_IMAGES.womenBlazer,
    EDITORIAL_IMAGES.leatherToteBag,
    EDITORIAL_IMAGES.womenKnitSet,
  ],
};

interface ComboBuilderSectionProps {
  onQuickView: (product: Product, preferredColor?: string) => void;
  onComboAdded?: () => void;
}

export function ComboBuilderSection({
  onQuickView,
  onComboAdded,
}: ComboBuilderSectionProps) {
  const { products, addMultipleToCart, formatStorePrice } = useStore();
  const [activeTabId, setActiveTabId] = useState(COMBO_SETS[0]?.id ?? '');
  const sectionRef = useRef<HTMLElement | null>(null);

  const activeSet = COMBO_SETS.find((s) => s.id === activeTabId) ?? COMBO_SETS[0];
  const topProduct = activeSet ? products.find((p) => p.id === activeSet.topProductId) : undefined;
  const bottomProduct = activeSet
    ? products.find((p) => p.id === activeSet.bottomProductId)
    : undefined;

  const activeGallery = (activeSet && COMBO_EDITORIAL_GALLERIES[activeSet.id]) ?? [
    activeSet?.editorialImage ?? EDITORIAL_IMAGES.newReleases,
    EDITORIAL_IMAGES.newReleases,
    EDITORIAL_IMAGES.tracksuits,
  ];
  const activeEditorialIdx = useScrollAutoIndex({
    containerRef: sectionRef,
    imageCount: activeGallery.length,
    staggerOffset: 0,
    autoIntervalMs: 12000,
  });

  const [includeTop, setIncludeTop] = useState(true);
  const [includeBottom, setIncludeBottom] = useState(true);
  const [topColor, setTopColor] = useState('');
  const [bottomColor, setBottomColor] = useState('');
  const [topSize, setTopSize] = useState<SizeKey>('L');
  const [bottomSize, setBottomSize] = useState<SizeKey>('L');

  useEffect(() => {
    if (topProduct) {
      setTopColor(topProduct.colors[0]?.name ?? '');
      const avail = ALL_SIZES.find((s) => (topProduct.sizeStock[s] ?? 0) > 0) ?? 'L';
      setTopSize(avail);
      setIncludeTop(true);
    }
    if (bottomProduct) {
      setBottomColor(bottomProduct.colors[0]?.name ?? '');
      const avail = ALL_SIZES.find((s) => (bottomProduct.sizeStock[s] ?? 0) > 0) ?? 'L';
      setBottomSize(avail);
      setIncludeBottom(true);
    }
  }, [activeSet?.id, topProduct?.id, bottomProduct?.id]);

  if (!activeSet || !topProduct || !bottomProduct) return null;

  const topColorObj = topProduct.colors.find((c) => c.name === topColor) ?? topProduct.colors[0];
  const bottomColorObj =
    bottomProduct.colors.find((c) => c.name === bottomColor) ?? bottomProduct.colors[0];

  const selectedTotal =
    (includeTop ? topProduct.price : 0) + (includeBottom ? bottomProduct.price : 0);

  const handleAddCombo = () => {
    const entries: Array<{ product: Product; colorName: string; size: SizeKey; quantity: number }> = [];
    if (includeTop) {
      entries.push({ product: topProduct, colorName: topColorObj.name, size: topSize, quantity: 1 });
    }
    if (includeBottom) {
      entries.push({
        product: bottomProduct,
        colorName: bottomColorObj.name,
        size: bottomSize,
        quantity: 1,
      });
    }
    if (entries.length === 0) return;
    const added = addMultipleToCart(entries);
    if (added > 0 && onComboAdded) {
      onComboAdded();
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="combo-heading"
      className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 sm:py-20 border-t border-[#EFEFEF]"
    >
      <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#111111] mb-4">
        COMPLETE THE LOOK
      </p>
      <p
        id="combo-heading"
        className="text-xs tracking-[0.14em] uppercase text-[#737373] mb-4"
      >
        SHOP MATCHING SETS
      </p>

      {/* Underline Tab Selector */}
      <div
        role="tablist"
        aria-label="Matching outfit sets"
        className="flex items-center gap-6 sm:gap-8 border-b border-[#E5E5E5] overflow-x-auto no-scrollbar mb-8"
      >
        {COMBO_SETS.map((setItem) => {
          const active = setItem.id === activeSet.id;
          return (
            <button
              key={setItem.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTabId(setItem.id)}
              className={`pb-3 text-xs sm:text-[13px] tracking-[0.14em] uppercase whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                active
                  ? 'border-[#111111] text-[#111111] font-semibold'
                  : 'border-transparent text-[#737373] hover:text-[#111111]'
              }`}
            >
              {setItem.tabLabel}
            </button>
          );
        })}
      </div>

      {/* Lookbook Split Grid: Tall Editorial Left + Stacked Studio Garments Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
        <div className="relative lg:col-span-7 bg-transparent overflow-hidden min-h-[420px] lg:min-h-[600px]">
          <ScrollCrossfadeImageStack
            images={activeGallery}
            activeIndex={activeEditorialIdx}
            alt={`${activeSet.title} lookbook campaign`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-1.5"
          >
            {activeGallery.map((_, dotIdx) => (
              <span
                key={dotIdx}
                className={`h-[2px] transition-all duration-300 ${
                  dotIdx === activeEditorialIdx ? 'w-6 bg-white' : 'w-2.5 bg-white/45'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => onQuickView(topProduct, topColorObj.name)}
            aria-label={`Quick view ${topProduct.name}`}
            className="group bg-transparent aspect-square lg:aspect-[4/3] w-full overflow-hidden cursor-pointer"
          >
            <GarmentVisual
              product={topProduct}
              colorHex={topColorObj.hex}
              accentHex={topColorObj.accentHex}
            />
          </button>

          <button
            type="button"
            onClick={() => onQuickView(bottomProduct, bottomColorObj.name)}
            aria-label={`Quick view ${bottomProduct.name}`}
            className="group bg-transparent aspect-square lg:aspect-[4/3] w-full overflow-hidden cursor-pointer"
          >
            <GarmentVisual
              product={bottomProduct}
              colorHex={bottomColorObj.hex}
              accentHex={bottomColorObj.accentHex}
            />
          </button>
        </div>
      </div>

      {/* Interactive Combo Configuration Rows (matches IMG_2532) */}
      <div className="mt-10 max-w-4xl">
        <p className="text-[11px] tracking-[0.18em] uppercase text-[#525252] mb-2">
          {activeSet.colorwayCaption}
        </p>
        <h3 className="font-display text-2xl sm:text-3xl font-normal tracking-[0.04em] uppercase text-[#111111] mb-8">
          {activeSet.title}
        </h3>

        <div className="space-y-8">
          {/* Piece 1: Top */}
          <div className="pb-6 border-b border-[#EFEFEF]">
            <div className="flex items-center justify-between gap-4 mb-4">
              <span className="text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase text-[#111111]">
                {topProduct.name}
              </span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={includeTop}
                  aria-label={`Include ${topProduct.name} in combo`}
                  onClick={() => setIncludeTop((v) => !v)}
                  className={`w-5 h-5 border inline-flex items-center justify-center cursor-pointer transition-colors ${
                    includeTop ? 'bg-[#111111] border-[#111111] text-white' : 'border-[#737373] bg-white'
                  }`}
                >
                  {includeTop && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                </button>
                <span className="text-sm text-[#111111] tabular-nums font-medium">
                  {formatStorePrice(topProduct.price)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
              <div>
                <p className="text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-2.5">
                  COLOR · {topColorObj.name}
                </p>
                <div className="flex items-center gap-3">
                  {topProduct.colors.map((c) => {
                    const active = c.name === topColorObj.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setTopColor(c.name)}
                        aria-label={`${topProduct.name} color ${c.name}`}
                        aria-pressed={active}
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                          active ? 'ring-1 ring-[#111111] ring-offset-2' : 'ring-1 ring-[#D4D4D8]'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full block"
                          style={{ backgroundColor: c.hex }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="combo-top-size"
                  className="block text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-2"
                >
                  SIZE
                </label>
                <select
                  id="combo-top-size"
                  value={topSize}
                  onChange={(e) => setTopSize(e.target.value as SizeKey)}
                  className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  {ALL_SIZES.map((sz) => {
                    const qty = topProduct.sizeStock[sz] ?? 0;
                    return (
                      <option key={sz} value={sz} disabled={qty === 0}>
                        {sz} {qty === 0 ? '— Sold Out' : `(${qty} left)`}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {/* Piece 2: Bottom */}
          <div className="pb-6 border-b border-[#EFEFEF]">
            <div className="flex items-center justify-between gap-4 mb-4">
              <span className="text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase text-[#111111]">
                {bottomProduct.name}
              </span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={includeBottom}
                  aria-label={`Include ${bottomProduct.name} in combo`}
                  onClick={() => setIncludeBottom((v) => !v)}
                  className={`w-5 h-5 border inline-flex items-center justify-center cursor-pointer transition-colors ${
                    includeBottom ? 'bg-[#111111] border-[#111111] text-white' : 'border-[#737373] bg-white'
                  }`}
                >
                  {includeBottom && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                </button>
                <span className="text-sm text-[#111111] tabular-nums font-medium">
                  {formatStorePrice(bottomProduct.price)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
              <div>
                <p className="text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-2.5">
                  COLOR · {bottomColorObj.name}
                </p>
                <div className="flex items-center gap-3">
                  {bottomProduct.colors.map((c) => {
                    const active = c.name === bottomColorObj.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setBottomColor(c.name)}
                        aria-label={`${bottomProduct.name} color ${c.name}`}
                        aria-pressed={active}
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                          active ? 'ring-1 ring-[#111111] ring-offset-2' : 'ring-1 ring-[#D4D4D8]'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full block"
                          style={{ backgroundColor: c.hex }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="combo-bottom-size"
                  className="block text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-2"
                >
                  SIZE
                </label>
                <select
                  id="combo-bottom-size"
                  value={bottomSize}
                  onChange={(e) => setBottomSize(e.target.value as SizeKey)}
                  className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  {ALL_SIZES.map((sz) => {
                    const qty = bottomProduct.sizeStock[sz] ?? 0;
                    return (
                      <option key={sz} value={sz} disabled={qty === 0}>
                        {sz} {qty === 0 ? '— Sold Out' : `(${qty} left)`}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {/* ADD THIS COMBO Bar (matches IMG_2532) */}
          <button
            type="button"
            disabled={!includeTop && !includeBottom}
            onClick={handleAddCombo}
            className="w-full h-12 px-5 bg-[#8A8A8A] hover:bg-[#111111] disabled:bg-[#D4D4D4] text-white text-xs font-medium tracking-[0.18em] uppercase flex items-center justify-between transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span>
              ADD SET TO BAG{' '}
              {selectedTotal > 0 ? `· ${formatStorePrice(selectedTotal)}` : ''}
            </span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
