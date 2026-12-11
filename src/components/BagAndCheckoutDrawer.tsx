import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { CheckoutFormState, Product, SavedAddress, StoreOrder } from '../types';
import {
  applySuggestionToCheckoutForm,
  getCountryOptionsWithSelection,
  hasSavedShippingInfo,
  mergeSavedShippingIntoForm,
  normalizeCountryName,
  type AddressSuggestion,
} from '../utils/addressAutocomplete';
import {
  applySavedAddressToCheckoutForm,
  getDefaultSavedAddress,
} from '../utils/customerAccountLogic';
import { applyStoreDiscountCode, normalizeStoreDiscountConfig } from '../utils/floatingBag';
import {
  calculateCartTotals,
  FREE_SHIPPING_THRESHOLD,
  getActivePaymentProviders,
  getPaymentMethodLabel,
  getPrimaryActiveProvider,
  validateCheckoutForm,
} from '../utils/inventoryLogic';
import { GarmentVisual } from './GarmentVisual';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';
import { WorldwideAddressInput } from './WorldwideAddressInput';

interface BagAndCheckoutDrawerProps {
  open: boolean;
  startInCheckout?: boolean;
  initialDiscountCode?: string;
  onClose: () => void;
  onExpandProduct?: (product: Product, preferredColor?: string, slideIndex?: number) => void;
}

const EMPTY_FORM: CheckoutFormState = {
  customerName: '',
  customerEmail: '',
  customerPhone: '',
  shippingAddress: '',
  city: '',
  country: 'Nigeria',
  postalCode: '',
  paymentMethod: 'card',
};

const CHECKOUT_LOADING_STAGES = [
  'Validating live stock & sizes...',
  'Authorizing payment method...',
  'Generating Order & Tracking ID...',
  'Dispatching receipt email...',
];

export function BagAndCheckoutDrawer({
  open,
  startInCheckout = false,
  initialDiscountCode = '',
  onClose,
  onExpandProduct,
}: BagAndCheckoutDrawerProps) {
  const {
    cart,
    products,
    storeSettings,
    detectedLocation,
    savedShippingInfo,
    savedAddresses,
    saveAddressToBook,
    deleteSavedAddress,
    user,
    updateCartQuantity,
    removeFromCart,
    placeOrder,
    formatStorePrice,
  } = useStore();
  const activeProviders = getActivePaymentProviders(storeSettings.payments);
  const primaryProvider = getPrimaryActiveProvider(storeSettings.payments);

  useBodyScrollLock(open);

  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>(
    startInCheckout ? 'checkout' : 'bag'
  );
  const [form, setForm] = useState<CheckoutFormState>({
    ...EMPTY_FORM,
    paymentMethod: primaryProvider?.id ?? 'paystack',
  });
  const [addressMode, setAddressMode] = useState<'saved' | 'new'>('new');
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [newAddressLabel, setNewAddressLabel] = useState('');
  const [saveShippingForLater, setSaveShippingForLater] = useState(true);
  const [addressSavedBanner, setAddressSavedBanner] = useState(false);
  const [pendingDeleteAddress, setPendingDeleteAddress] = useState<SavedAddress | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitStageIndex, setSubmitStageIndex] = useState(0);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);
  const [gatewayCheckoutUrl, setGatewayCheckoutUrl] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState(initialDiscountCode);
  const [appliedPromoCode, setAppliedPromoCode] = useState('');
  const [promoError, setPromoError] = useState('');

  useEffect(() => {
    if (initialDiscountCode && initialDiscountCode.trim()) {
      const normalized = initialDiscountCode.trim().toUpperCase();
      setPromoInput(normalized);
      const check = applyStoreDiscountCode(normalized, calculateCartTotals(cart).subtotal, storeSettings.contact.storeDiscount);
      if (check.valid) {
        setAppliedPromoCode(check.code);
        setPromoError('');
      }
    }
  }, [initialDiscountCode, storeSettings.contact.storeDiscount, cart]);

  useEffect(() => {
    if (!submitting) {
      setSubmitStageIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setSubmitStageIndex((prev) =>
        prev < CHECKOUT_LOADING_STAGES.length - 1 ? prev + 1 : prev
      );
    }, 320);
    return () => window.clearInterval(timer);
  }, [submitting]);

  useEffect(() => {
    if (!open) return;
    setStep(startInCheckout && cart.length > 0 ? 'checkout' : 'bag');
    setSubmitError('');
    setErrors({});
    setGatewayCheckoutUrl(null);
    setAddressSavedBanner(false);

    const fallbackCountry = normalizeCountryName(detectedLocation.regionLabel) || 'Nigeria';
    const defaultSaved = getDefaultSavedAddress(savedAddresses);

    if (defaultSaved) {
      setAddressMode('saved');
      setSelectedAddressId(defaultSaved.id);
      setForm((prev) => {
        const nextMethod =
          primaryProvider && !activeProviders.some((p) => p.id === prev.paymentMethod)
            ? primaryProvider.id
            : prev.paymentMethod;
        const base: CheckoutFormState = {
          ...prev,
          customerName: prev.customerName || user?.displayName || '',
          customerEmail: prev.customerEmail || user?.email || '',
          paymentMethod: nextMethod,
        };
        return applySavedAddressToCheckoutForm(base, defaultSaved);
      });
    } else {
      setAddressMode('new');
      setSelectedAddressId(null);
      setForm((prev) =>
        mergeSavedShippingIntoForm(
          {
            ...prev,
            paymentMethod:
              primaryProvider && !activeProviders.some((p) => p.id === prev.paymentMethod)
                ? primaryProvider.id
                : prev.paymentMethod,
          },
          savedShippingInfo,
          fallbackCountry,
          { displayName: user?.displayName, email: user?.email }
        )
      );
    }
  }, [
    open,
    startInCheckout,
    primaryProvider?.id,
    user?.displayName,
    user?.email,
    detectedLocation.regionLabel,
    savedAddresses.length,
  ]);

  if (!open) return null;

  const totals = calculateCartTotals(cart);
  const activeStoreDiscount = normalizeStoreDiscountConfig(storeSettings.contact.storeDiscount);
  const appliedPromoResult = appliedPromoCode
    ? applyStoreDiscountCode(appliedPromoCode, totals.subtotal, activeStoreDiscount)
    : null;
  const promoDiscountAmount = appliedPromoResult?.valid ? appliedPromoResult.discountAmount : 0;
  const discountedTotal = Math.max(0, Math.round((totals.total - promoDiscountAmount) * 100) / 100);
  const countryOptions = getCountryOptionsWithSelection(form.country);

  const handleApplyPromoCode = (e: React.FormEvent) => {
    e.preventDefault();
    const res = applyStoreDiscountCode(promoInput, totals.subtotal, activeStoreDiscount);
    if (!res.valid) {
      setPromoError(res.error || 'Invalid discount code.');
      setAppliedPromoCode('');
      return;
    }
    setAppliedPromoCode(res.code);
    setPromoInput(res.code);
    setPromoError('');
  };

  const handleChooseSavedAddress = (addr: SavedAddress) => {
    setAddressMode('saved');
    setSelectedAddressId(addr.id);
    setForm((prev) => applySavedAddressToCheckoutForm(prev, addr));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.shippingAddress;
      delete next.city;
      delete next.postalCode;
      if (addr.customerName) delete next.customerName;
      if (addr.customerEmail) delete next.customerEmail;
      if (addr.customerPhone) delete next.customerPhone;
      return next;
    });
  };

  const handleSwitchToNewAddress = () => {
    setAddressMode('new');
    setSelectedAddressId(null);
    setNewAddressLabel('');
    setForm((prev) => ({
      ...prev,
      shippingAddress: '',
      city: '',
      postalCode: '',
      country: normalizeCountryName(detectedLocation.regionLabel) || prev.country || 'Nigeria',
    }));
  };

  const handleSelectAddressSuggestion = (suggestion: AddressSuggestion) => {
    setForm((prev) => applySuggestionToCheckoutForm(prev, suggestion));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.shippingAddress;
      if (suggestion.city) delete next.city;
      if (suggestion.postalCode) delete next.postalCode;
      return next;
    });
  };

  const handleSaveAddressNow = async () => {
    if (!form.shippingAddress.trim() && !form.city.trim()) return;
    const saved = await saveAddressToBook({
      label: newAddressLabel.trim() || `${form.city || form.country || 'Saved'} Address`,
      customerName: form.customerName,
      customerEmail: form.customerEmail,
      customerPhone: form.customerPhone,
      shippingAddress: form.shippingAddress,
      city: form.city,
      country: form.country,
      postalCode: form.postalCode,
      makeDefault: savedAddresses.length === 0,
    });
    if (saved) {
      setSelectedAddressId(saved.id);
      setAddressMode('saved');
      setAddressSavedBanner(true);
      window.setTimeout(() => setAddressSavedBanner(false), 3000);
    }
  };

  const handleConfirmDeleteSavedAddress = async () => {
    if (!pendingDeleteAddress) return;
    const deletedId = pendingDeleteAddress.id;
    await deleteSavedAddress(deletedId);
    setPendingDeleteAddress(null);

    const remaining = savedAddresses.filter((item) => item.id !== deletedId);
    if (remaining.length === 0) {
      handleSwitchToNewAddress();
    } else if (selectedAddressId === deletedId) {
      const nextDefault = getDefaultSavedAddress(remaining) ?? remaining[0];
      handleChooseSavedAddress(nextDefault);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeProviders.length === 0) {
      setSubmitError(
        `No payment gateway is active yet. Please contact ${storeSettings.contact.email} or connect a payment method in Admin.`
      );
      return;
    }
    const validationErrors = validateCheckoutForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitError('');
    setSubmitting(true);
    const result = await placeOrder(form, {
      saveShipping: addressMode === 'new' ? saveShippingForLater : true,
      addressLabel:
        addressMode === 'new'
          ? newAddressLabel.trim() || undefined
          : savedAddresses.find((a) => a.id === selectedAddressId)?.label,
    });
    setSubmitting(false);

    if (!result.ok || !result.order) {
      setSubmitError(result.error || 'Unable to complete checkout.');
      return;
    }

    setConfirmedOrder(result.order);
    setGatewayCheckoutUrl(result.checkoutUrl ?? null);

    // If no external gateway redirect is required, close drawer cleanly so
    // the full OrderConfirmationPopup takes center stage immediately.
    if (!result.checkoutUrl) {
      onClose();
    } else {
      setStep('confirmed');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
    >
      <div
        className="fixed inset-0 bg-black/45 animate-rfh-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[520px] bg-white h-full flex flex-col shadow-2xl animate-rfh-slide-right">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 h-16 border-b border-[#EAEAEA] shrink-0">
          <div className="flex items-center gap-3">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('bag')}
                aria-label="Return to shopping bag"
                className="w-8 h-8 inline-flex items-center justify-center hover:bg-[#F5F5F5] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-[13px] font-medium tracking-[0.2em] uppercase text-[#111111]">
              {step === 'bag'
                ? `SHOPPING BAG (${totals.itemCount})`
                : step === 'checkout'
                  ? 'EXPRESS CHECKOUT'
                  : 'ORDER CONFIRMED'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag drawer"
            className="w-9 h-9 inline-flex items-center justify-center text-[#111111] hover:bg-[#F5F5F5] cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[1.5]" />
          </button>
        </div>

        {/* STEP 1: BAG */}
        {step === 'bag' && (
          <>
            {cart.length > 0 && (
              <div className="px-6 py-3 bg-[#F6F6F6] border-b border-[#EAEAEA] text-xs text-[#3F3F46]">
                {totals.freeShippingRemaining === 0 ? (
                  <span>Complimentary worldwide express shipping unlocked.</span>
                ) : (
                  <span className="tabular-nums">
                    Add {formatStorePrice(totals.freeShippingRemaining)} more for complimentary worldwide shipping (orders over {formatStorePrice(FREE_SHIPPING_THRESHOLD)}).
                  </span>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16">
                  <p className="text-xs tracking-[0.18em] uppercase text-[#737373] mb-2">
                    Your Bag Is Empty
                  </p>
                  <p className="text-sm text-[#525252] max-w-xs mb-6">
                    Browse our current products or shop matching outfit sets on the storefront.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-3 bg-[#111111] text-white text-xs tracking-[0.16em] uppercase hover:bg-[#2A2A2A] cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#EFEFEF]">
                  {cart.map((item) => {
                    const productRef = products.find((p) => p.id === item.productId);
                    const hasDiscount = Boolean(
                      productRef?.originalPrice &&
                        productRef.originalPrice > item.price &&
                        productRef.discountPercent
                    );
                    return (
                      <li key={item.id} className="py-5 first:pt-0 flex gap-4">
                        <div className="w-20 h-20 bg-transparent shrink-0 overflow-hidden">
                          {productRef ? (
                            <button
                              type="button"
                              onClick={() => onExpandProduct?.(productRef, item.color, 0)}
                              data-testid={`bag-expand-product-${item.productId}`}
                              aria-label={`Expand ${item.name} image to full screen`}
                              className="block w-full h-full cursor-zoom-in"
                            >
                              <GarmentVisual
                                product={productRef}
                                colorHex={item.colorHex}
                                compact
                              />
                            </button>
                          ) : null}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold tracking-[0.06em] uppercase text-[#111111] truncate">
                              {item.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.id)}
                              aria-label={`Remove ${item.name} size ${item.size}`}
                              className="text-[#737373] hover:text-[#111111] cursor-pointer p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-xs text-[#737373] mt-0.5">
                            {item.color} · Size {item.size}
                          </p>

                          {hasDiscount && productRef?.discountPercent && (
                            <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                              Price dropped {productRef.discountPercent}% — applied live to your bag
                            </p>
                          )}

                          <div className="mt-3 flex items-center justify-between">
                            <div className="inline-flex items-center border border-[#D4D4D4] h-8">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                                aria-label={`Decrease quantity for ${item.name}`}
                                className="w-8 h-full inline-flex items-center justify-center hover:bg-[#F5F5F5] cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-7 text-center text-xs tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                                aria-label={`Increase quantity for ${item.name}`}
                                className="w-8 h-full inline-flex items-center justify-center hover:bg-[#F5F5F5] cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            <div className="text-right tabular-nums">
                              {hasDiscount && productRef?.originalPrice ? (
                                <span className="text-xs text-[#8A8A8A] line-through mr-1.5">
                                  {formatStorePrice(productRef.originalPrice * item.quantity)}
                                </span>
                              ) : null}
                              <span className="text-sm font-medium text-[#111111]">
                                {formatStorePrice(item.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-[#EAEAEA] p-6 space-y-4 bg-white">
                {/* Discount Code Input */}
                <form onSubmit={handleApplyPromoCode} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => {
                        setPromoInput(e.target.value.toUpperCase());
                        setPromoError('');
                      }}
                      placeholder="Discount code (optional)"
                      aria-label="Discount code"
                      data-testid="bag-discount-code-input"
                      className="flex-1 h-9 px-3 border border-[#D4D4D4] text-xs font-mono uppercase tracking-[0.12em] text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                    {appliedPromoCode ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedPromoCode('');
                          setPromoInput('');
                          setPromoError('');
                        }}
                        className="h-9 px-3 border border-[#D4D4D4] text-[11px] uppercase tracking-[0.12em] text-[#525252] hover:border-[#111111] hover:text-[#111111] cursor-pointer"
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="submit"
                        data-testid="bag-discount-apply-btn"
                        className="h-9 px-3.5 border border-[#111111] bg-[#111111] text-white text-[11px] font-medium uppercase tracking-[0.14em] hover:bg-[#2A2A2A] cursor-pointer"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                  {promoError && <p className="text-[11px] text-red-600">{promoError}</p>}
                  {appliedPromoResult?.valid && (
                    <p className="text-[11px] text-emerald-700 font-medium">
                      Code {appliedPromoResult.code} applied ({appliedPromoResult.percentOff}% off)
                    </p>
                  )}
                </form>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-[#525252]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatStorePrice(totals.subtotal)}</span>
                  </div>
                  {promoDiscountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount ({appliedPromoCode})</span>
                      <span className="tabular-nums">-{formatStorePrice(promoDiscountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#525252]">
                    <span>Worldwide Shipping</span>
                    <span className="tabular-nums">
                      {totals.shipping === 0 ? 'Complimentary' : formatStorePrice(totals.shipping)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#525252]">
                    <span>Estimated Tax (8%)</span>
                    <span className="tabular-nums">{formatStorePrice(totals.tax)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#111111] pt-2 border-t border-[#EFEFEF]">
                    <span>Total</span>
                    <span className="tabular-nums">{formatStorePrice(discountedTotal)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  data-testid="bag-proceed-checkout"
                  className="w-full h-12 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] transition-colors cursor-pointer"
                >
                  PROCEED TO CHECKOUT
                </button>
              </div>
            )}
          </>
        )}

        {/* STEP 2: CHECKOUT FORM */}
        {step === 'checkout' && (
          <form onSubmit={handleCheckoutSubmit} noValidate className="flex-1 flex flex-col overflow-y-auto overscroll-contain">
            <div className="p-6 space-y-4 flex-1">
              {submitError && (
                <div role="alert" className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">
                  {submitError}
                </div>
              )}

              <div>
                <label htmlFor="chk-name" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                  Full Name
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={form.customerName}
                  onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))}
                  placeholder="Jordan Vance"
                  className="w-full h-11 px-3 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                />
                {errors.customerName && <p className="text-xs text-red-600 mt-1">{errors.customerName}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="chk-email" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                    Email
                  </label>
                  <input
                    id="chk-email"
                    type="email"
                    value={form.customerEmail}
                    onChange={(e) => setForm((f) => ({ ...f, customerEmail: e.target.value }))}
                    placeholder="jordan@example.com"
                    className="w-full h-11 px-3 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                  />
                  {errors.customerEmail && <p className="text-xs text-red-600 mt-1">{errors.customerEmail}</p>}
                </div>

                <div>
                  <label htmlFor="chk-phone" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                    Phone
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    value={form.customerPhone}
                    onChange={(e) => setForm((f) => ({ ...f, customerPhone: e.target.value }))}
                    placeholder="+234 809 555 0144"
                    className="w-full h-11 px-3 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                  />
                  {errors.customerPhone && <p className="text-xs text-red-600 mt-1">{errors.customerPhone}</p>}
                </div>
              </div>

              {/* Saved Address Book vs Write New Address */}
              {savedAddresses.length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#111111]">
                      Delivery Address
                    </p>
                    <div
                      role="tablist"
                      aria-label="Checkout address mode"
                      className="inline-flex border border-[#D4D4D4] p-0.5 bg-[#FAFAFA]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={addressMode === 'saved'}
                        data-testid="checkout-mode-saved-address"
                        onClick={() => {
                          setAddressMode('saved');
                          const fallback =
                            savedAddresses.find((a) => a.id === selectedAddressId) ??
                            getDefaultSavedAddress(savedAddresses) ??
                            savedAddresses[0];
                          if (fallback) handleChooseSavedAddress(fallback);
                        }}
                        className={`px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase transition-colors cursor-pointer ${
                          addressMode === 'saved'
                            ? 'bg-[#111111] text-white'
                            : 'text-[#525252] hover:text-[#111111]'
                        }`}
                      >
                        Saved ({savedAddresses.length})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={addressMode === 'new'}
                        data-testid="checkout-mode-new-address"
                        onClick={handleSwitchToNewAddress}
                        className={`px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase transition-colors cursor-pointer ${
                          addressMode === 'new'
                            ? 'bg-[#111111] text-white'
                            : 'text-[#525252] hover:text-[#111111]'
                        }`}
                      >
                        New Address
                      </button>
                    </div>
                  </div>

                  {addressSavedBanner && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                      <BookmarkCheck className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span>Address saved to your account address book.</span>
                    </div>
                  )}

                  {addressMode === 'saved' && (
                    <div className="space-y-2" data-testid="checkout-saved-address-list">
                      {savedAddresses.map((addr) => {
                        const isSelected = selectedAddressId === addr.id;
                        return (
                          <div
                            key={addr.id}
                            className={`border p-3 transition-colors ${
                              isSelected
                                ? 'border-[#111111] bg-[#FAFAFA]'
                                : 'border-[#E5E5E5] bg-white hover:border-[#A3A3A3]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => handleChooseSavedAddress(addr)}
                                className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                              >
                                <span
                                  className={`mt-0.5 w-4 h-4 border inline-flex items-center justify-center shrink-0 ${
                                    isSelected
                                      ? 'border-[#111111] bg-[#111111] text-white'
                                      : 'border-[#A3A3A3] bg-white'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3" />}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-semibold text-[#111111]">
                                      {addr.label}
                                    </span>
                                    {addr.isDefault && (
                                      <span className="text-[10px] font-medium tracking-[0.1em] uppercase text-[#525252]">
                                        · Default
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#3F3F46] mt-0.5 break-words">
                                    {addr.shippingAddress}
                                  </p>
                                  <p className="text-[11px] text-[#737373] mt-0.5">
                                    {addr.city}, {addr.country} · {addr.postalCode}
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteAddress(addr)}
                                aria-label={`Delete saved address ${addr.label}`}
                                data-testid={`checkout-delete-address-${addr.id}`}
                                className="p-1.5 text-[#737373] hover:text-[#DC2626] cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={handleSwitchToNewAddress}
                        className="w-full h-9 border border-dashed border-[#A3A3A3] text-[11px] font-medium tracking-[0.12em] uppercase text-[#111111] hover:border-[#111111] hover:bg-[#FAFAFA] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Write a Different Shipping Address</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* New / Manual Address Inputs */}
              {(addressMode === 'new' || savedAddresses.length === 0) && (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="chk-address-label"
                      className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Address Label (Optional)
                    </label>
                    <input
                      id="chk-address-label"
                      type="text"
                      value={newAddressLabel}
                      onChange={(e) => setNewAddressLabel(e.target.value)}
                      placeholder="Home, Office, Lagos Studio..."
                      className="w-full h-10 px-3 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <label htmlFor="chk-address" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                      Shipping Address (Worldwide Search)
                    </label>
                    <WorldwideAddressInput
                      id="chk-address"
                      value={form.shippingAddress}
                      onChange={(val) => setForm((f) => ({ ...f, shippingAddress: val }))}
                      onSelectSuggestion={handleSelectAddressSuggestion}
                      placeholder="Type your street address in any country worldwide..."
                      hasError={Boolean(errors.shippingAddress)}
                    />
                    {errors.shippingAddress && <p className="text-xs text-red-600 mt-1">{errors.shippingAddress}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-country" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                      Destination Country (All Countries Worldwide)
                    </label>
                    <select
                      id="chk-country"
                      value={form.country}
                      onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    >
                      {countryOptions.map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="chk-city" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                        City
                      </label>
                      <input
                        id="chk-city"
                        type="text"
                        value={form.city}
                        onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                        placeholder="Lagos / London / Tokyo"
                        className="w-full h-11 px-3 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                      />
                      {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city}</p>}
                    </div>

                    <div>
                      <label htmlFor="chk-postal" className="block text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-1.5">
                        Postal Code
                      </label>
                      <input
                        id="chk-postal"
                        type="text"
                        value={form.postalCode}
                        onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))}
                        placeholder="106104"
                        className="w-full h-11 px-3 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                      />
                      {errors.postalCode && <p className="text-xs text-red-600 mt-1">{errors.postalCode}</p>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[#3F3F46] cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid="checkout-save-address-checkbox"
                        checked={saveShippingForLater}
                        onChange={(e) => setSaveShippingForLater(e.target.checked)}
                        className="w-4 h-4 accent-[#111111]"
                      />
                      <span>Save this address to my account for future use</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleSaveAddressNow}
                      disabled={!form.shippingAddress.trim() && !form.city.trim()}
                      className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#111111] underline underline-offset-4 hover:text-[#525252] disabled:text-[#A3A3A3] disabled:no-underline cursor-pointer"
                    >
                      Save Address Now
                    </button>
                  </div>
                </div>
              )}

              <div>
                <p className="text-[11px] tracking-[0.14em] uppercase text-[#525252] mb-2">
                  Payment Method
                </p>
                {activeProviders.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    No active payment provider is currently enabled. Please contact {storeSettings.contact.email}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeProviders.map((provider) => {
                      const selected = form.paymentMethod === provider.id;
                      return (
                        <button
                          key={provider.id}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, paymentMethod: provider.id }))}
                          className={`p-3 border text-left transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : 'border-[#D4D4D4] text-[#111111] hover:border-[#111111]'
                          }`}
                        >
                          <p className="text-xs font-semibold tracking-[0.1em] uppercase">
                            {provider.name}
                          </p>
                          <p
                            className={`text-[11px] mt-0.5 truncate ${
                              selected ? 'text-white/75' : 'text-[#737373]'
                            }`}
                          >
                            {provider.regionLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {form.paymentMethod === 'bank_transfer' &&
                  storeSettings.payments.providers.bank_transfer.connected && (
                    <div className="mt-3 p-3.5 bg-[#F6F6F6] border border-[#E5E5E5] text-xs space-y-1 text-[#3F3F46]">
                      <p className="font-semibold text-[#111111] uppercase tracking-[0.1em]">
                        Bank Transfer Settlement Details
                      </p>
                      <p>Bank: {storeSettings.payments.providers.bank_transfer.bankName}</p>
                      <p>Account Name: {storeSettings.payments.providers.bank_transfer.accountName}</p>
                      <p className="font-mono text-[#111111]">
                        Account No: {storeSettings.payments.providers.bank_transfer.accountNumber}
                      </p>
                      {storeSettings.payments.providers.bank_transfer.instructions && (
                        <p className="text-[11px] text-[#737373] pt-1">
                          {storeSettings.payments.providers.bank_transfer.instructions}
                        </p>
                      )}
                    </div>
                  )}
              </div>

              <div className="pt-4 border-t border-[#EFEFEF] text-sm space-y-3">
                {cart.length > 0 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {cart.map((item) => {
                      const productRef = products.find((p) => p.id === item.productId);
                      if (!productRef) return null;
                      return (
                        <button
                          key={`chk-thumb-${item.id}`}
                          type="button"
                          onClick={() => onExpandProduct?.(productRef, item.color, 0)}
                          data-testid={`checkout-expand-product-${item.productId}`}
                          aria-label={`Expand ${item.name} image to full screen`}
                          className="w-12 h-14 bg-transparent shrink-0 overflow-hidden cursor-zoom-in transition-opacity hover:opacity-85"
                        >
                          <GarmentVisual
                            product={productRef}
                            colorHex={item.colorHex}
                            compact
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[#525252]">
                    <span>Items ({totals.itemCount})</span>
                    <span className="tabular-nums">{formatStorePrice(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#525252]">
                    <span>Shipping + Tax</span>
                    <span className="tabular-nums">{formatStorePrice(totals.shipping + totals.tax)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#111111] pt-1">
                    <span>Order Total</span>
                    <span className="tabular-nums">{formatStorePrice(totals.total)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-[#EAEAEA] bg-white space-y-2.5">
              {submitting && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-3 py-2 bg-[#FAFAFA] border border-[#E5E5E5] flex items-center gap-2.5 text-xs text-[#111111] animate-rfh-fade-in"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span className="truncate">{CHECKOUT_LOADING_STAGES[submitStageIndex]}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || activeProviders.length === 0}
                data-testid="checkout-place-order-btn"
                className="w-full h-12 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] disabled:bg-[#A3A3A3] disabled:cursor-not-allowed transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>
                  {activeProviders.length === 0
                    ? 'PAYMENT GATEWAY REQUIRED'
                    : submitting
                    ? 'PROCESSING ORDER...'
                    : `PLACE ORDER · ${formatStorePrice(totals.total)}`}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: EXTERNAL GATEWAY CONTINUATION (only shown when gateway redirect URL returned) */}
        {step === 'confirmed' && confirmedOrder && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start gap-3 pb-5 border-b border-[#EFEFEF]">
                <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0 mt-0.5 animate-rfh-check-pop" />
                <div>
                  <p className="text-xs tracking-[0.16em] uppercase text-[#737373]">
                    Order #{confirmedOrder.orderNumber} Confirmed — Preparing Shipment
                  </p>
                  <h3 className="font-display text-xl font-semibold text-[#111111] mt-1">
                    Thank you, {confirmedOrder.customerName}
                  </h3>
                  <p className="text-sm text-[#525252] mt-1">
                    Live store inventory has been updated and a receipt has been prepared for {confirmedOrder.customerEmail}.
                  </p>
                  {gatewayCheckoutUrl && (
                    <a
                      href={gatewayCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center justify-center px-5 h-10 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A]"
                    >
                      Complete Payment via {getPaymentMethodLabel(confirmedOrder.paymentMethod)}
                    </a>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs tracking-[0.14em] uppercase text-[#737373]">Order Summary</p>
                {confirmedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm">
                    <span className="text-[#111111]">
                      {item.name} ({item.color}, {item.size}) × {item.quantity}
                    </span>
                    <span className="tabular-nums text-[#525252]">
                      {formatStorePrice(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 border-t border-[#EFEFEF] flex justify-between font-semibold text-sm">
                  <span>Total Paid ({getPaymentMethodLabel(confirmedOrder.paymentMethod)})</span>
                  <span className="tabular-nums">{formatStorePrice(confirmedOrder.total)}</span>
                </div>
              </div>

              <div className="p-4 bg-[#F6F6F6] text-xs text-[#525252] space-y-1">
                <p className="font-semibold text-[#111111] uppercase tracking-[0.1em]">Worldwide Shipping Destination</p>
                <p>{confirmedOrder.shippingAddress}</p>
                <p>
                  {confirmedOrder.city}
                  {confirmedOrder.country ? `, ${confirmedOrder.country}` : ''} · {confirmedOrder.postalCode}
                </p>
                {confirmedOrder.trackingNumber && (
                  <p className="font-mono text-[#111111] pt-1">
                    Tracking ID: {confirmedOrder.trackingNumber}
                  </p>
                )}
                <p>{confirmedOrder.customerPhone}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-8 w-full h-12 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] cursor-pointer"
            >
              RETURN TO STOREFRONT
            </button>
          </div>
        )}
      </div>

      <TwoStepDeleteModal
        open={pendingDeleteAddress !== null}
        itemLabel={
          pendingDeleteAddress
            ? `saved address "${pendingDeleteAddress.label}"`
            : 'saved address'
        }
        stepOneHeadline="Are you sure you want to delete this saved address?"
        stepOneDescription="This will permanently remove this shipping address from your account address book. You will be asked for a final typed verification word on the next step."
        confirmButtonLabel="Permanently Delete Address"
        busyButtonLabel="Deleting..."
        onCancel={() => setPendingDeleteAddress(null)}
        onConfirmDelete={handleConfirmDeleteSavedAddress}
      />
    </div>
  );
}
