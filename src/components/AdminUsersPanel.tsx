import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  Search,
  ShoppingBag,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { RegisteredUser, StoreCurrency, StoreOrder } from '../types';
import { buildUserPurchaseSummaries } from '../utils/dailyEmailComposer';
import { getPaymentMethodLabel } from '../utils/inventoryLogic';
import {
  getCurrencyDisplayMeta,
  resolveUserEmailCurrency,
} from '../utils/locationCurrency';
import { GarmentVisual } from './GarmentVisual';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';

export function AdminUsersPanel() {
  const {
    registeredUsers,
    orders,
    products,
    storeSettings,
    formatStorePrice,
    updateRegisteredUserCurrency,
    deleteRegisteredUser,
    approveOrder,
    declineOrder,
    deleteOrder,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'buyers' | 'subscribers' | 'no_orders'>('all');
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<RegisteredUser | null>(null);
  const [pendingDeleteOrder, setPendingDeleteOrder] = useState<StoreOrder | null>(null);

  const summaries = useMemo(
    () => buildUserPurchaseSummaries(registeredUsers, orders),
    [registeredUsers, orders]
  );

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summaries.filter((entry) => {
      if (filterMode === 'buyers' && entry.orderCount === 0) return false;
      if (filterMode === 'subscribers' && !entry.user.subscribedToEmails) return false;
      if (filterMode === 'no_orders' && entry.orderCount > 0) return false;
      if (!q) return true;
      return (
        entry.user.name.toLowerCase().includes(q) ||
        entry.user.email.toLowerCase().includes(q) ||
        (entry.user.city || '').toLowerCase().includes(q) ||
        (entry.user.country || '').toLowerCase().includes(q)
      );
    });
  }, [filterMode, searchQuery, summaries]);

  const metrics = useMemo(() => {
    const buyers = summaries.filter((s) => s.orderCount > 0).length;
    const subscribers = summaries.filter((s) => s.user.subscribedToEmails).length;
    const totalSpend = summaries.reduce((acc, s) => acc + s.totalSpentUsd, 0);
    return {
      totalUsers: summaries.length,
      buyers,
      subscribers,
      totalSpend,
    };
  }, [summaries]);

  const handleConfirmDeleteUser = async () => {
    if (!pendingDeleteUser) return;
    const targetId = pendingDeleteUser.id;
    await deleteRegisteredUser(targetId);
    setPendingDeleteUser(null);
    if (expandedUserId === targetId) {
      setExpandedUserId(null);
    }
  };

  const handleConfirmDeleteOrder = async () => {
    if (!pendingDeleteOrder) return;
    await deleteOrder(pendingDeleteOrder.id);
    setPendingDeleteOrder(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Section Selector Bar */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Registered users workspace views"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { key: 'all', label: `All Accounts (${metrics.totalUsers})` },
              { key: 'buyers', label: `With Purchases (${metrics.buyers})` },
              { key: 'subscribers', label: `Email Subscribers (${metrics.subscribers})` },
              { key: 'no_orders', label: `No Orders Yet (${metrics.totalUsers - metrics.buyers})` },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterMode(tab.key)}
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
          Total Customer Spend: <strong className="text-[#0A0A0A]">{formatStorePrice(metrics.totalSpend)}</strong>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] p-5">
          <p className="text-sm font-medium text-[#475569]">Registered Users</p>
          <p className="font-display text-2xl font-bold text-[#0A0A0A] tabular-nums mt-2">
            {metrics.totalUsers}
          </p>
          <p className="text-xs text-[#64748B] mt-1">All active customer accounts</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] p-5">
          <p className="text-sm font-medium text-[#475569]">Customers With Purchases</p>
          <p className="font-display text-2xl font-bold text-[#1D4ED8] tabular-nums mt-2">
            {metrics.buyers}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Accounts with completed orders</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] p-5">
          <p className="text-sm font-medium text-[#475569]">Email List Recipients</p>
          <p className="font-display text-2xl font-bold text-[#0A0A0A] tabular-nums mt-2">
            {metrics.subscribers}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Eligible for authorized daily emails</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] p-5">
          <p className="text-sm font-medium text-[#475569]">Total Customer Spend</p>
          <p className="font-display text-2xl font-bold text-[#0A0A0A] tabular-nums mt-2">
            {formatStorePrice(metrics.totalSpend)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Combined value of member purchases</p>
        </div>
      </section>

      {/* Search & Users Ledger */}
      <section className="bg-white border border-[#E2E8F0]">
        <div className="p-5 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">
              Registered Users &amp; Purchase History
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              View every customer’s name, contact details, purchased items, and remove accounts anytime.
            </p>
          </div>

          <div className="relative min-w-[260px]">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, or city..."
              aria-label="Search registered users"
              className="w-full h-10 pl-10 pr-3.5 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Users Table */}
        {filteredSummaries.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" aria-hidden="true" />
            <p className="text-base font-medium text-[#0A0A0A]">No matching user accounts found</p>
            <p className="text-sm text-[#64748B] mt-1">
              New customers who sign up or place an order will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                  <th className="py-3.5 px-5">Customer Name &amp; Email</th>
                  <th className="py-3.5 px-4">Location &amp; Joined</th>
                  <th className="py-3.5 px-4">Purchases</th>
                  <th className="py-3.5 px-4 text-right">Total Spent</th>
                  <th className="py-3.5 px-4">Email Currency</th>
                  <th className="py-3.5 px-4">Email Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredSummaries.map((entry) => {
                  const isExpanded = expandedUserId === entry.user.id;
                  const currencyRes = resolveUserEmailCurrency({
                    user: entry.user,
                    orders,
                    fallbackCurrency: storeSettings.currency,
                  });
                  const currencyMeta = getCurrencyDisplayMeta(currencyRes.currency);
                  return (
                    <React.Fragment key={entry.user.id}>
                      <tr className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-4 px-5">
                          <p className="font-semibold text-[#0A0A0A]">{entry.user.name}</p>
                          <p className="text-xs font-mono text-[#475569] mt-0.5">
                            {entry.user.email}
                          </p>
                          {entry.user.phone && (
                            <p className="text-xs text-[#64748B] mt-0.5">{entry.user.phone}</p>
                          )}
                        </td>

                        <td className="py-4 px-4 text-[#334155]">
                          {entry.user.shippingAddress && (
                            <p className="text-xs font-medium text-[#0A0A0A] truncate max-w-[220px]">
                              {entry.user.shippingAddress}
                            </p>
                          )}
                          <p className="text-sm">
                            {entry.user.city
                              ? `${entry.user.city}${entry.user.country ? `, ${entry.user.country}` : ''}${entry.user.postalCode ? ` · ${entry.user.postalCode}` : ''}`
                              : entry.user.country || 'Not provided'}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            Joined {new Date(entry.user.createdAt).toLocaleDateString()}
                          </p>
                        </td>

                        <td className="py-4 px-4">
                          {entry.orderCount > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedUserId(isExpanded ? null : entry.user.id)
                              }
                              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 cursor-pointer"
                            >
                              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                              <span>
                                {entry.orderCount} {entry.orderCount === 1 ? 'order' : 'orders'} ({entry.totalItemsPurchased} {entry.totalItemsPurchased === 1 ? 'item' : 'items'})
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            <span className="text-sm text-[#64748B]">No purchases yet</span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-right font-mono font-semibold text-[#0A0A0A] tabular-nums">
                          {formatStorePrice(entry.totalSpentUsd)}
                        </td>

                        <td className="py-4 px-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <Globe
                                className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0"
                                aria-hidden="true"
                              />
                              <select
                                aria-label={`Email currency preference for ${entry.user.name}`}
                                value={entry.user.preferredCurrency ?? 'auto'}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  void updateRegisteredUserCurrency(
                                    entry.user.id,
                                    val === 'auto' ? null : (val as StoreCurrency)
                                  );
                                }}
                                className="h-7 px-2 border border-[#CBD5E1] bg-white text-xs font-mono font-semibold text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
                              >
                                <option value="auto">
                                  Auto ({currencyMeta.code} {currencyMeta.symbol})
                                </option>
                                <option value="NGN">NGN (₦)</option>
                                <option value="USD">USD ($)</option>
                                <option value="GBP">GBP (£)</option>
                              </select>
                            </div>
                            <p className="text-[11px] text-[#64748B]">{currencyRes.reason}</p>
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8]">
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            {entry.user.subscribedToEmails ? 'Subscribed' : 'Opted Out'}
                          </span>
                        </td>

                        <td className="py-4 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteUser(entry.user)}
                            aria-label={`Delete account for ${entry.user.name}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] bg-white text-xs font-medium text-[#0A0A0A] hover:border-[#DC2626] hover:text-[#DC2626] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete Account
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Purchase History Row */}
                      {isExpanded && entry.orders.length > 0 && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={7} className="px-6 py-5 border-t border-[#E2E8F0]">
                            <p className="text-sm font-semibold text-[#0A0A0A] mb-3">
                              Purchases by {entry.user.name}
                            </p>
                            <div className="space-y-3">
                              {entry.orders.map((order) => {
                                const isApproved =
                                  order.status === 'approved' ||
                                  order.status === 'packed' ||
                                  order.status === 'shipped' ||
                                  order.status === 'delivered';
                                const isDeclined = order.status === 'declined';
                                return (
                                  <div
                                    key={order.id}
                                    className="bg-white border border-[#E2E8F0] p-4 space-y-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] border-b border-[#F1F5F9] pb-2.5">
                                      <div className="flex flex-wrap items-center gap-3">
                                        <span className="font-mono font-semibold text-[#0A0A0A]">
                                          Order {order.orderNumber}
                                        </span>
                                        <span>·</span>
                                        <span>{new Date(order.createdAt).toLocaleString()}</span>
                                        <span>·</span>
                                        <span>{getPaymentMethodLabel(order.paymentMethod)}</span>
                                        {order.currency && (
                                          <>
                                            <span>·</span>
                                            <span className="font-mono font-semibold text-[#1D4ED8]">
                                              {order.currency}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium capitalize text-[#1D4ED8]">
                                          Status: {order.status}
                                        </span>
                                        <span className="font-mono font-semibold text-[#0A0A0A] tabular-nums">
                                          {formatStorePrice(order.total)}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={isApproved}
                                          onClick={() => approveOrder(order.id)}
                                          className={`h-7 px-2 text-[11px] font-semibold inline-flex items-center gap-1 border ${
                                            isApproved
                                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default'
                                              : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                                          }`}
                                        >
                                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                          {isApproved ? 'Approved' : 'Approve'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDeclined}
                                          onClick={() => declineOrder(order.id)}
                                          className={`h-7 px-2 text-[11px] font-semibold inline-flex items-center gap-1 border ${
                                            isDeclined
                                              ? 'border-amber-200 bg-amber-50 text-amber-800 cursor-default'
                                              : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-50 cursor-pointer'
                                          }`}
                                        >
                                          <XCircle className="w-3 h-3" aria-hidden="true" />
                                          {isDeclined ? 'Declined' : 'Decline'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setPendingDeleteOrder(order)}
                                          className="h-7 px-2 border border-red-200 bg-white text-[11px] font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                                          Delete
                                        </button>
                                      </div>
                                    </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {order.items.map((item, idx) => {
                                      const matchedProduct = products.find(
                                        (p) => p.id === item.productId
                                      );
                                      return (
                                        <div
                                          key={`${order.id}-${item.productId}-${idx}`}
                                          className="flex items-center gap-3"
                                        >
                                          <div className="w-11 h-14 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                                            {matchedProduct ? (
                                              <GarmentVisual
                                                product={matchedProduct}
                                                colorHex={matchedProduct.colors[0]?.hex}
                                                accentHex={matchedProduct.colors[0]?.accentHex}
                                                className="w-full h-full"
                                                compact
                                              />
                                            ) : null}
                                          </div>
                                          <div className="min-w-0">
                                            <p className="text-sm font-medium text-[#0A0A0A] truncate">
                                              {item.name}
                                            </p>
                                            <p className="text-xs text-[#475569]">
                                              Size {item.size} · Color {item.color} · Qty {item.quantity}
                                            </p>
                                            <p className="text-xs font-mono text-[#1D4ED8] tabular-nums mt-0.5">
                                              {formatStorePrice(item.unitPrice)} each
                                            </p>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TwoStepDeleteModal
        open={pendingDeleteUser !== null}
        itemLabel={
          pendingDeleteUser
            ? `customer account ${pendingDeleteUser.name} (${pendingDeleteUser.email})`
            : 'this user account'
        }
        stepOneHeadline={
          pendingDeleteUser
            ? `Are you sure you want to permanently delete ${pendingDeleteUser.name}’s account?`
            : 'Are you sure you want to delete this user account?'
        }
        stepOneDescription="This will permanently remove the customer profile from Belvaraw Raw Fashion Hub’s directory and email list. You will be asked for a final typed verification word on the next step."
        confirmButtonLabel="Permanently Delete Account"
        busyButtonLabel="Deleting Account..."
        onCancel={() => setPendingDeleteUser(null)}
        onConfirmDelete={handleConfirmDeleteUser}
      />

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
        stepOneDescription="This will permanently remove the order record from your Store Orders Ledger and cloud database. You will be asked for a final typed verification word on the next step."
        confirmButtonLabel="Permanently Delete Order"
        busyButtonLabel="Deleting Order..."
        onCancel={() => setPendingDeleteOrder(null)}
        onConfirmDelete={handleConfirmDeleteOrder}
      />
    </div>
  );
}
