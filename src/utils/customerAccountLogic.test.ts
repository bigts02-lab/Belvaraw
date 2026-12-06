import test from 'node:test';
import assert from 'node:assert/strict';
import type { CartItem, CheckoutFormState, Product, RegisteredUser, StoreOrder } from '../types';
import {
  applySavedAddressToCheckoutForm,
  calculateProductDiscountUpdate,
  filterCustomerOrders,
  findCartDiscountRecipients,
  getDefaultSavedAddress,
  getOrderProgressIndex,
  normalizeSavedAddressList,
  removeSavedAddressById,
  setDefaultSavedAddressById,
  upsertSavedAddress,
} from './customerAccountLogic';

const SAMPLE_PRODUCT: Product = {
  id: 'prod-1',
  sku: 'RFH-001',
  name: 'Obsidian Heavy Hoodie',
  category: 'Tops',
  collection: 'Signature 26',
  price: 200,
  costPrice: 70,
  description: 'Heavyweight cotton hoodie',
  artworkType: 'mesh_hoodie',
  images: [],
  colors: [{ name: 'Black', hex: '#111111' }],
  sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
  sizeStock: { S: 5, M: 5, L: 5, XL: 5, '2XL': 3, '3XL': 2 },
  lowStockThreshold: 5,
  featured: true,
  unitsSold: 12,
  updatedAt: '2026-12-01T00:00:00.000Z',
};

test('upsertSavedAddress adds, deduplicates, sets default, and deletes cleanly', () => {
  let list = upsertSavedAddress([], {
    label: 'London Flat',
    customerName: 'Maya Cole',
    customerEmail: 'maya@example.com',
    customerPhone: '+44 7700 900123',
    shippingAddress: '10 Downing Street',
    city: 'London',
    country: 'United Kingdom',
    postalCode: 'SW1A 2AA',
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].isDefault, true);
  assert.equal(list[0].label, 'London Flat');

  // Add second address and make it default
  list = upsertSavedAddress(list, {
    label: 'Lagos Studio',
    customerName: 'Maya Cole',
    customerEmail: 'maya@example.com',
    customerPhone: '+234 809 555 0199',
    shippingAddress: '14 Bourdillon Road',
    city: 'Lagos',
    country: 'Nigeria',
    postalCode: '106104',
    makeDefault: true,
  });
  assert.equal(list.length, 2);
  assert.equal(getDefaultSavedAddress(list)?.city, 'Lagos');

  // Deduplicates same physical address instead of adding third entry
  list = upsertSavedAddress(list, {
    customerName: 'Maya Cole Updated',
    shippingAddress: '14 Bourdillon Road',
    city: 'Lagos',
    country: 'Nigeria',
    postalCode: '106104',
    makeDefault: true,
  });
  assert.equal(list.length, 2);
  assert.equal(getDefaultSavedAddress(list)?.customerName, 'Maya Cole Updated');

  // Switch default back to London Flat
  const london = list.find((a) => a.city === 'London');
  assert.ok(london);
  list = setDefaultSavedAddressById(list, london.id);
  assert.equal(getDefaultSavedAddress(list)?.city, 'London');

  // Delete default promotes remaining address to default
  list = removeSavedAddressById(list, london.id);
  assert.equal(list.length, 1);
  assert.equal(list[0].isDefault, true);
  assert.equal(list[0].city, 'Lagos');
});

test('normalizeSavedAddressList migrates legacy savedShippingInfo', () => {
  const migrated = normalizeSavedAddressList([], {
    customerName: 'Kenji Sato',
    customerEmail: 'kenji@example.jp',
    customerPhone: '+81 90 1234 5678',
    shippingAddress: '1-1 Shibuya',
    city: 'Tokyo',
    country: 'Japan',
    postalCode: '150-0002',
    updatedAt: '2026-12-01T00:00:00.000Z',
  });
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].isDefault, true);
  assert.equal(migrated[0].country, 'Japan');

  const baseForm: CheckoutFormState = {
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    shippingAddress: '',
    city: '',
    country: 'Nigeria',
    postalCode: '',
    paymentMethod: 'paystack',
  };
  const applied = applySavedAddressToCheckoutForm(baseForm, migrated[0]);
  assert.equal(applied.shippingAddress, '1-1 Shibuya');
  assert.equal(applied.city, 'Tokyo');
  assert.equal(applied.country, 'Japan');
  assert.equal(applied.postalCode, '150-0002');
});

test('calculateProductDiscountUpdate computes discount price drops and resets cleanly', () => {
  const drop20 = calculateProductDiscountUpdate(SAMPLE_PRODUCT, { discountPercent: 20 });
  assert.equal(drop20.isPriceDrop, true);
  assert.equal(drop20.previousPrice, 200);
  assert.equal(drop20.newPrice, 160);
  assert.equal(drop20.discountPercent, 20);
  assert.equal(drop20.updatedProduct.originalPrice, 200);

  // Applying a deeper 30% discount uses the preserved originalPrice (200 -> 140)
  const drop30 = calculateProductDiscountUpdate(drop20.updatedProduct, { discountPercent: 30 });
  assert.equal(drop30.isPriceDrop, true);
  assert.equal(drop30.newPrice, 140);
  assert.equal(drop30.updatedProduct.originalPrice, 200);

  // Resetting discount to 0 restores original price
  const cleared = calculateProductDiscountUpdate(drop30.updatedProduct, { discountPercent: 0 });
  assert.equal(cleared.isPriceDrop, false);
  assert.equal(cleared.newPrice, 200);
  assert.equal(cleared.updatedProduct.originalPrice, undefined);
  assert.equal(cleared.updatedProduct.discountPercent, undefined);
});

test('findCartDiscountRecipients finds both registered cart holders and active session shopper', () => {
  const users: RegisteredUser[] = [
    {
      id: 'u1',
      uid: 'u1',
      name: 'Ada Obi',
      email: 'ada@example.com',
      activeCartProductIds: ['prod-1'],
      preferredCurrency: 'NGN',
      subscribedToEmails: true,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'u2',
      uid: 'u2',
      name: 'Opted Out',
      email: 'optout@example.com',
      activeCartProductIds: ['prod-1'],
      subscribedToEmails: false,
      source: 'signup',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const activeCart: CartItem[] = [
    {
      id: 'prod-1::Black::L',
      productId: 'prod-1',
      sku: 'RFH-001',
      name: 'Obsidian Heavy Hoodie',
      price: 200,
      color: 'Black',
      colorHex: '#111111',
      size: 'L',
      quantity: 1,
      artworkType: 'mesh_hoodie',
    },
  ];

  const recipients = findCartDiscountRecipients({
    productId: 'prod-1',
    registeredUsers: users,
    activeCart,
    activeSessionEmail: 'shopper@example.co.uk',
    activeSessionName: 'Sam',
    activeSessionCurrency: 'GBP',
  });

  assert.equal(recipients.length, 2);
  assert.deepEqual(
    recipients.map((r) => r.email),
    ['ada@example.com', 'shopper@example.co.uk']
  );
});

test('filterCustomerOrders matches by email, userId, and recentOrderIds and computes progress index', () => {
  const orders: StoreOrder[] = [
    {
      id: 'ord-1',
      orderNumber: 'RFH-2050',
      customerName: 'Maya',
      customerEmail: 'maya@example.com',
      customerPhone: '+44 7700',
      shippingAddress: '10 Downing St',
      city: 'London',
      country: 'United Kingdom',
      postalCode: 'SW1A 2AA',
      trackingNumber: 'RFH-WW-123456',
      paymentMethod: 'stripe',
      items: [],
      subtotal: 200,
      shipping: 0,
      tax: 16,
      total: 216,
      status: 'approved',
      createdAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'ord-2',
      orderNumber: 'RFH-2051',
      customerName: 'Other',
      customerEmail: 'other@example.com',
      customerPhone: '+1 555',
      shippingAddress: '1 Main St',
      city: 'NYC',
      country: 'United States',
      postalCode: '10001',
      paymentMethod: 'stripe',
      items: [],
      subtotal: 100,
      shipping: 15,
      tax: 8,
      total: 123,
      status: 'declined',
      createdAt: '2026-12-06T10:00:00.000Z',
    },
  ];

  const mine = filterCustomerOrders(orders, { userEmail: 'MAYA@example.com' });
  assert.equal(mine.length, 1);
  assert.equal(mine[0].orderNumber, 'RFH-2050');
  assert.equal(getOrderProgressIndex('processing'), 0);
  assert.equal(getOrderProgressIndex('approved'), 1);
  assert.equal(getOrderProgressIndex('delivered'), 4);
  assert.equal(getOrderProgressIndex('declined'), -1);
});
