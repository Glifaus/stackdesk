#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, '..');
const LOCAL_ENV_FILE = process.env.STACKDESK_LOCAL_ENV || path.join(REPO_DIR, '.stackdesk.env');

const USAGE = `StackDesk

Usage:
  stackdesk <command> [args]

Common commands:
  stackdesk up          Start Traefik and the portal
  stackdesk start       Alias for up
  stackdesk down        Stop the portal and Traefik
  stackdesk stop        Alias for down
  stackdesk restart     Restart the StackDesk services
  stackdesk status      Show infra, portal and project status
  stackdesk doctor      Check the local environment
  stackdesk token       Print the local emergency token path
  stackdesk install     Run the guided installer
  stackdesk uninstall   Run the guided uninstaller
  stackdesk devctl ...  Run the underlying devctl command
  stackdesk workspace   Show the active managed workspace root

Any unknown command is passed through to devctl, so commands such as
\`stackdesk scan /path/to/project\` and \`stackdesk switch my-app --mode traefik\`
continue to work.
`;

function parseShellValue(raw) {
  const value = String(raw).trim();
  if (!value) {
    return '';
  }

  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replaceAll('\\"', '"').replaceAll('\\\\', '\\');
  }

  if (!value.includes("'") && !value.includes('\\')) {
    return value;
  }

  let output = '';
  let index = 0;
  while (index < value.length) {
    const char = value[index];
    if (char === "'") {
      index += 1;
      while (index < value.length && value[index] !== "'") {
        output += value[index];
        index += 1;
      }
      index += 1;
    } else if (char === '\\' && index + 1 < value.length) {
      output += value[index + 1];
      index += 2;
    } else {
      output += char;
      index += 1;
    }
  }
  return output;
}

function readLocalEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const env = {};
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/u);
    if (!match) {
      continue;
    }
    env[match[1]] = parseShellValue(match[2]);
  }
  return env;
}

function runtimeEnv() {
  const loaded = readLocalEnv(LOCAL_ENV_FILE);
  const env = { ...loaded, ...process.env };
  env.DEV_WORKSPACE_ROOT ||= REPO_DIR;
  env.DEV_WORKSPACE_STATE_DIR ||= path.join(env.DEV_WORKSPACE_ROOT, '.dev-workspace');
  env.DEV_WORKSPACE_SOURCE ||= env.DEV_WORKSPACE_ROOT;
  env.STACKDESK_SOURCE ||= REPO_DIR;
  env.DEV_PORTAL_PORT ||= '7777';
  env.STACKDESK_PORTAL_URL ||= `http://127.0.0.1:${env.DEV_PORTAL_PORT}`;
  if (typeof process.getuid === 'function') {
    env.DEV_UID ||= String(process.getuid());
  }
  if (typeof process.getgid === 'function') {
    env.DEV_GID ||= String(process.getgid());
  }
  return env;
}

const ENV = runtimeEnv();

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || REPO_DIR,
    env: options.env || ENV,
    stdio: options.stdio || 'inherit',
    shell: false,
  });

  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

function runNode(script, args = []) {
  return run(process.execPath, [path.join(REPO_DIR, script), ...args]);
}

function runDevctl(args = []) {
  return runNode('_dev/devctl.mjs', args);
}

function runCompose(project, composeFile, args = []) {
  return run('docker', ['compose', '-p', project, '-f', path.join(REPO_DIR, composeFile), ...args]);
}

function runSequence(steps) {
  for (const step of steps) {
    const status = step();
    if (status !== 0) {
      return status;
    }
  }
  return 0;
}

function openPortal() {
  const url = ENV.STACKDESK_PORTAL_URL || `http://127.0.0.1:${ENV.DEV_PORTAL_PORT || '7777'}`;
  if (process.platform === 'darwin') {
    return run('open', [url], { stdio: 'ignore' });
  }
  if (process.platform === 'win32') {
    return run('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
  }
  const xdg = spawnSync('which', ['xdg-open'], { encoding: 'utf8' });
  if (xdg.status === 0) {
    return run('xdg-open', [url], { stdio: 'ignore' });
  }
  console.log(url);
  return 0;
}

function main(argv) {
  const [command, ...args] = argv;
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    process.stdout.write(USAGE);
    return 0;
  }

  switch (command) {
    case 'up':
    case 'start':
      return runSequence([
        () => runDevctl(['infra-up']),
        () => runCompose(ENV.PORTAL_PROJECT || 'stackdesk', 'dev-portal/compose.yaml', ['up', '-d', '--build']),
      ]);
    case 'down':
    case 'stop':
      return runSequence([
        () => runCompose(ENV.PORTAL_PROJECT || 'stackdesk', 'dev-portal/compose.yaml', ['down']),
        () => runCompose(ENV.TRAEFIK_PROJECT || 'stackdesk-traefik', '_infra/traefik/compose.yaml', ['down']),
      ]);
    case 'restart':
      return runSequence([
        () => main(['down']),
        () => main(['up']),
      ]);
    case 'status':
      return runSequence([
        () => runCompose(ENV.TRAEFIK_PROJECT || 'stackdesk-traefik', '_infra/traefik/compose.yaml', ['ps']),
        () => runCompose(ENV.PORTAL_PROJECT || 'stackdesk', 'dev-portal/compose.yaml', ['ps']),
        () => runDevctl(['status']),
      ]);
    case 'doctor':
      return runDevctl(['doctor', ...args]);
    case 'token':
    case 'portal-token':
      console.log(path.join(ENV.DEV_WORKSPACE_STATE_DIR, 'portal-write-token'));
      return 0;
    case 'workspace':
      console.log(ENV.DEV_WORKSPACE_ROOT);
      return 0;
    case 'install':
      return runNode('scripts/install-wizard.mjs', args);
    case 'uninstall':
      return runNode('scripts/uninstall-wizard.mjs', args);
    case 'open':
      return openPortal();
    case 'devctl':
    case 'ctl':
      return runDevctl(args);
    default:
      return runDevctl([command, ...args]);
  }
}

process.exitCode = main(process.argv.slice(2));
