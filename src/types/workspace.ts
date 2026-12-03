export type CalculationMode = 'trend' | 'table' | 'blend';
export type TrendApplyMethod = 'exact' | 'average';
export type StickerId = 'tail' | 'shell' | 'nautilus' | 'seahorse' | 'crown' | 'jellyfish';
export type AestheticTheme = 'mermaid';

export interface AnchorRow {
  id: string;
  labelNumber: string;
  crf: string;
  bitrate: string;
}

export interface WorkspaceCalculatorState {
  rows: AnchorRow[];
  trendText: string;
  targetBitrate: string;
  mode: CalculationMode;
  invertStandaloneDecrease: boolean;
  applyMethod: TrendApplyMethod;
  setStartCrf: string;
  pinnedStickers: StickerId[];
  theme?: AestheticTheme;
}

export interface WorkspaceSummary {
  slug: string;
  name: string;
  updatedAt: string;
}

export interface WorkspaceRecord {
  slug: string;
  name: string;
  state: WorkspaceCalculatorState;
  updatedAt: string;
  createdAt: string;
}

export interface AllowedWorkspaceUrl {
  id: number;
  originUrl: string;
  label: string;
  createdAt: string;
}

export function sanitizeWorkspaceSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'default';
}

export function normalizeHttpOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}
