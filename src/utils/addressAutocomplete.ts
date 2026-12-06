import type { CheckoutFormState, SavedShippingInfo } from '../types';

export interface AddressSuggestion {
  id: string;
  label: string;
  streetAddress: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;
  countryCode?: string;
  source: 'photon' | 'nominatim';
}

export interface PhotonFeature {
  properties?: {
    osm_id?: number | string;
    osm_type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
    countrycode?: string;
    type?: string;
  };
}

export interface NominatimSearchItem {
  place_id?: number | string;
  display_name?: string;
  name?: string;
  address?: {
    house_number?: string;
    road?: string;
    pedestrian?: string;
    footway?: string;
    suburb?: string;
    neighbourhood?: string;
    quarter?: string;
    city_district?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
    country_code?: string;
  };
}

/**
 * Complete worldwide destination countries list (UN member states & major territories)
 * so customers from every country worldwide can check out and receive auto-filled addresses.
 */
export const WORLDWIDE_COUNTRIES_LIST: string[] = [
  'Afghanistan',
  'Albania',
  'Algeria',
  'Andorra',
  'Angola',
  'Antigua and Barbuda',
  'Argentina',
  'Armenia',
  'Australia',
  'Austria',
  'Azerbaijan',
  'Bahamas',
  'Bahrain',
  'Bangladesh',
  'Barbados',
  'Belarus',
  'Belgium',
  'Belize',
  'Benin',
  'Bermuda',
  'Bhutan',
  'Bolivia',
  'Bosnia and Herzegovina',
  'Botswana',
  'Brazil',
  'Brunei',
  'Bulgaria',
  'Burkina Faso',
  'Burundi',
  'Cabo Verde',
  'Cambodia',
  'Cameroon',
  'Canada',
  'Cayman Islands',
  'Central African Republic',
  'Chad',
  'Chile',
  'China',
  'Colombia',
  'Comoros',
  'Congo',
  'Costa Rica',
  'Croatia',
  'Cuba',
  'Cyprus',
  'Czech Republic',
  'Democratic Republic of the Congo',
  'Denmark',
  'Djibouti',
  'Dominica',
  'Dominican Republic',
  'Ecuador',
  'Egypt',
  'El Salvador',
  'Equatorial Guinea',
  'Eritrea',
  'Estonia',
  'Eswatini',
  'Ethiopia',
  'Fiji',
  'Finland',
  'France',
  'Gabon',
  'Gambia',
  'Georgia',
  'Germany',
  'Ghana',
  'Greece',
  'Grenada',
  'Guatemala',
  'Guinea',
  'Guinea-Bissau',
  'Guyana',
  'Haiti',
  'Honduras',
  'Hong Kong',
  'Hungary',
  'Iceland',
  'India',
  'Indonesia',
  'Iran',
  'Iraq',
  'Ireland',
  'Israel',
  'Italy',
  'Ivory Coast',
  'Jamaica',
  'Japan',
  'Jordan',
  'Kazakhstan',
  'Kenya',
  'Kiribati',
  'Kuwait',
  'Kyrgyzstan',
  'Laos',
  'Latvia',
  'Lebanon',
  'Lesotho',
  'Liberia',
  'Libya',
  'Liechtenstein',
  'Lithuania',
  'Luxembourg',
  'Macau',
  'Madagascar',
  'Malawi',
  'Malaysia',
  'Maldives',
  'Mali',
  'Malta',
  'Marshall Islands',
  'Mauritania',
  'Mauritius',
  'Mexico',
  'Micronesia',
  'Moldova',
  'Monaco',
  'Mongolia',
  'Montenegro',
  'Morocco',
  'Mozambique',
  'Myanmar',
  'Namibia',
  'Nauru',
  'Nepal',
  'Netherlands',
  'New Zealand',
  'Nicaragua',
  'Niger',
  'Nigeria',
  'North Korea',
  'North Macedonia',
  'Norway',
  'Oman',
  'Pakistan',
  'Palau',
  'Palestine',
  'Panama',
  'Papua New Guinea',
  'Paraguay',
  'Peru',
  'Philippines',
  'Poland',
  'Portugal',
  'Puerto Rico',
  'Qatar',
  'Romania',
  'Russia',
  'Rwanda',
  'Saint Kitts and Nevis',
  'Saint Lucia',
  'Saint Vincent and the Grenadines',
  'Samoa',
  'San Marino',
  'Sao Tome and Principe',
  'Saudi Arabia',
  'Senegal',
  'Serbia',
  'Seychelles',
  'Sierra Leone',
  'Singapore',
  'Slovakia',
  'Slovenia',
  'Solomon Islands',
  'Somalia',
  'South Africa',
  'South Korea',
  'South Sudan',
  'Spain',
  'Sri Lanka',
  'Sudan',
  'Suriname',
  'Sweden',
  'Switzerland',
  'Syria',
  'Taiwan',
  'Tajikistan',
  'Tanzania',
  'Thailand',
  'Timor-Leste',
  'Togo',
  'Tonga',
  'Trinidad and Tobago',
  'Tunisia',
  'Turkey',
  'Turkmenistan',
  'Tuvalu',
  'Uganda',
  'Ukraine',
  'United Arab Emirates',
  'United Kingdom',
  'United States',
  'Uruguay',
  'Uzbekistan',
  'Vanuatu',
  'Vatican City',
  'Venezuela',
  'Vietnam',
  'Yemen',
  'Zambia',
  'Zimbabwe',
];

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  'united states of america': 'United States',
  usa: 'United States',
  'u.s.a.': 'United States',
  uk: 'United Kingdom',
  'great britain': 'United Kingdom',
  'united kingdom of great britain and northern ireland': 'United Kingdom',
  czechia: 'Czech Republic',
  "côte d'ivoire": 'Ivory Coast',
  "cote d'ivoire": 'Ivory Coast',
  'republic of korea': 'South Korea',
  'korea, south': 'South Korea',
  'russian federation': 'Russia',
  türkiye: 'Turkey',
  turkiye: 'Turkey',
  'viet nam': 'Vietnam',
  uae: 'United Arab Emirates',
  'nederland': 'Netherlands',
  'the netherlands': 'Netherlands',
  deutschland: 'Germany',
  españa: 'Spain',
  italia: 'Italy',
  brasil: 'Brazil',
  'cape verde': 'Cabo Verde',
};

function cleanPart(value?: string | number | null): string {
  if (value === undefined || value === null) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

export function normalizeCountryName(raw?: string | null): string {
  const cleaned = cleanPart(raw);
  if (!cleaned) return '';
  const alias = COUNTRY_NAME_ALIASES[cleaned.toLowerCase()];
  if (alias) return alias;
  const exact = WORLDWIDE_COUNTRIES_LIST.find(
    (country) => country.toLowerCase() === cleaned.toLowerCase()
  );
  return exact || cleaned;
}

export function getCountryOptionsWithSelection(selectedCountry?: string): string[] {
  const normalized = normalizeCountryName(selectedCountry);
  if (!normalized || WORLDWIDE_COUNTRIES_LIST.includes(normalized)) {
    return WORLDWIDE_COUNTRIES_LIST;
  }
  return [normalized, ...WORLDWIDE_COUNTRIES_LIST];
}

function buildDisplayLabel(parts: Array<string | undefined>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const cleaned = cleanPart(part);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out.join(', ');
}

export function normalizePhotonFeatures(
  features: PhotonFeature[] | undefined | null,
  limit = 6
): AddressSuggestion[] {
  if (!Array.isArray(features) || features.length === 0) return [];
  const dedup = new Set<string>();
  const results: AddressSuggestion[] = [];

  for (let i = 0; i < features.length; i += 1) {
    const p = features[i]?.properties;
    if (!p) continue;

    const houseNumber = cleanPart(p.housenumber);
    const street = cleanPart(p.street);
    const name = cleanPart(p.name);
    const district = cleanPart(p.district || p.locality);
    const city = cleanPart(p.city || p.county || p.district || p.locality || p.state);
    const state = cleanPart(p.state);
    const postalCode = cleanPart(p.postcode);
    const country = normalizeCountryName(p.country);
    const countryCode = cleanPart(p.countrycode).toUpperCase() || undefined;

    let streetAddress = '';
    if (houseNumber && street) {
      streetAddress = `${houseNumber} ${street}`;
    } else if (street) {
      streetAddress = name && name.toLowerCase() !== street.toLowerCase() ? `${name}, ${street}` : street;
    } else if (name && name.toLowerCase() !== city.toLowerCase() && name.toLowerCase() !== country.toLowerCase()) {
      streetAddress = district && district.toLowerCase() !== name.toLowerCase() ? `${name}, ${district}` : name;
    } else if (district) {
      streetAddress = district;
    } else if (city) {
      streetAddress = city;
    }

    const label = buildDisplayLabel([
      streetAddress,
      district && !streetAddress.toLowerCase().includes(district.toLowerCase()) ? district : undefined,
      city,
      state && state.toLowerCase() !== city.toLowerCase() ? state : undefined,
      postalCode,
      country,
    ]);

    if (!label) continue;
    const dedupKey = label.toLowerCase();
    if (dedup.has(dedupKey)) continue;
    dedup.add(dedupKey);

    results.push({
      id: `photon-${p.osm_type || 'x'}-${p.osm_id ?? i}-${results.length}`,
      label,
      streetAddress: (streetAddress || city || label).slice(0, 240),
      city: (city || state || '').slice(0, 100),
      state: state ? state.slice(0, 80) : undefined,
      postalCode: postalCode.slice(0, 24),
      country: country.slice(0, 80),
      countryCode,
      source: 'photon',
    });

    if (results.length >= limit) break;
  }

  return results;
}

export function normalizeNominatimResults(
  items: NominatimSearchItem[] | undefined | null,
  limit = 6
): AddressSuggestion[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const dedup = new Set<string>();
  const results: AddressSuggestion[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item) continue;
    const addr = item.address || {};

    const houseNumber = cleanPart(addr.house_number);
    const road = cleanPart(addr.road || addr.pedestrian || addr.footway);
    const suburb = cleanPart(addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district);
    const name = cleanPart(item.name);
    const city = cleanPart(addr.city || addr.town || addr.village || addr.municipality || addr.county || addr.state);
    const state = cleanPart(addr.state);
    const postalCode = cleanPart(addr.postcode);
    const country = normalizeCountryName(addr.country);
    const countryCode = cleanPart(addr.country_code).toUpperCase() || undefined;

    let streetAddress = '';
    if (houseNumber && road) {
      streetAddress = `${houseNumber} ${road}`;
    } else if (road) {
      streetAddress = name && name.toLowerCase() !== road.toLowerCase() ? `${name}, ${road}` : road;
    } else if (name && name.toLowerCase() !== city.toLowerCase() && name.toLowerCase() !== country.toLowerCase()) {
      streetAddress = suburb && suburb.toLowerCase() !== name.toLowerCase() ? `${name}, ${suburb}` : name;
    } else if (suburb) {
      streetAddress = suburb;
    } else if (city) {
      streetAddress = city;
    }

    const label =
      buildDisplayLabel([
        streetAddress,
        suburb && !streetAddress.toLowerCase().includes(suburb.toLowerCase()) ? suburb : undefined,
        city,
        state && state.toLowerCase() !== city.toLowerCase() ? state : undefined,
        postalCode,
        country,
      ]) || cleanPart(item.display_name);

    if (!label) continue;
    const dedupKey = label.toLowerCase();
    if (dedup.has(dedupKey)) continue;
    dedup.add(dedupKey);

    results.push({
      id: `nominatim-${item.place_id ?? i}-${results.length}`,
      label,
      streetAddress: (streetAddress || city || label).slice(0, 240),
      city: (city || state || '').slice(0, 100),
      state: state ? state.slice(0, 80) : undefined,
      postalCode: postalCode.slice(0, 24),
      country: country.slice(0, 80),
      countryCode,
      source: 'nominatim',
    });

    if (results.length >= limit) break;
  }

  return results;
}

export function applySuggestionToCheckoutForm(
  prev: CheckoutFormState,
  suggestion: AddressSuggestion
): CheckoutFormState {
  const normalizedCountry = normalizeCountryName(suggestion.country);
  return {
    ...prev,
    shippingAddress: suggestion.streetAddress || suggestion.label || prev.shippingAddress,
    city: suggestion.city || prev.city,
    postalCode: suggestion.postalCode || prev.postalCode,
    country: normalizedCountry || prev.country,
  };
}

export function sanitizeSavedShippingInfo(
  input: Partial<SavedShippingInfo> | null | undefined
): SavedShippingInfo | null {
  if (!input || typeof input !== 'object') return null;
  const customerName = cleanPart(input.customerName).slice(0, 120);
  const customerEmail = cleanPart(input.customerEmail).slice(0, 254);
  const customerPhone = cleanPart(input.customerPhone).slice(0, 40);
  const shippingAddress = cleanPart(input.shippingAddress).slice(0, 240);
  const city = cleanPart(input.city).slice(0, 100);
  const country = normalizeCountryName(input.country).slice(0, 80);
  const postalCode = cleanPart(input.postalCode).slice(0, 24);

  if (!shippingAddress && !city && !customerPhone && !postalCode) {
    return null;
  }

  return {
    customerName,
    customerEmail,
    customerPhone,
    shippingAddress,
    city,
    country,
    postalCode,
    updatedAt: cleanPart(input.updatedAt) || new Date().toISOString(),
  };
}

export function hasSavedShippingInfo(info: SavedShippingInfo | null | undefined): boolean {
  if (!info) return false;
  return Boolean(
    cleanPart(info.shippingAddress) ||
      cleanPart(info.city) ||
      cleanPart(info.postalCode) ||
      cleanPart(info.customerPhone)
  );
}

export function mergeSavedShippingIntoForm(
  prev: CheckoutFormState,
  saved: SavedShippingInfo | null | undefined,
  fallbackCountry: string,
  userFallback?: { displayName?: string | null; email?: string | null }
): CheckoutFormState {
  const resolvedCountry =
    normalizeCountryName(prev.country) ||
    normalizeCountryName(saved?.country) ||
    normalizeCountryName(fallbackCountry) ||
    'Nigeria';

  return {
    ...prev,
    customerName: prev.customerName || saved?.customerName || cleanPart(userFallback?.displayName),
    customerEmail: prev.customerEmail || saved?.customerEmail || cleanPart(userFallback?.email),
    customerPhone: prev.customerPhone || saved?.customerPhone || '',
    shippingAddress: prev.shippingAddress || saved?.shippingAddress || '',
    city: prev.city || saved?.city || '',
    postalCode: prev.postalCode || saved?.postalCode || '',
    country: prev.shippingAddress
      ? resolvedCountry
      : normalizeCountryName(saved?.country) || resolvedCountry,
  };
}
