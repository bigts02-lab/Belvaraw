export type NoReplySenderMode = 'custom_noreply' | 'resend_sandbox';

export interface WebsiteNoReplyConfig {
  enabled: boolean;
  mode: NoReplySenderMode;
  fromName: string;
  noReplyEmail: string;
  replyToEmail: string;
  strictNoReply: boolean;
}

export const RESEND_SANDBOX_NOREPLY_EMAIL = 'onboarding@resend.dev';

export const DEFAULT_WEBSITE_NOREPLY_CONFIG: WebsiteNoReplyConfig = {
  enabled: true,
  mode: 'custom_noreply',
  fromName: 'Belvaraw Raw Fashion Hub',
  noReplyEmail: 'noreply@belvaraw.com',
  replyToEmail: '',
  strictNoReply: true,
};

const SIMPLE_EMAIL_REGEX = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const RESEND_KEY_REGEX = /^re_[A-Za-z0-9_-]{10,200}$/;
const BLOCKED_PLACEHOLDER_KEYS = [
  're_test',
  're_demo',
  're_1234',
  're_your',
  're_example',
  're_placeholder',
];

export function sanitizeFromDisplayName(rawName: string | undefined | null): string {
  const cleaned = String(rawName ?? '')
    .replace(/[\r\n<>";]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || DEFAULT_WEBSITE_NOREPLY_CONFIG.fromName;
}

export function validateNoReplyEmailAddress(rawEmail: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const raw = String(rawEmail ?? '');
  if (/[\r\n<>]/.test(raw)) {
    return {
      valid: false,
      normalized: '',
      error: 'Email address contains invalid header characters.',
    };
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a website no-reply email address (for example, noreply@belvaraw.com).',
    };
  }
  if (normalized.length > 254 || !SIMPLE_EMAIL_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid email address format (for example, noreply@belvaraw.com).',
    };
  }
  return { valid: true, normalized };
}

export function validateResendApiKeyFormat(rawKey: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(rawKey ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter your Resend API key starting with re_.',
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Resend API keys cannot contain spaces or line breaks.',
    };
  }
  if (!trimmed.startsWith('re_')) {
    return {
      valid: false,
      normalized: '',
      error: 'Invalid Resend API key. Live Resend API keys always begin with "re_".',
    };
  }
  const lowered = trimmed.toLowerCase();
  if (BLOCKED_PLACEHOLDER_KEYS.some((prefix) => lowered.startsWith(prefix))) {
    return {
      valid: false,
      normalized: '',
      error: 'Placeholder or demo Resend API keys are not accepted. Paste a real key from resend.com/api-keys.',
    };
  }
  if (!RESEND_KEY_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Resend API key format is invalid or too short. Copy the full key from your Resend dashboard.',
    };
  }
  return { valid: true, normalized: trimmed };
}

export function normalizeWebsiteNoReplyConfig(raw: unknown): WebsiteNoReplyConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mode: NoReplySenderMode =
    obj.mode === 'resend_sandbox' ? 'resend_sandbox' : 'custom_noreply';
  const fromName = sanitizeFromDisplayName(
    typeof obj.fromName === 'string' ? obj.fromName : DEFAULT_WEBSITE_NOREPLY_CONFIG.fromName
  );
  const emailCheck =
    typeof obj.noReplyEmail === 'string'
      ? validateNoReplyEmailAddress(obj.noReplyEmail)
      : { valid: false, normalized: '' };
  const replyToCheck =
    typeof obj.replyToEmail === 'string' && obj.replyToEmail.trim()
      ? validateNoReplyEmailAddress(obj.replyToEmail)
      : { valid: false, normalized: '' };

  return {
    enabled: obj.enabled !== false,
    mode,
    fromName,
    noReplyEmail: emailCheck.valid
      ? emailCheck.normalized
      : DEFAULT_WEBSITE_NOREPLY_CONFIG.noReplyEmail,
    replyToEmail: replyToCheck.valid ? replyToCheck.normalized : '',
    strictNoReply: obj.strictNoReply !== false,
  };
}

export function getEffectiveNoReplyEmail(config: WebsiteNoReplyConfig): string {
  if (config.mode === 'resend_sandbox') {
    return RESEND_SANDBOX_NOREPLY_EMAIL;
  }
  const check = validateNoReplyEmailAddress(config.noReplyEmail);
  return check.valid ? check.normalized : DEFAULT_WEBSITE_NOREPLY_CONFIG.noReplyEmail;
}

export function buildFormattedFromHeader(config: WebsiteNoReplyConfig): string {
  const safeName = sanitizeFromDisplayName(config.fromName);
  const email = getEffectiveNoReplyEmail(config);
  return `${safeName} <${email}>`;
}

export function parseFromHeaderToNoReplyConfig(
  rawFrom: string | undefined | null,
  fallback: WebsiteNoReplyConfig = DEFAULT_WEBSITE_NOREPLY_CONFIG
): WebsiteNoReplyConfig {
  const input = String(rawFrom ?? '').trim();
  if (!input) {
    return { ...fallback };
  }

  let parsedName = fallback.fromName;
  let parsedEmail = '';

  const bracketMatch = input.match(/^([^<>]*)<\s*([^<>\s]+)\s*>$/);
  if (bracketMatch) {
    parsedName = sanitizeFromDisplayName(bracketMatch[1]);
    parsedEmail = bracketMatch[2].trim().toLowerCase();
  } else {
    parsedEmail = input.toLowerCase();
  }

  const check = validateNoReplyEmailAddress(parsedEmail);
  if (!check.valid) {
    return { ...fallback };
  }

  const isSandbox =
    check.normalized === RESEND_SANDBOX_NOREPLY_EMAIL || check.normalized.endsWith('@resend.dev');

  return {
    enabled: true,
    mode: isSandbox ? 'resend_sandbox' : 'custom_noreply',
    fromName: parsedName,
    noReplyEmail: isSandbox ? fallback.noReplyEmail : check.normalized,
    replyToEmail: fallback.replyToEmail,
    strictNoReply: fallback.strictNoReply,
  };
}

export function suggestNoReplyForDomain(domain: string): string {
  const cleanDomain = String(domain ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
  if (!cleanDomain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) {
    return DEFAULT_WEBSITE_NOREPLY_CONFIG.noReplyEmail;
  }
  return `noreply@${cleanDomain}`;
}

export function isResendDomainVerificationError(errorMessage: string | undefined | null): boolean {
  const lower = String(errorMessage ?? '').toLowerCase();
  return (
    lower.includes('domain is not verified') ||
    lower.includes('verify a domain') ||
    lower.includes('only send testing emails') ||
    lower.includes('not a verified domain')
  );
}

const NOREPLY_TEXT_MARKER = 'automated no-reply message';

export function appendNoReplyNoticeText(text: string, config: WebsiteNoReplyConfig): string {
  if (!config.enabled || !config.strictNoReply) {
    return text;
  }
  if (text.toLowerCase().includes(NOREPLY_TEXT_MARKER)) {
    return text;
  }
  const senderEmail = getEffectiveNoReplyEmail(config);
  const brand = sanitizeFromDisplayName(config.fromName);
  return `${text.trimEnd()}\n\n---\nThis is an automated no-reply message sent via ${brand} (${senderEmail}). Please do not reply directly to this email.`;
}

export function appendNoReplyNoticeHtml(html: string, config: WebsiteNoReplyConfig): string {
  if (!config.enabled || !config.strictNoReply) {
    return html;
  }
  if (html.toLowerCase().includes(NOREPLY_TEXT_MARKER)) {
    return html;
  }
  const senderEmail = getEffectiveNoReplyEmail(config);
  const brand = sanitizeFromDisplayName(config.fromName)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const safeEmail = senderEmail
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const noticeBlock = `
<div style="max-width:660px;margin:12px auto 0;padding:12px 18px;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;color:#64748B;text-align:center;border-top:1px solid #E2E8F0;">
  This is an automated no-reply message sent via <strong>${brand}</strong> (${safeEmail}). Please do not reply directly to this email.
</div>`.trim();

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${noticeBlock}</body>`);
  }
  return `${html}\n${noticeBlock}`;
}

const DEFAULT_FALLBACK_WEBSITE_URL = 'https://belvaraw.com';

export function sanitizeWebsiteUrl(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (/^MY_APP_URL$/i.test(trimmed) || /^https?:\/\/(localhost:0|example\.com)$/i.test(trimmed)) {
    return '';
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

/**
 * Resolves the live storefront website URL automatically across AI Studio, Lovable (*.lovable.app),
 * and custom production domains. Priority:
 * 1) Admin-pinned custom Website URL (if set)
 * 2) Explicit runtime/request origin (e.g. window.location.origin or server request host)
 * 3) Configured environment URL (VITE_SITE_URL / APP_URL)
 * 4) Safe fallback (https://belvaraw.com)
 */
export function resolveLiveWebsiteUrl(options?: {
  explicitWebsiteUrl?: string | null;
  runtimeOrigin?: string | null;
  envUrl?: string | null;
}): string {
  const fromExplicit = sanitizeWebsiteUrl(options?.explicitWebsiteUrl);
  if (fromExplicit) return fromExplicit;

  const browserOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const fromRuntime = sanitizeWebsiteUrl(options?.runtimeOrigin || browserOrigin);
  if (fromRuntime) return fromRuntime;

  const viteSiteUrl =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL ===
      'string'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL
      : '';
  const fromEnv = sanitizeWebsiteUrl(options?.envUrl || viteSiteUrl);
  if (fromEnv) return fromEnv;

  return DEFAULT_FALLBACK_WEBSITE_URL;
}

