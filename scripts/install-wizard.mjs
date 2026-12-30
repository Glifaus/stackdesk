#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, '..');
const PACKAGE_JSON = JSON.parse(fs.readFileSync(path.join(REPO_DIR, 'package.json'), 'utf8'));
const MINIMUM_NODE_VERSION = PACKAGE_JSON.engines?.node?.replace(/^[^\d]*/, '') || '22.13.0';
const PACKAGE_MANAGER = PACKAGE_JSON.packageManager ?? 'pnpm@latest';
const [PACKAGE_MANAGER_NAME, PACKAGE_MANAGER_VERSION] = PACKAGE_MANAGER.split('@');
const DEFAULT_WORKSPACE = process.env.DEV_WORKSPACE_ROOT || REPO_DIR;
const PORTAL_PROJECT = process.env.PORTAL_PROJECT || 'stackdesk';
const PORTAL_COMPOSE = path.join(REPO_DIR, 'dev-portal', 'compose.yaml');
const LOCAL_CONFIG_FILE = path.join(REPO_DIR, '.stackdesk.env');

const HELP = `StackDesk guided installer

Usage:
  ./install.sh [options]
  node scripts/install-wizard.mjs [options]

Options:
  --dry-run          Show the environment report and planned actions only.
  --non-interactive  Do not prompt. Useful for CI or support reports.
  -y, --yes          Accept safe prompts automatically.
  --no-start         Do not start Traefik or the portal.
  --trust-local-cert Offer to install StackDesk's local HTTPS root CA in the OS trust store.
  --json            Print a machine-readable report.
  --workspace PATH   Workspace root StackDesk should manage. Saved locally in .stackdesk.env.
  --no-open-docker   Do not offer to open Docker Desktop or OrbStack.
  --strict          Exit non-zero when required checks are not ready.
  -h, --help         Show this help.
`;

export function parseArgs(argv) {
  const options = {
    dryRun: false,
    nonInteractive: false,
    yes: false,
    start: true,
    trustLocalCert: false,
    json: false,
    openDocker: true,
    strict: false,
    workspace: DEFAULT_WORKSPACE,
    workspaceExplicit: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--non-interactive') {
      options.nonInteractive = true;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg === '--no-start') {
      options.start = false;
    } else if (arg === '--trust-local-cert') {
      options.trustLocalCert = true;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--no-open-docker') {
      options.openDocker = false;
    } else if (arg === '--strict') {
      options.strict = true;
    } else if (arg === '--workspace') {
      index += 1;
      if (!argv[index] || /^(--|-[hy]$)/u.test(argv[index])) {
        throw new Error('--workspace requires a path.');
      }
      options.workspace = path.resolve(argv[index]);
      options.workspaceExplicit = true;
    } else if (arg.startsWith('--workspace=')) {
      const value = arg.slice('--workspace='.length);
      if (!value) {
        throw new Error('--workspace requires a path.');
      }
      options.workspace = path.resolve(value);
      options.workspaceExplicit = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (options.yes) {
    options.nonInteractive = false;
  }

  return options;
}

function run(command, args = [], options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? REPO_DIR,
    encoding: 'utf8',
    env: { ...process.env, ...(options.env ?? {}) },
    timeout: options.timeout ?? 120000,
  });

  return {
    command: [command, ...args].join(' '),
    status: result.status,
    ok: result.status === 0,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
    error: result.error ? result.error.message : null,
  };
}

function commandExists(command) {
  return run('sh', ['-lc', `command -v ${shellQuote(command)}`], { timeout: 10000 }).ok;
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function checkCommand(command, args = [], hint = null) {
  const result = run(command, args, { timeout: 20000 });
  return {
    ok: result.ok,
    command: result.command,
    output: result.stdout || result.stderr || result.error,
    hint,
  };
}

function compareSemver(left, right) {
  const a = String(left).split('.').map((part) => Number.parseInt(part, 10) || 0);
  const b = String(right).split('.').map((part) => Number.parseInt(part, 10) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if ((a[index] ?? 0) > (b[index] ?? 0)) return 1;
    if ((a[index] ?? 0) < (b[index] ?? 0)) return -1;
  }
  return 0;
}

function macAppExists(appName) {
  if (process.platform !== 'darwin') {
    return false;
  }

  const home = process.env.HOME || '';
  return [
    `/Applications/${appName}.app`,
    home ? path.join(home, 'Applications', `${appName}.app`) : null,
  ].filter(Boolean).some((candidate) => fs.existsSync(candidate));
}

function workspaceState(options) {
  const workspace = path.resolve(options.workspace);
  const stateDir = options.workspaceExplicit
    ? path.join(workspace, '.dev-workspace')
    : process.env.DEV_WORKSPACE_STATE_DIR || path.join(workspace, '.dev-workspace');
  const registryPath = path.join(stateDir, 'projects.yaml');
  return { workspace, stateDir, registryPath };
}

function dependencyInstalled(packageName) {
  return fs.existsSync(path.join(REPO_DIR, 'node_modules', packageName));
}

function addCheck(checks, id, ok, message, details = {}, severity = 'error', hint = null) {
  checks.push({ id, ok: Boolean(ok), severity, message, details, hint });
}

// Node.js 25 and later do not include Corepack, so npx fetches the pinned pnpm.
export function dependencyInstallCommand({ pnpmOk, corepackOk }) {
  const runner = pnpmOk || corepackOk ? [PACKAGE_MANAGER_NAME] : ['npx', '--yes', PACKAGE_MANAGER];
  return [...runner, 'install', '--frozen-lockfile'];
}

export function createInstallPlan(options = {}) {
  const checks = [];
  const actions = [];
  const notes = [];
  const workspace = workspaceState(options);
  const platformSupport = platformSupportState();
  const nodeOk = compareSemver(process.versions.node, MINIMUM_NODE_VERSION) >= 0;

  addCheck(checks, 'platform-support', platformSupport.ok, platformSupport.message, platformSupport.details, platformSupport.ok ? 'warning' : 'error', platformSupport.hint);

  addCheck(checks, 'node-version', nodeOk, nodeOk
    ? `Node.js ${process.versions.node} is ready`
    : `Node.js ${process.versions.node} is below ${MINIMUM_NODE_VERSION}`, {
    current: process.versions.node,
    minimum: MINIMUM_NODE_VERSION,
  }, 'error', `Install Node.js >= ${MINIMUM_NODE_VERSION}.`);

  addCheck(checks, 'checkout', fs.existsSync(path.join(REPO_DIR, 'devctl')) && fs.existsSync(path.join(REPO_DIR, 'dev-portal', 'compose.yaml')), 'StackDesk checkout is complete', {
    repo: REPO_DIR,
  }, 'error', 'Run the installer from a complete StackDesk checkout.');

  const workspaceExists = fs.existsSync(workspace.workspace);
  addCheck(checks, 'workspace-root', workspaceExists, `Workspace root: ${workspace.workspace}`, {
    workspace: workspace.workspace,
  }, workspaceExists ? 'warning' : 'error', 'Create the workspace folder before starting StackDesk.');
  if (!workspaceExists) {
    actions.push({
      id: 'create-workspace',
      label: 'Create workspace folder',
      command: ['mkdir', '-p', workspace.workspace],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      reason: 'StackDesk keeps the project registry and local state under this workspace.',
    });
  }

  const corepack = checkCommand('corepack', ['--version'], 'Install Node.js with Corepack enabled, then run corepack enable.');
  addCheck(checks, 'corepack', corepack.ok, corepack.ok ? 'Corepack is available' : 'Corepack is missing', corepack, 'warning', 'Recent Node.js versions do not include it. StackDesk can use npx instead.');

  const pnpm = checkCommand(PACKAGE_MANAGER_NAME, ['--version'], `Run corepack prepare ${PACKAGE_MANAGER} --activate.`);
  const pnpmOk = pnpm.ok && (!PACKAGE_MANAGER_VERSION || pnpm.output?.startsWith(PACKAGE_MANAGER_VERSION));
  addCheck(checks, 'pnpm', pnpmOk, pnpmOk
    ? `${PACKAGE_MANAGER} is available`
    : `${PACKAGE_MANAGER} is not active`, {
    ...pnpm,
    expected: PACKAGE_MANAGER,
  }, 'warning', corepack.ok ? `Run corepack prepare ${PACKAGE_MANAGER} --activate.` : 'Nothing to do: npx fetches it when needed.');
  if (!pnpmOk && corepack.ok && PACKAGE_MANAGER_VERSION) {
    actions.push({
      id: 'activate-package-manager',
      label: `Activate ${PACKAGE_MANAGER}`,
      command: ['corepack', 'prepare', PACKAGE_MANAGER, '--activate'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      reason: 'Uses the package manager version pinned in package.json.',
    });
  }

  const depsOk = dependencyInstalled('yaml');
  addCheck(checks, 'node-dependencies', depsOk, depsOk ? 'Node dependencies are installed' : 'Node dependencies are missing', {
    package: 'yaml',
    nodeModules: path.join(REPO_DIR, 'node_modules'),
  }, 'error', `Run ${dependencyInstallCommand({ pnpmOk, corepackOk: corepack.ok }).join(' ')}.`);
  if (!depsOk) {
    actions.push({
      id: 'install-dependencies',
      label: 'Install StackDesk Node dependencies',
      command: dependencyInstallCommand({ pnpmOk, corepackOk: corepack.ok }),
      cwd: REPO_DIR,
      requiresConfirmation: true,
      reason: 'StackDesk needs its locked runtime dependencies before devctl and the portal can run.',
    });
  }

  const dockerCli = checkCommand('docker', ['--version'], 'Install Docker Desktop, OrbStack or Docker Engine.');
  addCheck(checks, 'docker-cli', dockerCli.ok, dockerCli.ok ? 'Docker CLI is available' : 'Docker CLI is missing', dockerCli, 'error', 'Install Docker Desktop, OrbStack or Docker Engine with the Compose plugin.');

  const dockerCompose = checkCommand('docker', ['compose', 'version'], 'Install a Docker distribution with the Compose plugin.');
  addCheck(checks, 'docker-compose', dockerCompose.ok, dockerCompose.ok ? 'Docker Compose plugin is available' : 'Docker Compose plugin is missing', dockerCompose, 'error', 'Install Docker Compose v2 through your Docker provider.');

  const dockerInfo = checkCommand('docker', ['info', '--format', '{{json .ServerVersion}}'], 'Start Docker Desktop, OrbStack or the Docker daemon.');
  addCheck(checks, 'docker-daemon', dockerInfo.ok, dockerInfo.ok ? 'Docker daemon is responding' : 'Docker daemon is not responding', dockerInfo, 'error', 'Start your Docker provider, then rerun ./install.sh.');

  const providers = detectProviders();
  notes.push(...providerNotes(providers));
  notes.push(...platformNotes(platformSupport));
  if (dockerCli.ok && dockerCompose.ok && !dockerInfo.ok && options.openDocker !== false) {
    const openAction = dockerOpenAction(providers);
    if (openAction) {
      actions.push(openAction);
    }
  }

  if (!fs.existsSync(workspace.registryPath)) {
    actions.push({
      id: 'init-workspace',
      label: 'Initialize StackDesk workspace state',
      command: ['./devctl', 'init'],
      cwd: REPO_DIR,
      env: workspaceEnv(workspace),
      requiresConfirmation: true,
      reason: 'Creates .dev-workspace/projects.yaml if it does not exist.',
    });
  }

  const localConfig = localConfigState(workspace);
  addCheck(checks, 'workspace-config', localConfig.ready, localConfig.ready
    ? `Local workspace config is saved: ${localConfig.file}`
    : `Local workspace config will be saved: ${localConfig.file}`, localConfig, 'warning', 'Confirm the installer action so stackdesk up keeps using this workspace.');
  if (!localConfig.ready) {
    actions.push({
      id: 'write-local-config',
      label: 'Save StackDesk workspace selection',
      kind: 'write-local-config',
      command: ['write-file', LOCAL_CONFIG_FILE],
      cwd: REPO_DIR,
      workspace,
      requiresConfirmation: true,
      reason: 'Writes .stackdesk.env in the StackDesk checkout so stackdesk up, stackdesk status and stackdesk token reuse this workspace root.',
    });
  }

  const localCommand = localCommandState();
  addCheck(checks, 'local-command', localCommand.ready, localCommand.ready
    ? `Local command is installed: ${localCommand.command}`
    : `Local command is not installed yet: ${localCommand.command}`, localCommand, 'warning', `Run make install-local or confirm the installer action.`);
  if (!localCommand.ready) {
    actions.push({
      id: 'install-local-command',
      label: 'Install local stackdesk command',
      command: ['sh', 'scripts/install-local.sh'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      reason: 'Adds stackdesk and stackdesk-devctl symlinks so you can start StackDesk from any terminal.',
    });
  }

  const readyForDockerStart = dockerCli.ok && dockerCompose.ok && dockerInfo.ok;
  if (options.start !== false) {
    const tlsConfigured = fs.existsSync(path.join(REPO_DIR, '_infra', 'traefik', 'certs', 'stackdesk-local.crt'))
      && fs.existsSync(path.join(REPO_DIR, '_infra', 'traefik', 'certs', 'stackdesk-local.key'))
      && fs.existsSync(path.join(REPO_DIR, '_infra', 'traefik', 'certs', 'stackdesk-local-root-ca.crt'))
      && fs.existsSync(path.join(REPO_DIR, '_infra', 'traefik', 'certs', 'stackdesk-local-root-ca.key'))
      && fs.existsSync(path.join(REPO_DIR, '_infra', 'traefik', 'dynamic', 'tls-local.yaml'));
    if (!tlsConfigured) {
      actions.push({
        id: 'init-tls',
        label: 'Initialize local HTTPS certificate',
        command: ['./devctl', 'tls', 'init'],
        cwd: REPO_DIR,
        env: workspaceEnv(workspace),
        requiresConfirmation: true,
        reason: 'Generates StackDesk local TLS files so Traefik can serve project URLs over HTTPS.',
      });
    }
    if (options.trustLocalCert) {
      actions.push({
        id: 'trust-local-cert',
        label: 'Trust StackDesk local HTTPS root CA',
        command: ['./devctl', 'tls', 'trust'],
        cwd: REPO_DIR,
        env: workspaceEnv(workspace),
        requiresConfirmation: true,
        requiresExplicitConfirmation: true,
        reason: 'Installs the local StackDesk root CA in the OS/user trust store so browsers show a clean local padlock.',
      });
    } else {
      notes.push('Local HTTPS can serve without OS trust, but browsers will warn until you run ./devctl tls trust or rerun the installer with --trust-local-cert.');
    }
    actions.push({
      id: 'start-traefik',
      label: 'Start StackDesk Traefik',
      command: ['./devctl', 'infra-up'],
      cwd: REPO_DIR,
      env: workspaceEnv(workspace),
      requiresConfirmation: true,
      requires: ['docker-daemon'],
      blocked: !readyForDockerStart,
      reason: 'Creates the web Docker network when needed and starts the local Traefik router.',
    });
    actions.push({
      id: 'start-portal',
      label: 'Start StackDesk portal',
      command: ['docker', 'compose', '-p', PORTAL_PROJECT, '-f', PORTAL_COMPOSE, 'up', '-d', '--build'],
      cwd: REPO_DIR,
      env: workspaceEnv(workspace),
      requiresConfirmation: true,
      requires: ['docker-daemon'],
      blocked: !readyForDockerStart,
      reason: 'Starts the dashboard at http://127.0.0.1:7777 and http://stackdesk.localhost.',
    });
  }

  const requiredFailures = checks.filter((check) => !check.ok && check.severity === 'error');
  return {
    ok: requiredFailures.length === 0,
    readyToStart: requiredFailures.filter((check) => ['docker-cli', 'docker-compose', 'docker-daemon', 'node-dependencies'].includes(check.id)).length === 0,
    generatedAt: new Date().toISOString(),
    repo: REPO_DIR,
    workspace,
    system: {
      platform: process.platform,
      arch: process.arch,
      node: process.versions.node,
      packageManager: PACKAGE_MANAGER,
      isWsl: platformSupport.details.isWsl,
    },
    providers,
    checks,
    actions,
    notes,
  };
}

function wslRuntimeInfo() {
  if (process.platform !== 'linux') {
    return { detected: false, version: null };
  }

  let detected = false;
  let version = null;
  for (const filePath of ['/proc/version', '/proc/sys/kernel/osrelease']) {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      if (/microsoft|wsl/iu.test(content)) {
        detected = true;
      }
      if (/wsl2|microsoft-standard/iu.test(content)) {
        version = '2';
      }
    } catch {
      // Ignore missing procfs files on non-standard Linux hosts.
    }
  }
  return { detected, version };
}

function platformSupportState() {
  const wsl = wslRuntimeInfo();
  if (process.platform === 'win32') {
    return {
      ok: false,
      message: 'Native Windows runtime is not supported in StackDesk v1.0',
      hint: 'Run StackDesk inside WSL2 with Docker Desktop WSL integration enabled.',
      details: {
        platform: process.platform,
        isWsl: false,
        wslVersion: null,
        supportedRuntime: 'WSL2',
        reason: 'Traefik and the Docker socket proxy expect a Linux Docker socket at /var/run/docker.sock.',
      },
    };
  }

  return {
    ok: true,
    message: wsl.detected
      ? 'WSL Linux runtime detected; Docker checks will confirm readiness'
      : `${process.platform} runtime is supported`,
    hint: null,
    details: {
      platform: process.platform,
      isWsl: wsl.detected,
      wslVersion: wsl.version,
      supportedRuntime: wsl.detected ? 'WSL2 recommended' : process.platform,
    },
  };
}

function detectProviders() {
  return {
    dockerDesktop: {
      installed: macAppExists('Docker'),
      appName: 'Docker',
      kind: 'docker-provider',
    },
    orbStack: {
      installed: macAppExists('OrbStack'),
      appName: 'OrbStack',
      kind: 'docker-provider',
    },
    colima: {
      installed: commandExists('colima'),
      kind: 'docker-provider',
    },
    ddev: {
      installed: commandExists('ddev'),
      kind: 'dev-environment',
    },
  };
}

function platformNotes(platformSupport) {
  const notes = [];
  if (platformSupport.details.isWsl) {
    notes.push('WSL detected. Keep your projects under the WSL filesystem when possible and enable Docker Desktop WSL integration for this distro.');
    notes.push('If you browse from Windows and want a clean HTTPS padlock, import _infra/traefik/certs/stackdesk-local-root-ca.crt into the Windows CurrentUser Root store.');
  }
  if (process.platform === 'win32') {
    notes.push('Run the v1.0 Docker runtime from WSL2. Native Windows named-pipe Docker support is planned, but not part of this release.');
  }
  return notes;
}

function providerNotes(providers) {
  const notes = [];
  if (providers.ddev.installed) {
    notes.push('DDEV detected. StackDesk can coexist with it, but still needs a Docker-compatible daemon because DDEV is not a Docker provider by itself.');
  }
  if (providers.orbStack.installed) {
    notes.push('OrbStack detected. It can provide the Docker daemon StackDesk needs.');
  }
  if (providers.dockerDesktop.installed) {
    notes.push('Docker Desktop detected. If Docker is stopped, the installer can open it and wait for docker info.');
  }
  if (providers.colima.installed) {
    notes.push('Colima detected. Start it manually with colima start before running StackDesk, or keep using another Docker provider.');
  }
  if (!providers.dockerDesktop.installed && !providers.orbStack.installed && !providers.colima.installed && process.platform === 'darwin') {
    notes.push('No local Docker provider app was detected on macOS. Install Docker Desktop or OrbStack before starting StackDesk.');
  }
  return notes;
}

function dockerOpenAction(providers) {
  if (process.platform !== 'darwin') {
    return null;
  }

  if (providers.orbStack.installed) {
    return {
      id: 'open-docker-provider',
      label: 'Open OrbStack and wait for Docker',
      command: ['open', '-a', 'OrbStack'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      waitForDocker: true,
      reason: 'Docker CLI exists, but the daemon is not responding.',
    };
  }

  if (providers.dockerDesktop.installed) {
    return {
      id: 'open-docker-provider',
      label: 'Open Docker Desktop and wait for Docker',
      command: ['open', '-a', 'Docker'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      waitForDocker: true,
      reason: 'Docker CLI exists, but the daemon is not responding.',
    };
  }

  return null;
}

function localCommandState() {
  const binDir = process.env.STACKDESK_BIN_DIR || path.join(process.env.HOME || '', '.local', 'bin');
  const target = path.join(binDir, 'stackdesk');
  const source = path.join(REPO_DIR, 'stackdesk');
  let ready = false;
  let pointsTo = null;

  try {
    if (fs.existsSync(target) || fs.lstatSync(target).isSymbolicLink()) {
      pointsTo = fs.readlinkSync(target);
      const resolved = path.resolve(binDir, pointsTo);
      ready = fs.existsSync(target)
        && fs.lstatSync(target).isSymbolicLink()
        && fs.realpathSync(resolved) === fs.realpathSync(source);
    }
  } catch {
    ready = false;
  }

  return {
    ready,
    command: 'stackdesk',
    target,
    source,
    pointsTo,
  };
}

function localConfigState(workspace) {
  const expected = localConfigContent(workspace);
  const current = fs.existsSync(LOCAL_CONFIG_FILE)
    ? fs.readFileSync(LOCAL_CONFIG_FILE, 'utf8')
    : null;
  return {
    ready: current === expected,
    file: LOCAL_CONFIG_FILE,
    exists: current !== null,
    workspace: workspace.workspace,
    stateDir: workspace.stateDir,
  };
}

function workspaceEnv(workspace) {
  return {
    DEV_WORKSPACE_ROOT: workspace.workspace,
    DEV_WORKSPACE_STATE_DIR: workspace.stateDir,
    DEV_WORKSPACE_SOURCE: workspace.workspace,
    STACKDESK_SOURCE: REPO_DIR,
  };
}

function localConfigContent(workspace) {
  const env = workspaceEnv(workspace);
  return [
    '# Generated by StackDesk install.sh.',
    '# Local machine config; ignored by git.',
    `DEV_WORKSPACE_ROOT=${shellQuote(env.DEV_WORKSPACE_ROOT)}`,
    `DEV_WORKSPACE_STATE_DIR=${shellQuote(env.DEV_WORKSPACE_STATE_DIR)}`,
    `DEV_WORKSPACE_SOURCE=${shellQuote(env.DEV_WORKSPACE_SOURCE)}`,
    '',
  ].join('\n');
}

function writeLocalConfig(workspace) {
  fs.writeFileSync(LOCAL_CONFIG_FILE, localConfigContent(workspace));
  try {
    fs.chmodSync(LOCAL_CONFIG_FILE, 0o600);
  } catch {
    // Best-effort on filesystems without POSIX permissions.
  }
}

async function ask(question, options) {
  if (options.dryRun || options.nonInteractive) {
    return false;
  }
  if (options.yes) {
    if (options.requiresExplicitConfirmation) {
      return false;
    }
    return true;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`${question} [y/N] `);
    return ['y', 'yes', 's', 'si', 'sí'].includes(answer.trim().toLowerCase());
  } finally {
    rl.close();
  }
}

async function runAction(action, options) {
  if (action.blocked) {
    return { id: action.id, skipped: true, blocked: true, reason: action.reason };
  }

  const confirmed = await ask(`${action.label}: ${action.command.join(' ')}`, { ...options, requiresExplicitConfirmation: action.requiresExplicitConfirmation });
  if (!confirmed) {
    return { id: action.id, skipped: true, reason: 'not confirmed' };
  }

  if (action.kind === 'write-local-config') {
    writeLocalConfig(action.workspace);
    return { id: action.id, ok: true, file: LOCAL_CONFIG_FILE };
  }

  const result = run(action.command[0], action.command.slice(1), {
    cwd: action.cwd,
    env: action.env,
    timeout: action.id === 'start-portal' ? 300000 : 120000,
  });

  if (result.ok && action.waitForDocker) {
    const wait = waitForDocker();
    return { id: action.id, ...result, waitForDocker: wait };
  }

  return { id: action.id, ...result };
}

export function hasFailedActionResult(result) {
  return Boolean(result)
    && !result.skipped
    && (result.ok === false || result.waitForDocker?.ok === false);
}

function waitForDocker() {
  const attempts = 30;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = run('docker', ['info', '--format', '{{json .ServerVersion}}'], { timeout: 10000 });
    if (result.ok) {
      return { ok: true, attempt, output: result.stdout };
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  }
  return { ok: false, attempts, hint: 'Open your Docker provider manually and rerun ./install.sh.' };
}

function printHuman(plan) {
  process.stdout.write('StackDesk guided installer\n\n');
  process.stdout.write(`Repo: ${plan.repo}\n`);
  process.stdout.write(`Workspace: ${plan.workspace.workspace}\n`);
  process.stdout.write(`System: ${plan.system.platform}/${plan.system.arch}, Node ${plan.system.node}, ${plan.system.packageManager}\n\n`);

  process.stdout.write('Checks\n');
  for (const check of plan.checks) {
    const mark = check.ok ? 'OK' : check.severity.toUpperCase();
    process.stdout.write(`  [${mark}] ${check.id}: ${check.message}\n`);
    if (!check.ok && check.hint) {
      process.stdout.write(`       ${check.hint}\n`);
    }
  }

  if (plan.notes.length) {
    process.stdout.write('\nNotes\n');
    for (const note of plan.notes) {
      process.stdout.write(`  - ${note}\n`);
    }
  }

  if (plan.actions.length) {
    process.stdout.write('\nPlanned actions\n');
    for (const action of plan.actions) {
      const blocked = action.blocked ? ' blocked until Docker is ready' : '';
      process.stdout.write(`  - ${action.label}${blocked}\n`);
      process.stdout.write(`    ${action.command.join(' ')}\n`);
      process.stdout.write(`    ${action.reason}\n`);
    }
  } else {
    process.stdout.write('\nNo setup actions are needed.\n');
  }

  process.stdout.write(`\n${plan.ok ? 'Environment looks installable.' : 'Some required checks need attention.'}\n`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(HELP);
    return;
  }

  const plan = createInstallPlan(options);
  const results = [];

  if (!options.json) {
    printHuman(plan);
  }

  for (const action of plan.actions) {
    results.push(await runAction(action, options));
  }

  const report = { ...plan, actionResults: results };
  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (results.length) {
    process.stdout.write('\nAction results\n');
    for (const result of results) {
      const status = result.skipped ? 'SKIPPED' : result.ok ? 'OK' : 'FAILED';
      process.stdout.write(`  [${status}] ${result.id}\n`);
      if (result.stderr && !result.ok) {
        process.stdout.write(`       ${result.stderr}\n`);
      }
    }
  }

  if (options.strict && (!plan.ok || results.some(hasFailedActionResult))) {
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
