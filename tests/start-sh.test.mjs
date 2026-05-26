import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '..');
const startScript = path.join(repoRoot, 'start.sh');

test('quick start shell script has valid sh syntax', () => {
  const result = spawnSync('sh', ['-n', startScript], {
    cwd: repoRoot,
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr);
});

test('quick start help documents routing modes', () => {
  const result = spawnSync('sh', [startScript, '--help'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /--mode MODE/u);
  assert.match(result.stdout, /traefik-https/u);
  assert.match(result.stdout, /localhost/u);
  assert.match(result.stdout, /portal/u);
});

test('quick start portal dry-run does not require interactive input', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-start-sh-'));
  const result = spawnSync('sh', [
    startScript,
    '--dry-run',
    '--mode',
    'portal',
    '--workspace',
    workspace,
  ], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 60000,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /StackDesk quick start/u);
  assert.match(result.stdout, /mode:\s+portal/u);
  assert.match(result.stdout, /portal-up/u);
  assert.match(result.stdout, /Dry run complete/u);
});

test('quick start project dry-run infers the managed workspace', () => {
  const projectPath = path.join(repoRoot, 'examples', 'fixtures', 'node-api');
  const inferredWorkspace = path.join(repoRoot, 'examples', 'fixtures');
  const result = spawnSync('sh', [
    startScript,
    '--dry-run',
    '--project',
    projectPath,
    '--mode',
    'localhost',
  ], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 60000,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Project onboarding preview/u);
  assert.match(result.stdout, new RegExp(`${inferredWorkspace.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}/\\.dev-workspace`, 'u'));
  assert.match(result.stdout, /compose\.localhost\.yaml/u);
  assert.match(result.stdout, /Dry run complete/u);
});
