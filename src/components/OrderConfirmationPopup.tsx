import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MapPin,
  Package,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { StoreOrder } from '../types';
import { getPaymentMethodLabel } from '../utils/inventoryLogic';

interface OrderConfirmationPopupProps {
  order: StoreOrder | null;
  onClose: () => void;
  onViewInAccount: (orderId: string) => void;
  onTrackOrder: (trackingCode: string) => void;
}

export function OrderConfirmationPopup({
  order,
  onClose,
  onViewInAccount,
  onTrackOrder,
}: OrderConfirmationPopupProps) {
  const { formatStorePrice } = useStore();
  const [copiedField, setCopiedField] = useState<'order' | 'tracking' | null>(null);

  useBodyScrollLock(Boolean(order));

  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const handleCopy = async (value: string, field: 'order' | 'tracking') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-confirmed-title"
      data-testid="purchase-confirmation-popup"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] animate-rfh-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[540px] bg-white border border-[#E5E5E5] shadow-2xl animate-rfh-modal-pop overflow-hidden">
        {/* Top Accent Header */}
        <div className="px-6 py-5 bg-[#111111] text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0 animate-rfh-check-pop">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-white/70">
                Belvaraw Raw Fashion Hub · Purchase Confirmed
              </p>
              <h2
                id="purchase-confirmed-title"
                className="font-display text-lg sm:text-xl font-semibold text-white mt-0.5"
              >
                Thank you, {order.customerName}
              </h2>
              <p className="text-xs text-white/75 mt-1">
                Your order is live in your account and a confirmation email has been sent to{' '}
                <span className="font-mono text-white">{order.customerEmail}</span>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close purchase confirmation popup"
            className="w-8 h-8 inline-flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto overscroll-contain">
          {/* Order Number & Tracking Number Callout Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 border border-[#E5E5E5] bg-[#FAFAFA] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#737373]">
                  Order Number
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(order.orderNumber, 'order')}
                  aria-label={`Copy order number ${order.orderNumber}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#111111] hover:underline cursor-pointer"
                >
                  {copiedField === 'order' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <p
                data-testid="popup-order-number"
                className="font-mono text-base font-bold text-[#111111] tabular-nums"
              >
                {order.orderNumber}
              </p>
              <p className="text-[11px] text-[#525252]">
                Status: <span className="font-semibold text-[#111111] capitalize">{order.status}</span>
              </p>
            </div>

            <div className="p-4 border border-[#111111] bg-[#FAFAFA] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#525252]">
                  Tracking Number
                </span>
                {order.trackingNumber && (
                  <button
                    type="button"
                    onClick={() => handleCopy(order.trackingNumber!, 'tracking')}
                    aria-label={`Copy tracking number ${order.trackingNumber}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#111111] hover:underline cursor-pointer"
                  >
                    {copiedField === 'tracking' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <p
                data-testid="popup-tracking-number"
                className="font-mono text-base font-bold text-[#111111] tabular-nums break-all"
              >
                {order.trackingNumber || 'Assigned at Dispatch'}
              </p>
              <p className="text-[11px] text-[#525252]">Worldwide Express Dispatch</p>
            </div>
          </div>

          {/* Live Fulfillment Stage Preview */}
          <div className="p-4 border border-[#EAEAEA] bg-white space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111111] inline-flex items-center gap-2">
                <Package className="w-3.5 h-3.5 text-[#525252]" aria-hidden="true" />
                Order Progress
              </span>
              <span className="text-[#525252] text-[11px]">
                Updates live in your Account Dashboard
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
              <div className="h-1.5 bg-[#111111]" />
              <div className="h-1.5 bg-[#E5E5E5]" />
              <div className="h-1.5 bg-[#E5E5E5]" />
              <div className="h-1.5 bg-[#E5E5E5]" />
              <div className="h-1.5 bg-[#E5E5E5]" />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#737373]">
              <span className="font-semibold text-[#111111]">Received</span>
              <span>Approved</span>
              <span>Packed</span>
              <span>Shipped</span>
              <span>Delivered</span>
            </div>
          </div>

          {/* Purchased Items & Destination */}
          <div className="space-y-3 text-xs">
            <div className="divide-y divide-[#F0F0F0] border-t border-b border-[#EFEFEF]">
              {order.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#111111] truncate">{item.name}</p>
                    <p className="text-[#737373]">
                      {item.color} · Size {item.size} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-mono font-medium text-[#111111] tabular-nums shrink-0">
                    {formatStorePrice(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-sm font-semibold text-[#111111]">
              <span>Total ({getPaymentMethodLabel(order.paymentMethod)})</span>
              <span className="tabular-nums">{formatStorePrice(order.total)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-[11px] text-[#525252]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#737373]" aria-hidden="true" />
                {[order.shippingAddress, order.city, order.country, order.postalCode]
                  .filter(Boolean)
                  .join(', ')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#737373]" aria-hidden="true" />
                Receipt emailed to {order.customerEmail}
              </span>
            </div>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onViewInAccount(order.id)}
              className="h-11 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.12em] uppercase hover:bg-[#2A2A2A] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>View in My Account</span>
            </button>
            <button
              type="button"
              onClick={() => onTrackOrder(order.trackingNumber || order.orderNumber)}
              className="h-11 px-4 border border-[#111111] bg-white text-[#111111] text-xs font-medium tracking-[0.12em] uppercase hover:bg-[#F5F5F5] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Track Shipment</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
