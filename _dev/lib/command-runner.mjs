import { spawnSync } from 'node:child_process';

export function createProcessCommandRunner() {
  return {
    run({ command, args = [], cwd, env = {} }) {
      return spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          FORCE_COLOR: '0',
          ...env,
        },
      });
    },
  };
}

export function createRecordingCommandRunner(routes = []) {
  const calls = [];

  return {
    calls,
    run(request) {
      const normalized = {
        command: request.command,
        args: request.args ?? [],
        cwd: request.cwd,
      };
      calls.push(normalized);

      const route = routes.find((candidate) => commandRouteMatches(candidate, normalized));
      if (!route) {
        return normalizeCommandResult({
          status: 127,
          stdout: '',
          stderr: `No command route matched: ${normalized.command} ${normalized.args.join(' ')}`,
        });
      }

      if (typeof route.run === 'function') {
        return normalizeCommandResult(route.run(normalized));
      }

      return normalizeCommandResult(route);
    },
  };
}

export function normalizeCommandResult(result = {}) {
  return {
    status: Number.isInteger(result.status) ? result.status : 0,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? result.error?.message ?? '',
  };
}

function commandRouteMatches(route, request) {
  if (route.command && route.command !== request.command) {
    return false;
  }

  if (route.args) {
    return arrayEquals(route.args, request.args);
  }

  if (route.argsPrefix) {
    return arrayStartsWith(request.args, route.argsPrefix);
  }

  if (route.match) {
    return route.match(request);
  }

  return false;
}

function arrayEquals(left, right) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

function arrayStartsWith(value, prefix) {
  return prefix.every((item, index) => value[index] === item);
}
