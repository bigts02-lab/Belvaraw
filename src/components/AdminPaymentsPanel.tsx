import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  LogIn,
  Power,
  RefreshCw,
  ShieldCheck,
  Truck,
  Unlink,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { PaymentProviderConfig, PaymentProviderId } from '../types';
import {
  getActivePaymentProviders,
  getPrimaryActiveProvider,
} from '../utils/inventoryLogic';
import { validateProviderApiKeys } from '../utils/paymentConfig';
import type { AuthModalMode } from './AuthModal';

const PROVIDER_ORDER: PaymentProviderId[] = [
  'paystack',
  'flutterwave',
  'stripe',
  'paypal',
  'bank_transfer',
  'cod',
];

const PROVIDER_ENV_NAME: Partial<Record<PaymentProviderId, string>> = {
  paystack: 'PAYSTACK_SECRET_KEY',
  flutterwave: 'FLUTTERWAVE_SECRET_KEY',
  stripe: 'STRIPE_SECRET_KEY',
  paypal: 'PAYPAL_CLIENT_SECRET',
};

function ProviderIcon({ id, className }: { id: PaymentProviderId; className?: string }) {
  switch (id) {
    case 'paystack':
    case 'flutterwave':
    case 'stripe':
      return <CreditCard className={className} aria-hidden="true" />;
    case 'paypal':
      return <Wallet className={className} aria-hidden="true" />;
    case 'bank_transfer':
      return <Landmark className={className} aria-hidden="true" />;
    case 'cod':
    default:
      return <Truck className={className} aria-hidden="true" />;
  }
}

interface AdminPaymentsPanelProps {
  onOpenAuth?: (mode?: AuthModalMode) => void;
}

export function AdminPaymentsPanel({ onOpenAuth }: AdminPaymentsPanelProps) {
  const {
    storeSettings,
    paymentServerSecrets,
    paymentSecretMeta,
    isAdminCloudSynced,
    updatePaymentProvider,
    setPrimaryPaymentProvider,
    disconnectPaymentProvider,
    verifyPaymentProvider,
  } = useStore();

  const { payments } = storeSettings;
  const activeProviders = useMemo(() => getActivePaymentProviders(payments), [payments]);
  const primaryActive = useMemo(() => getPrimaryActiveProvider(payments), [payments]);

  const [selectedId, setSelectedId] = useState<PaymentProviderId>(
    payments.primaryProviderId || 'paystack'
  );
  const selectedProvider: PaymentProviderConfig = payments.providers[selectedId];

  const [mode, setMode] = useState<'test' | 'live'>(selectedProvider.mode);
  const [merchantLabel, setMerchantLabel] = useState(selectedProvider.merchantLabel || '');
  const [publicKey, setPublicKey] = useState(selectedProvider.publicKey || '');
  const [secretKeyInput, setSecretKeyInput] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [bankName, setBankName] = useState(selectedProvider.bankName || '');
  const [accountName, setAccountName] = useState(selectedProvider.accountName || '');
  const [accountNumber, setAccountNumber] = useState(selectedProvider.accountNumber || '');
  const [instructions, setInstructions] = useState(selectedProvider.instructions || '');
  const [formError, setFormError] = useState('');
  const [requiresAuthPrompt, setRequiresAuthPrompt] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string>('');
  const [verifying, setVerifying] = useState(false);
  const [showAllProviders, setShowAllProviders] = useState(false);

  useEffect(() => {
    const cfg = payments.providers[selectedId];
    setMode(cfg.mode);
    setMerchantLabel(cfg.merchantLabel || '');
    setPublicKey(cfg.publicKey || '');
    setSecretKeyInput('');
    setShowSecret(false);
    setBankName(cfg.bankName || '');
    setAccountName(cfg.accountName || '');
    setAccountNumber(cfg.accountNumber || '');
    setInstructions(cfg.instructions || '');
    setFormError('');
    setRequiresAuthPrompt(false);
    setStatusFeedback('');
  }, [selectedId, payments]);

  const isApiProvider =
    selectedId === 'paystack' ||
    selectedId === 'flutterwave' ||
    selectedId === 'stripe' ||
    selectedId === 'paypal';

  const serverSecretReady = paymentServerSecrets[selectedId] ?? false;
  const selectedMeta = isApiProvider ? paymentSecretMeta[selectedId] : null;

  const handleConnectAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setRequiresAuthPrompt(false);
    setStatusFeedback('');

    if (isApiProvider) {
      const formatCheck = validateProviderApiKeys({
        providerId: selectedId,
        mode,
        publicKey,
        secretKey: secretKeyInput || undefined,
      });
      if (!formatCheck.ok) {
        setFormError(formatCheck.error);
        return;
      }
      if (!secretKeyInput.trim() && !serverSecretReady) {
        setFormError(
          `Enter your ${selectedProvider.name} Secret API Key (or set ${PROVIDER_ENV_NAME[selectedId]} in server Secrets) so we can verify your connection live.`
        );
        return;
      }
    }

    if (selectedId === 'bank_transfer') {
      if (!bankName.trim() || !accountName.trim() || !accountNumber.trim()) {
        setFormError('Bank Name, Account Name, and Account Number are required for Direct Bank Transfer.');
        return;
      }
    }

    setVerifying(true);
    const verifyRes = await verifyPaymentProvider(selectedId, {
      mode,
      publicKey: publicKey.trim(),
      secretKey: secretKeyInput.trim() || undefined,
      merchantLabel: merchantLabel.trim() || `${selectedProvider.name} — Belvaraw Raw Fashion Hub`,
      saveRuntimeSecret: true,
    });
    setVerifying(false);

    if (!verifyRes.ok) {
      setFormError(verifyRes.error || 'Could not verify payment provider credentials.');
      setRequiresAuthPrompt(Boolean(verifyRes.requiresAdminAuth));
      return;
    }

    await updatePaymentProvider(selectedId, {
      connected: true,
      active: true,
      mode,
      merchantLabel: merchantLabel.trim() || `${selectedProvider.name} — Belvaraw Raw Fashion Hub`,
      publicKey: isApiProvider ? publicKey.trim() : undefined,
      bankName: selectedId === 'bank_transfer' ? bankName.trim() : undefined,
      accountName: selectedId === 'bank_transfer' ? accountName.trim() : undefined,
      accountNumber: selectedId === 'bank_transfer' ? accountNumber.trim() : undefined,
      instructions:
        selectedId === 'bank_transfer' || selectedId === 'cod' ? instructions.trim() : undefined,
      connectedAt: new Date().toISOString(),
    });

    if (activeProviders.length === 0) {
      await setPrimaryPaymentProvider(selectedId);
    }

    // Immediately clear secret key from browser input state after server accepts it
    setSecretKeyInput('');
    setShowSecret(false);

    setStatusFeedback(
      verifyRes.message ||
        `${selectedProvider.name} verified live and activated for checkout (${mode.toUpperCase()} mode).`
    );
  };

  const handleToggleActive = async (provider: PaymentProviderConfig) => {
    if (!provider.connected) {
      setSelectedId(provider.id);
      setFormError(`Configure and verify ${provider.name} first before activating it.`);
      return;
    }
    const nextActive = !provider.active;
    await updatePaymentProvider(provider.id, { active: nextActive });
    setStatusFeedback(
      nextActive
        ? `${provider.name} is now ACTIVE in storefront checkout.`
        : `${provider.name} has been paused (still connected).`
    );
  };

  const handleDisconnect = async () => {
    await disconnectPaymentProvider(selectedId);
    setSecretKeyInput('');
    setStatusFeedback(`${selectedProvider.name} has been disconnected and removed from checkout.`);
  };

  return (
    <div className="space-y-8">
      {/* LIVE PAYMENT STATUS NOTICE BANNER */}
      {primaryActive ? (
        <section
          role="status"
          aria-live="polite"
          className="bg-blue-50 border border-blue-200 rounded-lg p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[#0A0A0A]">
                  Payment Method Connected &amp; Active
                </p>
                <span className="px-2 py-0.5 rounded bg-[#1D4ED8] text-white text-xs font-medium capitalize">
                  {primaryActive.mode} Mode
                </span>
              </div>
              <p className="text-sm text-[#1E3A8A] mt-1">
                Primary Gateway: <strong className="text-[#0A0A0A]">{primaryActive.name}</strong>
                {primaryActive.merchantLabel ? ` (${primaryActive.merchantLabel})` : ''} ·{' '}
                <strong className="text-[#0A0A0A]">{activeProviders.length}</strong> active checkout method
                {activeProviders.length === 1 ? '' : 's'} live.
              </p>
              <p className="text-xs text-[#334155] mt-1">
                Active at storefront checkout: {activeProviders.map((p) => p.name).join(' · ')}
              </p>
            </div>
          </div>

          <div className="text-left md:text-right shrink-0">
            <p className="text-xs text-[#475569]">Checkout Status</p>
            <p className="text-sm font-semibold text-[#1D4ED8] mt-0.5">Accepting Live Orders</p>
          </div>
        </section>
      ) : (
        <section
          role="alert"
          className="bg-amber-50 border border-amber-300 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                No Active Payment Method Connected
              </p>
              <p className="text-sm text-amber-900 mt-1">
                All demo payment placeholders have been removed. Select a gateway below, connect your real API keys (or bank settlement details), and verify live to accept customer orders.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* MULTI-SERVICE PAYMENT SELECTOR BAR */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
              Select Payment Service to Configure
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Switch cleanly between Paystack, Flutterwave, Stripe, PayPal, Bank Transfer, and Cash on Delivery ({activeProviders.length} of {PROVIDER_ORDER.length} active).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="payment-service-selector" className="sr-only">
              Select payment gateway
            </label>
            <select
              id="payment-service-selector"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value as PaymentProviderId)}
              className="h-10 px-3 rounded-md border border-[#CBD5E1] bg-white text-sm font-medium text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
            >
              {PROVIDER_ORDER.map((id) => {
                const p = payments.providers[id];
                const stateLabel =
                  p.connected && p.active ? 'Active' : p.connected ? 'Paused' : 'Not Connected';
                return (
                  <option key={id} value={id}>
                    {p.name} ({stateLabel})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => setShowAllProviders((prev) => !prev)}
              className="h-10 px-3.5 rounded-md border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors cursor-pointer whitespace-nowrap"
            >
              {showAllProviders ? 'Hide All Gateways Grid' : `View All ${PROVIDER_ORDER.length} Gateways`}
            </button>
          </div>
        </div>

        {/* Compact Single-Row Service Selector Buttons */}
        <div
          role="tablist"
          aria-label="Payment service selector"
          className="flex flex-wrap items-center gap-1.5 pt-1"
        >
          {PROVIDER_ORDER.map((id) => {
            const p = payments.providers[id];
            const isSelected = selectedId === id;
            return (
              <button
                key={`sel-${id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedId(id)}
                className={`h-9 px-3.5 text-xs sm:text-sm font-semibold border transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                }`}
              >
                <ProviderIcon id={id} className="w-3.5 h-3.5 shrink-0" />
                <span>{p.name}</span>
                {p.connected && p.active && (
                  <span
                    className={`w-2 h-2 rounded-full ${isSelected ? 'bg-emerald-400' : 'bg-emerald-600'}`}
                    aria-label="Active"
                  />
                )}
              </button>
            );
          })}
        </div>

        {showAllProviders && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-3 border-t border-[#E2E8F0]">
          {PROVIDER_ORDER.map((id) => {
            const provider = payments.providers[id];
            const isSelected = selectedId === id;
            const isPrimary = payments.primaryProviderId === id && provider.connected && provider.active;

            return (
              <div
                key={id}
                className={`border rounded-lg p-4 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? 'border-[#1D4ED8] bg-blue-50/40 ring-1 ring-[#1D4ED8]/20'
                    : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-9 h-9 rounded-md inline-flex items-center justify-center border ${
                          provider.connected && provider.active
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]'
                        }`}
                      >
                        <ProviderIcon id={id} className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#0A0A0A]">
                          {provider.name}
                        </p>
                        <p className="text-xs text-[#64748B]">{provider.regionLabel}</p>
                      </div>
                    </div>

                    {provider.connected && provider.active ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-xs font-medium text-[#1D4ED8] whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" aria-hidden="true" />
                        Active
                      </span>
                    ) : provider.connected ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                        Paused
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#64748B] whitespace-nowrap">
                        Not Connected
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-[#475569] leading-relaxed">{provider.tagline}</p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {provider.supportedCurrencies.map((cur) => (
                      <span
                        key={cur}
                        className="px-2 py-0.5 rounded text-xs font-mono bg-[#F1F5F9] text-[#334155]"
                      >
                        {cur}
                      </span>
                    ))}
                    {isPrimary && (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-[#0A0A0A] text-white">
                        Primary Gateway
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(id)}
                    aria-pressed={isSelected}
                    className={`flex-1 h-9 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1D4ED8] text-white'
                        : 'border border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white'
                    }`}
                  >
                    {isSelected ? 'Selected' : 'Configure'}
                  </button>

                  {provider.connected && (
                    <button
                      type="button"
                      onClick={() => handleToggleActive(provider)}
                      title={provider.active ? 'Pause provider' : 'Activate provider'}
                      aria-label={provider.active ? `Pause ${provider.name}` : `Activate ${provider.name}`}
                      className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        provider.active
                          ? 'border-blue-300 bg-blue-50 text-[#1D4ED8] hover:bg-blue-100'
                          : 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0A0A0A]'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{provider.active ? 'On' : 'Off'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* SELECTED PROVIDER REAL-TIME API CONFIGURATION PANEL */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-md bg-[#0A0A0A] text-white inline-flex items-center justify-center shrink-0">
              <ProviderIcon id={selectedId} className="w-5 h-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-[#1D4ED8]">
                Selected Provider Setup
              </p>
              <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                {selectedProvider.name} Real-Time API Setup
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedProvider.connected && selectedProvider.active && payments.primaryProviderId !== selectedId && (
              <button
                type="button"
                onClick={() => setPrimaryPaymentProvider(selectedId)}
                className="h-9 px-3.5 rounded-md border border-[#0A0A0A] text-sm font-medium text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer"
              >
                Set as Primary
              </button>
            )}
            {selectedProvider.connected && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="h-9 px-3.5 rounded-md border border-red-200 text-sm font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlink className="w-4 h-4" aria-hidden="true" />
                Disconnect
              </button>
            )}
          </div>
        </div>

        {/* Admin Auth Gate Notice for API Providers */}
        {isApiProvider && !isAdminCloudSynced && (
          <div className="p-4 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-[#334155]">
              <p className="font-semibold text-[#0A0A0A]">
                Admin Verification Required for Live API Keys
              </p>
              <p className="mt-1">
                Sign in with your verified Admin account (rawmarket360@gmail.com) so the server can authenticate your session before verifying and storing live gateway API keys.
              </p>
            </div>
            {onOpenAuth && (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="h-9 px-4 rounded-md bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Admin Sign In
              </button>
            )}
          </div>
        )}

        {/* Selected Provider Live Status Box */}
        <div
          className={`p-4 rounded-md border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            selectedProvider.connected && selectedProvider.active
              ? 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
              : selectedProvider.connected
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {selectedProvider.connected && selectedProvider.active ? (
              <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#475569] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold text-[#0A0A0A]">
                {selectedProvider.connected && selectedProvider.active
                  ? `${selectedProvider.name} is Connected & Active (${selectedProvider.mode.toUpperCase()} Mode)`
                  : selectedProvider.connected
                  ? `${selectedProvider.name} is Connected but Paused`
                  : `${selectedProvider.name} is Not Connected Yet`}
              </p>
              <p className="mt-0.5 text-xs">
                {selectedProvider.connectedAt
                  ? `Verified & connected: ${new Date(selectedProvider.connectedAt).toLocaleString()}`
                  : 'Enter your official keys below and click Verify & Connect to test live with the provider.'}
              </p>
            </div>
          </div>

          {isApiProvider && (
            <div className="font-mono text-xs shrink-0 text-left sm:text-right">
              <p>
                Server Secret ({PROVIDER_ENV_NAME[selectedId]}):{' '}
                <span className={serverSecretReady ? 'text-[#1D4ED8] font-semibold' : 'text-amber-700 font-semibold'}>
                  {serverSecretReady
                    ? selectedMeta?.maskedKey
                      ? `Connected (${selectedMeta.maskedKey})`
                      : 'Connected on Server'
                    : 'Not Set'}
                </span>
              </p>
              {selectedMeta?.source === 'runtime' && (
                <p className="text-xs font-sans text-[#64748B] mt-0.5">
                  Active in server memory · Also add to AI Studio Secrets to persist across restarts
                </p>
              )}
            </div>
          )}
        </div>

        {formError && (
          <div role="alert" className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{formError}</span>
            {requiresAuthPrompt && onOpenAuth && (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="px-3.5 py-1.5 rounded-md bg-[#1D4ED8] text-white text-xs font-medium shrink-0 cursor-pointer"
              >
                Sign In Now
              </button>
            )}
          </div>
        )}

        {statusFeedback && (
          <div role="status" className="p-3.5 rounded-md bg-blue-50 border border-blue-200 text-sm text-[#1E3A8A] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
            <span>{statusFeedback}</span>
          </div>
        )}

        <form onSubmit={handleConnectAndActivate} noValidate className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Environment Mode Selector */}
            <div>
              <span className="block text-sm font-medium text-[#0A0A0A] mb-2">
                Gateway Mode
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('live')}
                  className={`h-10 rounded-md border text-sm font-medium cursor-pointer ${
                    mode === 'live'
                      ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0A0A0A]'
                  }`}
                >
                  Live Production
                </button>
                <button
                  type="button"
                  onClick={() => setMode('test')}
                  className={`h-10 rounded-md border text-sm font-medium cursor-pointer ${
                    mode === 'test'
                      ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0A0A0A]'
                  }`}
                >
                  Test / Sandbox
                </button>
              </div>
            </div>

            {/* Merchant Account Label */}
            <div>
              <label
                htmlFor="pay-merchant-label"
                className="block text-sm font-medium text-[#0A0A0A] mb-2"
              >
                Merchant Display Label
              </label>
              <input
                id="pay-merchant-label"
                type="text"
                value={merchantLabel}
                onChange={(e) => setMerchantLabel(e.target.value)}
                placeholder={`Belvaraw Raw Fashion Hub — ${selectedProvider.name}`}
                className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {isApiProvider && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="pay-public-key"
                  className="block text-sm font-medium text-[#0A0A0A]"
                >
                  {selectedProvider.name} Public Key / Client ID
                </label>
                <input
                  id="pay-public-key"
                  type="text"
                  value={publicKey}
                  onChange={(e) => setPublicKey(e.target.value)}
                  autoComplete="off"
                  placeholder={
                    selectedId === 'paystack'
                      ? mode === 'live'
                        ? 'pk_live_xxxxxxxxxxxxxxxxxxxxx'
                        : 'pk_test_xxxxxxxxxxxxxxxxxxxxx'
                      : selectedId === 'flutterwave'
                      ? mode === 'live'
                        ? 'FLWPUBK-xxxxxxxxxxxxxxxxxxxxx-X'
                        : 'FLWPUBK_TEST-xxxxxxxxxxxxxxxxxxxxx-X'
                      : selectedId === 'stripe'
                      ? mode === 'live'
                        ? 'pk_live_51xxxxxxxxxxxxxxxxxxxx'
                        : 'pk_test_51xxxxxxxxxxxxxxxxxxxx'
                      : 'AX_paypal_client_id_xxxxxxxxxx'
                  }
                  className="w-full h-11 px-3 rounded-md border border-[#CBD5E1] font-mono text-xs text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
                <p className="text-xs text-[#64748B]">
                  Publishable storefront identifier for {selectedProvider.name}.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pay-secret-key"
                  className="block text-sm font-medium text-[#0A0A0A]"
                >
                  {selectedProvider.name} Secret API Key (Server Only)
                </label>
                <div className="relative">
                  <input
                    id="pay-secret-key"
                    type={showSecret ? 'text' : 'password'}
                    value={secretKeyInput}
                    onChange={(e) => setSecretKeyInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder={
                      serverSecretReady
                        ? 'Leave blank to keep connected server key'
                        : selectedId === 'paystack'
                        ? mode === 'live'
                          ? 'sk_live_xxxxxxxxxxxxxxxxxxxxx'
                          : 'sk_test_xxxxxxxxxxxxxxxxxxxxx'
                        : selectedId === 'flutterwave'
                        ? mode === 'live'
                          ? 'FLWSECK-xxxxxxxxxxxxxxxxxxxxx-X'
                          : 'FLWSECK_TEST-xxxxxxxxxxxxxxxxxxxxx-X'
                        : selectedId === 'stripe'
                        ? mode === 'live'
                          ? 'sk_live_51xxxxxxxxxxxxxxxxxxxx'
                          : 'sk_test_51xxxxxxxxxxxxxxxxxxxx'
                        : 'EL_paypal_client_secret_xxxxxx'
                    }
                    className="w-full h-11 pl-3 pr-10 rounded-md border border-[#CBD5E1] font-mono text-xs text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    aria-label={showSecret ? 'Hide secret key' : 'Show secret key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0A0A0A] cursor-pointer"
                  >
                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-[#64748B] flex items-start gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>
                    Sent directly to the server for real-time verification with {selectedProvider.name}. Never saved in browser storage or public database records.
                  </span>
                </p>
              </div>
            </div>
          )}

          {selectedId === 'bank_transfer' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="pay-bank-name"
                    className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
                  >
                    Bank Name
                  </label>
                  <input
                    id="pay-bank-name"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Enter your official bank name"
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-account-name"
                    className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
                  >
                    Account Name
                  </label>
                  <input
                    id="pay-account-name"
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Enter registered business account name"
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-account-number"
                    className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
                  >
                    Account Number / IBAN
                  </label>
                  <input
                    id="pay-account-number"
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Enter your bank account number"
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] font-mono text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="pay-bank-instructions"
                  className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
                >
                  Customer Checkout Instructions
                </label>
                <input
                  id="pay-bank-instructions"
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Include your Order ID in the transfer narration for instant verification."
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>
          )}

          {selectedId === 'cod' && (
            <div>
              <label
                htmlFor="pay-cod-instructions"
                className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
              >
                Cash / POS on Delivery Eligibility Note
              </label>
              <input
                id="pay-cod-instructions"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Available across Lagos & Abuja with courier POS terminal."
                className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={verifying}
              className="h-11 px-6 rounded-md bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] disabled:bg-[#94A3B8] inline-flex items-center gap-2 cursor-pointer"
            >
              {verifying ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Verifying Live API...
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                  {isApiProvider
                    ? selectedProvider.connected
                      ? 'Re-Verify & Update API'
                      : 'Verify & Connect API'
                    : selectedProvider.connected
                    ? 'Update & Keep Active'
                    : 'Connect & Activate'}
                </>
              )}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
