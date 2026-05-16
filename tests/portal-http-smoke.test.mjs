import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-portal-http-'));
}

async function importPortalForWorkspace(workspace, stateDir = path.join(workspace, '.state')) {
  const previousRoot = process.env.DEV_WORKSPACE_ROOT;
  const previousState = process.env.DEV_WORKSPACE_STATE_DIR;
  const previousTokenFile = process.env.DEV_PORTAL_WRITE_TOKEN_FILE;
  process.env.DEV_WORKSPACE_ROOT = workspace;
  process.env.DEV_WORKSPACE_STATE_DIR = stateDir;
  process.env.DEV_PORTAL_WRITE_TOKEN_FILE = path.join(stateDir, 'portal-write-token');
  try {
    return await import(`../dev-portal/server.mjs?workspace=${Date.now()}-${Math.random()}`);
  } finally {
    restoreEnv('DEV_WORKSPACE_ROOT', previousRoot);
    restoreEnv('DEV_WORKSPACE_STATE_DIR', previousState);
    restoreEnv('DEV_PORTAL_WRITE_TOKEN_FILE', previousTokenFile);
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
  assert.match(css.body, /\.verify-evidence/);
  assert.match(css.body, /\.credential-state/);

  const app = await requestServer(server, 'GET', '/app.js');
  assert.equal(app.status, 200);
  assert.match(app.headers['Content-Type'], /text\/javascript/);
  assert.match(app.body, /function renderEmptyState/);
  assert.match(app.body, /function renderAttentionList/);
  assert.match(app.body, /function renderVerificationEvidence/);
  assert.match(app.body, /function renderDemoUsers/);
  assert.match(app.body, /function primaryProjectAction/);
  assert.doesNotMatch(app.body, /user\.password/);

  const favicon = await requestServer(server, 'GET', '/favicon.svg');
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers['Content-Type'], /image\/svg\+xml/);

  const overview = await requestServer(server, 'GET', '/api/overview');
  assert.equal(overview.status, 200);
  const payload = JSON.parse(overview.body);
  assert.equal(payload.summary.totalProjects, 0);
  assert.deepEqual(payload.projects, []);
  assert.equal(payload.system.portal.security.writeTokenRequired, true);
  assert.equal(fs.existsSync(path.join(stateDir, 'portal-write-token')), true);
});

test('portal static server rejects path traversal', async () => {
  const workspace = tempWorkspace();
  const { createStackDeskServer } = await importPortalForWorkspace(workspace);
  const server = createStackDeskServer();

  const response = await requestServer(server, 'GET', '/%2e%2e%2fpackage.json');
  assert.equal(response.status, 403);
  assert.equal(response.body, 'Forbidden');
});
