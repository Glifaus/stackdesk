#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, '..');
const LOCAL_ENV_FILE = process.env.STACKDESK_LOCAL_ENV || path.join(REPO_DIR, '.stackdesk.env');
const SERVER_NAME = 'stackdesk-mcp';
const SERVER_VERSION = JSON.parse(fs.readFileSync(path.join(REPO_DIR, 'package.json'), 'utf8')).version;
const MCP_PROTOCOL_VERSION = '2024-11-05';

bootstrapRuntimeEnv();

const core = await import('../_dev/lib/devctl-core.mjs');

const {
  addProject,
  compactProjectStatus,
  discoverProjects,
  doctorWorkspace,
  getRecoveryPlan,
  getGlobalSummary,
  getTraefikStatus,
  infraDown,
  infraUp,
  listCompactProjectStatuses,
  listProjectsWithStatus,
  logsProject,
  onboardProject,
  portalDown,
  portalUp,
  prepareProject,
  previewProjectOnboarding,
  readRegistry,
  recoverProject,
  recoverWorkspace,
  removeProject,
  restartProject,
  scanProject,
  stackdeskDown,
  stackdeskUp,
  startProject,
  statusProject,
  stopProject,
  switchProject,
  verifyProject,
  listProjectVerificationHistory,
  REPO_DIR: CORE_REPO_DIR,
  ROOT_DIR,
  STATE_DIR,
  REGISTRY_PATH,
} = core;

const TOOLS = [
  tool('stackdesk_workspace_info', 'Return StackDesk repository, workspace and registry metadata without touching Docker.', {
    includeRegistry: booleanSchema('Include the workspace registry. Defaults to true.'),
  }, async (args) => ({
    server: SERVER_NAME,
    version: SERVER_VERSION,
    repoDir: CORE_REPO_DIR,
    workspaceRoot: ROOT_DIR,
    stateDir: STATE_DIR,
    registryPath: REGISTRY_PATH,
    registry: getBoolean(args, 'includeRegistry', true) ? readRegistry() : null,
  })),
  tool('stackdesk_doctor', 'Run StackDesk diagnostics for Node, Docker, Compose, registry paths, Traefik and portal readiness.', {
    noHostProbes: booleanSchema('Skip host port and DNS probes. Useful from containers.'),
    noHostToolProbes: booleanSchema('Skip host tool probes such as pnpm and make.'),
  }, async (args) => doctorWorkspace({
    noHostProbes: getBoolean(args, 'noHostProbes', false),
    noHostToolProbes: getBoolean(args, 'noHostToolProbes', false),
  })),
  tool('stackdesk_runtime_summary', 'Return a compact runtime summary for all registered projects.', {
    includeProjects: booleanSchema('Include compact project details. Defaults to true.'),
  }, async (args) => {
    const summary = getGlobalSummary();
    return getBoolean(args, 'includeProjects', true)
      ? summary
      : { ...summary, projects: [] };
  }),
  tool('stackdesk_traefik_status', 'Inspect StackDesk Traefik status, web network and dashboard URL checks.', {
    checkUrls: booleanSchema('Check Traefik URLs. Defaults to true.'),
  }, async (args) => getTraefikStatus({ checkUrls: getBoolean(args, 'checkUrls', true) })),
  tool('stackdesk_list_projects', 'List registered projects with Docker Compose status.', {
    compact: booleanSchema('Return compact project status objects. Defaults to true.'),
  }, async (args) => (
    getBoolean(args, 'compact', true)
      ? listCompactProjectStatuses()
      : listProjectsWithStatus()
  )),
  tool('stackdesk_project_status', 'Show one registered project status.', {
    id: stringSchema('Registered StackDesk project id.'),
    compact: booleanSchema('Return compact status. Defaults to true.'),
  }, async (args) => {
    const status = statusProject(requireString(args, 'id'));
    return getBoolean(args, 'compact', true) ? compactProjectStatus(status) : status;
  }, ['id']),
  tool('stackdesk_discover_projects', 'List every Docker Compose project found in the managed workspace, registered or not, with its running state and published ports. Read-only.', {
    depth: integerSchema('Folder levels to search. Defaults to 3.', 1, 8),
  }, async (args) => discoverProjects({ depth: args.depth })),
  tool('stackdesk_scan_folder', 'Inspect a project folder under the managed workspace without writing files.', {
    path: stringSchema('Project folder path. It must stay inside DEV_WORKSPACE_ROOT.'),
  }, async (args) => scanProject(requireString(args, 'path')), ['path']),
  tool('stackdesk_preview_onboarding', 'Preview the full add, prepare and mode-switch plan for a folder without writing files.', {
    path: stringSchema('Project folder path. It must stay inside DEV_WORKSPACE_ROOT.'),
    mode: enumSchema(['traefik', 'localhost'], 'Target mode. Defaults to traefik.'),
    host: stringSchema('Custom Traefik host.'),
    https: booleanSchema('Enable HTTPS Traefik URLs and labels.'),
    http: booleanSchema('Force HTTP Traefik URLs and labels.'),
    start: booleanSchema('Include planned start commands. Defaults to true in the core preview.'),
    id: stringSchema('Override the detected project id.'),
    name: stringSchema('Override the detected display name.'),
    appPort: integerSchema('Override the localhost app port.', 1, 65535),
    viteHostPort: integerSchema('Override the localhost Vite/HMR port.', 1, 65535),
  }, async (args) => previewProjectOnboarding(requireString(args, 'path'), onboardingOptions(args)), ['path']),
  tool('stackdesk_add_folder', 'Register a project folder in the workspace registry. Defaults to dryRun=true.', {
    path: stringSchema('Project folder path. It must stay inside DEV_WORKSPACE_ROOT.'),
    id: stringSchema('Override the detected project id.'),
    name: stringSchema('Override the detected display name.'),
    appPort: integerSchema('Override the localhost app port.', 1, 65535),
    dryRun: booleanSchema('Preview registry writes instead of applying them. Defaults to true.'),
    force: booleanSchema('Allow adding a project that needs review.'),
    replace: booleanSchema('Replace an existing registry entry with the same id.'),
  }, async (args) => addProject(requireString(args, 'path'), {
    ...projectIdentityOptions(args),
    dryRun: getBoolean(args, 'dryRun', true),
    force: getBoolean(args, 'force', false),
    replace: getBoolean(args, 'replace', false),
  }), ['path']),
  tool('stackdesk_onboard_folder', 'Register, prepare and optionally start a project in one safe flow. Defaults to dryRun=true.', {
    path: stringSchema('Project folder path. It must stay inside DEV_WORKSPACE_ROOT.'),
    mode: enumSchema(['traefik', 'localhost'], 'Target mode. Defaults to traefik.'),
    host: stringSchema('Custom Traefik host.'),
    https: booleanSchema('Enable HTTPS Traefik URLs and labels.'),
    http: booleanSchema('Force HTTP Traefik URLs and labels.'),
    start: booleanSchema('Start the project after applying files.'),
    dryRun: booleanSchema('Preview writes and commands instead of applying them. Defaults to true.'),
    id: stringSchema('Override the detected project id.'),
    name: stringSchema('Override the detected display name.'),
    appPort: integerSchema('Override the localhost app port.', 1, 65535),
    viteHostPort: integerSchema('Override the localhost Vite/HMR port.', 1, 65535),
    force: booleanSchema('Allow onboarding a project that needs review.'),
    forceUpdate: booleanSchema('Replace an already registered project entry.'),
  }, async (args) => onboardProject(requireString(args, 'path'), {
    ...onboardingOptions(args),
    dryRun: getBoolean(args, 'dryRun', true),
    force: getBoolean(args, 'force', false),
    forceUpdate: getBoolean(args, 'forceUpdate', false),
  }), ['path']),
  tool('stackdesk_prepare_project', 'Create or update StackDesk-managed manifest and mode files. Defaults to dryRun=true.', {
    id: stringSchema('Registered StackDesk project id.'),
    dryRun: booleanSchema('Preview file writes instead of applying them. Defaults to true.'),
  }, async (args) => prepareProject(requireString(args, 'id'), {
    dryRun: getBoolean(args, 'dryRun', true),
  }), ['id']),
  tool('stackdesk_switch_project_mode', 'Switch a project between Traefik and localhost modes. Defaults to dryRun=true.', {
    id: stringSchema('Registered StackDesk project id.'),
    mode: enumSchema(['traefik', 'localhost'], 'Target mode.'),
    host: stringSchema('Custom Traefik host.'),
    https: booleanSchema('Enable HTTPS Traefik URLs and labels.'),
    http: booleanSchema('Force HTTP Traefik URLs and labels.'),
    start: booleanSchema('Start the stack after switching.'),
    stopFirst: booleanSchema('Stop the stack before switching.'),
    dryRun: booleanSchema('Preview writes and commands instead of applying them. Defaults to true.'),
  }, async (args) => switchProject(requireString(args, 'id'), requireString(args, 'mode'), {
    ...modeOptions(args),
    dryRun: getBoolean(args, 'dryRun', true),
  }), ['id', 'mode']),
  tool('stackdesk_remove_project', 'Unregister a project from StackDesk without deleting project files or Docker volumes. Defaults to dryRun=true.', {
    id: stringSchema('Registered StackDesk project id.'),
    dryRun: booleanSchema('Preview registry writes instead of applying them. Defaults to true.'),
  }, async (args) => removeProject(requireString(args, 'id'), {
    dryRun: getBoolean(args, 'dryRun', true),
  }), ['id']),
  tool('stackdesk_start_project', 'Start a registered project with its active mode.', {
    id: stringSchema('Registered StackDesk project id.'),
  }, async (args) => startProject(requireString(args, 'id')), ['id']),
  tool('stackdesk_stop_project', 'Stop a registered project without deleting Docker volumes.', {
    id: stringSchema('Registered StackDesk project id.'),
  }, async (args) => stopProject(requireString(args, 'id')), ['id']),
  tool('stackdesk_restart_project', 'Restart a registered project with its active mode.', {
    id: stringSchema('Registered StackDesk project id.'),
  }, async (args) => restartProject(requireString(args, 'id')), ['id']),
  tool('stackdesk_project_logs', 'Read Docker Compose logs for a registered project.', {
    id: stringSchema('Registered StackDesk project id.'),
    service: stringSchema('Optional Compose service name.'),
    tail: integerSchema('Log lines to return. Defaults to 200 and is capped by StackDesk.', 1, 1000),
  }, async (args) => logsProject(requireString(args, 'id'), optionalString(args, 'service'), getInteger(args, 'tail', 200)), ['id']),
  tool('stackdesk_verify_project', 'Verify configured project URLs with curl.', {
    id: stringSchema('Registered StackDesk project id.'),
    persist: booleanSchema('Persist sanitized HTTP evidence. Defaults to false.'),
  }, async (args) => verifyProject(requireString(args, 'id'), {
    persist: getBoolean(args, 'persist', false),
    source: 'mcp',
  }), ['id']),
  tool('stackdesk_verification_history', 'Read sanitized persisted HTTP verification evidence for a registered project.', {
    id: stringSchema('Registered StackDesk project id.'),
    limit: integerSchema('Maximum entries to return. Defaults to 20.', 1, 200),
  }, async (args) => listProjectVerificationHistory(requireString(args, 'id'), {
    limit: getInteger(args, 'limit', 20),
  }), ['id']),
  tool('stackdesk_recovery_plan', 'Plan safe recovery for stopped or partial StackDesk stacks without running Docker commands.', {
    id: stringSchema('Optional registered StackDesk project id. Omit it to plan workspace recovery.'),
  }, async (args) => getRecoveryPlan({
    projectId: optionalString(args, 'id'),
  })),
  tool('stackdesk_recover_project', 'Recover one registered project with docker compose up -d. Defaults to dryRun=true.', {
    id: stringSchema('Registered StackDesk project id.'),
    dryRun: booleanSchema('Preview recovery commands instead of running them. Defaults to true.'),
  }, async (args) => recoverProject(requireString(args, 'id'), {
    dryRun: getBoolean(args, 'dryRun', true),
  }), ['id']),
  tool('stackdesk_recover_workspace', 'Recover StackDesk infrastructure and stopped or partial registered projects. Defaults to dryRun=true.', {
    dryRun: booleanSchema('Preview recovery commands instead of running them. Defaults to true.'),
  }, async (args) => recoverWorkspace({
    dryRun: getBoolean(args, 'dryRun', true),
  })),
  tool('stackdesk_start_infra', 'Start StackDesk Traefik infrastructure.', {
    dryRun: booleanSchema('Show Docker commands instead of running them. Defaults to false.'),
  }, async (args) => infraUp({ dryRun: getBoolean(args, 'dryRun', false) })),
  tool('stackdesk_stop_infra', 'Stop StackDesk Traefik infrastructure without deleting volumes.', {
    dryRun: booleanSchema('Show Docker commands instead of running them. Defaults to false.'),
  }, async (args) => infraDown({ dryRun: getBoolean(args, 'dryRun', false) })),
  tool('stackdesk_start_portal', 'Start the containerized StackDesk portal.', {
    dryRun: booleanSchema('Show Docker commands instead of running them. Defaults to false.'),
  }, async (args) => portalUp({ dryRun: getBoolean(args, 'dryRun', false) })),
  tool('stackdesk_stop_portal', 'Stop the containerized StackDesk portal without deleting volumes.', {
    dryRun: booleanSchema('Show Docker commands instead of running them. Defaults to false.'),
  }, async (args) => portalDown({ dryRun: getBoolean(args, 'dryRun', false) })),
  tool('stackdesk_start_stackdesk', 'Start Traefik infrastructure and the containerized portal.', {
    dryRun: booleanSchema('Show Docker commands instead of running them. Defaults to false.'),
  }, async (args) => stackdeskUp({ dryRun: getBoolean(args, 'dryRun', false) })),
  tool('stackdesk_stop_stackdesk', 'Stop the portal and Traefik infrastructure without deleting volumes.', {
    dryRun: booleanSchema('Show Docker commands instead of running them. Defaults to false.'),
  }, async (args) => stackdeskDown({ dryRun: getBoolean(args, 'dryRun', false) })),
];

const TOOL_BY_NAME = new Map(TOOLS.map((entry) => [entry.name, entry]));
let inputBuffer = '';

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  inputBuffer += chunk;
  drainInputBuffer();
});

process.stdin.on('end', () => {
  process.exit(0);
});

function drainInputBuffer() {
  while (true) {
    const lineEnd = inputBuffer.indexOf('\n');
    if (lineEnd === -1) {
      return;
    }

    const line = inputBuffer.slice(0, lineEnd).trim();
    inputBuffer = inputBuffer.slice(lineEnd + 1);
    if (!line) {
      continue;
    }

    void handleLine(line);
  }
}

async function handleLine(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch (error) {
    sendError(null, -32700, 'Parse error', { message: error.message });
    return;
  }

  if (Array.isArray(message)) {
    for (const entry of message) {
      await handleMessage(entry);
    }
    return;
  }

  await handleMessage(message);
}

async function handleMessage(message) {
  if (!message || typeof message !== 'object') {
    sendError(null, -32600, 'Invalid Request');
    return;
  }

  if (message.id === undefined) {
    return;
  }

  try {
    const result = await handleRequest(message.method, message.params ?? {});
    send({ jsonrpc: '2.0', id: message.id, result });
  } catch (error) {
    sendError(message.id, error.code ?? -32603, error.message ?? 'Internal error', error.data);
  }
}

async function handleRequest(method, params) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: params.protocolVersion ?? MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: SERVER_NAME,
          version: SERVER_VERSION,
        },
      };
    case 'ping':
      return {};
    case 'tools/list':
      return {
        tools: TOOLS.map(({ handler: _handler, ...definition }) => definition),
      };
    case 'tools/call':
      return callTool(params);
    case 'resources/list':
      return { resources: [] };
    case 'prompts/list':
      return { prompts: [] };
    default:
      throw jsonRpcError(-32601, `Method not found: ${method}`);
  }
}

async function callTool(params) {
  const name = params?.name;
  const entry = TOOL_BY_NAME.get(name);
  if (!entry) {
    throw jsonRpcError(-32602, `Unknown tool: ${name}`);
  }

  const args = params.arguments ?? {};
  try {
    const payload = await entry.handler(args);
    return {
      content: [{
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      }],
    };
  } catch (error) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: JSON.stringify({
          error: error.message ?? String(error),
        }, null, 2),
      }],
    };
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendError(id, code, message, data = undefined) {
  send({
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      ...(data === undefined ? {} : { data }),
    },
  });
}

function jsonRpcError(code, message, data = undefined) {
  const error = new Error(message);
  error.code = code;
  error.data = data;
  return error;
}

function tool(name, description, properties, handler, required = []) {
  return {
    name,
    description,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties,
      required,
    },
    handler,
  };
}

function stringSchema(description) {
  return { type: 'string', description };
}

function booleanSchema(description) {
  return { type: 'boolean', description };
}

function integerSchema(description, minimum, maximum) {
  return {
    type: 'integer',
    description,
    ...(minimum === undefined ? {} : { minimum }),
    ...(maximum === undefined ? {} : { maximum }),
  };
}

function enumSchema(values, description) {
  return {
    type: 'string',
    enum: values,
    description,
  };
}

function requireString(args, key) {
  const value = optionalString(args, key);
  if (!value) {
    throw new Error(`Missing required argument: ${key}`);
  }
  return value;
}

function optionalString(args, key) {
  if (args[key] === undefined || args[key] === null) {
    return null;
  }
  const value = String(args[key]).trim();
  return value || null;
}

function getBoolean(args, key, fallback) {
  if (args[key] === undefined || args[key] === null) {
    return fallback;
  }
  if (typeof args[key] === 'boolean') {
    return args[key];
  }
  if (args[key] === 'true' || args[key] === '1') {
    return true;
  }
  if (args[key] === 'false' || args[key] === '0') {
    return false;
  }
  return fallback;
}

function getInteger(args, key, fallback) {
  const value = args[key] === undefined || args[key] === null ? fallback : args[key];
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed)) {
    return fallback;
  }
  return parsed;
}

function onboardingOptions(args) {
  return {
    ...projectIdentityOptions(args),
    ...modeOptions(args),
    ...(optionalString(args, 'viteHostPort') ? { viteHostPort: optionalString(args, 'viteHostPort') } : {}),
  };
}

function projectIdentityOptions(args) {
  return {
    ...(optionalString(args, 'id') ? { id: optionalString(args, 'id') } : {}),
    ...(optionalString(args, 'name') ? { name: optionalString(args, 'name') } : {}),
    ...(optionalString(args, 'appPort') ? { appPort: optionalString(args, 'appPort') } : {}),
  };
}

function modeOptions(args) {
  return {
    ...(optionalString(args, 'mode') ? { mode: optionalString(args, 'mode') } : {}),
    ...(optionalString(args, 'host') ? { host: optionalString(args, 'host') } : {}),
    ...(args.https === undefined ? {} : { https: getBoolean(args, 'https', true) }),
    ...(getBoolean(args, 'http', false) ? { http: true } : {}),
    ...(args.start === undefined ? {} : { start: getBoolean(args, 'start', false) }),
    ...(args.stopFirst === undefined ? {} : { stopFirst: getBoolean(args, 'stopFirst', false) }),
  };
}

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

function bootstrapRuntimeEnv() {
  const loaded = readLocalEnv(LOCAL_ENV_FILE);
  // Another root in the environment replaces the saved workspace as a whole. Its
  // saved state folder would belong to a different workspace.
  if (process.env.DEV_WORKSPACE_ROOT && process.env.DEV_WORKSPACE_ROOT !== loaded.DEV_WORKSPACE_ROOT) {
    delete loaded.DEV_WORKSPACE_STATE_DIR;
    delete loaded.DEV_WORKSPACE_SOURCE;
  }
  for (const [key, value] of Object.entries(loaded)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }

  process.env.DEV_WORKSPACE_ROOT ||= REPO_DIR;
  process.env.DEV_WORKSPACE_STATE_DIR ||= path.join(process.env.DEV_WORKSPACE_ROOT, '.dev-workspace');
  process.env.DEV_WORKSPACE_SOURCE ||= process.env.DEV_WORKSPACE_ROOT;
  process.env.STACKDESK_SOURCE ||= REPO_DIR;
  process.env.DEV_PORTAL_PORT ||= '7777';
  process.env.STACKDESK_PORTAL_URL ||= `http://127.0.0.1:${process.env.DEV_PORTAL_PORT}`;
  if (typeof process.getuid === 'function') {
    process.env.DEV_UID ||= String(process.getuid());
  }
  if (typeof process.getgid === 'function') {
    process.env.DEV_GID ||= String(process.getgid());
  }
}
