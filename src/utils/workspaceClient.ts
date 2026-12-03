import type {
  AllowedWorkspaceUrl,
  WorkspaceCalculatorState,
  WorkspaceRecord,
  WorkspaceSummary,
} from '../types/workspace';
import { normalizeHttpOrigin, sanitizeWorkspaceSlug } from '../types/workspace';

export interface WorkspacesListResponse {
  configured: boolean;
  workspaces: WorkspaceSummary[];
  allowedUrls: AllowedWorkspaceUrl[];
}

export interface WorkspaceGetResponse {
  configured: boolean;
  exists: boolean;
  slug?: string;
  workspace?: WorkspaceRecord;
}

function buildApiUrl(path: string, customApiBase?: string): string {
  if (customApiBase) {
    const cleanBase = normalizeHttpOrigin(customApiBase);
    if (cleanBase) {
      return `${cleanBase}${path}`;
    }
  }
  return path;
}

export async function fetchWorkspacesIndex(
  customApiBase?: string
): Promise<WorkspacesListResponse> {
  const res = await fetch(buildApiUrl('/api/workspaces', customApiBase), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Failed to load workspaces');
  }
  return (await res.json()) as WorkspacesListResponse;
}

export async function fetchWorkspaceBySlug(
  slug: string,
  customApiBase?: string
): Promise<WorkspaceGetResponse> {
  const cleanSlug = sanitizeWorkspaceSlug(slug);
  const res = await fetch(
    buildApiUrl(`/api/workspaces/${encodeURIComponent(cleanSlug)}`, customApiBase),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    }
  );
  if (res.status === 404) {
    return { configured: true, exists: false, slug: cleanSlug };
  }
  if (res.status === 503) {
    return { configured: false, exists: false, slug: cleanSlug };
  }
  if (!res.ok) {
    throw new Error('Failed to load workspace');
  }
  return (await res.json()) as WorkspaceGetResponse;
}

export async function saveWorkspaceBySlug(params: {
  slug: string;
  name?: string;
  state: WorkspaceCalculatorState;
  customApiBase?: string;
  keepalive?: boolean;
}): Promise<{ configured: boolean; workspace?: WorkspaceRecord }> {
  const cleanSlug = sanitizeWorkspaceSlug(params.slug);
  const res = await fetch(
    buildApiUrl(`/api/workspaces/${encodeURIComponent(cleanSlug)}`, params.customApiBase),
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      keepalive: Boolean(params.keepalive),
      body: JSON.stringify({
        name: params.name,
        state: params.state,
      }),
    }
  );
  if (res.status === 503) {
    return { configured: false };
  }
  if (!res.ok) {
    throw new Error('Failed to save workspace');
  }
  return (await res.json()) as { configured: boolean; workspace: WorkspaceRecord };
}

export async function removeWorkspaceBySlug(
  slug: string,
  customApiBase?: string
): Promise<void> {
  const cleanSlug = sanitizeWorkspaceSlug(slug);
  const res = await fetch(
    buildApiUrl(`/api/workspaces/${encodeURIComponent(cleanSlug)}`, customApiBase),
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    }
  );
  if (!res.ok) {
    throw new Error('Failed to delete workspace');
  }
}

export async function registerWorkspaceUrl(params: {
  originUrl: string;
  label?: string;
  customApiBase?: string;
}): Promise<AllowedWorkspaceUrl> {
  const res = await fetch(buildApiUrl('/api/workspace-urls', params.customApiBase), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      originUrl: params.originUrl,
      label: params.label,
    }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Failed to add workspace URL');
  }
  const data = (await res.json()) as { allowedUrl: AllowedWorkspaceUrl };
  return data.allowedUrl;
}

export async function removeWorkspaceUrl(
  id: number,
  customApiBase?: string
): Promise<void> {
  const res = await fetch(buildApiUrl(`/api/workspace-urls/${id}`, customApiBase), {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Failed to remove workspace URL');
  }
}
