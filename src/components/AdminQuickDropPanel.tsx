import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product, ProductCategory, SizeKey, StoreCurrency } from '../types';
import {
  ALL_SIZES,
  calculateProductTotalStock,
  convertToBaseUsd,
  formatCurrency,
  getCurrencySymbol,
} from '../utils/inventoryLogic';
import {
  QUICK_DROP_MAX_FIRESTORE_IMAGE_BYTES,
  QUICK_DROP_MAX_IMAGES,
  QUICK_DROP_SAMPLE_TEXT,
  computeSafeImageCompressionProfile,
  estimateDataUrlsByteSize,
  parseQuickDropProductText,
} from '../utils/quickDropParser';
import { compressImageFileToDataUrl, sanitizeOptionalProductUrl } from '../utils/reviewsLogic';
import { GarmentVisual } from './GarmentVisual';

const BASE_CATEGORIES: ProductCategory[] = [
  'Outerwear',
  'Tops',
  'Bottoms',
  'Tracksuits',
  'Men',
  'Women',
  'Bags',
  'Shoes',
  'Accessories',
];

const CURRENCY_OPTIONS: StoreCurrency[] = ['NGN', 'USD', 'GBP'];

interface AdminQuickDropPanelProps {
  onOpenProduct?: (product: Product) => void;
  onOpenInventory?: () => void;
}

interface EditableOverrides {
  name?: string;
  priceInput?: string;
  currency?: StoreCurrency;
  category?: ProductCategory;
  collection?: string;
  sku?: string;
  colorName?: string;
  colorHex?: string;
  accentHex?: string;
  description?: string;
  externalProductUrl?: string;
  sizeStock?: Record<SizeKey, number>;
  lowStockThreshold?: number;
  featured?: boolean;
}

export function AdminQuickDropPanel({
  onOpenProduct,
  onOpenInventory,
}: AdminQuickDropPanelProps) {
  const { products, storeSettings, displayCurrency, formatStorePrice, createProduct } = useStore();

  const [rawText, setRawText] = useState('');
  const [overrides, setOverrides] = useState<EditableOverrides>({});
  const [images, setImages] = useState<string[]>([]);
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);

  const [isDraggingText, setIsDraggingText] = useState(false);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageNotice, setImageNotice] = useState('');

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [lastPublished, setLastPublished] = useState<Product | null>(null);
  const [sessionPublished, setSessionPublished] = useState<Product[]>([]);

  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const publishedBannerRef = useRef<HTMLElement | null>(null);

  const categoryChoices = useMemo(() => {
    const set = new Set<string>(BASE_CATEGORIES);
    for (const cat of storeSettings.categories) {
      if (!cat.hidden && cat.slug) set.add(cat.slug);
    }
    return Array.from(set);
  }, [storeSettings.categories]);

  const parsed = useMemo(
    () =>
      parseQuickDropProductText(rawText, {
        defaultCurrency: storeSettings.currency,
        exchangeRates: storeSettings.exchangeRates,
        existingProducts: products,
        managedCategories: storeSettings.categories,
      }),
    [rawText, storeSettings.currency, storeSettings.exchangeRates, products, storeSettings.categories]
  );

  // Merge live auto-parsed values with any manual overrides made by the admin
  const effectiveName = overrides.name ?? parsed.name;
  const effectiveCurrency = overrides.currency ?? parsed.detectedCurrency;
  const effectivePriceInput =
    overrides.priceInput !== undefined
      ? overrides.priceInput
      : parsed.priceAmount !== null
      ? String(parsed.priceAmount)
      : '';
  const effectiveCategory = overrides.category ?? parsed.category;
  const effectiveCollection = overrides.collection ?? parsed.collection;
  const effectiveSku = overrides.sku ?? parsed.sku;
  const effectiveColorName = overrides.colorName ?? parsed.colorName;
  const effectiveColorHex = overrides.colorHex ?? parsed.colorHex;
  const effectiveAccentHex = overrides.accentHex ?? parsed.accentHex;
  const effectiveDescription = overrides.description ?? parsed.description;
  const effectiveExternalLink = overrides.externalProductUrl ?? parsed.externalProductUrl;
  const effectiveSizeStock = overrides.sizeStock ?? parsed.sizeStock;
  const effectiveThreshold = overrides.lowStockThreshold ?? parsed.lowStockThreshold;
  const effectiveFeatured = overrides.featured ?? true;

  const parsedNumericPrice = useMemo(() => {
    const cleaned = effectivePriceInput.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const val = Number(cleaned);
    return Number.isFinite(val) && val > 0 ? val : null;
  }, [effectivePriceInput]);

  const effectiveBasePriceUsd = useMemo(() => {
    if (parsedNumericPrice === null) return 0;
    const usd = convertToBaseUsd(
      parsedNumericPrice,
      effectiveCurrency,
      storeSettings.exchangeRates
    );
    return Math.max(0, Math.min(1_000_000, Number(usd.toFixed(2))));
  }, [parsedNumericPrice, effectiveCurrency, storeSettings.exchangeRates]);

  const totalUnits = useMemo(
    () => calculateProductTotalStock(effectiveSizeStock),
    [effectiveSizeStock]
  );

  const linkValidation = useMemo(
    () => sanitizeOptionalProductUrl(effectiveExternalLink),
    [effectiveExternalLink]
  );

  const missingRequirements = useMemo(() => {
    const items: string[] = [];
    if (!effectiveName.trim()) items.push('Product name is required.');
    if (parsedNumericPrice === null || effectiveBasePriceUsd <= 0) {
      items.push('Retail price must be greater than zero.');
    }
    if (!effectiveSku.trim()) items.push('SKU is required.');
    if (effectiveExternalLink.trim() && !linkValidation.ok) {
      items.push(linkValidation.error || 'Product link must start with https:// or http://.');
    }
    return items;
  }, [
    effectiveName,
    parsedNumericPrice,
    effectiveBasePriceUsd,
    effectiveSku,
    effectiveExternalLink,
    linkValidation,
  ]);

  const canPublish = missingRequirements.length === 0 && !uploadingImages && !publishing;

  const previewProduct: Product = useMemo(
    () => ({
      id: 'preview-quick-drop',
      sku: (effectiveSku || 'BLV-NEW-001').toUpperCase(),
      name: (effectiveName || 'UNTITLED PRODUCT').toUpperCase(),
      category: effectiveCategory || 'Outerwear',
      collection: effectiveCollection || 'Signature 26',
      price: effectiveBasePriceUsd,
      costPrice: Number((effectiveBasePriceUsd * 0.38).toFixed(2)),
      description:
        effectiveDescription ||
        'Paste your product copy on the left to preview how it appears across the live storefront.',
      artworkType:
        images.length > 0
          ? 'photo'
          : effectiveCategory === 'Accessories'
          ? 'panel_cap'
          : effectiveCategory === 'Bottoms'
          ? 'denim_pants'
          : effectiveCategory === 'Women'
          ? 'female_top'
          : 'checkered_tee',
      images,
      colors: [
        {
          name: effectiveColorName || 'Obsidian',
          hex: effectiveColorHex || '#141414',
          accentHex: effectiveAccentHex || '#F4F4F5',
        },
      ],
      sizes: ALL_SIZES,
      sizeStock: effectiveSizeStock,
      lowStockThreshold: effectiveThreshold,
      featured: effectiveFeatured,
      unitsSold: 0,
      likesCount: 0,
      updatedAt: new Date().toISOString(),
    }),
    [
      effectiveSku,
      effectiveName,
      effectiveCategory,
      effectiveCollection,
      effectiveBasePriceUsd,
      effectiveDescription,
      images,
      effectiveColorName,
      effectiveColorHex,
      effectiveAccentHex,
      effectiveSizeStock,
      effectiveThreshold,
      effectiveFeatured,
    ]
  );

  const handleRawTextChange = (nextText: string) => {
    setRawText(nextText);
    // Clear manual overrides when pasting a fresh block into an empty box so auto-parse drives cleanly
    if (!rawText.trim() && nextText.trim()) {
      setOverrides({});
    }
    setPublishError('');
  };

  const handleLoadSample = () => {
    setRawText(QUICK_DROP_SAMPLE_TEXT);
    setOverrides({});
    setPublishError('');
  };

  const handleClearAll = () => {
    setRawText('');
    setOverrides({});
    setImages([]);
    setPreviewSlideIndex(0);
    setImageNotice('');
    setPublishError('');
    textAreaRef.current?.focus();
  };

  const processImageFiles = useCallback(
    async (incomingFiles: File[]) => {
      const imageFiles = incomingFiles.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        setImageNotice('Only image files (JPG, PNG, WebP) can be added to the product gallery.');
        return;
      }

      const remainingSlots = Math.max(0, QUICK_DROP_MAX_IMAGES - images.length);
      if (remainingSlots === 0) {
        setImageNotice(`Maximum ${QUICK_DROP_MAX_IMAGES} photos reached. Remove one to add more.`);
        return;
      }

      const toProcess = imageFiles.slice(0, remainingSlots);
      const targetTotalCount = images.length + toProcess.length;
      const profile = computeSafeImageCompressionProfile(targetTotalCount);

      setUploadingImages(true);
      setImageNotice('');
      try {
        const encoded: string[] = [];
        let runningBytes = estimateDataUrlsByteSize(images);
        let skippedForSize = 0;

        for (const file of toProcess) {
          let dataUrl = await compressImageFileToDataUrl(
            file,
            profile.maxDimension,
            profile.quality
          );
          if (runningBytes + dataUrl.length > QUICK_DROP_MAX_FIRESTORE_IMAGE_BYTES) {
            // Re-compress more compactly so multi-photo drops remain within cloud document limits
            dataUrl = await compressImageFileToDataUrl(file, 540, 0.58);
          }
          if (runningBytes + dataUrl.length > QUICK_DROP_MAX_FIRESTORE_IMAGE_BYTES) {
            skippedForSize += 1;
            continue;
          }
          runningBytes += dataUrl.length;
          encoded.push(dataUrl);
        }

        if (encoded.length > 0) {
          setImages((prev) => [...prev, ...encoded].slice(0, QUICK_DROP_MAX_IMAGES));
        }

        if (skippedForSize > 0) {
          setImageNotice(
            `Added ${encoded.length} photo${encoded.length === 1 ? '' : 's'}. Skipped ${skippedForSize} very dense file${skippedForSize === 1 ? '' : 's'} to keep cloud sync fast and under the 1 MB limit.`
          );
        } else if (imageFiles.length > remainingSlots) {
          setImageNotice(
            `Added ${encoded.length} photo${encoded.length === 1 ? '' : 's'} (gallery capped at ${QUICK_DROP_MAX_IMAGES} photos).`
          );
        }
      } catch (err) {
        setImageNotice(
          err instanceof Error ? err.message : 'Unable to process one of the selected photos.'
        );
      } finally {
        setUploadingImages(false);
      }
    },
    [images]
  );

  const handleImageInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length > 0) {
      await processImageFiles(files);
    }
  };

  const handleTextAreaDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingText(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    const textFile = files.find(
      (f) =>
        f.type.startsWith('text/') ||
        /\.(txt|md|json|csv)$/i.test(f.name)
    );
    const droppedImages = files.filter((f) => f.type.startsWith('image/'));

    if (textFile) {
      try {
        const content = await textFile.text();
        setRawText(content);
        setOverrides({});
        setPublishError('');
      } catch {
        setPublishError('Could not read the dropped text file.');
      }
    }

    if (droppedImages.length > 0) {
      await processImageFiles(droppedImages);
    }
  };

  const handleImageDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImages(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    const textFile = files.find(
      (f) => f.type.startsWith('text/') || /\.(txt|md)$/i.test(f.name)
    );
    const droppedImages = files.filter((f) => f.type.startsWith('image/'));

    if (textFile && !rawText.trim()) {
      try {
        const content = await textFile.text();
        setRawText(content);
        setOverrides({});
      } catch {
        // ignore text read error during image drop
      }
    }
    if (droppedImages.length > 0) {
      await processImageFiles(droppedImages);
    }
  };

  const handlePasteAnywhere = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const clipboardFiles = Array.from(e.clipboardData.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (clipboardFiles.length > 0) {
      e.preventDefault();
      await processImageFiles(clipboardFiles);
    }
  };

  const handleSetCoverImage = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      return [picked, ...next];
    });
    setPreviewSlideIndex(0);
  };

  const handleMoveImage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
    setPreviewSlideIndex(target);
  };

  const handleRemoveImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setPreviewSlideIndex((cur) => Math.max(0, Math.min(cur, images.length - 2)));
  };

  const handleSizeStockChange = (size: SizeKey, value: string) => {
    const numeric = Math.max(0, Math.min(200, Math.floor(Number(value) || 0)));
    setOverrides((prev) => ({
      ...prev,
      sizeStock: {
        ...(prev.sizeStock ?? parsed.sizeStock),
        [size]: numeric,
      },
    }));
  };

  const handlePublish = async () => {
    if (!canPublish) {
      setPublishError(missingRequirements[0] || 'Complete required fields before publishing.');
      return;
    }

    setPublishing(true);
    setPublishError('');
    try {
      const cleanName = effectiveName.trim().slice(0, 160);
      const cleanCollection = (effectiveCollection.trim() || 'Signature 26').slice(0, 80);
      const cleanDesc =
        effectiveDescription.trim().slice(0, 1200) ||
        `${cleanName} tailored for Belvaraw Raw Fashion Hub ${cleanCollection}.`;

      const created = await createProduct({
        name: cleanName,
        sku: effectiveSku.trim().toUpperCase().slice(0, 64),
        category: effectiveCategory.trim().slice(0, 48) || 'Outerwear',
        collection: cleanCollection,
        price: effectiveBasePriceUsd,
        costPrice: Number((effectiveBasePriceUsd * 0.38).toFixed(2)),
        description: cleanDesc,
        colorName: effectiveColorName.trim() || 'Obsidian',
        colorHex: effectiveColorHex || '#141414',
        accentHex: effectiveAccentHex || '#F4F4F5',
        lowStockThreshold: Math.max(1, Math.min(100, Math.floor(effectiveThreshold) || 5)),
        initialSizeStock: effectiveSizeStock,
        images,
        featured: effectiveFeatured,
        externalProductUrl: linkValidation.ok ? linkValidation.url : undefined,
      });

      setLastPublished(created);
      setSessionPublished((prev) => [created, ...prev]);
      setRawText('');
      setOverrides({});
      setImages([]);
      setPreviewSlideIndex(0);
      setImageNotice('');
      try {
        window.scrollTo(0, 0);
      } catch {
        // ignore scroll errors
      }
    } catch (err) {
      setPublishError(
        err instanceof Error
          ? err.message
          : 'Could not publish this product. Please review the details and try again.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const safePreviewSlide = Math.min(previewSlideIndex, Math.max(0, images.length - 1));
  const activePreviewImage = images[safePreviewSlide] || null;
  const activeCurrencySymbol = getCurrencySymbol(effectiveCurrency);

  return (
    <div className="space-y-6" onPaste={handlePasteAnywhere}>
      {/* Instant Post-Publish Confirmation Banner */}
      {lastPublished && (
        <section
          ref={publishedBannerRef}
          data-testid="quick-drop-published-banner"
          aria-live="polite"
          className="scroll-mt-24 bg-white border-2 border-[#0A0A0A] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-20 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
              <GarmentVisual
                product={lastPublished}
                colorHex={lastPublished.colors[0]?.hex}
                accentHex={lastPublished.colors[0]?.accentHex}
                className="w-full h-full"
                compact
              />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Live on Storefront Now</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#0A0A0A] truncate mt-0.5">
                {lastPublished.name}
              </h2>
              <p className="text-xs font-mono text-[#475569] mt-0.5">
                {lastPublished.sku} · {lastPublished.category} ({lastPublished.collection}) ·{' '}
                {formatStorePrice(lastPublished.price)} ·{' '}
                {calculateProductTotalStock(lastPublished.sizeStock)} units ·{' '}
                {lastPublished.images?.length ?? 0} photo
                {(lastPublished.images?.length ?? 0) === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenProduct && (
              <button
                type="button"
                data-testid="quick-drop-view-live-btn"
                onClick={() => onOpenProduct(lastPublished)}
                className="h-10 px-4 bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View Live Product Page</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {onOpenInventory && (
              <button
                type="button"
                onClick={onOpenInventory}
                className="h-10 px-3.5 border border-[#CBD5E1] bg-white text-xs sm:text-sm font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors cursor-pointer"
              >
                Open Inventory
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLastPublished(null);
                textAreaRef.current?.focus();
              }}
              className="h-10 px-3.5 border border-[#E2E8F0] bg-[#F8FAFC] text-xs sm:text-sm font-medium text-[#334155] hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors cursor-pointer"
            >
              Drop Another
            </button>
          </div>
        </section>
      )}

      {/* Main 2-Column Drop Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Drop Text + Drop Photos + Editable Fields */}
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1: PASTE OR DROP PRODUCT INFO */}
          <section className="bg-white border border-[#E2E8F0]">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1D4ED8] font-semibold">
                  Step 1
                </p>
                <h2 className="font-display text-base font-bold text-[#0A0A0A] mt-0.5">
                  Paste or Drop Product Details
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="quick-drop-load-sample-btn"
                  onClick={handleLoadSample}
                  className="h-8 px-3 border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#0A0A0A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Load Example Format</span>
                </button>
                <button
                  type="button"
                  data-testid="quick-drop-clear-btn"
                  onClick={handleClearAll}
                  className="h-8 px-3 border border-[#E2E8F0] bg-white text-xs font-medium text-[#475569] hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear All</span>
                </button>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingText(true);
              }}
              onDragLeave={() => setIsDraggingText(false)}
              onDrop={handleTextAreaDrop}
              className={`p-5 transition-colors ${isDraggingText ? 'bg-[#EFF6FF]' : 'bg-white'}`}
            >
              <label
                htmlFor="quick-drop-raw-textarea"
                className="block text-xs text-[#475569] mb-2"
              >
                Drop a <span className="font-mono text-[#0A0A0A]">.txt</span> file or paste product
                details exactly like your catalog notes (supports ₦, $, £, Categories, Sizes, Stock,
                Colors, SKU &amp; Description):
              </label>

              <textarea
                ref={textAreaRef}
                id="quick-drop-raw-textarea"
                data-testid="quick-drop-text-input"
                rows={8}
                value={rawText}
                onChange={(e) => handleRawTextChange(e.target.value)}
                placeholder={`Product name: WILD AT HEART\n\nPrice: ₦254,000\n\nCategories: MEN Jackets\n\nDescription: Cream sherpa fleece zip jacket with brown suede shoulder panels, arched WILD AT HEART across the chest, a calm tiger face in the centre and BELVARAW below.`}
                className="w-full p-3.5 border border-[#CBD5E1] bg-[#F8FAFC] text-sm text-[#0A0A0A] font-mono leading-relaxed placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#1D4ED8] resize-y"
              />

              {/* Auto-Detected Status Strip */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase tracking-[0.1em] text-[#64748B]">
                    Detected Name
                  </span>
                  <span className="block font-semibold text-[#0A0A0A] truncate mt-0.5">
                    {effectiveName || 'Waiting...'}
                  </span>
                </div>
                <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase tracking-[0.1em] text-[#64748B]">
                    Detected Price
                  </span>
                  <span className="block font-mono font-semibold text-[#1D4ED8] truncate mt-0.5">
                    {parsedNumericPrice !== null
                      ? `${activeCurrencySymbol}${parsedNumericPrice.toLocaleString()}`
                      : 'Waiting...'}
                  </span>
                </div>
                <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase tracking-[0.1em] text-[#64748B]">
                    Department
                  </span>
                  <span className="block font-semibold text-[#0A0A0A] truncate mt-0.5">
                    {effectiveCategory}
                  </span>
                </div>
                <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase tracking-[0.1em] text-[#64748B]">
                    Auto SKU
                  </span>
                  <span className="block font-mono font-semibold text-[#0A0A0A] truncate mt-0.5">
                    {effectiveSku}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* STEP 2: DRAG & DROP PRODUCT PHOTOS */}
          <section className="bg-white border border-[#E2E8F0]">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1D4ED8] font-semibold">
                  Step 2
                </p>
                <h2 className="font-display text-base font-bold text-[#0A0A0A] mt-0.5">
                  Drop Product Photos
                </h2>
              </div>
              <span className="text-xs font-mono text-[#475569] tabular-nums">
                {images.length} / {QUICK_DROP_MAX_IMAGES} photos
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div
                data-testid="quick-drop-image-dropzone"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingImages(true);
                }}
                onDragLeave={() => setIsDraggingImages(false)}
                onDrop={handleImageDrop}
                className={`border-2 border-dashed p-6 text-center transition-colors ${
                  isDraggingImages
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0A0A0A]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  data-testid="quick-drop-file-input"
                  aria-label="Upload product photos"
                  onChange={handleImageInputChange}
                  className="sr-only"
                />

                <div className="flex flex-col items-center justify-center gap-2">
                  {uploadingImages ? (
                    <Loader2 className="w-7 h-7 text-[#1D4ED8] animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-7 h-7 text-[#0A0A0A]" aria-hidden="true" />
                  )}
                  <p className="text-sm font-semibold text-[#0A0A0A]">
                    {uploadingImages
                      ? 'Optimizing photos for fast storefront loading...'
                      : 'Drag & drop up to 10 product photos here'}
                  </p>
                  <p className="text-xs text-[#64748B] max-w-md">
                    Or paste screenshots directly (Ctrl/Cmd + V). Photos are automatically
                    compressed so multi-angle lookbooks load instantly and sync to your live store.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={uploadingImages || images.length >= QUICK_DROP_MAX_IMAGES}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-9 px-4 bg-[#0A0A0A] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Choose Photos from Device</span>
                    </button>
                  </div>
                </div>
              </div>

              {imageNotice && (
                <p className="text-xs text-[#B45309] bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{imageNotice}</span>
                </p>
              )}

              {images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="quick-drop-photo-grid">
                  {images.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 24)}`}
                      className={`border bg-white overflow-hidden flex flex-col ${
                        idx === 0 ? 'border-[#1D4ED8]' : 'border-[#E2E8F0]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewSlideIndex(idx)}
                        aria-label={`Preview photo ${idx + 1}`}
                        className="relative aspect-[3/4] bg-[#F8FAFC] overflow-hidden cursor-pointer group"
                      >
                        <img
                          src={src}
                          alt={`Product photo ${idx + 1}`}
                          className="w-full h-full object-cover object-top"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 bg-[#0A0A0A] text-white text-[10px] font-mono uppercase tracking-[0.08em] px-1.5 py-0.5">
                            Cover
                          </span>
                        )}
                      </button>

                      <div className="px-2 py-1.5 border-t border-[#E2E8F0] flex items-center justify-between gap-1 bg-[#F8FAFC]">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveImage(idx, -1)}
                            aria-label={`Move photo ${idx + 1} left`}
                            className="w-6 h-6 inline-flex items-center justify-center text-[#334155] hover:bg-[#E2E8F0] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === images.length - 1}
                            onClick={() => handleMoveImage(idx, 1)}
                            aria-label={`Move photo ${idx + 1} right`}
                            className="w-6 h-6 inline-flex items-center justify-center text-[#334155] hover:bg-[#E2E8F0] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleSetCoverImage(idx)}
                              aria-label={`Set photo ${idx + 1} as cover`}
                              title="Set as cover photo"
                              className="w-6 h-6 inline-flex items-center justify-center text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                            >
                              <Star className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          aria-label={`Remove photo ${idx + 1}`}
                          className="w-6 h-6 inline-flex items-center justify-center text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* STEP 3: AUTO-FILLED STOREFRONT FIELDS (OPTIONAL FINE-TUNE) */}
          <section className="bg-white border border-[#E2E8F0]">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1D4ED8] font-semibold">
                  Step 3 · Auto-Filled
                </p>
                <h2 className="font-display text-base font-bold text-[#0A0A0A] mt-0.5">
                  Review &amp; Fine-Tune Store Settings
                </h2>
              </div>
              <span className="text-xs text-[#64748B]">Everything updates live</span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="qd-name"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Product Name *
                  </label>
                  <input
                    id="qd-name"
                    type="text"
                    maxLength={160}
                    value={effectiveName}
                    onChange={(e) => setOverrides((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. WILD AT HEART"
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qd-price"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Retail Price *
                  </label>
                  <div className="flex">
                    <select
                      aria-label="Price currency"
                      value={effectiveCurrency}
                      onChange={(e) =>
                        setOverrides((p) => ({
                          ...p,
                          currency: e.target.value as StoreCurrency,
                        }))
                      }
                      className="h-10 px-2.5 border border-r-0 border-[#CBD5E1] bg-[#F8FAFC] text-xs font-mono font-semibold text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {CURRENCY_OPTIONS.map((cur) => (
                        <option key={cur} value={cur}>
                          {cur} ({getCurrencySymbol(cur)})
                        </option>
                      ))}
                    </select>
                    <input
                      id="qd-price"
                      type="text"
                      inputMode="decimal"
                      value={effectivePriceInput}
                      onChange={(e) => setOverrides((p) => ({ ...p, priceInput: e.target.value }))}
                      placeholder="254000"
                      className="flex-1 min-w-0 h-10 px-3 border border-[#CBD5E1] bg-white text-sm font-mono text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="qd-category"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Store Department / Category
                  </label>
                  <select
                    id="qd-category"
                    value={effectiveCategory}
                    onChange={(e) => setOverrides((p) => ({ ...p, category: e.target.value }))}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  >
                    {!categoryChoices.includes(effectiveCategory) && (
                      <option value={effectiveCategory}>{effectiveCategory}</option>
                    )}
                    {categoryChoices.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="qd-collection"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Collection / Sub-Line
                  </label>
                  <input
                    id="qd-collection"
                    type="text"
                    maxLength={80}
                    value={effectiveCollection}
                    onChange={(e) => setOverrides((p) => ({ ...p, collection: e.target.value }))}
                    placeholder="e.g. Men Jackets"
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qd-sku"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    SKU Code
                  </label>
                  <input
                    id="qd-sku"
                    type="text"
                    maxLength={64}
                    value={effectiveSku}
                    onChange={(e) => setOverrides((p) => ({ ...p, sku: e.target.value }))}
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm font-mono uppercase text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qd-color"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Colorway &amp; Swatch
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Primary color swatch"
                      value={effectiveColorHex}
                      onChange={(e) => setOverrides((p) => ({ ...p, colorHex: e.target.value }))}
                      className="w-10 h-10 p-1 border border-[#CBD5E1] bg-white cursor-pointer shrink-0"
                    />
                    <input
                      id="qd-color"
                      type="text"
                      maxLength={48}
                      value={effectiveColorName}
                      onChange={(e) => setOverrides((p) => ({ ...p, colorName: e.target.value }))}
                      placeholder="Cream / Brown"
                      className="flex-1 min-w-0 h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>

              {/* Per-Size Stock Grid */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[#334155]">
                    Initial Stock by Size
                  </span>
                  <span className="text-xs font-mono text-[#475569] tabular-nums">
                    Total: <strong className="text-[#0A0A0A]">{totalUnits}</strong> units
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {ALL_SIZES.map((sz) => (
                    <div key={sz} className="border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                      <label
                        htmlFor={`qd-size-${sz}`}
                        className="block text-[11px] font-mono font-semibold text-[#475569] mb-1"
                      >
                        {sz}
                      </label>
                      <input
                        id={`qd-size-${sz}`}
                        type="number"
                        min={0}
                        max={200}
                        value={effectiveSizeStock[sz]}
                        onChange={(e) => handleSizeStockChange(sz, e.target.value)}
                        className="w-full h-8 px-2 border border-[#CBD5E1] bg-white text-xs font-mono text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="qd-description"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Storefront Description
                </label>
                <textarea
                  id="qd-description"
                  rows={3}
                  maxLength={1200}
                  value={effectiveDescription}
                  onChange={(e) => setOverrides((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Garment fabric, fit details, graphics, and styling notes..."
                  className="w-full p-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] leading-relaxed focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label
                    htmlFor="qd-link"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Optional External Link
                  </label>
                  <input
                    id="qd-link"
                    type="url"
                    maxLength={500}
                    value={effectiveExternalLink}
                    onChange={(e) =>
                      setOverrides((p) => ({ ...p, externalProductUrl: e.target.value }))
                    }
                    placeholder="https://..."
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <label className="flex items-center gap-2.5 pt-5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={effectiveFeatured}
                    onChange={(e) => setOverrides((p) => ({ ...p, featured: e.target.checked }))}
                    className="w-4 h-4 accent-[#1D4ED8] cursor-pointer"
                  />
                  <span className="text-sm font-medium text-[#0A0A0A]">
                    Feature on Storefront Home &amp; New Drops
                  </span>
                </label>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: LIVE STOREFRONT PREVIEW & ONE-CLICK PUBLISH */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <section className="bg-white border border-[#E2E8F0]">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
                  Live Storefront Preview
                </p>
                <h2 className="font-display text-base font-bold text-[#0A0A0A] mt-0.5">
                  How Customers Will See It
                </h2>
              </div>
              <span className="text-xs font-mono text-[#1D4ED8] font-semibold">
                {displayCurrency}
              </span>
            </div>

            <div className="p-5">
              {/* Storefront Product Card Simulation */}
              <div
                data-testid="quick-drop-live-preview"
                className="border border-[#E2E8F0] bg-white overflow-hidden"
              >
                <div className="relative h-[280px] bg-[#F5F5F5] flex items-center justify-center overflow-hidden">
                  {activePreviewImage ? (
                    <img
                      src={activePreviewImage}
                      alt={previewProduct.name}
                      className="h-full w-auto max-w-full object-contain"
                    />
                  ) : (
                    <div className="h-full aspect-[3/4]">
                      <GarmentVisual
                        product={previewProduct}
                        colorHex={effectiveColorHex}
                        accentHex={effectiveAccentHex}
                        className="w-full h-full"
                      />
                    </div>
                  )}

                  <div className="absolute top-3 left-3 bg-[#0A0A0A] text-white text-[10px] font-mono uppercase tracking-[0.12em] px-2 py-1">
                    {effectiveCollection || effectiveCategory}
                  </div>

                  {images.length > 1 && (
                    <div className="absolute bottom-3 right-3 bg-white/95 border border-[#E2E8F0] text-[#0A0A0A] text-[10px] font-mono px-2 py-0.5">
                      {safePreviewSlide + 1} / {images.length} photos
                    </div>
                  )}
                </div>

                {images.length > 1 && (
                  <div className="px-3 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center gap-1.5 overflow-x-auto">
                    {images.map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPreviewSlideIndex(i)}
                        aria-label={`Select preview photo ${i + 1}`}
                        className={`w-10 h-12 shrink-0 overflow-hidden border cursor-pointer ${
                          i === safePreviewSlide ? 'border-[#0A0A0A]' : 'border-[#CBD5E1] opacity-70'
                        }`}
                      >
                        <img
                          src={img}
                          alt={`Thumbnail ${i + 1}`}
                          className="w-full h-full object-cover object-top"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="p-4 space-y-2.5 border-t border-[#E2E8F0]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-[#64748B]">
                        {effectiveCategory} · {effectiveSku}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#0A0A0A] truncate mt-0.5">
                        {effectiveName ? effectiveName.toUpperCase() : 'YOUR PRODUCT NAME'}
                      </h3>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-[#0A0A0A] tabular-nums">
                        {effectiveBasePriceUsd > 0
                          ? formatStorePrice(effectiveBasePriceUsd)
                          : formatStorePrice(0)}
                      </p>
                      {effectiveBasePriceUsd > 0 && effectiveCurrency !== displayCurrency && (
                        <p className="font-mono text-[10px] text-[#64748B] tabular-nums">
                          {formatCurrency(
                            effectiveBasePriceUsd,
                            effectiveCurrency,
                            storeSettings.exchangeRates
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#475569] line-clamp-3 leading-relaxed">
                    {effectiveDescription ||
                      'Product description will appear here on the product detail page and quick view drawer.'}
                  </p>

                  <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#334155]">
                      <span
                        className="w-3.5 h-3.5 border border-black/20 inline-block shrink-0"
                        style={{ backgroundColor: effectiveColorHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate max-w-[130px]">{effectiveColorName}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#475569] tabular-nums">
                      {ALL_SIZES.filter((s) => effectiveSizeStock[s] > 0).join(' · ') || 'No sizes'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Readiness Checklist */}
              <div className="mt-4 border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#475569] font-semibold">
                  Auto-Publish Checklist
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {[
                    { label: 'Product Name', ok: Boolean(effectiveName.trim()) },
                    {
                      label: 'Retail Price',
                      ok: parsedNumericPrice !== null && effectiveBasePriceUsd > 0,
                    },
                    { label: `Category (${effectiveCategory})`, ok: Boolean(effectiveCategory) },
                    {
                      label:
                        images.length > 0
                          ? `${images.length} Photo${images.length === 1 ? '' : 's'} Ready`
                          : 'Photos (Optional)',
                      ok: images.length > 0,
                      optional: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`flex items-center gap-1.5 ${
                        item.ok
                          ? 'text-emerald-700 font-medium'
                          : item.optional
                          ? 'text-[#64748B]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          item.ok ? 'opacity-100' : 'opacity-30'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {(publishError || missingRequirements.length > 0) && (
                <div
                  role="alert"
                  className="mt-3 border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 space-y-1"
                >
                  {publishError ? (
                    <p>{publishError}</p>
                  ) : (
                    missingRequirements.map((msg) => <p key={msg}>{msg}</p>)
                  )}
                </div>
              )}

              {/* Primary Publish Action */}
              <button
                type="button"
                data-testid="quick-drop-publish-btn"
                disabled={!canPublish}
                onClick={handlePublish}
                className="mt-4 w-full h-12 px-5 bg-[#0A0A0A] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {publishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Publishing to Live Store...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" aria-hidden="true" />
                    <span>Publish Product to Store</span>
                  </>
                )}
              </button>

              <p className="mt-2.5 text-[11px] text-[#64748B] leading-relaxed">
                Automatically creates the live product page, adds it to Storefront Home, Catalog,
                matching Department filter, Sitemap, Search, Bag &amp; Checkout, and syncs to cloud
                inventory.
              </p>
            </div>
          </section>

          {/* Supported Format Quick Reference */}
          <section className="bg-white border border-[#E2E8F0] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
              <FileText className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Supported Quick Drop Format</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Paste your details just like you send them in chat — the parser automatically detects{' '}
              <span className="font-mono text-[#0A0A0A]">Product name</span>,{' '}
              <span className="font-mono text-[#0A0A0A]">Price</span> (₦ / $ / £),{' '}
              <span className="font-mono text-[#0A0A0A]">Categories</span>,{' '}
              <span className="font-mono text-[#0A0A0A]">Description</span>, plus optional{' '}
              <span className="font-mono text-[#0A0A0A]">Sizes</span>,{' '}
              <span className="font-mono text-[#0A0A0A]">Stock</span>,{' '}
              <span className="font-mono text-[#0A0A0A]">Colors</span>, and{' '}
              <span className="font-mono text-[#0A0A0A]">SKU</span>.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B] pt-1">
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tip: You can drop text + multiple photos at once onto the drop areas.</span>
            </div>
          </section>
        </aside>
      </div>

      {/* Session Published History */}
      {sessionPublished.length > 0 && (
        <section className="bg-white border border-[#E2E8F0]">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0A0A0A]">
              Published in This Session ({sessionPublished.length})
            </h2>
            {onOpenInventory && (
              <button
                type="button"
                onClick={onOpenInventory}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
              >
                Manage All Products
              </button>
            )}
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {sessionPublished.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#F8FAFC]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-12 shrink-0 border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                    <GarmentVisual
                      product={item}
                      colorHex={item.colors[0]?.hex}
                      accentHex={item.colors[0]?.accentHex}
                      className="w-full h-full"
                      compact
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0A0A0A] truncate">{item.name}</p>
                    <p className="text-xs font-mono text-[#64748B]">
                      {item.sku} · {item.category} · {formatStorePrice(item.price)}
                    </p>
                  </div>
                </div>
                {onOpenProduct && (
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item)}
                    className="h-8 px-3 border border-[#CBD5E1] text-xs font-semibold text-[#0A0A0A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>View Live</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
