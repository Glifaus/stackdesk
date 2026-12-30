import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-portal-http-'));
}

async function importPortalForWorkspace(workspace, stateDir = path.join(workspace, '.state'), options = {}) {
  const previousRoot = process.env.DEV_WORKSPACE_ROOT;
  const previousState = process.env.DEV_WORKSPACE_STATE_DIR;
  const previousTokenFile = process.env.DEV_PORTAL_WRITE_TOKEN_FILE;
  const previousWriteToken = process.env.DEV_PORTAL_WRITE_TOKEN;
  const previousAuditLogFile = process.env.DEV_PORTAL_AUDIT_LOG_FILE;
  const previousUsersFile = process.env.DEV_PORTAL_USERS_FILE;
  const previousSettingsFile = process.env.DEV_PORTAL_SETTINGS_FILE;
  const previousRequireReadAuth = process.env.DEV_PORTAL_REQUIRE_READ_AUTH;
  const previousBootstrapTokenRequired = process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED;
  const previousReadOnly = process.env.DEV_PORTAL_READ_ONLY;
  const previousAutoRecovery = process.env.DEV_PORTAL_AUTO_RECOVERY;
  const previousAutoRecoveryInterval = process.env.DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS;
  const previousAutoRecoveryDelay = process.env.DEV_PORTAL_AUTO_RECOVERY_START_DELAY_MS;
  const previousStackAutoRecovery = process.env.STACKDESK_AUTO_RECOVERY;
  const previousLoginRateLimit = process.env.DEV_PORTAL_LOGIN_RATE_LIMIT_MAX;
  const previousTokenRateLimit = process.env.DEV_PORTAL_TOKEN_RATE_LIMIT_MAX;
  process.env.DEV_WORKSPACE_ROOT = workspace;
  process.env.DEV_WORKSPACE_STATE_DIR = stateDir;
  process.env.DEV_PORTAL_WRITE_TOKEN_FILE = path.join(stateDir, 'portal-write-token');
  if (options.writeToken !== undefined) {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(process.env.DEV_PORTAL_WRITE_TOKEN_FILE, `${String(options.writeToken)}\n`, { mode: 0o600 });
  }
  if (options.writeToken !== undefined) {
    process.env.DEV_PORTAL_WRITE_TOKEN = String(options.writeToken);
  } else {
    delete process.env.DEV_PORTAL_WRITE_TOKEN;
  }
  process.env.DEV_PORTAL_AUDIT_LOG_FILE = path.join(stateDir, 'portal-audit.jsonl');
  process.env.DEV_PORTAL_USERS_FILE = path.join(stateDir, 'portal-users.json');
  process.env.DEV_PORTAL_SETTINGS_FILE = path.join(stateDir, 'portal-settings.json');
  if (options.requireReadAuth !== undefined) {
    process.env.DEV_PORTAL_REQUIRE_READ_AUTH = options.requireReadAuth ? '1' : '0';
  } else if (options.useDefaultReadAuth) {
    delete process.env.DEV_PORTAL_REQUIRE_READ_AUTH;
  } else if (!options.useDefaultReadAuth) {
    process.env.DEV_PORTAL_REQUIRE_READ_AUTH = '0';
  }
  if (options.bootstrapTokenRequired !== undefined) {
    process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED = options.bootstrapTokenRequired ? '1' : '0';
  } else if (options.useDefaultBootstrapTokenRequired) {
    delete process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED;
  } else {
    process.env.DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED = '0';
  }
  if (options.readOnly !== undefined) {
    process.env.DEV_PORTAL_READ_ONLY = options.readOnly ? '1' : '0';
  } else {
    process.env.DEV_PORTAL_READ_ONLY = '0';
  }
  if (options.autoRecovery !== undefined) {
    process.env.DEV_PORTAL_AUTO_RECOVERY = options.autoRecovery ? '1' : '0';
  }
  if (options.stackAutoRecovery !== undefined) {
    process.env.STACKDESK_AUTO_RECOVERY = options.stackAutoRecovery ? '1' : '0';
  }
  if (options.autoRecoveryIntervalMs !== undefined) {
    process.env.DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS = String(options.autoRecoveryIntervalMs);
  }
  if (options.autoRecoveryStartDelayMs !== undefined) {
    process.env.DEV_PORTAL_AUTO_RECOVERY_START_DELAY_MS = String(options.autoRecoveryStartDelayMs);
  }
  if (options.loginRateLimitMax !== undefined) {
    process.env.DEV_PORTAL_LOGIN_RATE_LIMIT_MAX = String(options.loginRateLimitMax);
  }
  if (options.tokenRateLimitMax !== undefined) {
    process.env.DEV_PORTAL_TOKEN_RATE_LIMIT_MAX = String(options.tokenRateLimitMax);
  }
  try {
    return await import(`../dev-portal/server.mjs?workspace=${Date.now()}-${Math.random()}`);
  } finally {
    restoreEnv('DEV_WORKSPACE_ROOT', previousRoot);
    restoreEnv('DEV_WORKSPACE_STATE_DIR', previousState);
    restoreEnv('DEV_PORTAL_WRITE_TOKEN_FILE', previousTokenFile);
    restoreEnv('DEV_PORTAL_WRITE_TOKEN', previousWriteToken);
    restoreEnv('DEV_PORTAL_AUDIT_LOG_FILE', previousAuditLogFile);
    restoreEnv('DEV_PORTAL_USERS_FILE', previousUsersFile);
    restoreEnv('DEV_PORTAL_SETTINGS_FILE', previousSettingsFile);
    restoreEnv('DEV_PORTAL_REQUIRE_READ_AUTH', previousRequireReadAuth);
    restoreEnv('DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED', previousBootstrapTokenRequired);
    restoreEnv('DEV_PORTAL_READ_ONLY', previousReadOnly);
    restoreEnv('DEV_PORTAL_AUTO_RECOVERY', previousAutoRecovery);
    restoreEnv('DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS', previousAutoRecoveryInterval);
    restoreEnv('DEV_PORTAL_AUTO_RECOVERY_START_DELAY_MS', previousAutoRecoveryDelay);
    restoreEnv('STACKDESK_AUTO_RECOVERY', previousStackAutoRecovery);
    restoreEnv('DEV_PORTAL_LOGIN_RATE_LIMIT_MAX', previousLoginRateLimit);
    restoreEnv('DEV_PORTAL_TOKEN_RATE_LIMIT_MAX', previousTokenRateLimit);
  }
}

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

function requestServer(server, method, rawPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const chunks = body === null ? [] : [Buffer.from(JSON.stringify(body), 'utf8')];
    const request = Object.assign(Readable.from(chunks), {
      method,
      url: rawPath,
      headers: {
        host: '127.0.0.1:7777',
        ...headers,
      },
    });

    const response = {
      status: null,
      headers: {},
      body: '',
      writeHead(status, nextHeaders) {
        this.status = status;
        this.headers = nextHeaders;
      },
      end(value) {
        this.body = Buffer.isBuffer(value) ? value.toString('utf8') : String(value ?? '');
        resolve(this);
      },
    };

    request.once('error', reject);
    server.emit('request', request, response);
  });
}

function createPassingDoctorRunner(createRecordingCommandRunner) {
  return createRecordingCommandRunner([
    { command: 'corepack', args: ['--version'], status: 0, stdout: '0.34.0\n' },
    { command: 'pnpm', args: ['--version'], status: 0, stdout: '11.0.8\n' },
    { command: 'make', args: ['--version'], status: 0, stdout: 'GNU Make 4.4\n' },
    { command: 'docker', args: ['--version'], status: 0, stdout: 'Docker version 28.0.0\n' },
    { command: 'docker', args: ['compose', 'version'], status: 0, stdout: 'Docker Compose version v2.38.0\n' },
    { command: 'docker', args: ['info', '--format', '{{json .ServerVersion}}'], status: 0, stdout: '"28.0.0"\n' },
    { command: 'docker', args: ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], status: 0, stdout: '"unix:///var/run/docker.sock"\n' },
    { command: 'docker', argsPrefix: ['compose', '-f'], status: 0, stdout: '' },
    { command: 'curl', args: ['--version'], status: 0, stdout: 'curl 8.0.0\n' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0, stdout: '[]\n' },
  ]);
}

test('portal HTTP server serves shell assets and empty overview', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir);
  const server = createStackDeskServer();

  const index = await requestServer(server, 'GET', '/');
  assert.equal(index.status, 200);
  assert.match(index.headers['Content-Type'], /text\/html/);
  assert.match(index.headers['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.equal(index.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(index.headers['X-Frame-Options'], 'DENY');
  assert.equal(index.headers['Referrer-Policy'], 'no-referrer');
  assert.match(index.body, /StackDesk/);

  const css = await requestServer(server, 'GET', '/styles.css');
  assert.equal(css.status, 200);
  assert.match(css.headers['Content-Type'], /text\/css/);
  assert.match(css.body, /\.empty-workspace/);
  assert.match(css.body, /\.attention-panel/);
  assert.match(css.body, /\.doctor-panel/);
  assert.match(css.body, /\.verify-evidence/);
  assert.match(css.body, /\.project-insights/);
  assert.match(css.body, /\.insight-item/);
  assert.match(css.body, /\.backup-list/);
  assert.match(css.body, /\.switch-preview/);
  assert.match(css.body, /\.switch-command-card/);
  assert.match(css.body, /\.credential-state/);

  const app = await requestServer(server, 'GET', '/app.js');
  assert.equal(app.status, 200);
  assert.match(app.headers['Content-Type'], /text\/javascript/);
  assert.match(app.body, /function renderEmptyState/);
  assert.match(app.body, /function renderAttentionList/);
  assert.match(app.body, /function renderWorkspaceHealth/);
  assert.match(app.body, /function renderVerificationEvidence/);
  assert.match(app.body, /function renderProjectInsights/);
  assert.match(app.body, /function renderBackupHistory/);
  assert.match(app.body, /function renderSwitchPreview/);
  assert.match(app.body, /function renderDemoUsers/);
  assert.match(app.body, /function primaryProjectAction/);
  assert.doesNotMatch(app.body, /user\.password/);

  const favicon = await requestServer(server, 'GET', '/favicon.svg');
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers['Content-Type'], /image\/svg\+xml/);

  const overview = await requestServer(server, 'GET', '/api/overview');
  assert.equal(overview.status, 200);
  assert.match(overview.headers['Content-Security-Policy'], /default-src 'self'/);
  assert.equal(overview.headers['Cache-Control'], 'no-store');
  const payload = JSON.parse(overview.body);
  const packageJson = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.equal(payload.summary.totalProjects, 0);
  assert.deepEqual(payload.projects, []);
  assert.equal(payload.system.portal.packageName, packageJson.name);
  assert.equal(payload.system.portal.version, packageJson.version);
  assert.equal(payload.system.portal.security.writeTokenRequired, true);
  assert.equal(path.isAbsolute(payload.system.portal.security.writeTokenFile), false);
  assert.equal(payload.system.portal.security.writeTokenFile, './.state/portal-write-token');
  assert.equal(payload.system.portal.operations.autoRecovery.enabled, false);
  assert.equal(payload.system.portal.operations.autoRecovery.intervalMs, 60000);
  assert.equal(fs.existsSync(path.join(stateDir, 'portal-write-token')), true);

  const {
    createRecordingCommandRunner,
    resetCommandRunnerForTests,
    setCommandRunnerForTests,
  } = await import('../_dev/lib/devctl-core.mjs');
  const runner = createPassingDoctorRunner(createRecordingCommandRunner);
  setCommandRunnerForTests(runner);
  try {
    const recovery = await requestServer(server, 'GET', '/api/recovery');
    assert.equal(recovery.status, 200);
    const recoveryPayload = JSON.parse(recovery.body);
    assert.equal(recoveryPayload.actions[0].kind, 'infra');
    assert.equal(recoveryPayload.autoRecovery.enabled, false);

    const doctor = await requestServer(server, 'GET', '/api/doctor');
    assert.equal(doctor.status, 200);
    const report = JSON.parse(doctor.body);
    assert.equal(typeof report.ok, 'boolean');
    assert.equal(report.environment.diagnostics.hostProbes, false);
    assert.equal(report.environment.diagnostics.hostToolProbes, false);
    assert.equal(Array.isArray(report.checks), true);
    assert.equal(Array.isArray(report.nextActions), true);
    assert.equal(report.checks.some((check) => check.id.startsWith('host-port-')), false);
    assert.equal(report.checks.some((check) => check.id.startsWith('dns-')), false);
    assert.equal(report.checks.some((check) => check.id === 'pnpm-version'), false);
    assert.equal(runner.calls.some((call) => call.command === process.execPath), false);
    assert.equal(runner.calls.some((call) => ['corepack', 'pnpm', 'make'].includes(call.command)), false);
    const auditPath = path.join(stateDir, 'portal-audit.jsonl');
    assert.equal(fs.existsSync(auditPath), true);
    assert.match(fs.readFileSync(auditPath, 'utf8'), /doctor\.run/);
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(auditPath).mode & 0o777, 0o600);
    }
  } finally {
    resetCommandRunnerForTests();
  }
});

test('portal static server rejects path traversal', async () => {
  const workspace = tempWorkspace();
  const { createStackDeskServer } = await importPortalForWorkspace(workspace);
  const server = createStackDeskServer();

  const response = await requestServer(server, 'GET', '/%2e%2e%2fpackage.json');
  assert.equal(response.status, 403);
  assert.equal(response.body, 'Forbidden');
});

test('portal requires auth for read APIs by default', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createPortalSessionForTests, createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    useDefaultReadAuth: true,
  });
  const server = createStackDeskServer();

  const status = await requestServer(server, 'GET', '/api/auth/status');
  assert.equal(status.status, 200);
  assert.equal(JSON.parse(status.body).readAuthRequired, true);

  const unauthenticated = await requestServer(server, 'GET', '/api/overview');
  assert.equal(unauthenticated.status, 401);
  assert.match(unauthenticated.body, /Portal login or local token is required/);

  const session = createPortalSessionForTests({ username: 'viewer', role: 'viewer' });
  const authenticated = await requestServer(server, 'GET', '/api/overview', {
    cookie: `stackdesk_session=${session}`,
  });
  assert.equal(authenticated.status, 200);
});

test('portal protects first admin bootstrap with the local token by default', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    useDefaultReadAuth: true,
    useDefaultBootstrapTokenRequired: true,
    writeToken: 'bootstrap-token',
  });
  const server = createStackDeskServer();

  const status = await requestServer(server, 'GET', '/api/auth/status');
  assert.equal(status.status, 200);
  const statusBody = JSON.parse(status.body);
  assert.equal(statusBody.readAuthRequired, true);
  assert.equal(statusBody.bootstrapTokenRequired, true);

  const missingToken = await requestServer(server, 'POST', '/api/auth/bootstrap', {
    origin: 'http://127.0.0.1:7777',
  }, { username: 'admin', password: 'stackdesk-secret' });
  assert.equal(missingToken.status, 401);
  assert.match(missingToken.body, /Local admin token is required/);

  const invalidToken = await requestServer(server, 'POST', '/api/auth/bootstrap', {
    origin: 'http://127.0.0.1:7777',
    'x-stackdesk-write-token': 'wrong-token',
  }, { username: 'admin', password: 'stackdesk-secret' });
  assert.equal(invalidToken.status, 403);
  assert.match(invalidToken.body, /Write token is invalid/);

  const created = await requestServer(server, 'POST', '/api/auth/bootstrap', {
    origin: 'http://127.0.0.1:7777',
    'x-stackdesk-write-token': 'bootstrap-token',
  }, { username: 'admin', password: 'stackdesk-secret' });
  assert.equal(created.status, 201);
  assert.equal(JSON.parse(created.body).user.role, 'admin');
  assert.match(created.headers['Set-Cookie'], /HttpOnly/);
});

test('portal read-only mode blocks first admin bootstrap', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    requireReadAuth: false,
    bootstrapTokenRequired: false,
    readOnly: true,
  });
  const server = createStackDeskServer();

  const response = await requestServer(server, 'POST', '/api/auth/bootstrap', {
    origin: 'http://127.0.0.1:7777',
  }, { username: 'admin', password: 'stackdesk-secret' });

  assert.equal(response.status, 403);
  assert.match(response.body, /read-only mode/);
});

test('portal can require auth for read APIs on shared admin hosts', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createPortalSessionForTests, createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    requireReadAuth: true,
  });
  const server = createStackDeskServer();

  const status = await requestServer(server, 'GET', '/api/auth/status');
  assert.equal(status.status, 200);

  const unauthenticated = await requestServer(server, 'GET', '/api/overview');
  assert.equal(unauthenticated.status, 401);
  assert.match(unauthenticated.body, /Portal login or local token is required/);

  const session = createPortalSessionForTests({ username: 'viewer', role: 'viewer' });
  const authenticated = await requestServer(server, 'GET', '/api/overview', {
    cookie: `stackdesk_session=${session}`,
  });
  assert.equal(authenticated.status, 200);
  const payload = JSON.parse(authenticated.body);
  assert.equal(payload.system.portal.security.readAuthRequired, true);
});

test('portal treats a malformed session cookie as anonymous instead of crashing', async () => {
  const workspace = tempWorkspace();
  const { createPortalSessionForTests, createStackDeskServer } = await importPortalForWorkspace(workspace, path.join(workspace, '.state'), {
    requireReadAuth: true,
  });
  const server = createStackDeskServer();
  const session = createPortalSessionForTests({ username: 'viewer', role: 'viewer' });

  const status = await requestServer(server, 'GET', '/api/auth/status', { cookie: 'stackdesk_session=%E0%A4%A' });
  assert.equal(status.status, 200);
  assert.equal(JSON.parse(status.body).session, null);

  const overview = await requestServer(server, 'GET', '/api/overview', { cookie: 'stackdesk_session=%' });
  assert.equal(overview.status, 401);

  const otherCookie = await requestServer(server, 'GET', '/api/overview', { cookie: `theme=%; stackdesk_session=${session}` });
  assert.equal(otherCookie.status, 200);
});

test('portal throttles failed local login attempts', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    requireReadAuth: false,
    loginRateLimitMax: 3,
  });
  const server = createStackDeskServer();

  const bootstrap = await requestServer(server, 'POST', '/api/auth/bootstrap', {
    origin: 'http://127.0.0.1:7777',
  }, { username: 'admin', password: 'stackdesk-secret' });
  assert.equal(bootstrap.status, 201);

  const statuses = [];
  for (let index = 0; index < 4; index += 1) {
    const response = await requestServer(server, 'POST', '/api/auth/login', {
      origin: 'http://127.0.0.1:7777',
    }, { username: 'admin', password: 'wrong-password' });
    statuses.push(response.status);
    if (response.status === 429) {
      assert.match(response.body, /Too many authentication attempts/);
      assert.ok(Number(response.headers['Retry-After']) >= 1);
    }
  }
  assert.deepEqual(statuses, [403, 403, 403, 429]);
});

test('portal throttles invalid admin token attempts', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    useDefaultReadAuth: true,
    tokenRateLimitMax: 3,
  });
  const server = createStackDeskServer();

  const statuses = [];
  for (let index = 0; index < 4; index += 1) {
    const response = await requestServer(server, 'GET', '/api/overview', {
      authorization: 'Bearer wrong-token',
    });
    statuses.push(response.status);
    if (response.status === 429) {
      assert.match(response.body, /Too many authentication attempts/);
      assert.ok(Number(response.headers['Retry-After']) >= 1);
    }
  }
  assert.deepEqual(statuses, [403, 403, 403, 429]);
});

test('portal exposes explicit auto-recovery configuration without starting it in tests', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    autoRecovery: true,
    autoRecoveryIntervalMs: 120000,
    autoRecoveryStartDelayMs: 5000,
  });
  const server = createStackDeskServer();

  const overview = await requestServer(server, 'GET', '/api/overview');
  assert.equal(overview.status, 200);
  const payload = JSON.parse(overview.body);
  assert.equal(payload.system.portal.operations.autoRecovery.enabled, true);
  assert.equal(payload.system.portal.operations.autoRecovery.intervalMs, 120000);
  assert.equal(payload.system.portal.operations.autoRecovery.startDelayMs, 5000);
  assert.equal(payload.system.portal.operations.autoRecovery.started, false);

  const recovery = await requestServer(server, 'GET', '/api/recovery');
  assert.equal(recovery.status, 200);
  const recoveryPayload = JSON.parse(recovery.body);
  assert.equal(recoveryPayload.autoRecovery.enabled, true);
  assert.equal(recoveryPayload.autoRecovery.started, false);
});

test('portal accepts stackdesk-prefixed auto-recovery enable flag', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir, {
    stackAutoRecovery: true,
  });
  const server = createStackDeskServer();

  const overview = await requestServer(server, 'GET', '/api/overview');
  assert.equal(overview.status, 200);
  const payload = JSON.parse(overview.body);
  assert.equal(payload.system.portal.operations.autoRecovery.enabled, true);
  assert.equal(payload.system.portal.operations.autoRecovery.intervalMs, 60000);
});

test('portal persists auto-recovery settings from the admin API', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createPortalSessionForTests, createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir);
  const server = createStackDeskServer();
  const session = createPortalSessionForTests({ username: 'admin', role: 'admin' });

  const save = await requestServer(server, 'POST', '/api/settings/recovery', {
    cookie: `stackdesk_session=${session}`,
  }, {
    enabled: true,
    intervalMs: 120000,
    startDelayMs: 600000,
  });
  assert.equal(save.status, 200);
  const saved = JSON.parse(save.body);
  assert.equal(saved.autoRecovery.enabled, true);
  assert.equal(saved.autoRecovery.intervalMs, 120000);
  assert.equal(saved.autoRecovery.startDelayMs, 600000);
  assert.equal(saved.autoRecovery.source, 'settings');
  assert.equal(path.isAbsolute(saved.autoRecovery.settingsFile), false);

  const settingsPath = path.join(stateDir, 'portal-settings.json');
  assert.equal(fs.existsSync(settingsPath), true);
  const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  assert.deepEqual(settings.autoRecovery, {
    enabled: true,
    intervalMs: 120000,
    startDelayMs: 600000,
  });
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(settingsPath).mode & 0o777, 0o600);
  }

  const current = await requestServer(server, 'GET', '/api/settings/recovery');
  assert.equal(current.status, 200);
  const currentPayload = JSON.parse(current.body);
  assert.equal(currentPayload.autoRecovery.enabled, true);
  assert.equal(currentPayload.autoRecovery.source, 'settings');

  const overview = await requestServer(server, 'GET', '/api/overview');
  assert.equal(overview.status, 200);
  const overviewPayload = JSON.parse(overview.body);
  assert.equal(overviewPayload.system.portal.operations.autoRecovery.enabled, true);
  assert.equal(overviewPayload.system.portal.operations.autoRecovery.source, 'settings');

  const auditPath = path.join(stateDir, 'portal-audit.jsonl');
  assert.equal(fs.existsSync(auditPath), true);
  assert.match(fs.readFileSync(auditPath, 'utf8'), /portal\.settings\.auto-recovery/);
});

test('portal exposes sanitized project activity from audit history', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir);
  const server = createStackDeskServer();
  const auditPath = path.join(stateDir, 'portal-audit.jsonl');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(auditPath, `${JSON.stringify({
    id: 10,
    at: '2026-05-16T10:12:00.000Z',
    type: 'project.verify',
    actor: { type: 'session', username: 'admin', role: 'admin' },
    details: {
      id: 'demo-api',
      ok: 1,
      total: 1,
      durationMs: 34,
      password: 'should-not-appear',
    },
  })}\n`, { mode: 0o600 });

  const response = await requestServer(server, 'GET', '/api/projects/demo-api/activity?limit=5');
  assert.equal(response.status, 200);
  const payload = JSON.parse(response.body);
  assert.equal(payload.projectId, 'demo-api');
  assert.equal(payload.events.length, 1);
  assert.equal(payload.events[0].label, 'HTTP verification');
  assert.equal(payload.events[0].actor.username, 'admin');
  assert.equal(payload.events[0].durationMs, 34);
  assert.equal(JSON.stringify(payload).includes('should-not-appear'), false);
});

test('portal API error audit omits query string secrets', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, stateDir);
  const server = createStackDeskServer();
  const secretQuery = encodeURIComponent(JSON.stringify({ password: 'plain-secret-query' }));

  const response = await requestServer(server, 'GET', `/api/projects/missing/metadata-preview?updates=${secretQuery}`);
  assert.notEqual(response.status, 200);

  const auditPath = path.join(stateDir, 'portal-audit.jsonl');
  const audit = fs.readFileSync(auditPath, 'utf8');
  assert.match(audit, /api\.error/u);
  assert.equal(audit.includes('/api/projects/missing/metadata-preview'), true);
  assert.equal(audit.includes('plain-secret-query'), false);
  assert.equal(audit.includes('updates='), false);
});

test('portal lists the projects of the workspace only after login', async () => {
  const workspace = tempWorkspace();
  const { createStackDeskServer } = await importPortalForWorkspace(workspace, undefined, { requireReadAuth: true, writeToken: 'discover-token' });
  const server = createStackDeskServer();

  const denied = await requestServer(server, 'GET', '/api/projects/discover');
  assert.equal(denied.status, 401);

  const allowed = await requestServer(server, 'GET', '/api/projects/discover', { 'x-stackdesk-write-token': 'discover-token' });
  assert.equal(allowed.status, 200);
  // tests/discovery.test.mjs covers what the list contains.
  assert.ok(Array.isArray(JSON.parse(allowed.body).projects));
});
