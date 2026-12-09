import type { Product, StoreCategoryItem } from '../types';

export const MENSWEAR_CATEGORIES: ReadonlySet<string> = new Set([
  'Men',
  'Tops',
  'Bottoms',
  'Outerwear',
  'Tracksuits',
]);

const CATEGORY_HEADING_MAP: Record<string, string> = {
  All: 'All Products',
  Men: 'Men',
  Tops: 'Men — Tops & Jerseys',
  Bottoms: 'Men — Bottoms & Shorts',
  Outerwear: 'Men — Outerwear & Leather',
  Tracksuits: 'Men — Tracksuits',
  Women: 'Women',
  'Women:Tops': 'Women — Tops',
  'Women:Skirts': 'Women — Skirts & Bottoms',
  'Women:Active': 'Women — Active Sets',
  Bags: 'Bags & Leather Goods',
  Shoes: 'Shoes & Footwear',
  Accessories: 'Accessories',
  'Accessories:Caps': 'Accessories — Caps & Snapbacks',
  'Accessories:Hats': 'Accessories — Bucket Hats',
  'Accessories:Headwear': 'Accessories — Headwear',
};

const DEPARTMENT_DISPLAY_LABEL: Record<'men' | 'women' | 'accessories', string> = {
  men: 'Men',
  women: 'Women',
  accessories: 'Accessories',
};

export function getCatalogCategoryHeading(
  selectedCategory: string,
  managedCategories?: StoreCategoryItem[]
): string {
  if (selectedCategory === 'Bags' || selectedCategory === 'Shoes') {
    return CATEGORY_HEADING_MAP[selectedCategory];
  }
  if (managedCategories && managedCategories.length > 0) {
    const match = managedCategories.find((c) => c.slug === selectedCategory);
    if (match) {
      return `${DEPARTMENT_DISPLAY_LABEL[match.department]} — ${match.label}`;
    }
  }
  return CATEGORY_HEADING_MAP[selectedCategory] ?? selectedCategory;
}

export function getDepartmentForCategory(
  selectedCategory: string,
  managedCategories?: StoreCategoryItem[]
): 'Men' | 'Women' | 'Bags' | 'Shoes' | 'Accessories' | 'All' {
  if (selectedCategory === 'Bags' || selectedCategory.startsWith('Bags:')) {
    return 'Bags';
  }
  if (selectedCategory === 'Shoes' || selectedCategory.startsWith('Shoes:')) {
    return 'Shoes';
  }
  if (managedCategories && managedCategories.length > 0) {
    const match = managedCategories.find((c) => c.slug === selectedCategory);
    if (match) {
      return DEPARTMENT_DISPLAY_LABEL[match.department] as 'Men' | 'Women' | 'Accessories';
    }
  }
  if (
    selectedCategory === 'Men' ||
    selectedCategory === 'Tops' ||
    selectedCategory === 'Bottoms' ||
    selectedCategory === 'Outerwear' ||
    selectedCategory === 'Tracksuits'
  ) {
    return 'Men';
  }
  if (selectedCategory === 'Women' || selectedCategory.startsWith('Women:')) {
    return 'Women';
  }
  if (selectedCategory === 'Accessories' || selectedCategory.startsWith('Accessories:')) {
    return 'Accessories';
  }
  return 'All';
}

export function matchesCatalogCategory(
  product: Pick<Product, 'category' | 'name' | 'collection' | 'artworkType'>,
  selectedCategory: string,
  managedCategories?: StoreCategoryItem[]
): boolean {
  if (!selectedCategory || selectedCategory === 'All') return true;

  if (selectedCategory === 'Men') {
    if (MENSWEAR_CATEGORIES.has(product.category)) return true;
    if (managedCategories) {
      return managedCategories.some(
        (c) => c.department === 'men' && c.slug.toLowerCase() === product.category.toLowerCase()
      );
    }
    return false;
  }

  if (selectedCategory === 'Women') {
    return product.category === 'Women' || product.category.startsWith('Women:');
  }

  if (selectedCategory === 'Bags') {
    return (
      product.category === 'Bags' ||
      product.category.startsWith('Bags:') ||
      /\b(bag|tote|duffle|duffel|satchel|crossbody|weekender|backpack|clutch)\b/i.test(product.category)
    );
  }

  if (selectedCategory === 'Shoes') {
    return (
      product.category === 'Shoes' ||
      product.category.startsWith('Shoes:') ||
      /\b(shoe|shoes|footwear|boot|boots|sneaker|sneakers|runner|loafer|heel|sandal)\b/i.test(product.category)
    );
  }

  if (selectedCategory === 'Accessories') {
    return product.category === 'Accessories' || product.category.startsWith('Accessories:');
  }

  if (selectedCategory.startsWith('Women:')) {
    if (product.category === selectedCategory) return true;
    if (product.category !== 'Women') return false;
    const sub = selectedCategory.slice('Women:'.length);
    const lowerName = product.name.toLowerCase();
    if (sub === 'Tops') {
      return product.artworkType === 'female_top' || /\b(top|tee|shirt|blouse|hoodie)\b/.test(lowerName);
    }
    if (sub === 'Skirts') {
      return product.artworkType === 'female_skirt' || /\b(skirt|short|pant|trouser)\b/.test(lowerName);
    }
    if (sub === 'Active') {
      return product.artworkType === 'active_set' || /\b(active|set|sculpt)\b/.test(lowerName);
    }
    return lowerName.includes(sub.toLowerCase()) || product.collection.toLowerCase().includes(sub.toLowerCase());
  }

  if (selectedCategory.startsWith('Accessories:')) {
    if (product.category === selectedCategory) return true;
    if (product.category !== 'Accessories') return false;
    const sub = selectedCategory.slice('Accessories:'.length);
    const lowerName = product.name.toLowerCase();
    if (sub === 'Caps') {
      return (
        product.artworkType === 'panel_cap' ||
        product.artworkType === 'logo_snapback' ||
        /\b(cap|snapback)\b/.test(lowerName)
      );
    }
    if (sub === 'Hats') {
      return product.artworkType === 'bucket_hat' || /\b(bucket|hat|beanie)\b/.test(lowerName);
    }
    if (sub === 'Headwear') {
      return (
        product.collection.toLowerCase().includes('headwear') ||
        /\b(cap|snapback|hat|bucket|beanie)\b/.test(lowerName)
      );
    }
    return lowerName.includes(sub.toLowerCase()) || product.collection.toLowerCase().includes(sub.toLowerCase());
  }

  if (
    selectedCategory.toLowerCase() === 'jackets' ||
    selectedCategory.toLowerCase() === 'men jackets'
  ) {
    return (
      product.category.toLowerCase() === 'outerwear' ||
      product.collection.toLowerCase().includes('jacket') ||
      /\bjacket\b/i.test(product.name)
    );
  }

  if (product.category.toLowerCase() === selectedCategory.toLowerCase()) return true;
  return product.collection.toLowerCase() === selectedCategory.toLowerCase();
}
