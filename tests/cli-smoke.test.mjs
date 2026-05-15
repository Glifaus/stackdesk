import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import YAML from 'yaml';

const repoRoot = path.resolve(import.meta.dirname, '..');
const devctl = path.join(repoRoot, 'devctl');

function runDevctl(args, options = {}) {
  return execFileSync(devctl, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      DEV_WORKSPACE_ROOT: options.workspaceRoot ?? repoRoot,
      DEV_WORKSPACE_STATE_DIR: options.stateDir ?? path.join(options.workspaceRoot ?? repoRoot, '.dev-workspace-test'),
      FORCE_COLOR: '0',
    },
  });
}

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dev-workspace-portal-'));
}

function copyGenericFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'generic-compose');
  const target = path.join(workspace, 'generic-compose');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function runDevctlResult(args, options = {}) {
  const workspaceRoot = options.workspaceRoot ?? repoRoot;
  return spawnSync(devctl, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      DEV_WORKSPACE_ROOT: workspaceRoot,
      DEV_WORKSPACE_STATE_DIR: options.stateDir ?? path.join(workspaceRoot, '.dev-workspace-test'),
      FORCE_COLOR: '0',
    },
  });
}

test('registry starts empty in a fresh workspace', () => {
  const workspace = tempWorkspace();
  const output = runDevctl(['registry'], { workspaceRoot: workspace });
  const registry = JSON.parse(output);

  assert.equal(registry.root, workspace);
  assert.deepEqual(registry.projects, []);
});

test('status handles an empty workspace', () => {
  const workspace = tempWorkspace();
  const output = runDevctl(['status'], { workspaceRoot: workspace });

  assert.deepEqual(JSON.parse(output), []);
});

test('scan detects a generic compose fixture', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'generic-compose');
  const output = runDevctl(['scan', fixture], { workspaceRoot: repoRoot });
  const scan = JSON.parse(output);

  assert.equal(scan.type, 'docker-compose');
  assert.equal(scan.composeFile, 'compose.yaml');
  assert.equal(scan.appService, 'web');
  assert.equal(scan.hasEnv, true);
  assert.equal(scan.needsReview, false);
});

test('init dry-run does not write registry', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const output = runDevctl(['init', '--dry-run'], { workspaceRoot: workspace, stateDir });
  const plan = JSON.parse(output);

  assert.equal(plan.dryRun, true);
  assert.equal(plan.command, 'init');
  assert.equal(fs.existsSync(stateDir), false);
});

test('init creates a YAML registry and is idempotent', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const first = JSON.parse(runDevctl(['init'], { workspaceRoot: workspace, stateDir }));
  const second = JSON.parse(runDevctl(['init'], { workspaceRoot: workspace, stateDir }));
  const registryPath = path.join(stateDir, 'projects.yaml');
  const raw = fs.readFileSync(registryPath, 'utf8');
  const registry = YAML.parse(raw);

  assert.equal(first.status, 'initialized');
  assert.equal(second.status, 'already-initialized');
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.root, workspace);
  assert.deepEqual(registry.projects, []);
  assert.equal(raw.trim().startsWith('{'), false);
});

test('add writes YAML registry and portable project manifest', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const output = runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir });
  const project = JSON.parse(output);
  const registry = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));
  const manifest = YAML.parse(fs.readFileSync(path.join(projectPath, 'dev.project.yaml'), 'utf8'));

  assert.equal(project.id, 'generic-compose');
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.projects[0].path, projectPath);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.id, 'generic-compose');
  assert.equal(Object.hasOwn(manifest, 'path'), false);
});

test('workspace root rejects outside project paths', () => {
  const workspace = tempWorkspace();
  const outside = tempWorkspace();
  fs.writeFileSync(path.join(outside, 'compose.yaml'), 'services: {}\n');
  fs.writeFileSync(path.join(outside, '.env'), 'APP_ENV=local\n');
  const result = runDevctlResult(['scan', outside], { workspaceRoot: workspace });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /inside/);
});

test('workspace root rejects symlink escapes', { skip: process.platform === 'win32' }, () => {
  const workspace = tempWorkspace();
  const outside = tempWorkspace();
  const outsideProject = path.join(outside, 'app');
  fs.mkdirSync(outsideProject);
  fs.writeFileSync(path.join(outsideProject, 'compose.yaml'), 'services: {}\n');
  fs.writeFileSync(path.join(outsideProject, '.env'), 'APP_ENV=local\n');
  const linkedProject = path.join(workspace, 'linked-app');
  fs.symlinkSync(outsideProject, linkedProject);
  const result = runDevctlResult(['scan', linkedProject], { workspaceRoot: workspace });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /outside/);
});

test('switch dry-run honors modes composeFile contract', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const customMode = path.join(projectPath, 'compose.modes', 'custom-traefik.yaml');
  fs.mkdirSync(path.dirname(customMode), { recursive: true });
  fs.writeFileSync(customMode, 'services:\n  web:\n    expose:\n      - "80"\n');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      schemaVersion: 1,
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      vitePort: 5173,
      urls: { traefik: 'http://generic-compose.test' },
      modes: {
        traefik: { composeFile: 'compose.modes/custom-traefik.yaml' },
      },
    }],
  }));

  const plan = JSON.parse(runDevctl(['switch', 'generic-compose', '--mode', 'traefik', '--dry-run'], {
    workspaceRoot: workspace,
    stateDir,
  }));
  const overrideWrite = plan.writes.find((write) => write.path.endsWith('docker-compose.override.yml'));

  assert.equal(plan.command, 'switch');
  assert.equal(overrideWrite.source, customMode);
  assert.equal(fs.existsSync(path.join(projectPath, 'docker-compose.override.yml')), false);
});

test('registry rejects unsupported schemaVersion', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), 'schemaVersion: 999\nprojects: []\n');
  const result = runDevctlResult(['registry'], { workspaceRoot: workspace, stateDir });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /schemaVersion/);
});

test('doctor reports stable check shape', () => {
  const workspace = tempWorkspace();
  const result = runDevctlResult(['doctor'], { workspaceRoot: workspace });
  const report = JSON.parse(result.stdout);

  assert.equal(result.status, report.ok ? 0 : 1);
  assert.equal(typeof report.ok, 'boolean');
  assert.equal(Array.isArray(report.checks), true);
  assert.ok(report.checks.some((check) => check.id === 'workspace-root'));
  assert.ok(report.checks.some((check) => check.id === 'registry'));
});
