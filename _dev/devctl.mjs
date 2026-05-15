#!/usr/bin/env node
import {
  addProject,
  infraUp,
  listProjectsWithStatus,
  logsProject,
  prepareProject,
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

function printCommandResult(result) {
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

  switch (command) {
    case 'scan':
      print(scanProject(positional[0]));
      break;
    case 'add':
      print(addProject(positional[0], options));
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
      printCommandResult(startProject(positional[0]));
      break;
    case 'stop':
      printCommandResult(stopProject(positional[0]));
      break;
    case 'restart':
      printCommandResult(restartProject(positional[0]));
      break;
    case 'status':
      print(positional[0] ? statusProject(positional[0]) : listProjectsWithStatus());
      break;
    case 'logs':
      printCommandResult(logsProject(positional[0], options.service, options.tail ?? 200));
      break;
    case 'verify':
      print(positional[0] ? verifyProject(positional[0]) : readRegistry().projects.map((project) => ({
        id: project.id,
        checks: verifyProject(project.id),
      })));
      break;
    case 'infra-up':
      printCommandResult(infraUp());
      break;
    case 'registry':
      print(readRegistry());
      break;
    case 'help':
    case undefined:
      print(`Usage:
  ./devctl scan <path>
  ./devctl add <path> [--id id] [--name name]
  ./devctl prepare <id>
  ./devctl switch <id> --mode traefik|localhost [--host host.test] [--start]
  ./devctl start|stop|restart|status|logs|verify <id>
  ./devctl infra-up`);
      break;
    default:
      throw new Error(`Unknown command: ${command}`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
