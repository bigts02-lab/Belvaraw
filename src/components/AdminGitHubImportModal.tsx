import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FolderGit2,
  GitBranch,
  Github,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { ProductCategory } from '../types';
import type { GitHubProductCandidate } from '../utils/githubProductParser';
import { calculateProductTotalStock, convertToBaseUsd, getCurrencySymbol } from '../utils/inventoryLogic';

interface ConnectedGitHubAccount {
  id: string;
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  authMode: 'oauth' | 'public';
  publicRepos: number;
  connectedAt: string;
}

interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  description: string;
  updatedAt: string;
}

interface AdminGitHubImportModalProps {
  open: boolean;
  onClose: () => void;
}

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

export function AdminGitHubImportModal({ open, onClose }: AdminGitHubImportModalProps) {
  const { products, storeSettings, formatStorePrice, importProductsBatch } = useStore();

  // Keep opaque session handle strictly in React memory (never localStorage)
  const sessionIdRef = useRef<string>('');
  const reviewSectionRef = useRef<HTMLElement | null>(null);
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [callbackUrl, setCallbackUrl] = useState('');
  const [accounts, setAccounts] = useState<ConnectedGitHubAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  const [publicUsername, setPublicUsername] = useState('');
  const [connectingPublic, setConnectingPublic] = useState(false);
  const [connectingOAuth, setConnectingOAuth] = useState(false);

  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepoFullName, setSelectedRepoFullName] = useState('');
  const [customFilePath, setCustomFilePath] = useState('');

  const [fetchingProducts, setFetchingProducts] = useState(false);
  const [fetchedCandidates, setFetchedCandidates] = useState<GitHubProductCandidate[]>([]);
  const [selectedTempIds, setSelectedTempIds] = useState<Set<string>>(new Set());
  const [fetchMeta, setFetchMeta] = useState<{
    repoFullName: string;
    branch: string;
    sourceFile: string;
    sourceType: string;
    availableCatalogFiles: string[];
  } | null>(null);

  const [reviewSearch, setReviewSearch] = useState('');
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleCopyCallbackUrl = async () => {
    if (!callbackUrl) return;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = callbackUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedCallback(true);
        window.setTimeout(() => setCopiedCallback(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const buildHeaders = useCallback((json = false): Record<string, string> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (json) headers['Content-Type'] = 'application/json';
    if (sessionIdRef.current) headers['X-GitHub-Session'] = sessionIdRef.current;
    return headers;
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/github/status', {
        headers: buildHeaders(),
        credentials: 'include',
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sessionId?: string;
        oauthConfigured?: boolean;
        callbackUrl?: string;
        accounts?: ConnectedGitHubAccount[];
      };
      if (data.sessionId) sessionIdRef.current = data.sessionId;
      setOauthConfigured(Boolean(data.oauthConfigured));
      setCallbackUrl(data.callbackUrl || '');
      const list = Array.isArray(data.accounts) ? data.accounts : [];
      setAccounts(list);
      setSelectedAccountId((curr) => {
        if (curr && list.some((a) => a.id === curr)) return curr;
        return list[0]?.id || '';
      });
    } catch {
      setErrorMsg('Unable to check GitHub connection status.');
    }
  }, [buildHeaders]);

  const loadReposForAccount = useCallback(
    async (accountId: string) => {
      if (!accountId) {
        setRepos([]);
        setSelectedRepoFullName('');
        return;
      }
      setLoadingRepos(true);
      setErrorMsg('');
      try {
        const res = await fetch(`/api/github/accounts/${encodeURIComponent(accountId)}/repos`, {
          headers: buildHeaders(),
          credentials: 'include',
        });
        const data = (await res.json()) as {
          ok?: boolean;
          repos?: GitHubRepoItem[];
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setRepos([]);
          setSelectedRepoFullName('');
          setErrorMsg(data.error || 'Could not load repositories for this GitHub account.');
          return;
        }
        const repoList = Array.isArray(data.repos) ? data.repos : [];
        setRepos(repoList);
        setSelectedRepoFullName((curr) =>
          curr && repoList.some((r) => r.fullName === curr) ? curr : repoList[0]?.fullName || ''
        );
      } catch {
        setRepos([]);
        setErrorMsg('Network error loading GitHub repositories.');
      } finally {
        setLoadingRepos(false);
      }
    },
    [buildHeaders]
  );

  // Load status when modal opens
  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setInfoMsg('');
    void loadStatus();
  }, [open, loadStatus]);

  // Load repos whenever selected connected account changes
  useEffect(() => {
    if (!open || !selectedAccountId) return;
    void loadReposForAccount(selectedAccountId);
  }, [open, selectedAccountId, loadReposForAccount]);

  // Listen for OAuth popup postMessage completion
  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (
        origin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost') &&
        origin !== window.location.origin
      ) {
        return;
      }
      const msg = event.data as
        | { type?: string; sessionId?: string; account?: ConnectedGitHubAccount; error?: string }
        | undefined;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'GITHUB_OAUTH_SUCCESS') {
        setConnectingOAuth(false);
        setErrorMsg('');
        if (msg.sessionId) sessionIdRef.current = msg.sessionId;
        if (msg.account) {
          const connected = msg.account;
          setAccounts((prev) => {
            const exists = prev.some((a) => a.id === connected.id);
            return exists ? prev.map((a) => (a.id === connected.id ? connected : a)) : [connected, ...prev];
          });
          setSelectedAccountId(connected.id);
          setInfoMsg(`Connected GitHub account @${connected.login} via OAuth.`);
        } else {
          void loadStatus();
        }
      } else if (msg.type === 'GITHUB_OAUTH_ERROR') {
        setConnectingOAuth(false);
        setErrorMsg(msg.error || 'GitHub OAuth connection did not complete.');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, loadStatus]);

  // Escape closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleConnectOAuth = async () => {
    setConnectingOAuth(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const res = await fetch('/api/github/auth-url', {
        headers: buildHeaders(),
        credentials: 'include',
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        sessionId?: string;
        error?: string;
      };
      if (data.sessionId) sessionIdRef.current = data.sessionId;
      if (!res.ok || !data.ok || !data.url) {
        setConnectingOAuth(false);
        setErrorMsg(
          data.error ||
            'GitHub OAuth is not configured on the server yet. You can still connect any public GitHub account by username below.'
        );
        return;
      }

      // Open GitHub's authorization URL directly in a popup (required for iframe preview environment)
      const popup = window.open(data.url, 'github_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnectingOAuth(false);
        setErrorMsg('Popup was blocked by your browser. Please allow popups for this site and click Connect again.');
      }
    } catch {
      setConnectingOAuth(false);
      setErrorMsg('Could not start GitHub OAuth sign-in.');
    }
  };

  const handleConnectPublicAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = publicUsername.trim().replace(/^@+/, '');
    if (!cleaned) {
      setErrorMsg('Enter a GitHub username or organization name to connect.');
      return;
    }
    setConnectingPublic(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const res = await fetch('/api/github/connect-public', {
        method: 'POST',
        headers: buildHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ username: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sessionId?: string;
        account?: ConnectedGitHubAccount;
        accounts?: ConnectedGitHubAccount[];
        error?: string;
      };
      if (data.sessionId) sessionIdRef.current = data.sessionId;
      if (!res.ok || !data.ok || !data.account) {
        setErrorMsg(data.error || 'Could not connect that GitHub account.');
        return;
      }
      setAccounts(data.accounts || [data.account]);
      setSelectedAccountId(data.account.id);
      setPublicUsername('');
      setInfoMsg(`Connected GitHub account @${data.account.login}. Select a repository below and click Fetch & Review.`);
    } catch {
      setErrorMsg('Network error connecting GitHub account.');
    } finally {
      setConnectingPublic(false);
    }
  };

  const handleDisconnectAccount = async (accountId: string) => {
    setErrorMsg('');
    try {
      const res = await fetch(`/api/github/accounts/${encodeURIComponent(accountId)}`, {
        method: 'DELETE',
        headers: buildHeaders(),
        credentials: 'include',
      });
      const data = (await res.json()) as { ok?: boolean; accounts?: ConnectedGitHubAccount[] };
      const remaining = Array.isArray(data.accounts) ? data.accounts : accounts.filter((a) => a.id !== accountId);
      setAccounts(remaining);
      if (selectedAccountId === accountId) {
        setSelectedAccountId(remaining[0]?.id || '');
        setRepos([]);
        setSelectedRepoFullName('');
        setFetchedCandidates([]);
        setSelectedTempIds(new Set());
        setFetchMeta(null);
      }
    } catch {
      setErrorMsg('Could not disconnect GitHub account.');
    }
  };

  const handleFetchAndReview = async (overrideFilePath?: string) => {
    const selectedRepo = repos.find((r) => r.fullName === selectedRepoFullName);
    if (!selectedAccountId || !selectedRepo) {
      setErrorMsg('Connect a GitHub account and choose a repository first.');
      return;
    }

    setFetchingProducts(true);
    setErrorMsg('');
    setInfoMsg('');
    setEditingTempId(null);

    try {
      const filePathToUse = typeof overrideFilePath === 'string' ? overrideFilePath : customFilePath.trim();
      const res = await fetch('/api/github/fetch-products', {
        method: 'POST',
        headers: buildHeaders(true),
        credentials: 'include',
        body: JSON.stringify({
          accountId: selectedAccountId,
          owner: selectedRepo.owner,
          repo: selectedRepo.name,
          branch: selectedRepo.defaultBranch,
          filePath: filePathToUse || undefined,
          existingSkus: products.map((p) => p.sku),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        repoFullName?: string;
        branch?: string;
        sourceFile?: string;
        sourceType?: string;
        availableCatalogFiles?: string[];
        products?: GitHubProductCandidate[];
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Failed to fetch products from GitHub repository.');
        return;
      }

      const list = Array.isArray(data.products) ? data.products : [];
      setFetchedCandidates(list);
      setFetchMeta({
        repoFullName: data.repoFullName || selectedRepo.fullName,
        branch: data.branch || selectedRepo.defaultBranch,
        sourceFile: data.sourceFile || '',
        sourceType: data.sourceType || 'none',
        availableCatalogFiles: Array.isArray(data.availableCatalogFiles) ? data.availableCatalogFiles : [],
      });

      // Default select all non-duplicate items for streamlined review
      const initialSelection = new Set(list.filter((item) => !item.duplicateSku).map((item) => item.tempId));
      setSelectedTempIds(initialSelection);

      if (list.length === 0) {
        setInfoMsg(
          data.message ||
            `No product files were found in ${selectedRepo.fullName}. Enter a JSON or CSV file path (e.g. products.json) or pick another repository.`
        );
      } else {
        setInfoMsg(
          `Fetched ${list.length} product${list.length === 1 ? '' : 's'} from ${data.repoFullName} (${data.sourceFile}). Review and check the items you want to add.`
        );
        requestAnimationFrame(() => {
          reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    } catch {
      setErrorMsg('Network error while fetching products from GitHub.');
    } finally {
      setFetchingProducts(false);
    }
  };

  const toggleSelectItem = (tempId: string) => {
    setSelectedTempIds((prev) => {
      const next = new Set(prev);
      if (next.has(tempId)) next.delete(tempId);
      else next.add(tempId);
      return next;
    });
  };

  const updateCandidateField = <K extends keyof GitHubProductCandidate>(
    tempId: string,
    field: K,
    value: GitHubProductCandidate[K]
  ) => {
    setFetchedCandidates((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, [field]: value } : item))
    );
  };

  const filteredCandidates = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    if (!q) return fetchedCandidates;
    return fetchedCandidates.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.collection.toLowerCase().includes(q)
    );
  }, [fetchedCandidates, reviewSearch]);

  const selectedCandidates = useMemo(
    () => fetchedCandidates.filter((item) => selectedTempIds.has(item.tempId)),
    [fetchedCandidates, selectedTempIds]
  );

  const handleImportSelected = async () => {
    if (selectedCandidates.length === 0) return;
    setImporting(true);
    setErrorMsg('');
    try {
      const activeAccount = accounts.find((a) => a.id === selectedAccountId);
      const sourceLabel = fetchMeta?.repoFullName
        ? `GitHub (${fetchMeta.repoFullName})`
        : activeAccount
        ? `GitHub (@${activeAccount.login})`
        : 'GitHub';

      await importProductsBatch(
        selectedCandidates.map((item) => ({
          name: item.name,
          sku: item.sku,
          category: item.category,
          collection: item.collection,
          price: item.price,
          costPrice: item.costPrice,
          description: item.description,
          colorName: item.colorName,
          colorHex: item.colorHex,
          lowStockThreshold: item.lowStockThreshold,
          initialSizeStock: item.sizeStock,
          images: item.images,
        })),
        sourceLabel
      );

      setFetchedCandidates([]);
      setSelectedTempIds(new Set());
      setFetchMeta(null);
      onClose();
    } catch {
      setErrorMsg('Failed to add selected products to the store.');
    } finally {
      setImporting(false);
    }
  };

  const categoryOptions = useMemo(() => {
    return Array.from(
      new Set<string>([...BASE_CATEGORIES, ...storeSettings.categories.map((c) => c.slug)])
    );
  }, [storeSettings.categories]);

  const currencySymbol = getCurrencySymbol(storeSettings.currency);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Fetch and review products from GitHub"
      data-testid="github-import-modal"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] bg-white border border-[#CBD5E1] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#0A0A0A] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-white/10 inline-flex items-center justify-center shrink-0">
              <Github className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight truncate">
                Fetch &amp; Review Products from GitHub
              </h2>
              <p className="text-xs text-[#CBD5E1] truncate">
                Connect GitHub accounts, scan product catalogs or garment folders, review items, and add selected editions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub import popup"
            className="w-9 h-9 rounded-md inline-flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-[#F8FAFC]">
          {/* Step 1: Connected GitHub Accounts */}
          <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0A0A0A]">
                  1. Connected GitHub Accounts ({accounts.length})
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Sign in with GitHub OAuth for private &amp; public repos, or link any public GitHub account by username.
                </p>
              </div>
              <button
                type="button"
                onClick={handleConnectOAuth}
                disabled={connectingOAuth}
                data-testid="github-connect-oauth-btn"
                className="h-9 px-3.5 rounded-md bg-[#0A0A0A] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {connectingOAuth ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Github className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Connect GitHub Account (OAuth)</span>
              </button>
            </div>

            {!oauthConfigured && callbackUrl && fetchedCandidates.length === 0 && (
              <div className="px-3.5 py-2.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-md text-xs text-[#1E3A8A] leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <strong>OAuth Tip:</strong> To enable private repository OAuth login, set{' '}
                  <code className="font-mono bg-white px-1 py-0.5 border border-[#BFDBFE]">GITHUB_CLIENT_ID</code> &amp;{' '}
                  <code className="font-mono bg-white px-1 py-0.5 border border-[#BFDBFE]">GITHUB_CLIENT_SECRET</code> in server secrets with callback URL{' '}
                  <code className="font-mono bg-white px-1 py-0.5 border border-[#BFDBFE] break-all">{callbackUrl}</code>. You can connect any public GitHub account right now below.
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCallbackUrl()}
                  data-testid="modal-copy-callback-btn"
                  className="h-8 px-3 rounded border border-[#1D4ED8] bg-white text-[#1D4ED8] text-xs font-semibold hover:bg-[#1D4ED8] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedCallback ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Callback URL</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Connected Account Pills */}
            {accounts.length > 0 && (
              <div className="flex flex-wrap gap-2.5" data-testid="github-connected-accounts-list">
                {accounts.map((acc) => {
                  const active = acc.id === selectedAccountId;
                  return (
                    <div
                      key={acc.id}
                      className={`inline-flex items-center gap-2.5 pl-2.5 pr-2 py-2 rounded-md border transition-colors ${
                        active
                          ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#0A0A0A]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#0A0A0A]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedAccountId(acc.id)}
                        className="inline-flex items-center gap-2 text-left cursor-pointer"
                      >
                        {acc.avatarUrl ? (
                          <img
                            src={acc.avatarUrl}
                            alt={acc.login}
                            className="w-6 h-6 rounded-full border border-[#CBD5E1] object-cover"
                          />
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-[#0A0A0A] text-white text-[10px] font-bold inline-flex items-center justify-center">
                            {acc.login.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="text-xs font-semibold">@{acc.login}</span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-[#475569]">
                          {acc.authMode === 'oauth' ? 'OAuth' : 'Public'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDisconnectAccount(acc.id)}
                        aria-label={`Disconnect @${acc.login}`}
                        title={`Disconnect @${acc.login}`}
                        className="w-6 h-6 rounded inline-flex items-center justify-center text-[#64748B] hover:text-red-600 hover:bg-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Link Public GitHub Username Form */}
            <form onSubmit={handleConnectPublicAccount} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <UserPlus className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={publicUsername}
                  onChange={(e) => setPublicUsername(e.target.value)}
                  placeholder="Link a public GitHub username or org (e.g. rawfashionhub)"
                  aria-label="GitHub username or organization"
                  data-testid="github-public-username-input"
                  className="w-full h-10 pl-9 pr-3 rounded-md border border-[#CBD5E1] text-sm text-[#0A0A0A] bg-white focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <button
                type="submit"
                disabled={connectingPublic || !publicUsername.trim()}
                data-testid="github-connect-public-btn"
                className="h-10 px-4 rounded-md border border-[#0A0A0A] bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-[#0A0A0A] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {connectingPublic ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Link Account</span>
              </button>
            </form>
          </section>

          {/* Step 2: Choose Repository & Fetch Products */}
          <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0A0A0A]">
                2. Select Repository &amp; Fetch Catalog
              </h3>
              {selectedAccountId && (
                <button
                  type="button"
                  onClick={() => void loadReposForAccount(selectedAccountId)}
                  disabled={loadingRepos}
                  className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRepos ? 'animate-spin' : ''}`} />
                  Refresh Repos
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label htmlFor="gh-repo-select" className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Repository
                </label>
                <div className="relative">
                  <FolderGit2 className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="gh-repo-select"
                    data-testid="github-repo-select"
                    value={selectedRepoFullName}
                    onChange={(e) => setSelectedRepoFullName(e.target.value)}
                    disabled={!selectedAccountId || loadingRepos || repos.length === 0}
                    className="w-full h-10 pl-9 pr-3 rounded-md border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8] disabled:bg-[#F1F5F9]"
                  >
                    {!selectedAccountId ? (
                      <option value="">Connect a GitHub account first</option>
                    ) : loadingRepos ? (
                      <option value="">Loading repositories...</option>
                    ) : repos.length === 0 ? (
                      <option value="">No repositories found</option>
                    ) : (
                      repos.map((r) => (
                        <option key={r.id} value={r.fullName}>
                          {r.fullName} {r.private ? '(Private)' : ''} [{r.defaultBranch}]
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="gh-file-path" className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Catalog Path <span className="font-normal text-[#64748B]">(optional)</span>
                </label>
                <input
                  id="gh-file-path"
                  type="text"
                  value={customFilePath}
                  onChange={(e) => setCustomFilePath(e.target.value)}
                  placeholder="Auto-detect products.json / CSV / images"
                  data-testid="github-file-path-input"
                  className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={() => void handleFetchAndReview()}
                  disabled={!selectedAccountId || !selectedRepoFullName || fetchingProducts}
                  data-testid="github-fetch-review-btn"
                  className="w-full h-10 px-4 rounded-md bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:bg-[#93C5FD] disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {fetchingProducts ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{fetchingProducts ? 'Fetching...' : 'Fetch & Review'}</span>
                </button>
              </div>
            </div>

            {fetchMeta && fetchMeta.availableCatalogFiles.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#475569]">
                <span className="font-semibold">Other detected catalog files:</span>
                {fetchMeta.availableCatalogFiles.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => {
                      setCustomFilePath(fp);
                      void handleFetchAndReview(fp);
                    }}
                    className={`px-2 py-1 rounded border font-mono cursor-pointer transition-colors ${
                      fetchMeta.sourceFile === fp
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0A0A0A]'
                    }`}
                  >
                    {fp}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Error & Info Notices */}
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && !errorMsg && (
            <div className="p-3.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#1E3A8A] flex items-start gap-2.5">
              <GitBranch className="w-4 h-4 shrink-0 mt-0.5 text-[#1D4ED8]" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Step 3: Review & Select Products */}
          {fetchedCandidates.length > 0 && (
            <section
              ref={reviewSectionRef}
              className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden scroll-mt-2"
              data-testid="github-review-section"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0A0A0A]">
                    3. Review &amp; Select Products ({selectedCandidates.length} of {fetchedCandidates.length} selected)
                  </h3>
                  {fetchMeta && (
                    <p className="text-xs font-mono text-[#64748B] mt-0.5">
                      Source: {fetchMeta.repoFullName}@{fetchMeta.branch} · {fetchMeta.sourceFile}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={reviewSearch}
                      onChange={(e) => setReviewSearch(e.target.value)}
                      placeholder="Filter fetched..."
                      aria-label="Filter fetched GitHub products"
                      className="h-8 pl-8 pr-2.5 rounded border border-[#CBD5E1] bg-white text-xs text-[#0A0A0A] w-40 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTempIds(new Set(fetchedCandidates.map((c) => c.tempId)))}
                    className="h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A] cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTempIds(
                        new Set(fetchedCandidates.filter((c) => !c.duplicateSku).map((c) => c.tempId))
                      )
                    }
                    className="h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#1D4ED8] hover:border-[#1D4ED8] cursor-pointer"
                  >
                    New Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTempIds(new Set())}
                    className="h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#475569] hover:border-[#0A0A0A] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#E2E8F0]">
                {filteredCandidates.map((item) => {
                  const isSelected = selectedTempIds.has(item.tempId);
                  const isEditing = editingTempId === item.tempId;
                  const totalUnits = calculateProductTotalStock(item.sizeStock);

                  return (
                    <div
                      key={item.tempId}
                      data-testid={`github-candidate-${item.sku}`}
                      className={`p-4 transition-colors ${isSelected ? 'bg-[#EFF6FF]/40' : 'bg-white'}`}
                    >
                      <div className="flex items-start gap-3.5">
                        {/* Selection Checkbox */}
                        <button
                          type="button"
                          onClick={() => toggleSelectItem(item.tempId)}
                          aria-label={`Select ${item.name} for import`}
                          aria-pressed={isSelected}
                          className="mt-1 text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5 text-[#94A3B8]" />
                          )}
                        </button>

                        {/* Product Image Preview */}
                        <div className="w-16 h-20 rounded bg-[#F1F5F9] border border-[#CBD5E1] overflow-hidden shrink-0 relative">
                          {item.images[0] && !failedImageIds.has(item.tempId) ? (
                            <img
                              src={item.images[0]}
                              alt={item.name}
                              onError={() =>
                                setFailedImageIds((prev) => new Set(prev).add(item.tempId))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center text-[10px] font-mono text-white font-bold"
                              style={{ backgroundColor: item.colorHex }}
                            >
                              RFH
                            </div>
                          )}
                          {item.images.length > 1 && (
                            <span className="absolute bottom-0 right-0 bg-[#0A0A0A]/80 text-white text-[10px] font-mono px-1">
                              {item.images.length}
                            </span>
                          )}
                        </div>

                        {/* Metadata & Review Actions */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-[#0A0A0A] truncate">{item.name}</p>
                                {item.duplicateSku && (
                                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-semibold">
                                    SKU Already in Store
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-mono text-[#64748B] mt-0.5">
                                {item.sku} · {item.category} · {item.collection} · {totalUnits} units
                              </p>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="text-sm font-mono font-bold text-[#0A0A0A] tabular-nums">
                                {formatStorePrice(item.price)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingTempId(isEditing ? null : item.tempId)}
                                className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:border-[#1D4ED8] hover:text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" aria-hidden="true" />
                                {isEditing ? 'Done' : 'Edit'}
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-[#475569] mt-1.5 line-clamp-2">{item.description}</p>

                          {/* Inline Quick Editor before adding to store */}
                          {isEditing && (
                            <div className="mt-3 p-3 rounded-md bg-white border border-[#CBD5E1] grid grid-cols-1 sm:grid-cols-4 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                  Product Name
                                </label>
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) => updateCandidateField(item.tempId, 'name', e.target.value)}
                                  className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs text-[#0A0A0A]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                  SKU
                                </label>
                                <input
                                  type="text"
                                  value={item.sku}
                                  onChange={(e) =>
                                    updateCandidateField(item.tempId, 'sku', e.target.value.toUpperCase())
                                  }
                                  className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs font-mono text-[#0A0A0A]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                  Category
                                </label>
                                <select
                                  value={item.category}
                                  onChange={(e) =>
                                    updateCandidateField(item.tempId, 'category', e.target.value as ProductCategory)
                                  }
                                  className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white text-xs text-[#0A0A0A]"
                                >
                                  {categoryOptions.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                  Price ({currencySymbol})
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="1"
                                  defaultValue={Number(
                                    (
                                      item.price *
                                      (storeSettings.exchangeRates[storeSettings.currency] || 1)
                                    ).toFixed(2)
                                  )}
                                  onBlur={(e) => {
                                    const num = Number(e.target.value);
                                    if (Number.isFinite(num) && num > 0) {
                                      const baseUsd = convertToBaseUsd(
                                        num,
                                        storeSettings.currency,
                                        storeSettings.exchangeRates
                                      );
                                      updateCandidateField(item.tempId, 'price', baseUsd);
                                    }
                                  }}
                                  className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs font-mono text-[#0A0A0A]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                  Colorway
                                </label>
                                <input
                                  type="text"
                                  value={item.colorName}
                                  onChange={(e) =>
                                    updateCandidateField(item.tempId, 'colorName', e.target.value)
                                  }
                                  className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs text-[#0A0A0A]"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                  Description
                                </label>
                                <input
                                  type="text"
                                  value={item.description}
                                  onChange={(e) =>
                                    updateCandidateField(item.tempId, 'description', e.target.value)
                                  }
                                  className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs text-[#0A0A0A]"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-5 sm:px-6 py-4 bg-white border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#475569] flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
            <span>
              {selectedCandidates.length > 0
                ? `${selectedCandidates.length} selected product${selectedCandidates.length === 1 ? '' : 's'} ready to publish to Belvaraw Raw Fashion Hub.`
                : 'Fetch products from a connected GitHub repository and select items to import.'}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-md border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:border-[#0A0A0A] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleImportSelected()}
              disabled={selectedCandidates.length === 0 || importing}
              data-testid="github-import-selected-btn"
              className="h-10 px-5 rounded-md bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:bg-[#93C5FD] disabled:cursor-not-allowed whitespace-nowrap"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {importing
                  ? 'Adding to Store...'
                  : `Add Selected to Store (${selectedCandidates.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
