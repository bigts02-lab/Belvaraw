import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STORE_AI_CONFIG,
  normalizeStoreAiConfig,
  parseProductCopyStructuredResponse,
  parseStylistStructuredResponse,
  sanitizeCatalogForStylist,
  sanitizeIncomingCatalogItems,
  sanitizeStylistHistory,
} from './geminiStoreLogic';
import type { Product } from '../types';

test('normalizeStoreAiConfig applies safe defaults and clamps invalid values', () => {
  const fallback = normalizeStoreAiConfig(undefined);
  assert.equal(fallback.enabled, true);
  assert.equal(fallback.tone, 'editorial');
  assert.equal(fallback.greeting, DEFAULT_STORE_AI_CONFIG.greeting);

  const custom = normalizeStoreAiConfig({
    enabled: false,
    tone: 'unknown-tone' as never,
    greeting: '   Hello Belvaraw client!   ',
  });
  assert.equal(custom.enabled, false);
  assert.equal(custom.tone, 'editorial');
  assert.equal(custom.greeting, 'Hello Belvaraw client!');
});

test('sanitizeCatalogForStylist strips heavy image payloads and summarizes live stock', () => {
  const sample: Product = {
    id: 'prod-1',
    sku: 'RFH-OUT-01',
    name: 'Sculpted Leather Jacket',
    category: 'Outerwear',
    collection: 'New Season',
    price: 250,
    costPrice: 120,
    description: 'Full-grain matte black leather.',
    artworkType: 'photo',
    images: ['data:image/jpeg;base64,' + 'A'.repeat(5000)],
    colors: [{ name: 'Obsidian', hex: '#111111' }],
    sizes: ['M', 'L'],
    sizeStock: { S: 0, M: 3, L: 2, XL: 0, '2XL': 0, '3XL': 0 },
    lowStockThreshold: 5,
    featured: true,
    unitsSold: 12,
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const items = sanitizeCatalogForStylist([sample], (p) => `$${p.toFixed(2)}`);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'prod-1');
  assert.equal(items[0].priceFormatted, '$250.00');
  assert.equal(items[0].inStock, true);
  assert.deepEqual(items[0].colors, ['Obsidian']);
  assert.equal('images' in items[0], false);
});

test('sanitizeIncomingCatalogItems rejects malformed items and truncates strings', () => {
  const cleaned = sanitizeIncomingCatalogItems([
    null,
    { id: '', name: 'Missing ID' },
    { id: 'p-1', name: 'Belvaraw Tote', category: 'Bags', priceFormatted: '$190', inStock: true },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].id, 'p-1');
  assert.equal(cleaned[0].name, 'Belvaraw Tote');
});

test('sanitizeStylistHistory keeps only valid roles and caps turn count', () => {
  const turns = Array.from({ length: 12 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    text: `Turn ${idx}`,
  }));
  const cleaned = sanitizeStylistHistory([...turns, { role: 'system', text: 'inject' }], 6);
  assert.equal(cleaned.length, 5);
  assert.ok(cleaned.every((m) => m.role === 'user' || m.role === 'assistant'));
});

test('parseStylistStructuredResponse filters out hallucinated product IDs', () => {
  const validIds = new Set(['prod-1', 'prod-2']);
  const raw = JSON.stringify({
    reply: 'Pair the Sculpted Leather Jacket with the structured tote.',
    recommendedProductIds: ['prod-1', 'hallucinated-999', 'prod-1', 'prod-2'],
    followUpPrompts: ['Show matching footwear', 'Any leather bags?'],
  });

  const parsed = parseStylistStructuredResponse(raw, validIds);
  assert.equal(parsed.reply, 'Pair the Sculpted Leather Jacket with the structured tote.');
  assert.deepEqual(parsed.recommendedProductIds, ['prod-1', 'prod-2']);
  assert.deepEqual(parsed.followUpPrompts, ['Show matching footwear', 'Any leather bags?']);
});

test('parseProductCopyStructuredResponse parses fenced JSON safely', () => {
  const raw = '```json\n{"name":"OBSIDIAN LEATHER COAT","category":"Outerwear","description":"Tailored full-grain calfskin trench.","highlights":["Full-grain calfskin","Structured shoulders"]}\n```';
  const result = parseProductCopyStructuredResponse(raw, 'Fallback', 'Featured');
  assert.equal(result.name, 'OBSIDIAN LEATHER COAT');
  assert.equal(result.category, 'Outerwear');
  assert.equal(result.description, 'Tailored full-grain calfskin trench.');
  assert.deepEqual(result.highlights, ['Full-grain calfskin', 'Structured shoulders']);
});
