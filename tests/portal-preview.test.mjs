import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import YAML from 'yaml';

const repoRoot = path.resolve(import.meta.dirname, '..');

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-portal-preview-'));
}

async function importPortalForWorkspace(workspace, stateDir = path.join(workspace, '.state')) {
  const previousRoot = process.env.DEV_WORKSPACE_ROOT;
  const previousState = process.env.DEV_WORKSPACE_STATE_DIR;
  process.env.DEV_WORKSPACE_ROOT = workspace;
  process.env.DEV_WORKSPACE_STATE_DIR = stateDir;
  try {
    return await import(`../dev-portal/server.mjs?workspace=${Date.now()}-${Math.random()}`);
  } finally {
    restoreEnv('DEV_WORKSPACE_ROOT', previousRoot);
    restoreEnv('DEV_WORKSPACE_STATE_DIR', previousState);
  }
}

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

const portalWorkspace = tempWorkspace();
const portalStateDir = path.join(portalWorkspace, '.state');
const portalModule = importPortalForWorkspace(portalWorkspace, portalStateDir);

function copyNodeApiFixture(name) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'node-api');
  const projectPath = path.join(portalWorkspace, name);
  fs.cpSync(source, projectPath, { recursive: true });
  return projectPath;
}

function backupCount() {
  const backupDir = path.join(portalStateDir, 'backups');
  return fs.existsSync(backupDir) ? fs.readdirSync(backupDir).length : 0;
}

test('portal preview endpoint returns onboarding plan without writing or requiring a token', async () => {
  const projectPath = copyNodeApiFixture('node-api-preview');
  const { handleApiForTests } = await portalModule;

  const response = await handleApiForTests(
    'GET',
    `/api/projects/preview?path=${encodeURIComponent(projectPath)}&mode=traefik&start=1`,
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.ready, true);
  assert.equal(response.body.command, 'preview-onboarding');
  assert.deepEqual(response.body.plans.map((plan) => plan.command), ['add', 'prepare', 'switch']);
  assert.ok(response.body.summary.writeCount > 0);
  assert.ok(response.body.summary.commandCount > 0);
  assert.equal(fs.existsSync(path.join(portalStateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
});

test('portal onboard endpoint applies add prepare and switch through one write action', async () => {
  const projectPath = copyNodeApiFixture('node-api-onboard');
  fs.appendFileSync(path.join(projectPath, '.env'), '\nPASSWORD=portal-secret-value\n');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const response = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { path: projectPath, id: 'node-api-onboard', name: 'Node Api Onboard', mode: 'traefik', start: false },
    );

    assert.equal(response.status, 201);
    assert.equal(response.body.id, 'node-api-onboard');
    assert.equal(response.body.activeMode, 'traefik');
    assert.equal(fs.existsSync(path.join(portalStateDir, 'projects.yaml')), true);
    assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), true);
    assert.equal(fs.existsSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml')), true);

    const backups = await handleApiForTests('GET', '/api/projects/node-api-onboard/backups');
    assert.equal(backups.status, 200);
    assert.equal(backups.body.projectId, 'node-api-onboard');
    assert.equal(backups.body.summary.count, 1);
    assert.equal(backups.body.backups[0].label, 'onboard');
    assert.ok(backups.body.backups[0].files.some((file) => file.source === '.env'));
    assert.equal(JSON.stringify(backups.body).includes('portal-secret-value'), false);
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal switch preview is read-only and switch apply remains token protected', async () => {
  const ownerPath = copyNodeApiFixture('node-api-switch-port-owner');
  const projectPath = copyNodeApiFixture('node-api-switch-preview');
  fs.appendFileSync(path.join(projectPath, '.env'), '\nPASSWORD=switch-preview-secret\n');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const owner = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { path: ownerPath, id: 'node-api-switch-port-owner', name: 'Node Api Switch Port Owner', mode: 'traefik', start: false },
    );
    assert.equal(owner.status, 201);

    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { path: projectPath, id: 'node-api-switch-preview', name: 'Node Api Switch Preview', mode: 'traefik', start: false },
    );
    assert.equal(onboard.status, 201);
    assert.equal(onboard.body.activeMode, 'traefik');

    const registryPath = path.join(portalStateDir, 'projects.yaml');
    const beforeRegistry = fs.readFileSync(registryPath, 'utf8');
    const beforeBackups = backupCount();

    const preview = await handleApiForTests(
      'GET',
      '/api/projects/node-api-switch-preview/switch-preview?mode=localhost&start=1',
    );

    assert.equal(preview.status, 200);
    assert.equal(preview.body.command, 'switch');
    assert.equal(preview.body.dryRun, true);
    assert.match(preview.body.planDigest, /^[a-f0-9]{64}$/u);
    assert.equal(preview.body.requiresPreviewDigest, true);
    assert.ok(preview.body.summary.writeCount > 0);
    assert.ok(preview.body.summary.commandCount > 0);
    assert.ok(preview.body.summary.localhostPortConflicts > 0);
    assert.ok(preview.body.portConflicts.some((conflict) => conflict.projectId === 'node-api-switch-port-owner' && conflict.port === 3000));
    assert.ok(preview.body.commands.some((command) => command.includes('up') && command.includes('-d')));
    assert.ok(preview.body.writes.some((write) => write.relativePath === '.env' || write.relativePath.endsWith('/.env')));
    assert.equal(JSON.stringify(preview.body).includes('switch-preview-secret'), false);
    assert.equal(fs.readFileSync(registryPath, 'utf8'), beforeRegistry);
    assert.equal(backupCount(), beforeBackups);

    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/node-api-switch-preview/switch',
        {},
        { mode: 'localhost', start: false },
      ),
      /Write token is required/,
    );

    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/node-api-switch-preview/switch',
        { 'x-stackdesk-write-token': 'test-token' },
        { mode: 'localhost', start: false },
      ),
      /Switch preview is required/,
    );

    const applyPreview = await handleApiForTests(
      'GET',
      '/api/projects/node-api-switch-preview/switch-preview?mode=localhost&start=0',
    );
    assert.match(applyPreview.body.planDigest, /^[a-f0-9]{64}$/u);

    fs.appendFileSync(path.join(projectPath, '.env'), '\nEXTRA_VALUE=changed-after-preview\n');
    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/node-api-switch-preview/switch',
        { 'x-stackdesk-write-token': 'test-token' },
        { mode: 'localhost', start: false, previewDigest: applyPreview.body.planDigest },
      ),
      /Switch preview is stale/,
    );
    assert.equal(backupCount(), beforeBackups);

    const freshPreview = await handleApiForTests(
      'GET',
      '/api/projects/node-api-switch-preview/switch-preview?mode=localhost&start=0',
    );
    const applied = await handleApiForTests(
      'POST',
      '/api/projects/node-api-switch-preview/switch',
      { 'x-stackdesk-write-token': 'test-token' },
      { mode: 'localhost', start: false, previewDigest: freshPreview.body.planDigest },
    );
    assert.equal(applied.status, 200);
    assert.equal(applied.body.activeMode, 'localhost');
    assert.equal(backupCount(), beforeBackups + 1);
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal API flow records scan preview onboard and overview contracts', async () => {
  const projectPath = copyNodeApiFixture('node-api-flow');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const scan = await handleApiForTests(
      'GET',
      `/api/projects/scan?path=${encodeURIComponent(projectPath)}`,
    );
    assert.equal(scan.status, 200);
    assert.equal(scan.body.recipe, 'node-api');
    assert.equal(scan.body.appService, 'api');

    const preview = await handleApiForTests(
      'GET',
      `/api/projects/preview?path=${encodeURIComponent(projectPath)}&mode=traefik&start=0`,
    );
    assert.equal(preview.status, 200);
    assert.equal(preview.body.ready, true);
    assert.equal(preview.body.command, 'preview-onboarding');
    assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);

    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/onboard',
        {},
        { path: projectPath, id: 'node-api-flow', name: 'Node Api Flow', mode: 'traefik', start: false },
      ),
      /Write token is required/,
    );

    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { path: projectPath, id: 'node-api-flow', name: 'Node Api Flow', mode: 'traefik', start: false },
    );
    assert.equal(onboard.status, 201);
    assert.equal(onboard.body.id, 'node-api-flow');

    const events = await handleApiForTests('GET', '/api/events?limit=20');
    assert.equal(events.status, 200);
    const eventTypes = events.body.map((event) => event.type);
    assert.ok(eventTypes.includes('project.scan'));
    assert.ok(eventTypes.includes('project.preview'));
    assert.ok(eventTypes.includes('project.onboard'));
    assert.equal(JSON.stringify(events.body).includes('test-token'), false);

    const overview = await handleApiForTests('GET', '/api/overview');
    assert.equal(overview.status, 200);
    assert.ok(overview.body.summary);
    assert.ok(Array.isArray(overview.body.projects));
    assert.equal(overview.body.projects.some((project) => project.id === 'node-api-flow'), true);
    assert.equal(overview.body.projects.find((project) => project.id === 'node-api-flow').backupSummary.count, 1);
    assert.equal(overview.body.system.portal.security.writeTokenRequired, true);
    assert.ok(Array.isArray(overview.body.system.recipes));
    assert.ok(Array.isArray(overview.body.events));
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal overview never exposes raw demo user passwords', async () => {
  const projectPath = copyNodeApiFixture('node-api-secret-redaction');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { path: projectPath, id: 'node-api-secret-redaction', name: 'Node Api Secret Redaction', mode: 'traefik', start: false },
    );
    assert.equal(onboard.status, 201);

    const registryPath = path.join(portalStateDir, 'projects.yaml');
    const registry = YAML.parse(fs.readFileSync(registryPath, 'utf8'));
    const project = registry.projects.find((item) => item.id === 'node-api-secret-redaction');
    project.demoUsers = [{
      email: 'admin@example.test',
      password: 'super-secret-demo-password',
      role: 'Admin',
    }];
    fs.writeFileSync(registryPath, YAML.stringify(registry));

    const overview = await handleApiForTests('GET', '/api/overview');
    assert.equal(overview.status, 200);
    assert.equal(JSON.stringify(overview.body).includes('super-secret-demo-password'), false);

    const redactedProject = overview.body.projects.find((item) => item.id === 'node-api-secret-redaction');
    assert.equal(redactedProject.demoUsers[0].email, 'admin@example.test');
    assert.equal(redactedProject.demoUsers[0].hasPassword, true);
    assert.equal(Object.hasOwn(redactedProject.demoUsers[0], 'password'), false);
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});
