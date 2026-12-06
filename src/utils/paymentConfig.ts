import type {
  DepartmentKey,
  PaymentProviderConfig,
  PaymentProviderId,
  StoreCategoryItem,
} from '../types';

const LEGACY_DEMO_PUBLIC_KEY_PATTERNS = [
  /rawfashionhub.*demo/i,
  /rfh_merchant_public/i,
  /demo[_-]?key/i,
  /placeholder/i,
  /^pk_test_demo/i,
  /^flwpubk[_-]demo/i,
  /^ax_paypal_demo/i,
];

const LEGACY_DEMO_ACCOUNT_NUMBERS = new Set(['0123456789', '1234567890', '0000000000']);
const LEGACY_SEED_CONNECTED_AT = new Set(['2026-12-03T16:00:00.000Z']);

function isLegacyFakeCredential(incoming?: Partial<PaymentProviderConfig>): boolean {
  if (!incoming) return false;
  if (incoming.connectedAt && LEGACY_SEED_CONNECTED_AT.has(incoming.connectedAt.trim())) {
    return true;
  }
  const pub = (incoming.publicKey || '').trim();
  if (pub && LEGACY_DEMO_PUBLIC_KEY_PATTERNS.some((re) => re.test(pub))) {
    return true;
  }
  const acctNum = (incoming.accountNumber || '').replace(/\s+/g, '');
  if (acctNum && LEGACY_DEMO_ACCOUNT_NUMBERS.has(acctNum)) {
    return true;
  }
  const merchant = (incoming.merchantLabel || '').trim();
  if (merchant && /\b(demo|placeholder|sample)\b/i.test(merchant)) {
    return true;
  }
  return false;
}

/**
 * Merges incoming persisted payment provider settings with clean defaults while
 * stripping any legacy demo/fake seed values from older browser localStorage snapshots.
 */
export function sanitizePaymentProviderConfig(
  base: PaymentProviderConfig,
  incoming?: Partial<PaymentProviderConfig>
): PaymentProviderConfig {
  if (!incoming || isLegacyFakeCredential(incoming)) {
    return {
      ...base,
      connected: false,
      active: false,
      merchantLabel: '',
      publicKey: base.publicKey !== undefined ? '' : undefined,
      bankName: base.bankName !== undefined ? '' : undefined,
      accountName: base.accountName !== undefined ? '' : undefined,
      accountNumber: base.accountNumber !== undefined ? '' : undefined,
      instructions: base.instructions !== undefined ? '' : undefined,
      connectedAt: undefined,
    };
  }

  const merged: PaymentProviderConfig = {
    ...base,
    ...incoming,
    id: base.id,
    name: base.name,
    tagline: base.tagline,
    regionLabel: base.regionLabel,
    supportedCurrencies: base.supportedCurrencies,
    mode: incoming.mode === 'live' ? 'live' : incoming.mode === 'test' ? 'test' : base.mode,
    connected: Boolean(incoming.connected),
    active: Boolean(incoming.connected && incoming.active),
  };

  return merged;
}

export function validateProviderApiKeys(params: {
  providerId: PaymentProviderId;
  mode: 'test' | 'live';
  publicKey?: string;
  secretKey?: string;
}): { ok: true } | { ok: false; error: string } {
  const { providerId, mode } = params;
  const publicKey = (params.publicKey || '').trim();
  const secretKey = (params.secretKey || '').trim();

  if (providerId === 'bank_transfer' || providerId === 'cod') {
    return { ok: true };
  }

  // Never allow secret keys in the public key field
  if (
    /^(sk_live_|sk_test_|rk_live_|rk_test_|FLWSECK|EL_)/i.test(publicKey)
  ) {
    return {
      ok: false,
      error:
        'A Secret API Key was entered in the Public Key field. Keep secret keys strictly in the Secret API Key (Server Only) field.',
    };
  }

  if (LEGACY_DEMO_PUBLIC_KEY_PATTERNS.some((re) => re.test(publicKey))) {
    return {
      ok: false,
      error: 'Placeholder or demo API keys cannot be used. Enter your official merchant API key.',
    };
  }

  if (providerId === 'paystack') {
    const expectedPubPrefix = mode === 'live' ? 'pk_live_' : 'pk_test_';
    if (!publicKey.startsWith(expectedPubPrefix) || publicKey.length < 18) {
      return {
        ok: false,
        error: `Paystack ${mode} Public Key must start with "${expectedPubPrefix}" and contain your full merchant key.`,
      };
    }
    if (secretKey) {
      const expectedSecPrefix = mode === 'live' ? 'sk_live_' : 'sk_test_';
      if (!secretKey.startsWith(expectedSecPrefix) || secretKey.length < 18) {
        return {
          ok: false,
          error: `Paystack ${mode} Secret Key must start with "${expectedSecPrefix}" and contain your full merchant secret.`,
        };
      }
    }
    return { ok: true };
  }

  if (providerId === 'flutterwave') {
    const pubPrefixOk =
      mode === 'live'
        ? publicKey.startsWith('FLWPUBK-') && !publicKey.startsWith('FLWPUBK_TEST-')
        : publicKey.startsWith('FLWPUBK_TEST-') || publicKey.startsWith('FLWPUBK-');
    if (!pubPrefixOk || publicKey.length < 18) {
      return {
        ok: false,
        error:
          mode === 'live'
            ? 'Flutterwave live Public Key must start with "FLWPUBK-".'
            : 'Flutterwave test Public Key must start with "FLWPUBK_TEST-".',
      };
    }
    if (secretKey) {
      const secPrefixOk =
        mode === 'live'
          ? secretKey.startsWith('FLWSECK-') && !secretKey.startsWith('FLWSECK_TEST-')
          : secretKey.startsWith('FLWSECK_TEST-') || secretKey.startsWith('FLWSECK-');
      if (!secPrefixOk || secretKey.length < 18) {
        return {
          ok: false,
          error:
            mode === 'live'
              ? 'Flutterwave live Secret Key must start with "FLWSECK-".'
              : 'Flutterwave test Secret Key must start with "FLWSECK_TEST-".',
        };
      }
    }
    return { ok: true };
  }

  if (providerId === 'stripe') {
    const expectedPubPrefix = mode === 'live' ? 'pk_live_' : 'pk_test_';
    if (!publicKey.startsWith(expectedPubPrefix) || publicKey.length < 20) {
      return {
        ok: false,
        error: `Stripe ${mode} Publishable Key must start with "${expectedPubPrefix}".`,
      };
    }
    if (secretKey) {
      const expectedSecPrefix = mode === 'live' ? 'sk_live_' : 'sk_test_';
      const restrictedPrefix = mode === 'live' ? 'rk_live_' : 'rk_test_';
      if (
        (!secretKey.startsWith(expectedSecPrefix) && !secretKey.startsWith(restrictedPrefix)) ||
        secretKey.length < 20
      ) {
        return {
          ok: false,
          error: `Stripe ${mode} Secret Key must start with "${expectedSecPrefix}" (or "${restrictedPrefix}").`,
        };
      }
    }
    return { ok: true };
  }

  if (providerId === 'paypal') {
    if (publicKey.length < 16 || /\s/.test(publicKey)) {
      return {
        ok: false,
        error: 'Enter your official PayPal Client ID (at least 16 characters, no spaces).',
      };
    }
    if (secretKey && (secretKey.length < 16 || /\s/.test(secretKey))) {
      return {
        ok: false,
        error: 'Enter your official PayPal Client Secret (at least 16 characters, no spaces).',
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

export function createCategorySlug(label: string, department: DepartmentKey): string {
  const tokens = label
    .trim()
    .replace(/[^a-zA-Z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());

  const core = tokens.join('') || 'Collection';

  if (department === 'women') {
    return `Women:${core}`;
  }
  if (department === 'accessories') {
    return `Accessories:${core}`;
  }
  return core;
}

const VALID_DEPARTMENTS = new Set<DepartmentKey>(['men', 'women', 'accessories']);

export function normalizeStoreCategories(
  incoming: unknown,
  fallback: StoreCategoryItem[]
): StoreCategoryItem[] {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return fallback;
  }

  const normalized: StoreCategoryItem[] = [];
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();

  incoming.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const item = raw as Partial<StoreCategoryItem>;
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 48) : '';
    const department: DepartmentKey = VALID_DEPARTMENTS.has(item.department as DepartmentKey)
      ? (item.department as DepartmentKey)
      : 'men';
    if (!label) return;

    const slug =
      typeof item.slug === 'string' && item.slug.trim().length > 0
        ? item.slug.trim().slice(0, 64)
        : createCategorySlug(label, department);
    const id =
      typeof item.id === 'string' && item.id.trim().length > 0
        ? item.id.trim().slice(0, 64)
        : `cat-${department}-${slug.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx + 1}`;

    if (seenIds.has(id) || seenSlugs.has(slug.toLowerCase())) return;
    seenIds.add(id);
    seenSlugs.add(slug.toLowerCase());

    normalized.push({
      id,
      label,
      slug,
      department,
      hidden: Boolean(item.hidden),
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : idx + 1,
    });
  });

  if (normalized.length === 0) {
    return fallback;
  }

  return normalized.sort((a, b) => a.order - b.order);
}
