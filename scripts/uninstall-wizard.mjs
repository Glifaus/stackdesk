#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_WORKSPACE = process.env.DEV_WORKSPACE_ROOT || REPO_DIR;
const PORTAL_PROJECT = process.env.PORTAL_PROJECT || 'stackdesk';
const TRAEFIK_PROJECT = process.env.TRAEFIK_PROJECT || 'stackdesk-traefik';
const PORTAL_COMPOSE = path.join(REPO_DIR, 'dev-portal', 'compose.yaml');
const TRAEFIK_COMPOSE = path.join(REPO_DIR, '_infra', 'traefik', 'compose.yaml');

const HELP = `StackDesk guided uninstaller

Usage:
  ./uninstall.sh [options]
  stackdesk uninstall [options]

Options:
  --dry-run              Show planned cleanup only.
  --non-interactive      Do not prompt. Useful for support reports.
  -y, --yes              Confirm non-explicit cleanup prompts.
  --json                Print a machine-readable report.
  --workspace PATH       Workspace root whose local state can be cleaned.
  --keep-services        Do not stop StackDesk Docker services.
  --keep-local-command   Do not remove local stackdesk commands.
  --remove-state         Remove .dev-workspace from the selected workspace.
  --remove-certs         Remove generated local Traefik certificate files.
  --untrust-local-cert   Remove the StackDesk local root CA from the OS/user trust store.
  --remove-node-modules  Remove this checkout's node_modules directory.
  --remove-network       Remove Docker network web after services stop.
  --strict              Exit non-zero if a confirmed action fails.
  -h, --help             Show this help.
`;

export function parseArgs(argv) {
  const options = {
    dryRun: false,
    nonInteractive: false,
    yes: false,
    json: false,
    workspace: DEFAULT_WORKSPACE,
    workspaceExplicit: false,
    stopServices: true,
    removeLocalCommand: true,
    removeState: false,
    removeCerts: false,
    untrustLocalCert: false,
    removeNodeModules: false,
    removeNetwork: false,
    strict: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--non-interactive') {
      options.nonInteractive = true;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg === '--json') {
      options.json = true;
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
    } else if (arg === '--keep-services') {
      options.stopServices = false;
    } else if (arg === '--keep-local-command') {
      options.removeLocalCommand = false;
    } else if (arg === '--remove-state') {
      options.removeState = true;
    } else if (arg === '--remove-certs') {
      options.removeCerts = true;
    } else if (arg === '--untrust-local-cert') {
      options.untrustLocalCert = true;
    } else if (arg === '--remove-node-modules') {
      options.removeNodeModules = true;
    } else if (arg === '--remove-network') {
      options.removeNetwork = true;
    } else if (arg === '--strict') {
      options.strict = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

export function createUninstallPlan(options = {}) {
  const workspace = path.resolve(options.workspace ?? DEFAULT_WORKSPACE);
  const stateDir = options.workspaceExplicit
    ? path.join(workspace, '.dev-workspace')
    : process.env.DEV_WORKSPACE_STATE_DIR || path.join(workspace, '.dev-workspace');
  const actions = [];
  const notes = [];

  if (options.stopServices !== false) {
    actions.push({
      id: 'stop-portal',
      label: 'Stop StackDesk portal',
      kind: 'command',
      command: ['docker', 'compose', '-p', PORTAL_PROJECT, '-f', PORTAL_COMPOSE, 'down'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      allowFailure: true,
      reason: 'Stops the dashboard container and Docker socket proxy sidecar if they are running.',
    });
    actions.push({
      id: 'stop-traefik',
      label: 'Stop StackDesk Traefik',
      kind: 'command',
      command: ['docker', 'compose', '-p', TRAEFIK_PROJECT, '-f', TRAEFIK_COMPOSE, 'down'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      allowFailure: true,
      reason: 'Stops the local Traefik router managed by StackDesk.',
    });
  }

  if (options.untrustLocalCert) {
    actions.push({
      id: 'untrust-local-cert',
      label: 'Remove StackDesk local root CA from OS trust store',
      kind: 'command',
      command: ['./devctl', 'tls', 'untrust'],
      cwd: REPO_DIR,
      env: workspaceEnv(workspace, stateDir),
      requiresConfirmation: true,
      requiresExplicitConfirmation: true,
      allowFailure: true,
      reason: 'Removes the trusted local certificate authority entry where StackDesk supports automation.',
    });
  }

  if (options.removeLocalCommand !== false) {
    actions.push({
      id: 'remove-local-command',
      label: 'Remove local stackdesk commands',
      kind: 'command',
      command: ['sh', 'scripts/uninstall-local.sh'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      reason: 'Removes stackdesk and stackdesk-devctl symlinks only when they point to this checkout.',
    });
  }

  if (options.removeState) {
    actions.push({
      id: 'remove-workspace-state',
      label: 'Remove StackDesk workspace state',
      kind: 'remove-path',
      target: stateDir,
      requiresConfirmation: true,
      requiresExplicitConfirmation: true,
      reason: 'Deletes the local registry, backups, audit log, local users and portal token for this workspace.',
    });
  } else {
    notes.push(`Workspace state is preserved at ${stateDir}. Pass --remove-state if you want the uninstaller to delete it after review.`);
  }

  if (options.removeCerts) {
    actions.push({
      id: 'remove-local-certs',
      label: 'Remove generated local certificate files',
      kind: 'remove-paths',
      targets: [
        path.join(REPO_DIR, '_infra', 'traefik', 'certs'),
        path.join(REPO_DIR, '_infra', 'traefik', 'dynamic', 'tls-local.yaml'),
      ],
      requiresConfirmation: true,
      requiresExplicitConfirmation: true,
      reason: 'Deletes generated StackDesk local TLS files from this checkout.',
    });
  }

  if (options.removeNodeModules) {
    actions.push({
      id: 'remove-node-modules',
      label: 'Remove installed Node dependencies',
      kind: 'remove-path',
      target: path.join(REPO_DIR, 'node_modules'),
      requiresConfirmation: true,
      reason: 'Removes this checkout-specific dependency directory. It can be recreated with pnpm install --frozen-lockfile.',
    });
  }

  if (options.removeNetwork) {
    actions.push({
      id: 'remove-web-network',
      label: 'Remove Docker network web',
      kind: 'command',
      command: ['docker', 'network', 'rm', 'web'],
      cwd: REPO_DIR,
      requiresConfirmation: true,
      requiresExplicitConfirmation: true,
      allowFailure: true,
      reason: 'Removes the shared local Traefik network. Only do this if no other local tool uses it.',
    });
  } else {
    notes.push('Docker network web is preserved by default because other local tools may use it.');
  }

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    repo: REPO_DIR,
    workspace: { workspace, stateDir },
    actions,
    notes,
  };
}

function workspaceEnv(workspace, stateDir) {
  return {
    DEV_WORKSPACE_ROOT: workspace,
    DEV_WORKSPACE_STATE_DIR: stateDir,
    DEV_WORKSPACE_SOURCE: workspace,
    STACKDESK_SOURCE: REPO_DIR,
  };
}

async function ask(question, options) {
  if (options.dryRun || options.nonInteractive) {
    return false;
  }
  if (options.yes) {
    return !options.requiresExplicitConfirmation;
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
  const confirmed = await ask(`${action.label}: ${action.kind === 'command' ? action.command.join(' ') : action.target ?? action.targets?.join(', ')}`, {
    ...options,
    requiresExplicitConfirmation: action.requiresExplicitConfirmation,
  });

  if (!confirmed) {
    return { id: action.id, skipped: true, reason: 'not confirmed' };
  }

  if (action.kind === 'command') {
    return { id: action.id, ...run(action.command[0], action.command.slice(1), action) };
  }

  if (action.kind === 'remove-path') {
    return removePath(action.id, action.target);
  }

  if (action.kind === 'remove-paths') {
    const results = action.targets.map((target) => removePath(action.id, target));
    return {
      id: action.id,
      ok: results.every((result) => result.ok),
      removed: results.filter((result) => result.ok).map((result) => result.target),
      errors: results.filter((result) => !result.ok),
    };
  }

  return { id: action.id, ok: false, error: `Unsupported action kind: ${action.kind}` };
}

function run(command, args = [], action = {}) {
  const result = spawnSync(command, args, {
    cwd: action.cwd ?? REPO_DIR,
    env: { ...process.env, ...(action.env ?? {}) },
    encoding: 'utf8',
    timeout: 120000,
  });
  const ok = result.status === 0;
  return {
    command: [command, ...args].join(' '),
    status: result.status,
    ok: ok || action.allowFailure === true,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
    error: result.error ? result.error.message : null,
    ignoredFailure: !ok && action.allowFailure === true,
  };
}

function removePath(id, target) {
  try {
    if (!target || !fs.existsSync(target)) {
      return { id, ok: true, target, skipped: true, reason: 'path does not exist' };
    }
    fs.rmSync(target, { recursive: true, force: true });
    return { id, ok: true, target };
  } catch (error) {
    return { id, ok: false, target, error: error.message };
  }
}

export function hasFailedActionResult(result) {
  return Boolean(result)
    && !result.skipped
    && result.ok === false;
}

function printHuman(plan) {
  process.stdout.write('StackDesk guided uninstaller\n\n');
  process.stdout.write(`Repo: ${plan.repo}\n`);
  process.stdout.write(`Workspace: ${plan.workspace.workspace}\n`);
  process.stdout.write(`State: ${plan.workspace.stateDir}\n\n`);

  if (plan.notes.length) {
    process.stdout.write('Notes\n');
    for (const note of plan.notes) {
      process.stdout.write(`  - ${note}\n`);
    }
    process.stdout.write('\n');
  }

  if (plan.actions.length) {
    process.stdout.write('Planned cleanup\n');
    for (const action of plan.actions) {
      process.stdout.write(`  - ${action.label}\n`);
      if (action.kind === 'command') {
        process.stdout.write(`    ${action.command.join(' ')}\n`);
      } else if (action.target) {
        process.stdout.write(`    ${action.target}\n`);
      } else if (action.targets) {
        process.stdout.write(`    ${action.targets.join(', ')}\n`);
      }
      process.stdout.write(`    ${action.reason}\n`);
    }
  } else {
    process.stdout.write('No cleanup actions are needed.\n');
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(HELP);
    return;
  }

  const plan = createUninstallPlan(options);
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

  if (options.strict && results.some(hasFailedActionResult)) {
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
