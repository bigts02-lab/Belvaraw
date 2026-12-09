import { BROKEN_SEED_IMAGE_PATHS, LEGACY_FAKE_SEED_PRODUCT_IDS } from '../data/catalog';
import type { Product, ProductColorVariant, SizeKey } from '../types';

const VALID_SIZE_KEYS: SizeKey[] = ['S', 'M', 'L', 'XL', '2XL', '3XL'];

const LEGACY_JARGON_NAME_PATTERNS = [
  /^RFH\s+/i,
  /MONOLITH/i,
  /ARCHITECTURAL/i,
  /CROC STRUCTURED/i,
  /STUDIO RUNNER/i,
  /DISCIPLES/i,
  /SCULPTED/i,
  /EMBOSSED CALFSKIN/i,
  /THERMAL HEAT/i,
  /DOUBLE-BREASTED TAILORED BLAZER/i,
];

function isOwnerUploadedPhoto(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (BROKEN_SEED_IMAGE_PATHS.has(trimmed)) return false;
  if (trimmed.startsWith('/src/assets/images/')) return false;
  return trimmed.startsWith('data:image/') || /^https?:\/\//i.test(trimmed);
}

/**
 * Sanitizes any product record loaded from localStorage or Firestore so missing/corrupted
 * fields (such as empty colors, null sizeStock, non-finite price, or Firestore Timestamp metadata)
 * can never trigger runtime TypeErrors or Firestore schema rejections.
 */
export function normalizeProductRecord(raw: unknown): Product | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const id = typeof src.id === 'string' ? src.id.trim() : '';
  const name = typeof src.name === 'string' ? src.name.trim() : '';
  if (!id || !name) return null;

  const rawPrice = Number(src.price);
  const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0;
  const rawCost = Number(src.costPrice);
  const costPrice = Number.isFinite(rawCost) && rawCost >= 0 ? rawCost : Math.round(price * 0.4 * 100) / 100;

  const rawColors = Array.isArray(src.colors) ? src.colors : [];
  const colors: ProductColorVariant[] = rawColors
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : 'Default',
      hex: typeof c.hex === 'string' && c.hex.trim() ? c.hex.trim() : '#1A1A1A',
      ...(typeof c.accentHex === 'string' && c.accentHex.trim()
        ? { accentHex: c.accentHex.trim() }
        : {}),
    }));
  if (colors.length === 0) {
    colors.push({ name: 'Default', hex: '#1A1A1A' });
  }

  const rawSizes = Array.isArray(src.sizes)
    ? src.sizes.filter((s): s is SizeKey => VALID_SIZE_KEYS.includes(s as SizeKey))
    : [];
  const sizes: SizeKey[] = rawSizes.length > 0 ? rawSizes : ['S', 'M', 'L', 'XL', '2XL'];

  const rawStock =
    src.sizeStock && typeof src.sizeStock === 'object' && !Array.isArray(src.sizeStock)
      ? (src.sizeStock as Record<string, unknown>)
      : {};
  const sizeStock: Record<SizeKey, number> = {
    S: 0,
    M: 0,
    L: 0,
    XL: 0,
    '2XL': 0,
    '3XL': 0,
  };
  for (const sz of VALID_SIZE_KEYS) {
    const val = Number(rawStock[sz]);
    sizeStock[sz] = Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  }

  const images = Array.isArray(src.images)
    ? src.images.filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
    : [];

  const rawThreshold = Number(src.lowStockThreshold);
  const lowStockThreshold =
    Number.isFinite(rawThreshold) && rawThreshold >= 0 ? Math.floor(rawThreshold) : 5;
  const rawUnitsSold = Number(src.unitsSold);
  const unitsSold = Number.isFinite(rawUnitsSold) && rawUnitsSold >= 0 ? Math.floor(rawUnitsSold) : 0;

  const normalized: Product = {
    id,
    sku: typeof src.sku === 'string' && src.sku.trim() ? src.sku.trim() : `BLV-${id.slice(0, 8).toUpperCase()}`,
    name,
    category:
      typeof src.category === 'string' && src.category.trim()
        ? (src.category.trim() as Product['category'])
        : 'Outerwear',
    collection:
      typeof src.collection === 'string' && src.collection.trim() ? src.collection.trim() : 'Belvaraw',
    price,
    costPrice,
    description: typeof src.description === 'string' ? src.description : '',
    artworkType:
      typeof src.artworkType === 'string' && src.artworkType.trim()
        ? (src.artworkType.trim() as Product['artworkType'])
        : 'photo',
    images,
    colors,
    sizes,
    sizeStock,
    lowStockThreshold,
    featured: Boolean(src.featured),
    unitsSold,
    updatedAt:
      typeof src.updatedAt === 'string' && src.updatedAt.trim()
        ? src.updatedAt.trim()
        : new Date().toISOString(),
  };

  if (typeof src.originalPrice === 'number' && Number.isFinite(src.originalPrice) && src.originalPrice >= 0) {
    normalized.originalPrice = src.originalPrice;
  }
  if (typeof src.discountPercent === 'number' && Number.isFinite(src.discountPercent) && src.discountPercent >= 0) {
    normalized.discountPercent = src.discountPercent;
  }
  if (typeof src.likesCount === 'number' && Number.isFinite(src.likesCount) && src.likesCount >= 0) {
    normalized.likesCount = Math.floor(src.likesCount);
  }
  if (typeof src.externalProductUrl === 'string' && src.externalProductUrl.trim()) {
    normalized.externalProductUrl = src.externalProductUrl.trim();
  }

  return normalized;
}

export function hasBrokenSeedImages(product: Product): boolean {
  if (!Array.isArray(product.images) || product.images.length === 0) return true;
  return product.images.some(
    (img) => !img || !img.trim() || BROKEN_SEED_IMAGE_PATHS.has(img.trim())
  );
}

export function isLegacyFakeSeedProduct(product: Product): boolean {
  if (!LEGACY_FAKE_SEED_PRODUCT_IDS.has(product.id)) {
    return false;
  }
  const hasCustomOwnerPhotos =
    Array.isArray(product.images) && product.images.some((img) => isOwnerUploadedPhoto(img));
  return !hasCustomOwnerPhotos;
}

export function hasLegacyFakeSeedProducts(products: Product[]): boolean {
  return products.some((p) => isLegacyFakeSeedProduct(p));
}

function hasLegacySeedNaming(text: string): boolean {
  return LEGACY_JARGON_NAME_PATTERNS.some((pattern) => pattern.test(text || ''));
}

/**
 * Reconciles cached localStorage or Firestore products against the real studio-photographed catalog:
 * - Normalizes every stored product so missing/corrupted fields never crash rendering.
 * - Removes all legacy SVG-only placeholder items and retired architectural/jargon seed items
 *   (unless an admin explicitly uploaded custom photos to them).
 * - Repairs any broken or missing local seed image paths on retained items while preserving live stock, prices, and likes.
 * - Refreshes legacy jargon copy on retained seed items.
 * - Adds newly introduced real photographed catalog items when the admin has not intentionally cleared the store.
 * - Always preserves custom products added by the store owner.
 */
export function reconcileRealCatalogProducts(
  stored: Product[],
  initialCatalog: Product[],
  options?: { catalogClearedByAdmin?: boolean }
): Product[] {
  const catalogClearedByAdmin = Boolean(options?.catalogClearedByAdmin);
  const initialById = new Map(initialCatalog.map((item) => [item.id, item]));

  const cleanedStored = (Array.isArray(stored) ? stored : [])
    .map((item) => normalizeProductRecord(item))
    .filter((item): item is Product => item !== null && !isLegacyFakeSeedProduct(item))
    .map((item) => {
      const freshSeed = initialById.get(item.id);
      if (!freshSeed) return item;
      const shouldRefreshCopy =
        hasLegacySeedNaming(item.name) || hasLegacySeedNaming(item.description);
      const needsImageRepair = hasBrokenSeedImages(item) || item.artworkType !== 'photo';
      if (!shouldRefreshCopy && !needsImageRepair) {
        return item;
      }
      return {
        ...item,
        name: shouldRefreshCopy ? freshSeed.name : item.name,
        description: shouldRefreshCopy ? freshSeed.description : item.description,
        collection: shouldRefreshCopy ? freshSeed.collection : item.collection,
        sku: shouldRefreshCopy ? freshSeed.sku : item.sku,
        artworkType: 'photo' as const,
        images: needsImageRepair ? freshSeed.images : item.images,
      };
    });

  if (catalogClearedByAdmin) {
    return cleanedStored;
  }

  if (cleanedStored.length === 0) {
    return initialCatalog;
  }

  const existingIds = new Set(cleanedStored.map((item) => item.id));
  const missingRealSeedProducts = initialCatalog.filter((item) => !existingIds.has(item.id));

  if (missingRealSeedProducts.length === 0) {
    return cleanedStored;
  }

  // Keep custom admin products first and preserve clean initial catalog ordering seamlessly
  const customAdminProducts = cleanedStored.filter((item) => !initialById.has(item.id));
  const retainedSeedById = new Map(
    cleanedStored.filter((item) => initialById.has(item.id)).map((item) => [item.id, item])
  );
  const orderedSeedProducts = initialCatalog.map((seed) => retainedSeedById.get(seed.id) ?? seed);

  return [...customAdminProducts, ...orderedSeedProducts];
}

/**
 * Checks whether a Firestore `products` snapshot differs from its reconciled real catalog
 * (due to legacy fake/architectural docs, broken seed image paths, or missing new catalog items).
 */
export function needsCatalogCloudSync(rawCloudDocs: Product[], reconciled: Product[]): boolean {
  if (rawCloudDocs.length !== reconciled.length) return true;
  const rawById = new Map(rawCloudDocs.map((p) => [p.id, p]));
  for (const item of reconciled) {
    const prev = rawById.get(item.id);
    if (!prev) return true;
    if (prev.name !== item.name || prev.description !== item.description) return true;
    if (prev.artworkType !== item.artworkType) return true;
    const prevImgs = Array.isArray(prev.images) ? prev.images.join('|') : '';
    const nextImgs = Array.isArray(item.images) ? item.images.join('|') : '';
    if (prevImgs !== nextImgs) return true;
  }
  return false;
}
