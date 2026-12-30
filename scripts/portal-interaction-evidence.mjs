#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { setImmediate as waitImmediate } from 'node:timers/promises';

const repoRoot = path.resolve(import.meta.dirname, '..');
const appPath = path.join(repoRoot, 'dev-portal', 'public', 'app.js');
const i18nPath = path.join(repoRoot, 'dev-portal', 'public', 'i18n.js');
const checks = [];
const fetchCalls = [];
const fetchRequests = [];

function check(name, ok, details = {}) {
  checks.push({ name, ok: Boolean(ok), ...details });
}

class FakeClassList {
  constructor(owner) {
    this.owner = owner;
    this.values = new Set();
  }

  add(...names) {
    for (const name of names) {
      this.values.add(name);
    }
    this.owner.className = [...this.values].join(' ');
  }

  remove(...names) {
    for (const name of names) {
      this.values.delete(name);
    }
    this.owner.className = [...this.values].join(' ');
  }

  toggle(name, force = undefined) {
    const enabled = force === undefined ? !this.values.has(name) : Boolean(force);
    if (enabled) {
      this.add(name);
    } else {
      this.remove(name);
    }
    return enabled;
  }
}

class FakeElement {
  constructor(name, registry = null) {
    this.name = name;
    this.registry = registry;
    this._innerHTML = '';
    this.textContent = '';
    this.value = '';
    this.disabled = false;
    this.className = '';
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.declaredElementIds = new Set();
    this.declaredBy = null;
    this.listeners = new Map();
    this.classList = new FakeClassList(this);
    this.open = false;
    this.showModalCalls = 0;
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(value) {
    this._innerHTML = String(value ?? '');
    this.syncDeclaredElements();
  }

  syncDeclaredElements() {
    if (!this.registry) {
      return;
    }

    for (const id of this.declaredElementIds) {
      const element = this.registry.get(id);
      if (element?.declaredBy === this) {
        this.registry.delete(id);
      }
    }
    this.declaredElementIds.clear();

    const elementPattern = /<([a-z][a-z0-9-]*)\b([^>]*)>/giu;
    for (const [, tagName, attrs] of this._innerHTML.matchAll(elementPattern)) {
      const id = attributeValue(attrs, 'id');
      if (!id) {
        continue;
      }
      let element = this.registry.get(id);
      if (!element) {
        element = new FakeElement(id, this.registry);
        element.declaredBy = this;
      }
      element.tagName = tagName.toLowerCase();
      element.dataset = datasetFromAttributes(attrs);
      this.registry.set(id, element);
      this.declaredElementIds.add(id);
    }
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  async dispatch(type, event = {}) {
    const listeners = this.listeners.get(type) ?? [];
    const target = event.target ?? this;
    for (const listener of listeners) {
      await listener({
        currentTarget: this,
        preventDefault() {},
        ...event,
        target,
      });
    }
  }

  append(child) {
    this.children.push(child);
  }

  querySelector(selector) {
    if (!this.registry || !selector.startsWith('#')) {
      return null;
    }
    return this.registry.get(selector.slice(1)) ?? null;
  }

  remove() {
    this.removed = true;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  focus() {
    this.focused = true;
  }

  scrollIntoView() {
    this.scrolledIntoView = true;
  }

  showModal() {
    if (this.open) {
      throw new Error(`${this.name} showModal called while already open`);
    }
    this.open = true;
    this.showModalCalls += 1;
  }

  close() {
    this.open = false;
  }
}

function attributeValue(attrs, name) {
  const pattern = new RegExp(`\\b${name}="([^"]*)"`, 'u');
  return attrs.match(pattern)?.[1] ?? null;
}

function datasetFromAttributes(attrs) {
  const dataset = {};
  const dataPattern = /\bdata-([a-z0-9-]+)="([^"]*)"/giu;
  for (const [, rawKey, value] of attrs.matchAll(dataPattern)) {
    dataset[rawKey.replace(/-([a-z0-9])/gu, (_, letter) => letter.toUpperCase())] = value;
  }
  return dataset;
}

function createFakeButton(systemAction, renderedHtml = '') {
  return {
    dataset: { systemAction },
    disabled: false,
    classList: new FakeClassList({ className: '' }),
    renderedHtml,
    closest(selector) {
      return selector === 'button[data-system-action]' ? this : null;
    },
  };
}

function createFakeActionButton(action, id, renderedHtml = '') {
  const attrs = renderedHtml.match(/<button\b([^>]*)>/u)?.[1] ?? '';
  return {
    dataset: { action, id, ...datasetFromAttributes(attrs) },
    disabled: false,
    classList: new FakeClassList({ className: '' }),
    renderedHtml,
    closest(selector) {
      if (selector === 'button[data-empty-action]') {
        return null;
      }
      return selector === 'button[data-action]' ? this : null;
    },
  };
}

function createFakeFolderButton(folderAction, folderPath) {
  return {
    dataset: { folderAction, path: folderPath },
    closest(selector) {
      return selector === 'button[data-folder-action]' ? this : null;
    },
  };
}

function textFromHtml(html) {
  return String(html)
    .replace(/<[^>]*>/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

function renderedSystemButton(container, systemAction, expectedText) {
  const buttons = [...String(container.innerHTML).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gu)];
  const match = buttons.find(([, attrs, html]) => (
    attrs.includes(`data-system-action="${systemAction}"`)
    && textFromHtml(html).includes(expectedText)
  ));

  return match ? createFakeButton(systemAction, match[0]) : null;
}

function renderedProjectButton(container, action, projectId, expectedText) {
  const buttons = [...String(container.innerHTML).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gu)];
  const match = buttons.find(([, attrs, html]) => (
    attrs.includes(`data-action="${action}"`)
    && attrs.includes(`data-id="${projectId}"`)
    && textFromHtml(html).includes(expectedText)
  ));

  return match ? createFakeActionButton(action, projectId, match[0]) : null;
}

function hasHeader(headers, expectedName) {
  const expected = expectedName.toLowerCase();
  if (!headers) {
    return false;
  }
  if (typeof headers.has === 'function') {
    return headers.has(expectedName);
  }
  if (Array.isArray(headers)) {
    return headers.some(([name]) => String(name).toLowerCase() === expected);
  }
  return Object.keys(headers).some((name) => name.toLowerCase() === expected);
}

function createDocument() {
  const elements = new Map();
  const idNames = [
    'projects',
    'summary',
    'system-panel',
    'attention-rail',
    'project-count',
    'project-search',
    'project-state-filter',
    'project-recipe-filter',
    'project-attention-filter',
    'project-filter-panel',
    'project-filter-summary',
    'project-view-toggle',
    'status-line',
    'refresh-meter',
    'scan-form',
    'scan-actions',
    'scan-result',
    'scan-clear',
    'detail-dialog',
    'detail-kicker',
    'detail-title',
    'detail-subtitle',
    'detail-body',
    'auth-dialog',
    'auth-form',
    'auth-title',
    'auth-copy',
    'auth-username',
    'auth-password',
    'auth-submit',
    'auth-token',
    'auth-cancel',
    'session-dialog',
    'session-title',
    'session-copy',
    'session-meta',
    'session-close',
    'session-logout',
    'folder-dialog',
    'folder-body',
    'folder-subtitle',
    'folder-picker',
    'language-switch',
    'glossary',
    'toasts',
    'refresh',
    'session-lock',
    'pause-refresh',
    'infra-start',
    'scan-path',
    'discovery',
    'main',
  ];

  for (const id of idNames) {
    elements.set(id, new FakeElement(id, elements));
  }

  const viewButtons = ['projects', 'actions', 'add', 'settings'].map((view) => {
    const element = new FakeElement(`nav-${view}`, elements);
    element.dataset = { viewTarget: view };
    return element;
  });
  const viewPanels = ['projects', 'actions', 'add', 'settings'].map((view) => {
    const element = new FakeElement(`panel-${view}`, elements);
    element.dataset = { viewPanel: view };
    return element;
  });

  return {
    elements,
    createElement(tagName) {
      return new FakeElement(tagName, elements);
    },
    querySelector(selector) {
      if (selector === 'main') {
        return elements.get('main');
      }
      if (!selector.startsWith('#')) {
        throw new Error(`Unsupported selector in portal interaction harness: ${selector}`);
      }
      const id = selector.slice(1);
      if (!elements.has(id)) {
        throw new Error(`Unknown element id in portal interaction harness: ${selector}`);
      }
      return elements.get(id);
    },
    querySelectorAll(selector) {
      if (selector === '[data-view-target]') {
        return viewButtons;
      }
      if (selector === '[data-view-panel]') {
        return viewPanels;
      }
      throw new Error(`Unsupported selectorAll in portal interaction harness: ${selector}`);
    },
  };
}

const overviewPayload = {
  summary: {
    totalProjects: 1,
    root: '/workspace',
    generatedAt: '2026-05-16T10:00:00.000Z',
    state: 'stopped',
    projectsByState: { stopped: 1 },
    services: { total: 0, running: 0, unhealthy: 0 },
  },
  projects: [{
    id: 'demo-api',
    name: 'Demo API',
    type: 'node-api',
    recipe: 'node-api',
    path: '/workspace/demo-api',
    activeMode: 'traefik',
    modeStrategy: 'compose-file-chain',
    composeFile: 'compose.yaml',
    composeProject: 'demo-api',
    appService: 'api',
    state: 'stopped',
    urls: {
      traefik: 'http://demo-api.test',
      localhost: 'http://localhost:3000',
    },
    modeStatus: { matches: true },
    backupSummary: {
      count: 1,
      latestAt: '2026-05-16T10:05:00.000Z',
      latestLabel: 'onboard',
    },
    serviceSummary: {
      total: 0,
      running: 0,
      stopped: 0,
      unhealthy: 0,
    },
    localhostPortConflicts: {
      ok: true,
      state: 'clean',
      count: 0,
      conflicts: [],
      usedPorts: [],
      skipped: false,
      truncated: 0,
    },
    services: [],
    demoUsers: [{
      role: 'Admin demo',
      email: 'admin@demo.test',
      hasPassword: true,
      credentialRef: 'seed:admin-password',
      credentialSource: 'dev.project.yaml',
    }],
    updatedAt: '2026-05-16T10:00:00.000Z',
  }],
  system: {
    registry: { root: '/workspace', projectCount: 1 },
    traefik: {
      state: 'running',
      composeProject: 'stackdesk-traefik',
      composeFile: '/workspace/_infra/traefik/compose.yaml',
      network: { name: 'web', exists: true },
      urls: { dashboard: 'http://traefik.test/dashboard/' },
      serviceSummary: { total: 1, running: 1 },
      tls: {
        websecurePort: 443,
        certConfigured: true,
        caBacked: true,
        trustCommand: './devctl tls trust',
        trustStore: {
          store: 'macOS login keychain',
          scope: 'current user',
        },
      },
    },
    portal: {
      name: 'StackDesk',
      version: '1.1.1',
      state: 'running',
      uptimeSeconds: 42,
      urls: {
        traefik: 'http://stackdesk.test',
        fallback: 'http://127.0.0.1:7777',
      },
      process: { pid: 7, host: '0.0.0.0', port: 7777 },
      security: {
        writeTokenRequired: true,
        writeTokenSource: 'file',
        writeTokenFile: '/workspace/.dev-workspace/portal-write-token',
        writeTokenHeader: 'X-StackDesk-Write-Token',
        readAuthRequired: true,
      },
      operations: {
        autoRecovery: {
          enabled: false,
          readOnlyBlocked: false,
          intervalMs: 60000,
          startDelayMs: 15000,
          started: false,
        },
      },
      auth: {
        enabled: true,
        hasUsers: true,
        usersFile: './.dev-workspace/portal-users.json',
        roles: ['admin', 'operator', 'viewer'],
        tokenFallback: true,
        session: { username: 'admin', role: 'admin' },
        users: [
          { username: 'admin', role: 'admin' },
          { username: 'ops', role: 'operator' },
        ],
      },
    },
    docker: {
      externalPublishedPorts: {
        ok: true,
        count: 2,
        ports: [{
          host: '0.0.0.0',
          publishedPort: 7777,
          targetPort: 7777,
          protocol: 'tcp',
          container: 'stackdesk',
          composeProject: 'stackdesk',
          service: 'portal',
          image: 'stackdesk:local',
        }, {
          host: '0.0.0.0',
          publishedPort: 8088,
          targetPort: 80,
          protocol: 'tcp',
          container: 'legacy-web-1',
          composeProject: 'legacy-web',
          service: 'web',
          image: 'legacy-web:local',
        }],
        truncated: 0,
      },
    },
    recipes: [{ id: 'generic-compose', name: 'Generic Docker Compose' }],
  },
  events: [],
};

const backupPayload = {
  projectId: 'demo-api',
  backupDir: '.dev-workspace/backups',
  summary: {
    count: 2,
    latestAt: '2026-05-16T10:10:00.000Z',
    latestLabel: 'manual',
  },
  backups: [{
    id: 'demo-api-onboard-20260516100500',
    projectId: 'demo-api',
    label: 'onboard',
    createdAt: '2026-05-16T10:05:00.000Z',
    relativePath: '.dev-workspace/backups/demo-api-onboard-20260516100500',
    contentPreview: 'STACKDESK_SECRET_SENTINEL=super-secret',
    fileCount: 2,
    totalBytes: 612,
    files: [
      { name: '.env', source: '.env', bytes: 312 },
      { name: 'dev.project.yaml', source: 'dev.project.yaml', bytes: 300 },
    ],
  }, {
    id: 'demo-api-manual-20260516101000',
    projectId: 'demo-api',
    label: 'manual',
    createdAt: '2026-05-16T10:10:00.000Z',
    relativePath: '/Users/example/Code/workspace/.dev-workspace/backups/demo-api-manual-20260516101000',
    fileCount: 1,
    totalBytes: 128,
    files: [
      { name: 'C:\\Users\\example\\private\\password.env', source: '/Users/example/private/token.env', bytes: 128 },
    ],
  }],
  truncated: 0,
};

const logsPayload = {
  projectId: 'demo-api',
  service: null,
  tail: 220,
  stdout: 'demo-api | listening on :3000\ndemo-api | warn cache warmup skipped\ndemo-api | error sample handled\n',
  stderr: '',
};

const activityPayload = {
  projectId: 'demo-api',
  events: [{
    id: 101,
    at: '2026-05-16T10:15:00.000Z',
    type: 'project.verify',
    label: 'Verificacion HTTP',
    actor: { type: 'session', username: 'admin', role: 'admin' },
    result: '1/1 ok',
    durationMs: 42,
    details: { ok: 1, total: 1 },
  }, {
    id: 100,
    at: '2026-05-16T10:12:00.000Z',
    type: 'project.backup',
    label: 'Backup',
    actor: { type: 'token', username: 'local-token', role: 'admin' },
    result: 'aplicado',
    durationMs: 12,
    details: { label: 'onboard' },
  }],
  truncated: 0,
};

const switchPreviewPayload = {
  schemaVersion: 1,
  dryRun: true,
  command: 'switch',
  planDigest: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  previewedAt: '2026-05-16T10:12:00.000Z',
  requiresPreviewDigest: true,
  summary: {
    writeCount: 2,
    commandCount: 0,
    rollbackReady: true,
    hasDiffs: true,
    localhostPortConflicts: 1,
    suggestedLocalhostPorts: { app: 3001 },
  },
  root: '/workspace',
  stateDir: '/workspace/.dev-workspace',
  risk: 'low',
  portConflicts: [{
    port: 3000,
    role: 'app',
    projectId: 'other-api',
    projectName: 'Other API',
    projectPath: '/workspace/other-api',
    conflictingRole: 'app',
    message: 'localhost:3000 (app) is already used by other-api (app).',
  }],
  suggestedLocalhostPorts: { app: 3001 },
  writes: [{
    action: 'update',
    path: '/workspace/demo-api/.env',
    relativePath: 'demo-api/.env',
    effect: 'update',
    rollback: { strategy: 'restore-existing' },
    diff: {
      available: true,
      lines: [
        '-APP_URL=http://demo-api.test',
        '+APP_URL=http://localhost:3000',
      ],
    },
  }, {
    action: 'upsert',
    path: '/workspace/.dev-workspace/projects.yaml',
    relativePath: '.dev-workspace/projects.yaml',
    effect: 'update',
    rollback: { strategy: 'restore-existing' },
    diff: { available: false, reason: 'Registry diff omitted.' },
  }],
  commands: [],
  warnings: [],
  backups: [{
    path: '/workspace/demo-api/.env',
    relativePath: 'demo-api/.env',
    strategy: 'restore-existing',
  }],
  steps: [],
};

const switchStartPreviewPayload = {
  ...switchPreviewPayload,
  planDigest: '1111111111111111111111111111111111111111111111111111111111111111',
  summary: {
    ...switchPreviewPayload.summary,
    commandCount: 2,
  },
  commands: [
    ['docker', 'compose', '-p', 'demo-api', 'stop'],
    ['docker', 'compose', '-p', 'demo-api', 'up', '-d'],
  ],
};

const doctorPayload = {
  ok: true,
  summary: {
    total: 4,
    failedErrors: 0,
    failedWarnings: 1,
  },
  environment: {
    workspaceRoot: '/workspace',
    diagnostics: {
      hostProbes: false,
      hostToolProbes: false,
    },
  },
  nextActions: [{
    id: 'docker-network-web',
    severity: 'warning',
    message: 'Docker network web is missing',
    hint: 'Run ./devctl infra-up or docker network create web.',
  }],
  checks: [
    { id: 'node-version', ok: true, severity: 'error', message: 'Node.js is supported' },
    { id: 'docker-cli', ok: true, severity: 'error', message: 'Docker CLI is available' },
    { id: 'docker-network-web', ok: false, severity: 'warning', message: 'Docker network web is missing', hint: 'Run ./devctl infra-up.' },
    { id: 'portal-compose-config', ok: true, severity: 'error', message: 'Portal compose config is valid' },
  ],
};

const directoriesRootPayload = {
  root: '/workspace',
  path: '/workspace',
  relativePath: '.',
  parent: null,
  entries: [{
    name: 'demo-api',
    path: '/workspace/demo-api',
    relativePath: './demo-api',
    hasCompose: true,
    hasEnv: true,
    projectCandidate: true,
  }, {
    name: 'notes',
    path: '/workspace/notes',
    relativePath: './notes',
    hasCompose: false,
    hasEnv: false,
    projectCandidate: false,
  }],
};

const directoriesDemoPayload = {
  root: '/workspace',
  path: '/workspace/demo-api',
  relativePath: './demo-api',
  parent: '/workspace',
  entries: [],
};

const skippedVerifyPayload = [
  { label: 'traefik', url: 'http://demo-api.test', ok: true, statusCode: 200 },
  { label: 'localhost', url: 'http://localhost:3000', ok: false, skipped: true, output: 'Inactive mode' },
];
const failedVerifyPayload = [
  { label: 'traefik', url: 'http://demo-api.test', ok: false, statusCode: 503 },
  { label: 'localhost', url: 'http://localhost:3000', ok: true, statusCode: 200 },
];
let verifyCallCount = 0;

const scanPayload = {
  id: 'new-api',
  name: 'New API',
  type: 'node-api',
  recipe: 'node-api',
  path: '/workspace/new-api',
  confidence: 0.94,
  needsReview: false,
  composeFile: 'compose.yaml',
  composeServices: ['api', 'db'],
  appService: 'api',
  hasTraefikOverride: false,
  detectedPorts: {
    app: { host: 3002, container: 3000, source: 'compose' },
  },
  capabilities: ['compose'],
  warnings: [],
};

const onboardingPreviewPayload = {
  schemaVersion: 1,
  dryRun: true,
  command: 'onboard',
  ready: true,
  planDigest: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  summary: {
    risk: 'low',
    writeCount: 2,
    commandCount: 1,
    rollbackReady: true,
    localhostPortConflicts: 0,
  },
  project: {
    urls: {
      traefik: 'http://new-api.test',
      localhost: 'http://localhost:3002',
    },
  },
  plans: [{
    command: 'onboard',
    risk: 'low',
    summary: { writeCount: 2, commandCount: 1 },
    writes: [{
      action: 'create',
      path: '/workspace/new-api/dev.project.yaml',
      relativePath: 'new-api/dev.project.yaml',
      rollback: { strategy: 'delete-created' },
      diff: { available: false },
    }, {
      action: 'upsert',
      path: '/workspace/.dev-workspace/projects.yaml',
      relativePath: '.dev-workspace/projects.yaml',
      rollback: { strategy: 'restore-existing' },
      diff: { available: false },
    }],
    commands: [['docker', 'compose', '-p', 'new-api', 'up', '-d']],
  }],
};

const recoveryPayload = {
  schemaVersion: 1,
  dryRun: true,
  command: 'recover',
  summary: {
    actionCount: 1,
    recoverableCount: 1,
    projectCount: 1,
    commandCount: 1,
    ready: true,
  },
  risk: 'low',
  ready: true,
  traefik: { state: 'running' },
  projects: [],
  actions: [{
    id: 'recover-project-demo-api',
    type: 'project',
    projectId: 'demo-api',
    title: 'Recover Demo API',
    summary: 'Project has missing services.',
    reason: 'missing-services',
    recoverable: true,
    command: ['docker', 'compose', '-p', 'demo-api', '-f', '/workspace/demo-api/compose.yaml', 'up', '-d'],
  }],
  commands: [{
    command: ['docker', 'compose', '-p', 'demo-api', '-f', '/workspace/demo-api/compose.yaml', 'up', '-d'],
  }],
  warnings: [],
  autoRecovery: {
    enabled: false,
    readOnlyBlocked: false,
    intervalMs: 60000,
    startDelayMs: 15000,
    started: false,
  },
};

function createResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

async function fakeFetch(rawPath, options = {}) {
  const requestPath = String(rawPath);
  fetchCalls.push(requestPath);
  fetchRequests.push({ path: requestPath, options });
  if (requestPath === '/api/auth/status') {
    return createResponse({
      enabled: true,
      hasUsers: true,
      readAuthRequired: false,
      bootstrapTokenRequired: false,
      session: { username: 'admin', role: 'admin' },
    });
  }
  if (requestPath === '/api/overview') {
    return createResponse(overviewPayload);
  }
  if (requestPath === '/api/recovery' && options.method === 'POST') {
    return createResponse({
      ...recoveryPayload,
      dryRun: false,
      results: [{
        id: 'recover-project-demo-api',
        projectId: 'demo-api',
        ok: true,
        command: ['docker', 'compose', '-p', 'demo-api', '-f', '/workspace/demo-api/compose.yaml', 'up', '-d'],
      }],
    });
  }
  if (requestPath === '/api/recovery') {
    return createResponse(recoveryPayload);
  }
  if (requestPath === '/api/settings/recovery') {
    return createResponse({
      autoRecovery: {
        ...recoveryPayload.autoRecovery,
        enabled: options.method === 'POST',
        source: options.method === 'POST' ? 'settings' : 'default',
      },
    });
  }
  if (requestPath.startsWith('/api/fs/directories')) {
    const parsed = new URL(requestPath, 'http://stackdesk.test');
    const requestedPath = parsed.searchParams.get('path');
    return createResponse(requestedPath === '/workspace/demo-api' ? directoriesDemoPayload : directoriesRootPayload);
  }
  if (requestPath === '/api/projects/discover') {
    return createResponse({
      root: '/workspace',
      projects: [
        { path: '/workspace/new-api', relativePath: 'new-api', name: 'new-api', composeFile: 'compose.yaml', state: 'running', containers: { running: 1, total: 1 }, ports: [3009], registeredProjectId: null },
        { path: '/workspace/demo-api', relativePath: 'demo-api', name: 'demo-api', composeFile: 'compose.yaml', state: 'running', containers: { running: 3, total: 3 }, ports: [], registeredProjectId: 'demo-api' },
      ],
      outside: [],
      truncated: false,
      docker: { ok: true, error: null },
    });
  }
  if (requestPath === '/api/projects/scan?path=%2Fworkspace%2Fnew-api') {
    return createResponse(scanPayload);
  }
  if (requestPath === '/api/projects/preview?path=%2Fworkspace%2Fnew-api&mode=traefik&start=1') {
    return createResponse(onboardingPreviewPayload);
  }
  if (requestPath === '/api/doctor') {
    return createResponse(doctorPayload);
  }
  if (requestPath === '/api/projects/demo-api/recover') {
    if ((options.method ?? 'GET') !== 'POST') {
      return createResponse({ error: 'Recovery must use POST' }, 405);
    }
    return createResponse({
      ...recoveryPayload,
      dryRun: false,
      results: [{
        id: 'recover-project-demo-api',
        projectId: 'demo-api',
        ok: true,
        command: ['docker', 'compose', '-p', 'demo-api', '-f', '/workspace/demo-api/compose.yaml', 'up', '-d'],
      }],
    });
  }
  if (requestPath === '/api/projects/demo-api/backups?limit=8') {
    return createResponse(backupPayload);
  }
  if (requestPath === '/api/projects/demo-api/logs?tail=220') {
    return createResponse(logsPayload);
  }
  if (requestPath === '/api/projects/demo-api/activity?limit=30') {
    return createResponse(activityPayload);
  }
  if (requestPath === '/api/projects/demo-api/switch-preview?mode=localhost&start=0') {
    return createResponse(switchPreviewPayload);
  }
  if (requestPath === '/api/projects/demo-api/switch-preview?mode=localhost&start=1') {
    return createResponse(switchStartPreviewPayload);
  }
  if (requestPath === '/api/projects/demo-api/switch-preview?mode=traefik&start=0') {
    return createResponse({
      ...switchPreviewPayload,
      commands: [],
      writes: switchPreviewPayload.writes.map((write) => ({
        ...write,
        relativePath: write.relativePath.replace('compose.localhost.yaml', 'compose.traefik.yaml'),
      })),
      planDigest: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    });
  }
  if (requestPath === '/api/projects/demo-api/switch-preview?mode=traefik&start=1') {
    return createResponse({
      ...switchStartPreviewPayload,
      writes: switchStartPreviewPayload.writes.map((write) => ({
        ...write,
        relativePath: write.relativePath.replace('compose.localhost.yaml', 'compose.traefik.yaml'),
      })),
      planDigest: '2222222222222222222222222222222222222222222222222222222222222222',
    });
  }
  if (requestPath === '/api/projects/demo-api/verify') {
    if ((options.method ?? 'GET') !== 'POST') {
      return createResponse({ error: 'Verification must use POST' }, 405);
    }
    verifyCallCount += 1;
    return createResponse(verifyCallCount === 1 ? skippedVerifyPayload : failedVerifyPayload);
  }
  return createResponse({ error: `Unexpected request: ${requestPath}` }, 404);
}

async function settle() {
  for (let index = 0; index < 5; index += 1) {
    await waitImmediate();
  }
}

const document = createDocument();
const window = {
  clearInterval() {},
  location: { href: 'http://stackdesk.test/', pathname: '/', search: '', hash: '' },
  history: {
    replaceState(_state, _title, nextPath) {
      const nextUrl = new URL(nextPath, 'http://stackdesk.test');
      window.location.href = nextUrl.href;
      window.location.pathname = nextUrl.pathname;
      window.location.search = nextUrl.search;
      window.location.hash = nextUrl.hash;
    },
  },
  prompt() {
    throw new Error('Write token prompt should not be reached in read-only interaction evidence.');
  },
  confirm() {
    return true;
  },
  setInterval() {
    return 1;
  },
  setTimeout() {
    return 1;
  },
};

const context = vm.createContext({
  console,
  navigator: { language: 'es-ES' },
  document,
  fetch: fakeFetch,
  window,
  URL,
  URLSearchParams,
  clearInterval: window.clearInterval,
  setInterval: window.setInterval,
  setTimeout: window.setTimeout,
  sessionStorage: {
    getItem() { return null; },
    removeItem() {},
    setItem() {},
  },
});

vm.runInContext(fs.readFileSync(i18nPath, 'utf8'), context, { filename: 'dev-portal/public/i18n.js' });
vm.runInContext(fs.readFileSync(appPath, 'utf8'), context, {
  filename: 'dev-portal/public/app.js',
});
await settle();

async function runLockedBootEvidence() {
  const lockedFetchCalls = [];
  const lockedDocument = createDocument();
  const lockedWindow = {
    clearInterval() {},
    location: { href: 'http://stackdesk.test/', pathname: '/', search: '', hash: '' },
    history: {
      replaceState(_state, _title, nextPath) {
        const nextUrl = new URL(nextPath, 'http://stackdesk.test');
        lockedWindow.location.href = nextUrl.href;
        lockedWindow.location.pathname = nextUrl.pathname;
        lockedWindow.location.search = nextUrl.search;
        lockedWindow.location.hash = nextUrl.hash;
      },
    },
    prompt() {
      throw new Error('Locked boot should not ask for the emergency token automatically.');
    },
    setInterval() {
      return 1;
    },
    setTimeout() {
      return 1;
    },
  };
  async function lockedFetch(rawPath) {
    const requestPath = String(rawPath);
    lockedFetchCalls.push(requestPath);
    if (requestPath === '/api/auth/status') {
      return createResponse({
        enabled: true,
        hasUsers: true,
        readAuthRequired: true,
        bootstrapTokenRequired: true,
        session: null,
      });
    }
    if (requestPath === '/api/overview' || requestPath === '/api/recovery') {
      return createResponse({ error: 'Portal login or local token is required' }, 401);
    }
    return createResponse({ error: `Unexpected locked request: ${requestPath}` }, 404);
  }
  const lockedContext = vm.createContext({
    console,
    navigator: { language: 'es-ES' },
    document: lockedDocument,
    fetch: lockedFetch,
    window: lockedWindow,
    URL,
    URLSearchParams,
    clearInterval: lockedWindow.clearInterval,
    setInterval: lockedWindow.setInterval,
    setTimeout: lockedWindow.setTimeout,
    sessionStorage: {
      getItem() { return null; },
      removeItem() {},
      setItem() {},
    },
  });
  vm.runInContext(fs.readFileSync(i18nPath, 'utf8'), lockedContext, { filename: 'dev-portal/public/i18n.js' });
  vm.runInContext(fs.readFileSync(appPath, 'utf8'), lockedContext, {
    filename: 'dev-portal/public/app.js',
  });
  await settle();
  const lockedProjects = lockedDocument.elements.get('projects').innerHTML;
  const lockedSummary = lockedDocument.elements.get('summary').innerHTML;
  const lockedAttention = lockedDocument.elements.get('attention-rail').innerHTML;
  check('locked boot does not fetch overview before authentication', !lockedFetchCalls.includes('/api/overview') && !lockedFetchCalls.includes('/api/recovery'), {
    calls: [...lockedFetchCalls],
  });
  check('locked boot opens login and hides inventory data', lockedDocument.elements.get('auth-dialog').open === true
    && lockedProjects.includes('Inventario protegido')
    && lockedSummary.includes('Bloqueado')
    && lockedAttention.includes('Datos ocultos')
    && !lockedProjects.includes('Demo API')
    && !lockedProjects.includes('contract-api')
    && !lockedAttention.includes(':8088'), {
    projects: lockedProjects,
  });
}

await runLockedBootEvidence();

async function runLogoutEvidence() {
  const logoutFetchCalls = [];
  const logoutDocument = createDocument();
  const logoutWindow = {
    clearInterval() {},
    location: { href: 'http://stackdesk.test/', pathname: '/', search: '', hash: '' },
    history: {
      replaceState(_state, _title, nextPath) {
        const nextUrl = new URL(nextPath, 'http://stackdesk.test');
        logoutWindow.location.href = nextUrl.href;
        logoutWindow.location.pathname = nextUrl.pathname;
        logoutWindow.location.search = nextUrl.search;
        logoutWindow.location.hash = nextUrl.hash;
      },
    },
    prompt() {
      throw new Error('Logout flow should use the normal login dialog, not the emergency token prompt.');
    },
    setInterval() {
      return 1;
    },
    setTimeout() {
      return 1;
    },
  };
  let session = { username: 'admin', role: 'admin' };
  async function logoutFetch(rawPath, options = {}) {
    const requestPath = String(rawPath);
    logoutFetchCalls.push(requestPath);
    if (requestPath === '/api/auth/status') {
      return createResponse({
        enabled: true,
        hasUsers: true,
        readAuthRequired: true,
        bootstrapTokenRequired: true,
        session,
      });
    }
    if (requestPath === '/api/auth/logout' && options.method === 'POST') {
      session = null;
      return createResponse({ ok: true });
    }
    if (requestPath === '/api/overview') {
      return session ? createResponse(overviewPayload) : createResponse({ error: 'Portal login or local token is required' }, 401);
    }
    if (requestPath === '/api/recovery') {
      return session ? createResponse(recoveryPayload) : createResponse({ error: 'Portal login or local token is required' }, 401);
    }
    return createResponse({ error: `Unexpected logout request: ${requestPath}` }, 404);
  }
  const logoutContext = vm.createContext({
    console,
    navigator: { language: 'es-ES' },
    document: logoutDocument,
    fetch: logoutFetch,
    window: logoutWindow,
    URL,
    URLSearchParams,
    clearInterval: logoutWindow.clearInterval,
    setInterval: logoutWindow.setInterval,
    setTimeout: logoutWindow.setTimeout,
    sessionStorage: {
      getItem() { return null; },
      removeItem() {},
      setItem() {},
    },
  });
  vm.runInContext(fs.readFileSync(i18nPath, 'utf8'), logoutContext, { filename: 'dev-portal/public/i18n.js' });
  vm.runInContext(fs.readFileSync(appPath, 'utf8'), logoutContext, {
    filename: 'dev-portal/public/app.js',
  });
  await settle();
  const sessionButton = logoutDocument.elements.get('session-lock');
  check('authenticated session button names user and role without duplication', sessionButton.textContent === 'admin · rol admin', {
    label: sessionButton.textContent,
  });
  await sessionButton.dispatch('click');
  await settle();
  const sessionDialog = logoutDocument.elements.get('session-dialog');
  check('session chip opens account options without logging out', sessionDialog.open === true
    && logoutDocument.elements.get('session-title').textContent === 'Cuenta local'
    && logoutDocument.elements.get('session-meta').innerHTML.includes('admin')
    && !logoutFetchCalls.includes('/api/auth/logout')
    && logoutDocument.elements.get('projects').innerHTML.includes('Demo API'), {
    calls: [...logoutFetchCalls],
    title: logoutDocument.elements.get('session-title').textContent,
  });
  await logoutDocument.elements.get('session-logout').dispatch('click');
  await settle();
  const lockedProjects = logoutDocument.elements.get('projects').innerHTML;
  check('explicit logout returns to required login and hides inventory', logoutDocument.elements.get('auth-dialog').open === true
    && logoutDocument.elements.get('auth-cancel').hidden === true
    && lockedProjects.includes('Inventario protegido')
    && !lockedProjects.includes('Demo API')
    && logoutFetchCalls.includes('/api/auth/logout'), {
    calls: [...logoutFetchCalls],
    projects: lockedProjects,
  });
}

await runLogoutEvidence();

async function runTokenReadEvidence() {
  const tokenFetchRequests = [];
  const tokenDocument = createDocument();
  const tokenWindow = {
    clearInterval() {},
    location: { href: 'http://stackdesk.test/', pathname: '/', search: '', hash: '' },
    history: {
      replaceState(_state, _title, nextPath) {
        const nextUrl = new URL(nextPath, 'http://stackdesk.test');
        tokenWindow.location.href = nextUrl.href;
        tokenWindow.location.pathname = nextUrl.pathname;
        tokenWindow.location.search = nextUrl.search;
        tokenWindow.location.hash = nextUrl.hash;
      },
    },
    prompt() {
      throw new Error('Stored token read flow should not prompt.');
    },
    setInterval() {
      return 1;
    },
    setTimeout() {
      return 1;
    },
  };
  async function tokenFetch(rawPath, options = {}) {
    const requestPath = String(rawPath);
    tokenFetchRequests.push({ path: requestPath, options });
    if (requestPath === '/api/auth/status') {
      return createResponse({
        enabled: true,
        hasUsers: true,
        readAuthRequired: true,
        bootstrapTokenRequired: true,
        session: null,
      });
    }
    if (requestPath === '/api/overview') {
      return options.headers?.['X-StackDesk-Write-Token'] === 'local-token'
        ? createResponse(overviewPayload)
        : createResponse({ error: 'Portal login or local token is required' }, 401);
    }
    if (requestPath === '/api/recovery') {
      return options.headers?.['X-StackDesk-Write-Token'] === 'local-token'
        ? createResponse(recoveryPayload)
        : createResponse({ error: 'Portal login or local token is required' }, 401);
    }
    return createResponse({ error: `Unexpected token request: ${requestPath}` }, 404);
  }
  const tokenContext = vm.createContext({
    console,
    navigator: { language: 'es-ES' },
    document: tokenDocument,
    fetch: tokenFetch,
    window: tokenWindow,
    URL,
    URLSearchParams,
    clearInterval: tokenWindow.clearInterval,
    setInterval: tokenWindow.setInterval,
    setTimeout: tokenWindow.setTimeout,
    sessionStorage: {
      getItem(name) { return name === 'stackdesk.writeToken' ? 'local-token' : null; },
      removeItem() {},
      setItem() {},
    },
  });
  vm.runInContext(fs.readFileSync(i18nPath, 'utf8'), tokenContext, { filename: 'dev-portal/public/i18n.js' });
  vm.runInContext(fs.readFileSync(appPath, 'utf8'), tokenContext, {
    filename: 'dev-portal/public/app.js',
  });
  await settle();
  const overviewRequest = tokenFetchRequests.find((request) => request.path === '/api/overview');
  check('stored emergency token is sent on protected read APIs', overviewRequest?.options?.headers?.['X-StackDesk-Write-Token'] === 'local-token'
    && tokenDocument.elements.get('auth-dialog').open === false
    && tokenDocument.elements.get('projects').innerHTML.includes('Demo API'), {
    requests: tokenFetchRequests.map((request) => ({
      path: request.path,
      hasToken: Boolean(request.options?.headers?.['X-StackDesk-Write-Token']),
    })),
  });
}

await runTokenReadEvidence();

const systemPanel = document.elements.get('system-panel');
const projectsEl = document.elements.get('projects');
const detailDialog = document.elements.get('detail-dialog');
const detailTitle = document.elements.get('detail-title');
const detailSubtitle = document.elements.get('detail-subtitle');
const detailBody = document.elements.get('detail-body');
const refreshEl = document.elements.get('refresh');
const folderDialog = document.elements.get('folder-dialog');
const folderBody = document.elements.get('folder-body');
const scanPathInput = document.elements.get('scan-path');
const scanClearButton = document.elements.get('scan-clear');
const glossaryButton = document.elements.get('glossary');

function closeDetailIfOpen() {
  if (detailDialog.open) {
    detailDialog.close();
  }
}

check('portal boot loads overview', fetchCalls.includes('/api/overview'), { calls: [...fetchCalls] });
check('workspace health is lazy on boot', !fetchCalls.includes('/api/doctor'), { calls: [...fetchCalls] });
check('workspace health starts idle', systemPanel.innerHTML.includes('Diagnostico') && systemPanel.innerHTML.includes('Sin ejecutar'));
check('recovery center shows manual auto-recovery default', systemPanel.innerHTML.includes('Auto manual') && systemPanel.innerHTML.includes('Autorecuperacion desactivada'));
check('external Docker published ports are visible', systemPanel.innerHTML.includes('Puertos Docker externos') && systemPanel.innerHTML.includes(':8088') && systemPanel.innerHTML.includes('legacy-web/web'));
check('project list is the default operational view', projectsEl.innerHTML.includes('role="table"') && projectsEl.innerHTML.includes('Lista operativa de proyectos') && projectsEl.innerHTML.includes('aria-label="Logs de Demo API"') && projectsEl.innerHTML.includes('aria-label="Detalle de Demo API"') && projectsEl.innerHTML.includes('cell-label'));
document.elements.get('project-search').value = 'demo';
await document.elements.get('project-search').dispatch('input');
check('project filters render an active summary chip', document.elements.get('project-count').innerHTML.includes('filter-summary') && document.elements.get('project-count').innerHTML.includes('Busqueda: demo'));
document.elements.get('project-search').value = '';
await document.elements.get('project-search').dispatch('input');
await document.elements.get('project-view-toggle').dispatch('click');
check('project cards stay available as secondary view', projectsEl.innerHTML.includes('project-card-summary') && projectsEl.innerHTML.includes('1 copias') && projectsEl.innerHTML.includes('project-insights') && projectsEl.innerHTML.includes('aria-labelledby="project-title-demo-api"'));
check('project card keeps destructive actions out of the primary surface', projectsEl.innerHTML.includes('aria-label="Logs de Demo API"') && projectsEl.innerHTML.includes('aria-label="Detalle y acciones de Demo API"') && !projectsEl.innerHTML.includes('>Parar</button>') && !projectsEl.innerHTML.includes('>Reiniciar</button>'));

const autoRecoveryConfigButton = renderedSystemButton(systemPanel, 'recovery-config', 'Configurar auto');
check('recovery center exposes UI auto-recovery configuration', Boolean(autoRecoveryConfigButton), {
  action: 'recovery-config',
});
check('action center exposes a full attention view', Boolean(renderedSystemButton(systemPanel, 'action-center', 'Ver todo')) && systemPanel.innerHTML.includes('Recovery') && systemPanel.innerHTML.includes('Recuperar'));
if (autoRecoveryConfigButton) {
  await systemPanel.dispatch('click', {
    target: autoRecoveryConfigButton,
  });
  await settle();
}
check('auto-recovery configuration opens from Recovery Center', detailDialog.open === true && detailTitle.textContent === 'Autorecuperacion' && detailSubtitle.textContent.includes('Modo manual') && detailBody.innerHTML.includes('data-system-form="auto-recovery"') && detailBody.innerHTML.includes('Intervalo (segundos)'));
closeDetailIfOpen();

const workspaceRecoveryButton = renderedSystemButton(systemPanel, 'recovery-run', 'Recuperar workspace');
check('workspace recovery opens through explicit preview action', Boolean(workspaceRecoveryButton), {
  action: 'recovery-run',
});
const recoveryPostsBeforePreview = fetchRequests.filter((request) => request.path === '/api/recovery' && request.options?.method === 'POST').length;
if (workspaceRecoveryButton) {
  await systemPanel.dispatch('click', {
    target: workspaceRecoveryButton,
  });
  await settle();
}
check('workspace recovery preview does not execute automatically', detailDialog.open === true && detailTitle.textContent === 'Preview recovery workspace' && detailBody.innerHTML.includes('Preview sin cambios') && detailBody.innerHTML.includes('docker compose -p demo-api') && fetchRequests.filter((request) => request.path === '/api/recovery' && request.options?.method === 'POST').length === recoveryPostsBeforePreview);
const workspaceRecoveryExecuteButton = renderedSystemButton(detailBody, 'recovery-execute', 'Ejecutar recovery');
check('workspace recovery preview exposes a clear execute button', Boolean(workspaceRecoveryExecuteButton), {
  action: 'recovery-execute',
});
if (workspaceRecoveryExecuteButton) {
  await detailBody.dispatch('click', {
    target: workspaceRecoveryExecuteButton,
  });
  await settle();
}
const workspaceRecoveryPost = fetchRequests.find((request) => request.path === '/api/recovery' && request.options?.method === 'POST');
check('workspace recovery execution uses explicit operational POST', Boolean(workspaceRecoveryPost) && detailTitle.textContent === 'Recovery ejecutado' && detailBody.innerHTML.includes('result-ok'), {
  request: workspaceRecoveryPost,
});
closeDetailIfOpen();

const projectRecoveryButton = renderedProjectButton(projectsEl, 'recover', 'demo-api', 'Recuperar');
check('project recovery also opens through preview action', Boolean(projectRecoveryButton), {
  action: 'recover',
  projectId: 'demo-api',
});
const projectRecoveryPostsBeforePreview = fetchRequests.filter((request) => request.path === '/api/projects/demo-api/recover').length;
if (projectRecoveryButton) {
  await projectsEl.dispatch('click', {
    target: projectRecoveryButton,
  });
  await settle();
}
check('project recovery preview is scoped and non-executing', detailDialog.open === true && detailTitle.textContent === 'Preview recovery: Demo API' && detailBody.innerHTML.includes('Recover Demo API') && fetchRequests.filter((request) => request.path === '/api/projects/demo-api/recover').length === projectRecoveryPostsBeforePreview);
const projectRecoveryExecuteButton = renderedProjectButton(detailBody, 'recover-execute', 'demo-api', 'Ejecutar recovery');
if (projectRecoveryExecuteButton) {
  await detailBody.dispatch('click', {
    target: projectRecoveryExecuteButton,
  });
  await settle();
}
const projectRecoveryPost = fetchRequests.find((request) => request.path === '/api/projects/demo-api/recover');
check('project recovery execution uses explicit project POST', Boolean(projectRecoveryPost) && projectRecoveryPost.options?.method === 'POST' && detailTitle.textContent === 'Recovery ejecutado: Demo API', {
  request: projectRecoveryPost,
});
closeDetailIfOpen();

await scanPathInput.dispatch('click');
await settle();
check('folder picker opens from empty path input', folderDialog.open === true && fetchCalls.some((call) => call.startsWith('/api/fs/directories?path=')), { calls: [...fetchCalls] });
check('folder picker highlights Compose candidates', folderBody.innerHTML.includes('demo-api') && folderBody.innerHTML.includes('compose') && folderBody.innerHTML.includes('.env') && folderBody.innerHTML.includes('data-candidate="true"'));
await folderBody.dispatch('click', {
  target: createFakeFolderButton('choose', '/workspace/demo-api'),
});
check('folder picker selection fills scan path', scanPathInput.value === '/workspace/demo-api' && folderDialog.open === false, {
  value: scanPathInput.value,
});

const listRowFor = (projectState) => vm.runInContext(`renderProjectListRow({ id: 'landing', name: 'Landing', recipe: 'generic-compose', activeMode: 'traefik', state: '${projectState}', urls: { traefik: 'http://landing.localhost' }, services: [] })`, context);
check('list row of a stopped project offers to start it, not to open it', listRowFor('stopped').includes('data-action="start"') && !listRowFor('stopped').includes('>Abrir</a>'), { html: listRowFor('stopped') });
check('list row of a running project offers to open it', listRowFor('running').includes('>Abrir</a>'), { html: listRowFor('running') });
vm.runInContext("setView('add', { silent: true })", context);
await settle();
const discoveryHtml = document.elements.get('discovery').innerHTML;
check('add view lists unregistered projects found in the workspace', discoveryHtml.includes('data-discovery-path="/workspace/new-api"') && discoveryHtml.includes(':3009'), { discoveryHtml });
check('add view leaves out projects already registered', !discoveryHtml.includes('data-discovery-path="/workspace/demo-api"'), { discoveryHtml });
scanPathInput.value = '/workspace/new-api';
await document.elements.get('scan-form').dispatch('submit');
await settle();
check('scan renders guided onboarding wizard with preview', document.elements.get('scan-actions').innerHTML.includes('onboarding-wizard') && document.elements.get('scan-actions').innerHTML.includes('Plan de onboarding') && document.elements.get('scan-actions').innerHTML.includes('Preparar y arrancar en Traefik'));
check('scan wizard keeps safe alternatives visible', document.elements.get('scan-actions').innerHTML.includes('Traefik HTTPS') && document.elements.get('scan-actions').innerHTML.includes('Registrar sin preparar') && document.elements.get('scan-actions').innerHTML.includes('Ver JSON'));

scanPathInput.value = '/workspace/demo-api';
document.elements.get('scan-actions').innerHTML = '<section class="scan-shell">Preview</section>';
document.elements.get('scan-result').textContent = '{"preview":true}';
document.elements.get('scan-result').classList.remove('is-hidden');
window.location.href = 'http://stackdesk.test/?scan=%2Fworkspace%2Fdemo-api';
window.location.pathname = '/';
window.location.search = '?scan=%2Fworkspace%2Fdemo-api';
await scanClearButton.dispatch('click');
check('scan clear button resets preview input and query param', scanPathInput.value === '' && document.elements.get('scan-actions').innerHTML === '' && document.elements.get('scan-result').textContent === '' && document.elements.get('scan-result').classList.values.has('is-hidden') && window.location.search === '', {
  url: window.location.href,
});

await glossaryButton.dispatch('click');
await settle();
check('top glossary opens a human-readable reference', detailDialog.open === true && detailTitle.textContent === 'Glosario' && detailBody.innerHTML.includes('Estados') && detailBody.innerHTML.includes('Puertos Docker externos'));
closeDetailIfOpen();

const environmentButton = renderedSystemButton(systemPanel, 'environment-detail', 'Entorno');
check('environment detail action is available from infrastructure panel', Boolean(environmentButton), {
  action: 'environment-detail',
});

if (environmentButton) {
  await systemPanel.dispatch('click', {
    target: environmentButton,
  });
  await settle();
}

check('environment detail dialog opens', detailDialog.open === true && detailTitle.textContent === 'Entorno local');
check('environment detail shows runtime configuration', detailBody.innerHTML.includes('Workspace') && detailBody.innerHTML.includes('Portal') && detailBody.innerHTML.includes('Traefik') && detailBody.innerHTML.includes('Puertos Docker externos') && detailBody.innerHTML.includes(':8088') && detailBody.innerHTML.includes('Seguridad') && detailBody.innerHTML.includes('Operaciones') && detailBody.innerHTML.includes('Autorecuperacion') && detailBody.innerHTML.includes('StackDesk') && detailBody.innerHTML.includes('http://127.0.0.1:7777'));
check('environment detail explains local HTTPS trust command', detailBody.innerHTML.includes('HTTPS local') && detailBody.innerHTML.includes('./devctl tls trust') && detailBody.innerHTML.includes('macOS login keychain'));
check('environment detail marks diagnostic probes as pending before doctor runs', detailBody.innerHTML.includes('Sin ejecutar'));
check('environment detail keeps token value private and compacts token path', detailBody.innerHTML.includes('./.dev-workspace/portal-write-token') && !detailBody.innerHTML.includes('/workspace/.dev-workspace/portal-write-token') && !detailBody.innerHTML.includes('STACKDESK_SECRET_SENTINEL') && !detailBody.innerHTML.includes('super-secret'));
check('environment detail exposes simple local user management for admins', detailBody.innerHTML.includes('Usuarios locales') && detailBody.innerHTML.includes('admin') && detailBody.innerHTML.includes('operator') && detailBody.innerHTML.includes('Crear usuario') && !detailBody.innerHTML.includes('passwordHash'));
closeDetailIfOpen();

overviewPayload.system.portal.security.writeTokenFile = '/private/tmp/stackdesk-secret-token';
await refreshEl.dispatch('click');
await settle();

const redactedEnvironmentButton = renderedSystemButton(systemPanel, 'environment-detail', 'Entorno');
if (redactedEnvironmentButton) {
  await systemPanel.dispatch('click', {
    target: redactedEnvironmentButton,
  });
  await settle();
}

check('environment detail redacts off-workspace token file paths', detailBody.innerHTML.includes('Ruta externa oculta') && !detailBody.innerHTML.includes('/private/tmp') && !detailBody.innerHTML.includes('stackdesk-secret-token'));
closeDetailIfOpen();

overviewPayload.system.portal.security.writeTokenFile = '/workspace-secrets/portal-write-token';
await refreshEl.dispatch('click');
await settle();

const siblingEnvironmentButton = renderedSystemButton(systemPanel, 'environment-detail', 'Entorno');
if (siblingEnvironmentButton) {
  await systemPanel.dispatch('click', {
    target: siblingEnvironmentButton,
  });
  await settle();
}

check('environment detail treats workspace-prefix sibling paths as external', detailBody.innerHTML.includes('Ruta externa oculta') && !detailBody.innerHTML.includes('/workspace-secrets') && !detailBody.innerHTML.includes('portal-write-token'));
closeDetailIfOpen();

overviewPayload.system.portal.security.writeTokenFile = '/workspace/.dev-workspace/portal-write-token';

overviewPayload.projects[0].state = 'running';
overviewPayload.projects[0].serviceSummary = { total: 1, running: 1, stopped: 0, unhealthy: 0 };
overviewPayload.projects[0].services = [{
  service: 'api',
  name: 'demo-api-1',
  state: 'running',
  status: 'Up 1 minute',
  health: '',
  ports: '0.0.0.0:3000->3000/tcp',
  publishers: [{ url: '0.0.0.0', targetPort: 3000, publishedPort: 3000, protocol: 'tcp' }],
}];
overviewPayload.projects[0].hostPortExposure = {
  ok: false,
  expected: true,
  mode: 'traefik',
  state: 'direct-host-ports',
  count: 1,
  directHostPorts: [{ service: 'api', container: 'demo-api-1', host: '0.0.0.0', publishedPort: 3000, targetPort: 3000, protocol: 'tcp' }],
  truncated: 0,
};
await refreshEl.dispatch('click');
await settle();
check('traefik host-port exposure renders as contextual warning', projectsEl.innerHTML.includes('Puertos host activos') && projectsEl.innerHTML.includes('publicado directamente 0.0.0.0:3000') && systemPanel.innerHTML.includes('Puertos host activos'));

overviewPayload.projects[0].services[0].publishers[0].url = '127.0.0.1';
overviewPayload.projects[0].hostPortExposure.directHostPorts[0].host = '127.0.0.1';
await refreshEl.dispatch('click');
await settle();
check('loopback-only host-port exposure stays out of attention inbox', projectsEl.innerHTML.includes('fallback localhost') && projectsEl.innerHTML.includes('directo :3000') && !systemPanel.innerHTML.includes('Puertos host activos'));

overviewPayload.projects[0].state = 'stopped';
overviewPayload.projects[0].serviceSummary = { total: 0, running: 0, stopped: 0, unhealthy: 0 };
overviewPayload.projects[0].services = [];
delete overviewPayload.projects[0].hostPortExposure;
await refreshEl.dispatch('click');
await settle();

overviewPayload.projects[0].localhostPortConflicts = {
  ok: false,
  state: 'external-conflicts',
  count: 1,
  conflicts: [{
    source: 'docker',
    external: true,
    port: 3000,
    role: 'app',
    container: 'external-api-1',
    composeProject: 'external-api',
    service: 'api',
    image: 'node:22-alpine',
    host: '0.0.0.0',
    targetPort: 3000,
    protocol: 'tcp',
  }],
  usedPorts: [3000],
  skipped: false,
  truncated: 0,
};
await refreshEl.dispatch('click');
await settle();
check('external localhost port conflicts appear in project and attention surfaces', projectsEl.innerHTML.includes('Localhost ocupado') && projectsEl.innerHTML.includes(':3000') && systemPanel.innerHTML.includes('Localhost ocupado'));
overviewPayload.projects[0].localhostPortConflicts = {
  ok: true,
  state: 'clean',
  count: 0,
  conflicts: [],
  usedPorts: [],
  skipped: false,
  truncated: 0,
};
await refreshEl.dispatch('click');
await settle();

const doctorButton = renderedSystemButton(systemPanel, 'doctor', 'Comprobar');
check('workspace health renders check button', Boolean(doctorButton), {
  action: 'doctor',
});

if (doctorButton) {
  await systemPanel.dispatch('click', {
    target: doctorButton,
  });
  await settle();
}

check('doctor endpoint is called by system action', fetchCalls.includes('/api/doctor'), { calls: [...fetchCalls] });
check('warnings render as attention', systemPanel.innerHTML.includes('Revisar') && systemPanel.innerHTML.includes('Warnings') && systemPanel.innerHTML.includes('docker-network-web'));
check('portal doctor copy explains omitted host probes', systemPanel.innerHTML.includes('sin probes de puerto/DNS ni herramientas del host'));

const reportButton = renderedSystemButton(systemPanel, 'doctor-detail', 'Ver reporte');
check('doctor report action becomes available', Boolean(reportButton), {
  action: 'doctor-detail',
});

const showModalCallsBeforeDoctorDetail = detailDialog.showModalCalls;
if (reportButton) {
  await systemPanel.dispatch('click', {
    target: reportButton,
  });
  await settle();
}

check('doctor detail dialog opens', detailDialog.open === true && detailDialog.showModalCalls === showModalCallsBeforeDoctorDetail + 1);
check('doctor detail has workspace health title', detailTitle.textContent === 'Diagnostico');
check('doctor detail summarizes warning state', detailSubtitle.textContent.includes('0 errores') && detailSubtitle.textContent.includes('1 warnings'));
check('doctor detail shows host probe scope', detailBody.innerHTML.includes('Host probes') && detailBody.innerHTML.includes('Host tool probes') && detailBody.innerHTML.includes('Omitidos'));
check('doctor detail shows checks and next actions', detailBody.innerHTML.includes('Next actions') && detailBody.innerHTML.includes('Checks') && detailBody.innerHTML.includes('docker-network-web'));
closeDetailIfOpen();

const detailButton = renderedProjectButton(projectsEl, 'detail', 'demo-api', 'Detalle');
check('project detail button is rendered before backup fetch', Boolean(detailButton), {
  action: 'detail',
  projectId: 'demo-api',
});
check('backup history is lazy before detail opens', !fetchCalls.includes('/api/projects/demo-api/backups?limit=8') && !document.elements.has('backup-history'), {
  calls: [...fetchCalls],
});

if (detailButton) {
  await projectsEl.dispatch('click', {
    target: detailButton,
  });
  await settle();
}

const backupHistoryEl = document.elements.get('backup-history');
const backupRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/backups?limit=8');
check('project detail creates backup history container', Boolean(backupHistoryEl) && backupHistoryEl.dataset.projectId === 'demo-api');
check('backup history endpoint is called on detail open', Boolean(backupRequest), { calls: [...fetchCalls] });
check('backup history fetch is read-only', Boolean(backupRequest) && backupRequest.options?.method === 'GET' && !hasHeader(backupRequest.options?.headers, 'X-StackDesk-Write-Token') && !hasHeader(backupRequest.options?.headers, 'Authorization'), {
  request: backupRequest,
});
const activityEl = document.elements.get('project-activity');
const activityRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/activity?limit=30');
check('project activity endpoint is called on detail open', Boolean(activityRequest), { calls: [...fetchCalls] });
check('project activity renders audit timeline', Boolean(activityEl) && activityEl.innerHTML.includes('Verificacion HTTP') && activityEl.innerHTML.includes('admin') && activityEl.innerHTML.includes('Backup'));
check('project detail renders expanded insights', detailBody.innerHTML.includes('project-insights') && detailBody.innerHTML.includes('Sin contenedores'));
check('project detail compacts workspace paths', detailSubtitle.textContent.includes('./demo-api') && detailBody.innerHTML.includes('./demo-api') && !detailSubtitle.textContent.includes('/workspace/demo-api') && !detailBody.innerHTML.includes('/workspace/demo-api'));
check('project detail exposes safe unregister preview', detailBody.innerHTML.includes('Preview desregistrar') && detailBody.innerHTML.includes('No para contenedores') && detailBody.innerHTML.includes('no elimina volumenes Docker'));
check('backup history renders read-only metadata', backupHistoryEl?.innerHTML.includes('onboard') && backupHistoryEl.innerHTML.includes('.env') && backupHistoryEl.innerHTML.includes('.dev-workspace/backups/demo-api-onboard-20260516100500'));
check('backup history uses relative backup paths', backupPayload.backups[0].relativePath.startsWith('.dev-workspace/backups/') && !backupPayload.backups[0].relativePath.includes('..'));
check('backup history does not expose file contents or absolute paths', !backupHistoryEl?.innerHTML.includes('STACKDESK_SECRET_SENTINEL') && !backupHistoryEl?.innerHTML.includes('super-secret') && !backupHistoryEl?.innerHTML.includes('/workspace/') && !backupHistoryEl?.innerHTML.includes('/Users/') && !backupHistoryEl?.innerHTML.includes('/private/tmp/') && !backupHistoryEl?.innerHTML.includes('C:\\') && !backupHistoryEl?.innerHTML.toLowerCase().includes('password') && !backupHistoryEl?.innerHTML.toLowerCase().includes('token'));
check('demo users are clearly declared metadata', detailBody.innerHTML.includes('Solo son credenciales demo declaradas') && detailBody.innerHTML.includes('Referencia: seed:admin-password') && detailBody.innerHTML.includes('dev.project.yaml'));

const currentModePreviewButton = renderedProjectButton(detailBody, 'switch-traefik', 'demo-api', 'Preview Traefik');
check('current mode can still open a preview for repair/reapply', Boolean(currentModePreviewButton) && !currentModePreviewButton.renderedHtml.includes('disabled'), {
  action: 'switch-traefik',
  projectId: 'demo-api',
});

if (currentModePreviewButton) {
  await detailBody.dispatch('click', {
    target: currentModePreviewButton,
  });
  await settle();
}

const currentModePreviewRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/switch-preview?mode=traefik&start=0');
const currentModeStartPreviewRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/switch-preview?mode=traefik&start=1');
check('current mode preview endpoint is reachable', Boolean(currentModePreviewRequest) && currentModePreviewRequest.options?.method === 'GET', {
  request: currentModePreviewRequest,
});
check('current mode start preview endpoint is reachable', Boolean(currentModeStartPreviewRequest) && currentModeStartPreviewRequest.options?.method === 'GET', {
  request: currentModeStartPreviewRequest,
});
check('current mode preview explains reapply flow', detailBody.innerHTML.includes('antes de reaplicar traefik') && detailBody.innerHTML.includes('Reaplicar solo archivos') && detailBody.innerHTML.includes('Reaplicar y arrancar'));
closeDetailIfOpen();

const logsButton = renderedProjectButton(projectsEl, 'logs', 'demo-api', 'Logs');
check('logs action is available with project context', Boolean(logsButton), {
  action: 'logs',
  projectId: 'demo-api',
});

if (logsButton) {
  await projectsEl.dispatch('click', {
    target: logsButton,
  });
  await settle();
}

const logsRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/logs?tail=220');
check('logs endpoint is read-only', Boolean(logsRequest) && logsRequest.options?.method === 'GET' && !hasHeader(logsRequest.options?.headers, 'X-StackDesk-Write-Token'), {
  request: logsRequest,
});
check('logs dialog has a task-specific accessible title', detailTitle.textContent === 'Logs: Demo API' && detailBody.innerHTML.includes('focused-task') && detailBody.innerHTML.includes('listening on :3000'));
check('logs dialog exposes filtering controls', detailBody.innerHTML.includes('data-log-viewer="demo-api"') && detailBody.innerHTML.includes('data-log-control="service"') && detailBody.innerHTML.includes('data-log-control="level"') && detailBody.innerHTML.includes('data-log-control="q"') && detailBody.innerHTML.includes('error sample handled'));
closeDetailIfOpen();

const detailForSwitchButton = renderedProjectButton(projectsEl, 'detail', 'demo-api', 'Detalle');
if (detailForSwitchButton) {
  await projectsEl.dispatch('click', {
    target: detailForSwitchButton,
  });
  await settle();
}
const switchPreviewButton = renderedProjectButton(detailBody, 'switch-localhost', 'demo-api', 'Preview Localhost');
check('mode switch preview button is rendered in project detail', Boolean(switchPreviewButton), {
  action: 'switch-localhost',
  projectId: 'demo-api',
});

if (switchPreviewButton) {
  await detailBody.dispatch('click', {
    target: switchPreviewButton,
  });
  await settle();
}

const switchPreviewRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/switch-preview?mode=localhost&start=0');
const switchStartPreviewRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/switch-preview?mode=localhost&start=1');
check('mode switch preview endpoint is read-only', Boolean(switchPreviewRequest) && switchPreviewRequest.options?.method === 'GET' && !hasHeader(switchPreviewRequest.options?.headers, 'X-StackDesk-Write-Token') && !hasHeader(switchPreviewRequest.options?.headers, 'Authorization'), {
  request: switchPreviewRequest,
});
check('mode switch start preview endpoint is read-only', Boolean(switchStartPreviewRequest) && switchStartPreviewRequest.options?.method === 'GET' && !hasHeader(switchStartPreviewRequest.options?.headers, 'X-StackDesk-Write-Token') && !hasHeader(switchStartPreviewRequest.options?.headers, 'Authorization'), {
  request: switchStartPreviewRequest,
});
check('mode switch preview renders both apply options', detailBody.innerHTML.includes('Plan solo archivos') && detailBody.innerHTML.includes('Plan con arranque/recreacion') && detailBody.innerHTML.includes('./devctl switch demo-api --mode localhost --dry-run') && detailBody.innerHTML.includes('./devctl switch demo-api --mode localhost --dry-run --start') && detailBody.innerHTML.includes('Aplicar solo archivos') && detailBody.innerHTML.includes('Aplicar y arrancar') && detailBody.innerHTML.includes('disabled aria-disabled="true"') && detailBody.innerHTML.includes('Arranque bloqueado por conflictos localhost') && detailBody.innerHTML.includes('data-preview-digest="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"') && detailBody.innerHTML.includes('data-preview-digest="1111111111111111111111111111111111111111111111111111111111111111"') && detailBody.innerHTML.includes('Conflictos localhost') && detailBody.innerHTML.includes('proyecto other-api') && detailBody.innerHTML.includes('APP_URL=http://localhost:3000'));
check('mode switch preview does not post apply action automatically', !fetchRequests.some((request) => request.path === '/api/projects/demo-api/switch'), {
  requests: fetchRequests.filter((request) => request.path.includes('/switch')),
});
closeDetailIfOpen();

const verifyButton = renderedProjectButton(projectsEl, 'verify', 'demo-api', 'Verificar');
check('project verify button is available for insight refresh', Boolean(verifyButton), {
  action: 'verify',
  projectId: 'demo-api',
});

if (verifyButton) {
  await projectsEl.dispatch('click', {
    target: verifyButton,
  });
  await settle();
}

const verifyRequest = fetchRequests.find((request) => request.path === '/api/projects/demo-api/verify');
check('project verify uses explicit operational POST', Boolean(verifyRequest) && verifyRequest.options?.method === 'POST', {
  request: verifyRequest,
});
check('skipped verification stays out of attention inbox', projectsEl.innerHTML.includes('HTTP parcial') && !systemPanel.innerHTML.includes('HTTP parcial'));

const failedVerifyButton = renderedProjectButton(projectsEl, 'verify', 'demo-api', 'Verificar');
if (failedVerifyButton) {
  await projectsEl.dispatch('click', {
    target: failedVerifyButton,
  });
  await settle();
}

check('failed verification updates project insights', projectsEl.innerHTML.includes('HTTP con fallos') && projectsEl.innerHTML.includes('1/2 HTTP ok'));
check('failed verification updates attention inbox', systemPanel.innerHTML.includes('HTTP con fallos') && systemPanel.innerHTML.includes('Atencion'));
check('failed verification detail shows checks', detailTitle.textContent === 'Verificacion HTTP: Demo API' && detailBody.innerHTML.includes('focused-task') && detailBody.innerHTML.includes('Verificacion HTTP') && detailBody.innerHTML.includes('traefik') && detailBody.innerHTML.includes('503'));
closeDetailIfOpen();

overviewPayload.projects[0].activeMode = 'localhost';
await refreshEl.dispatch('click');
await settle();
check('stale verification evidence clears after mode changes', !projectsEl.innerHTML.includes('HTTP con fallos') && !systemPanel.innerHTML.includes('HTTP con fallos'));

const urlVerifyButton = renderedProjectButton(projectsEl, 'verify', 'demo-api', 'Verificar');
if (urlVerifyButton) {
  await projectsEl.dispatch('click', {
    target: urlVerifyButton,
  });
  await settle();
}

overviewPayload.projects[0].urls = {};
await refreshEl.dispatch('click');
await settle();
check('stale verification evidence clears after URL changes', !projectsEl.innerHTML.includes('HTTP con fallos') && !systemPanel.innerHTML.includes('HTTP con fallos'));
check('stopped projects without URLs do not show URL noise', !projectsEl.innerHTML.includes('Sin URL principal') && !systemPanel.innerHTML.includes('Sin URL principal'));

const stateVerifyButton = renderedProjectButton(projectsEl, 'verify', 'demo-api', 'Verificar');
if (stateVerifyButton) {
  await projectsEl.dispatch('click', {
    target: stateVerifyButton,
  });
  await settle();
}

overviewPayload.projects[0].state = 'running';
await refreshEl.dispatch('click');
await settle();
check('stale verification evidence clears after state changes', !projectsEl.innerHTML.includes('HTTP con fallos') && !systemPanel.innerHTML.includes('HTTP con fallos'));

const failures = checks.filter((item) => !item.ok);
const report = {
  ok: failures.length === 0,
  checkedAt: new Date().toISOString(),
  checks,
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);

if (failures.length) {
  process.exitCode = 1;
}
