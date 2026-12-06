import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileJson,
  FolderGit2,
  Github,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { AdminGitHubImportModal } from './AdminGitHubImportModal';

interface GitHubStatusSnapshot {
  oauthConfigured: boolean;
  homepageUrl: string;
  callbackUrl: string;
  sharedCallbackUrl: string;
  connectedCount: number;
}

export function AdminGitHubGuidePanel() {
  const [status, setStatus] = useState<GitHubStatusSnapshot>(() => {
    const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    return {
      oauthConfigured: false,
      homepageUrl: fallbackOrigin,
      callbackUrl: fallbackOrigin ? `${fallbackOrigin}/api/github/callback` : '',
      sharedCallbackUrl: '',
      connectedCount: 0,
    };
  });
  const [githubSection, setGithubSection] = useState<'connect' | 'guide' | 'formats'>('connect');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const loadGitHubStatus = async () => {
    try {
      const res = await fetch('/api/github/status', {
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
      const data = (await res.json()) as {
        oauthConfigured?: boolean;
        homepageUrl?: string;
        callbackUrl?: string;
        sharedCallbackUrl?: string;
        accounts?: unknown[];
      };
      setStatus((prev) => ({
        oauthConfigured: Boolean(data.oauthConfigured),
        homepageUrl: data.homepageUrl || prev.homepageUrl,
        callbackUrl: data.callbackUrl || prev.callbackUrl,
        sharedCallbackUrl: data.sharedCallbackUrl || '',
        connectedCount: Array.isArray(data.accounts) ? data.accounts.length : 0,
      }));
    } catch {
      // Keep fallback window origin URLs
    }
  };

  useEffect(() => {
    void loadGitHubStatus();
  }, []);

  const copyValue = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2200);
    } catch {
      // Fallback for restricted clipboard environments
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((curr) => (curr === key ? null : curr));
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const copyRows: Array<{
    key: string;
    label: string;
    helper: string;
    value: string;
    testId: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'dev_callback',
      label: 'GitHub Authorization Callback URL (Development)',
      helper: 'Paste this into GitHub OAuth App → Authorization callback URL for your preview workspace.',
      value: status.callbackUrl,
      testId: 'copy-dev-callback-btn',
      icon: Github,
    },
    ...(status.sharedCallbackUrl
      ? [
          {
            key: 'shared_callback',
            label: 'GitHub Authorization Callback URL (Shared / Live App)',
            helper: 'Use this callback URL when deploying or sharing your live storefront URL.',
            value: status.sharedCallbackUrl,
            testId: 'copy-shared-callback-btn',
            icon: ShieldCheck,
          },
        ]
      : []),
    {
      key: 'homepage',
      label: 'Website Homepage URL',
      helper: 'Paste this into GitHub OAuth App → Homepage URL.',
      value: status.homepageUrl,
      testId: 'copy-homepage-url-btn',
      icon: FolderGit2,
    },
  ];

  return (
    <div className="space-y-6" data-testid="admin-github-guide-panel">
      {/* Top Workspace Section Selector Bar */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="GitHub connection sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { id: 'connect', label: '1. Callback URLs' },
              { id: 'guide', label: '2. Setup Guide' },
              { id: 'formats', label: '3. Product Formats' },
            ] as const
          ).map((tab) => {
            const active = githubSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGithubSection(tab.id)}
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

        <div className="flex flex-wrap items-center gap-2.5">
          {status.oauthConfigured ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 border border-blue-200 text-xs font-semibold text-[#1D4ED8]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              OAuth Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              OAuth Secrets Pending
            </span>
          )}
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            data-testid="guide-open-github-modal-btn"
            className="h-9 px-4 bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Github className="w-4 h-4" aria-hidden="true" />
            <span>Connect &amp; Fetch from GitHub</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: ONE-CLICK COPY CALLBACK URLS */}
      {githubSection === 'connect' && (
      <section className="bg-white border border-[#E2E8F0] overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#0A0A0A]">
              Copy Your GitHub Callback URLs
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Use the Copy buttons below to paste exact URLs into GitHub Developer Settings with zero typos.
            </p>
          </div>
          <a
            href="https://github.com/settings/developers"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 shrink-0"
          >
            <span>Open GitHub Developer Settings</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="divide-y divide-[#E2E8F0]">
          {copyRows.map((row) => {
            const Icon = row.icon;
            const isCopied = copiedKey === row.key;
            return (
              <div
                key={row.key}
                className="px-5 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#0A0A0A]">{row.label}</p>
                  </div>
                  <p className="text-xs text-[#64748B]">{row.helper}</p>
                  <div className="mt-1.5 px-3 py-2 rounded bg-[#F8FAFC] border border-[#CBD5E1] font-mono text-xs text-[#0A0A0A] break-all select-all">
                    {row.value}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void copyValue(row.key, row.value)}
                  data-testid={row.testId}
                  className={`h-10 px-4 rounded-md border text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 md:mt-5 ${
                    isCopied
                      ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                      : 'bg-white border-[#0A0A0A] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* SECTION 2: STEP-BY-STEP GUIDE */}
      {githubSection === 'guide' && (
      <section className="bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#0A0A0A]">
              Step-by-Step Guide: Connect Your Website to GitHub
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Follow these 5 steps once so you can sign into GitHub right from your website and import products from both private and public repositories.
            </p>
          </div>

          <ol className="space-y-4">
            <li className="flex gap-3.5">
              <span className="w-7 h-7 rounded-full bg-[#0A0A0A] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-[#0A0A0A]">Create a Free GitHub OAuth App</p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Sign in to GitHub, open{' '}
                  <a
                    href="https://github.com/settings/developers"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] font-medium underline underline-offset-2"
                  >
                    github.com/settings/developers
                  </a>
                  , choose <strong>OAuth Apps</strong>, and click <strong>New OAuth App</strong>.
                </p>
              </div>
            </li>

            <li className="flex gap-3.5">
              <span className="w-7 h-7 rounded-full bg-[#0A0A0A] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-[#0A0A0A]">Paste Your Homepage &amp; Callback URL</p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Set Application Name to <strong>Belvaraw Raw Fashion Hub</strong>, paste the{' '}
                  <strong>Website Homepage URL</strong> above into Homepage URL, and paste the{' '}
                  <strong>GitHub Authorization Callback URL</strong> above into Authorization callback URL, then click <strong>Register application</strong>.
                </p>
              </div>
            </li>

            <li className="flex gap-3.5">
              <span className="w-7 h-7 rounded-full bg-[#0A0A0A] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-[#0A0A0A]">Generate Your Client Secret on GitHub</p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  On your new GitHub OAuth App page, copy the <strong>Client ID</strong>, then click{' '}
                  <strong>Generate a new client secret</strong> and copy that secret value right away.
                </p>
              </div>
            </li>

            <li className="flex gap-3.5">
              <span className="w-7 h-7 rounded-full bg-[#0A0A0A] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                4
              </span>
              <div className="space-y-2 text-sm">
                <p className="font-semibold text-[#0A0A0A]">Save Both Keys in AI Studio Secrets</p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  In AI Studio, open <strong>Settings → Secrets</strong> and add these two exact variable names (click to copy each name):
                </p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {(['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'] as const).map((envName) => (
                    <button
                      key={envName}
                      type="button"
                      onClick={() => void copyValue(envName, envName)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#1D4ED8] font-mono text-xs font-semibold text-[#0A0A0A] cursor-pointer"
                    >
                      <span>{envName}</span>
                      {copiedKey === envName ? (
                        <Check className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </li>

            <li className="flex gap-3.5">
              <span className="w-7 h-7 rounded-full bg-[#1D4ED8] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                5
              </span>
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-[#0A0A0A]">Sign Into GitHub &amp; Fetch Products</p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Click <strong>Connect &amp; Fetch from GitHub</strong> above (or inside{' '}
                  <strong>Inventory &amp; Images</strong>), sign in via the GitHub popup, pick a repository, review every product in the popup, and check the editions you want to publish to your storefront.
                </p>
              </div>
            </li>
        </ol>
      </section>
      )}

      {/* SECTION 3: SUPPORTED REPOSITORY PRODUCT FORMATS REFERENCE */}
      {githubSection === 'formats' && (
      <section className="bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-[#0A0A0A]">
              How to Format Products in GitHub
            </h3>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed">
            When you click <strong>Fetch &amp; Review</strong>, Belvaraw Raw Fashion Hub automatically scans your repository for any of these formats:
          </p>

          <ul className="space-y-2.5 text-xs text-[#334155]">
            <li className="p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
              <strong className="text-[#0A0A0A] block mb-0.5">1. JSON Catalog (Recommended)</strong>
              Add a <code className="font-mono text-[#1D4ED8]">products.json</code> or{' '}
              <code className="font-mono text-[#1D4ED8]">data/catalog.json</code> file with your product array and image paths.
            </li>
            <li className="p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
              <strong className="text-[#0A0A0A] block mb-0.5">2. CSV Spreadsheet</strong>
              Add a <code className="font-mono text-[#1D4ED8]">products.csv</code> with columns:{' '}
              <code className="font-mono">sku,name,category,price,description,image,color,stock</code>.
            </li>
            <li className="p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
              <strong className="text-[#0A0A0A] block mb-0.5">3. Product Photo Folders</strong>
              Upload garment photos inside a <code className="font-mono text-[#1D4ED8]">products/</code> or{' '}
              <code className="font-mono text-[#1D4ED8]">images/</code> folder — each image becomes a reviewable draft product you can edit before importing.
            </li>
          </ul>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
              Example products.json
            </p>
            <pre className="p-3 rounded bg-[#0A0A0A] text-[#E2E8F0] font-mono text-[11px] leading-relaxed overflow-x-auto">
{`[
  {
    "sku": "RFH-OUT-101",
    "name": "RFH CROPPED LEATHER JACKET",
    "category": "Outerwear",
    "price": 420,
    "image": "images/jacket.jpg",
    "color": "Obsidian Black",
    "stock": 24
  }
]`}
            </pre>
          </div>
      </section>
      )}

      <AdminGitHubImportModal
        open={importModalOpen}
        onClose={() => {
          setImportModalOpen(false);
          void loadGitHubStatus();
        }}
      />
    </div>
  );
}
