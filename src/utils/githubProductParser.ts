import type { Product, ProductCategory, SizeKey } from '../types';

export interface GitHubProductCandidate {
  tempId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  collection: string;
  price: number;
  costPrice: number;
  description: string;
  images: string[];
  colorName: string;
  colorHex: string;
  lowStockThreshold: number;
  sizeStock: Record<SizeKey, number>;
  sourceRepo: string;
  sourceFile: string;
  duplicateSku: boolean;
}

export interface GitHubRepoContext {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
}

const VALID_CATEGORIES = new Set<string>([
  'Featured',
  'Men',
  'Tops',
  'Bottoms',
  'Outerwear',
  'Tracksuits',
  'Women',
  'Bags',
  'Shoes',
  'Accessories',
]);

const DEFAULT_SIZE_STOCK: Record<SizeKey, number> = {
  S: 4,
  M: 6,
  L: 6,
  XL: 4,
  '2XL': 2,
  '3XL': 2,
};

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|avif|gif)$/i;

export function isValidGitHubSegment(value: string): boolean {
  return /^[a-zA-Z0-9._-]{1,100}$/.test(value) && value !== '.' && value !== '..';
}

export function isValidGitHubFilePath(filePath: string): boolean {
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (trimmed.startsWith('/') || trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('//')) {
    return false;
  }
  return /^[a-zA-Z0-9._/@ -]+$/.test(trimmed);
}

export function sanitizeExternalImageUrl(rawUrl: unknown, ctx?: GitHubRepoContext): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return null;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return null;
  }

  // Absolute https URL
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '169.254.169.254' ||
        host.endsWith('.local') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return null;
      }
      return parsed.toString();
    } catch {
      return null;
    }
  }

  // Relative repo path -> resolve to raw.githubusercontent.com
  if (ctx && isValidGitHubSegment(ctx.owner) && isValidGitHubSegment(ctx.repo)) {
    const cleaned = trimmed.replace(/^\.?\//, '');
    if (cleaned && isValidGitHubFilePath(cleaned)) {
      const encodedPath = cleaned
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      return `https://raw.githubusercontent.com/${encodeURIComponent(ctx.owner)}/${encodeURIComponent(ctx.repo)}/${encodeURIComponent(ctx.branch || 'main')}/${encodedPath}`;
    }
  }

  return null;
}

export function normalizeCategory(raw: unknown): ProductCategory {
  if (typeof raw !== 'string' || !raw.trim()) return 'Tops';
  const cleaned = raw.trim();
  for (const cat of VALID_CATEGORIES) {
    if (cat.toLowerCase() === cleaned.toLowerCase()) {
      return cat as ProductCategory;
    }
  }
  const lower = cleaned.toLowerCase();
  if (
    lower.includes('bag') ||
    lower.includes('tote') ||
    lower.includes('duffle') ||
    lower.includes('duffel') ||
    lower.includes('backpack') ||
    lower.includes('crossbody') ||
    lower.includes('satchel')
  ) {
    return 'Bags';
  }
  if (
    lower.includes('shoe') ||
    lower.includes('footwear') ||
    lower.includes('boot') ||
    lower.includes('sneaker') ||
    lower.includes('runner') ||
    lower.includes('loafer') ||
    lower.includes('heel')
  ) {
    return 'Shoes';
  }
  if (lower.includes('jacket') || lower.includes('coat') || lower.includes('outer') || lower.includes('leather')) {
    return 'Outerwear';
  }
  if (lower.includes('short') || lower.includes('pant') || lower.includes('jean') || lower.includes('denim') || lower.includes('trouser') || lower.includes('bottom')) {
    return 'Bottoms';
  }
  if (lower.includes('track') || lower.includes('set') || lower.includes('hoodie') || lower.includes('sweat')) {
    return 'Tracksuits';
  }
  if (lower.includes('women') || lower.includes('female') || lower.includes('skirt') || lower.includes('dress')) {
    return 'Women';
  }
  if (lower.includes('cap') || lower.includes('hat') || lower.includes('accessor') || lower.includes('belt')) {
    return 'Accessories';
  }
  if (lower.includes('men')) return 'Men';
  return 'Tops';
}

export function normalizeColorHex(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return '#141414';
}

function buildSkuFromName(name: string, index: number): string {
  const letters = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 12);
  return `GH-${letters || 'ITEM'}-${String(index + 1).padStart(3, '0')}`;
}

function extractSizeStock(raw: unknown): Record<SizeKey, number> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const result: Record<SizeKey, number> = { ...DEFAULT_SIZE_STOCK };
    let matchedAny = false;
    (['S', 'M', 'L', 'XL', '2XL', '3XL'] as SizeKey[]).forEach((sz) => {
      const val = Number(obj[sz] ?? obj[sz.toLowerCase()]);
      if (Number.isFinite(val) && val >= 0) {
        result[sz] = Math.min(500, Math.floor(val));
        matchedAny = true;
      }
    });
    if (matchedAny) return result;
  }
  const numericStock = Number(raw);
  if (Number.isFinite(numericStock) && numericStock > 0) {
    const perSize = Math.max(1, Math.min(200, Math.floor(numericStock / 6)));
    return {
      S: perSize,
      M: perSize,
      L: perSize,
      XL: perSize,
      '2XL': Math.max(1, Math.floor(perSize / 2)),
      '3XL': Math.max(1, Math.floor(perSize / 2)),
    };
  }
  return { ...DEFAULT_SIZE_STOCK };
}

function parsePriceNumber(raw: unknown, fallback = 145): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Number(Math.min(50000, raw).toFixed(2));
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Number(Math.min(50000, parsed).toFixed(2));
    }
  }
  return fallback;
}

export function normalizeRawProductEntry(
  raw: Record<string, unknown>,
  index: number,
  ctx: GitHubRepoContext,
  existingSkus: Set<string>
): GitHubProductCandidate | null {
  const rawName = raw.name ?? raw.title ?? raw.productName ?? raw.label;
  const nameStr = typeof rawName === 'string' ? rawName.trim().slice(0, 120) : '';
  if (!nameStr) return null;

  const rawSku = typeof raw.sku === 'string' && raw.sku.trim() ? raw.sku.trim() : typeof raw.code === 'string' && raw.code.trim() ? raw.code.trim() : buildSkuFromName(nameStr, index);
  const sku = rawSku.toUpperCase().replace(/[^A-Z0-9_-]/g, '-').slice(0, 48);

  const price = parsePriceNumber(raw.price ?? raw.retailPrice ?? raw.amount ?? raw.usdPrice, 145);
  const costPrice = parsePriceNumber(raw.costPrice ?? raw.cost, Number((price * 0.35).toFixed(2)));

  const category = normalizeCategory(raw.category ?? raw.department ?? raw.type);
  const collection =
    typeof raw.collection === 'string' && raw.collection.trim()
      ? raw.collection.trim().slice(0, 60)
      : `${ctx.repo} Drop`;

  const description =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim().slice(0, 500)
      : `${nameStr} imported from ${ctx.owner}/${ctx.repo}.`;

  // Collect images from `images`, `image`, `imageUrl`, `photo`, `thumbnail`
  const candidateImageUrls: unknown[] = [];
  if (Array.isArray(raw.images)) {
    candidateImageUrls.push(...raw.images);
  }
  if (raw.image) candidateImageUrls.push(raw.image);
  if (raw.imageUrl) candidateImageUrls.push(raw.imageUrl);
  if (raw.photo) candidateImageUrls.push(raw.photo);
  if (raw.thumbnail) candidateImageUrls.push(raw.thumbnail);

  const images = Array.from(
    new Set(
      candidateImageUrls
        .map((url) => sanitizeExternalImageUrl(url, ctx))
        .filter((u): u is string => Boolean(u))
    )
  ).slice(0, 6);

  // Extract primary color
  let colorName = 'Obsidian Black';
  let colorHex = '#141414';
  if (Array.isArray(raw.colors) && raw.colors.length > 0) {
    const firstColor = raw.colors[0];
    if (typeof firstColor === 'string' && firstColor.trim()) {
      colorName = firstColor.trim().slice(0, 40);
    } else if (firstColor && typeof firstColor === 'object') {
      const cObj = firstColor as Record<string, unknown>;
      if (typeof cObj.name === 'string' && cObj.name.trim()) {
        colorName = cObj.name.trim().slice(0, 40);
      }
      colorHex = normalizeColorHex(cObj.hex);
    }
  } else if (typeof raw.color === 'string' && raw.color.trim()) {
    colorName = raw.color.trim().slice(0, 40);
    colorHex = normalizeColorHex(raw.colorHex);
  }

  const sizeStock = extractSizeStock(raw.sizeStock ?? raw.stock ?? raw.inventory ?? raw.quantity);
  const lowStockThreshold = Math.max(1, Math.min(100, Math.floor(Number(raw.lowStockThreshold) || 6)));

  return {
    tempId: `gh-${ctx.owner}-${ctx.repo}-${index}-${sku}`.toLowerCase(),
    sku,
    name: nameStr.toUpperCase(),
    category,
    collection,
    price,
    costPrice,
    description,
    images,
    colorName,
    colorHex,
    lowStockThreshold,
    sizeStock,
    sourceRepo: `${ctx.owner}/${ctx.repo}`,
    sourceFile: ctx.filePath,
    duplicateSku: existingSkus.has(sku.toUpperCase()),
  };
}

/**
 * Parses JSON text containing either a top-level array of products or an object
 * with a `products` / `items` / `catalog` / `data` array.
 */
export function parseProductsFromJsonText(
  jsonText: string,
  ctx: GitHubRepoContext,
  existingProducts: Pick<Product, 'sku'>[] = []
): GitHubProductCandidate[] {
  const existingSkus = new Set(existingProducts.map((p) => p.sku.trim().toUpperCase()));
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }

  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const candidateArray = obj.products ?? obj.items ?? obj.catalog ?? obj.inventory ?? obj.data;
    if (Array.isArray(candidateArray)) {
      list = candidateArray;
    } else if (typeof obj.name === 'string' || typeof obj.title === 'string') {
      list = [obj];
    }
  }

  const results: GitHubProductCandidate[] = [];
  for (let i = 0; i < Math.min(list.length, 100); i++) {
    const entry = list[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const normalized = normalizeRawProductEntry(entry as Record<string, unknown>, i, ctx, existingSkus);
    if (normalized) {
      results.push(normalized);
    }
  }
  return results;
}

/**
 * Simple RFC-4180-tolerant CSV parser for GitHub `products.csv` / `catalog.csv` files.
 */
export function parseProductsFromCsvText(
  csvText: string,
  ctx: GitHubRepoContext,
  existingProducts: Pick<Product, 'sku'>[] = []
): GitHubProductCandidate[] {
  const existingSkus = new Set(existingProducts.map((p) => p.sku.trim().toUpperCase()));
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (row: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        if (inQuotes && row[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const results: GitHubProductCandidate[] = [];

  for (let rowIdx = 1; rowIdx < Math.min(lines.length, 101); rowIdx++) {
    const cols = splitRow(lines[rowIdx]);
    const record: Record<string, unknown> = {};
    headers.forEach((h, colIdx) => {
      const val = cols[colIdx] ?? '';
      if (h === 'name' || h === 'title' || h === 'productname') record.name = val;
      else if (h === 'sku' || h === 'code') record.sku = val;
      else if (h === 'category' || h === 'department') record.category = val;
      else if (h === 'collection') record.collection = val;
      else if (h === 'price' || h === 'retailprice') record.price = val;
      else if (h === 'cost' || h === 'costprice') record.costPrice = val;
      else if (h === 'description' || h === 'desc') record.description = val;
      else if (h === 'image' || h === 'imageurl' || h === 'photo') record.image = val;
      else if (h === 'color' || h === 'colorway') record.color = val;
      else if (h === 'colorhex' || h === 'hex') record.colorHex = val;
      else if (h === 'stock' || h === 'quantity') record.stock = val;
    });

    const normalized = normalizeRawProductEntry(record, rowIdx - 1, ctx, existingSkus);
    if (normalized) {
      results.push(normalized);
    }
  }

  return results;
}

/**
 * Turns discovered repository image file paths (e.g., `products/hoodie-black.jpg`)
 * into reviewable product candidates when no JSON/CSV catalog file exists in the repo.
 */
export function buildCandidatesFromImageTree(
  imagePaths: string[],
  ctx: Omit<GitHubRepoContext, 'filePath'>,
  existingProducts: Pick<Product, 'sku'>[] = []
): GitHubProductCandidate[] {
  const existingSkus = new Set(existingProducts.map((p) => p.sku.trim().toUpperCase()));
  const validImages = imagePaths
    .filter((p) => IMAGE_EXTENSIONS.test(p) && isValidGitHubFilePath(p))
    .filter((p) => !/(favicon|logo|icon|banner|hero|avatar|badge)/i.test(p))
    .slice(0, 30);

  return validImages.map((imgPath, idx) => {
    const fileName = imgPath.split('/').pop() || `product-${idx + 1}`;
    const baseName = fileName.replace(IMAGE_EXTENSIONS, '');
    const humanName = baseName
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

    const folderHint = imgPath.split('/').slice(0, -1).join(' ');
    const category = normalizeCategory(`${folderHint} ${humanName}`);
    const sku = buildSkuFromName(humanName, idx);
    const resolvedUrl = sanitizeExternalImageUrl(imgPath, { ...ctx, filePath: imgPath });

    return {
      tempId: `gh-img-${ctx.owner}-${ctx.repo}-${idx}-${sku}`.toLowerCase(),
      sku,
      name: humanName.startsWith('RFH ') ? humanName : `RFH ${humanName}`,
      category,
      collection: `${ctx.repo} Archive`,
      price: 165,
      costPrice: 55,
      description: `Product edition discovered from image asset ${imgPath} in ${ctx.owner}/${ctx.repo}.`,
      images: resolvedUrl ? [resolvedUrl] : [],
      colorName: 'Studio Edition',
      colorHex: '#141414',
      lowStockThreshold: 6,
      sizeStock: { ...DEFAULT_SIZE_STOCK },
      sourceRepo: `${ctx.owner}/${ctx.repo}`,
      sourceFile: imgPath,
      duplicateSku: existingSkus.has(sku.toUpperCase()),
    };
  });
}

/**
 * Ranks repository tree paths to pick the best candidate catalog JSON/CSV file automatically.
 */
export function selectCatalogFilesFromTree(treePaths: string[]): {
  catalogFiles: string[];
  imageFiles: string[];
} {
  const safePaths = treePaths.filter((p) => isValidGitHubFilePath(p));
  const scoredCatalog: Array<{ path: string; score: number }> = [];
  const imageFiles: string[] = [];

  for (const p of safePaths) {
    const lower = p.toLowerCase();
    if (lower.includes('node_modules/') || lower.includes('dist/') || lower.includes('.git/')) {
      continue;
    }

    if (lower.endsWith('.json') || lower.endsWith('.csv')) {
      if (
        lower.endsWith('package.json') ||
        lower.endsWith('package-lock.json') ||
        lower.endsWith('tsconfig.json') ||
        lower.endsWith('metadata.json') ||
        lower.includes('firebase') ||
        lower.includes('eslint')
      ) {
        continue;
      }
      let score = 0;
      if (/(products|catalog|inventory|merch|editions|store-items)/i.test(lower)) score += 10;
      if (/(items|shop|store|data|drops|collection)/i.test(lower)) score += 4;
      if (lower.endsWith('.json')) score += 2;
      if (score > 0) {
        scoredCatalog.push({ path: p, score });
      }
    } else if (IMAGE_EXTENSIONS.test(lower)) {
      if (/(product|catalog|garment|lookbook|shop|merch|assets|images|public)/i.test(lower)) {
        imageFiles.push(p);
      }
    }
  }

  scoredCatalog.sort((a, b) => b.score - a.score || a.path.length - b.path.length);

  return {
    catalogFiles: scoredCatalog.map((c) => c.path).slice(0, 5),
    imageFiles: imageFiles.slice(0, 30),
  };
}
