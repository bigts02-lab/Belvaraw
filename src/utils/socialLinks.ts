import type { SocialLinkEntry, SocialPlatformId, StoreContactInfo, StoreSocialLinks } from '../types';

export interface SocialPlatformMeta {
  id: SocialPlatformId;
  label: string;
  shortLabel: string;
  placeholder: string;
  defaultUrl: string;
  handlePrefix: string;
  legacyKey?: 'instagramHandle' | 'tiktokHandle' | 'twitterHandle' | 'whatsapp';
}

export interface VisibleSocialLink {
  id: SocialPlatformId;
  label: string;
  shortLabel: string;
  href: string;
  hasCustomLink: boolean;
  enabled: boolean;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = [
  {
    id: 'instagram',
    label: 'Instagram',
    shortLabel: 'IG',
    placeholder: 'https://instagram.com/belvaraw or @belvaraw',
    defaultUrl: 'https://instagram.com',
    handlePrefix: 'https://instagram.com/',
    legacyKey: 'instagramHandle',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TT',
    placeholder: 'https://tiktok.com/@belvaraw or @belvaraw',
    defaultUrl: 'https://tiktok.com',
    handlePrefix: 'https://tiktok.com/@',
    legacyKey: 'tiktokHandle',
  },
  {
    id: 'twitter',
    label: 'X (Twitter)',
    shortLabel: 'X',
    placeholder: 'https://x.com/belvaraw or @belvaraw',
    defaultUrl: 'https://x.com',
    handlePrefix: 'https://x.com/',
    legacyKey: 'twitterHandle',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    shortLabel: 'FB',
    placeholder: 'https://facebook.com/belvaraw',
    defaultUrl: 'https://facebook.com',
    handlePrefix: 'https://facebook.com/',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    shortLabel: 'YT',
    placeholder: 'https://youtube.com/@belvaraw',
    defaultUrl: 'https://youtube.com',
    handlePrefix: 'https://youtube.com/@',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    shortLabel: 'WA',
    placeholder: 'https://wa.me/2348095550194 or +234 809 555 0194',
    defaultUrl: 'https://wa.me',
    handlePrefix: 'https://wa.me/',
    legacyKey: 'whatsapp',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    shortLabel: 'PIN',
    placeholder: 'https://pinterest.com/belvaraw',
    defaultUrl: 'https://pinterest.com',
    handlePrefix: 'https://pinterest.com/',
  },
  {
    id: 'snapchat',
    label: 'Snapchat',
    shortLabel: 'SC',
    placeholder: 'https://snapchat.com/add/belvaraw or @belvaraw',
    defaultUrl: 'https://snapchat.com',
    handlePrefix: 'https://snapchat.com/add/',
  },
] as const;

const DANGEROUS_SCHEME_RE = /^\s*(javascript|data|vbscript|file):/i;

/**
 * Normalizes a user-supplied social link, @handle, or WhatsApp phone number
 * into a safe https:// URL, or returns '' if empty / unsafe / invalid.
 */
export function sanitizeSocialUrl(platform: SocialPlatformId, rawInput: string | undefined | null): string {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed || DANGEROUS_SCHEME_RE.test(trimmed)) return '';

  const meta = SOCIAL_PLATFORMS.find((p) => p.id === platform);
  if (!meta) return '';

  // WhatsApp phone number shorthand: e.g. +234 809 555 0194
  if (platform === 'whatsapp' && /^[+\d][\d\s().-]{5,}$/.test(trimmed)) {
    const digits = trimmed.replace(/\D+/g, '');
    return digits.length >= 6 ? `https://wa.me/${digits}` : '';
  }

  let candidate = trimmed;

  if (candidate.startsWith('@')) {
    const handle = candidate.replace(/^@+/, '').trim();
    if (!handle || /\s/.test(handle)) return '';
    candidate = `${meta.handlePrefix}${encodeURIComponent(handle)}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.includes('.') && !candidate.includes(' ')) {
      candidate = `https://${candidate}`;
    } else if (!candidate.includes('/') && !candidate.includes(' ')) {
      candidate = `${meta.handlePrefix}${encodeURIComponent(candidate)}`;
    } else {
      return '';
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function createEmptySocialLinks(): Record<SocialPlatformId, SocialLinkEntry> {
  return SOCIAL_PLATFORMS.reduce(
    (acc, platform) => {
      acc[platform.id] = { enabled: false, url: '' };
      return acc;
    },
    {} as Record<SocialPlatformId, SocialLinkEntry>
  );
}

export function normalizeSocialLinks(
  raw?: StoreSocialLinks | null
): Record<SocialPlatformId, SocialLinkEntry> {
  const base = createEmptySocialLinks();
  if (!raw || typeof raw !== 'object') return base;

  for (const platform of SOCIAL_PLATFORMS) {
    const entry = raw[platform.id];
    if (entry && typeof entry === 'object') {
      base[platform.id] = {
        enabled: Boolean(entry.enabled),
        url: typeof entry.url === 'string' ? entry.url.trim() : '',
      };
    }
  }
  return base;
}

/**
 * Returns every social button that should render on the public storefront:
 * a platform appears whenever a valid link is provided OR its button toggle is enabled.
 */
export function getVisibleSocialLinks(contact?: StoreContactInfo | null): VisibleSocialLink[] {
  if (!contact?.socialLinks) return [];

  const normalized = normalizeSocialLinks(contact.socialLinks);
  const visible: VisibleSocialLink[] = [];

  for (const platform of SOCIAL_PLATFORMS) {
    const entry = normalized[platform.id];
    const sanitizedUrl = sanitizeSocialUrl(platform.id, entry.url);
    const hasCustomLink = Boolean(sanitizedUrl);

    if (!entry.enabled && !hasCustomLink) {
      continue;
    }

    let fallbackHref = platform.defaultUrl;
    if (!sanitizedUrl && platform.legacyKey) {
      const legacyVal = contact[platform.legacyKey];
      const legacySanitized = sanitizeSocialUrl(platform.id, legacyVal);
      if (legacySanitized) {
        fallbackHref = legacySanitized;
      }
    }

    visible.push({
      id: platform.id,
      label: platform.label,
      shortLabel: platform.shortLabel,
      href: sanitizedUrl || fallbackHref,
      hasCustomLink,
      enabled: entry.enabled,
    });
  }

  return visible;
}
