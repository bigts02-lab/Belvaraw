import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  EDITORIAL_IMAGES,
  INITIAL_PRODUCTS,
  LEGACY_FAKE_SEED_PRODUCT_IDS,
} from '../data/catalog';
import type { Product } from '../types';
import {
  hasLegacyFakeSeedProducts,
  isLegacyFakeSeedProduct,
  needsCatalogCloudSync,
  reconcileRealCatalogProducts,
} from './catalogReconcile';
import { formatCurrency, DEFAULT_EXCHANGE_RATES } from './inventoryLogic';
import { matchesCatalogCategory } from './catalogFilter';
import { TEST_SAMPLE_PRODUCTS } from './testFixtures';

test('Every image referenced by EDITORIAL_IMAGES exists on disk', () => {
  const projectRoot = process.cwd();

  for (const [key, relPath] of Object.entries(EDITORIAL_IMAGES)) {
    assert.ok(
      relPath.startsWith('/src/assets/images/'),
      `EDITORIAL_IMAGES.${key} must point to a local verified asset`
    );
    const fullPath = path.join(projectRoot, relPath.replace(/^\//, ''));
    assert.equal(
      fs.existsSync(fullPath),
      true,
      `Missing image file for EDITORIAL_IMAGES.${key}: ${relPath}`
    );
  }
});

test('INITIAL_PRODUCTS contains the real WILD AT HEART jacket with exact ₦254,000 pricing and all 7 photos on disk', () => {
  const projectRoot = process.cwd();
  assert.equal(INITIAL_PRODUCTS.length, 1);
  assert.equal(hasLegacyFakeSeedProducts(INITIAL_PRODUCTS), false);

  const wildAtHeart = INITIAL_PRODUCTS[0];
  assert.equal(wildAtHeart.id, 'belvaraw-wild-at-heart-jacket');
  assert.equal(wildAtHeart.name, 'WILD AT HEART');
  assert.equal(wildAtHeart.category, 'Outerwear');
  assert.equal(wildAtHeart.collection, 'Men Jackets');
  assert.equal(formatCurrency(wildAtHeart.price, 'NGN', DEFAULT_EXCHANGE_RATES), '₦254,000');
  assert.equal(wildAtHeart.images.length, 7);

  for (const imgPath of wildAtHeart.images) {
    assert.ok(imgPath.startsWith('/assets/aistudio/'), `Expected user asset path: ${imgPath}`);
    const fullPath = path.join(projectRoot, 'public', imgPath.replace(/^\//, ''));
    assert.equal(fs.existsSync(fullPath), true, `Missing product photo on disk: ${fullPath}`);
  }

  // Matches All, Men, Jackets, Men Jackets, and Outerwear catalog filters
  assert.equal(matchesCatalogCategory(wildAtHeart, 'All'), true);
  assert.equal(matchesCatalogCategory(wildAtHeart, 'Men'), true);
  assert.equal(matchesCatalogCategory(wildAtHeart, 'Outerwear'), true);
  assert.equal(matchesCatalogCategory(wildAtHeart, 'Jackets'), true);
  assert.equal(matchesCatalogCategory(wildAtHeart, 'Men Jackets'), true);
});

test('reconcileRealCatalogProducts purges all legacy & retired starter seed products while preserving WILD AT HEART and custom owner products', () => {
  const baseSample = TEST_SAMPLE_PRODUCTS[0];

  const fakeLegacySvgItem: Product = {
    ...baseSample,
    id: 'rfh-disciples-sleeveless-tee',
    name: 'RFH DISCIPLES SLEEVELESS TEE',
    artworkType: 'sleeveless_tee',
    images: [],
  };

  const retiredArchitecturalBoot: Product = {
    ...baseSample,
    id: 'belvaraw-architectural-combat-boot',
    name: 'BELVARAW ARCHITECTURAL COMBAT BOOT',
    artworkType: 'photo',
    images: ['/src/assets/images/belvaraw_combat_boot_1796469041027.jpg'],
  };

  const retiredStarterHoodie: Product = {
    ...baseSample,
    id: 'belvaraw-heavyweight-hoodie',
    name: 'Heavyweight Washed Cotton Hoodie',
    artworkType: 'photo',
    images: [EDITORIAL_IMAGES.heavyweightHoodie],
  };

  const customOwnerProduct: Product = {
    ...baseSample,
    id: 'owner-custom-jacket-1',
    sku: 'OWN-001',
    name: 'Custom Owner Suede Jacket',
    description: 'Added manually by the store owner.',
    images: ['https://example.com/custom-suede-jacket.jpg'],
  };

  assert.equal(LEGACY_FAKE_SEED_PRODUCT_IDS.has('belvaraw-heavyweight-hoodie'), true);
  assert.equal(isLegacyFakeSeedProduct(fakeLegacySvgItem), true);
  assert.equal(isLegacyFakeSeedProduct(retiredArchitecturalBoot), true);
  assert.equal(isLegacyFakeSeedProduct(retiredStarterHoodie), true);
  assert.equal(isLegacyFakeSeedProduct(customOwnerProduct), false);

  // When only starter/legacy products exist, reconciliation removes them and restores real INITIAL_PRODUCTS (WILD AT HEART)
  const onlyStarterDocs = [fakeLegacySvgItem, retiredArchitecturalBoot, retiredStarterHoodie];
  const syncedCatalog = reconcileRealCatalogProducts(onlyStarterDocs, INITIAL_PRODUCTS, {
    catalogClearedByAdmin: false,
  });
  assert.equal(syncedCatalog.length, 1);
  assert.equal(syncedCatalog[0].id, 'belvaraw-wild-at-heart-jacket');
  assert.equal(needsCatalogCloudSync(onlyStarterDocs, syncedCatalog), true);

  // When custom owner products exist alongside starter products, starter products are purged while real + custom owner products remain
  const mixedDocs = [...onlyStarterDocs, customOwnerProduct];
  const reconciled = reconcileRealCatalogProducts(mixedDocs, INITIAL_PRODUCTS, {
    catalogClearedByAdmin: false,
  });
  assert.equal(reconciled.length, 2);
  assert.ok(reconciled.some((p) => p.id === 'belvaraw-wild-at-heart-jacket'));
  assert.ok(reconciled.some((p) => p.id === customOwnerProduct.id));
  assert.equal(needsCatalogCloudSync(mixedDocs, reconciled), true);
  assert.equal(needsCatalogCloudSync(reconciled, reconciled), false);
});

test('reconcileRealCatalogProducts respects catalogClearedByAdmin while still removing legacy starter items', () => {
  const baseSample = TEST_SAMPLE_PRODUCTS[0];
  const fakeLegacyItem: Product = {
    ...baseSample,
    id: 'rfh-panel-cap',
    name: 'RFH PANEL CAP',
    artworkType: 'panel_cap',
    images: [],
  };
  const customOwnerProduct: Product = {
    ...baseSample,
    id: 'owner-only-item',
    name: 'Owner Only Shirt',
    images: ['https://example.com/owner-shirt.jpg'],
  };

  const reconciled = reconcileRealCatalogProducts(
    [fakeLegacyItem, customOwnerProduct],
    INITIAL_PRODUCTS,
    { catalogClearedByAdmin: true }
  );

  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].id, 'owner-only-item');
});

test('normalizeProductRecord safely repairs partial/corrupted cached products and drops invalid entries', async () => {
  const { normalizeProductRecord } = await import('./catalogReconcile');

  assert.equal(normalizeProductRecord(null), null);
  assert.equal(normalizeProductRecord({ id: '', name: 'Broken' }), null);
  assert.equal(normalizeProductRecord({ id: 'missing-name' }), null);

  const partial = normalizeProductRecord({
    id: 'partial-jacket',
    name: 'Partial Jacket',
    price: 'not-a-number',
    colors: [],
    sizeStock: null,
    images: ['', '/assets/aistudio/test.jpeg', 42],
    serverUpdatedAt: { seconds: 1700000000, nanoseconds: 0 },
  });

  assert.ok(partial);
  assert.equal(partial.id, 'partial-jacket');
  assert.equal(partial.price, 0);
  assert.equal(partial.colors.length, 1);
  assert.equal(partial.colors[0].name, 'Default');
  assert.deepEqual(partial.images, ['/assets/aistudio/test.jpeg']);
  assert.equal(partial.sizeStock.M, 0);
  assert.equal('serverUpdatedAt' in (partial as unknown as Record<string, unknown>), false);
});

test('calculateProductTotalStock and calculateCartTotals ignore null or corrupted entries', async () => {
  const { calculateProductTotalStock, calculateCartTotals } = await import('./inventoryLogic');

  assert.equal(calculateProductTotalStock(null), 0);
  assert.equal(calculateProductTotalStock(undefined), 0);

  const totals = calculateCartTotals([
    null as unknown as import('../types').CartItem,
    { productId: 'bad' } as unknown as import('../types').CartItem,
    {
      id: 'cart-item-1',
      productId: 'belvaraw-wild-at-heart-jacket',
      sku: 'BLV-JKT-001',
      name: 'WILD AT HEART',
      color: 'Cream / Brown Suede',
      colorHex: '#F3EFE6',
      artworkType: 'photo',
      size: 'L',
      quantity: 2,
      price: 163.87,
    },
  ]);

  assert.equal(totals.itemCount, 2);
  assert.equal(totals.subtotal, 327.74);
});

