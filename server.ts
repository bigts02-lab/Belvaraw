import 'dotenv/config';
import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  GEMINI_FALLBACK_MODEL,
  GEMINI_STORE_MODEL,
  getToneSystemDirective,
  normalizeStoreAiConfig,
  parseProductCopyStructuredResponse,
  parseStylistStructuredResponse,
  sanitizeIncomingCatalogItems,
  sanitizeStylistHistory,
} from './src/utils/geminiStoreLogic.ts';
import {
  buildCandidatesFromImageTree,
  isValidGitHubFilePath,
  isValidGitHubSegment,
  parseProductsFromCsvText,
  parseProductsFromJsonText,
  selectCatalogFilesFromTree,
  type GitHubProductCandidate,
} from './src/utils/githubProductParser.ts';
import {
  DEFAULT_WEBSITE_NOREPLY_CONFIG,
  appendNoReplyNoticeHtml,
  appendNoReplyNoticeText,
  buildFormattedFromHeader,
  getEffectiveNoReplyEmail,
  isResendDomainVerificationError,
  normalizeWebsiteNoReplyConfig,
  parseFromHeaderToNoReplyConfig,
  resolveLiveWebsiteUrl,
  sanitizeWebsiteUrl,
  validateNoReplyEmailAddress,
  validateResendApiKeyFormat,
  type WebsiteNoReplyConfig,
} from './src/utils/mailConfig.ts';
import { validateProviderApiKeys } from './src/utils/paymentConfig.ts';
import {
  normalizeNominatimResults,
  normalizePhotonFeatures,
  type AddressSuggestion,
  type NominatimSearchItem,
  type PhotonFeature,
} from './src/utils/addressAutocomplete.ts';
import { DEFAULT_STORE_CATEGORIES, INITIAL_PRODUCTS } from './src/data/catalog.ts';
import { buildRobotsTxt, buildXmlSitemap } from './src/utils/sitemap.ts';
import type { PaymentProviderId } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ADMIN_EMAIL = 'rawmarket360@gmail.com';

// Read public Firebase Web API key once for server-side ID token lookup
let FIREBASE_WEB_API_KEY = '';
try {
  const fbCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const fbCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { apiKey?: string };
  FIREBASE_WEB_API_KEY = typeof fbCfg.apiKey === 'string' ? fbCfg.apiKey : '';
} catch {
  FIREBASE_WEB_API_KEY = '';
}

type ApiGatewayId = 'paystack' | 'flutterwave' | 'stripe' | 'paypal';

interface RuntimeSecretEntry {
  secretKey: string;
  publicKey: string;
  mode: 'test' | 'live';
  maskedKey: string;
  verifiedAt: string;
  liveVerified: boolean;
}

// Strictly server-memory only vault (never persisted to browser, disk, logs, or public Firestore)
const runtimeGatewaySecrets = new Map<ApiGatewayId, RuntimeSecretEntry>();

function maskSecretKey(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 7)}••••${trimmed.slice(-4)}`;
}

function getEffectiveServerSecret(providerId: ApiGatewayId): {
  secretKey: string;
  publicKey?: string;
  source: 'env' | 'runtime' | 'none';
  maskedKey: string | null;
  liveVerified: boolean;
  verifiedAt?: string;
} {
  const runtime = runtimeGatewaySecrets.get(providerId);
  if (runtime?.secretKey) {
    return {
      secretKey: runtime.secretKey,
      publicKey: runtime.publicKey,
      source: 'runtime',
      maskedKey: runtime.maskedKey,
      liveVerified: runtime.liveVerified,
      verifiedAt: runtime.verifiedAt,
    };
  }
  const envVal =
    providerId === 'paystack'
      ? process.env.PAYSTACK_SECRET_KEY
      : providerId === 'flutterwave'
      ? process.env.FLUTTERWAVE_SECRET_KEY
      : providerId === 'stripe'
      ? process.env.STRIPE_SECRET_KEY
      : process.env.PAYPAL_CLIENT_SECRET;
  if (envVal && envVal.trim()) {
    return {
      secretKey: envVal.trim(),
      publicKey: providerId === 'paypal' ? process.env.PAYPAL_CLIENT_ID : undefined,
      source: 'env',
      maskedKey: maskSecretKey(envVal),
      liveVerified: false,
    };
  }
  return { secretKey: '', source: 'none', maskedKey: null, liveVerified: false };
}

async function verifyAdminBearerToken(
  authHeader: string | undefined
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Admin sign-in required. Sign in with your verified Admin account (rawmarket360@gmail.com) to manage live API keys and server settings.',
    };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid admin session token.' };
  }
  if (!FIREBASE_WEB_API_KEY) {
    return { ok: false, status: 500, error: 'Firebase configuration missing on server.' };
  }
  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!lookupRes.ok) {
      return { ok: false, status: 401, error: 'Your Admin session expired. Please sign in again.' };
    }
    const payload = (await lookupRes.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const account = payload.users?.[0];
    if (!account?.email || account.email.toLowerCase() !== ADMIN_EMAIL) {
      return { ok: false, status: 403, error: 'Only the verified store Admin account can manage live API keys and server settings.' };
    }
    if (!account.emailVerified) {
      return { ok: false, status: 403, error: 'Verify your Admin email address before connecting live API keys.' };
    }
    return { ok: true, email: account.email };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify Admin session with Firebase Auth.' };
  }
}

async function verifyGatewayWithOfficialApi(params: {
  providerId: ApiGatewayId;
  mode: 'test' | 'live';
  publicKey: string;
  secretKey: string;
}): Promise<{ ok: boolean; message: string }> {
  const { providerId, mode, publicKey, secretKey } = params;
  try {
    if (providerId === 'paystack') {
      const resp = await fetch('https://api.paystack.co/bank?perPage=1', {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10000),
      });
      const data = (await resp.json().catch(() => ({}))) as { status?: boolean; message?: string };
      if (resp.ok && data.status === true) {
        return { ok: true, message: `Paystack API key verified live (${mode.toUpperCase()} mode).` };
      }
      return {
        ok: false,
        message: data.message || `Paystack rejected this API key (HTTP ${resp.status}).`,
      };
    }

    if (providerId === 'flutterwave') {
      const resp = await fetch('https://api.flutterwave.com/v3/balances', {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10000),
      });
      const data = (await resp.json().catch(() => ({}))) as { status?: string; message?: string };
      if (resp.ok && data.status === 'success') {
        return { ok: true, message: `Flutterwave API key verified live (${mode.toUpperCase()} mode).` };
      }
      return {
        ok: false,
        message: data.message || `Flutterwave rejected this API key (HTTP ${resp.status}).`,
      };
    }

    if (providerId === 'stripe') {
      const resp = await fetch('https://api.stripe.com/v1/balance', {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10000),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        object?: string;
        error?: { message?: string };
      };
      if (resp.ok && data.object === 'balance') {
        return { ok: true, message: `Stripe API key verified live (${mode.toUpperCase()} mode).` };
      }
      return {
        ok: false,
        message: data.error?.message || `Stripe rejected this API key (HTTP ${resp.status}).`,
      };
    }

    // PayPal OAuth2 client credentials handshake against fixed official endpoint
    const paypalEndpoint =
      mode === 'live'
        ? 'https://api-m.paypal.com/v1/oauth2/token'
        : 'https://api-m.sandbox.paypal.com/v1/oauth2/token';
    const basicAuth = Buffer.from(`${publicKey}:${secretKey}`).toString('base64');
    const resp = await fetch(paypalEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(10000),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
    };
    if (resp.ok && data.access_token) {
      return { ok: true, message: `PayPal credentials verified live (${mode.toUpperCase()} mode).` };
    }
    return {
      ok: false,
      message: data.error_description || `PayPal rejected these credentials (HTTP ${resp.status}).`,
    };
  } catch {
    return {
      ok: false,
      message: `Unable to reach ${providerId} API right now. Check your network and try again.`,
    };
  }
}

// Sliding-window rate limit per SKU/recipient to prevent email alert loops
const recentDispatches = new Map<string, number>();
const RATE_LIMIT_WINDOW_MS = 15_000;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

type EmailTransportProvider = 'resend' | 'gmail' | 'smtp' | 'none';

interface RuntimeResendConfig {
  apiKey: string; // Strictly server-memory only; never written to disk, browser, logs, or Firestore
  maskedKey: string;
  liveVerified: boolean;
  keyScope: 'full' | 'send_only' | 'unknown';
  verifiedDomains: string[];
  verifiedAt: string;
}

let runtimeResendConfig: RuntimeResendConfig | null = null;
let serverNoReplyConfig: WebsiteNoReplyConfig = parseFromHeaderToNoReplyConfig(
  process.env.RESEND_FROM?.trim() ||
    (process.env.NOREPLY_EMAIL?.trim()
      ? `${process.env.NOREPLY_FROM_NAME?.trim() || DEFAULT_WEBSITE_NOREPLY_CONFIG.fromName} <${process.env.NOREPLY_EMAIL.trim()}>`
      : undefined),
  DEFAULT_WEBSITE_NOREPLY_CONFIG
);

function getEffectiveResendState(): {
  apiKey: string;
  configured: boolean;
  source: 'runtime' | 'env' | 'none';
  maskedKey: string | null;
  liveVerified: boolean;
  keyScope: 'full' | 'send_only' | 'unknown';
  verifiedDomains: string[];
  verifiedAt?: string;
} {
  if (runtimeResendConfig?.apiKey) {
    return {
      apiKey: runtimeResendConfig.apiKey,
      configured: true,
      source: 'runtime',
      maskedKey: runtimeResendConfig.maskedKey,
      liveVerified: runtimeResendConfig.liveVerified,
      keyScope: runtimeResendConfig.keyScope,
      verifiedDomains: runtimeResendConfig.verifiedDomains,
      verifiedAt: runtimeResendConfig.verifiedAt,
    };
  }
  const envKey = process.env.RESEND_API_KEY?.trim() || '';
  if (envKey) {
    return {
      apiKey: envKey,
      configured: true,
      source: 'env',
      maskedKey: maskSecretKey(envKey),
      liveVerified: true,
      keyScope: 'unknown',
      verifiedDomains: [],
    };
  }
  return {
    apiKey: '',
    configured: false,
    source: 'none',
    maskedKey: null,
    liveVerified: false,
    keyScope: 'unknown',
    verifiedDomains: [],
  };
}

async function verifyResendApiKeyLive(apiKey: string): Promise<{
  ok: boolean;
  keyScope: 'full' | 'send_only' | 'unknown';
  verifiedDomains: string[];
  message: string;
}> {
  try {
    const resp = await fetch('https://api.resend.com/domains', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      data?: Array<{ name?: string; status?: string }>;
      message?: string;
      name?: string;
    };

    if (resp.ok) {
      const domains = Array.isArray(data.data)
        ? data.data
            .filter(
              (d) =>
                d &&
                typeof d.name === 'string' &&
                d.name.trim().length > 0 &&
                String(d.status || '').toLowerCase() === 'verified'
            )
            .map((d) => String(d.name).trim().toLowerCase())
        : [];

      return {
        ok: true,
        keyScope: 'full',
        verifiedDomains: domains,
        message:
          domains.length > 0
            ? `Resend API key verified live (${domains.length} verified sending domain${domains.length === 1 ? '' : 's'}: ${domains.join(', ')}).`
            : 'Resend API key verified live. No custom domain verified yet — use Resend Sandbox No-Reply (onboarding@resend.dev) for immediate testing, or verify your website domain in Resend.',
      };
    }

    const msg = String(data.message || '').trim();
    const lower = msg.toLowerCase();
    // Resend "Sending access" keys intentionally restrict GET /domains but are valid for POST /emails
    if (
      (resp.status === 401 || resp.status === 403) &&
      (lower.includes('restricted to only send') || lower.includes('only send emails'))
    ) {
      return {
        ok: true,
        keyScope: 'send_only',
        verifiedDomains: [],
        message:
          'Resend Sending-Access API key verified and connected. Use "Send Live Test Email" to verify delivery to your inbox.',
      };
    }

    return {
      ok: false,
      keyScope: 'unknown',
      verifiedDomains: [],
      message: msg || `Resend rejected this API key (HTTP ${resp.status}).`,
    };
  } catch {
    return {
      ok: false,
      keyScope: 'unknown',
      verifiedDomains: [],
      message: 'Unable to reach Resend API right now. Check your connection and try again.',
    };
  }
}

interface EmailTransportConfig {
  configured: boolean;
  provider: EmailTransportProvider;
  providerLabel: string;
  fromAddress: string;
  noReplyEmail: string;
  noReplyConfig: WebsiteNoReplyConfig;
}

function resolveMailTransport(_fallbackFrom?: string): EmailTransportConfig {
  const effectiveNoReply = normalizeWebsiteNoReplyConfig(serverNoReplyConfig);
  const formattedNoReplyFrom = buildFormattedFromHeader(effectiveNoReply);
  const effectiveNoReplyAddr = getEffectiveNoReplyEmail(effectiveNoReply);

  const resendState = getEffectiveResendState();
  if (resendState.configured) {
    return {
      configured: true,
      provider: 'resend',
      providerLabel:
        resendState.source === 'runtime'
          ? 'Resend API (Admin Connected · Website No-Reply)'
          : 'Resend HTTPS Mail API (Website No-Reply)',
      fromAddress: formattedNoReplyFrom,
      noReplyEmail: effectiveNoReplyAddr,
      noReplyConfig: effectiveNoReply,
    };
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '').trim();
  if (gmailUser && gmailPass) {
    const fromAddr =
      process.env.SMTP_FROM?.trim() || `${effectiveNoReply.fromName} <${gmailUser}>`;
    return {
      configured: true,
      provider: 'gmail',
      providerLabel: 'Gmail SMTP (App Password)',
      fromAddress: fromAddr,
      noReplyEmail: gmailUser,
      noReplyConfig: effectiveNoReply,
    };
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    const fromAddr = process.env.SMTP_FROM?.trim() || formattedNoReplyFrom;
    return {
      configured: true,
      provider: 'smtp',
      providerLabel: `Custom SMTP (${smtpHost})`,
      fromAddress: fromAddr,
      noReplyEmail: effectiveNoReplyAddr,
      noReplyConfig: effectiveNoReply,
    };
  }

  return {
    configured: false,
    provider: 'none',
    providerLabel: 'In-App Preview Archive (Connect Resend API for Live No-Reply Delivery)',
    fromAddress: formattedNoReplyFrom,
    noReplyEmail: effectiveNoReplyAddr,
    noReplyConfig: effectiveNoReply,
  };
}

function buildMailStatusPayload() {
  const transport = resolveMailTransport();
  const resendState = getEffectiveResendState();
  return {
    smtpConfigured: transport.configured,
    liveDeliveryEnabled: transport.configured,
    provider: transport.provider,
    providerLabel: transport.providerLabel,
    defaultRecipient: process.env.ALERT_ADMIN_EMAIL || ADMIN_EMAIL,
    fromAddress: transport.fromAddress,
    noReplyEmail: transport.noReplyEmail,
    noReplyConfig: transport.noReplyConfig,
    resend: {
      configured: resendState.configured,
      source: resendState.source,
      maskedKey: resendState.maskedKey,
      liveVerified: resendState.liveVerified,
      keyScope: resendState.keyScope,
      verifiedDomains: resendState.verifiedDomains,
      verifiedAt: resendState.verifiedAt,
    },
    scheduler: {
      active: dailySchedulerState.active,
      lastRunDate: dailySchedulerState.lastRunDate,
      lastStatus: dailySchedulerState.lastStatus,
      lastError: dailySchedulerState.lastError,
      lastRunAt: dailySchedulerState.lastRunAt,
    },
    supportedSecretOptions: [
      {
        id: 'resend',
        label: 'Resend API + Website No-Reply Setup (Recommended — Configure in Admin or Secrets)',
        keys: ['RESEND_API_KEY', 'RESEND_FROM (optional)'],
      },
      {
        id: 'gmail',
        label: 'Gmail App Password (Direct from Gmail)',
        keys: ['GMAIL_USER', 'GMAIL_APP_PASSWORD'],
      },
      {
        id: 'smtp',
        label: 'Custom SMTP Server',
        keys: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM (optional)'],
      },
    ],
  };
}

function isSmtpConfigured(): boolean {
  return resolveMailTransport().configured;
}

interface LiveEmailDispatchInput {
  to: string | string[];
  bcc?: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  fromFallback?: string;
}

type LiveEmailDispatchResult =
  | {
      ok: true;
      deliveryMode: 'resend' | 'gmail' | 'smtp';
      provider: EmailTransportProvider;
      messageId: string;
      fromAddress: string;
    }
  | {
      ok: false;
      configured: boolean;
      provider: EmailTransportProvider;
      error: string;
    };

async function sendLiveEmail(input: LiveEmailDispatchInput): Promise<LiveEmailDispatchResult> {
  const transport = resolveMailTransport(input.fromFallback);
  if (!transport.configured) {
    return {
      ok: false,
      configured: false,
      provider: 'none',
      error:
        'External mail service is not connected yet. Connect your Resend API key in Admin → Notifications & Email (or add RESEND_API_KEY in AI Studio Settings → Secrets).',
    };
  }

  const toList = Array.isArray(input.to) ? input.to : [input.to];
  const noReplyCfg = transport.noReplyConfig;
  const finalText = appendNoReplyNoticeText(input.text, noReplyCfg);
  const finalHtml = appendNoReplyNoticeHtml(input.html, noReplyCfg);

  // Determine Reply-To: explicit per-message replyTo (e.g. customer inquiry) takes precedence;
  // otherwise strict no-reply omits Reply-To, or optional studio replyToEmail is used.
  const effectiveReplyTo =
    input.replyTo && isValidEmail(input.replyTo)
      ? input.replyTo
      : !noReplyCfg.strictNoReply &&
        noReplyCfg.replyToEmail &&
        isValidEmail(noReplyCfg.replyToEmail)
      ? noReplyCfg.replyToEmail
      : undefined;

  const noReplyHeaders: Record<string, string> = noReplyCfg.strictNoReply
    ? {
        'Auto-Submitted': 'auto-generated',
        'X-Auto-Response-Suppress': 'All',
      }
    : {};

  if (transport.provider === 'resend') {
    const resendState = getEffectiveResendState();
    const resendKey = resendState.apiKey;
    try {
      const payload: Record<string, unknown> = {
        from: transport.fromAddress,
        to: toList,
        subject: input.subject,
        text: finalText,
        html: finalHtml,
      };
      if (input.bcc && input.bcc.length > 0) {
        payload.bcc = input.bcc;
      }
      if (effectiveReplyTo) {
        payload.reply_to = effectiveReplyTo;
      }
      if (Object.keys(noReplyHeaders).length > 0) {
        payload.headers = noReplyHeaders;
      }

      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12000),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        error?: { message?: string };
      };
      if (!resp.ok) {
        const rawMsg =
          data.message ||
          data.error?.message ||
          `Resend API rejected request (HTTP ${resp.status}).`;
        const friendlyMsg = isResendDomainVerificationError(rawMsg)
          ? `${rawMsg} Tip: Verify your website domain at resend.com/domains, or switch Website No-Reply Sender Mode to "Resend Built-In No-Reply (onboarding@resend.dev)" for instant admin testing.`
          : rawMsg;
        return { ok: false, configured: true, provider: 'resend', error: friendlyMsg };
      }
      return {
        ok: true,
        deliveryMode: 'resend',
        provider: 'resend',
        messageId: data.id || `resend-${Date.now()}`,
        fromAddress: transport.fromAddress,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Resend network error';
      return { ok: false, configured: true, provider: 'resend', error: errMsg };
    }
  }

  // Gmail App Password or Custom SMTP via Nodemailer
  try {
    const transporter =
      transport.provider === 'gmail'
        ? nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 465,
            secure: true,
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
            auth: {
              user: process.env.GMAIL_USER!.trim(),
              pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s+/g, '').trim(),
            },
          })
        : nodemailer.createTransport({
            host: process.env.SMTP_HOST!.trim(),
            port: Number(process.env.SMTP_PORT) || 587,
            secure: Number(process.env.SMTP_PORT) === 465,
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
            auth: {
              user: process.env.SMTP_USER!.trim(),
              pass: process.env.SMTP_PASS!.trim(),
            },
          });

    const info = await transporter.sendMail({
      from: transport.fromAddress,
      to: toList.join(', '),
      bcc: input.bcc && input.bcc.length > 0 ? input.bcc : undefined,
      replyTo: effectiveReplyTo,
      headers: Object.keys(noReplyHeaders).length > 0 ? noReplyHeaders : undefined,
      subject: input.subject,
      text: finalText,
      html: finalHtml,
    });

    return {
      ok: true,
      deliveryMode: transport.provider === 'gmail' ? 'gmail' : 'smtp',
      provider: transport.provider,
      messageId: info.messageId || `smtp-${Date.now()}`,
      fromAddress: transport.fromAddress,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'SMTP delivery failed';
    return {
      ok: false,
      configured: true,
      provider: transport.provider,
      error: `${transport.providerLabel} error: ${errMsg}`,
    };
  }
}

interface DailySchedulerState {
  active: boolean;
  lastRunDate: string | null;
  lastStatus: 'idle' | 'sent' | 'skipped_no_transport' | 'error';
  lastMessageId: string | null;
  lastError: string | null;
  lastRunAt: string | null;
}

const dailySchedulerState: DailySchedulerState = {
  active: true,
  lastRunDate: null,
  lastStatus: 'idle',
  lastMessageId: null,
  lastError: null,
  lastRunAt: null,
};

function buildServerDailyEditorialEmail(dateKey: string, appBaseUrl: string) {
  const cleanBase = appBaseUrl.replace(/\/$/, '');
  const subject = `[DAILY BRIEF] BELVARAW RAW FASHION HUB — Clothes, Bags, Shoes & Atelier Dispatch (${dateKey})`;
  const text = [
    `BELVARAW RAW FASHION HUB — AUTOMATED DAILY STUDIO DISPATCH (${dateKey})`,
    `============================================================`,
    `Your daily Belvaraw Raw Fashion Hub branded showcase covering Luxury Clothes, Sculpted Bags, Architectural Footwear & Accessories is ready for review and customer authorization.`,
    ``,
    `Open Admin Daily Branded Emails to review all 3 daily designs & broadcast to registered members:`,
    `${cleanBase}/admin/campaigns`,
    ``,
    `Shop Collections:`,
    `- All Products: ${cleanBase}/catalog`,
    `- Bags & Leather Goods: ${cleanBase}/catalog?category=Bags`,
    `- Shoes & Footwear: ${cleanBase}/catalog?category=Shoes`,
    `- Men & Women Ready-to-Wear: ${cleanBase}/catalog?category=Men`,
    ``,
    `Belvaraw Raw Fashion Hub · 14 Admiralty Way, Lekki Phase 1, Lagos, Nigeria`,
  ].join('\n');

  const dailyServerPalettes = [
    { name: 'Obsidian Monolith Edition', headerBg: '#0A0A0A', headerText: '#FFFFFF', accent: '#93C5FD', ctaBg: '#FFFFFF', ctaText: '#0A0A0A', pageBg: '#FFFFFF' },
    { name: 'Ivory Atelier Monograph', headerBg: '#F4EFE6', headerText: '#1C1917', accent: '#854D0E', ctaBg: '#1C1917', ctaText: '#FFFFFF', pageBg: '#FAF7F2' },
    { name: 'Slate Architect Runway', headerBg: '#0F172A', headerText: '#FFFFFF', accent: '#38BDF8', ctaBg: '#FFFFFF', ctaText: '#0F172A', pageBg: '#F8FAFC' },
    { name: 'Sandstone Studio Journal', headerBg: '#18181B', headerText: '#FAF8F5', accent: '#F59E0B', ctaBg: '#FAF8F5', ctaText: '#18181B', pageBg: '#FAF8F5' },
  ];
  const dayNum = Number(dateKey.replace(/\D/g, '')) || 1;
  const palette = dailyServerPalettes[dayNum % dailyServerPalettes.length];

  const html = `<!doctype html>
<html lang="en" data-belvaraw-fullscreen="true" data-belvaraw-date="${escapeHtml(dateKey)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
    <style>
      html, body { margin:0 !important; padding:0 !important; width:100% !important; background:${palette.pageBg}; }
      * { box-sizing:border-box; }
      @media only screen and (max-width: 760px) {
        .bf-grid-4 { grid-template-columns:1fr 1fr !important; }
      }
      @media only screen and (max-width: 520px) {
        .bf-grid-4 { grid-template-columns:1fr !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;width:100%;background:${palette.pageBg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0A0A0A;">
    <div style="width:100%;max-width:100%;margin:0;background:${palette.pageBg};">
      <header style="width:100%;background:${palette.headerBg};color:${palette.headerText};padding:clamp(28px,4vw,56px) clamp(18px,4vw,52px);">
        <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:${palette.accent};">
          BELVARAW RAW FASHION HUB &middot; ${escapeHtml(palette.name.toUpperCase())} &middot; ${escapeHtml(dateKey)}
        </p>
        <h1 style="margin:0 0 12px;font-size:clamp(24px,3.2vw,40px);line-height:1.15;font-weight:700;letter-spacing:-0.01em;color:${palette.headerText};">
          Today&rsquo;s Freshly Rebranded Clothes, Bags &amp; Shoes Editions Are Ready
        </h1>
        <p style="margin:0 0 22px;max-width:780px;font-size:15px;line-height:1.65;color:${palette.headerText};opacity:0.84;">
          Your daily Belvaraw Raw Fashion Hub editorial showcase has been rebranded automatically with store product photography. Review all daily editions and authorize broadcast to registered shoppers.
        </p>
        <a href="${escapeHtml(cleanBase)}/admin/campaigns" style="display:inline-block;background:${palette.ctaBg};color:${palette.ctaText};text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 26px;">
          Open Admin &amp; Review Today&rsquo;s 3 Branded Emails &rarr;
        </a>
      </header>
      <main style="width:100%;padding:clamp(20px,4vw,44px) clamp(18px,4vw,52px);">
        <div class="bf-grid-4" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;width:100%;">
          <a href="${escapeHtml(cleanBase)}/catalog" style="display:block;text-decoration:none;border:1px solid #E4E4E7;background:#FFFFFF;overflow:hidden;">
            <img src="${escapeHtml(cleanBase)}/src/assets/images/rfh_product_croc_shirt_1796351348704.jpg" alt="Belvaraw Ready-to-Wear Clothes" style="display:block;width:100%;height:260px;object-fit:cover;border:0;" />
            <div style="padding:14px;">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;">READY-TO-WEAR</p>
              <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#0A0A0A;">Architectural Clothes &amp; Sets</p>
              <span style="font-size:12px;color:#0A0A0A;font-weight:600;text-decoration:underline;">Explore Apparel &rarr;</span>
            </div>
          </a>
          <a href="${escapeHtml(cleanBase)}/catalog?category=Bags" style="display:block;text-decoration:none;border:1px solid #E4E4E7;background:#FFFFFF;overflow:hidden;">
            <img src="${escapeHtml(cleanBase)}/src/assets/images/belvaraw_croc_tote_bag_1796469038513.jpg" alt="Belvaraw Structured Leather Bags" style="display:block;width:100%;height:260px;object-fit:cover;border:0;" />
            <div style="padding:14px;">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;">LEATHER GOODS</p>
              <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#0A0A0A;">Belvaraw Structured Bags</p>
              <span style="font-size:12px;color:#0A0A0A;font-weight:600;text-decoration:underline;">Shop Bags &rarr;</span>
            </div>
          </a>
          <a href="${escapeHtml(cleanBase)}/catalog?category=Shoes" style="display:block;text-decoration:none;border:1px solid #E4E4E7;background:#FFFFFF;overflow:hidden;">
            <img src="${escapeHtml(cleanBase)}/src/assets/images/belvaraw_combat_boot_1796469041027.jpg" alt="Belvaraw Sculpted Shoes and Footwear" style="display:block;width:100%;height:260px;object-fit:cover;border:0;" />
            <div style="padding:14px;">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;">FOOTWEAR</p>
              <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#0A0A0A;">Sculpted Boots &amp; Runners</p>
              <span style="font-size:12px;color:#0A0A0A;font-weight:600;text-decoration:underline;">Shop Shoes &rarr;</span>
            </div>
          </a>
          <a href="${escapeHtml(cleanBase)}/catalog?category=Accessories" style="display:block;text-decoration:none;border:1px solid #E4E4E7;background:#FFFFFF;overflow:hidden;">
            <img src="https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=85" alt="Belvaraw Accessories and Headwear" style="display:block;width:100%;height:260px;object-fit:cover;border:0;" />
            <div style="padding:14px;">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;">ACCESSORIES</p>
              <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#0A0A0A;">Headwear &amp; Finishing Pieces</p>
              <span style="font-size:12px;color:#0A0A0A;font-weight:600;text-decoration:underline;">Shop Accessories &rarr;</span>
            </div>
          </a>
        </div>
      </main>
      <footer style="width:100%;background:#0A0A0A;color:#A1A1AA;padding:24px clamp(18px,4vw,52px);font-size:12px;">
        Belvaraw Raw Fashion Hub &middot; 14 Admiralty Way, Lekki Phase 1, Lagos, Nigeria &middot; Automated Daily Rebranded Dispatch
      </footer>
    </div>
  </body>
</html>`.trim();

  return { subject, text, html };
}

async function runServerDailyEmailCheck() {
  const todayKey = new Date().toISOString().slice(0, 10);
  if (dailySchedulerState.lastRunDate === todayKey && dailySchedulerState.lastStatus === 'sent') {
    return;
  }

  const transport = resolveMailTransport();
  dailySchedulerState.lastRunAt = new Date().toISOString();
  if (!transport.configured) {
    dailySchedulerState.lastStatus = 'skipped_no_transport';
    dailySchedulerState.lastError = null;
    return;
  }

  const adminRecipient = process.env.ALERT_ADMIN_EMAIL?.trim() || ADMIN_EMAIL;
  const appBaseUrl = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
  const { subject, text, html } = buildServerDailyEditorialEmail(todayKey, appBaseUrl);

  const result = await sendLiveEmail({
    to: adminRecipient,
    subject,
    text,
    html,
  });

  if (result.ok) {
    dailySchedulerState.lastRunDate = todayKey;
    dailySchedulerState.lastStatus = 'sent';
    dailySchedulerState.lastMessageId = result.messageId;
    dailySchedulerState.lastError = null;
  } else {
    dailySchedulerState.lastStatus = 'error';
    dailySchedulerState.lastError = result.error;
  }
}

interface EmailStoreContact {
  studioAddress: string;
  cityCountry: string;
  email: string;
  phone: string;
  whatsapp: string;
  businessHours: string;
  websiteUrl: string;
}

function resolveRequestWebsiteUrl(req?: express.Request): string {
  if (req) {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const sanitizedOrigin = sanitizeWebsiteUrl(originHeader);
    if (sanitizedOrigin) return sanitizedOrigin;

    const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
    if (refererHeader) {
      try {
        const refOrigin = sanitizeWebsiteUrl(new URL(refererHeader).origin);
        if (refOrigin) return refOrigin;
      } catch {
        // ignore invalid referer
      }
    }

    const fwdHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : req.get('host')?.trim() || '';
    const fwdProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol || 'https';
    if (fwdHost) {
      const candidate = sanitizeWebsiteUrl(`${fwdProto}://${fwdHost}`);
      if (candidate) return candidate;
    }
  }
  return resolveLiveWebsiteUrl({
    envUrl: process.env.APP_URL || process.env.SHARED_APP_URL || process.env.SITE_URL,
  });
}

function extractStoreContact(raw: unknown, req?: express.Request): EmailStoreContact {
  const c = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const websiteUrl = resolveLiveWebsiteUrl({
    explicitWebsiteUrl: typeof c.websiteUrl === 'string' ? c.websiteUrl : undefined,
    runtimeOrigin: resolveRequestWebsiteUrl(req),
    envUrl: process.env.APP_URL || process.env.SHARED_APP_URL || process.env.SITE_URL,
  });
  return {
    studioAddress:
      typeof c.studioAddress === 'string' && c.studioAddress.trim()
        ? c.studioAddress.trim().slice(0, 180)
        : '14 Admiralty Way, Lekki Phase 1',
    cityCountry:
      typeof c.cityCountry === 'string' && c.cityCountry.trim()
        ? c.cityCountry.trim().slice(0, 120)
        : 'Lagos, Nigeria',
    email:
      typeof c.email === 'string' && c.email.trim()
        ? c.email.trim().slice(0, 254)
        : 'rawmarket360@gmail.com',
    phone:
      typeof c.phone === 'string' && c.phone.trim()
        ? c.phone.trim().slice(0, 48)
        : '+234 809 555 0194',
    whatsapp:
      typeof c.whatsapp === 'string' && c.whatsapp.trim()
        ? c.whatsapp.trim().slice(0, 48)
        : '+234 809 555 0194',
    businessHours:
      typeof c.businessHours === 'string' && c.businessHours.trim()
        ? c.businessHours.trim().slice(0, 120)
        : 'Mon – Sat · 9:00 AM – 7:00 PM WAT',
    websiteUrl,
  };
}

function buildContactFooterText(contact: EmailStoreContact): string {
  return [
    `--------------------------------------------------`,
    `Belvaraw Raw Fashion Hub · ${contact.studioAddress}, ${contact.cityCountry}`,
    `Official Website: ${contact.websiteUrl}`,
    `Contact Us Email: ${contact.email} | Phone: ${contact.phone} | WhatsApp: ${contact.whatsapp}`,
    `Hours: ${contact.businessHours}`,
  ].join('\n');
}

function buildContactFooterHtml(contact: EmailStoreContact): string {
  return `
    <div style="margin-top:22px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.65;color:#475569;">
      <p style="margin:0 0 4px;"><strong style="color:#0A0A0A;">Official Website:</strong> <a href="${escapeHtml(contact.websiteUrl)}" style="color:#1D4ED8;text-decoration:underline;font-weight:600;">${escapeHtml(contact.websiteUrl)}</a></p>
      <p style="margin:0 0 4px;"><strong style="color:#0A0A0A;">Contact Us Email:</strong> <a href="mailto:${escapeHtml(contact.email)}" style="color:#1D4ED8;text-decoration:underline;font-weight:600;">${escapeHtml(contact.email)}</a> &middot; ${escapeHtml(contact.phone)} &middot; WhatsApp ${escapeHtml(contact.whatsapp)}</p>
      <p style="margin:0 0 4px;"><strong style="color:#0A0A0A;">Flagship Studio:</strong> ${escapeHtml(contact.studioAddress)}, ${escapeHtml(contact.cityCountry)}</p>
      <p style="margin:0;color:#64748B;">${escapeHtml(contact.businessHours)}</p>
    </div>
  `.trim();
}

interface LowStockPayload {
  recipientEmail: string;
  productId: string;
  sku: string;
  productName: string;
  category: string;
  currentStock: number;
  threshold: number;
  unitPrice: number;
  sizeBreakdown: Record<string, number>;
  triggerSource: 'checkout' | 'admin_adjustment' | 'manual_test';
  storeContact: EmailStoreContact;
}

function validateLowStockPayload(
  body: unknown,
  req?: express.Request
): { valid: true; data: LowStockPayload } | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request body' };
  }
  const b = body as Record<string, unknown>;
  const recipientEmail = typeof b.recipientEmail === 'string' ? b.recipientEmail.trim() : '';
  const productId = typeof b.productId === 'string' ? b.productId.trim() : '';
  const sku = typeof b.sku === 'string' ? b.sku.trim() : '';
  const productName = typeof b.productName === 'string' ? b.productName.trim() : '';
  const category = typeof b.category === 'string' ? b.category.trim() : 'Apparel';
  const currentStock = Number(b.currentStock);
  const threshold = Number(b.threshold);
  const unitPrice = Number(b.unitPrice);
  const triggerSource = b.triggerSource;

  if (!isValidEmail(recipientEmail)) {
    return { valid: false, error: 'A valid recipient email address is required.' };
  }
  if (!productId || productId.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
    return { valid: false, error: 'Invalid product identifier.' };
  }
  if (!sku || sku.length > 64) {
    return { valid: false, error: 'Invalid SKU.' };
  }
  if (!productName || productName.length > 160) {
    return { valid: false, error: 'Invalid product name.' };
  }
  if (!Number.isFinite(currentStock) || currentStock < 0 || currentStock > 100_000) {
    return { valid: false, error: 'Invalid current stock value.' };
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 10_000) {
    return { valid: false, error: 'Invalid threshold value.' };
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1_000_000) {
    return { valid: false, error: 'Invalid unit price.' };
  }
  if (triggerSource !== 'checkout' && triggerSource !== 'admin_adjustment' && triggerSource !== 'manual_test') {
    return { valid: false, error: 'Invalid trigger source.' };
  }

  const rawBreakdown = b.sizeBreakdown && typeof b.sizeBreakdown === 'object' ? (b.sizeBreakdown as Record<string, unknown>) : {};
  const sizeBreakdown: Record<string, number> = {};
  for (const [key, val] of Object.entries(rawBreakdown).slice(0, 12)) {
    const cleanKey = key.slice(0, 12);
    const num = Number(val);
    if (Number.isFinite(num) && num >= 0) {
      sizeBreakdown[cleanKey] = Math.floor(num);
    }
  }

  return {
    valid: true,
    data: {
      recipientEmail,
      productId,
      sku,
      productName,
      category: category.slice(0, 64),
      currentStock: Math.floor(currentStock),
      threshold: Math.floor(threshold),
      unitPrice,
      sizeBreakdown,
      triggerSource,
      storeContact: extractStoreContact(b.storeContact, req),
    },
  };
}

function buildAlertEmailContent(data: LowStockPayload) {
  const severity = data.currentStock === 0 ? 'OUT OF STOCK' : 'LOW STOCK';
  const subject = `[Belvaraw Raw Fashion Hub] ${severity}: ${data.productName} (${data.sku}) — ${data.currentStock} unit${data.currentStock === 1 ? '' : 's'} remaining`;

  const sizeLines = Object.entries(data.sizeBreakdown)
    .map(([sz, qty]) => `${sz}: ${qty}`)
    .join(' | ');

  const textBody = [
    `BELVARAW RAW FASHION HUB — AUTOMATED INVENTORY ALERT`,
    `--------------------------------------------------`,
    `Severity: ${severity}`,
    `Product: ${data.productName}`,
    `SKU: ${data.sku}`,
    `Category: ${data.category}`,
    `Remaining Stock: ${data.currentStock} unit(s) (Threshold: ${data.threshold})`,
    `Unit Price: $${data.unitPrice.toFixed(2)}`,
    `Size Breakdown: ${sizeLines || 'Standard'}`,
    `Triggered By: ${data.triggerSource.replace('_', ' ')}`,
    `Timestamp: ${new Date().toISOString()}`,
    `Log in to the Belvaraw Raw Fashion Hub Admin Console to restock this SKU.`,
    buildContactFooterText(data.storeContact),
  ].join('\n');

  const safeRows = Object.entries(data.sizeBreakdown)
    .map(
      ([sz, qty]) =>
        `<tr><td style="padding:6px 10px;border:1px solid #e5e5e5;font-family:monospace;">${escapeHtml(sz)}</td><td style="padding:6px 10px;border:1px solid #e5e5e5;text-align:right;font-family:monospace;">${qty}</td></tr>`
    )
    .join('');

  const htmlBody = `
    <div style="font-family:Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;color:#111111;border:1px solid #e5e5e5;padding:28px;background:#FFFFFF;">
      <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;font-weight:700;margin:0 0 8px;">Belvaraw Raw Fashion Hub · Inventory Control</p>
      <h2 style="margin:0 0 16px;font-size:20px;font-weight:600;">${escapeHtml(severity)} Alert: ${escapeHtml(data.productName)}</h2>
      <p style="font-size:14px;line-height:1.6;margin:0 0 18px;">
        SKU <strong>${escapeHtml(data.sku)}</strong> (${escapeHtml(data.category)}) currently has
        <strong>${data.currentStock}</strong> unit(s) remaining, which is at or below your configured alert threshold of
        <strong>${data.threshold}</strong>.
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
        <thead>
          <tr style="background:#f6f6f6;">
            <th style="text-align:left;padding:8px 10px;border:1px solid #e5e5e5;">Size</th>
            <th style="text-align:right;padding:8px 10px;border:1px solid #e5e5e5;">Remaining Units</th>
          </tr>
        </thead>
        <tbody>${safeRows}</tbody>
      </table>
      <p style="font-size:12px;color:#666666;margin:0;">
        Retail Value: $${data.unitPrice.toFixed(2)} · Triggered via ${escapeHtml(data.triggerSource.replace('_', ' '))}
      </p>
      ${buildContactFooterHtml(data.storeContact)}
    </div>
  `.trim();

  return { severity, subject, textBody, htmlBody };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/alerts/status', (_req, res) => {
    res.json(buildMailStatusPayload());
  });

  // Verified Admin endpoint to configure Resend API service + Website No-Reply Email Setup
  app.post('/api/mail/resend/configure', async (req, res) => {
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminAuth.ok) {
      return res.status(adminAuth.status).json({
        ok: false,
        requiresAdminAuth: true,
        error: adminAuth.error,
      });
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const hasNoReplyPatch = Boolean(body.noReplyConfig && typeof body.noReplyConfig === 'object');

    let nextNoReply = serverNoReplyConfig;
    if (hasNoReplyPatch) {
      const rawPatch = body.noReplyConfig as Record<string, unknown>;
      const mode = rawPatch.mode === 'resend_sandbox' ? 'resend_sandbox' : 'custom_noreply';
      if (mode === 'custom_noreply' && typeof rawPatch.noReplyEmail === 'string') {
        const emailCheck = validateNoReplyEmailAddress(rawPatch.noReplyEmail);
        if (!emailCheck.valid) {
          return res.status(400).json({ ok: false, error: emailCheck.error });
        }
      }
      if (typeof rawPatch.replyToEmail === 'string' && rawPatch.replyToEmail.trim()) {
        const replyCheck = validateNoReplyEmailAddress(rawPatch.replyToEmail);
        if (!replyCheck.valid) {
          return res.status(400).json({
            ok: false,
            error: `Reply-To address is invalid: ${replyCheck.error}`,
          });
        }
      }
      nextNoReply = normalizeWebsiteNoReplyConfig({
        ...serverNoReplyConfig,
        ...rawPatch,
      });
    }

    let verificationMessage = 'Website no-reply email settings updated.';

    if (rawApiKey) {
      const keyCheck = validateResendApiKeyFormat(rawApiKey);
      if (!keyCheck.valid) {
        return res.status(400).json({ ok: false, error: keyCheck.error });
      }

      const liveCheck = await verifyResendApiKeyLive(keyCheck.normalized);
      if (!liveCheck.ok) {
        return res.status(400).json({ ok: false, error: liveCheck.message });
      }

      runtimeResendConfig = {
        apiKey: keyCheck.normalized,
        maskedKey: maskSecretKey(keyCheck.normalized),
        liveVerified: true,
        keyScope: liveCheck.keyScope,
        verifiedDomains: liveCheck.verifiedDomains,
        verifiedAt: new Date().toISOString(),
      };
      verificationMessage = liveCheck.message;
    }

    if (hasNoReplyPatch) {
      serverNoReplyConfig = nextNoReply;
    }

    // Trigger daily scheduler check if Resend just became live and today's brief hasn't sent yet
    if (isSmtpConfigured() && dailySchedulerState.lastStatus !== 'sent') {
      void runServerDailyEmailCheck().catch(() => {});
    }

    return res.json({
      ok: true,
      message: verificationMessage,
      status: buildMailStatusPayload(),
    });
  });

  // Verified Admin endpoint to disconnect runtime-entered Resend API key from server memory
  app.post('/api/mail/resend/disconnect', async (req, res) => {
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminAuth.ok) {
      return res.status(adminAuth.status).json({
        ok: false,
        requiresAdminAuth: true,
        error: adminAuth.error,
      });
    }

    runtimeResendConfig = null;
    const status = buildMailStatusPayload();
    return res.json({
      ok: true,
      message:
        status.resend.source === 'env'
          ? 'Admin session Resend key cleared. Server is still using RESEND_API_KEY from AI Studio Settings → Secrets.'
          : 'Resend API key disconnected from server memory.',
      status,
    });
  });

  app.post('/api/alerts/test-connection', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const recipientEmail =
      typeof body.recipientEmail === 'string' && isValidEmail(body.recipientEmail.trim())
        ? body.recipientEmail.trim()
        : process.env.ALERT_ADMIN_EMAIL?.trim() || ADMIN_EMAIL;

    const transport = resolveMailTransport();
    if (!transport.configured) {
      return res.json({
        ok: false,
        configured: false,
        provider: 'none',
        providerLabel: transport.providerLabel,
        fromAddress: transport.fromAddress,
        recipientEmail,
        error:
          'No live email service is connected yet. Enter your Resend API key in the Resend API Setup card (or add RESEND_API_KEY in AI Studio → Settings → Secrets).',
      });
    }

    const storeContact = extractStoreContact(body.storeContact, req);
    const appBaseUrl = storeContact.websiteUrl;
    const nowIso = new Date().toISOString();
    const result = await sendLiveEmail({
      to: recipientEmail,
      subject: '[VERIFIED] Belvaraw Raw Fashion Hub — Live No-Reply Email Delivery Test',
      text: [
        'BELVARAW RAW FASHION HUB — LIVE WEBSITE NO-REPLY VERIFICATION',
        `Sender (From): ${transport.fromAddress}`,
        `Provider: ${transport.providerLabel}`,
        `Recipient: ${recipientEmail}`,
        `Timestamp: ${nowIso}`,
        `Your daily branded emails (clothes, bags, shoes & accessories) and admin alerts are now delivering live via your website no-reply email setup.`,
        `Admin Dashboard: ${appBaseUrl}/admin`,
        '',
        buildContactFooterText(storeContact),
      ].join('\n'),
      html: `
        <div style="font-family:Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;color:#111111;border:1px solid #E4E4E7;background:#FFFFFF;">
          <div style="background:#0A0A0A;color:#FFFFFF;padding:24px 28px;">
            <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#93C5FD;">BELVARAW RAW FASHION HUB</p>
            <h2 style="margin:0;font-size:20px;">Live No-Reply Delivery Verified</h2>
          </div>
          <div style="padding:24px 28px;font-size:14px;line-height:1.6;color:#334155;">
            <p style="margin:0 0 12px;">Your website no-reply email service is connected and actively delivering messages to <strong>${escapeHtml(recipientEmail)}</strong>.</p>
            <p style="margin:0 0 8px;font-size:12px;color:#475569;">Website Sender: <strong>${escapeHtml(transport.fromAddress)}</strong></p>
            <p style="margin:0 0 16px;font-size:12px;color:#64748B;">Active Provider: <strong>${escapeHtml(transport.providerLabel)}</strong> &middot; Tested at ${escapeHtml(nowIso)}</p>
            <a href="${escapeHtml(appBaseUrl)}/admin/campaigns" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;padding:10px 18px;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">Open Admin Campaigns &rarr;</a>
            ${buildContactFooterHtml(storeContact)}
          </div>
        </div>
      `.trim(),
    });

    if (!result.ok) {
      return res.status(502).json({
        ok: false,
        configured: true,
        provider: result.provider,
        providerLabel: transport.providerLabel,
        fromAddress: transport.fromAddress,
        recipientEmail,
        error: result.error,
      });
    }

    return res.json({
      ok: true,
      configured: true,
      deliveryMode: result.deliveryMode,
      provider: result.provider,
      providerLabel: transport.providerLabel,
      fromAddress: result.fromAddress,
      messageId: result.messageId,
      recipientEmail,
      sentAt: nowIso,
    });
  });

  app.get('/api/payments/status', (_req, res) => {
    const paystack = getEffectiveServerSecret('paystack');
    const flutterwave = getEffectiveServerSecret('flutterwave');
    const stripe = getEffectiveServerSecret('stripe');
    const paypal = getEffectiveServerSecret('paypal');

    res.json({
      serverSecrets: {
        paystack: Boolean(paystack.secretKey),
        flutterwave: Boolean(flutterwave.secretKey),
        stripe: Boolean(stripe.secretKey),
        paypal: Boolean(paypal.secretKey),
        bank_transfer: true,
        cod: true,
      },
      secretMeta: {
        paystack: { source: paystack.source, maskedKey: paystack.maskedKey, liveVerified: paystack.liveVerified },
        flutterwave: { source: flutterwave.source, maskedKey: flutterwave.maskedKey, liveVerified: flutterwave.liveVerified },
        stripe: { source: stripe.source, maskedKey: stripe.maskedKey, liveVerified: stripe.liveVerified },
        paypal: { source: paypal.source, maskedKey: paypal.maskedKey, liveVerified: paypal.liveVerified },
      },
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/payments/verify', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
    const mode = body.mode === 'live' ? 'live' : 'test';
    const publicKey = typeof body.publicKey === 'string' ? body.publicKey.trim() : '';
    const secretKeyInput = typeof body.secretKey === 'string' ? body.secretKey.trim() : '';
    const merchantLabel = typeof body.merchantLabel === 'string' ? body.merchantLabel.trim() : '';
    const saveRuntimeSecret = body.saveRuntimeSecret !== false;

    const allowedProviders = new Set<PaymentProviderId>([
      'paystack',
      'flutterwave',
      'stripe',
      'paypal',
      'bank_transfer',
      'cod',
    ]);
    if (!allowedProviders.has(providerId as PaymentProviderId)) {
      return res.status(400).json({ ok: false, error: 'Unsupported payment provider.' });
    }

    const typedProviderId = providerId as PaymentProviderId;

    // Validate key formats & ensure secret keys are never entered in public key field
    const formatCheck = validateProviderApiKeys({
      providerId: typedProviderId,
      mode,
      publicKey,
      secretKey: secretKeyInput || undefined,
    });
    if (!formatCheck.ok) {
      return res.status(400).json({ ok: false, error: formatCheck.error });
    }

    // Bank Transfer and COD are non-API local settlement providers
    if (typedProviderId === 'bank_transfer' || typedProviderId === 'cod') {
      return res.json({
        ok: true,
        providerId: typedProviderId,
        mode,
        merchantLabel: merchantLabel.slice(0, 120),
        serverSecretReady: true,
        liveVerified: true,
        verifiedAt: new Date().toISOString(),
        message: `${typedProviderId === 'bank_transfer' ? 'Direct Bank Transfer' : 'Cash on Delivery'} is configured and ready for checkout.`,
      });
    }

    // API Gateway providers require verified Admin auth for live API verification & secret storage
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminAuth.ok) {
      return res.status(adminAuth.status).json({
        ok: false,
        requiresAdminAuth: true,
        error: adminAuth.error,
      });
    }

    const apiProvider = typedProviderId as ApiGatewayId;
    const existingSecret = getEffectiveServerSecret(apiProvider);
    const effectiveSecret = secretKeyInput || existingSecret.secretKey;

    if (!effectiveSecret) {
      return res.status(400).json({
        ok: false,
        error: `Enter your ${apiProvider} Secret API Key (or add it to server Secrets) to verify real-time gateway connectivity.`,
      });
    }

    // Perform real-time live verification against the official gateway REST API
    const liveCheck = await verifyGatewayWithOfficialApi({
      providerId: apiProvider,
      mode,
      publicKey,
      secretKey: effectiveSecret,
    });

    if (!liveCheck.ok) {
      return res.status(400).json({
        ok: false,
        providerId: apiProvider,
        liveVerified: false,
        error: liveCheck.message,
      });
    }

    const verifiedAt = new Date().toISOString();
    const maskedKey = maskSecretKey(effectiveSecret);
    if (secretKeyInput && saveRuntimeSecret) {
      runtimeGatewaySecrets.set(apiProvider, {
        secretKey: secretKeyInput,
        publicKey,
        mode,
        maskedKey,
        verifiedAt,
        liveVerified: true,
      });
    }

    return res.json({
      ok: true,
      providerId: apiProvider,
      mode,
      merchantLabel: merchantLabel.slice(0, 120),
      serverSecretReady: true,
      liveVerified: true,
      maskedKey,
      source: secretKeyInput ? 'runtime' : existingSecret.source,
      verifiedAt,
      message: liveCheck.message,
    });
  });

  app.post('/api/payments/disconnect', async (req, res) => {
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminAuth.ok) {
      return res.status(adminAuth.status).json({ ok: false, error: adminAuth.error });
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
    if (
      providerId === 'paystack' ||
      providerId === 'flutterwave' ||
      providerId === 'stripe' ||
      providerId === 'paypal'
    ) {
      runtimeGatewaySecrets.delete(providerId);
    }
    return res.json({ ok: true });
  });

  // Real-time checkout payment session initialization for connected API gateways
  app.post('/api/payments/initialize', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
    const currency = typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : 'NGN';
    const amountMinor = Number(body.amountMinor);
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : 'Belvaraw Raw Fashion Hub Client';
    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim().slice(0, 32) : `RFH-${Date.now()}`;
    const mode = body.mode === 'live' ? 'live' : 'test';

    if (
      providerId !== 'paystack' &&
      providerId !== 'flutterwave' &&
      providerId !== 'stripe' &&
      providerId !== 'paypal'
    ) {
      return res.status(400).json({ ok: false, error: 'Unsupported API payment provider.' });
    }
    if (!isValidEmail(customerEmail)) {
      return res.status(400).json({ ok: false, error: 'Valid customer email is required to initialize payment.' });
    }
    if (!Number.isFinite(amountMinor) || amountMinor <= 0 || amountMinor > 500_000_000) {
      return res.status(400).json({ ok: false, error: 'Invalid payment amount.' });
    }

    const secretState = getEffectiveServerSecret(providerId);
    if (!secretState.secretKey) {
      return res.status(400).json({
        ok: false,
        error: `${providerId} server secret key is not connected yet. Connect it in Admin → Payment Methods before taking live payments.`,
      });
    }

    const appBaseUrl = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
    const callbackUrl = `${appBaseUrl}/store?payment_ref=${encodeURIComponent(orderNumber)}`;

    try {
      if (providerId === 'paystack') {
        const resp = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretState.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: customerEmail,
            amount: Math.round(amountMinor),
            currency,
            reference: `${orderNumber}-${Date.now().toString(36)}`,
            callback_url: callbackUrl,
          }),
          signal: AbortSignal.timeout(10000),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; reference?: string };
        };
        if (resp.ok && data.status && data.data?.authorization_url) {
          return res.json({
            ok: true,
            providerId,
            checkoutUrl: data.data.authorization_url,
            reference: data.data.reference,
          });
        }
        return res.status(400).json({
          ok: false,
          error: data.message || 'Paystack could not initialize checkout transaction.',
        });
      }

      if (providerId === 'flutterwave') {
        const txRef = `${orderNumber}-${Date.now().toString(36)}`;
        const resp = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretState.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: txRef,
            amount: Number((amountMinor / 100).toFixed(2)),
            currency,
            redirect_url: callbackUrl,
            customer: { email: customerEmail, name: customerName },
            customizations: { title: 'Belvaraw Raw Fashion Hub', description: `Order ${orderNumber}` },
          }),
          signal: AbortSignal.timeout(10000),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          status?: string;
          message?: string;
          data?: { link?: string };
        };
        if (resp.ok && data.status === 'success' && data.data?.link) {
          return res.json({ ok: true, providerId, checkoutUrl: data.data.link, reference: txRef });
        }
        return res.status(400).json({
          ok: false,
          error: data.message || 'Flutterwave could not initialize payment.',
        });
      }

      if (providerId === 'stripe') {
        const params = new URLSearchParams();
        params.set('mode', 'payment');
        params.set('success_url', callbackUrl);
        params.set('cancel_url', `${appBaseUrl}/store`);
        params.set('customer_email', customerEmail);
        params.set('line_items[0][price_data][currency]', currency.toLowerCase());
        params.set('line_items[0][price_data][unit_amount]', String(Math.round(amountMinor)));
        params.set('line_items[0][price_data][product_data][name]', `Belvaraw Raw Fashion Hub Order ${orderNumber}`);
        params.set('line_items[0][quantity]', '1');

        const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretState.secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
          signal: AbortSignal.timeout(10000),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          id?: string;
          url?: string;
          error?: { message?: string };
        };
        if (resp.ok && data.url) {
          return res.json({ ok: true, providerId, checkoutUrl: data.url, reference: data.id });
        }
        return res.status(400).json({
          ok: false,
          error: data.error?.message || 'Stripe could not create a checkout session.',
        });
      }

      // PayPal Orders v2
      const paypalBase = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
      const clientId = secretState.publicKey || process.env.PAYPAL_CLIENT_ID || '';
      const tokenRes = await fetch(`${paypalBase}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${clientId}:${secretState.secretKey}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
        signal: AbortSignal.timeout(10000),
      });
      const tokenData = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        return res.status(400).json({ ok: false, error: 'PayPal authentication failed.' });
      }
      const orderRes = await fetch(`${paypalBase}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [
            {
              reference_id: orderNumber,
              amount: {
                currency_code: currency === 'NGN' ? 'USD' : currency,
                value: (amountMinor / 100).toFixed(2),
              },
            },
          ],
          application_context: {
            return_url: callbackUrl,
            cancel_url: `${appBaseUrl}/store`,
          },
        }),
        signal: AbortSignal.timeout(10000),
      });
      const orderData = (await orderRes.json().catch(() => ({}))) as {
        id?: string;
        links?: Array<{ rel?: string; href?: string }>;
        message?: string;
      };
      const approveUrl = orderData.links?.find((l) => l.rel === 'approve')?.href;
      if (orderRes.ok && approveUrl) {
        return res.json({ ok: true, providerId, checkoutUrl: approveUrl, reference: orderData.id });
      }
      return res.status(400).json({
        ok: false,
        error: orderData.message || 'PayPal could not create checkout order.',
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: `Could not reach ${providerId} checkout API right now.`,
      });
    }
  });

  app.post('/api/alerts/admin-notify', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim() : '';
    const category =
      body.category === 'transaction' || body.category === 'activity' || body.category === 'test'
        ? body.category
        : 'activity';
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
    const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 1200) : '';
    const actor = typeof body.actor === 'string' ? body.actor.trim().slice(0, 120) : 'Storefront';
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!isValidEmail(recipientEmail)) {
      return res.status(400).json({ ok: false, error: 'A valid admin notification email is required.' });
    }
    if (!title || !summary) {
      return res.status(400).json({ ok: false, error: 'Notification title and summary are required.' });
    }

    const rateKey = `admin:${category}:${recipientEmail}:${title.slice(0, 48)}`;
    const now = Date.now();
    const lastSent = recentDispatches.get(rateKey) || 0;
    if (category !== 'test' && category !== 'transaction' && now - lastSent < 8000) {
      return res.json({
        ok: true,
        deduplicated: true,
        deliveryMode: isSmtpConfigured() ? 'smtp' : 'preview_queue',
      });
    }
    recentDispatches.set(rateKey, now);

    const badge =
      category === 'transaction'
        ? 'TRANSACTION'
        : category === 'test'
        ? 'TEST NOTIFICATION'
        : 'STORE ACTIVITY';
    const subject = `[Belvaraw Raw Fashion Hub] ${badge}: ${title}`;
    const textBody = [
      `BELVARAW RAW FASHION HUB — ADMIN ${badge} NOTIFICATION`,
      `--------------------------------------------------`,
      `Event: ${title}`,
      `Actor: ${actor}`,
      `Details: ${summary}`,
      `Timestamp: ${new Date().toISOString()}`,
      `Manage notification preferences in Admin → Notifications & Email.`,
      buildContactFooterText(storeContact),
    ].join('\n');

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0A0A0A;border:1px solid #E2E8F0;padding:28px;background:#FFFFFF;">
        <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;font-weight:700;margin:0 0 8px;">Belvaraw Raw Fashion Hub · Admin Notification</p>
        <h2 style="margin:0 0 14px;font-size:19px;font-weight:600;">${escapeHtml(badge)}: ${escapeHtml(title)}</h2>
        <p style="font-size:14px;line-height:1.6;margin:0 0 16px;color:#334155;">${escapeHtml(summary)}</p>
        <p style="font-size:12px;color:#64748B;margin:0;">Actor: ${escapeHtml(actor)} · ${escapeHtml(new Date().toUTCString())}</p>
        ${buildContactFooterHtml(storeContact)}
      </div>
    `.trim();

    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: sent.provider,
          messageId: sent.messageId,
          subject,
          textBody,
          htmlBody,
          recipientEmail,
          sentAt: new Date().toISOString(),
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
        subject,
        textBody,
        htmlBody,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      messageId: `rfh-notify-${now}`,
      subject,
      textBody,
      htmlBody,
      recipientEmail,
      sentAt: new Date().toISOString(),
    });
  });

  // Step 1 of Daily Branded Email workflow: automatically deliver preview + authorization request to Admin email first
  app.post('/api/campaigns/send-admin-preview', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 240) : '';
    const themeLabel = typeof body.themeLabel === 'string' ? body.themeLabel.trim().slice(0, 120) : 'Daily Branded Email';
    const htmlBody = typeof body.htmlBody === 'string' ? body.htmlBody.slice(0, 250000) : '';
    const textBody = typeof body.textBody === 'string' ? body.textBody.slice(0, 60000) : '';
    const campaignId = typeof body.campaignId === 'string' ? body.campaignId.trim().slice(0, 80) : `cmp-${Date.now()}`;
    const editionNumber = Number(body.editionNumber) || 1;
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!isValidEmail(recipientEmail)) {
      return res.status(400).json({ ok: false, error: 'A valid admin notification email is required.' });
    }
    if (!subject || !htmlBody || !textBody) {
      return res.status(400).json({ ok: false, error: 'Campaign subject, HTML body, and text body are required.' });
    }

    const appBaseUrl = storeContact.websiteUrl;
    const authorizeUrl = `${appBaseUrl}/admin/campaigns`;
    const adminSubject = `[ACTION REQUIRED — Authorize Daily Email ${editionNumber}/3] ${subject}`;
    const adminBannerHtml = `
      <div style="max-width:660px;margin:0 auto 16px;padding:18px 24px;background:#EFF6FF;border:1px solid #93C5FD;font-family:Helvetica,Arial,sans-serif;color:#0A0A0A;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#1D4ED8;">ADMIN PREVIEW &amp; AUTHORIZATION NOTICE (DAILY EDITION ${editionNumber} OF 3)</p>
        <p style="margin:0 0 10px;font-size:14px;line-height:1.5;">
          Today's <strong>${escapeHtml(themeLabel)}</strong> has been composed for Belvaraw Raw Fashion Hub (${escapeHtml(storeContact.studioAddress)}, ${escapeHtml(storeContact.cityCountry)}). Review the full branded email with clothes, bags, shoes &amp; product imagery below, then sign in to your Admin Dashboard and click <strong>Authorize &amp; Send to All Users</strong>.
        </p>
        <a href="${escapeHtml(authorizeUrl)}" style="display:inline-block;background:#1D4ED8;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;">
          Open Admin &amp; Authorize Broadcast &rarr;
        </a>
      </div>
    `;
    const combinedHtml = `${adminBannerHtml}${htmlBody}`;
    const combinedText = [
      `ADMIN PREVIEW & AUTHORIZATION NOTICE (DAILY EDITION ${editionNumber} OF 3)`,
      `Today's ${themeLabel} for Belvaraw Raw Fashion Hub is ready for your review.`,
      `Open Admin to authorize and send to all registered users: ${authorizeUrl}`,
      `============================================================`,
      textBody,
    ].join('\n');

    const now = Date.now();

    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: recipientEmail,
        subject: adminSubject,
        text: combinedText,
        html: combinedHtml,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          campaignId,
          deliveryMode: 'smtp',
          provider: sent.provider,
          messageId: sent.messageId,
          recipientEmail,
          subject: adminSubject,
          textBody: combinedText,
          htmlBody: combinedHtml,
          sentAt: new Date().toISOString(),
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
      });
    }

    return res.json({
      ok: true,
      campaignId,
      deliveryMode: 'preview_queue',
      messageId: `rfh-campaign-preview-${now}`,
      recipientEmail,
      subject: adminSubject,
      textBody: combinedText,
      htmlBody: combinedHtml,
      sentAt: new Date().toISOString(),
    });
  });

  // Automatic Reminder Notification when Admin has not yet authorized pending daily branded emails
  app.post('/api/campaigns/send-admin-reminder', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim() : '';
    const storeContact = extractStoreContact(body.storeContact, req);
    const reminderNumber = Math.max(1, Number(body.reminderNumber) || 1);
    const rawPending = Array.isArray(body.pendingCampaigns) ? body.pendingCampaigns : [];
    const pendingList = rawPending
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .slice(0, 10)
      .map((item, idx) => ({
        id: typeof item.id === 'string' ? item.id.slice(0, 80) : `cmp-${idx + 1}`,
        editionNumber: Number(item.editionNumber) || idx + 1,
        themeLabel: typeof item.themeLabel === 'string' ? item.themeLabel.slice(0, 100) : 'Daily Branded Email',
        subject: typeof item.subject === 'string' ? item.subject.slice(0, 200) : 'Pending Branded Email',
        campaignDate: typeof item.campaignDate === 'string' ? item.campaignDate.slice(0, 20) : '',
      }));

    if (!isValidEmail(recipientEmail)) {
      return res.status(400).json({ ok: false, error: 'A valid admin notification email is required.' });
    }
    if (pendingList.length === 0) {
      return res.status(400).json({ ok: false, error: 'At least one pending email campaign is required.' });
    }

    const appBaseUrl = storeContact.websiteUrl;
    const authorizeUrl = `${appBaseUrl}/admin/campaigns`;
    const subject = `[REMINDER #${reminderNumber} — Authorize ${pendingList.length} Pending Daily Email${pendingList.length === 1 ? '' : 's'}] Belvaraw Raw Fashion Hub`;

    const rowsHtml = pendingList
      .map(
        (c) => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;color:#1D4ED8;">Edition ${c.editionNumber}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#0A0A0A;">
              <strong>${escapeHtml(c.themeLabel)}</strong><br/>
              <span style="font-size:12px;color:#475569;">${escapeHtml(c.subject)}</span>
            </td>
          </tr>
        `
      )
      .join('');

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:620px;margin:0 auto;color:#0A0A0A;border:1px solid #93C5FD;background:#FFFFFF;">
        <div style="background:#0A0A0A;padding:22px 26px;color:#FFFFFF;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#93C5FD;">
            AUTOMATIC AUTHORIZATION REMINDER #${reminderNumber}
          </p>
          <h2 style="margin:0;font-size:20px;font-weight:700;">
            ${pendingList.length} Daily Branded Email${pendingList.length === 1 ? '' : 's'} Still Awaiting Your Approval
          </h2>
        </div>
        <div style="padding:24px 26px;">
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
            You have <strong>${pendingList.length}</strong> composed Belvaraw Raw Fashion Hub daily branded email${pendingList.length === 1 ? '' : 's'} waiting to be authorized and broadcast to all registered users.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E2E8F0;margin-bottom:20px;">
            <tbody>${rowsHtml}</tbody>
          </table>
          <a href="${escapeHtml(authorizeUrl)}" style="display:inline-block;background:#1D4ED8;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 22px;">
            Go to Admin &amp; Authorize Now &rarr;
          </a>
          ${buildContactFooterHtml(storeContact)}
        </div>
      </div>
    `.trim();

    const textBody = [
      `BELVARAW RAW FASHION HUB — AUTOMATIC AUTHORIZATION REMINDER #${reminderNumber}`,
      `You have ${pendingList.length} daily branded email(s) still awaiting your approval before sending to all users:`,
      ``,
      ...pendingList.map((c) => `- Edition ${c.editionNumber}: ${c.themeLabel} — ${c.subject}`),
      ``,
      `Open Admin Dashboard to review and authorize: ${authorizeUrl}`,
      buildContactFooterText(storeContact),
    ].join('\n');

    const now = Date.now();

    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: sent.provider,
          messageId: sent.messageId,
          recipientEmail,
          subject,
          textBody,
          htmlBody,
          sentAt: new Date().toISOString(),
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      messageId: `rfh-reminder-${now}`,
      recipientEmail,
      subject,
      textBody,
      htmlBody,
      sentAt: new Date().toISOString(),
    });
  });

  // Inbound customer contact inquiry -> forwards to Admin email and returns formatted record for Admin Received Inbox
  app.post('/api/contact/inquiry', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const senderName =
      typeof body.senderName === 'string' && body.senderName.trim()
        ? body.senderName.trim().slice(0, 120)
        : typeof body.name === 'string'
        ? body.name.trim().slice(0, 120)
        : '';
    const senderEmail =
      typeof body.senderEmail === 'string' && body.senderEmail.trim()
        ? body.senderEmail.trim().slice(0, 254)
        : typeof body.email === 'string'
        ? body.email.trim().slice(0, 254)
        : '';
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 100) : 'Client Care Inquiry';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
    const adminRecipientEmail =
      typeof body.adminRecipientEmail === 'string' && isValidEmail(body.adminRecipientEmail.trim())
        ? body.adminRecipientEmail.trim()
        : ADMIN_EMAIL;
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!senderName || !isValidEmail(senderEmail) || !message) {
      return res.status(400).json({ ok: false, error: 'Name, valid email, and message are required.' });
    }

    const subject = `[Belvaraw Inbound · ${topic}] From ${senderName}`;
    const textBody = [
      `NEW CLIENT INQUIRY RECEIVED — BELVARAW RAW FASHION HUB`,
      `From: ${senderName} <${senderEmail}>`,
      `Topic: ${topic}`,
      `--------------------------------------------------`,
      message,
      buildContactFooterText(storeContact),
    ].join('\n');

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0A0A0A;border:1px solid #E2E8F0;padding:26px;background:#FFFFFF;">
        <p style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#1D4ED8;margin:0 0 8px;">Belvaraw Raw Fashion Hub · Inbound Customer Message</p>
        <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;">${escapeHtml(topic)}</h2>
        <p style="margin:0 0 14px;font-size:13px;color:#475569;">From: <strong style="color:#0A0A0A;">${escapeHtml(senderName)}</strong> (&lt;${escapeHtml(senderEmail)}&gt;)</p>
        <div style="padding:16px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:14px;line-height:1.65;color:#1E293B;white-space:pre-wrap;">${escapeHtml(message)}</div>
        ${buildContactFooterHtml(storeContact)}
      </div>
    `.trim();

    const receivedAt = new Date().toISOString();
    let deliveryMode: 'smtp' | 'preview_queue' | 'inbound' = 'inbound';
    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: adminRecipientEmail,
        replyTo: senderEmail,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        deliveryMode = 'smtp';
      }
    }

    return res.json({
      ok: true,
      deliveryMode,
      subject,
      textBody,
      htmlBody,
      fromName: senderName,
      fromEmail: senderEmail,
      toEmail: adminRecipientEmail,
      receivedAt,
    });
  });

  // Step 2 of Daily Branded Email workflow: broadcast authorized branded email to all active registered users
  // Supports per-currency localizedBatches (NGN, USD, GBP) based on each user's shopping preference, delivery info, or account location
  app.post('/api/campaigns/authorize-send', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawBatches = Array.isArray(body.localizedBatches) ? body.localizedBatches : [];

    type ValidBatch = {
      currency: 'NGN' | 'USD' | 'GBP';
      recipientEmails: string[];
      subject: string;
      htmlBody: string;
      textBody: string;
    };

    const validBatches: ValidBatch[] = [];
    if (rawBatches.length > 0) {
      const seenAcrossBatches = new Set<string>();
      for (const item of rawBatches.slice(0, 5)) {
        if (!item || typeof item !== 'object') continue;
        const b = item as Record<string, unknown>;
        const currency: 'NGN' | 'USD' | 'GBP' =
          b.currency === 'NGN' || b.currency === 'GBP' || b.currency === 'USD'
            ? b.currency
            : 'USD';
        const bSubject = typeof b.subject === 'string' ? b.subject.trim().slice(0, 240) : '';
        const bHtml = typeof b.htmlBody === 'string' ? b.htmlBody.slice(0, 250000) : '';
        const bText = typeof b.textBody === 'string' ? b.textBody.slice(0, 60000) : '';
        const rawList = Array.isArray(b.recipientEmails) ? b.recipientEmails : [];
        const cleanEmails: string[] = [];
        for (const r of rawList) {
          if (typeof r !== 'string') continue;
          const clean = r.trim().toLowerCase();
          if (isValidEmail(clean) && !seenAcrossBatches.has(clean) && seenAcrossBatches.size < 500) {
            seenAcrossBatches.add(clean);
            cleanEmails.push(clean);
          }
        }
        if (bSubject && bHtml && bText && cleanEmails.length > 0) {
          validBatches.push({
            currency,
            recipientEmails: cleanEmails,
            subject: bSubject,
            htmlBody: bHtml,
            textBody: bText,
          });
        }
      }
    }

    const sentAt = new Date().toISOString();

    if (validBatches.length > 0) {
      const allRecipients = validBatches.flatMap((b) => b.recipientEmails);
      const currencyBreakdown: Partial<Record<'NGN' | 'USD' | 'GBP', number>> = {};
      for (const b of validBatches) {
        currencyBreakdown[b.currency] = (currencyBreakdown[b.currency] || 0) + b.recipientEmails.length;
      }

      if (isSmtpConfigured()) {
        const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
        if (!adminAuth.ok) {
          return res.status(adminAuth.status).json({
            ok: false,
            requiresAdminAuth: true,
            error: adminAuth.error,
          });
        }
        const transport = resolveMailTransport();
        let lastProvider: EmailTransportProvider = transport.provider;
        const deliveredRecipients: string[] = [];
        const failedRecipients: Array<{ email: string; error: string }> = [];

        for (const batch of validBatches) {
          for (const recipientEmail of batch.recipientEmails) {
            const sent = await sendLiveEmail({
              to: recipientEmail,
              subject: batch.subject,
              text: batch.textBody,
              html: batch.htmlBody,
              fromFallback: transport.fromAddress,
            });
            if (sent.ok) {
              deliveredRecipients.push(recipientEmail);
              lastProvider = sent.provider;
            } else {
              failedRecipients.push({
                email: recipientEmail,
                error: sent.error || 'Delivery failed',
              });
            }
          }
        }

        if (deliveredRecipients.length === 0 && failedRecipients.length > 0) {
          return res.status(502).json({
            ok: false,
            deliveryMode: 'smtp_error',
            error: `Failed to deliver campaign email to registered users: ${failedRecipients[0].error}`,
          });
        }

        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: lastProvider,
          recipientCount: deliveredRecipients.length,
          recipients: deliveredRecipients,
          failedRecipients,
          currencyBreakdown,
          batchesSent: validBatches.length,
          sentAt,
        });
      }

      return res.json({
        ok: true,
        deliveryMode: 'preview_queue',
        recipientCount: allRecipients.length,
        recipients: allRecipients,
        currencyBreakdown,
        batchesSent: validBatches.length,
        sentAt,
      });
    }

    // Backwards-compatible single-batch broadcast path
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 240) : '';
    const htmlBody = typeof body.htmlBody === 'string' ? body.htmlBody.slice(0, 250000) : '';
    const textBody = typeof body.textBody === 'string' ? body.textBody.slice(0, 60000) : '';
    const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
    const recipients = Array.from(
      new Set(
        rawRecipients
          .filter((r): r is string => typeof r === 'string')
          .map((r) => r.trim().toLowerCase())
          .filter((r) => isValidEmail(r))
      )
    ).slice(0, 500);

    if (!subject || !htmlBody || !textBody) {
      return res.status(400).json({ ok: false, error: 'Campaign subject, HTML body, and text body are required.' });
    }
    if (recipients.length === 0) {
      return res.status(400).json({ ok: false, error: 'At least one valid registered user email is required.' });
    }

    if (isSmtpConfigured()) {
      const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
      if (!adminAuth.ok) {
        return res.status(adminAuth.status).json({
          ok: false,
          requiresAdminAuth: true,
          error: adminAuth.error,
        });
      }
      const transport = resolveMailTransport();
      let lastProvider: EmailTransportProvider = transport.provider;
      const deliveredRecipients: string[] = [];
      const failedRecipients: Array<{ email: string; error: string }> = [];

      for (const recipientEmail of recipients) {
        const sent = await sendLiveEmail({
          to: recipientEmail,
          subject,
          text: textBody,
          html: htmlBody,
          fromFallback: transport.fromAddress,
        });
        if (sent.ok) {
          deliveredRecipients.push(recipientEmail);
          lastProvider = sent.provider;
        } else {
          failedRecipients.push({
            email: recipientEmail,
            error: sent.error || 'Delivery failed',
          });
        }
      }

      if (deliveredRecipients.length === 0 && failedRecipients.length > 0) {
        return res.status(502).json({
          ok: false,
          deliveryMode: 'smtp_error',
          error: failedRecipients[0].error,
        });
      }

      return res.json({
        ok: true,
        deliveryMode: 'smtp',
        provider: lastProvider,
        recipientCount: deliveredRecipients.length,
        recipients: deliveredRecipients,
        failedRecipients,
        sentAt,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      recipientCount: recipients.length,
      recipients,
      sentAt,
    });
  });

  // Direct Admin Email to a Registered User's Email Address (clean customer-facing studio template)
  app.post('/api/mail/send-direct', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const toEmail = typeof body.toEmail === 'string' ? body.toEmail.trim().toLowerCase() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 200) : '';
    const textBody = typeof body.textBody === 'string' ? body.textBody.trim().slice(0, 12000) : '';
    const senderName =
      typeof body.senderName === 'string' && body.senderName.trim()
        ? body.senderName.trim().slice(0, 120)
        : 'Belvaraw Raw Fashion Hub Studio';
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!isValidEmail(toEmail)) {
      return res.status(400).json({ ok: false, error: 'A valid recipient email address is required.' });
    }
    if (!subject || !textBody) {
      return res.status(400).json({ ok: false, error: 'Email subject and message body are required.' });
    }

    const sentAt = new Date().toISOString();
    const formattedParagraphs = textBody
      .split(/\n{2,}/)
      .map(
        (para) =>
          `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#27272A;">${escapeHtml(
            para
          ).replace(/\n/g, '<br/>')}</p>`
      )
      .join('');

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;color:#111111;border:1px solid #EAEAEA;padding:32px;background:#FFFFFF;">
        <p style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#737373;font-weight:600;margin:0 0 10px;">Belvaraw Raw Fashion Hub</p>
        <h2 style="margin:0 0 20px;font-size:20px;font-weight:600;color:#111111;">${escapeHtml(subject)}</h2>
        ${formattedParagraphs}
        <p style="margin:24px 0 0;font-size:12px;color:#525252;">Warm regards,<br/><strong style="color:#111111;">${escapeHtml(senderName)}</strong></p>
        ${buildContactFooterHtml(storeContact)}
      </div>
    `.trim();

    const fullTextBody = [
      `BELVARAW RAW FASHION HUB`,
      `--------------------------------------------------`,
      textBody,
      ``,
      `Warm regards,`,
      senderName,
      buildContactFooterText(storeContact),
    ].join('\n');

    if (isSmtpConfigured()) {
      const adminAuth = await verifyAdminBearerToken(req.headers.authorization);
      if (!adminAuth.ok) {
        return res.status(adminAuth.status).json({
          ok: false,
          requiresAdminAuth: true,
          error: adminAuth.error,
        });
      }
      const sent = await sendLiveEmail({
        to: toEmail,
        subject,
        text: fullTextBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: sent.provider,
          messageId: sent.messageId,
          toEmail,
          subject,
          textBody: fullTextBody,
          htmlBody,
          sentAt,
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
        htmlBody,
        sentAt,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      toEmail,
      subject,
      textBody: fullTextBody,
      htmlBody,
      sentAt,
    });
  });

  // Customer Order Confirmation Receipt Email — localized in the customer's checkout / delivery currency
  app.post('/api/orders/send-confirmation', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : 'Valued Client';
    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim().slice(0, 32) : '';
    const trackingNumber = typeof body.trackingNumber === 'string' ? body.trackingNumber.trim().slice(0, 64) : '';
    const currency: 'NGN' | 'USD' | 'GBP' =
      body.currency === 'NGN' || body.currency === 'GBP' || body.currency === 'USD' ? body.currency : 'USD';
    const formattedTotal = typeof body.formattedTotal === 'string' ? body.formattedTotal.trim().slice(0, 48) : '';
    const shippingDestination = typeof body.shippingDestination === 'string' ? body.shippingDestination.trim().slice(0, 240) : '';
    const paymentLabel = typeof body.paymentLabel === 'string' ? body.paymentLabel.trim().slice(0, 80) : 'Store Checkout';
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .slice(0, 25)
      .map((i) => ({
        name: typeof i.name === 'string' ? i.name.slice(0, 140) : 'Belvaraw Piece',
        size: typeof i.size === 'string' ? i.size.slice(0, 12) : '',
        color: typeof i.color === 'string' ? i.color.slice(0, 40) : '',
        quantity: Math.max(1, Number(i.quantity) || 1),
        formattedLineTotal: typeof i.formattedLineTotal === 'string' ? i.formattedLineTotal.slice(0, 40) : '',
      }));
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!isValidEmail(customerEmail) || !orderNumber) {
      return res.status(400).json({ ok: false, error: 'Valid customer email and order number are required.' });
    }

    const subject = `Order Confirmed #${orderNumber} (${formattedTotal || currency}) — Belvaraw Raw Fashion Hub`;
    const rowsHtml = items
      .map(
        (it) => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#0A0A0A;">
              <strong>${escapeHtml(it.name)}</strong><br/>
              <span style="font-size:12px;color:#64748B;">${escapeHtml([it.color, it.size ? `Size ${it.size}` : '', `Qty ${it.quantity}`].filter(Boolean).join(' · '))}</span>
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;text-align:right;color:#0A0A0A;">
              ${escapeHtml(it.formattedLineTotal)}
            </td>
          </tr>
        `
      )
      .join('');

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:640px;margin:0 auto;color:#0A0A0A;border:1px solid #E2E8F0;background:#FFFFFF;">
        <div style="background:#0A0A0A;color:#FFFFFF;padding:24px 28px;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#93C5FD;">
            BELVARAW RAW FASHION HUB · ORDER CONFIRMATION (${escapeHtml(currency)})
          </p>
          <h2 style="margin:0;font-size:22px;font-weight:700;">Thank you, ${escapeHtml(customerName)}</h2>
        </div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
            Your order <strong>#${escapeHtml(orderNumber)}</strong> has been confirmed and is being prepared at our studio.
            ${trackingNumber ? `Tracking reference: <strong>${escapeHtml(trackingNumber)}</strong>.` : ''}
          </p>
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E2E8F0;margin-bottom:18px;">
            <tbody>${rowsHtml}</tbody>
          </table>
          <p style="margin:0 0 8px;font-size:15px;font-weight:700;color:#0A0A0A;">
            Order Total (${escapeHtml(currency)}): <span style="color:#1D4ED8;">${escapeHtml(formattedTotal)}</span>
          </p>
          <p style="margin:0 0 6px;font-size:13px;color:#475569;">Payment Method: ${escapeHtml(paymentLabel)}</p>
          ${shippingDestination ? `<p style="margin:0 0 14px;font-size:13px;color:#475569;">Delivery Destination: ${escapeHtml(shippingDestination)}</p>` : ''}
          ${buildContactFooterHtml(storeContact)}
        </div>
      </div>
    `.trim();

    const textBody = [
      `BELVARAW RAW FASHION HUB — ORDER CONFIRMATION #${orderNumber} (${currency})`,
      `Thank you, ${customerName}!`,
      trackingNumber ? `Tracking ID: ${trackingNumber}` : '',
      `Payment Method: ${paymentLabel}`,
      shippingDestination ? `Delivery Destination: ${shippingDestination}` : '',
      `--------------------------------------------------`,
      ...items.map((it) => `- ${it.name} (${it.color}, ${it.size}) x${it.quantity} — ${it.formattedLineTotal}`),
      `Total (${currency}): ${formattedTotal}`,
      buildContactFooterText(storeContact),
    ]
      .filter(Boolean)
      .join('\n');

    const sentAt = new Date().toISOString();
    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: customerEmail,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: sent.provider,
          subject,
          textBody,
          htmlBody,
          sentAt,
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
        subject,
        textBody,
        htmlBody,
        sentAt,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      subject,
      textBody,
      htmlBody,
      sentAt,
    });
  });

  // Customer Cart Added Email Notification — alerts shopper when a product is reserved in their bag
  app.post('/api/notifications/cart-added', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : 'Valued Client';
    const currency: 'NGN' | 'USD' | 'GBP' =
      body.currency === 'NGN' || body.currency === 'GBP' || body.currency === 'USD' ? body.currency : 'USD';
    const formattedBagTotal = typeof body.formattedBagTotal === 'string' ? body.formattedBagTotal.trim().slice(0, 48) : '';
    const bagCount = Math.max(1, Math.min(99, Number(body.bagCount) || 1));
    const storeUrl = typeof body.storeUrl === 'string' && /^https?:\/\//i.test(body.storeUrl) ? body.storeUrl.slice(0, 240) : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .slice(0, 12)
      .map((i) => ({
        name: typeof i.name === 'string' ? i.name.slice(0, 140) : 'Belvaraw Piece',
        sku: typeof i.sku === 'string' ? i.sku.slice(0, 64) : '',
        color: typeof i.color === 'string' ? i.color.slice(0, 40) : '',
        size: typeof i.size === 'string' ? i.size.slice(0, 12) : '',
        quantity: Math.max(1, Number(i.quantity) || 1),
        formattedPrice: typeof i.formattedPrice === 'string' ? i.formattedPrice.slice(0, 40) : '',
      }));
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!isValidEmail(customerEmail) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Valid customer email and at least one cart item are required.' });
    }

    const leadItem = items[0];
    const subject =
      items.length === 1
        ? `Saved in Your Bag: ${leadItem.name} (${leadItem.size || 'Standard'}) — Belvaraw Raw Fashion Hub`
        : `${items.length} New Pieces Saved in Your Bag — Belvaraw Raw Fashion Hub`;

    const rowsHtml = items
      .map(
        (it) => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#0A0A0A;">
              <strong>${escapeHtml(it.name)}</strong><br/>
              <span style="font-size:12px;color:#64748B;">${escapeHtml([it.sku, it.color, it.size ? `Size ${it.size}` : '', `Qty ${it.quantity}`].filter(Boolean).join(' · '))}</span>
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;text-align:right;color:#0A0A0A;">
              ${escapeHtml(it.formattedPrice)}
            </td>
          </tr>
        `
      )
      .join('');

    const ctaHtml = storeUrl
      ? `<p style="margin:20px 0 0;"><a href="${escapeHtml(storeUrl)}" style="display:inline-block;padding:12px 22px;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">Complete Your Order</a></p>`
      : '';

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:640px;margin:0 auto;color:#0A0A0A;border:1px solid #E2E8F0;background:#FFFFFF;">
        <div style="background:#0A0A0A;color:#FFFFFF;padding:24px 28px;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#93C5FD;">
            BELVARAW RAW FASHION HUB · BAG ACTIVITY (${escapeHtml(currency)})
          </p>
          <h2 style="margin:0;font-size:21px;font-weight:700;">Added to Your Shopping Bag</h2>
        </div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
            Hi ${escapeHtml(customerName)}, your selected edition${items.length > 1 ? 's are' : ' is'} waiting in your Belvaraw bag. Because our studio pieces are produced in small runs, we will also notify you automatically if any item in your bag receives a discount.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E2E8F0;margin-bottom:16px;">
            <tbody>${rowsHtml}</tbody>
          </table>
          ${formattedBagTotal ? `<p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#0A0A0A;">Current Bag Subtotal (${bagCount} item${bagCount === 1 ? '' : 's'}): <span style="color:#1D4ED8;">${escapeHtml(formattedBagTotal)}</span></p>` : ''}
          ${ctaHtml}
          ${buildContactFooterHtml(storeContact)}
        </div>
      </div>
    `.trim();

    const textBody = [
      `BELVARAW RAW FASHION HUB — ADDED TO YOUR BAG (${currency})`,
      `Hi ${customerName},`,
      `The following item(s) were added to your shopping bag:`,
      ...items.map((it) => `- ${it.name} (${it.color}, Size ${it.size}) x${it.quantity} — ${it.formattedPrice}`),
      formattedBagTotal ? `Current Bag Subtotal (${bagCount} items): ${formattedBagTotal}` : '',
      `We will also email you automatically if a piece in your bag goes on discount.`,
      storeUrl ? `Complete Checkout: ${storeUrl}` : '',
      buildContactFooterText(storeContact),
    ]
      .filter(Boolean)
      .join('\n');

    const sentAt = new Date().toISOString();
    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: customerEmail,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: sent.provider,
          subject,
          textBody,
          htmlBody,
          sentAt,
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
        subject,
        textBody,
        htmlBody,
        sentAt,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      subject,
      textBody,
      htmlBody,
      sentAt,
    });
  });

  // Customer Cart Discount Email Notification — alerts shoppers when an item in their cart gets discounted
  app.post('/api/notifications/cart-discount', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const productName = typeof body.productName === 'string' ? body.productName.trim().slice(0, 140) : '';
    const productSku = typeof body.productSku === 'string' ? body.productSku.trim().slice(0, 64) : '';
    const discountPercent = Math.max(1, Math.min(95, Math.round(Number(body.discountPercent) || 0)));
    const storeUrl = typeof body.storeUrl === 'string' && /^https?:\/\//i.test(body.storeUrl) ? body.storeUrl.slice(0, 240) : '';
    const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
    const recipients = rawRecipients
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .slice(0, 100)
      .map((r) => ({
        email: typeof r.email === 'string' ? r.email.trim() : '',
        name: typeof r.name === 'string' ? r.name.trim().slice(0, 120) : 'Valued Client',
        currency: (r.currency === 'NGN' || r.currency === 'GBP' || r.currency === 'USD' ? r.currency : 'USD') as 'NGN' | 'USD' | 'GBP',
        formattedOldPrice: typeof r.formattedOldPrice === 'string' ? r.formattedOldPrice.slice(0, 48) : '',
        formattedNewPrice: typeof r.formattedNewPrice === 'string' ? r.formattedNewPrice.slice(0, 48) : '',
        formattedSavings: typeof r.formattedSavings === 'string' ? r.formattedSavings.slice(0, 48) : '',
      }))
      .filter((r) => isValidEmail(r.email));
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!productName || discountPercent <= 0 || recipients.length === 0) {
      return res.status(400).json({ ok: false, error: 'Product name, discount percent, and at least one valid recipient are required.' });
    }

    const sentAt = new Date().toISOString();
    const results: Array<{
      email: string;
      deliveryMode: 'smtp' | 'preview_queue' | 'smtp_error';
      subject: string;
      textBody: string;
      htmlBody: string;
    }> = [];

    for (const recipient of recipients) {
      const subject = `Price Drop (${discountPercent}% Off): ${productName} in Your Bag — Belvaraw Raw Fashion Hub`;
      const ctaHtml = storeUrl
        ? `<p style="margin:20px 0 0;"><a href="${escapeHtml(storeUrl)}" style="display:inline-block;padding:12px 22px;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">Claim Your Discount in Bag</a></p>`
        : '';

      const htmlBody = `
        <div style="font-family:Helvetica,Arial,sans-serif;max-width:640px;margin:0 auto;color:#0A0A0A;border:1px solid #E2E8F0;background:#FFFFFF;">
          <div style="background:#0A0A0A;color:#FFFFFF;padding:24px 28px;">
            <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#86EFAC;">
              BELVARAW RAW FASHION HUB · CART PRICE DROP (${discountPercent}% OFF)
            </p>
            <h2 style="margin:0;font-size:21px;font-weight:700;">Good news, ${escapeHtml(recipient.name)}</h2>
          </div>
          <div style="padding:26px 28px;">
            <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
              An item waiting in your shopping bag just dropped in price by <strong>${discountPercent}%</strong>. Your bag has been updated automatically with the new studio price.
            </p>
            <div style="border:1px solid #E2E8F0;background:#F8FAFC;padding:18px 20px;margin-bottom:18px;">
              <p style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0A0A0A;">${escapeHtml(productName)}</p>
              ${productSku ? `<p style="margin:0 0 12px;font-size:12px;color:#64748B;">SKU: ${escapeHtml(productSku)}</p>` : ''}
              <p style="margin:0;font-size:14px;color:#0A0A0A;">
                <span style="text-decoration:line-through;color:#94A3B8;margin-right:10px;">${escapeHtml(recipient.formattedOldPrice)}</span>
                <strong style="font-size:18px;color:#15803D;">${escapeHtml(recipient.formattedNewPrice)}</strong>
                ${recipient.formattedSavings ? `<span style="margin-left:8px;font-size:12px;font-weight:700;color:#15803D;">(Save ${escapeHtml(recipient.formattedSavings)})</span>` : ''}
              </p>
            </div>
            ${ctaHtml}
            ${buildContactFooterHtml(storeContact)}
          </div>
        </div>
      `.trim();

      const textBody = [
        `BELVARAW RAW FASHION HUB — CART PRICE DROP (${discountPercent}% OFF)`,
        `Hi ${recipient.name},`,
        `${productName}${productSku ? ` (${productSku})` : ''} in your shopping bag just got discounted by ${discountPercent}%!`,
        `Previous Price: ${recipient.formattedOldPrice}`,
        `New Price: ${recipient.formattedNewPrice}${recipient.formattedSavings ? ` (You save ${recipient.formattedSavings})` : ''}`,
        storeUrl ? `Return to your bag: ${storeUrl}` : '',
        buildContactFooterText(storeContact),
      ]
        .filter(Boolean)
        .join('\n');

      let deliveryMode: 'smtp' | 'preview_queue' | 'smtp_error' = 'preview_queue';
      if (isSmtpConfigured()) {
        const sent = await sendLiveEmail({
          to: recipient.email,
          subject,
          text: textBody,
          html: htmlBody,
          fromFallback: storeContact.email,
        });
        deliveryMode = sent.ok ? 'smtp' : 'smtp_error';
      }

      results.push({
        email: recipient.email,
        deliveryMode,
        subject,
        textBody,
        htmlBody,
      });
    }

    return res.json({
      ok: true,
      notifiedCount: results.length,
      deliveryMode: results.some((r) => r.deliveryMode === 'smtp')
        ? 'smtp'
        : results.some((r) => r.deliveryMode === 'smtp_error')
        ? 'smtp_error'
        : 'preview_queue',
      results,
      sentAt,
    });
  });

  app.post('/api/alerts/low-stock', async (req, res) => {
    const validated = validateLowStockPayload(req.body, req);
    if (!validated.valid) {
      return res.status(400).json({ ok: false, error: validated.error });
    }

    const data = validated.data;
    const rateKey = `${data.productId}:${data.recipientEmail}:${data.triggerSource}`;
    const lastSent = recentDispatches.get(rateKey) || 0;
    const now = Date.now();
    if (data.triggerSource !== 'manual_test' && now - lastSent < RATE_LIMIT_WINDOW_MS) {
      return res.status(200).json({
        ok: true,
        deduplicated: true,
        deliveryMode: isSmtpConfigured() ? 'smtp' : 'preview_queue',
        message: 'Recent alert already dispatched within cooldown window.',
      });
    }
    recentDispatches.set(rateKey, now);

    const { severity, subject, textBody, htmlBody } = buildAlertEmailContent(data);

    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: data.recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: data.storeContact.email,
      });
      if (sent.ok) {
        return res.json({
          ok: true,
          deliveryMode: 'smtp',
          provider: sent.provider,
          messageId: sent.messageId,
          severity,
          subject,
          textBody,
          htmlBody,
          recipientEmail: data.recipientEmail,
          sentAt: new Date().toISOString(),
        });
      }
      return res.status(502).json({
        ok: false,
        deliveryMode: 'smtp_error',
        error: sent.error,
        subject,
        textBody,
        htmlBody,
      });
    }

    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      messageId: `rfh-alert-${now}`,
      severity,
      subject,
      textBody,
      htmlBody,
      recipientEmail: data.recipientEmail,
      sentAt: new Date().toISOString(),
      note: 'External email secret is not configured; alert recorded in automated in-app dispatch archive.',
    });
  });

  // Detect shopper country from Cloud Run / CDN / proxy headers for automatic local currency display
  app.get('/api/geo/currency', (req, res) => {
    const headerCandidates = [
      req.headers['x-appengine-country'],
      req.headers['x-client-country'],
      req.headers['cf-ipcountry'],
      req.headers['x-vercel-ip-country'],
      req.headers['x-country-code'],
    ];

    let countryCode: string | null = null;
    for (const raw of headerCandidates) {
      const value = Array.isArray(raw) ? raw[0] : raw;
      if (typeof value === 'string') {
        const clean = value.trim().toUpperCase();
        if (/^[A-Z]{2}$/.test(clean) && clean !== 'ZZ' && clean !== 'XX') {
          countryCode = clean;
          break;
        }
      }
    }

    const currency =
      countryCode === 'NG'
        ? 'NGN'
        : countryCode && ['GB', 'UK', 'GG', 'JE', 'IM'].includes(countryCode)
        ? 'GBP'
        : countryCode
        ? 'USD'
        : null;

    res.json({
      countryCode,
      currency,
      source: countryCode ? 'server_geo' : 'none',
    });
  });

  // ============================================================================
  // GitHub Connected Accounts & Product Catalog Fetcher (Server-Side Proxy)
  // ============================================================================
  interface ConnectedGitHubAccountInternal {
    id: string;
    login: string;
    name: string;
    avatarUrl: string;
    htmlUrl: string;
    authMode: 'oauth' | 'public';
    accessToken?: string; // Strictly server-memory only; never serialized to client
    publicRepos: number;
    connectedAt: string;
  }

  interface PendingGitHubOAuthState {
    sessionId: string;
    redirectUri: string;
    createdAt: number;
  }

  const githubSessions = new Map<string, Map<string, ConnectedGitHubAccountInternal>>();
  const githubOAuthStates = new Map<string, PendingGitHubOAuthState>();
  const GITHUB_COOKIE_NAME = 'rfh_gh_sid';
  const GITHUB_STATE_TTL_MS = 10 * 60 * 1000;

  function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    if (!cookieHeader) return out;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) out[k] = decodeURIComponent(v);
    }
    return out;
  }

  function resolveGitHubSessionId(req: express.Request, createIfMissing = false): string {
    const headerSid =
      typeof req.headers['x-github-session'] === 'string'
        ? req.headers['x-github-session'].trim()
        : '';
    if (/^[a-f0-9]{32,64}$/.test(headerSid)) {
      if (!githubSessions.has(headerSid) && createIfMissing) {
        githubSessions.set(headerSid, new Map());
      }
      return headerSid;
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieSid = cookies[GITHUB_COOKIE_NAME] || '';
    if (/^[a-f0-9]{32,64}$/.test(cookieSid)) {
      if (!githubSessions.has(cookieSid) && createIfMissing) {
        githubSessions.set(cookieSid, new Map());
      }
      return cookieSid;
    }
    const freshSid = crypto.randomBytes(24).toString('hex');
    githubSessions.set(freshSid, new Map());
    return freshSid;
  }

  function setGitHubSessionCookie(res: express.Response, sessionId: string) {
    const isSecureEnv = Boolean(process.env.APP_URL?.startsWith('https://')) || IS_PROD;
    const cookieAttrs = [
      `${GITHUB_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
      'Path=/',
      'HttpOnly',
      'Max-Age=2592000',
      isSecureEnv ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax',
    ];
    res.setHeader('Set-Cookie', cookieAttrs.join('; '));
  }

  function sanitizeAccountForClient(acc: ConnectedGitHubAccountInternal) {
    return {
      id: acc.id,
      login: acc.login,
      name: acc.name,
      avatarUrl: acc.avatarUrl,
      htmlUrl: acc.htmlUrl,
      authMode: acc.authMode,
      publicRepos: acc.publicRepos,
      connectedAt: acc.connectedAt,
    };
  }

  function getGitHubUrls(): { homepageUrl: string; callbackUrl: string; sharedCallbackUrl: string } {
    const base = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
    const sharedBase = (
      process.env.SHARED_APP_URL ||
      (base.startsWith('https://ais-dev-') ? base.replace('https://ais-dev-', 'https://ais-pre-') : '')
    ).replace(/\/$/, '');
    return {
      homepageUrl: base,
      callbackUrl: `${base}/api/github/callback`,
      sharedCallbackUrl: sharedBase ? `${sharedBase}/api/github/callback` : '',
    };
  }

  function getGitHubCallbackUrl(): string {
    return getGitHubUrls().callbackUrl;
  }

  function isGitHubOAuthConfigured(): boolean {
    return Boolean(process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim());
  }

  function buildGitHubHeaders(accessToken?: string): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'RawFashionHub-Admin-CatalogImporter',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    return headers;
  }

  function serializeSafeInlineJson(obj: unknown): string {
    return JSON.stringify(obj)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }

  function verifyGitHubCsrf(req: express.Request): boolean {
    if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const host = (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host']
      : req.headers.host || ''
    ).split(',')[0].trim();
    if (!origin) return true;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  // 1. GitHub integration status & connected accounts for the Admin session
  app.get('/api/github/status', (req, res) => {
    const sessionId = resolveGitHubSessionId(req, true);
    setGitHubSessionCookie(res, sessionId);
    const accountMap = githubSessions.get(sessionId) ?? new Map();
    const accounts = Array.from(accountMap.values()).map(sanitizeAccountForClient);
    const urls = getGitHubUrls();

    res.json({
      ok: true,
      sessionId,
      oauthConfigured: isGitHubOAuthConfigured(),
      homepageUrl: urls.homepageUrl,
      callbackUrl: urls.callbackUrl,
      sharedCallbackUrl: urls.sharedCallbackUrl,
      accounts,
    });
  });

  // 2. Construct GitHub OAuth authorization URL (popup opens GitHub directly, never container route)
  app.get('/api/github/auth-url', (req, res) => {
    if (!isGitHubOAuthConfigured()) {
      return res.status(400).json({
        ok: false,
        oauthConfigured: false,
        callbackUrl: getGitHubCallbackUrl(),
        error:
          'GitHub OAuth is not configured on the server yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to environment secrets, or connect a public GitHub username below.',
      });
    }

    const sessionId = resolveGitHubSessionId(req, true);
    setGitHubSessionCookie(res, sessionId);

    // Purge expired states
    const now = Date.now();
    for (const [k, v] of githubOAuthStates.entries()) {
      if (now - v.createdAt > GITHUB_STATE_TTL_MS) {
        githubOAuthStates.delete(k);
      }
    }

    const state = crypto.randomBytes(24).toString('hex');
    const redirectUri = getGitHubCallbackUrl();
    githubOAuthStates.set(state, { sessionId, redirectUri, createdAt: now });

    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID!.trim(),
      redirect_uri: redirectUri,
      scope: 'read:user repo',
      state,
      allow_signup: 'false',
    });

    return res.json({
      ok: true,
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
      sessionId,
    });
  });

  // 3. GitHub OAuth callback (handles optional trailing slash)
  const handleGitHubOAuthCallback = async (req: express.Request, res: express.Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';

    const renderPopupResult = (payload: Record<string, unknown>, message: string) => {
      const safeJson = serializeSafeInlineJson(payload);
      res.status(200).type('html').send(`<!doctype html>
<html>
  <head><meta charset="utf-8"><title>GitHub Account Connection</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;padding:32px;color:#0A0A0A;background:#F8FAFC;">
    <p>${escapeHtml(message)}</p>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          window.close();
        } else {
          window.location.href = '/admin/inventory';
        }
      })();
    </script>
  </body>
</html>`);
    };

    if (oauthError) {
      return renderPopupResult(
        { type: 'GITHUB_OAUTH_ERROR', error: `GitHub authorization cancelled (${oauthError}).` },
        'GitHub authorization was cancelled. You may close this window.'
      );
    }

    const pending = state ? githubOAuthStates.get(state) : undefined;
    if (state) githubOAuthStates.delete(state);

    if (!code || !pending || Date.now() - pending.createdAt > GITHUB_STATE_TTL_MS) {
      return renderPopupResult(
        { type: 'GITHUB_OAUTH_ERROR', error: 'Invalid or expired GitHub OAuth state. Please try connecting again.' },
        'Invalid or expired GitHub sign-in session. Please close this window and retry.'
      );
    }

    if (!isGitHubOAuthConfigured()) {
      return renderPopupResult(
        { type: 'GITHUB_OAUTH_ERROR', error: 'GitHub OAuth credentials are missing on the server.' },
        'GitHub OAuth credentials are missing on the server.'
      );
    }

    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID!.trim(),
          client_secret: process.env.GITHUB_CLIENT_SECRET!.trim(),
          code,
          redirect_uri: pending.redirectUri,
        }),
        signal: AbortSignal.timeout(12000),
      });

      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenData.access_token) {
        return renderPopupResult(
          {
            type: 'GITHUB_OAUTH_ERROR',
            error: tokenData.error_description || 'GitHub did not issue an access token.',
          },
          'Could not complete GitHub token exchange. You may close this window.'
        );
      }

      const userRes = await fetch('https://api.github.com/user', {
        headers: buildGitHubHeaders(tokenData.access_token),
        signal: AbortSignal.timeout(10000),
      });

      if (!userRes.ok) {
        return renderPopupResult(
          { type: 'GITHUB_OAUTH_ERROR', error: 'Could not read authenticated GitHub profile.' },
          'Failed to fetch your GitHub profile.'
        );
      }

      const ghUser = (await userRes.json()) as {
        id: number;
        login: string;
        name?: string | null;
        avatar_url?: string;
        html_url?: string;
        public_repos?: number;
      };

      const account: ConnectedGitHubAccountInternal = {
        id: `oauth:${ghUser.id}`,
        login: ghUser.login,
        name: ghUser.name?.trim() || ghUser.login,
        avatarUrl: ghUser.avatar_url || '',
        htmlUrl: ghUser.html_url || `https://github.com/${ghUser.login}`,
        authMode: 'oauth',
        accessToken: tokenData.access_token,
        publicRepos: Number(ghUser.public_repos) || 0,
        connectedAt: new Date().toISOString(),
      };

      const accountMap = githubSessions.get(pending.sessionId) ?? new Map();
      accountMap.set(account.id, account);
      githubSessions.set(pending.sessionId, accountMap);
      setGitHubSessionCookie(res, pending.sessionId);

      return renderPopupResult(
        {
          type: 'GITHUB_OAUTH_SUCCESS',
          sessionId: pending.sessionId,
          account: sanitizeAccountForClient(account),
        },
        `Connected GitHub account @${account.login}. Closing window...`
      );
    } catch {
      return renderPopupResult(
        { type: 'GITHUB_OAUTH_ERROR', error: 'Unable to reach GitHub right now. Try again shortly.' },
        'Network error while connecting GitHub.'
      );
    }
  };

  app.get(['/api/github/callback', '/api/github/callback/'], handleGitHubOAuthCallback);

  // 4. Connect a public GitHub username / organization account (no secret keys needed in UI)
  app.post('/api/github/connect-public', async (req, res) => {
    if (!verifyGitHubCsrf(req)) {
      return res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
    }
    const sessionId = resolveGitHubSessionId(req, true);
    setGitHubSessionCookie(res, sessionId);

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawHandle = typeof body.username === 'string' ? body.username.trim().replace(/^@+/, '') : '';
    if (!isValidGitHubSegment(rawHandle)) {
      return res.status(400).json({
        ok: false,
        error: 'Enter a valid GitHub username or organization name (letters, numbers, hyphens).',
      });
    }

    try {
      const userRes = await fetch(`https://api.github.com/users/${encodeURIComponent(rawHandle)}`, {
        headers: buildGitHubHeaders(),
        signal: AbortSignal.timeout(10000),
      });

      if (userRes.status === 404) {
        return res.status(404).json({
          ok: false,
          error: `GitHub account "@${rawHandle}" was not found.`,
        });
      }
      if (!userRes.ok) {
        return res.status(userRes.status === 403 ? 429 : 502).json({
          ok: false,
          error:
            userRes.status === 403
              ? 'GitHub public API rate limit reached. Connect with GitHub OAuth for higher limits.'
              : `GitHub API returned HTTP ${userRes.status}.`,
        });
      }

      const ghUser = (await userRes.json()) as {
        id: number;
        login: string;
        name?: string | null;
        avatar_url?: string;
        html_url?: string;
        public_repos?: number;
      };

      const account: ConnectedGitHubAccountInternal = {
        id: `public:${ghUser.login.toLowerCase()}`,
        login: ghUser.login,
        name: ghUser.name?.trim() || ghUser.login,
        avatarUrl: ghUser.avatar_url || '',
        htmlUrl: ghUser.html_url || `https://github.com/${ghUser.login}`,
        authMode: 'public',
        publicRepos: Number(ghUser.public_repos) || 0,
        connectedAt: new Date().toISOString(),
      };

      const accountMap = githubSessions.get(sessionId) ?? new Map();
      accountMap.set(account.id, account);
      githubSessions.set(sessionId, accountMap);

      return res.json({
        ok: true,
        sessionId,
        account: sanitizeAccountForClient(account),
        accounts: Array.from(accountMap.values()).map(sanitizeAccountForClient),
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: 'Could not reach GitHub API right now. Please try again.',
      });
    }
  });

  // 5. Disconnect a connected GitHub account
  app.delete('/api/github/accounts/:accountId', (req, res) => {
    if (!verifyGitHubCsrf(req)) {
      return res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
    }
    const sessionId = resolveGitHubSessionId(req, false);
    const accountId = decodeURIComponent(req.params.accountId || '').trim();
    const accountMap = githubSessions.get(sessionId);
    if (accountMap && accountId) {
      accountMap.delete(accountId);
    }
    res.json({
      ok: true,
      accounts: accountMap ? Array.from(accountMap.values()).map(sanitizeAccountForClient) : [],
    });
  });

  // 6. List repositories for a connected GitHub account
  app.get('/api/github/accounts/:accountId/repos', async (req, res) => {
    const sessionId = resolveGitHubSessionId(req, false);
    const accountId = decodeURIComponent(req.params.accountId || '').trim();
    const account = githubSessions.get(sessionId)?.get(accountId);
    if (!account) {
      return res.status(404).json({ ok: false, error: 'Connected GitHub account not found. Please reconnect.' });
    }

    const endpoint =
      account.authMode === 'oauth' && account.accessToken
        ? 'https://api.github.com/user/repos?per_page=50&sort=updated&affiliation=owner,collaborator,organization_member'
        : `https://api.github.com/users/${encodeURIComponent(account.login)}/repos?per_page=50&sort=updated`;

    try {
      const repoRes = await fetch(endpoint, {
        headers: buildGitHubHeaders(account.accessToken),
        signal: AbortSignal.timeout(12000),
      });

      if (!repoRes.ok) {
        return res.status(repoRes.status === 403 ? 429 : 502).json({
          ok: false,
          error:
            repoRes.status === 403
              ? 'GitHub API rate limit reached. Connect via GitHub OAuth for authenticated requests.'
              : `Failed to fetch repositories (HTTP ${repoRes.status}).`,
        });
      }

      const rawRepos = (await repoRes.json()) as Array<{
        id: number;
        name: string;
        full_name: string;
        owner?: { login?: string };
        private?: boolean;
        default_branch?: string;
        description?: string | null;
        updated_at?: string;
      }>;

      const repos = rawRepos.map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.full_name,
        owner: r.owner?.login || account.login,
        private: Boolean(r.private),
        defaultBranch: r.default_branch || 'main',
        description: r.description || '',
        updatedAt: r.updated_at || '',
      }));

      return res.json({ ok: true, repos });
    } catch {
      return res.status(502).json({ ok: false, error: 'Unable to fetch repositories from GitHub right now.' });
    }
  });

  // 7. Fetch & parse reviewable products from a selected connected account's GitHub repository
  app.post('/api/github/fetch-products', async (req, res) => {
    if (!verifyGitHubCsrf(req)) {
      return res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
    }
    const sessionId = resolveGitHubSessionId(req, false);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
    const owner = typeof body.owner === 'string' ? body.owner.trim() : '';
    const repo = typeof body.repo === 'string' ? body.repo.trim() : '';
    const requestedBranch = typeof body.branch === 'string' ? body.branch.trim() : '';
    const requestedPath = typeof body.filePath === 'string' ? body.filePath.trim() : '';
    const existingSkus = Array.isArray(body.existingSkus)
      ? body.existingSkus.filter((s): s is string => typeof s === 'string').map((sku) => ({ sku }))
      : [];

    const account = githubSessions.get(sessionId)?.get(accountId);
    if (!account) {
      return res.status(404).json({ ok: false, error: 'Select or connect a GitHub account first.' });
    }
    if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo)) {
      return res.status(400).json({ ok: false, error: 'Select a valid GitHub repository.' });
    }
    if (requestedPath && !isValidGitHubFilePath(requestedPath)) {
      return res.status(400).json({ ok: false, error: 'Invalid catalog file path.' });
    }

    const headers = buildGitHubHeaders(account.accessToken);

    const fetchRepoFileText = async (filePath: string, branch: string): Promise<string | null> => {
      const encodedFilePath = filePath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedFilePath}?ref=${encodeURIComponent(branch)}`;
      const fileRes = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
      if (!fileRes.ok) return null;
      const data = (await fileRes.json().catch(() => null)) as {
        content?: string;
        encoding?: string;
        size?: number;
      } | null;
      if (!data?.content || (data.size && data.size > 2_000_000)) return null;
      if (data.encoding === 'base64') {
        return Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
      }
      return data.content;
    };

    try {
      let branch = requestedBranch;
      if (!branch) {
        const metaRes = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
          { headers, signal: AbortSignal.timeout(10000) }
        );
        if (!metaRes.ok) {
          return res.status(metaRes.status === 404 ? 404 : 502).json({
            ok: false,
            error:
              metaRes.status === 404
                ? `Repository ${owner}/${repo} was not found or requires OAuth access.`
                : `GitHub repository lookup failed (HTTP ${metaRes.status}).`,
          });
        }
        const meta = (await metaRes.json()) as { default_branch?: string };
        branch = meta.default_branch || 'main';
      }

      if (!isValidGitHubFilePath(branch)) {
        return res.status(400).json({ ok: false, error: 'Invalid repository branch name.' });
      }

      // Case A: Admin specified an explicit file path (e.g. data/products.json or catalog.csv)
      if (requestedPath) {
        const text = await fetchRepoFileText(requestedPath, branch);
        if (!text) {
          return res.status(404).json({
            ok: false,
            error: `Could not read "${requestedPath}" on branch "${branch}" in ${owner}/${repo}.`,
          });
        }
        const repoCtx = { owner, repo, branch, filePath: requestedPath };
        const products: GitHubProductCandidate[] = requestedPath.toLowerCase().endsWith('.csv')
          ? parseProductsFromCsvText(text, repoCtx, existingSkus)
          : parseProductsFromJsonText(text, repoCtx, existingSkus);

        return res.json({
          ok: true,
          accountLogin: account.login,
          repoFullName: `${owner}/${repo}`,
          branch,
          sourceFile: requestedPath,
          sourceType: requestedPath.toLowerCase().endsWith('.csv') ? 'csv_catalog' : 'json_catalog',
          availableCatalogFiles: [requestedPath],
          products,
        });
      }

      // Case B: Auto-discover product catalog JSON/CSV or product images from the repo tree
      const treeRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        { headers, signal: AbortSignal.timeout(12000) }
      );

      if (!treeRes.ok) {
        return res.status(502).json({
          ok: false,
          error: `Could not inspect files in ${owner}/${repo} (HTTP ${treeRes.status}).`,
        });
      }

      const treeData = (await treeRes.json()) as {
        tree?: Array<{ path?: string; type?: string }>;
      };
      const blobPaths = (treeData.tree || [])
        .filter((entry) => entry.type === 'blob' && typeof entry.path === 'string')
        .map((entry) => entry.path as string);

      const { catalogFiles, imageFiles } = selectCatalogFilesFromTree(blobPaths);

      // Try highest-ranked catalog JSON/CSV files first
      for (const candidatePath of catalogFiles) {
        const text = await fetchRepoFileText(candidatePath, branch);
        if (!text) continue;
        const repoCtx = { owner, repo, branch, filePath: candidatePath };
        const parsed = candidatePath.toLowerCase().endsWith('.csv')
          ? parseProductsFromCsvText(text, repoCtx, existingSkus)
          : parseProductsFromJsonText(text, repoCtx, existingSkus);
        if (parsed.length > 0) {
          return res.json({
            ok: true,
            accountLogin: account.login,
            repoFullName: `${owner}/${repo}`,
            branch,
            sourceFile: candidatePath,
            sourceType: candidatePath.toLowerCase().endsWith('.csv') ? 'csv_catalog' : 'json_catalog',
            availableCatalogFiles: catalogFiles,
            products: parsed,
          });
        }
      }

      // Fallback: build reviewable product drafts from discovered product image assets in the repository
      if (imageFiles.length > 0) {
        const imageDrafts = buildCandidatesFromImageTree(
          imageFiles,
          { owner, repo, branch },
          existingSkus
        );
        if (imageDrafts.length > 0) {
          return res.json({
            ok: true,
            accountLogin: account.login,
            repoFullName: `${owner}/${repo}`,
            branch,
            sourceFile: `${imageDrafts.length} image asset(s)`,
            sourceType: 'image_assets',
            availableCatalogFiles: catalogFiles,
            products: imageDrafts,
          });
        }
      }

      return res.json({
        ok: true,
        accountLogin: account.login,
        repoFullName: `${owner}/${repo}`,
        branch,
        sourceFile: '',
        sourceType: 'none',
        availableCatalogFiles: catalogFiles,
        products: [],
        message: `No products.json, catalog.csv, or product image folder was found in ${owner}/${repo}. Try entering a specific JSON/CSV path or choosing another repository.`,
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: 'Network error while fetching product files from GitHub.',
      });
    }
  });

  // Free Worldwide Street-Address Autocomplete (OpenStreetMap Photon + Nominatim fallback — zero API keys or billing required)
  const addressSuggestCache = new Map<
    string,
    { expiresAt: number; suggestions: AddressSuggestion[] }
  >();

  app.get('/api/address/suggest', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const requestedLimit = Number(req.query.limit);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(8, Math.floor(requestedLimit)))
      : 6;

    if (rawQuery.length < 3 || rawQuery.length > 180) {
      return res.json({ ok: true, query: rawQuery, suggestions: [] });
    }

    const cacheKey = `${rawQuery.toLowerCase()}::${limit}`;
    const now = Date.now();
    const cached = addressSuggestCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return res.json({ ok: true, query: rawQuery, suggestions: cached.suggestions, cached: true });
    }

    const commonHeaders = {
      Accept: 'application/json',
      'Accept-Language': 'en',
      'User-Agent': 'BelvarawRawFashionHub/1.0 (https://belvaraw.com)',
    };

    let suggestions: AddressSuggestion[] = [];

    // Primary: Photon by Komoot (OpenStreetMap worldwide address search, free, fast)
    try {
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(rawQuery)}&limit=${limit + 2}&lang=en`;
      const photonRes = await fetch(photonUrl, {
        headers: commonHeaders,
        signal: AbortSignal.timeout(4500),
      });
      if (photonRes.ok) {
        const photonJson = (await photonRes.json()) as { features?: PhotonFeature[] };
        suggestions = normalizePhotonFeatures(photonJson.features, limit);
      }
    } catch {
      // Fall through to OpenStreetMap Nominatim
    }

    // Fallback: OpenStreetMap Nominatim worldwide geocoder
    if (suggestions.length === 0) {
      try {
        const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=${limit}&q=${encodeURIComponent(rawQuery)}`;
        const nomRes = await fetch(nominatimUrl, {
          headers: commonHeaders,
          signal: AbortSignal.timeout(5000),
        });
        if (nomRes.ok) {
          const nomJson = (await nomRes.json()) as NominatimSearchItem[];
          suggestions = normalizeNominatimResults(nomJson, limit);
        }
      } catch {
        // Return empty list gracefully so manual address input always works
      }
    }

    if (suggestions.length > 0) {
      if (addressSuggestCache.size >= 250) {
        const firstKey = addressSuggestCache.keys().next().value;
        if (firstKey) addressSuggestCache.delete(firstKey);
      }
      addressSuggestCache.set(cacheKey, {
        expiresAt: now + 10 * 60 * 1000,
        suggestions,
      });
    }

    return res.json({
      ok: true,
      query: rawQuery,
      suggestions,
    });
  });

  // =========================================================================
  // Email Verification Code (6-Digit OTP) Sign-Up & Sign-In Endpoints
  // =========================================================================
  const AUTH_CODE_SIGNING_SECRET =
    process.env.AUTH_CODE_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
  const AUTH_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
  const AUTH_CODE_MAX_ATTEMPTS = 5;
  const AUTH_CODE_RESEND_COOLDOWN_MS = 15 * 1000;
  const AUTH_CODE_HOURLY_LIMIT = 8;
  const AUTH_CODE_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  interface AuthCodeChallenge {
    email: string;
    mode: 'signin' | 'signup';
    displayName: string;
    salt: string;
    codeHash: string;
    createdAt: number;
    expiresAt: number;
    attempts: number;
  }

  interface CodeAuthAccount {
    uid: string;
    email: string;
    displayName: string;
    createdAt: string;
    lastLoginAt: string;
  }

  interface CodeAuthSessionRecord {
    uid: string;
    email: string;
    displayName: string;
    expiresAt: number;
  }

  const authCodeChallenges = new Map<string, AuthCodeChallenge>();
  const authCodeRequestTimestamps = new Map<string, number[]>();
  const codeAuthAccounts = new Map<string, CodeAuthAccount>();
  const codeAuthSessions = new Map<string, CodeAuthSessionRecord>();

  function hashAuthOtp(email: string, salt: string, code: string): string {
    return crypto
      .createHmac('sha256', AUTH_CODE_SIGNING_SECRET)
      .update(`${salt}:${email}:${code}`)
      .digest('hex');
  }

  function hashSessionToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  function safeHexEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
    } catch {
      return false;
    }
  }

  function deriveCodeUserUid(email: string): string {
    const digest = crypto
      .createHmac('sha256', AUTH_CODE_SIGNING_SECRET)
      .update(`uid:${email}`)
      .digest('hex')
      .slice(0, 20);
    return `code-${digest}`;
  }

  app.post('/api/auth/code/request', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const mode: 'signin' | 'signup' = body.mode === 'signup' ? 'signup' : 'signin';
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 80) : '';
    const storeContact = extractStoreContact(body.storeContact, req);

    if (!isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (mode === 'signup' && displayName.length < 2) {
      return res.status(400).json({
        ok: false,
        error: 'Please enter your full name (at least 2 characters) to create an account.',
      });
    }

    const now = Date.now();
    const recent = (authCodeRequestTimestamps.get(email) || []).filter(
      (ts) => now - ts < 60 * 60 * 1000
    );
    const lastTs = recent[recent.length - 1] || 0;
    if (lastTs && now - lastTs < AUTH_CODE_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((AUTH_CODE_RESEND_COOLDOWN_MS - (now - lastTs)) / 1000);
      return res.status(429).json({
        ok: false,
        error: `Please wait ${waitSec}s before requesting another verification code.`,
      });
    }
    if (recent.length >= AUTH_CODE_HOURLY_LIMIT) {
      return res.status(429).json({
        ok: false,
        error: 'Too many verification code requests for this email. Please try again later.',
      });
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashAuthOtp(email, salt, code);

    authCodeChallenges.set(email, {
      email,
      mode,
      displayName,
      salt,
      codeHash,
      createdAt: now,
      expiresAt: now + AUTH_CODE_TTL_MS,
      attempts: 0,
    });
    authCodeRequestTimestamps.set(email, [...recent, now]);

    const actionLabel = mode === 'signup' ? 'Create Account' : 'Sign In';
    const subject = `Your Belvaraw Raw Fashion Hub ${actionLabel} Code: ${code}`;
    const greetingName = displayName || codeAuthAccounts.get(email)?.displayName || 'there';
    const textBody = [
      `BELVARAW RAW FASHION HUB — ${actionLabel.toUpperCase()} VERIFICATION CODE`,
      `--------------------------------------------------`,
      `Hello ${greetingName},`,
      ``,
      `Use the 6-digit verification code below to complete your ${actionLabel.toLowerCase()}:`,
      ``,
      `    ${code}`,
      ``,
      `This one-time code expires in 10 minutes. If you did not request this code, you can safely ignore this email.`,
      buildContactFooterText(storeContact),
    ].join('\n');

    const htmlBody = `
      <div style="font-family:Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#111111;border:1px solid #EAEAEA;padding:32px;background:#FFFFFF;">
        <p style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#737373;font-weight:600;margin:0 0 10px;">Belvaraw Raw Fashion Hub</p>
        <h2 style="margin:0 0 14px;font-size:20px;font-weight:600;color:#111111;">Your ${escapeHtml(actionLabel)} Verification Code</h2>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#3F3F46;">
          Hello ${escapeHtml(greetingName)}, enter this one-time 6-digit code to ${mode === 'signup' ? 'complete your account registration' : 'sign in securely'}:
        </p>
        <div style="margin:0 0 22px;padding:18px 24px;background:#FAFAFA;border:1px solid #111111;text-align:center;">
          <span style="font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:700;letter-spacing:0.32em;color:#111111;">${escapeHtml(code)}</span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#525252;">
          This code expires in 10 minutes and can only be used once. If you did not request it, simply ignore this message.
        </p>
        ${buildContactFooterHtml(storeContact)}
      </div>
    `.trim();

    if (isSmtpConfigured()) {
      const sent = await sendLiveEmail({
        to: email,
        subject,
        text: textBody,
        html: htmlBody,
        fromFallback: storeContact.email,
      });
      if (!sent.ok) {
        authCodeChallenges.delete(email);
        return res.status(502).json({
          ok: false,
          deliveryMode: 'smtp_error',
          error: sent.error || 'Could not send verification code email right now.',
        });
      }
      return res.json({
        ok: true,
        deliveryMode: 'smtp',
        expiresInSeconds: Math.floor(AUTH_CODE_TTL_MS / 1000),
        message: `A 6-digit verification code has been sent to ${email}.`,
      });
    }

    // Preview mode when no live mail provider (Resend/SMTP) is connected yet
    return res.json({
      ok: true,
      deliveryMode: 'preview_queue',
      expiresInSeconds: Math.floor(AUTH_CODE_TTL_MS / 1000),
      previewCode: code,
      message: `Verification code generated for ${email}. Connect Resend or SMTP in Admin to deliver codes to live inboxes.`,
    });
  });

  app.post('/api/auth/code/verify', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawCode = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
    const mode: 'signin' | 'signup' = body.mode === 'signup' ? 'signup' : 'signin';
    const incomingName =
      typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 80) : '';

    if (!isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (!/^\d{6}$/.test(rawCode)) {
      return res.status(400).json({ ok: false, error: 'Please enter the 6-digit verification code.' });
    }

    const challenge = authCodeChallenges.get(email);
    if (!challenge) {
      return res.status(400).json({
        ok: false,
        error: 'No active verification code found for this email. Request a new code to continue.',
      });
    }

    const now = Date.now();
    if (now > challenge.expiresAt) {
      authCodeChallenges.delete(email);
      return res.status(400).json({
        ok: false,
        error: 'This verification code has expired. Please request a new code.',
      });
    }

    if (challenge.attempts >= AUTH_CODE_MAX_ATTEMPTS) {
      authCodeChallenges.delete(email);
      return res.status(429).json({
        ok: false,
        error: 'Too many incorrect attempts. Please request a new verification code.',
      });
    }

    const candidateHash = hashAuthOtp(email, challenge.salt, rawCode);
    if (!safeHexEqual(candidateHash, challenge.codeHash)) {
      challenge.attempts += 1;
      const remaining = Math.max(0, AUTH_CODE_MAX_ATTEMPTS - challenge.attempts);
      if (remaining === 0) {
        authCodeChallenges.delete(email);
        return res.status(429).json({
          ok: false,
          error: 'Incorrect code. Maximum attempts reached—please request a new verification code.',
        });
      }
      return res.status(401).json({
        ok: false,
        error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    // Single-use: consume challenge immediately upon valid verification
    authCodeChallenges.delete(email);

    const existingAccount = codeAuthAccounts.get(email);
    const nowIso = new Date().toISOString();
    const resolvedName =
      incomingName ||
      challenge.displayName ||
      existingAccount?.displayName ||
      email.split('@')[0] ||
      'Belvaraw Member';

    const account: CodeAuthAccount = existingAccount
      ? {
          ...existingAccount,
          displayName: incomingName || challenge.displayName || existingAccount.displayName,
          lastLoginAt: nowIso,
        }
      : {
          uid: deriveCodeUserUid(email),
          email,
          displayName: resolvedName,
          createdAt: nowIso,
          lastLoginAt: nowIso,
        };
    codeAuthAccounts.set(email, account);

    const sessionToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(sessionToken);
    codeAuthSessions.set(tokenHash, {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      expiresAt: now + AUTH_CODE_SESSION_TTL_MS,
    });

    return res.json({
      ok: true,
      isNewAccount: !existingAccount || mode === 'signup',
      sessionToken,
      user: {
        uid: account.uid,
        email: account.email,
        displayName: account.displayName,
        emailVerified: true,
        authMethod: 'code' as const,
      },
    });
  });

  app.get('/api/auth/code/session', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.json({ ok: false, authenticated: false, user: null });
    }
    const tokenHash = hashSessionToken(token);
    const record = codeAuthSessions.get(tokenHash);
    if (!record || Date.now() > record.expiresAt) {
      if (record) codeAuthSessions.delete(tokenHash);
      return res.json({ ok: false, authenticated: false, user: null });
    }
    return res.json({
      ok: true,
      authenticated: true,
      user: {
        uid: record.uid,
        email: record.email,
        displayName: record.displayName,
        emailVerified: true,
        authMethod: 'code' as const,
      },
    });
  });

  app.post('/api/auth/code/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      codeAuthSessions.delete(hashSessionToken(token));
    }
    return res.json({ ok: true });
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = resolveRequestWebsiteUrl(req);
    const xml = buildXmlSitemap({
      baseUrl,
      products: INITIAL_PRODUCTS,
      categories: DEFAULT_STORE_CATEGORIES,
      storeReviewsEnabled: true,
    });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(xml);
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolveRequestWebsiteUrl(req);
    const txt = buildRobotsTxt(baseUrl);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(txt);
  });

  // Admin Hero Fashion Video Upload (MP4 / WebM / MOV up to 30MB)
  app.post(
    '/api/media/hero-video',
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '30mb',
    }),
    async (req, res) => {
      const adminCheck = await verifyAdminBearerToken(req.headers.authorization);
      if (!adminCheck.ok) {
        return res.status(adminCheck.status).json({ ok: false, error: adminCheck.error });
      }

      const bodyBuffer = req.body;
      if (!Buffer.isBuffer(bodyBuffer) || bodyBuffer.length < 32) {
        return res.status(400).json({
          ok: false,
          error: 'No valid video file received. Upload an MP4 or WebM fashion video (max 30MB).',
        });
      }

      const contentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();

      // Verify container magic bytes to prevent non-video uploads
      const isMp4OrMov =
        bodyBuffer.length >= 12 && bodyBuffer.subarray(4, 8).toString('ascii') === 'ftyp';
      const isWebm =
        bodyBuffer.length >= 4 &&
        bodyBuffer[0] === 0x1a &&
        bodyBuffer[1] === 0x45 &&
        bodyBuffer[2] === 0xdf &&
        bodyBuffer[3] === 0xa3;

      if (!isMp4OrMov && !isWebm) {
        return res.status(400).json({
          ok: false,
          error: 'Unsupported video file format. Please upload a standard MP4, MOV, or WebM video.',
        });
      }

      const ext = isWebm || contentType === 'video/webm' ? 'webm' : 'mp4';
      const fileName = `hero-custom-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const assetsDir = path.resolve(__dirname, 'public', 'assets');
      const targetPath = path.join(assetsDir, fileName);

      try {
        await fs.promises.mkdir(assetsDir, { recursive: true });
        await fs.promises.writeFile(targetPath, bodyBuffer);
        return res.json({
          ok: true,
          url: `/assets/${fileName}`,
          bytes: bodyBuffer.length,
        });
      } catch (err) {
        console.error('[hero-video] Failed to save uploaded video:', err);
        return res.status(500).json({
          ok: false,
          error: 'Could not save the uploaded video file. Please try again or paste a video link.',
        });
      }
    }
  );

  // ==================== GEMINI STORE AI ROUTES (Server-Side Only) ====================
  const aiStylistRateWindow = new Map<string, { count: number; resetAt: number }>();

  function getServerGeminiClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return null;
    return new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  function isTransientGeminiError(err: unknown): boolean {
    const upper = (err instanceof Error ? err.message : String(err || '')).toUpperCase();
    return (
      upper.includes('503') ||
      upper.includes('UNAVAILABLE') ||
      upper.includes('HIGH DEMAND') ||
      upper.includes('TIMEOUT')
    );
  }

  async function generateStoreGeminiContent(
    ai: GoogleGenAI,
    params: {
      contents: string;
      systemInstruction?: string;
      responseMimeType?: string;
      responseSchema?: Record<string, unknown>;
    }
  ): Promise<{ text: string; modelUsed: string }> {
    const baseConfig: Record<string, unknown> = {};
    if (params.systemInstruction) baseConfig.systemInstruction = params.systemInstruction;
    if (params.responseMimeType) baseConfig.responseMimeType = params.responseMimeType;
    if (params.responseSchema) baseConfig.responseSchema = params.responseSchema;

    // Primary attempt on gemini-4-hydrogen with an 8s timeout guard so shoppers never wait on 503 stalls
    try {
      const primaryPromise = ai.models.generateContent({
        model: GEMINI_STORE_MODEL,
        contents: params.contents,
        config: {
          ...baseConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      const res = await Promise.race([
        primaryPromise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('GEMINI_PRIMARY_TIMEOUT')), 8000)
        ),
      ]);
      return { text: res.text || '', modelUsed: GEMINI_STORE_MODEL };
    } catch (err) {
      if (!isTransientGeminiError(err)) throw err;
    }

    // Immediate failover to gemini-3.5-flash-lite (with 1 brief retry on transient 503)
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const fallbackRes = await ai.models.generateContent({
          model: GEMINI_FALLBACK_MODEL,
          contents: params.contents,
          config: baseConfig,
        });
        return { text: fallbackRes.text || '', modelUsed: GEMINI_FALLBACK_MODEL };
      } catch (err) {
        if (!isTransientGeminiError(err) || attempt === 1) throw err;
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
    }
    throw new Error('GEMINI_UNAVAILABLE');
  }

  function classifyGeminiUpstreamError(err: unknown): { status: number; message: string } {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown AI error');
    const upper = rawMsg.toUpperCase();
    if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
      return {
        status: 502,
        message:
          'Gemini rejected the configured API key. Please check GEMINI_API_KEY in Settings → Secrets.',
      };
    }
    if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
      return {
        status: 429,
        message:
          'Gemini rate limit reached right now. Please wait a moment and try again, or check your API quota in Settings → Secrets.',
      };
    }
    if (upper.includes('503') || upper.includes('UNAVAILABLE')) {
      return {
        status: 503,
        message: 'Gemini is experiencing temporary high demand. Please retry in a few seconds.',
      };
    }
    return {
      status: 502,
      message: 'Store AI could not complete that request right now. Please try again shortly.',
    };
  }

  app.get('/api/ai/status', (_req, res) => {
    const connected = Boolean(process.env.GEMINI_API_KEY?.trim());
    return res.json({
      ok: true,
      connected,
      model: GEMINI_STORE_MODEL,
    });
  });

  app.post('/api/ai/stylist', async (req, res) => {
    // Lightweight IP rate limit (25 requests per 60s)
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = aiStylistRateWindow.get(ip);
    if (!bucket || now > bucket.resetAt) {
      aiStylistRateWindow.set(ip, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 25) {
      return res.status(429).json({
        ok: false,
        error: 'Too many Style Advisor messages in a short window. Please wait a minute and try again.',
      });
    } else {
      bucket.count += 1;
    }

    const ai = getServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'Store AI is not active yet because GEMINI_API_KEY is not configured in the server environment Secrets.',
      });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 600) : '';
    if (!message) {
      return res.status(400).json({ ok: false, error: 'Please enter a styling question.' });
    }

    const catalog = sanitizeIncomingCatalogItems(body.catalog, 40);
    const validProductIds = new Set(catalog.map((c) => c.id));
    const history = sanitizeStylistHistory(body.history, 8);
    const aiCfg = normalizeStoreAiConfig({
      tone: typeof body.tone === 'string' ? (body.tone as 'editorial' | 'warm' | 'concise') : 'editorial',
    });
    const focusedProductName =
      typeof body.focusedProductName === 'string'
        ? body.focusedProductName.trim().slice(0, 120)
        : '';
    const storeCity =
      typeof body.storeCity === 'string' ? body.storeCity.trim().slice(0, 80) : 'Lagos, Nigeria';

    const catalogSummary =
      catalog.length > 0
        ? catalog
            .map(
              (item) =>
                `- ID: ${item.id} | Name: ${item.name} | Category: ${item.category} | Price: ${item.priceFormatted} | InStock: ${item.inStock ? 'Yes' : 'Sold Out'} | Colors: ${item.colors.join(', ') || 'Standard'} | Sizes: ${item.sizes.join(', ') || 'Standard'} | Note: ${item.description}`
            )
            .join('\n')
        : '(Catalog currently has no published items.)';

    const historyTranscript =
      history.length > 0
        ? history
            .map((m) => `${m.role === 'user' ? 'Client' : 'Belvaraw Stylist'}: ${m.text}`)
            .join('\n')
        : '';

    const systemInstruction = [
      'You are the Belvaraw Raw Fashion Hub Style Advisor & Personal Shopper.',
      getToneSystemDirective(aiCfg.tone),
      `Store home studio: ${storeCity}. Worldwide express delivery and 14-day returns are available.`,
      'Recommend ONLY products from the LIVE STORE CATALOG provided below, using their exact IDs in recommendedProductIds. Never invent products or prices.',
      'Keep replies concise (2 to 4 sentences max) and practical. Provide 2 to 3 short, clickable follow-up prompts.',
    ].join(' ');

    const promptParts = [
      `LIVE STORE CATALOG:\n${catalogSummary}`,
      focusedProductName ? `CLIENT IS CURRENTLY VIEWING: ${focusedProductName}` : '',
      historyTranscript ? `RECENT CONVERSATION:\n${historyTranscript}` : '',
      `NEW CLIENT MESSAGE:\n${message}`,
    ].filter(Boolean);

    try {
      const { text, modelUsed } = await generateStoreGeminiContent(ai, {
        contents: promptParts.join('\n\n'),
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Concise, tailored styling reply to the shopper (2-4 sentences).',
            },
            recommendedProductIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 3 exact product IDs from the provided LIVE STORE CATALOG.',
            },
            followUpPrompts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 3 short follow-up questions the shopper can click next.',
            },
          },
          required: ['reply', 'recommendedProductIds', 'followUpPrompts'],
        },
      });

      const parsed = parseStylistStructuredResponse(text, validProductIds);
      return res.json({
        ok: true,
        model: modelUsed,
        reply: parsed.reply,
        recommendedProductIds: parsed.recommendedProductIds,
        followUpPrompts: parsed.followUpPrompts,
      });
    } catch (err) {
      console.error('[ai/stylist] Gemini error:', err instanceof Error ? err.message : err);
      const mapped = classifyGeminiUpstreamError(err);
      return res.status(mapped.status).json({ ok: false, error: mapped.message });
    }
  });

  app.post('/api/ai/product-copy', async (req, res) => {
    const adminCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminCheck.ok) {
      return res.status(adminCheck.status).json({ ok: false, error: adminCheck.error });
    }

    const ai = getServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'GEMINI_API_KEY is not configured in server environment Secrets yet. Add it in Settings → Secrets to activate AI copywriting.',
      });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawText = typeof body.rawText === 'string' ? body.rawText.trim().slice(0, 2000) : '';
    const currentName = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const currentCategory =
      typeof body.category === 'string' ? body.category.trim().slice(0, 48) : 'Outerwear';
    const currentDescription =
      typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '';
    const allowedCategories = Array.isArray(body.allowedCategories)
      ? body.allowedCategories
          .filter((c): c is string => typeof c === 'string')
          .map((c) => c.trim().slice(0, 48))
          .filter(Boolean)
          .slice(0, 24)
      : ['Outerwear', 'Tops', 'Bottoms', 'Tracksuits', 'Men', 'Women', 'Bags', 'Shoes', 'Accessories'];

    if (!rawText && !currentName && !currentDescription) {
      return res.status(400).json({
        ok: false,
        error: 'Paste rough product notes or enter a product title first before enhancing with AI.',
      });
    }

    try {
      const { text, modelUsed } = await generateStoreGeminiContent(ai, {
        contents: [
          `Allowed store categories: ${allowedCategories.join(', ')}`,
          rawText ? `Raw supplier / quick drop notes:\n${rawText}` : '',
          currentName ? `Current title: ${currentName}` : '',
          currentCategory ? `Current category: ${currentCategory}` : '',
          currentDescription ? `Current description: ${currentDescription}` : '',
          'Return a refined luxury fashion product title (uppercase editorial style), best matching category from the allowed list, a crisp 2-3 sentence product description emphasizing silhouette, fabric, and finish, and 3 short highlights.',
        ]
          .filter(Boolean)
          .join('\n\n'),
        systemInstruction:
          'You are the senior fashion copywriter for Belvaraw Raw Fashion Hub. Write clean, modern luxury e-commerce copy with no clichés, no emojis, and no markdown formatting.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Refined uppercase fashion product title.' },
            category: {
              type: Type.STRING,
              description: 'Best matching category from the allowed categories list.',
            },
            description: {
              type: Type.STRING,
              description: 'Polished 2-3 sentence luxury fashion product description.',
            },
            highlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 concise fabric/construction highlights.',
            },
          },
          required: ['name', 'category', 'description', 'highlights'],
        },
      });

      const parsed = parseProductCopyStructuredResponse(
        text,
        currentName || 'BELVARAW ARCHIVE PIECE',
        currentCategory
      );
      return res.json({
        ok: true,
        model: modelUsed,
        ...parsed,
      });
    } catch (err) {
      console.error('[ai/product-copy] Gemini error:', err instanceof Error ? err.message : err);
      const mapped = classifyGeminiUpstreamError(err);
      return res.status(mapped.status).json({ ok: false, error: mapped.message });
    }
  });

  app.post('/api/ai/test', async (req, res) => {
    const adminCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminCheck.ok) {
      return res.status(adminCheck.status).json({ ok: false, error: adminCheck.error });
    }

    const ai = getServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'GEMINI_API_KEY is not set in the server environment Secrets yet. Add GEMINI_API_KEY in Settings → Secrets and retry.',
      });
    }

    try {
      const started = Date.now();
      const { text, modelUsed } = await generateStoreGeminiContent(ai, {
        contents:
          'Write one crisp, 12-word luxury fashion greeting confirming Belvaraw Raw Fashion Hub Store AI is live.',
      });
      return res.json({
        ok: true,
        model: modelUsed,
        latencyMs: Date.now() - started,
        sampleReply: text.trim().slice(0, 240),
      });
    } catch (err) {
      console.error('[ai/test] Gemini error:', err instanceof Error ? err.message : err);
      const mapped = classifyGeminiUpstreamError(err);
      return res.status(mapped.status).json({ ok: false, error: mapped.message });
    }
  });

  // Serve public/assets directly so runtime-uploaded hero videos load immediately in dev & prod
  app.use('/assets', express.static(path.resolve(__dirname, 'public', 'assets')));

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Belvaraw Raw Fashion Hub server running on http://0.0.0.0:${PORT}`);
    // Automatically run daily admin email dispatch on boot and every 30 minutes
    setTimeout(() => {
      runServerDailyEmailCheck().catch(() => {
        // Error already tracked in dailySchedulerState
      });
    }, 5000);
    setInterval(() => {
      runServerDailyEmailCheck().catch(() => {
        // Error already tracked in dailySchedulerState
      });
    }, 30 * 60 * 1000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
