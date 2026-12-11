import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { useStore, type VisitorCurrencyPreference } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { OrderItemSummary, OrderStatus, Product, SavedAddress, StoreOrder } from '../types';
import {
  getCountryOptionsWithSelection,
  normalizeCountryName,
  type AddressSuggestion,
} from '../utils/addressAutocomplete';
import {
  getOrderProgressIndex,
  ORDER_STATUS_PROGRESS_STEPS,
} from '../utils/customerAccountLogic';
import { CURRENCY_META, getPaymentMethodLabel } from '../utils/inventoryLogic';
import type { InfoPageSlug } from '../utils/infoPages';
import type { AuthModalMode } from './AuthModal';
import { GarmentVisual } from './GarmentVisual';
import type { AppView } from './Navbar';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';
import { WorldwideAddressInput } from './WorldwideAddressInput';

type AccountTab = 'orders' | 'addresses' | 'notifications';

interface CustomerAccountDashboardProps {
  initialFocusedOrderId?: string | null;
  onNavigate: (view: AppView, category?: string) => void;
  onOpenAuth: (mode?: AuthModalMode) => void;
  onOpenTrackOrder: (trackingCode?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug, trackingCode?: string) => void;
  onOpenBag: () => void;
}

const STATUS_BADGE_MAP: Record<OrderStatus, { label: string; className: string }> = {
  processing: {
    label: 'Processing',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  approved: {
    label: 'Approved',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  packed: {
    label: 'Packed & Sealed',
    className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  shipped: {
    label: 'In Transit',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  delivered: {
    label: 'Delivered',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  declined: {
    label: 'Declined',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-neutral-100 text-neutral-600 border-neutral-300',
  },
};

export function CustomerAccountDashboard({
  initialFocusedOrderId,
  onNavigate,
  onOpenAuth,
  onOpenTrackOrder,
  onOpenBag,
}: CustomerAccountDashboardProps) {
  const {
    products,
    user,
    authReady,
    isAdminCloudSynced,
    customerOrders,
    savedAddresses,
    savedShippingInfo,
    detectedLocation,
    currencyPreference,
    setCurrencyPreference,
    formatStorePrice,
    saveAddressToBook,
    deleteSavedAddress,
    setDefaultSavedAddress,
    resendVerification,
    refreshAuthSession,
    signOutAdmin,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AccountTab>('orders');
  const [mobileSubMenuOpen, setMobileSubMenuOpen] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(
    initialFocusedOrderId || customerOrders[0]?.id || null
  );
  const [previewOrderItem, setPreviewOrderItem] = useState<{
    item: OrderItemSummary;
    matchedProduct: Product | null;
    images: string[];
    imageIndex: number;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyAuthAction, setBusyAuthAction] = useState(false);

  // Add New Address Form State
  const [showAddAddressForm, setShowAddAddressForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrName, setAddrName] = useState(
    user?.displayName || savedShippingInfo?.customerName || ''
  );
  const [addrEmail, setAddrEmail] = useState(
    user?.email || savedShippingInfo?.customerEmail || ''
  );
  const [addrPhone, setAddrPhone] = useState(savedShippingInfo?.customerPhone || '');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrCountry, setAddrCountry] = useState(
    normalizeCountryName(detectedLocation.regionLabel) || 'Nigeria'
  );
  const [addrPostal, setAddrPostal] = useState('');
  const [addrMakeDefault, setAddrMakeDefault] = useState(true);
  const [addrError, setAddrError] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);
  const [pendingDeleteAddress, setPendingDeleteAddress] = useState<SavedAddress | null>(null);

  useBodyScrollLock(Boolean(previewOrderItem));

  const countryOptions = getCountryOptionsWithSelection(addrCountry);
  const registeredEmail = user?.email || savedShippingInfo?.customerEmail || '';

  const subMenuItems: Array<{
    id: AccountTab;
    label: string;
    shortLabel: string;
    count?: number;
    icon: typeof Package;
  }> = [
    {
      id: 'orders',
      label: 'Order History & Status',
      shortLabel: 'Order History & Status',
      count: customerOrders.length,
      icon: Package,
    },
    {
      id: 'addresses',
      label: 'Saved Addresses',
      shortLabel: 'Saved Addresses',
      count: savedAddresses.length,
      icon: MapPin,
    },
    {
      id: 'notifications',
      label: 'Notifications & Profile',
      shortLabel: 'Notifications & Profile',
      icon: Bell,
    },
  ];

  const activeSubMenuItem =
    subMenuItems.find((item) => item.id === activeTab) ?? subMenuItems[0];

  const handleSelectAccountSection = (tabId: AccountTab) => {
    setActiveTab(tabId);
    setMobileSubMenuOpen(false);
  };

  const handleCopyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const resolveOrderItemVisual = (item: OrderItemSummary) => {
    const matchedProduct =
      products.find((p) => p.id === item.productId || p.sku === item.sku) ?? null;
    const rawList = [item.image, ...(matchedProduct?.images || [])].filter(
      (src): src is string => typeof src === 'string' && src.trim().length > 0
    );
    const uniqueImages = Array.from(new Set(rawList));
    return { matchedProduct, images: uniqueImages };
  };

  const openOrderItemPreview = (item: OrderItemSummary) => {
    const { matchedProduct, images } = resolveOrderItemVisual(item);
    setPreviewOrderItem({
      item,
      matchedProduct,
      images,
      imageIndex: 0,
    });
  };

  const handleSelectAddressSuggestion = (suggestion: AddressSuggestion) => {
    setAddrStreet(suggestion.streetAddress || suggestion.label);
    if (suggestion.city) setAddrCity(suggestion.city);
    if (suggestion.postalCode) setAddrPostal(suggestion.postalCode);
    if (suggestion.country) setAddrCountry(normalizeCountryName(suggestion.country));
    setAddrError('');
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrStreet.trim() || !addrCity.trim()) {
      setAddrError('Please enter both your street address and city.');
      return;
    }
    setAddrError('');
    setSavingAddr(true);
    await saveAddressToBook({
      label: addrLabel.trim() || `${addrCity.trim()} Address`,
      customerName: addrName.trim() || user?.displayName || 'Belvaraw Member',
      customerEmail: addrEmail.trim() || user?.email || '',
      customerPhone: addrPhone.trim(),
      shippingAddress: addrStreet.trim(),
      city: addrCity.trim(),
      country: addrCountry,
      postalCode: addrPostal.trim(),
      makeDefault: addrMakeDefault,
    });
    setSavingAddr(false);
    setAddrLabel('');
    setAddrStreet('');
    setAddrCity('');
    setAddrPostal('');
    setShowAddAddressForm(false);
  };

  const handleResendVerification = async () => {
    setBusyAuthAction(true);
    const res = await resendVerification();
    setBusyAuthAction(false);
    setStatusMessage(
      res.ok
        ? 'Verification link sent. Open your inbox, verify, then click Refresh Status.'
        : res.error || 'Could not send verification email.'
    );
  };

  const handleRefreshVerification = async () => {
    setBusyAuthAction(true);
    const res = await refreshAuthSession();
    setBusyAuthAction(false);
    setStatusMessage(
      res.verified
        ? 'Your email is verified and your cloud account is synced in real time.'
        : 'Still waiting for email confirmation from your inbox.'
    );
  };

  const renderOrderStatusStepper = (order: StoreOrder) => {
    const progressIndex = getOrderProgressIndex(order.status);
    if (progressIndex === -1) {
      return (
        <div className="p-4 border border-red-200 bg-red-50/70 flex items-start gap-3 text-xs text-red-900">
          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold uppercase tracking-[0.1em]">
              Order {order.status === 'declined' ? 'Declined' : 'Cancelled'}
            </p>
            <p className="text-red-800/90 mt-0.5">
              This order was {order.status}. Any reserved stock has been released. Contact client care if you need assistance.
            </p>
          </div>
        </div>
      );
    }

    const percentComplete = Math.round(
      ((progressIndex + 1) / ORDER_STATUS_PROGRESS_STEPS.length) * 100
    );

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#525252]">
            <span className="font-medium text-[#111111]">
              Live Fulfillment Progress · {ORDER_STATUS_PROGRESS_STEPS[progressIndex]?.label}
            </span>
            <span className="font-mono tabular-nums">{percentComplete}%</span>
          </div>
          <div className="w-full h-1.5 bg-[#EAEAEA] overflow-hidden">
            <div
              className="h-full bg-[#111111] transition-transform duration-500 origin-left"
              style={{ transform: `scaleX(${percentComplete / 100})` }}
            />
          </div>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {ORDER_STATUS_PROGRESS_STEPS.map((step, idx) => {
            const reached = idx <= progressIndex;
            const current = idx === progressIndex;
            return (
              <li
                key={step.key}
                className={`p-3 border text-xs transition-colors ${
                  current
                    ? 'border-[#111111] bg-[#FAFAFA]'
                    : reached
                    ? 'border-[#D4D4D4] bg-white'
                    : 'border-[#EFEFEF] bg-white/60 text-[#A3A3A3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-[10px] tabular-nums">0{idx + 1}</span>
                  {reached ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${current ? 'text-[#111111]' : 'text-emerald-600'}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="w-3 h-3 border border-[#D4D4D4] inline-block" aria-hidden="true" />
                  )}
                </div>
                <p className={`font-semibold ${reached ? 'text-[#111111]' : 'text-[#8A8A8A]'}`}>
                  {step.label}
                </p>
                <p className="text-[11px] text-[#737373] mt-0.5 leading-snug">
                  {step.description}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    );
  };

  return (
    <main className="bg-white w-full min-h-[78vh] overflow-x-clip">
      {/* Account Dashboard Header Band */}
      <div className="border-b border-[#EAEAEA] bg-[#FAFAFA]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[11px] tracking-[0.16em] uppercase text-[#737373]">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('front');
                }}
                className="hover:text-[#111111] transition-colors"
              >
                Home
              </a>
              <span aria-hidden="true">/</span>
              <a
                href="/store"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('home');
                }}
                className="hover:text-[#111111] transition-colors"
              >
                Storefront
              </a>
              <span aria-hidden="true">/</span>
              <span className="text-[#111111] font-medium">My Account</span>
            </nav>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#111111]">
              {user ? `Welcome, ${user.displayName || 'Belvaraw Member'}` : 'Customer Account Dashboard'}
            </h1>
            <p className="text-sm text-[#525252] flex flex-wrap items-center gap-2">
              <span>{user?.email || savedShippingInfo?.customerEmail || 'Guest Session'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {customerOrders.length} Order{customerOrders.length === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {savedAddresses.length} Saved Address{savedAddresses.length === 1 ? '' : 'es'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="h-10 px-4 border border-[#D4D4D4] bg-white text-xs font-medium tracking-[0.12em] uppercase text-[#111111] hover:border-[#111111] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Continue Shopping</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-6">
        {/* Email Verification Notice if signed in & unverified */}
        {user && !user.emailVerified && (
          <div className="p-4 border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <Mail className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                Verify your email address from your inbox to sync your order history and saved addresses across all devices in real time.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAuthAction}
                onClick={handleResendVerification}
                className="h-9 px-3 border border-amber-400 bg-white text-[11px] font-medium uppercase tracking-[0.1em] text-amber-950 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
              >
                Resend Link
              </button>
              <button
                type="button"
                disabled={busyAuthAction}
                onClick={handleRefreshVerification}
                className="h-9 px-3 bg-[#111111] text-white text-[11px] font-medium uppercase tracking-[0.1em] hover:bg-[#2A2A2A] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="p-3.5 border border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#111111]"
          >
            {statusMessage}
          </div>
        )}

        {/* Two-Column Editorial Workspace: Left Account Sub-Menu + Right Profile Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Account Sub-Menu (Collapsible Toggle on Mobile, Sticky Rail on Desktop) */}
          <aside
            aria-label="Account profile sub-menu"
            data-testid="account-submenu"
            className="lg:col-span-3 lg:sticky lg:top-24"
          >
            {/* Mobile Sub-Menu Toggle Bar */}
            <button
              type="button"
              onClick={() => setMobileSubMenuOpen((prev) => !prev)}
              aria-expanded={mobileSubMenuOpen}
              data-testid="account-submenu-toggle"
              className="lg:hidden w-full h-12 px-4 border border-[#111111] bg-white text-[#111111] flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] truncate">
                  Account Menu · {activeSubMenuItem.shortLabel}
                </span>
              </span>
              {mobileSubMenuOpen ? (
                <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            {/* Sub-Menu Panel — Rearranged with Spacious Separation Between Shop & My Account/Orders */}
            <div
              className={`${
                mobileSubMenuOpen ? 'block mt-2' : 'hidden'
              } lg:block border border-[#EAEAEA] bg-[#FAFAFA]`}
            >
              {/* Member Identity Header */}
              <div className="px-5 py-4 border-b border-[#EAEAEA] bg-white">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#737373]">
                  User Dashboard Menu
                </p>
                <p className="text-sm font-semibold text-[#111111] mt-1 truncate">
                  {user?.displayName || (user ? 'Belvaraw Member' : 'Guest Session')}
                </p>
                <p className="text-[11px] font-mono text-[#525252] truncate mt-0.5">
                  {registeredEmail || 'No email registered yet'}
                </p>
              </div>

              {/* Section 1: Shop Buttons */}
              <div
                data-testid="dashboard-menu-shop-section"
                className="p-3.5 space-y-1.5"
              >
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#737373]">
                  Shop
                </p>
                {[
                  { label: 'Storefront Featured', view: 'home' as AppView, category: 'All' },
                  { label: 'All Products', view: 'catalog' as AppView, category: 'All' },
                  { label: 'Men', view: 'catalog' as AppView, category: 'Men' },
                  { label: 'Women', view: 'catalog' as AppView, category: 'Women' },
                  { label: 'Bags & Shoes', view: 'catalog' as AppView, category: 'Bags' },
                ].map((shopLink) => (
                  <button
                    key={shopLink.label}
                    type="button"
                    onClick={() => {
                      setMobileSubMenuOpen(false);
                      onNavigate(shopLink.view, shopLink.category);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-medium tracking-[0.06em] text-[#3F3F46] bg-white/60 hover:bg-white hover:text-[#111111] border border-transparent hover:border-[#E5E5E5] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-[#525252]" aria-hidden="true" />
                      <span className="truncate">{shopLink.label}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#A3A3A3] shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>

              {/* Generous Clear Space & Visual Divider Between Shop and My Account & Orders */}
              <div
                data-testid="dashboard-menu-account-section"
                className="mt-7 pt-7 px-3.5 pb-3.5 border-t border-[#DEDEDE] space-y-1.5"
              >
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#737373]">
                  My Account &amp; Orders
                </p>

                <div
                  role="tablist"
                  aria-label="Profile pages"
                  aria-orientation="vertical"
                  className="space-y-1.5"
                >
                  {subMenuItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`account-submenu-tab-${item.id}`}
                        onClick={() => handleSelectAccountSection(item.id)}
                        className={`w-full px-3.5 py-2.5 text-left text-xs font-medium tracking-[0.06em] transition-colors flex items-center justify-between gap-2 cursor-pointer border ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-transparent text-[#3F3F46] border-transparent hover:bg-white hover:border-[#E5E5E5] hover:text-[#111111]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' ? (
                          <span
                            className={`text-[11px] font-mono tabular-nums shrink-0 ${
                              active ? 'text-white/80' : 'text-[#737373]'
                            }`}
                          >
                            {item.count}
                          </span>
                        ) : (
                          <ChevronRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-white/80' : 'text-[#A3A3A3]'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSubMenuOpen(false);
                    onOpenTrackOrder();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium tracking-[0.06em] text-[#525252] hover:bg-white hover:text-[#111111] border border-transparent hover:border-[#E5E5E5] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Track a Shipment</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#A3A3A3] shrink-0" aria-hidden="true" />
                </button>

                {isAdminCloudSynced && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSubMenuOpen(false);
                      onNavigate('admin');
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-medium tracking-[0.06em] text-[#111111] hover:bg-white border border-transparent hover:border-[#E5E5E5] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Admin Dashboard</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#A3A3A3] shrink-0" aria-hidden="true" />
                  </button>
                )}

                <div className="pt-3 mt-2 border-t border-[#EAEAEA]">
                  {user ? (
                    <button
                      type="button"
                      data-testid="account-submenu-logout"
                      onClick={async () => {
                        setMobileSubMenuOpen(false);
                        await signOutAdmin();
                        onNavigate('home');
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium tracking-[0.08em] uppercase text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Log Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="account-submenu-signin"
                      onClick={() => {
                        setMobileSubMenuOpen(false);
                        onOpenAuth('signin');
                      }}
                      className="w-full h-10 px-3.5 bg-[#111111] text-white text-xs font-medium tracking-[0.12em] uppercase hover:bg-[#2A2A2A] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Sign In / Register</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* Active Profile Section Content */}
          <div className="lg:col-span-9 min-w-0">

        {/* TAB 1: ORDER HISTORY & LIVE STATUS */}
        {activeTab === 'orders' && (
          <section aria-label="Order history and live order status" className="space-y-6 animate-rfh-fade-in">
            {!authReady ? (
              <div className="space-y-4">
                {[1, 2].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="h-36 bg-[#F5F5F5] border border-[#EAEAEA] animate-rfh-shimmer"
                  />
                ))}
              </div>
            ) : customerOrders.length === 0 ? (
              <div className="border border-[#EAEAEA] bg-[#FAFAFA] p-12 text-center space-y-4">
                <Package className="w-8 h-8 text-[#737373] mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-semibold text-[#111111]">
                    No Orders Yet
                  </h2>
                  <p className="text-sm text-[#525252] max-w-md mx-auto">
                    Once you complete a purchase, your order number, live fulfillment status, and worldwide tracking number appear right here in real time.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog', 'All')}
                    className="h-10 px-5 bg-[#111111] text-white text-xs font-medium tracking-[0.14em] uppercase hover:bg-[#2A2A2A] cursor-pointer"
                  >
                    Browse Products
                  </button>
                  <button
                    type="button"
                    onClick={onOpenBag}
                    className="h-10 px-5 border border-[#111111] bg-white text-[#111111] text-xs font-medium tracking-[0.14em] uppercase hover:bg-[#F5F5F5] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Shopping Bag</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {customerOrders.map((order) => {
                  const isExpanded = expandedOrderId === order.id;
                  const statusMeta = STATUS_BADGE_MAP[order.status] ?? STATUS_BADGE_MAP.processing;
                  return (
                    <article
                      key={order.id}
                      data-testid={`account-order-card-${order.orderNumber}`}
                      className="border border-[#E5E5E5] bg-white transition-colors"
                    >
                      {/* Top Order Summary Bar */}
                      <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#EFEFEF]">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-base font-bold text-[#111111] tabular-nums">
                              {order.orderNumber}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] border ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="text-xs text-[#737373]">
                              Placed {new Date(order.createdAt).toLocaleDateString()}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252]">
                            {order.trackingNumber && (
                              <span className="inline-flex items-center gap-1.5 font-mono text-[#111111]">
                                <Truck className="w-3.5 h-3.5 text-[#737373]" aria-hidden="true" />
                                <span>Tracking: {order.trackingNumber}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(order.trackingNumber!, order.id)}
                                  aria-label={`Copy tracking number ${order.trackingNumber}`}
                                  className="text-[#525252] hover:text-[#111111] cursor-pointer ml-0.5"
                                >
                                  {copiedId === order.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </span>
                            )}
                            <span>
                              {order.items.reduce((sum, i) => sum + i.quantity, 0)} piece(s) ·{' '}
                              {getPaymentMethodLabel(order.paymentMethod)}
                            </span>
                          </div>

                          {/* Clickable Product Image Strip on Order List Card */}
                          {order.items.length > 0 && (
                            <div className="pt-2 flex items-center gap-2 flex-wrap">
                              {order.items.map((item, idx) => {
                                const { matchedProduct, images } = resolveOrderItemVisual(item);
                                const primaryImg = images[0];
                                return (
                                  <button
                                    key={`${order.id}-summary-img-${idx}`}
                                    type="button"
                                    onClick={() => openOrderItemPreview(item)}
                                    data-testid={`order-summary-thumb-${order.orderNumber}-${idx}`}
                                    aria-label={`View product image for ${item.name}`}
                                    className="group relative w-11 h-11 bg-transparent overflow-hidden shrink-0 transition-opacity cursor-pointer"
                                  >
                                    {primaryImg ? (
                                      <img
                                        src={primaryImg}
                                        alt={item.name}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : matchedProduct ? (
                                      <GarmentVisual
                                        product={matchedProduct}
                                        colorHex={matchedProduct.colors[0]?.hex}
                                        accentHex={matchedProduct.colors[0]?.accentHex}
                                        compact
                                      />
                                    ) : (
                                      <span className="w-full h-full flex items-center justify-center text-[10px] font-mono text-[#737373]">
                                        {item.size}
                                      </span>
                                    )}
                                    <span className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                                      <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                                    </span>
                                  </button>
                                );
                              })}
                              <span className="text-[11px] text-[#737373]">
                                Click image to view
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          <div className="text-left lg:text-right">
                            <p className="text-[10px] uppercase tracking-[0.14em] text-[#737373]">
                              Order Total
                            </p>
                            <p className="font-mono text-base font-semibold text-[#111111] tabular-nums">
                              {formatStorePrice(order.total)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenTrackOrder(order.trackingNumber || order.orderNumber)}
                            className="h-9 px-3.5 border border-[#111111] text-[11px] font-medium uppercase tracking-[0.12em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                          >
                            Track Live
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                            aria-expanded={isExpanded}
                            className="h-9 px-3 border border-[#E5E5E5] text-[11px] font-medium uppercase tracking-[0.12em] text-[#525252] hover:border-[#111111] hover:text-[#111111] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>{isExpanded ? 'Hide Details' : 'Order Status'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Live Status & Line Items */}
                      {isExpanded && (
                        <div className="p-5 sm:p-6 space-y-6 bg-[#FCFCFC] animate-rfh-fade-in">
                          {renderOrderStatusStepper(order)}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#EFEFEF]">
                            <div className="space-y-2.5">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#737373]">
                                Ordered Pieces
                              </p>
                              <div className="divide-y divide-[#EFEFEF] border border-[#EAEAEA] bg-white">
                                {order.items.map((item, idx) => {
                                  const { matchedProduct, images } = resolveOrderItemVisual(item);
                                  const primaryImg = images[0];
                                  return (
                                    <div
                                      key={`${order.id}-item-${idx}`}
                                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => openOrderItemPreview(item)}
                                          data-testid={`order-item-image-btn-${order.orderNumber}-${idx}`}
                                          aria-label={`Inspect image of ${item.name}`}
                                          className="group relative w-14 h-14 bg-transparent overflow-hidden shrink-0 transition-opacity cursor-pointer"
                                        >
                                          {primaryImg ? (
                                            <img
                                              src={primaryImg}
                                              alt={item.name}
                                              className="w-full h-full object-cover"
                                            />
                                          ) : matchedProduct ? (
                                            <GarmentVisual
                                              product={matchedProduct}
                                              colorHex={matchedProduct.colors[0]?.hex}
                                              accentHex={matchedProduct.colors[0]?.accentHex}
                                              compact
                                            />
                                          ) : (
                                            <span className="w-full h-full flex items-center justify-center text-[10px] font-mono text-[#737373]">
                                              {item.sku.slice(0, 6)}
                                            </span>
                                          )}
                                          <span className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                                            <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                                          </span>
                                        </button>

                                        <div className="min-w-0">
                                          <p className="font-semibold text-[#111111] truncate">{item.name}</p>
                                          <p className="text-[#737373]">
                                            {item.color} · Size {item.size} · Qty {item.quantity}
                                          </p>
                                          <button
                                            type="button"
                                            onClick={() => openOrderItemPreview(item)}
                                            className="mt-1 text-[11px] font-medium text-[#111111] underline underline-offset-2 hover:text-[#525252] cursor-pointer"
                                          >
                                            View Product Image
                                          </button>
                                        </div>
                                      </div>

                                      <span className="font-mono font-medium text-[#111111] tabular-nums shrink-0">
                                        {formatStorePrice(item.unitPrice * item.quantity)}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#737373]">
                                Delivery Destination
                              </p>
                              <div className="p-4 border border-[#EAEAEA] bg-white text-xs text-[#3F3F46] space-y-1.5">
                                <p className="font-semibold text-[#111111]">{order.customerName}</p>
                                <p>{order.shippingAddress}</p>
                                <p>
                                  {order.city}
                                  {order.country ? `, ${order.country}` : ''} · {order.postalCode}
                                </p>
                                <p className="text-[#737373] pt-1">
                                  {order.customerPhone} · {order.customerEmail}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: SAVED ADDRESS BOOK */}
        {activeTab === 'addresses' && (
          <section aria-label="Saved shipping addresses" className="space-y-6 animate-rfh-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#111111]">
                  Saved Delivery Addresses
                </h2>
                <p className="text-sm text-[#525252] mt-0.5">
                  Save multiple worldwide addresses to your account and pick any one instantly at checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddAddressForm((prev) => !prev)}
                className="h-10 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.14em] uppercase hover:bg-[#2A2A2A] inline-flex items-center gap-2 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showAddAddressForm ? 'Close Form' : 'Add New Address'}</span>
              </button>
            </div>

            {showAddAddressForm && (
              <form
                onSubmit={handleSaveNewAddress}
                className="p-6 border border-[#111111] bg-[#FAFAFA] space-y-4 animate-rfh-fade-up"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
                  Add New Worldwide Shipping Address
                </p>

                {addrError && (
                  <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                    {addrError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="acct-addr-label"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      Address Label (e.g. Home, Office)
                    </label>
                    <input
                      id="acct-addr-label"
                      type="text"
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Home / Office / Studio"
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="acct-addr-name"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      Recipient Full Name
                    </label>
                    <input
                      id="acct-addr-name"
                      type="text"
                      value={addrName}
                      onChange={(e) => setAddrName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="acct-addr-email"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      Email for Delivery Alerts
                    </label>
                    <input
                      id="acct-addr-email"
                      type="email"
                      value={addrEmail}
                      onChange={(e) => setAddrEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="acct-addr-phone"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      Phone Number
                    </label>
                    <input
                      id="acct-addr-phone"
                      type="tel"
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      placeholder="+44 7700 900123"
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="acct-addr-street"
                    className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                  >
                    Street Address (Worldwide Autocomplete)
                  </label>
                  <WorldwideAddressInput
                    id="acct-addr-street"
                    value={addrStreet}
                    onChange={setAddrStreet}
                    onSelectSuggestion={handleSelectAddressSuggestion}
                    placeholder="Type any street address worldwide..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="acct-addr-country"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      Country
                    </label>
                    <select
                      id="acct-addr-country"
                      value={addrCountry}
                      onChange={(e) => setAddrCountry(e.target.value)}
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    >
                      {countryOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="acct-addr-city"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      City
                    </label>
                    <input
                      id="acct-addr-city"
                      type="text"
                      value={addrCity}
                      onChange={(e) => setAddrCity(e.target.value)}
                      placeholder="London / Lagos / Tokyo"
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="acct-addr-postal"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#525252] mb-1.5"
                    >
                      Postal Code
                    </label>
                    <input
                      id="acct-addr-postal"
                      type="text"
                      value={addrPostal}
                      onChange={(e) => setAddrPostal(e.target.value)}
                      placeholder="SW1A 2AA"
                      className="w-full h-11 px-3 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[#3F3F46] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addrMakeDefault}
                    onChange={(e) => setAddrMakeDefault(e.target.checked)}
                    className="w-4 h-4 accent-[#111111]"
                  />
                  <span>Set as my default delivery address for future purchases</span>
                </label>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={savingAddr}
                    className="h-10 px-5 bg-[#111111] text-white text-xs font-medium uppercase tracking-[0.14em] hover:bg-[#2A2A2A] disabled:opacity-50 cursor-pointer"
                  >
                    {savingAddr ? 'Saving...' : 'Save Address'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddAddressForm(false)}
                    className="h-10 px-4 border border-[#D4D4D4] bg-white text-xs font-medium uppercase tracking-[0.12em] text-[#525252] hover:border-[#111111] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {savedAddresses.length === 0 ? (
              <div className="border border-[#EAEAEA] bg-[#FAFAFA] p-10 text-center space-y-3">
                <MapPin className="w-7 h-7 text-[#737373] mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-[#111111]">No saved addresses yet</p>
                <p className="text-xs text-[#525252] max-w-md mx-auto">
                  Add your home, studio, or office address here—or check "Save this address for future use" during checkout.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savedAddresses.map((addr) => (
                  <div
                    key={addr.id}
                    data-testid={`saved-address-card-${addr.id}`}
                    className={`p-5 border bg-white flex flex-col justify-between gap-4 ${
                      addr.isDefault ? 'border-[#111111]' : 'border-[#E5E5E5]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
                          {addr.label}
                        </p>
                        {addr.isDefault && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            Default
                          </span>
                        )}
                      </div>
                      {addr.customerName && (
                        <p className="text-sm font-medium text-[#111111]">{addr.customerName}</p>
                      )}
                      <p className="text-xs text-[#3F3F46]">{addr.shippingAddress}</p>
                      <p className="text-xs text-[#525252]">
                        {[addr.city, addr.country, addr.postalCode].filter(Boolean).join(', ')}
                      </p>
                      {(addr.customerPhone || addr.customerEmail) && (
                        <p className="text-[11px] text-[#737373] pt-1">
                          {[addr.customerPhone, addr.customerEmail].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F0F0F0]">
                      {!addr.isDefault ? (
                        <button
                          type="button"
                          onClick={() => setDefaultSavedAddress(addr.id)}
                          className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#111111] hover:underline cursor-pointer"
                        >
                          Set as Default
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#737373]">Auto-selected at checkout</span>
                      )}

                      <button
                        type="button"
                        onClick={() => setPendingDeleteAddress(addr)}
                        aria-label={`Delete saved address ${addr.label}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: ACCOUNT NOTIFICATIONS & PROFILE */}
        {activeTab === 'notifications' && (
          <section
            aria-label="Account notifications and email delivery profile"
            className="space-y-6 animate-rfh-fade-in"
          >
            {/* Registered Email Delivery Destination */}
            <div className="p-6 border border-[#E5E5E5] bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFEFEF]">
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#737373]">
                    Direct Email Delivery
                  </p>
                  <h2 className="font-display text-lg font-semibold text-[#111111]">
                    Registered Email Address
                  </h2>
                </div>
                {user && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border self-start sm:self-auto ${
                      user.emailVerified
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{user.emailVerified ? 'Verified Inbox' : 'Verification Pending'}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border border-[#EAEAEA] bg-[#FAFAFA]">
                <div className="flex items-start gap-3 min-w-0">
                  <Mail className="w-4 h-4 text-[#111111] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-mono font-medium text-[#111111] break-all">
                      {registeredEmail || 'No registered email linked yet'}
                    </p>
                    <p className="text-xs text-[#525252] mt-1 leading-relaxed">
                      All studio emails, admin broadcasts, order confirmations, tracking updates, and cart discount notices are sent directly to your registered email inbox.
                    </p>
                  </div>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="h-9 px-4 bg-[#111111] text-white text-[11px] font-medium uppercase tracking-[0.12em] hover:bg-[#2A2A2A] shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    Register Email
                  </button>
                )}
              </div>
            </div>

            {/* Automatic Inbox Alerts & Store Currency */}
            <div className="p-6 border border-[#E5E5E5] bg-[#FAFAFA] space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-[#111111]">
                  Automatic Inbox Notifications &amp; Currency
                </h2>
                <p className="text-xs text-[#525252] leading-relaxed">
                  Belvaraw Raw Fashion Hub dispatches the following notices straight to your registered email address:
                </p>
              </div>

              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#3F3F46]">
                <li className="p-3.5 border border-[#EAEAEA] bg-white flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#111111] block mb-0.5">Purchase Receipts &amp; Tracking</strong>
                    Instant order number, live tracking code, and itemized receipt emailed at checkout.
                  </span>
                </li>
                <li className="p-3.5 border border-[#EAEAEA] bg-white flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#111111] block mb-0.5">Bag Activity Alerts</strong>
                    Email summary whenever you add pieces to your shopping bag.
                  </span>
                </li>
                <li className="p-3.5 border border-[#EAEAEA] bg-white flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#111111] block mb-0.5">Cart Price-Drop Alerts</strong>
                    Immediate email alert whenever a product in your bag receives a discount.
                  </span>
                </li>
                <li className="p-3.5 border border-[#EAEAEA] bg-white flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#111111] block mb-0.5">New Arrivals &amp; Support Replies</strong>
                    New product updates and customer support replies delivered straight to your email inbox.
                  </span>
                </li>
              </ul>

              <div className="pt-4 border-t border-[#EAEAEA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label
                    htmlFor="acct-currency-pref"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#111111]"
                  >
                    Email &amp; Store Currency
                  </label>
                  <p className="text-xs text-[#525252] mt-0.5">
                    Prices in storefront pages and outgoing emails use your chosen currency.
                  </p>
                </div>
                <select
                  id="acct-currency-pref"
                  value={currencyPreference}
                  onChange={(e) =>
                    setCurrencyPreference(e.target.value as VisitorCurrencyPreference)
                  }
                  className="h-10 px-3 border border-[#D4D4D4] bg-white text-xs text-[#111111] self-start sm:self-auto"
                >
                  <option value="auto">
                    Auto ({CURRENCY_META[detectedLocation.currency].code})
                  </option>
                  <option value="NGN">NGN (₦)</option>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
            </div>
          </section>
        )}
          </div>
        </div>
      </div>

      {/* True Full-Screen Order Product Image Viewer (Zero Frame) */}
      {previewOrderItem && (
        <div
          className="fixed inset-0 z-[70] w-screen h-[100dvh] bg-white text-[#111111] overflow-hidden select-none"
          role="dialog"
          aria-modal="true"
          data-testid="account-order-image-modal"
          aria-label={`Product image for ${previewOrderItem.item.name}`}
        >
          <button
            type="button"
            onClick={() => setPreviewOrderItem(null)}
            aria-label="Close product image preview"
            className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 w-10 h-10 bg-white/80 hover:bg-white text-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer backdrop-blur-sm"
          >
            <X className="w-5 h-5 stroke-[1.25]" />
          </button>

          <div className="w-screen h-[100dvh] flex items-center justify-center">
            {previewOrderItem.images[previewOrderItem.imageIndex] ? (
              <img
                src={previewOrderItem.images[previewOrderItem.imageIndex]}
                alt={`${previewOrderItem.item.name} product view ${previewOrderItem.imageIndex + 1}`}
                className="w-full h-full object-cover object-center"
              />
            ) : previewOrderItem.matchedProduct ? (
              <GarmentVisual
                product={previewOrderItem.matchedProduct}
                colorHex={previewOrderItem.matchedProduct.colors[0]?.hex}
                accentHex={previewOrderItem.matchedProduct.colors[0]?.accentHex}
                fit={previewOrderItem.matchedProduct.artworkType === 'photo' ? 'cover' : 'contain'}
                className="w-full h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#737373]">
                No product photo available
              </div>
            )}
          </div>

          {previewOrderItem.images.length > 1 && (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-2 py-1.5 bg-white/85 backdrop-blur-sm">
              {previewOrderItem.images.map((src, idx) => (
                <button
                  key={src + idx}
                  type="button"
                  onClick={() =>
                    setPreviewOrderItem((curr) => (curr ? { ...curr, imageIndex: idx } : null))
                  }
                  aria-label={`View photo ${idx + 1}`}
                  className={`w-12 h-12 overflow-hidden shrink-0 cursor-pointer transition-opacity ${
                    previewOrderItem.imageIndex === idx
                      ? 'border border-[#111111] opacity-100'
                      : 'border border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={src} alt={`Angle ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mandatory Two-Step Delete Confirmation Modal for Saved Addresses */}
      <TwoStepDeleteModal
        open={Boolean(pendingDeleteAddress)}
        itemLabel={pendingDeleteAddress?.label || 'saved address'}
        stepOneHeadline={`Are you sure you want to delete "${pendingDeleteAddress?.label || 'this address'}"?`}
        stepOneDescription="This address will be permanently removed from your account address book and checkout list. You will enter a final typed verification word on the next step."
        confirmButtonLabel="Permanently Delete Address"
        busyButtonLabel="Deleting Address..."
        onCancel={() => setPendingDeleteAddress(null)}
        onConfirmDelete={async () => {
          if (!pendingDeleteAddress) return;
          await deleteSavedAddress(pendingDeleteAddress.id);
          setPendingDeleteAddress(null);
        }}
      />
    </main>
  );
}
