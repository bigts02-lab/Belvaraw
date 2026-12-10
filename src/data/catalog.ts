import type {
  AlertSettings,
  ComboSetDefinition,
  LowStockAlertLog,
  Product,
  RegisteredUser,
  StoreActivity,
  StoreCategoryItem,
  StoreOrder,
  StoreSettings,
} from '../types';

export const EDITORIAL_IMAGES = {
  lookbookSet: '/src/assets/images/rfh_hero_lookbook_set_1796351345174.jpg',
  newReleases: '/src/assets/images/rfh_editorial_new_releases_1796351346252.jpg',
  tracksuits: '/src/assets/images/rfh_editorial_tracksuits_1796351347427.jpg',
  leatherOvershirt: '/src/assets/images/rfh_product_croc_shirt_1796351348704.jpg',
  denimJacket: '/src/assets/images/rfh_product_denim_jacket_1796351349688.jpg',
  leatherToteBag: '/src/assets/images/belvaraw_croc_tote_bag_1796469038513.jpg',
  travelDuffle: '/src/assets/images/belvaraw_monolith_duffle_1796469040186.jpg',
  leatherBoots: '/src/assets/images/belvaraw_combat_boot_1796469041027.jpg',
  leatherSneakers: '/src/assets/images/belvaraw_studio_runner_1796469040095.jpg',
  heavyweightHoodie: '/src/assets/images/everyday_cotton_hoodie_1796796711270.jpg',
  relaxedJeans: '/src/assets/images/relaxed_everyday_jeans_1796796712936.jpg',
  classicTee: '/src/assets/images/classic_oversized_tee_1796796713175.jpg',
  womenBlazer: '/src/assets/images/women_tailored_blazer_1796796714538.jpg',
  womenKnitSet: '/src/assets/images/women_ribbed_lounge_set_1796796714251.jpg',
  everydayCap: '/src/assets/images/everyday_cotton_cap_1796796715057.jpg',
};

/**
 * Obsolete or missing local image paths from earlier catalog revisions so cached
 * localStorage/Firestore documents are automatically repaired with valid photos.
 */
export const BROKEN_SEED_IMAGE_PATHS = new Set<string>([
  '/src/assets/images/belvaraw_heavyweight_hoodie_1796794916966.jpg',
  '/src/assets/images/belvaraw_tailored_wool_trouser_1796794918557.jpg',
  '/src/assets/images/belvaraw_knit_quarter_zip_1796794919817.jpg',
  '/src/assets/images/belvaraw_women_sculpted_blazer_1796794919056.jpg',
  '/src/assets/images/belvaraw_women_ribbed_knit_set_1796794922780.jpg',
  '/src/assets/images/belvaraw_leather_cap_1796794920898.jpg',
  '/src/assets/images/rfh_product_thermal_shirt_1796351350160.jpg',
]);

/**
 * Legacy placeholder and retired seed product IDs (including old SVG-only mock items
 * and retired architectural/jargon slugs) that are automatically removed from cached
 * localStorage/Firestore stores so only real photographed everyday clothing remains.
 */
export const LEGACY_FAKE_SEED_PRODUCT_IDS = new Set<string>([
  'rfh-disciples-sleeveless-tee',
  'rfh-reflective-tee',
  'rfh-mesh-longsleeve-hoodie',
  'rfh-checkered-tee',
  'rfh-ss-sweat-short',
  'rfh-knitted-jumper',
  'rfh-mesh-longsleeve',
  'rfh-croc-leather-pants',
  'rfh-thermal-heat-short',
  'rfh-quarter-zip-top',
  'rfh-quarter-zip-short',
  'rfh-double-flapped-denim-pants',
  'rfh-print-female-top',
  'rfh-print-female-skirt',
  'rfh-active-set',
  'rfh-panel-cap',
  'rfh-logo-snapback',
  'rfh-leather-bucket-hat',
  'rfh-rhinestone-denim-top',
  'rfh-thermal-heat-shirt',
  'rfh-croc-leather-top',
  'rfh-double-flapped-denim-jacket',
  'belvaraw-architectural-combat-boot',
  'belvaraw-monolith-duffle',
  'belvaraw-croc-structured-tote',
  'belvaraw-studio-runner',
  'belvaraw-tailored-wool-trousers',
  'belvaraw-knit-quarter-zip',
  'belvaraw-leather-cap',
  'belvaraw-jacquard-lounge-set',
  'belvaraw-heavyweight-hoodie',
  'belvaraw-everyday-cotton-tee',
  'belvaraw-relaxed-denim-jeans',
  'belvaraw-washed-denim-jacket',
  'belvaraw-women-tailored-blazer',
  'belvaraw-women-ribbed-knit-set',
  'belvaraw-cable-knit-sweater',
  'belvaraw-lowtop-leather-sneakers',
  'belvaraw-laceup-leather-boots',
  'belvaraw-leather-work-tote',
  'belvaraw-leather-weekend-duffle',
  'belvaraw-colorblock-tracksuit',
  'belvaraw-knit-lounge-set',
  'belvaraw-black-leather-overshirt',
  'belvaraw-washed-cotton-cap',
]);

/**
 * Curated storefront campaign photography for hero banners and category visuals.
 */
export const STOREFRONT_DESIGN_IMAGES = {
  heroAtelier:
    'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1800&q=85',
  heroBoutique:
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1800&q=85',
  heroRunwayDark:
    'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1800&q=85',
  heroMinimalRack:
    'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=1800&q=85',
  heroConcreteGallery:
    'https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?auto=format&fit=crop&w=1800&q=85',
  editorialSilhouette:
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1600&q=85',
  editorialWardrobe:
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1600&q=85',
  editorialAtelier:
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1600&q=85',
  editorialStreet:
    'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1600&q=85',
  editorialLeather:
    'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=1600&q=85',
  editorialBags:
    'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1600&q=85',
  editorialTote:
    'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1600&q=85',
  editorialBoots:
    'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?auto=format&fit=crop&w=1600&q=85',
  editorialCoat:
    'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=1600&q=85',
  editorialDenim:
    'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=1600&q=85',
  editorialHeadwear:
    'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=1600&q=85',
  editorialLinen:
    'https://images.unsplash.com/photo-1469334031218-e382a71b716b?auto=format&fit=crop&w=1600&q=85',
  editorialSculpted:
    'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1600&q=85',
  editorialPortrait:
    'https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&w=1600&q=85',
} as const;

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'belvaraw-wild-at-heart-jacket',
    sku: 'BLV-JKT-001',
    name: 'WILD AT HEART',
    category: 'Outerwear',
    collection: 'Men Jackets',
    price: 163.870968,
    costPrice: 80,
    description:
      'Cream sherpa fleece zip jacket with brown suede shoulder panels, arched WILD AT HEART across the chest, a calm tiger face in the centre and BELVARAW below. Styled with light blue wide-leg jeans, chunky white sneakers and a thin silver chain.',
    artworkType: 'photo',
    images: [
      '/assets/aistudio/Facetune_09-12-2026-09-21-03_0b969d4b.jpeg',
      '/assets/aistudio/Facetune_09-12-2026-09-18-29_65ea7c23.jpeg',
      '/assets/aistudio/Facetune_09-12-2026-09-19-23_1ee73895.jpeg',
      '/assets/aistudio/Facetune_09-12-2026-09-21-57_5242ad0c.jpeg',
      '/assets/aistudio/Facetune_09-12-2026-09-22-30_56aa0d01.jpeg',
      '/assets/aistudio/Facetune_09-12-2026-09-19-56_1a4f2313.jpeg',
      '/assets/aistudio/Facetune_09-12-2026-09-20-30_af212363.jpeg',
    ],
    colors: [
      {
        name: 'Cream / Brown Suede',
        hex: '#F3EFE6',
        accentHex: '#5C3A21',
      },
    ],
    sizes: ['S', 'M', 'L', 'XL', '2XL'],
    sizeStock: { S: 5, M: 8, L: 10, XL: 6, '2XL': 4, '3XL': 0 },
    lowStockThreshold: 5,
    featured: true,
    unitsSold: 0,
    likesCount: 0,
    updatedAt: '2026-12-09T15:18:00.000Z',
  },
];

export const COMBO_SETS: ComboSetDefinition[] = [];

export const INITIAL_ORDERS: StoreOrder[] = [
  {
    id: 'ord-rfh-2048',
    orderNumber: 'BLV-2048',
    customerName: 'Amara Okafor',
    customerEmail: 'amara.okafor@example.com',
    customerPhone: '+44 7700 900142',
    shippingAddress: '48 Redchurch Street, Shoreditch',
    city: 'London',
    postalCode: 'E2 7DP',
    paymentMethod: 'card',
    items: [
      {
        productId: 'belvaraw-leather-work-tote',
        sku: 'BLV-BAG-010',
        name: 'Everyday Leather Work Tote Bag',
        color: 'Black',
        size: 'L',
        quantity: 1,
        unitPrice: 265.0,
      },
      {
        productId: 'belvaraw-washed-cotton-cap',
        sku: 'BLV-ACC-015',
        name: 'Classic Washed Cotton Baseball Cap',
        color: 'Washed Black',
        size: 'M',
        quantity: 1,
        unitPrice: 48.0,
      },
    ],
    subtotal: 313.0,
    shipping: 0,
    tax: 25.04,
    total: 338.04,
    status: 'processing',
    createdAt: '2026-12-03T17:45:00.000Z',
  },
  {
    id: 'ord-rfh-2047',
    orderNumber: 'BLV-2047',
    customerName: 'Devon Vance',
    customerEmail: 'devon.vance@example.com',
    customerPhone: '+1 212 555 0194',
    shippingAddress: '112 Greene Street, SoHo',
    city: 'New York',
    postalCode: '10012',
    paymentMethod: 'card',
    items: [
      {
        productId: 'belvaraw-heavyweight-hoodie',
        sku: 'BLV-TOP-001',
        name: 'Heavyweight Washed Cotton Hoodie',
        color: 'Washed Charcoal',
        size: 'L',
        quantity: 1,
        unitPrice: 125.0,
      },
      {
        productId: 'belvaraw-relaxed-denim-jeans',
        sku: 'BLV-BTM-003',
        name: 'Relaxed Straight-Leg Vintage Jeans',
        color: 'Medium Vintage Blue',
        size: 'L',
        quantity: 1,
        unitPrice: 135.0,
      },
    ],
    subtotal: 260.0,
    shipping: 0,
    tax: 20.8,
    total: 280.8,
    status: 'packed',
    createdAt: '2026-12-03T15:20:00.000Z',
  },
  {
    id: 'ord-rfh-2046',
    orderNumber: 'BLV-2046',
    customerName: 'Sora Takahashi',
    customerEmail: 'sora.t@example.com',
    customerPhone: '+1 310 555 0178',
    shippingAddress: '8420 Melrose Avenue',
    city: 'Los Angeles',
    postalCode: '90069',
    paymentMethod: 'card',
    items: [
      {
        productId: 'belvaraw-laceup-leather-boots',
        sku: 'BLV-SHO-009',
        name: 'Lace-Up Black Leather Boots',
        color: 'Matte Black',
        size: 'M',
        quantity: 1,
        unitPrice: 245.0,
      },
    ],
    subtotal: 245.0,
    shipping: 0,
    tax: 19.6,
    total: 264.6,
    status: 'shipped',
    createdAt: '2026-12-03T11:05:00.000Z',
  },
  {
    id: 'ord-rfh-2045',
    orderNumber: 'BLV-2045',
    customerName: 'Chloe Laurent',
    customerEmail: 'chloe.laurent@example.com',
    customerPhone: '+33 6 12 34 56 78',
    shippingAddress: '24 Rue des Francs-Bourgeois',
    city: 'Paris',
    postalCode: '75003',
    paymentMethod: 'card',
    items: [
      {
        productId: 'belvaraw-women-tailored-blazer',
        sku: 'BLV-WMN-005',
        name: "Women's Everyday Tailored Blazer",
        color: 'Black',
        size: 'S',
        quantity: 1,
        unitPrice: 215.0,
      },
      {
        productId: 'belvaraw-lowtop-leather-sneakers',
        sku: 'BLV-SHO-008',
        name: 'Everyday Low-Top Leather Sneakers',
        color: 'Off-White / Grey',
        size: 'S',
        quantity: 1,
        unitPrice: 190.0,
      },
    ],
    subtotal: 405.0,
    shipping: 0,
    tax: 32.4,
    total: 437.4,
    status: 'delivered',
    createdAt: '2026-12-02T19:40:00.000Z',
  },
];

export const INITIAL_REGISTERED_USERS: RegisteredUser[] = [
  {
    id: 'usr-amara-okafor',
    uid: 'usr-amara-okafor',
    name: 'Amara Okafor',
    email: 'amara.okafor@example.com',
    phone: '+44 7700 900142',
    city: 'London',
    country: 'United Kingdom',
    subscribedToEmails: true,
    source: 'signup',
    createdAt: '2026-11-18T14:22:00.000Z',
    lastActiveAt: '2026-12-03T17:45:00.000Z',
  },
  {
    id: 'usr-devon-vance',
    uid: 'usr-devon-vance',
    name: 'Devon Vance',
    email: 'devon.vance@example.com',
    phone: '+1 212 555 0194',
    city: 'New York',
    country: 'United States',
    subscribedToEmails: true,
    source: 'signup',
    createdAt: '2026-11-21T09:15:00.000Z',
    lastActiveAt: '2026-12-03T15:20:00.000Z',
  },
  {
    id: 'usr-sora-takahashi',
    uid: 'usr-sora-takahashi',
    name: 'Sora Takahashi',
    email: 'sora.t@example.com',
    phone: '+1 310 555 0178',
    city: 'Los Angeles',
    country: 'United States',
    subscribedToEmails: true,
    source: 'checkout',
    createdAt: '2026-11-26T18:40:00.000Z',
    lastActiveAt: '2026-12-03T11:05:00.000Z',
  },
  {
    id: 'usr-chloe-laurent',
    uid: 'usr-chloe-laurent',
    name: 'Chloe Laurent',
    email: 'chloe.laurent@example.com',
    phone: '+33 6 12 34 56 78',
    city: 'Paris',
    country: 'France',
    subscribedToEmails: true,
    source: 'signup',
    createdAt: '2026-11-29T12:10:00.000Z',
    lastActiveAt: '2026-12-02T19:40:00.000Z',
  },
  {
    id: 'usr-tunde-adeyemi',
    uid: 'usr-tunde-adeyemi',
    name: 'Tunde Adeyemi',
    email: 'tunde.adeyemi@example.com',
    phone: '+234 803 555 0148',
    city: 'Lagos',
    country: 'Nigeria',
    subscribedToEmails: true,
    source: 'signup',
    createdAt: '2026-12-01T08:30:00.000Z',
    lastActiveAt: '2026-12-03T13:15:00.000Z',
  },
];

export const INITIAL_ACTIVITIES: StoreActivity[] = [
  {
    id: 'act-101',
    type: 'low_stock_alert',
    title: 'Low-Stock Email Sent',
    detail:
      'Classic Washed Cotton Baseball Cap (BLV-ACC-015) is running low (8 units left). Alert sent to rawmarket360@gmail.com.',
    actor: 'Inventory Monitor',
    productId: 'belvaraw-washed-cotton-cap',
    severity: 'warning',
    createdAt: '2026-12-03T17:46:00.000Z',
  },
  {
    id: 'act-102',
    type: 'order_placed',
    title: 'New Order #BLV-2048 ($338.04)',
    detail:
      'Amara Okafor ordered Everyday Leather Work Tote Bag (L) and Classic Washed Cotton Baseball Cap (M).',
    actor: 'Storefront Checkout',
    productId: 'belvaraw-leather-work-tote',
    severity: 'success',
    createdAt: '2026-12-03T17:45:00.000Z',
  },
  {
    id: 'act-103',
    type: 'combo_added',
    title: 'Matching Set Ordered (#BLV-2047)',
    detail:
      'Devon Vance ordered Heavyweight Washed Cotton Hoodie + Relaxed Straight-Leg Vintage Jeans (L).',
    actor: 'Storefront Set Builder',
    productId: 'belvaraw-heavyweight-hoodie',
    severity: 'info',
    createdAt: '2026-12-03T15:20:00.000Z',
  },
];

export const INITIAL_ALERT_LOGS: LowStockAlertLog[] = [
  {
    id: 'alrt-1',
    productId: 'belvaraw-washed-cotton-cap',
    sku: 'BLV-ACC-015',
    productName: 'Classic Washed Cotton Baseball Cap',
    recipientEmail: 'rawmarket360@gmail.com',
    remainingStock: 4,
    threshold: 6,
    severity: 'LOW STOCK',
    deliveryMode: 'preview_queue',
    subject:
      '[Belvaraw Raw Fashion Hub] LOW STOCK: Classic Washed Cotton Baseball Cap (BLV-ACC-015) — 4 units remaining',
    textPreview:
      'SKU BLV-ACC-015 (Accessories) has 4 units remaining (threshold: 6). Size breakdown: S: 1 | M: 2 | L: 1 | XL: 0.',
    triggerSource: 'checkout',
    sentAt: '2026-12-03T17:46:00.000Z',
  },
];

export const INITIAL_ALERT_SETTINGS: AlertSettings = {
  recipientEmail: 'rawmarket360@gmail.com',
  globalThreshold: 6,
  autoSendEnabled: true,
  includeOutOfStock: true,
  notifyTransactions: true,
  notifyActivities: true,
  autoReminderEnabled: true,
  reminderIntervalHours: 4,
  digestFrequency: 'instant',
  updatedAt: '2026-12-03T16:00:00.000Z',
};

export const INITIAL_EMAIL_RECORDS: import('../types').AdminEmailRecord[] = [
  {
    id: 'mail-recv-1',
    direction: 'received',
    folder: 'received_admin',
    category: 'inbound_inquiry',
    fromEmail: 'tunde.adeyemi@example.com',
    fromName: 'Tunde Adeyemi',
    toEmail: 'rawmarket360@gmail.com',
    subject: '[Customer Question — Sizing] Heavyweight Washed Cotton Hoodie XL availability',
    textBody:
      'Hello Belvaraw team,\n\nI ordered the Heavyweight Washed Cotton Hoodie previously and want to check if Size XL will be back in stock before Friday for express delivery to London.\n\nThank you,\nTunde Adeyemi',
    deliveryMode: 'inbound',
    status: 'unread',
    createdAt: '2026-12-03T17:15:00.000Z',
  },
  {
    id: 'mail-recv-2',
    direction: 'received',
    folder: 'received_admin',
    category: 'inbound_inquiry',
    fromEmail: 'claire.bennett@example.com',
    fromName: 'Claire Bennett',
    toEmail: 'rawmarket360@gmail.com',
    subject: '[Customer Question — Shipping] DHL tracking update for BLV-2046',
    textBody:
      'Hi Support Team,\n\nThank you for the fast dispatch! Could you please confirm the DHL tracking details for order BLV-2046 headed to Manchester, UK?\n\nBest regards,\nClaire Bennett',
    deliveryMode: 'inbound',
    status: 'read',
    createdAt: '2026-12-03T14:30:00.000Z',
  },
];

export const DEFAULT_STORE_CATEGORIES: StoreCategoryItem[] = [
  { id: 'cat-men-tops', label: 'Hoodies, Tees & Tops', slug: 'Tops', department: 'men', hidden: false, order: 1 },
  { id: 'cat-men-bottoms', label: 'Jeans & Bottoms', slug: 'Bottoms', department: 'men', hidden: false, order: 2 },
  { id: 'cat-men-outerwear', label: 'Jackets & Outerwear', slug: 'Outerwear', department: 'men', hidden: false, order: 3 },
  { id: 'cat-men-tracksuits', label: 'Tracksuits & Lounge Sets', slug: 'Tracksuits', department: 'men', hidden: false, order: 4 },
  { id: 'cat-women-tops', label: 'Blazers & Tops', slug: 'Women:Tops', department: 'women', hidden: false, order: 5 },
  { id: 'cat-women-skirts', label: 'Two-Piece Sets', slug: 'Women:Skirts', department: 'women', hidden: false, order: 6 },
  { id: 'cat-women-active', label: 'Knitwear Sets', slug: 'Women:Active', department: 'women', hidden: false, order: 7 },
  { id: 'cat-acc-bags', label: 'Leather Bags', slug: 'Bags', department: 'accessories', hidden: false, order: 8 },
  { id: 'cat-acc-shoes', label: 'Sneakers & Boots', slug: 'Shoes', department: 'accessories', hidden: false, order: 9 },
  { id: 'cat-acc-caps', label: 'Caps & Headwear', slug: 'Accessories:Caps', department: 'accessories', hidden: false, order: 10 },
];

export const INITIAL_STORE_SETTINGS: StoreSettings = {
  currency: 'NGN',
  exchangeRates: {
    USD: 1,
    NGN: 1550,
    GBP: 0.79,
  },
  contact: {
    email: 'rawmarket360@gmail.com',
    phone: '+234 809 555 0194',
    whatsapp: '+234 809 555 0194',
    studioAddress: '14 Admiralty Way, Lekki Phase 1',
    cityCountry: 'Lagos, Nigeria',
    businessHours: 'Mon – Sat · 9:00 AM – 7:00 PM WAT',
    shippingOrigin: 'Shipped from Lagos, Nigeria — Fast worldwide delivery to 190+ countries.',
    instagramHandle: '@belvaraw',
    twitterHandle: '@belvaraw',
    tiktokHandle: '@belvaraw',
    noReply: {
      enabled: true,
      mode: 'custom_noreply',
      fromName: 'Belvaraw Raw Fashion Hub',
      noReplyEmail: 'noreply@belvaraw.com',
      replyToEmail: '',
      strictNoReply: true,
    },
  },
  categories: DEFAULT_STORE_CATEGORIES,
  storeReviewsEnabled: true,
  authMethods: {
    emailPasswordEnabled: true,
    emailCodeEnabled: true,
    googleEnabled: true,
  },
  payments: {
    primaryProviderId: 'paystack',
    updatedAt: '2026-12-03T16:00:00.000Z',
    providers: {
      paystack: {
        id: 'paystack',
        name: 'Paystack',
        tagline: 'Nigerian & International Cards, Bank Transfer, USSD & Apple Pay',
        regionLabel: 'Nigeria & Worldwide',
        supportedCurrencies: ['NGN', 'USD', 'GBP'],
        connected: false,
        active: false,
        mode: 'test',
        merchantLabel: '',
        publicKey: '',
      },
      flutterwave: {
        id: 'flutterwave',
        name: 'Flutterwave',
        tagline: 'African Cards, Mobile Money, Bank Transfers & Multi-Currency',
        regionLabel: 'Africa & Global',
        supportedCurrencies: ['NGN', 'USD', 'GBP'],
        connected: false,
        active: false,
        mode: 'test',
        merchantLabel: '',
        publicKey: '',
      },
      stripe: {
        id: 'stripe',
        name: 'Stripe',
        tagline: 'Visa, Mastercard, Amex, Apple Pay & Google Pay',
        regionLabel: 'Worldwide (UK / US / EU)',
        supportedCurrencies: ['USD', 'GBP', 'NGN'],
        connected: false,
        active: false,
        mode: 'test',
        merchantLabel: '',
        publicKey: '',
      },
      paypal: {
        id: 'paypal',
        name: 'PayPal Express',
        tagline: 'Worldwide Buyer Protection, PayPal Balance & Cards',
        regionLabel: 'Worldwide',
        supportedCurrencies: ['USD', 'GBP'],
        connected: false,
        active: false,
        mode: 'test',
        merchantLabel: '',
        publicKey: '',
      },
      bank_transfer: {
        id: 'bank_transfer',
        name: 'Direct Bank Transfer',
        tagline: 'Instant Local Bank Transfer & International Wire',
        regionLabel: 'Nigeria & Worldwide',
        supportedCurrencies: ['NGN', 'USD', 'GBP'],
        connected: false,
        active: false,
        mode: 'live',
        merchantLabel: '',
        bankName: '',
        accountName: '',
        accountNumber: '',
        instructions: '',
      },
      cod: {
        id: 'cod',
        name: 'Cash on Delivery',
        tagline: 'Pay by Card or Cash upon Delivery in Lagos & Abuja',
        regionLabel: 'Nigeria Local Delivery',
        supportedCurrencies: ['NGN'],
        connected: false,
        active: false,
        mode: 'live',
        merchantLabel: '',
        instructions: '',
      },
    },
  },
  updatedAt: '2026-12-08T09:00:00.000Z',
};
