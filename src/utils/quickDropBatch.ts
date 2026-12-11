import type {
  CurrencyRates,
  Product,
  ProductCategory,
  SizeKey,
  StoreCategoryItem,
  StoreCurrency,
} from '../types';
import { ALL_SIZES, calculateProductTotalStock, convertToBaseUsd } from './inventoryLogic';
import {
  generateUniqueSku,
  parseQuickDropProductText,
  type ParsedQuickDropProduct,
} from './quickDropParser';
import { sanitizeOptionalProductUrl } from './reviewsLogic';

export interface QuickDropDraftOverrides {
  name?: string;
  priceAmount?: string;
  currency?: StoreCurrency;
  category?: ProductCategory;
  collection?: string;
  sku?: string;
  colorName?: string;
  colorHex?: string;
  description?: string;
  externalProductUrl?: string;
  featured?: boolean;
  lowStockThreshold?: string;
  sizeStock?: Record<SizeKey, number>;
}

export interface QuickDropDraft {
  id: string;
  sequenceNumber: number;
  rawText: string;
  overrides: QuickDropDraftOverrides;
  images: string[];
  createdAt: string;
}

export interface EvaluateQuickDropOptions {
  existingProducts: Pick<Product, 'sku' | 'id' | 'name'>[];
  reservedSkus?: string[];
  defaultCurrency: StoreCurrency;
  exchangeRates: CurrencyRates;
  managedCategories?: StoreCategoryItem[];
}

export interface EvaluatedQuickDropDraft {
  draft: QuickDropDraft;
  parsed: ParsedQuickDropProduct;
  name: string;
  category: ProductCategory;
  collection: string;
  sku: string;
  description: string;
  effectiveCurrency: StoreCurrency;
  priceDisplay: string;
  priceDisplayNum: number;
  basePriceUsd: number;
  estimatedCostUsd: number;
  colorName: string;
  colorHex: string;
  accentHex: string;
  sizeStock: Record<SizeKey, number>;
  totalUnits: number;
  featured: boolean;
  lowStockThreshold: number;
  externalProductUrl: string;
  sanitizedLink: string | undefined;
  isLinkValid: boolean;
  missingRequirements: string[];
  isFilled: boolean;
  isCompletelyBlank: boolean;
  previewProduct: Product;
}

export function createEmptyQuickDropDraft(
  sequenceNumber: number,
  id?: string
): QuickDropDraft {
  const safeSeq = Math.max(1, Math.floor(sequenceNumber));
  return {
    id:
      id ||
      `qd-draft-${safeSeq}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    sequenceNumber: safeSeq,
    rawText: '',
    overrides: {},
    images: [],
    createdAt: new Date().toISOString(),
  };
}

export function isDraftCompletelyBlank(draft: QuickDropDraft): boolean {
  const hasRawText = draft.rawText.trim().length > 0;
  const hasImages = draft.images.length > 0;
  const ov = draft.overrides;
  const hasOverrides = Boolean(
    (ov.name && ov.name.trim()) ||
      (ov.priceAmount && ov.priceAmount.trim()) ||
      (ov.sku && ov.sku.trim()) ||
      (ov.description && ov.description.trim()) ||
      (ov.externalProductUrl && ov.externalProductUrl.trim()) ||
      (ov.collection && ov.collection.trim()) ||
      ov.category !== undefined
  );
  return !hasRawText && !hasImages && !hasOverrides;
}

export function evaluateQuickDropDraft(
  draft: QuickDropDraft,
  options: EvaluateQuickDropOptions
): EvaluatedQuickDropDraft {
  const reservedPool: Pick<Product, 'sku' | 'id' | 'name'>[] = [
    ...options.existingProducts,
    ...(options.reservedSkus || []).map((sku, idx) => ({
      sku,
      id: `reserved-${idx}`,
      name: `Reserved ${sku}`,
    })),
  ];

  const parsed = parseQuickDropProductText(draft.rawText, {
    defaultCurrency: options.defaultCurrency,
    exchangeRates: options.exchangeRates,
    existingProducts: reservedPool,
    managedCategories: options.managedCategories,
  });

  const ov = draft.overrides;
  const name = (ov.name ?? parsed.name).trim();
  const effectiveCurrency = ov.currency ?? parsed.detectedCurrency;
  const priceDisplay =
    ov.priceAmount !== undefined
      ? ov.priceAmount
      : parsed.priceAmount !== null
      ? String(parsed.priceAmount)
      : '';
  const priceDisplayNum = Number(priceDisplay.replace(/,/g, '').trim());
  const hasValidPrice = Number.isFinite(priceDisplayNum) && priceDisplayNum > 0;

  const basePriceUsd = hasValidPrice
    ? Math.max(
        1,
        Number(
          convertToBaseUsd(
            priceDisplayNum,
            effectiveCurrency,
            options.exchangeRates
          ).toFixed(2)
        )
      )
    : 0;

  const estimatedCostUsd = Math.max(1, Math.round((basePriceUsd || 55) * 0.45));

  const category = (ov.category ?? parsed.category) as ProductCategory;
  const collection =
    (ov.collection ?? parsed.collection).trim().toUpperCase() || 'NEW SEASON';

  const autoSku =
    parsed.detectedFields.hasExplicitSku && parsed.sku
      ? parsed.sku
      : generateUniqueSku(category, collection, reservedPool);
  const sku = (ov.sku ?? autoSku).trim().toUpperCase();

  const colorName = (ov.colorName ?? parsed.colorName).trim() || 'Obsidian Black';
  const colorHex = ov.colorHex ?? parsed.colorHex;
  const accentHex = parsed.accentHex;
  const description = (ov.description ?? parsed.description).trim();
  const externalProductUrl = ov.externalProductUrl ?? parsed.externalProductUrl;
  const linkCheck = sanitizeOptionalProductUrl(externalProductUrl);
  const sanitizedLink = linkCheck.ok ? linkCheck.url : undefined;
  const isLinkValid = linkCheck.ok;

  const featured = ov.featured ?? true;
  const lowStockThreshold = Math.max(
    1,
    Number(ov.lowStockThreshold ?? parsed.lowStockThreshold) || 8
  );
  const sizeStock = ov.sizeStock ?? parsed.sizeStock;
  const totalUnits = calculateProductTotalStock(sizeStock);

  const missingRequirements: string[] = [];
  if (name.length < 2) missingRequirements.push('Product Name');
  if (!hasValidPrice) missingRequirements.push('Retail Price');
  if (sku.length < 2) missingRequirements.push('SKU');
  if (!isLinkValid) missingRequirements.push('Valid Product Link (https://...)');

  const isFilled = missingRequirements.length === 0;
  const isCompletelyBlank = isDraftCompletelyBlank(draft);

  const previewProduct: Product = {
    id: `preview-${draft.id}`,
    sku: sku || 'BLV-NEW-001',
    name: name || 'Untitled Product Preview',
    category,
    collection,
    price: basePriceUsd || 65,
    costPrice: estimatedCostUsd,
    description:
      description ||
      'Drop your product details on the left and watch the live storefront listing build itself automatically.',
    artworkType: draft.images.length > 0 ? 'photo' : 'checkered_tee',
    images: draft.images,
    colors: [{ name: colorName, hex: colorHex, accentHex }],
    sizes: ALL_SIZES,
    sizeStock,
    lowStockThreshold,
    featured,
    unitsSold: 0,
    likesCount: 0,
    externalProductUrl: sanitizedLink,
    updatedAt: draft.createdAt,
  };

  return {
    draft,
    parsed,
    name,
    category,
    collection,
    sku,
    description,
    effectiveCurrency,
    priceDisplay,
    priceDisplayNum: hasValidPrice ? priceDisplayNum : 0,
    basePriceUsd,
    estimatedCostUsd,
    colorName,
    colorHex,
    accentHex,
    sizeStock,
    totalUnits,
    featured,
    lowStockThreshold,
    externalProductUrl,
    sanitizedLink,
    isLinkValid,
    missingRequirements,
    isFilled,
    isCompletelyBlank,
    previewProduct,
  };
}

/**
 * Evaluates all drafts sequentially, reserving earlier drafts' SKUs so every product
 * in the batch automatically receives a unique SKU with zero collisions.
 */
export function evaluateAllQuickDropDrafts(
  drafts: QuickDropDraft[],
  options: Omit<EvaluateQuickDropOptions, 'reservedSkus'>
): EvaluatedQuickDropDraft[] {
  const reservedSkus: string[] = [];
  const evaluated: EvaluatedQuickDropDraft[] = [];

  for (const draft of drafts) {
    const item = evaluateQuickDropDraft(draft, {
      ...options,
      reservedSkus,
    });
    if (item.sku) {
      reservedSkus.push(item.sku);
    }
    evaluated.push(item);
  }

  return evaluated;
}

export function canOpenNextQuickDrop(
  activeEval: EvaluatedQuickDropDraft | null | undefined
): boolean {
  return Boolean(activeEval && activeEval.isFilled);
}

export function getNextQuickDropBlockReason(
  activeEval: EvaluatedQuickDropDraft | null | undefined
): string {
  if (!activeEval) {
    return 'Fill in the current product before clicking + to add another.';
  }
  if (activeEval.isFilled) {
    return '';
  }
  return `Complete ${activeEval.missingRequirements.join(' & ')} on Product #${activeEval.draft.sequenceNumber} first before clicking + to open the next product.`;
}

export interface AddNextQuickDropResult {
  ok: boolean;
  reason?: string;
  drafts: QuickDropDraft[];
  activeDraftId: string;
  collapsedDraftId?: string;
}

/**
 * Collapses the completed active product into the queue list and opens a brand-new
 * blank product form. Never opens the next form if the current one isn't filled yet.
 */
export function openNextQuickDropProduct(
  drafts: QuickDropDraft[],
  activeDraftId: string,
  options: Omit<EvaluateQuickDropOptions, 'reservedSkus'>
): AddNextQuickDropResult {
  const evaluated = evaluateAllQuickDropDrafts(drafts, options);
  const activeEval = evaluated.find((item) => item.draft.id === activeDraftId);

  if (!canOpenNextQuickDrop(activeEval)) {
    return {
      ok: false,
      reason: getNextQuickDropBlockReason(activeEval),
      drafts,
      activeDraftId,
    };
  }

  const maxSeq = drafts.reduce((max, item) => Math.max(max, item.sequenceNumber), 0);
  const nextDraft = createEmptyQuickDropDraft(maxSeq + 1);

  return {
    ok: true,
    drafts: [...drafts, nextDraft],
    activeDraftId: nextDraft.id,
    collapsedDraftId: activeDraftId,
  };
}

export interface BatchReviewSummary {
  readyDrafts: EvaluatedQuickDropDraft[];
  incompleteDrafts: EvaluatedQuickDropDraft[];
  blankDraftIds: string[];
  allEvaluated: EvaluatedQuickDropDraft[];
}

export function buildQuickDropReviewSummary(
  drafts: QuickDropDraft[],
  options: Omit<EvaluateQuickDropOptions, 'reservedSkus'>
): BatchReviewSummary {
  const allEvaluated = evaluateAllQuickDropDrafts(drafts, options);
  const readyDrafts: EvaluatedQuickDropDraft[] = [];
  const incompleteDrafts: EvaluatedQuickDropDraft[] = [];
  const blankDraftIds: string[] = [];

  for (const item of allEvaluated) {
    if (item.isFilled) {
      readyDrafts.push(item);
    } else if (item.isCompletelyBlank) {
      blankDraftIds.push(item.draft.id);
    } else {
      incompleteDrafts.push(item);
    }
  }

  return {
    readyDrafts,
    incompleteDrafts,
    blankDraftIds,
    allEvaluated,
  };
}

export function buildCreateProductPayloadFromDraft(item: EvaluatedQuickDropDraft) {
  return {
    name: item.name,
    sku: item.sku,
    category: item.category,
    collection: item.collection,
    price: item.basePriceUsd,
    costPrice: item.estimatedCostUsd,
    description:
      item.description ||
      `${item.name} from Belvaraw Raw Fashion Hub. Crafted with durable finishing for everyday wear.`,
    colorName: item.colorName,
    colorHex: item.colorHex,
    accentHex: item.accentHex,
    lowStockThreshold: item.lowStockThreshold,
    initialSizeStock: item.sizeStock,
    images: item.draft.images,
    featured: item.featured,
    externalProductUrl: item.sanitizedLink,
  };
}
