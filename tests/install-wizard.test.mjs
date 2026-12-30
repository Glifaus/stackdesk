import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createInstallPlan, dependencyInstallCommand, hasFailedActionResult, parseArgs } from '../scripts/install-wizard.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..');

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-install-wizard-'));
}

test('guided installer builds a non-destructive dry-run plan', () => {
  const workspace = tempWorkspace();
  const options = parseArgs(['--dry-run', '--non-interactive', '--json', '--no-start', '--workspace', workspace]);
  const plan = createInstallPlan(options);

  assert.equal(plan.workspace.workspace, workspace);
  assert.equal(plan.system.packageManager, 'pnpm@11.0.8');
  assert.ok(plan.checks.some((check) => check.id === 'docker-cli'));
  assert.ok(plan.checks.some((check) => check.id === 'docker-daemon'));
  assert.equal(plan.actions.some((action) => action.id === 'start-traefik'), false);
  assert.equal(plan.actions.some((action) => action.id === 'start-portal'), false);
});

test('guided installer plans workspace creation before initialization', () => {
  const workspace = path.join(tempWorkspace(), 'new-workspace');
  const options = parseArgs(['--dry-run', '--non-interactive', '--no-start', '--workspace', workspace]);
  const plan = createInstallPlan(options);

  assert.equal(fs.existsSync(workspace), false);
  assert.ok(plan.actions.some((action) => action.id === 'create-workspace'));
  assert.ok(plan.actions.some((action) => action.id === 'init-workspace'));
});

test('guided installer can offer local certificate trust as an explicit action', () => {
  const workspace = tempWorkspace();
  const options = parseArgs(['--dry-run', '--non-interactive', '--trust-local-cert', '--workspace', workspace]);
  const plan = createInstallPlan(options);
  const trustAction = plan.actions.find((action) => action.id === 'trust-local-cert');

  assert.ok(trustAction);
  assert.deepEqual(trustAction.command, ['./devctl', 'tls', 'trust']);
  assert.equal(trustAction.requiresExplicitConfirmation, true);
});

test('guided installer plans a local workspace config for installed commands', () => {
  const workspace = path.join(tempWorkspace(), 'workspace with spaces');
  fs.mkdirSync(workspace);
  const options = parseArgs(['--dry-run', '--non-interactive', '--no-start', '--workspace', workspace]);
  const plan = createInstallPlan(options);
  const writeConfig = plan.actions.find((action) => action.id === 'write-local-config');

  assert.ok(writeConfig);
  assert.equal(writeConfig.kind, 'write-local-config');
  assert.equal(writeConfig.workspace.workspace, workspace);
  assert.equal(writeConfig.workspace.stateDir, path.join(workspace, '.dev-workspace'));
});

test('guided installer starts the portal with separate source and workspace mounts', () => {
  const workspace = tempWorkspace();
  const options = parseArgs(['--dry-run', '--non-interactive', '--workspace', workspace]);
  const plan = createInstallPlan(options);
  const startPortal = plan.actions.find((action) => action.id === 'start-portal');

  assert.ok(startPortal);
  assert.equal(startPortal.env.DEV_WORKSPACE_ROOT, workspace);
  assert.equal(startPortal.env.DEV_WORKSPACE_STATE_DIR, path.join(workspace, '.dev-workspace'));
  assert.equal(startPortal.env.DEV_WORKSPACE_SOURCE, workspace);
  assert.equal(startPortal.env.STACKDESK_SOURCE, repoRoot);
});

test('install shell wrapper can emit JSON without prompting', () => {
  const workspace = tempWorkspace();
  const result = spawnSync('sh', [
    path.join(repoRoot, 'scripts', 'install.sh'),
    '--dry-run',
    '--non-interactive',
    '--json',
    '--no-start',
    '--workspace',
    workspace,
  ], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 60000,
  });

  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.workspace.workspace, workspace);
  assert.ok(Array.isArray(report.checks));
  assert.ok(Array.isArray(report.actionResults));
  assert.equal(report.actionResults.every((item) => item.skipped), true);
});

test('guided installer rejects an empty inline --workspace value', () => {
  assert.throws(() => parseArgs(['--workspace=']), { message: '--workspace requires a path.' });
});

test('guided installer does not take the next option as the --workspace path', () => {
  for (const option of ['--json', '-h', '-y']) {
    assert.throws(() => parseArgs(['--workspace', option]), { message: '--workspace requires a path.' });
  }
});

test('install help lists the short aliases for --yes and --help', () => {
  for (const [command, args] of [
    ['sh', ['install.sh', '-h']],
    [process.execPath, ['scripts/install-wizard.mjs', '-h']],
  ]) {
    const result = spawnSync(command, args, { cwd: repoRoot, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /-y, --yes/);
    assert.match(result.stdout, /-h, --help/);
  }
});

test('guided installer strict mode treats failed confirmed actions as failures', () => {
  assert.equal(hasFailedActionResult({ id: 'init-workspace', ok: false }), true);
  assert.equal(hasFailedActionResult({ id: 'start-traefik', ok: true, waitForDocker: { ok: false } }), true);
  assert.equal(hasFailedActionResult({ id: 'start-traefik', ok: true, waitForDocker: { ok: true } }), false);
  assert.equal(hasFailedActionResult({ id: 'start-traefik', skipped: true, ok: false }), false);
});

test('guided installer can install dependencies without Corepack or the pinned pnpm', () => {
  // Node.js 25 and later no longer include Corepack.
  assert.deepEqual(dependencyInstallCommand({ pnpmOk: false, corepackOk: false }), ['npx', '--yes', 'pnpm@11.0.8', 'install', '--frozen-lockfile']);
  assert.deepEqual(dependencyInstallCommand({ pnpmOk: true, corepackOk: false }), ['pnpm', 'install', '--frozen-lockfile']);
  assert.deepEqual(dependencyInstallCommand({ pnpmOk: false, corepackOk: true }), ['pnpm', 'install', '--frozen-lockfile']);
});
