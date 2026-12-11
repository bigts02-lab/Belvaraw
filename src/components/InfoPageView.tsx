import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  Mail,
  MapPin,
  Package,
  PackageSearch,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { OrderStatus } from '../types';
import {
  CURRENCY_META,
  FREE_SHIPPING_THRESHOLD,
  lookupOrderByTracking,
} from '../utils/inventoryLogic';
import { INFO_PAGES, type InfoPageSlug } from '../utils/infoPages';
import { isStoreReviewsEnabled } from '../utils/sitemap';
import { getVisibleSocialLinks } from '../utils/socialLinks';
import type { AppView } from './Navbar';
import { PageConnectStrip } from './PageConnectStrip';
import { SocialLinksBar } from './SocialLinksBar';

interface InfoPageViewProps {
  page: InfoPageSlug;
  initialTrackingQuery?: string;
  onSelectPage: (page: InfoPageSlug) => void;
  onNavigate: (view: AppView, category?: string) => void;
}

const STATUS_STEPS: Array<{ key: OrderStatus; label: string; caption: string }> = [
  { key: 'processing', label: 'Order Received', caption: 'Awaiting review at Belvaraw Raw Fashion Hub studio' },
  { key: 'approved', label: 'Order Approved', caption: 'Verified & approved by Belvaraw Raw Fashion Hub admin' },
  { key: 'packed', label: 'Quality Checked & Packed', caption: 'Numbered RFH garment seal applied' },
  { key: 'shipped', label: 'In Transit (Worldwide)', caption: 'Handed to DHL Express / Local Courier' },
  { key: 'delivered', label: 'Delivered', caption: 'Signed and received at destination' },
];

const SIZE_CHART = [
  { size: 'S', chest: '40 – 42"', length: '27.5"', shoulder: '19.5"', fit: 'Relaxed' },
  { size: 'M', chest: '42 – 44"', length: '28.5"', shoulder: '20.5"', fit: 'Relaxed' },
  { size: 'L', chest: '44 – 46"', length: '29.5"', shoulder: '21.5"', fit: 'Oversized' },
  { size: 'XL', chest: '46 – 48"', length: '30.5"', shoulder: '22.5"', fit: 'Oversized' },
  { size: '2XL', chest: '48 – 50"', length: '31.5"', shoulder: '23.5"', fit: 'Boxy' },
  { size: '3XL', chest: '50 – 52"', length: '32.5"', shoulder: '24.5"', fit: 'Boxy' },
];

const PAGE_GROUPS: Array<'Client Care' | 'Brand & Studio' | 'Legal'> = [
  'Client Care',
  'Brand & Studio',
  'Legal',
];

export function InfoPageView({
  page,
  initialTrackingQuery = '',
  onSelectPage,
  onNavigate,
}: InfoPageViewProps) {
  const { storeSettings, displayCurrency, orders, formatStorePrice, submitContactInquiry } =
    useStore();
  const { contact } = storeSettings;
  const storeReviewsEnabled = isStoreReviewsEnabled(storeSettings.storeReviewsEnabled);

  // Order tracking page state
  const [trackingQuery, setTrackingQuery] = useState(initialTrackingQuery);
  const [searchedOnce, setSearchedOnce] = useState(Boolean(initialTrackingQuery.trim()));

  // Contact inquiry form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Order & Worldwide Shipping');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactError, setContactError] = useState('');

  useEffect(() => {
    if (page === 'track-order' && initialTrackingQuery.trim()) {
      setTrackingQuery(initialTrackingQuery.trim());
      setSearchedOnce(true);
    } else {
      setSearchedOnce(false);
    }
    setContactSubmitted(false);
    setContactError('');
  }, [page, initialTrackingQuery]);

  const currentMeta = INFO_PAGES.find((item) => item.slug === page) ?? INFO_PAGES[0];
  const matchedOrder = searchedOnce ? lookupOrderByTracking(orders, trackingQuery) : null;

  const getStepIndex = (status: OrderStatus): number => {
    if (status === 'cancelled' || status === 'declined') return -1;
    return STATUS_STEPS.findIndex((s) => s.key === status);
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingQuery.trim()) return;
    setSearchedOnce(true);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      setContactError('Please complete your name, email, and message before sending.');
      return;
    }
    setContactError('');
    setContactSubmitting(true);
    const result = await submitContactInquiry({
      name: contactName.trim(),
      email: contactEmail.trim(),
      topic: contactTopic,
      message: contactMessage.trim(),
    });
    setContactSubmitting(false);
    if (!result.ok) {
      setContactError(result.error || 'Could not send your message. Please try again.');
      return;
    }
    setContactSubmitted(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  const policyArticles: Partial<
    Record<
      InfoPageSlug,
      {
        eyebrow: string;
        title: string;
        subtitle: string;
        sections: Array<{ heading: string; body: string }>;
      }
    >
  > = {
    shipping: {
      eyebrow: 'CLIENT CARE · LOGISTICS',
      title: 'Worldwide Shipping & Delivery',
      subtitle: `Operating from ${contact.cityCountry} · Delivering to 190+ Countries via DHL & FedEx Express`,
      sections: [
        {
          heading: `Local & Regional Dispatch (${contact.cityCountry})`,
          body: `Orders originating from our flagship studio at ${contact.studioAddress}, ${contact.cityCountry} are dispatched via dedicated courier within 24–48 hours, with live SMS & WhatsApp tracking updates (${contact.whatsapp}).`,
        },
        {
          heading: 'Worldwide International Express (Any Country)',
          body: `Belvaraw Raw Fashion Hub ships worldwide to the United Kingdom, United States, Canada, Europe, UAE, South Africa, Ghana, Australia, and every international destination via DHL Express and FedEx Priority. International transit takes 3–7 business days from our ${contact.cityCountry} studio.`,
        },
        {
          heading: 'Complimentary Shipping & Customs',
          body: `Orders above ${formatStorePrice(FREE_SHIPPING_THRESHOLD)} qualify for complimentary express shipping. International customers receive full commercial invoice documentation; destination import duties or local taxes, where applicable, are collected by the carrier upon entry.`,
        },
      ],
    },
    returns: {
      eyebrow: 'CLIENT CARE · EXCHANGES',
      title: 'Returns & Exchange Policy',
      subtitle: '14-Day Studio Return & Size Exchange Guarantee',
      sections: [
        {
          heading: 'Eligibility Window',
          body: 'Unworn, unwashed Belvaraw Raw Fashion Hub garments, bags, and footwear with original tags, security seal, and studio packaging intact may be returned or exchanged within 14 days of delivery.',
        },
        {
          heading: 'Local & International Returns',
          body: `Contact ${contact.email}, call ${contact.phone}, or WhatsApp ${contact.whatsapp} with your Order ID (e.g. RFH-2048). Local clients may schedule a studio drop-off at ${contact.studioAddress}, ${contact.cityCountry}; nationwide and international returns receive prepaid courier instructions.`,
        },
        {
          heading: 'Refund Processing',
          body: `Once inspected by our ${contact.cityCountry} team, approved refunds are credited back to your original payment method in the billed currency (NGN, USD, or GBP) within 3–5 business days.`,
        },
      ],
    },
    authenticity: {
      eyebrow: 'CLIENT CARE · QUALITY & CARE',
      title: 'Quality & Garment Care',
      subtitle: 'Simple Care Instructions to Keep Your Belvaraw Raw Fashion Hub Items Looking Great',
      sections: [
        {
          heading: 'Quality Checks & Verified Stock',
          body: 'Every Belvaraw Raw Fashion Hub item—clothing, leather bags, and footwear—is inspected before shipping and tracked by SKU so you always receive genuine store merchandise.',
        },
        {
          heading: 'Leather & Knitwear Care',
          body: 'Wipe leather jackets and bags with a soft dry cloth, use a mild leather conditioner when needed, and store them away from direct heat. Hand wash or dry clean knitwear to keep its shape.',
        },
        {
          heading: 'Heavyweight Cotton & Jersey Care',
          body: 'Wash cotton hoodies, tops, and tracksuits cold inside-out on a gentle cycle and lay flat to dry to keep the fabric soft and the color fresh.',
        },
      ],
    },
    privacy: {
      eyebrow: 'LEGAL · DATA PROTECTION',
      title: 'Privacy Policy',
      subtitle: 'How Belvaraw Raw Fashion Hub Collects, Uses & Safeguards Your Personal Data',
      sections: [
        {
          heading: 'Information We Collect',
          body: `We collect only the contact details, shipping address, and order information required to fulfill your delivery from our studio in ${contact.cityCountry} to your destination country and send order confirmation & tracking notifications.`,
        },
        {
          heading: 'Data Security & Zero Selling',
          body: 'Customer order records are strictly access-controlled and never sold or rented to third parties. All payment details are processed over encrypted payment gateway channels.',
        },
        {
          heading: 'Your Privacy Rights & Requests',
          body: `You may request access, correction, or deletion of your customer order information at any time by contacting ${contact.email} or calling ${contact.phone}.`,
        },
      ],
    },
    terms: {
      eyebrow: 'LEGAL · STOREFRONT CONDITIONS',
      title: 'Terms of Service',
      subtitle: 'Conditions Governing Orders & Use of the Belvaraw Raw Fashion Hub Online Store',
      sections: [
        {
          heading: 'Pricing & Multi-Currency Settlement',
          body: `All items are listed in your detected local currency (${CURRENCY_META[displayCurrency].label}) using live Belvaraw Raw Fashion Hub rates. Stock availability updates in real time at checkout.`,
        },
        {
          heading: 'Order Acceptance & Fulfillment',
          body: 'Orders are confirmed once payment or approved delivery verification completes. If an item sells out unexpectedly, our customer care team will contact you right away with a full refund or restock update.',
        },
        {
          heading: 'Intellectual Property',
          body: `All clothing, bag, and footwear designs, product photography, and Belvaraw Raw Fashion Hub brand assets belong exclusively to Belvaraw Raw Fashion Hub (${contact.studioAddress}, ${contact.cityCountry}).`,
        },
      ],
    },
  };

  const activeArticle = policyArticles[page];

  return (
    <main className="bg-white w-full min-h-[75vh] overflow-x-clip">
      {/* Clean Page Header & Breadcrumb */}
      <div className="border-b border-[#EFEFEF] bg-[#FAFAFA]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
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
                Store
              </a>
              <span aria-hidden="true">/</span>
              <span className="text-[#111111] font-medium">{currentMeta.label}</span>
            </nav>
            <p className="text-xs text-[#666666]">
              Belvaraw Raw Fashion Hub · Client Services &amp; Brand Directory
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:underline underline-offset-4 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Storefront</span>
          </button>
        </div>
      </div>

      {/* Spacious Editorial Two-Column Page Shell */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
        {/* Left Directory Rail */}
        <aside aria-label="Information pages" className="lg:col-span-3 space-y-8">
          {PAGE_GROUPS.map((group) => (
            <div key={group} className="space-y-2.5">
              <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373]">
                {group}
              </p>
              <nav aria-label={group} className="flex flex-col space-y-1">
                {INFO_PAGES.filter((p) => p.group === group).map((item) => {
                  const isActive = item.slug === page;
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => onSelectPage(item.slug)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`text-left py-2 px-3 text-xs tracking-[0.06em] transition-colors cursor-pointer border-l-2 ${
                        isActive
                          ? 'border-[#111111] bg-[#FAFAFA] text-[#111111] font-semibold'
                          : 'border-transparent text-[#525252] hover:text-[#111111] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}

          <div className="space-y-2.5 pt-4 border-t border-[#EFEFEF]">
            <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373]">
              Store Directory
            </p>
            <nav aria-label="Store directory links" className="flex flex-col space-y-1">
              <a
                href="/catalog"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('catalog', 'All');
                }}
                className="text-left py-2 px-3 text-xs tracking-[0.06em] border-l-2 border-transparent text-[#525252] hover:text-[#111111] hover:bg-[#FAFAFA] transition-colors"
              >
                All Products
              </a>
              {storeReviewsEnabled && (
                <a
                  href="/reviews"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('reviews');
                  }}
                  className="text-left py-2 px-3 text-xs tracking-[0.06em] border-l-2 border-transparent text-[#525252] hover:text-[#111111] hover:bg-[#FAFAFA] transition-colors"
                >
                  Store Reviews
                </a>
              )}
              <a
                href="/account"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('account');
                }}
                className="text-left py-2 px-3 text-xs tracking-[0.06em] border-l-2 border-transparent text-[#525252] hover:text-[#111111] hover:bg-[#FAFAFA] transition-colors"
              >
                My Account
              </a>
              <a
                href="/sitemap"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('sitemap');
                }}
                className="text-left py-2 px-3 text-xs tracking-[0.06em] border-l-2 border-transparent text-[#111111] font-medium hover:bg-[#FAFAFA] transition-colors"
              >
                Complete Site Map
              </a>
            </nav>
          </div>
        </aside>

        {/* Right Full Page Content */}
        <article className="lg:col-span-9 max-w-3xl animate-rfh-fade-up">
          {/* 1. ORDER & SHIPMENT TRACKING PAGE */}
          {page === 'track-order' && (
            <div className="space-y-10">
              <header className="space-y-3 pb-8 border-b border-[#EFEFEF]">
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                  CLIENT CARE · LIVE DISPATCH
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]">
                  Order &amp; Shipment Tracking
                </h1>
                <p className="text-sm text-[#525252] leading-relaxed">
                  Enter your Belvaraw Raw Fashion Hub Order Number (for example{' '}
                  <span className="font-mono text-[#111111]">RFH-2048</span>), tracking code, or checkout email to inspect real-time fulfillment status.
                </p>
              </header>

              <form onSubmit={handleTrackSubmit} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={trackingQuery}
                  onChange={(e) => {
                    setTrackingQuery(e.target.value);
                    if (searchedOnce) setSearchedOnce(false);
                  }}
                  placeholder="Enter Order ID (e.g. RFH-2048) or checkout email"
                  aria-label="Order number or tracking code"
                  className="flex-1 h-12 px-4 border border-[#D4D4D4] text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
                />
                <button
                  type="submit"
                  className="h-12 px-7 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <PackageSearch className="w-4 h-4" aria-hidden="true" />
                  <span>Track Shipment</span>
                </button>
              </form>

              {searchedOnce && !matchedOrder && (
                <div className="p-5 bg-[#FAFAFA] border border-[#EAEAEA] text-xs text-[#525252] leading-relaxed">
                  No shipment found matching{' '}
                  <span className="font-mono text-[#111111]">{trackingQuery}</span>. Double-check your Order ID or reach our client care desk at{' '}
                  <a href={`mailto:${contact.email}`} className="underline text-[#111111]">
                    {contact.email}
                  </a>
                  .
                </div>
              )}

              {matchedOrder && (
                <div className="border border-[#E5E5E5] p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFEFEF]">
                    <div>
                      <p className="text-[11px] font-mono uppercase text-[#737373]">
                        Order #{matchedOrder.orderNumber}
                        {matchedOrder.trackingNumber ? ` · ${matchedOrder.trackingNumber}` : ''}
                      </p>
                      <h2 className="text-lg font-semibold text-[#111111] mt-1">
                        {matchedOrder.customerName}
                      </h2>
                      <p className="text-xs text-[#525252] mt-0.5">
                        Destination: {matchedOrder.city}
                        {matchedOrder.country ? `, ${matchedOrder.country}` : ''}
                      </p>
                    </div>
                    <span className="px-3.5 py-1.5 bg-[#111111] text-white text-[10px] font-medium tracking-[0.16em] uppercase">
                      {matchedOrder.status}
                    </span>
                  </div>

                  {matchedOrder.status === 'cancelled' || matchedOrder.status === 'declined' ? (
                    <p className="text-sm text-[#DC2626]">
                      This order has been {matchedOrder.status}. Contact {contact.email} if you need assistance.
                    </p>
                  ) : (
                    <ol className="space-y-4">
                      {STATUS_STEPS.map((step, idx) => {
                        const currentIdx = getStepIndex(matchedOrder.status);
                        const completed = idx <= currentIdx;
                        return (
                          <li key={step.key} className="flex items-start gap-3.5">
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                completed ? 'text-[#111111]' : 'text-[#D4D4D4]'
                              }`}
                            />
                            <div>
                              <p
                                className={`text-sm font-medium ${
                                  completed ? 'text-[#111111]' : 'text-[#8A8A8A]'
                                }`}
                              >
                                {step.label}
                              </p>
                              <p className="text-xs text-[#737373] mt-0.5">{step.caption}</p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  <div className="pt-4 border-t border-[#EFEFEF] flex items-center justify-between text-xs">
                    <span className="text-[#525252]">
                      {matchedOrder.items.length} item{matchedOrder.items.length === 1 ? '' : 's'}
                    </span>
                    <span className="font-mono font-semibold text-[#111111] tabular-nums">
                      Total: {formatStorePrice(matchedOrder.total)}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#EFEFEF]">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#111111]">
                    Complimentary Express Threshold
                  </p>
                  <p className="text-xs text-[#525252] leading-relaxed">
                    Orders over {formatStorePrice(FREE_SHIPPING_THRESHOLD)} include complimentary tracked express courier shipping.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#111111]">
                    Need Dispatch Support?
                  </p>
                  <p className="text-xs text-[#525252] leading-relaxed">
                    WhatsApp Support: {contact.whatsapp} · {contact.businessHours}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 2. ABOUT BELVARAW RAW FASHION HUB PAGE */}
          {page === 'about' && (
            <div className="space-y-12">
              <header className="space-y-4 pb-8 border-b border-[#EFEFEF]">
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                  THE HOUSE · {contact.cityCountry.toUpperCase()}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]">
                  About Belvaraw Raw Fashion Hub
                </h1>
                <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
                  Belvaraw Raw Fashion Hub is an independent fashion store based at{' '}
                  <span className="text-[#111111] font-medium">
                    {contact.studioAddress}, {contact.cityCountry}
                  </span>{' '}
                  serving customers worldwide. We focus on well-made everyday clothing, genuine leather bags, and comfortable footwear built to look good and last.
                </p>
              </header>

              {/* Four Brand Standards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                <div className="p-6 border border-[#EFEFEF] space-y-2.5 transition-all duration-300 hover:-translate-y-1 hover:border-[#D4D4D4]">
                  <MapPin className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111]">
                    Quality Fabrics &amp; Fit
                  </h2>
                  <p className="text-xs text-[#525252] leading-relaxed">
                    Everyday clothing, outerwear, and knitwear made with durable fabrics and careful stitching.
                  </p>
                </div>

                <div className="p-6 border border-[#EFEFEF] space-y-2.5 transition-all duration-300 hover:-translate-y-1 hover:border-[#D4D4D4]">
                  <Globe className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111]">
                    Worldwide Express Delivery
                  </h2>
                  <p className="text-xs text-[#525252] leading-relaxed">
                    Direct DHL Express &amp; FedEx Priority delivery to over 190 countries globally.
                  </p>
                </div>

                <div className="p-6 border border-[#EFEFEF] space-y-2.5 transition-all duration-300 hover:-translate-y-1 hover:border-[#D4D4D4]">
                  <Truck className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111]">
                    Live Shipment Tracking
                  </h2>
                  <p className="text-xs text-[#525252] leading-relaxed">
                    Track your order from checkout to delivery, with free express shipping on orders over{' '}
                    {formatStorePrice(FREE_SHIPPING_THRESHOLD)}.
                  </p>
                </div>

                <div className="p-6 border border-[#EFEFEF] space-y-2.5 transition-all duration-300 hover:-translate-y-1 hover:border-[#D4D4D4]">
                  <ShieldCheck className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#111111]">
                    Quality Guaranteed
                  </h2>
                  <p className="text-xs text-[#525252] leading-relaxed">
                    Every order is checked before dispatch and backed by our 14-day return and exchange policy.
                  </p>
                </div>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('catalog', 'All')}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] cursor-pointer"
                >
                  <span>Shop All Products</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPage('contact')}
                  className="px-7 py-3.5 border border-[#111111] text-[#111111] text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#FAFAFA] cursor-pointer"
                >
                  Contact Us
                </button>
              </div>
            </div>
          )}

          {/* 3. CONTACT & STUDIO ADDRESS PAGE */}
          {page === 'contact' && (
            <div className="space-y-12">
              <header className="space-y-3 pb-8 border-b border-[#EFEFEF]">
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                  BRAND &amp; STUDIO · CLIENT CARE
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]">
                  Contact &amp; Studio Address
                </h1>
                <p className="text-sm text-[#525252] leading-relaxed">
                  Reach our flagship studio team for sizing consultations, international dispatch assistance, press inquiries, or order support.
                </p>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="p-6 border border-[#EFEFEF] space-y-2">
                  <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373] flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                    Registered Studio Address
                  </p>
                  <p className="text-sm text-[#111111] font-medium leading-relaxed">
                    {contact.studioAddress}
                    <br />
                    {contact.cityCountry}
                  </p>
                </div>

                <div className="p-6 border border-[#EFEFEF] space-y-2">
                  <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373] flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                    Client Care Email
                  </p>
                  <a
                    href={`mailto:${contact.email}`}
                    className="text-sm text-[#111111] font-medium underline underline-offset-4 block"
                  >
                    {contact.email}
                  </a>
                </div>

                <div className="p-6 border border-[#EFEFEF] space-y-2">
                  <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373] flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                    Phone &amp; WhatsApp Support
                  </p>
                  <p className="text-sm text-[#111111]">Phone: {contact.phone}</p>
                  <p className="text-xs text-[#525252]">WhatsApp: {contact.whatsapp}</p>
                </div>

                <div className="p-6 border border-[#EFEFEF] space-y-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373] flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                    Studio Hours
                  </p>
                  <p className="text-sm text-[#111111]">{contact.businessHours}</p>
                  {getVisibleSocialLinks(contact).length > 0 && (
                    <div className="pt-2">
                      <SocialLinksBar contact={contact} variant="light" showLabels />
                    </div>
                  )}
                </div>
              </div>

              {/* Direct Client Care Message Form */}
              <section aria-labelledby="contact-form-heading" className="pt-4 border-t border-[#EFEFEF] space-y-6">
                <div>
                  <h2
                    id="contact-form-heading"
                    className="text-xs font-semibold tracking-[0.18em] uppercase text-[#111111]"
                  >
                    Send a Client Care Inquiry
                  </h2>
                  <p className="text-xs text-[#666666] mt-1">
                    Typical studio response time is under 4 business hours.
                  </p>
                </div>

                {contactSubmitted ? (
                  <div className="p-5 bg-[#FAFAFA] border border-[#111111] text-xs text-[#111111] flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold uppercase tracking-[0.12em]">Inquiry Received</p>
                      <p className="text-[#525252] mt-1">
                        Thank you for reaching out. Our studio team will reply to your email shortly, or you can message us directly on WhatsApp ({contact.whatsapp}).
                      </p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="rfh-contact-name" className="block text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-1.5">
                          Full Name
                        </label>
                        <input
                          id="rfh-contact-name"
                          type="text"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Your name"
                          className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label htmlFor="rfh-contact-email" className="block text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-1.5">
                          Email Address
                        </label>
                        <input
                          id="rfh-contact-email"
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="rfh-contact-topic" className="block text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-1.5">
                        Topic
                      </label>
                      <select
                        id="rfh-contact-topic"
                        value={contactTopic}
                        onChange={(e) => setContactTopic(e.target.value)}
                        className="w-full h-11 px-3.5 border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#111111]"
                      >
                        <option>Order &amp; Worldwide Shipping</option>
                        <option>Sizing &amp; Fit Advice</option>
                        <option>Returns &amp; Exchanges</option>
                        <option>Press &amp; Collaborations</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="rfh-contact-msg" className="block text-[11px] tracking-[0.14em] uppercase text-[#737373] mb-1.5">
                        Message
                      </label>
                      <textarea
                        id="rfh-contact-msg"
                        rows={4}
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="Include your Order ID if asking about an existing shipment..."
                        className="w-full p-3.5 border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                      />
                    </div>

                    {contactError && <p className="text-xs text-[#DC2626]">{contactError}</p>}

                    <button
                      type="submit"
                      disabled={contactSubmitting}
                      className="h-11 px-8 bg-[#111111] text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-[#2A2A2A] disabled:bg-[#9CA3AF] cursor-pointer"
                    >
                      {contactSubmitting ? 'Sending...' : 'Send Message'}
                    </button>
                  </form>
                )}
              </section>
            </div>
          )}

          {/* 4. SIZE & FIT GUIDE PAGE */}
          {page === 'size-guide' && (
            <div className="space-y-10">
              <header className="space-y-3 pb-8 border-b border-[#EFEFEF]">
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                  CLIENT CARE · MEASUREMENTS
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]">
                  Size &amp; Fit Guide (S – 3XL)
                </h1>
                <p className="text-sm text-[#525252] leading-relaxed">
                  Belvaraw Raw Fashion Hub tops and jackets have a comfortable relaxed fit. Order your usual size for an easy everyday fit, or size down one step for a closer fit.
                </p>
              </header>

              <div className="overflow-x-auto border border-[#EAEAEA]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[10px] font-semibold tracking-[0.18em] uppercase text-[#525252]">
                      <th className="py-3.5 px-4">Size</th>
                      <th className="py-3.5 px-4">Chest</th>
                      <th className="py-3.5 px-4">Length</th>
                      <th className="py-3.5 px-4">Shoulder</th>
                      <th className="py-3.5 px-4">Fit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF] text-xs text-[#111111]">
                    {SIZE_CHART.map((row) => (
                      <tr key={row.size} className="hover:bg-[#FAFAFA]">
                        <td className="py-3.5 px-4 font-mono font-semibold">{row.size}</td>
                        <td className="py-3.5 px-4 tabular-nums">{row.chest}</td>
                        <td className="py-3.5 px-4 tabular-nums">{row.length}</td>
                        <td className="py-3.5 px-4 tabular-nums">{row.shoulder}</td>
                        <td className="py-3.5 px-4 text-[#525252]">{row.fit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-6 bg-[#FAFAFA] border border-[#EFEFEF] flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#111111]">
                    Need Sizing Help?
                  </p>
                  <p className="text-xs text-[#525252]">
                    Not sure which size to pick? Message our {contact.cityCountry} team on WhatsApp ({contact.whatsapp}) or email {contact.email} with your height and usual size.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectPage('authenticity')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.14em] uppercase text-[#111111] underline underline-offset-4 cursor-pointer"
                >
                  <span>Garment Care &amp; Authenticity</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* 5. POLICY & LEGAL EDITORIAL PAGES (Shipping, Returns, Authenticity, Privacy, Terms) */}
          {activeArticle && (
            <div className="space-y-10">
              <header className="space-y-3 pb-8 border-b border-[#EFEFEF]">
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#737373]">
                  {activeArticle.eyebrow}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#111111]">
                  {activeArticle.title}
                </h1>
                <p className="text-sm text-[#525252] leading-relaxed">{activeArticle.subtitle}</p>
              </header>

              <div className="space-y-8">
                {activeArticle.sections.map((sec, idx) => (
                  <section key={sec.heading} className="space-y-2.5 pb-8 border-b border-[#F2F2F2] last:border-b-0">
                    <p className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#8A8A8A]">
                      0{idx + 1}
                    </p>
                    <h2 className="text-sm font-semibold tracking-[0.12em] uppercase text-[#111111]">
                      {sec.heading}
                    </h2>
                    <p className="text-sm text-[#525252] leading-relaxed">{sec.body}</p>
                  </section>
                ))}
              </div>

              <div className="p-6 bg-[#FAFAFA] border border-[#EFEFEF] flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 text-xs text-[#525252]">
                  <Package className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
                  <span>
                    Questions about this policy? Email{' '}
                    <a href={`mailto:${contact.email}`} className="text-[#111111] underline">
                      {contact.email}
                    </a>{' '}
                    or call {contact.phone}.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectPage('contact')}
                  className="text-xs font-medium tracking-[0.14em] uppercase text-[#111111] underline underline-offset-4 cursor-pointer"
                >
                  Contact Studio
                </button>
              </div>
            </div>
          )}
        </article>
      </div>

      <PageConnectStrip
        currentPageKey={page}
        onNavigate={onNavigate}
        onOpenInfoPage={onSelectPage}
      />
    </main>
  );
}
