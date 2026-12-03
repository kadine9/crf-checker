import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Plus, Trash2, X } from 'lucide-react';
import type { AllowedWorkspaceUrl, WorkspaceSummary } from '../types/workspace';
import { normalizeHttpOrigin, sanitizeWorkspaceSlug } from '../types/workspace';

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#162B38]/35 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-[28px] bg-white border border-[#E5CFE3] shadow-[0_24px_60px_rgba(22,43,56,0.2)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#EFE2EF]">
          <div>
            <h2 id="workspace-modal-title" className="font-display text-lg font-bold text-[#162B38]">
              Workspaces &amp; Allowed URLs
            </h2>
            <p className="text-xs text-[#6B5A70] mt-0.5">
              {neonConfigured
                ? 'Syncs your calculator state and multiple workspace URLs to NeonDB.'
                : 'Add DATABASE_URL in server secrets or Netlify environment variables to enable NeonDB sync across URLs.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace settings"
            className="p-2 rounded-xl text-[#6B5A70] hover:text-[#162B38] hover:bg-[#FDF5FB] focus-visible:outline-2 focus-visible:outline-[#DB2777]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {errorMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-[#FDF2F8] border border-[#F3C9DF] text-xs font-medium text-[#B91C67]">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Saved Workspaces */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#162B38]">Saved Workspaces</h3>
              <span className="text-xs font-mono text-[#6B5A70]">
                Active: ?workspace={activeSlug}
              </span>
            </div>

            <form onSubmit={handleRename} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                placeholder="Workspace name"
                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[#E5CFE3] bg-[#FDF9FD] text-xs font-medium text-[#162B38] focus:outline-none focus:border-[#DB2777]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3.5 py-2 rounded-xl border border-[#E5CFE3] bg-white hover:bg-[#FDF7FC] text-xs font-semibold text-[#162B38] whitespace-nowrap"
              >
                Rename Current
              </button>
            </form>

            <div className="divide-y divide-[#F4E9F4] border border-[#EFE2EF] rounded-2xl overflow-hidden">
              {workspaces.map((ws) => {
                const isCurrent = ws.slug === activeSlug;
                return (
                  <div
                    key={ws.slug}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                      isCurrent ? 'bg-[#FDF2F8]' : 'bg-white hover:bg-[#FDF9FD]'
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
                      <span className="block font-semibold text-[#162B38] truncate">
                        {ws.name}
                      </span>
                      <span className="block font-mono text-[11px] text-[#6B5A70] truncate">
                        ?workspace={ws.slug}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      {isCurrent && (
                        <span className="text-[11px] font-semibold text-[#DB2777]">Active</span>
                      )}
                      {ws.slug !== 'default' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteWorkspace(ws.slug)}
                          aria-label={`Delete workspace ${ws.name}`}
                          className="p-1.5 rounded-lg text-[#7F6D85] hover:text-[#B91C67] hover:bg-white"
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
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#E5CFE3] bg-white text-xs text-[#162B38] focus:outline-none focus:border-[#0D9488]"
              />
              <button
                type="submit"
                disabled={busy || !newWorkspaceName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7C72] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Workspace</span>
              </button>
            </form>
          </div>

          {/* Section 2: Multiple Workspace URLs */}
          <div className="pt-5 border-t border-[#EFE2EF] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#162B38]">
                  Allowed Workspace URLs ({allowedUrls.length})
                </h3>
                <p className="text-xs text-[#6B5A70]">
                  Add Netlify, AI Studio, or custom domains allowed to share and open your NeonDB
                  workspaces.
                </p>
              </div>
              {currentOrigin && !isCurrentRegistered && neonConfigured && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRegisterCurrent}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDF2F8] border border-[#F3C9DF] hover:bg-[#FCE7F3] text-xs font-semibold text-[#9D174D] whitespace-nowrap"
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
                className="sm:col-span-6 px-3 py-2 rounded-xl border border-[#E5CFE3] bg-white font-mono text-xs text-[#162B38] focus:outline-none focus:border-[#DB2777]"
              />
              <input
                type="text"
                value={newOriginLabel}
                onChange={(e) => setNewOriginLabel(e.target.value)}
                placeholder="Label (e.g. Netlify Prod)"
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-[#E5CFE3] bg-white text-xs text-[#162B38] focus:outline-none focus:border-[#DB2777]"
              />
              <button
                type="submit"
                disabled={busy || !newOriginInput.trim() || !neonConfigured}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#DB2777] hover:bg-[#BE185D] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </form>

            {/* Shareable links across every registered URL */}
            <div className="divide-y divide-[#F4E9F4] border border-[#EFE2EF] rounded-2xl overflow-hidden">
              {uniqueShareOrigins.map((origin) => {
                const dbRecord = allowedUrls.find((u) => u.originUrl === origin);
                const fullWorkspaceUrl = buildShareLink(origin, activeSlug);
                const isCopied = copiedUrl === fullWorkspaceUrl;

                return (
                  <div
                    key={origin}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-semibold text-[#162B38]">
                        <span className="truncate">
                          {dbRecord?.label || (origin === currentOrigin ? 'Current Host' : 'Host')}
                        </span>
                        {origin === currentOrigin && (
                          <span className="text-[11px] font-medium text-[#0D9488]">
                            · Active Tab
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-[#6B5A70] truncate">
                        {fullWorkspaceUrl}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(fullWorkspaceUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5CFE3] hover:bg-[#FDF7FC] text-[11px] font-semibold text-[#162B38]"
                      >
                        {isCopied ? <Check className="w-3 h-3 text-[#0D9488]" /> : <Copy className="w-3 h-3" />}
                        <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={fullWorkspaceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-[#E5CFE3] hover:bg-[#FDF7FC] text-[#5D4C64]"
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
                          className="p-1.5 rounded-lg text-[#7F6D85] hover:text-[#B91C67] hover:bg-[#FDF2F8]"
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
          <div className="pt-5 border-t border-[#EFE2EF] space-y-2">
            <h3 className="text-xs font-bold text-[#162B38]">
              Optional Remote API Host (for separate static mirrors)
            </h3>
            <p className="text-xs text-[#6B5A70]">
              Leave blank to use this site&apos;s own <span className="font-mono">/api</span> routes.
              If another frontend URL shares your NeonDB API host, enter that API origin URL here.
            </p>
            <form onSubmit={handleApplyApiBase} className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={apiBaseDraft}
                onChange={(e) => setApiBaseDraft(e.target.value)}
                placeholder="Same origin (/api)"
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#E5CFE3] bg-[#FDF9FD] font-mono text-xs text-[#162B38] focus:outline-none focus:border-[#0D9488]"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl border border-[#E5CFE3] bg-white hover:bg-[#FDF7FC] text-xs font-semibold text-[#162B38] whitespace-nowrap"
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
