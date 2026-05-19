#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const args = new Set(process.argv.slice(2));

if (args.has('--help') || args.has('-h')) {
  process.stdout.write(`StackDesk clean install rehearsal

Usage:
  node scripts/clean-install-rehearsal.mjs [--runtime] [--keep-checkout] [--allow-dirty]

Options:
  --runtime        Also run make runtime-smoke from the clean checkout.
  --keep-checkout  Keep the temporary checkout for manual inspection.
  --allow-dirty    Allow rehearsing the current dirty working tree.

Environment:
  STACKDESK_REHEARSAL_EVIDENCE_DIR  Override the evidence output directory.
  STACKDESK_REHEARSAL_RUNTIME=1     Same as --runtime.
  STACKDESK_REHEARSAL_ALLOW_DIRTY=1 Same as --allow-dirty.
  STACKDESK_REHEARSAL_COREPACK=1    Run corepack prepare before pnpm install.
  STACKDESK_REHEARSAL_PORT=17777    Portal port used by the optional runtime lane.

The default lane avoids host package-manager mutation and does not start
long-lived Docker services. Raw evidence is written under .stackdesk-rehearsal/.
`);
  process.exit(0);
}

const runRuntime = args.has('--runtime') || process.env.STACKDESK_REHEARSAL_RUNTIME === '1';
const keepCheckout = args.has('--keep-checkout') || process.env.STACKDESK_REHEARSAL_KEEP_CHECKOUT === '1';
const allowDirty = args.has('--allow-dirty') || process.env.STACKDESK_REHEARSAL_ALLOW_DIRTY === '1';
const runCorepackPrepare = process.env.STACKDESK_REHEARSAL_COREPACK === '1';
const portalPort = process.env.STACKDESK_REHEARSAL_PORT ?? '17777';
const timestamp = new Date().toISOString().replaceAll(':', '').replace(/\.\d{3}Z$/u, 'Z');
const runtimeName = `stackdesk-rehearsal-${slugTimestamp(timestamp)}`;
const runtimeImage = `${runtimeName}:local`;
const runtimePortalToken = crypto.randomBytes(32).toString('base64url');
const evidenceDir = path.resolve(process.env.STACKDESK_REHEARSAL_EVIDENCE_DIR ?? path.join(repoRoot, '.stackdesk-rehearsal', timestamp));
const tempParent = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-clean-install-'));
const checkoutRoot = path.join(tempParent, 'stackdesk');
const commandLog = [];
const startedAt = new Date();
const source = sourceMetadata();
let failure = null;
let summary = null;
let infraStartedByRehearsal = false;

fs.mkdirSync(evidenceDir, { recursive: true });

try {
  if (source.dirty && !allowDirty) {
    throw new Error('Clean install rehearsal requires a clean git working tree. Commit/stash changes, or set STACKDESK_REHEARSAL_ALLOW_DIRTY=1 while developing.');
  }

  log(`copying source tree to ${checkoutRoot}`);
  copySourceTree(repoRoot, checkoutRoot);

  const environment = collectEnvironment();
  writeJson('environment.json', environment);
  writeText('environment.txt', renderEnvironment(environment));

  if (runCorepackPrepare) {
    const packageManager = readPackageManager();
    runStep('corepack-prepare', 'corepack', ['prepare', packageManager, '--activate']);
  }

  runStep('pnpm-install', 'pnpm', ['install', '--frozen-lockfile']);
  runStep('devctl-help', './devctl', ['--help']);

  const doctorBefore = runStep('doctor-before-init', './devctl', ['doctor']);
  writeJsonFromStdout('doctor-before-init.json', doctorBefore.stdout);

  runStep('devctl-init', './devctl', ['init']);

  const doctorAfter = runStep('doctor-after-init', './devctl', ['doctor']);
  writeJsonFromStdout('doctor-after-init.json', doctorAfter.stdout);

  runStep('install-local-smoke', 'pnpm', ['run', 'install-local:smoke']);
  runStep('release-check', 'make', ['release-check']);

  if (runRuntime) {
    const runtimeEnv = {
      DEV_PORTAL_PORT: portalPort,
      DEV_PORTAL_CONTAINER_NAME: runtimeName,
      DEV_PORTAL_SOCKET_PROXY_CONTAINER_NAME: `${runtimeName}-docker-proxy`,
      DEV_PORTAL_IMAGE: runtimeImage,
      DEV_PORTAL_WRITE_TOKEN: runtimePortalToken,
      DEV_GID: dockerSocketGroupId(),
      STACKDESK_PORTAL_URL: `http://127.0.0.1:${portalPort}`,
      STACKDESK_PORTAL_SMOKE_TOKEN: runtimePortalToken,
      STACKDESK_PORTAL_SMOKE_ATTEMPTS: '30',
      STACKDESK_PORTAL_SMOKE_NO_FALLBACK: '1',
      PORTAL_PROJECT: runtimeName,
    };
    const network = runStep('runtime-network-web', 'docker', ['network', 'inspect', 'web'], {}, { allowFailure: true });
    if (network.status !== 0) {
      runStep('runtime-infra-up', './devctl', ['infra-up']);
      infraStartedByRehearsal = true;
    }
    runStep('runtime-portal-up', 'make', ['portal-up'], runtimeEnv);
    runStep('runtime-smoke', 'make', ['runtime-smoke'], runtimeEnv);
  }
} catch (error) {
  failure = error;
} finally {
  if (runRuntime) {
    cleanupRuntimePortal();
    cleanupRuntimeImage();
    cleanupRuntimeInfra();
  }

  const finishedAt = new Date();
  summary = {
    ok: failure === null,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    elapsedSeconds: Number(((finishedAt.getTime() - startedAt.getTime()) / 1000).toFixed(1)),
    source,
    checkout: {
      strategy: 'isolated working-tree copy',
      kept: keepCheckout,
      path: keepCheckout ? checkoutRoot : null,
    },
    runtimeLane: runRuntime ? 'included' : 'not requested',
    hostMutation: {
      corepackPrepare: runCorepackPrepare,
      dockerRuntimeServices: runRuntime,
      dirtyWorkingTreeAllowed: allowDirty,
      infraStartedByRehearsal,
    },
    commands: commandLog.map((entry) => ({
      label: entry.label,
      status: entry.status,
      signal: entry.signal,
      durationMs: entry.durationMs,
      stdoutFile: entry.stdoutFile,
      stderrFile: entry.stderrFile,
    })),
    evidenceDir,
    failure: failure ? failure.message : null,
    limitations: [
      'This rehearsal copies the current working tree into an isolated temporary checkout; run it on a fresh VM for true blank-machine proof.',
      runRuntime
        ? 'The runtime lane cleans up its temporary portal and image; if it had to start Traefik, it attempts to stop the rehearsal Traefik project afterwards.'
        : 'The default lane records Docker/Compose readiness and runs release-check, but does not start runtime services unless --runtime is provided.',
      'Raw command logs can include local paths and should stay private unless reviewed and scrubbed.',
    ],
  };

  writeJson('summary.json', summary);
  writeText('summary.md', renderSummary(summary));

  if (!keepCheckout) {
    fs.rmSync(tempParent, { recursive: true, force: true });
  } else {
    log(`kept checkout at ${checkoutRoot}`);
  }
}

if (failure) {
  process.stderr.write(`\nClean install rehearsal failed. Evidence: ${evidenceDir}\n`);
  process.stderr.write(`${failure.message}\n`);
  process.exit(1);
}

process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
process.stderr.write(`Clean install rehearsal passed. Evidence: ${evidenceDir}\n`);

function copySourceTree(source, target) {
  fs.cpSync(source, target, {
    recursive: true,
    filter: (entryPath) => shouldCopy(entryPath, source),
  });
}

function shouldCopy(entryPath, root) {
  const relativePath = path.relative(root, entryPath);
  if (relativePath === '') {
    return true;
  }

  const portablePath = relativePath.split(path.sep).join('/');
  const parts = relativePath.split(path.sep);
  const name = path.basename(entryPath);

  if (parts.includes('.git') || parts.includes('node_modules') || parts.includes('.dev-workspace') || parts.includes('.stackdesk-rehearsal')) {
    return false;
  }

  if (relativePath === path.join('_dev', 'projects.yaml') || parts.includes('backups')) {
    return false;
  }

  if (name === '.DS_Store' || name.startsWith('pnpm-debug.log') || name.startsWith('npm-debug.log')) {
    return false;
  }

  if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) {
    return portablePath.startsWith('examples/fixtures/') || portablePath.startsWith('examples/sample-workspace/');
  }

  return true;
}

function collectEnvironment() {
  return {
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    osType: os.type(),
    node: process.version,
    packageManager: readPackageManager(),
    corepack: commandVersion('corepack', ['--version']),
    pnpm: commandVersion('pnpm', ['--version']),
    docker: commandVersion('docker', ['--version']),
    dockerCompose: commandVersion('docker', ['compose', 'version']),
    make: commandVersion('make', ['--version']),
  };
}

function commandVersion(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    cwd: repoRoot,
    env: commandEnv(),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
  });
  return {
    ok: result.status === 0,
    status: result.status,
    value: compact(result.stdout || result.stderr || result.error?.message),
  };
}

function dockerSocketGroupId() {
  try {
    return String(fs.statSync('/var/run/docker.sock').gid);
  } catch {
    return typeof process.getgid === 'function' ? String(process.getgid()) : '0';
  }
}

function readPackageManager() {
  const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  return packageJson.packageManager;
}

function runStep(label, command, commandArgs, extraEnv = {}, options = {}) {
  log(`running ${label}`);
  const started = Date.now();
  const result = spawnSync(command, commandArgs, {
    cwd: checkoutRoot,
    env: commandEnv(extraEnv),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 64,
  });
  const durationMs = Date.now() - started;
  const status = typeof result.status === 'number' ? result.status : 1;
  const stdoutName = `${label}.stdout.log`;
  const stderrName = `${label}.stderr.log`;
  writeText(stdoutName, result.stdout ?? '');
  writeText(stderrName, result.stderr || result.error?.message || '');

  commandLog.push({
    label,
    command,
    args: commandArgs,
    status,
    signal: result.signal,
    durationMs,
    stdoutFile: stdoutName,
    stderrFile: stderrName,
  });

  if (status !== 0 && !options.allowFailure) {
    throw new Error([
      `Command failed: ${label}`,
      `${command} ${commandArgs.join(' ')}`,
      compact(result.stdout),
      compact(result.stderr || result.error?.message),
    ].filter(Boolean).join('\n'));
  }

  return {
    status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function cleanupRuntimePortal() {
  if (!fs.existsSync(checkoutRoot)) {
    return;
  }

  log(`cleaning runtime portal ${runtimeName}`);
  const started = Date.now();
  const result = spawnSync('docker', [
    'compose',
    '-p',
    runtimeName,
    '-f',
    path.join(checkoutRoot, 'dev-portal', 'compose.yaml'),
    'down',
    '--remove-orphans',
  ], {
    cwd: checkoutRoot,
    env: commandEnv({
      DEV_PORTAL_CONTAINER_NAME: runtimeName,
      DEV_PORTAL_SOCKET_PROXY_CONTAINER_NAME: `${runtimeName}-docker-proxy`,
      DEV_PORTAL_PORT: portalPort,
      DEV_PORTAL_IMAGE: runtimeImage,
      DEV_GID: dockerSocketGroupId(),
      PORTAL_PROJECT: runtimeName,
    }),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 16,
  });
  const durationMs = Date.now() - started;
  const status = typeof result.status === 'number' ? result.status : 1;
  const stdoutName = 'runtime-cleanup.stdout.log';
  const stderrName = 'runtime-cleanup.stderr.log';
  writeText(stdoutName, result.stdout ?? '');
  writeText(stderrName, result.stderr || result.error?.message || '');
  commandLog.push({
    label: 'runtime-cleanup',
    command: 'docker',
    args: ['compose', '-p', runtimeName, '-f', 'dev-portal/compose.yaml', 'down', '--remove-orphans'],
    status,
    signal: result.signal,
    durationMs,
    stdoutFile: stdoutName,
    stderrFile: stderrName,
  });

  if (status !== 0) {
    log(`runtime cleanup did not complete: ${compact(result.stderr || result.error?.message)}`);
  }
}

function cleanupRuntimeImage() {
  if (!fs.existsSync(checkoutRoot)) {
    return;
  }

  log(`cleaning runtime image ${runtimeImage}`);
  const started = Date.now();
  const result = spawnSync('docker', ['image', 'rm', runtimeImage], {
    cwd: checkoutRoot,
    env: commandEnv(),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 16,
  });
  const durationMs = Date.now() - started;
  const status = typeof result.status === 'number' ? result.status : 1;
  const stdoutName = 'runtime-image-cleanup.stdout.log';
  const stderrName = 'runtime-image-cleanup.stderr.log';
  writeText(stdoutName, result.stdout ?? '');
  writeText(stderrName, result.stderr || result.error?.message || '');
  commandLog.push({
    label: 'runtime-image-cleanup',
    command: 'docker',
    args: ['image', 'rm', runtimeImage],
    status,
    signal: result.signal,
    durationMs,
    stdoutFile: stdoutName,
    stderrFile: stderrName,
  });

  if (status !== 0) {
    log(`runtime image cleanup did not complete: ${compact(result.stderr || result.error?.message)}`);
  }
}

function cleanupRuntimeInfra() {
  if (!infraStartedByRehearsal || !fs.existsSync(checkoutRoot)) {
    return;
  }

  log('cleaning runtime Traefik project');
  const started = Date.now();
  const result = spawnSync('docker', [
    'compose',
    '-p',
    'stackdesk-traefik',
    '-f',
    path.join(checkoutRoot, '_infra', 'traefik', 'compose.yaml'),
    'down',
    '--remove-orphans',
  ], {
    cwd: checkoutRoot,
    env: commandEnv(),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 16,
  });
  const durationMs = Date.now() - started;
  const status = typeof result.status === 'number' ? result.status : 1;
  const stdoutName = 'runtime-infra-cleanup.stdout.log';
  const stderrName = 'runtime-infra-cleanup.stderr.log';
  writeText(stdoutName, result.stdout ?? '');
  writeText(stderrName, result.stderr || result.error?.message || '');
  commandLog.push({
    label: 'runtime-infra-cleanup',
    command: 'docker',
    args: ['compose', '-p', 'stackdesk-traefik', '-f', '_infra/traefik/compose.yaml', 'down', '--remove-orphans'],
    status,
    signal: result.signal,
    durationMs,
    stdoutFile: stdoutName,
    stderrFile: stderrName,
  });

  if (status !== 0) {
    log(`runtime infra cleanup did not complete: ${compact(result.stderr || result.error?.message)}`);
  }
}

function commandEnv(extra = {}) {
  const env = {
    ...hostEnvironment(),
    CI: '1',
    FORCE_COLOR: '0',
    ...extra,
  };

  for (const key of [
    'DEV_WORKSPACE_ROOT',
    'DEV_WORKSPACE_STATE_DIR',
    'DEV_WORKSPACE_SOURCE',
    'DEV_WORKSPACE_REGISTRY',
    'DEV_WORKSPACE_BACKUP_DIR',
    'STACKDESK_SOURCE',
    'STACKDESK_PORTAL_URL',
    'DEV_PORTAL_PORT',
    'PUBLIC_FALLBACK_URL',
  ]) {
    if (!Object.hasOwn(extra, key)) {
      delete env[key];
    }
  }

  return env;
}

function hostEnvironment() {
  const allowedKeys = [
    'PATH',
    'HOME',
    'USER',
    'LOGNAME',
    'SHELL',
    'TMPDIR',
    'TEMP',
    'TMP',
    'LANG',
    'LC_ALL',
    'LC_CTYPE',
    'TERM',
    'DOCKER_HOST',
    'DOCKER_CONTEXT',
    'DOCKER_CONFIG',
    'COREPACK_HOME',
    'PNPM_HOME',
    'XDG_CACHE_HOME',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'HTTP_PROXY',
    'HTTPS_PROXY',
    'NO_PROXY',
    'http_proxy',
    'https_proxy',
    'no_proxy',
    'SSL_CERT_FILE',
    'NODE_EXTRA_CA_CERTS',
  ];
  return Object.fromEntries(allowedKeys
    .filter((key) => process.env[key] !== undefined)
    .map((key) => [key, process.env[key]]));
}

function sourceMetadata() {
  const commit = spawnText('git', ['rev-parse', 'HEAD']);
  const branch = spawnText('git', ['branch', '--show-current']);
  const status = spawnText('git', ['status', '--short']);
  return {
    commit: commit.ok ? commit.value : null,
    branch: branch.ok ? branch.value : null,
    dirty: status.ok ? status.value.length > 0 : null,
    status: status.ok ? status.value : null,
  };
}

function spawnText(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    cwd: repoRoot,
    env: commandEnv(),
    encoding: 'utf8',
  });
  return {
    ok: result.status === 0,
    value: compact(result.stdout || result.stderr || result.error?.message),
  };
}

function writeJsonFromStdout(fileName, stdout) {
  try {
    writeJson(fileName, JSON.parse(stdout));
  } catch (error) {
    writeJson(fileName, {
      parseError: error.message,
      stdout: compact(stdout),
    });
  }
}

function writeJson(fileName, value) {
  fs.writeFileSync(path.join(evidenceDir, fileName), `${JSON.stringify(value, null, 2)}\n`);
}

function writeText(fileName, value) {
  fs.writeFileSync(path.join(evidenceDir, fileName), value);
}

function renderEnvironment(environment) {
  const rows = [
    ['OS', `${environment.osType} ${environment.osRelease}`],
    ['Platform', `${environment.platform} ${environment.arch}`],
    ['Node', environment.node],
    ['Package manager', environment.packageManager],
    ['Corepack', environment.corepack.value],
    ['pnpm', environment.pnpm.value],
    ['Docker', environment.docker.value],
    ['Docker Compose', environment.dockerCompose.value],
    ['make', environment.make.value.split('\n')[0] ?? ''],
  ];
  return `${rows.map(([label, value]) => `${label}: ${value}`).join('\n')}\n`;
}

function renderSummary(value) {
  const commandRows = value.commands
    .map((entry) => `| ${entry.label} | ${entry.status} | ${entry.durationMs} |`)
    .join('\n');
  return `# Clean Install Rehearsal

- Result: ${value.ok ? 'passed' : 'failed'}
- Started: ${value.startedAt}
- Finished: ${value.finishedAt}
- Elapsed: ${value.elapsedSeconds}s
- Commit: ${value.source.commit ?? 'unknown'}
- Branch: ${value.source.branch ?? 'unknown'}
- Runtime lane: ${value.runtimeLane}
- Source dirty: ${value.source.dirty === true ? 'yes' : 'no'}
- Evidence directory: ${relativeEvidencePath(value.evidenceDir)}

| Command | Status | Duration ms |
| --- | ---: | ---: |
${commandRows}

## Limitations

${value.limitations.map((item) => `- ${item}`).join('\n')}

${value.failure ? `## Failure\n\n${value.failure}\n` : ''}
`;
}

function slugTimestamp(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '').slice(0, 48);
}

function relativeEvidencePath(value) {
  const relativePath = path.relative(repoRoot, value);
  if (!relativePath.startsWith('..') && !path.isAbsolute(relativePath)) {
    return relativePath.split(path.sep).join('/');
  }
  return '<external evidence directory>';
}

function compact(value) {
  return String(value ?? '').trim().slice(0, 4000);
}

function log(message) {
  process.stderr.write(`[clean-install] ${message}\n`);
}
