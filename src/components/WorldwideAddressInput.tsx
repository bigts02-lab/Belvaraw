import React, { useEffect, useId, useRef, useState } from 'react';
import { Globe, Loader2, MapPin } from 'lucide-react';
import type { AddressSuggestion } from '../utils/addressAutocomplete';

interface WorldwideAddressInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion: (suggestion: AddressSuggestion) => void;
  placeholder?: string;
  hasError?: boolean;
}

/**
 * Live worldwide street-address autocomplete powered by OpenStreetMap via /api/address/suggest.
 * Suggests real addresses across all countries worldwide without requiring any paid API key.
 */
export function WorldwideAddressInput({
  id,
  value,
  onChange,
  onSelectSuggestion,
  placeholder = 'Start typing your street address anywhere in the world...',
  hasError = false,
}: WorldwideAddressInputProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextFetchRef = useRef(false);

  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const query = value.trim();
    if (query.length < 3) {
      setSuggestions([]);
      setLoading(false);
      setHasSearched(false);
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/address/suggest?q=${encodeURIComponent(query)}&limit=6`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setSuggestions([]);
          setHasSearched(true);
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          suggestions?: AddressSuggestion[];
        };
        const nextList = Array.isArray(data.suggestions) ? data.suggestions : [];
        setSuggestions(nextList);
        setHasSearched(true);
        setOpen(nextList.length > 0);
        setActiveIndex(nextList.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setSuggestions([]);
          setHasSearched(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const handlePick = (suggestion: AddressSuggestion) => {
    skipNextFetchRef.current = true;
    onSelectSuggestion(suggestion);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handlePick(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIndex >= 0 && suggestions[activeIndex]
              ? `${listboxId}-opt-${activeIndex}`
              : undefined
          }
          autoComplete="street-address"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (e.target.value.trim().length >= 3) {
              setOpen(true);
            }
          }}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full h-11 pl-3 pr-9 border text-sm focus:outline-none ${
            hasError
              ? 'border-red-500 focus:border-red-600'
              : 'border-[#D4D4D4] focus:border-[#111111]'
          }`}
        />
        <span
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#737373]"
          aria-hidden="true"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
          ) : (
            <Globe className="w-4 h-4" />
          )}
        </span>
      </div>

      {open && suggestions.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Worldwide address suggestions"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 bg-white border border-[#111111] shadow-xl max-h-64 overflow-y-auto divide-y divide-[#EFEFEF]"
        >
          {suggestions.map((item, idx) => {
            const isActive = idx === activeIndex;
            const secondaryParts = [item.city, item.state, item.postalCode, item.country]
              .filter(Boolean)
              .join(' · ');
            return (
              <li
                key={item.id}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isActive}
              >
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handlePick(item);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                    isActive ? 'bg-[#F5F5F5]' : 'bg-white hover:bg-[#FAFAFA]'
                  }`}
                >
                  <MapPin
                    className="w-4 h-4 text-[#111111] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[#111111] truncate">
                      {item.streetAddress}
                    </span>
                    <span className="block text-[11px] text-[#525252] truncate mt-0.5">
                      {secondaryParts || item.label}
                    </span>
                  </span>
                  {item.countryCode && (
                    <span className="shrink-0 text-[10px] font-mono uppercase tracking-[0.08em] px-1.5 py-0.5 bg-[#F4F4F5] border border-[#E4E4E7] text-[#3F3F46]">
                      {item.countryCode}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          <li className="px-3.5 py-1.5 bg-[#FAFAFA] text-[10px] text-[#737373] flex items-center justify-between">
            <span>Worldwide address lookup (all countries)</span>
            <span>OpenStreetMap</span>
          </li>
        </ul>
      )}

      {!open && !loading && hasSearched && value.trim().length >= 3 && suggestions.length === 0 && (
        <p className="text-[11px] text-[#737373] mt-1">
          No exact match found — you can enter your full street address manually.
        </p>
      )}
    </div>
  );
}
