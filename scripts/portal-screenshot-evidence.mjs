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

const overviewPayload = {
  summary: {
    state: 'running',
    root: '/workspace',
    totalProjects: 1,
    projectsByState: { running: 1 },
    services: { total: 3, running: 3, stopped: 0, unhealthy: 0 },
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
      modeStatus: { matches: true, reason: 'Sincronizado' },
      composeProject: 'demo-api',
      composeFile: 'compose.yaml',
      appService: 'api',
      path: '/workspace/demo-api',
      urls: {
        traefik: 'http://demo-api.test',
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
  ],
  compactProjects: [
    {
      id: 'demo-api',
      name: 'Demo API',
      state: 'running',
      activeMode: 'traefik',
      urls: {
        traefik: 'http://demo-api.test',
        localhost: 'http://localhost:3008',
      },
    },
  ],
  system: {
    registry: { root: '/workspace', projectCount: 1 },
    traefik: {
      state: 'running',
      composeProject: 'stackdesk-traefik',
      composeFile: '/workspace/_infra/traefik/compose.yaml',
      network: { name: 'web', exists: true },
      urls: { dashboard: 'http://traefik.test/dashboard/' },
      serviceSummary: { total: 1, running: 1, stopped: 0, unhealthy: 0 },
    },
    portal: {
      id: 'dev-portal',
      name: 'StackDesk',
      packageName: 'stackdesk',
      version: '1.0.0',
      state: 'running',
      uptimeSeconds: 42,
      urls: { traefik: 'http://stackdesk.test', fallback: 'http://127.0.0.1:7777' },
      process: { pid: 7, host: '127.0.0.1', port: 7777 },
      security: {
        writeTokenRequired: true,
        writeTokenSource: 'file',
        writeTokenFile: '/workspace/.dev-workspace/portal-write-token',
        writeTokenHeader: 'X-StackDesk-Write-Token',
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
    label: 'Verificacion HTTP',
    actor: { username: 'admin', role: 'admin' },
    result: '2/2 ok',
    durationMs: 38,
    details: {},
  }],
  truncated: 0,
};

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
      'Install Playwright outside the default dependency tree or point STACKDESK_PLAYWRIGHT_PACKAGE at an existing package path.',
      'Example:',
      '  STACKDESK_PLAYWRIGHT_PACKAGE=/path/to/node_modules/playwright \\',
      '  STACKDESK_PLAYWRIGHT_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \\',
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
      sendJson(response, overviewPayload);
      return;
    }
    if (url.pathname === '/api/auth/status') {
      sendJson(response, overviewPayload.system.portal.auth ?? { enabled: true, hasUsers: true, session: null });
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

async function capture(page, baseUrl, name, viewport, action, options = {}) {
  await page.setViewportSize(viewport);
  const url = new URL(baseUrl);
  if (options.language) {
    url.searchParams.set('lang', options.language);
  }
  await page.goto(url.href, { waitUntil: 'networkidle' });
  await page.getByText('Demo API').waitFor({ timeout: 5000 });
  if (action) {
    await action(page);
  }
  await ensureSafe(page, name);
  await assertNoHorizontalOverflow(page, name);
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
  const readmeDesktop = { width: 1440, height: 900 };

  await capture(page, baseUrl, 'mobile-dashboard.png', mobile, null, { language: 'es' });
  await capture(page, baseUrl, 'environment-desktop.png', environmentDesktop, async (target) => {
    await target.locator('button[data-system-action="environment-detail"]').click();
    await target.locator('#detail-title').waitFor();
    await target.locator('#detail-body').getByText('Token escritura').waitFor();
  }, { language: 'es' });
  await capture(page, baseUrl, 'environment-mobile.png', mobile, async (target) => {
    await target.locator('button[data-system-action="environment-detail"]').click();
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
    await capture(page, baseUrl, 'environment.png', readmeDesktop, async (target) => {
      await target.locator('button[data-system-action="environment-detail"]').click();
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
