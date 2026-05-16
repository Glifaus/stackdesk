#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-install-smoke-'));
const appCommand = path.join(binDir, 'stackdesk');
const devctlCommand = path.join(binDir, 'stackdesk-devctl');
const env = {
  ...process.env,
  STACKDESK_BIN_DIR: binDir,
};

function run(script, extraEnv = {}) {
  const result = spawnSync('sh', [path.join(repoRoot, 'scripts', script)], {
    cwd: repoRoot,
    env: { ...env, ...extraEnv },
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(`${script} failed\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  }

  return result;
}

try {
  const install = run('install-local.sh');
  assert.match(install.stdout, /Installed stackdesk/u);
  assert.match(install.stdout, /Installed stackdesk-devctl/u);
  assert.equal(fs.lstatSync(appCommand).isSymbolicLink(), true);
  assert.equal(fs.lstatSync(devctlCommand).isSymbolicLink(), true);
  assert.equal(path.resolve(binDir, fs.readlinkSync(appCommand)), path.join(repoRoot, 'stackdesk'));
  assert.equal(path.resolve(binDir, fs.readlinkSync(devctlCommand)), path.join(repoRoot, 'devctl'));

  const installedHelp = spawnSync(appCommand, ['--help'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(installedHelp.status, 0);
  assert.match(installedHelp.stdout, /StackDesk/u);
  assert.match(installedHelp.stdout, /stackdesk up/u);

  const devctlHelp = spawnSync(devctlCommand, ['--help'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(devctlHelp.status, 0);
  assert.match(devctlHelp.stdout, /StackDesk devctl/u);

  const uninstall = run('uninstall-local.sh');
  assert.match(uninstall.stdout, new RegExp(`Removed ${appCommand.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.match(uninstall.stdout, new RegExp(`Removed ${devctlCommand.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.equal(fs.existsSync(appCommand), false);
  assert.equal(fs.existsSync(devctlCommand), false);

  const customName = 'stackdesk-devctl-smoke';
  const customTarget = path.join(binDir, customName);
  const customInstall = run('install-local.sh', { STACKDESK_COMMAND_NAME: customName });
  assert.match(customInstall.stdout, new RegExp(`Installed ${customName}`, 'u'));
  assert.equal(path.resolve(binDir, fs.readlinkSync(customTarget)), path.join(repoRoot, 'devctl'));
  const customUninstall = run('uninstall-local.sh', { STACKDESK_COMMAND_NAME: customName });
  assert.match(customUninstall.stdout, new RegExp(`Removed ${customTarget.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));

  console.log('Install-local smoke passed.');
} finally {
  fs.rmSync(binDir, { recursive: true, force: true });
}
