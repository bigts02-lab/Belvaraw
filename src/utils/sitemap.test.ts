import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STORE_CATEGORIES, INITIAL_PRODUCTS } from '../data/catalog';
import {
  buildRobotsTxt,
  buildSitemapSections,
  buildXmlSitemap,
  filterSitemapSections,
  isReviewsPath,
  isSitemapPath,
  isStoreReviewsEnabled,
} from './sitemap';

test('path matchers recognize sitemap and reviews routes cleanly', () => {
  assert.equal(isSitemapPath('/sitemap'), true);
  assert.equal(isSitemapPath('/sitemap/'), true);
  assert.equal(isSitemapPath('/site-map'), true);
  assert.equal(isSitemapPath('/store'), false);

  assert.equal(isReviewsPath('/reviews'), true);
  assert.equal(isReviewsPath('/reviews/'), true);
  assert.equal(isReviewsPath('/store-reviews'), true);
  assert.equal(isReviewsPath('/catalog'), false);
});

test('isStoreReviewsEnabled defaults to true and respects explicit false', () => {
  assert.equal(isStoreReviewsEnabled(undefined), true);
  assert.equal(isStoreReviewsEnabled(true), true);
  assert.equal(isStoreReviewsEnabled(false), false);
});

test('buildSitemapSections connects all core pages, info pages, categories, and live products', () => {
  const sections = buildSitemapSections({
    products: INITIAL_PRODUCTS,
    categories: DEFAULT_STORE_CATEGORIES,
    includeAdmin: false,
    storeReviewsEnabled: true,
    storeReviewCount: 4,
  });

  const allPaths = sections.flatMap((s) => s.links.map((l) => l.path));

  assert.ok(allPaths.includes('/'));
  assert.ok(allPaths.includes('/store'));
  assert.ok(allPaths.includes('/catalog'));
  assert.ok(allPaths.includes('/reviews'));
  assert.ok(allPaths.includes('/account'));
  assert.ok(allPaths.includes('/sitemap'));
  assert.ok(allPaths.includes('/track-order'));
  assert.ok(allPaths.includes('/shipping'));
  assert.ok(allPaths.includes('/returns'));
  assert.ok(allPaths.includes('/size-guide'));
  assert.ok(allPaths.includes('/authenticity'));
  assert.ok(allPaths.includes('/about'));
  assert.ok(allPaths.includes('/contact'));
  assert.ok(allPaths.includes('/privacy'));
  assert.ok(allPaths.includes('/terms'));
  assert.ok(allPaths.includes('/sitemap.xml'));
  assert.ok(allPaths.includes('/robots.txt'));
  assert.ok(allPaths.includes('/product/belvaraw-wild-at-heart-jacket'));
  assert.equal(allPaths.includes('/admin'), false);
});

test('buildSitemapSections omits Store Reviews when disabled by admin and hides hidden categories', () => {
  const categoriesWithHidden = [
    ...DEFAULT_STORE_CATEGORIES,
    {
      id: 'cat-secret',
      label: 'Hidden Drop',
      slug: 'SecretDrop',
      department: 'men' as const,
      hidden: true,
      order: 99,
    },
  ];
  const sections = buildSitemapSections({
    products: INITIAL_PRODUCTS,
    categories: categoriesWithHidden,
    includeAdmin: true,
    storeReviewsEnabled: false,
  });

  const allPaths = sections.flatMap((s) => s.links.map((l) => l.path));
  assert.equal(allPaths.includes('/reviews'), false);
  assert.equal(allPaths.includes('/admin'), true);
  assert.equal(allPaths.some((p) => p.includes('SecretDrop')), false);
});

test('filterSitemapSections narrows links across labels, paths, and descriptions', () => {
  const sections = buildSitemapSections({
    products: INITIAL_PRODUCTS,
    categories: DEFAULT_STORE_CATEGORIES,
    storeReviewsEnabled: true,
  });

  const filtered = filterSitemapSections(sections, 'Wild at Heart');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'products');
  assert.equal(filtered[0].links[0].label, 'WILD AT HEART');
});

test('buildXmlSitemap emits valid XML with escaped query links and respects storeReviewsEnabled', () => {
  const xmlEnabled = buildXmlSitemap({
    baseUrl: 'https://belvaraw.com/',
    products: INITIAL_PRODUCTS,
    categories: DEFAULT_STORE_CATEGORIES,
    storeReviewsEnabled: true,
    lastmod: '2026-12-09',
  });

  assert.ok(xmlEnabled.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xmlEnabled.includes('<loc>https://belvaraw.com/store</loc>'));
  assert.ok(xmlEnabled.includes('<loc>https://belvaraw.com/reviews</loc>'));
  assert.ok(xmlEnabled.includes('<loc>https://belvaraw.com/sitemap</loc>'));
  assert.ok(xmlEnabled.includes('<loc>https://belvaraw.com/product/belvaraw-wild-at-heart-jacket</loc>'));
  assert.ok(xmlEnabled.includes('<loc>https://belvaraw.com/catalog?category=Men</loc>'));

  const xmlDisabled = buildXmlSitemap({
    baseUrl: 'https://belvaraw.com',
    products: INITIAL_PRODUCTS,
    categories: DEFAULT_STORE_CATEGORIES,
    storeReviewsEnabled: false,
    lastmod: '2026-12-09',
  });
  assert.equal(xmlDisabled.includes('/reviews</loc>'), false);
});

test('buildRobotsTxt points crawlers to live sitemap.xml and disallows /admin', () => {
  const txt = buildRobotsTxt('https://belvaraw.com/');
  assert.ok(txt.includes('User-agent: *'));
  assert.ok(txt.includes('Disallow: /admin'));
  assert.ok(txt.includes('Sitemap: https://belvaraw.com/sitemap.xml'));
});
