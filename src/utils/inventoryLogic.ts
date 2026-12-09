import type {
  CartItem,
  CheckoutFormState,
  CurrencyRates,
  OrderPaymentMethod,
  PaymentProviderConfig,
  PaymentProviderId,
  PaymentSettings,
  Product,
  SizeKey,
  StoreCurrency,
  StoreOrder,
} from '../types';

export const DEFAULT_EXCHANGE_RATES: CurrencyRates = {
  USD: 1,
  NGN: 1550,
  GBP: 0.79,
};

export const CURRENCY_META: Record<
  StoreCurrency,
  { code: StoreCurrency; symbol: string; label: string; locale: string; decimals: number }
> = {
  NGN: { code: 'NGN', symbol: '₦', label: 'Nigerian Naira (₦)', locale: 'en-NG', decimals: 0 },
  USD: { code: 'USD', symbol: '$', label: 'US Dollar ($)', locale: 'en-US', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', label: 'British Pound (£)', locale: 'en-GB', decimals: 2 },
};

export const ALL_SIZES: SizeKey[] = ['S', 'M', 'L', 'XL', '2XL', '3XL'];

export function calculateProductTotalStock(
  sizeStock: Record<SizeKey, number> | null | undefined
): number {
  if (!sizeStock || typeof sizeStock !== 'object') return 0;
  return ALL_SIZES.reduce((sum, sz) => {
    const val = Number(sizeStock[sz]);
    return sum + (Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
  }, 0);
}

export function isProductSoldOut(product: Pick<Product, 'sizeStock'>): boolean {
  return calculateProductTotalStock(product.sizeStock) === 0;
}

export type StockHealthStatus = 'out_of_stock' | 'low_stock' | 'healthy';

export function getStockStatus(totalStock: number, threshold: number): StockHealthStatus {
  if (totalStock <= 0) return 'out_of_stock';
  if (totalStock <= threshold) return 'low_stock';
  return 'healthy';
}

export function getEffectiveThreshold(product: Pick<Product, 'lowStockThreshold'>, globalThreshold: number): number {
  return product.lowStockThreshold > 0 ? product.lowStockThreshold : globalThreshold;
}

export interface LowStockTransition {
  product: Product;
  previousStock: number;
  currentStock: number;
  threshold: number;
  severity: 'LOW STOCK' | 'OUT OF STOCK';
}

/**
 * Identifies products that crossed into low-stock or out-of-stock territory
 * so automated email notifications fire cleanly without duplicate spam.
 */
export function detectLowStockTransitions(
  prevProducts: Product[],
  nextProducts: Product[],
  globalThreshold: number
): LowStockTransition[] {
  const prevById = new Map(prevProducts.map((p) => [p.id, p]));
  const transitions: LowStockTransition[] = [];

  for (const next of nextProducts) {
    const prev = prevById.get(next.id);
    const threshold = getEffectiveThreshold(next, globalThreshold);
    const nextStock = calculateProductTotalStock(next.sizeStock);
    const prevStock = prev ? calculateProductTotalStock(prev.sizeStock) : nextStock;

    const crossedIntoLow = prevStock > threshold && nextStock <= threshold;
    const crossedIntoOut = prevStock > 0 && nextStock === 0;
    const droppedFurtherWhileLow = prevStock <= threshold && nextStock < prevStock && nextStock > 0;

    if (crossedIntoOut || crossedIntoLow || droppedFurtherWhileLow) {
      transitions.push({
        product: next,
        previousStock: prevStock,
        currentStock: nextStock,
        threshold,
        severity: nextStock === 0 ? 'OUT OF STOCK' : 'LOW STOCK',
      });
    }
  }

  return transitions;
}

export interface StockDeductionResult {
  updatedProducts: Product[];
  insufficientItems: Array<{ productId: string; name: string; size: SizeKey; requested: number; available: number }>;
  triggeredAlerts: LowStockTransition[];
}

export function applyOrderStockDeduction(
  products: Product[],
  cartItems: CartItem[],
  globalThreshold: number
): StockDeductionResult {
  const insufficientItems: StockDeductionResult['insufficientItems'] = [];
  const productMap = new Map(
    products.map((p) => [
      p.id,
      {
        ...p,
        sizeStock: { ...p.sizeStock },
      },
    ])
  );

  for (const item of cartItems) {
    const prod = productMap.get(item.productId);
    if (!prod) {
      insufficientItems.push({
        productId: item.productId,
        name: item.name,
        size: item.size,
        requested: item.quantity,
        available: 0,
      });
      continue;
    }
    const available = prod.sizeStock[item.size] ?? 0;
    if (available < item.quantity) {
      insufficientItems.push({
        productId: item.productId,
        name: item.name,
        size: item.size,
        requested: item.quantity,
        available,
      });
    }
  }

  if (insufficientItems.length > 0) {
    return {
      updatedProducts: products,
      insufficientItems,
      triggeredAlerts: [],
    };
  }

  const nowIso = new Date().toISOString();
  for (const item of cartItems) {
    const prod = productMap.get(item.productId)!;
    prod.sizeStock[item.size] = Math.max(0, (prod.sizeStock[item.size] ?? 0) - item.quantity);
    prod.unitsSold = (prod.unitsSold ?? 0) + item.quantity;
    prod.updatedAt = nowIso;
  }

  const updatedProducts = products.map((p) => productMap.get(p.id)!);
  const triggeredAlerts = detectLowStockTransitions(products, updatedProducts, globalThreshold);

  return {
    updatedProducts,
    insufficientItems: [],
    triggeredAlerts,
  };
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  freeShippingRemaining: number;
}

export const FREE_SHIPPING_THRESHOLD = 250;
export const STANDARD_SHIPPING_FEE = 18;
export const TAX_RATE = 0.08;

export function calculateCartTotals(items: CartItem[]): CartTotals {
  const safeItems = Array.isArray(items)
    ? items.filter(
        (item): item is CartItem =>
          Boolean(item && typeof item === 'object') &&
          Number.isFinite(Number(item.quantity)) &&
          Number.isFinite(Number(item.price))
      )
    : [];
  const itemCount = safeItems.reduce((sum, item) => sum + Math.max(0, Number(item.quantity)), 0);
  const subtotal = Number(
    safeItems
      .reduce((sum, item) => sum + Math.max(0, Number(item.price)) * Math.max(0, Number(item.quantity)), 0)
      .toFixed(2)
  );
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  const total = Number((subtotal + shipping + tax).toFixed(2));
  const freeShippingRemaining = Math.max(0, Number((FREE_SHIPPING_THRESHOLD - subtotal).toFixed(2)));

  return { itemCount, subtotal, shipping, tax, total, freeShippingRemaining };
}

export function validateCheckoutForm(form: CheckoutFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.customerName.trim() || form.customerName.trim().length < 2) {
    errors.customerName = 'Full name is required.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim())) {
    errors.customerEmail = 'Enter a valid email address.';
  }
  if (!form.customerPhone.trim() || form.customerPhone.replace(/\D/g, '').length < 7) {
    errors.customerPhone = 'Enter a valid contact phone number.';
  }
  if (!form.shippingAddress.trim() || form.shippingAddress.trim().length < 5) {
    errors.shippingAddress = 'Street address is required.';
  }
  if (!form.city.trim()) {
    errors.city = 'City is required.';
  }
  if (!form.postalCode.trim() || form.postalCode.trim().length < 3) {
    errors.postalCode = 'Postal code is required.';
  }
  return errors;
}

export interface InventoryAnalyticsSnapshot {
  grossRevenue: number;
  orderCount: number;
  avgOrderValue: number;
  totalUnitsInStock: number;
  inventoryRetailValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  healthyCount: number;
  sellThroughRate: number;
  categoryBreakdown: Array<{
    category: string;
    unitsInStock: number;
    unitsSold: number;
    retailValue: number;
    lowStockSkus: number;
  }>;
  topSellingProducts: Array<{
    id: string;
    name: string;
    sku: string;
    unitsSold: number;
    revenue: number;
    stockRemaining: number;
  }>;
  attentionQueue: Array<{
    product: Product;
    totalStock: number;
    threshold: number;
    status: StockHealthStatus;
  }>;
}

export function computeInventoryAnalytics(
  products: Product[],
  orders: StoreOrder[],
  globalThreshold: number
): InventoryAnalyticsSnapshot {
  const validOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'declined');
  const grossRevenue = Number(
    validOrders.reduce((sum, o) => sum + o.total, 0).toFixed(2)
  );
  const orderCount = validOrders.length;
  const avgOrderValue = orderCount > 0 ? Number((grossRevenue / orderCount).toFixed(2)) : 0;

  let totalUnitsInStock = 0;
  let totalUnitsSold = 0;
  let inventoryRetailValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let healthyCount = 0;

  const categoryMap = new Map<
    string,
    { category: string; unitsInStock: number; unitsSold: number; retailValue: number; lowStockSkus: number }
  >();

  const attentionQueue: InventoryAnalyticsSnapshot['attentionQueue'] = [];

  for (const product of products) {
    const stock = calculateProductTotalStock(product.sizeStock);
    const threshold = getEffectiveThreshold(product, globalThreshold);
    const status = getStockStatus(stock, threshold);

    totalUnitsInStock += stock;
    totalUnitsSold += product.unitsSold;
    inventoryRetailValue += stock * product.price;

    if (status === 'out_of_stock') {
      outOfStockCount += 1;
      attentionQueue.push({ product, totalStock: stock, threshold, status });
    } else if (status === 'low_stock') {
      lowStockCount += 1;
      attentionQueue.push({ product, totalStock: stock, threshold, status });
    } else {
      healthyCount += 1;
    }

    const catEntry = categoryMap.get(product.category) ?? {
      category: product.category,
      unitsInStock: 0,
      unitsSold: 0,
      retailValue: 0,
      lowStockSkus: 0,
    };
    catEntry.unitsInStock += stock;
    catEntry.unitsSold += product.unitsSold;
    catEntry.retailValue = Number((catEntry.retailValue + stock * product.price).toFixed(2));
    if (status !== 'healthy') {
      catEntry.lowStockSkus += 1;
    }
    categoryMap.set(product.category, catEntry);
  }

  const totalHistoricalUnits = totalUnitsInStock + totalUnitsSold;
  const sellThroughRate =
    totalHistoricalUnits > 0
      ? Number(((totalUnitsSold / totalHistoricalUnits) * 100).toFixed(1))
      : 0;

  const topSellingProducts = [...products]
    .sort((a, b) => b.unitsSold * b.price - a.unitsSold * a.price)
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      unitsSold: p.unitsSold,
      revenue: Number((p.unitsSold * p.price).toFixed(2)),
      stockRemaining: calculateProductTotalStock(p.sizeStock),
    }));

  attentionQueue.sort((a, b) => a.totalStock - b.totalStock);

  return {
    grossRevenue,
    orderCount,
    avgOrderValue,
    totalUnitsInStock,
    inventoryRetailValue: Number(inventoryRetailValue.toFixed(2)),
    lowStockCount,
    outOfStockCount,
    healthyCount,
    sellThroughRate,
    categoryBreakdown: Array.from(categoryMap.values()).sort((a, b) => b.retailValue - a.retailValue),
    topSellingProducts,
    attentionQueue,
  };
}

export function getCurrencySymbol(currency: StoreCurrency = 'USD'): string {
  return CURRENCY_META[currency]?.symbol ?? '$';
}

export function convertPrice(
  baseUsdAmount: number,
  currency: StoreCurrency = 'USD',
  rates: CurrencyRates = DEFAULT_EXCHANGE_RATES
): number {
  const rate = rates[currency] ?? DEFAULT_EXCHANGE_RATES[currency] ?? 1;
  const converted = baseUsdAmount * rate;
  if (currency === 'NGN') {
    return Math.round(converted);
  }
  return Number(converted.toFixed(2));
}

export function convertToBaseUsd(
  displayAmount: number,
  currency: StoreCurrency = 'USD',
  rates: CurrencyRates = DEFAULT_EXCHANGE_RATES
): number {
  const rate = rates[currency] ?? DEFAULT_EXCHANGE_RATES[currency] ?? 1;
  if (rate <= 0) return Number(displayAmount.toFixed(2));
  return Number((displayAmount / rate).toFixed(2));
}

export function formatCurrency(
  amount: number,
  currency: StoreCurrency = 'USD',
  rates: CurrencyRates = DEFAULT_EXCHANGE_RATES
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.USD;
  const converted = convertPrice(amount, currency, rates);
  return `${meta.symbol}${converted.toLocaleString(meta.locale, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  })}`;
}

export function lookupOrderByTracking(orders: StoreOrder[], rawQuery: string): StoreOrder | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  const normalized = q.replace(/^#/, '');
  return (
    orders.find(
      (o) =>
        o.orderNumber.toLowerCase() === normalized ||
        (o.trackingNumber && o.trackingNumber.toLowerCase() === normalized) ||
        o.customerEmail.toLowerCase() === normalized
    ) ?? null
  );
}

export interface ProductGallerySlide {
  id: string;
  label: string;
  viewMode: 'front' | 'back' | 'detail' | 'campaign';
  imageUrl?: string;
  colorHex: string;
  accentHex?: string;
}

/**
 * Generates a full set of slideable product gallery views (Front, Alternate/Back,
 * Construction Detail, and Campaign Lookbook) for Quick View and Full PDP.
 */
export function buildProductSlides(
  product: Product,
  activeColorIndex: number,
  fallbackCampaignImage: string
): ProductGallerySlide[] {
  const activeColor = product.colors[activeColorIndex] ?? product.colors[0];
  const altColor =
    product.colors[(activeColorIndex + 1) % Math.max(1, product.colors.length)] ?? activeColor;

  const validImages = Array.isArray(product.images)
    ? product.images.map((src) => src.trim()).filter(Boolean)
    : [];

  if (validImages.length >= 2) {
    const multiLabels = [
      'Front Look',
      'Studio Front',
      'Studio Back',
      'Styled View',
      'Side Profile',
      'Motion Look',
      'Back Look',
      'Detail View',
    ];
    return validImages.map((imageUrl, idx) => ({
      id: `${product.id}-photo-${idx + 1}`,
      label: multiLabels[idx] ?? `Photo ${idx + 1}`,
      viewMode: 'front',
      imageUrl,
      colorHex: activeColor?.hex || '#141414',
      accentHex: activeColor?.accentHex,
    }));
  }

  const slides: ProductGallerySlide[] = [
    {
      id: `${product.id}-front`,
      label: 'Front View',
      viewMode: 'front',
      imageUrl: validImages[0],
      colorHex: activeColor?.hex || '#141414',
      accentHex: activeColor?.accentHex,
    },
    {
      id: `${product.id}-back`,
      label: 'Back View',
      viewMode: 'back',
      imageUrl: validImages[0],
      colorHex: activeColor?.hex || '#141414',
      accentHex: activeColor?.accentHex,
    },
    {
      id: `${product.id}-detail`,
      label: product.colors.length > 1 ? `${altColor.name} Edition` : 'Fabric Detail',
      viewMode: 'detail',
      imageUrl: validImages[0],
      colorHex: altColor?.hex || '#141414',
      accentHex: altColor?.accentHex,
    },
    {
      id: `${product.id}-campaign`,
      label: 'Editorial Look',
      viewMode: 'campaign',
      imageUrl: validImages[1] || fallbackCampaignImage,
      colorHex: activeColor?.hex || '#141414',
      accentHex: activeColor?.accentHex,
    },
  ];

  return slides;
}

/**
 * Selects up to `limit` related products for "You May Also Like", prioritizing
 * same category and collection while excluding the current product.
 */
export function getRelatedProducts(
  products: Product[],
  currentProductId: string,
  limit = 4
): Product[] {
  const current = products.find((p) => p.id === currentProductId);
  if (!current) return products.slice(0, limit);

  return products
    .filter((p) => p.id !== currentProductId)
    .sort((a, b) => {
      const scoreA =
        (a.category === current.category ? 3 : 0) +
        (a.collection === current.collection ? 2 : 0) +
        (a.featured ? 1 : 0);
      const scoreB =
        (b.category === current.category ? 3 : 0) +
        (b.collection === current.collection ? 2 : 0) +
        (b.featured ? 1 : 0);
      return scoreB - scoreA;
    })
    .slice(0, limit);
}

const PAYMENT_PROVIDER_ORDER: PaymentProviderId[] = [
  'paystack',
  'flutterwave',
  'stripe',
  'paypal',
  'bank_transfer',
  'cod',
];

/**
 * Blocks private secret keys from ever being entered into public browser/Firestore fields.
 */
export function isSecretKeyPattern(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /(^sk_(live|test)_|^rk_(live|test)_|^FLWSECK|whsec_|-----BEGIN)/i.test(trimmed);
}

/**
 * Returns all payment providers that are both connected and marked active,
 * with the primary provider placed first.
 */
export function getActivePaymentProviders(
  payments?: PaymentSettings
): PaymentProviderConfig[] {
  if (!payments?.providers) return [];
  const activeList = PAYMENT_PROVIDER_ORDER
    .map((id) => payments.providers[id])
    .filter((p): p is PaymentProviderConfig => Boolean(p && p.connected && p.active));

  return activeList.sort((a, b) => {
    if (a.id === payments.primaryProviderId) return -1;
    if (b.id === payments.primaryProviderId) return 1;
    return 0;
  });
}

export function getPrimaryActiveProvider(
  payments?: PaymentSettings
): PaymentProviderConfig | null {
  const active = getActivePaymentProviders(payments);
  return active[0] ?? null;
}

export function getPaymentMethodLabel(method: OrderPaymentMethod): string {
  switch (method) {
    case 'paystack':
      return 'Paystack';
    case 'flutterwave':
      return 'Flutterwave';
    case 'stripe':
      return 'Stripe';
    case 'paypal':
      return 'PayPal Express';
    case 'bank_transfer':
      return 'Direct Bank Transfer';
    case 'cod':
      return 'Cash on Delivery';
    case 'card':
    default:
      return 'Card Payment';
  }
}


