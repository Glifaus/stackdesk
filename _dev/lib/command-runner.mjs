import { spawnSync } from 'node:child_process';

const DEFAULT_COMMAND_TIMEOUT_MS = 120000;

export function createProcessCommandRunner() {
  return {
    run({ command, args = [], cwd, env = {}, timeout }) {
      return spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        timeout: normalizeTimeout(timeout),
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
        timeout: request.timeout,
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
  const failedWithoutStatus = result.error || result.signal;
  return {
    status: Number.isInteger(result.status) ? result.status : failedWithoutStatus ? 1 : 0,
    stdout: result.stdout ?? '',
    stderr: result.stderr || result.error?.message || '',
    signal: result.signal ?? null,
    error: result.error ?? null,
  };
}

function normalizeTimeout(timeout) {
  const value = timeout ?? process.env.STACKDESK_COMMAND_TIMEOUT_MS ?? DEFAULT_COMMAND_TIMEOUT_MS;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return DEFAULT_COMMAND_TIMEOUT_MS;
  }
  return Math.min(parsed, 30 * 60 * 1000);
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
