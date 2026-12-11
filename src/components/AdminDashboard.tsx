import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Github,
  Heart,
  Inbox,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Settings,
  ShoppingBag,
  Sparkles,
  Tags,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { OrderStatus, Product, StoreOrder } from '../types';
import {
  getActivePaymentProviders,
  getPaymentMethodLabel,
  getPrimaryActiveProvider,
} from '../utils/inventoryLogic';
import { AdminAlertsPanel } from './AdminAlertsPanel';
import { AdminCategoriesPanel } from './AdminCategoriesPanel';
import { AdminEmailCampaignsPanel } from './AdminEmailCampaignsPanel';
import { AdminGitHubGuidePanel } from './AdminGitHubGuidePanel';
import { AdminInventoryPanel } from './AdminInventoryPanel';
import { AdminQuickDropPanel } from './AdminQuickDropPanel';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';
import { AdminMailArchivePanel } from './AdminMailArchivePanel';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { AdminReviewsPanel } from './AdminReviewsPanel';
import { AdminStoreSettingsPanel } from './AdminStoreSettingsPanel';
import { AdminUsersPanel } from './AdminUsersPanel';
import type { AuthModalMode } from './AuthModal';
import { BelvarawLogo } from './BelvarawLogo';
import { GarmentVisual } from './GarmentVisual';

export type AdminTab =
  | 'overview'
  | 'quick-drop'
  | 'inventory'
  | 'categories'
  | 'orders'
  | 'reviews'
  | 'users'
  | 'campaigns'
  | 'mail'
  | 'activity'
  | 'payments'
  | 'alerts'
  | 'store-ai'
  | 'github'
  | 'settings';

type AdminMenuGroupId = 'dashboard' | 'catalog' | 'customers' | 'finance' | 'configuration';

interface AdminSubMenuItem {
  key: AdminTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface AdminMenuGroup {
  id: AdminMenuGroupId;
  label: string;
  items: AdminSubMenuItem[];
}

interface AdminDashboardProps {
  onReturnToStore: () => void;
  onOpenAuth?: (mode?: AuthModalMode) => void;
  onOpenStoreReviewsPage?: () => void;
  onOpenProduct?: (product: Product) => void;
}

const ORDER_STATUSES: OrderStatus[] = [
  'processing',
  'approved',
  'packed',
  'shipped',
  'delivered',
  'declined',
  'cancelled',
];

const ADMIN_MENU_GROUPS: AdminMenuGroup[] = [
  {
    id: 'dashboard',
    label: 'Overview & Activity',
    items: [
      {
        key: 'overview',
        label: 'Analytics Overview',
        description: 'Live revenue, inventory balance, and top-selling products.',
        icon: BarChart3,
      },
      {
        key: 'activity',
        label: 'Store Activity',
        description: 'Real-time record of customer orders, account changes, and inventory updates.',
        icon: Activity,
      },
    ],
  },
  {
    id: 'catalog',
    label: 'Catalog & Orders',
    items: [
      {
        key: 'quick-drop',
        label: 'Quick Drop Product',
        description: 'Add multiple products with +, review every queued item, and publish them together.',
        icon: Upload,
      },
      {
        key: 'inventory',
        label: 'Inventory & Images',
        description: 'View product photos, adjust sizes, prices, stock levels, and publish new drops.',
        icon: Box,
      },
      {
        key: 'categories',
        label: 'Store Categories',
        description: 'View, add, hide, and remove storefront navigation categories.',
        icon: Tags,
      },
      {
        key: 'orders',
        label: 'Orders Ledger',
        description: 'Review customer orders, product photos, and update fulfillment status.',
        icon: ShoppingBag,
      },
      {
        key: 'reviews',
        label: 'Reviews & Likes',
        description: 'Generate store & product reviews and add likes to products.',
        icon: Heart,
      },
    ],
  },
  {
    id: 'customers',
    label: 'Users & Branded Mail',
    items: [
      {
        key: 'users',
        label: 'Registered Users',
        description: 'See every registered customer, inspect their purchases, or delete user accounts.',
        icon: Users,
      },
      {
        key: 'campaigns',
        label: 'Daily Branded Emails',
        description: 'Review up to 3 daily image-backed emails sent sequentially to admin, send reminders, and authorize broadcast to all users.',
        icon: Mail,
      },
      {
        key: 'mail',
        label: 'Sent & Received Mail',
        description: 'Inspect all emails sent to admin, broadcasts sent to users, and received customer inbox inquiries.',
        icon: Inbox,
      },
    ],
  },
  {
    id: 'finance',
    label: 'Payments & Notifications',
    items: [
      {
        key: 'payments',
        label: 'Payment Methods',
        description: 'Connect and verify Paystack, Flutterwave, Stripe, PayPal, Bank Transfer, or Cash on Delivery.',
        icon: CreditCard,
      },
      {
        key: 'alerts',
        label: 'Notifications & Email',
        description: 'Set, change, or delete the admin email that receives transaction, activity, and low-stock mail.',
        icon: Bell,
      },
    ],
  },
  {
    id: 'configuration',
    label: 'Store Settings',
    items: [
      {
        key: 'store-ai',
        label: 'Store AI',
        description: 'Manage Belvaraw Store AI, storefront Style Advisor voice, and run live connection checks.',
        icon: Sparkles,
      },
      {
        key: 'github',
        label: 'GitHub Connect',
        description: 'Copy your GitHub OAuth callback URLs, follow the setup guide, and import products from GitHub.',
        icon: Github,
      },
      {
        key: 'settings',
        label: 'Currency & Contact',
        description: 'Manage NGN, USD, and GBP pricing and studio contact details.',
        icon: Settings,
      },
    ],
  },
];

function resolveInitialAdminTab(): AdminTab {
  if (typeof window === 'undefined') return 'overview';
  const seg = window.location.pathname.toLowerCase().replace(/^\/admin\/?/, '').split('/')[0];
  const validTabs: AdminTab[] = [
    'overview',
    'quick-drop',
    'inventory',
    'categories',
    'orders',
    'reviews',
    'users',
    'campaigns',
    'mail',
    'activity',
    'payments',
    'alerts',
    'store-ai',
    'github',
    'settings',
  ];
  return validTabs.includes(seg as AdminTab) ? (seg as AdminTab) : 'overview';
}

export function AdminDashboard({
  onReturnToStore,
  onOpenAuth,
  onOpenStoreReviewsPage,
  onOpenProduct,
}: AdminDashboardProps) {
  const {
    products,
    analytics,
    orders,
    registeredUsers,
    emailCampaigns,
    emailRecords,
    activities,
    alertLogs,
    storeSettings,
    displayCurrency,
    user,
    isAdminCloudSynced,
    formatStorePrice,
    updateOrderStatus,
    approveOrder,
    declineOrder,
    deleteOrder,
    restockProduct,
    signInAdmin,
    signOutAdmin,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>(resolveInitialAdminTab);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  useBodyScrollLock(adminMenuOpen);
  const [expandedGroups, setExpandedGroups] = useState<Record<AdminMenuGroupId, boolean>>({
    dashboard: true,
    catalog: true,
    customers: true,
    finance: true,
    configuration: true,
  });
  const [overviewSection, setOverviewSection] = useState<'kpis' | 'charts' | 'attention'>('kpis');
  const [orderStatusTab, setOrderStatusTab] = useState<
    'all' | 'pending' | 'active' | 'completed' | 'declined'
  >('all');
  const [pendingDeleteOrder, setPendingDeleteOrder] = useState<StoreOrder | null>(null);
  const [activityFilter, setActivityFilter] = useState<'all' | 'orders' | 'inventory' | 'alerts'>('all');

  const pendingCampaigns = useMemo(
    () => emailCampaigns.filter((c) => c.status === 'pending_authorization'),
    [emailCampaigns]
  );
  const unreadReceivedMail = useMemo(
    () =>
      emailRecords.filter((r) => r.folder === 'received_admin' && r.status === 'unread').length,
    [emailRecords]
  );

  const activePaymentProviders = useMemo(
    () => getActivePaymentProviders(storeSettings.payments),
    [storeSettings.payments]
  );
  const primaryActivePayment = useMemo(
    () => getPrimaryActiveProvider(storeSettings.payments),
    [storeSettings.payments]
  );

  const navigateAdminPage = (tab: AdminTab) => {
    setActiveTab(tab);
    setAdminMenuOpen(false);
    const targetPath = tab === 'overview' ? '/admin' : `/admin/${tab}`;
    try {
      if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {
      // Ignore pushState errors in restricted frames
    }
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Ignore scroll errors
    }
  };

  useEffect(() => {
    if (!adminMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAdminMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adminMenuOpen]);

  const toggleGroup = (groupId: AdminMenuGroupId) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const activeMeta = useMemo(() => {
    for (const group of ADMIN_MENU_GROUPS) {
      const found = group.items.find((i) => i.key === activeTab);
      if (found) return { groupLabel: group.label, item: found };
    }
    return {
      groupLabel: ADMIN_MENU_GROUPS[0].label,
      item: ADMIN_MENU_GROUPS[0].items[0],
    };
  }, [activeTab]);

  const orderCounts = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'processing').length;
    const active = orders.filter((o) => o.status === 'approved' || o.status === 'packed').length;
    const completed = orders.filter((o) => o.status === 'shipped' || o.status === 'delivered').length;
    const declined = orders.filter((o) => o.status === 'declined' || o.status === 'cancelled').length;
    return { all: orders.length, pending, active, completed, declined };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (orderStatusTab === 'all') return orders;
    if (orderStatusTab === 'pending') {
      return orders.filter((o) => o.status === 'processing');
    }
    if (orderStatusTab === 'active') {
      return orders.filter((o) => o.status === 'approved' || o.status === 'packed');
    }
    if (orderStatusTab === 'completed') {
      return orders.filter((o) => o.status === 'shipped' || o.status === 'delivered');
    }
    return orders.filter((o) => o.status === 'declined' || o.status === 'cancelled');
  }, [orders, orderStatusTab]);

  const filteredOrdersValue = useMemo(
    () => filteredOrders.reduce((sum, o) => sum + o.total, 0),
    [filteredOrders]
  );

  const activityCounts = useMemo(() => {
    const orderEvents = activities.filter(
      (a) =>
        a.type === 'order_placed' ||
        a.type === 'order_status_updated' ||
        a.type === 'order_approved' ||
        a.type === 'order_declined' ||
        a.type === 'order_deleted'
    ).length;
    const inventoryEvents = activities.filter(
      (a) => a.type === 'stock_adjusted' || a.type === 'restock' || a.type === 'product_created'
    ).length;
    const alertEvents = activities.filter((a) => a.type === 'low_stock_alert').length;
    return {
      all: activities.length,
      orders: orderEvents,
      inventory: inventoryEvents,
      alerts: alertEvents,
    };
  }, [activities]);

  const filteredActivities = activities.filter((act) => {
    if (activityFilter === 'all') return true;
    if (activityFilter === 'orders') {
      return (
        act.type === 'order_placed' ||
        act.type === 'order_status_updated' ||
        act.type === 'order_approved' ||
        act.type === 'order_declined' ||
        act.type === 'order_deleted'
      );
    }
    if (activityFilter === 'inventory') {
      return act.type === 'stock_adjusted' || act.type === 'restock' || act.type === 'product_created';
    }
    return act.type === 'low_stock_alert';
  });

  const renderMenuGroups = () => (
    <div className="space-y-3">
      {ADMIN_MENU_GROUPS.map((group) => {
        const isOpen = expandedGroups[group.id];
        return (
          <div key={group.id} className="border-b border-white/10 pb-2.5 last:border-b-0">
            <button
              type="button"
              onClick={() => toggleGroup(group.id)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
            >
              <span>{group.label}</span>
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            {isOpen && (
              <div className="mt-1 space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      data-testid={`admin-nav-${item.key}`}
                      onClick={() => navigateAdminPage(item.key)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D4ED8] text-white'
                          : 'text-[#E2E8F0] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </span>

                      {item.key === 'users' && (
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            active ? 'text-white/90' : 'text-[#93C5FD]'
                          }`}
                        >
                          {registeredUsers.length}
                        </span>
                      )}

                      {item.key === 'campaigns' && pendingCampaigns.length > 0 && (
                        <span
                          aria-label={`${pendingCampaigns.length} pending authorization`}
                          className={`px-1.5 py-0.5 rounded font-mono text-xs font-semibold tabular-nums shrink-0 ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-[#1D4ED8]/25 text-[#93C5FD]'
                          }`}
                        >
                          {pendingCampaigns.length}
                        </span>
                      )}

                      {item.key === 'mail' && (
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-xs font-semibold tabular-nums shrink-0 ${
                            unreadReceivedMail > 0
                              ? active
                                ? 'bg-white/20 text-white'
                                : 'bg-[#1D4ED8] text-white'
                              : active
                              ? 'text-white/85'
                              : 'text-[#94A3B8]'
                          }`}
                        >
                          {unreadReceivedMail > 0 ? `${unreadReceivedMail} new` : emailRecords.length}
                        </span>
                      )}

                      {item.key === 'categories' && (
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            active ? 'text-white/85' : 'text-[#94A3B8]'
                          }`}
                        >
                          {storeSettings.categories.filter((c) => !c.hidden).length}/{storeSettings.categories.length}
                        </span>
                      )}

                      {item.key === 'alerts' && analytics.attentionQueue.length > 0 && (
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            active ? 'text-white' : 'text-[#93C5FD]'
                          }`}
                        >
                          {analytics.attentionQueue.length}
                        </span>
                      )}

                      {item.key === 'payments' && (
                        <span
                          className={`text-xs font-medium shrink-0 ${
                            primaryActivePayment
                              ? active
                                ? 'text-white'
                                : 'text-[#93C5FD]'
                              : 'text-[#CBD5E1]'
                          }`}
                        >
                          {primaryActivePayment ? 'Active' : 'Setup'}
                        </span>
                      )}

                      {item.key === 'store-ai' && (
                        <span
                          className={`text-xs font-medium shrink-0 ${
                            storeSettings.contact.aiAssistant?.enabled !== false
                              ? active
                                ? 'text-white'
                                : 'text-[#93C5FD]'
                              : 'text-[#94A3B8]'
                          }`}
                        >
                          {storeSettings.contact.aiAssistant?.enabled !== false ? 'On' : 'Paused'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0A0A0A] flex flex-col lg:flex-row">
      {/* Desktop Persistent Sidebar — Crisp Black, White & Blue */}
      <aside className="hidden lg:flex w-[272px] sticky top-0 h-screen bg-[#0A0A0A] text-white border-r border-[#1E293B] shrink-0 flex-col">
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <span className="inline-flex items-center gap-2.5 font-display text-sm font-bold tracking-[0.22em] uppercase text-white truncate">
            <BelvarawLogo size="xs" tone="light" />
            <span>BELVARAW</span>
          </span>
          <span className="text-xs font-mono font-semibold text-[#60A5FA]">
            {displayCurrency}
          </span>
        </div>

        <nav aria-label="Admin sidebar navigation" className="p-3 overflow-y-auto flex-1">
          {renderMenuGroups()}
        </nav>

        <div className="p-4 border-t border-white/10">
          <button
            type="button"
            onClick={onReturnToStore}
            className="w-full h-10 px-4 border border-white/25 text-sm font-medium text-white hover:bg-[#1D4ED8] hover:border-[#1D4ED8] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Storefront
          </button>
        </div>
      </aside>

      {/* Slide-Out Admin Menu Drawer */}
      {adminMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/55 animate-rfh-fade-in"
            onClick={() => setAdminMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-[340px] bg-[#0A0A0A] text-white h-full flex flex-col shadow-2xl border-r border-white/15 animate-rfh-slide-left">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
              <span className="font-display text-base font-bold text-white">
                Admin Navigation
              </span>
              <button
                type="button"
                onClick={() => setAdminMenuOpen(false)}
                aria-label="Close admin menu"
                className="w-9 h-9 inline-flex items-center justify-center text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 pt-4">
              <button
                type="button"
                onClick={() => navigateAdminPage('payments')}
                className="w-full p-3.5 border border-[#1D4ED8] bg-[#1E3A8A]/40 text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#93C5FD]">
                    {primaryActivePayment ? 'Payment Connected & Active' : 'Payment Setup Needed'}
                  </p>
                  <p className="text-sm text-white truncate mt-0.5">
                    {primaryActivePayment
                      ? `${primaryActivePayment.name} (${activePaymentProviders.length} active)`
                      : 'Connect Paystack, Stripe, Bank or COD'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0 text-[#93C5FD]" />
              </button>
            </div>

            <nav aria-label="Admin drawer navigation" className="p-4 overflow-y-auto flex-1">
              {renderMenuGroups()}
            </nav>

            <div className="p-4 border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAdminMenuOpen(false);
                  onReturnToStore();
                }}
                className="w-full h-10 px-4 bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Storefront
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Admin Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean White Top Header */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-8 flex items-center justify-between gap-3 sm:gap-6 shrink-0 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setAdminMenuOpen(true)}
              aria-label="Open admin menu"
              aria-expanded={adminMenuOpen}
              className="inline-flex items-center gap-2 h-9 px-3.5 border border-[#CBD5E1] text-[#0A0A0A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-sm font-medium leading-none">Menu</span>
            </button>

            <div className="min-w-0">
              <p className="text-sm text-[#475569] truncate">
                <span className="hidden sm:inline">Admin / {activeMeta.groupLabel} / </span>
                <span className="text-[#0A0A0A] font-semibold">{activeMeta.item.label}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Quick Drop Product Shortcut */}
            {activeTab !== 'quick-drop' && (
              <button
                type="button"
                onClick={() => navigateAdminPage('quick-drop')}
                data-testid="admin-header-quick-drop-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#0A0A0A] text-white text-xs sm:text-sm font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Quick Drop</span>
              </button>
            )}

            {/* Live Payment Status Button */}
            <button
              type="button"
              onClick={() => navigateAdminPage('payments')}
              className={`hidden md:inline-flex items-center gap-2 h-9 px-3.5 border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                primaryActivePayment
                  ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                  : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0A0A0A] hover:border-[#1D4ED8]'
              }`}
            >
              {primaryActivePayment ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  <span>Payment Active: {primaryActivePayment.name}</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  <span>Setup Payment Method</span>
                </>
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-3">
                <span className="hidden xl:inline text-sm text-[#475569]">
                  {user.email} · {isAdminCloudSynced ? 'Cloud Synced' : 'Local Mode'}
                </span>
                <button
                  type="button"
                  onClick={signOutAdmin}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[#CBD5E1] text-sm font-medium text-[#0A0A0A] hover:border-[#0A0A0A] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => (onOpenAuth ? onOpenAuth('signin') : signInAdmin())}
                className="inline-flex items-center gap-2 h-9 px-4 bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Admin Sign In</span>
              </button>
            )}
          </div>
        </header>

        {/* Clean Sub-Page Title Bar (All Navigation Kept Inside Sidebar & Slide-Out Menu) */}
        <div className="bg-white border-b border-[#E2E8F0] px-4 sm:px-8 py-4">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0A0A0A]">
                {activeMeta.item.label}
              </h1>
              <p className="text-sm text-[#475569] mt-0.5">{activeMeta.item.description}</p>
            </div>
            <p className="text-xs text-[#64748B] shrink-0">
              {activeMeta.groupLabel} · Use Menu to switch pages
            </p>
          </div>
        </div>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Pending Daily Branded Email Authorization Banner */}
          {pendingCampaigns.length > 0 && activeTab !== 'campaigns' && (
            <div className="bg-[#EFF6FF] border border-[#93C5FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm">
                  <p className="font-semibold text-[#0A0A0A]">
                    Today’s Daily Branded Email is Ready for Your Authorization
                  </p>
                  <p className="text-[#334155] mt-0.5">
                    {pendingCampaigns[0].themeLabel} has been composed with vital product details and links
                    {pendingCampaigns[0].adminNotifiedEmail
                      ? ` and previewed to ${pendingCampaigns[0].adminNotifiedEmail}.`
                      : '.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateAdminPage('campaigns')}
                className="h-9 px-4 bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
              >
                Review &amp; Authorize Email
              </button>
            </div>
          )}

          {/* OVERVIEW & REAL-TIME INVENTORY ANALYTICS PAGE */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Top Workspace Section Selector Bar */}
              <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Overview workspace sections"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { id: 'kpis', label: '1. KPIs & Store Status' },
                      { id: 'charts', label: '2. Sales Chart & Top Sellers' },
                      {
                        id: 'attention',
                        label: `3. Low-Stock Queue & Activity (${analytics.attentionQueue.length})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = overviewSection === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setOverviewSection(tab.id)}
                        className={`h-9 px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer border ${
                          active
                            ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs font-mono text-[#475569] tabular-nums">
                  Revenue: <strong className="text-[#0A0A0A]">{formatStorePrice(analytics.grossRevenue)}</strong> ·{' '}
                  {analytics.orderCount} active orders
                </div>
              </div>

              {overviewSection === 'kpis' && (
                <div className="space-y-5">
                  {/* Payment Status Summary Notice on Overview */}
                  <div className="p-4 bg-white border border-[#CBD5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-sm text-[#0A0A0A]">
                      {primaryActivePayment ? (
                        <CheckCircle2 className="w-5 h-5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {primaryActivePayment ? (
                          <>
                            <strong>Payment Method Active:</strong> {primaryActivePayment.name} (
                            {primaryActivePayment.mode} mode) · {activePaymentProviders.length} active
                            provider{activePaymentProviders.length === 1 ? '' : 's'} accepting checkout
                            payments.
                          </>
                        ) : (
                          <>
                            <strong>No Payment Gateway Connected Yet:</strong> Connect your real API key
                            in Payment Methods so shoppers can complete checkout.
                          </>
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateAdminPage('payments')}
                      className="text-sm font-semibold text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 shrink-0 cursor-pointer"
                    >
                      Manage Payment Methods
                    </button>
                  </div>

                  {/* GitHub Callback URL & Connection Guide Notice on Overview */}
                  <div className="p-4 bg-white border border-[#CBD5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-sm text-[#0A0A0A]">
                      <Github className="w-5 h-5 text-[#0A0A0A] shrink-0" aria-hidden="true" />
                      <span>
                        <strong>GitHub Product Sync &amp; OAuth Callback:</strong> Copy your exact GitHub
                        OAuth callback URLs, or follow the 5-step guide to sign in and import products.
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="overview-github-guide-btn"
                      onClick={() => navigateAdminPage('github')}
                      className="text-sm font-semibold text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 shrink-0 cursor-pointer"
                    >
                      Copy Callback URL &amp; Setup Guide
                    </button>
                  </div>

                  {/* 4-Column KPI Strip */}
                  <section
                    aria-label="Store performance metrics"
                    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
                  >
                    <div className="bg-white border border-[#E2E8F0] p-5">
                      <p className="text-sm font-medium text-[#475569]">
                        Gross Store Revenue ({displayCurrency})
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0A0A0A]">
                        {formatStorePrice(analytics.grossRevenue)}
                      </p>
                      <p className="mt-1.5 text-xs text-[#475569] tabular-nums">
                        {analytics.orderCount} active orders · Avg {formatStorePrice(analytics.avgOrderValue)}
                      </p>
                    </div>

                    <div className="bg-white border border-[#E2E8F0] p-5">
                      <p className="text-sm font-medium text-[#475569]">Inventory Units On Hand</p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0A0A0A]">
                        {analytics.totalUnitsInStock.toLocaleString()}
                      </p>
                      <p className="mt-1.5 text-xs text-[#475569] tabular-nums">
                        Retail value {formatStorePrice(analytics.inventoryRetailValue)}
                      </p>
                    </div>

                    <div className="bg-white border border-[#E2E8F0] p-5">
                      <p className="text-sm font-medium text-[#475569]">Registered Users</p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1D4ED8]">
                        {registeredUsers.length}
                      </p>
                      <p className="mt-1.5 text-xs text-[#475569] tabular-nums">
                        {analytics.sellThroughRate}% catalog sell-through · {analytics.healthyCount} healthy SKUs
                      </p>
                    </div>

                    <div className="bg-white border border-[#E2E8F0] p-5">
                      <p className="text-sm font-medium text-[#475569]">Low &amp; Sold-Out Stock</p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#DC2626]">
                        {analytics.lowStockCount + analytics.outOfStockCount}
                      </p>
                      <p className="mt-1.5 text-xs text-[#475569] tabular-nums">
                        {analytics.outOfStockCount} sold out · {alertLogs.length} email alerts logged
                      </p>
                    </div>
                  </section>
                </div>
              )}

              {/* Charts Row */}
              {overviewSection === 'charts' && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E2E8F0] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                        Real-Time Stock vs Units Sold by Category
                      </h2>
                      <p className="text-sm text-[#475569] mt-0.5">
                        Live inventory balance across active Belvaraw Raw Fashion Hub categories
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-medium text-[#334155]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 bg-[#0A0A0A] inline-block" aria-hidden="true" />
                        In Stock
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 bg-[#2563EB] inline-block" aria-hidden="true" />
                        Units Sold
                      </span>
                    </div>
                  </div>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={analytics.categoryBreakdown}
                        margin={{ top: 4, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="category"
                          tick={{ fill: '#334155', fontSize: 12 }}
                          axisLine={{ stroke: '#CBD5E1' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: '#475569', fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #CBD5E1',
                            borderRadius: 0,
                            fontSize: 13,
                          }}
                        />
                        <Bar dataKey="unitsInStock" name="In Stock" fill="#0A0A0A" />
                        <Bar dataKey="unitsSold" name="Units Sold" fill="#2563EB" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E2E8F0] p-6">
                  <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                    Top Selling Products
                  </h2>
                  <p className="text-sm text-[#475569] mt-0.5 mb-5">
                    Ranked by cumulative gross sales value
                  </p>
                  <div className="divide-y divide-[#E2E8F0]">
                    {analytics.topSellingProducts.map((item) => {
                      const matchedProduct = products.find((p) => p.id === item.id);
                      return (
                        <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {matchedProduct && (
                              <div className="w-10 h-12 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                                <GarmentVisual
                                  product={matchedProduct}
                                  colorHex={matchedProduct.colors[0]?.hex}
                                  accentHex={matchedProduct.colors[0]?.accentHex}
                                  className="w-full h-full"
                                  compact
                                />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#0A0A0A] truncate">
                                {item.name}
                              </p>
                              <p className="text-xs font-mono text-[#64748B]">
                                {item.sku} · {item.unitsSold} sold · {item.stockRemaining} left
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-mono font-semibold tabular-nums text-[#1D4ED8] shrink-0">
                            {formatStorePrice(item.revenue)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
              )}

              {/* Bottom Split: Low-Stock Attention Queue + Live Activity Stream */}
              {overviewSection === 'attention' && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E2E8F0]">
                  <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                        Low-Stock &amp; Sold-Out Attention Queue
                      </h2>
                      <p className="text-sm text-[#475569] mt-0.5">
                        Products requiring immediate restocking
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateAdminPage('alerts')}
                      className="text-sm font-medium text-[#1D4ED8] underline underline-offset-4 hover:text-[#1E40AF] cursor-pointer"
                    >
                      Notification Settings
                    </button>
                  </div>

                  {analytics.attentionQueue.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#475569]">
                      All SKUs are above configured stock thresholds.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {analytics.attentionQueue.slice(0, 6).map((entry) => (
                        <div
                          key={entry.product.id}
                          className="px-6 py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-12 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                              <GarmentVisual
                                product={entry.product}
                                colorHex={entry.product.colors[0]?.hex}
                                accentHex={entry.product.colors[0]?.accentHex}
                                className="w-full h-full"
                                compact
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                                {entry.product.name}
                              </p>
                              <p className="text-xs font-mono text-[#64748B]">
                                {entry.product.sku} · {entry.totalStock} remaining (threshold {entry.threshold})
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-xs font-semibold ${
                                entry.status === 'out_of_stock' ? 'text-[#DC2626]' : 'text-[#1D4ED8]'
                              }`}
                            >
                              {entry.status === 'out_of_stock' ? 'Sold Out' : 'Low Stock'}
                            </span>
                            <button
                              type="button"
                              onClick={() => restockProduct(entry.product.id, 5)}
                              className="px-3.5 py-2 bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] transition-colors cursor-pointer"
                            >
                              Restock +30
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E2E8F0]">
                  <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                      Recent Store Activity
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigateAdminPage('activity')}
                      className="text-sm font-medium text-[#1D4ED8] underline underline-offset-4 hover:text-[#1E40AF] cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2E8F0] max-h-[380px] overflow-y-auto">
                    {activities.slice(0, 8).map((act) => (
                      <div key={act.id} className="px-6 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-[#0A0A0A]">{act.title}</p>
                          <span className="text-xs font-mono text-[#64748B] shrink-0">
                            {new Date(act.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569] mt-1 leading-relaxed">{act.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
              )}
            </div>
          )}

          {/* QUICK DROP PRODUCT PAGE */}
          {activeTab === 'quick-drop' && (
            <AdminQuickDropPanel
              onOpenProduct={onOpenProduct}
              onOpenInventory={() => navigateAdminPage('inventory')}
            />
          )}

          {/* INVENTORY CONTROL PAGE */}
          {activeTab === 'inventory' && (
            <AdminInventoryPanel
              onOpenQuickDrop={() => navigateAdminPage('quick-drop')}
            />
          )}

          {/* CATEGORIES MANAGEMENT PAGE */}
          {activeTab === 'categories' && <AdminCategoriesPanel />}

          {/* REGISTERED USERS & PURCHASES PAGE */}
          {activeTab === 'users' && <AdminUsersPanel />}

          {/* DAILY BRANDED EMAIL STUDIO PAGE */}
          {activeTab === 'campaigns' && <AdminEmailCampaignsPanel />}

          {/* SENT & RECEIVED MAIL ARCHIVE PAGE */}
          {activeTab === 'mail' && <AdminMailArchivePanel />}

          {/* ORDERS MANAGEMENT PAGE */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* Top Workspace Section Selector Bar */}
              <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Orders ledger views"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { id: 'all', label: `All Orders (${orderCounts.all})` },
                      { id: 'pending', label: `Pending Review (${orderCounts.pending})` },
                      { id: 'active', label: `Approved & Packed (${orderCounts.active})` },
                      { id: 'completed', label: `Shipped & Delivered (${orderCounts.completed})` },
                      { id: 'declined', label: `Declined & Cancelled (${orderCounts.declined})` },
                    ] as const
                  ).map((tab) => {
                    const active = orderStatusTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setOrderStatusTab(tab.id)}
                        className={`h-9 px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer border ${
                          active
                            ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs font-mono text-[#475569] tabular-nums">
                  View Value: <strong className="text-[#0A0A0A]">{formatStorePrice(filteredOrdersValue)}</strong> ·{' '}
                  {filteredOrders.length} showing
                </div>
              </div>

              <section className="bg-white border border-[#E2E8F0] overflow-x-auto">
                <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                    Store Orders Ledger
                  </h2>
                  <span className="text-sm font-mono text-[#475569] tabular-nums">
                    {filteredOrders.length} of {orders.length} orders
                  </span>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="p-12 text-center text-sm text-[#475569]">
                    {orders.length === 0
                      ? 'No storefront orders have been placed yet.'
                      : 'No orders match this fulfillment status filter.'}
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse min-w-[980px]">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                        <th className="py-3.5 px-5">Order #</th>
                        <th className="py-3.5 px-4">Customer &amp; Shipping</th>
                        <th className="py-3.5 px-4">Items</th>
                        <th className="py-3.5 px-4">Payment</th>
                        <th className="py-3.5 px-4 text-right">Total</th>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-5 text-right">Review &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-sm">
                      {filteredOrders.map((order) => {
                        const isApproved =
                          order.status === 'approved' ||
                          order.status === 'packed' ||
                          order.status === 'shipped' ||
                          order.status === 'delivered';
                        const isDeclined = order.status === 'declined';
                        return (
                          <tr key={order.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3.5 px-5 font-mono font-semibold text-[#0A0A0A] whitespace-nowrap">
                              <div>{order.orderNumber}</div>
                              <span
                                className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.06em] border ${
                                  order.status === 'approved' || order.status === 'delivered'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : order.status === 'declined' || order.status === 'cancelled'
                                      ? 'bg-red-50 text-red-700 border-red-200'
                                      : 'bg-slate-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                {order.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-medium text-[#0A0A0A]">{order.customerName}</p>
                              <p className="text-xs text-[#64748B]">
                                {order.shippingAddress ? `${order.shippingAddress}, ` : ''}
                                {order.city}
                                {order.country ? `, ${order.country}` : ''}
                                {order.postalCode ? ` ${order.postalCode}` : ''}
                              </p>
                              <p className="text-[11px] font-mono text-[#64748B]">
                                {order.customerEmail}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-[#334155]">
                              <div className="flex items-center gap-2.5">
                                {(() => {
                                  const firstProduct = products.find(
                                    (p) => p.id === order.items[0]?.productId
                                  );
                                  if (!firstProduct) return null;
                                  return (
                                    <div className="w-9 h-11 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                                      <GarmentVisual
                                        product={firstProduct}
                                        colorHex={firstProduct.colors[0]?.hex}
                                        accentHex={firstProduct.colors[0]?.accentHex}
                                        className="w-full h-full"
                                        compact
                                      />
                                    </div>
                                  );
                                })()}
                                <span>
                                  {order.items
                                    .map((i) => `${i.name} (${i.size}×${i.quantity})`)
                                    .join(', ')}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-[#475569]">
                              {getPaymentMethodLabel(order.paymentMethod)}
                            </td>
                            <td className="py-3.5 px-4 font-mono font-semibold tabular-nums text-right text-[#1D4ED8] whitespace-nowrap">
                              {formatStorePrice(order.total)}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] whitespace-nowrap">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isApproved}
                                  onClick={() => approveOrder(order.id)}
                                  aria-label={`Approve order ${order.orderNumber}`}
                                  className={`h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
                                    isApproved
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default'
                                      : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {isApproved ? 'Approved' : 'Approve'}
                                </button>

                                <button
                                  type="button"
                                  disabled={isDeclined}
                                  onClick={() => declineOrder(order.id)}
                                  aria-label={`Decline order ${order.orderNumber}`}
                                  className={`h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
                                    isDeclined
                                      ? 'border-amber-200 bg-amber-50 text-amber-800 cursor-default'
                                      : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-50 hover:border-amber-500 cursor-pointer'
                                  }`}
                                >
                                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  {isDeclined ? 'Declined' : 'Decline'}
                                </button>

                                <select
                                  aria-label={`Order status for ${order.orderNumber}`}
                                  value={order.status}
                                  onChange={(e) =>
                                    updateOrderStatus(order.id, e.target.value as OrderStatus)
                                  }
                                  className="h-8 px-2 border border-[#CBD5E1] bg-white text-xs capitalize text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                                >
                                  {ORDER_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteOrder(order)}
                                  aria-label={`Delete order ${order.orderNumber}`}
                                  className="h-8 px-2.5 border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 hover:border-red-400 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>

              <TwoStepDeleteModal
                open={pendingDeleteOrder !== null}
                itemLabel={
                  pendingDeleteOrder
                    ? `order #${pendingDeleteOrder.orderNumber} (${pendingDeleteOrder.customerName})`
                    : 'this order'
                }
                stepOneHeadline={
                  pendingDeleteOrder
                    ? `Are you sure you want to permanently delete Order #${pendingDeleteOrder.orderNumber}?`
                    : 'Are you sure you want to delete this order?'
                }
                stepOneDescription="This will permanently remove the order record from your Store Orders Ledger and cloud database. You will be asked for a final typed verification word on the next step before anything is deleted."
                confirmButtonLabel="Permanently Delete Order"
                busyButtonLabel="Deleting Order..."
                onCancel={() => setPendingDeleteOrder(null)}
                onConfirmDelete={async () => {
                  if (!pendingDeleteOrder) return;
                  await deleteOrder(pendingDeleteOrder.id);
                  setPendingDeleteOrder(null);
                }}
              />
            </div>
          )}

          {/* LIVE ACTIVITY STREAM PAGE */}
          {activeTab === 'activity' && (
            <section className="space-y-6">
              {/* Top Workspace Section Selector Bar */}
              <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Store activity event filters"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { key: 'all', label: `All Events (${activityCounts.all})` },
                      { key: 'orders', label: `Orders (${activityCounts.orders})` },
                      { key: 'inventory', label: `Inventory Edits (${activityCounts.inventory})` },
                      { key: 'alerts', label: `Email Alerts (${activityCounts.alerts})` },
                    ] as const
                  ).map((tab) => {
                    const active = activityFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActivityFilter(tab.key)}
                        className={`h-9 px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer border ${
                          active
                            ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs font-mono text-[#475569] tabular-nums">
                  Showing <strong className="text-[#0A0A0A]">{filteredActivities.length}</strong> of {activities.length} events
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                {filteredActivities.length === 0 ? (
                  <div className="p-12 text-center text-sm text-[#475569]">
                    No store events recorded in this category yet.
                  </div>
                ) : (
                  filteredActivities.map((act) => (
                    <div
                      key={act.id}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0A0A0A]">{act.title}</p>
                        <p className="text-sm text-[#475569] mt-1">{act.detail}</p>
                      </div>
                      <div className="text-xs font-mono text-[#64748B] shrink-0 sm:text-right">
                        <p>{act.actor}</p>
                        <p>{new Date(act.createdAt).toLocaleString()}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* REVIEWS & PRODUCT LIKES MANAGEMENT PAGE */}
          {activeTab === 'reviews' && (
            <AdminReviewsPanel onOpenStoreReviewsPage={onOpenStoreReviewsPage} />
          )}

          {/* PAYMENT METHODS SETUP PAGE */}
          {activeTab === 'payments' && <AdminPaymentsPanel onOpenAuth={onOpenAuth} />}

          {/* ADMIN NOTIFICATION EMAIL & LOW-STOCK ALERTS PAGE */}
          {activeTab === 'alerts' && <AdminAlertsPanel />}

          {/* STORE AI & GEMINI FEATURES PAGE */}
          {activeTab === 'store-ai' && (
            <AdminStoreSettingsPanel
              initialSection="ai"
              standaloneAiView
              onOpenQuickDrop={() => navigateAdminPage('quick-drop')}
            />
          )}

          {/* GITHUB CONNECT, CALLBACK URLS & SETUP GUIDE PAGE */}
          {activeTab === 'github' && <AdminGitHubGuidePanel />}

          {/* STORE CURRENCY & CONTACT SETTINGS PAGE */}
          {activeTab === 'settings' && (
            <AdminStoreSettingsPanel
              onOpenQuickDrop={() => navigateAdminPage('quick-drop')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
