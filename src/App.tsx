import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { BagAndCheckoutDrawer } from './components/BagAndCheckoutDrawer';
import { CatalogPage } from './components/CatalogPage';
import { CustomerAccountDashboard } from './components/CustomerAccountDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingBagWidget } from './components/FloatingBagWidget';
import { FrontPage } from './components/FrontPage';
import { FullScreenProductViewer } from './components/FullScreenProductViewer';
import { InfoPageView } from './components/InfoPageView';
import {
  Navbar,
  type AppView,
  type CatalogAvailabilityFilter,
  type CatalogSortOption,
} from './components/Navbar';
import { OrderConfirmationPopup } from './components/OrderConfirmationPopup';
import { ProductDetailPage } from './components/ProductDetailPage';
import { QuickViewDrawer } from './components/QuickViewDrawer';
import { RealtimeLoadingBar } from './components/RealtimeLoadingBar';
import { SitemapPage } from './components/SitemapPage';
import { StoreFooter } from './components/StoreFooter';
import { StorefrontHome } from './components/StorefrontHome';
import { StoreReviewsPage } from './components/StoreReviewsPage';
import { StoreStylistDrawer } from './components/StoreStylistDrawer';
import { StoreProvider, useStore } from './context/StoreContext';
import type { Product } from './types';
import {
  getInfoPagePath,
  resolveInfoPageFromPath,
  type InfoPageSlug,
} from './utils/infoPages';
import { getCatalogPath, isReviewsPath, isSitemapPath } from './utils/sitemap';

interface ResolvedRoute {
  view: AppView;
  category: string;
  productId: string | null;
  skuParam: string | null;
  infoPage: InfoPageSlug | null;
}

function resolveInitialRoute(): ResolvedRoute {
  if (typeof window === 'undefined') {
    return { view: 'front', category: 'All', productId: null, skuParam: null, infoPage: null };
  }

  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname;
  const lowerPath = path.toLowerCase();
  const categoryParam = params.get('category')?.trim() || '';
  const skuParam = params.get('sku')?.trim() || null;

  const matchedInfo = resolveInfoPageFromPath(lowerPath);
  if (matchedInfo) {
    return { view: 'info', category: 'All', productId: null, skuParam: null, infoPage: matchedInfo };
  }
  if (isSitemapPath(lowerPath)) {
    return { view: 'sitemap', category: 'All', productId: null, skuParam: null, infoPage: null };
  }
  if (isReviewsPath(lowerPath)) {
    return { view: 'reviews', category: 'All', productId: null, skuParam: null, infoPage: null };
  }
  if (lowerPath.startsWith('/admin')) {
    return { view: 'admin', category: 'All', productId: null, skuParam: null, infoPage: null };
  }
  if (lowerPath.startsWith('/account')) {
    return { view: 'account', category: 'All', productId: null, skuParam: null, infoPage: null };
  }
  if (lowerPath.startsWith('/product/')) {
    const id = decodeURIComponent(path.slice('/product/'.length).split('/')[0] || '');
    if (id) {
      return { view: 'product', category: 'All', productId: id, skuParam: null, infoPage: null };
    }
  }
  if (lowerPath.startsWith('/catalog') || lowerPath.startsWith('/collections')) {
    return {
      view: 'catalog',
      category: categoryParam || 'All',
      productId: null,
      skuParam,
      infoPage: null,
    };
  }
  if (lowerPath.startsWith('/store') || params.get('autostart') === '1') {
    if (categoryParam && categoryParam.toLowerCase() !== 'featured') {
      return {
        view: 'catalog',
        category: categoryParam,
        productId: null,
        skuParam,
        infoPage: null,
      };
    }
    return { view: 'home', category: 'All', productId: null, skuParam, infoPage: null };
  }

  return { view: 'front', category: 'All', productId: null, skuParam: null, infoPage: null };
}

function RawFashionHubShell() {
  const {
    products,
    activeToast,
    dismissToast,
    logQuickViewActivity,
    purchaseConfirmationPopupOrder,
    dismissPurchaseConfirmationPopup,
  } = useStore();
  const initialRoute = resolveInitialRoute();

  const [currentView, setCurrentView] = useState<AppView>(initialRoute.view);
  const [previousView, setPreviousView] = useState<AppView>('home');
  const [activeCategory, setActiveCategory] = useState<string>(initialRoute.category);
  const [activeInfoPage, setActiveInfoPage] = useState<InfoPageSlug>(
    initialRoute.infoPage ?? 'about'
  );
  const [pendingTrackingQuery, setPendingTrackingQuery] = useState<string>('');
  const [focusedAccountOrderId, setFocusedAccountOrderId] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [catalogAvailability, setCatalogAvailability] =
    useState<CatalogAvailabilityFilter>('all');
  const [catalogSort, setCatalogSort] = useState<CatalogSortOption>('featured');
  const [menuOpen, setMenuOpen] = useState(false);

  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    initialRoute.productId
  );
  const [pendingSkuParam, setPendingSkuParam] = useState<string | null>(initialRoute.skuParam);
  const [selectedProductColor, setSelectedProductColor] = useState<string | undefined>(
    undefined
  );
  const [quickViewProductId, setQuickViewProductId] = useState<string | null>(null);
  const [quickViewColor, setQuickViewColor] = useState<string | undefined>(undefined);
  const [fullScreenProductState, setFullScreenProductState] = useState<{
    productId: string;
    color?: string;
    slideIndex: number;
  } | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [startCheckout, setStartCheckout] = useState(false);
  const [prefilledDiscountCode, setPrefilledDiscountCode] = useState<string>('');
  const [stylistOpen, setStylistOpen] = useState(false);
  const [stylistFocusedProduct, setStylistFocusedProduct] = useState<Product | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');

  const handleOpenStylist = (product?: Product | null) => {
    setStylistFocusedProduct(product ?? (currentView === 'product' ? activeFullProduct : null));
    setStylistOpen(true);
  };

  const handleOpenAuth = (mode: AuthModalMode = 'signin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const quickViewProduct = quickViewProductId
    ? products.find((p) => p.id === quickViewProductId) ?? null
    : null;

  const fullScreenProduct = fullScreenProductState
    ? products.find((p) => p.id === fullScreenProductState.productId) ?? null
    : null;

  const activeFullProduct = selectedProductId
    ? products.find((p) => p.id === selectedProductId) ?? null
    : null;

  // Support direct SKU deep links from daily branded emails (e.g. /store?category=Outerwear&sku=RFH-OUT-001)
  useEffect(() => {
    if (!pendingSkuParam || products.length === 0) return;
    const match = products.find(
      (p) => p.sku.toLowerCase() === pendingSkuParam.toLowerCase()
    );
    if (match) {
      setSelectedProductId(match.id);
      setCurrentView('product');
      setPendingSkuParam(null);
    }
  }, [pendingSkuParam, products]);

  useEffect(() => {
    const onPopState = () => {
      const next = resolveInitialRoute();
      setCurrentView(next.view);
      setActiveCategory(next.category);
      setSelectedProductId(next.productId);
      setPendingSkuParam(next.skuParam);
      if (next.infoPage) setActiveInfoPage(next.infoPage);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const safePushPath = (targetPath: string) => {
    try {
      if (window.location.pathname + window.location.search !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {
      // Restricted iframe/webview environments may disallow pushState; React state navigation still works.
    }
  };

  const safeScrollTop = () => {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      try {
        window.scrollTo(0, 0);
      } catch {
        // Ignore scroll errors
      }
    }
  };

  const handleNavigate = (view: AppView, category?: string) => {
    setPendingSkuParam(null);
    setCurrentView(view);
    const nextCategory = category ?? activeCategory;
    if (category) setActiveCategory(category);

    let targetPath = '/store';
    if (view === 'front') targetPath = '/';
    else if (view === 'admin') targetPath = '/admin';
    else if (view === 'account') targetPath = '/account';
    else if (view === 'reviews') targetPath = '/reviews';
    else if (view === 'sitemap') targetPath = '/sitemap';
    else if (view === 'catalog') targetPath = getCatalogPath(nextCategory);
    else if (view === 'info') targetPath = getInfoPagePath(activeInfoPage);
    else if (view === 'product' && selectedProductId) {
      targetPath = `/product/${encodeURIComponent(selectedProductId)}`;
    }

    safePushPath(targetPath);
    safeScrollTop();
  };

  const handleOpenInfoPage = (page: InfoPageSlug, trackingCode?: string) => {
    setActiveInfoPage(page);
    setPendingTrackingQuery(page === 'track-order' ? trackingCode || '' : '');
    setCurrentView('info');
    setQuickViewProductId(null);

    const targetPath = getInfoPagePath(page);
    safePushPath(targetPath);
    safeScrollTop();
  };

  const handleResetCatalogFilters = () => {
    setCatalogSearch('');
    setCatalogAvailability('all');
    setCatalogSort('featured');
    setActiveCategory('All');
  };

  const handleOpenQuickView = (product: Product, preferredColor?: string) => {
    setFullScreenProductState(null);
    setQuickViewProductId(product.id);
    setQuickViewColor(preferredColor);
    logQuickViewActivity(product);
  };

  const handleExpandProduct = (
    product: Product,
    preferredColor?: string,
    slideIndex = 0
  ) => {
    setFullScreenProductState({
      productId: product.id,
      color: preferredColor,
      slideIndex,
    });
    logQuickViewActivity(product);
  };

  const handleOpenProduct = (product: Product, preferredColor?: string) => {
    if (currentView === 'home' || currentView === 'catalog') {
      setPreviousView(currentView);
    }
    setQuickViewProductId(null);
    setFullScreenProductState(null);
    setSelectedProductId(product.id);
    setSelectedProductColor(preferredColor);
    setCurrentView('product');
    logQuickViewActivity(product);

    const targetPath = `/product/${encodeURIComponent(product.id)}`;
    safePushPath(targetPath);
    safeScrollTop();
  };

  const handleOpenBag = (goCheckout = false) => {
    setStartCheckout(goCheckout);
    setBagOpen(true);
  };

  return (
    <div className="min-h-screen w-full max-w-full bg-white text-[#111111] overflow-x-clip">
      <RealtimeLoadingBar />
      {currentView === 'admin' ? (
        <AdminDashboard
          onReturnToStore={() => handleNavigate('home')}
          onOpenAuth={handleOpenAuth}
          onOpenStoreReviewsPage={() => handleNavigate('reviews')}
          onOpenProduct={handleOpenProduct}
        />
      ) : currentView === 'front' ? (
        <FrontPage
          onEnterStore={() => handleNavigate('home')}
          onNavigate={handleNavigate}
          onOpenInfoPage={handleOpenInfoPage}
        />
      ) : (
        <>
          <Navbar
            currentView={currentView}
            activeCategory={activeCategory}
            menuOpen={menuOpen}
            onMenuOpenChange={setMenuOpen}
            catalogSearch={catalogSearch}
            onCatalogSearchChange={setCatalogSearch}
            catalogAvailability={catalogAvailability}
            onCatalogAvailabilityChange={setCatalogAvailability}
            catalogSort={catalogSort}
            onCatalogSortChange={setCatalogSort}
            onResetCatalogFilters={handleResetCatalogFilters}
            onNavigate={handleNavigate}
            onOpenBag={() => handleOpenBag(false)}
            onOpenStylist={() => handleOpenStylist()}
            onOpenInfoPage={handleOpenInfoPage}
            onOpenAuth={handleOpenAuth}
          />

          <div
            key={`${currentView}-${currentView === 'product' ? selectedProductId : currentView === 'info' ? activeInfoPage : activeCategory}`}
            className="animate-rfh-page-enter"
          >
            {currentView === 'home' ? (
              <StorefrontHome
                onQuickView={handleOpenQuickView}
                onOpenProduct={handleOpenProduct}
                onNavigate={handleNavigate}
                onOpenInfoPage={handleOpenInfoPage}
                onOpenStylist={() => handleOpenStylist(null)}
                onComboAdded={() => handleOpenBag(false)}
              />
            ) : currentView === 'reviews' ? (
              <StoreReviewsPage
                onNavigate={handleNavigate}
                onOpenInfoPage={handleOpenInfoPage}
              />
            ) : currentView === 'sitemap' ? (
              <SitemapPage
                onNavigate={handleNavigate}
                onOpenInfoPage={handleOpenInfoPage}
                onOpenProduct={handleOpenProduct}
              />
            ) : currentView === 'product' && activeFullProduct ? (
              <ProductDetailPage
                product={activeFullProduct}
                initialColor={selectedProductColor}
                onBack={() => handleNavigate(previousView === 'catalog' ? 'catalog' : 'home')}
                onBuyNow={() => handleOpenBag(true)}
                onQuickView={handleOpenQuickView}
                onOpenProduct={handleOpenProduct}
                onExpandProduct={handleExpandProduct}
                onNavigate={handleNavigate}
                onOpenInfoPage={handleOpenInfoPage}
              />
            ) : currentView === 'account' ? (
              <CustomerAccountDashboard
                initialFocusedOrderId={focusedAccountOrderId}
                onNavigate={handleNavigate}
                onOpenAuth={handleOpenAuth}
                onOpenTrackOrder={(code) => handleOpenInfoPage('track-order', code)}
                onOpenInfoPage={handleOpenInfoPage}
                onOpenBag={() => handleOpenBag(false)}
              />
            ) : currentView === 'info' ? (
              <InfoPageView
                page={activeInfoPage}
                initialTrackingQuery={pendingTrackingQuery}
                onSelectPage={(slug) => handleOpenInfoPage(slug)}
                onNavigate={handleNavigate}
              />
            ) : (
              <CatalogPage
                initialCategory={activeCategory}
                search={catalogSearch}
                availability={catalogAvailability}
                sortBy={catalogSort}
                onResetFilters={handleResetCatalogFilters}
                onOpenMenu={() => setMenuOpen(true)}
                onQuickView={handleOpenQuickView}
                onOpenProduct={handleOpenProduct}
                onNavigate={handleNavigate}
                onOpenInfoPage={handleOpenInfoPage}
              />
            )}
          </div>

          {!bagOpen && (
            <StoreFooter
              onNavigate={handleNavigate}
              onOpenInfoPage={handleOpenInfoPage}
            />
          )}

          <QuickViewDrawer
            product={quickViewProduct}
            initialColor={quickViewColor}
            onClose={() => setQuickViewProductId(null)}
            onBuyNow={() => handleOpenBag(true)}
            onOpenFullProduct={handleOpenProduct}
            onExpandProduct={handleExpandProduct}
          />

          <BagAndCheckoutDrawer
            open={bagOpen}
            startInCheckout={startCheckout}
            initialDiscountCode={prefilledDiscountCode}
            onClose={() => {
              setBagOpen(false);
              setStartCheckout(false);
            }}
            onExpandProduct={handleExpandProduct}
          />

          <FullScreenProductViewer
            product={fullScreenProduct}
            initialColor={fullScreenProductState?.color}
            initialSlideIndex={fullScreenProductState?.slideIndex ?? 0}
            onClose={() => setFullScreenProductState(null)}
          />
        </>
      )}

      {/* Moveable Floating Bag Dock — visible & moveable across every user-facing page */}
      {currentView !== 'admin' && !bagOpen && (
        <FloatingBagWidget
          onOpenBag={() => handleOpenBag(false)}
          onNavigateCatalog={() => handleNavigate('catalog', 'All')}
          onApplyDiscountCodeToBag={(code) => setPrefilledDiscountCode(code)}
        />
      )}

      <StoreStylistDrawer
        open={stylistOpen}
        focusedProduct={stylistFocusedProduct}
        onClose={() => setStylistOpen(false)}
        onOpenProduct={(product) => handleOpenProduct(product)}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onOpenAdmin={() => handleNavigate('admin')}
        onOpenAccount={() => handleNavigate('account')}
        onOpenTrackOrder={() => handleOpenInfoPage('track-order')}
      />

      <OrderConfirmationPopup
        order={purchaseConfirmationPopupOrder}
        onClose={dismissPurchaseConfirmationPopup}
        onViewInAccount={(orderId) => {
          setFocusedAccountOrderId(orderId);
          dismissPurchaseConfirmationPopup();
          handleNavigate('account');
        }}
        onTrackOrder={(trackingCode) => {
          dismissPurchaseConfirmationPopup();
          handleOpenInfoPage('track-order', trackingCode);
        }}
      />

      {/* Subtle Action Feedback Toast */}
      {activeToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 max-w-sm px-4 py-3 border shadow-lg flex items-center justify-between gap-4 text-xs animate-rfh-fade-up ${
            activeToast.tone === 'warning'
              ? 'bg-[#111111] text-white border-[#D97706]'
              : 'bg-[#111111] text-white border-[#2A2A2A]'
          }`}
        >
          <span>{activeToast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <RawFashionHubShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
