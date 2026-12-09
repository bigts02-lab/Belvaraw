import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrderStockDeduction,
  buildProductSlides,
  calculateCartTotals,
  calculateProductTotalStock,
  computeInventoryAnalytics,
  convertToBaseUsd,
  DEFAULT_EXCHANGE_RATES,
  detectLowStockTransitions,
  formatCurrency,
  getActivePaymentProviders,
  getPaymentMethodLabel,
  getPrimaryActiveProvider,
  getRelatedProducts,
  getStockStatus,
  isSecretKeyPattern,
  lookupOrderByTracking,
  validateCheckoutForm,
} from './inventoryLogic';
import type { CartItem, PaymentSettings, Product, StoreOrder } from '../types';

const sampleProducts: Product[] = [
  {
    id: 'p-1',
    sku: 'RFH-CROC-01',
    name: 'RFH CROC LEATHER TOP',
    category: 'Outerwear',
    collection: 'Disciples 26',
    price: 685.98,
    costPrice: 240,
    description: 'Crocodile-embossed leather boxy shirt.',
    artworkType: 'photo',
    images: [],
    colors: [{ name: 'Obsidian Black', hex: '#141414' }],
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
    sizeStock: { S: 1, M: 2, L: 3, XL: 2, '2XL': 0, '3XL': 0 },
    lowStockThreshold: 6,
    featured: true,
    unitsSold: 14,
    updatedAt: '2026-12-03T10:00:00.000Z',
  },
  {
    id: 'p-2',
    sku: 'RFH-THRM-02',
    name: 'RFH THERMAL HEAT SHIRT',
    category: 'Tops',
    collection: 'Thermal Drop',
    price: 91.46,
    costPrice: 32,
    description: 'Thermal heat-map camp collar shirt.',
    artworkType: 'photo',
    images: [],
    colors: [{ name: 'Infrared', hex: '#EA580C' }],
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
    sizeStock: { S: 0, M: 0, L: 0, XL: 0, '2XL': 0, '3XL': 0 },
    lowStockThreshold: 5,
    featured: true,
    unitsSold: 38,
    updatedAt: '2026-12-03T10:00:00.000Z',
  },
];

test('calculateProductTotalStock sums all sizes accurately', () => {
  assert.equal(calculateProductTotalStock(sampleProducts[0].sizeStock), 8);
  assert.equal(calculateProductTotalStock(sampleProducts[1].sizeStock), 0);
});

test('getStockStatus distinguishes healthy, low_stock, and out_of_stock', () => {
  assert.equal(getStockStatus(0, 5), 'out_of_stock');
  assert.equal(getStockStatus(5, 5), 'low_stock');
  assert.equal(getStockStatus(3, 5), 'low_stock');
  assert.equal(getStockStatus(12, 5), 'healthy');
});

test('applyOrderStockDeduction decrements size stock and detects low-stock transition', () => {
  const cart: CartItem[] = [
    {
      id: 'p-1::Obsidian Black::L',
      productId: 'p-1',
      sku: 'RFH-CROC-01',
      name: 'RFH CROC LEATHER TOP',
      price: 685.98,
      color: 'Obsidian Black',
      colorHex: '#141414',
      size: 'L',
      quantity: 3,
      artworkType: 'photo',
    },
  ];

  const result = applyOrderStockDeduction(sampleProducts, cart, 5);
  assert.equal(result.insufficientItems.length, 0);
  assert.equal(result.updatedProducts[0].sizeStock.L, 0);
  assert.equal(calculateProductTotalStock(result.updatedProducts[0].sizeStock), 5);
  assert.equal(result.triggeredAlerts.length, 1);
  assert.equal(result.triggeredAlerts[0].severity, 'LOW STOCK');
  assert.equal(result.triggeredAlerts[0].currentStock, 5);
});

test('applyOrderStockDeduction blocks order when requested quantity exceeds size stock', () => {
  const cart: CartItem[] = [
    {
      id: 'p-1::Obsidian Black::S',
      productId: 'p-1',
      sku: 'RFH-CROC-01',
      name: 'RFH CROC LEATHER TOP',
      price: 685.98,
      color: 'Obsidian Black',
      colorHex: '#141414',
      size: 'S',
      quantity: 4,
      artworkType: 'photo',
    },
  ];
  const result = applyOrderStockDeduction(sampleProducts, cart, 5);
  assert.equal(result.insufficientItems.length, 1);
  assert.equal(result.updatedProducts[0].sizeStock.S, 1);
});

test('detectLowStockTransitions catches out-of-stock drop', () => {
  const nextProducts = [
    {
      ...sampleProducts[0],
      sizeStock: { S: 0, M: 0, L: 0, XL: 0, '2XL': 0, '3XL': 0 },
    },
    sampleProducts[1],
  ];
  const transitions = detectLowStockTransitions(sampleProducts, nextProducts, 5);
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].severity, 'OUT OF STOCK');
});

test('calculateCartTotals computes free shipping threshold and tax properly', () => {
  const underThreshold = calculateCartTotals([
    {
      id: 'item-1',
      productId: 'p-2',
      sku: 'RFH-THRM-02',
      name: 'RFH THERMAL HEAT SHIRT',
      price: 100,
      color: 'Infrared',
      colorHex: '#EA580C',
      size: 'M',
      quantity: 1,
      artworkType: 'photo',
    },
  ]);
  assert.equal(underThreshold.shipping, 18);
  assert.equal(underThreshold.tax, 8);
  assert.equal(underThreshold.total, 126);
  assert.equal(underThreshold.freeShippingRemaining, 150);

  const overThreshold = calculateCartTotals([
    {
      id: 'item-2',
      productId: 'p-1',
      sku: 'RFH-CROC-01',
      name: 'RFH CROC LEATHER TOP',
      price: 300,
      color: 'Obsidian Black',
      colorHex: '#141414',
      size: 'M',
      quantity: 1,
      artworkType: 'photo',
    },
  ]);
  assert.equal(overThreshold.shipping, 0);
  assert.equal(overThreshold.freeShippingRemaining, 0);
});

test('validateCheckoutForm rejects empty required inputs', () => {
  const errs = validateCheckoutForm({
    customerName: '',
    customerEmail: 'bad-email',
    customerPhone: '123',
    shippingAddress: '',
    city: '',
    country: 'Nigeria',
    postalCode: '',
    paymentMethod: 'card',
  });
  assert.ok(errs.customerName);
  assert.ok(errs.customerEmail);
  assert.ok(errs.customerPhone);
  assert.ok(errs.shippingAddress);
  assert.ok(errs.city);
  assert.ok(errs.postalCode);
});

test('computeInventoryAnalytics calculates KPIs and excludes cancelled orders', () => {
  const orders: StoreOrder[] = [
    {
      id: 'ord-1',
      orderNumber: 'RFH-2041',
      customerName: 'Zara Mensah',
      customerEmail: 'zara@example.com',
      customerPhone: '+15551234567',
      shippingAddress: '120 Mercer St',
      city: 'New York',
      postalCode: '10012',
      paymentMethod: 'card',
      items: [],
      subtotal: 685.98,
      shipping: 0,
      tax: 54.88,
      total: 740.86,
      status: 'shipped',
      createdAt: '2026-12-03T12:00:00.000Z',
    },
    {
      id: 'ord-2',
      orderNumber: 'RFH-2042',
      customerName: 'Cancelled Test',
      customerEmail: 'cancel@example.com',
      customerPhone: '+15550000000',
      shippingAddress: '10 Main St',
      city: 'London',
      postalCode: 'SW1A',
      paymentMethod: 'card',
      items: [],
      subtotal: 200,
      shipping: 18,
      tax: 16,
      total: 234,
      status: 'cancelled',
      createdAt: '2026-12-03T13:00:00.000Z',
    },
  ];
  const snap = computeInventoryAnalytics(sampleProducts, orders, 5);
  assert.equal(snap.grossRevenue, 740.86);
  assert.equal(snap.orderCount, 1);
  assert.equal(snap.totalUnitsInStock, 8);
  assert.equal(snap.outOfStockCount, 1);
  assert.equal(snap.healthyCount, 1);
  assert.equal(snap.attentionQueue.length, 1);
});

test('buildProductSlides returns 4 distinct slideable gallery angles for single/empty-image items', () => {
  const slides = buildProductSlides(sampleProducts[0], 0, '/fallback.jpg');
  assert.equal(slides.length, 4);
  assert.deepEqual(
    slides.map((s) => s.viewMode),
    ['front', 'back', 'detail', 'campaign']
  );
  assert.equal(slides[3].imageUrl, '/fallback.jpg');
});

test('buildProductSlides preserves all 7 un-mirrored gallery photos for multi-photo products', () => {
  const sevenImages = Array.from({ length: 7 }, (_, i) => `/assets/aistudio/photo-${i + 1}.jpeg`);
  const multiPhotoProduct: Product = {
    ...sampleProducts[0],
    images: sevenImages,
  };
  const slides = buildProductSlides(multiPhotoProduct, 0, '/fallback.jpg');
  assert.equal(slides.length, 7);
  assert.deepEqual(
    slides.map((s) => s.imageUrl),
    sevenImages
  );
  assert.ok(slides.every((s) => s.viewMode === 'front'));
});

test('getRelatedProducts excludes current item and respects limit', () => {
  const related = getRelatedProducts(sampleProducts, 'p-1', 4);
  assert.equal(related.length, 1);
  assert.equal(related[0].id, 'p-2');
});

test('multi-currency formatting supports NGN, USD, and GBP with reverse base conversion', () => {
  assert.equal(formatCurrency(100, 'USD', DEFAULT_EXCHANGE_RATES), '$100.00');
  assert.equal(formatCurrency(100, 'GBP', DEFAULT_EXCHANGE_RATES), '£79.00');
  assert.equal(formatCurrency(100, 'NGN', DEFAULT_EXCHANGE_RATES), '₦155,000');
  assert.equal(convertToBaseUsd(155000, 'NGN', DEFAULT_EXCHANGE_RATES), 100);
  assert.equal(convertToBaseUsd(79, 'GBP', DEFAULT_EXCHANGE_RATES), 100);
});

test('lookupOrderByTracking finds order by orderNumber, trackingNumber, or email', () => {
  const sampleOrders: StoreOrder[] = [
    {
      id: 'ord-ng-1',
      orderNumber: 'RFH-2048',
      trackingNumber: 'DHL-NG-884120',
      customerName: 'Amara Okafor',
      customerEmail: 'amara@example.com',
      customerPhone: '+2348095550101',
      shippingAddress: '14 Admiralty Way',
      city: 'Lagos',
      country: 'Nigeria',
      postalCode: '106104',
      paymentMethod: 'card',
      items: [],
      subtotal: 250,
      shipping: 0,
      tax: 20,
      total: 270,
      status: 'shipped',
      createdAt: '2026-12-03T12:00:00.000Z',
    },
  ];
  assert.equal(lookupOrderByTracking(sampleOrders, '#RFH-2048')?.id, 'ord-ng-1');
  assert.equal(lookupOrderByTracking(sampleOrders, 'dhl-ng-884120')?.id, 'ord-ng-1');
  assert.equal(lookupOrderByTracking(sampleOrders, 'AMARA@example.com')?.id, 'ord-ng-1');
  assert.equal(lookupOrderByTracking(sampleOrders, 'RFH-9999'), null);
});

test('payment helpers guard secret keys and prioritize primary active provider', () => {
  assert.equal(isSecretKeyPattern('sk_live_abc123'), true);
  assert.equal(isSecretKeyPattern('FLWSECK_TEST-xyz'), true);
  assert.equal(isSecretKeyPattern('pk_live_abc123'), false);
  assert.equal(getPaymentMethodLabel('paystack'), 'Paystack');
  assert.equal(getPaymentMethodLabel('bank_transfer'), 'Direct Bank Transfer');

  const paymentConfig: PaymentSettings = {
    primaryProviderId: 'stripe',
    updatedAt: '2026-12-03T16:00:00.000Z',
    providers: {
      paystack: {
        id: 'paystack',
        name: 'Paystack',
        tagline: 'NG Cards',
        regionLabel: 'Nigeria',
        supportedCurrencies: ['NGN', 'USD'],
        connected: true,
        active: true,
        mode: 'live',
        merchantLabel: 'RFH Lagos',
      },
      flutterwave: {
        id: 'flutterwave',
        name: 'Flutterwave',
        tagline: 'Africa',
        regionLabel: 'Africa',
        supportedCurrencies: ['NGN'],
        connected: true,
        active: false,
        mode: 'test',
        merchantLabel: 'Paused',
      },
      stripe: {
        id: 'stripe',
        name: 'Stripe',
        tagline: 'Global',
        regionLabel: 'Global',
        supportedCurrencies: ['USD', 'GBP'],
        connected: true,
        active: true,
        mode: 'live',
        merchantLabel: 'RFH Global',
      },
      paypal: {
        id: 'paypal',
        name: 'PayPal Express',
        tagline: 'Global',
        regionLabel: 'Global',
        supportedCurrencies: ['USD', 'GBP'],
        connected: false,
        active: false,
        mode: 'test',
        merchantLabel: '',
      },
      bank_transfer: {
        id: 'bank_transfer',
        name: 'Direct Bank Transfer',
        tagline: 'Wire',
        regionLabel: 'Nigeria',
        supportedCurrencies: ['NGN'],
        connected: false,
        active: false,
        mode: 'live',
        merchantLabel: '',
      },
      cod: {
        id: 'cod',
        name: 'Cash on Delivery',
        tagline: 'COD',
        regionLabel: 'Lagos',
        supportedCurrencies: ['NGN'],
        connected: false,
        active: false,
        mode: 'live',
        merchantLabel: '',
      },
    },
  };

  const active = getActivePaymentProviders(paymentConfig);
  assert.equal(active.length, 2);
  assert.equal(active[0].id, 'stripe');
  assert.equal(getPrimaryActiveProvider(paymentConfig)?.id, 'stripe');
});



