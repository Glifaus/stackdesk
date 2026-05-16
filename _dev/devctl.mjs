#!/usr/bin/env node
import {
  addProject,
  doctorWorkspace,
  infraUp,
  initWorkspace,
  listProjectBackups,
  listRecipes,
  listProjectsWithStatus,
  logsProject,
  migrateLegacyWorkspace,
  onboardProject,
  prepareProject,
  previewProjectOnboarding,
  readRegistry,
  restartProject,
  scanProject,
  startProject,
  statusProject,
  stopProject,
  switchProject,
  verifyProject,
} from './lib/devctl-core.mjs';

const [command, ...args] = process.argv.slice(2);

const COMMAND_HELP = new Map([
  ['init', {
    summary: 'Initialize StackDesk state for the current workspace.',
    usage: ['./devctl init [--dry-run]'],
    options: ['--dry-run    Show planned registry writes without creating files.'],
    examples: ['./devctl init', './devctl init --dry-run'],
  }],
  ['migrate-legacy', {
    summary: 'Import a legacy _dev/projects.yaml registry into the current StackDesk workspace state.',
    usage: ['./devctl migrate-legacy [--dry-run] [--apply]'],
    options: [
      '--dry-run                  Preview migration writes. This is the default.',
      '--apply                    Write .dev-workspace/projects.yaml and normalized project manifests.',
      '--legacy-registry <path>   Legacy registry path. Defaults to _dev/projects.yaml.',
      '--project <id|path>        Import only one legacy project.',
      '--force                    Allow explicit conflict overrides.',
    ],
    examples: [
      './devctl migrate-legacy',
      './devctl migrate-legacy --apply',
      './devctl migrate-legacy --legacy-registry _dev/projects.yaml --project my-app',
    ],
  }],
  ['doctor', {
    summary: 'Check the workspace, Docker and Compose capabilities.',
    usage: ['./devctl doctor [--no-host-probes]'],
    options: ['--no-host-probes    Skip host port and local DNS probes. Useful from containers.'],
    examples: ['./devctl doctor', './devctl doctor --no-host-probes'],
  }],
  ['scan', {
    summary: 'Inspect a project path without writing files.',
    usage: ['./devctl scan <path>'],
    examples: ['./devctl scan examples/fixtures/generic-compose'],
  }],
  ['add', {
    summary: 'Register a project in the workspace registry.',
    usage: ['./devctl add <path> [--id id] [--name name] [--dry-run]'],
    options: [
      '--id <id>      Override the detected project id.',
      '--name <name>  Override the detected display name.',
      '--app-port <port>  Override the localhost app port saved in the manifest.',
      '--dry-run      Show planned registry writes without applying them.',
    ],
    examples: ['./devctl add /path/to/project --dry-run', './devctl add /path/to/project'],
  }],
  ['preview', {
    summary: 'Preview the full onboarding plan without writing files.',
    usage: ['./devctl preview <path> [--mode traefik|localhost] [--host host.test] [--start]'],
    options: [
      '--mode <mode>  Preview traefik or localhost mode. Defaults to traefik.',
      '--host <host>  Preview a custom Traefik host.',
      '--start        Include planned start commands. Enabled by default.',
      '--id <id>      Override the detected project id.',
      '--name <name>  Override the detected display name.',
      '--app-port <port>       Override the localhost app port.',
      '--vite-host-port <port> Override the localhost Vite/HMR port.',
    ],
    examples: ['./devctl preview /path/to/project', './devctl preview /path/to/project --mode localhost'],
  }],
  ['onboard', {
    summary: 'Register, prepare and optionally start a project in one safe flow.',
    usage: ['./devctl onboard <path> [--mode traefik|localhost] [--start] [--dry-run]'],
    options: [
      '--mode <mode>  Prepare traefik or localhost mode. Defaults to traefik.',
      '--host <host>  Override the Traefik host.',
      '--start        Start the project after mode files are written.',
      '--dry-run      Preview the combined add, prepare and switch plan.',
      '--id <id>      Override the detected project id.',
      '--name <name>  Override the detected display name.',
      '--app-port <port>       Override the localhost app port.',
      '--vite-host-port <port> Override the localhost Vite/HMR port.',
    ],
    examples: ['./devctl onboard /path/to/project --mode traefik', './devctl onboard /path/to/project --mode traefik --start'],
  }],
  ['prepare', {
    summary: 'Create or update StackDesk-managed manifest and mode files.',
    usage: ['./devctl prepare <id> [--dry-run]'],
    options: ['--dry-run    Show planned file writes and rollback metadata.'],
    examples: ['./devctl prepare my-app --dry-run', './devctl prepare my-app'],
  }],
  ['switch', {
    summary: 'Switch a registered project between Traefik and localhost modes.',
    usage: ['./devctl switch <id> --mode traefik|localhost [--host host.test] [--start] [--dry-run]'],
    options: [
      '--mode <mode>  Required. Use traefik or localhost.',
      '--host <host>  Override the Traefik host for this switch.',
      '--start        Stop first when needed, switch mode and start the stack.',
      '--dry-run      Show planned writes and commands without applying them.',
    ],
    examples: ['./devctl switch my-app --mode traefik --dry-run', './devctl switch my-app --mode traefik --start'],
  }],
  ['start', {
    summary: 'Start a registered project with its active mode.',
    usage: ['./devctl start <id> [--json]'],
    options: ['--json    Print command status, stdout and stderr as JSON.'],
    examples: ['./devctl start my-app', './devctl start my-app --json'],
  }],
  ['stop', {
    summary: 'Stop a registered project without deleting volumes.',
    usage: ['./devctl stop <id> [--json]'],
    options: ['--json    Print command status, stdout and stderr as JSON.'],
    examples: ['./devctl stop my-app'],
  }],
  ['restart', {
    summary: 'Restart a registered project with its active mode.',
    usage: ['./devctl restart <id> [--json]'],
    options: ['--json    Print command status, stdout and stderr as JSON.'],
    examples: ['./devctl restart my-app'],
  }],
  ['status', {
    summary: 'Show one project status or all registered project statuses.',
    usage: ['./devctl status [id]'],
    examples: ['./devctl status', './devctl status my-app'],
  }],
  ['logs', {
    summary: 'Show Docker Compose logs for a registered project.',
    usage: ['./devctl logs <id> [--service service] [--tail lines] [--json]'],
    options: [
      '--service <name>  Limit logs to one service.',
      '--tail <lines>    Number of log lines. Defaults to 200.',
      '--json            Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl logs my-app', './devctl logs my-app --service web --tail 100'],
  }],
  ['backups', {
    summary: 'List read-only StackDesk file backups for a registered project.',
    usage: ['./devctl backups <id> [--limit lines]'],
    options: [
      '--limit <n>  Limit returned backups. Defaults to 20.',
    ],
    examples: ['./devctl backups my-app', './devctl backups my-app --limit 5'],
  }],
  ['verify', {
    summary: 'Verify configured project URLs.',
    usage: ['./devctl verify [id]'],
    examples: ['./devctl verify', './devctl verify my-app'],
  }],
  ['infra-up', {
    summary: 'Start StackDesk Traefik infrastructure.',
    usage: ['./devctl infra-up [--dry-run] [--json]'],
    options: [
      '--dry-run    Show the Docker command without running it.',
      '--json       Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl infra-up --dry-run', './devctl infra-up'],
  }],
  ['registry', {
    summary: 'Print the workspace registry.',
    usage: ['./devctl registry'],
    examples: ['./devctl registry'],
  }],
  ['recipes', {
    summary: 'List supported project recipes.',
    usage: ['./devctl recipes'],
    examples: ['./devctl recipes'],
  }],
  ['help', {
    summary: 'Show global help or help for a command.',
    usage: ['./devctl help [command]', './devctl --help', './devctl <command> --help'],
    examples: ['./devctl help switch', './devctl onboard --help'],
  }],
]);

function globalHelp() {
  return `StackDesk devctl

Run, route and manage local development stacks from one safer CLI.

Usage:
  ./devctl <command> [options]
  ./devctl help [command]
  ./devctl <command> --help

Commands:
${[...COMMAND_HELP.entries()]
    .filter(([name]) => name !== 'help')
    .map(([name, details]) => `  ${name.padEnd(10)} ${details.summary}`)
    .join('\n')}

Global:
  --json       Print command result objects for process-backed commands.
  --dry-run    Return the planned writes/commands without applying supported write actions.
  --help, -h   Show help.

Safety:
  StackDesk does not run destructive database commands or delete Docker volumes in the default flow.

Examples:
  ./devctl scan /path/to/project
  ./devctl preview /path/to/project
  ./devctl onboard /path/to/project --mode traefik --start
  ./devctl switch my-app --mode localhost --dry-run`;
}

function commandHelp(name) {
  if (!name) {
    return globalHelp();
  }

  const details = COMMAND_HELP.get(name);
  if (!details) {
    throw new Error(`Unknown help topic: ${name}\nRun ./devctl --help to see commands.`);
  }

  const sections = [
    `StackDesk devctl: ${name}`,
    '',
    details.summary,
    '',
    'Usage:',
    ...details.usage.map((line) => `  ${line}`),
  ];

  if (details.options?.length) {
    sections.push('', 'Options:', ...details.options.map((line) => `  ${line}`));
  }

  if (details.examples?.length) {
    sections.push('', 'Examples:', ...details.examples.map((line) => `  ${line}`));
  }

  sections.push('', 'Run ./devctl --help to see all commands.');
  return sections.join('\n');
}

function parseOptions(items) {
  const options = {};
  const positional = [];

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];

    if (!item.startsWith('--')) {
      positional.push(item);
      continue;
    }

    const [rawKey, inlineValue] = item.slice(2).split('=');
    const key = rawKey.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const next = items[index + 1];

    if (inlineValue !== undefined) {
      options[key] = inlineValue;
    } else if (next && !next.startsWith('--')) {
      options[key] = next;
      index += 1;
    } else {
      options[key] = true;
    }
  }

  return { options, positional };
}

function print(value) {
  if (typeof value === 'string') {
    process.stdout.write(`${value}\n`);
    return;
  }

  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function printCommandResult(result, asJson = false) {
  if (asJson) {
    print(result);
    return;
  }

  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }
  process.exitCode = result.status;
}

async function main() {
  const { options, positional } = parseOptions(args);

  if (command === undefined || command === '--help' || command === '-h') {
    print(commandHelp(positional[0]));
    return;
  }

  if (command === 'help') {
    print(commandHelp(positional[0]));
    return;
  }

  if (options.help || args.includes('-h')) {
    print(commandHelp(command));
    return;
  }

  switch (command) {
    case 'init':
      print(initWorkspace(options));
      break;
    case 'migrate-legacy':
      print(migrateLegacyWorkspace(options));
      break;
    case 'doctor': {
      const result = doctorWorkspace(options);
      print(result);
      process.exitCode = result.ok ? 0 : 1;
      break;
    }
    case 'scan':
      print(scanProject(positional[0]));
      break;
    case 'add':
      print(addProject(positional[0], options));
      break;
    case 'preview':
      print(previewProjectOnboarding(positional[0], options));
      break;
    case 'onboard':
      print(onboardProject(positional[0], options));
      break;
    case 'prepare':
      print(prepareProject(positional[0], options));
      break;
    case 'switch':
      print(switchProject(positional[0], options.mode ?? positional[1], {
        ...options,
        stopFirst: options.start || options.stopFirst,
      }));
      break;
    case 'start':
      printCommandResult(startProject(positional[0]), options.json);
      break;
    case 'stop':
      printCommandResult(stopProject(positional[0]), options.json);
      break;
    case 'restart':
      printCommandResult(restartProject(positional[0]), options.json);
      break;
    case 'status':
      print(positional[0] ? statusProject(positional[0]) : listProjectsWithStatus());
      break;
    case 'logs':
      printCommandResult(logsProject(positional[0], options.service, options.tail ?? 200), options.json);
      break;
    case 'backups':
      print(listProjectBackups(positional[0], options));
      break;
    case 'verify':
      print(positional[0] ? verifyProject(positional[0]) : readRegistry().projects.map((project) => ({
        id: project.id,
        checks: verifyProject(project.id),
      })));
      break;
    case 'infra-up':
      printCommandResult(infraUp(options), options.json);
      break;
    case 'registry':
      print(readRegistry());
      break;
    case 'recipes':
      print(listRecipes());
      break;
    default:
      throw new Error(`Unknown command: ${command}\nRun ./devctl --help to see commands.`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
