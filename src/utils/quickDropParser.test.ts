import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSafeImageCompressionProfile,
  parseQuickDropProductText,
} from './quickDropParser';
import { DEFAULT_EXCHANGE_RATES } from './inventoryLogic';

const BASE_OPTIONS = {
  defaultCurrency: 'NGN' as const,
  exchangeRates: DEFAULT_EXCHANGE_RATES,
  existingProducts: [
    { id: 'rfh-wild-at-heart', sku: 'BLV-JKT-001', name: 'WILD AT HEART' },
    { id: 'rfh-raw-tee', sku: 'BLV-TOP-001', name: 'RAW TEE' },
  ],
};

test('parses exact user drop format (WILD AT HEART with NGN price, MEN Jackets, multi-sentence description)', () => {
  const input = `Product name: WILD AT HEART

Price: ₦254,000

Categories: MEN Jackets

Description: Cream sherpa fleece zip jacket with brown suede shoulder panels, arched WILD AT HEART across the chest, a calm tiger face in the centre and BELVARAW below. Styled with light blue wide-leg jeans, chunky white sneakers and a thin silver chain.`;

  const parsed = parseQuickDropProductText(input, BASE_OPTIONS);

  assert.equal(parsed.name, 'WILD AT HEART');
  assert.equal(parsed.detectedCurrency, 'NGN');
  assert.equal(parsed.priceAmount, 254000);
  assert.equal(parsed.basePriceUsd, Number((254000 / DEFAULT_EXCHANGE_RATES.NGN).toFixed(2)));
  assert.equal(parsed.category, 'Outerwear');
  assert.equal(parsed.collection, 'Men Jackets');
  assert.equal(parsed.sku, 'BLV-JKT-002');
  assert.equal(parsed.colorName, 'Cream / Brown');
  assert.equal(parsed.colorHex, '#F3EFE6');
  assert.equal(parsed.accentHex, '#5C3A21');
  assert.match(parsed.description, /Cream sherpa fleece zip jacket/);
  assert.equal(parsed.detectedFields.hasName, true);
  assert.equal(parsed.detectedFields.hasPrice, true);
  assert.equal(parsed.detectedFields.hasCategory, true);
  assert.equal(parsed.detectedFields.hasDescription, true);
  assert.equal(parsed.isReadyToPublish, true);
});

test('detects USD and GBP currencies accurately', () => {
  const usd = parseQuickDropProductText(
    `Product name: OBSIDIAN TRUCKER\nPrice: $185.50\nCategories: Men Outerwear`,
    BASE_OPTIONS
  );
  assert.equal(usd.detectedCurrency, 'USD');
  assert.equal(usd.priceAmount, 185.5);
  assert.equal(usd.basePriceUsd, 185.5);

  const gbp = parseQuickDropProductText(
    `Product name: STUDIO LEATHER DUFFLE\nPrice: £140\nCategories: Leather Bags`,
    BASE_OPTIONS
  );
  assert.equal(gbp.detectedCurrency, 'GBP');
  assert.equal(gbp.priceAmount, 140);
  assert.equal(gbp.basePriceUsd, Number((140 / DEFAULT_EXCHANGE_RATES.GBP).toFixed(2)));
  assert.equal(gbp.category, 'Bags');
  assert.equal(gbp.sku, 'BLV-BAG-001');
});

test('maps natural category labels across departments', () => {
  const cases: Array<[string, string]> = [
    ['Women Blazers', 'Women'],
    ['Leather Bags', 'Bags'],
    ['Chunky Sneakers', 'Shoes'],
    ['Velour Tracksuits', 'Tracksuits'],
    ['Wide-Leg Jeans', 'Bottoms'],
    ['Panel Caps', 'Accessories'],
    ['Heavyweight Hoodies', 'Tops'],
  ];

  for (const [catText, expectedCategory] of cases) {
    const parsed = parseQuickDropProductText(
      `Product name: TEST ITEM\nPrice: ₦120,000\nCategories: ${catText}`,
      BASE_OPTIONS
    );
    assert.equal(parsed.category, expectedCategory, `Expected "${catText}" -> ${expectedCategory}`);
  }
});

test('supports explicit SKU, Sizes, Stock, Colors, and Product link overrides plus multi-line descriptions', () => {
  const input = `Product name: MONOLITH WORK COAT
Price: ₦310,000
Categories: MEN Jackets
SKU: BLV-CUSTOM-99
Sizes: M, L, XL
Stock: 8
Colors: Olive / Charcoal
Link: https://belvaraw.com/drops/monolith
Description: Structured cotton canvas chore coat.
Features concealed snap placket and tonal woven label.`;

  const parsed = parseQuickDropProductText(input, BASE_OPTIONS);

  assert.equal(parsed.sku, 'BLV-CUSTOM-99');
  assert.equal(parsed.sizeStock.S, 0);
  assert.equal(parsed.sizeStock.M, 8);
  assert.equal(parsed.sizeStock.L, 8);
  assert.equal(parsed.sizeStock.XL, 8);
  assert.equal(parsed.sizeStock['2XL'], 0);
  assert.equal(parsed.colorName, 'Olive / Charcoal');
  assert.equal(parsed.externalProductUrl, 'https://belvaraw.com/drops/monolith');
  assert.match(parsed.description, /Structured cotton canvas chore coat\./);
  assert.match(parsed.description, /concealed snap placket/);
  assert.equal(parsed.isReadyToPublish, true);
});

test('handles unlabeled freeform drops gracefully and flags missing required fields', () => {
  const freeform = parseQuickDropProductText(
    `MIDNIGHT BOMBER\n₦195,000\nMen Jackets\nMatte black nylon bomber with ribbed cuffs.`,
    BASE_OPTIONS
  );
  assert.equal(freeform.name, 'MIDNIGHT BOMBER');
  assert.equal(freeform.priceAmount, 195000);
  assert.equal(freeform.category, 'Outerwear');
  assert.equal(freeform.isReadyToPublish, true);

  const incomplete = parseQuickDropProductText('Description: Just a description without name or price', BASE_OPTIONS);
  assert.equal(incomplete.detectedFields.hasName, false);
  assert.equal(incomplete.detectedFields.hasPrice, false);
  assert.equal(incomplete.isReadyToPublish, false);
  assert.ok(incomplete.warnings.length >= 2);
});

test('enforces Firestore blueprint maxLength limits and adaptive image compression profile', () => {
  const longName = 'A'.repeat(240);
  const longDesc = 'B'.repeat(1600);
  const parsed = parseQuickDropProductText(
    `Product name: ${longName}\nPrice: $200\nDescription: ${longDesc}`,
    BASE_OPTIONS
  );
  assert.equal(parsed.name.length, 160);
  assert.equal(parsed.description.length, 1200);

  const p2 = computeSafeImageCompressionProfile(2);
  const p7 = computeSafeImageCompressionProfile(7);
  const p10 = computeSafeImageCompressionProfile(10);
  assert.ok(p2.maxDimension > p7.maxDimension);
  assert.ok(p7.maxDimension > p10.maxDimension);
  assert.ok(p10.quality <= p2.quality);
});
