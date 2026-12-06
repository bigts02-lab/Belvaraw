import type { RegisteredUser, StoreCurrency, StoreOrder } from '../types';

export interface DetectedLocationCurrency {
  countryCode: string | null;
  regionLabel: string;
  currency: StoreCurrency;
  source: 'query' | 'server_geo' | 'timezone' | 'locale' | 'store_default';
}

export type EmailCurrencySource =
  | 'shopping_preference'
  | 'delivery_info'
  | 'account_location'
  | 'store_default';

export interface ResolvedUserEmailCurrency {
  currency: StoreCurrency;
  source: EmailCurrencySource;
  sourceLabel: string;
  reason: string;
}

export interface CurrencyRecipientEntry {
  user: RegisteredUser;
  resolved: ResolvedUserEmailCurrency;
}

export interface CurrencyRecipientGroup {
  currency: StoreCurrency;
  recipients: CurrencyRecipientEntry[];
  emails: string[];
}

export interface GroupedCurrencyRecipients {
  groups: CurrencyRecipientGroup[];
  breakdown: Record<StoreCurrency, number>;
  byUserId: Map<string, ResolvedUserEmailCurrency>;
  totalSubscribed: number;
}

const GBP_COUNTRIES = new Set(['GB', 'UK', 'GG', 'JE', 'IM']);
const GBP_TIMEZONES = new Set([
  'Europe/London',
  'Europe/Belfast',
  'Europe/Guernsey',
  'Europe/Jersey',
  'Europe/Isle_of_Man',
]);

const COUNTRY_LABELS: Record<string, string> = {
  NG: 'Nigeria',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  US: 'United States',
  CA: 'Canada',
  AU: 'Australia',
  AE: 'United Arab Emirates',
  ZA: 'South Africa',
  GH: 'Ghana',
  DE: 'Germany',
  FR: 'France',
  NL: 'Netherlands',
  ES: 'Spain',
  IT: 'Italy',
};

const NGN_COUNTRY_NAMES = new Set([
  'nigeria',
  'federal republic of nigeria',
  'ng',
  'nga',
]);

const GBP_COUNTRY_NAMES = new Set([
  'united kingdom',
  'uk',
  'u.k.',
  'gb',
  'gbr',
  'great britain',
  'britain',
  'england',
  'scotland',
  'wales',
  'northern ireland',
  'guernsey',
  'jersey',
  'isle of man',
]);

const NGN_CITIES = new Set([
  'lagos',
  'lekki',
  'ikeja',
  'victoria island',
  'ikoyi',
  'abuja',
  'port harcourt',
  'ibadan',
  'kano',
  'enugu',
  'benin city',
  'owerri',
  'warri',
  'calabar',
  'uyo',
  'kaduna',
  'asaba',
  'abeokuta',
]);

const GBP_CITIES = new Set([
  'london',
  'manchester',
  'birmingham',
  'edinburgh',
  'glasgow',
  'liverpool',
  'leeds',
  'bristol',
  'sheffield',
  'newcastle',
  'belfast',
  'cardiff',
  'oxford',
  'cambridge',
  'brighton',
  'nottingham',
  'leicester',
  'coventry',
]);

const USD_CITIES = new Set([
  'new york',
  'brooklyn',
  'manhattan',
  'queens',
  'los angeles',
  'chicago',
  'houston',
  'atlanta',
  'miami',
  'dallas',
  'san francisco',
  'seattle',
  'boston',
  'washington',
  'toronto',
  'vancouver',
  'montreal',
  'dubai',
  'abu dhabi',
  'paris',
  'berlin',
  'amsterdam',
  'milan',
  'madrid',
  'accra',
  'johannesburg',
  'cape town',
  'nairobi',
  'sydney',
  'melbourne',
  'tokyo',
]);

export function isValidStoreCurrency(value: unknown): value is StoreCurrency {
  return value === 'NGN' || value === 'USD' || value === 'GBP';
}

export function currencyForCountryCode(countryCode?: string | null): StoreCurrency | null {
  if (!countryCode || typeof countryCode !== 'string') return null;
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'ZZ' || code === 'XX') return null;
  if (code === 'NG') return 'NGN';
  if (GBP_COUNTRIES.has(code)) return 'GBP';
  return 'USD';
}

/**
 * Resolves a StoreCurrency (NGN, GBP, or USD) from free-form country and/or city names
 * stored on customer profiles or delivery orders.
 */
export function resolveCurrencyFromLocation(
  country?: string | null,
  city?: string | null
): StoreCurrency | null {
  const cleanCountry = (country ?? '').trim().toLowerCase();
  const cleanCity = (city ?? '').trim().toLowerCase();

  if (cleanCountry) {
    if (NGN_COUNTRY_NAMES.has(cleanCountry) || cleanCountry.includes('nigeria')) {
      return 'NGN';
    }
    if (
      GBP_COUNTRY_NAMES.has(cleanCountry) ||
      cleanCountry.includes('united kingdom') ||
      cleanCountry.includes('great britain') ||
      cleanCountry.includes('england') ||
      cleanCountry.includes('scotland') ||
      cleanCountry.includes('wales')
    ) {
      return 'GBP';
    }
    const isoMapped = currencyForCountryCode(cleanCountry);
    if (isoMapped) return isoMapped;

    // Any other recognized destination country defaults to USD international pricing
    if (cleanCountry.length >= 2 && cleanCountry !== 'unknown' && cleanCountry !== 'n/a') {
      return 'USD';
    }
  }

  if (cleanCity) {
    for (const ngCity of NGN_CITIES) {
      if (cleanCity === ngCity || cleanCity.includes(ngCity)) return 'NGN';
    }
    for (const gbCity of GBP_CITIES) {
      if (cleanCity === gbCity || cleanCity.includes(gbCity)) return 'GBP';
    }
    for (const usdCity of USD_CITIES) {
      if (cleanCity === usdCity || cleanCity.includes(usdCity)) return 'USD';
    }
  }

  return null;
}

export function getCurrencyDisplayMeta(currency: StoreCurrency): {
  code: StoreCurrency;
  symbol: string;
  name: string;
} {
  if (currency === 'NGN') return { code: 'NGN', symbol: '₦', name: 'Nigerian Naira' };
  if (currency === 'GBP') return { code: 'GBP', symbol: '£', name: 'British Pound' };
  return { code: 'USD', symbol: '$', name: 'US Dollar' };
}

/**
 * Determines the exact currency to use when sending emails to a customer, in priority order:
 * 1. Explicit shopping preference (`user.preferredCurrency`)
 * 2. Latest non-cancelled delivery info (`order.currency` or shipping `country`/`city`)
 * 3. Account location (`user.country`/`user.city`)
 * 4. Store default fallback currency
 */
export function resolveUserEmailCurrency(params: {
  user: Pick<RegisteredUser, 'email' | 'city' | 'country' | 'preferredCurrency'>;
  orders?: StoreOrder[];
  fallbackCurrency: StoreCurrency;
}): ResolvedUserEmailCurrency {
  const { user, orders = [], fallbackCurrency } = params;

  // 1. Shopping preferences
  if (isValidStoreCurrency(user.preferredCurrency)) {
    const meta = getCurrencyDisplayMeta(user.preferredCurrency);
    return {
      currency: user.preferredCurrency,
      source: 'shopping_preference',
      sourceLabel: 'Shopping Preference',
      reason: `Shopping preference (${meta.code} ${meta.symbol})`,
    };
  }

  // 2. Delivery info from most recent non-cancelled order
  const userEmailLower = user.email.trim().toLowerCase();
  const matchingOrders = orders
    .filter(
      (o) =>
        o.status !== 'cancelled' &&
        o.status !== 'declined' &&
        o.customerEmail.trim().toLowerCase() === userEmailLower
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  for (const order of matchingOrders) {
    const locationLabel = [order.city, order.country]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(', ');
    if (isValidStoreCurrency(order.currency)) {
      return {
        currency: order.currency,
        source: 'delivery_info',
        sourceLabel: 'Delivery Info',
        reason: locationLabel
          ? `Delivery info (${locationLabel} · ${order.currency})`
          : `Delivery order checkout (${order.currency})`,
      };
    }
    const fromDeliveryLocation = resolveCurrencyFromLocation(order.country, order.city);
    if (fromDeliveryLocation) {
      return {
        currency: fromDeliveryLocation,
        source: 'delivery_info',
        sourceLabel: 'Delivery Info',
        reason: `Delivery address (${locationLabel || fromDeliveryLocation})`,
      };
    }
  }

  // 3. Account location
  const fromAccountLocation = resolveCurrencyFromLocation(user.country, user.city);
  if (fromAccountLocation) {
    const accountLoc = [user.city, user.country]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(', ');
    return {
      currency: fromAccountLocation,
      source: 'account_location',
      sourceLabel: 'Account Location',
      reason: `Account location (${accountLoc || fromAccountLocation})`,
    };
  }

  // 4. Store default
  const fallbackMeta = getCurrencyDisplayMeta(fallbackCurrency);
  return {
    currency: fallbackCurrency,
    source: 'store_default',
    sourceLabel: 'Store Default',
    reason: `Store default (${fallbackMeta.code} ${fallbackMeta.symbol})`,
  };
}

/**
 * Partitions subscribed users into currency-localized dispatch buckets (NGN, USD, GBP)
 * so every recipient receives emails formatted in their own currency.
 */
export function groupRecipientsByCurrency(
  users: RegisteredUser[],
  orders: StoreOrder[],
  fallbackCurrency: StoreCurrency
): GroupedCurrencyRecipients {
  const byUserId = new Map<string, ResolvedUserEmailCurrency>();
  const buckets: Record<StoreCurrency, CurrencyRecipientEntry[]> = {
    NGN: [],
    USD: [],
    GBP: [],
  };
  const seenEmails = new Set<string>();

  for (const user of users) {
    const resolved = resolveUserEmailCurrency({ user, orders, fallbackCurrency });
    byUserId.set(user.id, resolved);

    if (!user.subscribedToEmails) continue;
    const cleanEmail = user.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || seenEmails.has(cleanEmail)) continue;
    seenEmails.add(cleanEmail);
    buckets[resolved.currency].push({ user, resolved });
  }

  const orderedCurrencies: StoreCurrency[] = ['NGN', 'USD', 'GBP'];
  const groups: CurrencyRecipientGroup[] = orderedCurrencies
    .filter((code) => buckets[code].length > 0)
    .map((code) => ({
      currency: code,
      recipients: buckets[code],
      emails: buckets[code].map((entry) => entry.user.email.trim()),
    }));

  return {
    groups,
    breakdown: {
      NGN: buckets.NGN.length,
      USD: buckets.USD.length,
      GBP: buckets.GBP.length,
    },
    byUserId,
    totalSubscribed: seenEmails.size,
  };
}

export function getRegionLabel(countryCode?: string | null): string {
  if (!countryCode) return 'Worldwide';
  const code = countryCode.trim().toUpperCase();
  return COUNTRY_LABELS[code] ?? code;
}

export function detectCurrencyFromCountry(
  countryCode: string | null | undefined,
  source: 'query' | 'server_geo'
): DetectedLocationCurrency | null {
  const currency = currencyForCountryCode(countryCode);
  if (!currency || !countryCode) return null;
  const normalized = countryCode.trim().toUpperCase();
  return {
    countryCode: normalized,
    regionLabel: getRegionLabel(normalized),
    currency,
    source,
  };
}

export function detectCurrencyFromBrowserSignals(params: {
  timeZone?: string | null;
  languages?: readonly string[] | null;
  fallbackCurrency: StoreCurrency;
}): DetectedLocationCurrency {
  const { timeZone, languages, fallbackCurrency } = params;

  // 1. IANA Timezone check (most accurate client-side geographic signal without GPS prompts)
  const tz = (timeZone ?? '').trim();
  if (tz) {
    if (tz === 'Africa/Lagos') {
      return {
        countryCode: 'NG',
        regionLabel: 'Nigeria',
        currency: 'NGN',
        source: 'timezone',
      };
    }
    if (GBP_TIMEZONES.has(tz)) {
      return {
        countryCode: 'GB',
        regionLabel: 'United Kingdom',
        currency: 'GBP',
        source: 'timezone',
      };
    }
    if (
      tz.startsWith('America/') ||
      tz.startsWith('US/') ||
      tz.startsWith('Canada/') ||
      tz.startsWith('Europe/') ||
      tz.startsWith('Asia/') ||
      tz.startsWith('Australia/') ||
      tz.startsWith('Pacific/') ||
      tz.startsWith('Africa/')
    ) {
      const regionGuess = tz.startsWith('America/') || tz.startsWith('US/') ? 'US' : null;
      return {
        countryCode: regionGuess,
        regionLabel: regionGuess ? 'United States' : 'International',
        currency: 'USD',
        source: 'timezone',
      };
    }
  }

  // 2. Browser locale region subtag check (e.g. en-NG, en-GB, en-US)
  const localeList = Array.isArray(languages) ? languages : [];
  for (const rawLocale of localeList) {
    const parts = rawLocale.replace('_', '-').split('-');
    if (parts.length >= 2) {
      const regionPart = parts[parts.length - 1].toUpperCase();
      const mapped = currencyForCountryCode(regionPart);
      if (mapped) {
        return {
          countryCode: regionPart,
          regionLabel: getRegionLabel(regionPart),
          currency: mapped,
          source: 'locale',
        };
      }
    }
  }

  return {
    countryCode: null,
    regionLabel: 'Store Default',
    currency: fallbackCurrency,
    source: 'store_default',
  };
}
