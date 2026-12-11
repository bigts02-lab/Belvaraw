import type { Product, StoreAiConfig, StoreAiTone } from '../types';

export const GEMINI_STORE_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export const DEFAULT_STORE_AI_CONFIG: StoreAiConfig = {
  enabled: true,
  tone: 'editorial',
  greeting:
    'Welcome to Belvaraw Raw Fashion Hub. Tell me the occasion, silhouette, or budget you have in mind and I will curate pieces straight from our live archive.',
};

export interface StylistCatalogItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  collection: string;
  priceFormatted: string;
  inStock: boolean;
  colors: string[];
  sizes: string[];
  description: string;
}

export interface StylistHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface StylistParsedReply {
  reply: string;
  recommendedProductIds: string[];
  followUpPrompts: string[];
}

export interface ProductCopyParsedResult {
  name: string;
  category: string;
  description: string;
  highlights: string[];
}

const VALID_TONES: StoreAiTone[] = ['editorial', 'warm', 'concise'];

export function normalizeStoreAiConfig(raw?: Partial<StoreAiConfig> | null): StoreAiConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STORE_AI_CONFIG };
  }
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_STORE_AI_CONFIG.enabled;
  const tone: StoreAiTone =
    typeof raw.tone === 'string' && VALID_TONES.includes(raw.tone as StoreAiTone)
      ? (raw.tone as StoreAiTone)
      : DEFAULT_STORE_AI_CONFIG.tone;
  const greetingRaw = typeof raw.greeting === 'string' ? raw.greeting.trim() : '';
  const greeting =
    greetingRaw.length > 0
      ? greetingRaw.slice(0, 260)
      : DEFAULT_STORE_AI_CONFIG.greeting;

  return {
    enabled,
    tone,
    greeting,
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function getToneSystemDirective(tone: StoreAiTone): string {
  switch (tone) {
    case 'warm':
      return 'Write in a warm, welcoming, attentive personal-shopper voice. Keep recommendations practical and encouraging.';
    case 'concise':
      return 'Write in a crisp, ultra-concise modern streetwear voice. Keep replies tight, direct, and easy to scan.';
    case 'editorial':
    default:
      return 'Write in a refined, understated luxury fashion atelier voice—composed, knowledgeable about fabric and silhouette, never salesy or robotic.';
  }
}

export function sanitizeCatalogForStylist(
  products: Product[],
  formatPrice: (usdPrice: number) => string,
  maxItems = 36
): StylistCatalogItem[] {
  if (!Array.isArray(products)) return [];
  return products.slice(0, Math.max(1, maxItems)).map((p) => {
    const totalStock = Object.values(p.sizeStock || {}).reduce(
      (sum, qty) => sum + (Number.isFinite(qty) ? Math.max(0, qty) : 0),
      0
    );
    return {
      id: String(p.id || '').slice(0, 80),
      sku: String(p.sku || '').slice(0, 40),
      name: String(p.name || '').trim().slice(0, 100),
      category: String(p.category || 'Featured').slice(0, 40),
      collection: String(p.collection || 'Archive').slice(0, 60),
      priceFormatted: formatPrice(Number(p.price) || 0),
      inStock: totalStock > 0,
      colors: Array.isArray(p.colors)
        ? p.colors
            .map((c) => String(c?.name || '').trim())
            .filter(Boolean)
            .slice(0, 6)
        : [],
      sizes: Array.isArray(p.sizes) ? p.sizes.slice(0, 6) : [],
      description: String(p.description || '').replace(/\s+/g, ' ').trim().slice(0, 200),
    };
  });
}

export function sanitizeIncomingCatalogItems(raw: unknown, maxItems = 40): StylistCatalogItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: StylistCatalogItem[] = [];
  for (const entry of raw.slice(0, maxItems)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, 80) : '';
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 100) : '';
    if (!id || !name) continue;
    cleaned.push({
      id,
      sku: typeof item.sku === 'string' ? item.sku.trim().slice(0, 40) : '',
      name,
      category: typeof item.category === 'string' ? item.category.trim().slice(0, 40) : 'Featured',
      collection:
        typeof item.collection === 'string' ? item.collection.trim().slice(0, 60) : 'Archive',
      priceFormatted:
        typeof item.priceFormatted === 'string' ? item.priceFormatted.trim().slice(0, 32) : '',
      inStock: item.inStock !== false,
      colors: Array.isArray(item.colors)
        ? item.colors
            .filter((c): c is string => typeof c === 'string')
            .map((c) => c.trim().slice(0, 32))
            .filter(Boolean)
            .slice(0, 6)
        : [],
      sizes: Array.isArray(item.sizes)
        ? item.sizes
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().slice(0, 12))
            .filter(Boolean)
            .slice(0, 6)
        : [],
      description:
        typeof item.description === 'string'
          ? item.description.replace(/\s+/g, ' ').trim().slice(0, 200)
          : '',
    });
  }
  return cleaned;
}

export function sanitizeStylistHistory(raw: unknown, maxTurns = 8): StylistHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const result: StylistHistoryMessage[] = [];
  for (const entry of raw.slice(-maxTurns)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
    const text = typeof item.text === 'string' ? item.text.trim().slice(0, 500) : '';
    if (!role || !text) continue;
    result.push({ role, text });
  }
  return result;
}

export function stripMarkdownJsonFences(text: string): string {
  const trimmed = (text || '').trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export function parseStylistStructuredResponse(
  rawText: string,
  validProductIds: Set<string>
): StylistParsedReply {
  const cleaned = stripMarkdownJsonFences(rawText);
  try {
    const parsed = JSON.parse(cleaned) as {
      reply?: unknown;
      recommendedProductIds?: unknown;
      followUpPrompts?: unknown;
    };
    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim().slice(0, 1600)
        : cleaned.slice(0, 1600);

    const recommendedProductIds = Array.isArray(parsed.recommendedProductIds)
      ? Array.from(
          new Set(
            parsed.recommendedProductIds
              .filter((id): id is string => typeof id === 'string')
              .map((id) => id.trim())
              .filter((id) => validProductIds.has(id))
          )
        ).slice(0, 4)
      : [];

    const followUpPrompts = Array.isArray(parsed.followUpPrompts)
      ? parsed.followUpPrompts
          .filter((p): p is string => typeof p === 'string')
          .map((p) => p.trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    return { reply, recommendedProductIds, followUpPrompts };
  } catch {
    return {
      reply: cleaned.slice(0, 1600),
      recommendedProductIds: [],
      followUpPrompts: [],
    };
  }
}

export function parseProductCopyStructuredResponse(
  rawText: string,
  fallbackName: string,
  fallbackCategory: string
): ProductCopyParsedResult {
  const cleaned = stripMarkdownJsonFences(rawText);
  const parsed = JSON.parse(cleaned) as {
    name?: unknown;
    category?: unknown;
    description?: unknown;
    highlights?: unknown;
  };
  const name =
    typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim().slice(0, 110)
      : fallbackName;
  const category =
    typeof parsed.category === 'string' && parsed.category.trim()
      ? parsed.category.trim().slice(0, 48)
      : fallbackCategory;
  const description =
    typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 900) : '';
  const highlights = Array.isArray(parsed.highlights)
    ? parsed.highlights
        .filter((h): h is string => typeof h === 'string')
        .map((h) => h.trim().slice(0, 90))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  return { name, category, description, highlights };
}
