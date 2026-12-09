import React, { useState } from 'react';
import type { GarmentArtworkType, Product } from '../types';

interface GarmentVisualProps {
  product: Pick<Product, 'name' | 'artworkType' | 'images' | 'colors'>;
  colorHex?: string;
  accentHex?: string;
  imageIndex?: number;
  imageSrcOverride?: string;
  viewMode?: 'front' | 'back' | 'detail' | 'campaign';
  className?: string;
  compact?: boolean;
  fit?: 'cover' | 'contain';
}

function darkenHex(hex: string, amount = 26): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111111';
  const r = Math.max(0, parseInt(clean.slice(0, 2), 16) - amount);
  const g = Math.max(0, parseInt(clean.slice(2, 4), 16) - amount);
  const b = Math.max(0, parseInt(clean.slice(4, 6), 16) - amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

function StudioFlatLaySvg({
  type,
  primary,
  accent,
  uid,
}: {
  type: GarmentArtworkType;
  primary: string;
  accent: string;
  uid: string;
}) {
  const stroke = isLightColor(primary) ? '#D4D4D8' : darkenHex(primary, 32);
  const seam = isLightColor(primary) ? 'rgba(24,24,27,0.18)' : 'rgba(255,255,255,0.22)';
  const monogramColor = isLightColor(primary) ? '#18181B' : '#FFFFFF';

  const renderShape = () => {
    switch (type) {
      case 'checkered_tee':
        return (
          <g filter={`url(#shadow-${uid})`}>
            {/* Checkered inner long sleeves */}
            <path d="M98 154 L34 252 L66 270 L122 184 Z" fill={`url(#checker-${uid})`} stroke="#18181B" strokeWidth="1.5" />
            <path d="M302 154 L366 252 L334 270 L278 184 Z" fill={`url(#checker-${uid})`} stroke="#18181B" strokeWidth="1.5" />
            {/* Cuffs */}
            <path d="M34 252 L66 270 L56 285 L24 267 Z" fill="#1E1E1E" />
            <path d="M366 252 L334 270 L344 285 L376 267 Z" fill="#1E1E1E" />
            {/* Main boxy short-sleeve tee */}
            <path
              d="M158 90 C175 104 225 104 242 90 L282 106 L320 162 L278 188 L278 294 L122 294 L122 188 L80 162 L118 106 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="2"
            />
            {/* Mock neck */}
            <path d="M164 82 Q200 100 236 82 L242 96 Q200 116 158 96 Z" fill={darkenHex(primary, 10)} stroke={seam} strokeWidth="1.2" />
            {/* Embossed crest */}
            <circle cx="200" cy="172" r="24" fill="none" stroke={seam} strokeWidth="1.5" />
            <text x="200" y="178" textAnchor="middle" fill={seam} fontSize="14" fontWeight="700" letterSpacing="2">RFH</text>
          </g>
        );

      case 'sweat_short':
      case 'thermal_short':
      case 'quarter_zip_short': {
        const isThermal = type === 'thermal_short';
        const isQuarter = type === 'quarter_zip_short';
        return (
          <g filter={`url(#shadow-${uid})`}>
            {/* Shorts body */}
            <path
              d="M114 96 L286 96 L316 286 L216 300 L200 238 L184 300 L84 286 Z"
              fill={isThermal ? `url(#thermal-${uid})` : primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            {/* Waistband */}
            <rect
              x="114"
              y="96"
              width="172"
              height="30"
              fill={isQuarter ? accent : isThermal ? '#18181B' : darkenHex(primary, 8)}
              stroke={seam}
              strokeWidth="1"
            />
            {/* Drawstrings */}
            <path d="M192 118 Q186 168 194 204" fill="none" stroke={isQuarter ? '#E7E5E4' : accent} strokeWidth="3" strokeLinecap="round" />
            <path d="M208 118 Q214 168 206 198" fill="none" stroke={isQuarter ? '#E7E5E4' : accent} strokeWidth="3" strokeLinecap="round" />
            {isQuarter && (
              <>
                <path d="M112 126 Q148 210 92 260 L98 282 Q168 220 132 126 Z" fill={accent} />
                <path d="M288 126 Q252 210 308 260 L302 282 Q232 220 268 126 Z" fill={accent} />
              </>
            )}
            <text
              x={isQuarter ? '252' : '250'}
              y={isQuarter ? '180' : '256'}
              textAnchor="middle"
              fill={isThermal ? '#FFFFFF' : monogramColor}
              fontSize="13"
              fontWeight="700"
              letterSpacing="1.8"
            >
              RFH
            </text>
          </g>
        );
      }

      case 'knitted_jumper':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M156 96 C175 112 225 112 244 96 L296 118 L364 252 L322 270 L282 186 L282 288 L266 280 L252 290 L236 280 L220 292 L204 280 L186 292 L170 280 L152 290 L136 280 L118 288 L118 186 L78 270 L36 252 L104 118 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="2"
            />
            <path d="M156 96 Q200 122 244 96" fill="none" stroke={seam} strokeWidth="8" />
            {/* Studded halo motif */}
            {Array.from({ length: 12 }).map((_, i) => {
              const angle = (i * Math.PI * 2) / 12;
              return (
                <circle
                  key={i}
                  cx={200 + Math.cos(angle) * 28}
                  cy={178 + Math.sin(angle) * 28}
                  r="2.4"
                  fill={accent}
                />
              );
            })}
            <text x="200" y="184" textAnchor="middle" fill={accent} fontSize="16" fontWeight="700" letterSpacing="2">RFH</text>
          </g>
        );

      case 'mesh_longsleeve':
      case 'mesh_hoodie':
        return (
          <g filter={`url(#shadow-${uid})`}>
            {/* Optional hood */}
            {type === 'mesh_hoodie' && (
              <path
                d="M156 104 C150 48 175 34 200 34 C225 34 250 48 244 104 Z"
                fill={accent}
                stroke="#D4D4D8"
                strokeWidth="1.5"
              />
            )}
            {/* Mesh long sleeves */}
            <path d="M98 164 L36 276 L64 290 L122 192 Z" fill={`url(#mesh-${uid})`} stroke={accent} strokeWidth="1.5" />
            <path d="M302 164 L364 276 L336 290 L278 192 Z" fill={`url(#mesh-${uid})`} stroke={accent} strokeWidth="1.5" />
            {/* Boxy tee body */}
            <path
              d="M158 102 C176 116 224 116 242 102 L286 118 L322 172 L278 196 L278 298 L122 298 L122 196 L78 172 L114 118 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            <text x="200" y="156" textAnchor="middle" fill={monogramColor} fontSize="14" fontWeight="700" letterSpacing="2">RFH</text>
          </g>
        );

      case 'croc_pants':
      case 'denim_pants':
      case 'rhinestone_denim_pants':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M136 52 L264 52 L288 346 L216 346 L200 176 L184 346 L112 346 Z"
              fill={type === 'croc_pants' ? `url(#croc-${uid})` : primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            {/* Waistband & Fly */}
            <line x1="136" y1="74" x2="264" y2="74" stroke={seam} strokeWidth="1.5" />
            <line x1="200" y1="52" x2="200" y2="128" stroke={seam} strokeWidth="1.5" />
            <circle cx="200" cy="63" r="3.5" fill={accent} />
            {/* Pockets / Flared zip gussets */}
            {type === 'croc_pants' ? (
              <>
                <path d="M150 248 L126 344 M150 248 L174 344" stroke={accent} strokeWidth="2.2" />
                <path d="M250 248 L226 344 M250 248 L274 344" stroke={accent} strokeWidth="2.2" />
                <rect x="144" y="88" width="42" height="36" fill="none" stroke={accent} strokeWidth="1.4" />
                <rect x="214" y="88" width="42" height="36" fill="none" stroke={accent} strokeWidth="1.4" />
              </>
            ) : (
              <>
                <line x1="114" y1="322" x2="186" y2="322" stroke={seam} strokeWidth="2" strokeDasharray="4 3" />
                <line x1="214" y1="322" x2="286" y2="322" stroke={seam} strokeWidth="2" strokeDasharray="4 3" />
                <text x="242" y="96" textAnchor="middle" fill={accent} fontSize="11" fontWeight="700" letterSpacing="1.5">RFH</text>
              </>
            )}
          </g>
        );

      case 'sleeveless_tee':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M156 76 C175 96 225 96 244 76 L284 86 C276 122 276 154 288 184 L288 320 L112 320 L112 184 C124 154 124 122 116 86 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            <text x="200" y="160" textAnchor="middle" fill={accent} fontSize="13" fontWeight="700" letterSpacing="3">RAW FASHION</text>
            <text x="200" y="194" textAnchor="middle" fill={accent} fontSize="26" fontWeight="800" letterSpacing="2">STUDIO</text>
            <text x="200" y="226" textAnchor="middle" fill={accent} fontSize="12" fontWeight="600" letterSpacing="4">EDITION 26</text>
          </g>
        );

      case 'reflective_tee':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M158 88 C176 104 224 104 242 88 L286 106 L334 158 L286 196 L286 308 L114 308 L114 196 L66 158 L114 106 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            {/* Sculpted side curves */}
            <path d="M114 218 Q168 232 162 308 L138 308 Q142 252 114 238 Z" fill={accent} />
            <path d="M286 218 Q232 232 238 308 L262 308 Q258 252 286 238 Z" fill={accent} />
            <text x="200" y="206" textAnchor="middle" fill="#FFFFFF" fontSize="38" fontWeight="800" letterSpacing="2">RFH</text>
          </g>
        );

      case 'quarter_zip_top':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M154 88 L246 88 L298 118 L354 274 L318 286 L278 186 L278 294 L122 294 L122 186 L82 286 L46 274 L102 118 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            {/* Contrast collar + hem */}
            <path d="M152 86 L200 116 L248 86 L236 68 L164 68 Z" fill={accent} stroke={stroke} strokeWidth="1" />
            <line x1="200" y1="100" x2="200" y2="152" stroke="#D4D4D8" strokeWidth="3.5" />
            <rect x="122" y="268" width="156" height="26" fill={accent} />
            {/* Racing stripes on sleeves */}
            <path d="M104 148 L66 226 L82 232 L116 164 Z" fill={accent} />
            <path d="M296 148 L334 226 L318 232 L284 164 Z" fill={accent} />
            <text x="234" y="156" textAnchor="middle" fill={accent} fontSize="13" fontWeight="700" letterSpacing="1.5">RFH</text>
          </g>
        );

      case 'female_top':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M158 112 C176 130 224 130 242 112 L286 126 L330 174 L286 206 L282 276 L118 276 L114 206 L70 174 L114 126 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            {/* Contrast ringer trim */}
            <path d="M156 112 C176 136 224 136 244 112" fill="none" stroke={accent} strokeWidth="9" />
            <line x1="74" y1="172" x2="112" y2="202" stroke={accent} strokeWidth="8" />
            <line x1="326" y1="172" x2="288" y2="202" stroke={accent} strokeWidth="8" />
            <text x="200" y="206" textAnchor="middle" fill={accent} fontSize="18" fontWeight="800" letterSpacing="3">RAW HUB</text>
          </g>
        );

      case 'female_skirt':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M114 126 L200 156 L286 126 L296 286 L104 286 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.8"
            />
            <path d="M114 126 L200 156 L286 126" fill="none" stroke={accent} strokeWidth="14" strokeLinejoin="miter" />
            <line x1="104" y1="280" x2="296" y2="280" stroke={accent} strokeWidth="10" />
            <text x="248" y="194" textAnchor="middle" fill={monogramColor} fontSize="14" fontWeight="700" letterSpacing="2">RFH</text>
          </g>
        );

      case 'active_set':
        return (
          <g filter={`url(#shadow-${uid})`}>
            {/* Asymmetric one-shoulder sports top */}
            <path
              d="M148 74 L176 74 L196 118 L256 120 L260 174 L140 174 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <rect x="140" y="156" width="120" height="18" fill={accent} />
            {/* High-rise contour legging */}
            <path
              d="M140 198 L260 198 L272 346 L216 346 L200 242 L184 346 L128 346 Z"
              fill={primary}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <rect x="140" y="198" width="120" height="18" fill={accent} />
            <text x="200" y="210" textAnchor="middle" fill={darkenHex(primary, 50)} fontSize="8.5" fontWeight="700" letterSpacing="2">BELVARAW RAW</text>
          </g>
        );

      case 'panel_cap':
        return (
          <g filter={`url(#shadow-${uid})`}>
            {/* Ear flaps */}
            <path d="M114 188 L114 274 Q146 310 178 274 L178 192 Z" fill={darkenHex(primary, 12)} stroke={stroke} strokeWidth="1.6" />
            <path d="M222 188 L222 274 Q254 310 286 274 L286 192 Z" fill={darkenHex(primary, 12)} stroke={stroke} strokeWidth="1.6" />
            {/* Crown */}
            <path d="M114 190 C114 104 286 104 286 190 Z" fill={primary} stroke={stroke} strokeWidth="1.8" />
            {/* Visor */}
            <path d="M168 188 Q254 176 322 214 Q264 232 178 212 Z" fill={darkenHex(primary, 20)} stroke={stroke} strokeWidth="1.5" />
            <text x="146" y="246" textAnchor="middle" fill={accent} fontSize="14" fontWeight="800" letterSpacing="1">RFH</text>
          </g>
        );

      case 'logo_snapback':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path d="M108 218 C108 112 292 112 292 218 Z" fill={primary} stroke={stroke} strokeWidth="1.8" />
            <path d="M92 218 L308 218 Q304 242 200 242 Q96 242 92 218 Z" fill={darkenHex(primary, 18)} stroke={stroke} strokeWidth="1.6" />
            <text x="150" y="190" fill="#D97706" fontSize="26" fontWeight="800">R</text>
            <text x="192" y="182" fill="#38BDF8" fontSize="28" fontWeight="800">F</text>
            <text x="234" y="194" fill="#EAB308" fontSize="26" fontWeight="800">H</text>
          </g>
        );

      case 'bucket_hat':
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path d="M140 132 L260 132 L274 222 L126 222 Z" fill={primary} stroke={stroke} strokeWidth="1.8" />
            <path d="M126 222 L274 222 L316 266 Q200 286 84 266 Z" fill={darkenHex(primary, 16)} stroke={stroke} strokeWidth="1.8" />
            <path d="M106 244 Q200 262 294 244" fill="none" stroke={seam} strokeWidth="1.2" strokeDasharray="3 3" />
          </g>
        );

      case 'rhinestone_denim_top':
      default:
        return (
          <g filter={`url(#shadow-${uid})`}>
            <path
              d="M156 96 L244 96 L296 122 L346 258 L308 272 L278 192 L278 294 L122 294 L122 192 L92 272 L54 258 L104 122 Z"
              fill={`url(#rhinestone-${uid})`}
              stroke={stroke}
              strokeWidth="1.8"
            />
            <line x1="200" y1="96" x2="200" y2="294" stroke={seam} strokeWidth="1.8" />
            {[134, 174, 214, 254].map((y) => (
              <circle key={y} cx="200" cy={y} r="3.6" fill={accent} />
            ))}
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 400 400"
      className="w-full h-full select-none"
      role="img"
      aria-label="Studio garment view"
    >
      <defs>
        <filter id={`shadow-${uid}`} x="-12%" y="-12%" width="124%" height="124%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#000000" floodOpacity="0.10" />
        </filter>
        <pattern id={`checker-${uid}`} width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="#FFFFFF" />
          <rect width="8" height="8" fill="#171717" />
          <rect x="8" y="8" width="8" height="8" fill="#171717" />
        </pattern>
        <pattern id={`mesh-${uid}`} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="transparent" />
          <path d="M0 5 L5 0 L10 5 L5 10 Z" fill="none" stroke={accent} strokeWidth="1.5" />
        </pattern>
        <pattern id={`croc-${uid}`} width="24" height="18" patternUnits="userSpaceOnUse">
          <rect width="24" height="18" fill={primary} />
          <rect x="2" y="2" width="20" height="14" rx="3" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        </pattern>
        <pattern id={`rhinestone-${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill={primary} />
          <circle cx="4" cy="4" r="1.2" fill={accent} opacity="0.72" />
          <circle cx="11" cy="11" r="1.1" fill={accent} opacity="0.6" />
        </pattern>
        <linearGradient id={`thermal-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#171717" />
          <stop offset="32%" stopColor="#DC2626" />
          <stop offset="62%" stopColor="#F97316" />
          <stop offset="88%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
      </defs>
      {renderShape()}
    </svg>
  );
}

export function GarmentVisual({
  product,
  colorHex,
  accentHex,
  imageIndex = 0,
  imageSrcOverride,
  viewMode = 'front',
  className = '',
  compact = false,
  fit = 'cover',
}: GarmentVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeColors = Array.isArray(product.colors) ? product.colors : [];
  const safeImages = Array.isArray(product.images) ? product.images : [];
  const primaryColor = colorHex || safeColors[0]?.hex || '#141414';
  const secondaryColor = accentHex || safeColors[0]?.accentHex || '#F4F4F5';
  const photoSrc = imageSrcOverride || safeImages[imageIndex] || safeImages[0];
  const uid = React.useId().replace(/:/g, '');

  const isCampaign = viewMode === 'campaign' && Boolean(photoSrc) && !imgFailed;
  const showPhoto =
    (isCampaign || (product.artworkType === 'photo' && Boolean(photoSrc))) && !imgFailed;

  const photoTransformClass =
    viewMode === 'back'
      ? 'scale-x-[-1]'
      : viewMode === 'detail'
        ? 'scale-[1.35] object-center'
        : 'group-hover:scale-[1.03]';

  const svgTransformClass =
    viewMode === 'back'
      ? 'scale-x-[-1]'
      : viewMode === 'detail'
        ? 'scale-[1.38]'
        : 'group-hover:scale-[1.03]';

  return (
    <div
      className={`relative w-full h-full bg-transparent overflow-hidden flex items-center justify-center ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoSrc}
          alt={`${product.name} — ${viewMode} view`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full ${
            fit === 'contain' ? 'object-contain' : 'object-cover'
          } object-center transition-transform duration-500 ease-out ${photoTransformClass}`}
        />
      ) : (
        <div
          className={`w-full h-full flex items-center justify-center transition-transform duration-500 ease-out ${svgTransformClass} ${
            compact ? 'p-2' : 'p-4 sm:p-6'
          }`}
        >
          <StudioFlatLaySvg
            type={product.artworkType}
            primary={primaryColor}
            accent={secondaryColor}
            uid={uid}
          />
        </div>
      )}
    </div>
  );
}
