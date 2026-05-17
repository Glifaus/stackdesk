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
const mcpCommand = path.join(binDir, 'stackdesk-mcp');
const env = {
  ...process.env,
  STACKDESK_BIN_DIR: binDir,
};
const workspaceEnvKeys = [
  'DEV_WORKSPACE_ROOT',
  'DEV_WORKSPACE_STATE_DIR',
  'DEV_WORKSPACE_SOURCE',
  'STACKDESK_SOURCE',
];

function withoutWorkspaceEnv(extraEnv = {}) {
  const next = { ...env, ...extraEnv };
  for (const key of workspaceEnvKeys) {
    delete next[key];
  }
  return next;
}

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
  assert.match(install.stdout, /Installed stackdesk-mcp/u);
  assert.equal(fs.lstatSync(appCommand).isSymbolicLink(), true);
  assert.equal(fs.lstatSync(devctlCommand).isSymbolicLink(), true);
  assert.equal(fs.lstatSync(mcpCommand).isSymbolicLink(), true);
  assert.equal(path.resolve(binDir, fs.readlinkSync(appCommand)), path.join(repoRoot, 'stackdesk'));
  assert.equal(path.resolve(binDir, fs.readlinkSync(devctlCommand)), path.join(repoRoot, 'devctl'));
  assert.equal(path.resolve(binDir, fs.readlinkSync(mcpCommand)), path.join(repoRoot, 'scripts', 'stackdesk-mcp-server.mjs'));

  const installedHelp = spawnSync(appCommand, ['--help'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(installedHelp.status, 0);
  assert.match(installedHelp.stdout, /StackDesk/u);
  assert.match(installedHelp.stdout, /stackdesk up/u);

  const workspaceParent = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk managed workspace parent '));
  const managedWorkspace = path.join(workspaceParent, 'workspace with spaces');
  const managedStateDir = path.join(workspaceParent, 'state dir with spaces');
  fs.mkdirSync(managedWorkspace);
  const localEnvFile = path.join(binDir, 'stackdesk.env');
  fs.writeFileSync(localEnvFile, [
    `DEV_WORKSPACE_ROOT='${managedWorkspace}'`,
    `DEV_WORKSPACE_STATE_DIR='${managedStateDir}'`,
    `DEV_WORKSPACE_SOURCE='${managedWorkspace}'`,
    '',
  ].join('\n'));

  const installedWorkspace = spawnSync(appCommand, ['workspace'], {
    cwd: repoRoot,
    env: withoutWorkspaceEnv({ STACKDESK_LOCAL_ENV: localEnvFile }),
    encoding: 'utf8',
  });
  assert.equal(installedWorkspace.status, 0, installedWorkspace.stderr);
  assert.equal(installedWorkspace.stdout.trim(), managedWorkspace);

  const installedToken = spawnSync(appCommand, ['token'], {
    cwd: repoRoot,
    env: withoutWorkspaceEnv({ STACKDESK_LOCAL_ENV: localEnvFile }),
    encoding: 'utf8',
  });
  assert.equal(installedToken.status, 0, installedToken.stderr);
  assert.equal(installedToken.stdout.trim(), path.join(managedStateDir, 'portal-write-token'));

  const installedDevctlHelp = spawnSync(appCommand, ['devctl', '--help'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(installedDevctlHelp.status, 0, installedDevctlHelp.stderr);
  assert.match(installedDevctlHelp.stdout, /StackDesk devctl/u);

  const devctlHelp = spawnSync(devctlCommand, ['--help'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(devctlHelp.status, 0);
  assert.match(devctlHelp.stdout, /StackDesk devctl/u);

  const runnerMcpHelp = spawnSync(appCommand, ['mcp'], {
    cwd: repoRoot,
    env,
    input: `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } })}\n`,
    encoding: 'utf8',
  });
  assert.equal(runnerMcpHelp.status, 0, runnerMcpHelp.stderr);
  assert.match(runnerMcpHelp.stdout, /"stackdesk-mcp"/u);

  const sshConfig = spawnSync(appCommand, [
    'mcp-opencode-config',
    'deploy@example.test',
    '--remote-path',
    '/opt/stackdesk',
    '--workspace',
    '/srv/projects',
    '--name',
    'stackdesk-vps',
  ], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  assert.equal(sshConfig.status, 0, sshConfig.stderr);
  const sshConfigJson = JSON.parse(sshConfig.stdout);
  assert.deepEqual(sshConfigJson.mcp['stackdesk-vps'].command, [
    'ssh',
    'deploy@example.test',
    'cd /opt/stackdesk && DEV_WORKSPACE_ROOT=/srv/projects ./stackdesk mcp',
  ]);

  const uninstall = run('uninstall-local.sh');
  assert.match(uninstall.stdout, new RegExp(`Removed ${appCommand.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.match(uninstall.stdout, new RegExp(`Removed ${devctlCommand.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.match(uninstall.stdout, new RegExp(`Removed ${mcpCommand.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.equal(fs.existsSync(appCommand), false);
  assert.equal(fs.existsSync(devctlCommand), false);
  assert.equal(fs.existsSync(mcpCommand), false);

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
