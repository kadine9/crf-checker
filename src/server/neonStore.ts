import { neon } from '@neondatabase/serverless';
import type {
  AestheticTheme,
  AllowedWorkspaceUrl,
  AnchorRow,
  CalculationMode,
  StickerId,
  TrendApplyMethod,
  WorkspaceCalculatorState,
  WorkspaceRecord,
  WorkspaceSummary,
} from '../types/workspace.ts';
import { normalizeHttpOrigin, sanitizeWorkspaceSlug } from '../types/workspace.ts';

const VALID_MODES: ReadonlySet<CalculationMode> = new Set(['trend', 'table', 'blend']);
const VALID_APPLY_METHODS: ReadonlySet<TrendApplyMethod> = new Set(['exact', 'average']);
const VALID_THEMES: ReadonlySet<AestheticTheme> = new Set(['mermaid']);
const VALID_STICKERS: ReadonlySet<StickerId> = new Set([
  'tail',
  'shell',
  'nautilus',
  'seahorse',
  'crown',
  'jellyfish',
]);

let schemaPromise: Promise<void> | null = null;
let cachedAllowedOrigins: string[] = [];
let cachedOriginsExpiresAt = 0;

export function isNeonConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function getSql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('DATABASE_URL is not configured');
  }
  return neon(url);
}

async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS pearlcrf_workspaces (
          slug TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          state JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS pearlcrf_workspace_urls (
          id SERIAL PRIMARY KEY,
          origin_url TEXT NOT NULL UNIQUE,
          label TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

export function validateWorkspaceState(input: unknown): WorkspaceCalculatorState | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  if (!Array.isArray(obj.rows) || obj.rows.length === 0 || obj.rows.length > 100) {
    return null;
  }

  const rows: AnchorRow[] = [];
  for (let i = 0; i < obj.rows.length; i++) {
    const rawRow = obj.rows[i];
    if (!rawRow || typeof rawRow !== 'object') return null;
    const r = rawRow as Record<string, unknown>;
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 64) : `r-${i + 1}`;
    const labelNumber =
      typeof r.labelNumber === 'string' ? r.labelNumber.slice(0, 24) : String(i + 1);
    const crf = typeof r.crf === 'string' ? r.crf.slice(0, 16) : '';
    const bitrate = typeof r.bitrate === 'string' ? r.bitrate.slice(0, 24) : '';
    rows.push({ id, labelNumber, crf, bitrate });
  }

  const trendText = typeof obj.trendText === 'string' ? obj.trendText.slice(0, 25000) : '';
  const targetBitrate =
    typeof obj.targetBitrate === 'string' ? obj.targetBitrate.slice(0, 24) : '980';

  const mode: CalculationMode =
    typeof obj.mode === 'string' && VALID_MODES.has(obj.mode as CalculationMode)
      ? (obj.mode as CalculationMode)
      : 'trend';

  const applyMethod: TrendApplyMethod =
    typeof obj.applyMethod === 'string' &&
    VALID_APPLY_METHODS.has(obj.applyMethod as TrendApplyMethod)
      ? (obj.applyMethod as TrendApplyMethod)
      : 'exact';

  const invertStandaloneDecrease = Boolean(obj.invertStandaloneDecrease);
  const setStartCrf = typeof obj.setStartCrf === 'string' ? obj.setStartCrf.slice(0, 16) : '';

  const pinnedStickers: StickerId[] = Array.isArray(obj.pinnedStickers)
    ? Array.from(
        new Set(
          obj.pinnedStickers.filter(
            (s): s is StickerId => typeof s === 'string' && VALID_STICKERS.has(s as StickerId)
          )
        )
      )
    : ['tail', 'shell', 'crown', 'jellyfish', 'nautilus', 'seahorse'];

  const theme: AestheticTheme = VALID_THEMES.has(obj.theme as AestheticTheme)
    ? (obj.theme as AestheticTheme)
    : 'mermaid';

  return {
    rows,
    trendText,
    targetBitrate,
    mode,
    invertStandaloneDecrease,
    applyMethod,
    setStartCrf,
    pinnedStickers,
    theme,
  };
}

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT slug, name, updated_at
    FROM pearlcrf_workspaces
    ORDER BY
      CASE WHEN slug = 'default' THEN 0 ELSE 1 END,
      updated_at DESC
    LIMIT 100
  `;
  return rows.map((row) => ({
    slug: String(row.slug),
    name: String(row.name),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  }));
}

export async function getWorkspace(rawSlug: string): Promise<WorkspaceRecord | null> {
  await ensureSchema();
  const slug = sanitizeWorkspaceSlug(rawSlug);
  const sql = getSql();
  const rows = await sql`
    SELECT slug, name, state, created_at, updated_at
    FROM pearlcrf_workspaces
    WHERE slug = ${slug}
    LIMIT 1
  `;
  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    slug: String(row.slug),
    name: String(row.name),
    state: row.state as WorkspaceCalculatorState,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

export async function upsertWorkspace(params: {
  slug: string;
  name?: string;
  state: WorkspaceCalculatorState;
}): Promise<WorkspaceRecord> {
  await ensureSchema();
  const slug = sanitizeWorkspaceSlug(params.slug);
  const cleanName =
    typeof params.name === 'string' && params.name.trim()
      ? params.name.trim().slice(0, 80)
      : slug === 'default'
        ? 'Main Ocean Workspace'
        : slug;
  const stateJson = JSON.stringify(params.state);

  const sql = getSql();
  const rows = await sql`
    INSERT INTO pearlcrf_workspaces (slug, name, state, created_at, updated_at)
    VALUES (${slug}, ${cleanName}, ${stateJson}::jsonb, NOW(), NOW())
    ON CONFLICT (slug) DO UPDATE
      SET name = EXCLUDED.name,
          state = EXCLUDED.state,
          updated_at = NOW()
    RETURNING slug, name, state, created_at, updated_at
  `;
  const row = rows[0];
  return {
    slug: String(row.slug),
    name: String(row.name),
    state: row.state as WorkspaceCalculatorState,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

export async function deleteWorkspace(rawSlug: string): Promise<boolean> {
  await ensureSchema();
  const slug = sanitizeWorkspaceSlug(rawSlug);
  if (slug === 'default') return false;
  const sql = getSql();
  const rows = await sql`
    DELETE FROM pearlcrf_workspaces
    WHERE slug = ${slug}
    RETURNING slug
  `;
  return rows.length > 0;
}

export async function listAllowedWorkspaceUrls(): Promise<AllowedWorkspaceUrl[]> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, origin_url, label, created_at
    FROM pearlcrf_workspace_urls
    ORDER BY created_at ASC, id ASC
    LIMIT 100
  `;
  const list = rows.map((row) => ({
    id: Number(row.id),
    originUrl: String(row.origin_url),
    label: String(row.label || ''),
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));
  cachedAllowedOrigins = list.map((item) => item.originUrl);
  cachedOriginsExpiresAt = Date.now() + 30_000;
  return list;
}

export async function addAllowedWorkspaceUrl(params: {
  originUrl: string;
  label?: string;
}): Promise<AllowedWorkspaceUrl | null> {
  const normalized = normalizeHttpOrigin(params.originUrl);
  if (!normalized) return null;

  await ensureSchema();
  const cleanLabel = typeof params.label === 'string' ? params.label.trim().slice(0, 80) : '';
  const sql = getSql();
  const rows = await sql`
    INSERT INTO pearlcrf_workspace_urls (origin_url, label, created_at)
    VALUES (${normalized}, ${cleanLabel}, NOW())
    ON CONFLICT (origin_url) DO UPDATE
      SET label = CASE
        WHEN EXCLUDED.label <> '' THEN EXCLUDED.label
        ELSE pearlcrf_workspace_urls.label
      END
    RETURNING id, origin_url, label, created_at
  `;
  cachedOriginsExpiresAt = 0;
  const row = rows[0];
  return {
    id: Number(row.id),
    originUrl: String(row.origin_url),
    label: String(row.label || ''),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function deleteAllowedWorkspaceUrl(id: number): Promise<boolean> {
  if (!Number.isInteger(id) || id <= 0) return false;
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    DELETE FROM pearlcrf_workspace_urls
    WHERE id = ${id}
    RETURNING id
  `;
  cachedOriginsExpiresAt = 0;
  return rows.length > 0;
}

function matchesPattern(origin: string, pattern: string): boolean {
  const trimmed = pattern.trim();
  if (!trimmed) return false;

  if (trimmed.includes('*')) {
    // Support safe wildcard subdomain patterns like https://*.netlify.app
    try {
      const originUrl = new URL(origin);
      const starIdx = trimmed.indexOf('*.');
      const schemePrefix = trimmed.slice(0, starIdx);
      const suffix = trimmed.slice(starIdx + 1); // ".netlify.app"
      const originPrefix = `${originUrl.protocol}//`;
      return (
        schemePrefix === originPrefix &&
        originUrl.hostname.endsWith(suffix) &&
        originUrl.hostname.length > suffix.length
      );
    } catch {
      return false;
    }
  }

  const normalized = normalizeHttpOrigin(trimmed);
  return normalized === origin;
}

export async function resolveAllowedCorsOrigin(
  requestOrigin: string | undefined,
  requestHost: string | undefined
): Promise<string | null> {
  if (!requestOrigin) return null;
  const normalizedOrigin = normalizeHttpOrigin(requestOrigin);
  if (!normalizedOrigin) return null;

  try {
    const parsedOrigin = new URL(normalizedOrigin);
    if (requestHost && parsedOrigin.host === requestHost) {
      return normalizedOrigin;
    }
  } catch {
    return null;
  }

  // Check APP_URL env
  if (process.env.APP_URL) {
    const appOrigin = normalizeHttpOrigin(process.env.APP_URL);
    if (appOrigin && appOrigin === normalizedOrigin) {
      return normalizedOrigin;
    }
  }

  // Check ALLOWED_WORKSPACE_URLS env
  if (process.env.ALLOWED_WORKSPACE_URLS) {
    const patterns = process.env.ALLOWED_WORKSPACE_URLS.split(',');
    if (patterns.some((p) => matchesPattern(normalizedOrigin, p))) {
      return normalizedOrigin;
    }
  }

  // Check database-registered workspace origin URLs
  if (isNeonConfigured()) {
    if (Date.now() > cachedOriginsExpiresAt) {
      try {
        await listAllowedWorkspaceUrls();
      } catch {
        // Ignore transient cache lookup failures during CORS check
      }
    }
    if (cachedAllowedOrigins.includes(normalizedOrigin)) {
      return normalizedOrigin;
    }
  }

  return null;
}
