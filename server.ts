import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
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
} from './src/server/neonStore.ts';
import { sanitizeWorkspaceSlug } from './src/types/workspace.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Multi-workspace URL CORS middleware (validates Origin against allowed origins & DB registry)
app.use('/api', async (req, res, next) => {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;

  try {
    const allowedOrigin = await resolveAllowedCorsOrigin(origin, host);
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
  } catch {
    // Do not block same-origin traffic if origin lookup fails
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

app.get('/api/workspaces', async (_req, res) => {
  if (!isNeonConfigured()) {
    return res.json({
      configured: false,
      workspaces: [],
      allowedUrls: [],
    });
  }
  try {
    const [workspaces, allowedUrls] = await Promise.all([
      listWorkspaces(),
      listAllowedWorkspaceUrls(),
    ]);
    return res.json({
      configured: true,
      workspaces,
      allowedUrls,
    });
  } catch (error) {
    console.error('Failed to list workspaces:', error);
    return res.status(500).json({ error: 'Unable to load workspaces from database.' });
  }
});

app.get('/api/workspaces/:slug', async (req, res) => {
  if (!isNeonConfigured()) {
    return res.status(503).json({
      configured: false,
      error: 'Database is not configured yet.',
    });
  }
  try {
    const slug = sanitizeWorkspaceSlug(req.params.slug || 'default');
    const workspace = await getWorkspace(slug);
    if (!workspace) {
      return res.status(404).json({ configured: true, exists: false, slug });
    }
    return res.json({ configured: true, exists: true, workspace });
  } catch (error) {
    console.error('Failed to fetch workspace:', error);
    return res.status(500).json({ error: 'Unable to load workspace state.' });
  }
});

app.put('/api/workspaces/:slug', async (req, res) => {
  if (!isNeonConfigured()) {
    return res.status(503).json({
      configured: false,
      error: 'Database is not configured yet.',
    });
  }
  try {
    const slug = sanitizeWorkspaceSlug(req.params.slug || 'default');
    const body = (req.body || {}) as Record<string, unknown>;
    const validState = validateWorkspaceState(body.state);
    if (!validState) {
      return res.status(400).json({ error: 'Invalid workspace calculator state payload.' });
    }
    const name = typeof body.name === 'string' ? body.name : undefined;
    const workspace = await upsertWorkspace({ slug, name, state: validState });
    return res.json({ configured: true, workspace });
  } catch (error) {
    console.error('Failed to save workspace:', error);
    return res.status(500).json({ error: 'Unable to save workspace state.' });
  }
});

app.delete('/api/workspaces/:slug', async (req, res) => {
  if (!isNeonConfigured()) {
    return res.status(503).json({
      configured: false,
      error: 'Database is not configured yet.',
    });
  }
  try {
    const slug = sanitizeWorkspaceSlug(req.params.slug || 'default');
    if (slug === 'default') {
      return res.status(400).json({ error: 'The default workspace cannot be deleted.' });
    }
    const deleted = await deleteWorkspace(slug);
    if (!deleted) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }
    return res.json({ deleted: true, slug });
  } catch (error) {
    console.error('Failed to delete workspace:', error);
    return res.status(500).json({ error: 'Unable to delete workspace.' });
  }
});

app.get('/api/workspace-urls', async (_req, res) => {
  if (!isNeonConfigured()) {
    return res.json({ configured: false, allowedUrls: [] });
  }
  try {
    const allowedUrls = await listAllowedWorkspaceUrls();
    return res.json({ configured: true, allowedUrls });
  } catch (error) {
    console.error('Failed to list workspace URLs:', error);
    return res.status(500).json({ error: 'Unable to load workspace URLs.' });
  }
});

app.post('/api/workspace-urls', async (req, res) => {
  if (!isNeonConfigured()) {
    return res.status(503).json({
      configured: false,
      error: 'Database is not configured yet.',
    });
  }
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const originUrl = typeof body.originUrl === 'string' ? body.originUrl : '';
    const label = typeof body.label === 'string' ? body.label : '';
    const saved = await addAllowedWorkspaceUrl({ originUrl, label });
    if (!saved) {
      return res
        .status(400)
        .json({ error: 'Enter a valid http:// or https:// workspace origin URL.' });
    }
    return res.status(201).json({ configured: true, allowedUrl: saved });
  } catch (error) {
    console.error('Failed to register workspace URL:', error);
    return res.status(500).json({ error: 'Unable to save workspace URL.' });
  }
});

app.delete('/api/workspace-urls/:id', async (req, res) => {
  if (!isNeonConfigured()) {
    return res.status(503).json({
      configured: false,
      error: 'Database is not configured yet.',
    });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid workspace URL id.' });
    }
    const deleted = await deleteAllowedWorkspaceUrl(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Workspace URL not found.' });
    }
    return res.json({ deleted: true, id });
  } catch (error) {
    console.error('Failed to delete workspace URL:', error);
    return res.status(500).json({ error: 'Unable to remove workspace URL.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PearlCRF server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
