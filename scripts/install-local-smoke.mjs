#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-install-smoke-'));
const commandName = 'stackdesk-devctl-smoke';
const target = path.join(binDir, commandName);
const env = {
  ...process.env,
  STACKDESK_BIN_DIR: binDir,
  STACKDESK_COMMAND_NAME: commandName,
};

function run(script) {
  const result = spawnSync('sh', [path.join(repoRoot, 'scripts', script)], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(`${script} failed\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  }

  return result;
}

try {
  const install = run('install-local.sh');
  assert.match(install.stdout, new RegExp(`Installed ${commandName}`, 'u'));
  assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
  assert.equal(path.resolve(binDir, fs.readlinkSync(target)), path.join(repoRoot, 'devctl'));

  const installedHelp = spawnSync(target, ['--help'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(installedHelp.status, 0);
  assert.match(installedHelp.stdout, /StackDesk devctl/u);

  const uninstall = run('uninstall-local.sh');
  assert.match(uninstall.stdout, new RegExp(`Removed ${target.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.equal(fs.existsSync(target), false);
  console.log('Install-local smoke passed.');
} finally {
  fs.rmSync(binDir, { recursive: true, force: true });
}
