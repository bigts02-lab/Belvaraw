import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Layers,
  Mail,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { DailyEmailThemeKey, StoreCurrency } from '../types';
import {
  composeDailyBrandedEmail,
  DAILY_EMAIL_THEMES,
  EMAIL_PRODUCT_SET_SIZE,
  getProductSetCount,
  getTodayDateKey,
} from '../utils/dailyEmailComposer';
import { calculateProductTotalStock, formatCurrency } from '../utils/inventoryLogic';
import {
  getCurrencyDisplayMeta,
  groupRecipientsByCurrency,
} from '../utils/locationCurrency';
import { resolveLiveWebsiteUrl } from '../utils/mailConfig';
import { AdminResendSetupCard } from './AdminResendSetupCard';
import { GarmentVisual } from './GarmentVisual';

type CampaignWorkspaceSection = 'viewer' | 'service' | 'audience';
type PreviewViewportMode = 'desktop' | 'mobile';

export function AdminEmailCampaignsPanel() {
  const {
    products,
    orders,
    registeredUsers,
    emailCampaigns,
    alertSettings,
    storeSettings,
    smtpStatus,
    composeDailyEmailCampaign,
    composeThreeDailyEmailsForAdmin,
    sendPendingAuthorizationReminder,
    updateCampaignDraft,
    rotateCampaignProductSet,
    resendCampaignPreviewToAdmin,
    authorizeAndSendCampaign,
  } = useStore();

  const [activeSection, setActiveSection] = useState<CampaignWorkspaceSection>('viewer');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    emailCampaigns[0]?.id ?? ''
  );
  const [previewTab, setPreviewTab] = useState<'visual' | 'details' | 'text'>('visual');
  const [viewportMode, setViewportMode] = useState<PreviewViewportMode>('desktop');
  const [previewCurrency, setPreviewCurrency] = useState<'auto' | StoreCurrency>('auto');
  const [isFullScreenOpen, setIsFullScreenOpen] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<DailyEmailThemeKey | 'random'>('random');
  const [composing, setComposing] = useState(false);
  const [composingBatch, setComposingBatch] = useState(false);
  const [rotatingSet, setRotatingSet] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [resendingPreview, setResendingPreview] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [testingLiveMail, setTestingLiveMail] = useState(false);
  const [liveTestResult, setLiveTestResult] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  // Unique dates across all daily created emails (newest first)
  const availableDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cmp of emailCampaigns) {
      counts.set(cmp.campaignDate, (counts.get(cmp.campaignDate) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [emailCampaigns]);

  // Filtered list of daily created emails
  const filteredCampaigns = useMemo(() => {
    if (dateFilter === 'ALL') return emailCampaigns;
    return emailCampaigns.filter((c) => c.campaignDate === dateFilter);
  }, [emailCampaigns, dateFilter]);

  const selectedCampaign =
    filteredCampaigns.find((c) => c.id === selectedCampaignId) ??
    filteredCampaigns[0] ??
    emailCampaigns[0] ??
    null;

  const selectedIndex = selectedCampaign
    ? filteredCampaigns.findIndex((c) => c.id === selectedCampaign.id)
    : -1;

  const [subjectInput, setSubjectInput] = useState(selectedCampaign?.subject ?? '');

  useEffect(() => {
    if (selectedCampaign && selectedCampaign.id !== selectedCampaignId) {
      setSelectedCampaignId(selectedCampaign.id);
    }
  }, [selectedCampaign, selectedCampaignId]);

  useEffect(() => {
    setSubjectInput(selectedCampaign?.subject ?? '');
  }, [selectedCampaign?.id, selectedCampaign?.subject]);

  // Escape key exits full-screen email preview cleanly
  useEffect(() => {
    if (!isFullScreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullScreenOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreenOpen]);

  const subscribedUsers = useMemo(
    () => registeredUsers.filter((u) => u.subscribedToEmails && u.email.includes('@')),
    [registeredUsers]
  );

  const recipientGrouping = useMemo(
    () => groupRecipientsByCurrency(registeredUsers, orders, storeSettings.currency),
    [registeredUsers, orders, storeSettings.currency]
  );

  const recipientBreakdownSummary = useMemo(() => {
    const parts: string[] = [];
    (['NGN', 'USD', 'GBP'] as StoreCurrency[]).forEach((code) => {
      const count = recipientGrouping.breakdown[code] ?? 0;
      if (count > 0) {
        const meta = getCurrencyDisplayMeta(code);
        parts.push(`${code} (${meta.symbol}): ${count}`);
      }
    });
    return parts.join(' · ');
  }, [recipientGrouping.breakdown]);

  const flattenedRecipients = useMemo(
    () => recipientGrouping.groups.flatMap((g) => g.recipients),
    [recipientGrouping.groups]
  );

  const activePreviewCurrency: StoreCurrency =
    previewCurrency === 'auto' ? storeSettings.currency : previewCurrency;

  const formatPreviewPrice = (baseUsdAmount: number) =>
    formatCurrency(baseUsdAmount, activePreviewCurrency, storeSettings.exchangeRates);

  const featuredProducts = useMemo(() => {
    if (!selectedCampaign) return [];
    return selectedCampaign.featuredProductIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [products, selectedCampaign]);

  const liveWebsiteUrl = useMemo(
    () =>
      resolveLiveWebsiteUrl({
        explicitWebsiteUrl: storeSettings.contact.websiteUrl,
      }),
    [storeSettings.contact.websiteUrl]
  );

  const totalCatalogProductSets = useMemo(
    () => getProductSetCount(products, EMAIL_PRODUCT_SET_SIZE),
    [products]
  );

  const activeProductSetNumber = selectedCampaign?.productSetNumber ?? 1;
  const activeTotalProductSets = Math.max(
    selectedCampaign?.totalProductSets ?? totalCatalogProductSets,
    totalCatalogProductSets
  );

  const handleRotateProductSet = async (nextSetIndex: number) => {
    if (!selectedCampaign || selectedCampaign.status !== 'pending_authorization' || rotatingSet) {
      return;
    }
    setRotatingSet(true);
    try {
      await rotateCampaignProductSet(selectedCampaign.id, nextSetIndex);
    } finally {
      setRotatingSet(false);
    }
  };

  // Dynamically render the selected campaign in the chosen preview currency (or store default)
  // while also upgrading older saved HTML to the full-screen localized daily design
  const renderedPreview = useMemo(() => {
    if (!selectedCampaign) return { htmlBody: '', textBody: '' };
    const matchesSavedCurrency =
      previewCurrency === 'auto' &&
      selectedCampaign.htmlBody.includes('data-belvaraw-fullscreen="true"') &&
      selectedCampaign.htmlBody.includes('data-belvaraw-design="') &&
      selectedCampaign.htmlBody.includes('data-belvaraw-product-set="') &&
      selectedCampaign.htmlBody.includes(`data-belvaraw-currency="${storeSettings.currency}"`) &&
      selectedCampaign.htmlBody.includes(liveWebsiteUrl) &&
      selectedCampaign.htmlBody.includes(storeSettings.contact.email);

    if (matchesSavedCurrency) {
      return {
        htmlBody: selectedCampaign.htmlBody,
        textBody: selectedCampaign.textBody,
      };
    }

    const meta = getCurrencyDisplayMeta(activePreviewCurrency);
    const composed = composeDailyBrandedEmail({
      products,
      storeSettings,
      dateKey: selectedCampaign.campaignDate,
      themeKey: selectedCampaign.themeKey,
      editionNumber: selectedCampaign.editionNumber ?? 1,
      productSetIndex: (selectedCampaign.productSetNumber ?? 1) - 1,
      featuredProductIdsOverride: selectedCampaign.featuredProductIds,
      subjectOverride: selectedCampaign.subject,
      storeBaseUrl: liveWebsiteUrl,
      currencyOverride: activePreviewCurrency,
      currencyNote:
        previewCurrency === 'auto'
          ? `Prices displayed in ${meta.name} (${meta.symbol}). Each subscriber automatically receives this email in their own currency based on shopping preferences, delivery info, or account location.`
          : `Localized preview in ${meta.name} (${meta.symbol}) — automatically delivered to customers matched to ${meta.code}.`,
    });
    return {
      htmlBody: composed.htmlBody,
      textBody: composed.textBody,
    };
  }, [
    selectedCampaign,
    products,
    storeSettings,
    previewCurrency,
    activePreviewCurrency,
    liveWebsiteUrl,
  ]);

  const renderedHtmlBody = renderedPreview.htmlBody;
  const renderedTextBody = renderedPreview.textBody;

  const todayKey = getTodayDateKey();
  const todayCampaigns = useMemo(
    () => emailCampaigns.filter((c) => c.campaignDate === todayKey),
    [emailCampaigns, todayKey]
  );
  const pendingCampaigns = useMemo(
    () => emailCampaigns.filter((c) => c.status === 'pending_authorization'),
    [emailCampaigns]
  );

  const handleStepCampaign = (direction: -1 | 1) => {
    if (filteredCampaigns.length <= 1 || selectedIndex < 0) return;
    const nextIdx = (selectedIndex + direction + filteredCampaigns.length) % filteredCampaigns.length;
    setSelectedCampaignId(filteredCampaigns[nextIdx].id);
  };

  const handleTestLiveInboxConnection = async () => {
    setTestingLiveMail(true);
    setLiveTestResult(null);
    try {
      const resp = await fetch('/api/alerts/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: alertSettings.recipientEmail || smtpStatus.defaultRecipient,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        configured?: boolean;
        providerLabel?: string;
        recipientEmail?: string;
        error?: string;
      };
      if (data.ok) {
        setLiveTestResult({
          tone: 'success',
          text: `Live inbox test delivered to ${data.recipientEmail || alertSettings.recipientEmail} via ${data.providerLabel || 'mail server'}! Check your Gmail inbox (and spam folder just in case).`,
        });
      } else if (data.configured === false) {
        setLiveTestResult({
          tone: 'warning',
          text:
            data.error ||
            'External email secret is not set yet. Connect your Resend API key right below or add GMAIL_USER + GMAIL_APP_PASSWORD in AI Studio → Settings → Secrets.',
        });
      } else {
        setLiveTestResult({
          tone: 'error',
          text:
            data.error ||
            'Live inbox delivery test failed. Check your email secret credentials.',
        });
      }
    } catch {
      setLiveTestResult({
        tone: 'error',
        text: 'Network error while testing external mail connection.',
      });
    } finally {
      setTestingLiveMail(false);
    }
  };

  const handleComposeNew = async () => {
    setFeedback(null);
    setComposing(true);
    const created = await composeDailyEmailCampaign(
      selectedTheme === 'random'
        ? { randomize: true }
        : { themeKey: selectedTheme, randomize: true }
    );
    setDateFilter('ALL');
    setSelectedCampaignId(created.id);
    setActiveSection('viewer');
    setComposing(false);
    setFeedback({
      tone: created.adminDeliveryMode === 'smtp' ? 'success' : 'info',
      text: !created.adminNotifiedEmail
        ? `Edition ${created.editionNumber ?? 1}/3 (${created.themeLabel}) composed. Set your Admin Notification Email in Notifications & Email to receive automatic previews.`
        : created.adminDeliveryMode === 'smtp'
        ? `Edition ${created.editionNumber ?? 1}/3 (${created.themeLabel}) composed and delivered LIVE to ${created.adminNotifiedEmail}.`
        : `Edition ${created.editionNumber ?? 1}/3 (${created.themeLabel}) composed and saved to In-App Mail Archive. Switch to "Email Service & Resend Setup" to connect live inbox delivery to ${created.adminNotifiedEmail}.`,
    });
  };

  const handleComposeThreeDailyBatch = async () => {
    setFeedback(null);
    setComposingBatch(true);
    const batch = await composeThreeDailyEmailsForAdmin({ forceNew: true });
    setDateFilter('ALL');
    if (batch[0]) {
      setSelectedCampaignId(batch[0].id);
    }
    setActiveSection('viewer');
    setComposingBatch(false);
    const anyLiveDelivered = batch.some((b) => b.adminDeliveryMode === 'smtp');
    setFeedback({
      tone: anyLiveDelivered ? 'success' : 'info',
      text: !alertSettings.recipientEmail.trim()
        ? 'Composed 3 distinct full-screen Belvaraw branded emails (Editions 1/3, 2/3, 3/3). Add an admin notification email to deliver them automatically.'
        : anyLiveDelivered
        ? `Composed 3 distinct full-screen Belvaraw branded emails (Editions 1/3, 2/3, 3/3) and delivered all 3 LIVE to ${alertSettings.recipientEmail.trim()} & Admin Mail Archive.`
        : `Composed 3 distinct full-screen Belvaraw branded emails (Editions 1/3, 2/3, 3/3) and saved them to Admin Mail Archive. Connect Resend API in "Email Service & Resend Setup" for external inbox delivery to ${alertSettings.recipientEmail.trim()}.`,
    });
  };

  const handleSendReminderNow = async () => {
    setFeedback(null);
    setSendingReminder(true);
    const result = await sendPendingAuthorizationReminder({ manual: true });
    setSendingReminder(false);
    if (!result.ok) {
      setFeedback({
        tone: 'error',
        text: result.error || 'Unable to send reminder right now.',
      });
    } else {
      setFeedback({
        tone: smtpStatus.smtpConfigured ? 'success' : 'info',
        text: smtpStatus.smtpConfigured
          ? `Reminder email delivered LIVE to ${alertSettings.recipientEmail} for ${result.pendingCount} pending branded email(s).`
          : `Reminder saved to In-App Sent & Received Mail for ${result.pendingCount} pending email(s). Connect Resend API to deliver externally to ${alertSettings.recipientEmail}.`,
      });
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampaign || !subjectInput.trim()) return;
    await updateCampaignDraft(selectedCampaign.id, { subject: subjectInput });
    setFeedback({ tone: 'info', text: 'Email subject line saved.' });
  };

  const handleResendPreview = async () => {
    if (!selectedCampaign) return;
    setFeedback(null);
    setResendingPreview(true);
    const result = await resendCampaignPreviewToAdmin(selectedCampaign.id);
    setResendingPreview(false);
    if (!result.ok) {
      setFeedback({ tone: 'error', text: result.error || 'Could not send preview to admin.' });
    } else {
      setFeedback({
        tone: smtpStatus.smtpConfigured ? 'success' : 'info',
        text: smtpStatus.smtpConfigured
          ? `Admin preview & authorization email delivered LIVE to ${alertSettings.recipientEmail}.`
          : `Admin preview logged in In-App Mail Archive. Connect Resend API in "Email Service & Resend Setup" for external Gmail inbox delivery to ${alertSettings.recipientEmail}.`,
      });
    }
  };

  const handleAuthorizeBroadcast = async () => {
    if (!selectedCampaign) return;
    setFeedback(null);
    setAuthorizing(true);
    const result = await authorizeAndSendCampaign(selectedCampaign.id);
    setAuthorizing(false);
    if (!result.ok) {
      setFeedback({
        tone: 'error',
        text: result.error || 'Authorization broadcast failed.',
      });
    } else {
      const breakdownSuffix = recipientBreakdownSummary ? ` (${recipientBreakdownSummary})` : '';
      setFeedback({
        tone: result.deliveryMode === 'smtp' ? 'success' : 'info',
        text:
          result.deliveryMode === 'smtp'
            ? `Authorized and delivered LIVE to ${result.recipientCount} registered user(s) in their personalized currencies${breakdownSuffix}.`
            : `Authorized and saved in Broadcast Archive for ${result.recipientCount} registered user(s)${breakdownSuffix}. Connect Resend API in "Email Service & Resend Setup" to deliver to external customer inboxes.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Workspace Section Selector — Keeps Viewer, Mail Service Setup & Broadcast Audience Organized */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Daily Branded Emails sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              {
                id: 'viewer',
                label: `Daily Emails Viewer (${emailCampaigns.length})`,
                icon: Mail,
              },
              {
                id: 'service',
                label: smtpStatus.smtpConfigured
                  ? 'Email Service & Resend (Live)'
                  : 'Email Service & Resend',
                icon: Send,
              },
              {
                id: 'audience',
                label: `Audience & Schedule (${subscribedUsers.length})`,
                icon: Users,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(tab.id)}
                className={`h-9 px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer border ${
                  active
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Compact Status & Quick Compose Trigger */}
        <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
          <span
            className={`px-2.5 py-1.5 font-semibold border whitespace-nowrap ${
              smtpStatus.smtpConfigured
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                : 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
            }`}
          >
            {smtpStatus.smtpConfigured ? 'Live Inbox Active' : 'Archive Mode · Setup Resend'}
          </span>
          {!smtpStatus.smtpConfigured && activeSection !== 'service' && (
            <button
              type="button"
              onClick={() => setActiveSection('service')}
              className="h-8 px-3 bg-white border border-[#0A0A0A] text-[#0A0A0A] font-semibold hover:bg-[#0A0A0A] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Setup Mail
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-4 border text-sm font-medium ${
            feedback.tone === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : feedback.tone === 'success'
              ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E3A8A]'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0A0A0A]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* SECTION 1: DAILY CREATED EMAILS SWITCHER & FULL-SCREEN BRANDED EMAIL VIEWER */}
      {activeSection === 'viewer' && (
        <div className="space-y-5">
          {/* Daily Created Emails Selector & Compose Studio Bar */}
          <section className="bg-white border border-[#E2E8F0] p-5 space-y-5">
            <div className="flex flex-col gap-3.5 pb-5 border-b border-[#E2E8F0]">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">
                  Select &amp; Switch Between All Daily Created Branded Emails
                </h2>
                <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#1D4ED8] shrink-0">
                  {todayCampaigns.length}/3 Created Today · {emailCampaigns.length} Total Saved
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Choose daily email theme"
                  value={selectedTheme}
                  onChange={(e) => setSelectedTheme(e.target.value as DailyEmailThemeKey | 'random')}
                  className="h-10 px-3 border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] min-w-[210px]"
                >
                  <option value="random">Random Daily Theme</option>
                  {DAILY_EMAIL_THEMES.map((theme) => (
                    <option key={theme.key} value={theme.key}>
                      {theme.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleComposeNew}
                  disabled={composing || composingBatch}
                  className="h-10 px-3.5 border border-[#0A0A0A] bg-white text-[#0A0A0A] text-xs sm:text-sm font-medium hover:bg-[#0A0A0A] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  {composing ? 'Composing...' : 'Compose 1 Edition'}
                </button>

                <button
                  type="button"
                  onClick={handleComposeThreeDailyBatch}
                  disabled={composingBatch || composing}
                  className="h-10 px-4 bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Layers className="w-4 h-4" aria-hidden="true" />
                  {composingBatch ? 'Composing 3 Editions...' : 'Compose 3 Daily Editions'}
                </button>
              </div>
            </div>

            {/* Primary Switcher Controls: Date Filter + Dropdown Selector + Prev/Next */}
            {emailCampaigns.length > 0 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-3">
                    <label
                      htmlFor="daily-email-date-filter"
                      className="block text-[11px] font-semibold tracking-[0.12em] uppercase text-[#475569] mb-1.5"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        Filter by Date
                      </span>
                    </label>
                    <select
                      id="daily-email-date-filter"
                      value={dateFilter}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setDateFilter(nextDate);
                        const matching =
                          nextDate === 'ALL'
                            ? emailCampaigns
                            : emailCampaigns.filter((c) => c.campaignDate === nextDate);
                        if (matching[0]) {
                          setSelectedCampaignId(matching[0].id);
                        }
                      }}
                      className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                    >
                      <option value="ALL">All Dates ({emailCampaigns.length} emails)</option>
                      {availableDates.map(([dateKey, count]) => (
                        <option key={dateKey} value={dateKey}>
                          {dateKey} {dateKey === todayKey ? '(Today)' : ''} — {count} edition
                          {count === 1 ? '' : 's'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-6">
                    <label
                      htmlFor="daily-email-selector"
                      className="block text-[11px] font-semibold tracking-[0.12em] uppercase text-[#475569] mb-1.5"
                    >
                      Switch Daily Created Email ({selectedIndex >= 0 ? selectedIndex + 1 : 0} of{' '}
                      {filteredCampaigns.length})
                    </label>
                    <select
                      id="daily-email-selector"
                      value={selectedCampaign?.id ?? ''}
                      onChange={(e) => setSelectedCampaignId(e.target.value)}
                      className="w-full h-10 px-3 border border-[#0A0A0A] bg-white text-sm font-medium text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {filteredCampaigns.map((cmp, idx) => (
                        <option key={cmp.id} value={cmp.id}>
                          #{idx + 1} · {cmp.campaignDate} · Ed. {cmp.editionNumber ?? 1}/3 ·{' '}
                          {cmp.themeLabel} —{' '}
                          {cmp.status === 'authorized_sent'
                            ? `Sent (${cmp.recipientCount})`
                            : 'Pending Auth'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStepCampaign(-1)}
                      disabled={filteredCampaigns.length <= 1}
                      aria-label="Previous daily email"
                      className="flex-1 h-10 px-3 border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepCampaign(1)}
                      disabled={filteredCampaigns.length <= 1}
                      aria-label="Next daily email"
                      className="flex-1 h-10 px-3 border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Clickable Edition Cards Strip for 1-Tap Switching */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[220px] overflow-y-auto pr-0.5">
                  {filteredCampaigns.map((cmp) => {
                    const isActive = cmp.id === selectedCampaign?.id;
                    return (
                      <button
                        key={cmp.id}
                        type="button"
                        onClick={() => setSelectedCampaignId(cmp.id)}
                        className={`text-left p-3.5 border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                            : 'bg-[#F8FAFC] text-[#0A0A0A] border-[#E2E8F0] hover:border-[#1D4ED8] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className={isActive ? 'text-[#93C5FD]' : 'text-[#475569]'}>
                            {cmp.campaignDate} · Ed. {cmp.editionNumber ?? 1}/3 · Set{' '}
                            {cmp.productSetNumber ?? 1}/{cmp.totalProductSets ?? totalCatalogProductSets}
                          </span>
                          <span
                            className={`font-semibold ${
                              cmp.status === 'authorized_sent'
                                ? isActive
                                  ? 'text-[#6EE7B7]'
                                  : 'text-[#047857]'
                                : isActive
                                ? 'text-[#FDE68A]'
                                : 'text-[#1D4ED8]'
                            }`}
                          >
                            {cmp.status === 'authorized_sent'
                              ? `Sent (${cmp.recipientCount})`
                              : cmp.reminderCount
                              ? `Pending (${cmp.reminderCount} rem)`
                              : 'Pending Auth'}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold mt-1 line-clamp-1">
                          {cmp.themeLabel}
                        </p>
                        <p
                          className={`text-xs mt-0.5 truncate ${
                            isActive ? 'text-[#CBD5E1]' : 'text-[#64748B]'
                          }`}
                        >
                          {cmp.subject}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Active Daily Branded Email — Full-Width Authorization & Full-Screen Preview Workspace */}
          {selectedCampaign ? (
            <div className="space-y-5">
              {/* Authorization Action Bar */}
              {selectedCampaign.status === 'pending_authorization' ? (
                <div className="bg-[#EFF6FF] border border-[#93C5FD] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#1D4ED8] flex items-center gap-2">
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Awaiting Admin Authorization · {selectedCampaign.campaignDate} · Edition{' '}
                      {selectedCampaign.editionNumber ?? 1}/3 · {selectedCampaign.themeLabel}
                    </p>
                    <p className="text-xs sm:text-sm text-[#1E293B]">
                      {selectedCampaign.adminNotifiedEmail
                        ? `Admin preview sent to ${selectedCampaign.adminNotifiedEmail} (${
                            selectedCampaign.adminDeliveryMode === 'smtp'
                              ? 'Live Delivered'
                              : 'Mail Archive Logged'
                          }).`
                        : 'Set an admin notification email in Notifications & Email to receive previews.'}{' '}
                      Ready to deliver to <strong>{subscribedUsers.length} registered users</strong>
                      {recipientBreakdownSummary ? (
                        <>
                          {' '}
                          in personalized currencies:{' '}
                          <span className="font-mono font-semibold text-[#1D4ED8]">
                            {recipientBreakdownSummary}
                          </span>
                        </>
                      ) : null}
                      .
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleResendPreview}
                      disabled={resendingPreview}
                      className="h-10 px-3.5 bg-white border border-[#93C5FD] text-[#1D4ED8] text-xs sm:text-sm font-medium hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      {resendingPreview ? 'Sending...' : 'Send Preview to Admin'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSendReminderNow}
                      disabled={sendingReminder || !alertSettings.recipientEmail.trim()}
                      className="h-10 px-3.5 bg-white border border-[#CBD5E1] text-[#0A0A0A] text-xs sm:text-sm font-medium hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <BellRing className="w-4 h-4" aria-hidden="true" />
                      {sendingReminder ? 'Reminding...' : 'Send Reminder'}
                    </button>
                    <button
                      type="button"
                      onClick={handleAuthorizeBroadcast}
                      disabled={authorizing || subscribedUsers.length === 0}
                      className="h-10 px-5 bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      {authorizing
                        ? 'Authorizing & Sending...'
                        : `Authorize & Send to All Users (${subscribedUsers.length})`}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#1D4ED8] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#1D4ED8] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Authorized &amp; Sent to All Users · Edition {selectedCampaign.editionNumber ?? 1}/3
                    </p>
                    <p className="text-xs sm:text-sm text-[#334155]">
                      Authorized by{' '}
                      <strong className="text-[#0A0A0A]">
                        {selectedCampaign.authorizedBy || 'Store Admin'}
                      </strong>{' '}
                      on{' '}
                      {selectedCampaign.authorizedAt
                        ? new Date(selectedCampaign.authorizedAt).toLocaleString()
                        : 'today'}{' '}
                      · Delivered to{' '}
                      <strong className="text-[#0A0A0A]">
                        {selectedCampaign.recipientCount} registered user(s)
                      </strong>
                      {selectedCampaign.currencyBreakdown &&
                      Object.keys(selectedCampaign.currencyBreakdown).length > 0 ? (
                        <>
                          {' '}
                          (
                          <span className="font-mono font-semibold text-[#1D4ED8]">
                            {(['NGN', 'USD', 'GBP'] as StoreCurrency[])
                              .filter((code) => (selectedCampaign.currencyBreakdown?.[code] ?? 0) > 0)
                              .map(
                                (code) =>
                                  `${code}: ${selectedCampaign.currencyBreakdown?.[code] ?? 0}`
                              )
                              .join(' · ')}
                          </span>
                          )
                        </>
                      ) : null}
                      .
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResendPreview}
                    disabled={resendingPreview}
                    className="h-9 px-3.5 border border-[#CBD5E1] bg-white text-[#0A0A0A] text-xs font-medium hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors shrink-0 cursor-pointer"
                  >
                    Send Copy to Admin
                  </button>
                </div>
              )}

              {/* Subject Editor, Preview Mode Switcher & Full-Width Edge-to-Edge Branded Email Frame */}
              <div className="bg-white border border-[#E2E8F0]">
                <div className="p-5 space-y-4 border-b border-[#E2E8F0]">
                  <form onSubmit={handleSaveSubject} className="flex flex-col sm:flex-row gap-2.5">
                    <div className="flex-1">
                      <label
                        htmlFor="campaign-subject-input"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Email Subject Line
                      </label>
                      <input
                        id="campaign-subject-input"
                        type="text"
                        value={subjectInput}
                        onChange={(e) => setSubjectInput(e.target.value)}
                        disabled={selectedCampaign.status === 'authorized_sent'}
                        className="w-full h-10 px-3.5 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                      />
                    </div>
                    {selectedCampaign.status === 'pending_authorization' && (
                      <button
                        type="submit"
                        className="sm:self-end h-10 px-4 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#1E293B] transition-colors shrink-0 cursor-pointer"
                      >
                        Save Subject
                      </button>
                    )}
                  </form>

                  {/* Rotating 5-Product Set View Switcher & Auto-Embedded Contact / Website Links */}
                  <div
                    data-testid="campaign-product-set-switcher"
                    className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A0A0A]">
                        <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                        <span>
                          Product Set {activeProductSetNumber} of {activeTotalProductSets} (
                          {featuredProducts.length || EMAIL_PRODUCT_SET_SIZE} products per view)
                        </span>
                      </span>

                      {selectedCampaign.status === 'pending_authorization' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRotateProductSet(activeProductSetNumber - 2)}
                            disabled={rotatingSet || activeTotalProductSets <= 1}
                            data-testid="product-set-prev-btn"
                            className="h-8 px-2.5 border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            Prev 5
                          </button>
                          <select
                            aria-label="Select 5-product set view"
                            value={activeProductSetNumber - 1}
                            onChange={(e) => handleRotateProductSet(Number(e.target.value))}
                            disabled={rotatingSet || activeTotalProductSets <= 1}
                            className="h-8 px-2 border border-[#CBD5E1] bg-white text-xs font-mono font-semibold text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
                          >
                            {Array.from({ length: activeTotalProductSets }, (_, idx) => (
                              <option key={idx} value={idx}>
                                Set {idx + 1} / {activeTotalProductSets}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRotateProductSet(activeProductSetNumber)}
                            disabled={rotatingSet || activeTotalProductSets <= 1}
                            data-testid="product-set-next-btn"
                            className="h-8 px-2.5 border border-[#0A0A0A] bg-[#0A0A0A] text-xs font-semibold text-white hover:bg-[#1E293B] transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            Next 5
                            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#334155]">
                      <span className="inline-flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                        <span className="text-[#64748B]">Auto Website Link:</span>
                        <a
                          href={liveWebsiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono font-semibold text-[#1D4ED8] hover:underline truncate max-w-[230px]"
                        >
                          {liveWebsiteUrl}
                        </a>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                        <span className="text-[#64748B]">Contact Us:</span>
                        <span className="font-mono font-semibold text-[#0A0A0A]">
                          {storeSettings.contact.email}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                    {/* Content View Switcher */}
                    <div className="flex flex-wrap items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] p-1">
                      {(
                        [
                          { key: 'visual', label: 'Branded Email Design' },
                          {
                            key: 'details',
                            label: `Products & Links (${selectedCampaign.linkCount})`,
                          },
                          { key: 'text', label: 'Plain Text' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setPreviewTab(tab.key)}
                          className={`px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                            previewTab === tab.key
                              ? 'bg-[#1D4ED8] text-white'
                              : 'text-[#334155] hover:text-[#0A0A0A]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Preview Currency Selector, Device Size Selector & Full-Screen Trigger */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center border border-[#CBD5E1] bg-white px-2.5 h-9 gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                        <label
                          htmlFor="email-preview-currency-select"
                          className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#475569] whitespace-nowrap"
                        >
                          Preview Currency
                        </label>
                        <select
                          id="email-preview-currency-select"
                          aria-label="Preview email currency"
                          value={previewCurrency}
                          onChange={(e) =>
                            setPreviewCurrency(e.target.value as 'auto' | StoreCurrency)
                          }
                          className="h-7 bg-transparent text-xs font-mono font-semibold text-[#0A0A0A] focus:outline-none cursor-pointer"
                        >
                          <option value="auto">
                            Store Default ({storeSettings.currency})
                          </option>
                          <option value="NGN">NGN (₦) — Nigeria</option>
                          <option value="USD">USD ($) — United States</option>
                          <option value="GBP">GBP (£) — United Kingdom</option>
                        </select>
                      </div>

                      {previewTab === 'visual' && (
                        <>
                          <div className="inline-flex items-center border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
                            <button
                              type="button"
                              onClick={() => setViewportMode('desktop')}
                              className={`h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                viewportMode === 'desktop'
                                  ? 'bg-[#0A0A0A] text-white'
                                  : 'text-[#475569] hover:text-[#0A0A0A]'
                              }`}
                            >
                              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                              Full Width
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewportMode('mobile')}
                              className={`h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                viewportMode === 'mobile'
                                  ? 'bg-[#0A0A0A] text-white'
                                  : 'text-[#475569] hover:text-[#0A0A0A]'
                              }`}
                            >
                              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                              Mobile (390px)
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setIsFullScreenOpen(true)}
                            className="h-9 px-3.5 bg-[#0A0A0A] text-white text-xs font-semibold tracking-[0.06em] uppercase hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Full Screen Preview
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Visual Full-Screen Responsive Preview Frame */}
                {previewTab === 'visual' && (
                  <div
                    className={`${
                      viewportMode === 'mobile'
                        ? 'bg-[#0F172A] py-6 px-4 flex justify-center'
                        : 'bg-white'
                    }`}
                  >
                    <iframe
                      title={`Branded daily email preview — ${selectedCampaign.themeLabel}`}
                      srcDoc={renderedHtmlBody}
                      sandbox=""
                      className={
                        viewportMode === 'mobile'
                          ? 'w-[390px] max-w-full h-[780px] bg-white border-4 border-[#334155] block shadow-2xl'
                          : 'w-full h-[880px] bg-white block'
                      }
                    />
                  </div>
                )}

                {previewTab === 'details' && (
                  <div className="p-5 space-y-6">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0A0A0A] mb-3">
                        Featured Products Included in This Email ({featuredProducts.length})
                      </h3>
                      <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
                        {featuredProducts.map((product) => {
                          const stock = calculateProductTotalStock(product.sizeStock);
                          return (
                            <div
                              key={product.id}
                              className="p-4 flex items-center justify-between gap-4 bg-white"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-12 h-14 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                                  <GarmentVisual
                                    product={product}
                                    colorHex={product.colors[0]?.hex}
                                    accentHex={product.colors[0]?.accentHex}
                                    className="w-full h-full"
                                    compact
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                                    {product.name}
                                  </p>
                                  <p className="text-xs text-[#475569] mt-0.5">
                                    {product.sku} · {product.collection} · {product.category} ·{' '}
                                    {stock} unit(s) in stock
                                  </p>
                                </div>
                              </div>
                              <span className="text-sm font-mono font-semibold text-[#1D4ED8] tabular-nums shrink-0">
                                {formatPreviewPrice(product.price)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-[#0A0A0A] mb-3">
                        Embedded Store &amp; Product Links ({selectedCampaign.links.length})
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {selectedCampaign.links.map((link, idx) => (
                          <a
                            key={`${link.url}-${idx}`}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-3 border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#1D4ED8] transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#0A0A0A] truncate">
                                {link.label}
                              </p>
                              <p className="text-xs font-mono text-[#1D4ED8] truncate mt-0.5">
                                {link.url}
                              </p>
                            </div>
                            <ExternalLink
                              className="w-3.5 h-3.5 text-[#64748B] shrink-0"
                              aria-hidden="true"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {previewTab === 'text' && (
                  <div className="p-5">
                    <pre className="p-5 bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#0A0A0A] whitespace-pre-wrap leading-relaxed max-h-[680px] overflow-y-auto">
                      {renderedTextBody}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <section className="bg-white border border-[#E2E8F0] p-12 text-center">
              <Mail className="w-8 h-8 text-[#1D4ED8] mx-auto mb-3" aria-hidden="true" />
              <p className="text-base font-semibold text-[#0A0A0A]">
                No daily branded email composed yet
              </p>
              <p className="text-sm text-[#475569] mt-1 mb-5">
                Generate today’s full-screen branded email featuring live product photography,
                pricing, and direct studio links.
              </p>
              <button
                type="button"
                onClick={handleComposeNew}
                className="h-10 px-5 bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Compose Today’s Branded Email
              </button>
            </section>
          )}
        </div>
      )}

      {/* SECTION 2: EMAIL SERVICE & RESEND API + NO-REPLY SETUP */}
      {activeSection === 'service' && (
        <div className="space-y-5">
          <section
            className={`border p-5 space-y-4 ${
              smtpStatus.smtpConfigured
                ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                : 'bg-[#FFFBEB] border-[#FCD34D]'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {smtpStatus.smtpConfigured ? (
                  <CheckCircle2
                    className="w-5 h-5 text-[#047857] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <h3 className="text-sm font-semibold text-[#0A0A0A]">
                    {smtpStatus.smtpConfigured
                      ? `Live Inbox Delivery Active (${smtpStatus.providerLabel || 'Live Mail Transport'})`
                      : 'Connect Resend API & Website No-Reply Sender for Live Inbox Delivery'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#334155] mt-1 leading-relaxed">
                    {smtpStatus.smtpConfigured
                      ? `Daily Belvaraw Raw Fashion Hub branded emails send from ${smtpStatus.fromAddress} directly to ${alertSettings.recipientEmail || smtpStatus.defaultRecipient}.`
                      : `Daily emails are currently saved inside the app’s Mail Archive. Connect your Resend API key and website no-reply sender (${smtpStatus.fromAddress}) below to deliver live to ${alertSettings.recipientEmail || smtpStatus.defaultRecipient}.`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTestLiveInboxConnection}
                disabled={testingLiveMail}
                className="h-10 px-4 bg-[#0A0A0A] text-white text-xs font-semibold tracking-[0.08em] uppercase hover:bg-[#1E293B] transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {testingLiveMail ? 'Testing Inbox...' : 'Test Live Inbox Delivery'}
              </button>
            </div>

            {liveTestResult && (
              <div
                role="status"
                className={`p-3 border text-xs sm:text-sm font-medium ${
                  liveTestResult.tone === 'success'
                    ? 'bg-white border-[#6EE7B7] text-[#065F46]'
                    : liveTestResult.tone === 'warning'
                    ? 'bg-white border-[#FCD34D] text-[#92400E]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {liveTestResult.text}
              </div>
            )}
          </section>

          <AdminResendSetupCard />
        </div>
      )}

      {/* SECTION 3: BROADCAST AUDIENCE, SCHEDULE & REMINDERS */}
      {activeSection === 'audience' && (
        <div className="space-y-5">
          <section className="bg-white border border-[#E2E8F0] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">
                Daily Branded Email Workflow &amp; Automatic Reminders
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Every day, Belvaraw Raw Fashion Hub prepares up to 3 distinct full-screen visual
                editions showcasing clothes, bags, shoes, and accessories, sending them to Admin
                first before customer broadcast.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-[#E2E8F0] text-sm">
              <div>
                <p className="font-semibold text-[#0A0A0A]">
                  1. 3 Distinct Image-Backed Daily Emails ({todayCampaigns.length}/3 Today)
                </p>
                <p className="text-[#475569] mt-1 leading-relaxed">
                  Automatically builds 3 different full-screen emails daily with product
                  photography, editorial banners, live studio contact details, and direct store
                  links.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#1D4ED8]">
                  2. Sent 1-by-1 to Admin + Auto Reminders
                </p>
                <p className="text-[#475569] mt-1 leading-relaxed">
                  Dispatches sequentially to{' '}
                  <span className="font-mono text-[#0A0A0A]">
                    {alertSettings.recipientEmail || 'No admin email set'}
                  </span>{' '}
                  and sends automatic reminders every {alertSettings.reminderIntervalHours ?? 4}h
                  while unauthorized.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#0A0A0A]">
                  3. Authorize &amp; Send to All Users ({subscribedUsers.length})
                </p>
                <p className="text-[#475569] mt-1 leading-relaxed">
                  Every sent preview, reminder, and user broadcast is permanently archived in{' '}
                  <strong className="text-[#0A0A0A]">Sent &amp; Received Mail</strong>.
                </p>
              </div>
            </div>

            {pendingCampaigns.length > 0 && (
              <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm text-[#1E293B]">
                  <BellRing className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  <span>
                    <strong>{pendingCampaigns.length} pending daily email(s)</strong> awaiting Admin
                    authorization · Auto-reminders{' '}
                    <strong className="text-[#1D4ED8]">
                      {alertSettings.autoReminderEnabled === false
                        ? 'Paused'
                        : `Active (every ${alertSettings.reminderIntervalHours ?? 4}h)`}
                    </strong>
                    {selectedCampaign?.reminderCount
                      ? ` · ${selectedCampaign.reminderCount} reminder(s) sent`
                      : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSendReminderNow}
                  disabled={sendingReminder || !alertSettings.recipientEmail.trim()}
                  className="h-9 px-3.5 border border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  {sendingReminder ? 'Sending Reminder...' : 'Send Reminder to Admin Now'}
                </button>
              </div>
            )}
          </section>

          <section className="bg-white border border-[#E2E8F0] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
                  Multi-Currency Broadcast Audience
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] mt-1 leading-relaxed">
                  Each subscriber automatically receives emails priced in their own currency based on
                  shopping preferences, delivery info, or account location.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#1D4ED8] tabular-nums shrink-0">
                {recipientGrouping.totalSubscribed} subscribed user
                {recipientGrouping.totalSubscribed === 1 ? '' : 's'}
              </span>
            </div>

            {/* Per-Currency Recipient Distribution Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['NGN', 'USD', 'GBP'] as StoreCurrency[]).map((code) => {
                const meta = getCurrencyDisplayMeta(code);
                const count = recipientGrouping.breakdown[code] ?? 0;
                return (
                  <div
                    key={code}
                    className="border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#475569]">
                        {meta.code} ({meta.symbol})
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">{meta.name}</p>
                    </div>
                    <span className="font-display text-xl font-bold text-[#0A0A0A] tabular-nums">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] max-h-[400px] overflow-y-auto">
              {flattenedRecipients.length === 0 ? (
                <p className="p-6 text-sm text-[#64748B] text-center">
                  No subscribed customer accounts yet.
                </p>
              ) : (
                flattenedRecipients.map(({ user: u, resolved }) => {
                  const meta = getCurrencyDisplayMeta(resolved.currency);
                  return (
                    <div
                      key={u.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#0A0A0A] block truncate">{u.name}</span>
                        <span className="font-mono text-xs text-[#64748B] block truncate">
                          {u.email}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-[#475569]">{resolved.reason}</span>
                        <span className="px-2 py-0.5 bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-mono text-xs font-semibold">
                          {meta.code} {meta.symbol}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* TRUE FULL-SCREEN DEVICE PREVIEW OVERLAY (100vw × 100vh) WITH LIVE EMAIL & CURRENCY SWITCHER */}
      {isFullScreenOpen && selectedCampaign && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen branded email preview"
          className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col"
        >
          <div className="bg-[#0A0A0A] border-b border-white/15 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#93C5FD]">
                Full-Screen Branded Email
              </span>
              <select
                aria-label="Switch daily email in full-screen view"
                value={selectedCampaign.id}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                className="h-9 px-3 bg-[#111827] border border-white/25 text-xs sm:text-sm text-white max-w-[340px] focus:outline-none focus:border-[#93C5FD]"
              >
                {filteredCampaigns.map((cmp, idx) => (
                  <option key={cmp.id} value={cmp.id}>
                    #{idx + 1} · {cmp.campaignDate} · Ed. {cmp.editionNumber ?? 1}/3 ·{' '}
                    {cmp.themeLabel}
                  </option>
                ))}
              </select>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleStepCampaign(-1)}
                  disabled={filteredCampaigns.length <= 1}
                  aria-label="Previous email"
                  className="h-9 px-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => handleStepCampaign(1)}
                  disabled={filteredCampaigns.length <= 1}
                  aria-label="Next email"
                  className="h-9 px-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Switch currency in full-screen email view"
                value={previewCurrency}
                onChange={(e) => setPreviewCurrency(e.target.value as 'auto' | StoreCurrency)}
                className="h-9 px-2.5 bg-[#111827] border border-white/25 text-xs font-mono font-semibold text-white focus:outline-none focus:border-[#93C5FD]"
              >
                <option value="auto">Default ({storeSettings.currency})</option>
                <option value="NGN">NGN (₦)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
              </select>

              <div className="inline-flex items-center border border-white/20 bg-white/5 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewportMode('desktop')}
                  className={`h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    viewportMode === 'desktop'
                      ? 'bg-white text-[#0A0A0A]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setViewportMode('mobile')}
                  className={`h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    viewportMode === 'mobile'
                      ? 'bg-white text-[#0A0A0A]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  Mobile
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsFullScreenOpen(false)}
                className="h-9 px-3.5 bg-white text-[#0A0A0A] text-xs font-semibold tracking-[0.06em] uppercase hover:bg-[#E2E8F0] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                Exit Full Screen
              </button>
            </div>
          </div>

          <div
            className={`flex-1 w-full overflow-hidden ${
              viewportMode === 'mobile'
                ? 'bg-[#0F172A] flex items-center justify-center p-4'
                : 'bg-white'
            }`}
          >
            <iframe
              title={`Full-screen preview — ${selectedCampaign.themeLabel}`}
              srcDoc={renderedHtmlBody}
              sandbox=""
              className={
                viewportMode === 'mobile'
                  ? 'w-[390px] max-w-full h-full bg-white border-4 border-[#334155] block shadow-2xl'
                  : 'w-full h-full bg-white block'
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
