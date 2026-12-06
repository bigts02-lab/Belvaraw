import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STORE_CATEGORIES, INITIAL_STORE_SETTINGS } from '../data/catalog';
import {
  createCategorySlug,
  normalizeStoreCategories,
  sanitizePaymentProviderConfig,
  validateProviderApiKeys,
} from './paymentConfig';

test('INITIAL_STORE_SETTINGS has zero pre-connected fake payment methods', () => {
  const providers = Object.values(INITIAL_STORE_SETTINGS.payments.providers);
  assert.equal(providers.length, 6);
  for (const provider of providers) {
    assert.equal(provider.connected, false);
    assert.equal(provider.active, false);
    assert.equal(provider.publicKey || '', '');
    assert.equal(provider.accountNumber || '', '');
  }
});

test('sanitizePaymentProviderConfig strips legacy fake seed credentials from localStorage', () => {
  const basePaystack = INITIAL_STORE_SETTINGS.payments.providers.paystack;
  const cleanedPaystack = sanitizePaymentProviderConfig(basePaystack, {
    connected: true,
    active: true,
    publicKey: 'pk_test_rawfashionhub_ng_demo',
    merchantLabel: 'Raw Fashion Hub Demo',
  });
  assert.equal(cleanedPaystack.connected, false);
  assert.equal(cleanedPaystack.active, false);
  assert.equal(cleanedPaystack.publicKey, '');

  const baseBank = INITIAL_STORE_SETTINGS.payments.providers.bank_transfer;
  const cleanedBank = sanitizePaymentProviderConfig(baseBank, {
    connected: true,
    active: true,
    accountNumber: '0123456789',
  });
  assert.equal(cleanedBank.connected, false);
  assert.equal(cleanedBank.active, false);

  const cleanedLegacyFirestorePaystack = sanitizePaymentProviderConfig(basePaystack, {
    connected: true,
    active: true,
    mode: 'live',
    publicKey: 'pk_live_rfh_merchant_public',
    merchantLabel: 'Raw Fashion Hub Lagos (Paystack)',
    connectedAt: '2026-12-03T16:00:00.000Z',
  });
  assert.equal(cleanedLegacyFirestorePaystack.connected, false);
  assert.equal(cleanedLegacyFirestorePaystack.active, false);
  assert.equal(cleanedLegacyFirestorePaystack.publicKey, '');

  const baseCod = INITIAL_STORE_SETTINGS.payments.providers.cod;
  const cleanedLegacyCod = sanitizePaymentProviderConfig(baseCod, {
    connected: true,
    active: true,
    merchantLabel: 'Lagos & Nationwide Courier POS',
    connectedAt: '2026-12-03T16:00:00.000Z',
  });
  assert.equal(cleanedLegacyCod.connected, false);
  assert.equal(cleanedLegacyCod.active, false);

  const realPaystack = sanitizePaymentProviderConfig(basePaystack, {
    connected: true,
    active: true,
    mode: 'live',
    publicKey: 'pk_live_9823749283749283749283',
    merchantLabel: 'Raw Fashion Hub Lagos',
  });
  assert.equal(realPaystack.connected, true);
  assert.equal(realPaystack.active, true);
  assert.equal(realPaystack.publicKey, 'pk_live_9823749283749283749283');
});

test('validateProviderApiKeys blocks secret keys in public field and validates real prefixes', () => {
  const secretInPublic = validateProviderApiKeys({
    providerId: 'paystack',
    mode: 'live',
    publicKey: 'sk_live_12345678901234567890',
  });
  assert.equal(secretInPublic.ok, false);

  const badMode = validateProviderApiKeys({
    providerId: 'stripe',
    mode: 'live',
    publicKey: 'pk_test_51abcdefghijk123456789',
  });
  assert.equal(badMode.ok, false);

  const validPaystack = validateProviderApiKeys({
    providerId: 'paystack',
    mode: 'test',
    publicKey: 'pk_test_99112233445566778899',
    secretKey: 'sk_test_99112233445566778899',
  });
  assert.equal(validPaystack.ok, true);

  const validFlw = validateProviderApiKeys({
    providerId: 'flutterwave',
    mode: 'live',
    publicKey: 'FLWPUBK-99112233445566778899-X',
    secretKey: 'FLWSECK-99112233445566778899-X',
  });
  assert.equal(validFlw.ok, true);
});

test('createCategorySlug and normalizeStoreCategories produce clean department slugs', () => {
  assert.equal(createCategorySlug('Heavy Denim', 'men'), 'HeavyDenim');
  assert.equal(createCategorySlug('Silk Dresses', 'women'), 'Women:SilkDresses');
  assert.equal(createCategorySlug('Crossbody Bags', 'accessories'), 'Accessories:CrossbodyBags');

  const normalized = normalizeStoreCategories(
    [
      { id: 'c1', label: 'Denim', slug: 'Denim', department: 'men', hidden: false, order: 2 },
      { id: 'c2', label: 'Bags', slug: 'Accessories:Bags', department: 'accessories', hidden: true, order: 1 },
    ],
    DEFAULT_STORE_CATEGORIES
  );
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].slug, 'Accessories:Bags');
  assert.equal(normalized[0].hidden, true);
  assert.equal(normalized[1].slug, 'Denim');
});
