import React, { useEffect, useState } from 'react';
import { AlertCircle, Globe, KeyRound, Mail, MapPin, Phone, Save, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { AuthMethodKey, StoreCurrency } from '../types';
import { countEnabledAuthMethods, normalizeAuthMethodsConfig } from '../utils/authHelpers';
import { CURRENCY_META, formatCurrency } from '../utils/inventoryLogic';
import { resolveLiveWebsiteUrl } from '../utils/mailConfig';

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

export function AdminStoreSettingsPanel() {
  const { storeSettings, updateStoreSettings, updateAuthMethodEnabled } = useStore();
  const [activeSection, setActiveSection] = useState<'currency' | 'contact' | 'auth'>('currency');
  const [authToggleError, setAuthToggleError] = useState<string | null>(null);
  const [updatingMethod, setUpdatingMethod] = useState<AuthMethodKey | null>(null);

  const authMethods = normalizeAuthMethodsConfig(storeSettings.authMethods);
  const enabledAuthCount = countEnabledAuthMethods(authMethods);

  const [currency, setCurrency] = useState<StoreCurrency>(storeSettings.currency);
  const [ngnRate, setNgnRate] = useState(String(storeSettings.exchangeRates.NGN));
  const [gbpRate, setGbpRate] = useState(String(storeSettings.exchangeRates.GBP));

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

  const autoDetectedWebsiteUrl = resolveLiveWebsiteUrl();

  useEffect(() => {
    setCurrency(storeSettings.currency);
    setNgnRate(String(storeSettings.exchangeRates.NGN));
    setGbpRate(String(storeSettings.exchangeRates.GBP));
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
  }, [storeSettings]);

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

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateStoreSettings({
      contact: {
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
      },
    });
  };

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

  return (
    <div className="space-y-6">
      {/* Settings Section Selector */}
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
            aria-selected={activeSection === 'contact'}
            onClick={() => setActiveSection('contact')}
            className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeSection === 'contact'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0A0A0A]'
            }`}
          >
            Flagship Studio Contact &amp; Socials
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="contact-ig" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                Instagram Handle
              </label>
              <input
                id="contact-ig"
                type="text"
                value={instagramHandle}
                onChange={(e) => setInstagramHandle(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="contact-x" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                X (Twitter) Handle
              </label>
              <input
                id="contact-x"
                type="text"
                value={twitterHandle}
                onChange={(e) => setTwitterHandle(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="contact-tt" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                TikTok Handle
              </label>
              <input
                id="contact-tt"
                type="text"
                value={tiktokHandle}
                onChange={(e) => setTiktokHandle(e.target.value)}
                className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="h-11 px-6 bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              Save Store Contact Info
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
