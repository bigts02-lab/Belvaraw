import type {
  CurrencyRates,
  Product,
  ProductCategory,
  SizeKey,
  StoreCategoryItem,
  StoreCurrency,
} from '../types';
import { ALL_SIZES, convertToBaseUsd } from './inventoryLogic';
import { sanitizeOptionalProductUrl } from './reviewsLogic';

export const QUICK_DROP_MAX_IMAGES = 10;
export const QUICK_DROP_MAX_FIRESTORE_IMAGE_BYTES = 760_000;

export const QUICK_DROP_SAMPLE_TEXT = `Product name: NOCTURNE SUEDE FLIGHT JACKET

Price: ₦285,000

Categories: MEN Jackets

Description: Heavyweight charcoal wool-blend flight jacket with tonal black suede shoulder panels, embroidered BELVARAW crest on the left chest and brushed silver double zip. Styled with relaxed washed denim and leather derbies.`;

export interface ParsedQuickDropProduct {
  name: string;
  priceAmount: number | null;
  detectedCurrency: StoreCurrency;
  basePriceUsd: number;
  estimatedCostUsd: number;
  category: ProductCategory;
  collection: string;
  description: string;
  sku: string;
  colorName: string;
  colorHex: string;
  accentHex: string;
  sizeStock: Record<SizeKey, number>;
  lowStockThreshold: number;
  externalProductUrl: string;
  detectedFields: {
    hasName: boolean;
    hasPrice: boolean;
    hasCategory: boolean;
    hasDescription: boolean;
    hasExplicitSku: boolean;
    hasExplicitSizes: boolean;
    hasExplicitColors: boolean;
  };
  warnings: string[];
  isReadyToPublish: boolean;
}

export interface ParseQuickDropOptions {
  defaultCurrency: StoreCurrency;
  exchangeRates: CurrencyRates;
  existingProducts: Pick<Product, 'sku' | 'id' | 'name'>[];
  managedCategories?: StoreCategoryItem[];
}

interface ColorEntry {
  keywords: RegExp;
  label: string;
  hex: string;
}

const COLOR_DICTIONARY: ColorEntry[] = [
  { keywords: /\b(cream|ecru|off[- ]?white|ivory|bone|oat|vanilla)\b/i, label: 'Cream', hex: '#F3EFE6' },
  { keywords: /\b(brown|suede|chocolate|espresso|mocha|walnut|chestnut)\b/i, label: 'Brown', hex: '#5C3A21' },
  { keywords: /\b(tan|camel|sand|beige|khaki|taupe|stone)\b/i, label: 'Sand', hex: '#C6AE8F' },
  { keywords: /\b(obsidian|jet black|matte black|onyx|black)\b/i, label: 'Obsidian', hex: '#141414' },
  { keywords: /\b(white|chalk|snow|alabaster)\b/i, label: 'Pure White', hex: '#F5F5F4' },
  { keywords: /\b(charcoal|slate|graphite|ash|grey|gray|heather)\b/i, label: 'Charcoal', hex: '#4B5563' },
  { keywords: /\b(navy|midnight blue|indigo)\b/i, label: 'Navy', hex: '#1E293B' },
  { keywords: /\b(denim|cobalt|sky blue|light blue|blue)\b/i, label: 'Blue', hex: '#2563EB' },
  { keywords: /\b(olive|moss|army green|sage|khaki green)\b/i, label: 'Olive', hex: '#4A5D3F' },
  { keywords: /\b(forest|emerald|emerald green|green)\b/i, label: 'Forest Green', hex: '#166534' },
  { keywords: /\b(burgundy|maroon|wine|oxblood)\b/i, label: 'Burgundy', hex: '#6B1D2A' },
  { keywords: /\b(crimson|scarlet|red)\b/i, label: 'Crimson', hex: '#B91C1C' },
  { keywords: /\b(orange|rust|terracotta|amber|ochre)\b/i, label: 'Rust', hex: '#C2591A' },
  { keywords: /\b(gold|yellow|mustard)\b/i, label: 'Gold', hex: '#CA8A04' },
  { keywords: /\b(purple|plum|violet|lavender)\b/i, label: 'Plum', hex: '#5B21B6' },
  { keywords: /\b(pink|blush|rose)\b/i, label: 'Rose', hex: '#BE185D' },
  { keywords: /\b(silver|metallic|chrome)\b/i, label: 'Silver', hex: '#94A3B8' },
];

type SectionKey =
  | 'name'
  | 'price'
  | 'category'
  | 'collection'
  | 'description'
  | 'sku'
  | 'sizes'
  | 'stock'
  | 'colors'
  | 'link';

const FIELD_HEADER_PATTERNS: Array<{ key: SectionKey; regex: RegExp }> = [
  { key: 'name', regex: /^(?:product\s*name|item\s*name|name|title|product)\s*[:\-–—]\s*(.*)$/i },
  { key: 'price', regex: /^(?:retail\s*price|selling\s*price|price|amount|cost)\s*[:\-–—]\s*(.*)$/i },
  { key: 'category', regex: /^(?:categories|category|department|type)\s*[:\-–—]\s*(.*)$/i },
  { key: 'collection', regex: /^(?:collection|drop|line|season)\s*[:\-–—]\s*(.*)$/i },
  { key: 'description', regex: /^(?:product\s*description|description|details|about|notes|story)\s*[:\-–—]\s*(.*)$/i },
  { key: 'sku', regex: /^(?:sku|code|style\s*code|item\s*code)\s*[:\-–—]\s*(.*)$/i },
  { key: 'sizes', regex: /^(?:sizes|size\s*range|size)\s*[:\-–—]\s*(.*)$/i },
  { key: 'stock', regex: /^(?:stock|inventory|quantity|qty|units)\s*[:\-–—]\s*(.*)$/i },
  { key: 'colors', regex: /^(?:colors|color|colours|colour|colorway|shade)\s*[:\-–—]\s*(.*)$/i },
  { key: 'link', regex: /^(?:product\s*link|external\s*link|link|url)\s*[:\-–—]\s*(.*)$/i },
];

function cleanLine(value: string): string {
  return value.replace(/\r/g, '').trim();
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function parseCurrencyAndAmount(
  rawPriceText: string,
  defaultCurrency: StoreCurrency
): { amount: number | null; currency: StoreCurrency } {
  const cleaned = rawPriceText.trim();
  if (!cleaned) {
    return { amount: null, currency: defaultCurrency };
  }

  let currency: StoreCurrency = defaultCurrency;
  if (/₦|\bNGN\b|\bNAIRA\b/i.test(cleaned)) {
    currency = 'NGN';
  } else if (/£|\bGBP\b|\bPOUNDS?\b/i.test(cleaned)) {
    currency = 'GBP';
  } else if (/\$|\bUSD\b|\bDOLLARS?\b/i.test(cleaned)) {
    currency = 'USD';
  }

  // Extract first numeric token (supports comma separators and decimals, e.g. 254,000 or 185.50)
  const numMatch = cleaned.match(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/);
  if (!numMatch) {
    return { amount: null, currency };
  }

  const numericStr = `${numMatch[1].replace(/,/g, '')}${numMatch[2] ? `.${numMatch[2]}` : ''}`;
  const amount = Number(numericStr);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { amount: null, currency };
  }

  return { amount, currency };
}

export function inferCategoryAndCollection(
  rawCategoryInput: string,
  rawCollectionInput: string,
  fallbackText: string,
  managedCategories?: StoreCategoryItem[]
): { category: ProductCategory; collection: string; matchedFromInput: boolean } {
  const primary = rawCategoryInput.trim();
  const explicitCollection = rawCollectionInput.trim();
  const combined = `${primary} ${explicitCollection} ${fallbackText}`.trim();

  // 1. Check exact match against store's managed categories first
  if (primary && managedCategories && managedCategories.length > 0) {
    const exactManaged = managedCategories.find(
      (c) =>
        c.slug.toLowerCase() === primary.toLowerCase() ||
        c.label.toLowerCase() === primary.toLowerCase()
    );
    if (exactManaged) {
      return {
        category: exactManaged.slug.slice(0, 48),
        collection: (explicitCollection || toTitleCase(primary)).slice(0, 80),
        matchedFromInput: true,
      };
    }
  }

  const targetForClassification = primary || combined;

  // 2. Semantic mapping for natural fashion category strings
  const isWomen = /\b(women|woman|womens|women's|female|ladies|skirt|dress|blouse|crop)\b/i.test(
    targetForClassification
  );
  const isBag = /\b(bag|bags|tote|duffle|duffel|backpack|satchel|crossbody|weekender|clutch|purse)\b/i.test(
    targetForClassification
  );
  const isShoe = /\b(shoe|shoes|sneaker|sneakers|boot|boots|footwear|loafer|derby|derbies|sandal|slide|heel|runner)\b/i.test(
    targetForClassification
  );
  const isTracksuit = /\b(tracksuit|tracksuits|two[- ]?piece|co[- ]?ord|track\s*set)\b/i.test(
    targetForClassification
  );
  const isOuterwear = /\b(jacket|jackets|outerwear|coat|coats|bomber|puffer|parka|blazer|trench|shearling|sherpa|fleece\s*zip|vest|gilet|varsity|leather\s*jacket)\b/i.test(
    targetForClassification
  );
  const isBottoms = /\b(jeans|jean|pant|pants|trouser|trousers|short|shorts|bottom|bottoms|cargo|jogger|joggers|sweatpant|denim\s*pant)\b/i.test(
    targetForClassification
  );
  const isAccessories = /\b(accessor(?:y|ies)|cap|caps|hat|hats|snapback|beanie|bucket|headwear|belt|chain|sunglass|glasses|scarf|wallet|gloves)\b/i.test(
    targetForClassification
  );
  const isTops = /\b(top|tops|tee|t-shirt|shirt|hoodie|sweatshirt|crewneck|jersey|polo|knit|sweater|cardigan|pullover|tank)\b/i.test(
    targetForClassification
  );

  let category: ProductCategory = 'Tops';
  if (isBag) {
    category = 'Bags';
  } else if (isShoe) {
    category = 'Shoes';
  } else if (isWomen) {
    category = 'Women';
  } else if (isTracksuit) {
    category = 'Tracksuits';
  } else if (isOuterwear) {
    category = 'Outerwear';
  } else if (isBottoms) {
    category = 'Bottoms';
  } else if (isAccessories) {
    category = 'Accessories';
  } else if (isTops) {
    category = 'Tops';
  } else if (/\b(men|mens|men's)\b/i.test(targetForClassification)) {
    category = 'Men';
  }

  let collection = explicitCollection;
  if (!collection) {
    if (primary) {
      // Preserve clean human label like "MEN Jackets" -> "Men Jackets"
      collection = toTitleCase(primary.replace(/[>/|,]+/g, ' '));
    } else if (category === 'Outerwear') {
      collection = 'Men Jackets';
    } else if (category === 'Women') {
      collection = 'Women Studio';
    } else if (category === 'Bags') {
      collection = 'Leather Goods';
    } else if (category === 'Shoes') {
      collection = 'Footwear Studio';
    } else if (category === 'Accessories') {
      collection = 'Accessories';
    } else {
      collection = 'Signature 26';
    }
  }

  return {
    category: category.slice(0, 48),
    collection: collection.slice(0, 80),
    matchedFromInput: Boolean(primary),
  };
}

export function inferColorsFromText(
  explicitColorText: string,
  description: string,
  name: string
): { colorName: string; colorHex: string; accentHex: string; matchedExplicitly: boolean } {
  const source = explicitColorText.trim();
  if (source) {
    const matches: Array<{ index: number; entry: ColorEntry }> = [];
    for (const entry of COLOR_DICTIONARY) {
      const m = entry.keywords.exec(source);
      if (m) matches.push({ index: m.index, entry });
    }
    matches.sort((a, b) => a.index - b.index);
    if (matches.length >= 2) {
      return {
        colorName: `${matches[0].entry.label} / ${matches[1].entry.label}`.slice(0, 48),
        colorHex: matches[0].entry.hex,
        accentHex: matches[1].entry.hex,
        matchedExplicitly: true,
      };
    }
    if (matches.length === 1) {
      return {
        colorName: toTitleCase(source).slice(0, 48),
        colorHex: matches[0].entry.hex,
        accentHex: '#141414',
        matchedExplicitly: true,
      };
    }
    return {
      colorName: toTitleCase(source).slice(0, 48),
      colorHex: '#141414',
      accentHex: '#F4F4F5',
      matchedExplicitly: true,
    };
  }

  // Scan the primary garment clause (before "Styled with...") so styling accessories don't override jacket color
  const primaryClause = description.split(/\bstyled\s+with\b/i)[0] || description;
  const searchPool = `${name} ${primaryClause}`.trim();
  const found: Array<{ index: number; entry: ColorEntry }> = [];
  for (const entry of COLOR_DICTIONARY) {
    const match = entry.keywords.exec(searchPool);
    if (match) {
      found.push({ index: match.index, entry });
    }
  }
  found.sort((a, b) => a.index - b.index);

  if (found.length >= 2) {
    return {
      colorName: `${found[0].entry.label} / ${found[1].entry.label}`,
      colorHex: found[0].entry.hex,
      accentHex: found[1].entry.hex,
      matchedExplicitly: false,
    };
  }
  if (found.length === 1) {
    return {
      colorName: found[0].entry.label,
      colorHex: found[0].entry.hex,
      accentHex: found[0].entry.hex === '#141414' ? '#F4F4F5' : '#141414',
      matchedExplicitly: false,
    };
  }

  return {
    colorName: 'Obsidian',
    colorHex: '#141414',
    accentHex: '#F4F4F5',
    matchedExplicitly: false,
  };
}

function getSkuPrefixForCategory(category: ProductCategory, collection: string): string {
  const lower = `${category} ${collection}`.toLowerCase();
  if (lower.includes('jacket') || category === 'Outerwear') return 'JKT';
  if (category === 'Tracksuits') return 'TRK';
  if (category === 'Bottoms') return 'BTM';
  if (category === 'Women') return 'WMN';
  if (category === 'Bags') return 'BAG';
  if (category === 'Shoes') return 'SHO';
  if (category === 'Accessories') return 'ACC';
  if (category === 'Men') return 'MEN';
  return 'TOP';
}

export function generateUniqueSku(
  category: ProductCategory,
  collection: string,
  existingProducts: Pick<Product, 'sku'>[]
): string {
  const prefix = `BLV-${getSkuPrefixForCategory(category, collection)}-`;
  const used = new Set(existingProducts.map((p) => (p.sku || '').trim().toUpperCase()));

  let counter = 1;
  while (counter < 9999) {
    const candidate = `${prefix}${String(counter).padStart(3, '0')}`;
    if (!used.has(candidate)) {
      return candidate;
    }
    counter += 1;
  }
  return `${prefix}${Date.now().toString().slice(-4)}`;
}

function parseSizeStock(
  rawSizesText: string,
  rawStockText: string
): { sizeStock: Record<SizeKey, number>; hasExplicitSizes: boolean } {
  const defaultStock: Record<SizeKey, number> = {
    S: 4,
    M: 6,
    L: 6,
    XL: 5,
    '2XL': 3,
    '3XL': 2,
  };

  let perSizeOverride: number | null = null;
  if (rawStockText.trim()) {
    const numMatch = rawStockText.match(/\d+/);
    if (numMatch) {
      const parsed = Math.max(0, Math.min(200, Number(numMatch[0])));
      if (Number.isFinite(parsed)) {
        perSizeOverride = parsed;
      }
    }
  }

  const normalizedSizes = rawSizesText
    .toUpperCase()
    .replace(/\bXXL\b/g, '2XL')
    .replace(/\bXXXL\b/g, '3XL');

  const selectedSizes = ALL_SIZES.filter((size) => {
    const escaped = size.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^A-Z0-9])${escaped}(?:$|[^A-Z0-9])`).test(normalizedSizes);
  });

  if (selectedSizes.length > 0) {
    const stock: Record<SizeKey, number> = {
      S: 0,
      M: 0,
      L: 0,
      XL: 0,
      '2XL': 0,
      '3XL': 0,
    };
    const baseUnits = perSizeOverride !== null ? perSizeOverride : 5;
    for (const sz of selectedSizes) {
      stock[sz] = baseUnits;
    }
    return { sizeStock: stock, hasExplicitSizes: true };
  }

  if (perSizeOverride !== null) {
    return {
      sizeStock: {
        S: perSizeOverride,
        M: perSizeOverride,
        L: perSizeOverride,
        XL: perSizeOverride,
        '2XL': Math.max(0, Math.floor(perSizeOverride / 2)),
        '3XL': Math.max(0, Math.floor(perSizeOverride / 2)),
      },
      hasExplicitSizes: false,
    };
  }

  return { sizeStock: defaultStock, hasExplicitSizes: false };
}

export function parseQuickDropProductText(
  rawText: string,
  options: ParseQuickDropOptions
): ParsedQuickDropProduct {
  const lines = rawText.split(/\r?\n/);
  const sections: Partial<Record<SectionKey, string[]>> = {};
  const unlabeledLines: string[] = [];

  let activeKey: SectionKey | null = null;

  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) {
      // Blank line ends single-line metadata headers so subsequent unlabeled prose isn't merged into Price/SKU,
      // while allowing multi-paragraph descriptions to stay inside description if already active.
      if (activeKey && activeKey !== 'description') {
        activeKey = null;
      }
      continue;
    }

    let matchedHeader = false;
    for (const pattern of FIELD_HEADER_PATTERNS) {
      const match = line.match(pattern.regex);
      if (match) {
        activeKey = pattern.key;
        const val = (match[1] || '').trim();
        if (!sections[activeKey]) sections[activeKey] = [];
        if (val) sections[activeKey]!.push(val);
        matchedHeader = true;
        break;
      }
    }

    if (!matchedHeader) {
      if (activeKey === 'description') {
        if (!sections.description) sections.description = [];
        sections.description.push(line);
      } else if (activeKey && (sections[activeKey]?.length ?? 0) === 0) {
        // Handle label on one line, value on the next line (e.g. "Product name:\nWILD AT HEART")
        sections[activeKey]!.push(line);
      } else {
        unlabeledLines.push(line);
      }
    }
  }

  // Fallback heuristics for unlabeled lines so even raw copy works smoothly
  let name = (sections.name || []).join(' ').trim();
  let priceLine = (sections.price || []).join(' ').trim();
  let categoryLine = (sections.category || []).join(' ').trim();
  const collectionLine = (sections.collection || []).join(' ').trim();
  let description = (sections.description || []).join(' ').trim();

  if (unlabeledLines.length > 0) {
    const remaining: string[] = [];
    for (const line of unlabeledLines) {
      if (!priceLine && /(?:₦|\$|£|\bNGN\b|\bUSD\b|\bGBP\b)\s*\d/i.test(line)) {
        priceLine = line;
      } else if (
        !categoryLine &&
        line.length <= 48 &&
        /\b(men|women|jackets?|outerwear|tops?|bottoms?|jeans|shoes?|sneakers?|boots?|bags?|tracksuits?|accessories|caps?|hoodies?)\b/i.test(
          line
        ) &&
        !/[.!?]$/.test(line)
      ) {
        categoryLine = line;
      } else {
        remaining.push(line);
      }
    }

    if (!name && remaining.length > 0) {
      name = remaining.shift() || '';
    }
    if (!description && remaining.length > 0) {
      description = remaining.join(' ');
    }
  }

  const normalizedName = name.replace(/\s+/g, ' ').trim().slice(0, 160);
  const { amount: priceAmount, currency: detectedCurrency } = parseCurrencyAndAmount(
    priceLine,
    options.defaultCurrency
  );

  const rawBaseUsd =
    priceAmount !== null
      ? convertToBaseUsd(priceAmount, detectedCurrency, options.exchangeRates)
      : 0;
  // Clamp strictly within Firestore blueprint rules (0 <= price <= 1,000,000)
  const basePriceUsd = Math.max(0, Math.min(1_000_000, Number(rawBaseUsd.toFixed(2))));
  const estimatedCostUsd = Number((basePriceUsd * 0.38).toFixed(2));

  const { category, collection, matchedFromInput: hasCategory } = inferCategoryAndCollection(
    categoryLine,
    collectionLine,
    `${normalizedName} ${description}`,
    options.managedCategories
  );

  const normalizedDescription = description.replace(/\s+/g, ' ').trim().slice(0, 1200);
  const explicitSku = (sections.sku || [])
    .join(' ')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 64);

  const sku = explicitSku || generateUniqueSku(category, collection, options.existingProducts);

  const explicitColorText = (sections.colors || []).join(' ').trim();
  const { colorName, colorHex, accentHex, matchedExplicitly } = inferColorsFromText(
    explicitColorText,
    normalizedDescription,
    normalizedName
  );

  const { sizeStock, hasExplicitSizes } = parseSizeStock(
    (sections.sizes || []).join(' '),
    (sections.stock || []).join(' ')
  );

  const rawLink = (sections.link || []).join(' ').trim();
  const sanitizedLink = sanitizeOptionalProductUrl(rawLink);
  const externalProductUrl = sanitizedLink.ok && sanitizedLink.url ? sanitizedLink.url.slice(0, 500) : '';

  const warnings: string[] = [];
  if (!normalizedName) {
    warnings.push('Add a Product name (e.g. "Product name: WILD AT HEART").');
  }
  if (priceAmount === null || basePriceUsd <= 0) {
    warnings.push('Add a Price (e.g. "Price: ₦254,000" or "Price: $165").');
  }
  if (rawLink && !sanitizedLink.ok) {
    warnings.push(sanitizedLink.error || 'Product link must start with https:// or http://.');
  }

  return {
    name: normalizedName,
    priceAmount,
    detectedCurrency,
    basePriceUsd,
    estimatedCostUsd,
    category,
    collection,
    description: normalizedDescription,
    sku,
    colorName,
    colorHex,
    accentHex,
    sizeStock,
    lowStockThreshold: 5,
    externalProductUrl,
    detectedFields: {
      hasName: Boolean(normalizedName),
      hasPrice: priceAmount !== null && basePriceUsd > 0,
      hasCategory,
      hasDescription: Boolean(normalizedDescription),
      hasExplicitSku: Boolean(explicitSku),
      hasExplicitSizes,
      hasExplicitColors: matchedExplicitly,
    },
    warnings,
    isReadyToPublish: Boolean(normalizedName) && priceAmount !== null && basePriceUsd > 0,
  };
}

/**
 * Returns adaptive image compression dimensions & JPEG quality so multi-photo
 * product drops (up to 10 images) remain crisp while staying safely inside
 * Firestore's 1 MiB document size limit.
 */
export function computeSafeImageCompressionProfile(totalImages: number): {
  maxDimension: number;
  quality: number;
} {
  if (totalImages <= 2) return { maxDimension: 960, quality: 0.8 };
  if (totalImages <= 5) return { maxDimension: 820, quality: 0.74 };
  if (totalImages <= 8) return { maxDimension: 700, quality: 0.68 };
  return { maxDimension: 620, quality: 0.64 };
}

export function estimateDataUrlsByteSize(images: string[]): number {
  return images.reduce((total, src) => total + src.length, 0);
}
