import test from 'node:test';
import assert from 'node:assert/strict';
import {
  currencyForCountryCode,
  detectCurrencyFromBrowserSignals,
  detectCurrencyFromCountry,
  groupRecipientsByCurrency,
  resolveCurrencyFromLocation,
  resolveUserEmailCurrency,
} from './locationCurrency';
import type { RegisteredUser, StoreOrder } from '../types';

test('currencyForCountryCode maps NG to NGN, UK/GB to GBP, and other countries to USD', () => {
  assert.equal(currencyForCountryCode('NG'), 'NGN');
  assert.equal(currencyForCountryCode('ng'), 'NGN');
  assert.equal(currencyForCountryCode('GB'), 'GBP');
  assert.equal(currencyForCountryCode('UK'), 'GBP');
  assert.equal(currencyForCountryCode('US'), 'USD');
  assert.equal(currencyForCountryCode('CA'), 'USD');
  assert.equal(currencyForCountryCode('FR'), 'USD');
  assert.equal(currencyForCountryCode('ZZ'), null);
  assert.equal(currencyForCountryCode(''), null);
});

test('detectCurrencyFromCountry builds structured region metadata', () => {
  const uk = detectCurrencyFromCountry('gb', 'server_geo');
  assert.deepEqual(uk, {
    countryCode: 'GB',
    regionLabel: 'United Kingdom',
    currency: 'GBP',
    source: 'server_geo',
  });

  const ng = detectCurrencyFromCountry('NG', 'query');
  assert.equal(ng?.currency, 'NGN');
  assert.equal(ng?.regionLabel, 'Nigeria');
});

test('detectCurrencyFromBrowserSignals resolves timezone before locale and falls back safely', () => {
  const lagos = detectCurrencyFromBrowserSignals({
    timeZone: 'Africa/Lagos',
    languages: ['en-US'],
    fallbackCurrency: 'USD',
  });
  assert.equal(lagos.currency, 'NGN');
  assert.equal(lagos.source, 'timezone');

  const london = detectCurrencyFromBrowserSignals({
    timeZone: 'Europe/London',
    languages: ['en-US'],
    fallbackCurrency: 'NGN',
  });
  assert.equal(london.currency, 'GBP');
  assert.equal(london.source, 'timezone');

  const newYork = detectCurrencyFromBrowserSignals({
    timeZone: 'America/New_York',
    languages: ['en-US'],
    fallbackCurrency: 'NGN',
  });
  assert.equal(newYork.currency, 'USD');

  const localeFallback = detectCurrencyFromBrowserSignals({
    timeZone: 'UTC',
    languages: ['en-GB'],
    fallbackCurrency: 'NGN',
  });
  assert.equal(localeFallback.currency, 'GBP');
  assert.equal(localeFallback.source, 'locale');

  const storeFallback = detectCurrencyFromBrowserSignals({
    timeZone: 'UTC',
    languages: ['en'],
    fallbackCurrency: 'NGN',
  });
  assert.equal(storeFallback.currency, 'NGN');
  assert.equal(storeFallback.source, 'store_default');
});

test('resolveCurrencyFromLocation recognizes full country names, ISO codes, and major cities', () => {
  assert.equal(resolveCurrencyFromLocation('Nigeria', 'Lagos'), 'NGN');
  assert.equal(resolveCurrencyFromLocation(undefined, 'Abuja'), 'NGN');
  assert.equal(resolveCurrencyFromLocation('United Kingdom', 'London'), 'GBP');
  assert.equal(resolveCurrencyFromLocation('UK', ''), 'GBP');
  assert.equal(resolveCurrencyFromLocation(undefined, 'Manchester'), 'GBP');
  assert.equal(resolveCurrencyFromLocation('United States', 'New York'), 'USD');
  assert.equal(resolveCurrencyFromLocation('Canada', 'Toronto'), 'USD');
  assert.equal(resolveCurrencyFromLocation(undefined, 'Brooklyn'), 'USD');
  assert.equal(resolveCurrencyFromLocation('', ''), null);
});

test('resolveUserEmailCurrency respects priority: shopping_preference > delivery_info > account_location > store_default', () => {
  const baseUser: RegisteredUser = {
    id: 'usr-1',
    uid: 'uid-1',
    name: 'Amara Okafor',
    email: 'amara@example.com',
    city: 'Lagos',
    country: 'Nigeria',
    subscribedToEmails: true,
    source: 'signup',
    createdAt: '2026-12-01T10:00:00.000Z',
  };

  const ukOrder: StoreOrder = {
    id: 'ord-1',
    orderNumber: 'RFH-1001',
    customerName: 'Amara Okafor',
    customerEmail: 'amara@example.com',
    customerPhone: '+44 20 1234 5678',
    shippingAddress: '10 Shoreditch High St',
    city: 'London',
    country: 'United Kingdom',
    postalCode: 'E1 6PG',
    trackingNumber: 'TRK-1',
    paymentMethod: 'stripe',
    items: [],
    subtotal: 200,
    shipping: 0,
    tax: 16,
    total: 216,
    currency: 'GBP',
    status: 'shipped',
    createdAt: '2026-12-04T12:00:00.000Z',
  };

  const cancelledUsdOrder: StoreOrder = {
    ...ukOrder,
    id: 'ord-2',
    orderNumber: 'RFH-1002',
    city: 'New York',
    country: 'United States',
    currency: 'USD',
    status: 'cancelled',
    createdAt: '2026-12-05T12:00:00.000Z',
  };

  // 1. Shopping preference overrides delivery & account location
  const prefRes = resolveUserEmailCurrency({
    user: { ...baseUser, preferredCurrency: 'USD' },
    orders: [ukOrder],
    fallbackCurrency: 'NGN',
  });
  assert.equal(prefRes.currency, 'USD');
  assert.equal(prefRes.source, 'shopping_preference');

  // 2. Delivery info (ignoring newer cancelled order) overrides account location
  const deliveryRes = resolveUserEmailCurrency({
    user: baseUser,
    orders: [cancelledUsdOrder, ukOrder],
    fallbackCurrency: 'NGN',
  });
  assert.equal(deliveryRes.currency, 'GBP');
  assert.equal(deliveryRes.source, 'delivery_info');

  // 3. Account location used when no orders and no explicit preference
  const accountRes = resolveUserEmailCurrency({
    user: baseUser,
    orders: [],
    fallbackCurrency: 'USD',
  });
  assert.equal(accountRes.currency, 'NGN');
  assert.equal(accountRes.source, 'account_location');

  // 4. Fallback to store default when no signals exist
  const fallbackRes = resolveUserEmailCurrency({
    user: { ...baseUser, city: undefined, country: undefined },
    orders: [],
    fallbackCurrency: 'GBP',
  });
  assert.equal(fallbackRes.currency, 'GBP');
  assert.equal(fallbackRes.source, 'store_default');
});

test('groupRecipientsByCurrency buckets subscribed users by resolved currency and deduplicates emails', () => {
  const users: RegisteredUser[] = [
    {
      id: 'u1',
      uid: 'u1',
      name: 'Naija Buyer',
      email: 'lagos@example.com',
      city: 'Lagos',
      country: 'Nigeria',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u2',
      uid: 'u2',
      name: 'UK Buyer',
      email: 'london@example.com',
      city: 'London',
      country: 'United Kingdom',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u3',
      uid: 'u3',
      name: 'US Preference',
      email: 'ny@example.com',
      city: 'Lagos',
      country: 'Nigeria',
      preferredCurrency: 'USD',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u4',
      uid: 'u4',
      name: 'Opted Out',
      email: 'optout@example.com',
      city: 'London',
      country: 'United Kingdom',
      subscribedToEmails: false,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const grouped = groupRecipientsByCurrency(users, [], 'NGN');
  assert.equal(grouped.totalSubscribed, 3);
  assert.deepEqual(
    grouped.groups.find((g) => g.currency === 'NGN')?.emails,
    ['lagos@example.com']
  );
  assert.deepEqual(
    grouped.groups.find((g) => g.currency === 'GBP')?.emails,
    ['london@example.com']
  );
  assert.deepEqual(
    grouped.groups.find((g) => g.currency === 'USD')?.emails,
    ['ny@example.com']
  );
  assert.equal(grouped.breakdown.NGN, 1);
  assert.equal(grouped.breakdown.GBP, 1);
  assert.equal(grouped.breakdown.USD, 1);
});

