import type {
  CartItem,
  CheckoutFormState,
  OrderStatus,
  Product,
  RegisteredUser,
  SavedAddress,
  SavedShippingInfo,
  StoreOrder,
} from '../types';
import { normalizeCountryName } from './addressAutocomplete';

export const MAX_SAVED_ADDRESSES = 10;

function clean(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

export function sanitizeSavedAddress(
  input: Partial<SavedAddress> | null | undefined,
  fallbackId?: string
): SavedAddress | null {
  if (!input || typeof input !== 'object') return null;

  const shippingAddress = clean(input.shippingAddress).slice(0, 240);
  const city = clean(input.city).slice(0, 100);
  const postalCode = clean(input.postalCode).slice(0, 24);
  const country = normalizeCountryName(input.country).slice(0, 80) || 'Nigeria';
  const customerName = clean(input.customerName).slice(0, 120);
  const customerEmail = clean(input.customerEmail).slice(0, 254);
  const customerPhone = clean(input.customerPhone).slice(0, 40);

  if (!shippingAddress && !city) return null;

  const rawId = clean(input.id) || fallbackId || `addr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `addr-${Date.now()}`;
  const rawLabel = clean(input.label).slice(0, 48);
  const label = rawLabel || (city ? `${city} Address` : 'Saved Address');

  return {
    id: safeId,
    label,
    customerName,
    customerEmail,
    customerPhone,
    shippingAddress,
    city,
    country,
    postalCode,
    isDefault: Boolean(input.isDefault),
    updatedAt: clean(input.updatedAt) || new Date().toISOString(),
  };
}

export function normalizeSavedAddressList(
  rawList: Array<Partial<SavedAddress>> | null | undefined,
  legacyShipping?: SavedShippingInfo | null
): SavedAddress[] {
  const result: SavedAddress[] = [];
  const seenKeys = new Set<string>();

  const pushIfUnique = (candidate: SavedAddress | null) => {
    if (!candidate) return;
    const key = [
      candidate.shippingAddress.toLowerCase(),
      candidate.city.toLowerCase(),
      candidate.postalCode.toLowerCase(),
      candidate.country.toLowerCase(),
    ].join('|');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    result.push(candidate);
  };

  if (Array.isArray(rawList)) {
    for (let i = 0; i < rawList.length; i += 1) {
      pushIfUnique(sanitizeSavedAddress(rawList[i], `addr-saved-${i + 1}`));
      if (result.length >= MAX_SAVED_ADDRESSES) break;
    }
  }

  if (result.length === 0 && legacyShipping && (legacyShipping.shippingAddress || legacyShipping.city)) {
    pushIfUnique(
      sanitizeSavedAddress(
        {
          id: 'addr-primary',
          label: legacyShipping.city ? `${legacyShipping.city} (Primary)` : 'Primary Address',
          customerName: legacyShipping.customerName,
          customerEmail: legacyShipping.customerEmail,
          customerPhone: legacyShipping.customerPhone,
          shippingAddress: legacyShipping.shippingAddress,
          city: legacyShipping.city,
          country: legacyShipping.country,
          postalCode: legacyShipping.postalCode,
          isDefault: true,
          updatedAt: legacyShipping.updatedAt,
        },
        'addr-primary'
      )
    );
  }

  if (result.length > 0 && !result.some((a) => a.isDefault)) {
    result[0] = { ...result[0], isDefault: true };
  }

  return result.slice(0, MAX_SAVED_ADDRESSES);
}

export function upsertSavedAddress(
  list: SavedAddress[],
  input: Partial<SavedAddress> & { makeDefault?: boolean }
): SavedAddress[] {
  const sanitized = sanitizeSavedAddress({
    ...input,
    updatedAt: new Date().toISOString(),
  });
  if (!sanitized) return list;

  const normalizedKey = [
    sanitized.shippingAddress.toLowerCase(),
    sanitized.city.toLowerCase(),
    sanitized.postalCode.toLowerCase(),
    sanitized.country.toLowerCase(),
  ].join('|');

  const existingIndex = list.findIndex(
    (item) =>
      item.id === sanitized.id ||
      [
        item.shippingAddress.toLowerCase(),
        item.city.toLowerCase(),
        item.postalCode.toLowerCase(),
        item.country.toLowerCase(),
      ].join('|') === normalizedKey
  );

  const shouldBeDefault = input.makeDefault !== false || list.length === 0 || sanitized.isDefault;

  let next: SavedAddress[];
  if (existingIndex >= 0) {
    const existing = list[existingIndex];
    const merged: SavedAddress = {
      ...existing,
      ...sanitized,
      id: existing.id,
      label: clean(input.label) ? sanitized.label : existing.label,
      isDefault: shouldBeDefault ? true : existing.isDefault,
    };
    next = list.map((item, idx) =>
      idx === existingIndex
        ? merged
        : shouldBeDefault
        ? { ...item, isDefault: false }
        : item
    );
  } else {
    const base = shouldBeDefault ? list.map((item) => ({ ...item, isDefault: false })) : [...list];
    next = [{ ...sanitized, isDefault: shouldBeDefault }, ...base];
  }

  if (next.length > 0 && !next.some((a) => a.isDefault)) {
    next[0] = { ...next[0], isDefault: true };
  }

  return next.slice(0, MAX_SAVED_ADDRESSES);
}

export function removeSavedAddressById(list: SavedAddress[], addressId: string): SavedAddress[] {
  const next = list.filter((item) => item.id !== addressId);
  if (next.length > 0 && !next.some((a) => a.isDefault)) {
    next[0] = { ...next[0], isDefault: true };
  }
  return next;
}

export function setDefaultSavedAddressById(list: SavedAddress[], addressId: string): SavedAddress[] {
  if (!list.some((item) => item.id === addressId)) return list;
  return list.map((item) => ({
    ...item,
    isDefault: item.id === addressId,
  }));
}

export function getDefaultSavedAddress(list: SavedAddress[]): SavedAddress | null {
  if (list.length === 0) return null;
  return list.find((a) => a.isDefault) ?? list[0];
}

export function applySavedAddressToCheckoutForm(
  prev: CheckoutFormState,
  address: SavedAddress
): CheckoutFormState {
  return {
    ...prev,
    customerName: address.customerName || prev.customerName,
    customerEmail: address.customerEmail || prev.customerEmail,
    customerPhone: address.customerPhone || prev.customerPhone,
    shippingAddress: address.shippingAddress,
    city: address.city,
    country: normalizeCountryName(address.country) || prev.country,
    postalCode: address.postalCode,
  };
}

export function calculateProductDiscountUpdate(
  product: Product,
  options: { discountPercent?: number; newPriceUsd?: number }
): {
  updatedProduct: Product;
  previousPrice: number;
  newPrice: number;
  discountPercent: number;
  isPriceDrop: boolean;
} {
  const baseOriginal =
    typeof product.originalPrice === 'number' && product.originalPrice > product.price
      ? product.originalPrice
      : product.price;

  let nextPrice = product.price;
  let nextOriginal: number | undefined = product.originalPrice;
  let nextDiscountPercent = product.discountPercent ?? 0;

  if (typeof options.discountPercent === 'number' && Number.isFinite(options.discountPercent)) {
    const clampedPct = Math.max(0, Math.min(90, Math.round(options.discountPercent)));
    if (clampedPct === 0) {
      nextPrice = Number(baseOriginal.toFixed(2));
      nextOriginal = undefined;
      nextDiscountPercent = 0;
    } else {
      nextPrice = Number(Math.max(1, baseOriginal * (1 - clampedPct / 100)).toFixed(2));
      nextOriginal = Number(baseOriginal.toFixed(2));
      nextDiscountPercent = clampedPct;
    }
  } else if (typeof options.newPriceUsd === 'number' && Number.isFinite(options.newPriceUsd) && options.newPriceUsd > 0) {
    nextPrice = Number(options.newPriceUsd.toFixed(2));
    if (nextPrice < baseOriginal) {
      nextOriginal = Number(baseOriginal.toFixed(2));
      nextDiscountPercent = Math.max(1, Math.min(95, Math.round(((baseOriginal - nextPrice) / baseOriginal) * 100)));
    } else {
      nextOriginal = undefined;
      nextDiscountPercent = 0;
    }
  }

  const isPriceDrop = nextPrice < product.price;
  const updatedProduct: Product = {
    ...product,
    price: nextPrice,
    originalPrice: nextOriginal,
    discountPercent: nextDiscountPercent > 0 ? nextDiscountPercent : undefined,
    updatedAt: new Date().toISOString(),
  };

  return {
    updatedProduct,
    previousPrice: product.price,
    newPrice: nextPrice,
    discountPercent: nextDiscountPercent,
    isPriceDrop,
  };
}

export interface CartDiscountRecipient {
  email: string;
  name: string;
  preferredCurrency?: RegisteredUser['preferredCurrency'];
  country?: string;
}

/**
 * Finds every unique shopper who currently has `productId` in their cart
 * (combining registered user profiles with active carts and the active browser session cart).
 */
export function findCartDiscountRecipients(params: {
  productId: string;
  registeredUsers: RegisteredUser[];
  activeCart: CartItem[];
  activeSessionEmail?: string | null;
  activeSessionName?: string | null;
  activeSessionCurrency?: RegisteredUser['preferredCurrency'];
}): CartDiscountRecipient[] {
  const {
    productId,
    registeredUsers,
    activeCart,
    activeSessionEmail,
    activeSessionName,
    activeSessionCurrency,
  } = params;

  const byEmail = new Map<string, CartDiscountRecipient>();

  for (const regUser of registeredUsers) {
    if (!regUser.email || !regUser.email.includes('@')) continue;
    if (regUser.subscribedToEmails === false) continue;
    if (
      Array.isArray(regUser.activeCartProductIds) &&
      regUser.activeCartProductIds.includes(productId)
    ) {
      const key = regUser.email.trim().toLowerCase();
      if (!byEmail.has(key)) {
        byEmail.set(key, {
          email: regUser.email.trim(),
          name: regUser.name || 'Valued Client',
          preferredCurrency: regUser.preferredCurrency,
          country: regUser.country,
        });
      }
    }
  }

  const inActiveCart = activeCart.some((item) => item.productId === productId);
  const cleanSessionEmail = clean(activeSessionEmail);
  if (inActiveCart && cleanSessionEmail && cleanSessionEmail.includes('@')) {
    const key = cleanSessionEmail.toLowerCase();
    if (!byEmail.has(key)) {
      byEmail.set(key, {
        email: cleanSessionEmail,
        name: clean(activeSessionName) || 'Valued Client',
        preferredCurrency: activeSessionCurrency,
      });
    }
  }

  return Array.from(byEmail.values());
}

export function filterCustomerOrders(
  orders: StoreOrder[],
  options: {
    userEmail?: string | null;
    savedEmail?: string | null;
    userId?: string | null;
    recentOrderIds?: string[];
  }
): StoreOrder[] {
  const emails = new Set<string>();
  if (options.userEmail) emails.add(options.userEmail.trim().toLowerCase());
  if (options.savedEmail) emails.add(options.savedEmail.trim().toLowerCase());
  const recentSet = new Set(options.recentOrderIds ?? []);

  return orders
    .filter((ord) => {
      if (recentSet.has(ord.id)) return true;
      const ordWithUid = ord as StoreOrder & { userId?: string };
      if (options.userId && ordWithUid.userId === options.userId) return true;
      if (emails.size > 0 && ord.customerEmail && emails.has(ord.customerEmail.trim().toLowerCase())) {
        return true;
      }
      return false;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export const ORDER_STATUS_PROGRESS_STEPS: Array<{
  key: OrderStatus;
  label: string;
  description: string;
}> = [
  { key: 'processing', label: 'Order Received', description: 'Confirmed & queued for studio review' },
  { key: 'approved', label: 'Order Approved', description: 'Verified & approved by Belvaraw admin' },
  { key: 'packed', label: 'Packed & Sealed', description: 'Quality checked with studio garment seal' },
  { key: 'shipped', label: 'In Transit', description: 'Dispatched with live worldwide tracking' },
  { key: 'delivered', label: 'Delivered', description: 'Received at destination address' },
];

export function getOrderProgressIndex(status: OrderStatus): number {
  if (status === 'declined' || status === 'cancelled') return -1;
  return ORDER_STATUS_PROGRESS_STEPS.findIndex((step) => step.key === status);
}
