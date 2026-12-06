import React from 'react';
import { useStore } from '../context/StoreContext';
import type { InfoPageSlug } from '../utils/infoPages';
import { CURRENCY_META } from '../utils/inventoryLogic';
import type { AppView } from './Navbar';

interface StoreFooterProps {
  onNavigate: (view: AppView, category?: string) => void;
  onOpenInfoPage: (page: InfoPageSlug) => void;
}

const CLIENT_CARE_LINKS: Array<{ label: string; slug: InfoPageSlug }> = [
  { label: 'Track Order', slug: 'track-order' },
  { label: 'Shipping & Delivery', slug: 'shipping' },
  { label: 'Returns & Exchanges', slug: 'returns' },
  { label: 'Size & Fit Guide', slug: 'size-guide' },
  { label: 'Authenticity & Care', slug: 'authenticity' },
];

const BRAND_LEGAL_LINKS: Array<{ label: string; slug: InfoPageSlug }> = [
  { label: 'About Us', slug: 'about' },
  { label: 'Contact & Studio', slug: 'contact' },
  { label: 'Privacy Policy', slug: 'privacy' },
  { label: 'Terms of Service', slug: 'terms' },
];

export function StoreFooter({ onNavigate, onOpenInfoPage }: StoreFooterProps) {
  const { storeSettings, displayCurrency, isAdminCloudSynced } = useStore();
  const { contact } = storeSettings;

  return (
    <footer className="border-t border-[#EAEAEA] bg-white mt-16 w-full overflow-x-clip">
      {/* Calm, Minimal 3-Column Editorial Footer */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-14 grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8">
        {/* Column 1: Concise Brand Identity & Registered Studio Address */}
        <div className="md:col-span-5 space-y-3">
          <p className="font-display text-sm font-bold tracking-[0.22em] uppercase text-[#111111]">
            BELVARAW RAW FASHION HUB
          </p>
          <p className="text-xs text-[#666666] leading-relaxed max-w-xs">
            Architectural streetwear, luxury leather bags, and designer footwear crafted in small runs and shipped worldwide.
          </p>
          <div className="text-[11px] text-[#737373] pt-1 space-y-1">
            <p>
              {contact.studioAddress}, {contact.cityCountry}
            </p>
            <p>
              <a href={`mailto:${contact.email}`} className="hover:text-[#111111] underline underline-offset-2">
                {contact.email}
              </a>
              {' · '}
              <span>{contact.phone}</span>
            </p>
          </div>
        </div>

        {/* Column 2: Client Care (Each link opens its own dedicated page) */}
        <div className="md:col-span-4 space-y-3">
          <h3 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#111111]">
            Client Care
          </h3>
          <ul className="space-y-2.5 text-xs text-[#525252]">
            {CLIENT_CARE_LINKS.map((link) => (
              <li key={link.slug}>
                <button
                  type="button"
                  onClick={() => onOpenInfoPage(link.slug)}
                  className="hover:text-[#111111] hover:underline underline-offset-4 cursor-pointer"
                >
                  {link.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Column 3: Brand & Legal (Each link opens its own dedicated page) */}
        <div className="md:col-span-3 space-y-3">
          <h3 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#111111]">
            Company &amp; Legal
          </h3>
          <ul className="space-y-2.5 text-xs text-[#525252]">
            {BRAND_LEGAL_LINKS.map((link) => (
              <li key={link.slug}>
                <button
                  type="button"
                  onClick={() => onOpenInfoPage(link.slug)}
                  className="hover:text-[#111111] hover:underline underline-offset-4 cursor-pointer"
                >
                  {link.label}
                </button>
              </li>
            ))}
            {isAdminCloudSynced && (
              <li className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-[#111111] font-semibold underline underline-offset-4 cursor-pointer"
                >
                  Admin Dashboard
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Minimal Bottom Bar */}
      <div className="border-t border-[#EFEFEF] py-5 px-4 sm:px-8 max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#737373]">
        <span>© {new Date().getFullYear()} Belvaraw Raw Fashion Hub · All Rights Reserved</span>
        <span className="font-mono">
          {CURRENCY_META[displayCurrency].label} · Worldwide Express
        </span>
      </div>
    </footer>
  );
}
