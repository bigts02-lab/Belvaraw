import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCatalogCategoryHeading,
  getDepartmentForCategory,
  matchesCatalogCategory,
} from './catalogFilter';

const sample = (overrides: {
  category: 'Men' | 'Tops' | 'Bottoms' | 'Outerwear' | 'Tracksuits' | 'Women' | 'Accessories';
  name?: string;
  collection?: string;
  artworkType?:
    | 'photo'
    | 'female_top'
    | 'female_skirt'
    | 'active_set'
    | 'panel_cap'
    | 'logo_snapback'
    | 'bucket_hat';
}) => ({
  category: overrides.category,
  name: overrides.name ?? 'RFH TEST EDITION',
  collection: overrides.collection ?? 'Signature 26',
  artworkType: overrides.artworkType ?? 'photo',
});

test('matchesCatalogCategory maps Men to menswear categories and excludes Women and Accessories', () => {
  assert.equal(matchesCatalogCategory(sample({ category: 'Men' }), 'Men'), true);
  assert.equal(matchesCatalogCategory(sample({ category: 'Tops' }), 'Men'), true);
  assert.equal(matchesCatalogCategory(sample({ category: 'Bottoms' }), 'Men'), true);
  assert.equal(matchesCatalogCategory(sample({ category: 'Outerwear' }), 'Men'), true);
  assert.equal(matchesCatalogCategory(sample({ category: 'Tracksuits' }), 'Men'), true);
  assert.equal(matchesCatalogCategory(sample({ category: 'Women' }), 'Men'), false);
  assert.equal(matchesCatalogCategory(sample({ category: 'Accessories' }), 'Men'), false);
});

test('matchesCatalogCategory resolves nested Women and Accessories sub-categories accurately', () => {
  const femaleTop = sample({ category: 'Women', name: 'RFH PRINT FEMALE TOP', artworkType: 'female_top' });
  const femaleSkirt = sample({ category: 'Women', name: 'RFH PRINT FEMALE SKIRT', artworkType: 'female_skirt' });
  const activeSet = sample({ category: 'Women', name: 'RFH SCULPT ACTIVE SET', artworkType: 'active_set' });
  const panelCap = sample({ category: 'Accessories', name: 'RFH PANEL CAP', collection: 'Headwear', artworkType: 'panel_cap' });
  const bucketHat = sample({ category: 'Accessories', name: 'RFH LEATHER BUCKET HAT', collection: 'Headwear', artworkType: 'bucket_hat' });

  assert.equal(matchesCatalogCategory(femaleTop, 'Women:Tops'), true);
  assert.equal(matchesCatalogCategory(femaleSkirt, 'Women:Tops'), false);
  assert.equal(matchesCatalogCategory(femaleSkirt, 'Women:Skirts'), true);
  assert.equal(matchesCatalogCategory(activeSet, 'Women:Active'), true);

  assert.equal(matchesCatalogCategory(panelCap, 'Accessories:Caps'), true);
  assert.equal(matchesCatalogCategory(bucketHat, 'Accessories:Caps'), false);
  assert.equal(matchesCatalogCategory(bucketHat, 'Accessories:Hats'), true);
  assert.equal(matchesCatalogCategory(panelCap, 'Accessories:Headwear'), true);
});

test('getCatalogCategoryHeading and getDepartmentForCategory format nested slugs cleanly', () => {
  assert.equal(getCatalogCategoryHeading('Women:Active'), 'Women — Active Sets');
  assert.equal(getCatalogCategoryHeading('Accessories:Caps'), 'Accessories — Caps & Snapbacks');
  assert.equal(getDepartmentForCategory('Tops'), 'Men');
  assert.equal(getDepartmentForCategory('Women:Skirts'), 'Women');
  assert.equal(getDepartmentForCategory('Accessories:Hats'), 'Accessories');
  assert.equal(getDepartmentForCategory('All'), 'All');
});

test('managed StoreCategoryItem list drives custom category headings and department resolution', () => {
  const customCategories = [
    { id: 'cat-denim', label: 'Raw Denim', slug: 'RawDenim', department: 'men' as const, hidden: false, order: 11 },
    { id: 'cat-bags', label: 'Leather Bags', slug: 'Accessories:LeatherBags', department: 'accessories' as const, hidden: false, order: 12 },
  ];
  assert.equal(getCatalogCategoryHeading('RawDenim', customCategories), 'Men — Raw Denim');
  assert.equal(getDepartmentForCategory('RawDenim', customCategories), 'Men');
  assert.equal(
    matchesCatalogCategory(
      { category: 'RawDenim', name: 'RFH RAW SELVEDGE', collection: 'Denim', artworkType: 'photo' },
      'Men',
      customCategories
    ),
    true
  );
  assert.equal(
    matchesCatalogCategory(
      { category: 'Accessories:LeatherBags', name: 'RFH DUFFLE', collection: 'Bags', artworkType: 'photo' },
      'Accessories:LeatherBags',
      customCategories
    ),
    true
  );
});

test('Bags and Shoes categories resolve headings, departments, and matches cleanly', () => {
  const bagProduct = { category: 'Bags' as const, name: 'BELVARAW CROC TOTE BAG', collection: 'Leather Goods', artworkType: 'photo' as const };
  const shoeProduct = { category: 'Shoes' as const, name: 'BELVARAW COMBAT BOOT', collection: 'Footwear', artworkType: 'photo' as const };

  assert.equal(matchesCatalogCategory(bagProduct, 'Bags'), true);
  assert.equal(matchesCatalogCategory(bagProduct, 'Shoes'), false);
  assert.equal(matchesCatalogCategory(shoeProduct, 'Shoes'), true);
  assert.equal(matchesCatalogCategory(shoeProduct, 'Bags'), false);
  assert.equal(matchesCatalogCategory(bagProduct, 'Men'), false);
  assert.equal(matchesCatalogCategory(shoeProduct, 'Women'), false);

  assert.equal(getCatalogCategoryHeading('Bags'), 'Bags & Leather Goods');
  assert.equal(getCatalogCategoryHeading('Shoes'), 'Shoes & Footwear');
  assert.equal(getDepartmentForCategory('Bags'), 'Bags');
  assert.equal(getDepartmentForCategory('Shoes'), 'Shoes');
});

