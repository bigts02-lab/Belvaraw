export type SizeKey = 'S' | 'M' | 'L' | 'XL' | '2XL' | '3XL';

export type DepartmentKey = 'men' | 'women' | 'accessories';

export interface StoreCategoryItem {
  id: string;
  label: string;
  slug: string;
  department: DepartmentKey;
  hidden: boolean;
  order: number;
}

export type ProductCategory =
  | 'Featured'
  | 'Men'
  | 'Tops'
  | 'Bottoms'
  | 'Outerwear'
  | 'Tracksuits'
  | 'Women'
  | 'Bags'
  | 'Shoes'
  | 'Accessories'
  | (string & {});

export type GarmentArtworkType =
  | 'photo'
  | 'checkered_tee'
  | 'sweat_short'
  | 'knitted_jumper'
  | 'mesh_longsleeve'
  | 'croc_pants'
  | 'summer_scorch_tee'
  | 'sleeveless_tee'
  | 'reflective_tee'
  | 'mesh_hoodie'
  | 'quarter_zip_top'
  | 'quarter_zip_short'
  | 'denim_pants'
  | 'thermal_short'
  | 'female_top'
  | 'female_skirt'
  | 'active_set'
  | 'panel_cap'
  | 'logo_snapback'
  | 'bucket_hat'
  | 'rhinestone_denim_top'
  | 'rhinestone_denim_pants';

export interface ProductColorVariant {
  name: string;
  hex: string;
  accentHex?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  collection: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  costPrice: number;
  description: string;
  artworkType: GarmentArtworkType;
  images: string[];
  colors: ProductColorVariant[];
  sizes: SizeKey[];
  sizeStock: Record<SizeKey, number>;
  lowStockThreshold: number;
  featured: boolean;
  unitsSold: number;
  likesCount?: number;
  externalProductUrl?: string;
  updatedAt: string;
}

export interface CartItem {
  id: string; // productId::color::size
  productId: string;
  sku: string;
  name: string;
  price: number;
  color: string;
  colorHex: string;
  size: SizeKey;
  quantity: number;
  artworkType: GarmentArtworkType;
  image?: string;
}

export type OrderStatus =
  | 'processing'
  | 'approved'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'declined'
  | 'cancelled';

export interface OrderItemSummary {
  productId: string;
  sku: string;
  name: string;
  color: string;
  size: SizeKey;
  quantity: number;
  unitPrice: number;
  image?: string;
}

export type PaymentProviderId =
  | 'paystack'
  | 'flutterwave'
  | 'stripe'
  | 'paypal'
  | 'bank_transfer'
  | 'cod';

export type OrderPaymentMethod = PaymentProviderId | 'card';

export interface StoreOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country?: string;
  postalCode: string;
  trackingNumber?: string;
  paymentMethod: OrderPaymentMethod;
  items: OrderItemSummary[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  currency?: StoreCurrency;
  status: OrderStatus;
  createdAt: string;
}

export type ActivityType =
  | 'order_placed'
  | 'stock_adjusted'
  | 'low_stock_alert'
  | 'restock'
  | 'product_created'
  | 'order_status_updated'
  | 'quick_view_opened'
  | 'combo_added'
  | 'payment_updated'
  | 'category_updated'
  | 'user_deleted'
  | 'campaign_authorized'
  | 'campaign_reminder'
  | 'products_cleared'
  | 'order_approved'
  | 'order_declined'
  | 'order_deleted'
  | 'product_discounted'
  | 'auth_methods_updated'
  | 'review_added'
  | 'product_likes_updated';

export type ReviewScope = 'store' | 'product';

export interface StoreReview {
  id: string;
  scope: ReviewScope;
  productId?: string;
  authorName: string;
  location: string;
  rating: number;
  title?: string;
  comment: string;
  createdAt: string;
}

export interface StoreActivity {
  id: string;
  type: ActivityType;
  title: string;
  detail: string;
  actor: string;
  productId?: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  createdAt: string;
}

export interface LowStockAlertLog {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  recipientEmail: string;
  remainingStock: number;
  threshold: number;
  severity: 'LOW STOCK' | 'OUT OF STOCK';
  deliveryMode: 'smtp' | 'preview_queue' | 'smtp_error';
  subject: string;
  textPreview: string;
  triggerSource: 'checkout' | 'admin_adjustment' | 'manual_test';
  sentAt: string;
}

export interface AdminEmailNotificationLog {
  id: string;
  category: 'transaction' | 'activity' | 'low_stock' | 'test' | 'reminder';
  recipientEmail: string;
  subject: string;
  textPreview: string;
  actor: string;
  deliveryMode: 'smtp' | 'preview_queue' | 'smtp_error';
  sentAt: string;
}

export type AdminMailDirection = 'sent' | 'received';
export type AdminMailFolder = 'sent_to_admin' | 'sent_to_users' | 'received_admin';
export type AdminMailCategory =
  | 'daily_branded_preview'
  | 'daily_reminder'
  | 'daily_broadcast'
  | 'transaction'
  | 'activity'
  | 'low_stock'
  | 'inbound_inquiry'
  | 'admin_reply'
  | 'cart_added'
  | 'cart_discount'
  | 'test';

export interface AdminEmailRecord {
  id: string;
  direction: AdminMailDirection;
  folder: AdminMailFolder;
  category: AdminMailCategory;
  fromEmail: string;
  fromName?: string;
  toEmail: string;
  recipientCount?: number;
  subject: string;
  textBody: string;
  htmlBody?: string;
  deliveryMode: 'smtp' | 'preview_queue' | 'smtp_error' | 'inbound';
  status: 'delivered' | 'queued' | 'unread' | 'read' | 'failed';
  campaignId?: string;
  editionNumber?: number;
  createdAt: string;
}

export interface AlertSettings {
  recipientEmail: string;
  globalThreshold: number;
  autoSendEnabled: boolean;
  includeOutOfStock: boolean;
  notifyTransactions: boolean;
  notifyActivities: boolean;
  autoReminderEnabled?: boolean;
  reminderIntervalHours?: number;
  digestFrequency: 'instant' | 'hourly';
  updatedAt: string;
}

export type StoreCurrency = 'NGN' | 'USD' | 'GBP';

export interface CurrencyRates {
  USD: number;
  NGN: number;
  GBP: number;
}

export type SocialPlatformId =
  | 'instagram'
  | 'tiktok'
  | 'twitter'
  | 'facebook'
  | 'youtube'
  | 'whatsapp'
  | 'pinterest'
  | 'snapchat';

export interface SocialLinkEntry {
  enabled: boolean;
  url: string;
}

export type StoreSocialLinks = Partial<Record<SocialPlatformId, SocialLinkEntry>>;

export interface HeroVideoConfig {
  videoUrl: string;
  posterUrl?: string;
  eyebrow?: string;
  headline?: string;
  subtitle?: string;
  updatedAt?: string;
}

export interface StoreDiscountConfig {
  enabled: boolean;
  code: string;
  percentOff: number;
  label?: string;
  updatedAt?: string;
}

export type StoreAiTone = 'editorial' | 'warm' | 'concise';

export interface StoreAiConfig {
  enabled: boolean;
  tone: StoreAiTone;
  greeting: string;
  updatedAt?: string;
}

export interface StoreContactInfo {
  email: string;
  phone: string;
  whatsapp: string;
  studioAddress: string;
  cityCountry: string;
  businessHours: string;
  shippingOrigin: string;
  instagramHandle: string;
  twitterHandle: string;
  tiktokHandle: string;
  socialLinks?: StoreSocialLinks;
  websiteUrl?: string;
  noReply?: import('./utils/mailConfig').WebsiteNoReplyConfig;
  heroVideo?: HeroVideoConfig;
  storeDiscount?: StoreDiscountConfig;
  aiAssistant?: StoreAiConfig;
}

export interface PaymentProviderConfig {
  id: PaymentProviderId;
  name: string;
  tagline: string;
  regionLabel: string;
  supportedCurrencies: StoreCurrency[];
  connected: boolean;
  active: boolean;
  mode: 'test' | 'live';
  merchantLabel: string;
  publicKey?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  instructions?: string;
  connectedAt?: string;
}

export interface PaymentSettings {
  primaryProviderId: PaymentProviderId;
  providers: Record<PaymentProviderId, PaymentProviderConfig>;
  updatedAt: string;
}

export type AuthMethodKey = 'email_password' | 'email_code' | 'google';

export interface AuthMethodsConfig {
  emailPasswordEnabled: boolean;
  emailCodeEnabled: boolean;
  googleEnabled: boolean;
}

export interface CodeSessionUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: true;
  authMethod: 'code';
}

export interface StoreSettings {
  currency: StoreCurrency;
  exchangeRates: CurrencyRates;
  contact: StoreContactInfo;
  payments: PaymentSettings;
  categories: StoreCategoryItem[];
  authMethods?: AuthMethodsConfig;
  storeReviewsEnabled?: boolean;
  updatedAt: string;
}

export interface ComboSetDefinition {
  id: string;
  tabLabel: string;
  title: string;
  colorwayCaption: string;
  editorialImage: string;
  topProductId: string;
  bottomProductId: string;
}

export interface CheckoutFormState {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country: string;
  postalCode: string;
  paymentMethod: OrderPaymentMethod;
}

export interface SavedShippingInfo {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country: string;
  postalCode: string;
  updatedAt: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country: string;
  postalCode: string;
  isDefault: boolean;
  updatedAt: string;
}

export interface RegisteredUser {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone?: string;
  shippingAddress?: string;
  city?: string;
  country?: string;
  postalCode?: string;
  savedAddresses?: SavedAddress[];
  activeCartProductIds?: string[];
  preferredCurrency?: StoreCurrency;
  subscribedToEmails: boolean;
  source: 'signup' | 'checkout' | 'admin';
  createdAt: string;
  lastActiveAt?: string;
}

export type DailyEmailThemeKey =
  | 'editorial_drop'
  | 'bags_leather_edit'
  | 'footwear_runway'
  | 'archive_scarcity'
  | 'lookbook_pairing'
  | 'vip_best_sellers'
  | 'weekend_uniform'
  | 'fabric_craftsmanship'
  | 'seasonal_spotlight';

export interface CampaignLinkItem {
  label: string;
  url: string;
  category: 'product' | 'department' | 'service';
}

export interface DailyEmailCampaign {
  id: string;
  campaignDate: string; // YYYY-MM-DD
  editionNumber?: number; // 1, 2, or 3 in daily sequential batch
  themeKey: DailyEmailThemeKey;
  themeLabel: string;
  subject: string;
  preheader: string;
  status: 'pending_authorization' | 'authorized_sent' | 'archived';
  adminNotifiedEmail: string;
  adminNotifiedAt?: string;
  adminDeliveryMode: 'smtp' | 'preview_queue' | 'smtp_error' | 'not_sent';
  reminderCount?: number;
  lastReminderAt?: string;
  authorizedBy?: string;
  authorizedAt?: string;
  recipientCount: number;
  recipientEmails?: string[];
  currencyBreakdown?: Partial<Record<StoreCurrency, number>>;
  featuredProductIds: string[];
  productSetNumber?: number;
  totalProductSets?: number;
  linkCount: number;
  links: CampaignLinkItem[];
  htmlBody: string;
  textBody: string;
  createdAt: string;
}
