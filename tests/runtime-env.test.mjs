import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '..');

function setup() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-runtime-env-')));
  const saved = path.join(base, 'saved');
  const other = path.join(base, 'other');
  fs.mkdirSync(saved);
  fs.mkdirSync(path.join(other, 'shop'), { recursive: true });
  fs.writeFileSync(path.join(other, 'shop', 'compose.yaml'), 'services: {}\n');
  const localEnv = path.join(base, 'stackdesk.env');
  fs.writeFileSync(localEnv, [
    `DEV_WORKSPACE_ROOT='${saved}'`,
    `DEV_WORKSPACE_STATE_DIR='${path.join(saved, '.dev-workspace')}'`,
    `DEV_WORKSPACE_SOURCE='${saved}'`,
    '',
  ].join('\n'));
  return { saved, other, localEnv };
}

function run(script, args, env, input) {
  const clean = { ...process.env };
  delete clean.DEV_WORKSPACE_ROOT;
  delete clean.DEV_WORKSPACE_STATE_DIR;
  delete clean.DEV_WORKSPACE_SOURCE;
  return spawnSync(process.execPath, [path.join(repoRoot, script), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: { ...clean, ...env },
    input,
  });
}

test('stackdesk uses the workspace saved by the installer', () => {
  const { saved, localEnv } = setup();
  const result = run('scripts/stackdesk-runner.mjs', ['discover'], { STACKDESK_LOCAL_ENV: localEnv });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).root, saved);
});

test('DEV_WORKSPACE_ROOT replaces the whole saved workspace, not only its root', () => {
  const { other, localEnv } = setup();
  const result = run('scripts/stackdesk-runner.mjs', ['discover'], { STACKDESK_LOCAL_ENV: localEnv, DEV_WORKSPACE_ROOT: other });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).projects.map((project) => project.relativePath), ['shop']);
});

test('the MCP server honours DEV_WORKSPACE_ROOT over the saved workspace', () => {
  const { other, localEnv } = setup();
  const request = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'stackdesk_workspace_info', arguments: {} } };
  const result = run('scripts/stackdesk-mcp-server.mjs', [], { STACKDESK_LOCAL_ENV: localEnv, DEV_WORKSPACE_ROOT: other }, `${JSON.stringify(request)}\n`);
  assert.equal(result.stderr, '');
  assert.ok(result.stdout.includes(path.join(other, '.dev-workspace')), result.stdout);
});

test('start, stop, restart and status with a project name act on that project only', () => {
  const { localEnv, saved } = setup();
  const bin = path.join(path.dirname(saved), 'bin');
  const calls = path.join(path.dirname(saved), 'docker-calls');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'docker'), `#!/bin/sh\necho "$@" >> '${calls}'\n`, { mode: 0o755 });
  const env = { STACKDESK_LOCAL_ENV: localEnv, PATH: `${bin}${path.delimiter}${process.env.PATH}` };

  for (const command of ['start', 'stop', 'restart', 'status']) {
    const result = run('scripts/stackdesk-runner.mjs', [command, 'missing-project'], env);
    assert.notEqual(result.status, 0, command);
    assert.match(result.stderr, /missing-project/, command);
  }
  assert.equal(fs.existsSync(calls), false, 'no command may touch the StackDesk stack');
});
