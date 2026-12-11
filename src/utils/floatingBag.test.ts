import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product, StoreSettings } from '../types';
import {
  advanceFloatingBagTap,
  applyStoreDiscountCode,
  clampFloatingPosition,
  FLOATING_BAG_SURPRISE_CLICKS,
  getDefaultFloatingPosition,
  isDragGesture,
  normalizeStoreDiscountConfig,
  resolveAvailableStoreDiscount,
} from './floatingBag';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    sku: 'BEL-001',
    name: 'Heavyweight Atelier Hoodie',
    category: 'Tops',
    collection: 'AW26',
    price: 120,
    costPrice: 50,
    description: 'Heavyweight cotton hoodie',
    artworkType: 'photo',
    images: ['/img/hoodie.jpg'],
    colors: [{ name: 'Obsidian', hex: '#111111' }],
    sizes: ['S', 'M', 'L'],
    sizeStock: { S: 5, M: 5, L: 5, XL: 0, '2XL': 0, '3XL': 0 },
    lowStockThreshold: 3,
    featured: true,
    unitsSold: 10,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeSettings(
  storeDiscount?: StoreSettings['contact']['storeDiscount']
): Pick<StoreSettings, 'contact'> {
  return {
    contact: {
      email: 'rawmarket360@gmail.com',
      phone: '+234 800 000 0000',
      whatsapp: '+234 800 000 0000',
      studioAddress: '14 Admiralty Way',
      cityCountry: 'Lagos, Nigeria',
      businessHours: 'Mon-Sat',
      shippingOrigin: 'Lagos',
      instagramHandle: '@belvaraw',
      twitterHandle: '@belvaraw',
      tiktokHandle: '@belvaraw',
      storeDiscount,
    },
  };
}

test('clampFloatingPosition keeps widget strictly inside desktop and mobile viewports', () => {
  const widget = { width: 148, height: 54 };
  const clampedNegative = clampFloatingPosition({ x: -120, y: -40 }, { width: 390, height: 844 }, widget, 16);
  assert.deepEqual(clampedNegative, { x: 16, y: 16 });

  const clampedOverflow = clampFloatingPosition({ x: 9999, y: 9999 }, { width: 390, height: 844 }, widget, 16);
  assert.deepEqual(clampedOverflow, { x: 390 - 148 - 16, y: 844 - 54 - 16 });

  const defPos = getDefaultFloatingPosition({ width: 1440, height: 900 }, widget, 22);
  assert.deepEqual(defPos, { x: 1440 - 148 - 22, y: 900 - 54 - 22 });
});

test('isDragGesture distinguishes click jitter from intentional drag movement', () => {
  assert.equal(isDragGesture({ x: 100, y: 100 }, { x: 103, y: 102 }), false);
  assert.equal(isDragGesture({ x: 100, y: 100 }, { x: 108, y: 100 }), true);
  assert.equal(isDragGesture({ x: 100, y: 100 }, { x: 100, y: 107 }), true);
});

test('advanceFloatingBagTap triggers surprise popup on the 7th click (within 6-8 clicks) and resets counter', () => {
  assert.ok(FLOATING_BAG_SURPRISE_CLICKS >= 6 && FLOATING_BAG_SURPRISE_CLICKS <= 8);
  let count = 0;
  for (let i = 1; i < FLOATING_BAG_SURPRISE_CLICKS; i += 1) {
    const res = advanceFloatingBagTap(count);
    assert.equal(res.triggeredSurprise, false);
    assert.equal(res.nextCount, i);
    count = res.nextCount;
  }

  const triggerRes = advanceFloatingBagTap(count);
  assert.equal(triggerRes.triggeredSurprise, true);
  assert.equal(triggerRes.nextCount, 0);
  assert.equal(triggerRes.remainingClicks, 0);
  assert.equal(triggerRes.progress, 1);
});

test('resolveAvailableStoreDiscount returns try again later when no discount code or product sale exists', () => {
  const res = resolveAvailableStoreDiscount(makeSettings(undefined), [makeProduct()]);
  assert.equal(res.available, false);
  assert.equal(res.source, 'none');
  assert.match(res.message, /try again later/i);
  assert.match(res.message, /no discount code/i);
});

test('resolveAvailableStoreDiscount returns configured store discount code when enabled by admin', () => {
  const res = resolveAvailableStoreDiscount(
    makeSettings({
      enabled: true,
      code: ' belvaraw20 ',
      percentOff: 20,
      label: 'VIP Surprise Drop',
    }),
    [makeProduct()]
  );

  assert.equal(res.available, true);
  assert.equal(res.source, 'code');
  assert.equal(res.code, 'BELVARAW20');
  assert.equal(res.percentOff, 20);
  assert.match(res.message, /BELVARAW20/);
});

test('resolveAvailableStoreDiscount surfaces active product markdowns when no promo code is enabled', () => {
  const res = resolveAvailableStoreDiscount(makeSettings({ enabled: false, code: '', percentOff: 10 }), [
    makeProduct({ id: 'p1', name: 'Tailored Trench', discountPercent: 25, price: 150, originalPrice: 200 }),
    makeProduct({ id: 'p2', name: 'Basic Tee', discountPercent: 0 }),
  ]);

  assert.equal(res.available, true);
  assert.equal(res.source, 'product_sale');
  assert.equal(res.percentOff, 25);
  assert.equal(res.discountedProducts.length, 1);
  assert.equal(res.discountedProducts[0].name, 'Tailored Trench');
});

test('normalizeStoreDiscountConfig sanitizes code and clamps percentOff safely', () => {
  const clean = normalizeStoreDiscountConfig({
    enabled: true,
    code: 'raw drop! 15',
    percentOff: 140,
  });
  assert.equal(clean.code, 'RAWDROP15');
  assert.equal(clean.percentOff, 90);
  assert.equal(clean.enabled, true);

  const disabledShort = normalizeStoreDiscountConfig({
    enabled: true,
    code: 'AB',
    percentOff: 15,
  });
  assert.equal(disabledShort.enabled, false);
});

test('applyStoreDiscountCode validates active code case-insensitively and rejects wrong or inactive codes', () => {
  const activeCfg = { enabled: true, code: 'BELVA15', percentOff: 15 };
  const ok = applyStoreDiscountCode('belva15', 200, activeCfg);
  assert.equal(ok.valid, true);
  assert.equal(ok.discountAmount, 30);
  assert.equal(ok.code, 'BELVA15');

  const wrong = applyStoreDiscountCode('FAKE99', 200, activeCfg);
  assert.equal(wrong.valid, false);
  assert.equal(wrong.discountAmount, 0);

  const none = applyStoreDiscountCode('BELVA15', 200, { enabled: false, code: '', percentOff: 15 });
  assert.equal(none.valid, false);
  assert.match(none.error || '', /try again later/i);
});
