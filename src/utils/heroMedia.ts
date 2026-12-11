import type { HeroVideoConfig } from '../types';

export type HeroVideoKind = 'native' | 'youtube' | 'vimeo';

export interface ResolvedHeroVideoSource {
  kind: HeroVideoKind;
  src: string;
  embedUrl?: string;
  providerLabel: string;
  isDefault: boolean;
}

export interface HeroVideoValidationResult {
  ok: boolean;
  error?: string;
  kind?: HeroVideoKind;
  normalizedUrl?: string;
  providerLabel?: string;
}

export const DEFAULT_HERO_VIDEO_URL = '/assets/hero-campaign.mp4';
export const DEFAULT_HERO_POSTER_URL = '/assets/hero-campaign-poster.jpg';

export const DEFAULT_HERO_VIDEO_CONFIG: Required<
  Pick<HeroVideoConfig, 'videoUrl' | 'posterUrl' | 'eyebrow' | 'headline' | 'subtitle'>
> = {
  videoUrl: DEFAULT_HERO_VIDEO_URL,
  posterUrl: DEFAULT_HERO_POSTER_URL,
  eyebrow: 'RAW FASHION HUB · NEW SEASON ARCHIVE',
  headline: 'Raw Craft. Elevated Everyday Silhouettes.',
  subtitle:
    'Architectural outerwear, genuine leather bags, heavyweight cotton sets, and sculpted footwear — dispatched worldwide.',
};

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const VIMEO_ID_REGEX = /^\d{5,15}$/;
const SAFE_LOCAL_ASSET_REGEX = /^\/assets\/[a-zA-Z0-9._-]+$/;

/**
 * Extracts a YouTube video ID from standard watch, share, shorts, or embed URLs.
 */
export function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const candidate = url.pathname.replace(/^\/+/, '').split('/')[0] || '';
    return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = url.searchParams.get('v') || '';
    if (YOUTUBE_ID_REGEX.test(vParam)) return vParam;

    const segments = url.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
    ) {
      return YOUTUBE_ID_REGEX.test(segments[1]) ? segments[1] : null;
    }
  }
  return null;
}

/**
 * Extracts a Vimeo numeric video ID from vimeo.com or player.vimeo.com URLs.
 */
export function extractVimeoVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const segments = url.pathname.split('/').filter(Boolean);
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      if (VIMEO_ID_REGEX.test(segments[i])) {
        return segments[i];
      }
    }
  }
  return null;
}

export function buildYouTubeHeroEmbedUrl(videoId: string): string {
  const params = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    loop: '1',
    playlist: videoId,
    controls: '0',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    iv_load_policy: '3',
    disablekb: '1',
  });
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

export function buildVimeoHeroEmbedUrl(videoId: string): string {
  const params = new URLSearchParams({
    background: '1',
    autoplay: '1',
    muted: '1',
    loop: '1',
    byline: '0',
    title: '0',
    portrait: '0',
  });
  return `https://player.vimeo.com/video/${encodeURIComponent(videoId)}?${params.toString()}`;
}

/**
 * Validates a video URL entered by Admin.
 * Supports:
 *  - Local uploaded assets (/assets/...)
 *  - YouTube watch / share / shorts / embed URLs
 *  - Vimeo video URLs
 *  - Direct HTTPS/HTTP video stream links (MP4, WebM, MOV, OGG, M4V)
 */
export function validateHeroVideoUrl(rawUrl: string): HeroVideoValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      ok: true,
      kind: 'native',
      normalizedUrl: DEFAULT_HERO_VIDEO_URL,
      providerLabel: 'Default Runway Film',
    };
  }

  // Block dangerous schemes immediately
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return {
      ok: false,
      error: 'Unsupported URL scheme. Paste a YouTube, Vimeo, or HTTPS MP4/WebM fashion video link.',
    };
  }

  // Allow safe local uploaded assets inside /assets/
  if (trimmed.startsWith('/')) {
    if (!SAFE_LOCAL_ASSET_REGEX.test(trimmed) || trimmed.includes('..')) {
      return {
        ok: false,
        error: 'Local video path must point to a valid file inside /assets/.',
      };
    }
    return {
      ok: true,
      kind: 'native',
      normalizedUrl: trimmed,
      providerLabel:
        trimmed === DEFAULT_HERO_VIDEO_URL ? 'Default Runway Film' : 'Uploaded Fashion Video',
    };
  }

  // Allow users to omit https:// on youtube/vimeo/domain URLs
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return {
      ok: false,
      error: 'Enter a valid fashion video URL (YouTube, Vimeo, or direct MP4/WebM link).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: 'Only HTTPS or HTTP video URLs are allowed.',
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return {
      ok: false,
      error: 'Enter a complete video web address (for example https://youtu.be/... or https://.../runway.mp4).',
    };
  }

  const ytId = extractYouTubeVideoId(parsed);
  if (ytId) {
    return {
      ok: true,
      kind: 'youtube',
      normalizedUrl: parsed.toString(),
      providerLabel: 'YouTube Embed',
    };
  }

  const vimeoId = extractVimeoVideoId(parsed);
  if (vimeoId) {
    return {
      ok: true,
      kind: 'vimeo',
      normalizedUrl: parsed.toString(),
      providerLabel: 'Vimeo Embed',
    };
  }

  return {
    ok: true,
    kind: 'native',
    normalizedUrl: parsed.toString(),
    providerLabel: 'Direct Video Stream',
  };
}

/**
 * Resolves any stored HeroVideoConfig videoUrl into a safe render descriptor.
 * Falls back cleanly to the built-in runway campaign MP4 if empty or invalid.
 */
export function resolveHeroVideoSource(rawUrl?: string): ResolvedHeroVideoSource {
  const validation = validateHeroVideoUrl(rawUrl || '');
  if (!validation.ok || !validation.normalizedUrl) {
    return {
      kind: 'native',
      src: DEFAULT_HERO_VIDEO_URL,
      providerLabel: 'Default Runway Film',
      isDefault: true,
    };
  }

  const normalized = validation.normalizedUrl;
  if (validation.kind === 'youtube') {
    const ytId = extractYouTubeVideoId(new URL(normalized));
    if (ytId) {
      return {
        kind: 'youtube',
        src: normalized,
        embedUrl: buildYouTubeHeroEmbedUrl(ytId),
        providerLabel: 'YouTube Embed',
        isDefault: false,
      };
    }
  }

  if (validation.kind === 'vimeo') {
    const vimeoId = extractVimeoVideoId(new URL(normalized));
    if (vimeoId) {
      return {
        kind: 'vimeo',
        src: normalized,
        embedUrl: buildVimeoHeroEmbedUrl(vimeoId),
        providerLabel: 'Vimeo Embed',
        isDefault: false,
      };
    }
  }

  return {
    kind: 'native',
    src: normalized,
    providerLabel: validation.providerLabel || 'Direct Video Stream',
    isDefault: normalized === DEFAULT_HERO_VIDEO_URL,
  };
}

export function normalizeHeroVideoConfig(raw?: Partial<HeroVideoConfig> | null): {
  videoUrl: string;
  posterUrl: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  updatedAt?: string;
} {
  const validatedVideo = validateHeroVideoUrl(raw?.videoUrl || '');
  const safeVideoUrl =
    validatedVideo.ok && validatedVideo.normalizedUrl
      ? validatedVideo.normalizedUrl
      : DEFAULT_HERO_VIDEO_URL;

  const rawPoster = (raw?.posterUrl || '').trim();
  const safePosterUrl =
    rawPoster &&
    (SAFE_LOCAL_ASSET_REGEX.test(rawPoster) ||
      /^https?:\/\/[^/\s]+\.[^/\s]+/i.test(rawPoster))
      ? rawPoster
      : DEFAULT_HERO_POSTER_URL;

  const eyebrow = (raw?.eyebrow ?? '').trim() || DEFAULT_HERO_VIDEO_CONFIG.eyebrow;
  const headline = (raw?.headline ?? '').trim() || DEFAULT_HERO_VIDEO_CONFIG.headline;
  const subtitle = (raw?.subtitle ?? '').trim() || DEFAULT_HERO_VIDEO_CONFIG.subtitle;

  return {
    videoUrl: safeVideoUrl,
    posterUrl: safePosterUrl,
    eyebrow: eyebrow.slice(0, 90),
    headline: headline.slice(0, 120),
    subtitle: subtitle.slice(0, 240),
    updatedAt: raw?.updatedAt,
  };
}
