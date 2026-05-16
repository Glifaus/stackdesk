#!/usr/bin/env node
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  addProject,
  compactProjectStatus,
  doctorWorkspace,
  getGlobalSummary,
  getTraefikStatus,
  infraUp,
  listCompactProjectStatuses,
  listProjectBackups,
  listProjectsWithStatus,
  listRecipes,
  logsProject,
  onboardProject,
  prepareProject,
  previewProjectOnboarding,
  readRegistry,
  restartProject,
  ROOT_DIR,
  scanProject,
  startProject,
  STATE_DIR,
  statusProject,
  stopProject,
  switchProject,
  verifyProject,
  verifyUrls,
} from '../_dev/lib/devctl-core.mjs';

const PORT = Number(process.env.PORT ?? 7777);
const HOST = process.env.HOST ?? '127.0.0.1';
const PORTAL_TRAEFIK_URL = process.env.DEV_PORTAL_TRAEFIK_URL ?? 'http://stackdesk.test';
const PUBLIC_FALLBACK_URL = process.env.PUBLIC_FALLBACK_URL
  ?? `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_INFO = readPortalPackageInfo();
const PUBLIC_DIR = path.join(HERE, 'public');
const WRITE_TOKEN_HEADER = 'x-stackdesk-write-token';
const WRITE_TOKEN_FILE = process.env.DEV_PORTAL_WRITE_TOKEN_FILE
  ? path.resolve(process.env.DEV_PORTAL_WRITE_TOKEN_FILE)
  : path.join(STATE_DIR, 'portal-write-token');
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_EVENTS = 100;
const SERVER_STARTED_AT = new Date();
const locks = new Set();
const events = [];
let nextEventId = 1;
let cachedWriteToken = null;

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

function readPortalPackageInfo() {
  try {
    const packageJson = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'package.json'), 'utf8'));
    return {
      packageName: packageJson.name ?? null,
      version: packageJson.version ?? null,
    };
  } catch {
    return {
      packageName: null,
      version: null,
    };
  }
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

export function sanitizeEventDetails(value) {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map(sanitizeEventDetails);
  }
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !['password', 'token', 'secret', 'authorization'].some((blocked) => key.toLowerCase().includes(blocked)))
      .slice(0, 30)
      .map(([key, item]) => [key, sanitizeEventDetails(item)]));
  }
  const text = String(value).replace(/\s+/gu, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 237)}...` : text;
}

export function ensurePortalWriteToken(options = {}) {
  const envToken = options.envToken ?? process.env.DEV_PORTAL_WRITE_TOKEN;
  if (envToken) {
    return {
      token: String(envToken),
      source: 'env',
      tokenFile: null,
    };
  }

  const tokenFile = path.resolve(options.tokenFile ?? WRITE_TOKEN_FILE);
  fs.mkdirSync(path.dirname(tokenFile), { recursive: true });

  if (fs.existsSync(tokenFile)) {
    const token = fs.readFileSync(tokenFile, 'utf8').trim();
    if (!token) {
      throw new Error(`Portal write token file is empty: ${tokenFile}`);
    }
    if (process.platform !== 'win32') {
      fs.chmodSync(tokenFile, 0o600);
    }
    return {
      token,
      source: 'file',
      tokenFile,
    };
  }

  const token = crypto.randomBytes(32).toString('base64url');
  fs.writeFileSync(tokenFile, `${token}\n`, { mode: 0o600 });
  if (process.platform !== 'win32') {
    fs.chmodSync(tokenFile, 0o600);
  }

  return {
    token,
    source: 'file',
    tokenFile,
  };
}

function portalWriteToken() {
  cachedWriteToken ??= ensurePortalWriteToken();
  return cachedWriteToken;
}

function portalStatus() {
  return {
    id: 'dev-portal',
    name: 'StackDesk',
    packageName: PACKAGE_INFO.packageName,
    version: PACKAGE_INFO.version,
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
    security: {
      writeTokenRequired: true,
      writeTokenSource: portalWriteToken().source,
      writeTokenFile: portalWriteToken().source === 'file' ? portalWriteToken().tokenFile : null,
      writeTokenHeader: 'X-StackDesk-Write-Token',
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

function addProjectOptions(body) {
  return pickOptions(body, [
    'id',
    'name',
    'composeProject',
    'mode',
    'modeStrategy',
    'webPort',
    'appPort',
    'vitePort',
    'force',
    'forceUpdate',
    'replace',
  ]);
}

function switchProjectOptions(body) {
  return {
    ...pickOptions(body, ['host', 'dryRun']),
    start: Boolean(body.start),
    stopFirst: Boolean(body.start || body.stopFirst),
  };
}

function switchPreviewOptions(url) {
  const start = ['1', 'true', 'yes'].includes(String(url.searchParams.get('start') ?? '').toLowerCase());
  return {
    dryRun: true,
    host: url.searchParams.get('host') ?? undefined,
    start,
    stopFirst: start,
  };
}

function switchPreviewPayload(projectId, mode, options) {
  return attachSwitchPreviewDigest(switchProject(projectId, mode, {
    ...options,
    dryRun: true,
  }));
}

function attachSwitchPreviewDigest(plan) {
  return {
    ...plan,
    planDigest: switchPlanDigest(plan),
    previewedAt: new Date().toISOString(),
    requiresPreviewDigest: true,
  };
}

function switchPlanDigest(plan) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(switchPlanFingerprint(plan)))
    .digest('hex');
}

function switchPlanFingerprint(plan) {
  return {
    schemaVersion: plan.schemaVersion,
    command: plan.command,
    risk: plan.risk,
    summary: {
      writeCount: plan.summary?.writeCount,
      commandCount: plan.summary?.commandCount,
      localhostPortConflicts: plan.summary?.localhostPortConflicts ?? 0,
    },
    commands: plan.commands,
    writes: (plan.writes ?? []).map((write) => ({
      action: write.action,
      relativePath: write.relativePath,
      effect: write.effect,
      before: fileFingerprint(write.before),
      after: fileFingerprint(write.after),
      rollback: write.rollback?.strategy,
    })),
    portConflicts: (plan.portConflicts ?? []).map((conflict) => ({
      port: conflict.port,
      role: conflict.role,
      projectId: conflict.projectId,
      conflictingRole: conflict.conflictingRole,
    })),
    suggestedLocalhostPorts: sortedObject(plan.suggestedLocalhostPorts),
  };
}

function fileFingerprint(snapshot) {
  return {
    exists: Boolean(snapshot?.exists),
    bytes: snapshot?.bytes ?? 0,
    sha256: snapshot?.sha256 ?? null,
  };
}

function sortedObject(value = {}) {
  return Object.fromEntries(Object.entries(value ?? {}).sort(([left], [right]) => left.localeCompare(right)));
}

function assertFreshSwitchPreview(projectId, mode, body) {
  const expectedDigest = body.previewDigest ?? body.planDigest;
  if (!expectedDigest) {
    const error = new Error('Switch preview is required before applying a mode change.');
    error.status = 409;
    throw error;
  }

  const currentPlan = switchProject(projectId, mode, {
    ...switchProjectOptions(body),
    dryRun: true,
  });
  const currentDigest = switchPlanDigest(currentPlan);
  if (!safeDigestEqual(expectedDigest, currentDigest)) {
    const error = new Error('Switch preview is stale. Refresh the preview before applying this mode change.');
    error.status = 409;
    throw error;
  }
}

function safeDigestEqual(left, right) {
  const leftBuffer = Buffer.from(String(left), 'utf8');
  const rightBuffer = Buffer.from(String(right), 'utf8');
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function pickOptions(body, allowedKeys) {
  return Object.fromEntries(allowedKeys
    .filter((key) => body[key] !== undefined)
    .map((key) => [key, body[key]]));
}

export function verifyPortalWriteToken(providedToken, expectedToken) {
  if (!providedToken || !expectedToken) {
    return false;
  }

  const providedHash = crypto.createHash('sha256').update(String(providedToken)).digest();
  const expectedHash = crypto.createHash('sha256').update(String(expectedToken)).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function getHeader(headers, name) {
  const lowerName = name.toLowerCase();
  if (typeof headers.get === 'function') {
    return headers.get(name) ?? headers.get(lowerName);
  }
  return headers[name] ?? headers[lowerName];
}

function extractProvidedWriteToken(request) {
  const authorization = getHeader(request.headers, 'authorization');
  if (authorization?.startsWith('Bearer ')) {
    return authorization.slice('Bearer '.length).trim();
  }
  return getHeader(request.headers, WRITE_TOKEN_HEADER);
}

export function assertSafeWriteRequest(request, options = {}) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method ?? '')) {
    return;
  }

  const origin = getHeader(request.headers, 'origin');

  let hostname;
  if (origin) {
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
      const error = new Error('Origin is not allowed');
      error.status = 403;
      throw error;
    }
  }

  const expectedToken = options.tokenDetails?.token ?? portalWriteToken().token;
  const providedToken = extractProvidedWriteToken(request);
  if (!providedToken) {
    const error = new Error('Write token is required');
    error.status = 401;
    throw error;
  }

  if (!verifyPortalWriteToken(providedToken, expectedToken)) {
    const error = new Error('Write token is invalid');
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

  if (request.method === 'GET' && url.pathname === '/api/doctor') {
    const payload = doctorWorkspace({
      hostProbes: false,
      source: 'portal',
    });
    recordEvent('doctor.run', {
      ok: payload.ok,
      failedErrors: payload.summary.failedErrors,
      failedWarnings: payload.summary.failedWarnings,
      hostProbes: payload.environment.diagnostics.hostProbes,
    });
    sendJson(response, 200, payload);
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

  if (request.method === 'GET' && url.pathname === '/api/projects/scan') {
    const payload = scanProject(url.searchParams.get('path'));
    recordEvent('project.scan', {
      id: payload.id,
      path: payload.path,
      needsReview: payload.needsReview,
      warningCount: payload.warnings?.length ?? 0,
    });
    sendJson(response, 200, payload);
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

  if (request.method === 'GET' && url.pathname === '/api/projects/preview') {
    const payload = previewProjectOnboarding(url.searchParams.get('path'), {
      id: url.searchParams.get('id') ?? undefined,
      name: url.searchParams.get('name') ?? undefined,
      mode: url.searchParams.get('mode') ?? 'traefik',
      start: url.searchParams.get('start') !== '0',
    });
    recordEvent('project.preview', {
      id: payload.project?.id ?? payload.scan?.id,
      path: payload.scan?.path,
      ready: payload.ready,
      writeCount: payload.summary?.writeCount,
      commandCount: payload.summary?.commandCount,
    });
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/projects/onboard') {
    const body = await readBody(request);
    const payload = onboardProject(body.path, {
      ...addProjectOptions(body),
      mode: body.mode ?? 'traefik',
      start: body.start !== false,
    });
    recordEvent('project.onboard', {
      id: payload.id,
      path: payload.path,
      mode: payload.activeMode,
      start: body.start !== false,
    });
    sendJson(response, 201, payload);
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
    const payload = addProject(body.path, addProjectOptions(body));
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

    if (request.method === 'GET' && action === 'backups') {
      sendJson(response, 200, listProjectBackups(projectId, {
        limit: url.searchParams.get('limit') ?? undefined,
      }));
      return;
    }

    if (request.method === 'GET' && action === 'switch-preview') {
      const mode = url.searchParams.get('mode');
      const payload = switchPreviewPayload(projectId, mode, switchPreviewOptions(url));
      recordEvent('project.switch-preview', {
        id: projectId,
        mode,
        start: ['1', 'true', 'yes'].includes(String(url.searchParams.get('start') ?? '').toLowerCase()),
        writeCount: payload.summary?.writeCount,
        commandCount: payload.summary?.commandCount,
      });
      sendJson(response, 200, payload);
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
          if (body.dryRun !== true && body.dryRun !== 'true') {
            assertFreshSwitchPreview(projectId, body.mode, body);
          }
          return switchProject(projectId, body.mode, switchProjectOptions(body));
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

export async function handleApiForTests(method, rawPath, headers = {}, body = null) {
  const response = {
    status: null,
    headers: {},
    body: '',
    writeHead(status, nextHeaders) {
      this.status = status;
      this.headers = nextHeaders;
    },
    end(value) {
      this.body = String(value ?? '');
    },
  };
  const request = body === null
    ? { method, headers }
    : Object.assign(Readable.from([Buffer.from(JSON.stringify(body), 'utf8')]), {
        method,
        headers: {
          'content-type': 'application/json',
          ...headers,
        },
      });

  await handleApi(
    request,
    response,
    new URL(rawPath, `http://${HOST}:${PORT}`),
  );

  return {
    status: response.status,
    headers: response.headers,
    body: response.body ? JSON.parse(response.body) : null,
  };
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

export function createStackDeskServer() {
  return http.createServer(async (request, response) => {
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
}

const server = createStackDeskServer();
const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  ensurePortalWriteToken();
  server.listen(PORT, HOST, () => {
    process.stdout.write(`StackDesk listening on http://${HOST}:${PORT}\n`);
  });
}
