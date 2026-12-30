#!/usr/bin/env node
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  addProject,
  analyzeProjectWithAi,
  compactProjectStatus,
  createProjectBackup,
  discoverProjects,
  doctorWorkspace,
  getGlobalSummary,
  getRecoveryPlan,
  getTraefikStatus,
  infraUp,
  listCompactProjectStatuses,
  listExternalDockerPublishedPorts,
  listProjectBackups,
  listProjectVerificationHistory,
  listProjectsWithStatus,
  listRecipes,
  loadProject,
  logsProject,
  onboardProject,
  prepareProject,
  previewProjectOnboarding,
  readRegistry,
  recoverProject,
  recoverWorkspace,
  removeProject,
  restartProject,
  restoreProjectBackup,
  ROOT_DIR,
  scanProject,
  sanitizeProjectOutput,
  startProject,
  STATE_DIR,
  statusProject,
  stopProject,
  switchProject,
  previewProjectMetadataUpdate,
  updateProjectMetadata,
  verifyProject,
  verifyUrls,
} from '../_dev/lib/devctl-core.mjs';
import { localHost, localHostVariants } from '../_dev/lib/local-domain.mjs';

const PORT = Number(process.env.PORT ?? 7777);
const HOST = process.env.HOST ?? '127.0.0.1';
const PORTAL_TRAEFIK_URL = process.env.DEV_PORTAL_TRAEFIK_URL ?? `http://${localHost('stackdesk')}`;
const PUBLIC_FALLBACK_URL = process.env.PUBLIC_FALLBACK_URL
  ?? `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_INFO = readPortalPackageInfo();
const PUBLIC_DIR = path.join(HERE, 'public');
const WRITE_TOKEN_HEADER = 'x-stackdesk-write-token';
const WRITE_TOKEN_FILE = process.env.DEV_PORTAL_WRITE_TOKEN_FILE
  ? path.resolve(process.env.DEV_PORTAL_WRITE_TOKEN_FILE)
  : path.join(STATE_DIR, 'portal-write-token');
const USERS_FILE = process.env.DEV_PORTAL_USERS_FILE
  ? path.resolve(process.env.DEV_PORTAL_USERS_FILE)
  : path.join(STATE_DIR, 'portal-users.json');
const AUDIT_LOG_FILE = process.env.DEV_PORTAL_AUDIT_LOG_FILE
  ? path.resolve(process.env.DEV_PORTAL_AUDIT_LOG_FILE)
  : path.join(STATE_DIR, 'portal-audit.jsonl');
const PORTAL_SETTINGS_FILE = process.env.DEV_PORTAL_SETTINGS_FILE
  ? path.resolve(process.env.DEV_PORTAL_SETTINGS_FILE)
  : path.join(STATE_DIR, 'portal-settings.json');
const REQUIRE_READ_AUTH = parseEnvFlag(process.env.DEV_PORTAL_REQUIRE_READ_AUTH, true);
const BOOTSTRAP_TOKEN_REQUIRED = parseEnvFlag(process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED, REQUIRE_READ_AUTH);
const PORTAL_READ_ONLY = parseEnvFlag(process.env.DEV_PORTAL_READ_ONLY, false);
const AUTO_RECOVERY_ENV_DEFAULTS = autoRecoveryConfigFromEnv();
const SESSION_COOKIE = 'stackdesk_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const PASSWORD_MIN_LENGTH = 8;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_EVENTS = 100;
const AUTH_RATE_LIMIT_WINDOW_MS = clampInteger(process.env.DEV_PORTAL_AUTH_RATE_LIMIT_WINDOW_MS, 60_000, 60 * 60_000, 15 * 60_000);
const LOGIN_RATE_LIMIT_MAX = clampInteger(process.env.DEV_PORTAL_LOGIN_RATE_LIMIT_MAX, 3, 100, 8);
const TOKEN_RATE_LIMIT_MAX = clampInteger(process.env.DEV_PORTAL_TOKEN_RATE_LIMIT_MAX, 3, 200, 20);
const TRUST_PROXY = parseEnvFlag(process.env.DEV_PORTAL_TRUST_PROXY, false);
const SERVER_STARTED_AT = new Date();
const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': [
    "default-src 'self'",
    "base-uri 'none'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "img-src 'self' data:",
    "object-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
  ].join('; '),
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), clipboard-read=(), clipboard-write=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
});
const ROLE_CAPABILITIES = {
  viewer: new Set(['read']),
  operator: new Set(['read', 'project:operate', 'infra:operate']),
  admin: new Set(['read', 'project:operate', 'infra:operate', 'project:configure', 'users:admin', 'credentials:read', 'settings:admin']),
};
const locks = new Set();
const events = [];
const sessions = new Map();
const authRateLimits = new Map();
const autoRecoveryState = {
  timer: null,
  running: false,
  started: false,
  nextRunAt: null,
  lastStartedAt: null,
  lastFinishedAt: null,
  lastPlanSummary: null,
  lastResultSummary: null,
  lastError: null,
  runCount: 0,
};
let nextEventId = 1;
let cachedWriteToken = null;
let portalSettingsError = null;
let autoRecoveryConfig = readAutoRecoveryConfig();

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(payload, null, 2));
}

function sendText(response, status, text, type = 'text/plain; charset=utf-8', headers = {}) {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': type,
    'Cache-Control': 'no-store',
    ...headers,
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

function recordEvent(type, details = {}, request = null) {
  const event = {
    id: nextEventId,
    at: new Date().toISOString(),
    type,
    actor: request ? auditActorForRequest(request) : systemAuditActor(),
    details: sanitizeEventDetails(details),
  };
  nextEventId += 1;
  events.unshift(event);
  events.splice(MAX_EVENTS);
  appendAuditEvent(event);
  return event;
}

function systemAuditActor() {
  return {
    type: 'system',
    username: 'stackdesk',
    role: 'system',
  };
}

function auditActorForRequest(request) {
  const session = sessionUserForRequest(request);
  if (session) {
    return {
      type: 'session',
      username: session.username,
      role: session.role,
    };
  }
  const hasToken = Boolean(extractProvidedWriteToken(request));
  return hasToken
    ? { type: 'token', username: 'local-token', role: 'admin' }
    : { type: 'anonymous', username: null, role: null };
}

function listEvents(limit = 50) {
  const safeLimit = clampInteger(limit, 1, MAX_EVENTS, 50);
  return events.slice(0, safeLimit);
}

function listAuditEvents(limit = 200) {
  const safeLimit = clampInteger(limit, 1, 1000, 200);
  if (!fs.existsSync(AUDIT_LOG_FILE)) {
    return events.slice(0, safeLimit);
  }

  try {
    return fs.readFileSync(AUDIT_LOG_FILE, 'utf8')
      .split(/\r?\n/u)
      .filter(Boolean)
      .slice(-safeLimit)
      .map((line) => JSON.parse(line))
      .reverse();
  } catch (error) {
    return [{
      id: 'audit-read-error',
      at: new Date().toISOString(),
      type: 'audit.read-error',
      actor: systemAuditActor(),
      details: { message: compactErrorMessage(error) },
    }];
  }
}

function projectActivity(projectId, limit = 30) {
  const safeLimit = clampInteger(limit, 1, 100, 30);
  const seen = new Set();
  const candidates = [...events, ...listAuditEvents(500)]
    .filter((event) => {
      const key = `${event.id ?? ''}:${event.at ?? ''}:${event.type ?? ''}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return projectEventMatches(event, projectId);
    })
    .sort((left, right) => String(right.at ?? '').localeCompare(String(left.at ?? '')));
  const selected = candidates.slice(0, safeLimit).map(compactActivityEvent);
  return {
    projectId,
    events: selected,
    truncated: Math.max(0, candidates.length - selected.length),
  };
}

function projectEventMatches(event, projectId) {
  const details = event?.details ?? {};
  return [details.id, details.projectId, details.targetProjectId]
    .filter(Boolean)
    .some((value) => String(value) === String(projectId));
}

function compactActivityEvent(event) {
  const details = sanitizeEventDetails(event.details ?? {});
  return {
    id: event.id,
    at: event.at,
    type: event.type,
    label: activityLabel(event.type),
    actor: event.actor ?? systemAuditActor(),
    result: activityResult(details),
    durationMs: Number.isFinite(Number(details.durationMs)) ? Number(details.durationMs) : null,
    details: activityDetails(details),
  };
}

function activityLabel(type) {
  return {
    'project.start': 'Start',
    'project.stop': 'Stop',
    'project.restart': 'Restart',
    'project.verify': 'HTTP verification',
    'project.recover': 'Recovery',
    'project.switch': 'Mode change',
    'project.backup': 'Backup',
    'project.backup.restore': 'Restore',
    'project.metadata': 'Metadata',
    'project.metadata-preview': 'Metadata preview',
    'project.demo-credentials.reveal': 'Demo credentials',
    'project.remove': 'Unregister',
  }[type] ?? type;
}

function activityResult(details) {
  if (details.status !== undefined && details.status !== null) {
    return details.status;
  }
  if (details.failed !== undefined || details.ok !== undefined || details.total !== undefined) {
    return `${details.ok ?? 0}/${details.total ?? '?'} ok${details.failed ? `, ${details.failed} failed` : ''}`;
  }
  if (details.dryRun !== undefined) {
    return details.dryRun ? 'dry-run' : 'applied';
  }
  return null;
}

function activityDetails(details) {
  return Object.fromEntries(Object.entries(details)
    .filter(([key]) => !['id', 'projectId', 'targetProjectId', 'path', 'previewDigest', 'planDigest'].includes(key))
    .slice(0, 8));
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
  const text = redactEventText(String(value)).replace(/\s+/gu, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 237)}...` : text;
}

function redactEventText(value) {
  return String(value ?? '')
    .replace(/\b(https?:\/\/)([^/\s:@]+):([^@\s/]+)@/giu, '$1[redacted]@')
    .replace(/(["']?(?:password|passwd|token|secret|api[_-]?key|credential)["']?\s*[:=]\s*)(["']?)[^"',}\s]+/giu, '$1$2[redacted]')
    .replace(/([A-Za-z0-9_]*(?:PASSWORD|TOKEN|SECRET|KEY)[A-Za-z0-9_]*\s*=\s*)(["']?)[^\s"']+/giu, '$1$2[redacted]')
    .replace(/(--(?:api-?key|token|secret|password)\s+)(["']?)[^\s"']+/giu, '$1$2[redacted]')
    .replace(/(Authorization\s*[:=]\s*)(["']?)(?:Bearer\s+)?[^\s"']+/giu, '$1$2[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/giu, '$1[redacted]')
    .replace(/\b(?:sk|ghp|github_pat|xox[baprs])_[A-Za-z0-9._-]+/giu, '[redacted-token]');
}

export function redactRuntimeOutput(value) {
  return redactEventText(value);
}

function sanitizeRequestPathForEvent(rawPath = '/') {
  try {
    return new URL(rawPath, `http://${HOST}:${PORT}`).pathname;
  } catch {
    return String(rawPath ?? '/').split('?')[0] || '/';
  }
}

function appendAuditEvent(event) {
  try {
    fs.mkdirSync(path.dirname(AUDIT_LOG_FILE), { recursive: true, mode: 0o700 });
    if (process.platform !== 'win32') {
      fs.chmodSync(path.dirname(AUDIT_LOG_FILE), 0o700);
    }
    fs.appendFileSync(AUDIT_LOG_FILE, `${JSON.stringify(event)}\n`, { mode: 0o600 });
    if (process.platform !== 'win32') {
      fs.chmodSync(AUDIT_LOG_FILE, 0o600);
    }
  } catch (error) {
    console.error(`StackDesk audit log write failed: ${error.message}`);
  }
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

function readPortalSettings() {
  if (!fs.existsSync(PORTAL_SETTINGS_FILE)) {
    portalSettingsError = null;
    return { schemaVersion: 1 };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(PORTAL_SETTINGS_FILE, 'utf8'));
    portalSettingsError = null;
    return parsed && typeof parsed === 'object' ? parsed : { schemaVersion: 1 };
  } catch (error) {
    portalSettingsError = compactErrorMessage(error);
    return { schemaVersion: 1 };
  }
}

function writePortalSettings(settings) {
  fs.mkdirSync(path.dirname(PORTAL_SETTINGS_FILE), { recursive: true });
  const tmp = `${PORTAL_SETTINGS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify({
    schemaVersion: 1,
    ...settings,
    updatedAt: new Date().toISOString(),
  }, null, 2)}\n`, { mode: 0o600 });
  if (process.platform !== 'win32') {
    fs.chmodSync(tmp, 0o600);
  }
  fs.renameSync(tmp, PORTAL_SETTINGS_FILE);
  if (process.platform !== 'win32') {
    fs.chmodSync(PORTAL_SETTINGS_FILE, 0o600);
  }
}

function readAutoRecoveryConfig() {
  const settings = readPortalSettings();
  const hasSettings = settings.autoRecovery && typeof settings.autoRecovery === 'object';
  return {
    ...normalizeAutoRecoveryConfig(settings.autoRecovery, AUTO_RECOVERY_ENV_DEFAULTS, { strict: false }),
    source: hasSettings ? 'settings' : 'environment',
  };
}

function updateAutoRecoverySettings(input) {
  const settings = readPortalSettings();
  const next = {
    ...normalizeAutoRecoveryConfig(input, autoRecoveryConfig, { strict: true }),
    source: 'settings',
  };
  writePortalSettings({
    ...settings,
    autoRecovery: serializeAutoRecoveryConfig(next),
  });
  autoRecoveryConfig = next;
  rescheduleAutoRecoveryLoop();
  return autoRecoveryStatus();
}

function portalStatus(request = null) {
  const auth = portalAuthStatus(request);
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
      writeTokenFile: portalWriteToken().source === 'file' ? safeWorkspacePath(portalWriteToken().tokenFile) : null,
      writeTokenHeader: 'X-StackDesk-Write-Token',
      readAuthRequired: REQUIRE_READ_AUTH,
      bootstrapTokenRequired: BOOTSTRAP_TOKEN_REQUIRED,
      readOnly: PORTAL_READ_ONLY,
      auditLogFile: safeWorkspacePath(AUDIT_LOG_FILE),
    },
    operations: {
      autoRecovery: autoRecoveryStatus(),
    },
    auth,
  };
}

function autoRecoveryStatus() {
  return {
    enabled: autoRecoveryConfig.enabled,
    readOnlyBlocked: autoRecoveryConfig.enabled && PORTAL_READ_ONLY,
    intervalMs: autoRecoveryConfig.intervalMs,
    startDelayMs: autoRecoveryConfig.startDelayMs,
    source: autoRecoveryConfig.source,
    settingsFile: safeWorkspacePath(PORTAL_SETTINGS_FILE),
    settingsError: portalSettingsError,
    running: autoRecoveryState.running,
    started: autoRecoveryState.started,
    nextRunAt: autoRecoveryState.nextRunAt,
    lastStartedAt: autoRecoveryState.lastStartedAt,
    lastFinishedAt: autoRecoveryState.lastFinishedAt,
    lastPlanSummary: autoRecoveryState.lastPlanSummary,
    lastResultSummary: autoRecoveryState.lastResultSummary,
    lastError: autoRecoveryState.lastError,
    runCount: autoRecoveryState.runCount,
  };
}

function dockerRuntimeStatus(registry = readRegistry()) {
  const published = listExternalDockerPublishedPorts(registry);
  return {
    externalPublishedPorts: published.ok ? {
      ok: true,
      count: published.ports.length,
      ports: published.ports.slice(0, 40),
      truncated: Math.max(0, published.ports.length - 40),
    } : {
      ok: false,
      count: 0,
      ports: [],
      commandStatus: published.commandStatus,
      error: published.error,
      truncated: 0,
    },
  };
}

function recoveryPlanPayload() {
  return {
    ...getRecoveryPlan(),
    autoRecovery: autoRecoveryStatus(),
  };
}

function summarizeRecoveryPlan(plan) {
  return {
    actionCount: plan.summary?.actionCount ?? plan.actions?.length ?? 0,
    recoverableCount: plan.summary?.recoverableCount ?? (plan.actions ?? []).filter((action) => action.recoverable).length,
    projectCount: plan.summary?.projectCount ?? plan.projects?.length ?? 0,
    commandCount: plan.summary?.commandCount ?? plan.commands?.length ?? 0,
    ready: Boolean(plan.ready),
  };
}

function summarizeRecoveryResult(payload) {
  const results = payload.results ?? [];
  return {
    dryRun: Boolean(payload.dryRun),
    status: payload.status ?? null,
    actionCount: payload.actions?.length ?? payload.plan?.actions?.length ?? 0,
    executedCount: results.length,
    failedCount: results.filter((result) => !result.ok).length,
  };
}

function startAutoRecoveryLoop() {
  if (!autoRecoveryConfig.enabled || PORTAL_READ_ONLY || autoRecoveryState.timer) {
    return;
  }
  autoRecoveryState.started = true;
  scheduleAutoRecovery(autoRecoveryConfig.startDelayMs);
  recordEvent('workspace.auto-recovery.enabled', {
    intervalMs: autoRecoveryConfig.intervalMs,
    startDelayMs: autoRecoveryConfig.startDelayMs,
    source: autoRecoveryConfig.source,
  });
}

function stopAutoRecoveryLoop() {
  if (autoRecoveryState.timer) {
    clearTimeout(autoRecoveryState.timer);
    autoRecoveryState.timer = null;
  }
  autoRecoveryState.nextRunAt = null;
  autoRecoveryState.started = false;
}

function rescheduleAutoRecoveryLoop() {
  stopAutoRecoveryLoop();
  startAutoRecoveryLoop();
}

function scheduleAutoRecovery(delayMs) {
  if (!autoRecoveryConfig.enabled || PORTAL_READ_ONLY) {
    return;
  }
  const delay = Math.max(1_000, Number(delayMs) || autoRecoveryConfig.intervalMs);
  autoRecoveryState.nextRunAt = new Date(Date.now() + delay).toISOString();
  autoRecoveryState.timer = setTimeout(async () => {
    autoRecoveryState.timer = null;
    try {
      await runAutoRecoveryTick('timer');
    } finally {
      scheduleAutoRecovery(autoRecoveryConfig.intervalMs);
    }
  }, delay);
  autoRecoveryState.timer.unref?.();
}

async function runAutoRecoveryTick(trigger = 'manual') {
  if (!autoRecoveryConfig.enabled) {
    return { skipped: true, reason: 'disabled', autoRecovery: autoRecoveryStatus() };
  }
  if (PORTAL_READ_ONLY) {
    return { skipped: true, reason: 'read-only', autoRecovery: autoRecoveryStatus() };
  }
  if (autoRecoveryState.running) {
    return { skipped: true, reason: 'already-running', autoRecovery: autoRecoveryStatus() };
  }

  autoRecoveryState.running = true;
  autoRecoveryState.lastStartedAt = new Date().toISOString();
  autoRecoveryState.lastError = null;
  try {
    const plan = getRecoveryPlan();
    autoRecoveryState.lastPlanSummary = summarizeRecoveryPlan(plan);
    if (!plan.ready) {
      autoRecoveryState.lastResultSummary = {
        skipped: true,
        reason: 'no-recoverable-actions',
      };
      return {
        skipped: true,
        reason: 'no-recoverable-actions',
        plan,
        autoRecovery: autoRecoveryStatus(),
      };
    }

    const payload = recoverWorkspace({ dryRun: false });
    const resultSummary = summarizeRecoveryResult(payload);
    autoRecoveryState.runCount += 1;
    autoRecoveryState.lastResultSummary = resultSummary;
    recordEvent('workspace.auto-recover', {
      trigger,
      ...resultSummary,
    });
    return {
      ...payload,
      autoRecovery: autoRecoveryStatus(),
    };
  } catch (error) {
    autoRecoveryState.lastError = compactErrorMessage(error);
    recordEvent('workspace.auto-recover.error', {
      trigger,
      message: autoRecoveryState.lastError,
    });
    return {
      skipped: true,
      reason: 'error',
      error: autoRecoveryState.lastError,
      autoRecovery: autoRecoveryStatus(),
    };
  } finally {
    autoRecoveryState.running = false;
    autoRecoveryState.lastFinishedAt = new Date().toISOString();
  }
}

function compactErrorMessage(error) {
  return String(error?.message ?? error).replace(/\s+/gu, ' ').slice(0, 500);
}

function portalAuthStatus(request = null) {
  const users = readPortalUsers();
  const session = request ? sessionUserForRequest(request) : null;
  const canManageUsers = session ? roleHasCapability(session.role, 'users:admin') : false;
  return {
    enabled: users.users.length > 0,
    hasUsers: users.users.length > 0,
    userCount: users.users.length,
    usersFile: fs.existsSync(USERS_FILE) ? safeWorkspacePath(USERS_FILE) : null,
    roles: Object.keys(ROLE_CAPABILITIES),
    capabilities: Object.fromEntries(Object.entries(ROLE_CAPABILITIES)
      .map(([role, capabilities]) => [role, [...capabilities]])),
    tokenFallback: true,
    readAuthRequired: REQUIRE_READ_AUTH,
    bootstrapTokenRequired: BOOTSTRAP_TOKEN_REQUIRED,
    session: session ? publicUser(session) : null,
    users: canManageUsers ? users.users.map(publicUser) : undefined,
  };
}

function safeWorkspacePath(value) {
  if (!value) {
    return null;
  }

  const resolved = path.resolve(value);
  const root = path.resolve(ROOT_DIR);
  const relative = path.relative(root, resolved);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    return `.${path.sep}${relative}`.replaceAll('\\', '/');
  }

  return 'external/hidden';
}

function browseWorkspaceDirectories(inputPath = null, options = {}) {
  const root = path.resolve(ROOT_DIR);
  const realRoot = fs.realpathSync(root);
  const requested = String(inputPath ?? '').trim();
  const query = String(options.q ?? options.query ?? '').trim().toLowerCase();
  const hideInternal = options.hideInternal !== false && options.hideInternal !== 'false' && options.hideInternal !== '0';
  const registeredPaths = new Map(readRegistry().projects.map((project) => [path.resolve(project.path), project.id]));
  const resolved = requested
    ? path.resolve(path.isAbsolute(requested) ? requested : path.join(root, requested))
    : root;
  let realResolved;
  try {
    realResolved = fs.realpathSync(resolved);
  } catch {
    const error = new Error(`Directory does not exist: ${requested || root}`);
    error.status = 404;
    throw error;
  }

  assertInsideRealRoot(realResolved, realRoot);
  const stat = fs.statSync(realResolved);
  if (!stat.isDirectory()) {
    const error = new Error(`Path is not a directory: ${requested || root}`);
    error.status = 400;
    throw error;
  }

  const entries = fs.readdirSync(realResolved, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .filter((entry) => !hideInternal || !internalDirectoryName(entry.name))
    .map((entry) => directoryBrowserEntry(path.join(resolved, entry.name), entry.name, realRoot, registeredPaths))
    .filter(Boolean)
    .filter((entry) => !query || `${entry.name} ${entry.relativePath} ${entry.registeredProjectId ?? ''}`.toLowerCase().includes(query))
    .sort((left, right) => Number(right.projectCandidate) - Number(left.projectCandidate)
      || Number(right.registered) - Number(left.registered)
      || left.name.localeCompare(right.name));

  const relative = path.relative(root, resolved);
  const parent = path.resolve(resolved) === root ? null : path.dirname(resolved);

  return {
    root,
    path: resolved,
    relativePath: relative ? `./${relative}` : '.',
    parent: parent && isInsidePath(parent, root) ? parent : null,
    query,
    hideInternal,
    entries,
  };
}

function internalDirectoryName(name) {
  return name === '.dev-workspace' || name === 'node_modules' || name === '.git' || name === 'vendor';
}

function directoryBrowserEntry(directoryPath, name, realRoot, registeredPaths = new Map()) {
  let realPath;
  try {
    realPath = fs.realpathSync(directoryPath);
    assertInsideRealRoot(realPath, realRoot);
    if (!fs.statSync(realPath).isDirectory()) {
      return null;
    }
  } catch {
    return null;
  }

  const hasCompose = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml']
    .some((fileName) => fs.existsSync(path.join(directoryPath, fileName)));
  const hasEnv = fs.existsSync(path.join(directoryPath, '.env'));
  const relative = path.relative(path.resolve(ROOT_DIR), path.resolve(directoryPath));
  return {
    name,
    path: path.resolve(directoryPath),
    relativePath: relative ? `./${relative}` : '.',
    hasCompose,
    hasEnv,
    registered: registeredPaths.has(path.resolve(directoryPath)),
    registeredProjectId: registeredPaths.get(path.resolve(directoryPath)) ?? null,
    projectCandidate: hasCompose,
  };
}

function assertInsideRealRoot(realPath, realRoot) {
  const relative = path.relative(realRoot, realPath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    const error = new Error('Directory is outside the configured workspace root.');
    error.status = 403;
    throw error;
  }
}

function isInsidePath(value, root) {
  const relative = path.relative(path.resolve(root), path.resolve(value));
  return !relative.startsWith('..') && !path.isAbsolute(relative);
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

function projectListFilters(url) {
  return {
    q: url.searchParams.get('q') ?? '',
    state: url.searchParams.get('state') ?? '',
    recipe: url.searchParams.get('recipe') ?? '',
    mode: url.searchParams.get('mode') ?? '',
    attention: url.searchParams.get('attention') ?? '',
  };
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
    'https',
    'http',
    'force',
    'forceUpdate',
    'replace',
  ]);
}

function onboardingPreviewOptions(url) {
  return {
    id: url.searchParams.get('id') ?? undefined,
    name: url.searchParams.get('name') ?? undefined,
    mode: url.searchParams.get('mode') ?? 'traefik',
    https: url.searchParams.has('https') ? parseBooleanOption(url.searchParams.get('https'), true, 'https') : undefined,
    http: url.searchParams.has('http') ? parseBooleanOption(url.searchParams.get('http'), true, 'http') : undefined,
    start: parseBooleanOption(url.searchParams.get('start'), true, 'start'),
  };
}

function onboardingApplyOptions(body) {
  return {
    ...addProjectOptions(body),
    mode: body.mode ?? 'traefik',
    start: parseBooleanOption(body.start, true, 'start'),
  };
}

function switchProjectOptions(body) {
  const start = parseBooleanOption(body.start, false, 'start');
  const requestedStopFirst = parseBooleanOption(body.stopFirst, false, 'stopFirst');
  return {
    ...pickOptions(body, ['host', 'dryRun', 'https', 'http']),
    start,
    stopFirst: start || requestedStopFirst,
  };
}

function switchPreviewOptions(url) {
  const start = parseBooleanOption(url.searchParams.get('start'), false, 'start');
  const requestedStopFirst = parseBooleanOption(url.searchParams.get('stopFirst'), false, 'stopFirst');
  return {
    dryRun: true,
    host: url.searchParams.get('host') ?? undefined,
    https: url.searchParams.has('https') ? parseBooleanOption(url.searchParams.get('https'), true, 'https') : undefined,
    http: url.searchParams.has('http') ? parseBooleanOption(url.searchParams.get('http'), true, 'http') : undefined,
    start,
    stopFirst: start || requestedStopFirst,
  };
}

function parseBooleanOption(value, fallback, name) {
  if (value === undefined || value === null) {
    return fallback;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    if (value === 1) {
      return true;
    }
    if (value === 0) {
      return false;
    }
  }

  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true;
  }
  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false;
  }

  const error = new Error(`Invalid boolean value for ${name}: ${value}`);
  error.status = 400;
  throw error;
}

function parseEnvFlag(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function autoRecoveryConfigFromEnv() {
  return {
    enabled: parseEnvFlag(firstConfiguredEnv(process.env.DEV_PORTAL_AUTO_RECOVERY, process.env.STACKDESK_AUTO_RECOVERY), false),
    intervalMs: parseEnvDuration(
      firstConfiguredEnv(process.env.DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS, process.env.STACKDESK_AUTO_RECOVERY_INTERVAL_MS),
      60_000,
      10_000,
      3_600_000,
    ),
    startDelayMs: parseEnvDuration(
      firstConfiguredEnv(process.env.DEV_PORTAL_AUTO_RECOVERY_START_DELAY_MS, process.env.STACKDESK_AUTO_RECOVERY_START_DELAY_MS),
      15_000,
      1_000,
      600_000,
    ),
  };
}

function normalizeAutoRecoveryConfig(input = {}, fallback = AUTO_RECOVERY_ENV_DEFAULTS, options = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  return {
    enabled: raw.enabled === undefined
      ? Boolean(fallback.enabled)
      : parseBooleanOption(raw.enabled, Boolean(fallback.enabled), 'autoRecovery.enabled'),
    intervalMs: parseConfigDuration(raw.intervalMs, fallback.intervalMs, 10_000, 3_600_000, 'autoRecovery.intervalMs', options.strict),
    startDelayMs: parseConfigDuration(raw.startDelayMs, fallback.startDelayMs, 1_000, 600_000, 'autoRecovery.startDelayMs', options.strict),
  };
}

function serializeAutoRecoveryConfig(config) {
  return {
    enabled: Boolean(config.enabled),
    intervalMs: config.intervalMs,
    startDelayMs: config.startDelayMs,
  };
}

function firstConfiguredEnv(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function parseEnvDuration(value, fallback, min, max) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

function parseConfigDuration(value, fallback, min, max, name, strict = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    if (strict) {
      const error = new Error(`Invalid duration for ${name}: ${value}`);
      error.status = 400;
      throw error;
    }
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

function switchPreviewPayload(projectId, mode, options) {
  return attachSwitchPreviewDigest(switchProject(projectId, mode, {
    ...options,
    dryRun: true,
  }));
}

function onboardingPreviewPayload(projectPath, options) {
  return attachOnboardingPreviewDigest(previewProjectOnboarding(projectPath, options));
}

function removePreviewPayload(projectId) {
  return attachRemovePreviewDigest(removeProject(projectId, { dryRun: true }));
}

function attachOnboardingPreviewDigest(plan) {
  return {
    ...plan,
    planDigest: onboardingPlanDigest(plan),
    previewedAt: new Date().toISOString(),
    requiresPreviewDigest: true,
  };
}

function attachSwitchPreviewDigest(plan) {
  return {
    ...plan,
    planDigest: switchPlanDigest(plan),
    previewedAt: new Date().toISOString(),
    requiresPreviewDigest: true,
  };
}

function attachRemovePreviewDigest(plan) {
  return {
    ...plan,
    planDigest: removePlanDigest(plan),
    previewedAt: new Date().toISOString(),
    requiresPreviewDigest: true,
  };
}

function onboardingPlanDigest(plan) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(onboardingPlanFingerprint(plan)))
    .digest('hex');
}

function switchPlanDigest(plan) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(switchPlanFingerprint(plan)))
    .digest('hex');
}

function removePlanDigest(plan) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(removePlanFingerprint(plan)))
    .digest('hex');
}

function onboardingPlanFingerprint(plan) {
  return {
    schemaVersion: plan.schemaVersion,
    command: plan.command,
    ready: plan.ready,
    scan: {
      id: plan.scan?.id,
      path: plan.scan?.path,
      recipe: plan.scan?.recipe,
      appService: plan.scan?.appService,
      confidence: plan.scan?.confidence,
      needsReview: plan.scan?.needsReview,
    },
    project: {
      id: plan.project?.id,
      path: plan.project?.path,
      activeMode: plan.project?.activeMode,
      modeStrategy: plan.project?.modeStrategy,
      https: plan.project?.https,
      urls: sortedObject(plan.project?.urls),
      ports: sortedObject(plan.project?.ports),
    },
    summary: {
      writeCount: plan.summary?.writeCount,
      commandCount: plan.summary?.commandCount,
      localhostPortConflicts: plan.summary?.localhostPortConflicts ?? 0,
    },
    plans: (plan.plans ?? []).map(operationPlanFingerprint),
    portConflicts: (plan.portConflicts ?? []).map((conflict) => ({
      port: conflict.port,
      role: conflict.role,
      projectId: conflict.projectId,
      conflictingRole: conflict.conflictingRole,
    })),
    suggestedLocalhostPorts: sortedObject(plan.suggestedLocalhostPorts),
  };
}

function operationPlanFingerprint(plan) {
  return {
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
    backups: (plan.backups ?? []).map((backup) => ({
      strategy: backup.strategy,
      label: backup.label,
    })),
  };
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

function removePlanFingerprint(plan) {
  return {
    schemaVersion: plan.schemaVersion,
    command: plan.command,
    risk: plan.risk,
    summary: {
      writeCount: plan.summary?.writeCount,
      commandCount: plan.summary?.commandCount,
    },
    writes: (plan.writes ?? []).map((write) => ({
      action: write.action,
      relativePath: write.relativePath,
      effect: write.effect,
      before: fileFingerprint(write.before),
      after: fileFingerprint(write.after),
      rollback: write.rollback?.strategy,
    })),
  };
}

function assertFreshRemovePreview(projectId, body) {
  const expectedDigest = body.previewDigest ?? body.planDigest;
  if (!expectedDigest) {
    const error = new Error('Remove preview is required before unregistering a project.');
    error.status = 409;
    throw error;
  }

  const currentPlan = removeProject(projectId, { dryRun: true });
  const currentDigest = removePlanDigest(currentPlan);
  if (!safeDigestEqual(expectedDigest, currentDigest)) {
    const error = new Error('Remove preview is stale. Refresh the preview before unregistering this project.');
    error.status = 409;
    throw error;
  }
}

function assertFreshOnboardingPreview(body, options) {
  const expectedDigest = body.previewDigest ?? body.planDigest;
  if (!expectedDigest) {
    const error = new Error('Onboarding preview is required before registering and preparing a project.');
    error.status = 409;
    throw error;
  }

  const currentPlan = previewProjectOnboarding(body.path, options);
  const currentDigest = onboardingPlanDigest(currentPlan);
  if (!safeDigestEqual(expectedDigest, currentDigest)) {
    const error = new Error('Onboarding preview is stale. Refresh the preview before registering this project.');
    error.status = 409;
    throw error;
  }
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

function readPortalUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    return { schemaVersion: 1, users: [] };
  }

  const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Portal users file must be an object: ${USERS_FILE}`);
  }
  if (!Array.isArray(parsed.users)) {
    throw new Error(`Portal users file must contain users array: ${USERS_FILE}`);
  }
  return {
    schemaVersion: parsed.schemaVersion ?? 1,
    users: parsed.users.map(validatePortalUserRecord),
  };
}

function writePortalUsers(users) {
  fs.mkdirSync(path.dirname(USERS_FILE), { recursive: true });
  fs.writeFileSync(USERS_FILE, `${JSON.stringify({ schemaVersion: 1, users }, null, 2)}\n`, { mode: 0o600 });
  if (process.platform !== 'win32') {
    fs.chmodSync(USERS_FILE, 0o600);
  }
}

function validatePortalUserRecord(user) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    throw new Error('Portal user must be an object');
  }
  const username = validateUsername(user.username);
  const role = validatePortalRole(user.role);
  if (typeof user.passwordHash !== 'string' || !user.passwordHash) {
    throw new Error(`Portal user ${username} is missing passwordHash`);
  }
  return {
    username,
    role,
    passwordHash: user.passwordHash,
    createdAt: typeof user.createdAt === 'string' ? user.createdAt : new Date().toISOString(),
  };
}

function validateUsername(value) {
  const username = String(value ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_.-]{1,62}$/u.test(username)) {
    throw new Error(`Portal username must use lowercase letters, numbers, dots, underscores or dashes: ${value}`);
  }
  return username;
}

function validatePortalRole(value) {
  const role = String(value ?? 'viewer').trim().toLowerCase();
  if (!Object.hasOwn(ROLE_CAPABILITIES, role)) {
    throw new Error(`Unsupported portal role: ${value}`);
  }
  return role;
}

function validatePassword(value) {
  const password = String(value ?? '');
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`Portal password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
  }
  return password;
}

export function createPortalPasswordHash(password, options = {}) {
  const salt = options.salt ?? crypto.randomBytes(16).toString('base64url');
  const cost = Number(options.cost ?? 16384);
  const keyLength = Number(options.keyLength ?? 32);
  const hash = crypto.scryptSync(String(password), salt, keyLength, { N: cost }).toString('base64url');
  return `scrypt$N=${cost}$l=${keyLength}$${salt}$${hash}`;
}

export function verifyPortalPassword(password, storedHash) {
  const [scheme, costPart, lengthPart, salt, expected] = String(storedHash ?? '').split('$');
  if (scheme !== 'scrypt' || !costPart?.startsWith('N=') || !lengthPart?.startsWith('l=') || !salt || !expected) {
    return false;
  }
  const cost = Number(costPart.slice(2));
  const keyLength = Number(lengthPart.slice(2));
  if (!Number.isInteger(cost) || !Number.isInteger(keyLength)) {
    return false;
  }

  const actual = crypto.scryptSync(String(password), salt, keyLength, { N: cost });
  const expectedBuffer = Buffer.from(expected, 'base64url');
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer);
}

function createPortalUser(username, password, role = 'viewer') {
  return {
    username: validateUsername(username),
    role: validatePortalRole(role),
    passwordHash: createPortalPasswordHash(validatePassword(password)),
    createdAt: new Date().toISOString(),
  };
}

function publicUser(user) {
  return {
    username: user.username,
    role: user.role,
    createdAt: user.createdAt ?? null,
  };
}

function listPortalUsers() {
  return readPortalUsers().users.map(publicUser);
}

function demoCredentialsPayload(projectId) {
  const { project } = loadProject(projectId);
  const users = (project.demoUsers ?? []).slice(0, 20).map((user, index) => {
    const password = user.password === undefined || user.password === null ? null : String(user.password);
    return {
      index,
      email: safePublicCredentialText(user.email),
      role: safePublicCredentialText(user.role ?? 'Demo'),
      hasPassword: Boolean(password),
      password,
      credentialRef: safePublicCredentialText(user.passwordRef ?? user.credentialRef),
      credentialSource: safePublicCredentialText(user.source ?? 'metadata local StackDesk'),
    };
  });

  return {
    projectId: project.id,
    name: project.name,
    scope: 'declared-demo-users-only',
    source: 'StackDesk dev.project.yaml or workspace registry demoUsers metadata',
    databaseScanned: false,
    users,
  };
}

function safePublicCredentialText(value) {
  if (value === undefined || value === null) {
    return null;
  }
  const text = String(value).replace(/\s+/gu, ' ').trim();
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

function bootstrapPortalUser(body) {
  const registry = readPortalUsers();
  if (registry.users.length > 0) {
    const error = new Error('Portal users already exist.');
    error.status = 409;
    throw error;
  }

  const user = createPortalUser(body.username ?? 'admin', body.password, 'admin');
  writePortalUsers([user]);
  return publicUser(user);
}

function createManagedPortalUser(body) {
  const registry = readPortalUsers();
  const user = createPortalUser(body.username, body.password, body.role ?? 'viewer');
  if (registry.users.some((item) => item.username === user.username)) {
    const error = new Error(`Portal user already exists: ${user.username}`);
    error.status = 409;
    throw error;
  }

  writePortalUsers([...registry.users, user]);
  return publicUser(user);
}

function loginPortalUser(body) {
  let username;
  try {
    username = validateUsername(body.username);
  } catch {
    const error = new Error('Invalid username or password.');
    error.status = 403;
    throw error;
  }
  const users = readPortalUsers().users;
  const user = users.find((item) => item.username === username);
  if (!user || !verifyPortalPassword(body.password, user.passwordHash)) {
    const error = new Error('Invalid username or password.');
    error.status = 403;
    throw error;
  }
  return user;
}

function authRateLimitKeys(request, scope, subject = null) {
  const client = clientAddressForRequest(request);
  const keys = [`${scope}:client:${client}`];
  if (subject) {
    keys.push(`${scope}:subject:${client}:${String(subject).slice(0, 128)}`);
  }
  return keys;
}

function clientAddressForRequest(request) {
  if (TRUST_PROXY) {
    const forwarded = getHeader(request.headers ?? {}, 'x-forwarded-for');
    const first = String(forwarded ?? '').split(',')[0].trim();
    if (first) {
      return first;
    }
    const realIp = getHeader(request.headers ?? {}, 'x-real-ip');
    if (realIp) {
      return String(realIp).trim();
    }
  }

  const socketAddress = request?.socket?.remoteAddress || request?.connection?.remoteAddress;
  if (socketAddress) {
    return socketAddress;
  }

  return 'local';
}

function assertRateLimitAllowed(keys, maxAttempts) {
  const now = Date.now();
  for (const key of keys) {
    const record = authRateLimits.get(key);
    if (!record || record.expiresAt <= now) {
      authRateLimits.delete(key);
      continue;
    }
    if (record.count >= maxAttempts) {
      const retryAfter = Math.max(1, Math.ceil((record.expiresAt - now) / 1000));
      const error = new Error('Too many authentication attempts. Try again later.');
      error.status = 429;
      error.headers = { 'Retry-After': String(retryAfter) };
      throw error;
    }
  }
}

function recordRateLimitFailure(keys) {
  const now = Date.now();
  for (const key of keys) {
    const current = authRateLimits.get(key);
    if (!current || current.expiresAt <= now) {
      authRateLimits.set(key, { count: 1, expiresAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
      continue;
    }
    current.count += 1;
  }
}

function clearRateLimitFailures(keys) {
  for (const key of keys) {
    authRateLimits.delete(key);
  }
}

function authSubject(value) {
  return String(value ?? '').trim().toLowerCase() || 'unknown';
}

function createPortalSession(user) {
  const sessionId = crypto.randomBytes(32).toString('base64url');
  sessions.set(sessionId, {
    username: user.username,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return sessionId;
}

function destroyPortalSession(request) {
  const sessionId = cookieValue(request, SESSION_COOKIE);
  if (sessionId) {
    sessions.delete(sessionId);
  }
}

export function createPortalSessionForTests(user) {
  return createPortalSession({
    username: validateUsername(user.username),
    role: validatePortalRole(user.role),
  });
}

function sessionUserForRequest(request) {
  const sessionId = cookieValue(request, SESSION_COOKIE);
  if (!sessionId) {
    return null;
  }
  const session = sessions.get(sessionId);
  if (!session) {
    return null;
  }
  if (session.expiresAt < Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return {
    username: session.username,
    role: session.role,
  };
}

function cookieValue(request, name) {
  const raw = getHeader(request.headers, 'cookie');
  if (!raw) {
    return null;
  }
  for (const part of String(raw).split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(value.join('='));
      } catch {
        // Any client can send a malformed cookie: treat it as no session.
        return null;
      }
    }
  }
  return null;
}

function sessionCookie(request, sessionId) {
  return `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; ${sessionCookieAttributes(request).join('; ')}; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

function expiredSessionCookie(request) {
  return `${SESSION_COOKIE}=; ${sessionCookieAttributes(request).join('; ')}; Max-Age=0`;
}

function sessionCookieAttributes(request) {
  const attributes = ['HttpOnly', 'SameSite=Strict', 'Path=/', 'Priority=High'];
  if (isSecureRequest(request)) {
    attributes.push('Secure');
  }
  return attributes;
}

function isSecureRequest(request) {
  if (request?.socket?.encrypted) {
    return true;
  }
  const forwardedProto = String(getHeader(request.headers ?? {}, 'x-forwarded-proto') ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === 'https') {
    return true;
  }
  const forwarded = String(getHeader(request.headers ?? {}, 'forwarded') ?? '').toLowerCase();
  return /(?:^|[;,]\s*)proto=https(?:[;,]|$)/u.test(forwarded);
}

function roleHasCapability(role, capability = 'admin') {
  if (capability === 'admin') {
    return role === 'admin';
  }
  return ROLE_CAPABILITIES[role]?.has(capability) || role === 'admin';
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
  if (PORTAL_READ_ONLY) {
    const error = new Error('Portal is running in read-only mode.');
    error.status = 403;
    throw error;
  }

  assertAllowedWriteOrigin(request);
  return assertPortalCapabilityRequest(request, options);
}

function assertSafeReadRequest(request) {
  if (!REQUIRE_READ_AUTH || request.method !== 'GET') {
    return;
  }
  return assertPortalCapabilityRequest(request, {
    capability: 'read',
    missingAuthMessage: 'Portal login or local token is required',
  });
}

function assertPortalCapabilityRequest(request, options = {}) {
  const capability = options.capability ?? 'admin';
  const sessionUser = sessionUserForRequest(request);
  if (sessionUser) {
    if (roleHasCapability(sessionUser.role, capability)) {
      return { type: 'session', ...sessionUser };
    }
    const error = new Error(`Portal role ${sessionUser.role} cannot perform this action.`);
    error.status = 403;
    throw error;
  }

  const expectedToken = options.tokenDetails?.token ?? portalWriteToken().token;
  const providedToken = extractProvidedWriteToken(request);
  if (!providedToken) {
    const error = new Error(options.missingAuthMessage ?? 'Write token or portal login is required');
    error.status = 401;
    throw error;
  }

  const tokenRateKeys = authRateLimitKeys(request, 'token');
  assertRateLimitAllowed(tokenRateKeys, TOKEN_RATE_LIMIT_MAX);
  if (!verifyPortalWriteToken(providedToken, expectedToken)) {
    recordRateLimitFailure(tokenRateKeys);
    const error = new Error('Write token is invalid');
    error.status = 403;
    throw error;
  }

  clearRateLimitFailures(tokenRateKeys);
  return { type: 'token', username: 'local-token', role: 'admin' };
}

function assertAllowedWriteOrigin(request) {
  const origin = getHeader(request.headers, 'origin');

  if (origin) {
    try {
      new URL(origin);
    } catch {
      const error = new Error('Invalid Origin header');
      error.status = 403;
      throw error;
    }

    const allowedOrigins = portalAllowedOrigins();

    if (!allowedOrigins.has(origin.toLowerCase())) {
      const error = new Error('Origin is not allowed');
      error.status = 403;
      throw error;
    }
  }
}

function portalAllowedOrigins() {
  const origins = new Set([
    new URL(PUBLIC_FALLBACK_URL).origin,
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ]);

  for (const url of [
    PORTAL_TRAEFIK_URL,
    ...localHostVariants('stackdesk').map((host) => `http://${host}`),
    ...localHostVariants('dev-portal').map((host) => `http://${host}`),
  ]) {
    addOriginWithLocalSchemePair(origins, url);
  }

  return new Set([...origins].map((origin) => origin.toLowerCase()));
}

function addOriginWithLocalSchemePair(origins, value) {
  try {
    const parsed = new URL(value);
    origins.add(parsed.origin);
    if (['http:', 'https:'].includes(parsed.protocol)) {
      origins.add(`${parsed.protocol === 'https:' ? 'http' : 'https'}://${parsed.host}`);
    }
  } catch {
    // Invalid configuration is reported by the normal origin check path.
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
  const segments = url.pathname.split('/').filter(Boolean);

  if (request.method === 'GET' && url.pathname.startsWith('/api/') && !isPublicReadApi(url.pathname)) {
    assertSafeReadRequest(request);
  }

  if (request.method === 'GET' && url.pathname === '/api/overview') {
    const registry = readRegistry();
    const projects = listProjectsWithStatus();
    sendJson(response, 200, {
      summary: getGlobalSummary({ projects }),
      projects,
      compactProjects: projects.map(compactProjectStatus),
      system: {
        registry: compactRegistry(registry),
        traefik: getTraefikStatus(),
        portal: portalStatus(request),
        docker: dockerRuntimeStatus(registry),
        recipes: listRecipes(),
      },
      events: listEvents(12),
    });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/system') {
    const registry = readRegistry();
    const summary = getGlobalSummary();
    sendJson(response, 200, {
      registry: compactRegistry(registry),
      summary,
      traefik: getTraefikStatus(),
      portal: portalStatus(request),
      docker: dockerRuntimeStatus(registry),
      recipes: listRecipes(),
      events: listEvents(10),
    });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/fs/directories') {
    sendJson(response, 200, browseWorkspaceDirectories(url.searchParams.get('path'), {
      q: url.searchParams.get('q') ?? '',
      hideInternal: url.searchParams.get('hideInternal') ?? undefined,
    }));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/auth/status') {
    sendJson(response, 200, portalAuthStatus(request));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/auth/users') {
    assertPortalCapabilityRequest(request, { capability: 'users:admin' });
    sendJson(response, 200, { users: listPortalUsers() });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/bootstrap') {
    assertAllowedWriteOrigin(request);
    const rateKeys = authRateLimitKeys(request, 'bootstrap');
    assertRateLimitAllowed(rateKeys, LOGIN_RATE_LIMIT_MAX);
    const body = await readBody(request);
    let user;
    try {
      if (PORTAL_READ_ONLY) {
        const error = new Error('Portal is running in read-only mode.');
        error.status = 403;
        throw error;
      }
      if (BOOTSTRAP_TOKEN_REQUIRED) {
        assertPortalCapabilityRequest(request, {
          capability: 'users:admin',
          missingAuthMessage: 'Local admin token is required to create the first portal user.',
        });
      }
      user = bootstrapPortalUser(body);
      clearRateLimitFailures(rateKeys);
    } catch (error) {
      recordRateLimitFailure(rateKeys);
      recordEvent('auth.bootstrap.failed', {
        username: authSubject(body.username ?? 'admin'),
        status: error.status ?? 400,
      }, request);
      throw error;
    }
    const sessionId = createPortalSession(user);
    recordEvent('auth.bootstrap', { username: user.username, role: user.role }, request);
    sendJson(response, 201, { user }, { 'Set-Cookie': sessionCookie(request, sessionId) });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/login') {
    assertAllowedWriteOrigin(request);
    const body = await readBody(request);
    const rateKeys = authRateLimitKeys(request, 'login', authSubject(body.username));
    assertRateLimitAllowed(rateKeys, LOGIN_RATE_LIMIT_MAX);
    let user;
    try {
      user = loginPortalUser(body);
      clearRateLimitFailures(rateKeys);
    } catch (error) {
      recordRateLimitFailure(rateKeys);
      recordEvent('auth.login.failed', {
        username: authSubject(body.username),
        status: error.status ?? 403,
      }, request);
      throw error;
    }
    const sessionId = createPortalSession(user);
    recordEvent('auth.login', { username: user.username, role: user.role }, request);
    sendJson(response, 200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(request, sessionId) });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    assertAllowedWriteOrigin(request);
    const user = sessionUserForRequest(request);
    recordEvent('auth.logout', { username: user?.username ?? 'unknown' }, request);
    destroyPortalSession(request);
    sendJson(response, 200, { ok: true }, { 'Set-Cookie': expiredSessionCookie(request) });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/users') {
    assertSafeWriteRequest(request, { capability: 'users:admin' });
    const body = await readBody(request);
    const user = createManagedPortalUser(body);
    recordEvent('auth.user-create', { username: user.username, role: user.role }, request);
    sendJson(response, 201, { user, users: listPortalUsers() });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/doctor') {
    const startedAt = Date.now();
    const payload = doctorWorkspace({
      hostProbes: false,
      source: 'portal',
    });
    recordEvent('doctor.run', {
      ok: payload.ok,
      failedErrors: payload.summary.failedErrors,
      failedWarnings: payload.summary.failedWarnings,
      hostProbes: payload.environment.diagnostics.hostProbes,
      durationMs: Date.now() - startedAt,
    }, request);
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

  if (request.method === 'GET' && url.pathname === '/api/settings/recovery') {
    sendJson(response, 200, { autoRecovery: autoRecoveryStatus() });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/settings/recovery') {
    assertSafeWriteRequest(request, { capability: 'settings:admin' });
    const body = await readBody(request);
    const status = updateAutoRecoverySettings(body.autoRecovery ?? body);
    recordEvent('portal.settings.auto-recovery', {
      enabled: status.enabled,
      intervalMs: status.intervalMs,
      startDelayMs: status.startDelayMs,
      source: status.source,
    }, request);
    sendJson(response, 200, { autoRecovery: status });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/recovery') {
    sendJson(response, 200, recoveryPlanPayload());
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/recovery') {
    assertSafeWriteRequest(request, { capability: 'project:operate' });
    const body = await readBody(request);
    const startedAt = Date.now();
    const payload = recoverWorkspace({ dryRun: body.dryRun === true || body.dryRun === 'true' });
    recordEvent('workspace.recover', {
      dryRun: payload.dryRun,
      status: payload.status ?? null,
      actionCount: payload.actions?.length ?? 0,
      durationMs: Date.now() - startedAt,
    }, request);
    sendJson(response, 200, { ...payload, autoRecovery: autoRecoveryStatus() });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/http/verify') {
    assertSafeWriteRequest(request, { capability: 'project:operate' });
    const body = await readBody(request);
    const startedAt = Date.now();
    const checks = verifyUrls(body.urls ?? body, {
      cwd: ROOT_DIR,
      skipUnexpected: body.skipUnexpected !== false,
    });
    recordEvent('http.verify', {
      ...summarizeChecks(checks),
      durationMs: Date.now() - startedAt,
    }, request);
    sendJson(response, 200, { checks, summary: summarizeChecks(checks) });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/infra/start') {
    assertSafeWriteRequest(request, { capability: 'infra:operate' });
    const startedAt = Date.now();
    const payload = infraUp();
    recordEvent('infra.start', { status: payload.status, durationMs: Date.now() - startedAt }, request);
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects') {
    const filters = projectListFilters(url);
    sendJson(response, 200, url.searchParams.get('compact') === '1'
      ? listCompactProjectStatuses(filters)
      : listProjectsWithStatus(filters));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects/compact') {
    sendJson(response, 200, listCompactProjectStatuses(projectListFilters(url)));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects/discover') {
    sendJson(response, 200, discoverProjects());
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects/scan') {
    const payload = scanProject(url.searchParams.get('path'));
    recordEvent('project.scan', {
      id: payload.id,
      path: payload.path,
      needsReview: payload.needsReview,
      warningCount: payload.warnings?.length ?? 0,
    }, request);
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/projects/scan') {
    assertSafeWriteRequest(request, { capability: 'project:configure' });
    const body = await readBody(request);
    const payload = scanProject(body.path);
    recordEvent('project.scan', {
      id: payload.id,
      path: payload.path,
      needsReview: payload.needsReview,
      warningCount: payload.warnings?.length ?? 0,
    }, request);
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects/ai/analyze') {
    const requestedProvider = url.searchParams.get('provider') ?? undefined;
    const allowProjectEnvKey = url.searchParams.get('allowProjectEnvKey');
    const payload = await analyzeProjectWithAi(url.searchParams.get('path'), {
      provider: 'local',
      model: url.searchParams.get('model') ?? undefined,
      maxOutputTokens: url.searchParams.get('maxOutputTokens') ?? undefined,
      allowProjectEnvKey: false,
    });
    recordEvent('project.ai-analyze', {
      id: payload.project?.id,
      path: payload.project?.path,
      riskCount: payload.risks?.length ?? 0,
      provider: payload.provider,
      requestedProvider: requestedProvider ?? null,
      allowProjectEnvKeyRequested: allowProjectEnvKey === null ? false : parseBooleanOption(allowProjectEnvKey, false, 'allowProjectEnvKey'),
      remoteOk: payload.remote?.ok ?? null,
    }, request);
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/projects/preview') {
    const payload = onboardingPreviewPayload(url.searchParams.get('path'), onboardingPreviewOptions(url));
    recordEvent('project.preview', {
      id: payload.project?.id ?? payload.scan?.id,
      path: payload.scan?.path,
      ready: payload.ready,
      writeCount: payload.summary?.writeCount,
      commandCount: payload.summary?.commandCount,
    }, request);
    sendJson(response, 200, payload);
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/projects/onboard') {
    assertSafeWriteRequest(request, { capability: 'project:configure' });
    const body = await readBody(request);
    const options = onboardingApplyOptions(body);
    assertFreshOnboardingPreview(body, options);
    const payload = onboardProject(body.path, options);
    recordEvent('project.onboard', {
      id: payload.id,
      path: payload.path,
      mode: payload.activeMode,
      https: payload.https,
      start: options.start,
      previewDigest: body.previewDigest ?? body.planDigest,
    }, request);
    sendJson(response, 201, sanitizeProjectOutput(payload));
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/projects') {
    assertSafeWriteRequest(request, { capability: 'project:configure' });
    const body = await readBody(request);
    const existing = readRegistry().projects.find((project) => project.id === body.id || project.path === body.path);
    if (existing && !body.forceUpdate) {
      const error = new Error(`Project is already registered: ${existing.id}`);
      error.status = 409;
      throw error;
    }
    const payload = addProject(body.path, addProjectOptions(body));
    recordEvent('project.add', { id: payload.id, path: payload.path }, request);
    sendJson(response, 201, sanitizeProjectOutput(payload));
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

    if (request.method === 'DELETE' && !action) {
      assertSafeWriteRequest(request, { capability: 'project:configure' });
      const body = await readBody(request);
      assertFreshRemovePreview(projectId, body);
      const payload = await withProjectLock(projectId, async () => removeProject(projectId));
      recordEvent('project.remove', {
        id: projectId,
        path: payload.project?.path,
        registryProjectCount: payload.registryProjectCount,
        previewDigest: body.previewDigest ?? body.planDigest,
      }, request);
      sendJson(response, 200, payload);
      return;
    }

    if (request.method === 'GET' && action === 'logs') {
      const payload = logsProject(projectId, url.searchParams.get('service'), url.searchParams.get('tail') ?? 200);
      const stdout = redactRuntimeOutput(payload.stdout);
      const stderr = redactRuntimeOutput(payload.stderr);
      sendJson(response, 200, {
        ...payload,
        stdout,
        stderr,
        redacted: payload.stdout !== stdout || payload.stderr !== stderr,
      });
      return;
    }

    if (request.method === 'GET' && action === 'activity') {
      sendJson(response, 200, projectActivity(projectId, url.searchParams.get('limit') ?? 30));
      return;
    }

    if (request.method === 'GET' && action === 'verification') {
      sendJson(response, 200, listProjectVerificationHistory(projectId, {
        limit: url.searchParams.get('limit') ?? 20,
      }));
      return;
    }

    if (request.method === 'GET' && action === 'backups') {
      sendJson(response, 200, listProjectBackups(projectId, {
        limit: url.searchParams.get('limit') ?? undefined,
      }));
      return;
    }

    if (request.method === 'POST' && action === 'backups' && !segments[4]) {
      assertSafeWriteRequest(request, { capability: 'project:configure' });
      const body = await readBody(request);
      const payload = await withProjectLock(projectId, async () => createProjectBackup(projectId, {
        label: body.label ?? 'manual',
        dryRun: body.dryRun,
      }));
      recordEvent('project.backup', {
        id: projectId,
        backupId: payload.backup?.id,
        label: payload.backup?.label ?? body.label ?? 'manual',
        fileCount: payload.backup?.fileCount,
      }, request);
      sendJson(response, 201, payload);
      return;
    }

    if (request.method === 'POST' && action === 'backups' && segments[4] && segments[5] === 'restore') {
      assertSafeWriteRequest(request, { capability: 'project:configure' });
      const backupId = decodeURIComponent(segments[4]);
      const body = await readBody(request);
      if (body.confirm !== projectId) {
        const error = new Error('Restore confirmation must match the project id.');
        error.status = 400;
        throw error;
      }
      const payload = await withProjectLock(projectId, async () => restoreProjectBackup(projectId, backupId, {
        dryRun: body.dryRun,
      }));
      recordEvent('project.backup.restore', {
        id: projectId,
        backupId,
        restoredFiles: payload.restoredFiles?.length ?? 0,
        preRestoreBackupId: payload.preRestoreBackup?.id,
      }, request);
      sendJson(response, 200, payload);
      return;
    }

    if (request.method === 'GET' && action === 'switch-preview') {
      const mode = url.searchParams.get('mode');
      const previewOptions = switchPreviewOptions(url);
      const payload = switchPreviewPayload(projectId, mode, previewOptions);
      recordEvent('project.switch-preview', {
        id: projectId,
        mode,
        https: previewOptions.https,
        http: previewOptions.http,
        start: previewOptions.start,
        writeCount: payload.summary?.writeCount,
        commandCount: payload.summary?.commandCount,
      }, request);
      sendJson(response, 200, payload);
      return;
    }

    if (request.method === 'GET' && action === 'remove-preview') {
      const payload = removePreviewPayload(projectId);
      recordEvent('project.remove-preview', {
        id: projectId,
        writeCount: payload.summary?.writeCount,
      }, request);
      sendJson(response, 200, payload);
      return;
    }

    if (request.method === 'GET' && action === 'verify') {
      sendJson(response, 405, {
        error: 'Use POST /api/projects/:id/verify to run HTTP verification.',
      }, { Allow: 'POST' });
      return;
    }

    if (request.method === 'POST' && action === 'verify') {
      assertSafeWriteRequest(request, { capability: 'project:operate' });
      const checks = verifyProject(projectId, { persist: true, source: 'portal' });
      recordEvent('project.verify', { id: projectId, ...summarizeChecks(checks) }, request);
      sendJson(response, 200, checks);
      return;
    }

    if (request.method === 'GET' && action === 'metadata-preview') {
      const updates = JSON.parse(url.searchParams.get('updates') ?? '{}');
      sendJson(response, 200, previewProjectMetadataUpdate(projectId, updates));
      return;
    }

    if (request.method === 'POST' && action === 'metadata-preview') {
      assertSafeWriteRequest(request, { capability: 'project:configure' });
      const body = await readBody(request);
      const payload = previewProjectMetadataUpdate(projectId, body);
      recordEvent('project.metadata-preview', {
        id: projectId,
        writeCount: payload.summary?.writeCount,
      }, request);
      sendJson(response, 200, payload);
      return;
    }

    if (request.method === 'POST' && action === 'metadata') {
      assertSafeWriteRequest(request, { capability: 'project:configure' });
      const body = await readBody(request);
      const startedAt = Date.now();
      const payload = await withProjectLock(projectId, async () => updateProjectMetadata(projectId, body));
      recordEvent('project.metadata', {
        id: projectId,
        durationMs: Date.now() - startedAt,
      }, request);
      sendJson(response, 200, sanitizeProjectOutput(payload));
      return;
    }

    if (request.method === 'POST' && action === 'recover') {
      assertSafeWriteRequest(request, { capability: 'project:operate' });
      const body = await readBody(request);
      const startedAt = Date.now();
      const payload = await withProjectLock(projectId, async () => recoverProject(projectId, {
        dryRun: body.dryRun === true || body.dryRun === 'true',
      }));
      recordEvent('project.recover', {
        id: projectId,
        dryRun: payload.dryRun,
        status: payload.status ?? null,
        durationMs: Date.now() - startedAt,
      }, request);
      sendJson(response, 200, { ...payload, autoRecovery: autoRecoveryStatus() });
      return;
    }

    if (request.method === 'POST' && action === 'demo-credentials') {
      assertSafeWriteRequest(request, { capability: 'credentials:read' });
      const payload = demoCredentialsPayload(projectId);
      recordEvent('project.demo-credentials.reveal', {
        id: projectId,
        users: payload.users.length,
        passwordCount: payload.users.filter((user) => user.hasPassword).length,
        scope: payload.scope,
      }, request);
      sendJson(response, 200, payload);
      return;
    }

    if (request.method === 'POST') {
      const body = await readBody(request);
      assertSafeWriteRequest(request, { capability: projectActionCapability(action) });
      const startedAt = Date.now();
      const payload = await withProjectLock(projectId, async () => {
        if (action === 'prepare') {
          return prepareProject(projectId, pickOptions(body, ['dryRun']));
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
        https: body.https,
        http: body.http,
        start: body.start,
        status: payload.status,
        durationMs: Date.now() - startedAt,
      }, request);
      sendJson(response, 200, sanitizeProjectActionPayload(action, payload));
      return;
    }
  }

  sendJson(response, 404, { error: 'Not found' });
}

function isPublicReadApi(pathname) {
  return pathname === '/api/auth/status';
}

function isProjectWriteAction(action) {
  return action === 'prepare' || action === 'switch';
}

function projectActionCapability(action) {
  if (action === 'start' || action === 'stop' || action === 'restart') {
    return 'project:operate';
  }
  return 'project:configure';
}

function sanitizeProjectActionPayload(action, payload) {
  if (!isProjectWriteAction(action) || !payload?.id || payload?.dryRun) {
    return payload;
  }

  return sanitizeProjectOutput(payload);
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
  const createdServer = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', `http://${request.headers.host ?? `${HOST}:${PORT}`}`);
      if (url.pathname.startsWith('/api/')) {
        await handleApi(request, response, url);
        return;
      }

      serveStatic(response, decodeURIComponent(url.pathname));
    } catch (error) {
      recordEvent('api.error', {
        method: request.method,
        path: sanitizeRequestPathForEvent(request.url),
        status: error.status ?? 500,
        message: error.message,
      }, request);
      sendJson(response, error.status ?? 500, {
        error: error.message,
      }, error.headers ?? {});
    }
  });
  createdServer.on('listening', startAutoRecoveryLoop);
  createdServer.on('close', stopAutoRecoveryLoop);
  return createdServer;
}

export async function runAutoRecoveryOnceForTests(trigger = 'test') {
  return runAutoRecoveryTick(trigger);
}

const server = createStackDeskServer();
const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  ensurePortalWriteToken();
  server.listen(PORT, HOST, () => {
    process.stdout.write(`StackDesk listening on http://${HOST}:${PORT}\n`);
  });
}
