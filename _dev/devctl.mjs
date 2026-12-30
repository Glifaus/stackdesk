#!/usr/bin/env node
import {
  addProject,
  analyzeProjectWithAi,
  createProjectBackup,
  discoverProjects,
  doctorWorkspace,
  getRecoveryPlan,
  initTraefikTls,
  infraDown,
  infraUp,
  initWorkspace,
  listProjectBackups,
  listRecipes,
  listProjectsWithStatus,
  logsProject,
  migrateLegacyWorkspace,
  onboardProject,
  portalDown,
  portalUp,
  prepareProject,
  previewProjectOnboarding,
  readRegistry,
  removeProject,
  recoverProject,
  recoverWorkspace,
  restartProject,
  restoreProjectBackup,
  scanProject,
  sanitizeProjectOutput,
  startProject,
  stackdeskDown,
  stackdeskUp,
  statusProject,
  stopProject,
  switchProject,
  traefikTlsStatus,
  trustTraefikTls,
  untrustTraefikTls,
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
  ['discover', {
    summary: 'List every Compose project of the workspace, registered or not, with its state.',
    usage: ['./devctl discover [--depth n] [--json]'],
    options: [
      '--depth <n>    Folder levels to search. Defaults to 3, up to 8.',
      '--json         Print JSON. This is the default when the output is not a terminal.',
    ],
    examples: ['./devctl discover', './devctl discover --depth 5 --json'],
  }],
  ['scan', {
    summary: 'Inspect a project path without writing files.',
    usage: ['./devctl scan <path>'],
    examples: ['./devctl scan examples/fixtures/generic-compose'],
  }],
  ['ai', {
    summary: 'Analyze a project with the StackDesk assistant.',
    usage: ['./devctl ai analyze <path>', './devctl analyze <path>'],
    options: [
      '--provider <local|openai>   Defaults to local unless STACKDESK_AI_PROVIDER is set.',
      '--model <name>              OpenAI model override when --provider openai is used.',
      '--max-output-tokens <n>     OpenAI output budget override. Defaults to 3200.',
      '--allow-project-env-key     Allow reading OPENAI_API_KEY from the scanned project .env.',
      'Local mode does not send project files to an external provider. OpenAI mode sends only a redacted context pack.',
    ],
    examples: ['./devctl ai analyze /path/to/project', './devctl analyze examples/fixtures/node-api'],
  }],
  ['analyze', {
    summary: 'Alias for ai analyze.',
    usage: ['./devctl analyze <path>'],
    examples: ['./devctl analyze /path/to/project'],
  }],
  ['add', {
    summary: 'Register a project in the workspace registry.',
    usage: ['./devctl add <path> [--id id] [--name name] [--dry-run]'],
    options: [
      '--id <id>      Override the detected project id.',
      '--name <name>  Override the detected display name.',
      '--app-port <port>  Override the localhost app port saved in the manifest.',
      '--compose-project <name>  Override the detected Compose project name.',
      '--dry-run      Show planned registry writes without applying them.',
    ],
    examples: ['./devctl add /path/to/project --dry-run', './devctl add /path/to/project'],
  }],
  ['preview', {
    summary: 'Preview the full onboarding plan without writing files.',
    usage: ['./devctl preview <path> [--mode traefik|localhost] [--host app.localhost] [--start]'],
    options: [
      '--mode <mode>  Preview traefik or localhost mode. Defaults to traefik.',
      '--host <host>  Preview a custom Traefik host.',
      '--https       Preview Traefik with HTTPS/websecure labels.',
      '--http        Preview Traefik with HTTP labels.',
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
      '--https       Prepare Traefik URLs and labels for HTTPS.',
      '--http        Force HTTP Traefik URLs and labels.',
      '--start        Start the project after mode files are written.',
      '--compose-project <name>  Override the detected Compose project name. Changes the volumes in use.',
      '--allow-config-changes    Continue although networks, volumes, ports or a custom override would change.',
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
    options: [
      '--dry-run    Show planned file writes and rollback metadata.',
      '--allow-config-changes  Continue although networks, volumes or ports would change.',
    ],
    examples: ['./devctl prepare my-app --dry-run', './devctl prepare my-app'],
  }],
  ['remove', {
    summary: 'Unregister a project from StackDesk without deleting files or Docker volumes.',
    usage: ['./devctl remove <id> [--dry-run]', './devctl unregister <id> [--dry-run]'],
    options: [
      '--dry-run    Show the registry update without applying it.',
    ],
    examples: ['./devctl remove my-app --dry-run', './devctl unregister my-app'],
  }],
  ['unregister', {
    summary: 'Alias for remove.',
    usage: ['./devctl unregister <id> [--dry-run]'],
    options: [
      '--dry-run    Show the registry update without applying it.',
    ],
    examples: ['./devctl unregister my-app --dry-run'],
  }],
  ['switch', {
    summary: 'Switch a registered project between Traefik and localhost modes.',
    usage: ['./devctl switch <id> --mode traefik|localhost [--host app.localhost] [--start] [--dry-run]'],
    options: [
      '--mode <mode>  Required. Use traefik or localhost.',
      '--host <host>  Override the Traefik host for this switch.',
      '--https       Enable HTTPS for Traefik mode.',
      '--http        Disable HTTPS for Traefik mode.',
      '--start        Stop first when needed, switch mode and start the stack.',
      '--allow-config-changes  Continue although networks, volumes or ports would change.',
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
  ['recover', {
    summary: 'Plan or run safe recovery for stopped or partial registered stacks.',
    usage: ['./devctl recover [id] [--dry-run] [--json]'],
    options: [
      '--dry-run    Show recovery actions and Docker commands without running them.',
      '--json       Print command status, stdout and stderr as JSON for real recovery.',
    ],
    examples: ['./devctl recover --dry-run', './devctl recover my-app --dry-run', './devctl recover my-app --json'],
  }],
  ['up', {
    summary: 'Start StackDesk Traefik infrastructure and the containerized portal.',
    usage: ['./devctl up [--dry-run] [--json]'],
    options: [
      '--dry-run    Show Docker commands without running them.',
      '--json       Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl up --dry-run', './devctl up'],
  }],
  ['down', {
    summary: 'Stop the containerized portal and StackDesk Traefik infrastructure.',
    usage: ['./devctl down [--dry-run] [--json]'],
    options: [
      '--dry-run    Show Docker commands without running them.',
      '--json       Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl down --dry-run', './devctl down'],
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
  ['backup', {
    summary: 'Create a manual StackDesk file snapshot for a registered project.',
    usage: ['./devctl backup <id> [--label label] [--dry-run]'],
    options: [
      '--label <label>  Backup label. Defaults to manual.',
      '--dry-run        Show which files would be copied without writing backup files.',
    ],
    examples: ['./devctl backup my-app', './devctl backup my-app --label before-demo'],
  }],
  ['restore', {
    summary: 'Restore a StackDesk file snapshot after creating a pre-restore backup.',
    usage: ['./devctl restore <id> <backup-id> [--dry-run]'],
    options: [
      '--dry-run    Show which files would be restored without writing project files.',
    ],
    examples: ['./devctl restore my-app my-app-manual-20260516120000 --dry-run'],
  }],
  ['verify', {
    summary: 'Verify configured project URLs.',
    usage: ['./devctl verify [id] [--persist]'],
    options: ['--persist    Store sanitized HTTP evidence in .dev-workspace/http-verification.jsonl.'],
    examples: ['./devctl verify', './devctl verify my-app --persist'],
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
  ['infra-down', {
    summary: 'Stop StackDesk Traefik infrastructure without deleting volumes.',
    usage: ['./devctl infra-down [--dry-run] [--json]'],
    options: [
      '--dry-run    Show the Docker command without running it.',
      '--json       Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl infra-down --dry-run', './devctl infra-down'],
  }],
  ['portal-up', {
    summary: 'Start the containerized StackDesk portal.',
    usage: ['./devctl portal-up [--dry-run] [--json]'],
    options: [
      '--dry-run    Show the Docker command without running it.',
      '--json       Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl portal-up --dry-run', './devctl portal-up'],
  }],
  ['portal-down', {
    summary: 'Stop the containerized StackDesk portal without deleting volumes.',
    usage: ['./devctl portal-down [--dry-run] [--json]'],
    options: [
      '--dry-run    Show the Docker command without running it.',
      '--json       Print command status, stdout and stderr as JSON.',
    ],
    examples: ['./devctl portal-down --dry-run', './devctl portal-down'],
  }],
  ['tls', {
    summary: 'Inspect or initialize local Traefik HTTPS support.',
    usage: [
      './devctl tls status',
      './devctl tls init [--dry-run] [--force] [--rotate-root]',
      './devctl tls trust [--dry-run] [--force] [--rotate-root]',
      './devctl tls untrust [--dry-run]',
    ],
    options: [
      '--dry-run    Show generated certificate/config actions without writing files.',
      '--force      Regenerate the Traefik server certificate and key; keep the local root CA when it exists.',
      '--rotate-root Regenerate the local root CA too; browsers must trust the new CA again.',
      'trust installs the StackDesk local root CA in the current OS/user trust store when supported.',
      'untrust removes it from that trust store without deleting local certificate files.',
    ],
    examples: [
      './devctl tls status',
      './devctl tls init',
      './devctl tls trust --dry-run',
      './devctl tls trust',
      './devctl tls untrust',
    ],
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

function printProjectResult(result) {
  if (result?.dryRun || result?.command) {
    print(result);
    return;
  }

  print(sanitizeProjectOutput(result));
}

function discoveryTable({ root, projects, outside, docker, truncated }) {
  const rows = projects.map((project) => [
    project.relativePath,
    project.state,
    project.ports.map((port) => `:${port}`).join(' ') || '-',
    project.registeredProjectId ? `registered as ${project.registeredProjectId}` : 'not registered',
  ]);
  const widths = [0, 1, 2].map((column) => Math.max(0, ...rows.map((row) => row[column].length)));
  const lines = rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join('  ').trimEnd());
  const running = projects.filter((project) => ['running', 'partial'].includes(project.state)).length;

  return [
    `${projects.length} Compose projects in ${root}, ${running} running`,
    '',
    ...lines,
    ...(outside.length ? ['', 'Running or stopped outside this workspace:', ...outside.map((stack) => `${stack.composeProject}  ${stack.state}  ${stack.path}`)] : []),
    ...(docker.ok ? [] : ['', `Docker did not answer, so states are unknown: ${docker.error}`]),
    ...(truncated ? ['', 'The workspace is very large and some folders were not searched. Use a smaller workspace root.'] : []),
    ...(projects.some((project) => !project.registeredProjectId) ? ['', 'See what StackDesk would do with one: stackdesk preview <path>'] : []),
  ].join('\n');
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
    case 'discover': {
      const result = discoverProjects(options);
      print(options.json || !process.stdout.isTTY ? result : discoveryTable(result));
      break;
    }
    case 'scan':
      print(scanProject(positional[0]));
      break;
    case 'ai':
      if (positional[0] !== 'analyze') {
        throw new Error('Unknown ai command. Use: ./devctl ai analyze <path>');
      }
      print(await analyzeProjectWithAi(positional[1], options));
      break;
    case 'analyze':
      print(await analyzeProjectWithAi(positional[0], options));
      break;
    case 'add':
      printProjectResult(addProject(positional[0], options));
      break;
    case 'preview':
      print(previewProjectOnboarding(positional[0], options));
      break;
    case 'onboard':
      printProjectResult(onboardProject(positional[0], options));
      break;
    case 'prepare':
      printProjectResult(prepareProject(positional[0], options));
      break;
    case 'remove':
    case 'unregister':
      print(removeProject(positional[0], options));
      break;
    case 'switch':
      printProjectResult(switchProject(positional[0], options.mode ?? positional[1], {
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
    case 'recover':
      if (options.dryRun) {
        print(getRecoveryPlan({ ...options, projectId: positional[0] }));
      } else if (positional[0]) {
        const result = recoverProject(positional[0], options);
        print(result);
        process.exitCode = result.status;
      } else {
        const result = recoverWorkspace(options);
        print(result);
        process.exitCode = result.status;
      }
      break;
    case 'up':
      printCommandResult(stackdeskUp(options), options.json);
      break;
    case 'down':
      printCommandResult(stackdeskDown(options), options.json);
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
    case 'backup':
      print(createProjectBackup(positional[0], options));
      break;
    case 'restore':
      print(restoreProjectBackup(positional[0], positional[1], options));
      break;
    case 'verify':
      print(positional[0] ? verifyProject(positional[0], options) : readRegistry().projects.map((project) => ({
        id: project.id,
        checks: verifyProject(project.id, options),
      })));
      break;
    case 'infra-up':
      printCommandResult(infraUp(options), options.json);
      break;
    case 'infra-down':
      printCommandResult(infraDown(options), options.json);
      break;
    case 'portal-up':
      printCommandResult(portalUp(options), options.json);
      break;
    case 'portal-down':
      printCommandResult(portalDown(options), options.json);
      break;
    case 'tls':
      if ((positional[0] ?? 'status') === 'status') {
        print(traefikTlsStatus());
      } else if (positional[0] === 'init') {
        print(initTraefikTls(options));
      } else if (positional[0] === 'trust') {
        print(trustTraefikTls(options));
      } else if (positional[0] === 'untrust') {
        print(untrustTraefikTls(options));
      } else {
        throw new Error('Unknown tls command. Use: ./devctl tls status, init, trust or untrust');
      }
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
