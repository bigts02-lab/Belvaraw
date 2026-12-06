export type InfoPageSlug =
  | 'about'
  | 'contact'
  | 'track-order'
  | 'shipping'
  | 'returns'
  | 'size-guide'
  | 'authenticity'
  | 'privacy'
  | 'terms';

export interface InfoPageMeta {
  slug: InfoPageSlug;
  path: string;
  label: string;
  group: 'Client Care' | 'Brand & Studio' | 'Legal';
}

export const INFO_PAGES: InfoPageMeta[] = [
  { slug: 'track-order', path: '/track-order', label: 'Order & Shipment Tracking', group: 'Client Care' },
  { slug: 'shipping', path: '/shipping', label: 'Worldwide Shipping & Delivery', group: 'Client Care' },
  { slug: 'returns', path: '/returns', label: 'Returns & Exchanges', group: 'Client Care' },
  { slug: 'size-guide', path: '/size-guide', label: 'Size & Fit Guide', group: 'Client Care' },
  { slug: 'authenticity', path: '/authenticity', label: 'Authenticity & Garment Care', group: 'Client Care' },
  { slug: 'about', path: '/about', label: 'About Belvaraw Raw Fashion Hub', group: 'Brand & Studio' },
  { slug: 'contact', path: '/contact', label: 'Contact & Studio Address', group: 'Brand & Studio' },
  { slug: 'privacy', path: '/privacy', label: 'Privacy Policy', group: 'Legal' },
  { slug: 'terms', path: '/terms', label: 'Terms of Service', group: 'Legal' },
];

export function getInfoPagePath(slug: InfoPageSlug): string {
  return `/${slug}`;
}

export function resolveInfoPageFromPath(pathname: string): InfoPageSlug | null {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '');
  const match = INFO_PAGES.find((page) => page.path === normalized);
  return match ? match.slug : null;
}
