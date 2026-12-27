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
  const previousRequireReadAuth = process.env.DEV_PORTAL_REQUIRE_READ_AUTH;
  const previousBootstrapTokenRequired = process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED;
  process.env.DEV_WORKSPACE_ROOT = workspace;
  process.env.DEV_WORKSPACE_STATE_DIR = stateDir;
  process.env.DEV_PORTAL_REQUIRE_READ_AUTH = '0';
  process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED = '0';
  try {
    return await import(`../dev-portal/server.mjs?workspace=${Date.now()}-${Math.random()}`);
  } finally {
    restoreEnv('DEV_WORKSPACE_ROOT', previousRoot);
    restoreEnv('DEV_WORKSPACE_STATE_DIR', previousState);
    restoreEnv('DEV_PORTAL_REQUIRE_READ_AUTH', previousRequireReadAuth);
    restoreEnv('DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED', previousBootstrapTokenRequired);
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

async function onboardingPreviewDigest(handleApiForTests, body) {
  const params = new URLSearchParams({
    path: body.path,
    id: body.id,
    name: body.name,
    mode: body.mode ?? 'traefik',
    start: body.start === false || body.start === 'false' ? '0' : '1',
  });
  if (body.https === true) {
    params.set('https', '1');
  }
  if (body.http === true) {
    params.set('http', '1');
  }

  const preview = await handleApiForTests('GET', `/api/projects/preview?${params.toString()}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.command, 'preview-onboarding');
  assert.equal(preview.body.requiresPreviewDigest, true);
  assert.match(preview.body.planDigest, /^[a-f0-9]{64}$/u);
  return preview.body.planDigest;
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
  assert.equal(response.body.requiresPreviewDigest, true);
  assert.match(response.body.planDigest, /^[a-f0-9]{64}$/u);
  assert.deepEqual(response.body.plans.map((plan) => plan.command), ['add', 'prepare', 'switch']);
  assert.ok(response.body.summary.writeCount > 0);
  assert.ok(response.body.summary.commandCount > 0);
  assert.equal(fs.existsSync(path.join(portalStateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
});

test('portal AI analyze endpoint is read-only and local-only', async () => {
  const projectPath = copyNodeApiFixture('node-api-ai-analyze');
  fs.writeFileSync(path.join(projectPath, 'setup.sh'), 'php artisan migrate:fresh --seed\n');
  const { handleApiForTests } = await portalModule;

  const response = await handleApiForTests(
    'GET',
    `/api/projects/ai/analyze?path=${encodeURIComponent(projectPath)}`,
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.command, 'ai-analyze');
  assert.equal(response.body.provider, 'local-rule-engine');
  assert.equal(response.body.privacy.sendsProjectFiles, false);
  assert.ok(response.body.scripts.some((script) => script.file === 'setup.sh' && script.risk === 'danger'));
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
  assert.equal(fs.existsSync(path.join(portalStateDir, 'projects.yaml')), false);
});

test('portal AI analyze stays local even when OpenAI is requested over GET', async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousProvider = process.env.STACKDESK_AI_PROVIDER;
  const previousProjectEnv = process.env.STACKDESK_AI_USE_PROJECT_ENV;
  const previousFetch = globalThis.fetch;
  const projectPath = copyNodeApiFixture('node-api-ai-openai-fallback');
  const { handleApiForTests } = await portalModule;

  process.env.OPENAI_API_KEY = 'sk-test-secret';
  delete process.env.STACKDESK_AI_PROVIDER;
  delete process.env.STACKDESK_AI_USE_PROJECT_ENV;
  globalThis.fetch = async () => {
    throw new Error('Portal GET AI analysis must not call remote providers.');
  };

  try {
    const response = await handleApiForTests(
      'GET',
      `/api/projects/ai/analyze?path=${encodeURIComponent(projectPath)}&provider=openai&allowProjectEnvKey=1`,
    );

    assert.equal(response.status, 200);
    assert.equal(response.body.command, 'ai-analyze');
    assert.equal(response.body.provider, 'local-rule-engine');
    assert.equal(response.body.remote, undefined);
    assert.equal(response.body.privacy.sendsProjectFiles, false);
    assert.equal(response.body.privacy.mode, 'local-only');
  } finally {
    restoreEnv('OPENAI_API_KEY', previousKey);
    restoreEnv('STACKDESK_AI_PROVIDER', previousProvider);
    restoreEnv('STACKDESK_AI_USE_PROJECT_ENV', previousProjectEnv);
    globalThis.fetch = previousFetch;
  }
});

test('portal auth bootstrap login status and logout use HttpOnly sessions', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { handleApiForTests } = await importPortalForWorkspace(workspace, stateDir);

  const bootstrap = await handleApiForTests(
    'POST',
    '/api/auth/bootstrap',
    { origin: 'http://127.0.0.1:7777' },
    { username: 'admin', password: 'stackdesk-secret' },
  );
  assert.equal(bootstrap.status, 201);
  assert.equal(bootstrap.body.user.username, 'admin');
  assert.equal(bootstrap.body.user.role, 'admin');
  assert.match(bootstrap.headers['Set-Cookie'], /stackdesk_session=/);
  assert.match(bootstrap.headers['Set-Cookie'], /HttpOnly/);
  assert.match(bootstrap.headers['Set-Cookie'], /SameSite=Strict/);
  assert.match(bootstrap.headers['Set-Cookie'], /Priority=High/);
  assert.equal(JSON.stringify(bootstrap.body).includes('stackdesk-secret'), false);

  const cookie = bootstrap.headers['Set-Cookie'].split(';')[0];
  const status = await handleApiForTests('GET', '/api/auth/status', { cookie });
  assert.equal(status.status, 200);
  assert.equal(status.body.session.username, 'admin');
  assert.equal(status.body.session.role, 'admin');
  assert.equal(JSON.stringify(status.body).includes('passwordHash'), false);

  const created = await handleApiForTests('POST', '/api/auth/users', {
    origin: 'http://127.0.0.1:7777',
    cookie,
  }, { username: 'ops', role: 'operator', password: 'operator-secret' });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.username, 'ops');
  assert.equal(created.body.user.role, 'operator');
  assert.equal(JSON.stringify(created.body).includes('operator-secret'), false);
  assert.equal(JSON.stringify(created.body).includes('passwordHash'), false);

  const users = await handleApiForTests('GET', '/api/auth/users', { cookie });
  assert.equal(users.status, 200);
  assert.deepEqual(users.body.users.map((user) => user.username).sort(), ['admin', 'ops']);
  assert.equal(JSON.stringify(users.body).includes('passwordHash'), false);

  const login = await handleApiForTests(
    'POST',
    '/api/auth/login',
    { origin: 'http://127.0.0.1:7777', 'x-forwarded-proto': 'https' },
    { username: 'ops', password: 'operator-secret' },
  );
  assert.match(login.headers['Set-Cookie'], /Secure/);
  const operatorCookie = login.headers['Set-Cookie'].split(';')[0];
  await assert.rejects(
    () => handleApiForTests('POST', '/api/auth/users', {
      origin: 'http://127.0.0.1:7777',
      cookie: operatorCookie,
    }, { username: 'viewer', role: 'viewer', password: 'viewer-secret' }),
    /operator/,
  );

  const logout = await handleApiForTests('POST', '/api/auth/logout', {
    origin: 'http://127.0.0.1:7777',
    cookie,
  }, {});
  assert.equal(logout.status, 200);
  assert.match(logout.headers['Set-Cookie'], /Max-Age=0/);
});

test('portal reveals demo credentials only through explicit admin-protected endpoint', async () => {
  const projectPath = copyNodeApiFixture('node-api-secret-reveal');
  const { createPortalSessionForTests, handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboardBody = { path: projectPath, id: 'node-api-secret-reveal', name: 'Node Api Secret Reveal', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
    );
    assert.equal(onboard.status, 201);

    const registryPath = path.join(portalStateDir, 'projects.yaml');
    const registry = YAML.parse(fs.readFileSync(registryPath, 'utf8'));
    const project = registry.projects.find((item) => item.id === 'node-api-secret-reveal');
    project.demoUsers = [{
      email: 'admin@example.test',
      password: 'visible-only-after-admin-reveal',
      role: 'Admin demo',
    }];
    fs.writeFileSync(registryPath, YAML.stringify(registry));

    const overview = await handleApiForTests('GET', '/api/overview');
    assert.equal(overview.status, 200);
    assert.equal(JSON.stringify(overview.body).includes('visible-only-after-admin-reveal'), false);
    const redactedProject = overview.body.projects.find((item) => item.id === 'node-api-secret-reveal');
    assert.equal(redactedProject.demoUsers[0].hasPassword, true);

    const operatorSession = createPortalSessionForTests({ username: 'ops-reveal', role: 'operator' });
    await assert.rejects(
      () => handleApiForTests('POST', '/api/projects/node-api-secret-reveal/demo-credentials', {
        origin: 'http://127.0.0.1:7777',
        cookie: `stackdesk_session=${operatorSession}`,
      }, {}),
      /operator/,
    );

    const adminSession = createPortalSessionForTests({ username: 'admin-reveal', role: 'admin' });
    const revealed = await handleApiForTests('POST', '/api/projects/node-api-secret-reveal/demo-credentials', {
      origin: 'http://127.0.0.1:7777',
      cookie: `stackdesk_session=${adminSession}`,
    }, {});
    assert.equal(revealed.status, 200);
    assert.equal(revealed.body.scope, 'declared-demo-users-only');
    assert.equal(revealed.body.databaseScanned, false);
    assert.equal(revealed.body.users[0].password, 'visible-only-after-admin-reveal');
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal project verification is an operator-only POST', async () => {
  const projectPath = copyNodeApiFixture('node-api-verify-post');
  const { createPortalSessionForTests, handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboardBody = { path: projectPath, id: 'node-api-verify-post', name: 'Node Api Verify Post', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
    );
    assert.equal(onboard.status, 201);

    const legacyGet = await handleApiForTests('GET', '/api/projects/node-api-verify-post/verify');
    assert.equal(legacyGet.status, 405);
    assert.equal(legacyGet.headers.Allow, 'POST');

    const {
      createRecordingCommandRunner,
      resetCommandRunnerForTests,
      setCommandRunnerForTests,
    } = await import('../_dev/lib/devctl-core.mjs');
    const operatorSession = createPortalSessionForTests({ username: 'operator-verify', role: 'operator' });
    const runner = createRecordingCommandRunner([{
      command: 'curl',
      argsPrefix: ['-L', '-sS', '-o', '/dev/null'],
      status: 0,
      stdout: '204\thttp://node-api-verify-post.test/\t0.015',
    }]);

    setCommandRunnerForTests(runner);
    try {
      const verified = await handleApiForTests(
        'POST',
        '/api/projects/node-api-verify-post/verify',
        { origin: 'http://127.0.0.1:7777', cookie: `stackdesk_session=${operatorSession}` },
        {},
      );
      assert.equal(verified.status, 200);
      assert.equal(Array.isArray(verified.body), true);
      assert.equal(verified.body[0].ok, true);
      assert.equal(verified.body[0].statusCode, 204);
      assert.equal(runner.calls.filter((call) => call.command === 'curl').length, 1);

      const events = await handleApiForTests('GET', '/api/events?limit=50');
      assert.equal(events.body.some((event) => (
        event.type === 'project.verify'
          && event.details?.id === 'node-api-verify-post'
          && event.details?.total >= 1
      )), true);
    } finally {
      resetCommandRunnerForTests();
    }

    const viewerSession = createPortalSessionForTests({ username: 'viewer-verify', role: 'viewer' });
    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/node-api-verify-post/verify',
        { origin: 'http://127.0.0.1:7777', cookie: `stackdesk_session=${viewerSession}` },
        {},
      ),
      /cannot perform this action/u,
    );
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal onboard endpoint applies add prepare and switch through one write action', async () => {
  const projectPath = copyNodeApiFixture('node-api-onboard');
  fs.appendFileSync(path.join(projectPath, '.env'), '\nPASSWORD=portal-secret-value\n');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboardBody = { path: projectPath, id: 'node-api-onboard', name: 'Node Api Onboard', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const response = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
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

test('portal can create and restore manual backups with confirmation', async () => {
  const projectPath = copyNodeApiFixture('node-api-manual-backup');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboardBody = { path: projectPath, id: 'node-api-manual-backup', name: 'Node Api Manual Backup', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
    );
    assert.equal(onboard.status, 201);

    const envPath = path.join(projectPath, '.env');
    fs.appendFileSync(envPath, '\nMANUAL_BACKUP_ORIGINAL=yes\n');
    const created = await handleApiForTests(
      'POST',
      '/api/projects/node-api-manual-backup/backups',
      { 'x-stackdesk-write-token': 'test-token' },
      { label: 'manual-ui' },
    );
    assert.equal(created.status, 201);
    assert.equal(created.body.command, 'backup');
    assert.equal(created.body.backup.label, 'manual-ui');
    assert.ok(created.body.backup.files.some((file) => file.source === '.env'));

    fs.writeFileSync(envPath, 'BROKEN_BY_TEST=yes\n');
    await assert.rejects(
      () => handleApiForTests(
        'POST',
        `/api/projects/node-api-manual-backup/backups/${encodeURIComponent(created.body.backup.id)}/restore`,
        { 'x-stackdesk-write-token': 'test-token' },
        { confirm: 'wrong-project' },
      ),
      /Restore confirmation/u,
    );

    const restored = await handleApiForTests(
      'POST',
      `/api/projects/node-api-manual-backup/backups/${encodeURIComponent(created.body.backup.id)}/restore`,
      { 'x-stackdesk-write-token': 'test-token' },
      { confirm: 'node-api-manual-backup' },
    );

    assert.equal(restored.status, 200);
    assert.equal(restored.body.command, 'restore-backup');
    assert.equal(restored.body.restoredFrom.id, created.body.backup.id);
    assert.ok(restored.body.preRestoreBackup.id.includes('pre-restore-manual-ui'));
    assert.equal(fs.readFileSync(envPath, 'utf8').includes('MANUAL_BACKUP_ORIGINAL=yes'), true);
    assert.equal(fs.readFileSync(envPath, 'utf8').includes('BROKEN_BY_TEST=yes'), false);
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal remove endpoint unregisters without deleting project files', async () => {
  const projectPath = copyNodeApiFixture('node-api-remove');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboardBody = { path: projectPath, id: 'node-api-remove', name: 'Node Api Remove', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
    );
    assert.equal(onboard.status, 201);

    const preview = await handleApiForTests('GET', '/api/projects/node-api-remove/remove-preview');
    assert.equal(preview.status, 200);
    assert.equal(preview.body.command, 'remove');
    assert.equal(preview.body.dryRun, true);
    assert.equal(preview.body.summary.writeCount, 1);
    assert.match(preview.body.planDigest, /^[a-f0-9]{64}$/u);

    await assert.rejects(
      () => handleApiForTests(
        'DELETE',
        '/api/projects/node-api-remove',
        { 'x-stackdesk-write-token': 'test-token' },
        { previewDigest: '0'.repeat(64) },
      ),
      /Remove preview is stale/u,
    );

    const removed = await handleApiForTests(
      'DELETE',
      '/api/projects/node-api-remove',
      { 'x-stackdesk-write-token': 'test-token' },
      { previewDigest: preview.body.planDigest },
    );
    assert.equal(removed.status, 200);
    assert.equal(removed.body.removed, true);
    assert.equal(removed.body.id, 'node-api-remove');
    assert.equal(removed.body.note.includes('Docker volumes were not removed'), true);

    const registry = YAML.parse(fs.readFileSync(path.join(portalStateDir, 'projects.yaml'), 'utf8'));
    assert.equal(registry.projects.some((project) => project.id === 'node-api-remove'), false);
    assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), true);
    assert.equal(fs.existsSync(path.join(projectPath, 'compose.yaml')), true);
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
    const ownerBody = { path: ownerPath, id: 'node-api-switch-port-owner', name: 'Node Api Switch Port Owner', mode: 'traefik', start: false };
    const ownerPreviewDigest = await onboardingPreviewDigest(handleApiForTests, ownerBody);
    const owner = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...ownerBody, previewDigest: ownerPreviewDigest },
    );
    assert.equal(owner.status, 201);

    const onboardBody = { path: projectPath, id: 'node-api-switch-preview', name: 'Node Api Switch Preview', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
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
      /Write token or portal login is required/,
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
    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/node-api-switch-preview/switch',
        { 'x-stackdesk-write-token': 'test-token' },
        { mode: 'localhost', start: true, previewDigest: freshPreview.body.planDigest },
      ),
      /Switch preview is stale/,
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

    const traefikPreview = await handleApiForTests(
      'GET',
      '/api/projects/node-api-switch-preview/switch-preview?mode=traefik&start=0',
    );
    assert.match(traefikPreview.body.planDigest, /^[a-f0-9]{64}$/u);

    const traefikApplied = await handleApiForTests(
      'POST',
      '/api/projects/node-api-switch-preview/switch',
      { 'x-stackdesk-write-token': 'test-token' },
      { mode: 'traefik', start: 'false', stopFirst: '0', previewDigest: traefikPreview.body.planDigest },
    );
    assert.equal(traefikApplied.status, 200);
    assert.equal(traefikApplied.body.activeMode, 'traefik');
    assert.equal(backupCount(), beforeBackups + 2);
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

    const onboardBody = { path: projectPath, id: 'node-api-flow', name: 'Node Api Flow', mode: 'traefik', start: false };
    const preview = await handleApiForTests(
      'GET',
      `/api/projects/preview?path=${encodeURIComponent(projectPath)}&id=node-api-flow&name=${encodeURIComponent('Node Api Flow')}&mode=traefik&start=0`,
    );
    assert.equal(preview.status, 200);
    assert.equal(preview.body.ready, true);
    assert.equal(preview.body.command, 'preview-onboarding');
    assert.match(preview.body.planDigest, /^[a-f0-9]{64}$/u);
    assert.equal(preview.body.requiresPreviewDigest, true);
    assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);

    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/onboard',
        {},
        onboardBody,
      ),
      /Write token or portal login is required/,
    );

    await assert.rejects(
      () => handleApiForTests(
        'POST',
        '/api/projects/onboard',
        { 'x-stackdesk-write-token': 'test-token' },
        onboardBody,
      ),
      /Onboarding preview is required/u,
    );

    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest: preview.body.planDigest },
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
    const onboardBody = { path: projectPath, id: 'node-api-secret-redaction', name: 'Node Api Secret Redaction', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
    );
    assert.equal(onboard.status, 201);

    const registryPath = path.join(portalStateDir, 'projects.yaml');
    const registry = YAML.parse(fs.readFileSync(registryPath, 'utf8'));
    const project = registry.projects.find((item) => item.id === 'node-api-secret-redaction');
    project.demoUsers = [{
      email: 'admin@example.test',
      password: 'super-secret-demo-password',
      passwordRef: '1password:stackdesk/demo-admin',
      role: 'Admin',
    }];
    fs.writeFileSync(registryPath, YAML.stringify(registry));

    const overview = await handleApiForTests('GET', '/api/overview');
    assert.equal(overview.status, 200);
    assert.equal(JSON.stringify(overview.body).includes('super-secret-demo-password'), false);

    const redactedProject = overview.body.projects.find((item) => item.id === 'node-api-secret-redaction');
    assert.equal(redactedProject.demoUsers[0].email, 'admin@example.test');
    assert.equal(redactedProject.demoUsers[0].hasPassword, true);
    assert.equal(redactedProject.demoUsers[0].credentialRef, '1password:stackdesk/demo-admin');
    assert.equal(redactedProject.demoUsers[0].credentialSource, 'metadata local StackDesk');
    assert.equal(Object.hasOwn(redactedProject.demoUsers[0], 'password'), false);
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal project write responses redact raw demo user passwords', async () => {
  const projectPath = copyNodeApiFixture('node-api-write-redaction');
  const { handleApiForTests } = await portalModule;
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';

  try {
    const onboardBody = { path: projectPath, id: 'node-api-write-redaction', name: 'Node Api Write Redaction', mode: 'traefik', start: false };
    const previewDigest = await onboardingPreviewDigest(handleApiForTests, onboardBody);
    const onboard = await handleApiForTests(
      'POST',
      '/api/projects/onboard',
      { 'x-stackdesk-write-token': 'test-token' },
      { ...onboardBody, previewDigest },
    );
    assert.equal(onboard.status, 201);

    const registryPath = path.join(portalStateDir, 'projects.yaml');
    const registry = YAML.parse(fs.readFileSync(registryPath, 'utf8'));
    const project = registry.projects.find((item) => item.id === 'node-api-write-redaction');
    project.demoUsers = [{
      email: 'admin@example.test',
      password: 'write-response-secret',
      passwordRef: 'seed:admin-password',
      role: 'Admin',
    }];
    fs.writeFileSync(registryPath, YAML.stringify(registry));

    const prepared = await handleApiForTests(
      'POST',
      '/api/projects/node-api-write-redaction/prepare',
      { 'x-stackdesk-write-token': 'test-token' },
      {},
    );
    assert.equal(prepared.status, 200);
    assert.equal(JSON.stringify(prepared.body).includes('write-response-secret'), false);
    assert.equal(prepared.body.demoUsers[0].hasPassword, true);
    assert.equal(prepared.body.demoUsers[0].credentialRef, 'seed:admin-password');
    assert.equal(Object.hasOwn(prepared.body.demoUsers[0], 'password'), false);

    const preview = await handleApiForTests(
      'GET',
      '/api/projects/node-api-write-redaction/switch-preview?mode=localhost&start=0',
    );
    const switched = await handleApiForTests(
      'POST',
      '/api/projects/node-api-write-redaction/switch',
      { 'x-stackdesk-write-token': 'test-token' },
      { mode: 'localhost', start: 'false', previewDigest: preview.body.planDigest },
    );
    assert.equal(switched.status, 200);
    assert.equal(switched.body.activeMode, 'localhost');
    assert.equal(JSON.stringify(switched.body).includes('write-response-secret'), false);
    assert.equal(switched.body.demoUsers[0].hasPassword, true);
    assert.equal(Object.hasOwn(switched.body.demoUsers[0], 'password'), false);
  } finally {
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken);
  }
});

test('portal prepare ignores a request to skip the configuration safety check', async (t) => {
  const projectPath = path.join(portalWorkspace, 'prepare-shop');
  const modeFile = path.join(projectPath, 'compose.modes', 'compose.traefik.yaml');
  fs.mkdirSync(path.dirname(modeFile), { recursive: true });
  fs.writeFileSync(path.join(projectPath, 'compose.yaml'), 'services:\n  web: {image: nginx, ports: ["80"]}\n  db: {image: postgres}\n');
  fs.writeFileSync(path.join(projectPath, '.env'), 'A=1\n');
  const { handleApiForTests } = await portalModule;
  const headers = { 'x-stackdesk-write-token': 'test-token' };
  const previousToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  process.env.DEV_PORTAL_WRITE_TOKEN = 'test-token';
  t.after(() => restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousToken));

  const added = await handleApiForTests('POST', '/api/projects', headers, { path: projectPath, id: 'prepare-shop' });
  assert.ok(added.status < 300, JSON.stringify(added.body));
  fs.writeFileSync(modeFile, 'services:\n  web:\n    networks: [web]\nnetworks:\n  web: {external: true}\n');

  await assert.rejects(
    handleApiForTests('POST', '/api/projects/prepare-shop/prepare', headers, { allowConfigChanges: true }),
    (error) => error.status === 409 && /could no longer reach db/u.test(error.message),
  );
});
