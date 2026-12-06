import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  Send,
  Server,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { AdminEmailNotificationLog } from '../types';
import { calculateProductTotalStock, getEffectiveThreshold } from '../utils/inventoryLogic';
import { AdminResendSetupCard } from './AdminResendSetupCard';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';

type AlertsSectionKey = 'service_setup' | 'rules_and_test' | 'delivery_log';
type MailServiceOption = 'resend' | 'gmail' | 'smtp';

export function AdminAlertsPanel() {
  const {
    products,
    alertSettings,
    alertLogs,
    notificationLogs,
    smtpStatus,
    updateAlertSettings,
    deleteAdminNotificationEmail,
    sendTestLowStockAlert,
    sendTestAdminNotification,
    testLiveMailDelivery,
  } = useStore();

  const [activeSection, setActiveSection] = useState<AlertsSectionKey>('service_setup');
  const [selectedMailService, setSelectedMailService] = useState<MailServiceOption>(() =>
    smtpStatus.provider === 'gmail' || smtpStatus.provider === 'smtp'
      ? smtpStatus.provider
      : 'resend'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testingExternalMail, setTestingExternalMail] = useState(false);
  const [externalTestMsg, setExternalTestMsg] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  const [recipientEmail, setRecipientEmail] = useState(alertSettings.recipientEmail);
  const [globalThreshold, setGlobalThreshold] = useState(String(alertSettings.globalThreshold));
  const [autoSendEnabled, setAutoSendEnabled] = useState(alertSettings.autoSendEnabled);
  const [includeOutOfStock, setIncludeOutOfStock] = useState(alertSettings.includeOutOfStock);
  const [notifyTransactions, setNotifyTransactions] = useState(alertSettings.notifyTransactions);
  const [notifyActivities, setNotifyActivities] = useState(alertSettings.notifyActivities);
  const [autoReminderEnabled, setAutoReminderEnabled] = useState(
    alertSettings.autoReminderEnabled !== false
  );
  const [reminderIntervalHours, setReminderIntervalHours] = useState(
    String(alertSettings.reminderIntervalHours ?? 4)
  );
  const [emailError, setEmailError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingAdminTest, setSendingAdminTest] = useState(false);
  const [confirmDeleteEmailOpen, setConfirmDeleteEmailOpen] = useState(false);
  const [logFilter, setLogFilter] = useState<
    'all' | 'transaction' | 'activity' | 'low_stock' | 'reminder'
  >('all');
  const [selectedTestProductId, setSelectedTestProductId] = useState<string>(
    products.find(
      (p) => calculateProductTotalStock(p.sizeStock) <= getEffectiveThreshold(p, alertSettings.globalThreshold)
    )?.id ?? products[0]?.id ?? ''
  );

  useEffect(() => {
    setRecipientEmail(alertSettings.recipientEmail);
    setGlobalThreshold(String(alertSettings.globalThreshold));
    setAutoSendEnabled(alertSettings.autoSendEnabled);
    setIncludeOutOfStock(alertSettings.includeOutOfStock);
    setNotifyTransactions(alertSettings.notifyTransactions);
    setNotifyActivities(alertSettings.notifyActivities);
    setAutoReminderEnabled(alertSettings.autoReminderEnabled !== false);
    setReminderIntervalHours(String(alertSettings.reminderIntervalHours ?? 4));
  }, [alertSettings]);

  const combinedLogs = useMemo<AdminEmailNotificationLog[]>(() => {
    const mappedAlerts: AdminEmailNotificationLog[] = alertLogs.map((a) => ({
      id: a.id,
      category: 'low_stock',
      recipientEmail: a.recipientEmail,
      subject: a.subject,
      textPreview: a.textPreview,
      actor: `${a.productName} (${a.sku}) · ${a.severity}`,
      deliveryMode: a.deliveryMode,
      sentAt: a.sentAt,
    }));
    const all = [...notificationLogs, ...mappedAlerts].sort(
      (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
    );
    if (logFilter === 'all') return all;
    return all.filter((item) => item.category === logFilter);
  }, [alertLogs, notificationLogs, logFilter]);

  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const selectedPreviewLog =
    combinedLogs.find((l) => l.id === selectedLogId) ?? combinedLogs[0] ?? null;

  const hasConfiguredEmail = Boolean(alertSettings.recipientEmail.trim());

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage('');
    const trimmed = recipientEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Enter a valid admin email address to receive transaction and activity notifications.');
      return;
    }
    const parsedThreshold = Math.max(1, Math.min(100, Number(globalThreshold) || 6));
    const parsedReminderHours = Math.max(1, Math.min(24, Number(reminderIntervalHours) || 4));
    setEmailError('');
    await updateAlertSettings({
      recipientEmail: trimmed,
      globalThreshold: parsedThreshold,
      autoSendEnabled,
      includeOutOfStock,
      notifyTransactions,
      notifyActivities,
      autoReminderEnabled,
      reminderIntervalHours: parsedReminderHours,
    });
    setStatusMessage(`Admin notification email updated to ${trimmed}.`);
  };

  const handleDeleteEmail = async () => {
    setEmailError('');
    await deleteAdminNotificationEmail();
    setRecipientEmail('');
    setConfirmDeleteEmailOpen(false);
    setStatusMessage('Admin notification email deleted. Add a new email anytime to re-enable mail notifications.');
  };

  const handleSendTestTransactionMail = async () => {
    setEmailError('');
    setStatusMessage('');
    if (!alertSettings.recipientEmail.trim()) {
      setEmailError('Save an admin notification email first before sending a test email.');
      return;
    }
    setSendingAdminTest(true);
    const log = await sendTestAdminNotification();
    setSendingAdminTest(false);
    if (log) {
      setSelectedLogId(log.id);
      setStatusMessage(
        log.deliveryMode === 'smtp'
          ? `Test notification email delivered LIVE to ${log.recipientEmail}.`
          : `Test notification saved in In-App Mail Archive. Add RESEND_API_KEY or GMAIL_USER + GMAIL_APP_PASSWORD in AI Studio → Settings → Secrets to deliver externally to ${log.recipientEmail}.`
      );
    }
  };

  const handleTriggerLowStockTest = async () => {
    setEmailError('');
    setStatusMessage('');
    if (!alertSettings.recipientEmail.trim()) {
      setEmailError('Save an admin notification email first before sending a low-stock test email.');
      return;
    }
    setSendingTest(true);
    const log = await sendTestLowStockAlert(selectedTestProductId);
    setSendingTest(false);
    if (log) {
      setSelectedLogId(log.id);
      setStatusMessage(
        log.deliveryMode === 'smtp'
          ? `Low-stock alert email delivered LIVE to ${log.recipientEmail}.`
          : `Low-stock alert saved in In-App Mail Archive. Configure Resend API, Gmail App Password, or Custom SMTP in Email Service Setup for live inbox delivery to ${log.recipientEmail}.`
      );
    }
  };

  const handleCopyEnvKey = async (keyName: string) => {
    try {
      await navigator.clipboard.writeText(keyName);
      setCopiedKey(keyName);
      window.setTimeout(() => setCopiedKey((curr) => (curr === keyName ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExternalServiceTest = async () => {
    setTestingExternalMail(true);
    setExternalTestMsg(null);
    const res = await testLiveMailDelivery(alertSettings.recipientEmail || smtpStatus.defaultRecipient);
    setTestingExternalMail(false);
    if (res.ok) {
      setExternalTestMsg({
        tone: 'success',
        text: `Live email delivered to ${res.recipientEmail} from ${res.fromAddress || smtpStatus.fromAddress} via ${res.providerLabel || 'mail server'}.`,
      });
    } else {
      setExternalTestMsg({
        tone: res.configured === false ? 'warning' : 'error',
        text: res.error || 'External mail test failed.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Section Selector Bar — Keeps Every Tool Organized Instead of Stacking Vertically */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Notifications and email sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { key: 'service_setup', label: '1. Email Service & No-Reply' },
              { key: 'rules_and_test', label: '2. Admin Email & Rules' },
              { key: 'delivery_log', label: `3. Delivery Log (${combinedLogs.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeSection === tab.key}
              onClick={() => setActiveSection(tab.key)}
              className={`px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap rounded-md transition-colors cursor-pointer ${
                activeSection === tab.key
                  ? 'bg-[#0A0A0A] text-white'
                  : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p
          className="text-xs text-[#475569] px-1 truncate max-w-full xl:max-w-[320px]"
          title={smtpStatus.fromAddress}
        >
          Sender: <span className="font-mono text-[#0A0A0A]">{smtpStatus.noReplyEmail || smtpStatus.fromAddress}</span>
        </p>
      </div>
      {/* Live Admin Notification Email Status Banner */}
      {hasConfiguredEmail ? (
        <section
          role="status"
          className={`border rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            smtpStatus.smtpConfigured
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-amber-50 border-amber-300'
          }`}
        >
          <div className="flex items-start gap-3">
            {smtpStatus.smtpConfigured ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-semibold text-[#0A0A0A]">
                {smtpStatus.smtpConfigured
                  ? `Admin Email Live Delivery Active (${smtpStatus.providerLabel || 'Connected'})`
                  : 'Admin Email Saved — External Inbox Delivery Needs Secret Setup'}
              </p>
              <p className="text-sm text-[#1E3A8A] mt-0.5">
                Target inbox:{' '}
                <strong className="font-mono text-[#0A0A0A]">{alertSettings.recipientEmail}</strong>
                {' · '}Website Sender:{' '}
                <strong className="font-mono text-[#0A0A0A]">{smtpStatus.fromAddress}</strong>
                {!smtpStatus.smtpConfigured && (
                  <span className="text-amber-900">
                    {' '}
                    · Connect your Resend API key below to start live external inbox delivery.
                  </span>
                )}
              </p>
              <p className="text-xs text-[#334155] mt-1">
                Subscribed to:{' '}
                {[
                  alertSettings.notifyTransactions && 'User Transactions & Orders',
                  alertSettings.notifyActivities && 'User & Store Activities',
                  alertSettings.autoSendEnabled && 'Low-Stock Alerts',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'No triggers enabled'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteEmailOpen(true)}
            aria-label="Delete admin notification email"
            className="h-9 px-3.5 rounded-md border border-red-200 bg-white text-sm font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete Email
          </button>
        </section>
      ) : (
        <section
          role="alert"
          className="bg-amber-50 border border-amber-300 rounded-lg p-5 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-amber-950">
              No Admin Notification Email Set
            </p>
            <p className="text-sm text-amber-900 mt-0.5">
              Enter your email address below and save to receive email alerts for customer transactions, user sign-ups, store activities, and low-stock SKUs.
            </p>
          </div>
        </section>
      )}

      {/* SECTION 1: Email Service Provider Selector & Website No-Reply Setup */}
      {activeSection === 'service_setup' && (
        <div className="space-y-5">
          {/* Multi-Service Mail Provider Selector */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A0A0A] flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  <span>Select Outgoing Email Service Provider</span>
                </h2>
                <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                  Choose which email delivery service handles your website no-reply emails, daily branded dispatches, and admin alerts.
                </p>
              </div>
              <div className="w-full sm:w-auto">
                <label htmlFor="mail-service-selector" className="sr-only">
                  Choose mail delivery service
                </label>
                <select
                  id="mail-service-selector"
                  value={selectedMailService}
                  onChange={(e) => setSelectedMailService(e.target.value as MailServiceOption)}
                  className="w-full sm:w-64 h-10 px-3 rounded-md border border-[#CBD5E1] bg-white text-sm font-medium text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="resend">Resend API + Website No-Reply (Recommended)</option>
                  <option value="gmail">Gmail SMTP (App Password)</option>
                  <option value="smtp">Custom SMTP Relay Server</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'resend',
                    title: 'Resend API + No-Reply',
                    desc: 'Configure & verify live directly in Admin Dashboard',
                    activeNow: smtpStatus.provider === 'resend',
                  },
                  {
                    id: 'gmail',
                    title: 'Gmail App Password',
                    desc: 'Send via Google 2FA App Password secrets',
                    activeNow: smtpStatus.provider === 'gmail',
                  },
                  {
                    id: 'smtp',
                    title: 'Custom SMTP Server',
                    desc: 'Connect Mailgun, Brevo, Postmark, or cPanel SMTP',
                    activeNow: smtpStatus.provider === 'smtp',
                  },
                ] as const
              ).map((svc) => (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setSelectedMailService(svc.id)}
                  className={`text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                    selectedMailService === svc.id
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                      : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0A0A0A]">{svc.title}</span>
                    {svc.activeNow && (
                      <span className="text-[11px] font-semibold text-emerald-700">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-[#475569] mt-1">{svc.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {selectedMailService === 'resend' && <AdminResendSetupCard />}

          {selectedMailService === 'gmail' && (
            <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                    Gmail SMTP Setup (Google App Password)
                  </h3>
                  <p className="text-sm text-[#475569] mt-1">
                    Send store alerts and daily branded emails directly through your Gmail account using a 16-character Google App Password in AI Studio → Settings → Secrets.
                  </p>
                </div>
                <span className="text-xs font-medium text-[#334155]">
                  Status: {smtpStatus.provider === 'gmail' ? 'Connected & Live' : 'Not Active'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'SMTP_FROM'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCopyEnvKey(key)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0A0A0A] text-xs font-mono text-[#0A0A0A] cursor-pointer"
                  >
                    <span>{key}</span>
                    {copiedKey === key ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>

              <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#334155]">
                <li>Turn on Google 2-Step Verification on your Gmail account.</li>
                <li>Generate a 16-character App Password under Google Account → Security → App Passwords.</li>
                <li>Add <span className="font-mono text-[#0A0A0A]">GMAIL_USER</span> and <span className="font-mono text-[#0A0A0A]">GMAIL_APP_PASSWORD</span> in AI Studio → Settings → Secrets, then test live delivery below.</li>
              </ol>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleExternalServiceTest}
                  disabled={testingExternalMail}
                  className="h-10 px-4 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#1E293B] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {testingExternalMail ? 'Testing Gmail...' : 'Test Live Inbox Delivery'}
                </button>
              </div>

              {externalTestMsg && (
                <div
                  role="status"
                  className={`p-3.5 border rounded-md text-sm ${
                    externalTestMsg.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : externalTestMsg.tone === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {externalTestMsg.text}
                </div>
              )}
            </section>
          )}

          {selectedMailService === 'smtp' && (
            <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                    Custom SMTP Relay Server Setup
                  </h3>
                  <p className="text-sm text-[#475569] mt-1">
                    Connect Brevo, Mailgun, Postmark, Zoho Mail, or your custom domain hosting SMTP server via AI Studio → Settings → Secrets.
                  </p>
                </div>
                <span className="text-xs font-medium text-[#334155]">
                  Status: {smtpStatus.provider === 'smtp' ? 'Connected & Live' : 'Not Active'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCopyEnvKey(key)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0A0A0A] text-xs font-mono text-[#0A0A0A] cursor-pointer"
                  >
                    <span>{key}</span>
                    {copiedKey === key ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>

              <p className="text-sm text-[#334155] leading-relaxed">
                Set <span className="font-mono text-[#0A0A0A]">SMTP_FROM</span> to your website no-reply address (e.g. <span className="font-mono text-[#0A0A0A]">Belvaraw Raw Fashion Hub &lt;noreply@belvaraw.com&gt;</span>) so all outbound emails carry your brand sender.
              </p>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleExternalServiceTest}
                  disabled={testingExternalMail}
                  className="h-10 px-4 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#1E293B] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {testingExternalMail ? 'Testing SMTP...' : 'Test Live Inbox Delivery'}
                </button>
              </div>

              {externalTestMsg && (
                <div
                  role="status"
                  className={`p-3.5 border rounded-md text-sm ${
                    externalTestMsg.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : externalTestMsg.tone === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {externalTestMsg.text}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* SECTION 2: Configuration & Manual Test Dispatch */}
      {activeSection === 'rules_and_test' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSettings}
          noValidate
          className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">
                Admin Notification Email Setup
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Set, change, update, or delete the email address notified whenever users complete transactions or perform activities on your store.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded border text-xs font-medium shrink-0 ${
                smtpStatus.smtpConfigured
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {smtpStatus.smtpConfigured ? 'Live Inbox Ready' : 'In-App Queue Only'}
            </span>
          </div>

          {emailError && (
            <div role="alert" className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800">
              {emailError}
            </div>
          )}

          {statusMessage && (
            <div role="status" className="p-3.5 rounded-md bg-blue-50 border border-blue-200 text-sm text-[#1E3A8A]">
              {statusMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="alert-recipient"
                className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
              >
                Admin Notification Email
              </label>
              <input
                id="alert-recipient"
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="alert-threshold"
                className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
              >
                Global Low-Stock Threshold (Units)
              </label>
              <input
                id="alert-threshold"
                type="number"
                min={1}
                max={100}
                value={globalThreshold}
                onChange={(e) => setGlobalThreshold(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <p className="text-sm font-semibold text-[#0A0A0A]">
              Email Notification Triggers
            </p>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyTransactions}
                onChange={(e) => setNotifyTransactions(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
              />
              <span className="text-sm text-[#1E293B]">
                <strong className="text-[#0A0A0A]">User Transactions &amp; Orders</strong> — Notify admin by email on every customer checkout order and order status update
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyActivities}
                onChange={(e) => setNotifyActivities(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
              />
              <span className="text-sm text-[#1E293B]">
                <strong className="text-[#0A0A0A]">User &amp; Store Activities</strong> — Notify admin on new user account sign-ups, inventory edits, category changes, and payment updates
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSendEnabled}
                onChange={(e) => setAutoSendEnabled(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
              />
              <span className="text-sm text-[#1E293B]">
                <strong className="text-[#0A0A0A]">Low-Stock Threshold Alerts</strong> — Automatically email admin when any SKU drops to or below its threshold
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeOutOfStock}
                onChange={(e) => setIncludeOutOfStock(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
              />
              <span className="text-sm text-[#1E293B]">
                <strong className="text-[#0A0A0A]">Out-of-Stock Alerts</strong> — Send high-priority mail when any SKU reaches 0 units
              </span>
            </label>

            <div className="pt-2 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoReminderEnabled}
                  onChange={(e) => setAutoReminderEnabled(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
                />
                <span className="text-sm text-[#1E293B]">
                  <strong className="text-[#0A0A0A]">Automatic Daily Email Reminders</strong> — Automatically remind admin when daily branded emails have not yet been authorized &amp; sent to users
                </span>
              </label>
              <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                <label htmlFor="reminder-hours" className="text-xs font-medium text-[#475569]">
                  Every
                </label>
                <input
                  id="reminder-hours"
                  type="number"
                  min={1}
                  max={24}
                  value={reminderIntervalHours}
                  onChange={(e) => setReminderIntervalHours(e.target.value)}
                  className="w-16 h-8 px-2 border border-[#CBD5E1] rounded text-xs font-mono text-right"
                />
                <span className="text-xs text-[#475569]">hrs</span>
              </div>
            </div>
          </div>

          <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0]">
            <p className="text-xs text-[#64748B] max-w-md">
              {smtpStatus.smtpConfigured
                ? `Connected to live SMTP relay (${smtpStatus.fromAddress}).`
                : 'Add SMTP_HOST, SMTP_USER, and SMTP_PASS in server Secrets for external inbox delivery.'}
            </p>
            <div className="flex items-center gap-2">
              {hasConfiguredEmail && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEmailOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-red-200 text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Delete
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                {hasConfiguredEmail ? 'Update Email & Rules' : 'Save Email & Rules'}
              </button>
            </div>
          </div>
        </form>

        {/* Manual Test Dispatch Card */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col justify-between gap-6 shadow-xs">
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">
                Test Email Delivery
              </h2>
              <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                Send a test transaction or activity notification, or a low-stock alert, directly to your configured admin email right now.
              </p>
            </div>

            <button
              type="button"
              disabled={sendingAdminTest || !hasConfiguredEmail}
              onClick={handleSendTestTransactionMail}
              className="w-full h-11 rounded-md bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] disabled:bg-[#94A3B8] disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {sendingAdminTest ? 'Sending Test Mail...' : 'Send Test Activity / Transaction Mail'}
            </button>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <label
                htmlFor="test-alert-sku"
                className="block text-sm font-medium text-[#0A0A0A]"
              >
                Test Low-Stock Email for SKU
              </label>
              <select
                id="test-alert-sku"
                value={selectedTestProductId}
                onChange={(e) => setSelectedTestProductId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              >
                {products.map((p) => {
                  const stock = calculateProductTotalStock(p.sizeStock);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({stock} units)
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={sendingTest || !hasConfiguredEmail}
                onClick={handleTriggerLowStockTest}
                className="w-full h-10 rounded-md border border-[#0A0A0A] bg-white text-[#0A0A0A] text-sm font-medium hover:bg-[#0A0A0A] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {sendingTest ? 'Dispatching...' : 'Send Test Low-Stock Email'}
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* SECTION 3: Unified Dispatch Log & Email Content Inspector */}
      {activeSection === 'delivery_log' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
              Dispatched Admin Emails Log
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'transaction', label: 'Transactions' },
                  { key: 'activity', label: 'Activities' },
                  { key: 'reminder', label: 'Reminders' },
                  { key: 'low_stock', label: 'Low Stock' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setLogFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                    logFilter === tab.key
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {combinedLogs.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#64748B]">
              No admin emails have been dispatched in this category yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] max-h-[460px] overflow-y-auto">
              {combinedLogs.map((log) => {
                const selected = selectedPreviewLog?.id === log.id;
                return (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => setSelectedLogId(log.id)}
                    className={`w-full text-left px-6 py-4 transition-colors cursor-pointer ${
                      selected ? 'bg-blue-50/70' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-semibold text-[#0A0A0A] truncate">
                        {log.actor}
                      </span>
                      <span className="text-xs font-medium capitalize px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155] shrink-0">
                        {log.category.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm text-[#475569] mt-1 truncate">{log.subject}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B] font-mono">
                      <span>To: {log.recipientEmail}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {log.deliveryMode === 'smtp'
                          ? 'SMTP Delivered'
                          : log.deliveryMode === 'smtp_error'
                          ? 'SMTP Error'
                          : 'Queued Preview'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(log.sentAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-6 shadow-xs">
          <div className="flex items-center gap-2 pb-4 border-b border-[#E2E8F0] mb-4">
            <Mail className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
              Email Payload Preview
            </h3>
          </div>

          {selectedPreviewLog ? (
            <div className="space-y-4">
              <div className="space-y-1.5 text-sm">
                <p>
                  <span className="text-[#64748B]">To:</span>{' '}
                  <span className="font-mono text-[#0A0A0A]">{selectedPreviewLog.recipientEmail}</span>
                </p>
                <p>
                  <span className="text-[#64748B]">Subject:</span>{' '}
                  <span className="font-medium text-[#0A0A0A]">{selectedPreviewLog.subject}</span>
                </p>
                <p>
                  <span className="text-[#64748B]">Type:</span>{' '}
                  <span className="text-[#1D4ED8] capitalize font-medium">
                    {selectedPreviewLog.category.replace('_', ' ')}
                  </span>
                </p>
              </div>

              <pre className="p-4 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#1E293B] whitespace-pre-wrap leading-relaxed overflow-x-auto">
                {selectedPreviewLog.textPreview}
              </pre>
            </div>
          ) : (
            <p className="text-sm text-[#64748B]">
              Select any email dispatch on the left to inspect its payload.
            </p>
          )}
        </div>
      </div>
      )}

      <TwoStepDeleteModal
        open={confirmDeleteEmailOpen}
        itemLabel={
          alertSettings.recipientEmail
            ? `admin notification email (${alertSettings.recipientEmail})`
            : 'admin notification email'
        }
        stepOneHeadline="Are you sure you want to delete your admin notification email?"
        stepOneDescription="Automated transaction, activity, and low-stock alert emails will pause until you save a new recipient email. You will be asked for a final typed verification word on the next step."
        confirmButtonLabel="Permanently Delete Email"
        busyButtonLabel="Deleting..."
        onCancel={() => setConfirmDeleteEmailOpen(false)}
        onConfirmDelete={handleDeleteEmail}
      />
    </div>
  );
}
