import React from 'react';
import type { SocialPlatformId, StoreContactInfo } from '../types';
import { getVisibleSocialLinks } from '../utils/socialLinks';

interface SocialLinksBarProps {
  contact: StoreContactInfo;
  variant?: 'dark' | 'light';
  showLabels?: boolean;
  className?: string;
}

export function SocialPlatformIcon({
  platform,
  className = 'w-4 h-4',
}: {
  platform: SocialPlatformId;
  className?: string;
}) {
  switch (platform) {
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      );
    case 'twitter':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.5 21v-7.5h2.55l.4-3H13.5V8.58c0-.87.24-1.46 1.5-1.46h1.6V4.43c-.28-.04-1.23-.12-2.34-.12-2.31 0-3.9 1.41-3.9 4v2.21H7.75v3h2.61V21h3.14z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.75 12 4.75 12 4.75s-5.93 0-7.64.49A2.75 2.75 0 0 0 2.42 7.19 28.9 28.9 0 0 0 2 12a28.9 28.9 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.49 7.64.49 7.64.49s5.93 0 7.64-.49a2.75 2.75 0 0 0 1.94-1.95A28.9 28.9 0 0 0 22 12a28.9 28.9 0 0 0-.42-4.81zM10 15.1V8.9l5.2 3.1-5.2 3.1z" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.04 2a9.92 9.92 0 0 0-8.57 14.9L2 22l5.25-1.38A9.93 9.93 0 1 0 12.04 2zm5.8 14.04c-.24.68-1.42 1.3-1.96 1.38-.5.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.05.91 2.2.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.65-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.12.07.72-.17 1.4z" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.14 2C6.65 2 3.5 5.66 3.5 9.65c0 1.85.99 4.16 2.57 4.9.24.11.37.06.43-.17.04-.17.26-1.06.36-1.47.03-.13.01-.24-.09-.36-.52-.62-.94-1.77-.94-2.84 0-2.75 2.08-5.41 5.62-5.41 3.06 0 5.21 2.09 5.21 5.08 0 3.38-1.7 5.71-3.9 5.71-1.22 0-2.14-1.01-1.85-2.25.35-1.48 1.03-3.08 1.03-4.15 0-.96-.51-1.76-1.58-1.76-1.25 0-2.26 1.3-2.26 3.04 0 1.11.37 1.86.37 1.86l-1.5 6.36c-.45 1.9-.07 4.24-.03 4.48.02.14.19.17.27.07.11-.15 1.56-1.94 2.05-3.73.14-.51.78-2.99.78-2.99.39.74 1.51 1.39 2.71 1.39 3.57 0 6.14-3.25 6.14-7.29C19.89 5.39 16.59 2 12.14 2z" />
        </svg>
      );
    case 'snapchat':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.2 3c-2.66 0-4.96 1.56-5.22 4.5-.07.77-.02 1.85.05 2.66-.32.16-.75.23-1.15.17-.37-.06-.67.19-.73.53-.07.37.16.75.6.91.57.21 1.16.43 1.24.75.09.38-.42 1.35-1.63 2.13-.76.49-1.58.78-2.06.9-.31.08-.47.37-.37.68.14.43.84.72 1.93.92.18.03.32.19.37.38.07.28.14.66.48.77.31.1.79-.05 1.48-.05.84 0 1.48.36 2.27.79.77.42 1.62.77 2.74.77 1.12 0 1.97-.35 2.74-.77.79-.43 1.43-.79 2.27-.79.69 0 1.17.15 1.48.05.34-.11.41-.49.48-.77.05-.19.19-.35.37-.38 1.09-.2 1.79-.49 1.93-.92.1-.31-.06-.6-.37-.68-.48-.12-1.3-.41-2.06-.9-1.21-.78-1.72-1.75-1.63-2.13.08-.32.67-.54 1.24-.75.44-.16.67-.54.6-.91-.06-.34-.36-.59-.73-.53-.4.06-.83-.01-1.15-.17.07-.81.12-1.89.05-2.66C17.16 4.56 14.86 3 12.2 3z" />
        </svg>
      );
  }
}

export function SocialLinksBar({
  contact,
  variant = 'dark',
  showLabels = false,
  className = '',
}: SocialLinksBarProps) {
  const visibleLinks = getVisibleSocialLinks(contact);

  if (visibleLinks.length === 0) {
    return null;
  }

  const buttonClasses =
    variant === 'dark'
      ? 'border-white/20 bg-white/[0.04] text-white/90 hover:bg-white hover:text-[#0A0A0A] hover:border-white'
      : 'border-[#D4D4D4] bg-white text-[#111111] hover:bg-[#111111] hover:text-white hover:border-[#111111]';

  return (
    <div
      data-testid="social-links-bar"
      className={`flex flex-wrap items-center gap-2.5 ${className}`}
    >
      {visibleLinks.map((social) => (
        <a
          key={social.id}
          href={social.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Follow us on ${social.label}`}
          title={social.label}
          data-testid={`social-btn-${social.id}`}
          className={`inline-flex items-center justify-center gap-2 border transition-all duration-200 ${
            showLabels ? 'h-10 px-3.5 text-[11px] font-medium tracking-[0.14em] uppercase' : 'w-10 h-10'
          } ${buttonClasses}`}
        >
          <SocialPlatformIcon platform={social.id} className="w-4 h-4 shrink-0" />
          {showLabels && <span>{social.label}</span>}
        </a>
      ))}
    </div>
  );
}
