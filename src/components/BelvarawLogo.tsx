import React from 'react';

interface BelvarawLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BelvarawLogoProps['size']>, string> = {
  xs: 'w-6 h-6',
  sm: 'w-7 h-7 sm:w-8 sm:h-8',
  md: 'w-9 h-9',
  lg: 'w-11 h-11',
};

/**
 * Architectural Belvaraw Monogram Emblem.
 * Pure vector crest combining a chamfered luxury seal with a sculptural geometric "B".
 */
export function BelvarawLogo({
  size = 'sm',
  tone = 'dark',
  className = '',
}: BelvarawLogoProps) {
  const stroke = tone === 'light' ? '#FFFFFF' : '#111111';
  const fill = tone === 'light' ? '#FFFFFF' : '#111111';
  const subtleStroke = tone === 'light' ? 'rgba(255,255,255,0.42)' : 'rgba(17,17,17,0.32)';

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-testid="belvaraw-logo-svg"
      className={`${SIZE_CLASSES[size]} shrink-0 ${className}`}
    >
      {/* Outer Chamfered Architectural Frame */}
      <polygon
        points="6,2 34,2 38,6 38,34 34,38 6,38 2,34 2,6"
        stroke={stroke}
        strokeWidth="1.6"
      />
      {/* Inner Hairline Frame */}
      <polygon
        points="8.5,5.5 31.5,5.5 34.5,8.5 34.5,31.5 31.5,34.5 8.5,34.5 5.5,31.5 5.5,8.5"
        stroke={subtleStroke}
        strokeWidth="0.9"
      />
      {/* Sculptural Geometric "B" Monogram */}
      <path
        d="M14 11.5H21.6C24.7 11.5 26.8 13.1 26.8 15.6C26.8 17.5 25.5 18.9 23.7 19.4C26 19.9 27.5 21.5 27.5 23.9C27.5 26.8 25.1 28.5 21.6 28.5H14V11.5ZM16.8 18.4H21.1C22.8 18.4 23.9 17.5 23.9 16.1C23.9 14.7 22.8 13.9 21.1 13.9H16.8V18.4ZM16.8 26.1H21.4C23.4 26.1 24.6 25.2 24.6 23.6C24.6 22 23.4 21 21.4 21H16.8V26.1Z"
        fill={fill}
      />
      {/* Corner Luxury Accent Pin */}
      <rect x="19.1" y="2.8" width="1.8" height="1.8" fill={fill} />
      <rect x="19.1" y="35.4" width="1.8" height="1.8" fill={fill} />
    </svg>
  );
}
