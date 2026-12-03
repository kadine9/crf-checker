import {
  addAllowedWorkspaceUrl,
  deleteAllowedWorkspaceUrl,
  deleteWorkspace,
  getWorkspace,
  isNeonConfigured,
  listAllowedWorkspaceUrls,
  listWorkspaces,
  resolveAllowedCorsOrigin,
  upsertWorkspace,
  validateWorkspaceState,
} from '../../src/server/neonStore.ts';
import { sanitizeWorkspaceSlug } from '../../src/types/workspace.ts';

function buildJsonResponse(
  status: number,
  body: unknown,
  corsOrigin: string | null
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Vary'] = 'Origin';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const requestOrigin = req.headers.get('origin') ?? undefined;
  const requestHost =
    req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;

  let corsOrigin: string | null = null;
  try {
    corsOrigin = await resolveAllowedCorsOrigin(requestOrigin, requestHost);
  } catch {
    corsOrigin = null;
  }

  if (req.method === 'OPTIONS') {
    const headers: Record<string, string> = {};
    if (corsOrigin) {
      headers['Access-Control-Allow-Origin'] = corsOrigin;
      headers['Vary'] = 'Origin';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
    }
    return new Response(null, { status: 204, headers });
  }

  // Normalize path whether invoked via /api/... or /.netlify/functions/api/...
  const normalizedPath = url.pathname
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '');
  const parts = normalizedPath.split('/').filter(Boolean);

  // /api/workspaces
  if (parts.length === 1 && parts[0] === 'workspaces' && req.method === 'GET') {
    if (!isNeonConfigured()) {
      return buildJsonResponse(200, { configured: false, workspaces: [], allowedUrls: [] }, corsOrigin);
    }
    try {
      const [workspaces, allowedUrls] = await Promise.all([
        listWorkspaces(),
        listAllowedWorkspaceUrls(),
      ]);
      return buildJsonResponse(200, { configured: true, workspaces, allowedUrls }, corsOrigin);
    } catch (error) {
      console.error('Netlify listWorkspaces failed:', error);
      return buildJsonResponse(500, { error: 'Unable to load workspaces from database.' }, corsOrigin);
    }
  }

  // /api/workspaces/:slug
  if (parts.length === 2 && parts[0] === 'workspaces') {
    if (!isNeonConfigured()) {
      return buildJsonResponse(
        503,
        { configured: false, error: 'Database is not configured yet.' },
        corsOrigin
      );
    }
    const slug = sanitizeWorkspaceSlug(decodeURIComponent(parts[1]));

    if (req.method === 'GET') {
      try {
        const workspace = await getWorkspace(slug);
        if (!workspace) {
          return buildJsonResponse(404, { configured: true, exists: false, slug }, corsOrigin);
        }
        return buildJsonResponse(200, { configured: true, exists: true, workspace }, corsOrigin);
      } catch (error) {
        console.error('Netlify getWorkspace failed:', error);
        return buildJsonResponse(500, { error: 'Unable to load workspace state.' }, corsOrigin);
      }
    }

    if (req.method === 'PUT') {
      try {
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        const validState = validateWorkspaceState(body.state);
        if (!validState) {
          return buildJsonResponse(
            400,
            { error: 'Invalid workspace calculator state payload.' },
            corsOrigin
          );
        }
        const name = typeof body.name === 'string' ? body.name : undefined;
        const workspace = await upsertWorkspace({ slug, name, state: validState });
        return buildJsonResponse(200, { configured: true, workspace }, corsOrigin);
      } catch (error) {
        console.error('Netlify upsertWorkspace failed:', error);
        return buildJsonResponse(500, { error: 'Unable to save workspace state.' }, corsOrigin);
      }
    }

    if (req.method === 'DELETE') {
      try {
        if (slug === 'default') {
          return buildJsonResponse(
            400,
            { error: 'The default workspace cannot be deleted.' },
            corsOrigin
          );
        }
        const deleted = await deleteWorkspace(slug);
        if (!deleted) {
          return buildJsonResponse(404, { error: 'Workspace not found.' }, corsOrigin);
        }
        return buildJsonResponse(200, { deleted: true, slug }, corsOrigin);
      } catch (error) {
        console.error('Netlify deleteWorkspace failed:', error);
        return buildJsonResponse(500, { error: 'Unable to delete workspace.' }, corsOrigin);
      }
    }
  }

  // /api/workspace-urls
  if (parts.length === 1 && parts[0] === 'workspace-urls') {
    if (req.method === 'GET') {
      if (!isNeonConfigured()) {
        return buildJsonResponse(200, { configured: false, allowedUrls: [] }, corsOrigin);
      }
      try {
        const allowedUrls = await listAllowedWorkspaceUrls();
        return buildJsonResponse(200, { configured: true, allowedUrls }, corsOrigin);
      } catch (error) {
        console.error('Netlify listAllowedWorkspaceUrls failed:', error);
        return buildJsonResponse(500, { error: 'Unable to load workspace URLs.' }, corsOrigin);
      }
    }

    if (req.method === 'POST') {
      if (!isNeonConfigured()) {
        return buildJsonResponse(
          503,
          { configured: false, error: 'Database is not configured yet.' },
          corsOrigin
        );
      }
      try {
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        const originUrl = typeof body.originUrl === 'string' ? body.originUrl : '';
        const label = typeof body.label === 'string' ? body.label : '';
        const saved = await addAllowedWorkspaceUrl({ originUrl, label });
        if (!saved) {
          return buildJsonResponse(
            400,
            { error: 'Enter a valid http:// or https:// workspace origin URL.' },
            corsOrigin
          );
        }
        return buildJsonResponse(201, { configured: true, allowedUrl: saved }, corsOrigin);
      } catch (error) {
        console.error('Netlify addAllowedWorkspaceUrl failed:', error);
        return buildJsonResponse(500, { error: 'Unable to save workspace URL.' }, corsOrigin);
      }
    }
  }

  // /api/workspace-urls/:id
  if (parts.length === 2 && parts[0] === 'workspace-urls' && req.method === 'DELETE') {
    if (!isNeonConfigured()) {
      return buildJsonResponse(
        503,
        { configured: false, error: 'Database is not configured yet.' },
        corsOrigin
      );
    }
    try {
      const id = Number(parts[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return buildJsonResponse(400, { error: 'Invalid workspace URL id.' }, corsOrigin);
      }
      const deleted = await deleteAllowedWorkspaceUrl(id);
      if (!deleted) {
        return buildJsonResponse(404, { error: 'Workspace URL not found.' }, corsOrigin);
      }
      return buildJsonResponse(200, { deleted: true, id }, corsOrigin);
    } catch (error) {
      console.error('Netlify deleteAllowedWorkspaceUrl failed:', error);
      return buildJsonResponse(500, { error: 'Unable to remove workspace URL.' }, corsOrigin);
    }
  }

  return buildJsonResponse(404, { error: 'Route not found.' }, corsOrigin);
}
