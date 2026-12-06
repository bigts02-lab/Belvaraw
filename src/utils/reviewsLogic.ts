import type { Product, ReviewScope, StoreReview } from '../types';

export interface ReviewValidationResult {
  valid: boolean;
  error?: string;
}

export interface ReviewStatsSummary {
  count: number;
  averageRating: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

const ALLOWED_DATA_IMAGE_PREFIX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_DATA_IMAGE_CHARS = 240_000; // ~180KB base64 per image keeps 4-photo products safely under Firestore 1MB limit

export function isAllowedProductImageSrc(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (/^https:\/\//i.test(trimmed)) return trimmed.length <= 2048;
  if (trimmed.startsWith('/assets/')) return trimmed.length <= 512;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= MAX_DATA_IMAGE_CHARS && ALLOWED_DATA_IMAGE_PREFIX.test(trimmed);
  }
  return false;
}

export function sanitizeOptionalProductUrl(raw?: string | null): {
  ok: boolean;
  url?: string;
  error?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { ok: true, url: undefined };

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        error: 'Product link must start with https:// or http://.',
      };
    }
    if (parsed.toString().length > 500) {
      return {
        ok: false,
        error: 'Product link must be 500 characters or fewer.',
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return {
      ok: false,
      error: 'Please enter a valid product link (e.g. https://example.com/item).',
    };
  }
}

export function validateReviewInput(input: {
  authorName: string;
  location: string;
  rating: number;
  comment: string;
  title?: string;
}): ReviewValidationResult {
  const name = input.authorName.trim();
  const loc = input.location.trim();
  const comment = input.comment.trim();
  const title = (input.title || '').trim();

  if (name.length < 2 || name.length > 100) {
    return { valid: false, error: 'Please enter your name (2 to 100 characters).' };
  }
  if (loc.length < 2 || loc.length > 120) {
    return { valid: false, error: 'Please enter your city or country (e.g. Lagos, Nigeria).' };
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { valid: false, error: 'Please select a rating between 1 and 5 stars.' };
  }
  if (title.length > 140) {
    return { valid: false, error: 'Review headline must be 140 characters or fewer.' };
  }
  if (comment.length < 4 || comment.length > 1500) {
    return { valid: false, error: 'Please write a short review (at least 4 characters).' };
  }
  return { valid: true };
}

export function computeReviewStats(reviews: StoreReview[]): ReviewStatsSummary {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (reviews.length === 0) {
    return { count: 0, averageRating: 0, distribution };
  }

  let total = 0;
  for (const rev of reviews) {
    const clamped = Math.max(1, Math.min(5, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    total += clamped;
  }

  return {
    count: reviews.length,
    averageRating: Number((total / reviews.length).toFixed(1)),
    distribution,
  };
}

export function formatReviewDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

const REALISTIC_CUSTOMER_NAMES = [
  'Tunde Adeyemi',
  'Amara Okafor',
  'Chidinma Eze',
  'Daniel Mensah',
  'Zainab Bello',
  'Kofi Boateng',
  'Seyi Balogun',
  'Olivia Sterling',
  'Marcus Vance',
  'Nadia Laurent',
  'Femi Ogunleye',
  'Toluwani Adebayo',
  'Chloe Bennett',
  'Damilola Alabi',
  'Ibrahim Musa',
  'Hannah Brooks',
  'Uche Nwosu',
  'Maya Patel',
  'Bolanle Bakare',
  'Devon Carter',
];

const REALISTIC_LOCATIONS = [
  'Lagos, Nigeria',
  'Abuja, Nigeria',
  'London, United Kingdom',
  'Port Harcourt, Nigeria',
  'Manchester, United Kingdom',
  'New York, USA',
  'Atlanta, USA',
  'Toronto, Canada',
  'Accra, Ghana',
  'Paris, France',
  'Dubai, UAE',
  'Ibadan, Nigeria',
  'Houston, USA',
  'Birmingham, United Kingdom',
];

const STORE_REVIEW_TEMPLATES: Array<{ rating: number; title: string; comment: string }> = [
  {
    rating: 5,
    title: 'Clean packaging and fast worldwide shipping',
    comment:
      'Ordered two pieces to London and they arrived neatly boxed ahead of schedule. Stitching, weight, and drape feel genuinely studio-grade.',
  },
  {
    rating: 5,
    title: 'Quality exceeded expectations',
    comment:
      'First time shopping with Belvaraw Raw Fashion Hub and the fabric weight immediately stood out. Sizing matched the chart and tracking updates were clear.',
  },
  {
    rating: 5,
    title: 'My go-to for structured streetwear',
    comment:
      'Everything from checkout to delivery in Lekki was effortless. The finishes look even sharper in person than in the campaign photos.',
  },
  {
    rating: 4,
    title: 'Great tailoring and responsive support',
    comment:
      'Really impressed by the cut and hardware details. Delivery took one extra day due to customs clearance, but client care kept me informed the whole way.',
  },
  {
    rating: 5,
    title: 'Luxury feel without overdoing it',
    comment:
      'Love the minimal monochrome aesthetic and heavyweight feel. Already saved my address in my account for the next capsule drop.',
  },
  {
    rating: 5,
    title: 'Reliable sizing and real-time order updates',
    comment:
      'Tracked my shipment straight from my profile dashboard. Every detail—from the woven label to the garment bag—feels thoughtfully made.',
  },
  {
    rating: 4,
    title: 'Solid craftsmanship across clothes and bags',
    comment:
      'Picked up both outerwear and a structured leather piece. Packaging was immaculate and the material feels durable enough for years of wear.',
  },
  {
    rating: 5,
    title: 'Fast dispatch and standout silhouettes',
    comment:
      'Received compliments the very first evening I wore my order out. Worth every penny and definitely coming back for more pieces.',
  },
];

function buildProductReviewTemplates(product?: Product | null): Array<{
  rating: number;
  title: string;
  comment: string;
}> {
  const itemName = product?.name || 'this piece';
  const cat = (product?.category || '').toLowerCase();

  if (cat === 'bags') {
    return [
      {
        rating: 5,
        title: 'Structured shape holds up all day',
        comment: `The ${itemName} feels substantial in hand with crisp embossing and sturdy handles. Fits my daily essentials cleanly without losing its silhouette.`,
      },
      {
        rating: 5,
        title: 'Rich texture and clean hardware',
        comment: `Bought the ${itemName} for travel and studio meetings. The lining, stitching, and zip weight feel genuinely high-end.`,
      },
      {
        rating: 4,
        title: 'Sleek everyday carry',
        comment: `Really happy with the finish on the ${itemName}. Slightly firmer than I expected on day one, which actually keeps it looking sharp.`,
      },
      {
        rating: 5,
        title: 'Even better in person',
        comment: `Arrived carefully wrapped with zero creases. The ${itemName} instantly elevates a simple monochrome outfit.`,
      },
    ];
  }

  if (cat === 'shoes') {
    return [
      {
        rating: 5,
        title: 'Comfortable right out of the box',
        comment: `Wore the ${itemName} for a full day in the city and the sole support held up effortlessly. True to size with a clean profile.`,
      },
      {
        rating: 5,
        title: 'Heavy-duty build with sharp lines',
        comment: `The leather quality and sole construction on the ${itemName} are top tier. Pairs easily with wide trousers or tailored shorts.`,
      },
      {
        rating: 4,
        title: 'Standout silhouette',
        comment: `Solid grip and great ankle structure on the ${itemName}. Took about a day to break in, now they feel great.`,
      },
      {
        rating: 5,
        title: 'Worth every penny',
        comment: `Been looking for a minimalist statement pair like the ${itemName}. Arrived quickly and looks immaculate.`,
      },
    ];
  }

  return [
    {
      rating: 5,
      title: 'Heavyweight fabric and clean drape',
      comment: `The ${itemName} sits cleanly on the shoulders and feels substantial without overheating. Stitching and neckline finish are spot on.`,
    },
    {
      rating: 5,
      title: 'Exact fit and crisp detailing',
      comment: `Ordered my usual size in the ${itemName} and the boxy architectural cut is just right. Washed well with zero loss of shape.`,
    },
    {
      rating: 4,
      title: 'Great texture and finish',
      comment: `Really pleased with the material weight on the ${itemName}. Easily pairs with the rest of my wardrobe and arrived right on time.`,
    },
    {
      rating: 5,
      title: 'Instant favorite in my rotation',
      comment: `You can tell right away the ${itemName} was made in small batches. Clean seams, great color depth, and super comfortable to wear.`,
    },
  ];
}

export function generateRealisticReviews(options: {
  scope: ReviewScope;
  product?: Product | null;
  count: number;
  minRating?: number;
  maxRating?: number;
  now?: Date;
  seedOffset?: number;
}): StoreReview[] {
  const safeCount = Math.max(1, Math.min(12, Math.floor(options.count || 1)));
  const minR = Math.max(1, Math.min(5, Math.floor(options.minRating ?? 4)));
  const maxR = Math.max(minR, Math.min(5, Math.floor(options.maxRating ?? 5)));
  const baseNow = options.now ?? new Date();
  const templates =
    options.scope === 'product'
      ? buildProductReviewTemplates(options.product)
      : STORE_REVIEW_TEMPLATES;

  const baseSeed = (options.seedOffset ?? Date.now()) % 997;
  const results: StoreReview[] = [];

  for (let i = 0; i < safeCount; i++) {
    const idx = (baseSeed + i * 7) % REALISTIC_CUSTOMER_NAMES.length;
    const locIdx = (baseSeed + i * 5 + 3) % REALISTIC_LOCATIONS.length;
    const tpl = templates[(baseSeed + i) % templates.length];

    const ratingSpan = maxR - minR + 1;
    const computedRating =
      tpl.rating >= minR && tpl.rating <= maxR
        ? tpl.rating
        : minR + ((baseSeed + i) % ratingSpan);

    // Spread realistically across the past 1 to 28 days with varied hours & minutes
    const daysAgo = 1 + ((baseSeed + i * 3) % 27);
    const hoursAgo = 1 + ((baseSeed + i * 5) % 21);
    const minsAgo = 5 + ((baseSeed + i * 11) % 52);
    const createdDate = new Date(
      baseNow.getTime() - (daysAgo * 86_400_000 + hoursAgo * 3_600_000 + minsAgo * 60_000)
    );

    results.push({
      id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${i}`,
      scope: options.scope,
      ...(options.scope === 'product' && options.product ? { productId: options.product.id } : {}),
      authorName: REALISTIC_CUSTOMER_NAMES[idx],
      location: REALISTIC_LOCATIONS[locIdx],
      rating: computedRating,
      title: tpl.title,
      comment: tpl.comment,
      createdAt: createdDate.toISOString(),
    });
  }

  return results;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.8
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round((img.width || 1) * scale));
  const height = Math.max(1, Math.round((img.height || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let compressed = canvas.toDataURL('image/jpeg', quality);
  if (compressed.length > MAX_DATA_IMAGE_CHARS) {
    compressed = canvas.toDataURL('image/jpeg', 0.62);
  }
  if (compressed.length > MAX_DATA_IMAGE_CHARS) {
    // Fallback to smaller dimension if image was very dense
    const smaller = document.createElement('canvas');
    smaller.width = Math.max(1, Math.round(width * 0.65));
    smaller.height = Math.max(1, Math.round(height * 0.65));
    const sCtx = smaller.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smaller.width, smaller.height);
      sCtx.drawImage(img, 0, 0, smaller.width, smaller.height);
      compressed = smaller.toDataURL('image/jpeg', 0.68);
    }
  }
  return compressed;
}
