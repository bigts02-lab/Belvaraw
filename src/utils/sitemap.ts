import type { Product, StoreCategoryItem } from '../types';
import { matchesCatalogCategory } from './catalogFilter.ts';
import { INFO_PAGES, type InfoPageSlug } from './infoPages.ts';

export type SitemapLinkTarget =
  | { kind: 'view'; view: 'front' | 'home' | 'catalog' | 'reviews' | 'sitemap' | 'account' | 'admin'; category?: string }
  | { kind: 'info'; slug: InfoPageSlug }
  | { kind: 'product'; productId: string }
  | { kind: 'external'; href: string };

export interface SitemapLinkItem {
  id: string;
  label: string;
  path: string;
  description: string;
  badge?: string;
  count?: number;
  target: SitemapLinkTarget;
}

export interface SitemapSection {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  links: SitemapLinkItem[];
}

export interface BuildSitemapOptions {
  products: Product[];
  categories: StoreCategoryItem[];
  includeAdmin?: boolean;
  storeReviewsEnabled?: boolean;
  storeReviewCount?: number;
}

export function isSitemapPath(pathname: string): boolean {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '');
  return normalized === '/sitemap' || normalized === '/site-map';
}

export function isReviewsPath(pathname: string): boolean {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '');
  return normalized === '/reviews' || normalized === '/store-reviews';
}

export function isStoreReviewsEnabled(flag: boolean | undefined): boolean {
  return flag !== false;
}

export function getCatalogPath(category?: string): string {
  const clean = (category || '').trim();
  if (!clean || clean === 'All') return '/catalog';
  return `/catalog?category=${encodeURIComponent(clean)}`;
}

export function buildSitemapSections(options: BuildSitemapOptions): SitemapSection[] {
  const products = Array.isArray(options.products) ? options.products : [];
  const categories = Array.isArray(options.categories) ? options.categories : [];
  const reviewsEnabled = isStoreReviewsEnabled(options.storeReviewsEnabled);
  const storeReviewCount =
    typeof options.storeReviewCount === 'number' && options.storeReviewCount >= 0
      ? options.storeReviewCount
      : undefined;

  const mainLinks: SitemapLinkItem[] = [
    {
      id: 'page-front',
      label: 'Welcome & Campaign Cover',
      path: '/',
      description: 'Full-screen Belvaraw Raw Fashion Hub editorial entry and campaign showcase.',
      target: { kind: 'view', view: 'front' },
    },
    {
      id: 'page-store',
      label: 'Storefront Home',
      path: '/store',
      description: 'Featured arrivals, curated collections, and seasonal lookbook highlights.',
      target: { kind: 'view', view: 'home' },
    },
    {
      id: 'page-catalog',
      label: 'All Products Catalog',
      path: '/catalog',
      description: 'Browse every active Belvaraw clothing, footwear, bag, and accessory release.',
      count: products.length,
      target: { kind: 'view', view: 'catalog', category: 'All' },
    },
  ];

  if (reviewsEnabled) {
    mainLinks.push({
      id: 'page-reviews',
      label: 'Store Reviews & Ratings',
      path: '/reviews',
      description: 'Dedicated client impressions and verified star ratings for Belvaraw Raw Fashion Hub.',
      count: storeReviewCount,
      target: { kind: 'view', view: 'reviews' },
    });
  }

  mainLinks.push(
    {
      id: 'page-account',
      label: 'My Account & Order History',
      path: '/account',
      description: 'View order history, saved shipping addresses, and notification preferences.',
      target: { kind: 'view', view: 'account' },
    },
    {
      id: 'page-sitemap',
      label: 'Site Map Directory',
      path: '/sitemap',
      description: 'Complete interactive map of every page, department, product, and policy.',
      target: { kind: 'view', view: 'sitemap' },
    }
  );

  if (options.includeAdmin) {
    mainLinks.push({
      id: 'page-admin',
      label: 'Admin Console',
      path: '/admin',
      description: 'Manage inventory, orders, store reviews display, campaigns, and store settings.',
      target: { kind: 'view', view: 'admin' },
    });
  }

  // Top-level departments + visible managed categories
  const topDepartments: Array<{ slug: string; label: string; description: string }> = [
    { slug: 'Men', label: 'Men', description: 'Menswear hoodies, tees, jeans, jackets, and tracksuits.' },
    { slug: 'Women', label: 'Women', description: 'Womenswear blazers, knitwear, and two-piece sets.' },
    { slug: 'Bags', label: 'Bags & Leather Goods', description: 'Structured work totes and weekend travel duffles.' },
    { slug: 'Shoes', label: 'Shoes & Footwear', description: 'Everyday leather sneakers and lace-up boots.' },
    { slug: 'Accessories', label: 'Accessories', description: 'Caps, headwear, and finishing studio essentials.' },
  ];

  const seenCategorySlugs = new Set<string>();
  const departmentLinks: SitemapLinkItem[] = [];

  for (const dept of topDepartments) {
    seenCategorySlugs.add(dept.slug.toLowerCase());
    const matchCount = products.filter((p) =>
      matchesCatalogCategory(p, dept.slug, categories)
    ).length;
    departmentLinks.push({
      id: `dept-${dept.slug.toLowerCase()}`,
      label: dept.label,
      path: getCatalogPath(dept.slug),
      description: dept.description,
      count: matchCount,
      target: { kind: 'view', view: 'catalog', category: dept.slug },
    });
  }

  const visibleManagedCategories = categories
    .filter((c) => c && !c.hidden && typeof c.slug === 'string' && c.slug.trim().length > 0)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  for (const cat of visibleManagedCategories) {
    const key = cat.slug.toLowerCase();
    if (seenCategorySlugs.has(key)) continue;
    seenCategorySlugs.add(key);
    const matchCount = products.filter((p) =>
      matchesCatalogCategory(p, cat.slug, categories)
    ).length;
    const deptTitle =
      cat.department === 'men'
        ? 'Men'
        : cat.department === 'women'
          ? 'Women'
          : 'Accessories';
    departmentLinks.push({
      id: `cat-${cat.id}`,
      label: `${deptTitle} · ${cat.label}`,
      path: getCatalogPath(cat.slug),
      description: `Shop ${cat.label} in the ${deptTitle} department.`,
      count: matchCount,
      target: { kind: 'view', view: 'catalog', category: cat.slug },
    });
  }

  // Live Catalog Products
  const productLinks: SitemapLinkItem[] = products.map((product) => ({
    id: `prod-${product.id}`,
    label: product.name,
    path: `/product/${encodeURIComponent(product.id)}`,
    description: `${product.collection || product.category} · SKU ${product.sku}`,
    badge: product.category,
    target: { kind: 'product', productId: product.id },
  }));

  // Client Care pages
  const clientCareDescriptions: Record<string, string> = {
    'track-order': 'Look up live dispatch status using your order number or email.',
    shipping: 'Worldwide DHL & FedEx Express delivery timelines and complimentary thresholds.',
    returns: '14-day unworn return, size exchange, and refund terms.',
    'size-guide': 'Detailed S – 3XL chest, length, and shoulder fit measurements.',
    authenticity: 'Quality inspection standards and leather, knitwear, and cotton care.',
  };

  const clientCareLinks: SitemapLinkItem[] = INFO_PAGES.filter(
    (p) => p.group === 'Client Care'
  ).map((p) => ({
    id: `info-${p.slug}`,
    label: p.label,
    path: p.path,
    description: clientCareDescriptions[p.slug] || p.label,
    target: { kind: 'info', slug: p.slug },
  }));

  // Brand, Studio & Legal + XML Sitemap
  const brandLegalDescriptions: Record<string, string> = {
    about: 'Our flagship studio story in Lagos, Nigeria and global quality standards.',
    contact: 'Studio address, WhatsApp & phone support, business hours, and inquiry form.',
    privacy: 'How customer personal data, order info, and payments are protected.',
    terms: 'Storefront conditions, multi-currency pricing, and order fulfillment terms.',
  };

  const brandLegalLinks: SitemapLinkItem[] = INFO_PAGES.filter(
    (p) => p.group === 'Brand & Studio' || p.group === 'Legal'
  ).map((p) => ({
    id: `info-${p.slug}`,
    label: p.label,
    path: p.path,
    description: brandLegalDescriptions[p.slug] || p.label,
    target: { kind: 'info', slug: p.slug },
  }));

  brandLegalLinks.push(
    {
      id: 'seo-sitemap-xml',
      label: 'XML Sitemap (Search Engines)',
      path: '/sitemap.xml',
      description: 'Machine-readable Sitemap 0.9 XML index of public storefront pages.',
      target: { kind: 'external', href: '/sitemap.xml' },
    },
    {
      id: 'seo-robots-txt',
      label: 'Robots.txt Index Policy',
      path: '/robots.txt',
      description: 'Crawler index directives referencing the live XML sitemap.',
      target: { kind: 'external', href: '/robots.txt' },
    }
  );

  return [
    {
      id: 'main',
      eyebrow: '01 · Core Pages',
      title: 'Storefront & Navigation',
      description: 'Primary entry points, featured storefront, account hub, and store reviews.',
      links: mainLinks,
    },
    {
      id: 'departments',
      eyebrow: '02 · Collections',
      title: 'Departments & Categories',
      description: 'Direct links into every visible department and clothing category.',
      links: departmentLinks,
    },
    {
      id: 'products',
      eyebrow: '03 · Live Catalog',
      title: 'Products Directory',
      description:
        products.length > 0
          ? 'Direct links to every currently listed Belvaraw product page.'
          : 'New products will appear here automatically as soon as they are published.',
      links: productLinks,
    },
    {
      id: 'client-care',
      eyebrow: '04 · Client Care',
      title: 'Shipping, Fit & Order Support',
      description: 'Live order tracking, international shipping, sizing, care, and returns.',
      links: clientCareLinks,
    },
    {
      id: 'brand-legal',
      eyebrow: '05 · House & Policies',
      title: 'Brand, Studio & Legal',
      description: 'About Belvaraw, studio contact channels, legal terms, and XML index.',
      links: brandLegalLinks,
    },
  ];
}

export function filterSitemapSections(
  sections: SitemapSection[],
  query: string
): SitemapSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  return sections
    .map((section) => ({
      ...section,
      links: section.links.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.path.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.badge && item.badge.toLowerCase().includes(q))
      ),
    }))
    .filter((section) => section.links.length > 0);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface BuildXmlSitemapOptions {
  baseUrl: string;
  products: Product[];
  categories: StoreCategoryItem[];
  storeReviewsEnabled?: boolean;
  lastmod?: string;
}

export function buildXmlSitemap(options: BuildXmlSitemapOptions): string {
  const cleanBase = options.baseUrl.trim().replace(/\/+$/, '') || 'https://belvaraw.com';
  const lastmod = (options.lastmod || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const reviewsEnabled = isStoreReviewsEnabled(options.storeReviewsEnabled);

  const entries: Array<{ path: string; changefreq: string; priority: string }> = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/store', changefreq: 'daily', priority: '0.95' },
    { path: '/catalog', changefreq: 'daily', priority: '0.9' },
    { path: '/sitemap', changefreq: 'weekly', priority: '0.6' },
  ];

  if (reviewsEnabled) {
    entries.push({ path: '/reviews', changefreq: 'daily', priority: '0.8' });
  }

  const seen = new Set<string>(entries.map((e) => e.path));

  const departmentSlugs = ['Men', 'Women', 'Bags', 'Shoes', 'Accessories'];
  for (const slug of departmentSlugs) {
    const p = getCatalogPath(slug);
    if (!seen.has(p)) {
      seen.add(p);
      entries.push({ path: p, changefreq: 'daily', priority: '0.8' });
    }
  }

  for (const cat of options.categories || []) {
    if (!cat || cat.hidden || !cat.slug) continue;
    const p = getCatalogPath(cat.slug);
    if (!seen.has(p)) {
      seen.add(p);
      entries.push({ path: p, changefreq: 'weekly', priority: '0.7' });
    }
  }

  for (const product of options.products || []) {
    if (!product?.id) continue;
    const p = `/product/${encodeURIComponent(product.id)}`;
    if (!seen.has(p)) {
      seen.add(p);
      entries.push({ path: p, changefreq: 'daily', priority: '0.85' });
    }
  }

  for (const info of INFO_PAGES) {
    if (!seen.has(info.path)) {
      seen.add(info.path);
      entries.push({
        path: info.path,
        changefreq: 'monthly',
        priority: info.group === 'Legal' ? '0.4' : '0.65',
      });
    }
  }

  const urlNodes = entries
    .map((entry) => {
      const loc = `${cleanBase}${entry.path}`;
      return [
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
}

export function buildRobotsTxt(baseUrl: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '') || 'https://belvaraw.com';
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${cleanBase}/sitemap.xml`,
    '',
  ].join('\n');
}
