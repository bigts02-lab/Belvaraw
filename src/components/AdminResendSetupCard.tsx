import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  Unplug,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  DEFAULT_WEBSITE_NOREPLY_CONFIG,
  RESEND_SANDBOX_NOREPLY_EMAIL,
  buildFormattedFromHeader,
  isResendDomainVerificationError,
  normalizeWebsiteNoReplyConfig,
  suggestNoReplyForDomain,
  validateNoReplyEmailAddress,
  validateResendApiKeyFormat,
  type NoReplySenderMode,
} from '../utils/mailConfig';

interface AdminResendSetupCardProps {
  compactHeader?: boolean;
}

export function AdminResendSetupCard({ compactHeader = false }: AdminResendSetupCardProps) {
  const {
    smtpStatus,
    storeSettings,
    alertSettings,
    isAdminCloudSynced,
    signInAdmin,
    configureResendService,
    disconnectResendService,
    testLiveMailDelivery,
  } = useStore();

  const initialNoReply = useMemo(
    () =>
      normalizeWebsiteNoReplyConfig(
        smtpStatus.noReplyConfig ?? storeSettings.contact.noReply ?? DEFAULT_WEBSITE_NOREPLY_CONFIG
      ),
    [smtpStatus.noReplyConfig, storeSettings.contact.noReply]
  );

  const [mode, setMode] = useState<NoReplySenderMode>(initialNoReply.mode);
  const [fromName, setFromName] = useState(initialNoReply.fromName);
  const [noReplyEmail, setNoReplyEmail] = useState(initialNoReply.noReplyEmail);
  const [strictNoReply, setStrictNoReply] = useState(initialNoReply.strictNoReply);
  const [replyToEmail, setReplyToEmail] = useState(initialNoReply.replyToEmail);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
    showSandboxHint?: boolean;
  } | null>(null);

  useEffect(() => {
    setMode(initialNoReply.mode);
    setFromName(initialNoReply.fromName);
    setNoReplyEmail(initialNoReply.noReplyEmail);
    setStrictNoReply(initialNoReply.strictNoReply);
    setReplyToEmail(initialNoReply.replyToEmail);
  }, [
    initialNoReply.mode,
    initialNoReply.fromName,
    initialNoReply.noReplyEmail,
    initialNoReply.strictNoReply,
    initialNoReply.replyToEmail,
  ]);

  const previewHeader = useMemo(
    () =>
      buildFormattedFromHeader({
        enabled: true,
        mode,
        fromName,
        noReplyEmail,
        replyToEmail,
        strictNoReply,
      }),
    [mode, fromName, noReplyEmail, replyToEmail, strictNoReply]
  );

  const resendMeta = smtpStatus.resend;
  const isResendConnected = Boolean(resendMeta?.configured);
  const verifiedDomains = resendMeta?.verifiedDomains ?? [];

  const handleCopySecret = async (name: string) => {
    try {
      await navigator.clipboard.writeText(name);
      setCopiedSecret(name);
      window.setTimeout(() => setCopiedSecret((curr) => (curr === name ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleAdminSignIn = async () => {
    setSigningIn(true);
    setFeedback(null);
    const res = await signInAdmin();
    setSigningIn(false);
    if (!res.ok && res.error) {
      setFeedback({ tone: 'error', text: res.error });
    }
  };

  const handleSaveAndVerify = async (
    e?: React.FormEvent,
    overrideMode?: NoReplySenderMode
  ) => {
    if (e) e.preventDefault();
    setFeedback(null);

    const activeMode = overrideMode ?? mode;
    const trimmedKey = apiKeyInput.trim();

    if (activeMode === 'custom_noreply') {
      const emailCheck = validateNoReplyEmailAddress(noReplyEmail);
      if (!emailCheck.valid) {
        setFeedback({ tone: 'error', text: emailCheck.error || 'Enter a valid no-reply email.' });
        return;
      }
    }

    if (!strictNoReply && replyToEmail.trim()) {
      const replyCheck = validateNoReplyEmailAddress(replyToEmail);
      if (!replyCheck.valid) {
        setFeedback({
          tone: 'error',
          text: `Reply-To address is invalid: ${replyCheck.error}`,
        });
        return;
      }
    }

    if (trimmedKey) {
      const keyCheck = validateResendApiKeyFormat(trimmedKey);
      if (!keyCheck.valid) {
        setFeedback({ tone: 'error', text: keyCheck.error || 'Invalid Resend API key format.' });
        return;
      }
    }

    setSaving(true);
    const result = await configureResendService({
      apiKey: trimmedKey || undefined,
      noReplyConfig: {
        enabled: true,
        mode: activeMode,
        fromName: fromName.trim() || DEFAULT_WEBSITE_NOREPLY_CONFIG.fromName,
        noReplyEmail: noReplyEmail.trim().toLowerCase(),
        replyToEmail: strictNoReply ? '' : replyToEmail.trim().toLowerCase(),
        strictNoReply,
      },
    });
    setSaving(false);

    if (!result.ok) {
      setFeedback({
        tone: result.requiresAdminAuth ? 'warning' : 'error',
        text:
          result.error ||
          'Unable to verify Resend API key or save website no-reply email configuration.',
      });
      return;
    }

    // Immediately clear raw secret key from browser memory after server acceptance
    setApiKeyInput('');
    setShowApiKey(false);
    if (overrideMode) {
      setMode(overrideMode);
    }

    setFeedback({
      tone: 'success',
      text:
        result.message ||
        `Website No-Reply sender (${previewHeader}) saved and Resend service verified.`,
    });
  };

  const handleDisconnect = async () => {
    setFeedback(null);
    setDisconnecting(true);
    const result = await disconnectResendService();
    setDisconnecting(false);
    if (!result.ok) {
      setFeedback({
        tone: result.requiresAdminAuth ? 'warning' : 'error',
        text: result.error || 'Failed to disconnect Resend session key.',
      });
      return;
    }
    setFeedback({
      tone: 'warning',
      text: result.message || 'Resend session API key disconnected.',
    });
  };

  const handleLiveTest = async () => {
    setFeedback(null);
    setTesting(true);
    const targetEmail = alertSettings.recipientEmail || smtpStatus.defaultRecipient;
    const result = await testLiveMailDelivery(targetEmail);
    setTesting(false);

    if (result.ok) {
      setFeedback({
        tone: 'success',
        text: `Live test email delivered to ${result.recipientEmail} from ${result.fromAddress || previewHeader} via ${result.providerLabel || 'Resend API'}.`,
      });
      return;
    }

    const errText = result.error || 'Live inbox test failed.';
    setFeedback({
      tone: result.configured === false ? 'warning' : 'error',
      text: errText,
      showSandboxHint: isResendDomainVerificationError(errText),
    });
  };

  return (
    <section
      aria-label="Website No-Reply Email and Resend API Setup"
      className="bg-white border border-[#E2E8F0] rounded-lg shadow-xs overflow-hidden"
    >
      {/* Header Strip */}
      <div
        className={`px-6 py-5 border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          isResendConnected ? 'bg-[#F8FAFC]' : 'bg-[#FFFDF5]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
              isResendConnected
                ? 'bg-[#0A0A0A] text-white'
                : 'bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8]'
            }`}
          >
            <Mail className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={`font-display font-semibold text-[#0A0A0A] ${
                  compactHeader ? 'text-base' : 'text-lg'
                }`}
              >
                Website No-Reply Email &amp; Resend API Setup
              </h2>
              <span
                className={`px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] border ${
                  smtpStatus.smtpConfigured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                {smtpStatus.smtpConfigured ? 'Live Sending Active' : 'Setup Required'}
              </span>
            </div>
            <p className="text-sm text-[#475569] mt-1">
              All daily branded emails, admin alerts, authorization reminders, and customer broadcasts send from your website no-reply address via Resend.
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#CBD5E1] rounded-md px-3.5 py-2 text-xs shrink-0 max-w-full">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#64748B] font-semibold">
            Active Outgoing Sender
          </p>
          <p className="font-mono text-[#0A0A0A] font-medium truncate mt-0.5" title={previewHeader}>
            {previewHeader}
          </p>
        </div>
      </div>

      {/* Verified Admin Gate Notice */}
      {!isAdminCloudSynced && (
        <div className="px-6 py-3.5 bg-[#EFF6FF] border-b border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1E3A8A]">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#1D4ED8]" aria-hidden="true" />
            <p>
              Sign in with your verified Admin account (<strong>rawmarket360@gmail.com</strong>) to verify a live Resend API key and update the server no-reply sender.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAdminSignIn}
            disabled={signingIn}
            className="h-9 px-4 bg-[#1D4ED8] text-white text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#1E40AF] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            {signingIn ? 'Signing In...' : 'Sign In as Admin'}
          </button>
        </div>
      )}

      <form onSubmit={handleSaveAndVerify} className="p-6 space-y-6" noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Column 1: Website No-Reply Sender Configuration */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#E2E8F0]">
              <Globe className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#0A0A0A]">
                1. Website No-Reply Email Setup
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('custom_noreply')}
                className={`text-left p-3 border rounded-md transition-colors cursor-pointer ${
                  mode === 'custom_noreply'
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                    : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8]'
                }`}
              >
                <p className="text-xs font-semibold text-[#0A0A0A]">Custom Website No-Reply</p>
                <p className="text-[11px] text-[#475569] mt-0.5">
                  Send from <span className="font-mono">noreply@belvaraw.com</span> (verified domain in Resend).
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('resend_sandbox')}
                className={`text-left p-3 border rounded-md transition-colors cursor-pointer ${
                  mode === 'resend_sandbox'
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                    : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8]'
                }`}
              >
                <p className="text-xs font-semibold text-[#0A0A0A]">Resend Sandbox No-Reply</p>
                <p className="text-[11px] text-[#475569] mt-0.5">
                  Send immediately from <span className="font-mono">{RESEND_SANDBOX_NOREPLY_EMAIL}</span> (no DNS needed).
                </p>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="noreply-from-name"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Sender Display Name
                </label>
                <input
                  id="noreply-from-name"
                  type="text"
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder="Belvaraw Raw Fashion Hub"
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label
                  htmlFor="noreply-email-address"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Website No-Reply Address
                </label>
                {mode === 'resend_sandbox' ? (
                  <input
                    id="noreply-email-address"
                    type="text"
                    value={RESEND_SANDBOX_NOREPLY_EMAIL}
                    readOnly
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] font-mono text-sm text-[#475569]"
                  />
                ) : (
                  <input
                    id="noreply-email-address"
                    type="email"
                    value={noReplyEmail}
                    onChange={(e) => setNoReplyEmail(e.target.value)}
                    placeholder="noreply@belvaraw.com"
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] font-mono text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                )}
              </div>
            </div>

            {verifiedDomains.length > 0 && mode === 'custom_noreply' && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-md p-3 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-900">
                  Verified Resend Domains Detected — Click to Use
                </p>
                <div className="flex flex-wrap gap-2">
                  {verifiedDomains.map((domain) => {
                    const suggested = suggestNoReplyForDomain(domain);
                    return (
                      <button
                        key={domain}
                        type="button"
                        onClick={() => setNoReplyEmail(suggested)}
                        className="px-2.5 py-1 bg-white border border-emerald-300 text-xs font-mono text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                      >
                        {suggested}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3 pt-1">
              <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={strictNoReply}
                  onChange={(e) => setStrictNoReply(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#1D4ED8]"
                />
                <span>
                  <strong className="text-[#0A0A0A]">Enforce Strict No-Reply</strong> — Adds automated no-reply headers and footer so recipients do not reply directly to outgoing broadcasts.
                </span>
              </label>

              {!strictNoReply && (
                <div>
                  <label
                    htmlFor="noreply-reply-to"
                    className="block text-xs font-medium text-[#334155] mb-1.5"
                  >
                    Optional Reply-To Address (Routes replies to studio inbox)
                  </label>
                  <input
                    id="noreply-reply-to"
                    type="email"
                    value={replyToEmail}
                    onChange={(e) => setReplyToEmail(e.target.value)}
                    placeholder="rawmarket360@gmail.com"
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] font-mono text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Resend API Service Connection */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#0A0A0A]">
                  2. Resend API Service Connection
                </h3>
              </div>
              {resendMeta?.source && resendMeta.source !== 'none' && (
                <span className="text-[11px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5">
                  {resendMeta.source === 'env' ? 'Server Secret' : 'Admin Session'} · {resendMeta.maskedKey}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="resend-api-key-input"
                  className="block text-xs font-medium text-[#334155]"
                >
                  Resend API Key {isResendConnected ? '(Leave blank to keep current key)' : '(Required)'}
                </label>
                <a
                  href="https://resend.com/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-[#1D4ED8] hover:underline"
                >
                  Get key at resend.com &rarr;
                </a>
              </div>
              <div className="relative">
                <input
                  id="resend-api-key-input"
                  type={showApiKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    isResendConnected && resendMeta?.maskedKey
                      ? `Connected (${resendMeta.maskedKey}) — paste new re_ key to replace`
                      : 're_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
                  }
                  className="w-full h-10 pl-3 pr-10 rounded-md border border-[#CBD5E1] font-mono text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((prev) => !prev)}
                  aria-label={showApiKey ? 'Hide Resend API key' : 'Show Resend API key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0A0A0A] cursor-pointer"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Verified live on the server and held strictly in server memory—never saved to browser storage or public database. For permanent persistence across restarts, also save <span className="font-mono text-[#0A0A0A]">RESEND_API_KEY</span> in <strong>AI Studio → Settings → Secrets</strong>.
              </p>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#0A0A0A] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  Permanent Secret Names (Optional)
                </p>
                <span className="text-[11px] text-[#64748B]">Settings → Secrets</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {['RESEND_API_KEY', 'RESEND_FROM', 'NOREPLY_EMAIL'].map((secretName) => (
                  <button
                    key={secretName}
                    type="button"
                    onClick={() => handleCopySecret(secretName)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#CBD5E1] hover:border-[#0A0A0A] text-xs font-mono text-[#0A0A0A] cursor-pointer"
                  >
                    <span>{secretName}</span>
                    {copiedSecret === secretName ? (
                      <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#64748B]" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Action Row */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#1E293B] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                {saving
                  ? 'Verifying & Saving...'
                  : apiKeyInput.trim()
                  ? 'Verify Resend Key & Save No-Reply'
                  : 'Save No-Reply Setup'}
              </button>

              <button
                type="button"
                onClick={handleLiveTest}
                disabled={testing}
                className="h-10 px-4 border border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {testing ? 'Sending Test...' : 'Send Live Test Email'}
              </button>

              {resendMeta?.source === 'runtime' && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                  className="h-10 px-3.5 border border-red-200 bg-white text-red-700 text-xs font-semibold uppercase tracking-[0.08em] hover:bg-red-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
                  {disconnecting ? 'Disconnecting...' : 'Disconnect Key'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Inline Status / Verification Feedback */}
        {feedback && (
          <div
            role="status"
            className={`p-4 border rounded-md text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              feedback.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.tone === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <p className="leading-relaxed">{feedback.text}</p>
            </div>

            {feedback.showSandboxHint && mode !== 'resend_sandbox' && (
              <button
                type="button"
                onClick={() => handleSaveAndVerify(undefined, 'resend_sandbox')}
                disabled={saving}
                className="h-9 px-3.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.06em] hover:bg-[#1E293B] shrink-0 cursor-pointer"
              >
                Switch to onboarding@resend.dev
              </button>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
