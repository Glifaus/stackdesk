import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createUninstallPlan, hasFailedActionResult, parseArgs } from '../scripts/uninstall-wizard.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..');

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-uninstall-wizard-'));
}

test('guided uninstaller keeps project data by default', () => {
  const workspace = tempWorkspace();
  const options = parseArgs(['--dry-run', '--non-interactive', '--json', '--workspace', workspace]);
  const plan = createUninstallPlan(options);

  assert.equal(plan.workspace.workspace, workspace);
  assert.ok(plan.actions.some((action) => action.id === 'stop-portal'));
  assert.ok(plan.actions.some((action) => action.id === 'stop-traefik'));
  assert.ok(plan.actions.some((action) => action.id === 'remove-local-command'));
  assert.equal(plan.actions.some((action) => action.id === 'remove-workspace-state'), false);
  assert.ok(plan.notes.some((note) => note.includes('Workspace state is preserved')));
});

test('guided uninstaller makes destructive cleanup explicit', () => {
  const workspace = tempWorkspace();
  const options = parseArgs([
    '--dry-run',
    '--non-interactive',
    '--workspace',
    workspace,
    '--remove-state',
    '--remove-certs',
    '--untrust-local-cert',
    '--remove-network',
  ]);
  const plan = createUninstallPlan(options);

  for (const id of ['remove-workspace-state', 'remove-local-certs', 'untrust-local-cert', 'remove-web-network']) {
    const action = plan.actions.find((entry) => entry.id === id);
    assert.ok(action, `${id} should be planned`);
    assert.equal(action.requiresExplicitConfirmation, true);
  }
});

test('uninstall shell wrapper can emit JSON without prompting', () => {
  const workspace = tempWorkspace();
  const result = spawnSync('sh', [
    path.join(repoRoot, 'uninstall.sh'),
    '--dry-run',
    '--non-interactive',
    '--json',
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
  assert.ok(Array.isArray(report.actions));
  assert.ok(Array.isArray(report.actionResults));
  assert.equal(report.actionResults.every((item) => item.skipped), true);
});

test('guided uninstaller rejects an empty inline --workspace value', () => {
  assert.throws(() => parseArgs(['--workspace=']), { message: '--workspace requires a path.' });
});

test('guided uninstaller does not take the next option as the --workspace path', () => {
  for (const option of ['--json', '-h', '-y']) {
    assert.throws(() => parseArgs(['--workspace', option]), { message: '--workspace requires a path.' });
  }
});

test('uninstall help lists the short aliases for --yes and --help', () => {
  const result = spawnSync('sh', ['uninstall.sh', '-h'], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /-y, --yes/);
  assert.match(result.stdout, /-h, --help/);
});

test('guided uninstaller strict mode treats failed confirmed actions as failures', () => {
  assert.equal(hasFailedActionResult({ id: 'remove-workspace-state', ok: false }), true);
  assert.equal(hasFailedActionResult({ id: 'remove-workspace-state', ok: true }), false);
  assert.equal(hasFailedActionResult({ id: 'remove-workspace-state', skipped: true, ok: false }), false);
});
