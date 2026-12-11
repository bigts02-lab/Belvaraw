import type { Product, StoreDiscountConfig, StoreSettings } from '../types';

export interface FloatingPoint {
  x: number;
  y: number;
}

export interface FloatingSize {
  width: number;
  height: number;
}

export interface FloatingBagTapResult {
  nextCount: number;
  triggeredSurprise: boolean;
  remainingClicks: number;
  progress: number;
}

export interface ResolvedStoreDiscount {
  available: boolean;
  source: 'code' | 'product_sale' | 'none';
  code?: string;
  percentOff?: number;
  label?: string;
  headline: string;
  message: string;
  discountedProducts: Array<{
    id: string;
    name: string;
    discountPercent: number;
    price: number;
    originalPrice?: number;
  }>;
}

export const FLOATING_BAG_STORAGE_KEY = 'rfh_floating_bag_pos_v1';
export const FLOATING_BAG_SURPRISE_CLICKS = 7; // Within requested 6-8 clicks
export const FLOATING_BAG_DRAG_THRESHOLD_PX = 6;
export const FLOATING_BAG_EDGE_MARGIN = 16;

export const DEFAULT_STORE_DISCOUNT_CONFIG: StoreDiscountConfig = {
  enabled: false,
  code: '',
  percentOff: 15,
  label: 'VIP Surprise Reward',
};

export function clampFloatingPosition(
  pos: FloatingPoint,
  viewport: FloatingSize,
  widget: FloatingSize,
  margin: number = FLOATING_BAG_EDGE_MARGIN
): FloatingPoint {
  const safeMargin = Math.max(0, Math.round(margin));
  const maxX = Math.max(safeMargin, Math.round(viewport.width - widget.width - safeMargin));
  const maxY = Math.max(safeMargin, Math.round(viewport.height - widget.height - safeMargin));

  return {
    x: Math.round(Math.min(Math.max(pos.x, safeMargin), maxX)),
    y: Math.round(Math.min(Math.max(pos.y, safeMargin), maxY)),
  };
}

export function getDefaultFloatingPosition(
  viewport: FloatingSize,
  widget: FloatingSize,
  margin: number = 22
): FloatingPoint {
  return clampFloatingPosition(
    {
      x: viewport.width - widget.width - margin,
      y: viewport.height - widget.height - margin,
    },
    viewport,
    widget,
    FLOATING_BAG_EDGE_MARGIN
  );
}

export function isDragGesture(
  start: FloatingPoint,
  current: FloatingPoint,
  thresholdPx: number = FLOATING_BAG_DRAG_THRESHOLD_PX
): boolean {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  return Math.hypot(dx, dy) >= thresholdPx;
}

export function advanceFloatingBagTap(
  currentCount: number,
  threshold: number = FLOATING_BAG_SURPRISE_CLICKS
): FloatingBagTapResult {
  const safeThreshold = Math.max(1, Math.round(threshold));
  const safeCurrent = Math.max(0, Math.floor(currentCount));
  const nextRaw = safeCurrent + 1;

  if (nextRaw >= safeThreshold) {
    return {
      nextCount: 0,
      triggeredSurprise: true,
      remainingClicks: 0,
      progress: 1,
    };
  }

  return {
    nextCount: nextRaw,
    triggeredSurprise: false,
    remainingClicks: safeThreshold - nextRaw,
    progress: nextRaw / safeThreshold,
  };
}

export function normalizeStoreDiscountConfig(
  raw?: Partial<StoreDiscountConfig> | null
): StoreDiscountConfig {
  const cleanedCode = (raw?.code ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  const rawPercent = Number(raw?.percentOff);
  const percentOff = Number.isFinite(rawPercent)
    ? Math.max(1, Math.min(90, Math.round(rawPercent)))
    : DEFAULT_STORE_DISCOUNT_CONFIG.percentOff;
  const label = (raw?.label ?? '').trim().slice(0, 60) || DEFAULT_STORE_DISCOUNT_CONFIG.label;

  return {
    enabled: Boolean(raw?.enabled && cleanedCode.length >= 3),
    code: cleanedCode,
    percentOff,
    label,
    updatedAt: raw?.updatedAt,
  };
}

export function resolveAvailableStoreDiscount(
  storeSettings: Pick<StoreSettings, 'contact'>,
  products: Product[] = []
): ResolvedStoreDiscount {
  const config = normalizeStoreDiscountConfig(storeSettings?.contact?.storeDiscount);

  const discountedProducts = (Array.isArray(products) ? products : [])
    .filter((p) => typeof p?.discountPercent === 'number' && p.discountPercent > 0)
    .sort((a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0))
    .slice(0, 4)
    .map((p) => ({
      id: p.id,
      name: p.name,
      discountPercent: Math.round(p.discountPercent ?? 0),
      price: p.price,
      originalPrice: p.originalPrice,
    }));

  if (config.enabled && config.code && config.percentOff > 0) {
    return {
      available: true,
      source: 'code',
      code: config.code,
      percentOff: config.percentOff,
      label: config.label,
      headline: `${config.percentOff}% Off Exclusive Discount Unlocked`,
      message: `Apply code ${config.code} in your bag to save ${config.percentOff}% on your order today.`,
      discountedProducts,
    };
  }

  if (discountedProducts.length > 0) {
    const topPercent = discountedProducts[0].discountPercent;
    return {
      available: true,
      source: 'product_sale',
      percentOff: topPercent,
      label: 'Live Store Markdown',
      headline: `Up to ${topPercent}% Off Selected Pieces`,
      message: `${discountedProducts.length} featured ${
        discountedProducts.length === 1 ? 'piece is' : 'pieces are'
      } currently marked down in the store.`,
      discountedProducts,
    };
  }

  return {
    available: false,
    source: 'none',
    headline: 'No Discount Code Available',
    message: 'Try again later — no discount code is currently set up for this store.',
    discountedProducts: [],
  };
}

export function applyStoreDiscountCode(
  enteredCode: string,
  subtotal: number,
  rawConfig?: Partial<StoreDiscountConfig> | null
): {
  valid: boolean;
  discountAmount: number;
  percentOff: number;
  code: string;
  error?: string;
} {
  const normalizedInput = enteredCode.trim().toUpperCase();
  const config = normalizeStoreDiscountConfig(rawConfig);

  if (!normalizedInput) {
    return {
      valid: false,
      discountAmount: 0,
      percentOff: 0,
      code: '',
      error: 'Enter a discount code first.',
    };
  }

  if (!config.enabled || !config.code) {
    return {
      valid: false,
      discountAmount: 0,
      percentOff: 0,
      code: '',
      error: 'No active discount code is currently available. Try again later.',
    };
  }

  if (normalizedInput !== config.code) {
    return {
      valid: false,
      discountAmount: 0,
      percentOff: 0,
      code: '',
      error: `Code "${normalizedInput}" is not recognized or has expired.`,
    };
  }

  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const discountAmount = Math.round(safeSubtotal * (config.percentOff / 100) * 100) / 100;

  return {
    valid: true,
    discountAmount,
    percentOff: config.percentOff,
    code: config.code,
  };
}
