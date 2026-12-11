import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  advanceFloatingBagTap,
  clampFloatingPosition,
  FLOATING_BAG_DRAG_THRESHOLD_PX,
  FLOATING_BAG_STORAGE_KEY,
  FLOATING_BAG_SURPRISE_CLICKS,
  getDefaultFloatingPosition,
  isDragGesture,
  resolveAvailableStoreDiscount,
  type FloatingPoint,
} from '../utils/floatingBag';
import { calculateCartTotals } from '../utils/inventoryLogic';
import { BelvarawLogo } from './BelvarawLogo';

interface FloatingBagWidgetProps {
  onOpenBag: () => void;
  onNavigateCatalog?: () => void;
  onApplyDiscountCodeToBag?: (code: string) => void;
}

interface BurstEffect {
  id: number;
  celebration: boolean;
}

const SPARKLE_VECTORS: Array<{ tx: number; ty: number; color: string }> = [
  { tx: -34, ty: -30, color: '#F5D06B' },
  { tx: 0, ty: -42, color: '#FFFFFF' },
  { tx: 34, ty: -30, color: '#F5D06B' },
  { tx: -42, ty: 2, color: '#FFFFFF' },
  { tx: 42, ty: 2, color: '#F5D06B' },
  { tx: -28, ty: 32, color: '#F5D06B' },
  { tx: 28, ty: 32, color: '#FFFFFF' },
  { tx: 0, ty: 38, color: '#F5D06B' },
];

function readSavedPosition(): FloatingPoint | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FLOATING_BAG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FloatingPoint>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return { x: parsed.x, y: parsed.y };
    }
    return null;
  } catch {
    return null;
  }
}

export function FloatingBagWidget({
  onOpenBag,
  onNavigateCatalog,
  onApplyDiscountCodeToBag,
}: FloatingBagWidgetProps) {
  const { cart, products, storeSettings, lastCartPulseAt, formatStorePrice } = useStore();
  const { itemCount } = calculateCartTotals(cart);

  const widgetRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startPointer: FloatingPoint;
    startPos: FloatingPoint;
    didDrag: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const effectIdRef = useRef(0);

  const [position, setPosition] = useState<FloatingPoint>(() => {
    const viewport =
      typeof window !== 'undefined'
        ? { width: window.innerWidth, height: window.innerHeight }
        : { width: 1280, height: 800 };
    const defaultSize = { width: 44, height: 44 };
    const saved = readSavedPosition();
    return saved
      ? clampFloatingPosition(saved, viewport, defaultSize)
      : getDefaultFloatingPosition(viewport, defaultSize);
  });

  const [isDragging, setIsDragging] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [tapBounceTick, setTapBounceTick] = useState(0);
  const [cartPulsing, setCartPulsing] = useState(false);
  const [burstEffects, setBurstEffects] = useState<BurstEffect[]>([]);
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useBodyScrollLock(discountModalOpen);

  const discountInfo = useMemo(
    () => resolveAvailableStoreDiscount(storeSettings, products),
    [storeSettings, products]
  );

  // Re-clamp widget inside viewport on mount (actual size) and on window resize
  const clampToViewport = useCallback((candidate?: FloatingPoint) => {
    if (typeof window === 'undefined') return;
    const rect = widgetRef.current?.getBoundingClientRect();
    const widgetSize = {
      width: rect?.width && rect.width > 20 ? rect.width : 44,
      height: rect?.height && rect.height > 20 ? rect.height : 44,
    };
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    setPosition((prev) => clampFloatingPosition(candidate ?? prev, viewport, widgetSize));
  }, []);

  useEffect(() => {
    clampToViewport();
    const onResize = () => clampToViewport();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampToViewport]);

  // Pulse floating bag when an item is added to cart
  useEffect(() => {
    if (!lastCartPulseAt) return;
    setCartPulsing(true);
    const timer = window.setTimeout(() => setCartPulsing(false), 420);
    return () => window.clearTimeout(timer);
  }, [lastCartPulseAt]);

  // Escape key closes discount popup
  useEffect(() => {
    if (!discountModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDiscountModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [discountModalOpen]);

  const spawnTapEffect = useCallback((celebration: boolean) => {
    effectIdRef.current += 1;
    const id = effectIdRef.current;
    setBurstEffects((prev) => [...prev.slice(-4), { id, celebration }]);
    setTapBounceTick(id);
    window.setTimeout(() => {
      setBurstEffects((prev) => prev.filter((item) => item.id !== id));
    }, celebration ? 900 : 720);
  }, []);

  const positionRef = useRef<FloatingPoint>(position);
  positionRef.current = position;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const pointerId = e.pointerId;
    const startPointer: FloatingPoint = { x: e.clientX, y: e.clientY };
    const startPos: FloatingPoint = positionRef.current;

    dragStateRef.current = {
      pointerId,
      startPointer,
      startPos,
      didDrag: false,
    };
    suppressNextClickRef.current = false;

    const onWindowPointerMove = (moveEvent: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== moveEvent.pointerId) return;

      const currentPointer = { x: moveEvent.clientX, y: moveEvent.clientY };
      if (
        !drag.didDrag &&
        isDragGesture(drag.startPointer, currentPointer, FLOATING_BAG_DRAG_THRESHOLD_PX)
      ) {
        drag.didDrag = true;
        suppressNextClickRef.current = true;
        setIsDragging(true);
      }

      if (drag.didDrag) {
        const rect = widgetRef.current?.getBoundingClientRect();
        const widgetSize = {
          width: rect?.width && rect.width > 20 ? rect.width : 44,
          height: rect?.height && rect.height > 20 ? rect.height : 44,
        };
        const viewport = { width: window.innerWidth, height: window.innerHeight };
        const next = clampFloatingPosition(
          {
            x: drag.startPos.x + (currentPointer.x - drag.startPointer.x),
            y: drag.startPos.y + (currentPointer.y - drag.startPointer.y),
          },
          viewport,
          widgetSize
        );
        positionRef.current = next;
        setPosition(next);
      }
    };

    const onWindowPointerUp = (upEvent: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== upEvent.pointerId) return;

      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);

      if (drag.didDrag) {
        try {
          window.localStorage.setItem(
            FLOATING_BAG_STORAGE_KEY,
            JSON.stringify(positionRef.current)
          );
        } catch {
          // Ignore private browsing storage quota errors
        }
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);
      }

      dragStateRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
  };

  const handleTapBagEffect = () => {
    if (suppressNextClickRef.current) return;
    const step = advanceFloatingBagTap(tapCount, FLOATING_BAG_SURPRISE_CLICKS);
    setTapCount(step.nextCount);
    spawnTapEffect(step.triggeredSurprise);

    if (step.triggeredSurprise) {
      setCopiedCode(false);
      window.setTimeout(() => {
        setDiscountModalOpen(true);
      }, 240);
    }
  };

  const handleOpenBagClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) return;
    spawnTapEffect(false);
    onOpenBag();
  };

  const handleCopyCode = async () => {
    if (!discountInfo.code) return;
    try {
      await navigator.clipboard.writeText(discountInfo.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const progressRatio = tapCount / FLOATING_BAG_SURPRISE_CLICKS;

  return (
    <>
      {/* Compact Moveable Icon-Only Floating Bag — Persists Position Across Every User Page */}
      <div
        ref={widgetRef}
        data-testid="floating-bag-widget"
        onPointerDown={handlePointerDown}
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
        }}
        className={`fixed z-[45] select-none touch-none ${
          isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab'
        } transition-transform duration-150`}
      >
        {/* Visual Tap Ripple Rings & Sparkle Burst Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
        >
          {burstEffects.map((effect) => (
            <React.Fragment key={effect.id}>
              <span
                data-testid="floating-bag-ripple-effect"
                className={`absolute w-10 h-10 rounded-full border-2 animate-rfh-bag-ripple ${
                  effect.celebration ? 'border-[#F5D06B]' : 'border-[#111111]/75'
                }`}
              />
              {effect.celebration && (
                <span className="absolute w-12 h-12 rounded-full border border-white/90 animate-rfh-bag-ripple" />
              )}
              {(effect.celebration ? SPARKLE_VECTORS : SPARKLE_VECTORS.slice(0, 4)).map((vec, idx) => (
                <span
                  key={`${effect.id}-p-${idx}`}
                  className="absolute w-1.5 h-1.5 animate-rfh-bag-sparkle"
                  style={
                    {
                      backgroundColor: vec.color,
                      '--rfh-tx': `${effect.celebration ? vec.tx * 1.35 : vec.tx * 0.9}px`,
                      '--rfh-ty': `${effect.celebration ? vec.ty * 1.35 : vec.ty * 0.9}px`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </React.Fragment>
          ))}
        </div>

        {/* Compact 44x44 Icon-Only Bag Button */}
        <div className="relative">
          <button
            type="button"
            data-testid="floating-bag-tap-btn"
            onClick={handleTapBagEffect}
            onDoubleClick={handleOpenBagClick}
            aria-label={`Shopping bag icon (${itemCount} item${itemCount === 1 ? '' : 's'}). Drag to move, tap for effects and surprise discount, double-click to open bag.`}
            title="Tap for effects & discount surprise · Double-click to open bag · Drag to move"
            className={`relative w-11 h-11 bg-[#0D0D0D] text-white border border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.34)] flex items-center justify-center hover:bg-[#1C1C1C] transition-colors cursor-pointer overflow-hidden ${
              cartPulsing ? 'animate-rfh-cart-pop ring-2 ring-[#F5D06B]' : ''
            }`}
          >
            <span
              key={tapBounceTick}
              className={`relative inline-flex items-center justify-center ${
                tapBounceTick > 0 ? 'animate-rfh-bag-tap' : ''
              }`}
            >
              <ShoppingBag className="w-[18px] h-[18px] text-white" aria-hidden="true" />
              {tapCount >= 4 && (
                <Sparkles
                  className="w-2.5 h-2.5 text-[#F5D06B] absolute -top-1.5 -right-1.5"
                  aria-hidden="true"
                />
              )}
            </span>

            {/* Subtle Gold Tap Progress Line Along Bottom Edge */}
            {tapCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10"
              >
                <span
                  className="block h-full bg-[#F5D06B] transition-all duration-200 origin-left"
                  style={{ width: `${Math.round(progressRatio * 100)}%` }}
                />
              </span>
            )}
          </button>

          {/* Compact Corner Count Badge — Opens Shopping Bag Drawer on Click When Items Are In Bag */}
          {itemCount > 0 && (
            <button
              type="button"
              data-testid="floating-bag-open-btn"
              onClick={handleOpenBagClick}
              aria-label={`Open shopping bag, ${itemCount} item${itemCount === 1 ? '' : 's'}`}
              title="Open shopping bag"
              className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 bg-white text-[#111111] border border-[#111111] font-mono text-[10px] font-bold tabular-nums leading-none flex items-center justify-center shadow-sm hover:bg-[#F5D06B] transition-colors cursor-pointer"
            >
              <span data-testid="floating-bag-count">{itemCount}</span>
            </button>
          )}
        </div>
      </div>

      {/* Surprise Discount Popup Modal (Triggered After 7 Clicks) */}
      {discountModalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="floating-bag-discount-title"
          data-testid="floating-bag-discount-modal"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px] animate-rfh-fade-in"
            onClick={() => setDiscountModalOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-[440px] max-h-[88vh] overflow-y-auto overscroll-contain bg-white border border-[#111111] shadow-2xl animate-rfh-modal-pop">
            {/* Editorial Dark Header Band */}
            <div className="px-6 py-5 bg-[#0A0A0A] text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <BelvarawLogo size="sm" tone="light" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-[0.22em] uppercase text-[#F5D06B]">
                    Belvaraw Bag Reward
                  </p>
                  <h2
                    id="floating-bag-discount-title"
                    className="font-editorial text-xl font-semibold text-white leading-tight mt-0.5"
                    style={{ fontFamily: 'var(--font-editorial)' }}
                  >
                    {discountInfo.headline}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDiscountModalOpen(false)}
                aria-label="Close discount popup"
                data-testid="floating-bag-discount-close"
                className="w-8 h-8 inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              {discountInfo.available && discountInfo.source === 'code' && discountInfo.code ? (
                <>
                  <div className="flex items-center gap-3 p-4 bg-[#FAFAFA] border border-[#E5E5E5]">
                    <div className="w-11 h-11 bg-[#111111] text-[#F5D06B] flex items-center justify-center shrink-0">
                      <Tag className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#737373]">
                        {discountInfo.label || 'Exclusive Store Code'}
                      </p>
                      <p className="text-sm font-semibold text-[#111111] mt-0.5">
                        Save {discountInfo.percentOff}% on your next order
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-[#404040] leading-relaxed">
                    {discountInfo.message}
                  </p>

                  <div className="flex items-center justify-between gap-3 p-3.5 border-2 border-dashed border-[#111111] bg-[#FAFAFA]">
                    <span
                      data-testid="floating-bag-discount-code"
                      className="font-mono text-base font-bold tracking-[0.2em] text-[#111111]"
                    >
                      {discountInfo.code}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="h-9 px-3.5 bg-[#111111] text-white text-[11px] font-medium tracking-[0.14em] uppercase hover:bg-[#2A2A2A] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#F5D06B]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (discountInfo.code && onApplyDiscountCodeToBag) {
                          onApplyDiscountCodeToBag(discountInfo.code);
                        }
                        setDiscountModalOpen(false);
                        onOpenBag();
                      }}
                      className="flex-1 h-11 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#262626] transition-colors cursor-pointer"
                    >
                      Open Bag &amp; Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountModalOpen(false)}
                      className="h-11 px-5 border border-[#D4D4D4] text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </>
              ) : discountInfo.available && discountInfo.source === 'product_sale' ? (
                <>
                  <p className="text-sm text-[#404040] leading-relaxed">
                    {discountInfo.message}
                  </p>

                  <ul className="divide-y divide-[#EFEFEF] border border-[#EAEAEA]">
                    {discountInfo.discountedProducts.map((item) => (
                      <li
                        key={item.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#111111] truncate">{item.name}</p>
                          <p className="text-[11px] text-[#737373] mt-0.5 tabular-nums">
                            {formatStorePrice(item.price)}
                            {item.originalPrice ? (
                              <span className="line-through ml-1.5 text-[#A3A3A3]">
                                {formatStorePrice(item.originalPrice)}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <span className="px-2 py-1 bg-[#111111] text-white font-mono text-[11px] font-semibold shrink-0">
                          -{item.discountPercent}%
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountModalOpen(false);
                        if (onNavigateCatalog) onNavigateCatalog();
                      }}
                      className="flex-1 h-11 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#262626] transition-colors cursor-pointer"
                    >
                      Shop Discounted Pieces
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountModalOpen(false)}
                      className="h-11 px-5 border border-[#D4D4D4] text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-5 bg-[#FAFAFA] border border-[#EAEAEA] text-center space-y-2.5">
                    <Sparkles className="w-6 h-6 text-[#111111] mx-auto" aria-hidden="true" />
                    <p
                      data-testid="floating-bag-no-discount-message"
                      className="text-sm font-medium text-[#111111] leading-relaxed"
                    >
                      Try again later — no discount code is currently set up.
                    </p>
                    <p className="text-xs text-[#737373] leading-relaxed">
                      Check back during our next Belvaraw drop or seasonal release for exclusive promo codes.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDiscountModalOpen(false)}
                      className="flex-1 h-11 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#262626] transition-colors cursor-pointer"
                    >
                      Continue Shopping
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountModalOpen(false);
                        onOpenBag();
                      }}
                      className="h-11 px-5 border border-[#111111] text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
                    >
                      View Bag ({itemCount})
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
