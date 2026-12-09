import type {
  CampaignLinkItem,
  DailyEmailCampaign,
  DailyEmailThemeKey,
  Product,
  RegisteredUser,
  StoreCurrency,
  StoreOrder,
  StoreSettings,
} from '../types';
import {
  ALL_SIZES,
  calculateProductTotalStock,
  formatCurrency,
} from './inventoryLogic';
import {
  getCurrencyDisplayMeta,
  groupRecipientsByCurrency,
} from './locationCurrency';
import { resolveLiveWebsiteUrl } from './mailConfig';

export interface DailyEmailThemeMeta {
  key: DailyEmailThemeKey;
  label: string;
  eyebrow: string;
  headline: string;
  introParagraph: string;
  editorialNoteTitle: string;
  editorialNoteBodyTemplate: string;
  ctaLabel: string;
  heroImageUrl: string;
  heroImageAlt: string;
  lookbookStripUrls: [string, string];
}

/**
 * Verified, strictly unbranded (zero third-party brand logos/labels) photography used ONLY
 * as sparse editorial accents or when a store product does not yet have its own uploaded image.
 */
export const CURATED_EMAIL_FASHION_IMAGES = {
  editorialRack:
    'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=1400&q=85',
  streetwearRack:
    'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1400&q=85',
  editorialLookbook:
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1400&q=85',
  monochromeStudio:
    'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1400&q=85',
  luxuryAtelier:
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=85',
  curatedWardrobe:
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1400&q=85',
  hoodieStreet:
    'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=1000&q=85',
  heavyTee:
    'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=1000&q=85',
  leatherJacket:
    'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=1000&q=85',
  denimDetail:
    'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=1000&q=85',
  headwearCap:
    'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=1000&q=85',
  womenSilhouette:
    'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=1000&q=85',
  luxuryBag:
    'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1200&q=85',
  leatherTote:
    'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1000&q=85',
  designerBoot:
    'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?auto=format&fit=crop&w=1200&q=85',
  studioSneaker:
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=85',
  tailoredCoat:
    'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1000&q=85',
  minimalistKnit:
    'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=1000&q=85',
  crossbodyBag:
    'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1000&q=85',
  chelseaBoot:
    'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?auto=format&fit=crop&w=1000&q=85',
} as const;

export type DailyRebrandDesignKey =
  | 'obsidian_monolith'
  | 'ivory_atelier'
  | 'slate_architect'
  | 'sandstone_capsule'
  | 'midnight_cobalt'
  | 'noir_archive';

export interface DailyRebrandDesignSystem {
  key: DailyRebrandDesignKey;
  label: string;
  heroLayout: 'split_left' | 'split_right' | 'cinematic_banner';
  pageBg: string;
  surfaceBg: string;
  subtleBg: string;
  borderColor: string;
  mastheadBg: string;
  mastheadText: string;
  mastheadMuted: string;
  heroBg: string;
  heroText: string;
  heroMuted: string;
  accentColor: string;
  ctaBg: string;
  ctaText: string;
  noteBg: string;
  noteBorder: string;
  footerBg: string;
  footerText: string;
  headingFont: string;
}

export const DAILY_REBRAND_DESIGNS: DailyRebrandDesignSystem[] = [
  {
    key: 'obsidian_monolith',
    label: 'Bold Black & White',
    heroLayout: 'split_left',
    pageBg: '#FFFFFF',
    surfaceBg: '#FFFFFF',
    subtleBg: '#F8FAFC',
    borderColor: '#E2E8F0',
    mastheadBg: '#0A0A0A',
    mastheadText: '#FFFFFF',
    mastheadMuted: '#93C5FD',
    heroBg: '#0A0A0A',
    heroText: '#FFFFFF',
    heroMuted: '#CBD5E1',
    accentColor: '#1D4ED8',
    ctaBg: '#1D4ED8',
    ctaText: '#FFFFFF',
    noteBg: '#EFF6FF',
    noteBorder: '#BFDBFE',
    footerBg: '#0A0A0A',
    footerText: '#E2E8F0',
    headingFont: "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif",
  },
  {
    key: 'ivory_atelier',
    label: 'Warm Ivory Classic',
    heroLayout: 'split_right',
    pageBg: '#F7F4EE',
    surfaceBg: '#FFFDF9',
    subtleBg: '#F1ECE2',
    borderColor: '#DDD5C7',
    mastheadBg: '#F7F4EE',
    mastheadText: '#1C1917',
    mastheadMuted: '#854D0E',
    heroBg: '#EFE9DD',
    heroText: '#1C1917',
    heroMuted: '#44403C',
    accentColor: '#854D0E',
    ctaBg: '#1C1917',
    ctaText: '#FFFDF9',
    noteBg: '#F1ECE2',
    noteBorder: '#D6CCBC',
    footerBg: '#1C1917',
    footerText: '#E7E5E4',
    headingFont: "Georgia,'Times New Roman',serif",
  },
  {
    key: 'slate_architect',
    label: 'Modern Slate Showcase',
    heroLayout: 'cinematic_banner',
    pageBg: '#F8FAFC',
    surfaceBg: '#FFFFFF',
    subtleBg: '#F1F5F9',
    borderColor: '#CBD5E1',
    mastheadBg: '#0F172A',
    mastheadText: '#F8FAFC',
    mastheadMuted: '#38BDF8',
    heroBg: '#0F172A',
    heroText: '#FFFFFF',
    heroMuted: '#CBD5E1',
    accentColor: '#0369A1',
    ctaBg: '#FFFFFF',
    ctaText: '#0F172A',
    noteBg: '#F0F9FF',
    noteBorder: '#BAE6FD',
    footerBg: '#0F172A',
    footerText: '#E2E8F0',
    headingFont: "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif",
  },
  {
    key: 'sandstone_capsule',
    label: 'Sandstone Store Update',
    heroLayout: 'split_left',
    pageBg: '#FAF8F5',
    surfaceBg: '#FFFFFF',
    subtleBg: '#F3EFEA',
    borderColor: '#E5DDD3',
    mastheadBg: '#18181B',
    mastheadText: '#FAF8F5',
    mastheadMuted: '#F59E0B',
    heroBg: '#27272A',
    heroText: '#FAF8F5',
    heroMuted: '#D4D4D8',
    accentColor: '#9A3412',
    ctaBg: '#FAF8F5',
    ctaText: '#18181B',
    noteBg: '#FFF7ED',
    noteBorder: '#FED7AA',
    footerBg: '#18181B',
    footerText: '#E4E4E7',
    headingFont: "Georgia,'Times New Roman',serif",
  },
  {
    key: 'midnight_cobalt',
    label: 'Midnight Flagship Update',
    heroLayout: 'split_right',
    pageBg: '#FFFFFF',
    surfaceBg: '#FFFFFF',
    subtleBg: '#F4F7FB',
    borderColor: '#D6E0EE',
    mastheadBg: '#0B132B',
    mastheadText: '#FFFFFF',
    mastheadMuted: '#93C5FD',
    heroBg: '#0B132B',
    heroText: '#FFFFFF',
    heroMuted: '#CBD5E1',
    accentColor: '#1D4ED8',
    ctaBg: '#2563EB',
    ctaText: '#FFFFFF',
    noteBg: '#EFF6FF',
    noteBorder: '#93C5FD',
    footerBg: '#0B132B',
    footerText: '#E2E8F0',
    headingFont: "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif",
  },
  {
    key: 'noir_archive',
    label: 'Clean Black & White',
    heroLayout: 'cinematic_banner',
    pageBg: '#FFFFFF',
    surfaceBg: '#FFFFFF',
    subtleBg: '#F4F4F5',
    borderColor: '#D4D4D8',
    mastheadBg: '#FFFFFF',
    mastheadText: '#0A0A0A',
    mastheadMuted: '#52525B',
    heroBg: '#111111',
    heroText: '#FFFFFF',
    heroMuted: '#D4D4D8',
    accentColor: '#0A0A0A',
    ctaBg: '#0A0A0A',
    ctaText: '#FFFFFF',
    noteBg: '#F4F4F5',
    noteBorder: '#A1A1AA',
    footerBg: '#0A0A0A',
    footerText: '#E4E4E7',
    headingFont: "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif",
  },
];

/**
 * Automatically selects a distinct Belvaraw visual rebrand design system per calendar day
 * and per daily edition (1/3, 2/3, 3/3) so emails always rebrand fresh every single day.
 */
export function pickDailyDesignSystem(
  dateKey: string,
  editionNumber = 1,
  salt = 0
): DailyRebrandDesignSystem {
  const dayOffset = hashSeed(`rebrand-day:${dateKey}`) % DAILY_REBRAND_DESIGNS.length;
  const idx =
    (dayOffset + Math.max(0, editionNumber - 1) + Math.max(0, salt)) %
    DAILY_REBRAND_DESIGNS.length;
  return DAILY_REBRAND_DESIGNS[idx];
}

export const DAILY_EMAIL_THEMES: DailyEmailThemeMeta[] = [
  {
    key: 'editorial_drop',
    label: 'Daily New Arrivals — Clothes, Bags & Shoes',
    eyebrow: 'BELVARAW RAW FASHION HUB · DAILY STORE UPDATE',
    headline: 'Quality Clothes, Genuine Leather Bags & Everyday Shoes Now In Stock',
    introParagraph:
      'Explore today’s selection of heavyweight hoodies, tailored knitwear, genuine leather bags, comfortable shoes, and accessories from Belvaraw Raw Fashion Hub—ready for worldwide express delivery.',
    editorialNoteTitle: 'Why Shop Belvaraw Raw Fashion Hub',
    editorialNoteBodyTemplate:
      'Every Belvaraw Raw Fashion Hub item—from jackets and cotton hoodies to leather work totes and everyday boots—is quality-checked at {{STUDIO_LOCATION}} before shipping to your doorstep.',
    ctaLabel: 'Shop Today’s Featured Products',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.editorialRack,
    heroImageAlt: 'Belvaraw Raw Fashion Hub clothing, leather bags, and shoes showcase',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.luxuryBag,
      CURATED_EMAIL_FASHION_IMAGES.studioSneaker,
    ],
  },
  {
    key: 'bags_leather_edit',
    label: 'Leather Bags & Travel Goods',
    eyebrow: 'BELVARAW LEATHER GOODS · WORK TOTES & TRAVEL BAGS',
    headline: 'Durable Leather Work Totes, Travel Duffles & Everyday Staples',
    introParagraph:
      'Discover Belvaraw Raw Fashion Hub’s genuine leather bags—including structured work totes and spacious weekend duffles with strong stitching and durable metal hardware.',
    editorialNoteTitle: 'Built for Everyday Use & Travel',
    editorialNoteBodyTemplate:
      'Each Belvaraw bag features sturdy handles, soft protective lining, and reinforced seams inspected at {{STUDIO_LOCATION}}. Email our support team at {{STUDIO_EMAIL}} if you have any questions.',
    ctaLabel: 'Shop Leather Bags',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.luxuryBag,
    heroImageAlt: 'Belvaraw Raw Fashion Hub leather bags and work totes',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.leatherTote,
      CURATED_EMAIL_FASHION_IMAGES.leatherJacket,
    ],
  },
  {
    key: 'footwear_runway',
    label: 'Shoes, Boots & Everyday Sneakers',
    eyebrow: 'BELVARAW FOOTWEAR · LEATHER BOOTS & LOW-TOP SNEAKERS',
    headline: 'Comfortable Leather Combat Boots & Clean Low-Top Sneakers',
    introParagraph:
      'Step out in comfort with Belvaraw Raw Fashion Hub footwear. Today’s update highlights lace-up leather boots, clean everyday sneakers, and easy outfits to pair with them.',
    editorialNoteTitle: 'True-to-Size Fit & Support',
    editorialNoteBodyTemplate:
      'Our boots and sneakers are designed for all-day comfort with cushioned soles and durable leather uppers. Need sizing help before ordering? Contact our team at {{STUDIO_LOCATION}} via {{STUDIO_PHONE}} or {{STUDIO_EMAIL}}.',
    ctaLabel: 'Shop Shoes & Boots',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.studioSneaker,
    heroImageAlt: 'Belvaraw Raw Fashion Hub boots and sneakers showcase',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.designerBoot,
      CURATED_EMAIL_FASHION_IMAGES.streetwearRack,
    ],
  },
  {
    key: 'archive_scarcity',
    label: 'Low-Stock & Popular Sizes Alert',
    eyebrow: 'BELVARAW STOCK UPDATE · SELLING FAST',
    headline: 'Last Few Sizes Left Across Popular Clothes, Bags & Shoes',
    introParagraph:
      'Several popular Belvaraw Raw Fashion Hub items are running low in sizes S through 3XL. Check the live stock numbers below and order your size while it is still available.',
    editorialNoteTitle: 'Real-Time Store Stock',
    editorialNoteBodyTemplate:
      'Every stock count shown in this email matches our live store inventory at {{STUDIO_LOCATION}}. Orders ship with full tracking and customer support via {{STUDIO_EMAIL}}.',
    ctaLabel: 'Shop Popular Items Before They Sell Out',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.monochromeStudio,
    heroImageAlt: 'Belvaraw Raw Fashion Hub popular clothing and accessories',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.denimDetail,
      CURATED_EMAIL_FASHION_IMAGES.luxuryBag,
    ],
  },
  {
    key: 'lookbook_pairing',
    label: 'Complete Outfit Ideas — Clothes, Bags & Shoes',
    eyebrow: 'BELVARAW STYLE GUIDE · EASY OUTFIT PAIRINGS',
    headline: 'Easy Everyday Outfits: Matching Jackets, Knitwear, Bags & Shoes',
    introParagraph:
      'From washed denim jackets and soft fleece tracksuits to structured leather totes and clean sneakers, here are simple, reliable outfits you can wear anywhere.',
    editorialNoteTitle: 'Simple Fit & Sizing Advice',
    editorialNoteBodyTemplate:
      'Our hoodies, tops, and jackets are cut for a comfortable relaxed fit that layers easily over everyday basics. Reach our team at {{STUDIO_LOCATION}} anytime for sizing help.',
    ctaLabel: 'Shop Complete Outfits',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.editorialLookbook,
    heroImageAlt: 'Belvaraw Raw Fashion Hub outfit ideas',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.hoodieStreet,
      CURATED_EMAIL_FASHION_IMAGES.leatherTote,
    ],
  },
  {
    key: 'vip_best_sellers',
    label: 'Customer Favorites & Best Sellers',
    eyebrow: 'BELVARAW BEST SELLERS · CUSTOMER FAVORITES',
    headline: 'The Clothes, Bags & Shoes Customers Order Most Worldwide',
    introParagraph:
      'Shoppers keep coming back for these dependable Belvaraw Raw Fashion Hub favorites. Browse today’s most-ordered items with clear photos, prices, and live stock.',
    editorialNoteTitle: 'Checked by Hand & Shipped Worldwide',
    editorialNoteBodyTemplate:
      'Every order leaves our {{STUDIO_LOCATION}} store checked by hand, neatly packed, and sent with live courier tracking straight to your door. Need help? Call us at {{STUDIO_PHONE}}.',
    ctaLabel: 'Shop Best Sellers',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.luxuryAtelier,
    heroImageAlt: 'Belvaraw Raw Fashion Hub customer favorites',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.heavyTee,
      CURATED_EMAIL_FASHION_IMAGES.studioSneaker,
    ],
  },
  {
    key: 'weekend_uniform',
    label: 'Relaxed Weekend Wear & Travel Essentials',
    eyebrow: 'BELVARAW WEEKEND PICKS · COMFORTABLE STYLE',
    headline: 'Comfortable Weekend Clothes, Travel Duffles & Everyday Sneakers',
    introParagraph:
      'Pack light and stay comfortable with heavyweight cotton hoodies, roomy leather travel duffles, clean low-top sneakers, and versatile jackets built for daily wear.',
    editorialNoteTitle: 'Easy Care Tips for Longer Wear',
    editorialNoteBodyTemplate:
      'Wash cotton hoodies cold inside out, wipe leather bags with a soft cloth, and store boots in a cool dry place to keep them looking fresh. Questions? Email {{STUDIO_EMAIL}}.',
    ctaLabel: 'Shop Weekend Essentials',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.streetwearRack,
    heroImageAlt: 'Belvaraw Raw Fashion Hub weekend clothing and travel bags',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.luxuryBag,
      CURATED_EMAIL_FASHION_IMAGES.denimDetail,
    ],
  },
  {
    key: 'fabric_craftsmanship',
    label: 'Quality Fabrics & Leather Details',
    eyebrow: 'BELVARAW QUALITY GUIDE · MATERIALS & FINISH',
    headline: 'Quality Materials Built to Last: Leather, Heavy Cotton, Wool & Denim',
    introParagraph:
      'Good clothing starts with dependable fabrics and careful stitching. Today we highlight five Belvaraw Raw Fashion Hub items across apparel, leather bags, and shoes.',
    editorialNoteTitle: 'Our Store Quality Promise',
    editorialNoteBodyTemplate:
      'Every Belvaraw Raw Fashion Hub garment, bag, and pair of shoes is checked for finish and durability before dispatch from {{STUDIO_LOCATION}}, backed by our 14-day return policy.',
    ctaLabel: 'Browse Featured Products',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.curatedWardrobe,
    heroImageAlt: 'Belvaraw Raw Fashion Hub quality fabrics and leather goods',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.leatherJacket,
      CURATED_EMAIL_FASHION_IMAGES.leatherTote,
    ],
  },
  {
    key: 'seasonal_spotlight',
    label: 'Store Highlights — Men, Women, Bags & Shoes',
    eyebrow: 'BELVARAW STORE HIGHLIGHTS · EVERY DEPARTMENT',
    headline: 'Fresh Picks Across Men’s & Women’s Wear, Bags, Shoes & Accessories',
    introParagraph:
      'Browse a hand-picked selection from across the store—including outerwear, women’s tailoring, genuine leather bags, comfortable boots, and everyday accessories.',
    editorialNoteTitle: 'Shop in Your Local Currency',
    editorialNoteBodyTemplate:
      'Pay easily in Nigerian Naira (NGN), US Dollars (USD), or British Pounds (GBP) with clear pricing and helpful customer support from {{STUDIO_LOCATION}} via {{STUDIO_EMAIL}} and {{STUDIO_PHONE}}.',
    ctaLabel: 'Shop All Departments',
    heroImageUrl: CURATED_EMAIL_FASHION_IMAGES.editorialLookbook,
    heroImageAlt: 'Belvaraw Raw Fashion Hub seasonal store highlights',
    lookbookStripUrls: [
      CURATED_EMAIL_FASHION_IMAGES.womenSilhouette,
      CURATED_EMAIL_FASHION_IMAGES.studioSneaker,
    ],
  },
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTodayDateKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function pickDailyThemeKey(
  dateKey: string,
  excludeThemeKey?: DailyEmailThemeKey,
  salt = 0
): DailyEmailThemeKey {
  const pool = excludeThemeKey
    ? DAILY_EMAIL_THEMES.filter((t) => t.key !== excludeThemeKey)
    : DAILY_EMAIL_THEMES;
  const idx = (hashSeed(`${dateKey}-${salt}`) + salt) % pool.length;
  return pool[idx].key;
}

/**
 * Picks 3 guaranteed-distinct branded email themes for a single day's 3-part sequential dispatch.
 */
export function pickThreeDailyThemeKeys(
  dateKey: string,
  salt = 0
): [DailyEmailThemeKey, DailyEmailThemeKey, DailyEmailThemeKey] {
  const start = hashSeed(`${dateKey}:triple:${salt}`) % DAILY_EMAIL_THEMES.length;
  const keys: DailyEmailThemeKey[] = [];
  for (let i = 0; i < 3; i += 1) {
    const idx = (start + i * 2) % DAILY_EMAIL_THEMES.length;
    const candidate = DAILY_EMAIL_THEMES[idx].key;
    if (!keys.includes(candidate)) {
      keys.push(candidate);
    } else {
      const fallback = DAILY_EMAIL_THEMES.find((t) => !keys.includes(t.key))!;
      keys.push(fallback.key);
    }
  }
  return [keys[0], keys[1], keys[2]];
}

/**
 * Resolves a product's photo or curated category fashion photo into an absolute HTTPS/origin URL
 * so images render sharply inside both the Admin preview iframe and external email clients.
 */
export function resolveProductEmailImage(
  product: Product,
  baseUrl: string,
  index = 0
): string {
  const firstImg = product.images?.find((img) => typeof img === 'string' && img.trim().length > 0);
  if (firstImg) {
    const trimmed = firstImg.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    if (trimmed.startsWith('/')) {
      return `${baseUrl.replace(/\/$/, '')}${trimmed}`;
    }
  }

  const cat = product.category.toLowerCase();
  const lowerName = product.name.toLowerCase();
  if (cat.includes('bag') || /\b(bag|tote|duffle|duffel|satchel|backpack|crossbody)\b/.test(lowerName)) {
    const bagPool = [
      CURATED_EMAIL_FASHION_IMAGES.luxuryBag,
      CURATED_EMAIL_FASHION_IMAGES.leatherTote,
      CURATED_EMAIL_FASHION_IMAGES.crossbodyBag,
    ];
    return bagPool[index % bagPool.length];
  }
  if (cat.includes('shoe') || cat.includes('footwear') || /\b(shoe|boot|sneaker|runner|loafer)\b/.test(lowerName)) {
    const shoePool = [
      CURATED_EMAIL_FASHION_IMAGES.studioSneaker,
      CURATED_EMAIL_FASHION_IMAGES.chelseaBoot,
      CURATED_EMAIL_FASHION_IMAGES.designerBoot,
    ];
    return shoePool[index % shoePool.length];
  }
  if (cat.includes('women')) {
    return index % 2 === 0
      ? CURATED_EMAIL_FASHION_IMAGES.womenSilhouette
      : CURATED_EMAIL_FASHION_IMAGES.minimalistKnit;
  }
  if (cat.includes('accessor') || product.artworkType.includes('cap') || product.artworkType.includes('hat')) {
    return CURATED_EMAIL_FASHION_IMAGES.headwearCap;
  }
  if (cat.includes('outer') || product.artworkType.includes('denim') || product.artworkType.includes('leather')) {
    return index % 2 === 0
      ? CURATED_EMAIL_FASHION_IMAGES.leatherJacket
      : CURATED_EMAIL_FASHION_IMAGES.tailoredCoat;
  }
  if (cat.includes('bottom') || cat.includes('short') || cat.includes('pant')) {
    return CURATED_EMAIL_FASHION_IMAGES.denimDetail;
  }
  if (cat.includes('track') || product.artworkType.includes('hoodie')) {
    return CURATED_EMAIL_FASHION_IMAGES.hoodieStreet;
  }

  const fallbackCycle = [
    CURATED_EMAIL_FASHION_IMAGES.heavyTee,
    CURATED_EMAIL_FASHION_IMAGES.tailoredCoat,
    CURATED_EMAIL_FASHION_IMAGES.minimalistKnit,
    CURATED_EMAIL_FASHION_IMAGES.luxuryBag,
    CURATED_EMAIL_FASHION_IMAGES.studioSneaker,
    CURATED_EMAIL_FASHION_IMAGES.leatherJacket,
    CURATED_EMAIL_FASHION_IMAGES.womenSilhouette,
  ];
  return fallbackCycle[index % fallbackCycle.length];
}

export const EMAIL_PRODUCT_SET_SIZE = 5;

export interface ComposeDailyEmailInput {
  products: Product[];
  storeSettings: StoreSettings;
  dateKey?: string;
  themeKey?: DailyEmailThemeKey;
  editionNumber?: number;
  productSetIndex?: number;
  featuredProductIdsOverride?: string[];
  subjectOverride?: string;
  storeBaseUrl?: string;
  salt?: number;
  currencyOverride?: StoreCurrency;
  currencyNote?: string;
}

export interface ComposedDailyEmailResult {
  campaignDate: string;
  editionNumber: number;
  productSetNumber: number;
  totalProductSets: number;
  websiteUrl: string;
  contactEmail: string;
  themeKey: DailyEmailThemeKey;
  themeLabel: string;
  currency: StoreCurrency;
  subject: string;
  preheader: string;
  featuredProductIds: string[];
  links: CampaignLinkItem[];
  linkCount: number;
  imageCount: number;
  htmlBody: string;
  textBody: string;
}

function hasOwnStoreProductImage(product: Product): boolean {
  return Boolean(
    product.images?.some((img) => typeof img === 'string' && img.trim().length > 0)
  );
}

function resolveAbsoluteStoreImage(raw: string | undefined, baseUrl: string): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${baseUrl.replace(/\/$/, '')}${trimmed}`;
  return null;
}

function orderCatalogForRotatingSets(
  products: Product[],
  setSize = EMAIL_PRODUCT_SET_SIZE
): Product[] {
  const safeSize = Math.max(1, Math.floor(setSize));
  const totalSets = Math.max(1, Math.ceil(products.length / safeSize));
  const withPhotos = products.filter(hasOwnStoreProductImage);
  const withoutPhotos = products.filter((p) => !hasOwnStoreProductImage(p));

  const buckets: Product[][] = Array.from({ length: totalSets }, () => []);

  // Round-robin real-photo products across every 5-product set so each view leads with genuine store imagery
  let bucketCursor = 0;
  for (const product of withPhotos) {
    let placed = false;
    for (let attempt = 0; attempt < totalSets; attempt += 1) {
      const idx = (bucketCursor + attempt) % totalSets;
      if (buckets[idx].length < safeSize) {
        buckets[idx].push(product);
        bucketCursor = (idx + 1) % totalSets;
        placed = true;
        break;
      }
    }
    if (!placed) {
      buckets[totalSets - 1].push(product);
    }
  }

  // Fill remaining slots in each bucket up to setSize from the rest of the catalog
  let withoutIdx = 0;
  for (let b = 0; b < totalSets && withoutIdx < withoutPhotos.length; b += 1) {
    while (buckets[b].length < safeSize && withoutIdx < withoutPhotos.length) {
      buckets[b].push(withoutPhotos[withoutIdx]);
      withoutIdx += 1;
    }
  }
  while (withoutIdx < withoutPhotos.length) {
    buckets[totalSets - 1].push(withoutPhotos[withoutIdx]);
    withoutIdx += 1;
  }

  return buckets.flat();
}

export function getProductSetCount(
  products: Product[],
  setSize = EMAIL_PRODUCT_SET_SIZE
): number {
  const safeSize = Math.max(1, Math.floor(setSize));
  return Math.max(1, Math.ceil(products.length / safeSize));
}

/**
 * Splits the store catalog into rotating views of 5 products each ("Set 1 of N", "Set 2 of N", ...).
 * Consecutive set indices yield non-overlapping groups of 5 products so every email rotates
 * through the full catalog cleanly.
 */
export function selectRotatingProductSet(
  products: Product[],
  setIndex: number,
  setSize = EMAIL_PRODUCT_SET_SIZE,
  _themeKey?: DailyEmailThemeKey
): {
  products: Product[];
  setIndex: number;
  setNumber: number;
  totalSets: number;
} {
  const safeSize = Math.max(1, Math.floor(setSize));
  if (products.length === 0) {
    return { products: [], setIndex: 0, setNumber: 1, totalSets: 1 };
  }
  const ordered = orderCatalogForRotatingSets(products, safeSize);
  const totalSets = getProductSetCount(ordered, safeSize);
  const normalizedIdx = ((Math.floor(setIndex) % totalSets) + totalSets) % totalSets;
  const count = Math.min(safeSize, ordered.length);
  const start = (((Math.floor(setIndex) * safeSize) % ordered.length) + ordered.length) % ordered.length;
  const slice: Product[] = [];
  for (let i = 0; i < count; i += 1) {
    slice.push(ordered[(start + i) % ordered.length]);
  }

  return {
    products: slice,
    setIndex: normalizedIdx,
    setNumber: normalizedIdx + 1,
    totalSets,
  };
}

function selectFeaturedProducts(
  products: Product[],
  themeKey: DailyEmailThemeKey,
  productSetIndex: number,
  overrideIds?: string[]
): {
  products: Product[];
  setNumber: number;
  totalSets: number;
} {
  const totalSets = getProductSetCount(products, EMAIL_PRODUCT_SET_SIZE);
  const normalizedSetNumber =
    (((Math.floor(productSetIndex) % totalSets) + totalSets) % totalSets) + 1;

  if (products.length === 0) {
    return { products: [], setNumber: 1, totalSets: 1 };
  }
  if (overrideIds && overrideIds.length > 0) {
    const matched = overrideIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    if (matched.length > 0) {
      return {
        products: matched.slice(0, EMAIL_PRODUCT_SET_SIZE),
        setNumber: normalizedSetNumber,
        totalSets,
      };
    }
  }

  const rotated = selectRotatingProductSet(
    products,
    productSetIndex,
    EMAIL_PRODUCT_SET_SIZE,
    themeKey
  );
  return {
    products: rotated.products,
    setNumber: rotated.setNumber,
    totalSets: rotated.totalSets,
  };
}

export function composeDailyBrandedEmail(
  input: ComposeDailyEmailInput
): ComposedDailyEmailResult {
  const campaignDate = input.dateKey || getTodayDateKey();
  const editionNumber = input.editionNumber ?? 1;
  const salt = input.salt ?? editionNumber;
  const themeKey = input.themeKey || pickDailyThemeKey(campaignDate, undefined, salt);
  const theme =
    DAILY_EMAIL_THEMES.find((t) => t.key === themeKey) ?? DAILY_EMAIL_THEMES[0];
  const baseUrl = resolveLiveWebsiteUrl({
    explicitWebsiteUrl: input.storeSettings.contact.websiteUrl,
    runtimeOrigin: input.storeBaseUrl,
  });
  const seed = hashSeed(`${campaignDate}:${themeKey}:${editionNumber}:${salt}`);
  const defaultSetIndex =
    input.productSetIndex !== undefined
      ? input.productSetIndex
      : hashSeed(`product-set:${campaignDate}:${salt}`) + Math.max(0, editionNumber - 1);
  const featuredSelection = selectFeaturedProducts(
    input.products,
    themeKey,
    defaultSetIndex,
    input.featuredProductIdsOverride
  );
  const featured = featuredSelection.products;
  const productSetNumber = featuredSelection.setNumber;
  const totalProductSets = featuredSelection.totalSets;
  const currency: StoreCurrency = input.currencyOverride ?? input.storeSettings.currency;
  const currencyMeta = getCurrencyDisplayMeta(currency);
  const rates = input.storeSettings.exchangeRates;
  const contact = input.storeSettings.contact;
  const contactEmail = contact.email?.trim() || 'rawmarket360@gmail.com';
  const currencyFooterNote = input.currencyNote?.trim()
    ? `Prices shown in ${currencyMeta.name} (${currencyMeta.code} ${currencyMeta.symbol}) — ${input.currencyNote.trim()}.`
    : `Prices shown in ${currencyMeta.name} (${currencyMeta.code} ${currencyMeta.symbol}) based on your location & shopping preference.`;
  const studioLocation = [contact.studioAddress, contact.cityCountry]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');

  const editorialNoteBody = theme.editorialNoteBodyTemplate
    .replace(/\{\{STUDIO_LOCATION\}\}/g, studioLocation || contact.cityCountry)
    .replace(/\{\{STUDIO_EMAIL\}\}/g, contact.email)
    .replace(/\{\{STUDIO_PHONE\}\}/g, contact.phone);

  const formattedDate = new Date(`${campaignDate}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const leadProductName = featured[0]?.name || 'Signature Belvaraw Editions';
  const editionBadge = `EDITION ${editionNumber}/3`;
  const subject =
    input.subjectOverride?.trim() ||
    `BELVARAW RAW FASHION HUB (${editionBadge}) · ${theme.label}: ${leadProductName} & Today’s Edit`;
  const preheader = `${theme.headline} — Explore clothes, luxury bags, footwear, live prices, stock availability, and direct Belvaraw studio links for ${formattedDate}.`;

  const links: CampaignLinkItem[] = [
    { label: 'Shop Featured Storefront', url: `${baseUrl}/store`, category: 'department' },
    { label: 'Browse All Products', url: `${baseUrl}/catalog`, category: 'department' },
    { label: 'Shop Men’s Clothes', url: `${baseUrl}/store?category=Men`, category: 'department' },
    { label: 'Shop Women’s Collection', url: `${baseUrl}/store?category=Women`, category: 'department' },
    { label: 'Shop Luxury Bags', url: `${baseUrl}/store?category=Bags`, category: 'department' },
    { label: 'Shop Shoes & Footwear', url: `${baseUrl}/store?category=Shoes`, category: 'department' },
    { label: 'Shop Studio Accessories', url: `${baseUrl}/store?category=Accessories`, category: 'department' },
  ];

  const visibleCategories = (input.storeSettings.categories || [])
    .filter((c) => !c.hidden && c.slug !== 'Bags' && c.slug !== 'Shoes')
    .slice(0, 5);
  for (const cat of visibleCategories) {
    links.push({
      label: `Explore ${cat.label}`,
      url: `${baseUrl}/store?category=${encodeURIComponent(cat.slug)}`,
      category: 'department',
    });
  }

  let imageCount = 7; // 1 hero banner + 4 Belvaraw worlds showcase tiles + 2 lookbook strip photos

  const resolvedProducts = featured.map((product, index) => {
    const totalStock = calculateProductTotalStock(product.sizeStock);
    const availableSizes = ALL_SIZES.filter((sz) => (product.sizeStock[sz] ?? 0) > 0);
    const stockLabel =
      totalStock === 0
        ? 'Sold Out — Restock Priority'
        : totalStock <= product.lowStockThreshold
        ? `Low Stock · Only ${totalStock} Unit${totalStock === 1 ? '' : 's'} Left`
        : `In Stock · ${totalStock} Units Available`;
    const priceText = formatCurrency(product.price, currency, rates);
    const colorNames = product.colors.map((c) => c.name).join(', ') || 'Studio Signature';
    const productUrl = `${baseUrl}/store?category=${encodeURIComponent(
      product.category
    )}&sku=${encodeURIComponent(product.sku)}`;
    const productImgUrl = resolveProductEmailImage(product, baseUrl, index);
    const secondRaw = product.images?.[1]?.trim();
    const secondaryImgUrl =
      secondRaw && /^https?:\/\//i.test(secondRaw)
        ? secondRaw
        : secondRaw && secondRaw.startsWith('/')
        ? `${baseUrl.replace(/\/$/, '')}${secondRaw}`
        : null;

    imageCount += secondaryImgUrl ? 2 : 1;

    links.push({
      label: `${product.name} (${product.sku})`,
      url: productUrl,
      category: 'product',
    });

    return {
      product,
      index,
      totalStock,
      availableSizes,
      stockLabel,
      priceText,
      colorNames,
      productUrl,
      productImgUrl,
      secondaryImgUrl,
    };
  });

  const design = pickDailyDesignSystem(campaignDate, editionNumber, salt);

  // Pull real store product images first for Hero, 4-World Gallery, and Dual Lookbook,
  // mixing in only a few verified unbranded editorial photos where needed.
  const storePhotoProducts = input.products.filter(hasOwnStoreProductImage);
  const findStoreCategoryImg = (matcher: (p: Product) => boolean, fallbackUrl: string): string => {
    const matched = storePhotoProducts.find(matcher);
    const resolved = matched ? resolveAbsoluteStoreImage(matched.images[0], baseUrl) : null;
    return resolved || fallbackUrl;
  };

  const leadStoreHeroImg =
    (resolvedProducts[0] && hasOwnStoreProductImage(resolvedProducts[0].product)
      ? resolvedProducts[0].productImgUrl
      : null) ||
    (storePhotoProducts[seed % Math.max(1, storePhotoProducts.length)]
      ? resolveAbsoluteStoreImage(
          storePhotoProducts[seed % storePhotoProducts.length].images[0],
          baseUrl
        )
      : null) ||
    theme.heroImageUrl;

  const worldClothesImg = findStoreCategoryImg(
    (p) => p.category === 'Outerwear' || p.category === 'Tops' || p.category === 'Men',
    CURATED_EMAIL_FASHION_IMAGES.leatherJacket
  );
  const worldBagsImg = findStoreCategoryImg(
    (p) => p.category === 'Bags',
    CURATED_EMAIL_FASHION_IMAGES.luxuryBag
  );
  const worldShoesImg = findStoreCategoryImg(
    (p) => p.category === 'Shoes',
    CURATED_EMAIL_FASHION_IMAGES.chelseaBoot
  );
  const worldAccessoriesImg = findStoreCategoryImg(
    (p) => p.category === 'Accessories' || p.category === 'Women',
    CURATED_EMAIL_FASHION_IMAGES.headwearCap
  );

  // Lookbook spread mixes 1 real store product shot + 1 clean unbranded studio accent
  const lookbookLeftImg =
    (resolvedProducts[1] && hasOwnStoreProductImage(resolvedProducts[1].product)
      ? resolvedProducts[1].productImgUrl
      : worldBagsImg) || theme.lookbookStripUrls[0];
  const lookbookRightImg = theme.lookbookStripUrls[1] || CURATED_EMAIL_FASHION_IMAGES.monochromeStudio;

  // Visual above-the-fold product strip so recipients immediately see every featured store product photo
  const quickProductStripHtml =
    resolvedProducts.length > 0
      ? `
        <section class="bf-section" style="width:100%;box-sizing:border-box;background:${design.surfaceBg};border-bottom:1px solid ${design.borderColor};padding:28px clamp(16px,4vw,48px);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:18px;">
            <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${design.accentColor};">
              Featured Belvaraw Product Gallery &middot; Set ${productSetNumber} of ${totalProductSets} (${resolvedProducts.length} Store Pieces)
            </p>
            <a href="${escapeHtml(`${baseUrl}/catalog`)}" style="font-size:12px;font-weight:700;color:#0A0A0A;text-decoration:underline;">
              View Full Catalog &rarr;
            </a>
          </div>
          <div class="bf-gallery-strip" style="display:grid;grid-template-columns:repeat(${Math.min(resolvedProducts.length, 5)},minmax(0,1fr));gap:14px;width:100%;">
            ${resolvedProducts
              .map(
                (item) => `
                  <a href="${escapeHtml(item.productUrl)}" style="display:block;text-decoration:none;color:#0A0A0A;background:${design.subtleBg};border:1px solid ${design.borderColor};overflow:hidden;">
                    <img
                      src="${escapeHtml(item.productImgUrl)}"
                      alt="${escapeHtml(item.product.name)}"
                      style="display:block;width:100%;aspect-ratio:4/5;height:220px;object-fit:cover;border:0;"
                    />
                    <div style="padding:10px 12px;background:${design.surfaceBg};border-top:1px solid ${design.borderColor};">
                      <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0A0A0A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${escapeHtml(item.product.name)}
                      </p>
                      <p style="margin:4px 0 0;font-size:12px;font-weight:700;color:${design.accentColor};">
                        ${escapeHtml(item.priceText)}
                      </p>
                    </div>
                  </a>
                `
              )
              .join('')}
          </div>
        </section>
      `
      : '';

  // Full-screen alternating editorial product cards with large product photography & color swatches
  const productCardsHtml =
    resolvedProducts.length > 0
      ? resolvedProducts
          .map((item) => {
            const { product, index, availableSizes, stockLabel, priceText, colorNames, productUrl, productImgUrl, secondaryImgUrl } = item;
            const reverseDesktop = (index + (design.heroLayout === 'split_right' ? 1 : 0)) % 2 === 1;
            const colorSwatchesHtml = (product.colors || [])
              .slice(0, 5)
              .map((c) => {
                const safeHex = /^#[0-9A-Fa-f]{3,8}$/.test(c.hex) ? c.hex : '#111111';
                return `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:12px;margin-bottom:4px;font-size:12px;color:#334155;"><span style="display:inline-block;width:12px;height:12px;background:${safeHex};border:1px solid rgba(0,0,0,0.22);vertical-align:middle;"></span>${escapeHtml(c.name)}</span>`;
              })
              .join('');

            const sizesHtml =
              availableSizes.length > 0
                ? availableSizes
                    .map(
                      (sz) =>
                        `<span style="display:inline-block;padding:4px 10px;border:1px solid ${design.borderColor};background:${design.surfaceBg};font-size:11px;font-weight:700;color:#0A0A0A;margin:0 6px 6px 0;">${escapeHtml(sz)}</span>`
                    )
                    .join('')
                : `<span style="font-size:12px;color:#64748B;">Waitlist Only</span>`;

            const photoPanel = `
              <div class="bf-product-media" style="position:relative;background:#0F172A;overflow:hidden;min-height:360px;">
                <a href="${escapeHtml(productUrl)}" style="display:block;width:100%;height:100%;text-decoration:none;">
                  <img
                    src="${escapeHtml(productImgUrl)}"
                    alt="${escapeHtml(product.name)}"
                    style="display:block;width:100%;height:100%;min-height:360px;max-height:520px;object-fit:cover;border:0;"
                  />
                </a>
                ${
                  secondaryImgUrl
                    ? `
                      <div style="padding:10px 14px;background:#0A0A0A;display:flex;align-items:center;gap:10px;border-top:1px solid #1E293B;">
                        <img
                          src="${escapeHtml(secondaryImgUrl)}"
                          alt="${escapeHtml(product.name)} detail angle"
                          style="width:52px;height:52px;object-fit:cover;border:1px solid #334155;display:block;"
                        />
                        <span style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#CBD5E1;font-weight:600;">
                          Alternate Studio View &middot; ${escapeHtml(product.sku)}
                        </span>
                      </div>
                    `
                    : ''
                }
              </div>
            `;

            const detailsPanel = `
              <div class="bf-product-copy" style="padding:clamp(22px,3.5vw,44px);background:${design.surfaceBg};display:flex;flex-direction:column;justify-content:center;">
                <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${design.accentColor};">
                  EDITION 0${index + 1} &middot; ${escapeHtml(product.collection)} &middot; ${escapeHtml(product.category)}
                </p>
                <h3 style="margin:0 0 10px;font-family:${design.headingFont};font-size:clamp(22px,2.4vw,30px);font-weight:700;color:#0A0A0A;line-height:1.18;letter-spacing:-0.01em;">
                  ${escapeHtml(product.name)}
                </h3>
                <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:${design.accentColor};letter-spacing:0.01em;">
                  ${escapeHtml(priceText)}
                  <span style="font-size:12px;font-weight:600;color:#475569;margin-left:10px;">
                    &middot; ${escapeHtml(stockLabel)}
                  </span>
                </p>
                <p style="margin:0 0 20px;font-size:15px;line-height:1.68;color:#334155;">
                  ${escapeHtml(product.description)}
                </p>

                <div style="background:${design.subtleBg};border:1px solid ${design.borderColor};padding:16px 18px;margin-bottom:22px;">
                  <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#64748B;">
                    Colorways &middot; SKU ${escapeHtml(product.sku)}
                  </p>
                  <div style="margin-bottom:12px;">
                    ${colorSwatchesHtml || escapeHtml(colorNames)}
                  </div>
                  <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#64748B;">
                    Available Sizes
                  </p>
                  <div>${sizesHtml}</div>
                </div>

                <div>
                  <a href="${escapeHtml(productUrl)}" style="display:inline-block;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;">
                    Shop ${escapeHtml(product.name)} &rarr;
                  </a>
                </div>
              </div>
            `;

            return `
              <article class="bf-product-split ${reverseDesktop ? 'bf-reverse' : ''}" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;border-bottom:1px solid ${design.borderColor};background:${design.surfaceBg};">
                ${reverseDesktop ? `${detailsPanel}${photoPanel}` : `${photoPanel}${detailsPanel}`}
              </article>
            `;
          })
          .join('\n')
      : `
        <div style="padding:32px;border-bottom:1px solid ${design.borderColor};background:${design.subtleBg};font-size:15px;color:#334155;line-height:1.6;">
          Our next limited-run studio drop is currently being photographed and cataloged at ${escapeHtml(
            studioLocation || contact.cityCountry
          )}. Visit our storefront for early access and studio inquiries.
        </div>
      `;

  const serviceLinks: CampaignLinkItem[] = [
    { label: 'Track Your Order', url: `${baseUrl}/track-order`, category: 'service' },
    { label: 'Worldwide Shipping & Delivery', url: `${baseUrl}/shipping`, category: 'service' },
    { label: 'Size & Fit Guide', url: `${baseUrl}/size-guide`, category: 'service' },
    { label: 'Returns & Exchanges', url: `${baseUrl}/returns`, category: 'service' },
    { label: 'Authenticity & Garment Care', url: `${baseUrl}/authenticity`, category: 'service' },
    { label: 'Contact & Flagship Studio', url: `${baseUrl}/contact`, category: 'service' },
  ];
  links.push(...serviceLinks);

  const departmentLinksHtml = links
    .filter((l) => l.category === 'department')
    .map(
      (l) =>
        `<a href="${escapeHtml(l.url)}" style="display:inline-block;margin:4px 8px 4px 0;padding:8px 14px;border:1px solid ${design.borderColor};background:${design.surfaceBg};color:#0A0A0A;text-decoration:none;font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;">${escapeHtml(l.label)}</a>`
    )
    .join('');

  const serviceLinksHtml = serviceLinks
    .map(
      (l) =>
        `<a href="${escapeHtml(l.url)}" style="color:${design.mastheadMuted};text-decoration:underline;margin-right:16px;display:inline-block;margin-bottom:6px;">${escapeHtml(l.label)}</a>`
    )
    .join('');

  const heroImageBlock = `
      <a href="${escapeHtml(`${baseUrl}/store`)}" style="display:block;width:100%;height:100%;text-decoration:none;background:#111111;">
        <img
          src="${escapeHtml(leadStoreHeroImg)}"
          alt="${escapeHtml(theme.heroImageAlt)}"
          style="display:block;width:100%;height:100%;min-height:360px;max-height:580px;object-fit:cover;border:0;"
        />
      </a>
  `;

  const heroCopyBlock = `
      <div style="padding:clamp(28px,4.5vw,56px);display:flex;flex-direction:column;justify-content:center;background:${design.heroBg};color:${design.heroText};">
        <p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:${design.mastheadMuted};">
          ${escapeHtml(design.label.toUpperCase())} &middot; ${escapeHtml(theme.eyebrow)}
        </p>
        <h2 style="margin:0 0 16px;font-family:${design.headingFont};font-size:clamp(26px,3vw,42px);font-weight:700;line-height:1.12;color:${design.heroText};letter-spacing:-0.015em;">
          ${escapeHtml(theme.headline)}
        </h2>
        <p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:${design.heroMuted};">
          ${escapeHtml(theme.introParagraph)}
        </p>
        <div>
          <a href="${escapeHtml(`${baseUrl}/store`)}" style="display:inline-block;background:${design.ctaBg};color:${design.ctaText};text-decoration:none;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:15px 30px;">
            ${escapeHtml(theme.ctaLabel)} &rarr;
          </a>
        </div>
        <p style="margin:20px 0 0;font-size:12px;color:${design.heroMuted};">
          Clothes &middot; Luxury Bags &middot; Shoes &middot; Accessories &mdash; ${escapeHtml(studioLocation || contact.cityCountry)}
        </p>
      </div>
  `;

  const heroSectionHtml =
    design.heroLayout === 'cinematic_banner'
      ? `
    <section style="width:100%;background:${design.heroBg};color:${design.heroText};border-bottom:1px solid ${design.borderColor};">
      <a href="${escapeHtml(`${baseUrl}/store`)}" style="display:block;width:100%;text-decoration:none;">
        <img
          src="${escapeHtml(leadStoreHeroImg)}"
          alt="${escapeHtml(theme.heroImageAlt)}"
          style="display:block;width:100%;height:clamp(320px,48vh,520px);object-fit:cover;border:0;"
        />
      </a>
      <div style="padding:clamp(28px,4vw,52px) clamp(16px,4vw,56px);max-width:980px;">
        <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:${design.mastheadMuted};">
          ${escapeHtml(design.label.toUpperCase())} &middot; ${escapeHtml(theme.eyebrow)}
        </p>
        <h2 style="margin:0 0 14px;font-family:${design.headingFont};font-size:clamp(28px,3.4vw,44px);font-weight:700;line-height:1.12;color:${design.heroText};">
          ${escapeHtml(theme.headline)}
        </h2>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:${design.heroMuted};max-width:740px;">
          ${escapeHtml(theme.introParagraph)}
        </p>
        <a href="${escapeHtml(`${baseUrl}/store`)}" style="display:inline-block;background:${design.ctaBg};color:${design.ctaText};text-decoration:none;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:15px 30px;">
          ${escapeHtml(theme.ctaLabel)} &rarr;
        </a>
      </div>
    </section>`
      : design.heroLayout === 'split_right'
      ? `
    <section class="bf-hero-grid" style="width:100%;display:grid;grid-template-columns:0.88fr 1.12fr;background:${design.heroBg};color:${design.heroText};border-bottom:1px solid ${design.borderColor};">
      ${heroCopyBlock}
      ${heroImageBlock}
    </section>`
      : `
    <section class="bf-hero-grid" style="width:100%;display:grid;grid-template-columns:1.12fr 0.88fr;background:${design.heroBg};color:${design.heroText};border-bottom:1px solid ${design.borderColor};">
      ${heroImageBlock}
      ${heroCopyBlock}
    </section>`;

  const htmlBody = `<!doctype html>
<html lang="en" data-belvaraw-fullscreen="true" data-belvaraw-design="${escapeHtml(design.key)}" data-belvaraw-date="${escapeHtml(campaignDate)}" data-belvaraw-currency="${escapeHtml(currency)}" data-belvaraw-product-set="${productSetNumber}/${totalProductSets}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
  <style>
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      min-height: 100% !important;
      background: ${design.pageBg} !important;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    * { box-sizing: border-box; }
    img { max-width: 100%; border: 0; }
    @media only screen and (max-width: 900px) {
      .bf-gallery-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
      .bf-worlds-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
      .bf-product-split {
        grid-template-columns: 1fr !important;
      }
      .bf-product-split.bf-reverse .bf-product-media {
        order: -1 !important;
      }
      .bf-lookbook-grid {
        grid-template-columns: 1fr !important;
      }
      .bf-hero-grid {
        grid-template-columns: 1fr !important;
      }
      .bf-masthead-links {
        display: none !important;
      }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%;min-height:100vh;background:${design.pageBg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0A0A0A;">
  <div class="belvaraw-fullscreen-mail" style="width:100%;max-width:100%;margin:0;padding:0;background:${design.pageBg};">
    <!-- Full-Width Daily Rebranded Masthead -->
    <header style="width:100%;background:${design.mastheadBg};color:${design.mastheadText};padding:18px clamp(16px,4vw,48px);border-bottom:1px solid ${design.borderColor};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
      <div>
        <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:${design.mastheadMuted};">
          ${escapeHtml(design.label)} &middot; ${escapeHtml(editionBadge)} &middot; ${escapeHtml(currencyMeta.code)} (${escapeHtml(currencyMeta.symbol)}) &middot; ${escapeHtml(formattedDate)}
        </p>
        <h1 style="margin:0;font-family:${design.headingFont};font-size:clamp(18px,2.2vw,24px);font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${design.mastheadText};">
          BELVARAW RAW FASHION HUB
        </h1>
      </div>
      <nav class="bf-masthead-links" style="display:flex;flex-wrap:wrap;gap:18px;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;">
        <a href="${escapeHtml(`${baseUrl}/store?category=Men`)}" style="color:${design.mastheadText};text-decoration:none;opacity:0.86;">Clothes</a>
        <a href="${escapeHtml(`${baseUrl}/store?category=Bags`)}" style="color:${design.mastheadText};text-decoration:none;opacity:0.86;">Bags</a>
        <a href="${escapeHtml(`${baseUrl}/store?category=Shoes`)}" style="color:${design.mastheadText};text-decoration:none;opacity:0.86;">Shoes</a>
        <a href="${escapeHtml(`${baseUrl}/store?category=Accessories`)}" style="color:${design.mastheadText};text-decoration:none;opacity:0.86;">Accessories</a>
        <a href="${escapeHtml(`${baseUrl}/catalog`)}" style="color:${design.mastheadMuted};text-decoration:none;">All Products &rarr;</a>
      </nav>
    </header>

    <!-- Full-Screen Daily Rebranded Hero Banner (Lead Store Product Photography) -->
    ${heroSectionHtml}

    <!-- Immediate Full-Width Store Product Photography Strip -->
    ${quickProductStripHtml}

    <!-- Full-Width Featured Products Editorial Lookbook -->
    <section style="width:100%;background:${design.surfaceBg};">
      <div style="padding:30px clamp(16px,4vw,48px) 22px;border-bottom:1px solid ${design.borderColor};background:${design.subtleBg};">
        <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${design.accentColor};">
          Today’s Featured Belvaraw Products (${featured.length} Items) &middot; ${escapeHtml(design.label)}
        </p>
        <h2 style="margin:0;font-family:${design.headingFont};font-size:clamp(20px,2.4vw,28px);font-weight:700;color:#0A0A0A;">
          Clothes, Bags &amp; Shoes — Live Stock &amp; Direct Links
        </h2>
      </div>
      ${productCardsHtml}
    </section>

    <!-- Full-Width 4-World Department Gallery (Store Product Photos + Unbranded Accents) -->
    <section style="width:100%;padding:36px clamp(16px,4vw,48px);background:${design.subtleBg};border-bottom:1px solid ${design.borderColor};">
      <p style="margin:0 0 18px;font-size:12px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#0A0A0A;">
        Shop Belvaraw Worlds &middot; Clothes, Bags, Shoes &amp; Accessories
      </p>
      <div class="bf-worlds-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;width:100%;">
        <a href="${escapeHtml(`${baseUrl}/store?category=Men`)}" style="display:block;text-decoration:none;border:1px solid ${design.borderColor};background:${design.surfaceBg};overflow:hidden;">
          <img src="${escapeHtml(worldClothesImg)}" alt="Belvaraw Ready-to-Wear Clothes" style="display:block;width:100%;height:210px;object-fit:cover;border:0;" />
          <div style="padding:14px 16px;">
            <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0A0A0A;">Ready-to-Wear Clothes &rarr;</p>
            <p style="margin:4px 0 0;font-size:12px;color:#475569;">Outerwear, Tees, Denim &amp; Tracksuits</p>
          </div>
        </a>
        <a href="${escapeHtml(`${baseUrl}/store?category=Bags`)}" style="display:block;text-decoration:none;border:1px solid ${design.borderColor};background:${design.surfaceBg};overflow:hidden;">
          <img src="${escapeHtml(worldBagsImg)}" alt="Belvaraw Luxury Bags" style="display:block;width:100%;height:210px;object-fit:cover;border:0;" />
          <div style="padding:14px 16px;">
            <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0A0A0A;">Bags &amp; Leather Goods &rarr;</p>
            <p style="margin:4px 0 0;font-size:12px;color:#475569;">Croc Totes &amp; Weekender Duffles</p>
          </div>
        </a>
        <a href="${escapeHtml(`${baseUrl}/store?category=Shoes`)}" style="display:block;text-decoration:none;border:1px solid ${design.borderColor};background:${design.surfaceBg};overflow:hidden;">
          <img src="${escapeHtml(worldShoesImg)}" alt="Belvaraw Shoes and Footwear" style="display:block;width:100%;height:210px;object-fit:cover;border:0;" />
          <div style="padding:14px 16px;">
            <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0A0A0A;">Shoes &amp; Footwear &rarr;</p>
            <p style="margin:4px 0 0;font-size:12px;color:#475569;">Combat Boots &amp; Low-Top Runners</p>
          </div>
        </a>
        <a href="${escapeHtml(`${baseUrl}/store?category=Accessories`)}" style="display:block;text-decoration:none;border:1px solid ${design.borderColor};background:${design.surfaceBg};overflow:hidden;">
          <img src="${escapeHtml(worldAccessoriesImg)}" alt="Belvaraw Accessories and Headwear" style="display:block;width:100%;height:210px;object-fit:cover;border:0;" />
          <div style="padding:14px 16px;">
            <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0A0A0A;">Accessories &amp; More &rarr;</p>
            <p style="margin:4px 0 0;font-size:12px;color:#475569;">Caps, Bucket Hats &amp; Women&rsquo;s Sets</p>
          </div>
        </a>
      </div>
    </section>

    <!-- Full-Bleed Dual Lookbook Visual Spread (Store Product + Unbranded Studio Accent) -->
    <section style="width:100%;background:#0A0A0A;border-bottom:1px solid #1E293B;">
      <div class="bf-lookbook-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;">
        <a href="${escapeHtml(`${baseUrl}/catalog`)}" style="display:block;text-decoration:none;overflow:hidden;">
          <img
            src="${escapeHtml(lookbookLeftImg)}"
            alt="Belvaraw Raw Fashion Hub Store Product Lookbook 01"
            style="display:block;width:100%;height:clamp(260px,36vh,400px);object-fit:cover;border:0;"
          />
        </a>
        <a href="${escapeHtml(`${baseUrl}/store`)}" style="display:block;text-decoration:none;overflow:hidden;">
          <img
            src="${escapeHtml(lookbookRightImg)}"
            alt="Belvaraw Raw Fashion Hub Editorial Studio Look 02"
            style="display:block;width:100%;height:clamp(260px,36vh,400px);object-fit:cover;border:0;"
          />
        </a>
      </div>
    </section>

    <!-- Studio Editorial Note & Direct Department Directory -->
    <section style="width:100%;padding:36px clamp(16px,4vw,48px);background:${design.surfaceBg};border-bottom:1px solid ${design.borderColor};">
      <div style="background:${design.noteBg};border:1px solid ${design.noteBorder};padding:clamp(22px,3vw,34px);margin-bottom:24px;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${design.accentColor};">
          Store Note &middot; Belvaraw Raw Fashion Hub &middot; ${escapeHtml(design.label)}
        </p>
        <h3 style="margin:0 0 10px;font-family:${design.headingFont};font-size:20px;font-weight:700;color:#0A0A0A;">
          ${escapeHtml(theme.editorialNoteTitle)}
        </h3>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#1E293B;max-width:78ch;">
          ${escapeHtml(editorialNoteBody)}
        </p>
        <a href="${escapeHtml(`${baseUrl}/catalog`)}" style="color:${design.accentColor};font-size:13px;font-weight:700;text-decoration:underline;">
          Explore the Complete Belvaraw Raw Fashion Hub Catalog &rarr;
        </a>
      </div>

      <div>
        <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#475569;">
          Direct Store &amp; Category Links
        </p>
        <div>${departmentLinksHtml}</div>
      </div>
    </section>

    <!-- Full-Width Flagship Footer (Live Synced Studio Address, Phone & Email) -->
    <footer style="width:100%;background:${design.footerBg};padding:36px clamp(16px,4vw,48px);color:${design.footerText};font-size:13px;line-height:1.75;">
      <p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#FFFFFF;">
        Belvaraw Raw Fashion Hub &middot; Client Care &amp; Quick Links
      </p>
      <p style="margin:0 0 18px;">
        ${serviceLinksHtml}
      </p>
      <p style="margin:0 0 6px;color:${design.footerText};opacity:0.9;">
        <strong style="color:#FFFFFF;">Official Website:</strong> <a href="${escapeHtml(baseUrl)}" style="color:${design.mastheadMuted};text-decoration:underline;">${escapeHtml(baseUrl)}</a>
      </p>
      <p style="margin:0 0 6px;color:${design.footerText};opacity:0.9;">
        <strong style="color:#FFFFFF;">Flagship Studio Address:</strong> ${escapeHtml(contact.studioAddress)}, ${escapeHtml(contact.cityCountry)}
      </p>
      <p style="margin:0 0 6px;color:${design.footerText};opacity:0.9;">
        <strong style="color:#FFFFFF;">Contact Us Email:</strong> <a href="mailto:${escapeHtml(contactEmail)}" style="color:${design.mastheadMuted};text-decoration:underline;">${escapeHtml(contactEmail)}</a> &middot; Phone: ${escapeHtml(contact.phone)} &middot; WhatsApp: ${escapeHtml(contact.whatsapp)}
      </p>
      <p style="margin:0 0 6px;color:${design.footerText};opacity:0.9;">
        <strong style="color:#FFFFFF;">Studio Hours:</strong> ${escapeHtml(contact.businessHours)}
      </p>
      <p style="margin:0 0 12px;color:${design.footerText};opacity:0.9;">
        <strong style="color:#FFFFFF;">Localized Pricing:</strong> ${escapeHtml(currencyFooterNote)}
      </p>
      <p style="margin:0 0 18px;color:${design.footerText};opacity:0.9;">
        <strong style="color:#FFFFFF;">Worldwide Dispatch:</strong> ${escapeHtml(contact.shippingOrigin)}
      </p>
      <p style="margin:0;font-size:11px;color:#94A3B8;border-top:1px solid rgba(255,255,255,0.12);padding-top:16px;">
        &copy; 2026 Belvaraw Raw Fashion Hub. All rights reserved. Instagram ${escapeHtml(contact.instagramHandle)} &middot; X ${escapeHtml(contact.twitterHandle)} &middot; TikTok ${escapeHtml(contact.tiktokHandle)}
      </p>
    </footer>
  </div>
</body>
</html>`;

  const textBody = [
    `BELVARAW RAW FASHION HUB (${editionBadge}) — ${theme.label.toUpperCase()}`,
    `Date: ${formattedDate}`,
    `Currency: ${currencyMeta.name} (${currencyMeta.code} ${currencyMeta.symbol})`,
    `Studio Address: ${contact.studioAddress}, ${contact.cityCountry}`,
    `============================================================`,
    ``,
    theme.headline,
    ``,
    theme.introParagraph,
    ``,
    `Editorial Feature Image: ${theme.heroImageUrl}`,
    `Shop Storefront: ${baseUrl}/store`,
    `Browse All Products: ${baseUrl}/catalog`,
    ``,
    `TODAY'S FEATURED EDITIONS, PRODUCT PHOTOS & VITAL INFORMATION`,
    `------------------------------------------------------------`,
    ...featured.flatMap((product, idx) => {
      const totalStock = calculateProductTotalStock(product.sizeStock);
      const availableSizes = ALL_SIZES.filter((sz) => (product.sizeStock[sz] ?? 0) > 0);
      const priceText = formatCurrency(product.price, currency, rates);
      const productUrl = `${baseUrl}/store?category=${encodeURIComponent(
        product.category
      )}&sku=${encodeURIComponent(product.sku)}`;
      const productImgUrl = resolveProductEmailImage(product, baseUrl, idx);
      return [
        `${idx + 1}. ${product.name} (${product.sku})`,
        `   Category: ${product.category} | Collection: ${product.collection}`,
        `   Price: ${priceText} | Stock: ${totalStock} units`,
        `   Available Sizes: ${availableSizes.length > 0 ? availableSizes.join(', ') : 'Waitlist Only'}`,
        `   Colorways: ${product.colors.map((c) => c.name).join(', ')}`,
        `   Photo: ${productImgUrl}`,
        `   Details: ${product.description}`,
        `   Shop Direct: ${productUrl}`,
        ``,
      ];
    }),
    `STUDIO NOTE: ${theme.editorialNoteTitle}`,
    editorialNoteBody,
    ``,
    `STORE & CLIENT SERVICE LINKS`,
    `------------------------------------------------------------`,
    ...links.map((l) => `- ${l.label}: ${l.url}`),
    ``,
    `Official Website: ${baseUrl}`,
    `Product Set View: Set ${productSetNumber} of ${totalProductSets} (${featured.length} products)`,
    `Flagship Studio Address: ${contact.studioAddress}, ${contact.cityCountry}`,
    `Contact Us Email: ${contactEmail}`,
    `Phone: ${contact.phone} | WhatsApp: ${contact.whatsapp}`,
    `Studio Hours: ${contact.businessHours}`,
    `${contact.shippingOrigin}`,
  ].join('\n');

  return {
    campaignDate,
    editionNumber,
    productSetNumber,
    totalProductSets,
    websiteUrl: baseUrl,
    contactEmail,
    themeKey,
    themeLabel: theme.label,
    currency,
    subject,
    preheader,
    featuredProductIds: featured.map((p) => p.id),
    links,
    linkCount: links.length,
    imageCount,
    htmlBody,
    textBody,
  };
}

export interface LocalizedCampaignBatch {
  currency: StoreCurrency;
  recipientEmails: string[];
  subject: string;
  htmlBody: string;
  textBody: string;
  recipientCount: number;
}

/**
 * Generates localized email HTML & plain-text batches for each currency (NGN, USD, GBP)
 * required by subscribed users based on their shopping preferences, delivery info, or account location.
 */
export function composeLocalizedCampaignBatches(params: {
  campaign: DailyEmailCampaign;
  products: Product[];
  storeSettings: StoreSettings;
  storeBaseUrl: string;
  users: RegisteredUser[];
  orders: StoreOrder[];
}): {
  batches: LocalizedCampaignBatch[];
  breakdown: Partial<Record<StoreCurrency, number>>;
  totalRecipients: number;
} {
  const grouped = groupRecipientsByCurrency(
    params.users,
    params.orders,
    params.storeSettings.currency
  );

  const breakdown: Partial<Record<StoreCurrency, number>> = {};
  const batches: LocalizedCampaignBatch[] = grouped.groups.map((group) => {
    breakdown[group.currency] = group.emails.length;
    const composed = composeDailyBrandedEmail({
      products: params.products,
      storeSettings: params.storeSettings,
      dateKey: params.campaign.campaignDate,
      themeKey: params.campaign.themeKey,
      editionNumber: params.campaign.editionNumber ?? 1,
      featuredProductIdsOverride: params.campaign.featuredProductIds,
      subjectOverride: params.campaign.subject,
      storeBaseUrl: params.storeBaseUrl,
      currencyOverride: group.currency,
      currencyNote: 'matched to your account location, delivery destination, or shopping preference',
    });

    return {
      currency: group.currency,
      recipientEmails: group.emails,
      recipientCount: group.emails.length,
      subject: composed.subject,
      htmlBody: composed.htmlBody,
      textBody: composed.textBody,
    };
  });

  return {
    batches,
    breakdown,
    totalRecipients: grouped.totalSubscribed,
  };
}

/**
 * Generates 3 distinct branded emails for the given day, each featuring a fresh rotating
 * set of 5 products (Set N, Set N+1, Set N+2), ready to be sent 1 after the other to Admin.
 */
export function composeThreeDailyBrandedEmails(input: {
  products: Product[];
  storeSettings: StoreSettings;
  dateKey?: string;
  storeBaseUrl?: string;
  salt?: number;
  startProductSetIndex?: number;
}): [ComposedDailyEmailResult, ComposedDailyEmailResult, ComposedDailyEmailResult] {
  const dateKey = input.dateKey || getTodayDateKey();
  const salt = input.salt ?? 0;
  const themes = pickThreeDailyThemeKeys(dateKey, salt);
  const baseSetIndex =
    input.startProductSetIndex !== undefined
      ? input.startProductSetIndex
      : hashSeed(`daily-set-rotation:${dateKey}:${salt}`);

  const first = composeDailyBrandedEmail({
    products: input.products,
    storeSettings: input.storeSettings,
    dateKey,
    themeKey: themes[0],
    editionNumber: 1,
    productSetIndex: baseSetIndex,
    storeBaseUrl: input.storeBaseUrl,
    salt: salt + 11,
  });

  const second = composeDailyBrandedEmail({
    products: input.products,
    storeSettings: input.storeSettings,
    dateKey,
    themeKey: themes[1],
    editionNumber: 2,
    productSetIndex: baseSetIndex + 1,
    storeBaseUrl: input.storeBaseUrl,
    salt: salt + 29,
  });

  const third = composeDailyBrandedEmail({
    products: input.products,
    storeSettings: input.storeSettings,
    dateKey,
    themeKey: themes[2],
    editionNumber: 3,
    productSetIndex: baseSetIndex + 2,
    storeBaseUrl: input.storeBaseUrl,
    salt: salt + 53,
  });

  return [first, second, third];
}

/**
 * Re-renders all pending/unauthorized email campaigns when Admin updates store address, phone,
 * Contact Us email, or Website URL so every pending email automatically reflects the new details everywhere.
 */
export function refreshCampaignsWithStoreSettings(
  campaigns: DailyEmailCampaign[],
  products: Product[],
  storeSettings: StoreSettings,
  storeBaseUrl: string
): DailyEmailCampaign[] {
  return campaigns.map((cmp) => {
    if (cmp.status !== 'pending_authorization') return cmp;
    const rebuilt = composeDailyBrandedEmail({
      products,
      storeSettings,
      dateKey: cmp.campaignDate,
      themeKey: cmp.themeKey,
      editionNumber: cmp.editionNumber ?? 1,
      productSetIndex: cmp.productSetNumber ? cmp.productSetNumber - 1 : undefined,
      featuredProductIdsOverride: cmp.featuredProductIds,
      subjectOverride: cmp.subject,
      storeBaseUrl,
    });
    return {
      ...cmp,
      productSetNumber: rebuilt.productSetNumber,
      totalProductSets: rebuilt.totalProductSets,
      links: rebuilt.links,
      linkCount: rebuilt.linkCount,
      htmlBody: rebuilt.htmlBody,
      textBody: rebuilt.textBody,
    };
  });
}

/**
 * Returns pending campaigns that have not been authorized yet and are due for an automatic admin reminder.
 */
export function getPendingCampaignsNeedingReminder(
  campaigns: DailyEmailCampaign[],
  nowMs: number,
  intervalHours = 4
): DailyEmailCampaign[] {
  const intervalMs = Math.max(1, intervalHours) * 60 * 60 * 1000;
  return campaigns.filter((cmp) => {
    if (cmp.status !== 'pending_authorization') return false;
    const referenceIso = cmp.lastReminderAt || cmp.adminNotifiedAt || cmp.createdAt;
    const refMs = Date.parse(referenceIso);
    if (!Number.isFinite(refMs)) return false;
    return nowMs - refMs >= intervalMs;
  });
}

export type DeleteChallengeWord = 'confirm' | 'delete';

/**
 * Randomly selects either "confirm" or "delete" as the required final confirmation word
 * before permanently deleting all store products.
 */
export function pickDeleteChallengeWord(
  randomFn: () => number = Math.random
): DeleteChallengeWord {
  return randomFn() < 0.5 ? 'confirm' : 'delete';
}

/**
 * Validates that the admin typed the exact randomly selected confirmation word ("confirm" or "delete").
 */
export function matchesDeleteChallengeWord(
  input: string,
  expected: DeleteChallengeWord
): boolean {
  return input.trim().toLowerCase() === expected;
}

export interface UserPurchaseSummary {
  user: RegisteredUser;
  orders: StoreOrder[];
  orderCount: number;
  totalItemsPurchased: number;
  totalSpentUsd: number;
  lastOrderAt: string | null;
}

export function buildUserPurchaseSummaries(
  users: RegisteredUser[],
  orders: StoreOrder[]
): UserPurchaseSummary[] {
  const ordersByEmail = new Map<string, StoreOrder[]>();
  for (const order of orders) {
    const key = order.customerEmail.trim().toLowerCase();
    if (!key) continue;
    const list = ordersByEmail.get(key) ?? [];
    list.push(order);
    ordersByEmail.set(key, list);
  }

  return users.map((user) => {
    const key = user.email.trim().toLowerCase();
    const userOrders = [...(ordersByEmail.get(key) ?? [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const totalSpentUsd = userOrders.reduce(
      (sum, o) => (o.status === 'cancelled' || o.status === 'declined' ? sum : sum + o.total),
      0
    );
    const totalItemsPurchased = userOrders.reduce(
      (sum, o) =>
        o.status === 'cancelled' || o.status === 'declined'
          ? sum
          : sum + o.items.reduce((itemSum, i) => itemSum + i.quantity, 0),
      0
    );

    return {
      user,
      orders: userOrders,
      orderCount: userOrders.length,
      totalItemsPurchased,
      totalSpentUsd,
      lastOrderAt: userOrders[0]?.createdAt ?? null,
    };
  });
}
