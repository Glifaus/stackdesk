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
  const previousRequireReadAuth = process.env.DEV_PORTAL_REQUIRE_READ_AUTH;
  process.env.DEV_WORKSPACE_ROOT = workspace;
  process.env.DEV_WORKSPACE_STATE_DIR = stateDir;
  process.env.DEV_PORTAL_WRITE_TOKEN_FILE = path.join(stateDir, 'portal-write-token');
  if (options.requireReadAuth !== undefined) {
    process.env.DEV_PORTAL_REQUIRE_READ_AUTH = options.requireReadAuth ? '1' : '0';
  }
  try {
    return await import(`../dev-portal/server.mjs?workspace=${Date.now()}-${Math.random()}`);
  } finally {
    restoreEnv('DEV_WORKSPACE_ROOT', previousRoot);
    restoreEnv('DEV_WORKSPACE_STATE_DIR', previousState);
    restoreEnv('DEV_PORTAL_WRITE_TOKEN_FILE', previousTokenFile);
    restoreEnv('DEV_PORTAL_REQUIRE_READ_AUTH', previousRequireReadAuth);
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
  const payload = JSON.parse(overview.body);
  const packageJson = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.equal(payload.summary.totalProjects, 0);
  assert.deepEqual(payload.projects, []);
  assert.equal(payload.system.portal.packageName, packageJson.name);
  assert.equal(payload.system.portal.version, packageJson.version);
  assert.equal(payload.system.portal.security.writeTokenRequired, true);
  assert.equal(path.isAbsolute(payload.system.portal.security.writeTokenFile), false);
  assert.equal(payload.system.portal.security.writeTokenFile, './.state/portal-write-token');
  assert.equal(fs.existsSync(path.join(stateDir, 'portal-write-token')), true);

  const {
    createRecordingCommandRunner,
    resetCommandRunnerForTests,
    setCommandRunnerForTests,
  } = await import('../_dev/lib/devctl-core.mjs');
  const runner = createPassingDoctorRunner(createRecordingCommandRunner);
  setCommandRunnerForTests(runner);
  try {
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
