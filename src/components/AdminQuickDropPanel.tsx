import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Edit3,
  ExternalLink,
  Eye,
  ImagePlus,
  Layers,
  ListChecks,
  Loader2,
  Package,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { auth } from '../firebase';
import type { Product, ProductCategory, SizeKey, StoreCurrency } from '../types';
import {
  ALL_SIZES,
  formatCurrency,
  getCurrencySymbol,
} from '../utils/inventoryLogic';
import {
  buildCreateProductPayloadFromDraft,
  buildQuickDropReviewSummary,
  canOpenNextQuickDrop,
  createEmptyQuickDropDraft,
  evaluateAllQuickDropDrafts,
  openNextQuickDropProduct,
  type QuickDropDraft,
  type QuickDropDraftOverrides,
} from '../utils/quickDropBatch';
import {
  QUICK_DROP_MAX_FIRESTORE_IMAGE_BYTES,
  QUICK_DROP_MAX_IMAGES,
  QUICK_DROP_SAMPLE_TEXT,
  computeSafeImageCompressionProfile,
  estimateDataUrlsByteSize,
} from '../utils/quickDropParser';
import { compressImageFileToDataUrl } from '../utils/reviewsLogic';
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

const QUICK_DROP_SAMPLE_PRESETS: string[] = [
  QUICK_DROP_SAMPLE_TEXT,
  `Product name: BELVARAW HERITAGE LEATHER WEEKENDER TOTE

Price: ₦195,000

Categories: Bags

Description: Full-grain espresso pebbled leather weekender tote with reinforced rolled top handles, detachable crossbody strap, matte obsidian hardware, and cotton canvas interior compartments.`,
  `Product name: ATELIER SCULPTED LEATHER DERBY BOOT

Price: ₦175,000

Categories: Shoes

Description: Hand-lasted jet black calfskin derby boot set on a stacked architectural commando lug sole with calf-leather lining and subtle heel pull tab.`,
];

interface AdminQuickDropPanelProps {
  onOpenProduct?: (product: Product) => void;
  onOpenInventory: () => void;
}

const QUICK_DROP_DRAFTS_STORAGE_KEY = 'rfh_quick_drop_drafts_v1';

interface SavedQuickDropState {
  drafts: QuickDropDraft[];
  activeDraftId: string;
}

function loadSavedQuickDropState(): SavedQuickDropState {
  const fallbackDraft = createEmptyQuickDropDraft(1, 'qd-draft-initial-1');
  if (typeof window === 'undefined') {
    return { drafts: [fallbackDraft], activeDraftId: fallbackDraft.id };
  }
  try {
    const raw = window.localStorage.getItem(QUICK_DROP_DRAFTS_STORAGE_KEY);
    if (!raw) return { drafts: [fallbackDraft], activeDraftId: fallbackDraft.id };
    const parsed = JSON.parse(raw) as Partial<SavedQuickDropState>;
    if (Array.isArray(parsed.drafts) && parsed.drafts.length > 0) {
      const validDrafts = parsed.drafts.filter(
        (d): d is QuickDropDraft =>
          Boolean(d && typeof d === 'object' && typeof d.id === 'string' && typeof d.rawText === 'string')
      );
      if (validDrafts.length > 0) {
        const activeId =
          typeof parsed.activeDraftId === 'string' && validDrafts.some((d) => d.id === parsed.activeDraftId)
            ? parsed.activeDraftId
            : validDrafts[validDrafts.length - 1].id;
        return { drafts: validDrafts, activeDraftId: activeId };
      }
    }
  } catch {
    // Ignore corrupted storage
  }
  return { drafts: [fallbackDraft], activeDraftId: fallbackDraft.id };
}

export function AdminQuickDropPanel({
  onOpenProduct,
  onOpenInventory,
}: AdminQuickDropPanelProps) {
  const { products, storeSettings, formatStorePrice, createProduct } = useStore();

  const initialSaved = useMemo(() => loadSavedQuickDropState(), []);
  const [drafts, setDrafts] = useState<QuickDropDraft[]>(initialSaved.drafts);
  const [activeDraftId, setActiveDraftId] = useState<string>(initialSaved.activeDraftId);
  const [panelMode, setPanelMode] = useState<'edit' | 'review'>('edit');
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);

  // Auto-save multi-product Quick Drop queue to localStorage so unsaved products survive refresh/navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        QUICK_DROP_DRAFTS_STORAGE_KEY,
        JSON.stringify({ drafts, activeDraftId })
      );
    } catch {
      // Fallback if inline image data URLs exceed localStorage quota: save text/overrides safely
      try {
        const lightweight = drafts.map((d) => ({ ...d, images: [] }));
        window.localStorage.setItem(
          QUICK_DROP_DRAFTS_STORAGE_KEY,
          JSON.stringify({ drafts: lightweight, activeDraftId })
        );
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [drafts, activeDraftId]);

  const [isDraggingText, setIsDraggingText] = useState(false);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageNotice, setImageNotice] = useState('');
  const [addNextNotice, setAddNextNotice] = useState('');

  const [publishing, setPublishing] = useState(false);
  const [publishProgressText, setPublishProgressText] = useState('');
  const [publishError, setPublishError] = useState('');
  const [aiPolishing, setAiPolishing] = useState(false);
  const [aiNotice, setAiNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [lastPublishedBatch, setLastPublishedBatch] = useState<Product[]>([]);
  const [sessionPublished, setSessionPublished] = useState<Product[]>([]);

  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const topPanelRef = useRef<HTMLDivElement | null>(null);

  const categoryChoices = useMemo(() => {
    const set = new Set<string>(BASE_CATEGORIES);
    for (const cat of storeSettings.categories) {
      if (!cat.hidden && cat.slug) set.add(cat.slug);
    }
    return Array.from(set);
  }, [storeSettings.categories]);

  const evalOptions = useMemo(
    () => ({
      existingProducts: products,
      defaultCurrency: storeSettings.currency,
      exchangeRates: storeSettings.exchangeRates,
      managedCategories: storeSettings.categories,
    }),
    [products, storeSettings.currency, storeSettings.exchangeRates, storeSettings.categories]
  );

  const evaluatedDrafts = useMemo(
    () => evaluateAllQuickDropDrafts(drafts, evalOptions),
    [drafts, evalOptions]
  );

  const reviewSummary = useMemo(
    () => buildQuickDropReviewSummary(drafts, evalOptions),
    [drafts, evalOptions]
  );

  const activeEval = useMemo(
    () =>
      evaluatedDrafts.find((item) => item.draft.id === activeDraftId) ??
      evaluatedDrafts[evaluatedDrafts.length - 1],
    [evaluatedDrafts, activeDraftId]
  );

  const activeDraft = activeEval.draft;

  // Collapsed products are all other drafts outside the currently open editor
  const collapsedDrafts = useMemo(
    () => evaluatedDrafts.filter((item) => item.draft.id !== activeDraft.id),
    [evaluatedDrafts, activeDraft.id]
  );

  const canAddNext = canOpenNextQuickDrop(activeEval);
  const readyCount = reviewSummary.readyDrafts.length;

  const updateActiveDraft = useCallback(
    (updater: (draft: QuickDropDraft) => QuickDropDraft) => {
      setDrafts((prev) =>
        prev.map((d) => (d.id === activeDraft.id ? updater(d) : d))
      );
      setAddNextNotice('');
      setPublishError('');
    },
    [activeDraft.id]
  );

  const updateActiveOverrides = useCallback(
    (patch: Partial<QuickDropDraftOverrides>) => {
      updateActiveDraft((d) => ({
        ...d,
        overrides: { ...d.overrides, ...patch },
      }));
    },
    [updateActiveDraft]
  );

  const handleEnhanceWithAi = async () => {
    if (aiPolishing) return;
    setAiNotice(null);

    if (!activeDraft.rawText.trim() && !activeEval.name.trim() && !activeEval.description.trim()) {
      setAiNotice({
        tone: 'error',
        text: 'Paste product notes or enter a product title first so Gemini can polish your copy.',
      });
      return;
    }

    setAiPolishing(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setAiNotice({
          tone: 'error',
          text: 'Sign in with your verified Admin account to use AI product copywriting.',
        });
        return;
      }

      const res = await fetch('/api/ai/product-copy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rawText: activeDraft.rawText,
          name: activeEval.name,
          category: activeEval.category,
          description: activeEval.description,
          allowedCategories: categoryChoices,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        name?: string;
        category?: string;
        description?: string;
        highlights?: string[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setAiNotice({
          tone: 'error',
          text: data.error || 'Could not enhance copy with Gemini right now.',
        });
        return;
      }

      const highlightsBlock =
        Array.isArray(data.highlights) && data.highlights.length > 0
          ? `\n\nHighlights: ${data.highlights.join(' · ')}`
          : '';
      const nextDescription = `${(data.description || activeEval.description || '').trim()}${highlightsBlock}`.trim();

      updateActiveOverrides({
        name: data.name || activeEval.name,
        category: (data.category || activeEval.category) as ProductCategory,
        description: nextDescription,
      });
      setAiNotice({
        tone: 'success',
        text: 'Polished title, category, and editorial description using Store AI.',
      });
    } catch {
      setAiNotice({
        tone: 'error',
        text: 'Network error contacting Store AI. Please try again.',
      });
    } finally {
      setAiPolishing(false);
    }
  };

  const handleRawTextChange = (nextText: string) => {
    updateActiveDraft((d) => ({
      ...d,
      rawText: nextText,
      overrides: !d.rawText.trim() && nextText.trim() ? {} : d.overrides,
    }));
  };

  const handleLoadSample = () => {
    const presetIdx = (activeDraft.sequenceNumber - 1) % QUICK_DROP_SAMPLE_PRESETS.length;
    updateActiveDraft((d) => ({
      ...d,
      rawText: QUICK_DROP_SAMPLE_PRESETS[presetIdx],
      overrides: {},
    }));
  };

  const handleClearCurrentDraft = () => {
    updateActiveDraft((d) => ({
      ...d,
      rawText: '',
      overrides: {},
      images: [],
    }));
    setPreviewSlideIndex(0);
    setImageNotice('');
    setAddNextNotice('');
    textAreaRef.current?.focus();
  };

  const handleOpenNextProduct = () => {
    const result = openNextQuickDropProduct(drafts, activeDraft.id, evalOptions);
    if (!result.ok) {
      setAddNextNotice(
        result.reason ||
          'Fill in the current product first before clicking + to open the next product.'
      );
      return;
    }

    setDrafts(result.drafts);
    setActiveDraftId(result.activeDraftId);
    setPanelMode('edit');
    setPreviewSlideIndex(0);
    setImageNotice('');
    setAddNextNotice('');
    setPublishError('');

    window.setTimeout(() => {
      topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      textAreaRef.current?.focus();
    }, 60);
  };

  const handleExpandCollapsedDraft = (draftId: string) => {
    setActiveDraftId(draftId);
    setPanelMode('edit');
    setPreviewSlideIndex(0);
    setImageNotice('');
    setAddNextNotice('');
    window.setTimeout(() => {
      topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleRemoveDraft = (draftId: string) => {
    setAddNextNotice('');
    setPublishError('');
    setDrafts((prev) => {
      const remaining = prev.filter((d) => d.id !== draftId);
      if (remaining.length === 0) {
        const fresh = createEmptyQuickDropDraft(1);
        setActiveDraftId(fresh.id);
        setPanelMode('edit');
        return [fresh];
      }
      if (draftId === activeDraftId) {
        setActiveDraftId(remaining[remaining.length - 1].id);
      }
      return remaining;
    });
    setPreviewSlideIndex(0);
  };

  const handleOpenReview = () => {
    setAddNextNotice('');
    setPublishError('');
    if (readyCount === 0) {
      setAddNextNotice(
        `Complete at least one product (${activeEval.missingRequirements.join(' & ')}) before reviewing and publishing.`
      );
      return;
    }
    setPanelMode('review');
    window.setTimeout(() => {
      topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const processImageFiles = useCallback(
    async (incomingFiles: File[]) => {
      const imageFiles = incomingFiles.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        setImageNotice('Only image files (JPG, PNG, WebP) can be added to the product gallery.');
        return;
      }

      const currentImages = activeDraft.images;
      const remainingSlots = Math.max(0, QUICK_DROP_MAX_IMAGES - currentImages.length);
      if (remainingSlots === 0) {
        setImageNotice(
          `Maximum ${QUICK_DROP_MAX_IMAGES} photos reached for this product. Remove one to add more.`
        );
        return;
      }

      const toProcess = imageFiles.slice(0, remainingSlots);
      const targetTotalCount = currentImages.length + toProcess.length;
      const profile = computeSafeImageCompressionProfile(targetTotalCount);

      setUploadingImages(true);
      setImageNotice('');
      try {
        const encoded: string[] = [];
        let runningBytes = estimateDataUrlsByteSize(currentImages);
        let skippedForSize = 0;

        for (const file of toProcess) {
          let dataUrl = await compressImageFileToDataUrl(
            file,
            profile.maxDimension,
            profile.quality
          );
          if (runningBytes + dataUrl.length > QUICK_DROP_MAX_FIRESTORE_IMAGE_BYTES) {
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
          updateActiveDraft((d) => ({
            ...d,
            images: [...d.images, ...encoded].slice(0, QUICK_DROP_MAX_IMAGES),
          }));
        }

        if (skippedForSize > 0) {
          setImageNotice(
            `Added ${encoded.length} photo${encoded.length === 1 ? '' : 's'}. Skipped ${skippedForSize} oversized file${skippedForSize === 1 ? '' : 's'} to keep cloud sync fast.`
          );
        } else if (imageFiles.length > remainingSlots) {
          setImageNotice(
            `Added ${encoded.length} photo${encoded.length === 1 ? '' : 's'} (gallery capped at ${QUICK_DROP_MAX_IMAGES}).`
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
    [activeDraft.images, updateActiveDraft]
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
      (f) => f.type.startsWith('text/') || /\.(txt|md|json|csv)$/i.test(f.name)
    );
    const droppedImages = files.filter((f) => f.type.startsWith('image/'));

    if (textFile) {
      try {
        const content = await textFile.text();
        if (content.trim()) {
          handleRawTextChange(content);
        }
      } catch {
        setPublishError('Could not read the dropped text file. Try pasting its contents instead.');
      }
    }

    if (droppedImages.length > 0) {
      await processImageFiles(droppedImages);
    }
  };

  const handleImagesDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImages(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      await processImageFiles(files);
    }
  };

  const handleRemoveImage = (index: number) => {
    updateActiveDraft((d) => ({
      ...d,
      images: d.images.filter((_, idx) => idx !== index),
    }));
    setPreviewSlideIndex(0);
  };

  const handleMakeCoverImage = (index: number) => {
    if (index === 0) return;
    updateActiveDraft((d) => {
      const next = [...d.images];
      const [picked] = next.splice(index, 1);
      next.unshift(picked);
      return { ...d, images: next };
    });
    setPreviewSlideIndex(0);
  };

  const handleSizeStockChange = (size: SizeKey, rawVal: string) => {
    const num = Math.max(0, Math.min(500, Math.floor(Number(rawVal) || 0)));
    updateActiveOverrides({
      sizeStock: {
        ...activeEval.sizeStock,
        [size]: num,
      },
    });
  };

  const handlePublishAllProducts = async () => {
    if (publishing) return;
    const readyList = reviewSummary.readyDrafts;
    if (readyList.length === 0) {
      setPublishError('Add and fill at least one product before publishing to the store.');
      return;
    }

    setPublishing(true);
    setPublishError('');
    const publishedNow: Product[] = [];
    const failedDraftIds: string[] = [];
    const errorMessages: string[] = [];

    try {
      for (let idx = 0; idx < readyList.length; idx += 1) {
        const item = readyList[idx];
        setPublishProgressText(
          `Publishing ${idx + 1} of ${readyList.length} — ${item.name}...`
        );
        try {
          const payload = buildCreateProductPayloadFromDraft(item);
          const created = await createProduct(payload);
          publishedNow.push(created);
        } catch (err) {
          failedDraftIds.push(item.draft.id);
          errorMessages.push(
            `${item.name}: ${err instanceof Error ? err.message : 'Failed to publish'}`
          );
        }
      }

      if (publishedNow.length > 0) {
        setLastPublishedBatch(publishedNow);
        setSessionPublished((prev) => [...publishedNow, ...prev]);
      }

      if (failedDraftIds.length > 0) {
        // Keep failed or incomplete drafts so admin never loses unsaved work
        const keepIds = new Set([
          ...failedDraftIds,
          ...reviewSummary.incompleteDrafts.map((i) => i.draft.id),
        ]);
        const remaining = drafts.filter((d) => keepIds.has(d.id));
        setDrafts(remaining.length > 0 ? remaining : [createEmptyQuickDropDraft(1)]);
        setActiveDraftId(
          remaining.length > 0 ? remaining[0].id : drafts[0]?.id || 'qd-draft-initial-1'
        );
        setPublishError(
          `Published ${publishedNow.length} of ${readyList.length} products. Could not publish: ${errorMessages.join(' · ')}`
        );
      } else {
        // All published cleanly — reset queue to a fresh empty Product #1
        const fresh = createEmptyQuickDropDraft(1);
        setDrafts([fresh]);
        setActiveDraftId(fresh.id);
        setPanelMode('edit');
        setPreviewSlideIndex(0);
        setImageNotice('');
      }

      window.setTimeout(() => {
        topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } finally {
      setPublishing(false);
      setPublishProgressText('');
    }
  };

  const totalPreviewSlides = Math.max(1, activeDraft.images.length);
  const safeSlideIndex = Math.min(previewSlideIndex, totalPreviewSlides - 1);
  const totalReviewUnits = reviewSummary.readyDrafts.reduce(
    (sum, item) => sum + item.totalUnits,
    0
  );
  const totalReviewValueUsd = reviewSummary.readyDrafts.reduce(
    (sum, item) => sum + item.basePriceUsd * Math.max(1, item.totalUnits),
    0
  );

  return (
    <div ref={topPanelRef} className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-[#E2E8F0] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#475569]">
            <Sparkles className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
            <span>Multi-Product Quick Drop Studio</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#0A0A0A]">
            Drop multiple products, review all, then publish together
          </h2>
          <p className="text-sm text-[#475569] max-w-2xl">
            Fill in your product details, click <strong className="text-[#0A0A0A]">+</strong> to collapse it into your queue and open the next product, then review everything before clicking <strong className="text-[#0A0A0A]">Publish Products to Store</strong>. Nothing posts automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {panelMode === 'edit' ? (
            <button
              type="button"
              data-testid="quick-drop-review-all-btn"
              onClick={handleOpenReview}
              className={`inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                readyCount > 0
                  ? 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
                  : 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B] hover:border-[#94A3B8]'
              }`}
            >
              <ListChecks className="w-4 h-4" aria-hidden="true" />
              <span>
                Review All Products ({readyCount})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPanelMode('edit')}
              className="inline-flex items-center gap-2 h-10 px-4 border border-[#0A0A0A] bg-white text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Editor</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenInventory}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 border border-[#CBD5E1] bg-white text-[#334155] text-xs font-medium hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Inventory ({products.length})</span>
          </button>
        </div>
      </section>

      {/* Post-Publish Confirmation Banner */}
      {lastPublishedBatch.length > 0 && (
        <section
          role="status"
          data-testid="quick-drop-published-banner"
          className="bg-emerald-50 border border-emerald-300 p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  Published {lastPublishedBatch.length} product
                  {lastPublishedBatch.length === 1 ? '' : 's'} live to the store
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  All published items are now live across the catalog, storefront, search, and sitemap.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastPublishedBatch([])}
              className="text-xs font-medium text-emerald-800 hover:text-emerald-950 underline self-start sm:self-center cursor-pointer"
            >
              Dismiss
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {lastPublishedBatch.map((prod) => (
              <div
                key={prod.id}
                className="bg-white border border-emerald-200 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0A0A0A] truncate">{prod.name}</p>
                  <p className="text-[11px] font-mono text-[#64748B] truncate">
                    {prod.sku} · {formatStorePrice(prod.price)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProduct?.(prod)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0A0A0A] text-white text-[10px] font-semibold uppercase tracking-[0.1em] hover:bg-[#262626] shrink-0 cursor-pointer"
                >
                  <span>View</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Queue Bar: Collapsed List of Products to Add to Store + Prominent "+" Next Product Button */}
      {panelMode === 'edit' && (
      <section
        aria-label="Products queued to add to store"
        data-testid="quick-drop-queue-list"
        className="bg-white border border-[#E2E8F0] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-[#0A0A0A] text-white flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0A0A0A]">
                Products to Add to Store ({readyCount} ready
                {collapsedDrafts.length > 0 ? ` · ${collapsedDrafts.length} collapsed` : ''})
              </h3>
              <p className="text-xs text-[#64748B]">
                {panelMode === 'edit'
                  ? `Currently editing Product #${activeDraft.sequenceNumber}. Fill it out, then click + to add another product.`
                  : 'Reviewing all queued products before publishing to the live store.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="quick-drop-add-next-btn"
              data-can-add={canAddNext ? 'true' : 'false'}
              aria-disabled={panelMode === 'edit' && !canAddNext}
              onClick={handleOpenNextProduct}
              title={
                canAddNext
                  ? 'Collapse current product into list and open a new blank product form'
                  : 'Complete the current product first before adding the next product'
              }
              className={`inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold uppercase tracking-[0.12em] border transition-colors cursor-pointer ${
                canAddNext
                  ? 'bg-[#0A0A0A] text-white border-[#0A0A0A] hover:bg-[#262626]'
                  : 'bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1] hover:border-[#94A3B8]'
              }`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Next Product</span>
            </button>
          </div>
        </div>

        {addNextNotice && (
          <div
            role="alert"
            data-testid="quick-drop-block-notice"
            className="p-3 bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{addNextNotice}</span>
          </div>
        )}

        {/* Collapsed Product Rows */}
        {collapsedDrafts.length > 0 && (
          <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
            {collapsedDrafts.map((item) => (
              <div
                key={item.draft.id}
                data-testid={`quick-drop-collapsed-item-${item.draft.sequenceNumber}`}
                className="p-3 sm:px-4 bg-[#FAFAFA] hover:bg-[#F1F5F9] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 bg-[#0A0A0A] text-white text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
                    #{item.draft.sequenceNumber}
                  </span>
                  {item.draft.images[0] ? (
                    <img
                      src={item.draft.images[0]}
                      alt={item.name || 'Product thumbnail'}
                      className="w-10 h-10 object-cover border border-[#CBD5E1] shrink-0"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 border border-[#CBD5E1] flex items-center justify-center shrink-0"
                      style={{ backgroundColor: item.colorHex }}
                      aria-hidden="true"
                    >
                      <Package className="w-4 h-4 text-white/80" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                        {item.name || `Untitled Product #${item.draft.sequenceNumber}`}
                      </p>
                      <span
                        className={`text-[10px] font-mono uppercase tracking-[0.1em] px-1.5 py-0.5 border ${
                          item.isFilled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {item.isFilled
                          ? 'Ready'
                          : `Missing: ${item.missingRequirements.join(', ')}`}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] font-mono truncate mt-0.5">
                      {item.sku} · {item.category} ·{' '}
                      {item.basePriceUsd > 0
                        ? formatCurrency(
                            item.basePriceUsd,
                            item.effectiveCurrency,
                            storeSettings.exchangeRates
                          )
                        : 'Price needed'}{' '}
                      · {item.totalUnits} units · {item.draft.images.length} photo
                      {item.draft.images.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    data-testid={`quick-drop-edit-item-${item.draft.sequenceNumber}`}
                    onClick={() => handleExpandCollapsedDraft(item.draft.id)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 border border-[#CBD5E1] bg-white text-[#0A0A0A] text-xs font-medium hover:border-[#0A0A0A] transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`quick-drop-remove-item-${item.draft.sequenceNumber}`}
                    onClick={() => handleRemoveDraft(item.draft.id)}
                    aria-label={`Remove Product #${item.draft.sequenceNumber}`}
                    className="inline-flex items-center justify-center w-8 h-8 border border-[#CBD5E1] bg-white text-[#64748B] hover:border-red-500 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Publish Error Banner */}
      {publishError && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{publishError}</span>
        </div>
      )}

      {/* ==================== MODE 1: BATCH REVIEW ALL BEFORE PUBLISHING ==================== */}
      {panelMode === 'review' ? (
        <section
          data-testid="quick-drop-review-panel"
          className="bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#64748B]">
                FINAL PRE-PUBLISH CHECK
              </p>
              <h3 className="font-display text-lg sm:text-xl font-semibold text-[#0A0A0A] mt-1">
                Review All {reviewSummary.readyDrafts.length} Product
                {reviewSummary.readyDrafts.length === 1 ? '' : 's'} Before Publishing
              </h3>
              <p className="text-sm text-[#475569] mt-1">
                Verify names, SKUs, categories, pricing, and stock levels below. Nothing is live in your store until you click <strong className="text-[#0A0A0A]">Publish Products to Store</strong>.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 shrink-0">
              <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
                  Products
                </p>
                <p className="text-lg font-mono font-bold text-[#0A0A0A] tabular-nums">
                  {reviewSummary.readyDrafts.length}
                </p>
              </div>
              <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
                  Total Units
                </p>
                <p className="text-lg font-mono font-bold text-[#0A0A0A] tabular-nums">
                  {totalReviewUnits}
                </p>
              </div>
              <div className="border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
                  Stock Value
                </p>
                <p className="text-sm sm:text-base font-mono font-bold text-[#0A0A0A] tabular-nums">
                  {formatStorePrice(totalReviewValueUsd)}
                </p>
              </div>
            </div>
          </div>

          {reviewSummary.incompleteDrafts.length > 0 && (
            <div className="p-4 bg-amber-50 border border-amber-300 space-y-2">
              <p className="text-xs font-semibold text-amber-950 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {reviewSummary.incompleteDrafts.length} unfinished draft
                  {reviewSummary.incompleteDrafts.length === 1 ? '' : 's'} will not be published until completed:
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {reviewSummary.incompleteDrafts.map((item) => (
                  <button
                    key={item.draft.id}
                    type="button"
                    onClick={() => handleExpandCollapsedDraft(item.draft.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-400 text-xs font-medium text-amber-950 hover:bg-amber-100 cursor-pointer"
                  >
                    <span>
                      Fix Product #{item.draft.sequenceNumber} (Missing{' '}
                      {item.missingRequirements.join(', ')})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Review Product List */}
          <div className="space-y-3">
            {reviewSummary.readyDrafts.map((item) => (
              <article
                key={item.draft.id}
                data-testid={`quick-drop-review-item-${item.draft.sequenceNumber}`}
                className="border border-[#E2E8F0] p-4 flex flex-col md:flex-row gap-4 bg-white"
              >
                <div className="w-full md:w-28 h-36 md:h-28 bg-[#F5F5F5] border border-[#E2E8F0] overflow-hidden shrink-0 relative">
                  {item.draft.images[0] ? (
                    <img
                      src={item.draft.images[0]}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2">
                      <GarmentVisual
                        product={item.previewProduct}
                        colorHex={item.colorHex}
                        accentHex={item.accentHex}
                        className="w-full h-full"
                      />
                    </div>
                  )}
                  <span className="absolute top-1.5 left-1.5 bg-[#0A0A0A] text-white text-[10px] font-mono px-1.5 py-0.5">
                    #{item.draft.sequenceNumber}
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-display text-base font-semibold text-[#0A0A0A]">
                        {item.name}
                      </h4>
                      <p className="text-xs font-mono text-[#64748B] mt-0.5">
                        SKU: {item.sku} · {item.category} · {item.collection}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-mono font-bold text-[#0A0A0A] tabular-nums">
                        {formatStorePrice(item.basePriceUsd)}
                      </p>
                      <p className="text-[11px] font-mono text-[#64748B]">
                        {item.totalUnits} units · {item.draft.images.length} photo
                        {item.draft.images.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                    {item.description || 'Auto-generated Belvaraw product description.'}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569]">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-3 h-3 rounded-full border border-[#CBD5E1]"
                          style={{ backgroundColor: item.colorHex }}
                        />
                        {item.colorName}
                      </span>
                      <span className="font-mono">
                        Sizes:{' '}
                        {ALL_SIZES.filter((sz) => (item.sizeStock[sz] || 0) > 0)
                          .map((sz) => `${sz}(${item.sizeStock[sz]})`)
                          .join(' ')}
                      </span>
                      {item.featured && (
                        <span className="text-[#0A0A0A] font-semibold uppercase tracking-[0.1em]">
                          Featured
                        </span>
                      )}
                      {item.sanitizedLink && (
                        <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
                          <ExternalLink className="w-3 h-3" />
                          External Link Attached
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExpandCollapsedDraft(item.draft.id)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 border border-[#CBD5E1] text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraft(item.draft.id)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 border border-[#CBD5E1] text-xs text-[#64748B] hover:border-red-500 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Review Footer Publish Action */}
          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPanelMode('edit')}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 border border-[#CBD5E1] bg-white text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.12em] hover:border-[#0A0A0A] cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Products</span>
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handleOpenNextProduct}
                className="inline-flex items-center justify-center gap-2 h-11 px-4 border border-[#0A0A0A] bg-white text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Another Product</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="quick-drop-publish-all-btn"
              disabled={publishing || reviewSummary.readyDrafts.length === 0}
              onClick={handlePublishAllProducts}
              className="inline-flex items-center justify-center gap-2.5 h-12 px-7 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#262626] transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {publishing
                  ? publishProgressText || 'Publishing Products...'
                  : `Publish Products to Store (${reviewSummary.readyDrafts.length})`}
              </span>
            </button>
          </div>
        </section>
      ) : (
        /* ==================== MODE 2: ACTIVE PRODUCT EDITOR ==================== */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Drop Text + Photos + Fine-Tune Controls */}
          <div className="xl:col-span-7 space-y-6">
            {/* Step 1: Drop / Paste Product Text */}
            <section className="bg-white border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#64748B]">
                    PRODUCT #{activeDraft.sequenceNumber} · STEP 1 OF 3
                  </span>
                  <h3
                    data-testid="quick-drop-active-heading"
                    className="font-display text-base font-semibold text-[#0A0A0A]"
                  >
                    Drop or Paste Product #{activeDraft.sequenceNumber} Information
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="quick-drop-ai-enhance-btn"
                    disabled={aiPolishing}
                    onClick={() => void handleEnhanceWithAi()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 bg-[#0A0A0A] text-white text-xs font-medium hover:bg-[#262626] transition-colors cursor-pointer disabled:opacity-55"
                  >
                    {aiPolishing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#F5D06B]" aria-hidden="true" />
                    )}
                    <span>{aiPolishing ? 'Polishing...' : 'Enhance with AI'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="quick-drop-load-sample"
                    onClick={handleLoadSample}
                    className="inline-flex items-center gap-1.5 h-8 px-3 border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Load Example</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCurrentDraft}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 border border-[#CBD5E1] bg-white text-xs text-[#64748B] hover:border-[#0A0A0A] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              {aiNotice && (
                <div
                  role={aiNotice.tone === 'error' ? 'alert' : 'status'}
                  className={`p-3 border text-xs flex items-start gap-2 ${
                    aiNotice.tone === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  {aiNotice.tone === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{aiNotice.text}</span>
                </div>
              )}

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingText(true);
                }}
                onDragLeave={() => setIsDraggingText(false)}
                onDrop={handleTextAreaDrop}
                className={`relative border transition-colors ${
                  isDraggingText
                    ? 'border-[#0A0A0A] bg-[#F8FAFC]'
                    : 'border-[#CBD5E1] bg-white'
                }`}
              >
                <textarea
                  ref={textAreaRef}
                  data-testid="quick-drop-textarea"
                  rows={8}
                  value={activeDraft.rawText}
                  onChange={(e) => handleRawTextChange(e.target.value)}
                  placeholder={`Drop a .txt file or paste product info directly, e.g.\n\nProduct name: NOCTURNE SUEDE FLIGHT JACKET\nPrice: ₦285,000\nCategories: MEN Jackets\nDescription: Heavyweight charcoal wool-blend flight jacket...`}
                  className="w-full p-4 text-sm text-[#0A0A0A] placeholder:text-[#94A3B8] focus:outline-none resize-y leading-relaxed"
                />
              </div>

              {/* Instant Detection Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={
                      activeEval.name.length >= 2
                        ? 'text-emerald-700 font-medium'
                        : 'text-[#94A3B8]'
                    }
                  >
                    {activeEval.name.length >= 2 ? '✓ Name detected' : '○ Name needed'}
                  </span>
                  <span
                    className={
                      activeEval.basePriceUsd > 0
                        ? 'text-emerald-700 font-medium'
                        : 'text-[#94A3B8]'
                    }
                  >
                    {activeEval.basePriceUsd > 0 ? '✓ Price detected' : '○ Price needed'}
                  </span>
                  <span className="text-emerald-700 font-medium">
                    ✓ SKU: {activeEval.sku}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {activeEval.isFilled ? 'Ready for queue' : 'Fill required fields'}
                </span>
              </div>
            </section>

            {/* Step 2: Product Photos */}
            <section className="bg-white border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#64748B]">
                    STEP 2 OF 3 · OPTIONAL PHOTOS
                  </span>
                  <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
                    Product Photos ({activeDraft.images.length}/{QUICK_DROP_MAX_IMAGES})
                  </h3>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageInputChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImages}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[#0A0A0A] bg-white text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uploadingImages ? 'Optimizing...' : 'Add Photos'}</span>
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingImages(true);
                }}
                onDragLeave={() => setIsDraggingImages(false)}
                onDrop={handleImagesDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border border-dashed p-5 text-center cursor-pointer transition-colors ${
                  isDraggingImages
                    ? 'border-[#0A0A0A] bg-[#F1F5F9]'
                    : 'border-[#CBD5E1] bg-[#FAFAFA] hover:border-[#0A0A0A]'
                }`}
              >
                <ImagePlus className="w-5 h-5 mx-auto text-[#64748B] mb-1.5" aria-hidden="true" />
                <p className="text-xs font-medium text-[#0A0A0A]">
                  Drag &amp; drop product photos here, or click to select
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Auto-compressed for fast storefront loading &amp; cloud sync.
                </p>
              </div>

              {imageNotice && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2">
                  {imageNotice}
                </p>
              )}

              {activeDraft.images.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {activeDraft.images.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 24)}`}
                      className="relative group border border-[#CBD5E1] aspect-square overflow-hidden bg-[#F5F5F5]"
                    >
                      <img
                        src={src}
                        alt={`Product upload ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {idx === 0 ? (
                        <span className="absolute top-1 left-1 bg-[#0A0A0A] text-white text-[9px] font-mono uppercase px-1.5 py-0.5">
                          Cover
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMakeCoverImage(idx)}
                          className="absolute top-1 left-1 bg-white/95 text-[#0A0A0A] text-[9px] font-mono uppercase px-1.5 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          Make Cover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-1 right-1 w-6 h-6 bg-black/80 text-white flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Step 3: Auto-Detected Details & Fine-Tuning */}
            <section className="bg-white border border-[#E2E8F0] p-5 space-y-5">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#64748B]">
                  STEP 3 OF 3 · FINE-TUNE BEFORE QUEUING
                </span>
                <h3 className="font-display text-base font-semibold text-[#0A0A0A]">
                  Auto-Detected Product Details
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    data-testid="quick-drop-name-input"
                    value={activeEval.name}
                    onChange={(e) => updateActiveOverrides({ name: e.target.value })}
                    placeholder="e.g. Nocturne Suede Flight Jacket"
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Retail Price ({getCurrencySymbol(activeEval.effectiveCurrency)}) *
                  </label>
                  <div className="flex">
                    <select
                      aria-label="Product price currency"
                      value={activeEval.effectiveCurrency}
                      onChange={(e) =>
                        updateActiveOverrides({ currency: e.target.value as StoreCurrency })
                      }
                      className="h-10 px-2.5 border border-r-0 border-[#CBD5E1] bg-[#F8FAFC] text-xs font-mono text-[#0A0A0A] focus:outline-none"
                    >
                      <option value="NGN">NGN ₦</option>
                      <option value="USD">USD $</option>
                      <option value="GBP">GBP £</option>
                    </select>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid="quick-drop-price-input"
                      value={activeEval.priceDisplay}
                      onChange={(e) => updateActiveOverrides({ priceAmount: e.target.value })}
                      placeholder="185000"
                      className="flex-1 min-w-0 h-10 px-3 border border-[#CBD5E1] text-sm font-mono text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    SKU (Auto-Unique) *
                  </label>
                  <input
                    type="text"
                    value={activeEval.sku}
                    onChange={(e) => updateActiveOverrides({ sku: e.target.value })}
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm font-mono uppercase text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Category
                  </label>
                  <select
                    value={activeEval.category}
                    onChange={(e) =>
                      updateActiveOverrides({ category: e.target.value as ProductCategory })
                    }
                    className="w-full h-10 px-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  >
                    {categoryChoices.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Collection Label
                  </label>
                  <input
                    type="text"
                    value={activeEval.collection}
                    onChange={(e) => updateActiveOverrides({ collection: e.target.value })}
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm uppercase text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Colorway Name
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Color swatch"
                      value={activeEval.colorHex}
                      onChange={(e) => updateActiveOverrides({ colorHex: e.target.value })}
                      className="w-10 h-10 border border-[#CBD5E1] p-0.5 bg-white cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={activeEval.colorName}
                      onChange={(e) => updateActiveOverrides({ colorName: e.target.value })}
                      className="flex-1 min-w-0 h-10 px-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                    />
                  </div>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2.5 text-sm text-[#0A0A0A] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={activeEval.featured}
                      onChange={(e) => updateActiveOverrides({ featured: e.target.checked })}
                      className="w-4 h-4 accent-[#0A0A0A]"
                    />
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Star className="w-3.5 h-3.5 text-[#0A0A0A]" aria-hidden="true" />
                      Feature on Storefront Homepage
                    </span>
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Product Description
                  </label>
                  <textarea
                    rows={3}
                    value={activeEval.description}
                    onChange={(e) => updateActiveOverrides({ description: e.target.value })}
                    className="w-full p-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Size Inventory ({activeEval.totalUnits} total units)
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {ALL_SIZES.map((sz) => (
                      <div key={sz} className="border border-[#E2E8F0] p-2 bg-[#FAFAFA]">
                        <span className="block text-[10px] font-mono font-semibold text-[#64748B] mb-1">
                          {sz}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={activeEval.sizeStock[sz] ?? 0}
                          onChange={(e) => handleSizeStockChange(sz, e.target.value)}
                          className="w-full h-8 px-2 border border-[#CBD5E1] bg-white text-xs font-mono text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Optional External Product Link (https://...)
                  </label>
                  <input
                    type="url"
                    value={activeEval.externalProductUrl}
                    onChange={(e) =>
                      updateActiveOverrides({ externalProductUrl: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full h-10 px-3 border border-[#CBD5E1] text-sm font-mono text-[#0A0A0A] focus:outline-none focus:border-[#0A0A0A]"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right 5 Columns: Live Storefront Card Preview + Multi-Product Actions */}
          <aside className="xl:col-span-5 xl:sticky xl:top-24 space-y-4">
            <section className="bg-white border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#475569] inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#0A0A0A]" aria-hidden="true" />
                  <span>Live Preview · Product #{activeDraft.sequenceNumber}</span>
                </p>
                <span
                  className={`text-[10px] font-mono uppercase tracking-[0.12em] px-2 py-0.5 border ${
                    activeEval.isFilled
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {activeEval.isFilled ? 'Filled & Ready' : 'Draft'}
                </span>
              </div>

              <div className="relative aspect-[4/5] bg-[#F5F5F5] border border-[#E2E8F0] overflow-hidden">
                {activeDraft.images.length > 0 ? (
                  <>
                    <img
                      src={activeDraft.images[safeSlideIndex]}
                      alt={activeEval.name || 'Product preview'}
                      className="w-full h-full object-cover"
                    />
                    {activeDraft.images.length > 1 && (
                      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
                        <button
                          type="button"
                          aria-label="Previous preview photo"
                          onClick={() =>
                            setPreviewSlideIndex(
                              (prev) => (prev - 1 + totalPreviewSlides) % totalPreviewSlides
                            )
                          }
                          className="w-8 h-8 bg-white/90 text-[#0A0A0A] flex items-center justify-center hover:bg-white cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="bg-black/75 text-white text-[10px] font-mono px-2 py-0.5">
                          {safeSlideIndex + 1} / {totalPreviewSlides}
                        </span>
                        <button
                          type="button"
                          aria-label="Next preview photo"
                          onClick={() =>
                            setPreviewSlideIndex((prev) => (prev + 1) % totalPreviewSlides)
                          }
                          className="w-8 h-8 bg-white/90 text-[#0A0A0A] flex items-center justify-center hover:bg-white cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-8">
                    <GarmentVisual
                      product={activeEval.previewProduct}
                      colorHex={activeEval.colorHex}
                      accentHex={activeEval.accentHex}
                      className="w-full h-full"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
                  {activeEval.category} · {activeEval.collection}
                </p>
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="font-display text-base font-semibold text-[#0A0A0A]">
                    {activeEval.name || 'Product Title Preview'}
                  </h4>
                  <span className="font-mono text-sm font-semibold text-[#0A0A0A] tabular-nums shrink-0">
                    {activeEval.basePriceUsd > 0
                      ? formatStorePrice(activeEval.basePriceUsd)
                      : '—'}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                  {activeEval.previewProduct.description}
                </p>
              </div>

              {/* Action Buttons — Never auto-publish; either + Add Next or Review All */}
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                <button
                  type="button"
                  onClick={handleOpenNextProduct}
                  className={`w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
                    canAddNext
                      ? 'border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#F8FAFC]'
                      : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#94A3B8]'
                  }`}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Collapse &amp; Add Next Product</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenReview}
                  className={`w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                    readyCount > 0
                      ? 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
                      : 'bg-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <ListChecks className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Review All Products ({readyCount}) &amp; Publish
                  </span>
                </button>

                {!activeEval.isFilled && (
                  <p className="text-[11px] text-[#64748B] text-center">
                    Required to unlock + :{' '}
                    <span className="font-medium text-[#0A0A0A]">
                      {activeEval.missingRequirements.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            </section>

            {/* Session Published History */}
            {sessionPublished.length > 0 && (
              <section className="bg-white border border-[#E2E8F0] p-4 space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569]">
                  Published This Session ({sessionPublished.length})
                </p>
                <div className="divide-y divide-[#F1F5F9]">
                  {sessionPublished.slice(0, 6).map((prod) => (
                    <div
                      key={prod.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-[#0A0A0A] truncate">{prod.name}</span>
                      <button
                        type="button"
                        onClick={() => onOpenProduct?.(prod)}
                        className="text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
