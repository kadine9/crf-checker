import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Copy,
  Globe,
  Plus,
  RotateCcw,
  Save,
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
const API_BASE_KEY = 'pearlcrf_api_base_url';

type FocusTarget =
  | { kind: 'target' }
  | { kind: 'row'; rowId: string; field: 'labelNumber' | 'crf' | 'bitrate' };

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
};

function getInitialWorkspaceSlug(): string {
  if (typeof window === 'undefined') return 'default';
  const params = new URLSearchParams(window.location.search);
  const ws = params.get('workspace');
  return ws ? sanitizeWorkspaceSlug(ws) : 'default';
}

function getInitialApiBase(): string {
  try {
    const saved = localStorage.getItem(API_BASE_KEY) || '';
    return normalizeHttpOrigin(saved) || '';
  } catch {
    return '';
  }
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
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export default function App() {
  const initialSlug = useMemo(() => getInitialWorkspaceSlug(), []);
  const initial = useMemo(() => loadCachedState(initialSlug), [initialSlug]);

  const [activeSlug, setActiveSlug] = useState<string>(initialSlug);
  const [activeName, setActiveName] = useState<string>(
    initialSlug === 'default' ? 'Main Ocean Workspace' : initialSlug
  );
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([
    {
      slug: initialSlug,
      name: initialSlug === 'default' ? 'Main Ocean Workspace' : initialSlug,
      updatedAt: new Date().toISOString(),
    },
  ]);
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

  const [focusTarget, setFocusTarget] = useState<FocusTarget>({ kind: 'target' });
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const skipNextRemoteSaveRef = useRef<boolean>(true);
  const hydratedSlugRef = useRef<string>(initialSlug);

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

  const applyStateObject = useCallback((next: SavedState) => {
    skipNextRemoteSaveRef.current = true;
    setRows(next.rows);
    setTrendText(next.trendText);
    setTargetBitrate(next.targetBitrate);
    setMode(next.mode);
    setInvertStandaloneDecrease(next.invertStandaloneDecrease);
    setApplyMethod(next.applyMethod);
    setSetStartCrf(next.setStartCrf);
    setPinnedStickers(next.pinnedStickers);
  }, []);

  // Sync ?workspace= query parameter cleanly in browser URL
  useEffect(() => {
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
            setActiveName(wsRes.workspace.name);
            applyStateObject(wsRes.workspace.state);
          } else {
            // Seed this workspace in NeonDB using current/cached state
            const cached = loadCachedState(activeSlug);
            const fallbackName =
              activeSlug === 'default' ? 'Main Ocean Workspace' : activeSlug;
            setActiveName(fallbackName);
            applyStateObject(cached);
            await saveWorkspaceBySlug({
              slug: activeSlug,
              name: fallbackName,
              state: cached,
              customApiBase: customApiBase || undefined,
            });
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

  // Always cache locally, and debounce-save to NeonDB when configured
  useEffect(() => {
    try {
      localStorage.setItem(
        `${CACHE_PREFIX}${activeSlug}`,
        JSON.stringify(currentCalculatorState)
      );
    } catch {
      // Ignore storage errors
    }

    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false;
      return;
    }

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
        window.setTimeout(() => setSaveFeedback('idle'), 1500);
      } catch {
        setSaveFeedback('idle');
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [activeSlug, activeName, currentCalculatorState, neonConfigured, customApiBase]);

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
    setActiveSlug(clean);
    setActiveName(matched?.name || (clean === 'default' ? 'Main Ocean Workspace' : clean));
    applyStateObject(cached);
  };

  const handleManualSave = async () => {
    if (!neonConfigured) {
      setWorkspaceModalOpen(true);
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
      setSaveFeedback('saved');
      window.setTimeout(() => setSaveFeedback('idle'), 1500);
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

  const isStickerPinned = (id: MermaidSticker['id']) => pinnedStickers.includes(id);
  const getSticker = (id: MermaidSticker['id']) => MERMAID_STICKERS.find((s) => s.id === id)!;

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-[#C6E3E9] bg-white/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1260px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#173B50] whitespace-nowrap shrink-0"
          >
            PearlCRF
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#315A70]">
            <a
              href="#calculator"
              className="hover:text-[#0B91AA] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Calculator
            </a>
            <a
              href="#trend-parser"
              className="hover:text-[#0B91AA] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Trend Parser
            </a>
            <a
              href="#crf-ladder"
              className="hover:text-[#0B91AA] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              CRF Ladder
            </a>
            <a
              href="#presets"
              className="hover:text-[#0B91AA] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Presets
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[#C6E3E9] bg-white hover:bg-[#EFF9FB] text-[#173B50] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#0B91AA]" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1260px] w-full mx-auto px-6 py-8 space-y-6 relative">
        {/* Extra Ambient Floating Margin Stickers on Wide Screens */}
        {isStickerPinned('crown') && (
          <div className="hidden 2xl:block fixed left-5 top-28 z-10 pointer-events-none float-sticker-a">
            <StickerArtwork sticker={getSticker('crown')} sizeClass="w-20 h-20" className="-rotate-12" />
          </div>
        )}
        {isStickerPinned('jellyfish') && (
          <div className="hidden 2xl:block fixed right-6 top-36 z-10 pointer-events-none float-sticker-b">
            <StickerArtwork sticker={getSticker('jellyfish')} sizeClass="w-20 h-20" className="rotate-12" />
          </div>
        )}
        {isStickerPinned('seahorse') && (
          <div className="hidden 2xl:block fixed left-6 bottom-20 z-10 pointer-events-none float-sticker-b">
            <StickerArtwork sticker={getSticker('seahorse')} sizeClass="w-18 h-18" className="rotate-6" />
          </div>
        )}
        {isStickerPinned('nautilus') && (
          <div className="hidden 2xl:block fixed right-6 bottom-20 z-10 pointer-events-none float-sticker-a">
            <StickerArtwork sticker={getSticker('nautilus')} sizeClass="w-18 h-18" className="-rotate-6" />
          </div>
        )}

        {/* Intro & Mermaid Sticker Dock */}
        <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl relative">
            <h1 className="font-display text-[clamp(1.75rem,3vw,2.45rem)] font-bold tracking-tight text-[#173B50] leading-tight [text-wrap:balance]">
              Pearl CRF
            </h1>
            <p className="mt-2 text-[15px] text-[#496779] leading-relaxed">
              Your little sea-glass workspace for CRF and bitrate predictions. Enter measured values in kbps, paste percentage trends like{' '}
              <span className="font-mono text-[#173B50]">12% increase at crf 23 to 22</span> or full
              Up &amp; Down comparison tables, and find the exact CRF for your target bitrate.
            </p>
          </div>

          {/* Interactive Sticker Tray (All 6 Stickers) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            <span className="text-xs font-medium text-[#557184] whitespace-nowrap">
              Floating Stickers
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {MERMAID_STICKERS.map((sticker) => {
                const pinned = isStickerPinned(sticker.id);
                return (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => togglePinnedSticker(sticker.id)}
                    title={`${pinned ? 'Hide' : 'Float'} ${sticker.name} sticker`}
                    className={`p-1 rounded-[20px] transition-transform focus-visible:outline-2 focus-visible:outline-[#0B91AA] ${
                      pinned
                        ? 'ring-2 ring-[#0B91AA] bg-white -translate-y-0.5'
                        : 'opacity-55 hover:opacity-100 hover:-translate-y-0.5'
                    }`}
                  >
                    <StickerArtwork sticker={sticker} sizeClass="w-11 h-11" />
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Workspace & Multi-URL Bar */}
        <section
          aria-label="Workspace switcher and URLs"
          className="rounded-2xl bg-white/90 border border-[#C9E5EB] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#315A70]">
              <span className="whitespace-nowrap">Workspace</span>
              <select
                value={activeSlug}
                onChange={(e) => handleSelectWorkspace(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#C9E5EB] bg-[#F4FBFC] font-semibold text-xs text-[#173B50] focus:outline-none focus:border-[#0B91AA]"
              >
                {workspaces.map((ws) => (
                  <option key={ws.slug} value={ws.slug}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-xs font-mono text-[#557184] truncate max-w-[260px]">
              {activeSlug === 'default' ? 'Default URL' : `?workspace=${activeSlug}`}
              {allowedUrls.length > 0 ? ` · ${allowedUrls.length} URLs` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy(shareableCurrentWorkspaceUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C9E5EB] bg-white hover:bg-[#F2FAFC] text-xs font-semibold text-[#173B50] whitespace-nowrap"
            >
              {copiedText === shareableCurrentWorkspaceUrl ? (
                <Check className="w-3.5 h-3.5 text-[#0E9DB2]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#557184]" />
              )}
              <span>
                {copiedText === shareableCurrentWorkspaceUrl ? 'Copied URL' : 'Copy Workspace URL'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleManualSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C9E5EB] bg-white hover:bg-[#E6F7F8] text-xs font-semibold text-[#173B50] whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-[#0E9DB2]" />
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EAF8FA] border border-[#B9E1E9] hover:bg-[#DDF3F7] text-xs font-semibold text-[#0E6478] whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Workspaces &amp; URLs</span>
            </button>
          </div>
        </section>

        {/* Preset Sticker Strip */}
        <section
          id="presets"
          aria-label="Quick presets"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
        >
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleLoadPreset(preset)}
              className="text-left px-4 py-3.5 rounded-2xl bg-white/95 border border-[#C9E5EB] hover:border-[#0B91AA] hover:bg-[#F2FAFC] transition-colors focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
            >
              <span className="block text-sm font-semibold text-[#173B50] truncate">
                {preset.title}
              </span>
              <span className="block text-xs text-[#557184] mt-0.5 truncate">
                {preset.subtitle}
              </span>
            </button>
          ))}
        </section>

        {/* Main Calculator Deck + Curve / Ladder Workspace */}
        <section
          id="calculator"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start relative pt-2"
        >
          {/* Left Column: Calculator Deck */}
          <div className="lg:col-span-7 relative">
            {/* Floating Corner Stickers on Calculator Deck */}
            {isStickerPinned('tail') && (
              <div className="hidden md:block absolute -left-6 -top-6 z-20 pointer-events-none float-sticker-a">
                <StickerArtwork sticker={getSticker('tail')} sizeClass="w-16 h-16" className="-rotate-12" />
              </div>
            )}
            {isStickerPinned('crown') && (
              <div className="hidden md:block absolute right-6 -top-7 z-20 pointer-events-none float-sticker-b">
                <StickerArtwork sticker={getSticker('crown')} sizeClass="w-14 h-14" className="rotate-6" />
              </div>
            )}
            {isStickerPinned('jellyfish') && (
              <div className="hidden md:block absolute -left-6 -bottom-6 z-20 pointer-events-none float-sticker-b">
                <StickerArtwork sticker={getSticker('jellyfish')} sizeClass="w-16 h-16" className="rotate-6" />
              </div>
            )}

            <div className="rounded-[28px] bg-white/95 border border-[#C9E5EB] shadow-[0_12px_34px_rgba(139,77,128,0.08)] divide-y divide-[#E1EEF1]">
              {/* Section 1: Sea-Glass Result Readout + Target Bitrate */}
              <div className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="target-bitrate-input"
                      className="block text-xs font-semibold text-[#315A70] mb-1.5"
                    >
                      Target Bitrate (kbps)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="target-bitrate-input"
                        type="text"
                        inputMode="decimal"
                        value={targetBitrate}
                        onFocus={() => setFocusTarget({ kind: 'target' })}
                        onChange={(e) => setTargetBitrate(e.target.value)}
                        placeholder="980"
                        className={`w-full sm:max-w-[220px] px-4 py-2.5 rounded-xl border font-mono text-2xl font-semibold text-[#173B50] tabular-nums bg-[#F4FBFC] focus:outline-none focus:ring-2 focus:ring-[#0B91AA]/25 focus:border-[#0B91AA] ${
                          focusTarget.kind === 'target' ? 'border-[#0B91AA]' : 'border-[#C9E5EB]'
                        }`}
                      />
                      <span className="text-sm font-mono font-medium text-[#557184]">kbps</span>
                    </div>
                  </div>

                  {/* Mode Segmented Control */}
                  <div className="flex flex-col sm:items-end gap-1.5">
                    <span className="text-xs font-medium text-[#557184]">Calculation Mode</span>
                    <div
                      role="group"
                      aria-label="Calculation mode"
                      className="inline-flex items-center p-1 rounded-xl bg-[#EAF5F8] border border-[#C9E5EB]"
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
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0B91AA] ${
                            mode === tab.id
                              ? 'bg-white text-[#173B50] shadow-xs'
                              : 'text-[#557184] hover:text-[#173B50]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pearlescent Mermaid LCD Readout */}
                <div className="rounded-2xl bg-gradient-to-br from-[#E6F7F8] via-[#F0F8FA] to-[#EAF8FA] p-5">
                  {solution.valid && solution.recommendedCrf !== null ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-medium text-[#315A70]">
                            Recommended Exact CRF
                          </div>
                          <div className="flex items-baseline gap-3 mt-1">
                            <span className="font-display text-4xl sm:text-5xl font-bold text-[#173B50] font-mono tabular-nums">
                              {solution.recommendedCrf.toFixed(2)}
                            </span>
                            <span className="text-sm font-mono text-[#0B91AA] font-semibold tabular-nums">
                              for {Math.round(numericTargetBitrate).toLocaleString()} kbps
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(`--crf ${solution.recommendedCrf!.toFixed(2)}`)
                          }
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E9DB2] hover:bg-[#087F93] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#173B50]"
                        >
                          {copiedText === `--crf ${solution.recommendedCrf.toFixed(2)}` ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span>
                            {copiedText === `--crf ${solution.recommendedCrf.toFixed(2)}`
                              ? 'Copied --crf'
                              : `Copy --crf ${solution.recommendedCrf.toFixed(2)}`}
                          </span>
                        </button>
                      </div>

                      <div className="pt-3 border-t border-[#E6D7E8] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                        <div>
                          <span className="block text-[#557184]">Nearest Integer CRF</span>
                          <span className="mt-0.5 block font-mono font-semibold text-sm text-[#173B50] tabular-nums">
                            CRF {solution.nearestIntegerCrf} ·{' '}
                            {Math.round(solution.nearestIntegerBitrate ?? 0).toLocaleString()} kbps
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#557184]">Nearest 0.5 Step</span>
                          <span className="mt-0.5 block font-mono font-semibold text-sm text-[#173B50] tabular-nums">
                            CRF {solution.nearestHalfCrf?.toFixed(1)} ·{' '}
                            {Math.round(solution.nearestHalfBitrate ?? 0).toLocaleString()} kbps
                          </span>
                        </div>
                        <div>
                          <span className="block text-[#557184]">Exact Step Amounts</span>
                          <span className="mt-0.5 block font-mono font-semibold text-sm text-[#0E9DB2] tabular-nums">
                            {solution.stepRangeSummary ??
                              `+${(solution.effectivePercentPerMinusOneCrf ?? 0).toFixed(2)}%`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-2">
                      <p className="text-sm font-semibold text-[#173B50]">
                        Ready to solve target CRF
                      </p>
                      <p className="text-xs text-[#557184] mt-1">{solution.errorReason}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Measured CRF, Bitrate & Number Table */}
              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#173B50]">
                      01. Measured CRF &amp; Bitrate Entries
                    </h2>
                    <p className="text-xs text-[#557184] mt-0.5">
                      Type each test encode&apos;s entry number, CRF value, and bitrate in kbps.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSortRows}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C9E5EB] bg-white hover:bg-[#F2FAFC] text-xs font-semibold text-[#173B50] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#0B91AA]" />
                      <span>Sort CRF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF8FA] border border-[#B9E1E9] hover:bg-[#DDF3F7] text-xs font-semibold text-[#0E6478] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Row</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#DDEEF2] text-[11px] font-semibold text-[#557184]">
                        <th className="py-2 pr-2 w-20">Number</th>
                        <th className="py-2 px-2 w-28">CRF</th>
                        <th className="py-2 px-2 w-36">Bitrate (kbps)</th>
                        <th className="py-2 px-2 text-right">Measured Slope</th>
                        <th className="py-2 pl-2 w-10 text-right">
                          <span className="sr-only">Remove</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5F1F4]">
                      {rows.map((row) => {
                        const isAnchorSelected =
                          solution.primaryAnchor && solution.primaryAnchor.id === row.id;
                        const slopeLabel = rowStepPercents.get(row.id) ?? '—';
                        return (
                          <tr key={row.id} className="group hover:bg-[#F4FBFC]">
                            <td className="py-2 pr-2">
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
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#C9E5EB] bg-white font-mono text-xs text-[#173B50] tabular-nums focus:outline-none focus:border-[#0B91AA]"
                                placeholder="#"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`CRF value for entry ${row.labelNumber}`}
                                value={row.crf}
                                onFocus={() =>
                                  setFocusTarget({ kind: 'row', rowId: row.id, field: 'crf' })
                                }
                                onChange={(e) => handleUpdateRow(row.id, 'crf', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#C9E5EB] bg-white font-mono text-sm font-semibold text-[#173B50] tabular-nums focus:outline-none focus:border-[#0B91AA]"
                                placeholder="23"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`Bitrate kbps for entry ${row.labelNumber}`}
                                value={row.bitrate}
                                onFocus={() =>
                                  setFocusTarget({ kind: 'row', rowId: row.id, field: 'bitrate' })
                                }
                                onChange={(e) => handleUpdateRow(row.id, 'bitrate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#C9E5EB] bg-white font-mono text-sm font-semibold text-[#173B50] tabular-nums focus:outline-none focus:border-[#0B91AA]"
                                placeholder="860"
                              />
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-xs tabular-nums text-[#315A70] whitespace-nowrap">
                              {slopeLabel}
                              {isAnchorSelected && rows.length > 1 ? ' · Primary' : ''}
                            </td>
                            <td className="py-2 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(row.id)}
                                aria-label={`Delete row ${row.labelNumber}`}
                                className="p-1.5 rounded-lg text-[#557184] hover:text-[#087F93] hover:bg-[#EAF8FA] transition-colors focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 3: Trend Text Parser (Type / Paste) */}
              <div id="trend-parser" className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#173B50]">
                      02. Bitrate Percentage Trend Notes
                    </h2>
                    <p className="text-xs text-[#557184] mt-0.5">
                      Lowering CRF adds bitrate (e.g. CRF 23 → 22 adds +12%). Paste notes or Up &amp;
                      Down tables (bitrates column is ignored).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInvertStandaloneDecrease((v) => !v)}
                      className="px-3 py-1.5 rounded-xl border border-[#C9E5EB] bg-white hover:bg-[#F2FAFC] text-xs font-semibold text-[#173B50] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
                      title="Flip how standalone percentage decreases without a CRF range are interpreted"
                    >
                      Flip +/- Slope
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrendText('')}
                      className="px-3 py-1.5 rounded-xl border border-[#C9E5EB] bg-white hover:bg-[#EAF8FA] text-xs font-semibold text-[#557184] hover:text-[#087F93] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0B91AA]"
                    >
                      Clear Text
                    </button>
                  </div>
                </div>

                <textarea
                  value={trendText}
                  onChange={(e) => setTrendText(e.target.value)}
                  rows={5}
                  aria-label="Paste or type CRF percentage trend notes"
                  placeholder={
                    'Paste text or comparison tables:\n12% increase at crf 23 to 22\n\nOr paste a table:\nComparison | Bitrates | Down (%) | Up (%)\nSet 1 ↔ 2 | 807.79 ↔ 704.83 | 12.75 | 14.61'
                  }
                  className="w-full rounded-xl border border-[#C9E5EB] bg-[#FEFCFF] px-4 py-3 font-mono text-xs sm:text-sm text-[#173B50] placeholder:text-[#7895A3] focus:outline-none focus:ring-2 focus:ring-[#0B91AA]/20 focus:border-[#0B91AA]"
                />

                {/* Live Parsed Trend Breakdown */}
                <div className="space-y-2.5">
                  {parsedTrend.rules.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#315A70]">
                          Parsed Exact Rules ({parsedTrend.rules.length})
                        </span>

                        {parsedTrend.rules.length > 1 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {parsedTrend.rules.some((r) => r.fromCrf === null) && (
                              <label className="inline-flex items-center gap-1.5 text-xs text-[#557184]">
                                <span>Set 1 = CRF</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={setStartCrf}
                                  onChange={(e) => setSetStartCrf(e.target.value)}
                                  placeholder="Auto"
                                  className="w-14 px-2 py-1 rounded-lg border border-[#C9E5EB] bg-white font-mono text-xs text-[#173B50] tabular-nums focus:outline-none focus:border-[#0B91AA]"
                                />
                              </label>
                            )}
                            <div
                              role="group"
                              aria-label="Step application mode"
                              className="inline-flex items-center p-0.5 rounded-lg bg-[#EAF5F8] border border-[#C9E5EB]"
                            >
                              <button
                                type="button"
                                onClick={() => setApplyMethod('exact')}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                                  applyMethod === 'exact'
                                    ? 'bg-white text-[#173B50] shadow-xs'
                                    : 'text-[#557184] hover:text-[#173B50]'
                                }`}
                              >
                                Exact Steps
                              </button>
                              <button
                                type="button"
                                onClick={() => setApplyMethod('average')}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                                  applyMethod === 'average'
                                    ? 'bg-white text-[#173B50] shadow-xs'
                                    : 'text-[#557184] hover:text-[#173B50]'
                                }`}
                              >
                                Average %
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <ul className="space-y-1">
                        {parsedTrend.rules.map((rule) => (
                          <li
                            key={rule.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 px-3 rounded-lg bg-[#F0F8FA] text-[#173B50]"
                          >
                            <span className="font-mono font-medium">{rule.displayLabel}</span>
                            <span className="font-mono text-[#0E9DB2] font-semibold tabular-nums">
                              {rule.exactBadgeText}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-xs text-[#557184]">
                      No percentage trend detected yet. Try pasting{' '}
                      <span className="font-mono text-[#173B50]">
                        12% increase at crf 23 to 22
                      </span>{' '}
                      or an Up &amp; Down percentage table.
                    </p>
                  )}

                  {(parsedTrend.detectedAnchors.length > 0 ||
                    parsedTrend.detectedTargetBitrate !== null) && (
                    <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[#557184]">Detected in pasted text:</span>
                      {parsedTrend.detectedAnchors.map((a, idx) => (
                        <button
                          key={`${a.crf}-${idx}`}
                          type="button"
                          onClick={() => applyDetectedAnchor(a.crf, a.bitrate)}
                          className="px-2.5 py-1 rounded-lg bg-[#E6F7F8] border border-[#A9DCE4] hover:bg-[#D9F2F5] font-mono font-semibold text-[#0B6677]"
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
                          className="px-2.5 py-1 rounded-lg bg-[#EAF8FA] border border-[#B9E1E9] hover:bg-[#DDF3F7] font-mono font-semibold text-[#087F93]"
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

          {/* Right Column: Tactile Keypad + Curve + CRF Ladder */}
          <div className="lg:col-span-5 space-y-7 relative">
            {isStickerPinned('shell') && (
              <div className="hidden md:block absolute -right-5 -top-6 z-20 pointer-events-none float-sticker-a">
                <StickerArtwork sticker={getSticker('shell')} sizeClass="w-16 h-16" className="rotate-12" />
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

            <div className="relative">
              {isStickerPinned('nautilus') && (
                <div className="hidden md:block absolute -right-4 -top-5 z-20 pointer-events-none float-sticker-b">
                  <StickerArtwork
                    sticker={getSticker('nautilus')}
                    sizeClass="w-14 h-14"
                    className="-rotate-6"
                  />
                </div>
              )}
              <BitrateCurveChart
                curvePoints={solution.curvePoints}
                anchors={parsedValidAnchors}
                recommendedCrf={solution.recommendedCrf}
                targetBitrate={numericTargetBitrate}
                valid={solution.valid}
              />
            </div>

            {/* CRF Ladder Table */}
            <div
              id="crf-ladder"
              className="relative rounded-[26px] bg-white/95 border border-[#C9E5EB] p-5 shadow-[0_10px_28px_rgba(139,77,128,0.07)]"
            >
              {isStickerPinned('seahorse') && (
                <div className="hidden md:block absolute -right-5 -bottom-5 z-20 pointer-events-none float-sticker-a">
                  <StickerArtwork
                    sticker={getSticker('seahorse')}
                    sizeClass="w-16 h-16"
                    className="rotate-6"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-bold text-[#173B50]">CRF Ladder</h2>
                  <p className="text-xs text-[#557184]">
                    Click any row to copy its <span className="font-mono">--crf</span> flag.
                  </p>
                </div>
                {solution.valid && solution.nearestIntegerCrf !== null && (
                  <span className="text-xs font-mono text-[#0B91AA] font-semibold tabular-nums">
                    Closest: CRF {solution.nearestIntegerCrf}
                  </span>
                )}
              </div>

              {solution.valid && solution.ladder.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#DDEEF2] text-[11px] font-semibold text-[#557184]">
                        <th className="py-2 pr-2">CRF</th>
                        <th className="py-2 px-2 text-right">Predicted</th>
                        <th className="py-2 px-2 text-right">Add (-1 CRF)</th>
                        <th className="py-2 pl-2 text-right">vs Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5F1F4] font-mono text-xs tabular-nums">
                      {solution.ladder.map((pt) => {
                        const cmd = `--crf ${pt.crf}`;
                        const isCopied = copiedText === cmd;
                        return (
                          <tr
                            key={pt.crf}
                            onClick={() => handleCopy(cmd)}
                            className={`cursor-pointer transition-colors ${
                              pt.isNearestInteger
                                ? 'bg-[#EAF8FA] font-semibold text-[#173B50]'
                                : 'hover:bg-[#F4FBFC] text-[#173B50]'
                            }`}
                          >
                            <td className="py-2 pr-2 whitespace-nowrap">
                              <span>CRF {pt.crf}</span>
                              {pt.isMeasuredAnchor && (
                                <span className="ml-1.5 text-[10px] font-sans font-medium text-[#0E9DB2]">
                                  · Anchor
                                </span>
                              )}
                              {isCopied && (
                                <span className="ml-1.5 text-[10px] font-sans font-semibold text-[#0B91AA]">
                                  · Copied
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-right whitespace-nowrap">
                              {Math.round(pt.predictedBitrate).toLocaleString()} kbps
                            </td>
                            <td className="py-2 px-2 text-right text-[#557184] whitespace-nowrap">
                              {pt.stepPercentFromHigherCrf !== null
                                ? `+${Number(pt.stepPercentFromHigherCrf.toFixed(2))}%`
                                : '—'}
                            </td>
                            <td
                              className={`py-2 pl-2 text-right whitespace-nowrap ${
                                pt.deltaFromTargetKbps >= 0 ? 'text-[#0E9DB2]' : 'text-[#087F93]'
                              }`}
                            >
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
                <div className="py-8 text-center text-xs text-[#557184]">
                  CRF ladder populates automatically once a valid anchor and trend are present.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Bottom Sticker Parade Ribbon (visible on all screen sizes!) */}
        {pinnedStickers.length > 0 && (
          <section
            aria-label="Mermaid sticker collection"
            className="pt-2 flex flex-wrap items-center justify-center gap-5"
          >
            {MERMAID_STICKERS.filter((s) => isStickerPinned(s.id)).map((sticker, idx) => (
              <div
                key={sticker.id}
                className={idx % 2 === 0 ? 'float-sticker-a' : 'float-sticker-b'}
              >
                <StickerArtwork
                  sticker={sticker}
                  sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                  className={sticker.rotation}
                />
              </div>
            ))}
          </section>
        )}
      </main>

      <footer className="border-t border-[#C6E3E9] bg-white/75 mt-8">
        <div className="max-w-[1260px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#557184]">
          <span>PearlCRF · Mermaid Ocean Sticker Calculator</span>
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
