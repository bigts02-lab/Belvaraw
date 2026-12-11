import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { auth } from '../firebase';
import type {
  AuthMethodKey,
  SocialLinkEntry,
  SocialPlatformId,
  StoreAiTone,
  StoreCurrency,
} from '../types';
import { countEnabledAuthMethods, normalizeAuthMethodsConfig } from '../utils/authHelpers';
import { normalizeStoreDiscountConfig } from '../utils/floatingBag';
import { normalizeStoreAiConfig } from '../utils/geminiStoreLogic';
import {
  DEFAULT_HERO_VIDEO_CONFIG,
  normalizeHeroVideoConfig,
  resolveHeroVideoSource,
  validateHeroVideoUrl,
} from '../utils/heroMedia';
import { CURRENCY_META, formatCurrency } from '../utils/inventoryLogic';
import { resolveLiveWebsiteUrl } from '../utils/mailConfig';
import {
  getVisibleSocialLinks,
  normalizeSocialLinks,
  sanitizeSocialUrl,
  SOCIAL_PLATFORMS,
} from '../utils/socialLinks';
import { SocialLinksBar, SocialPlatformIcon } from './SocialLinksBar';

const CURRENCY_OPTIONS: Array<{
  code: StoreCurrency;
  title: string;
  symbol: string;
  region: string;
}> = [
  { code: 'NGN', title: 'Nigerian Naira', symbol: '₦', region: 'Nigeria Primary Operations' },
  { code: 'USD', title: 'US Dollar', symbol: '$', region: 'Global / Americas Pricing' },
  { code: 'GBP', title: 'British Pound', symbol: '£', region: 'UK & Europe Pricing' },
];

export type AdminStoreSettingsSection =
  | 'currency'
  | 'hero'
  | 'discount'
  | 'ai'
  | 'contact'
  | 'auth';

interface AdminStoreSettingsPanelProps {
  initialSection?: AdminStoreSettingsSection;
  standaloneAiView?: boolean;
  onOpenQuickDrop?: () => void;
}

export function AdminStoreSettingsPanel({
  initialSection = 'currency',
  standaloneAiView = false,
  onOpenQuickDrop,
}: AdminStoreSettingsPanelProps = {}) {
  const { storeSettings, updateStoreSettings, updateAuthMethodEnabled } = useStore();
  const [activeSection, setActiveSection] = useState<AdminStoreSettingsSection>(initialSection);
  const [authToggleError, setAuthToggleError] = useState<string | null>(null);
  const [updatingMethod, setUpdatingMethod] = useState<AuthMethodKey | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const authMethods = normalizeAuthMethodsConfig(storeSettings.authMethods);
  const enabledAuthCount = countEnabledAuthMethods(authMethods);

  const [currency, setCurrency] = useState<StoreCurrency>(storeSettings.currency);
  const [ngnRate, setNgnRate] = useState(String(storeSettings.exchangeRates.NGN));
  const [gbpRate, setGbpRate] = useState(String(storeSettings.exchangeRates.GBP));

  const initialHero = normalizeHeroVideoConfig(storeSettings.contact.heroVideo);
  const [heroVideoUrl, setHeroVideoUrl] = useState(initialHero.videoUrl);
  const [heroEyebrow, setHeroEyebrow] = useState(initialHero.eyebrow);
  const [heroHeadline, setHeroHeadline] = useState(initialHero.headline);
  const [heroSubtitle, setHeroSubtitle] = useState(initialHero.subtitle);
  const [heroSaving, setHeroSaving] = useState(false);
  const [heroUploading, setHeroUploading] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [heroSavedNotice, setHeroSavedNotice] = useState<string | null>(null);
  const heroVideoFileInputRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState(storeSettings.contact.email);
  const [websiteUrl, setWebsiteUrl] = useState(storeSettings.contact.websiteUrl ?? '');
  const [phone, setPhone] = useState(storeSettings.contact.phone);
  const [whatsapp, setWhatsapp] = useState(storeSettings.contact.whatsapp);
  const [studioAddress, setStudioAddress] = useState(storeSettings.contact.studioAddress);
  const [cityCountry, setCityCountry] = useState(storeSettings.contact.cityCountry);
  const [businessHours, setBusinessHours] = useState(storeSettings.contact.businessHours);
  const [shippingOrigin, setShippingOrigin] = useState(storeSettings.contact.shippingOrigin);
  const [instagramHandle, setInstagramHandle] = useState(storeSettings.contact.instagramHandle);
  const [twitterHandle, setTwitterHandle] = useState(storeSettings.contact.twitterHandle);
  const [tiktokHandle, setTiktokHandle] = useState(storeSettings.contact.tiktokHandle);
  const [socialLinks, setSocialLinks] = useState<Record<SocialPlatformId, SocialLinkEntry>>(() =>
    normalizeSocialLinks(storeSettings.contact.socialLinks)
  );
  const initialDiscount = normalizeStoreDiscountConfig(storeSettings.contact.storeDiscount);
  const [discountEnabled, setDiscountEnabled] = useState(initialDiscount.enabled);
  const [discountCode, setDiscountCode] = useState(initialDiscount.code);
  const [discountPercentOff, setDiscountPercentOff] = useState(String(initialDiscount.percentOff));
  const [discountLabel, setDiscountLabel] = useState(initialDiscount.label || 'VIP Surprise Reward');
  const [discountSaving, setDiscountSaving] = useState(false);
  const [discountSavedNotice, setDiscountSavedNotice] = useState<string | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);

  const initialAi = normalizeStoreAiConfig(storeSettings.contact.aiAssistant);
  const [aiEnabled, setAiEnabled] = useState(initialAi.enabled);
  const [aiTone, setAiTone] = useState<StoreAiTone>(initialAi.tone);
  const [aiGreeting, setAiGreeting] = useState(initialAi.greeting);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiSavedNotice, setAiSavedNotice] = useState<string | null>(null);
  const [aiServerStatus, setAiServerStatus] = useState<{
    loading: boolean;
    connected: boolean;
    model: string;
  }>({ loading: true, connected: false, model: 'gemini-4-hydrogen' });
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  const [contactSavedNotice, setContactSavedNotice] = useState<string | null>(null);

  const autoDetectedWebsiteUrl = resolveLiveWebsiteUrl();

  useEffect(() => {
    setCurrency(storeSettings.currency);
    setNgnRate(String(storeSettings.exchangeRates.NGN));
    setGbpRate(String(storeSettings.exchangeRates.GBP));
    const syncedHero = normalizeHeroVideoConfig(storeSettings.contact.heroVideo);
    setHeroVideoUrl(syncedHero.videoUrl);
    setHeroEyebrow(syncedHero.eyebrow);
    setHeroHeadline(syncedHero.headline);
    setHeroSubtitle(syncedHero.subtitle);
    const syncedDiscount = normalizeStoreDiscountConfig(storeSettings.contact.storeDiscount);
    setDiscountEnabled(syncedDiscount.enabled);
    setDiscountCode(syncedDiscount.code);
    setDiscountPercentOff(String(syncedDiscount.percentOff));
    setDiscountLabel(syncedDiscount.label || 'VIP Surprise Reward');
    const syncedAi = normalizeStoreAiConfig(storeSettings.contact.aiAssistant);
    setAiEnabled(syncedAi.enabled);
    setAiTone(syncedAi.tone);
    setAiGreeting(syncedAi.greeting);
    setEmail(storeSettings.contact.email);
    setWebsiteUrl(storeSettings.contact.websiteUrl ?? '');
    setPhone(storeSettings.contact.phone);
    setWhatsapp(storeSettings.contact.whatsapp);
    setStudioAddress(storeSettings.contact.studioAddress);
    setCityCountry(storeSettings.contact.cityCountry);
    setBusinessHours(storeSettings.contact.businessHours);
    setShippingOrigin(storeSettings.contact.shippingOrigin);
    setInstagramHandle(storeSettings.contact.instagramHandle);
    setTwitterHandle(storeSettings.contact.twitterHandle);
    setTiktokHandle(storeSettings.contact.tiktokHandle);
    setSocialLinks(normalizeSocialLinks(storeSettings.contact.socialLinks));
  }, [storeSettings]);

  useEffect(() => {
    let active = true;
    fetch('/api/ai/status')
      .then((res) => res.json())
      .then((data: { connected?: boolean; model?: string }) => {
        if (!active) return;
        setAiServerStatus({
          loading: false,
          connected: Boolean(data.connected),
          model: data.model || 'gemini-4-hydrogen',
        });
      })
      .catch(() => {
        if (!active) return;
        setAiServerStatus({ loading: false, connected: false, model: 'gemini-4-hydrogen' });
      });
    return () => {
      active = false;
    };
  }, []);

  const parsedRates = {
    USD: 1,
    NGN: Math.max(1, Number(ngnRate) || 1550),
    GBP: Math.max(0.1, Number(gbpRate) || 0.79),
  };

  const handleCurrencySelect = async (nextCurrency: StoreCurrency) => {
    setCurrency(nextCurrency);
    await updateStoreSettings({
      currency: nextCurrency,
      exchangeRates: parsedRates,
    });
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateStoreSettings({
      currency,
      exchangeRates: parsedRates,
    });
  };

  const buildContactPayload = (
    nextSocialLinks: Record<SocialPlatformId, SocialLinkEntry>
  ) => ({
    ...storeSettings.contact,
    email: email.trim() || 'rawmarket360@gmail.com',
    websiteUrl: websiteUrl.trim() || undefined,
    phone: phone.trim(),
    whatsapp: whatsapp.trim(),
    studioAddress: studioAddress.trim(),
    cityCountry: cityCountry.trim() || 'Lagos, Nigeria',
    businessHours: businessHours.trim(),
    shippingOrigin: shippingOrigin.trim(),
    instagramHandle: instagramHandle.trim(),
    twitterHandle: twitterHandle.trim(),
    tiktokHandle: tiktokHandle.trim(),
    socialLinks: nextSocialLinks,
  });

  const handleSaveStoreDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDiscountError(null);
    setDiscountSavedNotice(null);

    const cleanedCode = discountCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const parsedPct = Math.round(Number(discountPercentOff));
    if (discountEnabled && cleanedCode.length < 3) {
      setDiscountError('Enter a discount code with at least 3 letters or numbers (e.g. BELVARAW15).');
      return;
    }
    if (discountEnabled && (!Number.isFinite(parsedPct) || parsedPct < 1 || parsedPct > 90)) {
      setDiscountError('Discount percentage must be between 1% and 90%.');
      return;
    }

    setDiscountSaving(true);
    try {
      const normalized = normalizeStoreDiscountConfig({
        enabled: discountEnabled,
        code: cleanedCode,
        percentOff: Number.isFinite(parsedPct) ? parsedPct : 15,
        label: discountLabel,
        updatedAt: new Date().toISOString(),
      });
      await updateStoreSettings({
        contact: {
          storeDiscount: normalized,
        },
      });
      setDiscountCode(normalized.code);
      setDiscountEnabled(normalized.enabled);
      setDiscountPercentOff(String(normalized.percentOff));
      setDiscountSavedNotice(
        normalized.enabled
          ? `Discount code ${normalized.code} (${normalized.percentOff}% off) is now live in the floating bag surprise popup and bag checkout.`
          : 'Store discount code disabled. Shoppers who trigger the bag surprise popup will see "Try again later — no discount code".'
      );
    } finally {
      setDiscountSaving(false);
    }
  };

  const handleSaveStoreAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiSavedNotice(null);
    setAiSaving(true);
    try {
      const normalized = normalizeStoreAiConfig({
        enabled: aiEnabled,
        tone: aiTone,
        greeting: aiGreeting,
        updatedAt: new Date().toISOString(),
      });
      await updateStoreSettings({
        contact: {
          aiAssistant: normalized,
        },
      });
      setAiEnabled(normalized.enabled);
      setAiTone(normalized.tone);
      setAiGreeting(normalized.greeting);
      setAiSavedNotice(
        normalized.enabled
          ? 'Store AI settings saved live. Shoppers can now chat with the Belvaraw Style Advisor.'
          : 'Storefront AI Style Advisor paused. Admin Quick Drop AI copywriting remains available.'
      );
    } finally {
      setAiSaving(false);
    }
  };

  const handleRunLiveAiTest = async () => {
    setAiTesting(true);
    setAiTestResult(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setAiTestResult({
          ok: false,
          message: 'Sign in with your verified Admin account to test the live Store AI endpoint.',
        });
        return;
      }
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sampleReply?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setAiTestResult({
          ok: false,
          message:
            data.error ||
            'Gemini did not respond. Verify GEMINI_API_KEY in your project Secrets.',
        });
        return;
      }
      setAiServerStatus((prev) => ({ ...prev, loading: false, connected: true }));
      setAiTestResult({
        ok: true,
        message: data.sampleReply || 'Belvaraw Store AI responded cleanly.',
        latencyMs: data.latencyMs,
      });
    } catch {
      setAiTestResult({
        ok: false,
        message: 'Network error reaching the Store AI backend.',
      });
    } finally {
      setAiTesting(false);
    }
  };

  const handleToggleSocialButton = async (platformId: SocialPlatformId) => {
    const currentEntry = socialLinks[platformId] ?? { enabled: false, url: '' };
    const nextEnabled = !currentEntry.enabled;
    const nextMap: Record<SocialPlatformId, SocialLinkEntry> = {
      ...socialLinks,
      [platformId]: {
        enabled: nextEnabled,
        url: nextEnabled ? currentEntry.url : '',
      },
    };
    setSocialLinks(nextMap);
    setContactSavedNotice(null);
    await updateStoreSettings({
      contact: buildContactPayload(nextMap),
    });
    setContactSavedNotice(
      nextEnabled
        ? 'Social button enabled and published live to the website footer.'
        : 'Social button hidden from the website.'
    );
  };

  const handleSocialUrlChange = (platformId: SocialPlatformId, nextUrl: string) => {
    const trimmedHasContent = nextUrl.trim().length > 0;
    setSocialLinks((prev) => ({
      ...prev,
      [platformId]: {
        enabled: trimmedHasContent ? true : prev[platformId]?.enabled ?? false,
        url: nextUrl,
      },
    }));
    setContactSavedNotice(null);
  };

  const handleClearSocialLink = async (platformId: SocialPlatformId) => {
    const nextMap: Record<SocialPlatformId, SocialLinkEntry> = {
      ...socialLinks,
      [platformId]: { enabled: false, url: '' },
    };
    setSocialLinks(nextMap);
    await updateStoreSettings({
      contact: buildContactPayload(nextMap),
    });
    setContactSavedNotice('Social link cleared and removed from the website.');
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSocials = normalizeSocialLinks(socialLinks);
    await updateStoreSettings({
      contact: buildContactPayload(cleanedSocials),
    });
    setContactSavedNotice('Store contact details and social buttons saved live across the website.');
  };

  const activeSocialPreview = getVisibleSocialLinks({
    ...storeSettings.contact,
    instagramHandle,
    twitterHandle,
    tiktokHandle,
    whatsapp,
    socialLinks,
  });

  const handleToggleAuthMethod = async (method: AuthMethodKey, nextEnabled: boolean) => {
    setAuthToggleError(null);
    setUpdatingMethod(method);
    const result = await updateAuthMethodEnabled(method, nextEnabled);
    setUpdatingMethod(null);
    if (!result.ok) {
      setAuthToggleError(
        result.error || 'At least one sign-in/sign-up method must remain enabled.'
      );
    }
  };

  const heroValidation = validateHeroVideoUrl(heroVideoUrl);
  const heroPreviewMedia = resolveHeroVideoSource(
    heroValidation.ok ? heroValidation.normalizedUrl : DEFAULT_HERO_VIDEO_CONFIG.videoUrl
  );

  const handleSaveHeroVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeroError(null);
    setHeroSavedNotice(null);

    const check = validateHeroVideoUrl(heroVideoUrl);
    if (!check.ok || !check.normalizedUrl) {
      setHeroError(check.error || 'Enter a valid YouTube, Vimeo, or MP4/WebM fashion video URL.');
      return;
    }

    setHeroSaving(true);
    try {
      const normalized = normalizeHeroVideoConfig({
        videoUrl: check.normalizedUrl,
        eyebrow: heroEyebrow,
        headline: heroHeadline,
        subtitle: heroSubtitle,
        updatedAt: new Date().toISOString(),
      });
      await updateStoreSettings({
        contact: {
          heroVideo: normalized,
        },
      });
      setHeroVideoUrl(normalized.videoUrl);
      setHeroSavedNotice(
        `Hero fashion video (${check.providerLabel || 'Active'}) saved and published live to the storefront.`
      );
    } finally {
      setHeroSaving(false);
    }
  };

  const handleRestoreDefaultHero = async () => {
    setHeroError(null);
    setHeroSavedNotice(null);
    setHeroSaving(true);
    try {
      const resetConfig = {
        ...DEFAULT_HERO_VIDEO_CONFIG,
        updatedAt: new Date().toISOString(),
      };
      await updateStoreSettings({
        contact: {
          heroVideo: resetConfig,
        },
      });
      setHeroVideoUrl(resetConfig.videoUrl);
      setHeroEyebrow(resetConfig.eyebrow);
      setHeroHeadline(resetConfig.headline);
      setHeroSubtitle(resetConfig.subtitle);
      setHeroSavedNotice('Default Belvaraw runway campaign video restored live.');
    } finally {
      setHeroSaving(false);
    }
  };

  const handleUploadHeroVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setHeroError(null);
    setHeroSavedNotice(null);

    const maxBytes = 30 * 1024 * 1024;
    if (file.size > maxBytes) {
      setHeroError('Video file exceeds 30MB. Compress to MP4/WebM or paste a YouTube/Vimeo link.');
      return;
    }

    setHeroUploading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setHeroError(
          'Sign in with your verified Admin account to upload local video files, or paste any YouTube, Vimeo, or HTTPS MP4 video link below.'
        );
        return;
      }

      const res = await fetch('/api/media/hero-video', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': file.type || 'video/mp4',
        },
        body: file,
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.url) {
        setHeroError(data.error || 'Video upload failed. You can also paste a YouTube, Vimeo, or MP4 link.');
        return;
      }

      const normalized = normalizeHeroVideoConfig({
        videoUrl: data.url,
        eyebrow: heroEyebrow,
        headline: heroHeadline,
        subtitle: heroSubtitle,
        updatedAt: new Date().toISOString(),
      });
      await updateStoreSettings({
        contact: {
          heroVideo: normalized,
        },
      });
      setHeroVideoUrl(normalized.videoUrl);
      setHeroSavedNotice('Uploaded fashion video saved and published live to the storefront.');
    } catch {
      setHeroError('Network error while uploading video. Please try again or paste a video link.');
    } finally {
      setHeroUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Settings Section Selector */}
      {!standaloneAiView && (
        <div className="bg-white border border-[#E2E8F0] p-3 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Store settings sections" className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'currency'}
            onClick={() => setActiveSection('currency')}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'currency'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Pricing &amp; Currency ({currency})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="admin-settings-tab-hero"
            aria-selected={activeSection === 'hero'}
            onClick={() => {
              setActiveSection('hero');
              setHeroError(null);
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'hero'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Hero Fashion Video
          </button>
          <button
            type="button"
            role="tab"
            data-testid="admin-settings-tab-discount"
            aria-selected={activeSection === 'discount'}
            onClick={() => {
              setActiveSection('discount');
              setDiscountError(null);
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'discount'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Discount Code ({discountEnabled && discountCode ? `${discountCode}` : 'Off'})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="admin-settings-tab-ai"
            aria-selected={activeSection === 'ai'}
            onClick={() => {
              setActiveSection('ai');
              setAiSavedNotice(null);
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'ai'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Store AI ({aiEnabled ? 'On' : 'Off'})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="admin-settings-tab-contact"
            aria-selected={activeSection === 'contact'}
            onClick={() => setActiveSection('contact')}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'contact'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Flagship Studio Contact &amp; Socials ({activeSocialPreview.length})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="admin-settings-tab-auth"
            aria-selected={activeSection === 'auth'}
            onClick={() => {
              setActiveSection('auth');
              setAuthToggleError(null);
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'auth'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Sign-In &amp; Sign-Up Methods ({enabledAuthCount}/3)
          </button>
        </div>
          <span className="text-xs text-[#64748B] px-1">
            Changes sync live across storefront &amp; daily branded emails
          </span>
        </div>
      )}

      {/* 1D. Store AI & Gemini Features Panel */}
      {activeSection === 'ai' && (
        <section
          data-testid="admin-store-ai-panel"
          className="bg-white border border-[#E2E8F0] p-6 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                <span>Belvaraw Store AI</span>
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Powers the shopper Style Advisor drawer and Admin Quick Drop copywriting automatically using your server-side Gemini integration.
              </p>
            </div>
            <span
              data-testid="admin-ai-connection-badge"
              className={`text-xs font-mono font-semibold px-3 py-1.5 border self-start sm:self-auto ${
                aiServerStatus.loading
                  ? 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                  : aiServerStatus.connected
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {aiServerStatus.loading
                ? 'Checking...'
                : aiServerStatus.connected
                ? 'Gemini Connected'
                : 'Not Connected'}
            </span>
          </div>

          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0A0A0A]">
                Live Connection Check
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Verify that your server-side Gemini integration responds live for shoppers and product copywriting.
              </p>
            </div>
            <button
              type="button"
              data-testid="admin-ai-test-btn"
              disabled={aiTesting}
              onClick={() => void handleRunLiveAiTest()}
              className="h-10 px-4 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#262626] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-55"
            >
              {aiTesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#F5D06B]" aria-hidden="true" />
              )}
              <span>{aiTesting ? 'Testing...' : 'Run Live AI Test'}</span>
            </button>
          </div>

          {aiTestResult && (
            <div
              role={aiTestResult.ok ? 'status' : 'alert'}
              data-testid="admin-ai-test-result"
              className={`p-3.5 border text-sm flex items-start gap-2.5 ${
                aiTestResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {aiTestResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="space-y-0.5">
                <p className="font-medium">{aiTestResult.message}</p>
                {typeof aiTestResult.latencyMs === 'number' && (
                  <p className="text-xs opacity-80 font-mono">
                    Verified live in {aiTestResult.latencyMs}ms
                  </p>
                )}
              </div>
            </div>
          )}

          {aiSavedNotice && (
            <div
              role="status"
              className="p-3.5 border border-emerald-200 bg-emerald-50 text-sm text-emerald-900 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{aiSavedNotice}</span>
            </div>
          )}

          <form onSubmit={handleSaveStoreAi} className="space-y-5">
            <div className="flex items-center justify-between gap-4 p-4 border border-[#E2E8F0] bg-white">
              <div>
                <h3 className="text-sm font-semibold text-[#0A0A0A]">
                  Show AI Style Advisor on Storefront
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Lets visitors ask for outfit pairings, sizing guidance, and live catalog recommendations from the storefront and menu.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="admin-ai-enable-switch"
                aria-checked={aiEnabled}
                onClick={() => setAiEnabled((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 items-center border transition-colors cursor-pointer shrink-0 ${
                  aiEnabled ? 'bg-[#0A0A0A] border-[#0A0A0A]' : 'bg-[#E2E8F0] border-[#CBD5E1]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 bg-white transition-transform ${
                    aiEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-ai-tone"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#334155] mb-1.5"
                >
                  Advisor Brand Voice
                </label>
                <select
                  id="admin-ai-tone"
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value as StoreAiTone)}
                  className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                >
                  <option value="editorial">Editorial Luxury Atelier</option>
                  <option value="warm">Warm &amp; Attentive Personal Shopper</option>
                  <option value="concise">Crisp &amp; Concise Modern</option>
                </select>
              </div>
              <div className="flex flex-col justify-end">
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Admin Quick Drop also includes an <strong>Enhance with AI</strong> button to polish raw product descriptions with Gemini automatically.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-ai-greeting"
                className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#334155] mb-1.5"
              >
                Style Advisor Welcome Message
              </label>
              <textarea
                id="admin-ai-greeting"
                rows={3}
                maxLength={260}
                value={aiGreeting}
                onChange={(e) => setAiGreeting(e.target.value)}
                className="w-full p-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={aiSaving}
                data-testid="admin-ai-save-btn"
                className="h-10 px-6 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#262626] inline-flex items-center gap-2 cursor-pointer disabled:opacity-55"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{aiSaving ? 'Saving...' : 'Save Store AI Settings'}</span>
              </button>
            </div>
          </form>

          <div className="pt-5 border-t border-[#E2E8F0] space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0A0A0A]">
              Features Powered Automatically
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 border border-[#E2E8F0] bg-[#F8FAFC] space-y-1.5">
                <p className="text-sm font-semibold text-[#0A0A0A]">
                  Storefront AI Style Advisor
                </p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Appears in the main storefront Menu and the Personal Styling band so shoppers can ask for outfit pairings, sizing advice, and instant clickable product recommendations.
                </p>
              </div>
              <div className="p-4 border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-[#0A0A0A]">
                    Quick Drop AI Copywriter
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Use the Enhance with AI button inside Quick Drop Product to polish product titles, luxury descriptions, and highlights before publishing.
                  </p>
                </div>
                {onOpenQuickDrop && (
                  <div>
                    <button
                      type="button"
                      data-testid="admin-ai-open-quick-drop-btn"
                      onClick={onOpenQuickDrop}
                      className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 cursor-pointer"
                    >
                      Open Quick Drop Product
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 1C. Storewide Discount Code Setup (Connected to Floating Bag Surprise Popup & Checkout) */}
      {activeSection === 'discount' && (
        <section className="bg-white border border-[#E2E8F0] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                <span>Store Discount Code &amp; Floating Bag Reward</span>
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Configure an active store discount code. When shoppers tap the moveable floating bag 7 times, they unlock this code — or see &ldquo;Try again later — no discount code&rdquo; when disabled.
              </p>
            </div>
            <span
              className={`text-xs font-mono uppercase tracking-[0.12em] px-3 py-1.5 border self-start sm:self-auto ${
                discountEnabled && discountCode
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]'
              }`}
            >
              {discountEnabled && discountCode ? `${discountCode} · ${discountPercentOff}% OFF` : 'No Active Code'}
            </span>
          </div>

          {discountError && (
            <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{discountError}</span>
            </div>
          )}

          {discountSavedNotice && (
            <div
              role="status"
              data-testid="admin-discount-saved-notice"
              className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{discountSavedNotice}</span>
            </div>
          )}

          <form onSubmit={handleSaveStoreDiscount} className="space-y-5 max-w-2xl">
            <div className="flex items-center justify-between p-4 border border-[#E2E8F0] bg-[#F8FAFC]">
              <div>
                <p className="text-sm font-semibold text-[#0A0A0A]">Enable Store Discount Code</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Turn ON to reveal this promo code when shoppers unlock the floating bag reward and allow redemption in bag checkout.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="admin-discount-enabled-toggle"
                aria-checked={discountEnabled}
                onClick={() => {
                  setDiscountEnabled((prev) => !prev);
                  setDiscountSavedNotice(null);
                  setDiscountError(null);
                }}
                className={`relative inline-flex h-7 w-12 items-center border transition-colors cursor-pointer shrink-0 ${
                  discountEnabled
                    ? 'bg-[#0A0A0A] border-[#0A0A0A]'
                    : 'bg-[#E2E8F0] border-[#CBD5E1]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 bg-white transition-transform ${
                    discountEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-discount-code-input"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#334155] mb-1.5"
                >
                  Promo Code
                </label>
                <input
                  id="admin-discount-code-input"
                  data-testid="admin-discount-code-input"
                  type="text"
                  value={discountCode}
                  onChange={(e) => {
                    setDiscountCode(e.target.value.toUpperCase());
                    setDiscountSavedNotice(null);
                    setDiscountError(null);
                  }}
                  placeholder="BELVARAW15"
                  className="w-full h-11 px-3.5 border border-[#CBD5E1] bg-white text-sm font-mono uppercase tracking-[0.14em] text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-discount-percent-input"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#334155] mb-1.5"
                >
                  Percentage Off (%)
                </label>
                <input
                  id="admin-discount-percent-input"
                  data-testid="admin-discount-percent-input"
                  type="number"
                  min={1}
                  max={90}
                  value={discountPercentOff}
                  onChange={(e) => {
                    setDiscountPercentOff(e.target.value);
                    setDiscountSavedNotice(null);
                    setDiscountError(null);
                  }}
                  className="w-full h-11 px-3.5 border border-[#CBD5E1] bg-white text-sm font-mono text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-discount-label-input"
                className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#334155] mb-1.5"
              >
                Reward Headline Label
              </label>
              <input
                id="admin-discount-label-input"
                type="text"
                value={discountLabel}
                onChange={(e) => {
                  setDiscountLabel(e.target.value);
                  setDiscountSavedNotice(null);
                }}
                placeholder="VIP Surprise Reward"
                className="w-full h-11 px-3.5 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={discountSaving}
                data-testid="admin-save-discount-btn"
                className="inline-flex items-center gap-2 h-11 px-6 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E293B] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{discountSaving ? 'Saving...' : 'Save Discount Settings'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 1B. Storefront Hero Fashion Video Manager */}
      {activeSection === 'hero' && (
        <section className="bg-white border border-[#E2E8F0] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
                <Film className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                <span>Storefront Hero Fashion Video</span>
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Embed a YouTube or Vimeo fashion runway film, paste a direct MP4/WebM URL, or upload a video file from your device. Changes go live immediately on the main storefront hero banner.
              </p>
            </div>
            <span className="text-xs font-mono uppercase tracking-[0.12em] text-[#111111] bg-[#F8FAFC] px-3 py-1.5 border border-[#CBD5E1] self-start sm:self-auto">
              {heroPreviewMedia.providerLabel}
            </span>
          </div>

          {heroError && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{heroError}</span>
            </div>
          )}

          {heroSavedNotice && (
            <div
              role="status"
              data-testid="hero-video-saved-notice"
              className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{heroSavedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left Form */}
            <form onSubmit={handleSaveHeroVideo} className="xl:col-span-7 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="admin-hero-video-url"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#334155]"
                  >
                    Fashion Video URL (YouTube, Vimeo, or MP4/WebM)
                  </label>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    {heroValidation.ok ? heroValidation.providerLabel : 'Invalid URL'}
                  </span>
                </div>
                <input
                  id="admin-hero-video-url"
                  data-testid="admin-hero-video-url"
                  type="text"
                  value={heroVideoUrl}
                  onChange={(e) => {
                    setHeroVideoUrl(e.target.value);
                    setHeroError(null);
                    setHeroSavedNotice(null);
                  }}
                  placeholder="https://youtu.be/... or https://vimeo.com/... or https://.../runway.mp4"
                  className="w-full h-11 px-3.5 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] font-mono focus:outline-none focus:border-[#0A0A0A]"
                />
                <p className="text-xs text-[#64748B] mt-1.5">
                  YouTube and Vimeo links automatically play muted, full-bleed, and looping with zero controls.
                </p>
              </div>

              {/* Device Upload & Default Preset Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={heroVideoFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleUploadHeroVideoFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={heroUploading}
                  onClick={() => heroVideoFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 h-10 px-4 border border-[#0A0A0A] bg-white text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{heroUploading ? 'Uploading Video...' : 'Upload MP4 / WebM'}</span>
                </button>
                <button
                  type="button"
                  disabled={heroSaving}
                  onClick={handleRestoreDefaultHero}
                  className="inline-flex items-center gap-1.5 h-10 px-4 border border-[#CBD5E1] bg-white text-[#334155] text-xs font-medium hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restore Default Runway Film</span>
                </button>
              </div>

              {/* Overlay Words Displayed in Front of Video */}
              <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0A0A0A]">
                  Words Displayed In Front of Video
                </p>

                <div>
                  <label
                    htmlFor="admin-hero-eyebrow"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    Top Eyebrow Label
                  </label>
                  <input
                    id="admin-hero-eyebrow"
                    data-testid="admin-hero-eyebrow"
                    type="text"
                    maxLength={90}
                    value={heroEyebrow}
                    onChange={(e) => {
                      setHeroEyebrow(e.target.value);
                      setHeroSavedNotice(null);
                    }}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-hero-headline"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    Hero Headline
                  </label>
                  <input
                    id="admin-hero-headline"
                    data-testid="admin-hero-headline"
                    type="text"
                    maxLength={120}
                    value={heroHeadline}
                    onChange={(e) => {
                      setHeroHeadline(e.target.value);
                      setHeroSavedNotice(null);
                    }}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-hero-subtitle"
                    className="block text-xs font-medium text-[#334155] mb-1"
                  >
                    Hero Subtitle
                  </label>
                  <textarea
                    id="admin-hero-subtitle"
                    data-testid="admin-hero-subtitle"
                    rows={3}
                    maxLength={240}
                    value={heroSubtitle}
                    onChange={(e) => {
                      setHeroSubtitle(e.target.value);
                      setHeroSavedNotice(null);
                    }}
                    className="w-full p-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  data-testid="save-hero-video-btn"
                  disabled={heroSaving || heroUploading || !heroValidation.ok}
                  className="inline-flex items-center gap-2 h-11 px-6 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#262626] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{heroSaving ? 'Saving Live...' : 'Save Hero Fashion Video'}</span>
                </button>
              </div>
            </form>

            {/* Right Live Preview */}
            <div className="xl:col-span-5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#475569]">
                Live Storefront Hero Preview
              </p>
              <div className="relative w-full aspect-[4/5] sm:aspect-[16/11] bg-[#0A0A0A] overflow-hidden border border-[#1E293B]">
                <img
                  src={DEFAULT_HERO_VIDEO_CONFIG.posterUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {heroPreviewMedia.kind === 'native' ? (
                  <video
                    key={heroPreviewMedia.src}
                    poster={DEFAULT_HERO_VIDEO_CONFIG.posterUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover"
                  >
                    {heroPreviewMedia.isDefault ? (
                      <>
                        <source src="/assets/hero-campaign.webm" type="video/webm" />
                        <source src="/assets/hero-campaign.mp4" type="video/mp4" />
                      </>
                    ) : (
                      <source src={heroPreviewMedia.src} />
                    )}
                  </video>
                ) : (
                  <iframe
                    key={heroPreviewMedia.embedUrl}
                    src={heroPreviewMedia.embedUrl}
                    title="Hero fashion video preview"
                    allow="autoplay; fullscreen; picture-in-picture"
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 min-w-full min-h-full w-[177.78%] h-[177.78%] border-0 pointer-events-none"
                  />
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/20 pointer-events-none"
                  aria-hidden="true"
                />
                <div className="relative z-10 h-full p-5 flex flex-col justify-end">
                  <p className="text-[9px] font-medium tracking-[0.24em] uppercase text-white/80 mb-2">
                    {heroEyebrow.trim() || DEFAULT_HERO_VIDEO_CONFIG.eyebrow}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-semibold text-white leading-tight">
                    {heroHeadline.trim() || DEFAULT_HERO_VIDEO_CONFIG.headline}
                  </p>
                  <p className="mt-2 text-xs text-white/80 line-clamp-3 leading-relaxed">
                    {heroSubtitle.trim() || DEFAULT_HERO_VIDEO_CONFIG.subtitle}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Displays full-width on the main storefront page beneath the centered RAW FASHION HUB header with no direction buttons.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 1. Store Pricing Currency Configuration (₦ / $ / £) */}
      {activeSection === 'currency' && (
      <section className="bg-white border border-[#E2E8F0] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Store Pricing Currency (Nigeria &amp; Worldwide)</span>
            </h2>
            <p className="text-sm text-[#475569] mt-1">
              Choose whether Belvaraw Raw Fashion Hub displays and prices all store products in Nigerian Naira (₦), US Dollar ($), or British Pound (£).
            </p>
          </div>
          <span className="text-sm font-mono font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-3 py-1.5 border border-[#BFDBFE] self-start sm:self-auto">
            Active: {CURRENCY_META[currency].label}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CURRENCY_OPTIONS.map((opt) => {
            const active = currency === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleCurrencySelect(opt.code)}
                aria-pressed={active}
                className={`p-5 text-left border transition-colors cursor-pointer ${
                  active
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#0A0A0A] hover:border-[#1D4ED8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xl font-bold">{opt.symbol}</span>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      active ? 'text-white/90' : 'text-[#64748B]'
                    }`}
                  >
                    {opt.code}
                  </span>
                </div>
                <p className="mt-3 text-sm font-semibold">{opt.title}</p>
                <p className={`mt-1 text-xs ${active ? 'text-white/80' : 'text-[#475569]'}`}>
                  {opt.region}
                </p>
                <p
                  className={`mt-3 pt-3 border-t text-xs font-mono tabular-nums ${
                    active ? 'border-white/25 text-white' : 'border-[#E2E8F0] text-[#334155]'
                  }`}
                >
                  Sample Tee: {formatCurrency(182.93, opt.code, parsedRates)}
                </p>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSaveRates} className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label htmlFor="rate-ngn" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
              Exchange Rate: ₦ NGN per $1 USD
            </label>
            <input
              id="rate-ngn"
              type="number"
              min={1}
              step="1"
              value={ngnRate}
              onChange={(e) => setNgnRate(e.target.value)}
              className="w-full h-10 px-3 border border-[#CBD5E1] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor="rate-gbp" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
              Exchange Rate: £ GBP per $1 USD
            </label>
            <input
              id="rate-gbp"
              type="number"
              min={0.1}
              step="0.01"
              value={gbpRate}
              onChange={(e) => setGbpRate(e.target.value)}
              className="w-full h-10 px-3 border border-[#CBD5E1] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-5 bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            Save Currency Rates
          </button>
        </form>
      </section>
      )}

      {/* 2. Editable Store Contact & Flagship Studio Information */}
      {activeSection === 'contact' && (
      <section className="bg-white border border-[#E2E8F0] p-6">
        <div className="pb-4 border-b border-[#E2E8F0] mb-6">
          <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>Global Studio Address, Phone &amp; Email (Website + All Emails)</span>
          </h2>
          <p className="text-sm text-[#475569] mt-1">
            Any update saved here automatically updates your address, phone number, WhatsApp, and email everywhere on the website (footer, contact page, policies) and refreshes all daily branded emails and notifications immediately.
          </p>
        </div>

        <form onSubmit={handleSaveContact} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="contact-email" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  Client Care Email
                </span>
              </label>
              <input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="contact-phone" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  Studio Phone (Nigeria)
                </span>
              </label>
              <input
                id="contact-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="contact-whatsapp" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                WhatsApp Support Number
              </label>
              <input
                id="contact-whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contact-website-url" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                Official Website Link for Emails (Leave Blank to Auto-Detect Live Domain)
              </span>
            </label>
            <input
              id="contact-website-url"
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder={`Auto-detected: ${autoDetectedWebsiteUrl}`}
              className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
            />
            <p className="text-xs text-[#64748B] mt-1">
              When left blank, every outgoing email automatically links to your current live website URL (here and automatically on Lovable or your custom domain):{' '}
              <span className="font-mono text-[#0A0A0A]">{autoDetectedWebsiteUrl}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contact-address" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                Flagship Studio Street Address
              </label>
              <input
                id="contact-address"
                type="text"
                value={studioAddress}
                onChange={(e) => setStudioAddress(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="contact-city" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                City &amp; Country
              </label>
              <input
                id="contact-city"
                type="text"
                value={cityCountry}
                onChange={(e) => setCityCountry(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contact-hours" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                Studio Operating Hours
              </label>
              <input
                id="contact-hours"
                type="text"
                value={businessHours}
                onChange={(e) => setBusinessHours(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="contact-origin" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                Worldwide Dispatch Statement
              </label>
              <input
                id="contact-origin"
                type="text"
                value={shippingOrigin}
                onChange={(e) => setShippingOrigin(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {/* Social Media Links & Website Buttons Manager */}
          <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#0A0A0A] flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  <span>Website Social Links &amp; Buttons</span>
                </h3>
                <p className="text-xs text-[#475569] mt-1">
                  Paste your social profile link or turn on any platform button below. Whenever a link is provided or a button is enabled, that social button appears automatically in the website footer and Contact page.
                </p>
              </div>
              <span
                data-testid="admin-active-socials-count"
                className="text-xs font-mono font-semibold text-[#0A0A0A] bg-[#F8FAFC] px-3 py-1.5 border border-[#CBD5E1] self-start sm:self-auto shrink-0"
              >
                {activeSocialPreview.length} Visible on Website
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {SOCIAL_PLATFORMS.map((platform) => {
                const entry = socialLinks[platform.id] ?? { enabled: false, url: '' };
                const validUrl = sanitizeSocialUrl(platform.id, entry.url);
                const isVisibleOnSite = entry.enabled || Boolean(validUrl);

                return (
                  <div
                    key={platform.id}
                    data-testid={`admin-social-card-${platform.id}`}
                    className={`p-4 border transition-colors space-y-3 ${
                      isVisibleOnSite
                        ? 'border-[#0A0A0A] bg-[#FAFAFA]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 flex items-center justify-center border shrink-0 ${
                            isVisibleOnSite
                              ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                              : 'bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]'
                          }`}
                        >
                          <SocialPlatformIcon platform={platform.id} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0A0A0A] leading-tight">
                            {platform.label}
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            {isVisibleOnSite ? 'Showing on website' : 'Hidden on website'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isVisibleOnSite}
                          aria-label={`Enable ${platform.label} social button`}
                          data-testid={`admin-social-toggle-${platform.id}`}
                          onClick={() => handleToggleSocialButton(platform.id)}
                          className={`relative inline-flex h-6 w-11 items-center border transition-colors cursor-pointer ${
                            isVisibleOnSite
                              ? 'bg-[#0A0A0A] border-[#0A0A0A]'
                              : 'bg-[#E2E8F0] border-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 bg-white transition-transform ${
                              isVisibleOnSite ? 'translate-x-5.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <label htmlFor={`social-url-${platform.id}`} className="sr-only">
                        {platform.label} link or handle
                      </label>
                      <input
                        id={`social-url-${platform.id}`}
                        data-testid={`admin-social-input-${platform.id}`}
                        type="text"
                        value={entry.url}
                        onChange={(e) => handleSocialUrlChange(platform.id, e.target.value)}
                        placeholder={platform.placeholder}
                        className="w-full h-9 pl-3 pr-8 border border-[#CBD5E1] bg-white text-xs text-[#0A0A0A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0A0A0A]"
                      />
                      {entry.url && (
                        <button
                          type="button"
                          onClick={() => handleClearSocialLink(platform.id)}
                          aria-label={`Clear ${platform.label} link`}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0A0A0A] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Footer Button Preview */}
            <div className="bg-[#0A0A0A] text-white p-4 border border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/55">
                  Live Black Footer Preview
                </p>
                <p className="text-xs text-white/75 mt-0.5">
                  {activeSocialPreview.length > 0
                    ? `${activeSocialPreview.length} social ${activeSocialPreview.length === 1 ? 'button' : 'buttons'} active on your website.`
                    : 'No social buttons enabled yet — add a link or toggle any platform above.'}
                </p>
              </div>
              {activeSocialPreview.length > 0 && (
                <SocialLinksBar
                  contact={{
                    ...storeSettings.contact,
                    instagramHandle,
                    twitterHandle,
                    tiktokHandle,
                    whatsapp,
                    socialLinks,
                  }}
                  variant="dark"
                />
              )}
            </div>
          </div>

          {contactSavedNotice && (
            <div
              role="status"
              data-testid="admin-contact-saved-notice"
              className="p-3.5 border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{contactSavedNotice}</span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              data-testid="admin-save-contact-btn"
              className="h-11 px-6 bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              Save Store Contact &amp; Social Links
            </button>
          </div>
        </form>
      </section>
      )}

      {/* 3. Customer Sign-In & Sign-Up Methods */}
      {activeSection === 'auth' && (
      <section className="bg-white border border-[#E2E8F0] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Customer Sign-In &amp; Sign-Up Methods</span>
            </h2>
            <p className="text-sm text-[#475569] mt-1">
              Enable or disable customer authentication methods across the storefront. Turning off any method disables it on both Sign In and Create Account simultaneously.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#0A0A0A] bg-[#F8FAFC] px-3 py-1.5 border border-[#CBD5E1] self-start sm:self-auto">
            {enabledAuthCount} of 3 Active
          </span>
        </div>

        {authToggleError && (
          <div
            role="alert"
            className="p-3.5 border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{authToggleError}</span>
          </div>
        )}

        <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
          {[
            {
              key: 'email_code' as AuthMethodKey,
              testId: 'admin-toggle-auth-email-code',
              title: 'Email Verification Code (6-Digit OTP)',
              description:
                'Lets customers sign up and sign in using a one-time 6-digit code sent to their email address — no password required.',
              enabled: authMethods.emailCodeEnabled,
              icon: KeyRound,
            },
            {
              key: 'email_password' as AuthMethodKey,
              testId: 'admin-toggle-auth-email-password',
              title: 'Email & Password',
              description:
                'Standard email and password registration, login, and password reset.',
              enabled: authMethods.emailPasswordEnabled,
              icon: Mail,
            },
            {
              key: 'google' as AuthMethodKey,
              testId: 'admin-toggle-auth-google',
              title: 'Google Sign-In',
              description:
                'One-click customer sign-in and account creation with a Google account. Admin login remains available.',
              enabled: authMethods.googleEnabled,
              icon: UserIcon,
            },
          ].map((item) => {
            const Icon = item.icon;
            const isLastActive = item.enabled && enabledAuthCount <= 1;
            const isBusy = updatingMethod === item.key;

            return (
              <div
                key={item.key}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 shrink-0 border flex items-center justify-center ${
                      item.enabled
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#0A0A0A]">{item.title}</h3>
                      <span
                        className={`text-[11px] font-mono uppercase tracking-[0.1em] px-2 py-0.5 border ${
                          item.enabled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                        }`}
                      >
                        {item.enabled ? 'Enabled (Sign In & Sign Up)' : 'Disabled (Both Sides)'}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    role="switch"
                    data-testid={item.testId}
                    aria-checked={item.enabled}
                    aria-label={`Toggle ${item.title}`}
                    disabled={isBusy}
                    onClick={() => handleToggleAuthMethod(item.key, !item.enabled)}
                    className={`relative inline-flex h-7 w-12 items-center border transition-colors cursor-pointer disabled:opacity-60 ${
                      item.enabled
                        ? 'bg-[#0A0A0A] border-[#0A0A0A]'
                        : 'bg-[#E2E8F0] border-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 bg-white transition-transform ${
                        item.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <span className="text-xs font-medium text-[#334155] w-16">
                    {isBusy ? 'Saving...' : item.enabled ? 'Active' : 'Off'}
                  </span>
                  {isLastActive && (
                    <span className="sr-only">At least one authentication method must stay enabled.</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          At least one method must remain active so customers can always sign in or create an account. Changes apply immediately to both Sign In and Create Account dialogs.
        </p>
      </section>
      )}
    </div>
  );
}
