import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCreateProductPayloadFromDraft,
  buildQuickDropReviewSummary,
  canOpenNextQuickDrop,
  createEmptyQuickDropDraft,
  evaluateAllQuickDropDrafts,
  openNextQuickDropProduct,
} from './quickDropBatch.ts';

const BASE_OPTIONS = {
  existingProducts: [{ id: 'p1', name: 'Existing Bag', sku: 'BLV-BAG-001' }],
  defaultCurrency: 'NGN' as const,
  exchangeRates: { USD: 1, NGN: 1550, GBP: 0.79 },
};

test('blocks opening next Quick Drop product until the current product is filled', () => {
  const first = createEmptyQuickDropDraft(1, 'draft-1');
  const evaluated = evaluateAllQuickDropDrafts([first], BASE_OPTIONS);

  assert.equal(canOpenNextQuickDrop(evaluated[0]), false);
  assert.deepEqual(evaluated[0].missingRequirements, ['Product Name', 'Retail Price']);

  const blocked = openNextQuickDropProduct([first], first.id, BASE_OPTIONS);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.drafts.length, 1);
  assert.equal(blocked.activeDraftId, 'draft-1');
  assert.ok(blocked.reason?.includes('Product Name'));
});

test('collapses filled Product #1 and opens blank Product #2 when clicking +', () => {
  const first = createEmptyQuickDropDraft(1, 'draft-1');
  first.rawText = `Belvaraw Heritage Leather Tote
Price: ₦145,000
Category: Bags
Colors: Espresso Brown, Jet Black
Sizes: One Size`;

  const result = openNextQuickDropProduct([first], first.id, BASE_OPTIONS);
  assert.equal(result.ok, true);
  assert.equal(result.collapsedDraftId, 'draft-1');
  assert.equal(result.drafts.length, 2);
  assert.notEqual(result.activeDraftId, 'draft-1');
  assert.equal(result.drafts[1].sequenceNumber, 2);
  assert.equal(result.drafts[1].rawText, '');
});

test('generates non-colliding auto SKUs across existing catalog and queued drafts', () => {
  const d1 = createEmptyQuickDropDraft(1, 'draft-1');
  d1.rawText = 'Leather Tote Bag\nPrice: ₦120,000\nCategory: Bags';

  const d2 = createEmptyQuickDropDraft(2, 'draft-2');
  d2.rawText = 'Leather Tote Bag\nPrice: ₦135,000\nCategory: Bags';

  const evaluated = evaluateAllQuickDropDrafts([d1, d2], BASE_OPTIONS);
  assert.equal(evaluated.length, 2);
  assert.notEqual(evaluated[0].sku, 'RFH-BAG-001');
  assert.notEqual(evaluated[0].sku, evaluated[1].sku);
  assert.ok(evaluated[0].isFilled);
  assert.ok(evaluated[1].isFilled);
});

test('review summary separates ready products, partially filled products, and untouched blank slots', () => {
  const d1 = createEmptyQuickDropDraft(1, 'draft-1');
  d1.rawText = 'Obsidian Utility Overshirt\nPrice: ₦95,000\nCategory: Men';

  const d2 = createEmptyQuickDropDraft(2, 'draft-2');
  d2.rawText = 'Sculpted Leather Loafer\nPrice: ₦165,000\nCategory: Shoes';

  const d3Blank = createEmptyQuickDropDraft(3, 'draft-3');

  const summary = buildQuickDropReviewSummary([d1, d2, d3Blank], BASE_OPTIONS);
  assert.equal(summary.readyDrafts.length, 2);
  assert.equal(summary.incompleteDrafts.length, 0);
  assert.deepEqual(summary.blankDraftIds, ['draft-3']);

  // Now partially fill draft 3 without a price
  d3Blank.overrides.name = 'Unpriced Wool Coat';
  const partialSummary = buildQuickDropReviewSummary([d1, d2, d3Blank], BASE_OPTIONS);
  assert.equal(partialSummary.readyDrafts.length, 2);
  assert.equal(partialSummary.incompleteDrafts.length, 1);
  assert.equal(partialSummary.blankDraftIds.length, 0);

  const payload = buildCreateProductPayloadFromDraft(summary.readyDrafts[0]);
  assert.equal(payload.name, 'Obsidian Utility Overshirt');
  assert.ok(payload.price > 0);
  assert.ok(payload.sku.length >= 3);
  assert.equal(typeof payload.colorName, 'string');
  assert.equal(typeof payload.initialSizeStock.M, 'number');
  assert.equal(payload.externalProductUrl, undefined);
});
