#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addProject,
  compactProjectStatus,
  getGlobalSummary,
  getTraefikStatus,
  infraUp,
  listCompactProjectStatuses,
  listProjectsWithStatus,
  listRecipes,
  logsProject,
  prepareProject,
  readRegistry,
  restartProject,
  ROOT_DIR,
  scanProject,
  startProject,
  statusProject,
  stopProject,
  switchProject,
  verifyProject,
  verifyUrls,
} from '../_dev/lib/devctl-core.mjs';

const PORT = Number(process.env.PORT ?? 7777);
const HOST = process.env.HOST ?? '127.0.0.1';
const PORTAL_TRAEFIK_URL = process.env.DEV_PORTAL_TRAEFIK_URL ?? 'http://dev-portal.test';
const PUBLIC_FALLBACK_URL = process.env.PUBLIC_FALLBACK_URL
  ?? `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, 'public');
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_EVENTS = 100;
const SERVER_STARTED_AT = new Date();
const locks = new Set();
const events = [];
let nextEventId = 1;

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload, null, 2));
}

function sendText(response, status, text, type = 'text/plain; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
  });
  response.end(text);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    request.on('data', (chunk) => {
      if (settled) {
        return;
      }

      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        const error = new Error('Request body too large');
        error.status = 413;
        reject(error);
        request.destroy();
        return;
      }

      chunks.push(chunk);
    });
    request.on('end', () => {
      if (settled) {
        return;
      }

      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        error.status = 400;
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function recordEvent(type, details = {}) {
  const event = {
    id: nextEventId,
    at: new Date().toISOString(),
    type,
    details: sanitizeEventDetails(details),
  };
  nextEventId += 1;
  events.unshift(event);
  events.splice(MAX_EVENTS);
  return event;
}

function listEvents(limit = 50) {
  const safeLimit = clampInteger(limit, 1, MAX_EVENTS, 50);
  return events.slice(0, safeLimit);
}

function sanitizeEventDetails(value) {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map(sanitizeEventDetails);
  }
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !['password', 'token', 'secret'].some((blocked) => key.toLowerCase().includes(blocked)))
      .slice(0, 30)
      .map(([key, item]) => [key, sanitizeEventDetails(item)]));
  }
  const text = String(value).replace(/\s+/gu, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 237)}...` : text;
}

function portalStatus() {
  return {
    id: 'dev-portal',
    name: 'Dev Portal',
    state: 'running',
    startedAt: SERVER_STARTED_AT.toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    urls: {
      traefik: PORTAL_TRAEFIK_URL,
      fallback: PUBLIC_FALLBACK_URL,
    },
    process: {
      pid: process.pid,
      host: HOST,
      port: PORT,
    },
  };
}

function compactRegistry(registry) {
  return {
    root: registry.root,
    projectCount: registry.projects?.length ?? 0,
    projects: (registry.projects ?? []).map((project) => ({
      id: project.id,
      name: project.name,
      type: project.type,
      recipe: project.recipe,
      path: project.path,
      activeMode: project.activeMode,
      modeStrategy: project.modeStrategy,
      composeFile: project.composeFile,
      urls: project.urls,
      composeProject: project.composeProject,
      appService: project.appService,
    })),
  };
}

function summarizeChecks(checks) {
  return checks.reduce((summary, check) => {
    summary.total += 1;
    if (check.ok) {
      summary.ok += 1;
    }
    if (check.reachable) {
      summary.reachable += 1;
    }
    if (check.skipped) {
      summary.skipped += 1;
    }
    return summary;
  }, { total: 0, ok: 0, reachable: 0, skipped: 0 });
}

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isInteger(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

function assertSafeWriteRequest(request) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method ?? '')) {
    return;
  }

  const origin = request.headers.origin;
  if (!origin) {
    return;
  }

  let hostname;
  try {
    hostname = new URL(origin).hostname.toLowerCase();
  } catch {
    const error = new Error('Invalid Origin header');
    error.status = 403;
    throw error;
  }

  const allowedHosts = new Set([
    new URL(PORTAL_TRAEFIK_URL).hostname.toLowerCase(),
    'localhost',
    '127.0.0.1',
  ]);

  if (!allowedHosts.has(hostname)) {
    const error = new Error(`Origin is not allowed: ${origin}`);
    error.status = 403;
    throw error;
  }
}

async function withProjectLock(projectId, action) {
  if (locks.has(projectId)) {
    const error = new Error(`Project is already busy: ${projectId}`);
    error.status = 409;
    throw error;
  }

  locks.add(projectId);
  try {
    return await action();
  } finally {
    locks.delete(projectId);
  }
}

async function handleApi(request, response, url) {
  assertSafeWriteRequest(request);
  const segments = url.pathname.split('/').filter(Boolean);

  if (request.method === 'GET' && url.pathname === '/api/overview') {
    const projects = listProjectsWithStatus();
    sendJson(response, 200, {
      summary: getGlobalSummary({ projects }),
      projects,
      compactProjects: projects.map(compactProjectStatus),
      system: {
        registry: compactRegistry(readRegistry()),
        traefik: getTraefikStatus(),
        portal: portalStatus(),
        recipes: listRecipes(),
      },
      events: listEvents(12),
    });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/system') {
    const summary = getGlobalSummary();
    sendJson(response, 200, {
      registry: compactRegistry(readRegistry()),
      summary,
      traefik: getTraefikStatus(),
      portal: portalStatus(),
      recipes: listRecipes(),
      events: listEvents(10),
    });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/recipes') {
    sendJson(response, 200, listRecipes());
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/summary') {
    sendJson(response, 200, getGlobalSummary());
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/events') {
    sendJson(response, 200, listEvents(url.searchParams.get('limit') ?? 50));
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/http/verify') {
    const body = await readBody(request);
    const checks = verifyUrls(body.urls ?? body, {
      cwd: ROOT_DIR,
      skipUnexpected: body.skipUnexpected !== false,
    });
    recordEvent('http.verify', summarizeChecks(checks));
    sendJson(response, 200, { checks, summary: summarizeChecks(checks) });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/infra/start') {
    const payload = infraUp();
    recordEvent('infra.start', { status: payload.status });
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects') {
    sendJson(response, 200, url.searchParams.get('compact') === '1'
      ? listCompactProjectStatuses()
      : listProjectsWithStatus());
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects/compact') {
    sendJson(response, 200, listCompactProjectStatuses());
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/projects/scan') {
    const body = await readBody(request);
    const payload = scanProject(body.path);
    recordEvent('project.scan', {
      id: payload.id,
      path: payload.path,
      needsReview: payload.needsReview,
      warningCount: payload.warnings?.length ?? 0,
    });
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/projects') {
    const body = await readBody(request);
    const existing = readRegistry().projects.find((project) => project.id === body.id || project.path === body.path);
    if (existing && !body.forceUpdate) {
      const error = new Error(`Project is already registered: ${existing.id}`);
      error.status = 409;
      throw error;
    }
    const payload = addProject(body.path, body);
    recordEvent('project.add', { id: payload.id, path: payload.path });
    sendJson(response, 201, payload);
    return;
  }

  if (segments[0] === 'api' && segments[1] === 'projects' && segments[2]) {
    const projectId = decodeURIComponent(segments[2]);
    const action = segments[3];

    if (request.method === 'GET' && !action) {
      sendJson(response, 200, statusProject(projectId));
      return;
    }

    if (request.method === 'GET' && action === 'compact') {
      sendJson(response, 200, compactProjectStatus(statusProject(projectId)));
      return;
    }

    if (request.method === 'GET' && action === 'logs') {
      sendJson(response, 200, logsProject(projectId, url.searchParams.get('service'), url.searchParams.get('tail') ?? 200));
      return;
    }

    if (request.method === 'GET' && action === 'verify') {
      const checks = verifyProject(projectId);
      recordEvent('project.verify', { id: projectId, ...summarizeChecks(checks) });
      sendJson(response, 200, checks);
      return;
    }

    if (request.method === 'POST') {
      const body = await readBody(request);
      const payload = await withProjectLock(projectId, async () => {
        if (action === 'prepare') {
          return prepareProject(projectId, body);
        }
        if (action === 'switch') {
          return switchProject(projectId, body.mode, {
            host: body.host,
            start: Boolean(body.start),
            stopFirst: Boolean(body.start || body.stopFirst),
          });
        }
        if (action === 'start') {
          return startProject(projectId);
        }
        if (action === 'stop') {
          return stopProject(projectId);
        }
        if (action === 'restart') {
          return restartProject(projectId);
        }
        throw new Error(`Unknown project action: ${action}`);
      });

      recordEvent(`project.${action}`, {
        id: projectId,
        mode: body.mode,
        start: body.start,
        status: payload.status,
      });
      sendJson(response, 200, payload);
      return;
    }
  }

  sendJson(response, 404, { error: 'Not found' });
}

function serveStatic(response, pathname) {
  const filePath = pathname === '/'
    ? path.join(PUBLIC_DIR, 'index.html')
    : path.join(PUBLIC_DIR, pathname.replace(/^\/+/u, ''));
  const resolved = path.resolve(filePath);
  const relative = path.relative(PUBLIC_DIR, resolved);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    sendText(response, 403, 'Forbidden');
    return;
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    sendText(response, 404, 'Not found');
    return;
  }

  const extension = path.extname(resolved);
  const type = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
  }[extension] ?? 'application/octet-stream';

  sendText(response, 200, fs.readFileSync(resolved), type);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', `http://${request.headers.host ?? `${HOST}:${PORT}`}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(request, response, url);
      return;
    }

    serveStatic(response, decodeURIComponent(url.pathname));
  } catch (error) {
    sendJson(response, error.status ?? 500, {
      error: error.message,
    });
  }
});

server.listen(PORT, HOST, () => {
  process.stdout.write(`Dev portal listening on http://${HOST}:${PORT}\n`);
});
