import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  limit,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  DEFAULT_STORE_CATEGORIES,
  INITIAL_ACTIVITIES,
  INITIAL_ALERT_LOGS,
  INITIAL_ALERT_SETTINGS,
  INITIAL_EMAIL_RECORDS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_REGISTERED_USERS,
  INITIAL_STORE_SETTINGS,
} from '../data/catalog';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedAdminUser,
  onAuthStateChanged,
  OperationType,
  reloadCurrentUser,
  resendCurrentUserVerification,
  resetPasswordByEmail,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutUser,
  signUpWithEmailPassword,
  testConnection,
} from '../firebase';
import {
  formatFirebaseAuthError,
  normalizeAuthMethodsConfig,
  toggleAuthMethodConfig,
} from '../utils/authHelpers';
import {
  DEFAULT_WEBSITE_NOREPLY_CONFIG,
  buildFormattedFromHeader,
  getEffectiveNoReplyEmail,
  normalizeWebsiteNoReplyConfig,
  resolveLiveWebsiteUrl,
  type WebsiteNoReplyConfig,
} from '../utils/mailConfig';
import {
  isLegacyFakeSeedProduct,
  needsCatalogCloudSync,
  reconcileRealCatalogProducts,
} from '../utils/catalogReconcile';
import type {
  ActivityType,
  AdminEmailNotificationLog,
  AdminEmailRecord,
  AlertSettings,
  AuthMethodKey,
  AuthMethodsConfig,
  CartItem,
  CheckoutFormState,
  CodeSessionUser,
  DailyEmailCampaign,
  DailyEmailThemeKey,
  DepartmentKey,
  LowStockAlertLog,
  OrderStatus,
  PaymentProviderConfig,
  PaymentProviderId,
  PaymentSettings,
  Product,
  ProductCategory,
  RegisteredUser,
  ReviewScope,
  SavedAddress,
  SavedShippingInfo,
  SizeKey,
  StoreActivity,
  StoreCategoryItem,
  StoreCurrency,
  StoreOrder,
  StoreReview,
  StoreSettings,
} from '../types';
import { sanitizeSavedShippingInfo } from '../utils/addressAutocomplete';
import {
  calculateProductDiscountUpdate,
  filterCustomerOrders,
  findCartDiscountRecipients,
  getDefaultSavedAddress,
  normalizeSavedAddressList,
  removeSavedAddressById,
  setDefaultSavedAddressById,
  upsertSavedAddress,
} from '../utils/customerAccountLogic';
import {
  ALL_SIZES,
  applyOrderStockDeduction,
  calculateCartTotals,
  calculateProductTotalStock,
  computeInventoryAnalytics,
  convertPrice,
  detectLowStockTransitions,
  formatCurrency,
  getActivePaymentProviders,
  getEffectiveThreshold,
  type InventoryAnalyticsSnapshot,
} from '../utils/inventoryLogic';
import {
  detectCurrencyFromBrowserSignals,
  detectCurrencyFromCountry,
  type DetectedLocationCurrency,
} from '../utils/locationCurrency';
import {
  createCategorySlug,
  normalizeStoreCategories,
  sanitizePaymentProviderConfig,
} from '../utils/paymentConfig';
import {
  composeDailyBrandedEmail,
  composeLocalizedCampaignBatches,
  composeThreeDailyBrandedEmails,
  getPendingCampaignsNeedingReminder,
  getTodayDateKey,
  pickDailyThemeKey,
  refreshCampaignsWithStoreSettings,
} from '../utils/dailyEmailComposer';
import {
  generateRealisticReviews,
  isAllowedProductImageSrc,
  sanitizeOptionalProductUrl,
  validateReviewInput,
} from '../utils/reviewsLogic';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeep(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

function stripServerMetaFields<T>(value: T): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }
  const clone: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  delete clone.serverCreatedAt;
  delete clone.serverUpdatedAt;
  delete clone.serverSentAt;
  if (clone.updatedAt && typeof clone.updatedAt !== 'string') {
    delete clone.updatedAt;
  }
  return clone as T;
}

export interface PaymentSecretMeta {
  source: 'env' | 'runtime' | 'none';
  maskedKey: string | null;
  liveVerified: boolean;
}

function mergePaymentSettings(incoming?: Partial<PaymentSettings>): PaymentSettings {
  const defaults = INITIAL_STORE_SETTINGS.payments;
  if (!incoming) return defaults;
  const mergedProviders = { ...defaults.providers };
  if (incoming.providers) {
    (Object.keys(defaults.providers) as PaymentProviderId[]).forEach((id) => {
      mergedProviders[id] = sanitizePaymentProviderConfig(
        defaults.providers[id],
        incoming.providers?.[id]
      );
    });
  }
  return {
    primaryProviderId: incoming.primaryProviderId ?? defaults.primaryProviderId,
    providers: mergedProviders,
    updatedAt: incoming.updatedAt ?? defaults.updatedAt,
  };
}

const STORAGE_KEY = 'rfh_store_state_v1';
const CURRENCY_PREF_STORAGE_KEY = 'rfh_visitor_currency_pref_v1';
const SAVED_SHIPPING_STORAGE_KEY = 'rfh_saved_shipping_v1';
const SAVED_ADDRESSES_STORAGE_KEY = 'rfh_saved_addresses_v1';
const RECENT_ORDER_IDS_STORAGE_KEY = 'rfh_recent_order_ids_v1';
const LIKED_PRODUCTS_STORAGE_KEY = 'rfh_liked_products_v1';

export type VisitorCurrencyPreference = 'auto' | StoreCurrency;

function loadLikedProductIds(): string[] {
  try {
    const raw = window.localStorage.getItem(LIKED_PRODUCTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, 200)
      : [];
  } catch {
    return [];
  }
}

function loadSavedShippingInfo(): SavedShippingInfo | null {
  try {
    const raw = window.localStorage.getItem(SAVED_SHIPPING_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeSavedShippingInfo(JSON.parse(raw) as Partial<SavedShippingInfo>);
  } catch {
    return null;
  }
}

function loadSavedAddresses(legacyShipping: SavedShippingInfo | null): SavedAddress[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ADDRESSES_STORAGE_KEY);
    if (raw) {
      return normalizeSavedAddressList(
        JSON.parse(raw) as Array<Partial<SavedAddress>>,
        legacyShipping
      );
    }
  } catch {
    // Ignore storage errors
  }
  return normalizeSavedAddressList([], legacyShipping);
}

function loadRecentOrderIds(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_ORDER_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, 40)
      : [];
  } catch {
    return [];
  }
}

function loadCurrencyPreference(): VisitorCurrencyPreference {
  try {
    const raw = window.localStorage.getItem(CURRENCY_PREF_STORAGE_KEY);
    if (raw === 'NGN' || raw === 'USD' || raw === 'GBP' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

function detectInitialLocationCurrency(fallbackCurrency: StoreCurrency): DetectedLocationCurrency {
  if (typeof window === 'undefined') {
    return {
      countryCode: null,
      regionLabel: 'Store Default',
      currency: fallbackCurrency,
      source: 'store_default',
    };
  }

  const params = new URLSearchParams(window.location.search);
  const queryCountry = params.get('country');
  if (queryCountry) {
    const fromQuery = detectCurrencyFromCountry(queryCountry, 'query');
    if (fromQuery) return fromQuery;
  }

  let timeZone: string | null = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    timeZone = null;
  }

  const languages =
    typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
        ? [navigator.language]
        : []
      : [];

  return detectCurrencyFromBrowserSignals({
    timeZone,
    languages,
    fallbackCurrency,
  });
}

interface PersistedState {
  products: Product[];
  catalogClearedByAdmin: boolean;
  orders: StoreOrder[];
  reviews: StoreReview[];
  registeredUsers: RegisteredUser[];
  emailCampaigns: DailyEmailCampaign[];
  emailRecords: AdminEmailRecord[];
  activities: StoreActivity[];
  alertLogs: LowStockAlertLog[];
  notificationLogs: AdminEmailNotificationLog[];
  alertSettings: AlertSettings;
  storeSettings: StoreSettings;
  cart: CartItem[];
}

function loadLocalState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        products: INITIAL_PRODUCTS,
        catalogClearedByAdmin: false,
        orders: INITIAL_ORDERS,
        reviews: [],
        registeredUsers: INITIAL_REGISTERED_USERS,
        emailCampaigns: [],
        emailRecords: INITIAL_EMAIL_RECORDS,
        activities: INITIAL_ACTIVITIES,
        alertLogs: INITIAL_ALERT_LOGS,
        notificationLogs: [],
        alertSettings: INITIAL_ALERT_SETTINGS,
        storeSettings: INITIAL_STORE_SETTINGS,
        cart: [],
      };
    }
    const rawParsed = JSON.parse(raw) as unknown;
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      throw new Error('Invalid cached storefront state');
    }
    const parsed = rawParsed as Partial<PersistedState>;
    const catalogClearedByAdmin = Boolean(parsed.catalogClearedByAdmin);

    const mergedProducts: Product[] = reconcileRealCatalogProducts(
      Array.isArray(parsed.products) ? parsed.products : [],
      INITIAL_PRODUCTS,
      { catalogClearedByAdmin }
    );

    const mergedCategories = (() => {
      const normalized = normalizeStoreCategories(
        parsed.storeSettings?.categories,
        DEFAULT_STORE_CATEGORIES
      );
      const existingSlugs = new Set(normalized.map((c) => c.slug.toLowerCase()));
      const missingCore = DEFAULT_STORE_CATEGORIES.filter(
        (c) =>
          (c.slug === 'Bags' || c.slug === 'Shoes') &&
          !existingSlugs.has(c.slug.toLowerCase())
      );
      return missingCore.length > 0 ? [...normalized, ...missingCore] : normalized;
    })();

    const filterPlainObjects = <T,>(val: unknown): T[] =>
      Array.isArray(val)
        ? val.filter((item): item is T => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
        : [];

    const safeOrders = filterPlainObjects<StoreOrder>(parsed.orders).filter(
      (o) => typeof o.id === 'string' && Array.isArray(o.items)
    );
    const safeReviews = filterPlainObjects<StoreReview>(parsed.reviews).filter(
      (r) =>
        typeof r.id === 'string' &&
        (r.scope === 'store' || r.scope === 'product') &&
        Number.isFinite(Number(r.rating))
    );
    const safeUsers = filterPlainObjects<RegisteredUser>(parsed.registeredUsers).filter(
      (u) => typeof u.id === 'string' && typeof u.email === 'string'
    );
    const safeCampaigns = filterPlainObjects<DailyEmailCampaign>(parsed.emailCampaigns).filter(
      (c) => typeof c.id === 'string' && typeof c.campaignDate === 'string'
    );
    const safeEmailRecords = filterPlainObjects<AdminEmailRecord>(parsed.emailRecords).filter(
      (r) => typeof r.id === 'string' && typeof r.subject === 'string'
    );
    const safeActivities = filterPlainObjects<StoreActivity>(parsed.activities).filter(
      (a) => typeof a.id === 'string' && typeof a.title === 'string'
    );
    const safeAlertLogs = filterPlainObjects<LowStockAlertLog>(parsed.alertLogs).filter(
      (a) => typeof a.id === 'string'
    );
    const safeNotificationLogs = filterPlainObjects<AdminEmailNotificationLog>(parsed.notificationLogs).filter(
      (n) => typeof n.id === 'string'
    );
    const safeCart = filterPlainObjects<CartItem>(parsed.cart).filter(
      (item) =>
        typeof item.productId === 'string' &&
        Number.isFinite(Number(item.quantity)) &&
        Number(item.quantity) > 0 &&
        Number.isFinite(Number(item.price))
    );

    const rawCurrency = parsed.storeSettings?.currency;
    const safeCurrency: StoreCurrency =
      rawCurrency === 'NGN' || rawCurrency === 'USD' || rawCurrency === 'GBP'
        ? rawCurrency
        : INITIAL_STORE_SETTINGS.currency;

    const rawRates = parsed.storeSettings?.exchangeRates;
    const safeExchangeRates = {
      USD:
        rawRates && Number.isFinite(Number(rawRates.USD)) && Number(rawRates.USD) > 0
          ? Number(rawRates.USD)
          : INITIAL_STORE_SETTINGS.exchangeRates.USD,
      NGN:
        rawRates && Number.isFinite(Number(rawRates.NGN)) && Number(rawRates.NGN) > 0
          ? Number(rawRates.NGN)
          : INITIAL_STORE_SETTINGS.exchangeRates.NGN,
      GBP:
        rawRates && Number.isFinite(Number(rawRates.GBP)) && Number(rawRates.GBP) > 0
          ? Number(rawRates.GBP)
          : INITIAL_STORE_SETTINGS.exchangeRates.GBP,
    };

    return {
      products: mergedProducts,
      catalogClearedByAdmin,
      orders: Array.isArray(parsed.orders) ? safeOrders : INITIAL_ORDERS,
      reviews: safeReviews,
      registeredUsers: Array.isArray(parsed.registeredUsers)
        ? safeUsers
        : INITIAL_REGISTERED_USERS,
      emailCampaigns: safeCampaigns,
      emailRecords:
        safeEmailRecords.length > 0 ? safeEmailRecords : INITIAL_EMAIL_RECORDS,
      activities: Array.isArray(parsed.activities) ? safeActivities : INITIAL_ACTIVITIES,
      alertLogs: Array.isArray(parsed.alertLogs) ? safeAlertLogs : INITIAL_ALERT_LOGS,
      notificationLogs: safeNotificationLogs,
      alertSettings: parsed.alertSettings && typeof parsed.alertSettings === 'object'
        ? {
            ...INITIAL_ALERT_SETTINGS,
            ...parsed.alertSettings,
          }
        : INITIAL_ALERT_SETTINGS,
      storeSettings: parsed.storeSettings && typeof parsed.storeSettings === 'object'
        ? {
            ...INITIAL_STORE_SETTINGS,
            ...parsed.storeSettings,
            currency: safeCurrency,
            exchangeRates: safeExchangeRates,
            contact: {
              ...INITIAL_STORE_SETTINGS.contact,
              ...(parsed.storeSettings.contact && typeof parsed.storeSettings.contact === 'object'
                ? parsed.storeSettings.contact
                : {}),
              noReply: normalizeWebsiteNoReplyConfig(
                parsed.storeSettings.contact?.noReply ?? INITIAL_STORE_SETTINGS.contact.noReply
              ),
            },
            categories: mergedCategories,
            authMethods: normalizeAuthMethodsConfig(parsed.storeSettings.authMethods),
            storeReviewsEnabled:
              typeof parsed.storeSettings.storeReviewsEnabled === 'boolean'
                ? parsed.storeSettings.storeReviewsEnabled
                : true,
            payments: mergePaymentSettings(parsed.storeSettings.payments),
          }
        : INITIAL_STORE_SETTINGS,
      cart: safeCart,
    };
  } catch {
    return {
      products: INITIAL_PRODUCTS,
      catalogClearedByAdmin: false,
      orders: INITIAL_ORDERS,
      reviews: [],
      registeredUsers: INITIAL_REGISTERED_USERS,
      emailCampaigns: [],
      emailRecords: INITIAL_EMAIL_RECORDS,
      activities: INITIAL_ACTIVITIES,
      alertLogs: INITIAL_ALERT_LOGS,
      notificationLogs: [],
      alertSettings: INITIAL_ALERT_SETTINGS,
      storeSettings: INITIAL_STORE_SETTINGS,
      cart: [],
    };
  }
}

export interface ResendServiceStatus {
  configured: boolean;
  source: 'runtime' | 'env' | 'none';
  maskedKey: string | null;
  liveVerified: boolean;
  keyScope?: 'full' | 'send_only' | 'unknown';
  verifiedDomains: string[];
  verifiedAt?: string;
}

export interface SmtpStatus {
  smtpConfigured: boolean;
  liveDeliveryEnabled?: boolean;
  provider?: 'resend' | 'gmail' | 'smtp' | 'none';
  providerLabel?: string;
  defaultRecipient: string;
  fromAddress: string;
  noReplyEmail?: string;
  noReplyConfig?: WebsiteNoReplyConfig;
  resend?: ResendServiceStatus;
  scheduler?: {
    active: boolean;
    lastRunDate: string | null;
    lastStatus: string;
    lastError: string | null;
    lastRunAt: string | null;
  };
}

export interface NewProductInput {
  name: string;
  sku: string;
  category: ProductCategory;
  collection: string;
  price: number;
  costPrice: number;
  description: string;
  colorName: string;
  colorHex: string;
  accentHex?: string;
  lowStockThreshold: number;
  initialSizeStock: Record<SizeKey, number>;
  images?: string[];
  featured?: boolean;
  externalProductUrl?: string;
}

interface StoreContextValue {
  products: Product[];
  orders: StoreOrder[];
  reviews: StoreReview[];
  likedProductIds: string[];
  registeredUsers: RegisteredUser[];
  emailCampaigns: DailyEmailCampaign[];
  emailRecords: AdminEmailRecord[];
  activities: StoreActivity[];
  alertLogs: LowStockAlertLog[];
  notificationLogs: AdminEmailNotificationLog[];
  alertSettings: AlertSettings;
  storeSettings: StoreSettings;
  displayCurrency: StoreCurrency;
  detectedLocation: DetectedLocationCurrency;
  currencyPreference: VisitorCurrencyPreference;
  setCurrencyPreference: (pref: VisitorCurrencyPreference) => void;
  cart: CartItem[];
  lastCartPulseAt: number;
  savedShippingInfo: SavedShippingInfo | null;
  savedAddresses: SavedAddress[];
  saveShippingInfo: (
    info: Partial<SavedShippingInfo>,
    options?: { silent?: boolean; label?: string; makeDefault?: boolean }
  ) => Promise<void>;
  saveAddressToBook: (
    input: Partial<SavedAddress> & { makeDefault?: boolean },
    options?: { silent?: boolean }
  ) => Promise<SavedAddress | null>;
  deleteSavedAddress: (addressId: string) => Promise<void>;
  setDefaultSavedAddress: (addressId: string) => Promise<void>;
  clearSavedShippingInfo: () => Promise<void>;
  customerOrders: StoreOrder[];
  purchaseConfirmationPopupOrder: StoreOrder | null;
  dismissPurchaseConfirmationPopup: () => void;
  isRealtimeLoading: boolean;
  realtimeLoadingLabel: string;
  catalogSynced: boolean;
  analytics: InventoryAnalyticsSnapshot;
  smtpStatus: SmtpStatus;
  paymentServerSecrets: Record<PaymentProviderId, boolean>;
  paymentSecretMeta: Record<'paystack' | 'flutterwave' | 'stripe' | 'paypal', PaymentSecretMeta>;
  user: User | CodeSessionUser | null;
  isAdminCloudSynced: boolean;
  authReady: boolean;
  firestoreConnected: boolean;
  activeToast: { id: string; message: string; tone: 'default' | 'warning' | 'success' } | null;
  dismissToast: () => void;
  formatStorePrice: (baseUsdAmount: number) => string;
  addToCart: (product: Product, colorName: string, size: SizeKey, quantity: number) => boolean;
  addMultipleToCart: (entries: Array<{ product: Product; colorName: string; size: SizeKey; quantity: number }>) => number;
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  placeOrder: (
    form: CheckoutFormState,
    options?: { saveShipping?: boolean; addressLabel?: string }
  ) => Promise<{ ok: boolean; order?: StoreOrder; checkoutUrl?: string; error?: string }>;
  adjustSizeStock: (productId: string, size: SizeKey, newQuantity: number) => Promise<void>;
  restockProduct: (productId: string, unitsPerSize?: number) => Promise<void>;
  updateProductThreshold: (productId: string, threshold: number) => Promise<void>;
  updateProductPrice: (productId: string, baseUsdPrice: number) => Promise<void>;
  applyProductDiscount: (
    productId: string,
    discountPercent: number
  ) => Promise<{ notifiedCount: number; newPrice: number }>;
  createProduct: (input: NewProductInput) => Promise<Product>;
  importProductsBatch: (inputs: NewProductInput[], sourceLabel?: string) => Promise<Product[]>;
  deleteAllProducts: () => Promise<void>;
  restoreStarterCatalog: () => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  approveOrder: (orderId: string) => Promise<void>;
  declineOrder: (orderId: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  updateAlertSettings: (patch: Partial<AlertSettings>) => Promise<void>;
  deleteAdminNotificationEmail: () => Promise<void>;
  updateStoreSettings: (patch: {
    currency?: StoreSettings['currency'];
    exchangeRates?: Partial<StoreSettings['exchangeRates']>;
    contact?: Partial<StoreSettings['contact']>;
    authMethods?: Partial<AuthMethodsConfig>;
    storeReviewsEnabled?: boolean;
  }) => Promise<void>;
  updateAuthMethodEnabled: (
    method: AuthMethodKey,
    enabled: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  addStoreCategory: (input: {
    label: string;
    department: DepartmentKey;
  }) => Promise<{ ok: boolean; error?: string; category?: StoreCategoryItem }>;
  toggleStoreCategoryVisibility: (categoryId: string) => Promise<void>;
  removeStoreCategory: (categoryId: string) => Promise<void>;
  updatePaymentProvider: (
    providerId: PaymentProviderId,
    patch: Partial<Omit<PaymentProviderConfig, 'id'>>
  ) => Promise<void>;
  setPrimaryPaymentProvider: (providerId: PaymentProviderId) => Promise<void>;
  disconnectPaymentProvider: (providerId: PaymentProviderId) => Promise<void>;
  verifyPaymentProvider: (
    providerId: PaymentProviderId,
    payload: {
      mode: 'test' | 'live';
      publicKey?: string;
      secretKey?: string;
      merchantLabel?: string;
      saveRuntimeSecret?: boolean;
    }
  ) => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    serverSecretReady?: boolean;
    liveVerified?: boolean;
    maskedKey?: string | null;
    requiresAdminAuth?: boolean;
  }>;
  refreshMailStatus: () => Promise<void>;
  configureResendService: (payload: {
    apiKey?: string;
    noReplyConfig?: Partial<WebsiteNoReplyConfig>;
  }) => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    requiresAdminAuth?: boolean;
    status?: SmtpStatus;
  }>;
  disconnectResendService: () => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    requiresAdminAuth?: boolean;
  }>;
  testLiveMailDelivery: (recipientEmail?: string) => Promise<{
    ok: boolean;
    configured?: boolean;
    providerLabel?: string;
    fromAddress?: string;
    recipientEmail?: string;
    messageId?: string;
    error?: string;
  }>;
  sendTestLowStockAlert: (productId?: string) => Promise<LowStockAlertLog | null>;
  sendTestAdminNotification: () => Promise<AdminEmailNotificationLog | null>;
  updateRegisteredUserCurrency: (
    userId: string,
    preferredCurrency: StoreCurrency | null
  ) => Promise<void>;
  deleteRegisteredUser: (userId: string) => Promise<void>;
  composeDailyEmailCampaign: (options?: {
    themeKey?: DailyEmailThemeKey;
    randomize?: boolean;
    editionNumber?: number;
    productSetIndex?: number;
  }) => Promise<DailyEmailCampaign>;
  composeThreeDailyEmailsForAdmin: (options?: {
    forceNew?: boolean;
  }) => Promise<DailyEmailCampaign[]>;
  sendPendingAuthorizationReminder: (options?: {
    manual?: boolean;
  }) => Promise<{ ok: boolean; pendingCount: number; error?: string }>;
  markEmailRecordRead: (recordId: string) => Promise<void>;
  deleteEmailRecord: (recordId: string) => Promise<void>;
  submitContactInquiry: (input: {
    name: string;
    email: string;
    topic: string;
    message: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  sendAdminReplyEmail: (input: {
    toEmail: string;
    subject: string;
    textBody: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateCampaignDraft: (
    campaignId: string,
    patch: { subject?: string; preheader?: string }
  ) => Promise<void>;
  rotateCampaignProductSet: (
    campaignId: string,
    nextSetIndex: number
  ) => Promise<void>;
  resendCampaignPreviewToAdmin: (
    campaignId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  authorizeAndSendCampaign: (campaignId: string) => Promise<{
    ok: boolean;
    recipientCount?: number;
    currencyBreakdown?: Partial<Record<StoreCurrency, number>>;
    deliveryMode?: string;
    error?: string;
  }>;
  logQuickViewActivity: (product: Product) => void;
  signInAdmin: (options?: { enforceCustomerToggle?: boolean }) => Promise<{ ok: boolean; error?: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ ok: boolean; verificationSent?: boolean; error?: string }>;
  requestAuthCode: (input: {
    email: string;
    mode: 'signin' | 'signup';
    displayName?: string;
  }) => Promise<{
    ok: boolean;
    deliveryMode?: string;
    previewCode?: string;
    message?: string;
    error?: string;
  }>;
  verifyAuthCode: (input: {
    email: string;
    code: string;
    mode: 'signin' | 'signup';
    displayName?: string;
  }) => Promise<{ ok: boolean; isNewAccount?: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerification: () => Promise<{ ok: boolean; error?: string }>;
  refreshAuthSession: () => Promise<{ ok: boolean; verified: boolean }>;
  signOutAdmin: () => Promise<void>;
  toggleProductLike: (productId: string) => Promise<void>;
  adminAdjustProductLikes: (productId: string, nextLikesCount: number) => Promise<void>;
  adminBoostAllProductLikes: (incrementBy: number) => Promise<void>;
  addReview: (input: {
    scope: ReviewScope;
    productId?: string;
    authorName: string;
    location: string;
    rating: number;
    title?: string;
    comment: string;
    createdAt?: string;
  }) => Promise<{ ok: boolean; review?: StoreReview; error?: string }>;
  adminGenerateReviews: (options: {
    scope: ReviewScope;
    productId?: string;
    count: number;
    minRating?: number;
    maxRating?: number;
  }) => Promise<{ ok: boolean; count: number; error?: string }>;
  deleteReview: (reviewId: string) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadLocalState(), []);
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [catalogClearedByAdmin, setCatalogClearedByAdmin] = useState<boolean>(
    initial.catalogClearedByAdmin
  );
  const [orders, setOrders] = useState<StoreOrder[]>(initial.orders);
  const [reviews, setReviews] = useState<StoreReview[]>(initial.reviews);
  const [likedProductIds, setLikedProductIds] = useState<string[]>(() => loadLikedProductIds());
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>(initial.registeredUsers);
  const [emailCampaigns, setEmailCampaigns] = useState<DailyEmailCampaign[]>(
    initial.emailCampaigns
  );
  const [emailRecords, setEmailRecords] = useState<AdminEmailRecord[]>(initial.emailRecords);
  const [activities, setActivities] = useState<StoreActivity[]>(initial.activities);
  const [alertLogs, setAlertLogs] = useState<LowStockAlertLog[]>(initial.alertLogs);
  const [notificationLogs, setNotificationLogs] = useState<AdminEmailNotificationLog[]>(
    initial.notificationLogs
  );
  const [alertSettings, setAlertSettings] = useState<AlertSettings>(initial.alertSettings);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(initial.storeSettings);
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocationCurrency>(() =>
    detectInitialLocationCurrency(initial.storeSettings.currency)
  );
  const [currencyPreference, setCurrencyPreferenceState] = useState<VisitorCurrencyPreference>(() =>
    loadCurrencyPreference()
  );
  const [cart, setCart] = useState<CartItem[]>(initial.cart);
  const [lastCartPulseAt, setLastCartPulseAt] = useState<number>(0);
  const [savedShippingInfo, setSavedShippingInfo] = useState<SavedShippingInfo | null>(() =>
    loadSavedShippingInfo()
  );
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(() =>
    loadSavedAddresses(loadSavedShippingInfo())
  );
  const [recentOrderIds, setRecentOrderIds] = useState<string[]>(() => loadRecentOrderIds());
  const [purchaseConfirmationPopupOrder, setPurchaseConfirmationPopupOrder] =
    useState<StoreOrder | null>(null);
  const [realtimeTasks, setRealtimeTasks] = useState<Array<{ id: string; label: string }>>([]);
  const [catalogSynced, setCatalogSynced] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [codeAuthUser, setCodeAuthUser] = useState<CodeSessionUser | null>(null);
  const codeSessionTokenRef = useRef<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState(true);
  const [smtpStatus, setSmtpStatus] = useState<SmtpStatus>({
    smtpConfigured: false,
    liveDeliveryEnabled: false,
    provider: 'none',
    providerLabel: 'In-App Preview Archive (Connect Resend API for Live No-Reply Delivery)',
    defaultRecipient: 'rawmarket360@gmail.com',
    fromAddress: buildFormattedFromHeader(DEFAULT_WEBSITE_NOREPLY_CONFIG),
    noReplyEmail: DEFAULT_WEBSITE_NOREPLY_CONFIG.noReplyEmail,
    noReplyConfig: DEFAULT_WEBSITE_NOREPLY_CONFIG,
    resend: {
      configured: false,
      source: 'none',
      maskedKey: null,
      liveVerified: false,
      keyScope: 'unknown',
      verifiedDomains: [],
    },
  });
  const [paymentServerSecrets, setPaymentServerSecrets] = useState<
    Record<PaymentProviderId, boolean>
  >({
    paystack: false,
    flutterwave: false,
    stripe: false,
    paypal: false,
    bank_transfer: true,
    cod: true,
  });
  const [paymentSecretMeta, setPaymentSecretMeta] = useState<
    Record<'paystack' | 'flutterwave' | 'stripe' | 'paypal', PaymentSecretMeta>
  >({
    paystack: { source: 'none', maskedKey: null, liveVerified: false },
    flutterwave: { source: 'none', maskedKey: null, liveVerified: false },
    stripe: { source: 'none', maskedKey: null, liveVerified: false },
    paypal: { source: 'none', maskedKey: null, liveVerified: false },
  });
  const [activeToast, setActiveToast] = useState<{
    id: string;
    message: string;
    tone: 'default' | 'warning' | 'success';
  } | null>(null);

  const productsRef = useRef(products);
  productsRef.current = products;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const likedProductIdsRef = useRef(likedProductIds);
  likedProductIdsRef.current = likedProductIds;
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const savedShippingRef = useRef(savedShippingInfo);
  savedShippingRef.current = savedShippingInfo;
  const savedAddressesRef = useRef(savedAddresses);
  savedAddressesRef.current = savedAddresses;
  const catalogClearedRef = useRef(catalogClearedByAdmin);
  catalogClearedRef.current = catalogClearedByAdmin;
  const registeredUsersRef = useRef(registeredUsers);
  registeredUsersRef.current = registeredUsers;
  const emailCampaignsRef = useRef(emailCampaigns);
  emailCampaignsRef.current = emailCampaigns;
  const alertSettingsRef = useRef(alertSettings);
  alertSettingsRef.current = alertSettings;
  const storeSettingsRef = useRef(storeSettings);
  storeSettingsRef.current = storeSettings;
  const smtpStatusRef = useRef(smtpStatus);
  smtpStatusRef.current = smtpStatus;
  const autoDailyBootCheckedRef = useRef(false);
  const reminderInFlightRef = useRef(false);
  const lastCartEmailSentRef = useRef<Record<string, number>>({});

  const startRealtimeTask = useCallback((label: string): string => {
    const id = `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setRealtimeTasks((prev) => [...prev.slice(-4), { id, label }]);
    return id;
  }, []);

  const endRealtimeTask = useCallback((taskId: string) => {
    setRealtimeTasks((prev) => prev.filter((item) => item.id !== taskId));
  }, []);

  const isRealtimeLoading = realtimeTasks.length > 0;
  const realtimeLoadingLabel = realtimeTasks[realtimeTasks.length - 1]?.label ?? '';

  const dismissPurchaseConfirmationPopup = useCallback(() => {
    setPurchaseConfirmationPopupOrder(null);
  }, []);

  const getActiveNoReplySenderEmail = useCallback(() => {
    const cfg = normalizeWebsiteNoReplyConfig(
      smtpStatusRef.current.noReplyConfig ?? storeSettingsRef.current.contact.noReply
    );
    return getEffectiveNoReplyEmail(cfg);
  }, []);

  const isAdminCloudSynced = isVerifiedAdminUser(user);

  const displayCurrency: StoreCurrency =
    currencyPreference === 'auto' ? detectedLocation.currency : currencyPreference;

  const setCurrencyPreference = useCallback(
    (pref: VisitorCurrencyPreference) => {
      setCurrencyPreferenceState(pref);
      try {
        window.localStorage.setItem(CURRENCY_PREF_STORAGE_KEY, pref);
      } catch {
        // Ignore storage quota issues
      }

      // Persist explicit shopping currency preference on the signed-in user's account profile
      // so all future branded & transactional emails match their chosen shopping currency.
      const activeUser = auth.currentUser;
      const activeEmail = activeUser?.email?.trim().toLowerCase();
      if (activeEmail) {
        const nextPreferred: StoreCurrency | undefined = pref === 'auto' ? undefined : pref;
        setRegisteredUsers((prev) =>
          prev.map((u) => {
            if (u.email.trim().toLowerCase() !== activeEmail && u.uid !== activeUser?.uid) {
              return u;
            }
            const nextUser = { ...u, lastActiveAt: new Date().toISOString() };
            if (nextPreferred) {
              nextUser.preferredCurrency = nextPreferred;
            } else {
              delete nextUser.preferredCurrency;
            }
            return nextUser;
          })
        );
        if (activeUser && activeUser.emailVerified) {
          const matchedRecord = registeredUsersRef.current.find(
            (u) => u.uid === activeUser.uid || u.email.trim().toLowerCase() === activeEmail
          );
          if (matchedRecord) {
            void setDoc(
              doc(db, 'users', matchedRecord.id),
              stripUndefinedDeep({
                ...stripServerMetaFields(matchedRecord),
                preferredCurrency: nextPreferred ?? deleteField(),
                lastActiveAt: new Date().toISOString(),
                serverUpdatedAt: serverTimestamp(),
              }),
              { merge: true }
            ).catch(() => {
              // Local preference already persisted
            });
          }
        }
      }
    },
    []
  );

  const formatStorePrice = useCallback(
    (baseUsdAmount: number) =>
      formatCurrency(baseUsdAmount, displayCurrency, storeSettings.exchangeRates),
    [displayCurrency, storeSettings.exchangeRates]
  );

  const showToast = useCallback((message: string, tone: 'default' | 'warning' | 'success' = 'default') => {
    const id = `toast-${Date.now()}`;
    setActiveToast({ id, message, tone });
    window.setTimeout(() => {
      setActiveToast((curr) => (curr?.id === id ? null : curr));
    }, 4200);
  }, []);

  const dismissToast = useCallback(() => setActiveToast(null), []);

  // Persist local state so reloads preserve every action immediately
  useEffect(() => {
    try {
      const payload: PersistedState = {
        products,
        catalogClearedByAdmin,
        orders,
        reviews: reviews.slice(0, 200),
        registeredUsers: registeredUsers.slice(0, 200),
        emailCampaigns: emailCampaigns.slice(0, 30),
        emailRecords: emailRecords.slice(0, 120),
        activities: activities.slice(0, 80),
        alertLogs: alertLogs.slice(0, 80),
        notificationLogs: notificationLogs.slice(0, 80),
        alertSettings,
        storeSettings,
        cart,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    products,
    catalogClearedByAdmin,
    orders,
    reviews,
    registeredUsers,
    emailCampaigns,
    emailRecords,
    activities,
    alertLogs,
    notificationLogs,
    alertSettings,
    storeSettings,
    cart,
  ]);

  // Check Firestore connectivity and server SMTP status on boot
  useEffect(() => {
    testConnection().then((ok) => setFirestoreConnected(ok));
    fetch('/api/alerts/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.smtpConfigured === 'boolean') {
          setSmtpStatus(data);
        }
      })
      .catch(() => {
        // Fallback default already set
      });
    fetch('/api/payments/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.serverSecrets) {
          setPaymentServerSecrets((prev) => ({ ...prev, ...data.serverSecrets }));
        }
        if (data && data.secretMeta) {
          setPaymentSecretMeta((prev) => ({ ...prev, ...data.secretMeta }));
        }
      })
      .catch(() => {
        // Fallback default already set
      });

    // Refine detected location currency using server-side Cloud/CDN geo headers when available
    const hasQueryCountry =
      typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('country'));
    if (!hasQueryCountry) {
      fetch('/api/geo/currency')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && typeof data.countryCode === 'string') {
            const fromServer = detectCurrencyFromCountry(data.countryCode, 'server_geo');
            if (fromServer) {
              setDetectedLocation(fromServer);
            }
          }
        })
        .catch(() => {
          // Browser timezone/locale detection already active
        });
    }
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Live Firestore public product catalog & store settings sync
  useEffect(() => {
    const taskId = startRealtimeTask('Syncing live catalog...');
    let markedSynced = false;
    const finishSync = () => {
      if (!markedSynced) {
        markedSynced = true;
        setCatalogSynced(true);
        endRealtimeTask(taskId);
      }
    };
    const fallbackTimer = window.setTimeout(finishSync, 2200);

    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        if (!snap.empty) {
          const rawCloudProducts = snap.docs.map((d) => ({
            ...stripServerMetaFields(d.data() as Product),
            id: d.id,
          }));
          const reconciled = reconcileRealCatalogProducts(rawCloudProducts, INITIAL_PRODUCTS, {
            catalogClearedByAdmin: catalogClearedRef.current,
          });
          setProducts(reconciled);
          setCatalogClearedByAdmin(false);
        } else if (catalogClearedRef.current || INITIAL_PRODUCTS.length === 0) {
          setProducts([]);
        }
        finishSync();
      },
      (error) => {
        finishSync();
        handleFirestoreError(error, OperationType.LIST, 'products', false);
      }
    );

    const unsubStoreConfig = onSnapshot(
      doc(db, 'settings', 'store_config'),
      (snap) => {
        if (snap.exists()) {
          const data = stripServerMetaFields(snap.data() as Partial<StoreSettings>);
          setStoreSettings((prev) => {
            const prevTime = prev.updatedAt ? Date.parse(prev.updatedAt) : 0;
            const cloudTime = data.updatedAt ? Date.parse(data.updatedAt) : 0;
            if (prevTime > 0 && cloudTime > 0 && prevTime > cloudTime) {
              return prev;
            }
            return {
              ...prev,
              ...data,
              exchangeRates: {
                ...prev.exchangeRates,
                ...(data.exchangeRates || {}),
              },
              contact: {
                ...prev.contact,
                ...(data.contact || {}),
                noReply: normalizeWebsiteNoReplyConfig(
                  data.contact?.noReply ?? prev.contact.noReply
                ),
              },
              categories: data.categories
                ? normalizeStoreCategories(data.categories, prev.categories)
                : prev.categories,
              authMethods: data.authMethods
                ? normalizeAuthMethodsConfig(data.authMethods)
                : normalizeAuthMethodsConfig(prev.authMethods),
              storeReviewsEnabled:
                typeof data.storeReviewsEnabled === 'boolean'
                  ? data.storeReviewsEnabled
                  : prev.storeReviewsEnabled !== false,
              payments: data.payments ? mergePaymentSettings(data.payments) : prev.payments,
            };
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/store_config', false);
      }
    );

    const unsubReviews = onSnapshot(
      collection(db, 'reviews'),
      (snap) => {
        if (!snap.empty) {
          const cloudReviews = snap.docs
            .map((d) => ({ ...stripServerMetaFields(d.data() as StoreReview), id: d.id }))
            .filter(
              (r) =>
                Boolean(r && typeof r === 'object') &&
                (r.scope === 'store' || r.scope === 'product') &&
                Number.isFinite(Number(r.rating)) &&
                typeof r.comment === 'string'
            )
            .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
          setReviews(cloudReviews);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reviews', false);
      }
    );

    return () => {
      window.clearTimeout(fallbackTimer);
      finishSync();
      unsubProducts();
      unsubStoreConfig();
      unsubReviews();
    };
  }, [endRealtimeTask, startRealtimeTask]);

  // Live Firestore customer order history sync for verified non-admin shoppers
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isAdminCloudSynced) return;
    const unsubCustomerOrders = onSnapshot(
      query(collection(db, 'orders'), where('userId', '==', user.uid), limit(50)),
      (snap) => {
        if (snap.empty) return;
        const userCloudOrders = snap.docs.map((d) => ({
          ...stripServerMetaFields(d.data() as StoreOrder),
          id: d.id,
        }));
        setOrders((prev) => {
          const byId = new Map<string, StoreOrder>();
          for (const ord of prev) byId.set(ord.id, ord);
          for (const ord of userCloudOrders) byId.set(ord.id, ord);
          return Array.from(byId.values()).sort(
            (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
          );
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'orders', false)
    );
    return () => unsubCustomerOrders();
  }, [authReady, isAdminCloudSynced, user]);

  // Live Firestore admin collections sync when verified admin signs in
  useEffect(() => {
    if (!authReady || !isAdminCloudSynced) return;

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        if (!snap.empty) {
          setOrders(
            snap.docs.map((d) => ({ ...stripServerMetaFields(d.data() as StoreOrder), id: d.id }))
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'orders', false)
    );

    const unsubActivities = onSnapshot(
      query(collection(db, 'activities'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        if (!snap.empty) {
          setActivities(
            snap.docs.map((d) => ({
              ...stripServerMetaFields(d.data() as StoreActivity),
              id: d.id,
            }))
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'activities', false)
    );

    const unsubAlerts = onSnapshot(
      query(collection(db, 'alerts'), orderBy('sentAt', 'desc'), limit(50)),
      (snap) => {
        if (!snap.empty) {
          setAlertLogs(
            snap.docs.map((d) => ({
              ...stripServerMetaFields(d.data() as LowStockAlertLog),
              id: d.id,
            }))
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'alerts', false)
    );

    const unsubAlertSettings = onSnapshot(
      doc(db, 'settings', 'low_stock_alerts'),
      (snap) => {
        if (snap.exists()) {
          const data = stripServerMetaFields(snap.data() as Partial<AlertSettings>);
          setAlertSettings((prev) => ({
            ...INITIAL_ALERT_SETTINGS,
            ...prev,
            ...data,
          }));
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/low_stock_alerts', false)
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        if (!snap.empty) {
          setRegisteredUsers(
            snap.docs.map((d) => ({
              ...stripServerMetaFields(d.data() as RegisteredUser),
              id: d.id,
            }))
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users', false)
    );

    const unsubCampaigns = onSnapshot(
      query(collection(db, 'email_campaigns'), orderBy('createdAt', 'desc'), limit(25)),
      (snap) => {
        if (!snap.empty) {
          setEmailCampaigns(
            snap.docs.map((d) => {
              const raw = stripServerMetaFields(d.data() as Partial<DailyEmailCampaign>);
              return {
                ...(raw as DailyEmailCampaign),
                id: d.id,
                links: Array.isArray(raw.links) ? raw.links : [],
                featuredProductIds: Array.isArray(raw.featuredProductIds)
                  ? raw.featuredProductIds
                  : [],
              };
            })
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'email_campaigns', false)
    );

    const unsubEmailRecords = onSnapshot(
      query(collection(db, 'email_records'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        if (!snap.empty) {
          setEmailRecords(
            snap.docs.map((d) => ({
              ...stripServerMetaFields(d.data() as AdminEmailRecord),
              id: d.id,
            }))
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'email_records', false)
    );

    return () => {
      unsubOrders();
      unsubActivities();
      unsubAlerts();
      unsubAlertSettings();
      unsubUsers();
      unsubCampaigns();
      unsubEmailRecords();
    };
  }, [authReady, isAdminCloudSynced]);

  // One-time cloud migration when verified admin connects: remove legacy SVG/architectural placeholder docs
  // from Firestore, repair broken local seed image paths, and ensure all real everyday clothing items exist.
  const migratedCloudRealCatalogRef = useRef(false);
  useEffect(() => {
    if (!authReady || !isAdminCloudSynced || migratedCloudRealCatalogRef.current) return;
    migratedCloudRealCatalogRef.current = true;
    void (async () => {
      try {
        const snap = await getDocs(collection(db, 'products'));
        const cloudDocs = snap.empty
          ? []
          : snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
        const fakeDocs = cloudDocs.filter((p) => isLegacyFakeSeedProduct(p));
        const reconciled = reconcileRealCatalogProducts(cloudDocs, INITIAL_PRODUCTS, {
          catalogClearedByAdmin: catalogClearedRef.current,
        });
        if (fakeDocs.length === 0 && !needsCatalogCloudSync(cloudDocs, reconciled)) {
          return;
        }

        const batch = writeBatch(db);
        for (const fake of fakeDocs) {
          batch.delete(doc(db, 'products', fake.id));
        }
        for (const item of reconciled) {
          batch.set(
            doc(db, 'products', item.id),
            stripUndefinedDeep({
              ...item,
              updatedAt:
                typeof item.updatedAt === 'string' && item.updatedAt.trim()
                  ? item.updatedAt
                  : new Date().toISOString(),
              serverUpdatedAt: serverTimestamp(),
            }),
            { merge: true }
          );
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'products', false);
      }
    })();
  }, [authReady, isAdminCloudSynced]);

  const saveEmailRecord = useCallback(
    async (record: AdminEmailRecord) => {
      const sanitizedRecord: AdminEmailRecord = {
        ...stripServerMetaFields(record),
        fromEmail: (record.fromEmail || getActiveNoReplySenderEmail() || 'noreply@belvaraw.com').trim().slice(0, 254),
        ...(record.fromName ? { fromName: record.fromName.trim().slice(0, 120) } : {}),
        toEmail: (record.toEmail || 'rawmarket360@gmail.com').trim().slice(0, 254),
        subject: (record.subject || 'Belvaraw Notification').trim().slice(0, 240),
        textBody: (record.textBody || record.subject || 'Notification').slice(0, 60000),
        ...(typeof record.htmlBody === 'string' ? { htmlBody: record.htmlBody.slice(0, 250000) } : {}),
        createdAt:
          typeof record.createdAt === 'string' && record.createdAt.trim()
            ? record.createdAt.trim().slice(0, 64)
            : new Date().toISOString(),
      };
      setEmailRecords((prev) =>
        [sanitizedRecord, ...prev.filter((r) => r.id !== sanitizedRecord.id)].slice(0, 120)
      );
      if (isAdminCloudSynced) {
        try {
          await setDoc(
            doc(db, 'email_records', sanitizedRecord.id),
            stripUndefinedDeep({
              ...sanitizedRecord,
              serverCreatedAt: serverTimestamp(),
              serverUpdatedAt: serverTimestamp(),
            }),
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `email_records/${sanitizedRecord.id}`, false);
        }
      }
    },
    [getActiveNoReplySenderEmail, isAdminCloudSynced]
  );

  const markEmailRecordRead = useCallback(
    async (recordId: string) => {
      setEmailRecords((prev) =>
        prev.map((rec) => (rec.id === recordId ? { ...rec, status: 'read' } : rec))
      );
      if (isAdminCloudSynced) {
        try {
          await updateDoc(doc(db, 'email_records', recordId), {
            status: 'read',
            serverUpdatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `email_records/${recordId}`, false);
        }
      }
    },
    [isAdminCloudSynced]
  );

  const deleteEmailRecord = useCallback(
    async (recordId: string) => {
      setEmailRecords((prev) => prev.filter((rec) => rec.id !== recordId));
      if (isAdminCloudSynced) {
        try {
          await deleteDoc(doc(db, 'email_records', recordId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `email_records/${recordId}`, false);
        }
      }
      showToast('Email record deleted from dashboard archive.', 'default');
    },
    [isAdminCloudSynced, showToast]
  );

  const dispatchAdminNotificationEmail = useCallback(
    async (params: {
      category: 'transaction' | 'activity' | 'test';
      title: string;
      summary: string;
      actor: string;
    }): Promise<AdminEmailNotificationLog | null> => {
      const settings = alertSettingsRef.current;
      const recipientEmail = settings.recipientEmail.trim();
      if (!recipientEmail) return null;
      if (params.category === 'transaction' && !settings.notifyTransactions) return null;
      if (params.category === 'activity' && !settings.notifyActivities) return null;

      try {
        const res = await fetch('/api/alerts/admin-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientEmail,
            category: params.category,
            title: params.title,
            summary: params.summary,
            actor: params.actor,
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          deduplicated?: boolean;
          deliveryMode?: AdminEmailNotificationLog['deliveryMode'];
          subject?: string;
          textBody?: string;
          htmlBody?: string;
          sentAt?: string;
        };
        if (payload.deduplicated) return null;

        const sentAt = payload.sentAt || new Date().toISOString();
        const deliveryMode = payload.deliveryMode || (res.ok ? 'preview_queue' : 'smtp_error');
        const subject = payload.subject || `[Belvaraw Raw Fashion Hub] ${params.title}`;
        const textBody = payload.textBody || params.summary;

        const entry: AdminEmailNotificationLog = {
          id: `notify-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: params.category,
          recipientEmail,
          subject,
          textPreview: textBody,
          actor: params.actor,
          deliveryMode,
          sentAt,
        };
        setNotificationLogs((prev) => [entry, ...prev].slice(0, 80));

        void saveEmailRecord({
          id: `mail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          direction: 'sent',
          folder: 'sent_to_admin',
          category: params.category,
          fromEmail: getActiveNoReplySenderEmail(),
          fromName: 'Belvaraw Raw Fashion Hub Alerts',
          toEmail: recipientEmail,
          subject,
          textBody,
          htmlBody: payload.htmlBody,
          deliveryMode,
          status:
            deliveryMode === 'smtp'
              ? 'delivered'
              : deliveryMode === 'smtp_error'
              ? 'failed'
              : 'queued',
          createdAt: sentAt,
        });

        return entry;
      } catch (error) {
        console.error('Failed to dispatch admin notification email:', error);
        return null;
      }
    },
    [saveEmailRecord]
  );

  const appendActivity = useCallback(
    async (
      type: ActivityType,
      title: string,
      detail: string,
      actor: string,
      severity: StoreActivity['severity'] = 'info',
      productId?: string
    ) => {
      const entry: StoreActivity = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        title,
        detail,
        actor,
        productId,
        severity,
        createdAt: new Date().toISOString(),
      };
      setActivities((prev) => [entry, ...prev].slice(0, 80));

      if (isAdminCloudSynced) {
        try {
          await setDoc(
            doc(db, 'activities', entry.id),
            stripUndefinedDeep({
              ...entry,
              serverCreatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `activities/${entry.id}`, false);
        }
      }

      if (
        type === 'stock_adjusted' ||
        type === 'restock' ||
        type === 'product_created' ||
        type === 'payment_updated' ||
        type === 'category_updated'
      ) {
        void dispatchAdminNotificationEmail({
          category: 'activity',
          title,
          summary: detail,
          actor,
        });
      }
    },
    [dispatchAdminNotificationEmail, isAdminCloudSynced]
  );

  const syncProductToCloud = useCallback(
    async (product: Product) => {
      if (!isAdminCloudSynced) return;
      try {
        await setDoc(
          doc(db, 'products', product.id),
          stripUndefinedDeep({
            ...stripServerMetaFields(product),
            serverUpdatedAt: serverTimestamp(),
          })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`, false);
      }
    },
    [isAdminCloudSynced]
  );

  const dispatchLowStockEmail = useCallback(
    async (
      product: Product,
      currentStock: number,
      threshold: number,
      triggerSource: 'checkout' | 'admin_adjustment' | 'manual_test'
    ): Promise<LowStockAlertLog | null> => {
      const settings = alertSettingsRef.current;
      if (!settings.recipientEmail.trim()) {
        return null;
      }
      if (triggerSource !== 'manual_test' && !settings.autoSendEnabled) {
        return null;
      }
      if (triggerSource !== 'manual_test' && currentStock === 0 && !settings.includeOutOfStock) {
        return null;
      }

      try {
        const response = await fetch('/api/alerts/low-stock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientEmail: settings.recipientEmail,
            productId: product.id,
            sku: product.sku,
            productName: product.name,
            category: product.category,
            currentStock,
            threshold,
            unitPrice: product.price,
            sizeBreakdown: product.sizeStock,
            triggerSource,
            storeContact: storeSettingsRef.current.contact,
          }),
        });

        const payload = await response.json();
        if (payload.deduplicated) return null;

        const severity: 'LOW STOCK' | 'OUT OF STOCK' = currentStock === 0 ? 'OUT OF STOCK' : 'LOW STOCK';
        const deliveryMode: LowStockAlertLog['deliveryMode'] =
          payload.deliveryMode || (response.ok ? 'preview_queue' : 'smtp_error');
        const sentAt = payload.sentAt || new Date().toISOString();
        const subject =
          payload.subject ||
          `[Belvaraw Raw Fashion Hub] ${severity}: ${product.name} (${product.sku}) — ${currentStock} left`;
        const textPreview =
          payload.textBody ||
          `${product.name} (${product.sku}) has ${currentStock} unit(s) remaining (threshold ${threshold}).`;

        const alertLog: LowStockAlertLog = {
          id: `alrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          sku: product.sku,
          productName: product.name,
          recipientEmail: settings.recipientEmail,
          remainingStock: currentStock,
          threshold,
          severity,
          deliveryMode,
          subject,
          textPreview,
          triggerSource,
          sentAt,
        };

        setAlertLogs((prev) => [alertLog, ...prev].slice(0, 80));

        void saveEmailRecord({
          id: `mail-low-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          direction: 'sent',
          folder: 'sent_to_admin',
          category: 'low_stock',
          fromEmail: getActiveNoReplySenderEmail(),
          fromName: 'Belvaraw Raw Fashion Hub Inventory Monitor',
          toEmail: settings.recipientEmail,
          subject,
          textBody: textPreview,
          htmlBody: payload.htmlBody,
          deliveryMode,
          status:
            deliveryMode === 'smtp'
              ? 'delivered'
              : deliveryMode === 'smtp_error'
              ? 'failed'
              : 'queued',
          createdAt: sentAt,
        });

        await appendActivity(
          'low_stock_alert',
          `${severity === 'OUT OF STOCK' ? 'Out-of-Stock' : 'Low-Stock'} Email Alert Triggered`,
          `${product.name} (${product.sku}) at ${currentStock} unit(s). Notification sent to ${settings.recipientEmail}.`,
          'Automated Alert Engine',
          currentStock === 0 ? 'critical' : 'warning',
          product.id
        );

        if (isAdminCloudSynced) {
          try {
            await setDoc(
              doc(db, 'alerts', alertLog.id),
              stripUndefinedDeep({
                ...alertLog,
                serverSentAt: serverTimestamp(),
              })
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `alerts/${alertLog.id}`, false);
          }
        }

        return alertLog;
      } catch (error) {
        console.error('Failed to trigger low-stock email alert:', error);
        return null;
      }
    },
    [appendActivity, isAdminCloudSynced, saveEmailRecord]
  );

  const syncUserActiveCartProductIds = useCallback((nextCart: CartItem[]) => {
    const productIds = Array.from(new Set(nextCart.map((c) => c.productId))).slice(0, 25);
    const activeEmail = (
      auth.currentUser?.email ||
      savedShippingRef.current?.customerEmail ||
      ''
    )
      .trim()
      .toLowerCase();

    if (activeEmail) {
      setRegisteredUsers((prev) =>
        prev.map((u) => {
          if (u.email.trim().toLowerCase() !== activeEmail && u.uid !== auth.currentUser?.uid) {
            return u;
          }
          return {
            ...u,
            activeCartProductIds: productIds,
            lastActiveAt: new Date().toISOString(),
          };
        })
      );
    }

    if (auth.currentUser && auth.currentUser.emailVerified) {
      const uid = auth.currentUser.uid;
      void getDoc(doc(db, 'users', uid))
        .then((snap) => {
          if (!snap.exists()) return;
          return updateDoc(doc(db, 'users', uid), {
            activeCartProductIds: productIds,
            lastActiveAt: new Date().toISOString(),
            serverUpdatedAt: serverTimestamp(),
          });
        })
        .catch(() => {
          // Non-blocking cart product sync
        });
    }
  }, []);

  const dispatchCartAddedEmail = useCallback(
    async (
      addedEntries: Array<{
        product: Product;
        colorName: string;
        size: SizeKey;
        quantity: number;
      }>,
      nextCartSnapshot: CartItem[]
    ) => {
      const targetEmail = (
        auth.currentUser?.email ||
        savedShippingRef.current?.customerEmail ||
        ''
      ).trim();
      if (!targetEmail || !targetEmail.includes('@') || addedEntries.length === 0) return;

      const dedupeKey = `${targetEmail.toLowerCase()}::${addedEntries
        .map((e) => `${e.product.id}-${e.size}`)
        .join(',')}`;
      const now = Date.now();
      if (now - (lastCartEmailSentRef.current[dedupeKey] ?? 0) < 8000) return;
      lastCartEmailSentRef.current[dedupeKey] = now;

      const taskId = startRealtimeTask('Sending cart email alert...');
      try {
        const totals = calculateCartTotals(nextCartSnapshot);
        const formattedBagTotal = formatCurrency(
          totals.subtotal,
          displayCurrency,
          storeSettingsRef.current.exchangeRates
        );
        const liveBaseUrl = resolveLiveWebsiteUrl({
          explicitWebsiteUrl: storeSettingsRef.current.contact.websiteUrl,
        });
        const storeUrl = `${liveBaseUrl}/store`;
        const res = await fetch('/api/notifications/cart-added', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerEmail: targetEmail,
            customerName:
              auth.currentUser?.displayName ||
              savedShippingRef.current?.customerName ||
              'Valued Client',
            currency: displayCurrency,
            bagCount: totals.itemCount,
            formattedBagTotal,
            storeUrl,
            items: addedEntries.map((entry) => ({
              name: entry.product.name,
              sku: entry.product.sku,
              color: entry.colorName,
              size: entry.size,
              quantity: entry.quantity,
              formattedPrice: formatCurrency(
                entry.product.price * entry.quantity,
                displayCurrency,
                storeSettingsRef.current.exchangeRates
              ),
            })),
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          deliveryMode?: AdminEmailRecord['deliveryMode'];
          subject?: string;
          textBody?: string;
          htmlBody?: string;
          sentAt?: string;
        };
        if (data.subject && data.textBody) {
          const deliveryMode =
            data.deliveryMode === 'smtp' || data.deliveryMode === 'smtp_error'
              ? data.deliveryMode
              : 'preview_queue';
          void saveEmailRecord({
            id: `mail-cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            direction: 'sent',
            folder: 'sent_to_users',
            category: 'cart_added',
            fromEmail: getActiveNoReplySenderEmail(),
            fromName: 'Belvaraw Raw Fashion Hub Bag Alerts',
            toEmail: targetEmail,
            recipientCount: 1,
            subject: data.subject,
            textBody: data.textBody,
            htmlBody: data.htmlBody,
            deliveryMode,
            status:
              deliveryMode === 'smtp'
                ? 'delivered'
                : deliveryMode === 'smtp_error'
                ? 'failed'
                : 'queued',
            createdAt: data.sentAt || new Date().toISOString(),
          });
        }
      } catch {
        // Non-blocking cart email notification
      } finally {
        endRealtimeTask(taskId);
      }
    },
    [
      displayCurrency,
      endRealtimeTask,
      getActiveNoReplySenderEmail,
      saveEmailRecord,
      startRealtimeTask,
    ]
  );

  const addToCart = useCallback(
    (product: Product, colorName: string, size: SizeKey, quantity: number): boolean => {
      const available = product.sizeStock[size] ?? 0;
      if (available <= 0) {
        showToast(`${product.name} (${size}) is currently sold out.`, 'warning');
        return false;
      }
      const colorObj = product.colors.find((c) => c.name === colorName) ?? product.colors[0];
      const itemId = `${product.id}::${colorObj.name}::${size}`;

      const prevCart = cartRef.current;
      const existing = prevCart.find((i) => i.id === itemId);
      const nextQty = Math.min(available, (existing?.quantity ?? 0) + quantity);
      const nextCart: CartItem[] = existing
        ? prevCart.map((i) =>
            i.id === itemId ? { ...i, price: product.price, quantity: nextQty } : i
          )
        : [
            ...prevCart,
            {
              id: itemId,
              productId: product.id,
              sku: product.sku,
              name: product.name,
              price: product.price,
              color: colorObj.name,
              colorHex: colorObj.hex,
              size,
              quantity: nextQty,
              artworkType: product.artworkType,
              image: product.images[0],
            },
          ];

      setCart(nextCart);
      setLastCartPulseAt(Date.now());
      syncUserActiveCartProductIds(nextCart);
      void dispatchCartAddedEmail(
        [{ product, colorName: colorObj.name, size, quantity }],
        nextCart
      );

      const hasEmail = Boolean(
        auth.currentUser?.email || savedShippingRef.current?.customerEmail
      );
      showToast(
        hasEmail
          ? `Added ${product.name} (${size}) to bag · Email alert sent.`
          : `Added ${product.name} (${size}) to your bag.`,
        'success'
      );
      return true;
    },
    [dispatchCartAddedEmail, showToast, syncUserActiveCartProductIds]
  );

  const addMultipleToCart = useCallback(
    (entries: Array<{ product: Product; colorName: string; size: SizeKey; quantity: number }>): number => {
      let addedCount = 0;
      const addedNames: string[] = [];
      const addedEntries: Array<{
        product: Product;
        colorName: string;
        size: SizeKey;
        quantity: number;
      }> = [];

      let nextCart = [...cartRef.current];
      for (const entry of entries) {
        const available = entry.product.sizeStock[entry.size] ?? 0;
        if (available <= 0) continue;
        const colorObj =
          entry.product.colors.find((c) => c.name === entry.colorName) ?? entry.product.colors[0];
        const itemId = `${entry.product.id}::${colorObj.name}::${entry.size}`;
        const existing = nextCart.find((i) => i.id === itemId);
        const nextQty = Math.min(available, (existing?.quantity ?? 0) + entry.quantity);
        if (existing) {
          nextCart = nextCart.map((i) =>
            i.id === itemId ? { ...i, price: entry.product.price, quantity: nextQty } : i
          );
        } else {
          nextCart.push({
            id: itemId,
            productId: entry.product.id,
            sku: entry.product.sku,
            name: entry.product.name,
            price: entry.product.price,
            color: colorObj.name,
            colorHex: colorObj.hex,
            size: entry.size,
            quantity: nextQty,
            artworkType: entry.product.artworkType,
            image: entry.product.images[0],
          });
        }
        addedCount += 1;
        addedNames.push(`${entry.product.name} (${entry.size})`);
        addedEntries.push({
          product: entry.product,
          colorName: colorObj.name,
          size: entry.size,
          quantity: entry.quantity,
        });
      }

      if (addedCount > 0) {
        setCart(nextCart);
        setLastCartPulseAt(Date.now());
        syncUserActiveCartProductIds(nextCart);
        void dispatchCartAddedEmail(addedEntries, nextCart);
        appendActivity(
          'combo_added',
          `Combo Set Added to Bag (${addedCount} pieces)`,
          addedNames.join(' + '),
          'Storefront Shopper',
          'info'
        );
        showToast(`Added ${addedCount}-piece combo to your bag.`, 'success');
      } else {
        showToast('Selected combo sizes are currently sold out.', 'warning');
      }
      return addedCount;
    },
    [appendActivity, dispatchCartAddedEmail, showToast, syncUserActiveCartProductIds]
  );

  const updateCartQuantity = useCallback(
    (cartItemId: string, quantity: number) => {
      const nextCart =
        quantity <= 0
          ? cartRef.current.filter((item) => item.id !== cartItemId)
          : cartRef.current.map((item) => {
              if (item.id !== cartItemId) return item;
              const prod = productsRef.current.find((p) => p.id === item.productId);
              const maxAvail = prod ? prod.sizeStock[item.size] ?? 1 : 10;
              return { ...item, quantity: Math.min(maxAvail, quantity) };
            });
      setCart(nextCart);
      syncUserActiveCartProductIds(nextCart);
    },
    [syncUserActiveCartProductIds]
  );

  const removeFromCart = useCallback(
    (cartItemId: string) => {
      const nextCart = cartRef.current.filter((item) => item.id !== cartItemId);
      setCart(nextCart);
      syncUserActiveCartProductIds(nextCart);
    },
    [syncUserActiveCartProductIds]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    syncUserActiveCartProductIds([]);
  }, [syncUserActiveCartProductIds]);

  const persistAddressBookToLocalAndCloud = useCallback(
    async (nextList: SavedAddress[]) => {
      const taskId = startRealtimeTask('Saving address to account...');
      try {
        setSavedAddresses(nextList);
        const defaultAddr = getDefaultSavedAddress(nextList);
        const nextLegacy: SavedShippingInfo | null = defaultAddr
          ? {
              customerName: defaultAddr.customerName,
              customerEmail: defaultAddr.customerEmail,
              customerPhone: defaultAddr.customerPhone,
              shippingAddress: defaultAddr.shippingAddress,
              city: defaultAddr.city,
              country: defaultAddr.country,
              postalCode: defaultAddr.postalCode,
              updatedAt: defaultAddr.updatedAt,
            }
          : null;
        setSavedShippingInfo(nextLegacy);

        try {
          window.localStorage.setItem(SAVED_ADDRESSES_STORAGE_KEY, JSON.stringify(nextList));
          if (nextLegacy) {
            window.localStorage.setItem(SAVED_SHIPPING_STORAGE_KEY, JSON.stringify(nextLegacy));
          } else {
            window.localStorage.removeItem(SAVED_SHIPPING_STORAGE_KEY);
          }
        } catch {
          // Ignore storage errors
        }

        if (auth.currentUser && auth.currentUser.emailVerified) {
          const currentUid = auth.currentUser.uid;
          try {
            const userDocRef = doc(db, 'users', currentUid);
            const existingSnap = await getDoc(userDocRef);
            const nowIso = new Date().toISOString();
            if (existingSnap.exists()) {
              await updateDoc(
                userDocRef,
                stripUndefinedDeep({
                  name: defaultAddr?.customerName || auth.currentUser.displayName || 'Store Customer',
                  phone: defaultAddr?.customerPhone || undefined,
                  shippingAddress: defaultAddr?.shippingAddress ?? deleteField(),
                  city: defaultAddr?.city || undefined,
                  country: defaultAddr?.country || undefined,
                  postalCode: defaultAddr?.postalCode ?? deleteField(),
                  savedAddresses: nextList,
                  lastActiveAt: nowIso,
                  serverUpdatedAt: serverTimestamp(),
                })
              );
            } else if (defaultAddr) {
              await setDoc(
                userDocRef,
                stripUndefinedDeep({
                  id: currentUid,
                  uid: currentUid,
                  name: defaultAddr.customerName || auth.currentUser.displayName || 'Store Customer',
                  email: defaultAddr.customerEmail || auth.currentUser.email || '',
                  phone: defaultAddr.customerPhone || undefined,
                  shippingAddress: defaultAddr.shippingAddress || undefined,
                  city: defaultAddr.city || undefined,
                  country: defaultAddr.country || undefined,
                  postalCode: defaultAddr.postalCode || undefined,
                  savedAddresses: nextList,
                  subscribedToEmails: true,
                  source: 'checkout',
                  createdAt: nowIso,
                  lastActiveAt: nowIso,
                  serverCreatedAt: serverTimestamp(),
                  serverUpdatedAt: serverTimestamp(),
                })
              );
            }
          } catch {
            // Non-blocking cloud sync — local address book remains active
          }
        }
      } finally {
        endRealtimeTask(taskId);
      }
    },
    [endRealtimeTask, startRealtimeTask]
  );

  const saveAddressToBook = useCallback(
    async (
      input: Partial<SavedAddress> & { makeDefault?: boolean },
      options?: { silent?: boolean }
    ): Promise<SavedAddress | null> => {
      const nextList = upsertSavedAddress(savedAddressesRef.current, input);
      if (nextList === savedAddressesRef.current) return null;
      await persistAddressBookToLocalAndCloud(nextList);
      if (!options?.silent) {
        showToast('Address saved to your account for future checkout.', 'success');
      }
      return nextList[0] ?? null;
    },
    [persistAddressBookToLocalAndCloud, showToast]
  );

  const deleteSavedAddress = useCallback(
    async (addressId: string) => {
      const nextList = removeSavedAddressById(savedAddressesRef.current, addressId);
      await persistAddressBookToLocalAndCloud(nextList);
      showToast('Saved address removed from your account.', 'default');
    },
    [persistAddressBookToLocalAndCloud, showToast]
  );

  const setDefaultSavedAddress = useCallback(
    async (addressId: string) => {
      const nextList = setDefaultSavedAddressById(savedAddressesRef.current, addressId);
      await persistAddressBookToLocalAndCloud(nextList);
      showToast('Default delivery address updated.', 'success');
    },
    [persistAddressBookToLocalAndCloud, showToast]
  );

  const saveShippingInfo = useCallback(
    async (
      info: Partial<SavedShippingInfo>,
      options?: { silent?: boolean; label?: string; makeDefault?: boolean }
    ) => {
      const sanitized = sanitizeSavedShippingInfo({
        ...info,
        updatedAt: new Date().toISOString(),
      });
      if (!sanitized) return;

      await saveAddressToBook(
        {
          label: options?.label || (sanitized.city ? `${sanitized.city} Address` : 'Saved Address'),
          customerName: sanitized.customerName,
          customerEmail: sanitized.customerEmail,
          customerPhone: sanitized.customerPhone,
          shippingAddress: sanitized.shippingAddress,
          city: sanitized.city,
          country: sanitized.country,
          postalCode: sanitized.postalCode,
          makeDefault: options?.makeDefault !== false,
        },
        { silent: options?.silent }
      );
    },
    [saveAddressToBook]
  );

  const clearSavedShippingInfo = useCallback(async () => {
    await persistAddressBookToLocalAndCloud([]);
    showToast('Saved shipping addresses cleared.', 'default');
  }, [persistAddressBookToLocalAndCloud, showToast]);

  // Hydrate saved address book & shipping info from verified user's cloud profile when signed in
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (cancelled || !snap.exists()) return;
        const data = snap.data() as Partial<RegisteredUser>;
        const fromProfile = sanitizeSavedShippingInfo({
          customerName: data.name || user.displayName || '',
          customerEmail: data.email || user.email || '',
          customerPhone: data.phone || '',
          shippingAddress: data.shippingAddress || '',
          city: data.city || '',
          country: data.country || '',
          postalCode: data.postalCode || '',
          updatedAt: data.lastActiveAt || data.createdAt || new Date().toISOString(),
        });
        const cloudAddresses = normalizeSavedAddressList(data.savedAddresses, fromProfile);
        if (cloudAddresses.length > 0) {
          setSavedAddresses((curr) => {
            const merged = normalizeSavedAddressList([...cloudAddresses, ...curr], fromProfile);
            try {
              window.localStorage.setItem(SAVED_ADDRESSES_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              // Ignore storage errors
            }
            const defaultAddr = getDefaultSavedAddress(merged);
            if (defaultAddr) {
              const legacy: SavedShippingInfo = {
                customerName: defaultAddr.customerName,
                customerEmail: defaultAddr.customerEmail,
                customerPhone: defaultAddr.customerPhone,
                shippingAddress: defaultAddr.shippingAddress,
                city: defaultAddr.city,
                country: defaultAddr.country,
                postalCode: defaultAddr.postalCode,
                updatedAt: defaultAddr.updatedAt,
              };
              setSavedShippingInfo(legacy);
              try {
                window.localStorage.setItem(SAVED_SHIPPING_STORAGE_KEY, JSON.stringify(legacy));
              } catch {
                // Ignore storage errors
              }
            }
            return merged;
          });
        }
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const placeOrder = useCallback(
    async (
      form: CheckoutFormState,
      options?: { saveShipping?: boolean; addressLabel?: string }
    ): Promise<{ ok: boolean; order?: StoreOrder; checkoutUrl?: string; error?: string }> => {
      if (cart.length === 0) {
        return { ok: false, error: 'Your shopping bag is empty.' };
      }

      const taskId = startRealtimeTask('Finalizing order & generating tracking ID...');
      try {

      const activeProviders = getActivePaymentProviders(storeSettingsRef.current.payments);
      const selectedProvider = activeProviders.find((p) => p.id === form.paymentMethod);
      if (!selectedProvider) {
        return {
          ok: false,
          error:
            'No active payment gateway is enabled. The store owner must connect a payment method in Admin → Payment Methods first.',
        };
      }

      const deduction = applyOrderStockDeduction(
        productsRef.current,
        cart,
        alertSettingsRef.current.globalThreshold
      );

      if (deduction.insufficientItems.length > 0) {
        const first = deduction.insufficientItems[0];
        return {
          ok: false,
          error: `Only ${first.available} unit(s) available for ${first.name} (${first.size}).`,
        };
      }

      const totals = calculateCartTotals(cart);
      const orderNum = `RFH-${2049 + orders.length}`;
      const trackingCode = `RFH-WW-${Math.floor(100000 + Math.random() * 899999)}`;

      // If paying with an API payment gateway, initialize a real payment session on the server first
      let checkoutUrl: string | undefined;
      if (
        selectedProvider.id === 'paystack' ||
        selectedProvider.id === 'flutterwave' ||
        selectedProvider.id === 'stripe' ||
        selectedProvider.id === 'paypal'
      ) {
        try {
          const convertedTotal = convertPrice(
            totals.total,
            displayCurrency,
            storeSettingsRef.current.exchangeRates
          );
          const initRes = await fetch('/api/payments/initialize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              providerId: selectedProvider.id,
              mode: selectedProvider.mode,
              currency: displayCurrency,
              amountMinor: Math.round(convertedTotal * 100),
              customerEmail: form.customerEmail.trim(),
              customerName: form.customerName.trim(),
              orderNumber: orderNum,
            }),
          });
          const initData = (await initRes.json().catch(() => ({}))) as {
            ok?: boolean;
            checkoutUrl?: string;
            error?: string;
          };
          if (!initRes.ok || !initData.ok) {
            return {
              ok: false,
              error:
                initData.error ||
                `Unable to initialize ${selectedProvider.name} checkout session.`,
            };
          }
          checkoutUrl = initData.checkoutUrl;
        } catch {
          return {
            ok: false,
            error: `Unable to reach ${selectedProvider.name} payment server.`,
          };
        }
      }
      const newOrder: StoreOrder = {
        id: `ord-${Date.now()}`,
        orderNumber: orderNum,
        customerName: form.customerName.trim(),
        customerEmail: form.customerEmail.trim(),
        customerPhone: form.customerPhone.trim(),
        shippingAddress: form.shippingAddress.trim(),
        city: form.city.trim(),
        country: form.country.trim() || 'Nigeria',
        postalCode: form.postalCode.trim(),
        trackingNumber: trackingCode,
        paymentMethod: form.paymentMethod,
        items: cart.map((c) => {
          const matchedProd = productsRef.current.find(
            (p) => p.id === c.productId || p.sku === c.sku
          );
          return {
            productId: c.productId,
            sku: c.sku,
            name: c.name,
            color: c.color,
            size: c.size,
            quantity: c.quantity,
            unitPrice: c.price,
            image: c.image || matchedProd?.images?.[0],
          };
        }),
        subtotal: totals.subtotal,
        shipping: totals.shipping,
        tax: totals.tax,
        total: totals.total,
        currency: displayCurrency,
        status: 'processing',
        createdAt: new Date().toISOString(),
      };

      setProducts(deduction.updatedProducts);
      setOrders((prev) => [newOrder, ...prev]);
      setRecentOrderIds((prev) => {
        const nextIds = [newOrder.id, ...prev.filter((id) => id !== newOrder.id)].slice(0, 40);
        try {
          window.localStorage.setItem(RECENT_ORDER_IDS_STORAGE_KEY, JSON.stringify(nextIds));
        } catch {
          // Ignore storage errors
        }
        return nextIds;
      });
      setCart([]);
      syncUserActiveCartProductIds([]);

      // Upsert customer in registered users directory with their delivery location & checkout currency preference
      const customerEmailLower = newOrder.customerEmail.toLowerCase();
      const existingCustomer = registeredUsersRef.current.find(
        (u) => u.email.toLowerCase() === customerEmailLower
      );
      const upsertedCustomer: RegisteredUser = existingCustomer
        ? {
            ...existingCustomer,
            name: newOrder.customerName || existingCustomer.name,
            phone: newOrder.customerPhone || existingCustomer.phone,
            shippingAddress: newOrder.shippingAddress || existingCustomer.shippingAddress,
            city: newOrder.city || existingCustomer.city,
            country: newOrder.country || existingCustomer.country,
            postalCode: newOrder.postalCode || existingCustomer.postalCode,
            activeCartProductIds: [],
            preferredCurrency:
              currencyPreference !== 'auto'
                ? displayCurrency
                : existingCustomer.preferredCurrency,
            lastActiveAt: newOrder.createdAt,
          }
        : {
            id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            uid: auth.currentUser?.uid || `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: newOrder.customerName,
            email: newOrder.customerEmail,
            phone: newOrder.customerPhone,
            shippingAddress: newOrder.shippingAddress,
            city: newOrder.city,
            country: newOrder.country,
            postalCode: newOrder.postalCode,
            activeCartProductIds: [],
            preferredCurrency: currencyPreference !== 'auto' ? displayCurrency : undefined,
            subscribedToEmails: true,
            source: 'checkout',
            createdAt: newOrder.createdAt,
            lastActiveAt: newOrder.createdAt,
          };

      if (options?.saveShipping !== false) {
        void saveShippingInfo(
          {
            customerName: newOrder.customerName,
            customerEmail: newOrder.customerEmail,
            customerPhone: newOrder.customerPhone,
            shippingAddress: newOrder.shippingAddress,
            city: newOrder.city,
            country: newOrder.country || 'Nigeria',
            postalCode: newOrder.postalCode,
            updatedAt: newOrder.createdAt,
          },
          { silent: true, label: options?.addressLabel, makeDefault: true }
        );
      }

      setRegisteredUsers((prev) => {
        const existingIdx = prev.findIndex((u) => u.email.toLowerCase() === customerEmailLower);
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = {
            ...updated[existingIdx],
            ...upsertedCustomer,
            id: updated[existingIdx].id,
            uid: updated[existingIdx].uid,
          };
          return updated;
        }
        return [upsertedCustomer, ...prev];
      });

      const customerCurrencyTotal = formatCurrency(
        totals.total,
        displayCurrency,
        storeSettingsRef.current.exchangeRates
      );
      const storeDefaultTotal = formatCurrency(
        totals.total,
        storeSettingsRef.current.currency,
        storeSettingsRef.current.exchangeRates
      );
      const displayTotal =
        displayCurrency === storeSettingsRef.current.currency
          ? customerCurrencyTotal
          : `${customerCurrencyTotal} (${displayCurrency} · Store: ${storeDefaultTotal})`;

      await appendActivity(
        'order_placed',
        `New Order #${orderNum} (${customerCurrencyTotal})`,
        `${newOrder.customerName} (${newOrder.city}, ${newOrder.country}) ordered ${newOrder.items.map((i) => `${i.name} (${i.size}×${i.quantity})`).join(', ')} in ${displayCurrency}.`,
        'Storefront Checkout',
        'success',
        newOrder.items[0]?.productId
      );

      // Persist order to Firestore for any verified signed-in customer or admin
      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          await setDoc(
            doc(db, 'orders', newOrder.id),
            stripUndefinedDeep({
              ...newOrder,
              userId: auth.currentUser.uid,
              serverCreatedAt: serverTimestamp(),
            })
          );
          if (upsertedCustomer && (isAdminCloudSynced || upsertedCustomer.uid === auth.currentUser.uid)) {
            await setDoc(
              doc(db, 'users', upsertedCustomer.id),
              stripUndefinedDeep({
                ...stripServerMetaFields(upsertedCustomer),
                serverUpdatedAt: serverTimestamp(),
              }),
              { merge: true }
            ).catch(() => {
              // Non-blocking user profile sync
            });
          }
          if (isAdminCloudSynced) {
            for (const item of newOrder.items) {
              const updatedProd = deduction.updatedProducts.find((p) => p.id === item.productId);
              if (updatedProd) await syncProductToCloud(updatedProd);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `orders/${newOrder.id}`, false);
        }
      }

      // Fire automated low-stock email notifications for every SKU that crossed threshold
      for (const transition of deduction.triggeredAlerts) {
        await dispatchLowStockEmail(
          transition.product,
          transition.currentStock,
          transition.threshold,
          'checkout'
        );
      }

      // Dispatch localized customer order confirmation email in their exact checkout currency
      void (async () => {
        try {
          const confirmRes = await fetch('/api/orders/send-confirmation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              customerEmail: newOrder.customerEmail,
              customerName: newOrder.customerName,
              orderNumber: orderNum,
              trackingNumber: trackingCode,
              currency: displayCurrency,
              formattedTotal: customerCurrencyTotal,
              shippingDestination: [newOrder.shippingAddress, newOrder.city, newOrder.country]
                .filter(Boolean)
                .join(', '),
              paymentLabel: selectedProvider.name,
              items: newOrder.items.map((item) => ({
                name: item.name,
                size: item.size,
                color: item.color,
                quantity: item.quantity,
                formattedLineTotal: formatCurrency(
                  item.unitPrice * item.quantity,
                  displayCurrency,
                  storeSettingsRef.current.exchangeRates
                ),
              })),
              storeContact: storeSettingsRef.current.contact,
            }),
          });
          const confirmData = (await confirmRes.json().catch(() => ({}))) as {
            deliveryMode?: AdminEmailRecord['deliveryMode'];
            subject?: string;
            textBody?: string;
            htmlBody?: string;
            sentAt?: string;
          };
          if (confirmData.subject && confirmData.textBody) {
            const deliveryMode =
              confirmData.deliveryMode === 'smtp' || confirmData.deliveryMode === 'smtp_error'
                ? confirmData.deliveryMode
                : 'preview_queue';
            void saveEmailRecord({
              id: `mail-ord-${newOrder.id}`,
              direction: 'sent',
              folder: 'sent_to_users',
              category: 'transaction',
              fromEmail: getActiveNoReplySenderEmail(),
              fromName: 'Belvaraw Raw Fashion Hub Orders',
              toEmail: newOrder.customerEmail,
              recipientCount: 1,
              subject: confirmData.subject,
              textBody: confirmData.textBody,
              htmlBody: confirmData.htmlBody,
              deliveryMode,
              status:
                deliveryMode === 'smtp'
                  ? 'delivered'
                  : deliveryMode === 'smtp_error'
                  ? 'failed'
                  : 'queued',
              createdAt: confirmData.sentAt || newOrder.createdAt,
            });
          }
        } catch {
          // Non-blocking customer receipt
        }
      })();

      // Notify Admin email about the completed user transaction (including customer's currency)
      void dispatchAdminNotificationEmail({
        category: 'transaction',
        title: `New Order #${orderNum} · ${customerCurrencyTotal}`,
        summary: `${newOrder.customerName} (${newOrder.customerEmail}) placed order #${orderNum} via ${selectedProvider.name} for ${displayTotal}. Items: ${newOrder.items
          .map((i) => `${i.name} (${i.size}×${i.quantity})`)
          .join(', ')}. Shipping to ${newOrder.city}, ${newOrder.country}.`,
        actor: newOrder.customerName,
      });

      setPurchaseConfirmationPopupOrder(newOrder);
      showToast(`Order #${orderNum} confirmed · Tracking ${trackingCode}`, 'success');
      return { ok: true, order: newOrder, checkoutUrl };
      } finally {
        endRealtimeTask(taskId);
      }
    },
    [
      appendActivity,
      cart,
      currencyPreference,
      dispatchAdminNotificationEmail,
      dispatchLowStockEmail,
      displayCurrency,
      endRealtimeTask,
      getActiveNoReplySenderEmail,
      isAdminCloudSynced,
      orders.length,
      saveEmailRecord,
      saveShippingInfo,
      showToast,
      startRealtimeTask,
      syncProductToCloud,
      syncUserActiveCartProductIds,
    ]
  );

  const adjustSizeStock = useCallback(
    async (productId: string, size: SizeKey, newQuantity: number) => {
      const clamped = Math.max(0, Math.min(999, Math.floor(newQuantity)));
      const prevProducts = productsRef.current;
      const target = prevProducts.find((p) => p.id === productId);
      if (!target) return;

      const updatedProduct: Product = {
        ...target,
        sizeStock: { ...target.sizeStock, [size]: clamped },
        updatedAt: new Date().toISOString(),
      };
      const nextProducts = prevProducts.map((p) => (p.id === productId ? updatedProduct : p));
      const transitions = detectLowStockTransitions(
        prevProducts,
        nextProducts,
        alertSettingsRef.current.globalThreshold
      );

      setProducts(nextProducts);
      await syncProductToCloud(updatedProduct);

      const newTotal = calculateProductTotalStock(updatedProduct.sizeStock);
      await appendActivity(
        'stock_adjusted',
        `Stock Adjusted: ${target.name}`,
        `Size ${size} updated from ${target.sizeStock[size]} to ${clamped} units (total SKU stock: ${newTotal}).`,
        user?.email || 'Store Admin',
        newTotal === 0 ? 'critical' : newTotal <= getEffectiveThreshold(updatedProduct, alertSettingsRef.current.globalThreshold) ? 'warning' : 'info',
        productId
      );

      for (const transition of transitions) {
        await dispatchLowStockEmail(
          transition.product,
          transition.currentStock,
          transition.threshold,
          'admin_adjustment'
        );
        showToast(
          `Low-stock alert dispatched for ${transition.product.name} (${transition.currentStock} left).`,
          'warning'
        );
      }
    },
    [appendActivity, dispatchLowStockEmail, showToast, syncProductToCloud, user?.email]
  );

  const restockProduct = useCallback(
    async (productId: string, unitsPerSize = 5) => {
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return;

      const nextSizeStock = { ...target.sizeStock };
      for (const sz of ALL_SIZES) {
        nextSizeStock[sz] = (nextSizeStock[sz] ?? 0) + unitsPerSize;
      }
      const updatedProduct: Product = {
        ...target,
        sizeStock: nextSizeStock,
        updatedAt: new Date().toISOString(),
      };

      setProducts((prev) => prev.map((p) => (p.id === productId ? updatedProduct : p)));
      await syncProductToCloud(updatedProduct);

      const totalNow = calculateProductTotalStock(nextSizeStock);
      await appendActivity(
        'restock',
        `Restocked ${target.name} (+${unitsPerSize * ALL_SIZES.length} units)`,
        `Added ${unitsPerSize} units across S–3XL. Total available stock is now ${totalNow}.`,
        user?.email || 'Store Admin',
        'success',
        productId
      );
      showToast(`Restocked ${target.name} (+${unitsPerSize * ALL_SIZES.length} units).`, 'success');
    },
    [appendActivity, showToast, syncProductToCloud, user?.email]
  );

  const updateProductThreshold = useCallback(
    async (productId: string, threshold: number) => {
      const clamped = Math.max(1, Math.min(200, Math.floor(threshold)));
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return;

      const updated: Product = {
        ...target,
        lowStockThreshold: clamped,
        updatedAt: new Date().toISOString(),
      };
      setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      await syncProductToCloud(updated);
    },
    [syncProductToCloud]
  );

  const dispatchCartDiscountEmails = useCallback(
    async (
      updatedProduct: Product,
      previousPriceUsd: number,
      newPriceUsd: number,
      discountPercent: number
    ): Promise<number> => {
      if (newPriceUsd >= previousPriceUsd || discountPercent <= 0) return 0;

      const recipients = findCartDiscountRecipients({
        productId: updatedProduct.id,
        registeredUsers: registeredUsersRef.current,
        activeCart: cartRef.current,
        activeSessionEmail:
          auth.currentUser?.email || savedShippingRef.current?.customerEmail || null,
        activeSessionName:
          auth.currentUser?.displayName || savedShippingRef.current?.customerName || null,
        activeSessionCurrency: displayCurrency,
      });

      if (recipients.length === 0) return 0;

      const taskId = startRealtimeTask(`Notifying ${recipients.length} cart shopper(s)...`);
      try {
        const rates = storeSettingsRef.current.exchangeRates;
        const liveBaseUrl = resolveLiveWebsiteUrl({
          explicitWebsiteUrl: storeSettingsRef.current.contact.websiteUrl,
        });
        const storeUrl = `${liveBaseUrl}/product/${encodeURIComponent(updatedProduct.id)}`;

        const payloadRecipients = recipients.map((r) => {
          const recCurrency: StoreCurrency = r.preferredCurrency || displayCurrency;
          const savingsUsd = Math.max(0, previousPriceUsd - newPriceUsd);
          return {
            email: r.email,
            name: r.name,
            currency: recCurrency,
            formattedOldPrice: formatCurrency(previousPriceUsd, recCurrency, rates),
            formattedNewPrice: formatCurrency(newPriceUsd, recCurrency, rates),
            formattedSavings: formatCurrency(savingsUsd, recCurrency, rates),
          };
        });

        const res = await fetch('/api/notifications/cart-discount', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productName: updatedProduct.name,
            productSku: updatedProduct.sku,
            discountPercent,
            storeUrl,
            recipients: payloadRecipients,
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          notifiedCount?: number;
          results?: Array<{
            email: string;
            deliveryMode: AdminEmailRecord['deliveryMode'];
            subject: string;
            textBody: string;
            htmlBody: string;
          }>;
          sentAt?: string;
        };

        if (Array.isArray(data.results)) {
          for (const item of data.results) {
            const deliveryMode =
              item.deliveryMode === 'smtp' || item.deliveryMode === 'smtp_error'
                ? item.deliveryMode
                : 'preview_queue';
            void saveEmailRecord({
              id: `mail-disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              direction: 'sent',
              folder: 'sent_to_users',
              category: 'cart_discount',
              fromEmail: getActiveNoReplySenderEmail(),
              fromName: 'Belvaraw Raw Fashion Hub Price Alerts',
              toEmail: item.email,
              recipientCount: 1,
              subject: item.subject,
              textBody: item.textBody,
              htmlBody: item.htmlBody,
              deliveryMode,
              status:
                deliveryMode === 'smtp'
                  ? 'delivered'
                  : deliveryMode === 'smtp_error'
                  ? 'failed'
                  : 'queued',
              createdAt: data.sentAt || new Date().toISOString(),
            });
          }
        }

        return data.notifiedCount ?? recipients.length;
      } catch {
        return 0;
      } finally {
        endRealtimeTask(taskId);
      }
    },
    [
      displayCurrency,
      endRealtimeTask,
      getActiveNoReplySenderEmail,
      saveEmailRecord,
      startRealtimeTask,
    ]
  );

  const applyProductDiscount = useCallback(
    async (
      productId: string,
      discountPercent: number
    ): Promise<{ notifiedCount: number; newPrice: number }> => {
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return { notifiedCount: 0, newPrice: 0 };

      const taskId = startRealtimeTask(`Updating pricing for ${target.name}...`);
      try {
        const calc = calculateProductDiscountUpdate(target, { discountPercent });
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? calc.updatedProduct : p))
        );
        // Update active cart item prices in real time
        setCart((prev) =>
          prev.map((item) =>
            item.productId === productId ? { ...item, price: calc.newPrice } : item
          )
        );
        await syncProductToCloud(calc.updatedProduct);

        let notifiedCount = 0;
        if (calc.isPriceDrop && calc.discountPercent > 0) {
          notifiedCount = await dispatchCartDiscountEmails(
            calc.updatedProduct,
            calc.previousPrice,
            calc.newPrice,
            calc.discountPercent
          );
          await appendActivity(
            'product_discounted',
            `Discount Applied (${calc.discountPercent}% Off): ${target.name}`,
            `Price dropped from $${calc.previousPrice.toFixed(2)} to $${calc.newPrice.toFixed(2)}.${
              notifiedCount > 0
                ? ` Cart discount alert emailed to ${notifiedCount} shopper(s).`
                : ''
            }`,
            user?.email || 'Store Admin',
            'success',
            productId
          );
          showToast(
            notifiedCount > 0
              ? `${target.name} discounted ${calc.discountPercent}% · Emailed ${notifiedCount} cart shopper(s).`
              : `${target.name} discounted ${calc.discountPercent}% off.`,
            'success'
          );
        } else {
          showToast(
            discountPercent === 0
              ? `Cleared discount for ${target.name}.`
              : `Updated price for ${target.name}.`,
            'default'
          );
        }
        return { notifiedCount, newPrice: calc.newPrice };
      } finally {
        endRealtimeTask(taskId);
      }
    },
    [
      appendActivity,
      dispatchCartDiscountEmails,
      endRealtimeTask,
      showToast,
      startRealtimeTask,
      syncProductToCloud,
      user?.email,
    ]
  );

  const updateProductPrice = useCallback(
    async (productId: string, baseUsdPrice: number) => {
      if (!Number.isFinite(baseUsdPrice) || baseUsdPrice <= 0) return;
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return;

      const taskId = startRealtimeTask(`Updating price for ${target.name}...`);
      try {
        const calc = calculateProductDiscountUpdate(target, { newPriceUsd: baseUsdPrice });
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? calc.updatedProduct : p))
        );
        setCart((prev) =>
          prev.map((item) =>
            item.productId === productId ? { ...item, price: calc.newPrice } : item
          )
        );
        await syncProductToCloud(calc.updatedProduct);

        if (calc.isPriceDrop && calc.discountPercent > 0) {
          const notifiedCount = await dispatchCartDiscountEmails(
            calc.updatedProduct,
            calc.previousPrice,
            calc.newPrice,
            calc.discountPercent
          );
          await appendActivity(
            'product_discounted',
            `Price Drop (${calc.discountPercent}% Off): ${target.name}`,
            `Price updated from $${calc.previousPrice.toFixed(2)} to $${calc.newPrice.toFixed(2)}.${
              notifiedCount > 0
                ? ` Cart discount email sent to ${notifiedCount} shopper(s).`
                : ''
            }`,
            user?.email || 'Store Admin',
            'success',
            productId
          );
          showToast(
            notifiedCount > 0
              ? `Price reduced (${calc.discountPercent}% off) · Notified ${notifiedCount} cart shopper(s).`
              : `Updated price for ${target.name} (${calc.discountPercent}% off).`,
            'success'
          );
        } else {
          showToast(`Updated price for ${target.name}.`, 'success');
        }
      } finally {
        endRealtimeTask(taskId);
      }
    },
    [
      appendActivity,
      dispatchCartDiscountEmails,
      endRealtimeTask,
      showToast,
      startRealtimeTask,
      syncProductToCloud,
      user?.email,
    ]
  );

  const buildProductFromInput = useCallback((input: NewProductInput, indexOffset = 0): Product => {
    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42);
    const suffix = `${Date.now().toString(36).slice(-4)}${indexOffset > 0 ? `-${indexOffset}` : ''}`;
    const id = `rfh-${slug || 'edition'}-${suffix}`;
    const cleanImages = (input.images || [])
      .filter((u) => isAllowedProductImageSrc(u))
      .map((u) => u.trim())
      .slice(0, 10);
    const linkCheck = sanitizeOptionalProductUrl(input.externalProductUrl);
    return {
      id,
      sku: input.sku.trim().toUpperCase().slice(0, 64),
      name: input.name.trim().toUpperCase().slice(0, 160),
      category: input.category.trim().slice(0, 48),
      collection: (input.collection.trim() || 'Signature 26').slice(0, 80),
      price: Math.max(0, Math.min(1_000_000, Number(input.price))),
      costPrice: Math.max(0, Math.min(1_000_000, Number(input.costPrice))),
      description: input.description.trim().slice(0, 1200),
      artworkType:
        cleanImages.length > 0
          ? 'photo'
          : input.category === 'Accessories'
          ? 'panel_cap'
          : input.category === 'Bottoms'
          ? 'denim_pants'
          : input.category === 'Women'
          ? 'female_top'
          : 'checkered_tee',
      images: cleanImages,
      colors: [
        {
          name: (input.colorName.trim() || 'Obsidian').slice(0, 48),
          hex: input.colorHex || '#141414',
          accentHex: input.accentHex || '#F4F4F5',
        },
      ],
      sizes: ALL_SIZES,
      sizeStock: input.initialSizeStock,
      lowStockThreshold: input.lowStockThreshold,
      featured: input.featured ?? true,
      unitsSold: 0,
      likesCount: 0,
      ...(linkCheck.ok && linkCheck.url ? { externalProductUrl: linkCheck.url.slice(0, 500) } : {}),
      updatedAt: new Date().toISOString(),
    };
  }, []);

  const createProduct = useCallback(
    async (input: NewProductInput): Promise<Product> => {
      const newProduct = buildProductFromInput(input, 0);

      setCatalogClearedByAdmin(false);
      setProducts((prev) => [newProduct, ...prev]);
      await syncProductToCloud(newProduct);

      await appendActivity(
        'product_created',
        `New Edition Published: ${newProduct.name}`,
        `SKU ${newProduct.sku} added to ${newProduct.category} at $${newProduct.price.toFixed(2)} (${calculateProductTotalStock(newProduct.sizeStock)} units).`,
        user?.email || 'Store Admin',
        'success',
        newProduct.id
      );

      showToast(`Published ${newProduct.name} to live storefront.`, 'success');
      return newProduct;
    },
    [appendActivity, buildProductFromInput, showToast, syncProductToCloud, user?.email]
  );

  const importProductsBatch = useCallback(
    async (inputs: NewProductInput[], sourceLabel = 'GitHub'): Promise<Product[]> => {
      if (inputs.length === 0) return [];
      const created = inputs.map((input, idx) => buildProductFromInput(input, idx + 1));

      setCatalogClearedByAdmin(false);
      setProducts((prev) => [...created, ...prev]);

      for (const product of created) {
        await syncProductToCloud(product);
      }

      const actor = user?.email || 'Store Admin';
      const skuPreview = created
        .slice(0, 4)
        .map((p) => p.sku)
        .join(', ');
      await appendActivity(
        'product_created',
        `Imported ${created.length} Product${created.length === 1 ? '' : 's'} from ${sourceLabel}`,
        `Added ${created.length} reviewed SKU${created.length === 1 ? '' : 's'} (${skuPreview}${created.length > 4 ? ', ...' : ''}) to the live storefront catalog.`,
        actor,
        'success',
        created[0]?.id
      );

      showToast(
        `Added ${created.length} product${created.length === 1 ? '' : 's'} from ${sourceLabel} to your store.`,
        'success'
      );
      return created;
    },
    [appendActivity, buildProductFromInput, showToast, syncProductToCloud, user?.email]
  );

  const deleteAllProducts = useCallback(async () => {
    const count = productsRef.current.length;
    setCatalogClearedByAdmin(true);
    setProducts([]);
    setCart([]);

    if (isAdminCloudSynced) {
      try {
        const snap = await getDocs(collection(db, 'products'));
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'products/*', false);
      }
    }

    const actor = user?.email || 'Store Admin';
    await appendActivity(
      'products_cleared',
      `All Store Products Deleted (${count} SKU${count === 1 ? '' : 's'})`,
      `Admin completed two-step verification and permanently cleared ${count} product(s) from the storefront catalog.`,
      actor,
      'critical'
    );

    void dispatchAdminNotificationEmail({
      category: 'activity',
      title: `All Store Products Cleared (${count} SKUs)`,
      summary: `${actor} confirmed two-step deletion and permanently deleted all ${count} store product(s) from Belvaraw Raw Fashion Hub.`,
      actor,
    });

    showToast(`Deleted all ${count} store product${count === 1 ? '' : 's'}.`, 'warning');
  }, [appendActivity, dispatchAdminNotificationEmail, isAdminCloudSynced, showToast, user?.email]);

  const restoreStarterCatalog = useCallback(async () => {
    if (INITIAL_PRODUCTS.length === 0) {
      showToast('Starter catalog is cleared. Add your own products from Inventory.', 'default');
      return;
    }
    setCatalogClearedByAdmin(false);
    setProducts(INITIAL_PRODUCTS);
    if (isAdminCloudSynced) {
      try {
        const batch = writeBatch(db);
        INITIAL_PRODUCTS.forEach((prod) => {
          batch.set(
            doc(db, 'products', prod.id),
            stripUndefinedDeep({
              ...prod,
              serverUpdatedAt: serverTimestamp(),
            })
          );
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'products/*', false);
      }
    }
    await appendActivity(
      'restock',
      `Starter Catalog Restored (${INITIAL_PRODUCTS.length} Products)`,
      `Admin restored the ${INITIAL_PRODUCTS.length}-product starter catalog.`,
      user?.email || 'Store Admin',
      'success'
    );
    showToast(`Restored ${INITIAL_PRODUCTS.length} starter products.`, 'success');
  }, [appendActivity, isAdminCloudSynced, showToast, user?.email]);

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const existing = orders.find((o) => o.id === orderId);
      if (!existing) return;

      const wasInactive = existing.status === 'declined' || existing.status === 'cancelled';
      const becomingInactive = status === 'declined' || status === 'cancelled';

      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));

      // Restore deducted stock if declining or cancelling an active order
      if (!wasInactive && becomingInactive) {
        const restoredProducts = productsRef.current.map((prod) => {
          const matchingItems = existing.items.filter((it) => it.productId === prod.id);
          if (matchingItems.length === 0) return prod;
          const nextSizeStock = { ...prod.sizeStock };
          let restoredUnits = 0;
          matchingItems.forEach((it) => {
            nextSizeStock[it.size] = (nextSizeStock[it.size] ?? 0) + it.quantity;
            restoredUnits += it.quantity;
          });
          return {
            ...prod,
            sizeStock: nextSizeStock,
            unitsSold: Math.max(0, prod.unitsSold - restoredUnits),
            updatedAt: new Date().toISOString(),
          };
        });
        setProducts(restoredProducts);
        if (isAdminCloudSynced) {
          for (const item of existing.items) {
            const updatedProd = restoredProducts.find((p) => p.id === item.productId);
            if (updatedProd) await syncProductToCloud(updatedProd);
          }
        }
      }

      if (isAdminCloudSynced) {
        try {
          await updateDoc(doc(db, 'orders', orderId), { status, updatedAt: serverTimestamp() });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`, false);
        }
      }

      const activityType: ActivityType =
        status === 'approved'
          ? 'order_approved'
          : status === 'declined'
            ? 'order_declined'
            : 'order_status_updated';

      const severity: StoreActivity['severity'] =
        status === 'approved' || status === 'delivered'
          ? 'success'
          : status === 'declined' || status === 'cancelled'
            ? 'warning'
            : 'info';

      await appendActivity(
        activityType,
        `Order #${existing.orderNumber} ${
          status === 'approved'
            ? 'Approved'
            : status === 'declined'
              ? 'Declined'
              : `marked ${status.toUpperCase()}`
        }`,
        `Updated order status for ${existing.customerName} (${existing.customerEmail}) to ${status.toUpperCase()}.`,
        user?.email || 'Store Admin',
        severity
      );
      void dispatchAdminNotificationEmail({
        category: 'transaction',
        title: `Order #${existing.orderNumber} ${status.toUpperCase()}`,
        summary: `Order #${existing.orderNumber} for ${existing.customerName} (${existing.customerEmail}) was changed to ${status.toUpperCase()}.`,
        actor: user?.email || 'Store Admin',
      });
      showToast(
        status === 'approved'
          ? `Order #${existing.orderNumber} approved.`
          : status === 'declined'
            ? `Order #${existing.orderNumber} declined and inventory restored.`
            : `Order #${existing.orderNumber} updated to ${status}.`,
        status === 'approved' ? 'success' : status === 'declined' ? 'warning' : 'default'
      );
    },
    [
      appendActivity,
      dispatchAdminNotificationEmail,
      isAdminCloudSynced,
      orders,
      showToast,
      syncProductToCloud,
      user?.email,
    ]
  );

  const approveOrder = useCallback(
    async (orderId: string) => {
      await updateOrderStatus(orderId, 'approved');
    },
    [updateOrderStatus]
  );

  const declineOrder = useCallback(
    async (orderId: string) => {
      await updateOrderStatus(orderId, 'declined');
    },
    [updateOrderStatus]
  );

  const deleteOrder = useCallback(
    async (orderId: string) => {
      const existing = orders.find((o) => o.id === orderId);
      if (!existing) return;

      setOrders((prev) => prev.filter((o) => o.id !== orderId));

      if (isAdminCloudSynced) {
        try {
          await deleteDoc(doc(db, 'orders', orderId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `orders/${orderId}`, false);
        }
      }

      const actor = user?.email || 'Store Admin';
      await appendActivity(
        'order_deleted',
        `Order #${existing.orderNumber} Permanently Deleted`,
        `Admin completed two-step verification and permanently deleted order #${existing.orderNumber} for ${existing.customerName} (${existing.customerEmail}).`,
        actor,
        'critical'
      );
      void dispatchAdminNotificationEmail({
        category: 'transaction',
        title: `Order #${existing.orderNumber} Deleted`,
        summary: `${actor} confirmed two-step deletion and permanently deleted order #${existing.orderNumber} (${existing.customerName}).`,
        actor,
      });
      showToast(`Order #${existing.orderNumber} permanently deleted.`, 'warning');
    },
    [appendActivity, dispatchAdminNotificationEmail, isAdminCloudSynced, orders, showToast, user?.email]
  );

  const updateAlertSettings = useCallback(
    async (patch: Partial<AlertSettings>) => {
      const next: AlertSettings = {
        ...alertSettingsRef.current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setAlertSettings(next);

      if (isAdminCloudSynced) {
        try {
          await setDoc(
            doc(db, 'settings', 'low_stock_alerts'),
            stripUndefinedDeep({
              recipientEmail: next.recipientEmail,
              globalThreshold: next.globalThreshold,
              autoSendEnabled: next.autoSendEnabled,
              includeOutOfStock: next.includeOutOfStock,
              notifyTransactions: next.notifyTransactions,
              notifyActivities: next.notifyActivities,
              autoReminderEnabled: next.autoReminderEnabled,
              reminderIntervalHours: next.reminderIntervalHours,
              digestFrequency: next.digestFrequency,
              updatedAt: next.updatedAt,
              serverUpdatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'settings/low_stock_alerts', false);
        }
      }
      showToast('Admin notification email settings saved.', 'success');
    },
    [isAdminCloudSynced, showToast]
  );

  const deleteAdminNotificationEmail = useCallback(async () => {
    const next: AlertSettings = {
      ...alertSettingsRef.current,
      recipientEmail: '',
      updatedAt: new Date().toISOString(),
    };
    setAlertSettings(next);

    if (isAdminCloudSynced) {
      try {
        await setDoc(
          doc(db, 'settings', 'low_stock_alerts'),
          stripUndefinedDeep({
            recipientEmail: next.recipientEmail,
            globalThreshold: next.globalThreshold,
            autoSendEnabled: next.autoSendEnabled,
            includeOutOfStock: next.includeOutOfStock,
            notifyTransactions: next.notifyTransactions,
            notifyActivities: next.notifyActivities,
            autoReminderEnabled: next.autoReminderEnabled,
            reminderIntervalHours: next.reminderIntervalHours,
            digestFrequency: next.digestFrequency,
            updatedAt: next.updatedAt,
            serverUpdatedAt: serverTimestamp(),
          })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/low_stock_alerts', false);
      }
    }
    showToast('Admin notification email deleted.', 'default');
  }, [isAdminCloudSynced, showToast]);

  const persistStoreConfig = useCallback(
    async (next: StoreSettings) => {
      setStoreSettings(next);
      if (isAdminCloudSynced) {
        try {
          await setDoc(
            doc(db, 'settings', 'store_config'),
            stripUndefinedDeep({
              currency: next.currency,
              exchangeRates: next.exchangeRates,
              contact: next.contact,
              payments: next.payments,
              categories: next.categories,
              authMethods: normalizeAuthMethodsConfig(next.authMethods),
              storeReviewsEnabled: next.storeReviewsEnabled !== false,
              updatedAt: next.updatedAt,
              serverUpdatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'settings/store_config', false);
        }
      }
    },
    [isAdminCloudSynced]
  );

  const updateStoreSettings = useCallback(
    async (patch: {
      currency?: StoreSettings['currency'];
      exchangeRates?: Partial<StoreSettings['exchangeRates']>;
      contact?: Partial<StoreSettings['contact']>;
      authMethods?: Partial<AuthMethodsConfig>;
      storeReviewsEnabled?: boolean;
    }) => {
      const current = storeSettingsRef.current;
      const next: StoreSettings = {
        currency: patch.currency ?? current.currency,
        exchangeRates: {
          ...current.exchangeRates,
          ...(patch.exchangeRates || {}),
        },
        contact: {
          ...current.contact,
          ...(patch.contact || {}),
        },
        categories: current.categories,
        authMethods: patch.authMethods
          ? normalizeAuthMethodsConfig({
              ...normalizeAuthMethodsConfig(current.authMethods),
              ...patch.authMethods,
            })
          : normalizeAuthMethodsConfig(current.authMethods),
        storeReviewsEnabled:
          typeof patch.storeReviewsEnabled === 'boolean'
            ? patch.storeReviewsEnabled
            : current.storeReviewsEnabled !== false,
        payments: current.payments,
        updatedAt: new Date().toISOString(),
      };
      await persistStoreConfig(next);

      // Immediately refresh all pending branded emails so updated address, phone, or email
      // appears everywhere across the website AND every email template
      if (patch.contact || patch.currency || patch.exchangeRates) {
        const baseUrl = resolveLiveWebsiteUrl({
          explicitWebsiteUrl: next.contact.websiteUrl,
        });
        const refreshed = refreshCampaignsWithStoreSettings(
          emailCampaignsRef.current,
          productsRef.current,
          next,
          baseUrl
        );
        setEmailCampaigns(refreshed);
        if (isAdminCloudSynced) {
          for (const cmp of refreshed) {
            if (cmp.status === 'pending_authorization') {
              const { links: _links, recipientEmails: _emails, ...rawPayload } = cmp;
              try {
                await setDoc(
                  doc(db, 'email_campaigns', cmp.id),
                  stripUndefinedDeep({
                    ...stripServerMetaFields(rawPayload),
                    serverUpdatedAt: serverTimestamp(),
                  }),
                  { merge: true }
                );
              } catch (err) {
                handleFirestoreError(err, OperationType.WRITE, `email_campaigns/${cmp.id}`, false);
              }
            }
          }
        }
      }

      const onlyHeroVideoUpdated =
        Boolean(patch.contact?.heroVideo) &&
        Object.keys(patch.contact || {}).every((k) => k === 'heroVideo');

      const onlyDiscountUpdated =
        Boolean(patch.contact?.storeDiscount) &&
        Object.keys(patch.contact || {}).every((k) => k === 'storeDiscount');

      const onlyAiAssistantUpdated =
        Boolean(patch.contact?.aiAssistant) &&
        Object.keys(patch.contact || {}).every((k) => k === 'aiAssistant');

      showToast(
        onlyHeroVideoUpdated
          ? 'Storefront hero fashion video updated live.'
          : onlyDiscountUpdated
          ? next.contact.storeDiscount?.enabled && next.contact.storeDiscount?.code
            ? `Store discount code ${next.contact.storeDiscount.code} (${next.contact.storeDiscount.percentOff}% off) saved live.`
            : 'Store discount code settings saved.'
          : onlyAiAssistantUpdated
          ? next.contact.aiAssistant?.enabled
            ? 'Belvaraw Store AI settings saved and enabled live.'
            : 'Storefront AI Style Advisor paused.'
          : patch.contact
          ? 'Studio address, phone & email updated across the website and all emails.'
          : patch.currency
          ? `Store currency & settings updated (${next.currency}).`
          : 'Store settings saved.',
        'success'
      );
    },
    [isAdminCloudSynced, persistStoreConfig, showToast]
  );

  const addStoreCategory = useCallback(
    async (input: {
      label: string;
      department: DepartmentKey;
    }): Promise<{ ok: boolean; error?: string; category?: StoreCategoryItem }> => {
      const cleanLabel = input.label.trim().slice(0, 48);
      if (!cleanLabel) {
        return { ok: false, error: 'Enter a category name.' };
      }
      const current = storeSettingsRef.current;
      if (current.categories.length >= 40) {
        return { ok: false, error: 'Maximum of 40 store categories reached.' };
      }
      const slug = createCategorySlug(cleanLabel, input.department);
      if (
        current.categories.some(
          (c) =>
            c.slug.toLowerCase() === slug.toLowerCase() ||
            (c.department === input.department && c.label.toLowerCase() === cleanLabel.toLowerCase())
        )
      ) {
        return { ok: false, error: `"${cleanLabel}" already exists under this department.` };
      }

      const maxOrder = current.categories.reduce((acc, c) => Math.max(acc, c.order), 0);
      const newCategory: StoreCategoryItem = {
        id: `cat-${input.department}-${Date.now().toString(36)}`,
        label: cleanLabel,
        slug,
        department: input.department,
        hidden: false,
        order: maxOrder + 1,
      };

      const now = new Date().toISOString();
      const next: StoreSettings = {
        ...current,
        categories: [...current.categories, newCategory],
        updatedAt: now,
      };
      await persistStoreConfig(next);
      await appendActivity(
        'category_updated',
        `Category Added: ${cleanLabel}`,
        `Added "${cleanLabel}" (${slug}) under ${input.department.toUpperCase()} menu.`,
        user?.email || 'Store Admin',
        'success'
      );
      showToast(`Added "${cleanLabel}" to ${input.department} menu.`, 'success');
      return { ok: true, category: newCategory };
    },
    [appendActivity, persistStoreConfig, showToast, user?.email]
  );

  const toggleStoreCategoryVisibility = useCallback(
    async (categoryId: string) => {
      const current = storeSettingsRef.current;
      const target = current.categories.find((c) => c.id === categoryId);
      if (!target) return;
      const nextHidden = !target.hidden;
      const now = new Date().toISOString();
      const next: StoreSettings = {
        ...current,
        categories: current.categories.map((c) =>
          c.id === categoryId ? { ...c, hidden: nextHidden } : c
        ),
        updatedAt: now,
      };
      await persistStoreConfig(next);
      await appendActivity(
        'category_updated',
        `Category ${nextHidden ? 'Hidden' : 'Shown'}: ${target.label}`,
        `${target.label} is now ${nextHidden ? 'hidden from' : 'visible in'} storefront menus.`,
        user?.email || 'Store Admin',
        'info'
      );
      showToast(
        nextHidden
          ? `Hidden "${target.label}" from storefront menu.`
          : `"${target.label}" is now visible in storefront menu.`,
        'default'
      );
    },
    [appendActivity, persistStoreConfig, showToast, user?.email]
  );

  const removeStoreCategory = useCallback(
    async (categoryId: string) => {
      const current = storeSettingsRef.current;
      const target = current.categories.find((c) => c.id === categoryId);
      if (!target) return;
      const now = new Date().toISOString();
      const next: StoreSettings = {
        ...current,
        categories: current.categories.filter((c) => c.id !== categoryId),
        updatedAt: now,
      };
      await persistStoreConfig(next);
      await appendActivity(
        'category_updated',
        `Category Removed: ${target.label}`,
        `Removed "${target.label}" from ${target.department.toUpperCase()} menu.`,
        user?.email || 'Store Admin',
        'warning'
      );
      showToast(`Removed category "${target.label}".`, 'default');
    },
    [appendActivity, persistStoreConfig, showToast, user?.email]
  );

  const updatePaymentProvider = useCallback(
    async (
      providerId: PaymentProviderId,
      patch: Partial<Omit<PaymentProviderConfig, 'id'>>
    ) => {
      const current = storeSettingsRef.current;
      const existing = current.payments.providers[providerId];
      if (!existing) return;

      const updatedProvider: PaymentProviderConfig = {
        ...existing,
        ...patch,
        id: providerId,
      };
      const nextProviders: Record<PaymentProviderId, PaymentProviderConfig> = {
        ...current.payments.providers,
        [providerId]: updatedProvider,
      };

      const now = new Date().toISOString();
      const next: StoreSettings = {
        ...current,
        payments: {
          ...current.payments,
          providers: nextProviders,
          updatedAt: now,
        },
        updatedAt: now,
      };
      await persistStoreConfig(next);

      await appendActivity(
        'payment_updated',
        `Payment Gateway Updated: ${updatedProvider.name}`,
        updatedProvider.connected && updatedProvider.active
          ? `${updatedProvider.name} is connected & active (${updatedProvider.mode.toUpperCase()} mode).`
          : `${updatedProvider.name} status updated (${updatedProvider.connected ? 'Paused' : 'Disconnected'}).`,
        user?.email || 'Store Admin',
        updatedProvider.connected && updatedProvider.active ? 'success' : 'info'
      );

      showToast(
        updatedProvider.connected && updatedProvider.active
          ? `${updatedProvider.name} is connected & active.`
          : `${updatedProvider.name} settings saved.`,
        'success'
      );
    },
    [appendActivity, persistStoreConfig, showToast, user?.email]
  );

  const setPrimaryPaymentProvider = useCallback(
    async (providerId: PaymentProviderId) => {
      const current = storeSettingsRef.current;
      const target = current.payments.providers[providerId];
      if (!target || !target.connected || !target.active) return;

      const now = new Date().toISOString();
      const next: StoreSettings = {
        ...current,
        payments: {
          ...current.payments,
          primaryProviderId: providerId,
          updatedAt: now,
        },
        updatedAt: now,
      };
      await persistStoreConfig(next);
      showToast(`${target.name} set as primary checkout payment provider.`, 'success');
    },
    [persistStoreConfig, showToast]
  );

  const disconnectPaymentProvider = useCallback(
    async (providerId: PaymentProviderId) => {
      const current = storeSettingsRef.current;
      const target = current.payments.providers[providerId];
      if (!target) return;

      const nextProviders: Record<PaymentProviderId, PaymentProviderConfig> = {
        ...current.payments.providers,
        [providerId]: {
          ...target,
          connected: false,
          active: false,
          publicKey: target.publicKey ? '' : undefined,
          connectedAt: undefined,
        },
      };

      const remainingActive = getActivePaymentProviders({
        ...current.payments,
        providers: nextProviders,
      });
      const nextPrimary =
        current.payments.primaryProviderId === providerId && remainingActive[0]
          ? remainingActive[0].id
          : current.payments.primaryProviderId;

      const now = new Date().toISOString();
      const next: StoreSettings = {
        ...current,
        payments: {
          primaryProviderId: nextPrimary,
          providers: nextProviders,
          updatedAt: now,
        },
        updatedAt: now,
      };
      await persistStoreConfig(next);

      if (auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          await fetch('/api/payments/disconnect', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ providerId }),
          });
          const statusRes = await fetch('/api/payments/status');
          if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData.serverSecrets) {
              setPaymentServerSecrets((prev) => ({ ...prev, ...statusData.serverSecrets }));
            }
            if (statusData.secretMeta) {
              setPaymentSecretMeta((prev) => ({ ...prev, ...statusData.secretMeta }));
            }
          }
        } catch {
          // Non-fatal server cache refresh error
        }
      }

      await appendActivity(
        'payment_updated',
        `Payment Gateway Disconnected: ${target.name}`,
        `${target.name} was disconnected from storefront checkout.`,
        user?.email || 'Store Admin',
        'warning'
      );
      showToast(`${target.name} disconnected.`, 'default');
    },
    [appendActivity, persistStoreConfig, showToast, user?.email]
  );

  const verifyPaymentProvider = useCallback(
    async (
      providerId: PaymentProviderId,
      payload: {
        mode: 'test' | 'live';
        publicKey?: string;
        secretKey?: string;
        merchantLabel?: string;
        saveRuntimeSecret?: boolean;
      }
    ): Promise<{
      ok: boolean;
      message?: string;
      error?: string;
      serverSecretReady?: boolean;
      liveVerified?: boolean;
      maskedKey?: string | null;
      requiresAdminAuth?: boolean;
    }> => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (auth.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            headers.Authorization = `Bearer ${token}`;
          } catch {
            // Let server respond with 401 if token unavailable
          }
        }
        const res = await fetch('/api/payments/verify', {
          method: 'POST',
          headers,
          body: JSON.stringify({ providerId, ...payload }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Verification failed.',
            requiresAdminAuth: Boolean(data.requiresAdminAuth),
          };
        }

        // Refresh server secret indicators immediately
        fetch('/api/payments/status')
          .then((r) => (r.ok ? r.json() : null))
          .then((statusData) => {
            if (statusData?.serverSecrets) {
              setPaymentServerSecrets((prev) => ({ ...prev, ...statusData.serverSecrets }));
            }
            if (statusData?.secretMeta) {
              setPaymentSecretMeta((prev) => ({ ...prev, ...statusData.secretMeta }));
            }
          })
          .catch(() => {
            // Ignore transient refresh error
          });

        return {
          ok: true,
          message: data.message,
          serverSecretReady: Boolean(data.serverSecretReady),
          liveVerified: Boolean(data.liveVerified),
          maskedKey: data.maskedKey ?? null,
        };
      } catch {
        return { ok: false, error: 'Unable to reach verification endpoint.' };
      }
    },
    []
  );

  const refreshMailStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/alerts/status');
      if (!r.ok) return;
      const data = await r.json();
      if (data && typeof data.smtpConfigured === 'boolean') {
        setSmtpStatus(data);
      }
    } catch {
      // Keep current status on transient failure
    }
  }, []);

  const configureResendService = useCallback(
    async (payload: {
      apiKey?: string;
      noReplyConfig?: Partial<WebsiteNoReplyConfig>;
    }): Promise<{
      ok: boolean;
      message?: string;
      error?: string;
      requiresAdminAuth?: boolean;
      status?: SmtpStatus;
    }> => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (auth.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            headers.Authorization = `Bearer ${token}`;
          } catch {
            // Let server enforce verified Admin token
          }
        }
        const res = await fetch('/api/mail/resend/configure', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          message?: string;
          error?: string;
          requiresAdminAuth?: boolean;
          status?: SmtpStatus;
        };

        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Could not save Resend & No-Reply settings.',
            requiresAdminAuth: Boolean(data.requiresAdminAuth),
          };
        }

        if (data.status && typeof data.status.smtpConfigured === 'boolean') {
          setSmtpStatus(data.status);
        } else {
          await refreshMailStatus();
        }

        // Persist non-secret Website No-Reply sender metadata in storeSettings.contact (never the API key!)
        if (data.status?.noReplyConfig || payload.noReplyConfig) {
          const nextNoReply = normalizeWebsiteNoReplyConfig(
            data.status?.noReplyConfig ?? {
              ...(storeSettingsRef.current.contact.noReply || DEFAULT_WEBSITE_NOREPLY_CONFIG),
              ...(payload.noReplyConfig || {}),
            }
          );
          const current = storeSettingsRef.current;
          const updated: StoreSettings = {
            ...current,
            contact: {
              ...current.contact,
              noReply: nextNoReply,
            },
            updatedAt: new Date().toISOString(),
          };
          await persistStoreConfig(updated);
        }

        showToast(data.message || 'Resend & Website No-Reply settings saved.', 'success');
        return {
          ok: true,
          message: data.message,
          status: data.status,
        };
      } catch {
        return { ok: false, error: 'Unable to reach server mail configuration endpoint.' };
      }
    },
    [persistStoreConfig, refreshMailStatus, showToast]
  );

  const disconnectResendService = useCallback(async (): Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    requiresAdminAuth?: boolean;
  }> => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        } catch {
          // Let server enforce verified Admin token
        }
      }
      const res = await fetch('/api/mail/resend/disconnect', {
        method: 'POST',
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        requiresAdminAuth?: boolean;
        status?: SmtpStatus;
      };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          error: data.error || 'Could not disconnect Resend API key.',
          requiresAdminAuth: Boolean(data.requiresAdminAuth),
        };
      }
      if (data.status && typeof data.status.smtpConfigured === 'boolean') {
        setSmtpStatus(data.status);
      } else {
        await refreshMailStatus();
      }
      showToast(data.message || 'Resend API key disconnected.', 'default');
      return { ok: true, message: data.message };
    } catch {
      return { ok: false, error: 'Unable to reach server mail disconnect endpoint.' };
    }
  }, [refreshMailStatus, showToast]);

  const testLiveMailDelivery = useCallback(
    async (recipientEmail?: string): Promise<{
      ok: boolean;
      configured?: boolean;
      providerLabel?: string;
      fromAddress?: string;
      recipientEmail?: string;
      messageId?: string;
      error?: string;
    }> => {
      try {
        const targetEmail =
          (recipientEmail || alertSettingsRef.current.recipientEmail || smtpStatusRef.current.defaultRecipient || '').trim();
        const resp = await fetch('/api/alerts/test-connection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientEmail: targetEmail,
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          configured?: boolean;
          providerLabel?: string;
          fromAddress?: string;
          recipientEmail?: string;
          messageId?: string;
          error?: string;
        };
        if (data.ok) {
          showToast(`Live no-reply test email delivered to ${data.recipientEmail || targetEmail}.`, 'success');
        }
        return {
          ok: Boolean(data.ok),
          configured: data.configured,
          providerLabel: data.providerLabel,
          fromAddress: data.fromAddress,
          recipientEmail: data.recipientEmail || targetEmail,
          messageId: data.messageId,
          error: data.error,
        };
      } catch {
        return { ok: false, error: 'Network error while testing live email delivery.' };
      }
    },
    [showToast]
  );

  const sendTestLowStockAlert = useCallback(
    async (productId?: string): Promise<LowStockAlertLog | null> => {
      const target =
        productsRef.current.find((p) => p.id === productId) ??
        productsRef.current.find(
          (p) => calculateProductTotalStock(p.sizeStock) <= getEffectiveThreshold(p, alertSettingsRef.current.globalThreshold)
        ) ??
        productsRef.current[0];
      if (!target) return null;

      const stock = calculateProductTotalStock(target.sizeStock);
      const threshold = getEffectiveThreshold(target, alertSettingsRef.current.globalThreshold);
      const log = await dispatchLowStockEmail(target, stock, threshold, 'manual_test');
      if (log) {
        showToast(
          `Alert email ${log.deliveryMode === 'smtp' ? 'sent via SMTP' : 'dispatched to alert log'} for ${target.name}.`,
          'success'
        );
      }
      return log;
    },
    [dispatchLowStockEmail, showToast]
  );

  const sendTestAdminNotification = useCallback(async (): Promise<AdminEmailNotificationLog | null> => {
    const recipient = alertSettingsRef.current.recipientEmail.trim();
    if (!recipient) {
      showToast('Set an admin notification email before sending a test mail.', 'warning');
      return null;
    }
    const log = await dispatchAdminNotificationEmail({
      category: 'test',
      title: 'Admin Transaction & Activity Notification Verified',
      summary: `Test notification confirming that Belvaraw Raw Fashion Hub user transactions, order status updates, sign-ups, and store activity alerts are configured to deliver to ${recipient}.`,
      actor: user?.email || 'Store Admin',
    });
    if (log) {
      showToast(
        log.deliveryMode === 'smtp'
          ? `Live test email delivered to ${recipient}.`
          : `Test email saved in In-App Mail Archive for ${recipient}. Add RESEND_API_KEY or GMAIL_APP_PASSWORD in Settings → Secrets for live Gmail inbox delivery.`,
        log.deliveryMode === 'smtp' ? 'success' : 'warning'
      );
    }
    return log;
  }, [dispatchAdminNotificationEmail, showToast, user?.email]);

  const sendCampaignPreviewRequest = useCallback(
    async (
      campaign: DailyEmailCampaign,
      recipientEmail: string
    ): Promise<{
      ok: boolean;
      deliveryMode: DailyEmailCampaign['adminDeliveryMode'];
      sentAt?: string;
      subject?: string;
      error?: string;
    }> => {
      const trimmedEmail = recipientEmail.trim();
      if (!trimmedEmail) {
        return {
          ok: false,
          deliveryMode: 'not_sent',
          error: 'No admin notification email configured in Notifications & Email.',
        };
      }
      try {
        const res = await fetch('/api/campaigns/send-admin-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            campaignId: campaign.id,
            editionNumber: campaign.editionNumber ?? 1,
            recipientEmail: trimmedEmail,
            subject: campaign.subject,
            themeLabel: campaign.themeLabel,
            htmlBody: campaign.htmlBody,
            textBody: campaign.textBody,
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          deliveryMode?: DailyEmailCampaign['adminDeliveryMode'];
          sentAt?: string;
          subject?: string;
          textBody?: string;
          htmlBody?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            deliveryMode: data.deliveryMode || 'smtp_error',
            error: data.error || 'Could not dispatch admin preview email.',
          };
        }
        const sentAt = data.sentAt || new Date().toISOString();
        const editionLabel = `Edition ${campaign.editionNumber ?? 1}/3`;
        const logMode: AdminEmailNotificationLog['deliveryMode'] =
          data.deliveryMode === 'smtp' || data.deliveryMode === 'smtp_error'
            ? data.deliveryMode
            : 'preview_queue';
        const finalSubject =
          data.subject || `[ACTION REQUIRED — ${editionLabel}] ${campaign.subject}`;

        const entry: AdminEmailNotificationLog = {
          id: `notify-cmp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          category: 'activity',
          recipientEmail: trimmedEmail,
          subject: finalSubject,
          textPreview: `Daily branded email (${editionLabel} · ${campaign.themeLabel}) sent to ${trimmedEmail}. Open Admin → Daily Branded Emails to authorize and send to all users.`,
          actor: 'Daily Email Composer',
          deliveryMode: logMode,
          sentAt,
        };
        setNotificationLogs((prev) => [entry, ...prev].slice(0, 80));

        void saveEmailRecord({
          id: `mail-cmp-${campaign.id}-${Date.now().toString(36)}`,
          direction: 'sent',
          folder: 'sent_to_admin',
          category: 'daily_branded_preview',
          fromEmail: getActiveNoReplySenderEmail(),
          fromName: 'Belvaraw Raw Fashion Hub Daily Studio Mail',
          toEmail: trimmedEmail,
          subject: finalSubject,
          textBody: data.textBody || campaign.textBody,
          htmlBody: data.htmlBody || campaign.htmlBody,
          deliveryMode: logMode,
          status:
            logMode === 'smtp' ? 'delivered' : logMode === 'smtp_error' ? 'failed' : 'queued',
          campaignId: campaign.id,
          editionNumber: campaign.editionNumber ?? 1,
          createdAt: sentAt,
        });

        return {
          ok: true,
          deliveryMode: data.deliveryMode || 'preview_queue',
          sentAt,
          subject: finalSubject,
        };
      } catch {
        return {
          ok: false,
          deliveryMode: 'smtp_error',
          error: 'Unable to reach campaign preview email service.',
        };
      }
    },
    [saveEmailRecord]
  );

  const persistCampaignToCloud = useCallback(
    async (campaign: DailyEmailCampaign) => {
      if (!isAdminCloudSynced) return;
      try {
        const { links: _links, recipientEmails: _emails, ...rawPayload } = campaign;
        await setDoc(
          doc(db, 'email_campaigns', campaign.id),
          stripUndefinedDeep({
            ...stripServerMetaFields(rawPayload),
            serverUpdatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `email_campaigns/${campaign.id}`, false);
      }
    },
    [isAdminCloudSynced]
  );

  const composeDailyEmailCampaign = useCallback(
    async (options?: {
      themeKey?: DailyEmailThemeKey;
      randomize?: boolean;
      editionNumber?: number;
      productSetIndex?: number;
    }): Promise<DailyEmailCampaign> => {
      const dateKey = getTodayDateKey();
      const latest = emailCampaignsRef.current[0];
      const salt = options?.randomize ? Date.now() % 997 : 0;
      const chosenTheme =
        options?.themeKey ||
        pickDailyThemeKey(dateKey, options?.randomize ? latest?.themeKey : undefined, salt);
      const baseUrl = resolveLiveWebsiteUrl({
        explicitWebsiteUrl: storeSettingsRef.current.contact.websiteUrl,
      });

      const todayCount = emailCampaignsRef.current.filter((c) => c.campaignDate === dateKey).length;
      const editionNumber = options?.editionNumber ?? ((todayCount % 3) + 1);
      // Automatically rotate to the next 5-product set view each time a new email is composed
      const nextProductSetIndex =
        options?.productSetIndex !== undefined
          ? options.productSetIndex
          : latest?.productSetNumber !== undefined
          ? latest.productSetNumber
          : todayCount;

      const composed = composeDailyBrandedEmail({
        products: productsRef.current,
        storeSettings: storeSettingsRef.current,
        dateKey,
        themeKey: chosenTheme,
        editionNumber,
        productSetIndex: nextProductSetIndex,
        storeBaseUrl: baseUrl,
        salt,
      });

      const recipientEmail = alertSettingsRef.current.recipientEmail.trim();
      const nowIso = new Date().toISOString();
      const draftCampaign: DailyEmailCampaign = {
        id: `cmp-${dateKey.replace(/-/g, '')}-e${editionNumber}-${Date.now().toString(36)}`,
        campaignDate: composed.campaignDate,
        editionNumber: composed.editionNumber,
        productSetNumber: composed.productSetNumber,
        totalProductSets: composed.totalProductSets,
        themeKey: composed.themeKey,
        themeLabel: composed.themeLabel,
        subject: composed.subject,
        preheader: composed.preheader,
        status: 'pending_authorization',
        adminNotifiedEmail: recipientEmail,
        adminDeliveryMode: recipientEmail ? 'preview_queue' : 'not_sent',
        reminderCount: 0,
        recipientCount: 0,
        featuredProductIds: composed.featuredProductIds,
        linkCount: composed.linkCount,
        links: composed.links,
        htmlBody: composed.htmlBody,
        textBody: composed.textBody,
        createdAt: nowIso,
      };

      const previewResult = await sendCampaignPreviewRequest(draftCampaign, recipientEmail);
      const finalizedCampaign: DailyEmailCampaign = {
        ...draftCampaign,
        adminDeliveryMode: previewResult.deliveryMode,
        adminNotifiedAt: previewResult.sentAt,
      };

      setEmailCampaigns((prev) => [finalizedCampaign, ...prev].slice(0, 30));
      await persistCampaignToCloud(finalizedCampaign);

      if (options?.randomize || options?.themeKey || options?.productSetIndex !== undefined) {
        showToast(
          recipientEmail
            ? previewResult.deliveryMode === 'smtp'
              ? `Edition ${editionNumber}/3 · Set ${composed.productSetNumber}/${composed.totalProductSets} (${composed.themeLabel}) delivered live to ${recipientEmail}.`
              : `Edition ${editionNumber}/3 · Set ${composed.productSetNumber}/${composed.totalProductSets} (${composed.themeLabel}) saved to Mail Archive.`
            : `Edition ${editionNumber}/3 · Set ${composed.productSetNumber}/${composed.totalProductSets} (${composed.themeLabel}) composed.`,
          previewResult.deliveryMode === 'smtp' ? 'success' : 'warning'
        );
      }

      return finalizedCampaign;
    },
    [persistCampaignToCloud, sendCampaignPreviewRequest, showToast]
  );

  // Composes up to 3 distinct branded emails daily (with consecutive rotating 5-product sets) and sends all 3 sequentially to Admin
  const composeThreeDailyEmailsForAdmin = useCallback(
    async (options?: { forceNew?: boolean }): Promise<DailyEmailCampaign[]> => {
      const dateKey = getTodayDateKey();
      const existingToday = emailCampaignsRef.current.filter((c) => c.campaignDate === dateKey);
      const baseUrl = resolveLiveWebsiteUrl({
        explicitWebsiteUrl: storeSettingsRef.current.contact.websiteUrl,
      });

      const salt = options?.forceNew ? Date.now() % 997 : 0;
      const trio = composeThreeDailyBrandedEmails({
        products: productsRef.current,
        storeSettings: storeSettingsRef.current,
        dateKey,
        storeBaseUrl: baseUrl,
        salt,
      });

      const editionsToCreate = options?.forceNew
        ? trio
        : trio.filter((item) => {
            const alreadyHasEdition = existingToday.some(
              (c) => (c.editionNumber ?? 1) === item.editionNumber
            );
            return !alreadyHasEdition;
          });

      if (editionsToCreate.length === 0) return [];

      const recipientEmail = alertSettingsRef.current.recipientEmail.trim();
      const created: DailyEmailCampaign[] = [];

      // Send all 3 daily branded emails one after the other to Admin
      for (const composed of editionsToCreate) {
        const nowIso = new Date().toISOString();
        const draftCampaign: DailyEmailCampaign = {
          id: `cmp-${dateKey.replace(/-/g, '')}-e${composed.editionNumber}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          campaignDate: composed.campaignDate,
          editionNumber: composed.editionNumber,
          productSetNumber: composed.productSetNumber,
          totalProductSets: composed.totalProductSets,
          themeKey: composed.themeKey,
          themeLabel: composed.themeLabel,
          subject: composed.subject,
          preheader: composed.preheader,
          status: 'pending_authorization',
          adminNotifiedEmail: recipientEmail,
          adminDeliveryMode: recipientEmail ? 'preview_queue' : 'not_sent',
          reminderCount: 0,
          recipientCount: 0,
          featuredProductIds: composed.featuredProductIds,
          linkCount: composed.linkCount,
          links: composed.links,
          htmlBody: composed.htmlBody,
          textBody: composed.textBody,
          createdAt: nowIso,
        };

        const previewResult = await sendCampaignPreviewRequest(draftCampaign, recipientEmail);
        const finalizedCampaign: DailyEmailCampaign = {
          ...draftCampaign,
          adminDeliveryMode: previewResult.deliveryMode,
          adminNotifiedAt: previewResult.sentAt,
        };

        created.push(finalizedCampaign);
        setEmailCampaigns((prev) => [finalizedCampaign, ...prev].slice(0, 30));
        await persistCampaignToCloud(finalizedCampaign);
      }

      if (options?.forceNew) {
        const deliveredLive = created.some((c) => c.adminDeliveryMode === 'smtp');
        showToast(
          recipientEmail
            ? deliveredLive
              ? `3 distinct Belvaraw branded emails delivered live to ${recipientEmail}.`
              : `3 distinct Belvaraw branded emails composed in Mail Archive. Add RESEND_API_KEY or GMAIL_APP_PASSWORD in Settings → Secrets for live Gmail delivery.`
            : `3 distinct Belvaraw branded emails composed. Add an admin email to receive automatic previews.`,
          deliveredLive ? 'success' : 'warning'
        );
      }

      return created;
    },
    [persistCampaignToCloud, sendCampaignPreviewRequest, showToast]
  );

  // Send automatic or manual reminder notification to Admin when daily branded emails are not yet authorized
  const sendPendingAuthorizationReminder = useCallback(
    async (options?: {
      manual?: boolean;
    }): Promise<{ ok: boolean; pendingCount: number; error?: string }> => {
      if (reminderInFlightRef.current) {
        return { ok: false, pendingCount: 0, error: 'Reminder dispatch already in progress.' };
      }

      const recipientEmail = alertSettingsRef.current.recipientEmail.trim();
      if (!recipientEmail) {
        return {
          ok: false,
          pendingCount: 0,
          error: 'Set an admin notification email first to receive reminders.',
        };
      }

      const pendingList = options?.manual
        ? emailCampaignsRef.current.filter((c) => c.status === 'pending_authorization')
        : getPendingCampaignsNeedingReminder(
            emailCampaignsRef.current,
            Date.now(),
            alertSettingsRef.current.reminderIntervalHours ?? 4
          );

      if (pendingList.length === 0) {
        return {
          ok: false,
          pendingCount: 0,
          error: options?.manual
            ? 'All daily branded emails have already been authorized and sent.'
            : 'No overdue pending campaigns need a reminder right now.',
        };
      }

      reminderInFlightRef.current = true;
      try {
        const res = await fetch('/api/campaigns/send-admin-reminder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientEmail,
            pendingCampaigns: pendingList.map((c) => ({
              id: c.id,
              editionNumber: c.editionNumber ?? 1,
              themeLabel: c.themeLabel,
              subject: c.subject,
              campaignDate: c.campaignDate,
              reminderCount: c.reminderCount ?? 0,
            })),
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          deliveryMode?: AdminEmailNotificationLog['deliveryMode'];
          subject?: string;
          textBody?: string;
          htmlBody?: string;
          sentAt?: string;
          error?: string;
        };

        if (!res.ok || !data.ok) {
          return {
            ok: false,
            pendingCount: pendingList.length,
            error: data.error || 'Unable to send admin reminder notification.',
          };
        }

        const sentAt = data.sentAt || new Date().toISOString();
        const deliveryMode: AdminEmailNotificationLog['deliveryMode'] =
          data.deliveryMode === 'smtp' || data.deliveryMode === 'smtp_error'
            ? data.deliveryMode
            : 'preview_queue';
        const subject =
          data.subject ||
          `[REMINDER] ${pendingList.length} Daily Branded Email${
            pendingList.length === 1 ? '' : 's'
          } Awaiting Admin Authorization`;
        const textBody =
          data.textBody ||
          `Reminder: ${pendingList.length} daily branded email(s) are still awaiting Admin authorization before broadcasting to registered users.`;

        const pendingIds = new Set(pendingList.map((c) => c.id));
        const updatedCampaigns = emailCampaignsRef.current.map((c) =>
          pendingIds.has(c.id)
            ? {
                ...c,
                reminderCount: (c.reminderCount ?? 0) + 1,
                lastReminderAt: sentAt,
              }
            : c
        );
        setEmailCampaigns(updatedCampaigns);

        if (isAdminCloudSynced) {
          for (const cmp of updatedCampaigns) {
            if (pendingIds.has(cmp.id)) {
              await persistCampaignToCloud(cmp);
            }
          }
        }

        const logEntry: AdminEmailNotificationLog = {
          id: `notify-rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          category: 'reminder',
          recipientEmail,
          subject,
          textPreview: textBody,
          actor: options?.manual ? user?.email || 'Store Admin' : 'Automated Reminder Engine',
          deliveryMode,
          sentAt,
        };
        setNotificationLogs((prev) => [logEntry, ...prev].slice(0, 80));

        await saveEmailRecord({
          id: `mail-rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          direction: 'sent',
          folder: 'sent_to_admin',
          category: 'daily_reminder',
          fromEmail: getActiveNoReplySenderEmail(),
          fromName: 'Belvaraw Raw Fashion Hub Reminder Bot',
          toEmail: recipientEmail,
          subject,
          textBody,
          htmlBody: data.htmlBody,
          deliveryMode,
          status:
            deliveryMode === 'smtp'
              ? 'delivered'
              : deliveryMode === 'smtp_error'
              ? 'failed'
              : 'queued',
          createdAt: sentAt,
        });

        await appendActivity(
          'campaign_reminder',
          `Admin Authorization Reminder Sent (${pendingList.length} pending)`,
          `Automatic reminder dispatched to ${recipientEmail} for ${pendingList.length} unauthorized daily branded email(s).`,
          options?.manual ? user?.email || 'Store Admin' : 'Automated Reminder Engine',
          'warning'
        );

        if (options?.manual) {
          showToast(
            deliveryMode === 'smtp'
              ? `Authorization reminder delivered live to ${recipientEmail} (${pendingList.length} pending).`
              : `Authorization reminder logged in Mail Archive (${pendingList.length} pending). Add mail secrets for live inbox delivery.`,
            deliveryMode === 'smtp' ? 'success' : 'warning'
          );
        }

        return { ok: true, pendingCount: pendingList.length };
      } catch {
        return {
          ok: false,
          pendingCount: pendingList.length,
          error: 'Could not reach reminder notification endpoint.',
        };
      } finally {
        reminderInFlightRef.current = false;
      }
    },
    [appendActivity, isAdminCloudSynced, persistCampaignToCloud, saveEmailRecord, showToast, user?.email]
  );

  // Automatically compose today's 3 distinct daily rebranded emails & send all 3 sequentially to Admin (verified admin session only, after initial cloud sync settles)
  useEffect(() => {
    if (!authReady || !isAdminCloudSynced) return;
    const ensureDailyRebrandEditions = () => {
      try {
        const today = getTodayDateKey();
        const todayEditionsCount = emailCampaignsRef.current.filter(
          (c) => c && c.campaignDate === today
        ).length;
        if (todayEditionsCount < 3) {
          void composeThreeDailyEmailsForAdmin().catch(() => {
            // Non-blocking background daily composer
          });
        }
      } catch {
        // Non-blocking
      }
    };

    let bootTimer: number | undefined;
    if (!autoDailyBootCheckedRef.current) {
      autoDailyBootCheckedRef.current = true;
      bootTimer = window.setTimeout(ensureDailyRebrandEditions, 2500);
    }

    const dailyRolloverInterval = window.setInterval(ensureDailyRebrandEditions, 5 * 60_000);
    return () => {
      if (bootTimer) window.clearTimeout(bootTimer);
      window.clearInterval(dailyRolloverInterval);
    };
  }, [authReady, isAdminCloudSynced, composeThreeDailyEmailsForAdmin]);

  // Automatic background reminder check for unauthorized daily branded emails (verified admin session only)
  useEffect(() => {
    if (!authReady || !isAdminCloudSynced || alertSettings.autoReminderEnabled === false) return;
    const initialTimer = window.setTimeout(() => {
      void sendPendingAuthorizationReminder({ manual: false }).catch(() => {
        // Non-blocking
      });
    }, 5500);
    const interval = window.setInterval(() => {
      void sendPendingAuthorizationReminder({ manual: false }).catch(() => {
        // Non-blocking
      });
    }, 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [
    authReady,
    isAdminCloudSynced,
    alertSettings.autoReminderEnabled,
    alertSettings.reminderIntervalHours,
    sendPendingAuthorizationReminder,
  ]);

  // If Admin sets or changes their notification email while today's campaigns await authorization,
  // automatically send pending previews sequentially to the updated Admin email
  useEffect(() => {
    if (!authReady || !isAdminCloudSynced) return;
    const newEmail = (alertSettings.recipientEmail || '').trim();
    if (!newEmail) return;
    const today = getTodayDateKey();
    const pendingToday = emailCampaignsRef.current.filter(
      (c) =>
        c &&
        c.campaignDate === today &&
        c.status === 'pending_authorization' &&
        (c.adminNotifiedEmail || '').toLowerCase() !== newEmail.toLowerCase()
    );
    if (pendingToday.length === 0) return;
    void (async () => {
      for (const cmp of pendingToday) {
        const res = await sendCampaignPreviewRequest(cmp, newEmail);
        if (!res.ok) continue;
        const updated: DailyEmailCampaign = {
          ...cmp,
          adminNotifiedEmail: newEmail,
          adminNotifiedAt: res.sentAt || new Date().toISOString(),
          adminDeliveryMode: res.deliveryMode,
        };
        setEmailCampaigns((prev) => prev.map((c) => (c.id === cmp.id ? updated : c)));
        await persistCampaignToCloud(updated);
      }
    })();
  }, [
    authReady,
    isAdminCloudSynced,
    alertSettings.recipientEmail,
    persistCampaignToCloud,
    sendCampaignPreviewRequest,
  ]);

  const updateCampaignDraft = useCallback(
    async (campaignId: string, patch: { subject?: string; preheader?: string }) => {
      const target = emailCampaignsRef.current.find((c) => c.id === campaignId);
      if (!target) return;
      const updated: DailyEmailCampaign = {
        ...target,
        subject: patch.subject !== undefined ? patch.subject.trim().slice(0, 240) : target.subject,
        preheader:
          patch.preheader !== undefined ? patch.preheader.trim().slice(0, 280) : target.preheader,
      };
      setEmailCampaigns((prev) => prev.map((c) => (c.id === campaignId ? updated : c)));
      await persistCampaignToCloud(updated);
      showToast('Daily email headline details updated.', 'success');
    },
    [persistCampaignToCloud, showToast]
  );

  const rotateCampaignProductSet = useCallback(
    async (campaignId: string, nextSetIndex: number) => {
      const target = emailCampaignsRef.current.find((c) => c.id === campaignId);
      if (!target) return;
      const baseUrl = resolveLiveWebsiteUrl({
        explicitWebsiteUrl: storeSettingsRef.current.contact.websiteUrl,
      });
      const rebuilt = composeDailyBrandedEmail({
        products: productsRef.current,
        storeSettings: storeSettingsRef.current,
        dateKey: target.campaignDate,
        themeKey: target.themeKey,
        editionNumber: target.editionNumber ?? 1,
        productSetIndex: nextSetIndex,
        storeBaseUrl: baseUrl,
      });
      const updated: DailyEmailCampaign = {
        ...target,
        productSetNumber: rebuilt.productSetNumber,
        totalProductSets: rebuilt.totalProductSets,
        subject: rebuilt.subject,
        preheader: rebuilt.preheader,
        featuredProductIds: rebuilt.featuredProductIds,
        links: rebuilt.links,
        linkCount: rebuilt.linkCount,
        htmlBody: rebuilt.htmlBody,
        textBody: rebuilt.textBody,
      };
      setEmailCampaigns((prev) => prev.map((c) => (c.id === campaignId ? updated : c)));
      await persistCampaignToCloud(updated);
      showToast(
        `Switched email to Product Set ${rebuilt.productSetNumber} of ${rebuilt.totalProductSets} (${rebuilt.featuredProductIds.length} products).`,
        'success'
      );
    },
    [persistCampaignToCloud, showToast]
  );

  const resendCampaignPreviewToAdmin = useCallback(
    async (campaignId: string): Promise<{ ok: boolean; error?: string }> => {
      const target = emailCampaignsRef.current.find((c) => c.id === campaignId);
      if (!target) return { ok: false, error: 'Campaign not found.' };
      const recipientEmail = alertSettingsRef.current.recipientEmail.trim();
      if (!recipientEmail) {
        return {
          ok: false,
          error: 'Set an admin notification email under Notifications & Email first.',
        };
      }
      const res = await sendCampaignPreviewRequest(target, recipientEmail);
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      const updated: DailyEmailCampaign = {
        ...target,
        adminNotifiedEmail: recipientEmail,
        adminNotifiedAt: res.sentAt || new Date().toISOString(),
        adminDeliveryMode: res.deliveryMode,
      };
      setEmailCampaigns((prev) => prev.map((c) => (c.id === campaignId ? updated : c)));
      await persistCampaignToCloud(updated);
      showToast(
        res.deliveryMode === 'smtp'
          ? `Live preview email delivered to ${recipientEmail}.`
          : `Preview saved in Mail Archive for ${recipientEmail}. Add RESEND_API_KEY or GMAIL_APP_PASSWORD in Settings → Secrets for live inbox delivery.`,
        res.deliveryMode === 'smtp' ? 'success' : 'warning'
      );
      return { ok: true };
    },
    [persistCampaignToCloud, sendCampaignPreviewRequest, showToast]
  );

  const authorizeAndSendCampaign = useCallback(
    async (
      campaignId: string
    ): Promise<{
      ok: boolean;
      recipientCount?: number;
      currencyBreakdown?: Partial<Record<StoreCurrency, number>>;
      deliveryMode?: string;
      error?: string;
    }> => {
      const target = emailCampaignsRef.current.find((c) => c.id === campaignId);
      if (!target) return { ok: false, error: 'Campaign not found.' };

      const baseUrl = resolveLiveWebsiteUrl({
        explicitWebsiteUrl: storeSettingsRef.current.contact.websiteUrl,
      });

      const localized = composeLocalizedCampaignBatches({
        campaign: target,
        products: productsRef.current,
        storeSettings: storeSettingsRef.current,
        storeBaseUrl: baseUrl,
        users: registeredUsersRef.current,
        orders: ordersRef.current,
      });

      if (localized.totalRecipients === 0 || localized.batches.length === 0) {
        return {
          ok: false,
          error: 'There are no active registered user emails to broadcast to right now.',
        };
      }

      const recipients = localized.batches.flatMap((b) => b.recipientEmails);

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (auth.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            headers.Authorization = `Bearer ${token}`;
          } catch {
            // Continue for preview mode
          }
        }
        const res = await fetch('/api/campaigns/authorize-send', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            campaignId: target.id,
            subject: target.subject,
            htmlBody: target.htmlBody,
            textBody: target.textBody,
            recipients,
            localizedBatches: localized.batches.map((b) => ({
              currency: b.currency,
              recipientEmails: b.recipientEmails,
              subject: b.subject,
              htmlBody: b.htmlBody,
              textBody: b.textBody,
            })),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          recipientCount?: number;
          recipients?: string[];
          currencyBreakdown?: Partial<Record<StoreCurrency, number>>;
          deliveryMode?: string;
          sentAt?: string;
          error?: string;
        };

        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Could not send authorized campaign to users.',
          };
        }

        const authorizedBy = user?.email || alertSettingsRef.current.recipientEmail || 'Store Admin';
        const authorizedAt = data.sentAt || new Date().toISOString();
        const sentCount = data.recipientCount ?? recipients.length;
        const finalBreakdown = data.currencyBreakdown ?? localized.breakdown;
        const breakdownSummary = (['NGN', 'USD', 'GBP'] as StoreCurrency[])
          .filter((code) => (finalBreakdown[code] ?? 0) > 0)
          .map((code) => `${code}: ${finalBreakdown[code]}`)
          .join(' · ');

        const deliveryMode =
          data.deliveryMode === 'smtp' || data.deliveryMode === 'smtp_error'
            ? data.deliveryMode
            : 'preview_queue';

        const updated: DailyEmailCampaign = {
          ...target,
          status: 'authorized_sent',
          authorizedBy,
          authorizedAt,
          recipientCount: sentCount,
          recipientEmails: data.recipients ?? recipients,
          currencyBreakdown: finalBreakdown,
        };
        setEmailCampaigns((prev) => prev.map((c) => (c.id === campaignId ? updated : c)));
        await persistCampaignToCloud(updated);

        await saveEmailRecord({
          id: `mail-bcast-${target.id}-${Date.now().toString(36)}`,
          direction: 'sent',
          folder: 'sent_to_users',
          category: 'daily_broadcast',
          fromEmail: getActiveNoReplySenderEmail(),
          fromName: 'Belvaraw Raw Fashion Hub',
          toEmail: `${sentCount} user(s) [${breakdownSummary || storeSettingsRef.current.currency}]: ${(data.recipients ?? recipients).slice(0, 3).join(', ')}${sentCount > 3 ? '…' : ''}`,
          recipientCount: sentCount,
          subject: target.subject,
          textBody: `${localized.batches
            .map(
              (b) =>
                `[${b.currency} EDITION — ${b.recipientCount} recipient(s): ${b.recipientEmails.join(', ')}]\n${b.textBody}`
            )
            .join('\n\n============================================================\n\n')}`.slice(
            0,
            39000
          ),
          htmlBody: localized.batches[0]?.htmlBody ?? target.htmlBody,
          deliveryMode,
          status:
            deliveryMode === 'smtp'
              ? 'delivered'
              : deliveryMode === 'smtp_error'
              ? 'failed'
              : 'queued',
          campaignId: target.id,
          editionNumber: target.editionNumber ?? 1,
          createdAt: authorizedAt,
        });

        await appendActivity(
          'campaign_authorized',
          `Localized Branded Email Sent (${sentCount} users)`,
          `Admin authorized "${target.subject}" (Edition ${target.editionNumber ?? 1}/3 · ${target.themeLabel}) and dispatched localized currency editions (${breakdownSummary}) to ${sentCount} registered user(s).`,
          authorizedBy,
          'success'
        );

        showToast(
          deliveryMode === 'smtp'
            ? `Authorized! Localized emails (${breakdownSummary}) delivered live to ${sentCount} user(s).`
            : `Authorized & queued localized emails (${breakdownSummary}) for ${sentCount} user(s).`,
          deliveryMode === 'smtp' ? 'success' : 'warning'
        );
        return {
          ok: true,
          recipientCount: sentCount,
          currencyBreakdown: finalBreakdown,
          deliveryMode,
        };
      } catch {
        return { ok: false, error: 'Unable to reach campaign broadcast service.' };
      }
    },
    [
      appendActivity,
      getActiveNoReplySenderEmail,
      persistCampaignToCloud,
      saveEmailRecord,
      showToast,
      user?.email,
    ]
  );

  const submitContactInquiry = useCallback(
    async (input: {
      name: string;
      email: string;
      topic: string;
      message: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const adminEmail =
        alertSettingsRef.current.recipientEmail.trim() ||
        storeSettingsRef.current.contact.email.trim() ||
        'rawmarket360@gmail.com';
      try {
        const res = await fetch('/api/contact/inquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            senderName: input.name,
            senderEmail: input.email,
            topic: input.topic,
            message: input.message,
            adminRecipientEmail: adminEmail,
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          subject?: string;
          textBody?: string;
          htmlBody?: string;
          receivedAt?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || 'Could not submit inquiry.' };
        }

        const receivedAt = data.receivedAt || new Date().toISOString();
        const subject = data.subject || `[Store Inquiry — ${input.topic}] From ${input.name}`;
        await saveEmailRecord({
          id: `mail-in-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          direction: 'received',
          folder: 'received_admin',
          category: 'inbound_inquiry',
          fromEmail: input.email,
          fromName: input.name,
          toEmail: adminEmail,
          subject,
          textBody: data.textBody || input.message,
          htmlBody: data.htmlBody,
          deliveryMode: 'inbound',
          status: 'unread',
          createdAt: receivedAt,
        });

        showToast('Your message has been delivered to our studio inbox.', 'success');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to connect to client care inbox.' };
      }
    },
    [saveEmailRecord, showToast]
  );

  const sendAdminReplyEmail = useCallback(
    async (input: {
      toEmail: string;
      subject: string;
      textBody: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const toEmail = input.toEmail.trim().toLowerCase();
      const subject = input.subject.trim();
      const textBody = input.textBody.trim();
      if (!toEmail || !subject || !textBody) {
        return { ok: false, error: 'Recipient, subject, and reply message are required.' };
      }

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (auth.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            headers.Authorization = `Bearer ${token}`;
          } catch {
            // Continue for preview mode
          }
        }
        const res = await fetch('/api/mail/send-direct', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            toEmail,
            subject,
            textBody,
            senderName: 'Belvaraw Raw Fashion Hub Studio Concierge',
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          deliveryMode?: AdminEmailNotificationLog['deliveryMode'];
          htmlBody?: string;
          sentAt?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || 'Could not send email to recipient.' };
        }
        const sentAt = data.sentAt || new Date().toISOString();
        const deliveryMode = data.deliveryMode || 'preview_queue';

        await saveEmailRecord({
          id: `mail-reply-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          direction: 'sent',
          folder: 'sent_to_users',
          category: 'admin_reply',
          fromEmail: getActiveNoReplySenderEmail(),
          fromName: 'Belvaraw Raw Fashion Hub Studio Concierge',
          toEmail,
          recipientCount: 1,
          subject,
          textBody,
          htmlBody: data.htmlBody,
          deliveryMode,
          status:
            deliveryMode === 'smtp'
              ? 'delivered'
              : deliveryMode === 'smtp_error'
              ? 'failed'
              : 'queued',
          createdAt: sentAt,
        });

        showToast(
          deliveryMode === 'smtp'
            ? `Email delivered directly to ${toEmail}.`
            : `Email queued for delivery to ${toEmail}.`,
          deliveryMode === 'smtp' ? 'success' : 'warning'
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not send email to recipient.' };
      }
    },
    [getActiveNoReplySenderEmail, saveEmailRecord, showToast]
  );

  const updateRegisteredUserCurrency = useCallback(
    async (userId: string, preferredCurrency: StoreCurrency | null) => {
      const target = registeredUsersRef.current.find((u) => u.id === userId);
      if (!target) return;

      const updated: RegisteredUser = {
        ...target,
        lastActiveAt: new Date().toISOString(),
      };
      if (preferredCurrency) {
        updated.preferredCurrency = preferredCurrency;
      } else {
        delete updated.preferredCurrency;
      }

      setRegisteredUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));

      if (isAdminCloudSynced) {
        try {
          await setDoc(
            doc(db, 'users', userId),
            stripUndefinedDeep({
              ...stripServerMetaFields(updated),
              preferredCurrency: preferredCurrency ?? deleteField(),
              serverUpdatedAt: serverTimestamp(),
            }),
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`, false);
        }
      }

      showToast(
        preferredCurrency
          ? `Email currency for ${target.name} set to ${preferredCurrency}.`
          : `Email currency for ${target.name} reset to Auto (location / delivery).`,
        'success'
      );
    },
    [isAdminCloudSynced, showToast]
  );

  const deleteRegisteredUser = useCallback(
    async (userId: string) => {
      const target = registeredUsersRef.current.find((u) => u.id === userId);
      if (!target) return;

      setRegisteredUsers((prev) => prev.filter((u) => u.id !== userId));

      if (isAdminCloudSynced) {
        try {
          await deleteDoc(doc(db, 'users', userId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${userId}`, false);
        }
      }

      await appendActivity(
        'user_deleted',
        `User Account Deleted: ${target.name}`,
        `Admin removed registered account for ${target.name} (${target.email}) from customer directory and email list.`,
        user?.email || 'Store Admin',
        'warning'
      );
      showToast(`Deleted user account for ${target.name}.`, 'default');
    },
    [appendActivity, isAdminCloudSynced, showToast, user?.email]
  );

  const logQuickViewActivity = useCallback(
    (product: Product) => {
      const stock = calculateProductTotalStock(product.sizeStock);
      appendActivity(
        'quick_view_opened',
        `Quick View: ${product.name}`,
        `Shopper inspected options for ${product.sku} (${stock === 0 ? 'Sold Out' : `${stock} units available`}).`,
        'Storefront Visitor',
        'info',
        product.id
      );
    },
    [appendActivity]
  );

  const updateAuthMethodEnabled = useCallback(
    async (
      method: AuthMethodKey,
      enabled: boolean
    ): Promise<{ ok: boolean; error?: string }> => {
      const currentMethods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      const toggled = toggleAuthMethodConfig(currentMethods, method, enabled);
      if (!toggled.ok) {
        showToast(
          toggled.error || 'At least one sign-in/sign-up method must remain enabled.',
          'warning'
        );
        return { ok: false, error: toggled.error };
      }

      await updateStoreSettings({ authMethods: toggled.next });
      const labelMap: Record<AuthMethodKey, string> = {
        email_password: 'Email & Password',
        email_code: 'Email Verification Code',
        google: 'Google Sign-In',
      };
      const methodLabel = labelMap[method];
      await appendActivity(
        'auth_methods_updated',
        `${methodLabel} ${enabled ? 'Enabled' : 'Disabled'}`,
        `${methodLabel} was ${enabled ? 'enabled' : 'disabled'} for both Sign In and Sign Up.`,
        user?.email || 'Store Admin',
        'info'
      );
      showToast(
        `${methodLabel} ${enabled ? 'enabled' : 'disabled'} on both Sign In & Sign Up.`,
        'success'
      );
      return { ok: true };
    },
    [appendActivity, showToast, updateStoreSettings, user?.email]
  );

  const signInAdmin = useCallback(
    async (options?: { enforceCustomerToggle?: boolean }): Promise<{ ok: boolean; error?: string }> => {
      const methods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      if (options?.enforceCustomerToggle && !methods.googleEnabled) {
        const message = 'Google sign-in and sign-up is currently disabled by the store administrator.';
        showToast(message, 'warning');
        return { ok: false, error: message };
      }
      try {
        const signedIn = await signInWithGoogle();
        setCodeAuthUser(null);
        codeSessionTokenRef.current = null;
        if (isVerifiedAdminUser(signedIn)) {
          showToast(`Signed in as Admin (${signedIn.email}). Cloud sync active.`, 'success');
        } else {
          showToast(`Welcome back, ${signedIn.displayName || signedIn.email}.`, 'success');
        }
        return { ok: true };
      } catch (error) {
        console.error('Google sign-in error:', error);
        const message = formatFirebaseAuthError(error);
        showToast(message, 'warning');
        return { ok: false, error: message };
      }
    },
    [showToast]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const methods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      if (!methods.emailPasswordEnabled) {
        return {
          ok: false,
          error: 'Email & Password sign-in and sign-up is currently disabled by the store administrator.',
        };
      }
      try {
        const signedIn = await signInWithEmailPassword(email, password);
        setCodeAuthUser(null);
        codeSessionTokenRef.current = null;
        if (isVerifiedAdminUser(signedIn)) {
          showToast(`Signed in as Admin (${signedIn.email}). Cloud sync active.`, 'success');
        } else if (signedIn.email?.toLowerCase() === 'rawmarket360@gmail.com' && !signedIn.emailVerified) {
          showToast(
            'Signed in. Verify your email address to unlock Admin cloud write access.',
            'warning'
          );
        } else {
          showToast(`Welcome back, ${signedIn.displayName || signedIn.email}.`, 'success');
        }
        return { ok: true };
      } catch (error) {
        console.error('Email sign-in error:', error);
        return { ok: false, error: formatFirebaseAuthError(error) };
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string
    ): Promise<{ ok: boolean; verificationSent?: boolean; error?: string }> => {
      const methods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      if (!methods.emailPasswordEnabled) {
        return {
          ok: false,
          error: 'Email & Password sign-in and sign-up is currently disabled by the store administrator.',
        };
      }
      try {
        const { user: created, verificationSent } = await signUpWithEmailPassword(
          email,
          password,
          displayName
        );
        setCodeAuthUser(null);
        codeSessionTokenRef.current = null;
        setUser({ ...created } as User);
        const nowIso = new Date().toISOString();
        const userRecord: RegisteredUser = {
          id: created.uid,
          uid: created.uid,
          name: displayName.trim() || created.displayName || created.email?.split('@')[0] || 'Member',
          email: created.email || email.trim(),
          country:
            detectedLocation.regionLabel && detectedLocation.regionLabel !== 'Store Default'
              ? detectedLocation.regionLabel
              : undefined,
          preferredCurrency: currencyPreference !== 'auto' ? displayCurrency : undefined,
          subscribedToEmails: true,
          source: 'signup',
          createdAt: nowIso,
          lastActiveAt: nowIso,
        };
        setRegisteredUsers((prev) => {
          const exists = prev.some(
            (u) => u.id === userRecord.id || u.email.toLowerCase() === userRecord.email.toLowerCase()
          );
          return exists ? prev : [userRecord, ...prev];
        });
        if (created.emailVerified) {
          try {
            await setDoc(
              doc(db, 'users', userRecord.id),
              stripUndefinedDeep({
                ...userRecord,
                serverCreatedAt: serverTimestamp(),
                serverUpdatedAt: serverTimestamp(),
              })
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${userRecord.id}`, false);
          }
        }
        void dispatchAdminNotificationEmail({
          category: 'activity',
          title: `New Customer Sign-Up: ${userRecord.name}`,
          summary: `${userRecord.name} registered an account with ${userRecord.email}.`,
          actor: userRecord.email,
        });
        showToast(
          verificationSent
            ? `Account created for ${created.email}. Check your inbox to verify your email.`
            : `Account created for ${created.email}.`,
          'success'
        );
        return { ok: true, verificationSent };
      } catch (error) {
        console.error('Email sign-up error:', error);
        return { ok: false, error: formatFirebaseAuthError(error) };
      }
    },
    [currencyPreference, detectedLocation.regionLabel, dispatchAdminNotificationEmail, displayCurrency, showToast]
  );

  const requestAuthCode = useCallback(
    async (input: {
      email: string;
      mode: 'signin' | 'signup';
      displayName?: string;
    }): Promise<{
      ok: boolean;
      deliveryMode?: string;
      previewCode?: string;
      message?: string;
      error?: string;
    }> => {
      const methods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      if (!methods.emailCodeEnabled) {
        return {
          ok: false,
          error: 'Verification code sign-in and sign-up is currently disabled by the store administrator.',
        };
      }
      try {
        const res = await fetch('/api/auth/code/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: input.email.trim().toLowerCase(),
            mode: input.mode,
            displayName: input.displayName?.trim() || '',
            storeContact: storeSettingsRef.current.contact,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          deliveryMode?: string;
          previewCode?: string;
          message?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Could not send verification code right now.',
          };
        }
        return {
          ok: true,
          deliveryMode: data.deliveryMode,
          previewCode: data.previewCode,
          message: data.message,
        };
      } catch {
        return { ok: false, error: 'Unable to reach verification code service right now.' };
      }
    },
    []
  );

  const verifyAuthCode = useCallback(
    async (input: {
      email: string;
      code: string;
      mode: 'signin' | 'signup';
      displayName?: string;
    }): Promise<{ ok: boolean; isNewAccount?: boolean; error?: string }> => {
      const methods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      if (!methods.emailCodeEnabled) {
        return {
          ok: false,
          error: 'Verification code sign-in and sign-up is currently disabled by the store administrator.',
        };
      }
      try {
        const res = await fetch('/api/auth/code/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: input.email.trim().toLowerCase(),
            code: input.code.replace(/\s+/g, ''),
            mode: input.mode,
            displayName: input.displayName?.trim() || '',
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          isNewAccount?: boolean;
          sessionToken?: string;
          user?: CodeSessionUser;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.user || !data.sessionToken) {
          return {
            ok: false,
            error: data.error || 'Could not verify code. Please try again.',
          };
        }

        // Hold server-verified Bearer token strictly in memory (never localStorage/sessionStorage)
        codeSessionTokenRef.current = data.sessionToken;
        setCodeAuthUser(data.user);

        const nowIso = new Date().toISOString();
        const userRecord: RegisteredUser = {
          id: data.user.uid,
          uid: data.user.uid,
          name: data.user.displayName || data.user.email.split('@')[0] || 'Belvaraw Member',
          email: data.user.email,
          country:
            detectedLocation.regionLabel && detectedLocation.regionLabel !== 'Store Default'
              ? detectedLocation.regionLabel
              : undefined,
          preferredCurrency: currencyPreference !== 'auto' ? displayCurrency : undefined,
          subscribedToEmails: true,
          source: 'signup',
          createdAt: nowIso,
          lastActiveAt: nowIso,
        };
        setRegisteredUsers((prev) => {
          const existingIdx = prev.findIndex(
            (u) => u.id === userRecord.id || u.email.toLowerCase() === userRecord.email.toLowerCase()
          );
          if (existingIdx >= 0) {
            return prev.map((u, i) =>
              i === existingIdx
                ? { ...u, name: userRecord.name || u.name, lastActiveAt: nowIso }
                : u
            );
          }
          return [userRecord, ...prev];
        });

        if (data.isNewAccount) {
          void dispatchAdminNotificationEmail({
            category: 'activity',
            title: `New Customer Sign-Up (Code): ${userRecord.name}`,
            summary: `${userRecord.name} verified their email and registered via 6-digit code (${userRecord.email}).`,
            actor: userRecord.email,
          });
        }

        showToast(
          input.mode === 'signup'
            ? `Account created and verified for ${data.user.email}.`
            : `Welcome back, ${data.user.displayName || data.user.email}.`,
          'success'
        );
        return { ok: true, isNewAccount: Boolean(data.isNewAccount) };
      } catch {
        return { ok: false, error: 'Unable to verify code right now.' };
      }
    },
    [currencyPreference, detectedLocation.regionLabel, dispatchAdminNotificationEmail, displayCurrency, showToast]
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const methods = normalizeAuthMethodsConfig(storeSettingsRef.current.authMethods);
      if (!methods.emailPasswordEnabled) {
        return {
          ok: false,
          error: 'Email & Password authentication is currently disabled by the store administrator.',
        };
      }
      try {
        await resetPasswordByEmail(email);
        showToast(`Password reset link sent to ${email.trim()}.`, 'success');
        return { ok: true };
      } catch (error) {
        console.error('Password reset error:', error);
        return { ok: false, error: formatFirebaseAuthError(error) };
      }
    },
    [showToast]
  );

  const resendVerification = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      await resendCurrentUserVerification();
      showToast('Verification email sent. Check your inbox and spam folder.', 'success');
      return { ok: true };
    } catch (error) {
      console.error('Verification email error:', error);
      return { ok: false, error: formatFirebaseAuthError(error) };
    }
  }, [showToast]);

  const refreshAuthSession = useCallback(async (): Promise<{ ok: boolean; verified: boolean }> => {
    try {
      const refreshed = await reloadCurrentUser();
      if (refreshed) {
        setUser({ ...refreshed } as User);
        if (refreshed.emailVerified) {
          showToast('Email verification confirmed.', 'success');
        }
        return { ok: true, verified: Boolean(refreshed.emailVerified) };
      }
      if (codeAuthUser) {
        return { ok: true, verified: true };
      }
      return { ok: false, verified: false };
    } catch {
      return { ok: false, verified: false };
    }
  }, [codeAuthUser, showToast]);

  const signOutAdmin = useCallback(async () => {
    const token = codeSessionTokenRef.current;
    codeSessionTokenRef.current = null;
    setCodeAuthUser(null);
    if (token) {
      fetch('/api/auth/code/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Non-fatal logout cleanup
      });
    }
    try {
      await signOutUser();
    } catch {
      // Ignore if only signed in via code session
    }
    showToast('Signed out of your account.', 'default');
  }, [showToast]);

  const effectiveUser: User | CodeSessionUser | null = user ?? codeAuthUser;

  const analytics = useMemo(
    () => computeInventoryAnalytics(products, orders, alertSettings.globalThreshold),
    [products, orders, alertSettings.globalThreshold]
  );

  const customerOrders = useMemo(
    () =>
      filterCustomerOrders(orders, {
        userEmail: effectiveUser?.email,
        savedEmail: savedShippingInfo?.customerEmail,
        userId: effectiveUser?.uid,
        recentOrderIds,
      }),
    [effectiveUser?.email, effectiveUser?.uid, orders, recentOrderIds, savedShippingInfo?.customerEmail]
  );

  const toggleProductLike = useCallback(
    async (productId: string) => {
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return;

      const currentlyLiked = likedProductIdsRef.current.includes(productId);
      const nextLikedIds = currentlyLiked
        ? likedProductIdsRef.current.filter((id) => id !== productId)
        : [productId, ...likedProductIdsRef.current].slice(0, 200);

      setLikedProductIds(nextLikedIds);
      try {
        window.localStorage.setItem(LIKED_PRODUCTS_STORAGE_KEY, JSON.stringify(nextLikedIds));
      } catch {
        // Ignore storage errors
      }

      const currentCount = typeof target.likesCount === 'number' ? target.likesCount : 0;
      const nextCount = Math.max(0, currentCount + (currentlyLiked ? -1 : 1));
      const updatedAt = new Date().toISOString();
      const updatedProduct: Product = { ...target, likesCount: nextCount, updatedAt };

      setProducts((prev) => prev.map((p) => (p.id === productId ? updatedProduct : p)));

      if (isAdminCloudSynced) {
        await syncProductToCloud(updatedProduct);
      } else if (user && user.emailVerified) {
        try {
          await updateDoc(doc(db, 'products', productId), {
            likesCount: nextCount,
            updatedAt,
            serverUpdatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`, false);
        }
      }
    },
    [isAdminCloudSynced, syncProductToCloud, user]
  );

  const adminAdjustProductLikes = useCallback(
    async (productId: string, nextLikesCount: number) => {
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return;

      const clamped = Math.max(0, Math.min(10_000_000, Math.round(nextLikesCount)));
      const updatedProduct: Product = {
        ...target,
        likesCount: clamped,
        updatedAt: new Date().toISOString(),
      };

      setProducts((prev) => prev.map((p) => (p.id === productId ? updatedProduct : p)));
      await syncProductToCloud(updatedProduct);

      await appendActivity(
        'product_likes_updated',
        `Product Likes Updated: ${target.name}`,
        `Updated like count for ${target.name} (${target.sku}) to ${clamped.toLocaleString()}.`,
        user?.email || 'Store Admin',
        'success',
        productId
      );

      showToast(`${target.name} now has ${clamped.toLocaleString()} likes.`, 'success');
    },
    [appendActivity, showToast, syncProductToCloud, user?.email]
  );

  const adminBoostAllProductLikes = useCallback(
    async (incrementBy: number) => {
      const delta = Math.max(1, Math.min(5000, Math.round(incrementBy)));
      const currentList = productsRef.current;
      if (currentList.length === 0) return;

      const now = new Date().toISOString();
      const updatedList = currentList.map((p) => ({
        ...p,
        likesCount: Math.min(10_000_000, (typeof p.likesCount === 'number' ? p.likesCount : 0) + delta),
        updatedAt: now,
      }));

      setProducts(updatedList);
      for (const prod of updatedList) {
        await syncProductToCloud(prod);
      }

      await appendActivity(
        'product_likes_updated',
        `Bulk Likes Added (+${delta} per product)`,
        `Added +${delta} likes across ${updatedList.length} catalog products.`,
        user?.email || 'Store Admin',
        'success'
      );

      showToast(`Added +${delta} likes to all ${updatedList.length} products.`, 'success');
    },
    [appendActivity, showToast, syncProductToCloud, user?.email]
  );

  const addReview = useCallback(
    async (input: {
      scope: ReviewScope;
      productId?: string;
      authorName: string;
      location: string;
      rating: number;
      title?: string;
      comment: string;
      createdAt?: string;
    }): Promise<{ ok: boolean; review?: StoreReview; error?: string }> => {
      const check = validateReviewInput(input);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const parsedDate = input.createdAt ? new Date(input.createdAt) : new Date();
      const isoDate = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      const newReview: StoreReview = {
        id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        scope: input.scope,
        ...(input.scope === 'product' && input.productId ? { productId: input.productId } : {}),
        authorName: input.authorName.trim(),
        location: input.location.trim(),
        rating: Math.max(1, Math.min(5, Math.round(input.rating))),
        ...(input.title && input.title.trim() ? { title: input.title.trim() } : {}),
        comment: input.comment.trim(),
        createdAt: isoDate,
      };

      setReviews((prev) =>
        [newReview, ...prev].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      );

      if (isAdminCloudSynced || Boolean(user && user.emailVerified)) {
        try {
          await setDoc(
            doc(db, 'reviews', newReview.id),
            stripUndefinedDeep({
              ...newReview,
              serverCreatedAt: serverTimestamp(),
            })
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `reviews/${newReview.id}`, false);
        }
      }

      showToast('Thank you! Your review has been published.', 'success');
      return { ok: true, review: newReview };
    },
    [isAdminCloudSynced, showToast, user]
  );

  const adminGenerateReviews = useCallback(
    async (options: {
      scope: ReviewScope;
      productId?: string;
      count: number;
      minRating?: number;
      maxRating?: number;
    }): Promise<{ ok: boolean; count: number; error?: string }> => {
      const targetProduct =
        options.scope === 'product'
          ? productsRef.current.find((p) => p.id === options.productId) ?? null
          : null;

      if (options.scope === 'product' && !targetProduct) {
        return { ok: false, count: 0, error: 'Please select a product first.' };
      }

      const generated = generateRealisticReviews({
        scope: options.scope,
        product: targetProduct,
        count: options.count,
        minRating: options.minRating ?? 4,
        maxRating: options.maxRating ?? 5,
      });

      setReviews((prev) =>
        [...generated, ...prev].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      );

      if (isAdminCloudSynced) {
        for (const rev of generated) {
          try {
            await setDoc(
              doc(db, 'reviews', rev.id),
              stripUndefinedDeep({
                ...rev,
                serverCreatedAt: serverTimestamp(),
              })
            );
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `reviews/${rev.id}`, false);
          }
        }
      }

      await appendActivity(
        'review_added',
        `Published ${generated.length} ${options.scope === 'product' ? 'Product' : 'Store'} Review${generated.length === 1 ? '' : 's'}`,
        targetProduct
          ? `Added ${generated.length} customer review${generated.length === 1 ? '' : 's'} to ${targetProduct.name}.`
          : `Added ${generated.length} storefront customer review${generated.length === 1 ? '' : 's'}.`,
        user?.email || 'Store Admin',
        'success',
        targetProduct?.id
      );

      showToast(
        `Published ${generated.length} review${generated.length === 1 ? '' : 's'} to ${targetProduct ? targetProduct.name : 'Store Reviews'}.`,
        'success'
      );
      return { ok: true, count: generated.length };
    },
    [appendActivity, isAdminCloudSynced, showToast, user?.email]
  );

  const deleteReview = useCallback(
    async (reviewId: string) => {
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      if (isAdminCloudSynced) {
        try {
          await deleteDoc(doc(db, 'reviews', reviewId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`, false);
        }
      }
      showToast('Review deleted.', 'default');
    },
    [isAdminCloudSynced, showToast]
  );

  const value: StoreContextValue = {
    products,
    orders,
    reviews,
    likedProductIds,
    registeredUsers,
    emailCampaigns,
    emailRecords,
    activities,
    alertLogs,
    notificationLogs,
    alertSettings,
    storeSettings,
    displayCurrency,
    detectedLocation,
    currencyPreference,
    setCurrencyPreference,
    cart,
    lastCartPulseAt,
    savedShippingInfo,
    savedAddresses,
    saveShippingInfo,
    saveAddressToBook,
    deleteSavedAddress,
    setDefaultSavedAddress,
    clearSavedShippingInfo,
    customerOrders,
    purchaseConfirmationPopupOrder,
    dismissPurchaseConfirmationPopup,
    isRealtimeLoading,
    realtimeLoadingLabel,
    catalogSynced,
    analytics,
    smtpStatus,
    paymentServerSecrets,
    paymentSecretMeta,
    user: effectiveUser,
    isAdminCloudSynced,
    authReady,
    firestoreConnected,
    activeToast,
    dismissToast,
    formatStorePrice,
    addToCart,
    addMultipleToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    placeOrder,
    adjustSizeStock,
    restockProduct,
    updateProductThreshold,
    updateProductPrice,
    applyProductDiscount,
    createProduct,
    importProductsBatch,
    deleteAllProducts,
    restoreStarterCatalog,
    updateOrderStatus,
    approveOrder,
    declineOrder,
    deleteOrder,
    updateAlertSettings,
    deleteAdminNotificationEmail,
    updateStoreSettings,
    updateAuthMethodEnabled,
    addStoreCategory,
    toggleStoreCategoryVisibility,
    removeStoreCategory,
    updatePaymentProvider,
    setPrimaryPaymentProvider,
    disconnectPaymentProvider,
    verifyPaymentProvider,
    refreshMailStatus,
    configureResendService,
    disconnectResendService,
    testLiveMailDelivery,
    sendTestLowStockAlert,
    sendTestAdminNotification,
    updateRegisteredUserCurrency,
    deleteRegisteredUser,
    composeDailyEmailCampaign,
    composeThreeDailyEmailsForAdmin,
    sendPendingAuthorizationReminder,
    markEmailRecordRead,
    deleteEmailRecord,
    submitContactInquiry,
    sendAdminReplyEmail,
    updateCampaignDraft,
    rotateCampaignProductSet,
    resendCampaignPreviewToAdmin,
    authorizeAndSendCampaign,
    logQuickViewActivity,
    signInAdmin,
    signInWithEmail,
    signUpWithEmail,
    requestAuthCode,
    verifyAuthCode,
    sendPasswordReset,
    resendVerification,
    refreshAuthSession,
    signOutAdmin,
    toggleProductLike,
    adminAdjustProductLikes,
    adminBoostAllProductLikes,
    addReview,
    adminGenerateReviews,
    deleteReview,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
