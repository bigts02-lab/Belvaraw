import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_SAMPLE_PRODUCTS } from './testFixtures';
import { applyOrderStockDeduction, calculateProductTotalStock } from './inventoryLogic';
import {
  computeReviewStats,
  formatReviewDateTime,
  generateRealisticReviews,
  isAllowedProductImageSrc,
  sanitizeOptionalProductUrl,
  validateReviewInput,
} from './reviewsLogic';

test('validateReviewInput validates required fields and 1-5 integer star ratings', () => {
  assert.equal(
    validateReviewInput({
      authorName: 'Chidi Okonkwo',
      location: 'Lagos, Nigeria',
      rating: 5,
      comment: 'Heavyweight cut and clean delivery.',
    }).valid,
    true
  );

  assert.equal(
    validateReviewInput({
      authorName: 'A',
      location: 'Lagos, Nigeria',
      rating: 5,
      comment: 'Great quality piece.',
    }).valid,
    false
  );

  assert.equal(
    validateReviewInput({
      authorName: 'Tunde Bello',
      location: 'London, UK',
      rating: 6,
      comment: 'Great quality piece.',
    }).valid,
    false
  );

  assert.equal(
    validateReviewInput({
      authorName: 'Tunde Bello',
      location: 'London, UK',
      rating: 0,
      comment: 'Great quality piece.',
    }).valid,
    false
  );
});

test('computeReviewStats computes accurate average rating and star distribution', () => {
  const empty = computeReviewStats([]);
  assert.equal(empty.count, 0);
  assert.equal(empty.averageRating, 0);

  const stats = computeReviewStats([
    {
      id: 'r1',
      scope: 'store',
      authorName: 'Ngozi Eze',
      location: 'Abuja, Nigeria',
      rating: 5,
      comment: 'Superb quality.',
      createdAt: '2026-11-20T10:00:00.000Z',
    },
    {
      id: 'r2',
      scope: 'store',
      authorName: 'Marcus Reid',
      location: 'London, United Kingdom',
      rating: 4,
      comment: 'Fast shipping and neat packaging.',
      createdAt: '2026-11-21T14:30:00.000Z',
    },
  ]);

  assert.equal(stats.count, 2);
  assert.equal(stats.averageRating, 4.5);
  assert.equal(stats.distribution[5], 1);
  assert.equal(stats.distribution[4], 1);
  assert.equal(stats.distribution[3], 0);
});

test('generateRealisticReviews produces natural customer reviews with date/time/location and zero admin markers', () => {
  const sampleProduct = TEST_SAMPLE_PRODUCTS[0];
  const reviews = generateRealisticReviews({
    scope: 'product',
    product: sampleProduct,
    count: 4,
    minRating: 4,
    maxRating: 5,
    now: new Date('2026-12-06T12:00:00.000Z'),
    seedOffset: 42,
  });

  assert.equal(reviews.length, 4);
  for (const rev of reviews) {
    assert.equal(rev.scope, 'product');
    assert.equal(rev.productId, sampleProduct.id);
    assert.ok(rev.authorName.trim().length >= 3);
    assert.ok(rev.location.includes(','));
    assert.ok(rev.rating >= 4 && rev.rating <= 5);
    assert.ok(!Number.isNaN(Date.parse(rev.createdAt)));
    assert.ok(formatReviewDateTime(rev.createdAt).includes('·'));
    // Ensure NO admin/generated keys exist on the review object
    const keys = Object.keys(rev);
    assert.equal(keys.some((k) => /admin|generated|fake|source/i.test(k)), false);
  }
});

test('sanitizeOptionalProductUrl allows optional empty or http(s) URLs and rejects unsafe schemes', () => {
  assert.deepEqual(sanitizeOptionalProductUrl(''), { ok: true, url: undefined });
  assert.deepEqual(sanitizeOptionalProductUrl('   '), { ok: true, url: undefined });

  const valid = sanitizeOptionalProductUrl('https://belvaraw.com/editions/jacket-01');
  assert.equal(valid.ok, true);
  assert.equal(valid.url, 'https://belvaraw.com/editions/jacket-01');

  const xss = sanitizeOptionalProductUrl('javascript:alert(1)');
  assert.equal(xss.ok, false);

  const malformed = sanitizeOptionalProductUrl('not-a-valid-link');
  assert.equal(malformed.ok, false);
});

test('isAllowedProductImageSrc accepts https, /assets/, and safe base64 device images only', () => {
  assert.equal(isAllowedProductImageSrc('/assets/products/jacket.png'), true);
  assert.equal(isAllowedProductImageSrc('https://cdn.example.com/photo.jpg'), true);
  assert.equal(isAllowedProductImageSrc('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isAllowedProductImageSrc('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
  assert.equal(isAllowedProductImageSrc('javascript:alert(1)'), false);
});

test('sold-out products remain in catalog with 0 stock after purchase instead of being removed', () => {
  const product = TEST_SAMPLE_PRODUCTS[0];
  const zeroedProduct = {
    ...product,
    sizeStock: { S: 1, M: 0, L: 0, XL: 0, '2XL': 0, '3XL': 0 },
  };
  const result = applyOrderStockDeduction(
    [zeroedProduct],
    [
      {
        id: `${product.id}::Black::S`,
        productId: product.id,
        sku: product.sku,
        name: product.name,
        price: product.price,
        color: 'Black',
        colorHex: '#111111',
        size: 'S',
        quantity: 1,
        artworkType: product.artworkType,
      },
    ],
    5
  );

  assert.equal(result.insufficientItems.length, 0);
  assert.equal(result.updatedProducts.length, 1);
  assert.equal(result.updatedProducts[0].id, product.id);
  assert.equal(calculateProductTotalStock(result.updatedProducts[0].sizeStock), 0);
});
