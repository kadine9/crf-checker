import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Plus, Trash2, X } from 'lucide-react';
import type { AllowedWorkspaceUrl, WorkspaceSummary } from '../types/workspace';
import { normalizeHttpOrigin, sanitizeWorkspaceSlug } from '../types/workspace';
import { WindowDots } from './MermaidDecor';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  neonConfigured: boolean;
  activeSlug: string;
  activeName: string;
  workspaces: WorkspaceSummary[];
  allowedUrls: AllowedWorkspaceUrl[];
  customApiBase: string;
  onChangeCustomApiBase: (url: string) => void;
  onSelectWorkspace: (slug: string) => void;
  onCreateWorkspace: (name: string, slug: string) => Promise<void>;
  onRenameWorkspace: (name: string) => Promise<void>;
  onDeleteWorkspace: (slug: string) => Promise<void>;
  onAddAllowedUrl: (originUrl: string, label: string) => Promise<void>;
  onRemoveAllowedUrl: (id: number) => Promise<void>;
}

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  open,
  onClose,
  neonConfigured,
  activeSlug,
  activeName,
  workspaces,
  allowedUrls,
  customApiBase,
  onChangeCustomApiBase,
  onSelectWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  onAddAllowedUrl,
  onRemoveAllowedUrl,
}) => {
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [renameDraft, setRenameDraft] = useState(activeName);
  const [newOriginInput, setNewOriginInput] = useState('');
  const [newOriginLabel, setNewOriginLabel] = useState('');
  const [apiBaseDraft, setApiBaseDraft] = useState(customApiBase);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const headerGrad = 'from-[#CDF4FA]/90 via-[#EFFCFE]/85 to-[#C4EFF8]/90';
  const ctaClass = 'glossy-cta-mermaid text-white';

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isCurrentRegistered = allowedUrls.some((u) => u.originUrl === currentOrigin);

  const buildShareLink = (origin: string, slug: string): string => {
    const clean = normalizeHttpOrigin(origin);
    if (!clean) return '';
    return slug === 'default' ? `${clean}/` : `${clean}/?workspace=${encodeURIComponent(slug)}`;
  };

  const handleCopyLink = (url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(url);
    window.setTimeout(() => setCopiedUrl(null), 1600);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWorkspaceName.trim();
    if (!trimmed) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const slug = sanitizeWorkspaceSlug(trimmed);
      await onCreateWorkspace(trimmed, slug);
      setNewWorkspaceName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameDraft.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onRenameWorkspace(renameDraft.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to rename workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeHttpOrigin(newOriginInput);
    if (!normalized) {
      setErrorMsg('Enter a valid http:// or https:// URL (for example https://your-site.netlify.app).');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onAddAllowedUrl(normalized, newOriginLabel.trim());
      setNewOriginInput('');
      setNewOriginLabel('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save workspace URL.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterCurrent = async () => {
    if (!currentOrigin) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onAddAllowedUrl(currentOrigin, 'Current URL');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register current URL.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyApiBase = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiBaseDraft.trim();
    if (!trimmed) {
      onChangeCustomApiBase('');
      setErrorMsg(null);
      return;
    }
    const normalized = normalizeHttpOrigin(trimmed);
    if (!normalized) {
      setErrorMsg('API Origin URL must start with https:// or http://.');
      return;
    }
    onChangeCustomApiBase(normalized);
    setErrorMsg(null);
  };

  const uniqueShareOrigins = Array.from(
    new Set([currentOrigin, ...allowedUrls.map((u) => u.originUrl)].filter(Boolean))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#123B52]/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
    >
      <div className="pearl-window w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-[28px]">
        {/* Window Bar */}
        <div
          className={`flex items-center justify-between gap-4 px-6 py-3.5 bg-gradient-to-r ${headerGrad} border-b border-white/85`}
        >
          <div className="flex items-center gap-3">
            <WindowDots />
            <div>
              <h2
                id="workspace-modal-title"
                className="text-base font-bold text-[var(--pearl-ink)]"
              >
                Workspaces &amp; Allowed URLs
              </h2>
              <p className="text-xs text-[var(--pearl-muted)]">
                {neonConfigured
                  ? 'Syncs your calculator state and multiple workspace URLs to NeonDB.'
                  : 'Add DATABASE_URL in server secrets or Netlify environment variables to sync across URLs.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace settings"
            className="p-2 rounded-full bg-white/80 hover:bg-white text-[var(--pearl-ink)] border border-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {errorMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-white/90 border border-white text-xs font-semibold text-[var(--pearl-accent-deep)]">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Saved Workspaces */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--pearl-ink)]">Saved Workspaces</h3>
              <span className="text-xs font-mono text-[var(--pearl-muted)]">
                Active: ?workspace={activeSlug}
              </span>
            </div>

            <form onSubmit={handleRename} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                placeholder="Workspace name"
                className="pearl-glass-cell flex-1 min-w-[180px] px-3 py-2 rounded-xl text-xs font-medium text-[var(--pearl-ink)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="pearl-glass-cell px-3.5 py-2 rounded-xl hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
              >
                Rename Current
              </button>
            </form>

            <div className="pearl-glass-cell divide-y divide-white/70 rounded-2xl overflow-hidden">
              {workspaces.map((ws) => {
                const isCurrent = ws.slug === activeSlug;
                return (
                  <div
                    key={ws.slug}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                      isCurrent ? 'bg-white/90' : 'bg-white/45 hover:bg-white/75'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectWorkspace(ws.slug);
                        setRenameDraft(ws.name);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <span className="block font-semibold text-[var(--pearl-ink)] truncate">
                        {ws.name}
                      </span>
                      <span className="block font-mono text-[11px] text-[var(--pearl-muted)] truncate">
                        ?workspace={ws.slug}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      {isCurrent && (
                        <span className="text-[11px] font-bold text-[var(--pearl-accent)]">
                          Active
                        </span>
                      )}
                      {ws.slug !== 'default' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteWorkspace(ws.slug)}
                          aria-label={`Delete workspace ${ws.name}`}
                          className="p-1.5 rounded-lg text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)] hover:bg-white"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newWorkspaceName}
                onChange={(e) => setNewWorkspaceName(e.target.value)}
                placeholder="New workspace name (e.g. Anime 1080p)"
                className="pearl-glass-cell flex-1 min-w-[200px] px-3 py-2 rounded-xl text-xs text-[var(--pearl-ink)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !newWorkspaceName.trim()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full disabled:opacity-50 text-xs font-semibold whitespace-nowrap ${ctaClass}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Workspace</span>
              </button>
            </form>
          </div>

          {/* Section 2: Multiple Workspace URLs */}
          <div className="pt-5 border-t border-white/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--pearl-ink)]">
                  Allowed Workspace URLs ({allowedUrls.length})
                </h3>
                <p className="text-xs text-[var(--pearl-muted)]">
                  Add Netlify, AI Studio, or custom domains allowed to share and open your NeonDB
                  workspaces.
                </p>
              </div>
              {currentOrigin && !isCurrentRegistered && neonConfigured && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRegisterCurrent}
                  className="pearl-glass-cell inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Add Current URL</span>
                </button>
              )}
            </div>

            <form onSubmit={handleAddUrl} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="url"
                value={newOriginInput}
                onChange={(e) => setNewOriginInput(e.target.value)}
                placeholder="https://your-app.netlify.app"
                className="pearl-glass-cell sm:col-span-6 px-3 py-2 rounded-xl font-mono text-xs text-[var(--pearl-ink)] focus:outline-none"
              />
              <input
                type="text"
                value={newOriginLabel}
                onChange={(e) => setNewOriginLabel(e.target.value)}
                placeholder="Label (e.g. Netlify Prod)"
                className="pearl-glass-cell sm:col-span-3 px-3 py-2 rounded-xl text-xs text-[var(--pearl-ink)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !newOriginInput.trim() || !neonConfigured}
                className={`sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full disabled:opacity-50 text-xs font-semibold whitespace-nowrap ${ctaClass}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </form>

            {/* Shareable links across every registered URL */}
            <div className="pearl-glass-cell divide-y divide-white/70 rounded-2xl overflow-hidden">
              {uniqueShareOrigins.map((origin) => {
                const dbRecord = allowedUrls.find((u) => u.originUrl === origin);
                const fullWorkspaceUrl = buildShareLink(origin, activeSlug);
                const isCopied = copiedUrl === fullWorkspaceUrl;

                return (
                  <div
                    key={origin}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs bg-white/55"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-semibold text-[var(--pearl-ink)]">
                        <span className="truncate">
                          {dbRecord?.label || (origin === currentOrigin ? 'Current Host' : 'Host')}
                        </span>
                        {origin === currentOrigin && (
                          <span className="text-[11px] font-medium text-[var(--pearl-accent)]">
                            · Active Tab
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--pearl-muted)] truncate">
                        {fullWorkspaceUrl}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(fullWorkspaceUrl)}
                        className="pearl-glass-cell inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-white text-[11px] font-semibold text-[var(--pearl-ink)]"
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3 text-[var(--pearl-accent)]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={fullWorkspaceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pearl-glass-cell p-1.5 rounded-lg hover:bg-white text-[var(--pearl-ink)]"
                        title="Open workspace URL in new tab"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      {dbRecord && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRemoveAllowedUrl(dbRecord.id)}
                          aria-label={`Remove ${origin}`}
                          className="p-1.5 rounded-lg text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)] hover:bg-white"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Optional Cross-Host API Origin */}
          <div className="pt-5 border-t border-white/80 space-y-2">
            <h3 className="text-xs font-bold text-[var(--pearl-ink)]">
              Optional Remote API Host (for separate static mirrors)
            </h3>
            <p className="text-xs text-[var(--pearl-muted)]">
              Leave blank to use this site&apos;s own <span className="font-mono">/api</span> routes.
              If another frontend URL shares your NeonDB API host, enter that API origin URL here.
            </p>
            <form onSubmit={handleApplyApiBase} className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={apiBaseDraft}
                onChange={(e) => setApiBaseDraft(e.target.value)}
                placeholder="Same origin (/api)"
                className="pearl-glass-cell flex-1 min-w-[200px] px-3 py-2 rounded-xl font-mono text-xs text-[var(--pearl-ink)] focus:outline-none"
              />
              <button
                type="submit"
                className="pearl-glass-cell px-3.5 py-2 rounded-xl hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
              >
                Apply API Host
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
