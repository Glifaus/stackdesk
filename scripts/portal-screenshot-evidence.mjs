#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(repoRoot, 'dev-portal', 'public');
const outDir = path.join(repoRoot, 'docs', 'assets', 'screenshots');
const playwrightPackage = process.env.STACKDESK_PLAYWRIGHT_PACKAGE ?? 'playwright';
const chromePath = process.env.STACKDESK_PLAYWRIGHT_EXECUTABLE_PATH;
const require = createRequire(import.meta.url);
const { chromium } = loadPlaywright();
const { version } = JSON.parse(fsSync.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));

const overviewPayload = {
  summary: {
    state: 'running',
    root: '/workspace',
    totalProjects: 2,
    projectsByState: { running: 1, partial: 1 },
    services: { total: 6, running: 5, stopped: 1, unhealthy: 0 },
  },
  projects: [
    {
      id: 'demo-api',
      name: 'Demo API',
      type: 'docker-compose',
      recipe: 'node-api',
      state: 'running',
      activeMode: 'traefik',
      modeStrategy: 'compose-file-chain',
      modeStatus: { matches: true, reason: null },
      composeProject: 'demo-api',
      composeFile: 'compose.yaml',
      appService: 'api',
      path: '/workspace/demo-api',
      urls: {
        traefik: 'http://demo-api.localhost',
        localhost: 'http://localhost:3008',
      },
      services: [
        { service: 'api', name: 'demo-api-api-1', state: 'running', status: 'Up 4 minutes', health: 'healthy', ports: '' },
        { service: 'redis', name: 'demo-api-redis-1', state: 'running', status: 'Up 4 minutes', health: 'healthy', ports: '' },
        { service: 'worker', name: 'demo-api-worker-1', state: 'running', status: 'Up 4 minutes', health: '', ports: '' },
      ],
      serviceSummary: { total: 3, running: 3, stopped: 0, unhealthy: 0 },
      backupSummary: { count: 2, latestReason: 'onboard', latestAt: '2026-05-16T10:05:00.000Z' },
      demoUsers: [
        { role: 'Admin', email: 'admin@example.test', hasPassword: true, credentialRef: 'seed:admin-password', credentialSource: 'dev.project.yaml' },
        { role: 'Reviewer', email: 'reviewer@example.test', hasPassword: true, credentialRef: 'seed:reviewer-password', credentialSource: 'dev.project.yaml' },
      ],
    },
    {
      id: 'northwind-payments-edge-gateway-with-long-name',
      name: 'Northwind Payments Edge Gateway With Long Name',
      type: 'docker-compose',
      recipe: 'generic-compose',
      state: 'partial',
      activeMode: 'localhost',
      modeStrategy: 'compose-file-chain',
      modeStatus: { matches: true, reason: null },
      composeProject: 'northwind-payments-edge-gateway',
      composeFile: 'compose.yaml',
      appService: 'gateway',
      path: '/workspace/northwind/payments/edge/gateway',
      urls: {
        localhost: 'http://localhost:18443/api/v1/very/long/health/check/path/for/overflow-testing',
      },
      services: [
        { service: 'gateway', name: 'northwind-gateway-1', state: 'running', status: 'Up 3 minutes', health: '', ports: '0.0.0.0:18443->8080/tcp' },
        { service: 'postgres', name: 'northwind-postgres-1', state: 'running', status: 'Up 3 minutes', health: 'healthy', ports: '' },
        { service: 'worker-long-running-reconciliation-service', name: 'northwind-worker-1', state: 'exited', status: 'Exited (1) 20 seconds ago', health: '', ports: '' },
      ],
      serviceSummary: { total: 3, running: 2, stopped: 1, unhealthy: 0 },
      backupSummary: { count: 0, latestReason: null, latestAt: null },
      verificationSummary: { total: 1, ok: 0, skipped: 0, failed: 1, latestAt: '2026-05-16T10:20:00.000Z' },
      localhostPortConflicts: {
        ok: false,
        state: 'external-conflicts',
        count: 1,
        conflicts: [{ port: 18443, message: 'localhost:18443 is currently published by another container.' }],
      },
      demoUsers: [],
    },
  ],
  compactProjects: [
    {
      id: 'demo-api',
      name: 'Demo API',
      state: 'running',
      activeMode: 'traefik',
      urls: {
        traefik: 'http://demo-api.localhost',
        localhost: 'http://localhost:3008',
      },
    },
  ],
  system: {
    registry: { root: '/workspace', projectCount: 2 },
    traefik: {
      state: 'running',
      composeProject: 'stackdesk-traefik',
      composeFile: '/workspace/_infra/traefik/compose.yaml',
      network: { name: 'web', exists: true },
      urls: { dashboard: 'http://traefik.localhost/dashboard/' },
      serviceSummary: { total: 1, running: 1, stopped: 0, unhealthy: 0 },
    },
    portal: {
      id: 'dev-portal',
      name: 'StackDesk',
      packageName: 'stackdesk',
      version,
      state: 'running',
      uptimeSeconds: 42,
      urls: { traefik: 'http://stackdesk.localhost', fallback: 'http://127.0.0.1:7777' },
      process: { pid: 7, host: '127.0.0.1', port: 7777 },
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
          source: 'default',
          started: false,
        },
      },
    },
    docker: {
      externalPublishedPorts: {
        ok: true,
        count: 6,
        ports: [{
          host: '0.0.0.0',
          publishedPort: 19080,
          targetPort: 80,
          protocol: 'tcp',
          container: 'legacy-crm-app-1',
          composeProject: 'legacy-crm',
          service: 'app',
          image: 'legacy-crm:local',
        }, {
          host: '127.0.0.1',
          publishedPort: 7777,
          targetPort: 7777,
          protocol: 'tcp',
          container: 'stackdesk',
          composeProject: 'stackdesk',
          service: 'dev-portal',
          image: 'stackdesk:local',
        }, {
          host: '0.0.0.0',
          publishedPort: 8091,
          targetPort: 80,
          protocol: 'tcp',
          container: 'metrics-app-1',
          composeProject: 'metrics',
          service: 'app',
          image: 'metrics:local',
        }, {
          host: '0.0.0.0',
          publishedPort: 55432,
          targetPort: 5432,
          protocol: 'tcp',
          container: 'metrics-postgres-1',
          composeProject: 'metrics',
          service: 'postgres',
          image: 'postgres:16',
        }],
        truncated: 2,
      },
    },
    recipes: [
      { id: 'generic-compose', name: 'Generic Docker Compose' },
      { id: 'node-api', name: 'Node API' },
      { id: 'python-api', name: 'Python API' },
      { id: 'go-api', name: 'Go API' },
    ],
  },
  events: [],
};

const backupPayload = {
  projectId: 'demo-api',
  count: 2,
  backups: [
    {
      reason: 'onboard',
      createdAt: '2026-05-16T10:05:00.000Z',
      relativePath: '.dev-workspace/backups/demo-api-onboard-20260516100500',
      files: [
        { relativePath: '.env', bytes: 1220, sha256: 'b'.repeat(64) },
        { relativePath: 'compose.modes/compose.traefik.yaml', bytes: 1640, sha256: 'c'.repeat(64) },
      ],
    },
    {
      reason: 'switch',
      createdAt: '2026-05-16T10:12:00.000Z',
      relativePath: '.dev-workspace/backups/demo-api-switch-20260516101200',
      files: [
        { relativePath: 'dev.project.yaml', bytes: 740, sha256: 'd'.repeat(64) },
      ],
    },
  ],
  truncated: 0,
};

const logsPayload = {
  projectId: 'demo-api',
  service: null,
  tail: 220,
  stdout: [
    'demo-api-api-1  | StackDesk sample API listening on :3000',
    'demo-api-api-1  | GET /health 200 4ms',
    'demo-api-worker-1 | queue:default processed onboarding-preview',
    'demo-api-api-1  | GET /users/demo 200 3ms',
  ].join('\n'),
  stderr: '',
};

const activityPayload = {
  projectId: 'demo-api',
  events: [{
    id: 1,
    at: '2026-05-16T10:12:00.000Z',
    type: 'project.verify',
    label: 'HTTP verification',
    actor: { username: 'admin', role: 'admin' },
    result: '2/2 ok',
    durationMs: 38,
    details: {},
  }],
  truncated: 0,
};

const recoveryPayload = {
  schemaVersion: 1,
  dryRun: true,
  command: 'recover',
  summary: {
    actionCount: 0,
    recoverableCount: 0,
    projectCount: 1,
    commandCount: 0,
    ready: true,
  },
  risk: 'low',
  ready: true,
  traefik: { state: 'running' },
  projects: [],
  actions: [],
  commands: [],
  warnings: [],
  autoRecovery: overviewPayload.system.portal.operations.autoRecovery,
};

// A believable workspace for the README. The payload above stresses the layout instead.
const showcasePayload = {
  ...overviewPayload,
  summary: {
    state: 'running',
    root: '/workspace',
    totalProjects: 5,
    projectsByState: { running: 3, partial: 1, stopped: 1 },
    services: { total: 14, running: 10, stopped: 4, unhealthy: 0 },
  },
  projects: [
    showcaseProject('shop-web', 'Shop Web', 'node-vite', ['web', 'mailpit'], { port: 5173 }),
    {
      ...overviewPayload.projects[0],
      verificationSummary: { total: 2, ok: 2, skipped: 0, failed: 0, latestAt: new Date().toISOString() },
      backupSummary: { count: 2, latestReason: 'onboard', latestAt: new Date().toISOString() },
    },
    showcaseProject('customer-portal', 'Customer Portal', 'laravel-sail', ['laravel.test', 'mysql', 'redis'], { port: 8010 }),
    showcaseProject('reports', 'Reports', 'python-api', ['api', 'postgres', 'worker'], { port: 8020, stopped: ['worker'] }),
    showcaseProject('landing', 'Landing', 'generic-compose', ['web', 'cms', 'db'], { port: 8030, stopped: ['web', 'cms', 'db'] }),
  ],
  compactProjects: [],
};
showcasePayload.system = {
  ...overviewPayload.system,
  registry: { root: '/workspace', projectCount: showcasePayload.projects.length },
  docker: {
    externalPublishedPorts: {
      ok: true,
      count: 2,
      ports: overviewPayload.system.docker.externalPublishedPorts.ports.filter((port) => port.composeProject !== 'stackdesk').slice(0, 2),
      truncated: 0,
    },
  },
};

const discoveryPayload = {
  root: '/workspace',
  projects: [
    discoveredProject('clients/acme-shop', 'running', [8080, 3307]),
    discoveredProject('clients/northwind-api', 'running', [3001]),
    discoveredProject('labs/search-poc', 'partial', [9200]),
    discoveredProject('internal/wiki', 'stopped', []),
    discoveredProject('internal/metrics', 'running', [3005]),
    discoveredProject('blog', 'stopped', []),
  ],
  outside: [],
  truncated: false,
  docker: { ok: true, error: null },
};
let activeOverview = overviewPayload;

function showcaseProject(id, name, recipe, services, { port, stopped = [] }) {
  const running = services.length - stopped.length;
  return {
    id,
    name,
    type: 'docker-compose',
    recipe,
    state: running === 0 ? 'stopped' : running < services.length ? 'partial' : 'running',
    activeMode: 'traefik',
    modeStrategy: 'compose-file-chain',
    modeStatus: { matches: true, reason: null },
    composeProject: id,
    composeFile: 'compose.yaml',
    appService: services[0],
    path: `/workspace/${id}`,
    urls: { traefik: `http://${id}.localhost`, localhost: `http://localhost:${port}` },
    services: services.map((service) => ({
      service,
      name: `${id}-${service}-1`,
      state: stopped.includes(service) ? 'exited' : 'running',
      status: stopped.includes(service) ? 'Exited (0) 2 hours ago' : 'Up 2 hours',
      health: '',
      ports: '',
    })),
    serviceSummary: { total: services.length, running, stopped: stopped.length, unhealthy: 0 },
    backupSummary: { count: 1, latestReason: 'onboard', latestAt: new Date().toISOString() },
    verificationSummary: running === 0 ? null : { total: 1, ok: 1, skipped: 0, failed: 0, latestAt: new Date().toISOString() },
    demoUsers: [],
  };
}

function discoveredProject(relativePath, state, ports) {
  const name = relativePath.split('/').at(-1);
  return {
    path: `/workspace/${relativePath}`,
    relativePath,
    name,
    composeFile: 'compose.yaml',
    composeProject: name,
    state,
    containers: { running: state === 'stopped' ? 0 : 1, total: 2 },
    ports,
    registeredProjectId: null,
  };
}

const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
]);

function loadPlaywright() {
  try {
    return require(playwrightPackage);
  } catch (error) {
    throw new Error([
      `Unable to load ${playwrightPackage}.`,
      'Run pnpm install --frozen-lockfile, then install the screenshot browser with pnpm exec playwright install chromium.',
      'You can still point STACKDESK_PLAYWRIGHT_PACKAGE at another installed Playwright package when maintaining screenshots from a shared toolchain.',
      'Example:',
      '  pnpm exec playwright install chromium',
      '  pnpm run portal:screenshots',
      '',
      error.message,
    ].join('\n'));
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/api/overview') {
      sendJson(response, activeOverview);
      return;
    }
    if (url.pathname === '/api/auth/status') {
      sendJson(response, overviewPayload.system.portal.auth ?? {
        enabled: true,
        hasUsers: true,
        readAuthRequired: true,
        bootstrapTokenRequired: true,
        session: { username: 'admin', role: 'admin' },
      });
      return;
    }
    if (url.pathname === '/api/projects/discover') {
      sendJson(response, discoveryPayload);
      return;
    }
    if (url.pathname === '/api/recovery') {
      sendJson(response, recoveryPayload);
      return;
    }
    if (url.pathname === '/api/projects/demo-api/backups') {
      sendJson(response, backupPayload);
      return;
    }
    if (url.pathname === '/api/projects/demo-api/logs') {
      sendJson(response, logsPayload);
      return;
    }
    if (url.pathname === '/api/projects/demo-api/activity') {
      sendJson(response, activityPayload);
      return;
    }

    const safePath = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = path.resolve(publicDir, `.${safePath}`);
    const relativePath = path.relative(publicDir, filePath);
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      sendText(response, 403, 'Forbidden');
      return;
    }
    if (!fsSync.existsSync(filePath) || fsSync.statSync(filePath).isDirectory()) {
      sendText(response, 404, 'Not found');
      return;
    }

    const body = await fs.readFile(filePath);
    response.writeHead(200, { 'content-type': mimeTypes.get(path.extname(filePath)) ?? 'application/octet-stream' });
    response.end(body);
  } catch (error) {
    sendText(response, 500, error.stack ?? error.message);
  }
});

function listen() {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function sendJson(response, payload) {
  response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(payload));
}

function sendText(response, status, text) {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  response.end(text);
}

async function ensureSafe(page, label) {
  const text = await page.locator('body').innerText();
  const forbidden = [
    'STACKDESK_SECRET_SENTINEL',
    'super-secret',
    '/Users/',
    '/private/tmp',
    '/workspace/demo-api',
    '/workspace/.dev-workspace/portal-write-token',
  ];
  const leaked = forbidden.find((item) => text.includes(item));
  if (leaked) {
    throw new Error(`${label} leaks forbidden text: ${leaked}`);
  }
}

async function assertNoHorizontalOverflow(page, label) {
  const result = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - viewportWidth;
    const offenders = Array.from(document.body.querySelectorAll('*'))
      .filter((node) => {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
        const rect = node.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) {
          return false;
        }
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
          return false;
        }
        return rect.right > viewportWidth + 2 || rect.left < -2;
      })
      .slice(0, 5)
      .map((node) => {
        const rect = node.getBoundingClientRect();
        const classes = typeof node.className === 'string' && node.className.trim()
          ? `.${node.className.trim().split(/\s+/u).slice(0, 3).join('.')}`
          : '';
        return {
          selector: `${node.tagName.toLowerCase()}${classes}`,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        };
      });
    return { overflow: Math.round(overflow), offenders };
  });

  if (result.overflow > 2 && result.offenders.length) {
    throw new Error(`${label} has horizontal overflow: ${JSON.stringify(result)}`);
  }
}

async function assertActivePanelBelowStickyHeader(page, label) {
  const result = await page.evaluate(() => {
    if (document.querySelector('dialog[open]')) {
      return { covered: false, skipped: 'dialog-open' };
    }
    const topbar = document.querySelector('.topbar');
    const panel = document.querySelector('.view-panel.is-active');
    if (!topbar || !panel) {
      return { covered: false, topbarBottom: 0, panelTop: null };
    }
    const style = window.getComputedStyle(topbar);
    const topbarBottom = style.position === 'sticky' ? topbar.getBoundingClientRect().bottom : 0;
    const panelTop = panel.getBoundingClientRect().top;
    return {
      covered: topbarBottom > 0 && panelTop < topbarBottom - 2,
      topbarBottom: Math.round(topbarBottom),
      panelTop: Math.round(panelTop),
    };
  });

  if (result.covered) {
    throw new Error(`${label} active panel is hidden under the sticky header: ${JSON.stringify(result)}`);
  }
}

async function openOperationsView(target) {
  await target.locator('.app-nav button[data-view-target="actions"]').click();
  await target.locator('#system-panel .recovery-panel').waitFor();
  await target.locator('#system-panel .doctor-panel').waitFor();
  const gap = await target.evaluate(() => {
    const recovery = document.querySelector('#system-panel .recovery-panel')?.getBoundingClientRect();
    const doctor = document.querySelector('#system-panel .doctor-panel')?.getBoundingClientRect();
    return recovery && doctor ? Math.round(doctor.top - recovery.bottom) : null;
  });
  if (gap === null || gap > 18) {
    throw new Error(`Operations layout leaves too much vertical gap between Recovery and Diagnostics: ${gap}`);
  }
}

async function capture(page, baseUrl, name, viewport, action, options = {}) {
  await page.setViewportSize(viewport);
  activeOverview = options.subdir ? showcasePayload : overviewPayload;
  const url = new URL(baseUrl);
  if (options.language) {
    url.searchParams.set('lang', options.language);
  }
  await page.goto(url.href, { waitUntil: 'networkidle' });
  if (options.initialView !== false) {
    const view = options.initialView ?? 'projects';
    await page.locator(`.app-nav button[data-view-target="${view}"]`).click();
  }
  if (options.waitForProject !== false) {
    await page.getByText('Demo API').first().waitFor({ timeout: 5000 });
  }
  if (action) {
    await action(page);
  }
  await ensureSafe(page, name);
  await assertNoHorizontalOverflow(page, name);
  await assertActivePanelBelowStickyHeader(page, name);
  const targetPath = path.join(outDir, options.subdir ?? '', name);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await page.screenshot({ path: targetPath, fullPage: false });
}

const port = await listen();
const baseUrl = `http://127.0.0.1:${port}/`;
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  ...(chromePath ? { executablePath: chromePath } : {}),
});

try {
  const page = await browser.newPage();
  const browserErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      browserErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) {
      browserErrors.push(`${response.status()} ${response.url()}`);
    }
  });

  const desktop = { width: 1280, height: 720 };
  const environmentDesktop = { width: 1280, height: 1100 };
  const mobile = { width: 390, height: 844 };
  const narrowMobile = { width: 320, height: 700 };
  const tinyMobile = { width: 300, height: 700 };
  const tablet = { width: 768, height: 1024 };
  const readmeDesktop = { width: 1440, height: 900 };

  await capture(page, baseUrl, 'mobile-dashboard.png', mobile, null, { language: 'es' });
  await capture(page, baseUrl, 'mobile-narrow-dashboard.png', narrowMobile, null, { language: 'es' });
  await capture(page, baseUrl, 'mobile-tiny-dashboard.png', tinyMobile, null, { language: 'es' });
  await capture(page, baseUrl, 'tablet-dashboard.png', tablet, null, { language: 'es' });
  await capture(page, baseUrl, 'attention-infrastructure.png', desktop, openOperationsView, { language: 'es' });
  await capture(page, baseUrl, 'attention-infrastructure-tablet.png', tablet, openOperationsView, { language: 'es' });
  await capture(page, baseUrl, 'attention-infrastructure-mobile.png', mobile, openOperationsView, { language: 'es' });
  await capture(page, baseUrl, 'action-center-mobile.png', mobile, async (target) => {
    await openOperationsView(target);
    await target.locator('#system-panel button[data-system-action="action-center"]').click();
    await target.locator('#detail-title').waitFor();
    await target.locator('#detail-body .action-center-list.detail').waitFor();
  }, { language: 'es' });
  await capture(page, baseUrl, 'session-mobile.png', mobile, async (target) => {
    await target.locator('#session-lock').click();
    await target.locator('#session-title').waitFor();
    await target.locator('#session-meta').waitFor();
  }, { language: 'es' });
  await capture(page, baseUrl, 'environment-desktop.png', environmentDesktop, async (target) => {
    await target.locator('#attention-rail .rail-card button[data-system-action="environment-detail"]').click();
    await target.locator('#detail-title').waitFor();
    await target.locator('#detail-body').getByText('Token escritura').waitFor();
  }, { language: 'es' });
  await capture(page, baseUrl, 'environment-mobile.png', mobile, async (target) => {
    await target.locator('#attention-rail .rail-card button[data-system-action="environment-detail"]').click();
    await target.locator('#detail-title').waitFor();
    await target.locator('#detail-body').getByText('Token escritura').waitFor();
    await target.locator('#detail-body').evaluate((node) => { node.scrollTop = node.scrollHeight; });
  }, { language: 'es' });
  await capture(page, baseUrl, 'project-detail-desktop.png', desktop, async (target) => {
    await target.locator('button[data-action="detail"][data-id="demo-api"]').click();
    await target.locator('#detail-title').waitFor();
    await target.locator('#detail-body').getByText('Backups disponibles').waitFor();
  }, { language: 'es' });
  await capture(page, baseUrl, 'project-detail-mobile.png', mobile, async (target) => {
    await target.locator('button[data-action="detail"][data-id="demo-api"]').click();
    await target.locator('#detail-title').waitFor();
    await target.locator('#detail-body').getByText('Backups disponibles').waitFor();
  }, { language: 'es' });
  await capture(page, baseUrl, 'logs-desktop.png', desktop, async (target) => {
    await target.locator('button[data-action="logs"][data-id="demo-api"]').click();
    await target.locator('#detail-title').waitFor();
    await target.getByText('StackDesk sample API listening').waitFor();
    await target.locator('#detail-body').evaluate((node) => { node.scrollTop = node.scrollHeight; });
  }, { language: 'es' });
  await capture(page, baseUrl, 'logs-mobile.png', mobile, async (target) => {
    await target.locator('button[data-action="logs"][data-id="demo-api"]').click();
    await target.locator('#detail-title').waitFor();
    await target.getByText('StackDesk sample API listening').waitFor();
    await target.locator('#detail-body').evaluate((node) => { node.scrollTop = node.scrollHeight; });
  }, { language: 'es' });

  for (const language of ['en', 'es']) {
    await capture(page, baseUrl, 'dashboard.png', readmeDesktop, null, { language, subdir: language });
    await capture(page, baseUrl, 'project-detail.png', readmeDesktop, async (target) => {
      await target.locator('button[data-action="detail"][data-id="demo-api"]').click();
      await target.locator('#detail-title').waitFor();
      await target.locator('#detail-body').getByText(language === 'en' ? 'Backups available' : 'Backups disponibles').waitFor();
    }, { language, subdir: language });
    await capture(page, baseUrl, 'add-projects.png', readmeDesktop, async (target) => {
      await target.locator('.app-nav button[data-view-target="add"]').click();
      await target.locator('#discovery button[data-discovery-path]').first().waitFor();
    }, { language, subdir: language });
    await capture(page, baseUrl, 'environment.png', readmeDesktop, async (target) => {
      await target.locator('#attention-rail .rail-card button[data-system-action="environment-detail"]').click();
      await target.locator('#detail-title').waitFor();
      await target.locator('#detail-body').getByText(language === 'en' ? 'Write token' : 'Token escritura').waitFor();
    }, { language, subdir: language });
  }

  if (browserErrors.length) {
    throw new Error(`Browser errors:\n${browserErrors.join('\n')}`);
  }
} finally {
  await browser.close();
  server.close();
}

console.log(`Captured screenshots in ${outDir}`);
