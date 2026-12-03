import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BarChart3,
  Calculator,
  Check,
  Copy,
  FolderOpen,
  Globe,
  Heart,
  Home,
  ListOrdered,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AnchorRow,
  CalculationMode,
  TrendApplyMethod,
  calculateCrfSolution,
  parseTrendText,
} from './utils/crfCalculator';
import { MERMAID_STICKERS, MermaidSticker, StickerArtwork } from './components/StickerAsset';
import { BitrateCurveChart } from './components/BitrateCurveChart';
import { ActiveFieldDescriptor, CalculatorKeypad } from './components/CalculatorKeypad';
import { WorkspaceModal } from './components/WorkspaceModal';
import {
  CoralSeahorseSvg,
  HeroMermaidSvg,
  PearlPotionSvg,
  PearlShellSvg,
  StarfishSvg,
  ThemeHeartIcon,
  WaterCausticsBackdrop,
  WindowDots,
} from './components/MermaidDecor';
import type {
  AllowedWorkspaceUrl,
  WorkspaceCalculatorState,
  WorkspaceSummary,
} from './types/workspace';
import { normalizeHttpOrigin, sanitizeWorkspaceSlug } from './types/workspace';
import {
  fetchWorkspaceBySlug,
  fetchWorkspacesIndex,
  registerWorkspaceUrl,
  removeWorkspaceBySlug,
  removeWorkspaceUrl,
  saveWorkspaceBySlug,
} from './utils/workspaceClient';

interface PresetScenario {
  id: string;
  title: string;
  subtitle: string;
  targetBitrate: string;
  mode: CalculationMode;
  rows: AnchorRow[];
  trendText: string;
}

const PRESETS: PresetScenario[] = [
  {
    id: 'prompt-example',
    title: '980 kbps Target · +12% (23→22)',
    subtitle: 'CRF 23 at 860 kbps · 12% step',
    targetBitrate: '980',
    mode: 'trend',
    rows: [{ id: 'r1', labelNumber: '1', crf: '23', bitrate: '860' }],
    trendText: '12% increase at crf 23 to 22',
  },
  {
    id: 'comparison-table',
    title: 'Up & Down Table Paste',
    subtitle: 'Ignores bitrates · reads % columns',
    targetBitrate: '980',
    mode: 'trend',
    rows: [{ id: 'c1', labelNumber: '1', crf: '23', bitrate: '808' }],
    trendText: [
      'Bitrate Change (Up & Down) for Shattered.Vows.2025.1080p.AMZN.WEB-DL.DDP2.0.H.264-MADSKY',
      'Comparison      | Bitrates           | Down (%)     | Up (%)',
      '--------------------------------------------------------------------------',
      'Set 1 ↔ 2   |   807.79 ↔ 704.83   |      12.75 |      14.61',
      'Set 2 ↔ 3   |   704.83 ↔ 618.06   |      12.31 |      14.04',
      'Set 3 ↔ 4   |   618.06 ↔ 542.21   |      12.27 |      13.99',
      '=========================================================',
    ].join('\n'),
  },
  {
    id: 'multi-step',
    title: 'Multi-Step Trend Notes',
    subtitle: 'Piecewise CRF 24→21 notes',
    targetBitrate: '980',
    mode: 'trend',
    rows: [{ id: 'm1', labelNumber: '1', crf: '23', bitrate: '850' }],
    trendText:
      '12% increase at crf 23 to 22\n14% increase at crf 22 to 21\n10.5% decrease at crf 23 to 24',
  },
  {
    id: 'measured-table',
    title: 'Measured Table Fit (3 Rows)',
    subtitle: 'Auto log-linear regression',
    targetBitrate: '980',
    mode: 'table',
    rows: [
      { id: 't1', labelNumber: '1', crf: '24', bitrate: '760' },
      { id: 't2', labelNumber: '2', crf: '22', bitrate: '965' },
      { id: 't3', labelNumber: '3', crf: '20', bitrate: '1235' },
    ],
    trendText: '12.5% increase per crf',
  },
];

const CACHE_PREFIX = 'pearlcrf_ws_cache_';
const LOCAL_WORKSPACES_KEY = 'pearlcrf_local_workspaces_v1';
const LAST_ACTIVE_SLUG_KEY = 'pearlcrf_last_active_slug_v1';
const API_BASE_KEY = 'pearlcrf_api_base_url';

type FocusTarget =
  | { kind: 'target' }
  | { kind: 'row'; rowId: string; field: 'labelNumber' | 'crf' | 'bitrate' };

type SidebarNavId = 'home' | 'workspaces' | 'calculator' | 'trends' | 'ladder' | 'stickers';

type SavedState = WorkspaceCalculatorState;

const ALL_STICKER_IDS: Array<MermaidSticker['id']> = [
  'tail',
  'shell',
  'crown',
  'jellyfish',
  'nautilus',
  'seahorse',
];

const DEFAULT_STATE: SavedState = {
  rows: PRESETS[0].rows,
  trendText: PRESETS[0].trendText,
  targetBitrate: PRESETS[0].targetBitrate,
  mode: PRESETS[0].mode,
  invertStandaloneDecrease: false,
  applyMethod: 'exact',
  setStartCrf: '',
  pinnedStickers: ALL_STICKER_IDS,
  theme: 'mermaid',
};

function getInitialWorkspaceSlug(): string {
  if (typeof window === 'undefined') return 'default';
  const params = new URLSearchParams(window.location.search);
  const ws = params.get('workspace');
  if (ws) return sanitizeWorkspaceSlug(ws);
  try {
    const remembered = localStorage.getItem(LAST_ACTIVE_SLUG_KEY);
    if (remembered) return sanitizeWorkspaceSlug(remembered);
  } catch {
    // Ignore storage errors
  }
  return 'default';
}

function getInitialApiBase(): string {
  try {
    const saved = localStorage.getItem(API_BASE_KEY) || '';
    return normalizeHttpOrigin(saved) || '';
  } catch {
    return '';
  }
}

function loadLocalWorkspaces(activeSlug: string): WorkspaceSummary[] {
  const fallbackName = activeSlug === 'default' ? 'Main Ocean Workspace' : activeSlug;
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const clean = parsed
          .filter(
            (item): item is WorkspaceSummary =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as WorkspaceSummary).slug === 'string' &&
              typeof (item as WorkspaceSummary).name === 'string'
          )
          .map((item) => ({
            slug: sanitizeWorkspaceSlug(item.slug),
            name: item.name,
            updatedAt:
              typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
          }));
        if (clean.length > 0) {
          if (!clean.some((w) => w.slug === activeSlug)) {
            return [
              { slug: activeSlug, name: fallbackName, updatedAt: new Date().toISOString() },
              ...clean,
            ];
          }
          return clean;
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [{ slug: activeSlug, name: fallbackName, updatedAt: new Date().toISOString() }];
}

function loadCachedState(slug: string): SavedState {
  try {
    const raw =
      localStorage.getItem(`${CACHE_PREFIX}${slug}`) ||
      (slug === 'default' ? localStorage.getItem('pearlcrf_calculator_state_v2') : null);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    if (!Array.isArray(parsed.rows) || parsed.rows.length === 0) return DEFAULT_STATE;
    return {
      rows: parsed.rows,
      trendText: typeof parsed.trendText === 'string' ? parsed.trendText : DEFAULT_STATE.trendText,
      targetBitrate:
        typeof parsed.targetBitrate === 'string'
          ? parsed.targetBitrate
          : DEFAULT_STATE.targetBitrate,
      mode:
        parsed.mode === 'trend' || parsed.mode === 'table' || parsed.mode === 'blend'
          ? parsed.mode
          : DEFAULT_STATE.mode,
      invertStandaloneDecrease: Boolean(parsed.invertStandaloneDecrease),
      applyMethod: parsed.applyMethod === 'average' ? 'average' : 'exact',
      setStartCrf: typeof parsed.setStartCrf === 'string' ? parsed.setStartCrf : '',
      pinnedStickers: Array.isArray(parsed.pinnedStickers)
        ? parsed.pinnedStickers
        : DEFAULT_STATE.pinnedStickers,
      theme: 'mermaid',
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function buildSnapshotKey(slug: string, name: string, state: SavedState): string {
  return `${slug}::${name}::${JSON.stringify(state)}`;
}

export default function App() {
  const initialSlug = useMemo(() => getInitialWorkspaceSlug(), []);
  const initial = useMemo(() => loadCachedState(initialSlug), [initialSlug]);
  const initialWorkspaces = useMemo(() => loadLocalWorkspaces(initialSlug), [initialSlug]);
  const initialMatchedName =
    initialWorkspaces.find((w) => w.slug === initialSlug)?.name ||
    (initialSlug === 'default' ? 'Main Ocean Workspace' : initialSlug);

  const [activeSlug, setActiveSlug] = useState<string>(initialSlug);
  const [activeName, setActiveName] = useState<string>(initialMatchedName);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>(initialWorkspaces);
  const [allowedUrls, setAllowedUrls] = useState<AllowedWorkspaceUrl[]>([]);
  const [neonConfigured, setNeonConfigured] = useState<boolean>(false);
  const [customApiBase, setCustomApiBase] = useState<string>(() => getInitialApiBase());
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saving' | 'saved'>('idle');

  const [rows, setRows] = useState<AnchorRow[]>(initial.rows);
  const [trendText, setTrendText] = useState<string>(initial.trendText);
  const [targetBitrate, setTargetBitrate] = useState<string>(initial.targetBitrate);
  const [mode, setMode] = useState<CalculationMode>(initial.mode);
  const [invertStandaloneDecrease, setInvertStandaloneDecrease] = useState<boolean>(
    initial.invertStandaloneDecrease
  );
  const [applyMethod, setApplyMethod] = useState<TrendApplyMethod>(initial.applyMethod);
  const [setStartCrf, setSetStartCrf] = useState<string>(initial.setStartCrf);
  const [pinnedStickers, setPinnedStickers] = useState<Array<MermaidSticker['id']>>(
    initial.pinnedStickers
  );

  const [activeNav, setActiveNav] = useState<SidebarNavId>('home');
  const [stickerDrawerOpen, setStickerDrawerOpen] = useState<boolean>(false);
  const [focusTarget, setFocusTarget] = useState<FocusTarget>({ kind: 'target' });
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const initialSnapshot = useMemo(
    () => buildSnapshotKey(initialSlug, initialMatchedName, initial),
    [initialSlug, initialMatchedName, initial]
  );
  const lastRemoteSyncedSnapshotRef = useRef<string>(initialSnapshot);
  const hydratedSlugRef = useRef<string>(initialSlug);
  const hasDirtyEditsSinceHydrateRef = useRef<boolean>(false);
  const pendingFlushRef = useRef<{
    slug: string;
    name: string;
    state: SavedState;
    customApiBase?: string;
    snapshot: string;
  } | null>(null);

  const currentCalculatorState: SavedState = useMemo(
    () => ({
      rows,
      trendText,
      targetBitrate,
      mode,
      invertStandaloneDecrease,
      applyMethod,
      setStartCrf,
      pinnedStickers,
      theme: 'mermaid',
    }),
    [
      rows,
      trendText,
      targetBitrate,
      mode,
      invertStandaloneDecrease,
      applyMethod,
      setStartCrf,
      pinnedStickers,
    ]
  );

  const applyStateObject = useCallback(
    (next: SavedState, targetSlug?: string, targetName?: string) => {
      if (targetSlug && targetName) {
        lastRemoteSyncedSnapshotRef.current = buildSnapshotKey(targetSlug, targetName, next);
      }
      hasDirtyEditsSinceHydrateRef.current = false;
      setRows(next.rows);
      setTrendText(next.trendText);
      setTargetBitrate(next.targetBitrate);
      setMode(next.mode);
      setInvertStandaloneDecrease(next.invertStandaloneDecrease);
      setApplyMethod(next.applyMethod);
      setSetStartCrf(next.setStartCrf);
      setPinnedStickers(next.pinnedStickers);
    },
    []
  );

  // Persist local workspace directory + active slug in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_WORKSPACES_KEY, JSON.stringify(workspaces));
    } catch {
      // Ignore storage errors
    }
  }, [workspaces]);

  // Sync ?workspace= query parameter and last active slug cleanly
  useEffect(() => {
    try {
      localStorage.setItem(LAST_ACTIVE_SLUG_KEY, activeSlug);
    } catch {
      // Ignore storage errors
    }
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (activeSlug === 'default') {
      url.searchParams.delete('workspace');
    } else {
      url.searchParams.set('workspace', activeSlug);
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [activeSlug]);

  // Load workspace index & active workspace from NeonDB
  useEffect(() => {
    let cancelled = false;
    hydratedSlugRef.current = activeSlug;
    hasDirtyEditsSinceHydrateRef.current = false;

    async function loadFromNeon() {
      try {
        const indexRes = await fetchWorkspacesIndex(customApiBase || undefined);
        if (cancelled) return;
        setNeonConfigured(indexRes.configured);
        setAllowedUrls(indexRes.allowedUrls);

        if (indexRes.configured) {
          const wsRes = await fetchWorkspaceBySlug(activeSlug, customApiBase || undefined);
          if (cancelled) return;

          if (wsRes.exists && wsRes.workspace) {
            if (!hasDirtyEditsSinceHydrateRef.current) {
              setActiveName(wsRes.workspace.name);
              applyStateObject(wsRes.workspace.state, activeSlug, wsRes.workspace.name);
            }
          } else {
            const cached = loadCachedState(activeSlug);
            const fallbackName =
              activeSlug === 'default' ? 'Main Ocean Workspace' : activeSlug;
            if (!hasDirtyEditsSinceHydrateRef.current) {
              setActiveName(fallbackName);
              applyStateObject(cached, activeSlug, fallbackName);
            }
            const savedRes = await saveWorkspaceBySlug({
              slug: activeSlug,
              name: fallbackName,
              state: cached,
              customApiBase: customApiBase || undefined,
            });
            if (savedRes.workspace) {
              lastRemoteSyncedSnapshotRef.current = buildSnapshotKey(
                activeSlug,
                savedRes.workspace.name,
                savedRes.workspace.state
              );
            }
          }

          const refreshedIndex = await fetchWorkspacesIndex(customApiBase || undefined);
          if (!cancelled) {
            setWorkspaces(
              refreshedIndex.workspaces.length > 0
                ? refreshedIndex.workspaces
                : [
                    {
                      slug: activeSlug,
                      name: activeSlug === 'default' ? 'Main Ocean Workspace' : activeSlug,
                      updatedAt: new Date().toISOString(),
                    },
                  ]
            );
            setAllowedUrls(refreshedIndex.allowedUrls);
          }
        }
      } catch {
        // Keep local cache operational if network/DB is unavailable
      }
    }

    loadFromNeon();
    return () => {
      cancelled = true;
    };
  }, [activeSlug, customApiBase, applyStateObject]);

  // Always auto-save immediately to localStorage, debounce-save to NeonDB, and flush on unload
  useEffect(() => {
    const snapshot = buildSnapshotKey(activeSlug, activeName, currentCalculatorState);

    try {
      localStorage.setItem(
        `${CACHE_PREFIX}${activeSlug}`,
        JSON.stringify(currentCalculatorState)
      );
      setWorkspaces((prev) => {
        const now = new Date().toISOString();
        const exists = prev.some((w) => w.slug === activeSlug);
        return exists
          ? prev.map((w) => (w.slug === activeSlug ? { ...w, name: activeName, updatedAt: now } : w))
          : [{ slug: activeSlug, name: activeName, updatedAt: now }, ...prev];
      });
    } catch {
      // Ignore storage errors
    }

    if (snapshot === lastRemoteSyncedSnapshotRef.current) {
      pendingFlushRef.current = null;
      return;
    }

    hasDirtyEditsSinceHydrateRef.current = true;
    pendingFlushRef.current = {
      slug: activeSlug,
      name: activeName,
      state: currentCalculatorState,
      customApiBase: customApiBase || undefined,
      snapshot,
    };

    if (!neonConfigured) return;

    const timer = window.setTimeout(async () => {
      try {
        setSaveFeedback('saving');
        const res = await saveWorkspaceBySlug({
          slug: activeSlug,
          name: activeName,
          state: currentCalculatorState,
          customApiBase: customApiBase || undefined,
        });
        lastRemoteSyncedSnapshotRef.current = snapshot;
        if (pendingFlushRef.current?.snapshot === snapshot) {
          pendingFlushRef.current = null;
        }
        if (res.workspace) {
          setWorkspaces((prev) => {
            const exists = prev.some((w) => w.slug === res.workspace!.slug);
            const summary: WorkspaceSummary = {
              slug: res.workspace!.slug,
              name: res.workspace!.name,
              updatedAt: res.workspace!.updatedAt,
            };
            return exists
              ? prev.map((w) => (w.slug === summary.slug ? summary : w))
              : [summary, ...prev];
          });
        }
        setSaveFeedback('saved');
        window.setTimeout(() => setSaveFeedback('idle'), 1400);
      } catch {
        setSaveFeedback('idle');
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [activeSlug, activeName, currentCalculatorState, neonConfigured, customApiBase]);

  // Flush any pending NeonDB save using keepalive if user closes or refreshes right after typing
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushPending = () => {
      const pending = pendingFlushRef.current;
      if (!pending || !neonConfigured) return;
      if (pending.snapshot === lastRemoteSyncedSnapshotRef.current) return;
      lastRemoteSyncedSnapshotRef.current = pending.snapshot;
      pendingFlushRef.current = null;
      saveWorkspaceBySlug({
        slug: pending.slug,
        name: pending.name,
        state: pending.state,
        customApiBase: pending.customApiBase,
        keepalive: true,
      }).catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPending();
      }
    };

    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [neonConfigured]);

  const parsedTrend = useMemo(
    () => parseTrendText(trendText, invertStandaloneDecrease),
    [trendText, invertStandaloneDecrease]
  );

  const numericTargetBitrate = parseFloat(targetBitrate);
  const numericSetStartCrf = setStartCrf.trim() ? parseFloat(setStartCrf) : null;

  const solution = useMemo(
    () =>
      calculateCrfSolution({
        rows,
        trendText,
        targetBitrate: numericTargetBitrate,
        mode,
        invertStandaloneDecrease,
        applyMethod,
        setStartCrf: Number.isFinite(numericSetStartCrf) ? numericSetStartCrf : null,
      }),
    [
      rows,
      trendText,
      numericTargetBitrate,
      mode,
      invertStandaloneDecrease,
      applyMethod,
      numericSetStartCrf,
    ]
  );

  const parsedValidAnchors = useMemo(
    () =>
      rows
        .map((r) => ({
          id: r.id,
          labelNumber: r.labelNumber.trim() || '#',
          crf: parseFloat(r.crf),
          bitrate: parseFloat(r.bitrate),
        }))
        .filter((r) => Number.isFinite(r.crf) && Number.isFinite(r.bitrate) && r.bitrate > 0),
    [rows]
  );

  const rowStepPercents = useMemo(() => {
    const validSorted = [...parsedValidAnchors].sort((a, b) => b.crf - a.crf);
    const map = new Map<string, string>();
    for (let i = 0; i < validSorted.length; i++) {
      if (i === 0) {
        map.set(validSorted[i].id, 'Anchor');
        continue;
      }
      const prev = validSorted[i - 1];
      const curr = validSorted[i];
      const crfDiff = prev.crf - curr.crf;
      if (crfDiff <= 0) {
        map.set(curr.id, '—');
        continue;
      }
      const perStep = Math.pow(curr.bitrate / prev.bitrate, 1 / crfDiff) - 1;
      const pct = perStep * 100;
      map.set(curr.id, `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% / CRF`);
    }
    return map;
  }, [parsedValidAnchors]);

  const handleCopy = (value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedText(value);
    window.setTimeout(() => setCopiedText(null), 1600);
  };

  const handleAddRow = () => {
    const nextNum = String(rows.length + 1);
    const lastValid = parsedValidAnchors[parsedValidAnchors.length - 1];
    const suggestedCrf = lastValid ? String(Math.max(0, lastValid.crf - 1)) : '22';
    const predictedBr =
      lastValid && solution.predictBitrate(parseFloat(suggestedCrf))
        ? String(Math.round(solution.predictBitrate(parseFloat(suggestedCrf))!))
        : '';
    const newId = `row-${Date.now()}`;
    setRows((prev) => [
      ...prev,
      { id: newId, labelNumber: nextNum, crf: suggestedCrf, bitrate: predictedBr },
    ]);
    setFocusTarget({ kind: 'row', rowId: newId, field: 'bitrate' });
  };

  const handleRemoveRow = (id: string) => {
    if (rows.length <= 1) {
      setRows([{ id: 'r1', labelNumber: '1', crf: '', bitrate: '' }]);
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    if (focusTarget.kind === 'row' && focusTarget.rowId === id) {
      setFocusTarget({ kind: 'target' });
    }
  };

  const handleSortRows = () => {
    setRows((prev) =>
      [...prev].sort((a, b) => {
        const ca = parseFloat(a.crf);
        const cb = parseFloat(b.crf);
        if (!Number.isFinite(ca)) return 1;
        if (!Number.isFinite(cb)) return -1;
        return cb - ca;
      })
    );
  };

  const handleUpdateRow = (
    id: string,
    field: 'labelNumber' | 'crf' | 'bitrate',
    value: string
  ) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleLoadPreset = (preset: PresetScenario) => {
    setRows(preset.rows.map((r) => ({ ...r })));
    setTrendText(preset.trendText);
    setTargetBitrate(preset.targetBitrate);
    setMode(preset.mode);
    setInvertStandaloneDecrease(false);
    setApplyMethod('exact');
    setSetStartCrf('');
    setFocusTarget({ kind: 'target' });
  };

  const handleResetAll = () => {
    handleLoadPreset(PRESETS[0]);
    setPinnedStickers(ALL_STICKER_IDS);
  };

  const togglePinnedSticker = (id: MermaidSticker['id']) => {
    setPinnedStickers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectWorkspace = (slug: string) => {
    const clean = sanitizeWorkspaceSlug(slug);
    const cached = loadCachedState(clean);
    const matched = workspaces.find((w) => w.slug === clean);
    const resolvedName =
      matched?.name || (clean === 'default' ? 'Main Ocean Workspace' : clean);
    setActiveSlug(clean);
    setActiveName(resolvedName);
    applyStateObject(cached, clean, resolvedName);
  };

  const handleManualSave = async () => {
    const snapshot = buildSnapshotKey(activeSlug, activeName, currentCalculatorState);
    try {
      localStorage.setItem(
        `${CACHE_PREFIX}${activeSlug}`,
        JSON.stringify(currentCalculatorState)
      );
      localStorage.setItem(LOCAL_WORKSPACES_KEY, JSON.stringify(workspaces));
    } catch {
      // Ignore storage errors
    }

    if (!neonConfigured) {
      lastRemoteSyncedSnapshotRef.current = snapshot;
      pendingFlushRef.current = null;
      setSaveFeedback('saved');
      window.setTimeout(() => setSaveFeedback('idle'), 1400);
      return;
    }

    setSaveFeedback('saving');
    try {
      await saveWorkspaceBySlug({
        slug: activeSlug,
        name: activeName,
        state: currentCalculatorState,
        customApiBase: customApiBase || undefined,
      });
      lastRemoteSyncedSnapshotRef.current = snapshot;
      if (pendingFlushRef.current?.snapshot === snapshot) {
        pendingFlushRef.current = null;
      }
      setSaveFeedback('saved');
      window.setTimeout(() => setSaveFeedback('idle'), 1400);
    } catch {
      setSaveFeedback('idle');
    }
  };

  const handleCreateWorkspace = async (name: string, slug: string) => {
    const cleanSlug = sanitizeWorkspaceSlug(slug);
    const summary: WorkspaceSummary = {
      slug: cleanSlug,
      name,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(
        `${CACHE_PREFIX}${cleanSlug}`,
        JSON.stringify(currentCalculatorState)
      );
    } catch {
      // Ignore storage errors
    }
    if (neonConfigured) {
      const res = await saveWorkspaceBySlug({
        slug: cleanSlug,
        name,
        state: currentCalculatorState,
        customApiBase: customApiBase || undefined,
      });
      if (res.workspace) {
        summary.updatedAt = res.workspace.updatedAt;
      }
    }
    lastRemoteSyncedSnapshotRef.current = buildSnapshotKey(
      cleanSlug,
      name,
      currentCalculatorState
    );
    hasDirtyEditsSinceHydrateRef.current = false;
    setWorkspaces((prev) => [summary, ...prev.filter((w) => w.slug !== cleanSlug)]);
    setActiveSlug(cleanSlug);
    setActiveName(name);
  };

  const handleRenameWorkspace = async (name: string) => {
    setActiveName(name);
    if (neonConfigured) {
      await saveWorkspaceBySlug({
        slug: activeSlug,
        name,
        state: currentCalculatorState,
        customApiBase: customApiBase || undefined,
      });
      lastRemoteSyncedSnapshotRef.current = buildSnapshotKey(
        activeSlug,
        name,
        currentCalculatorState
      );
    }
    setWorkspaces((prev) =>
      prev.map((w) => (w.slug === activeSlug ? { ...w, name } : w))
    );
  };

  const handleDeleteWorkspace = async (slug: string) => {
    if (slug === 'default') return;
    if (neonConfigured) {
      await removeWorkspaceBySlug(slug, customApiBase || undefined);
    }
    try {
      localStorage.removeItem(`${CACHE_PREFIX}${slug}`);
    } catch {
      // Ignore storage errors
    }
    setWorkspaces((prev) => prev.filter((w) => w.slug !== slug));
    if (activeSlug === slug) {
      handleSelectWorkspace('default');
    }
  };

  const handleAddAllowedUrl = async (originUrl: string, label: string) => {
    const created = await registerWorkspaceUrl({
      originUrl,
      label,
      customApiBase: customApiBase || undefined,
    });
    setAllowedUrls((prev) => {
      const exists = prev.some((item) => item.originUrl === created.originUrl);
      return exists
        ? prev.map((item) => (item.originUrl === created.originUrl ? created : item))
        : [...prev, created];
    });
  };

  const handleRemoveAllowedUrl = async (id: number) => {
    await removeWorkspaceUrl(id, customApiBase || undefined);
    setAllowedUrls((prev) => prev.filter((item) => item.id !== id));
  };

  const handleChangeCustomApiBase = (nextUrl: string) => {
    setCustomApiBase(nextUrl);
    try {
      if (nextUrl) {
        localStorage.setItem(API_BASE_KEY, nextUrl);
      } else {
        localStorage.removeItem(API_BASE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const shareableCurrentWorkspaceUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const origin = window.location.origin;
    return activeSlug === 'default'
      ? `${origin}/`
      : `${origin}/?workspace=${encodeURIComponent(activeSlug)}`;
  }, [activeSlug]);

  const activeFieldDescriptor: ActiveFieldDescriptor = useMemo(() => {
    if (focusTarget.kind === 'target') {
      return { label: 'Target Bitrate (kbps)', value: targetBitrate };
    }
    const row = rows.find((r) => r.id === focusTarget.rowId);
    if (!row) return { label: 'Target Bitrate (kbps)', value: targetBitrate };
    const fieldName =
      focusTarget.field === 'crf'
        ? 'CRF'
        : focusTarget.field === 'bitrate'
          ? 'Bitrate (kbps)'
          : 'Entry #';
    return {
      label: `Row #${row.labelNumber || '?'} · ${fieldName}`,
      value: row[focusTarget.field],
    };
  }, [focusTarget, targetBitrate, rows]);

  const mutateActiveField = (transform: (current: string) => string) => {
    if (focusTarget.kind === 'target') {
      setTargetBitrate((prev) => transform(prev));
      return;
    }
    const { rowId, field } = focusTarget;
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [field]: transform(r[field]) } : r))
    );
  };

  const handleKeypadDigit = (char: string) => {
    mutateActiveField((cur) => {
      if (char === '.' && cur.includes('.')) return cur;
      if (cur === '0' && char !== '.') return char;
      return `${cur}${char}`;
    });
  };

  const handleKeypadBackspace = () => {
    mutateActiveField((cur) => (cur.length > 0 ? cur.slice(0, -1) : ''));
  };

  const handleKeypadClear = () => {
    mutateActiveField(() => '');
  };

  const handleNudgeTarget = (deltaKbps: number) => {
    const base = Number.isFinite(numericTargetBitrate) ? numericTargetBitrate : 980;
    const next = Math.max(50, Math.round(base + deltaKbps));
    setTargetBitrate(String(next));
    setFocusTarget({ kind: 'target' });
  };

  const applyDetectedAnchor = (crf: number, bitrate: number) => {
    const existing = rows.find((r) => parseFloat(r.crf) === crf);
    if (existing) {
      handleUpdateRow(existing.id, 'bitrate', String(bitrate));
    } else {
      setRows((prev) => [
        ...prev,
        {
          id: `detected-${Date.now()}`,
          labelNumber: String(prev.length + 1),
          crf: String(crf),
          bitrate: String(bitrate),
        },
      ]);
    }
  };

  const scrollToSection = (navId: SidebarNavId, elementId?: string) => {
    setActiveNav(navId);
    if (navId === 'workspaces') {
      setWorkspaceModalOpen(true);
      return;
    }
    if (navId === 'stickers') {
      setStickerDrawerOpen((prev) => !prev);
      return;
    }
    if (elementId && typeof document !== 'undefined') {
      document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const isStickerPinned = (id: MermaidSticker['id']) => pinnedStickers.includes(id);
  const getSticker = (id: MermaidSticker['id']) => MERMAID_STICKERS.find((s) => s.id === id)!;

  return (
    <div className="theme-mermaid min-h-screen flex flex-col relative overflow-x-hidden">
      <WaterCausticsBackdrop />

      {/* Extra Ambient Floating Margin Stickers on Wide Desktop Screens */}
      {isStickerPinned('crown') && (
        <div className="hidden 2xl:block fixed right-5 top-44 z-10 pointer-events-none float-sticker-b">
          <StickerArtwork sticker={getSticker('crown')} sizeClass="w-20 h-20" className="rotate-12" />
        </div>
      )}
      {isStickerPinned('jellyfish') && (
        <div className="hidden 2xl:block fixed right-7 bottom-24 z-10 pointer-events-none float-sticker-a">
          <StickerArtwork sticker={getSticker('jellyfish')} sizeClass="w-20 h-20" className="-rotate-6" />
        </div>
      )}

      {/* Luminous Mermaid Pearl Hero Header */}
      <header id="top" className="relative z-20 max-w-[1380px] w-full mx-auto px-4 sm:px-6 pt-4 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Left Hero Lockup: Pearl Scallop Shell + Calligraphic Pearl CRF Title */}
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="shrink-0 -ml-1 float-sticker-a">
              <PearlShellSvg className="w-20 h-18 sm:w-24 sm:h-20" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-none text-[#0C87A1] drop-shadow-[0_2px_6px_rgba(255,255,255,0.95)]">
                  Pearl CRF
                </h1>
                <ThemeHeartIcon className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--pearl-ink)]">
                <span aria-hidden="true">♡</span>
                <span>Mermaid Pearl Bitrate Studio</span>
                <span className="hidden sm:inline text-[var(--pearl-muted)] font-medium">
                  · {activeName}
                </span>
                <span aria-hidden="true">♡</span>
              </p>
            </div>
          </div>

          {/* Right Hero Decor: Sitting Mermaid + Tagline + Circular Pearl Icon Actions */}
          <div className="flex items-center gap-3 sm:gap-5 ml-auto">
            <div className="hidden md:flex items-center gap-2">
              <HeroMermaidSvg className="w-32 h-24 -mb-2" />
              <div className="text-right">
                <p className="font-display text-lg sm:text-xl font-bold text-[var(--pearl-ink)] whitespace-nowrap">
                  Dream · Calculate · Create ♡
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWorkspaceModalOpen(true)}
                title="Workspaces and NeonDB URLs"
                aria-label="Workspaces and NeonDB URLs"
                className="pearl-glass-cell w-10 h-10 rounded-full flex items-center justify-center text-[var(--pearl-ink)] hover:scale-105"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setStickerDrawerOpen((v) => !v)}
                title="Toggle floating sticker tray"
                aria-label="Toggle floating sticker tray"
                className="pearl-glass-cell w-10 h-10 rounded-full flex items-center justify-center text-[var(--pearl-accent)] hover:scale-105"
              >
                <Heart className="w-4 h-4 fill-current" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Shell: Left Frosted Sidebar Rail + Frosted Windows Content */}
      <div className="relative z-20 flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-4 flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Frosted Sidebar Navigation Rail */}
        <aside
          aria-label="Workspace navigation"
          className="pearl-sidebar w-full lg:w-[104px] shrink-0 rounded-[30px] p-2.5 lg:py-4 flex lg:flex-col items-center justify-between gap-2 lg:sticky lg:top-4"
        >
          <nav className="flex lg:flex-col items-center gap-1.5 w-full overflow-x-auto lg:overflow-visible">
            {(
              [
                { id: 'home', label: 'Home', icon: Home },
                { id: 'workspaces', label: 'Workspaces', icon: FolderOpen },
                { id: 'calculator', label: 'Calculator', icon: Calculator, targetId: 'calculator' },
                { id: 'trends', label: 'Trends', icon: BarChart3, targetId: 'trend-parser' },
                { id: 'ladder', label: 'Ladder', icon: ListOrdered, targetId: 'crf-ladder' },
                { id: 'stickers', label: 'Stickers', icon: Sparkles },
              ] as Array<{
                id: SidebarNavId;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
                targetId?: string;
              }>
            ).map((item) => {
              const Icon = item.icon;
              const isSelected = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id, item.targetId)}
                  className={`flex-1 lg:flex-none lg:w-full px-3 py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-gradient-to-b from-[#BFF1FA] to-[#E5FAFD] text-[#0A6C82] ring-2 ring-white shadow-sm'
                      : 'text-[var(--pearl-ink)]/85 hover:bg-white/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Bottom Pearl Potion Bottle on Desktop Sidebar */}
          <div className="hidden lg:flex flex-col items-center pt-4 mt-2 border-t border-white/70 w-full">
            <PearlPotionSvg className="w-20 h-22 float-sticker-b" />
          </div>
        </aside>

        {/* Main Frosted Content Workspace */}
        <main className="flex-1 min-w-0 w-full space-y-5">
          {/* Collapsible Floating Sticker Tray */}
          {stickerDrawerOpen && (
            <section
              aria-label="Floating sticker selector"
              className="pearl-window rounded-[24px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--pearl-ink)]">
                <ThemeHeartIcon className="w-4 h-4" />
                <span>Pin or hide floating ocean stickers around your calculator</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {MERMAID_STICKERS.map((sticker) => {
                  const pinned = isStickerPinned(sticker.id);
                  return (
                    <button
                      key={sticker.id}
                      type="button"
                      onClick={() => togglePinnedSticker(sticker.id)}
                      title={`${pinned ? 'Hide' : 'Float'} ${sticker.name} sticker`}
                      className={`p-1 rounded-full transition-transform ${
                        pinned
                          ? 'ring-2 ring-[var(--pearl-accent)] bg-white -translate-y-0.5'
                          : 'opacity-50 hover:opacity-100'
                      }`}
                    >
                      <StickerArtwork sticker={sticker} sizeClass="w-10 h-10" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Compact Workspace Switcher + Multi-URL & Preset Strip */}
          <section
            aria-label="Workspace switcher and URLs"
            className="pearl-window rounded-[24px] px-4 py-3 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <label className="flex items-center gap-2 text-xs font-bold text-[var(--pearl-ink)]">
                  <span className="whitespace-nowrap">Workspace</span>
                  <select
                    value={activeSlug}
                    onChange={(e) => handleSelectWorkspace(e.target.value)}
                    className="pearl-glass-cell px-3 py-1.5 rounded-xl font-semibold text-xs text-[var(--pearl-ink)] focus:outline-none"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.slug} value={ws.slug}>
                        {ws.name}
                      </option>
                    ))}
                  </select>
                </label>

                <span className="text-xs font-mono text-[var(--pearl-muted)] truncate max-w-[240px]">
                  {activeSlug === 'default' ? 'Default URL' : `?workspace=${activeSlug}`}
                  {allowedUrls.length > 0 ? ` · ${allowedUrls.length} URLs` : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(shareableCurrentWorkspaceUrl)}
                  className="pearl-glass-cell inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
                >
                  {copiedText === shareableCurrentWorkspaceUrl ? (
                    <Check className="w-3.5 h-3.5 text-[var(--pearl-accent)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[var(--pearl-muted)]" />
                  )}
                  <span>
                    {copiedText === shareableCurrentWorkspaceUrl
                      ? 'Copied URL'
                      : 'Copy URL'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleManualSave}
                  className="pearl-glass-cell inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 text-[var(--pearl-accent)]" />
                  <span>
                    {saveFeedback === 'saving'
                      ? 'Saving…'
                      : saveFeedback === 'saved'
                        ? 'Saved'
                        : 'Save'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkspaceModalOpen(true)}
                  className="pearl-glass-cell inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 text-[var(--pearl-accent)]" />
                  <span>Workspaces &amp; URLs</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetAll}
                  className="pearl-glass-cell inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white text-xs font-semibold text-[var(--pearl-ink)] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[var(--pearl-accent)]" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Quick Presets Bar */}
            <div
              id="presets"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-2 border-t border-white/75"
            >
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset)}
                  className="pearl-glass-cell text-left px-3.5 py-2 rounded-2xl hover:bg-white transition-all"
                >
                  <span className="block text-xs font-bold text-[var(--pearl-ink)] truncate">
                    {preset.title}
                  </span>
                  <span className="block text-[11px] text-[var(--pearl-muted)] truncate">
                    {preset.subtitle}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Main 2-Column Frosted Windows */}
          <section
            id="calculator"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start relative"
          >
            {/* Left Main Frosted Calculator Window */}
            <div className="lg:col-span-7 relative">
              {/* Floating Mermaid Corner Stickers */}
              {isStickerPinned('tail') && (
                <div className="hidden md:block absolute -left-6 -bottom-6 z-20 pointer-events-none float-sticker-a">
                  <StickerArtwork
                    sticker={getSticker('tail')}
                    sizeClass="w-16 h-16"
                    className="-rotate-12"
                  />
                </div>
              )}

              <div className="pearl-window rounded-[30px] overflow-visible relative">
                {/* Floating Top-Right Pearl Shell Corner Sticker */}
                <div className="hidden sm:block absolute -right-4 -top-5 z-20 pointer-events-none float-sticker-a">
                  <PearlShellSvg className="w-16 h-14 rotate-12" />
                </div>

                {/* macOS Frosted Window Header */}
                <div className="rounded-t-[28px] px-5 pt-3.5 pb-4 bg-gradient-to-b from-[#BEEFF8]/85 via-[#ECFCFF]/85 to-[#C5F1FA]/85 border-b border-white/85 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <WindowDots />
                    <span className="text-[11px] font-semibold text-[var(--pearl-muted)]">
                      Mermaid Pearl
                    </span>
                    <span className="w-10" aria-hidden="true" />
                  </div>

                  <div className="mt-1 text-center">
                    <div className="inline-flex items-center gap-2">
                      <ThemeHeartIcon className="w-5 h-5" />
                      <span className="font-display text-3xl sm:text-4xl font-bold leading-none text-[#0C87A1]">
                        Pearl CRF
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[var(--pearl-muted)]">
                      ♡ CRF Video Bitrate Calculator ♡
                    </p>
                  </div>
                </div>

                {/* Window Body */}
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Calculator Top Controls: Target Bitrate + Glossy Calculate/Copy Button */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ThemeHeartIcon className="w-4 h-4" />
                        <h2 className="text-sm font-bold text-[var(--pearl-ink)]">Calculator</h2>
                      </div>

                      <div
                        role="group"
                        aria-label="Calculation mode"
                        className="pearl-glass-cell inline-flex items-center p-0.5 rounded-full"
                      >
                        {(
                          [
                            { id: 'trend', label: 'Trend + Anchor' },
                            { id: 'table', label: 'From Table' },
                            { id: 'blend', label: 'Blended Fit' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setMode(tab.id)}
                            className={`px-3 py-1 text-[11px] font-bold rounded-full transition-colors whitespace-nowrap ${
                              mode === tab.id
                                ? 'bg-white text-[var(--pearl-ink)] shadow-xs'
                                : 'text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        htmlFor="target-bitrate-input"
                        className="text-xs font-bold text-[var(--pearl-ink)] whitespace-nowrap"
                      >
                        Target Bitrate (kbps)
                      </label>
                      <input
                        id="target-bitrate-input"
                        type="text"
                        inputMode="decimal"
                        value={targetBitrate}
                        onFocus={() => setFocusTarget({ kind: 'target' })}
                        onChange={(e) => setTargetBitrate(e.target.value)}
                        placeholder="980"
                        className={`pearl-glass-cell flex-1 min-w-[130px] max-w-[190px] px-4 py-2 rounded-xl font-mono text-lg font-bold text-[var(--pearl-ink)] tabular-nums focus:outline-none ${
                          focusTarget.kind === 'target' ? 'ring-2 ring-[var(--pearl-accent)]' : ''
                        }`}
                      />
                      <button
                        type="button"
                        disabled={!solution.valid || solution.recommendedCrf === null}
                        onClick={() => {
                          if (solution.recommendedCrf !== null) {
                            handleCopy(`--crf ${solution.recommendedCrf.toFixed(2)}`);
                          }
                        }}
                        className="glossy-cta-mermaid text-white px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                      >
                        {solution.recommendedCrf !== null &&
                        copiedText === `--crf ${solution.recommendedCrf.toFixed(2)}` ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Copied --crf {solution.recommendedCrf.toFixed(2)}</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>
                              {solution.valid && solution.recommendedCrf !== null
                                ? `Copy --crf ${solution.recommendedCrf.toFixed(2)}`
                                : 'Calculate'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Luminous Result Split Banner */}
                  <div className="relative rounded-[24px] bg-gradient-to-r from-[#BCEFF8]/70 via-[#E7FAFD]/85 to-[#C5F2FA]/75 border-2 border-white/95 px-5 py-4 shadow-[0_10px_24px_-8px_var(--pearl-shadow)]">
                    {solution.valid && solution.recommendedCrf !== null ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                          <div className="text-center sm:pr-4 sm:border-r border-white/80">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--pearl-ink)]">
                              <span aria-hidden="true">☆</span>
                              <span>Suggested CRF</span>
                            </div>
                            <div className="mt-0.5 font-mono text-4xl font-bold tabular-nums leading-tight text-[#0C87A1]">
                              {solution.recommendedCrf.toFixed(2)}
                            </div>
                          </div>

                          <div className="text-center">
                            <div className="text-xs font-bold text-[var(--pearl-ink)]">
                              Target Bitrate
                            </div>
                            <div className="mt-1 font-mono text-lg font-bold text-[var(--pearl-ink)] tabular-nums">
                              ~ {Math.round(numericTargetBitrate).toLocaleString()} kbps
                            </div>
                            <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--pearl-accent-deep)] tabular-nums">
                              {solution.stepRangeSummary ??
                                `+${(solution.effectivePercentPerMinusOneCrf ?? 0).toFixed(2)}%`}
                            </div>
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-white/75 flex flex-wrap items-center justify-center sm:justify-between gap-3 text-xs">
                          <span className="font-mono font-semibold text-[var(--pearl-ink)] tabular-nums">
                            Integer: CRF {solution.nearestIntegerCrf} (
                            {Math.round(solution.nearestIntegerBitrate ?? 0).toLocaleString()} kbps)
                          </span>
                          <span className="font-mono font-semibold text-[var(--pearl-muted)] tabular-nums">
                            0.5 Step: CRF {solution.nearestHalfCrf?.toFixed(1)} (
                            {Math.round(solution.nearestHalfBitrate ?? 0).toLocaleString()} kbps)
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-2">
                        <p className="text-sm font-bold text-[var(--pearl-ink)]">
                          Ready to solve target CRF
                        </p>
                        <p className="text-xs text-[var(--pearl-muted)] mt-1">
                          {solution.errorReason}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Section 1: CRF / Bitrate Anchors */}
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--pearl-ink)]">
                          CRF / Bitrate Anchors
                        </h3>
                        <p className="text-xs text-[var(--pearl-muted)]">
                          Enter each test encode&apos;s number, CRF value, and bitrate in kbps.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSortRows}
                          className="pearl-glass-cell inline-flex items-center gap-1 px-3 py-1.5 rounded-full hover:bg-white text-xs font-bold text-[var(--pearl-ink)]"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5 text-[var(--pearl-accent)]" />
                          <span>Sort</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddRow}
                          aria-label="Add CRF anchor row"
                          className="glossy-cta-mermaid text-white w-8 h-8 rounded-full flex items-center justify-center"
                          title="Add Row"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {rows.map((row) => {
                        const isAnchorSelected =
                          solution.primaryAnchor && solution.primaryAnchor.id === row.id;
                        const slopeLabel = rowStepPercents.get(row.id) ?? '—';
                        return (
                          <div
                            key={row.id}
                            className="pearl-glass-cell rounded-2xl p-2.5 grid grid-cols-12 gap-2 items-center"
                          >
                            <div className="col-span-3 sm:col-span-2">
                              <span className="block text-[10px] font-bold text-[var(--pearl-muted)] mb-0.5">
                                Number
                              </span>
                              <input
                                type="text"
                                aria-label={`Entry number for row ${row.labelNumber}`}
                                value={row.labelNumber}
                                onFocus={() =>
                                  setFocusTarget({
                                    kind: 'row',
                                    rowId: row.id,
                                    field: 'labelNumber',
                                  })
                                }
                                onChange={(e) =>
                                  handleUpdateRow(row.id, 'labelNumber', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-xl bg-white/95 border border-white text-center font-mono text-xs font-bold text-[var(--pearl-ink)] tabular-nums focus:outline-none"
                                placeholder="#"
                              />
                            </div>

                            <div className="col-span-4 sm:col-span-3">
                              <span className="block text-[10px] font-bold text-[var(--pearl-muted)] mb-0.5">
                                CRF
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`CRF value for entry ${row.labelNumber}`}
                                value={row.crf}
                                onFocus={() =>
                                  setFocusTarget({ kind: 'row', rowId: row.id, field: 'crf' })
                                }
                                onChange={(e) => handleUpdateRow(row.id, 'crf', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-xl bg-white/95 border border-white text-center font-mono text-sm font-bold text-[var(--pearl-ink)] tabular-nums focus:outline-none"
                                placeholder="23"
                              />
                            </div>

                            <div className="col-span-5 sm:col-span-4">
                              <span className="block text-[10px] font-bold text-[var(--pearl-muted)] mb-0.5">
                                Bitrate (kbps)
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`Bitrate kbps for entry ${row.labelNumber}`}
                                value={row.bitrate}
                                onFocus={() =>
                                  setFocusTarget({ kind: 'row', rowId: row.id, field: 'bitrate' })
                                }
                                onChange={(e) => handleUpdateRow(row.id, 'bitrate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-xl bg-white/95 border border-white text-center font-mono text-sm font-bold text-[var(--pearl-ink)] tabular-nums focus:outline-none"
                                placeholder="860"
                              />
                            </div>

                            <div className="col-span-12 sm:col-span-3 flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-4">
                              <span className="font-mono text-[11px] font-semibold text-[var(--pearl-muted)] tabular-nums truncate">
                                {slopeLabel}
                                {isAnchorSelected && rows.length > 1 ? ' · Primary' : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(row.id)}
                                aria-label={`Delete row ${row.labelNumber}`}
                                className="p-1.5 rounded-full text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)] hover:bg-white transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 2: Trend Notes (with floating Starfish sticker) */}
                  <div id="trend-parser" className="space-y-3 pt-2 relative">
                    <div className="hidden sm:block absolute -right-5 top-4 z-20 pointer-events-none float-sticker-b">
                      <StarfishSvg className="w-12 h-12 rotate-6" />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--pearl-ink)]">
                          Trend Notes (Percentage &amp; Up/Down Tables)
                        </h3>
                        <p className="text-xs text-[var(--pearl-muted)]">
                          Lowering CRF adds bitrate (CRF 23 → 22 adds +12%). Bitrates column in
                          pasted tables is ignored.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 pr-6">
                        <button
                          type="button"
                          onClick={() => setInvertStandaloneDecrease((v) => !v)}
                          className="pearl-glass-cell px-3 py-1 rounded-full hover:bg-white text-[11px] font-bold text-[var(--pearl-ink)] whitespace-nowrap"
                          title="Flip how standalone percentage decreases without a CRF range are interpreted"
                        >
                          Flip +/- Slope
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrendText('')}
                          className="pearl-glass-cell px-3 py-1 rounded-full hover:bg-white text-[11px] font-bold text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)] whitespace-nowrap"
                        >
                          Clear Text
                        </button>
                      </div>
                    </div>

                    <textarea
                      value={trendText}
                      onChange={(e) => setTrendText(e.target.value)}
                      rows={4}
                      aria-label="Paste or type CRF percentage trend notes"
                      placeholder={
                        'Add your trend notes or paste a Bitrate Change table:\n12% increase at crf 23 to 22\n\nComparison | Bitrates | Down (%) | Up (%)\nSet 1 ↔ 2 | 807.79 ↔ 704.83 | 12.75 | 14.61'
                      }
                      className="pearl-glass-cell w-full rounded-2xl px-4 py-3 font-mono text-xs sm:text-sm text-[var(--pearl-ink)] placeholder:text-[var(--pearl-muted)]/75 focus:outline-none"
                    />

                    {/* Parsed Exact Rules Breakdown */}
                    <div className="space-y-2">
                      {parsedTrend.rules.length > 0 ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[var(--pearl-ink)]">
                              Parsed Exact Rules ({parsedTrend.rules.length})
                            </span>

                            {parsedTrend.rules.length > 1 && (
                              <div className="flex flex-wrap items-center gap-2">
                                {parsedTrend.rules.some((r) => r.fromCrf === null) && (
                                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--pearl-muted)]">
                                    <span>Set 1 = CRF</span>
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={setStartCrf}
                                      onChange={(e) => setSetStartCrf(e.target.value)}
                                      placeholder="Auto"
                                      className="pearl-glass-cell w-14 px-2 py-1 rounded-lg font-mono text-xs text-[var(--pearl-ink)] tabular-nums focus:outline-none"
                                    />
                                  </label>
                                )}
                                <div
                                  role="group"
                                  aria-label="Step application mode"
                                  className="pearl-glass-cell inline-flex items-center p-0.5 rounded-full"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setApplyMethod('exact')}
                                    className={`px-2.5 py-1 text-[11px] font-bold rounded-full transition-colors whitespace-nowrap ${
                                      applyMethod === 'exact'
                                        ? 'bg-white text-[var(--pearl-ink)] shadow-xs'
                                        : 'text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)]'
                                    }`}
                                  >
                                    Exact Steps
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setApplyMethod('average')}
                                    className={`px-2.5 py-1 text-[11px] font-bold rounded-full transition-colors whitespace-nowrap ${
                                      applyMethod === 'average'
                                        ? 'bg-white text-[var(--pearl-ink)] shadow-xs'
                                        : 'text-[var(--pearl-muted)] hover:text-[var(--pearl-ink)]'
                                    }`}
                                  >
                                    Average %
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <ul className="space-y-1.5">
                            {parsedTrend.rules.map((rule) => (
                              <li
                                key={rule.id}
                                className="pearl-glass-cell flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 px-3 rounded-xl text-[var(--pearl-ink)]"
                              >
                                <span className="font-mono font-semibold">{rule.displayLabel}</span>
                                <span className="font-mono font-bold text-[var(--pearl-accent)] tabular-nums">
                                  {rule.exactBadgeText}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--pearl-muted)]">
                          No percentage trend detected yet. Try pasting{' '}
                          <span className="font-mono font-semibold text-[var(--pearl-ink)]">
                            12% increase at crf 23 to 22
                          </span>{' '}
                          or an Up &amp; Down percentage table.
                        </p>
                      )}

                      {(parsedTrend.detectedAnchors.length > 0 ||
                        parsedTrend.detectedTargetBitrate !== null) && (
                        <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-[var(--pearl-muted)]">Detected in text:</span>
                          {parsedTrend.detectedAnchors.map((a, idx) => (
                            <button
                              key={`${a.crf}-${idx}`}
                              type="button"
                              onClick={() => applyDetectedAnchor(a.crf, a.bitrate)}
                              className="pearl-glass-cell px-2.5 py-1 rounded-full hover:bg-white font-mono font-bold text-[var(--pearl-ink)]"
                            >
                              Apply CRF {a.crf} = {a.bitrate} kbps
                            </button>
                          ))}
                          {parsedTrend.detectedTargetBitrate !== null && (
                            <button
                              type="button"
                              onClick={() =>
                                setTargetBitrate(String(parsedTrend.detectedTargetBitrate))
                              }
                              className="pearl-glass-cell px-2.5 py-1 rounded-full hover:bg-white font-mono font-bold text-[var(--pearl-accent)]"
                            >
                              Set Target {parsedTrend.detectedTargetBitrate} kbps
                            </button>
                          )}
                        </div>
                      )}

                      {parsedTrend.unparsedSegments.length > 0 && (
                        <p className="text-xs text-[#9C5C1E]">
                          Ignored lines without percentages:{' '}
                          {parsedTrend.unparsedSegments.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Frosted Keypad + Bitrate Curve + CRF Ladder Windows */}
            <div className="lg:col-span-5 space-y-6 relative">
              <div className="relative">
                {isStickerPinned('shell') && (
                  <div className="hidden md:block absolute -right-4 -top-5 z-20 pointer-events-none float-sticker-a">
                    <StickerArtwork
                      sticker={getSticker('shell')}
                      sizeClass="w-14 h-14"
                      className="rotate-12"
                    />
                  </div>
                )}
                <CalculatorKeypad
                  activeField={activeFieldDescriptor}
                  onDigit={handleKeypadDigit}
                  onBackspace={handleKeypadBackspace}
                  onClearField={handleKeypadClear}
                  onNudgeTarget={handleNudgeTarget}
                  onCopyRecommended={() => {
                    if (solution.recommendedCrf !== null) {
                      handleCopy(`--crf ${solution.recommendedCrf.toFixed(2)}`);
                    }
                  }}
                  copied={
                    solution.recommendedCrf !== null &&
                    copiedText === `--crf ${solution.recommendedCrf.toFixed(2)}`
                  }
                  canCopy={solution.valid && solution.recommendedCrf !== null}
                />
              </div>

              <div className="relative">
                <div className="hidden md:block absolute -right-5 -bottom-4 z-20 pointer-events-none float-sticker-b">
                  <CoralSeahorseSvg className="w-20 h-24" />
                </div>
                <BitrateCurveChart
                  curvePoints={solution.curvePoints}
                  anchors={parsedValidAnchors}
                  recommendedCrf={solution.recommendedCrf}
                  targetBitrate={numericTargetBitrate}
                  valid={solution.valid}
                />
              </div>

              {/* Frosted CRF Ladder Window */}
              <div id="crf-ladder" className="pearl-window rounded-[28px] overflow-visible relative">
                {isStickerPinned('nautilus') && (
                  <div className="hidden md:block absolute -right-4 -bottom-4 z-20 pointer-events-none float-sticker-a">
                    <StickerArtwork
                      sticker={getSticker('nautilus')}
                      sizeClass="w-14 h-14"
                      className="rotate-6"
                    />
                  </div>
                )}

                <div className="rounded-t-[26px] px-4 py-2.5 bg-gradient-to-r from-[#BEEFF8]/85 via-[#ECFCFF]/85 to-[#C5F1FA]/85 border-b border-white/80 flex items-center justify-between gap-2">
                  <WindowDots />
                  <span className="text-xs font-bold tracking-tight text-[var(--pearl-ink)]">
                    CRF Ladder
                  </span>
                  {solution.valid && solution.nearestIntegerCrf !== null ? (
                    <span className="text-[11px] font-mono font-bold text-[var(--pearl-accent-deep)] tabular-nums">
                      Closest: {solution.nearestIntegerCrf}
                    </span>
                  ) : (
                    <span className="w-10" aria-hidden="true" />
                  )}
                </div>

                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[var(--pearl-muted)] mb-2.5">
                    Click any row to copy its <span className="font-mono font-semibold">--crf</span>{' '}
                    flag.
                  </p>

                  {solution.valid && solution.ladder.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/80 text-[11px] font-bold text-[var(--pearl-muted)]">
                            <th className="py-2 pr-2">CRF</th>
                            <th className="py-2 px-2 text-right">Predicted</th>
                            <th className="py-2 px-2 text-right">Add (-1)</th>
                            <th className="py-2 pl-2 text-right">vs Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/65 font-mono text-xs tabular-nums">
                          {solution.ladder.map((pt) => {
                            const cmd = `--crf ${pt.crf}`;
                            const isCopied = copiedText === cmd;
                            return (
                              <tr
                                key={pt.crf}
                                onClick={() => handleCopy(cmd)}
                                className={`cursor-pointer transition-colors ${
                                  pt.isNearestInteger
                                    ? 'bg-white/85 font-bold text-[var(--pearl-ink)]'
                                    : 'hover:bg-white/60 text-[var(--pearl-ink)]'
                                }`}
                              >
                                <td className="py-2 pr-2 whitespace-nowrap">
                                  <span>CRF {pt.crf}</span>
                                  {pt.isMeasuredAnchor && (
                                    <span className="ml-1.5 text-[10px] font-sans font-bold text-[var(--pearl-accent)]">
                                      · Anchor
                                    </span>
                                  )}
                                  {isCopied && (
                                    <span className="ml-1.5 text-[10px] font-sans font-bold text-[var(--pearl-accent-deep)]">
                                      · Copied
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-2 text-right whitespace-nowrap">
                                  {Math.round(pt.predictedBitrate).toLocaleString()} kbps
                                </td>
                                <td className="py-2 px-2 text-right text-[var(--pearl-muted)] whitespace-nowrap">
                                  {pt.stepPercentFromHigherCrf !== null
                                    ? `+${Number(pt.stepPercentFromHigherCrf.toFixed(2))}%`
                                    : '—'}
                                </td>
                                <td className="py-2 pl-2 text-right text-[var(--pearl-accent-deep)] whitespace-nowrap">
                                  {pt.deltaFromTargetKbps >= 0 ? '+' : ''}
                                  {Math.round(pt.deltaFromTargetKbps)}k (
                                  {pt.deltaFromTargetPercent >= 0 ? '+' : ''}
                                  {pt.deltaFromTargetPercent.toFixed(1)}%)
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-[var(--pearl-muted)]">
                      CRF ladder populates automatically once a valid anchor and trend are present.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Floating Sticker Parade Ribbon */}
          {pinnedStickers.length > 0 && (
            <section
              aria-label="Mermaid sticker collection"
              className="pt-3 pb-2 flex flex-wrap items-center justify-center gap-5"
            >
              {MERMAID_STICKERS.filter((s) => isStickerPinned(s.id)).map((sticker, idx) => (
                <div
                  key={sticker.id}
                  className={idx % 2 === 0 ? 'float-sticker-a' : 'float-sticker-b'}
                >
                  <StickerArtwork
                    sticker={sticker}
                    sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                    className={sticker.rotation}
                  />
                </div>
              ))}
            </section>
          )}
        </main>
      </div>

      <footer className="relative z-20 border-t border-white/75 bg-white/45 backdrop-blur-md mt-4">
        <div className="max-w-[1380px] mx-auto px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--pearl-muted)]">
          <span className="font-semibold text-[var(--pearl-ink)]">
            Pearl CRF · Mermaid Pearl Sticker Calculator
          </span>
          <span className="font-mono tabular-nums">
            Formula: CRF = CRF₀ − ln(Target / Bitrate₀) / ln(StepFactor)
          </span>
        </div>
      </footer>

      <WorkspaceModal
        open={workspaceModalOpen}
        onClose={() => setWorkspaceModalOpen(false)}
        neonConfigured={neonConfigured}
        activeSlug={activeSlug}
        activeName={activeName}
        workspaces={workspaces}
        allowedUrls={allowedUrls}
        customApiBase={customApiBase}
        onChangeCustomApiBase={handleChangeCustomApiBase}
        onSelectWorkspace={handleSelectWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onRenameWorkspace={handleRenameWorkspace}
        onDeleteWorkspace={handleDeleteWorkspace}
        onAddAllowedUrl={handleAddAllowedUrl}
        onRemoveAllowedUrl={handleRemoveAllowedUrl}
      />
    </div>
  );
}
