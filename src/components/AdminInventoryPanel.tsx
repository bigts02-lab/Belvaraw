import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Github,
  Image as ImageIcon,
  Link as LinkIcon,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product, ProductCategory, SizeKey } from '../types';
import {
  type DeleteChallengeWord,
  matchesDeleteChallengeWord,
  pickDeleteChallengeWord,
} from '../utils/dailyEmailComposer';
import {
  ALL_SIZES,
  calculateProductTotalStock,
  convertToBaseUsd,
  getCurrencySymbol,
  getEffectiveThreshold,
  getStockStatus,
} from '../utils/inventoryLogic';
import { compressImageFileToDataUrl, sanitizeOptionalProductUrl } from '../utils/reviewsLogic';
import { AdminGitHubImportModal } from './AdminGitHubImportModal';
import { GarmentVisual } from './GarmentVisual';

const BASE_CATEGORIES: ProductCategory[] = [
  'Men',
  'Tops',
  'Bottoms',
  'Outerwear',
  'Tracksuits',
  'Women',
  'Bags',
  'Shoes',
  'Accessories',
];

interface AdminInventoryPanelProps {
  onOpenQuickDrop?: () => void;
}

export function AdminInventoryPanel({ onOpenQuickDrop }: AdminInventoryPanelProps = {}) {
  const {
    products,
    alertSettings,
    storeSettings,
    formatStorePrice,
    adjustSizeStock,
    restockProduct,
    updateProductThreshold,
    updateProductPrice,
    applyProductDiscount,
    createProduct,
    deleteAllProducts,
    restoreStarterCatalog,
  } = useStore();
  const currencySymbol = getCurrencySymbol(storeSettings.currency);

  const [inventorySection, setInventorySection] = useState<'catalog' | 'attention' | 'tools'>('catalog');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'low_stock' | 'out_of_stock' | 'healthy'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(products[0]?.id ?? null);
  const [customPriceInputs, setCustomPriceInputs] = useState<Record<string, string>>({});
  const [discountBusyId, setDiscountBusyId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showGitHubModal, setShowGitHubModal] = useState(false);
  const [previewGallery, setPreviewGallery] = useState<{
    product: Product;
    imageIndex: number;
  } | null>(null);

  // Two-Step Delete All Store Products Confirmation State
  const [deleteAllStep, setDeleteAllStep] = useState<0 | 1 | 2>(0);
  const [challengeWord, setChallengeWord] = useState<DeleteChallengeWord>('confirm');
  const [typedChallenge, setTypedChallenge] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);

  const openDeleteAllStepOne = () => {
    if (products.length === 0) return;
    setTypedChallenge('');
    setDeleteAllStep(1);
  };

  const proceedToDeleteStepTwo = () => {
    setChallengeWord(pickDeleteChallengeWord());
    setTypedChallenge('');
    setDeleteAllStep(2);
  };

  const closeDeleteAllModal = () => {
    setDeleteAllStep(0);
    setTypedChallenge('');
  };

  const handleConfirmDeleteAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchesDeleteChallengeWord(typedChallenge, challengeWord)) return;
    setDeletingAll(true);
    await deleteAllProducts();
    setDeletingAll(false);
    closeDeleteAllModal();
  };

  // Create Product Form State
  const [newName, setNewName] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newCategory, setNewCategory] = useState<ProductCategory>('Tops');
  const [newCollection, setNewCollection] = useState('Signature 26');
  const [newPrice, setNewPrice] = useState('185.00');
  const [newCost, setNewCost] = useState('55.00');
  const [newColorName, setNewColorName] = useState('Obsidian Black');
  const [newColorHex, setNewColorHex] = useState('#141414');
  const [newThreshold, setNewThreshold] = useState('6');
  const [newUnitsPerSize, setNewUnitsPerSize] = useState('4');
  const [newDesc, setNewDesc] = useState('');
  const [newImages, setNewImages] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [newExternalLink, setNewExternalLink] = useState('');
  const [createError, setCreateError] = useState('');

  const attentionProducts = useMemo(() => {
    return products.filter((p) => {
      const total = calculateProductTotalStock(p.sizeStock);
      const threshold = getEffectiveThreshold(p, alertSettings.globalThreshold);
      const status = getStockStatus(total, threshold);
      return status === 'low_stock' || status === 'out_of_stock';
    });
  }, [products, alertSettings.globalThreshold]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const total = calculateProductTotalStock(p.sizeStock);
      const threshold = getEffectiveThreshold(p, alertSettings.globalThreshold);
      const status = getStockStatus(total, threshold);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, search, statusFilter, alertSettings.globalThreshold]);

  const handleDeviceImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setCreateError('');
    setUploadingImages(true);
    try {
      const remainingSlots = Math.max(0, 6 - newImages.length);
      const selectedFiles = Array.from(files).slice(0, remainingSlots);
      const processed: string[] = [];
      for (const file of selectedFiles) {
        const dataUrl = await compressImageFileToDataUrl(file);
        processed.push(dataUrl);
      }
      if (processed.length > 0) {
        setNewImages((prev) => [...prev, ...processed].slice(0, 6));
      }
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Unable to load one of the selected images.'
      );
    } finally {
      setUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newSku.trim()) {
      setCreateError('Product name and SKU are required.');
      return;
    }
    const priceNum = Number(newPrice);
    const costNum = Number(newCost);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setCreateError('Enter a valid retail price.');
      return;
    }
    const linkCheck = sanitizeOptionalProductUrl(newExternalLink);
    if (!linkCheck.ok) {
      setCreateError(linkCheck.error || 'Please enter a valid product link.');
      return;
    }

    const perSize = Math.max(0, Math.min(200, Math.floor(Number(newUnitsPerSize) || 0)));
    const initialSizeStock: Record<SizeKey, number> = {
      S: perSize,
      M: perSize,
      L: perSize,
      XL: perSize,
      '2XL': Math.max(0, Math.floor(perSize / 2)),
      '3XL': Math.max(0, Math.floor(perSize / 2)),
    };

    const basePriceUsd = convertToBaseUsd(priceNum, storeSettings.currency, storeSettings.exchangeRates);
    const baseCostUsd = Number.isFinite(costNum)
      ? convertToBaseUsd(costNum, storeSettings.currency, storeSettings.exchangeRates)
      : Number((basePriceUsd * 0.35).toFixed(2));

    await createProduct({
      name: newName,
      sku: newSku,
      category: newCategory,
      collection: newCollection,
      price: basePriceUsd,
      costPrice: baseCostUsd,
      description: newDesc.trim() || `${newName.trim()} tailored for Belvaraw Raw Fashion Hub ${newCollection}.`,
      colorName: newColorName,
      colorHex: newColorHex,
      lowStockThreshold: Math.max(1, Math.floor(Number(newThreshold) || 6)),
      initialSizeStock,
      images: newImages,
      externalProductUrl: linkCheck.url,
    });

    setNewName('');
    setNewSku('');
    setNewDesc('');
    setNewImages([]);
    setNewExternalLink('');
    setCreateError('');
    setShowCreateModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Section Selector Bar */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Inventory workspace sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { id: 'catalog', label: `1. Catalog & Stock (${products.length})` },
              { id: 'attention', label: `2. Low & Sold-Out (${attentionProducts.length})` },
              { id: 'tools', label: '3. Import & Catalog Tools' },
            ] as const
          ).map((tab) => {
            const active = inventorySection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setInventorySection(tab.id)}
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

        <div className="flex flex-wrap items-center gap-2">
          {onOpenQuickDrop && (
            <button
              type="button"
              onClick={onOpenQuickDrop}
              data-testid="inventory-open-quick-drop-btn"
              className="h-9 px-3.5 bg-[#0A0A0A] text-white text-xs sm:text-sm font-semibold hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quick Drop Product</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowGitHubModal(true)}
            data-testid="open-github-fetch-review-btn"
            className="h-9 px-3.5 border border-[#CBD5E1] bg-white text-[#0A0A0A] text-xs sm:text-sm font-semibold hover:border-[#0A0A0A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Github className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Fetch &amp; Review GitHub</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="h-9 px-3.5 bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: CATALOG & STOCK TABLE */}
      {inventorySection === 'catalog' && (
        <div className="space-y-4">
          {/* Search & Stock Health Selector */}
          <div className="bg-white border border-[#E2E8F0] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'all', label: 'All SKUs' },
                  { key: 'low_stock', label: 'Low Stock' },
                  { key: 'out_of_stock', label: 'Out of Stock' },
                  { key: 'healthy', label: 'Healthy' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`h-9 px-3.5 text-xs sm:text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === tab.key
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product..."
                aria-label="Search inventory"
                className="w-full h-9 pl-9 pr-3 bg-white border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {/* Inventory Table */}
          <div className="bg-white border border-[#E2E8F0] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <th className="py-3.5 px-5">Product &amp; SKU</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4 text-right">Price</th>
              <th className="py-3.5 px-4 text-right">Units Sold</th>
              <th className="py-3.5 px-4 text-right">Threshold</th>
              <th className="py-3.5 px-4 text-right">Total Stock</th>
              <th className="py-3.5 px-4">Health</th>
              <th className="py-3.5 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-sm">
            {products.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-12 text-center space-y-4">
                  <p className="text-base font-semibold text-[#0A0A0A]">
                    No products in your store catalog
                  </p>
                  <p className="text-sm text-[#475569] max-w-md mx-auto">
                    All store products have been cleared. You can add a new product or restore the starter catalog anytime.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowGitHubModal(true)}
                      className="h-10 px-4 rounded-md bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#1D4ED8] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Github className="w-4 h-4" aria-hidden="true" />
                      Fetch &amp; Review GitHub
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(true)}
                      className="h-10 px-4 rounded-md bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] cursor-pointer"
                    >
                      Add Product
                    </button>
                    <button
                      type="button"
                      onClick={() => void restoreStarterCatalog()}
                      className="h-10 px-4 rounded-md border border-[#CBD5E1] bg-white text-[#0A0A0A] text-sm font-medium hover:border-[#0A0A0A] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      Restore Starter Catalog
                    </button>
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-sm text-[#64748B]">
                  No products match your search or stock filter.
                </td>
              </tr>
            ) : (
              filtered.map((product) => {
              const totalStock = calculateProductTotalStock(product.sizeStock);
              const threshold = getEffectiveThreshold(product, alertSettings.globalThreshold);
              const status = getStockStatus(totalStock, threshold);
              const isExpanded = expandedId === product.id;

              return (
                <React.Fragment key={product.id}>
                  <tr className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => setPreviewGallery({ product, imageIndex: 0 })}
                          aria-label={`Inspect images for ${product.name}`}
                          className="w-12 h-15 rounded bg-[#F1F5F9] border border-[#CBD5E1] overflow-hidden shrink-0 hover:border-[#1D4ED8] transition-colors cursor-pointer relative group"
                        >
                          <GarmentVisual
                            product={product}
                            colorHex={product.colors[0]?.hex}
                            accentHex={product.colors[0]?.accentHex}
                            className="w-full h-full object-cover"
                            compact
                          />
                          {product.images.length > 1 && (
                            <span className="absolute bottom-0 right-0 bg-[#0A0A0A]/80 text-white text-[10px] font-mono px-1 leading-tight">
                              {product.images.length}
                            </span>
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0A0A0A]">
                            {product.name}
                          </p>
                          <p className="text-xs font-mono text-[#64748B] mt-0.5">
                            {product.sku} · {product.collection}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-sm text-[#475569]">{product.category}</td>
                    <td className="py-3.5 px-4 text-sm font-mono tabular-nums text-right text-[#0A0A0A]">
                      <div className="flex flex-col items-end">
                        <span>{formatStorePrice(product.price)}</span>
                        {product.originalPrice && product.originalPrice > product.price && product.discountPercent ? (
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            <span className="line-through text-[#94A3B8] font-normal mr-1">
                              {formatStorePrice(product.originalPrice)}
                            </span>
                            -{product.discountPercent}%
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-sm font-mono tabular-nums text-right text-[#475569]">
                      {product.unitsSold}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        aria-label={`Low stock threshold for ${product.name}`}
                        value={product.lowStockThreshold}
                        onChange={(e) =>
                          updateProductThreshold(product.id, Number(e.target.value) || 1)
                        }
                        className="w-16 h-8 px-2 text-right rounded border border-[#CBD5E1] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-sm font-mono font-semibold tabular-nums text-right text-[#0A0A0A]">
                      {totalStock}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      {status === 'out_of_stock' ? (
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">Out of Stock</span>
                      ) : status === 'low_stock' ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">Low Stock</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] border border-blue-200">Healthy</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : product.id)}
                          className="px-3 py-1.5 rounded-md border border-[#CBD5E1] text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] cursor-pointer"
                        >
                          {isExpanded ? 'Hide Sizes' : 'Adjust Sizes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => restockProduct(product.id, 5)}
                          aria-label={`Restock ${product.name} by 30 units`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#0A0A0A] text-white text-xs font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          +30
                        </button>
                      </div>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-[#F8FAFC]">
                      <td colSpan={8} className="px-5 py-4 border-t border-[#E2E8F0] space-y-4">
                        {/* Product Images Strip inside Admin Expanded View */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                            {product.images.length > 0 ? (
                              product.images.map((imgSrc, imgIdx) => (
                                <button
                                  key={`${product.id}-img-${imgIdx}`}
                                  type="button"
                                  onClick={() => setPreviewGallery({ product, imageIndex: imgIdx })}
                                  aria-label={`View photo ${imgIdx + 1} of ${product.name}`}
                                  className="w-16 h-20 rounded bg-white border border-[#CBD5E1] hover:border-[#1D4ED8] overflow-hidden shrink-0 cursor-pointer"
                                >
                                  <img
                                    src={imgSrc}
                                    alt={`${product.name} view ${imgIdx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ))
                            ) : (
                              <div className="w-16 h-20 rounded bg-white border border-[#CBD5E1] overflow-hidden shrink-0">
                                <GarmentVisual
                                  product={product}
                                  colorHex={product.colors[0]?.hex}
                                  accentHex={product.colors[0]?.accentHex}
                                  className="w-full h-full object-cover"
                                  compact
                                />
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setPreviewGallery({ product, imageIndex: 0 })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#1D4ED8] bg-white text-xs font-medium text-[#1D4ED8] hover:bg-blue-50 shrink-0 self-start sm:self-center cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Inspect Photos ({Math.max(1, product.images.length)})
                            </span>
                          </button>
                        </div>

                        {/* Live Pricing & Cart Discount Notification Controls */}
                        <div className="p-3.5 bg-white border border-[#E2E8F0] space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Tag className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                              <p className="text-sm font-semibold text-[#0A0A0A]">
                                Pricing &amp; Cart Discount Alerts
                              </p>
                              {product.discountPercent ? (
                                <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  {product.discountPercent}% OFF Active
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs text-[#475569]">
                              Applying a discount updates live bag totals and emails shoppers who have this piece in their cart.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {([10, 15, 20, 30] as const).map((pct) => {
                                const isActivePct = product.discountPercent === pct;
                                return (
                                  <button
                                    key={pct}
                                    type="button"
                                    disabled={discountBusyId === product.id}
                                    data-testid={`admin-discount-${product.id}-${pct}`}
                                    onClick={async () => {
                                      setDiscountBusyId(product.id);
                                      await applyProductDiscount(product.id, pct);
                                      setDiscountBusyId(null);
                                    }}
                                    className={`h-8 px-2.5 text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                                      isActivePct
                                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                                        : 'bg-[#F8FAFC] text-[#0A0A0A] border-[#CBD5E1] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                                    }`}
                                  >
                                    {discountBusyId === product.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin inline mr-1" />
                                    ) : null}
                                    {pct}% Off
                                  </button>
                                );
                              })}

                              {product.discountPercent && product.discountPercent > 0 ? (
                                <button
                                  type="button"
                                  disabled={discountBusyId === product.id}
                                  data-testid={`admin-discount-clear-${product.id}`}
                                  onClick={async () => {
                                    setDiscountBusyId(product.id);
                                    await applyProductDiscount(product.id, 0);
                                    setDiscountBusyId(null);
                                  }}
                                  className="h-8 px-2.5 text-xs font-medium border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0A0A0A] hover:text-[#0A0A0A] cursor-pointer disabled:opacity-50"
                                >
                                  Clear Discount
                                </button>
                              ) : null}
                            </div>

                            <div className="flex items-center gap-2">
                              <label
                                htmlFor={`admin-price-${product.id}`}
                                className="text-xs text-[#475569] whitespace-nowrap"
                              >
                                Custom ({currencySymbol}):
                              </label>
                              <input
                                id={`admin-price-${product.id}`}
                                type="number"
                                step="0.01"
                                min="1"
                                value={customPriceInputs[product.id] ?? ''}
                                onChange={(e) =>
                                  setCustomPriceInputs((prev) => ({
                                    ...prev,
                                    [product.id]: e.target.value,
                                  }))
                                }
                                placeholder={String(
                                  Math.round(
                                    product.price *
                                      (storeSettings.currency === 'USD'
                                        ? 1
                                        : storeSettings.exchangeRates[storeSettings.currency] || 1)
                                  )
                                )}
                                className="w-24 h-8 px-2 border border-[#CBD5E1] text-xs font-mono tabular-nums text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                              />
                              <button
                                type="button"
                                disabled={
                                  discountBusyId === product.id ||
                                  !customPriceInputs[product.id]?.trim()
                                }
                                onClick={async () => {
                                  const raw = Number(customPriceInputs[product.id]);
                                  if (!Number.isFinite(raw) || raw <= 0) return;
                                  const baseUsd = convertToBaseUsd(
                                    raw,
                                    storeSettings.currency,
                                    storeSettings.exchangeRates
                                  );
                                  setDiscountBusyId(product.id);
                                  await updateProductPrice(product.id, baseUsd);
                                  setCustomPriceInputs((prev) => ({ ...prev, [product.id]: '' }));
                                  setDiscountBusyId(null);
                                }}
                                className="h-8 px-3 bg-[#0A0A0A] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-40"
                              >
                                Apply Price
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                          <p className="text-sm font-medium text-[#0A0A0A]">
                            Live Size Inventory Matrix — Adjusting total below {threshold} units automatically triggers a low-stock email alert.
                          </p>
                          <span className="text-xs font-mono text-[#475569]">
                            Retail Stock Value: {formatStorePrice(totalStock * product.price)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          {ALL_SIZES.map((sz) => {
                            const qty = product.sizeStock[sz] ?? 0;
                            return (
                              <div
                                key={sz}
                                className="bg-white border border-[#E2E8F0] rounded-md p-3 flex items-center justify-between"
                              >
                                <div>
                                  <p className="text-xs font-mono text-[#64748B]">Size {sz}</p>
                                  <p
                                    className={`text-sm font-mono font-semibold tabular-nums ${
                                      qty === 0 ? 'text-red-600' : 'text-[#0A0A0A]'
                                    }`}
                                  >
                                    {qty}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => adjustSizeStock(product.id, sz, qty - 1)}
                                    disabled={qty === 0}
                                    aria-label={`Decrease ${product.name} size ${sz} stock`}
                                    className="w-7 h-7 rounded border border-[#CBD5E1] inline-flex items-center justify-center hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:text-[#CBD5E1] cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => adjustSizeStock(product.id, sz, qty + 1)}
                                    aria-label={`Increase ${product.name} size ${sz} stock`}
                                    className="w-7 h-7 rounded border border-[#CBD5E1] inline-flex items-center justify-center hover:border-[#1D4ED8] hover:text-[#1D4ED8] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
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
            })
            )}
          </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: LOW & SOLD-OUT RESTOCK QUEUE */}
      {inventorySection === 'attention' && (
        <section className="bg-white border border-[#E2E8F0]">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
                Low-Stock &amp; Sold-Out Restock Queue
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">
                Every product currently at or below its low-stock alert threshold.
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {attentionProducts.length} SKU{attentionProducts.length === 1 ? '' : 's'} needing stock
            </span>
          </div>

          {attentionProducts.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#475569]">
              All store editions are healthy and above their configured low-stock limits.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {attentionProducts.map((product) => {
                const totalStock = calculateProductTotalStock(product.sizeStock);
                const threshold = getEffectiveThreshold(product, alertSettings.globalThreshold);
                const status = getStockStatus(totalStock, threshold);
                return (
                  <div
                    key={product.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewGallery({ product, imageIndex: 0 })}
                        aria-label={`Inspect images for ${product.name}`}
                        className="w-12 h-15 bg-[#F1F5F9] border border-[#CBD5E1] overflow-hidden shrink-0 hover:border-[#1D4ED8] cursor-pointer"
                      >
                        <GarmentVisual
                          product={product}
                          colorHex={product.colors[0]?.hex}
                          accentHex={product.colors[0]?.accentHex}
                          className="w-full h-full object-cover"
                          compact
                        />
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                          {product.name}
                        </p>
                        <p className="text-xs font-mono text-[#64748B] mt-0.5">
                          {product.sku} · {product.category} · {totalStock} left (limit {threshold})
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold border ${
                          status === 'out_of_stock'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {status === 'out_of_stock' ? 'Out of Stock' : 'Low Stock'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedId(product.id);
                          setStatusFilter('all');
                          setInventorySection('catalog');
                        }}
                        className="h-9 px-3 border border-[#CBD5E1] text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] cursor-pointer"
                      >
                        Edit Sizes
                      </button>
                      <button
                        type="button"
                        onClick={() => restockProduct(product.id, 5)}
                        className="h-9 px-3.5 bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Restock +30
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: IMPORT & CATALOG TOOLS */}
      {inventorySection === 'tools' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white border border-[#E2E8F0] p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                Add New Store Product
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Create a new clothing, bag, shoe, or accessory listing with custom SKU, pricing, color, and size stock.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="h-10 px-4 bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add New Product
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                Fetch &amp; Review Products from GitHub
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Connect your GitHub repository, scan JSON/CSV catalogs or product photo folders, and approve products before import.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowGitHubModal(true)}
                className="h-10 px-4 bg-[#0A0A0A] text-white text-sm font-semibold hover:bg-[#1D4ED8] inline-flex items-center gap-2 cursor-pointer"
              >
                <Github className="w-4 h-4" aria-hidden="true" />
                Open GitHub Importer
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                Restore Starter Catalog
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Re-seed the signature Belvaraw Raw Fashion Hub clothes, bags, shoes, and accessories collection anytime.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => void restoreStarterCatalog()}
                className="h-10 px-4 border border-[#0A0A0A] bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-[#0A0A0A] hover:text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Restore Starter Catalog
              </button>
            </div>
          </div>

          <div className="bg-white border border-red-200 p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-red-700">
                Delete All Store Products
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Clear all {products.length} product{products.length === 1 ? '' : 's'} from your live catalog using two-step typed verification.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={openDeleteAllStepOne}
                disabled={products.length === 0}
                className="h-10 px-4 border border-red-300 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Delete All Products
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Add Edition Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add new store product"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setShowCreateModal(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateProduct}
            noValidate
            className="relative z-10 w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                Add New Store Product
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-md inline-flex items-center justify-center text-[#0A0A0A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-3">
                {createError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="new-prod-name" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Product Name
                </label>
                <input
                  id="new-prod-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="RFH RAW DENIM OVERSHIRT"
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="new-prod-sku" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  SKU Code
                </label>
                <input
                  id="new-prod-sku"
                  type="text"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  placeholder="RFH-OUT-023"
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm font-mono text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="new-prod-cat" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Category
                </label>
                <select
                  id="new-prod-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ProductCategory)}
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                >
                  {Array.from(
                    new Set<string>([
                      ...BASE_CATEGORIES,
                      ...storeSettings.categories.map((c) => c.slug),
                    ])
                  ).map((slug) => {
                    const matched = storeSettings.categories.find((c) => c.slug === slug);
                    return (
                      <option key={slug} value={slug}>
                        {matched ? `${matched.label} (${slug})` : slug}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="new-prod-col" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Collection
                </label>
                <input
                  id="new-prod-col"
                  type="text"
                  value={newCollection}
                  onChange={(e) => setNewCollection(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="new-prod-price" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Price ({currencySymbol})
                </label>
                <input
                  id="new-prod-price"
                  type="number"
                  step="0.01"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-md border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="new-prod-cost" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Unit Cost ({currencySymbol})
                </label>
                <input
                  id="new-prod-cost"
                  type="number"
                  step="0.01"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-md border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="new-prod-units" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Units / Size
                </label>
                <input
                  id="new-prod-units"
                  type="number"
                  value={newUnitsPerSize}
                  onChange={(e) => setNewUnitsPerSize(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-md border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="new-prod-thresh" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Alert Limit
                </label>
                <input
                  id="new-prod-thresh"
                  type="number"
                  value={newThreshold}
                  onChange={(e) => setNewThreshold(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-md border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="new-color-name" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Primary Colorway
                </label>
                <input
                  id="new-color-name"
                  type="text"
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="new-color-hex" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                  Swatch Color
                </label>
                <input
                  id="new-color-hex"
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="w-full h-10 p-1 rounded-md border border-[#CBD5E1] bg-white cursor-pointer"
                />
              </div>
            </div>

            {/* Product Images from Device */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="new-prod-images"
                  className="block text-sm font-medium text-[#0A0A0A]"
                >
                  Product Images from Device ({newImages.length}/6)
                </label>
                {newImages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNewImages([])}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <label
                htmlFor="new-prod-images"
                className={`flex flex-col items-center justify-center gap-1.5 border border-dashed border-[#94A3B8] hover:border-[#0A0A0A] rounded-md p-4 bg-[#F8FAFC] text-center cursor-pointer transition-colors ${
                  newImages.length >= 6 ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                {uploadingImages ? (
                  <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-5 h-5 text-[#475569]" aria-hidden="true" />
                )}
                <span className="text-xs font-semibold text-[#0A0A0A]">
                  {uploadingImages
                    ? 'Optimizing selected images...'
                    : 'Select Product Images from Device'}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Choose up to 6 JPG, PNG, or WebP photos from your phone or computer
                </span>
                <input
                  id="new-prod-images"
                  data-testid="admin-product-image-upload"
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingImages || newImages.length >= 6}
                  onChange={handleDeviceImageUpload}
                  className="sr-only"
                />
              </label>

              {newImages.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                  {newImages.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 24)}`}
                      className="relative aspect-square border border-[#CBD5E1] rounded overflow-hidden bg-[#F8FAFC] group"
                    >
                      <img
                        src={src}
                        alt={`Selected product photo ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute bottom-0 inset-x-0 bg-black/75 text-white text-[9px] uppercase tracking-[0.1em] text-center py-0.5">
                          Primary
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setNewImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove selected image ${idx + 1}`}
                        className="absolute top-1 right-1 w-5 h-5 bg-black/75 text-white rounded-full inline-flex items-center justify-center hover:bg-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Product Link */}
            <div>
              <label
                htmlFor="new-prod-link"
                className="flex items-center gap-1.5 text-sm font-medium text-[#0A0A0A] mb-1.5"
              >
                <LinkIcon className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                <span>Product Link (Optional)</span>
              </label>
              <input
                id="new-prod-link"
                data-testid="admin-product-link-input"
                type="url"
                value={newExternalLink}
                onChange={(e) => setNewExternalLink(e.target.value)}
                placeholder="https://example.com/product (optional)"
                className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="new-prod-desc" className="block text-sm font-medium text-[#0A0A0A] mb-1.5">
                Editorial Description
              </label>
              <textarea
                id="new-prod-desc"
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Heavyweight structured cut with tonal Belvaraw Raw Fashion Hub embroidery."
                className="w-full p-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2.5 rounded-md border border-[#CBD5E1] text-sm font-medium text-[#475569] hover:border-[#0A0A0A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingImages}
                data-testid="admin-publish-product-btn"
                className="px-5 py-2.5 rounded-md bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
              >
                Publish Product
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Image Gallery Lightbox Modal */}
      {previewGallery && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${previewGallery.product.name} product images`}
        >
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setPreviewGallery(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-xl bg-white border border-[#E2E8F0] rounded-lg shadow-2xl overflow-hidden">
            <div className="px-5 h-14 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0A0A0A] truncate">
                  {previewGallery.product.name}
                </p>
                <p className="text-xs font-mono text-[#64748B]">
                  {previewGallery.product.sku} · {previewGallery.product.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGallery(null)}
                aria-label="Close image preview"
                className="w-8 h-8 rounded-md inline-flex items-center justify-center hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-[#F8FAFC] flex items-center justify-center">
              <div className="w-full max-w-[360px] aspect-[3/4] bg-white border border-[#E2E8F0] rounded overflow-hidden">
                {previewGallery.product.images[previewGallery.imageIndex] ? (
                  <img
                    src={previewGallery.product.images[previewGallery.imageIndex]}
                    alt={`${previewGallery.product.name} studio photo ${previewGallery.imageIndex + 1}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <GarmentVisual
                    product={previewGallery.product}
                    colorHex={previewGallery.product.colors[0]?.hex}
                    accentHex={previewGallery.product.colors[0]?.accentHex}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>

            {previewGallery.product.images.length > 1 && (
              <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-white flex items-center justify-center gap-2 overflow-x-auto">
                {previewGallery.product.images.map((src, idx) => (
                  <button
                    key={src + idx}
                    type="button"
                    onClick={() =>
                      setPreviewGallery((curr) => (curr ? { ...curr, imageIndex: idx } : null))
                    }
                    className={`w-12 h-16 rounded border overflow-hidden shrink-0 cursor-pointer ${
                      previewGallery.imageIndex === idx
                        ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30'
                        : 'border-[#CBD5E1] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={src} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Two-Step Delete All Store Products Modal (Randomly switches between "confirm" and "delete") */}
      {deleteAllStep > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete all store products confirmation"
        >
          <div
            className="fixed inset-0 bg-black/60"
            onClick={closeDeleteAllModal}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white border border-red-200 rounded-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-800">
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <h3 className="font-display text-base font-bold">
                  {deleteAllStep === 1
                    ? 'Step 1 of 2: Are You Sure?'
                    : 'Step 2 of 2: Final Verification'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeDeleteAllModal}
                aria-label="Close delete confirmation"
                className="w-8 h-8 rounded-md inline-flex items-center justify-center text-red-900 hover:bg-red-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteAllStep === 1 ? (
              <div className="p-6 space-y-5">
                <p className="text-sm text-[#0A0A0A] font-semibold">
                  Are you sure you want to delete all {products.length} product
                  {products.length === 1 ? '' : 's'} from Belvaraw Raw Fashion Hub?
                </p>
                <p className="text-sm text-[#475569] leading-relaxed">
                  This will remove every product from your live storefront and inventory ledger. You will be asked for a second typed verification word on the next step before anything is deleted.
                </p>
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeDeleteAllModal}
                    className="h-10 px-4 rounded-md border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:border-[#0A0A0A] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={proceedToDeleteStepTwo}
                    className="h-10 px-5 rounded-md bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer"
                  >
                    Yes, I’m Sure — Continue
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmDeleteAll} className="p-6 space-y-5">
                <p className="text-sm text-[#0A0A0A] leading-relaxed">
                  Are you sure? To permanently delete all{' '}
                  <strong>{products.length} store product{products.length === 1 ? '' : 's'}</strong>, type the exact word{' '}
                  <span
                    data-testid="delete-challenge-word"
                    className="inline-block px-2 py-0.5 mx-0.5 bg-red-50 border border-red-300 font-mono font-bold text-red-700"
                  >
                    {challengeWord}
                  </span>{' '}
                  below.
                </p>

                <div>
                  <label
                    htmlFor="delete-all-challenge-input"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Type “{challengeWord}” to delete all products
                  </label>
                  <input
                    id="delete-all-challenge-input"
                    type="text"
                    autoFocus
                    autoComplete="off"
                    value={typedChallenge}
                    onChange={(e) => setTypedChallenge(e.target.value)}
                    placeholder={`Type ${challengeWord} here`}
                    className="w-full h-11 px-3.5 rounded-md border border-[#CBD5E1] font-mono text-sm text-[#0A0A0A] focus:outline-none focus:border-red-600"
                  />
                  {typedChallenge.trim().length > 0 &&
                    !matchesDeleteChallengeWord(typedChallenge, challengeWord) && (
                      <p className="text-xs text-red-600 mt-1.5">
                        Please type the exact word “{challengeWord}” to unlock deletion.
                      </p>
                    )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={closeDeleteAllModal}
                    className="h-10 px-4 rounded-md border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:border-[#0A0A0A] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      deletingAll || !matchesDeleteChallengeWord(typedChallenge, challengeWord)
                    }
                    className="h-10 px-5 rounded-md bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:bg-red-300 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {deletingAll ? 'Deleting All Products...' : 'Permanently Delete All'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Fetch & Review Products from Connected GitHub Accounts Popup */}
      <AdminGitHubImportModal
        open={showGitHubModal}
        onClose={() => setShowGitHubModal(false)}
      />
    </div>
  );
}
