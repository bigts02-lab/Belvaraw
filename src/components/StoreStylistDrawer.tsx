import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { Product } from '../types';
import {
  normalizeStoreAiConfig,
  sanitizeCatalogForStylist,
} from '../utils/geminiStoreLogic';
import { BelvarawLogo } from './BelvarawLogo';
import { GarmentVisual } from './GarmentVisual';

interface StoreStylistDrawerProps {
  open: boolean;
  focusedProduct?: Product | null;
  onClose: () => void;
  onOpenProduct: (product: Product) => void;
}

interface StylistMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedProductIds?: string[];
  followUpPrompts?: string[];
}

const DEFAULT_STARTER_PROMPTS = [
  'Suggest a bold evening look from the live catalog',
  'What are your standout leather bags or outerwear pieces?',
  'Help me pick a versatile everyday outfit',
];

export function StoreStylistDrawer({
  open,
  focusedProduct,
  onClose,
  onOpenProduct,
}: StoreStylistDrawerProps) {
  const { products, storeSettings, formatStorePrice } = useStore();
  const aiConfig = useMemo(
    () => normalizeStoreAiConfig(storeSettings.contact.aiAssistant),
    [storeSettings.contact.aiAssistant]
  );

  const [messages, setMessages] = useState<StylistMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(open);

  // Escape key closes drawer
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 160);
    }
  }, [open]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const starterPrompts = useMemo(() => {
    if (focusedProduct) {
      return [
        `How should I style ${focusedProduct.name}?`,
        `What pieces pair well with ${focusedProduct.name}?`,
        'Suggest another standout piece from the archive',
      ];
    }
    return DEFAULT_STARTER_PROMPTS;
  }, [focusedProduct]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    const userMsg: StylistMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const catalogPayload = sanitizeCatalogForStylist(products, formatStorePrice, 36);
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await fetch('/api/ai/stylist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          catalog: catalogPayload,
          tone: aiConfig.tone,
          focusedProductName: focusedProduct?.name || '',
          storeCity: storeSettings.contact.cityCountry || 'Lagos, Nigeria',
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        recommendedProductIds?: string[];
        followUpPrompts?: string[];
        error?: string;
      };

      if (!res.ok || !data.ok || !data.reply) {
        setErrorMsg(
          data.error ||
            'Style Advisor could not respond right now. Please try again in a moment.'
        );
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
          recommendedProductIds: Array.isArray(data.recommendedProductIds)
            ? data.recommendedProductIds
            : [],
          followUpPrompts: Array.isArray(data.followUpPrompts) ? data.followUpPrompts : [],
        },
      ]);
    } catch {
      setErrorMsg('Network error reaching the Style Advisor. Please check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Belvaraw AI Style Advisor"
      data-testid="store-stylist-drawer"
    >
      <div
        className="fixed inset-0 bg-black/55 animate-rfh-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-[440px] bg-white h-full flex flex-col shadow-2xl border-l border-[#111111]/15 animate-rfh-slide-right">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0A0A0A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <BelvarawLogo size="sm" tone="light" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.22em] uppercase text-[#F5D06B] flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>Belvaraw Style Advisor</span>
              </p>
              <p className="text-xs text-white/75 truncate mt-0.5">
                Curated styling &amp; live catalog guidance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                aria-label="Reset conversation"
                title="Start fresh conversation"
                className="w-8 h-8 inline-flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Style Advisor"
              data-testid="store-stylist-close"
              className="w-8 h-8 inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Conversation Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-5 bg-[#FAFAFA]">
          {/* Welcome Message */}
          <div className="bg-white border border-[#E5E5E5] p-4 space-y-3">
            <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373]">
              Atelier Concierge
            </p>
            <p className="text-sm text-[#111111] leading-relaxed">{aiConfig.greeting}</p>
            {focusedProduct && (
              <p className="text-[11px] font-mono text-[#525252] pt-2 border-t border-[#EFEFEF]">
                Viewing: <strong className="text-[#111111]">{focusedProduct.name}</strong> (
                {formatStorePrice(focusedProduct.price)})
              </p>
            )}
          </div>

          {/* Starter Prompts */}
          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#737373] px-0.5">
                Quick Requests
              </p>
              <div className="space-y-2">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    disabled={sending}
                    className="w-full text-left px-3.5 py-2.5 bg-white border border-[#E5E5E5] hover:border-[#111111] text-xs text-[#111111] flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>{prompt}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#737373] shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Messages */}
          {messages.map((msg) => {
            const matchedProducts = (msg.recommendedProductIds || [])
              .map((id) => productMap.get(id))
              .filter((p): p is Product => Boolean(p));

            return (
              <div
                key={msg.id}
                data-testid={
                  msg.role === 'assistant'
                    ? 'store-stylist-assistant-msg'
                    : 'store-stylist-user-msg'
                }
                className={`space-y-2.5 ${msg.role === 'user' ? 'flex flex-col items-end' : ''}`}
              >
                <div
                  className={`max-w-[92%] px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#111111] text-white'
                      : 'bg-white border border-[#E5E5E5] text-[#111111]'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Clickable Live Recommended Products */}
                {msg.role === 'assistant' && matchedProducts.length > 0 && (
                  <div className="w-full space-y-2">
                    <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#737373]">
                      Recommended From Archive
                    </p>
                    <div className="space-y-2">
                      {matchedProducts.map((prod) => (
                        <button
                          key={prod.id}
                          type="button"
                          data-testid={`stylist-rec-product-${prod.id}`}
                          onClick={() => {
                            onClose();
                            onOpenProduct(prod);
                          }}
                          className="w-full bg-white border border-[#E5E5E5] hover:border-[#111111] p-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
                        >
                          <div className="w-14 h-16 bg-[#F3F3F3] shrink-0 overflow-hidden relative">
                            {prod.images[0] ? (
                              <img
                                src={prod.images[0]}
                                alt={prod.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <GarmentVisual
                                product={prod}
                                colorHex={prod.colors[0]?.hex || '#111111'}
                                accentHex={prod.colors[0]?.accentHex}
                                compact
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] uppercase tracking-[0.16em] text-[#737373]">
                              {prod.category}
                            </p>
                            <p className="text-xs font-semibold text-[#111111] truncate mt-0.5">
                              {prod.name}
                            </p>
                            <p className="text-xs font-mono text-[#111111] tabular-nums mt-1">
                              {formatStorePrice(prod.price)}
                            </p>
                          </div>
                          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#111111] inline-flex items-center gap-1 shrink-0 pr-1">
                            <span>View</span>
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Follow-Up Prompts */}
                {msg.role === 'assistant' &&
                  msg.followUpPrompts &&
                  msg.followUpPrompts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.followUpPrompts.map((followUp) => (
                        <button
                          key={followUp}
                          type="button"
                          onClick={() => void sendPrompt(followUp)}
                          disabled={sending}
                          className="px-2.5 py-1.5 bg-white border border-[#D4D4D4] hover:border-[#111111] text-[11px] text-[#333333] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {followUp}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            );
          })}

          {sending && (
            <div className="bg-white border border-[#E5E5E5] px-4 py-3 inline-flex items-center gap-2.5 text-xs text-[#525252]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#111111]" aria-hidden="true" />
              <span>Curating recommendations...</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              data-testid="store-stylist-error"
              className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="p-4 bg-white border-t border-[#EAEAEA] flex items-center gap-2 shrink-0"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about outfits, sizing, or pieces..."
            aria-label="Ask the Belvaraw Style Advisor"
            data-testid="store-stylist-input"
            maxLength={500}
            disabled={sending}
            className="flex-1 h-11 px-3.5 border border-[#D4D4D4] text-xs text-[#111111] placeholder:text-[#8A8A8A] focus:outline-none focus:border-[#111111] disabled:bg-[#F5F5F5]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send styling question"
            data-testid="store-stylist-send"
            className="h-11 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.14em] uppercase hover:bg-[#2A2A2A] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </aside>
    </div>
  );
}
