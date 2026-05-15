import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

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
