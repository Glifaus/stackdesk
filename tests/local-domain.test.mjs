import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import YAML from 'yaml';
import { isLocalDevHost, resolveLocalDomain } from '../_dev/lib/local-domain.mjs';

const REPO_DIR = path.resolve(import.meta.dirname, '..');

function workspaceWithProject() {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-domain-'));
  fs.cpSync(path.join(REPO_DIR, 'examples', 'fixtures', 'node-api'), path.join(workspace, 'node-api'), { recursive: true });
  return workspace;
}

function devctl(workspace, args, env = {}) {
  const { STACKDESK_DOMAIN: _domain, ...inherited } = process.env;
  return spawnSync(path.join(REPO_DIR, 'devctl'), args, {
    cwd: REPO_DIR,
    encoding: 'utf8',
    env: { ...inherited, DEV_WORKSPACE_ROOT: workspace, DEV_WORKSPACE_STATE_DIR: path.join(workspace, '.dev-workspace'), ...env },
  });
}

function devctlJson(workspace, args, env) {
  const result = devctl(workspace, args, env);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('new projects get a .localhost URL that needs no DNS setup', () => {
  const workspace = workspaceWithProject();
  const added = devctlJson(workspace, ['add', path.join(workspace, 'node-api')]);
  assert.equal(added.urls.traefik, 'http://node-api.localhost');

  devctlJson(workspace, ['prepare', 'node-api']);
  const traefikFile = fs.readFileSync(path.join(workspace, 'node-api', 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  assert.match(traefikFile, /Host\(`node-api\.localhost`\)/u);
});

test('STACKDESK_DOMAIN=test keeps .test URLs for those who have the DNS set up', () => {
  const workspace = workspaceWithProject();
  const preview = devctlJson(workspace, ['preview', path.join(workspace, 'node-api')], { STACKDESK_DOMAIN: 'test' });
  assert.equal(preview.project.urls.traefik, 'http://node-api.test');
});

test('projects already registered with .test keep their URL', () => {
  const workspace = workspaceWithProject();
  const projectPath = path.join(workspace, 'node-api');
  devctlJson(workspace, ['add', projectPath], { STACKDESK_DOMAIN: 'test' });
  devctlJson(workspace, ['prepare', 'node-api']);
  assert.match(fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8'), /Host\(`node-api\.test`\)/u);
});

test('an unsupported domain is rejected with the accepted values', () => {
  const result = devctl(workspaceWithProject(), ['recipes'], { STACKDESK_DOMAIN: 'example.com' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /STACKDESK_DOMAIN must be localhost or test/u);
});

test('the domain accepts a leading dot, capitals and an empty value', () => {
  assert.equal(resolveLocalDomain('.Test'), 'test');
  assert.equal(resolveLocalDomain(''), 'localhost');
  assert.equal(resolveLocalDomain(undefined), 'localhost');
});

test('HTTP checks only reach names that stay on this machine', () => {
  for (const host of ['localhost', 'app.localhost', 'app.test', '127.0.0.1', '[::1]', 'host.docker.internal']) {
    assert.equal(isLocalDevHost(host), true, host);
  }
  for (const host of ['example.com', 'localhost.example.com', 'notlocalhost', 'app.test.example.com', '']) {
    assert.equal(isLocalDevHost(host), false, host);
  }
});

test('the portal and the Traefik dashboard answer on both domains', () => {
  const routes = YAML.parse(fs.readFileSync(path.join(REPO_DIR, '_infra', 'traefik', 'dynamic', 'dev-portal.yaml'), 'utf8'));
  for (const router of Object.values(routes.http.routers)) {
    assert.match(router.rule, /Host\(`stackdesk\.localhost`\)/u);
    assert.match(router.rule, /Host\(`stackdesk\.test`\)/u);
  }
  const config = JSON.parse(execFileSync('docker', ['compose', '-f', path.join(REPO_DIR, '_infra', 'traefik', 'compose.yaml'), 'config', '--format', 'json'], { encoding: 'utf8' }));
  const rule = config.services.traefik.labels['traefik.http.routers.traefik.rule'];
  assert.match(rule, /Host\(`traefik\.localhost`\)/u);
  assert.match(rule, /Host\(`traefik\.test`\)/u);
});

test('the local certificate covers both domains', () => {
  const plan = devctlJson(workspaceWithProject(), ['tls', 'init', '--dry-run']);
  for (const name of ['stackdesk.localhost', 'traefik.localhost', 'stackdesk.test', 'traefik.test']) {
    assert.ok(plan.names.dns.includes(name), name);
  }
});
