import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_REGISTERED_USERS,
  INITIAL_STORE_SETTINGS,
} from '../data/catalog';
import {
  buildUserPurchaseSummaries,
  composeDailyBrandedEmail,
  composeLocalizedCampaignBatches,
  composeThreeDailyBrandedEmails,
  DAILY_EMAIL_THEMES,
  getPendingCampaignsNeedingReminder,
  matchesDeleteChallengeWord,
  pickDailyDesignSystem,
  pickDailyThemeKey,
  pickDeleteChallengeWord,
  pickThreeDailyThemeKeys,
  refreshCampaignsWithStoreSettings,
} from './dailyEmailComposer';
import type { DailyEmailCampaign, RegisteredUser } from '../types';

test('pickDailyThemeKey rotates themes cleanly and respects excludeThemeKey', () => {
  const first = pickDailyThemeKey('2026-12-05');
  assert.ok(DAILY_EMAIL_THEMES.some((t) => t.key === first));

  const different = pickDailyThemeKey('2026-12-05', first, 7);
  assert.notEqual(different, first);
});

test('composeDailyBrandedEmail includes product photos, internet editorial images, vital info, and live contact details', () => {
  const result = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    themeKey: 'editorial_drop',
    editionNumber: 1,
    storeBaseUrl: 'https://rawfashionhub.com',
  });

  assert.equal(result.campaignDate, '2026-12-05');
  assert.equal(result.editionNumber, 1);
  assert.equal(result.themeKey, 'editorial_drop');
  assert.equal(result.featuredProductIds.length, 5);
  assert.ok(result.linkCount >= 14, `Expected >= 14 links, got ${result.linkCount}`);
  assert.ok(result.imageCount >= 8, `Expected >= 8 images (hero + lookbook + products), got ${result.imageCount}`);
  assert.ok(result.htmlBody.length > 4000, 'Expected long rich HTML email body');
  assert.ok(result.htmlBody.includes('<img'), 'Expected product and editorial <img> tags in email HTML');
  assert.ok(result.htmlBody.includes('https://images.unsplash.com/'), 'Expected curated internet fashion imagery');
  assert.ok(result.htmlBody.includes(INITIAL_STORE_SETTINGS.contact.studioAddress));
  assert.ok(result.htmlBody.includes(INITIAL_STORE_SETTINGS.contact.phone));
  assert.ok(result.htmlBody.includes(INITIAL_STORE_SETTINGS.contact.email));
});

test('composeThreeDailyBrandedEmails generates 3 distinct daily editions with different themes', () => {
  const trio = composeThreeDailyBrandedEmails({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    storeBaseUrl: 'https://rawfashionhub.com',
  });

  assert.equal(trio.length, 3);
  const themeKeys = new Set(trio.map((e) => e.themeKey));
  assert.equal(themeKeys.size, 3, 'All 3 daily editions must have distinct themes');
  assert.deepEqual(
    trio.map((e) => e.editionNumber),
    [1, 2, 3]
  );
  assert.ok(trio[0].subject.includes('EDITION 1/3'));
  assert.ok(trio[1].subject.includes('EDITION 2/3'));
  assert.ok(trio[2].subject.includes('EDITION 3/3'));

  const pickedKeys = pickThreeDailyThemeKeys('2026-12-05');
  assert.equal(new Set(pickedKeys).size, 3);
});

test('refreshCampaignsWithStoreSettings syncs updated admin address, phone, and email into pending campaigns', () => {
  const composed = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    themeKey: 'vip_best_sellers',
    editionNumber: 1,
    storeBaseUrl: 'https://rawfashionhub.com',
  });

  const pendingCampaign: DailyEmailCampaign = {
    id: 'cmp-test-sync',
    campaignDate: composed.campaignDate,
    editionNumber: 1,
    themeKey: composed.themeKey,
    themeLabel: composed.themeLabel,
    subject: composed.subject,
    preheader: composed.preheader,
    status: 'pending_authorization',
    adminNotifiedEmail: 'rawmarket360@gmail.com',
    adminDeliveryMode: 'preview_queue',
    recipientCount: 0,
    featuredProductIds: composed.featuredProductIds,
    linkCount: composed.linkCount,
    links: composed.links,
    htmlBody: composed.htmlBody,
    textBody: composed.textBody,
    createdAt: '2026-12-05T08:00:00.000Z',
  };

  const updatedSettings = {
    ...INITIAL_STORE_SETTINGS,
    contact: {
      ...INITIAL_STORE_SETTINGS.contact,
      studioAddress: '99 Victoria Island Boulevard',
      cityCountry: 'Abuja, Nigeria',
      phone: '+234 900 777 8899',
      email: 'concierge@rawfashionhub.ng',
    },
  };

  const synced = refreshCampaignsWithStoreSettings(
    [pendingCampaign],
    INITIAL_PRODUCTS,
    updatedSettings,
    'https://rawfashionhub.com'
  );

  assert.ok(synced[0].htmlBody.includes('99 Victoria Island Boulevard'));
  assert.ok(synced[0].htmlBody.includes('Abuja, Nigeria'));
  assert.ok(synced[0].htmlBody.includes('+234 900 777 8899'));
  assert.ok(synced[0].htmlBody.includes('concierge@rawfashionhub.ng'));
  assert.ok(!synced[0].htmlBody.includes('14 Admiralty Way'), 'Old address must be replaced');
  assert.ok(synced[0].textBody.includes('99 Victoria Island Boulevard'));
});

test('getPendingCampaignsNeedingReminder detects overdue unauthorized campaigns accurately', () => {
  const baseCampaign: DailyEmailCampaign = {
    id: 'cmp-rem-1',
    campaignDate: '2026-12-05',
    editionNumber: 1,
    themeKey: 'editorial_drop',
    themeLabel: 'Daily Editorial Drop Dispatch',
    subject: 'Test',
    preheader: 'Test',
    status: 'pending_authorization',
    adminNotifiedEmail: 'rawmarket360@gmail.com',
    adminNotifiedAt: '2026-12-05T08:00:00.000Z',
    adminDeliveryMode: 'preview_queue',
    recipientCount: 0,
    featuredProductIds: [],
    linkCount: 0,
    links: [],
    htmlBody: '<p>Test</p>',
    textBody: 'Test',
    createdAt: '2026-12-05T08:00:00.000Z',
  };

  const twoHoursLater = Date.parse('2026-12-05T10:00:00.000Z');
  assert.equal(getPendingCampaignsNeedingReminder([baseCampaign], twoHoursLater, 4).length, 0);

  const fiveHoursLater = Date.parse('2026-12-05T13:00:00.000Z');
  assert.equal(getPendingCampaignsNeedingReminder([baseCampaign], fiveHoursLater, 4).length, 1);

  const authorizedCampaign: DailyEmailCampaign = { ...baseCampaign, status: 'authorized_sent' };
  assert.equal(getPendingCampaignsNeedingReminder([authorizedCampaign], fiveHoursLater, 4).length, 0);
});

test('pickDeleteChallengeWord and matchesDeleteChallengeWord switch randomly between confirm and delete', () => {
  assert.equal(pickDeleteChallengeWord(() => 0.1), 'confirm');
  assert.equal(pickDeleteChallengeWord(() => 0.9), 'delete');

  assert.equal(matchesDeleteChallengeWord('confirm', 'confirm'), true);
  assert.equal(matchesDeleteChallengeWord('  CONFIRM  ', 'confirm'), true);
  assert.equal(matchesDeleteChallengeWord('delete', 'confirm'), false);

  assert.equal(matchesDeleteChallengeWord('delete', 'delete'), true);
  assert.equal(matchesDeleteChallengeWord('DELETE', 'delete'), true);
  assert.equal(matchesDeleteChallengeWord('confirm', 'delete'), false);
});

test('composeDailyBrandedEmail escapes HTML special characters in product fields', () => {
  const maliciousProduct = {
    ...INITIAL_PRODUCTS[0],
    name: 'RFH <script>alert(1)</script> Jacket',
    description: 'Clean & bold "studio" cut <img src=x onerror=alert(1)>',
  };
  const result = composeDailyBrandedEmail({
    products: [maliciousProduct],
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    themeKey: 'fabric_craftsmanship',
  });

  assert.ok(!result.htmlBody.includes('<script>'));
  assert.ok(result.htmlBody.includes('&lt;script&gt;'));
  assert.ok(!result.htmlBody.includes('<img src=x'));
  assert.ok(result.htmlBody.includes('&lt;img src=x'));
});

test('buildUserPurchaseSummaries matches customer orders by email and excludes cancelled spend', () => {
  const summaries = buildUserPurchaseSummaries(INITIAL_REGISTERED_USERS, INITIAL_ORDERS);
  assert.equal(summaries.length, INITIAL_REGISTERED_USERS.length);

  const amara = summaries.find((s) => s.user.email === 'amara.okafor@example.com');
  assert.ok(amara);
  assert.equal(amara.orderCount, 1);
  assert.ok(amara.totalSpentUsd > 0);
  assert.equal(amara.totalItemsPurchased, 2);
});

test('composeDailyBrandedEmail showcases Belvaraw Raw Fashion Hub branding with Clothes, Bags, Shoes, and Accessories', () => {
  const bagsEmail = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    themeKey: 'bags_leather_edit',
    editionNumber: 1,
    storeBaseUrl: 'https://belvaraw.com',
  });

  assert.ok(bagsEmail.subject.includes('BELVARAW RAW FASHION HUB'));
  assert.ok(bagsEmail.htmlBody.includes('BELVARAW RAW FASHION HUB'));
  assert.ok(bagsEmail.htmlBody.includes('Clothes, Bags, Shoes &amp; Accessories'));
  assert.ok(bagsEmail.links.some((l) => l.url.includes('category=Bags')));
  assert.ok(bagsEmail.links.some((l) => l.url.includes('category=Shoes')));

  const footwearEmail = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    themeKey: 'footwear_runway',
    editionNumber: 2,
    storeBaseUrl: 'https://belvaraw.com',
  });
  assert.ok(footwearEmail.subject.includes('BELVARAW RAW FASHION HUB'));
  assert.ok(footwearEmail.featuredProductIds.length >= 4);
});

test('composeDailyBrandedEmail uses full-screen responsive layout and embeds product photography for every featured item', () => {
  const result = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-05',
    themeKey: 'editorial_drop',
    editionNumber: 1,
    storeBaseUrl: 'https://belvaraw.com',
  });

  assert.ok(result.htmlBody.includes('data-belvaraw-fullscreen="true"'));
  assert.ok(result.htmlBody.includes('max-width:100%'));
  assert.ok(!result.htmlBody.includes('max-width:660px'), 'Must use full screen width rather than narrow 660px box');
  assert.ok(result.htmlBody.includes('@media only screen and (max-width: 900px)'));
  assert.ok(result.htmlBody.includes('Featured Belvaraw Product Gallery'));

  // Every featured product must have an <img> alt matching its name in the email HTML
  for (const productId of result.featuredProductIds) {
    const prod = INITIAL_PRODUCTS.find((p) => p.id === productId);
    assert.ok(prod);
    assert.ok(
      result.htmlBody.includes(`alt="${prod.name}"`),
      `Expected product image tag for ${prod.name}`
    );
  }
});

test('pickDailyDesignSystem automatically rebrands with fresh designs every day and across all 3 daily editions', () => {
  const day1Ed1 = pickDailyDesignSystem('2026-12-05', 1);
  const day1Ed2 = pickDailyDesignSystem('2026-12-05', 2);
  const day1Ed3 = pickDailyDesignSystem('2026-12-05', 3);

  assert.equal(
    new Set([day1Ed1.key, day1Ed2.key, day1Ed3.key]).size,
    3,
    'All 3 editions on the same day must have distinct visual design systems'
  );

  const day2Ed1 = pickDailyDesignSystem('2026-12-06', 1);
  const day3Ed1 = pickDailyDesignSystem('2026-12-07', 1);
  assert.notEqual(day1Ed1.key, day2Ed1.key, 'Next calendar day must automatically switch to a new design system');
  assert.notEqual(day2Ed1.key, day3Ed1.key, 'Consecutive calendar days must keep rotating designs');
});

test('composeDailyBrandedEmail prioritizes real store product images, stamps daily design metadata, and excludes third-party branded shoe URLs', () => {
  const trio = composeThreeDailyBrandedEmails({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-08',
    storeBaseUrl: 'https://belvaraw.com',
  });

  const designKeys = new Set<string>();
  for (const edition of trio) {
    assert.ok(edition.htmlBody.includes('data-belvaraw-design="'), 'Expected data-belvaraw-design stamp');
    assert.ok(edition.htmlBody.includes('data-belvaraw-date="2026-12-08"'), 'Expected data-belvaraw-date stamp');
    const match = edition.htmlBody.match(/data-belvaraw-design="([^"]+)"/);
    assert.ok(match && match[1]);
    designKeys.add(match[1]);

    // Ensure no third-party branded sneaker photos ever appear
    assert.ok(
      !edition.htmlBody.includes('photo-1542291026-7eec264c27ff'),
      'Must never include red branded Nike sneaker image'
    );
    assert.ok(
      !edition.htmlBody.includes('photo-1549298916-b41d501d3772'),
      'Must never include white branded AF1 sneaker image'
    );

    // At least 3 featured products must have actual store product images
    const productsWithRealPhotos = edition.featuredProductIds.filter((id) => {
      const prod = INITIAL_PRODUCTS.find((p) => p.id === id);
      return Boolean(prod && prod.images.length > 0);
    });
    assert.ok(
      productsWithRealPhotos.length >= 3,
      `Expected >= 3 featured products with store product images, got ${productsWithRealPhotos.length}`
    );
  }

  assert.equal(designKeys.size, 3, 'All 3 daily editions must render distinct rebrand design keys');
});

test('composeDailyBrandedEmail supports currencyOverride and composeLocalizedCampaignBatches renders distinct NGN/USD/GBP editions', () => {
  const ngnEmail = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-09',
    themeKey: 'editorial_drop',
    editionNumber: 1,
    currencyOverride: 'NGN',
    storeBaseUrl: 'https://belvaraw.com',
  });
  const gbpEmail = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-09',
    themeKey: 'editorial_drop',
    editionNumber: 1,
    currencyOverride: 'GBP',
    storeBaseUrl: 'https://belvaraw.com',
  });
  const usdEmail = composeDailyBrandedEmail({
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    dateKey: '2026-12-09',
    themeKey: 'editorial_drop',
    editionNumber: 1,
    currencyOverride: 'USD',
    storeBaseUrl: 'https://belvaraw.com',
  });

  assert.equal(ngnEmail.currency, 'NGN');
  assert.ok(ngnEmail.htmlBody.includes('data-belvaraw-currency="NGN"'));
  assert.ok(ngnEmail.htmlBody.includes('₦'));

  assert.equal(gbpEmail.currency, 'GBP');
  assert.ok(gbpEmail.htmlBody.includes('data-belvaraw-currency="GBP"'));
  assert.ok(gbpEmail.htmlBody.includes('£'));

  assert.equal(usdEmail.currency, 'USD');
  assert.ok(usdEmail.htmlBody.includes('data-belvaraw-currency="USD"'));
  assert.ok(usdEmail.htmlBody.includes('$'));

  const users: RegisteredUser[] = [
    {
      id: 'u-ng',
      uid: 'u-ng',
      name: 'Tunde',
      email: 'tunde@example.com',
      city: 'Lagos',
      country: 'Nigeria',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u-uk',
      uid: 'u-uk',
      name: 'Clara',
      email: 'clara@example.com',
      city: 'London',
      country: 'United Kingdom',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u-us',
      uid: 'u-us',
      name: 'Devon',
      email: 'devon@example.com',
      city: 'New York',
      country: 'United States',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const campaign: DailyEmailCampaign = {
    id: 'cmp-multi-curr',
    campaignDate: '2026-12-09',
    editionNumber: 1,
    themeKey: ngnEmail.themeKey,
    themeLabel: ngnEmail.themeLabel,
    subject: ngnEmail.subject,
    preheader: ngnEmail.preheader,
    status: 'pending_authorization',
    adminNotifiedEmail: 'rawmarket360@gmail.com',
    adminDeliveryMode: 'preview_queue',
    recipientCount: 0,
    featuredProductIds: ngnEmail.featuredProductIds,
    linkCount: ngnEmail.linkCount,
    links: ngnEmail.links,
    htmlBody: ngnEmail.htmlBody,
    textBody: ngnEmail.textBody,
    createdAt: '2026-12-09T09:00:00.000Z',
  };

  const { batches, totalRecipients, breakdown } = composeLocalizedCampaignBatches({
    campaign,
    products: INITIAL_PRODUCTS,
    storeSettings: INITIAL_STORE_SETTINGS,
    users,
    orders: [],
    storeBaseUrl: 'https://belvaraw.com',
  });

  assert.equal(totalRecipients, 3);
  assert.equal(batches.length, 3);
  assert.equal(breakdown.NGN, 1);
  assert.equal(breakdown.GBP, 1);
  assert.equal(breakdown.USD, 1);

  const gbpBatch = batches.find((b) => b.currency === 'GBP');
  assert.ok(gbpBatch);
  assert.deepEqual(gbpBatch.recipientEmails, ['clara@example.com']);
  assert.ok(gbpBatch.htmlBody.includes('data-belvaraw-currency="GBP"'));
  assert.ok(gbpBatch.htmlBody.includes('£'));
});




