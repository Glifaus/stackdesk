import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createProcessCommandRunner,
  createRecordingCommandRunner,
  normalizeCommandResult,
} from './command-runner.mjs';

const nodeRequire = createRequire(import.meta.url);
const CORE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_DIR = path.resolve(CORE_DIR, '..', '..');
export const ROOT_DIR = path.resolve(process.env.DEV_WORKSPACE_ROOT ?? REPO_DIR);
export const STATE_DIR = path.resolve(process.env.DEV_WORKSPACE_STATE_DIR ?? path.join(ROOT_DIR, '.dev-workspace'));
export const REGISTRY_PATH = path.resolve(process.env.DEV_WORKSPACE_REGISTRY ?? path.join(STATE_DIR, 'projects.yaml'));
export const BACKUP_DIR = path.resolve(process.env.DEV_WORKSPACE_BACKUP_DIR ?? path.join(STATE_DIR, 'backups'));

const DEFAULT_PRESERVE_ENV = [
  'APP_KEY',
  'OPENAI_API_KEY',
  'OPENAI_ORGANIZATION',
  'OPENAI_MODEL',
  'OPENAI_MAX_TOKENS',
  'OPENAI_TEMPERATURE',
  'OPENAI_REQUEST_TIMEOUT',
  'OPENAI_USE_RESPONSES_API',
  'OPENAI_REASONING_EFFORT',
  'AI_ENABLED',
  'AI_PROVIDER',
  'AI_FAKE',
  'MCP_TOKEN',
  'GITHUB_TOKEN',
];

const HTTP_CHECK_TIMEOUT_SECONDS = 5;
const MAX_COMPACT_SERVICES = 12;
const MAX_HTTP_CHECK_URLS = 20;
const MAX_LOG_TAIL = 1000;
const MAX_OUTPUT_LENGTH = 2000;
const MAX_SHORT_TEXT_LENGTH = 240;
const MAX_PLAN_DIFF_LINES = 80;
const BACKUP_METADATA_FILE = '.stackdesk-backup.json';
const TRAEFIK_COMPOSE_FILE = path.join(REPO_DIR, '_infra', 'traefik', 'compose.yaml');
const DEV_PORTAL_COMPOSE_FILE = path.join(REPO_DIR, 'dev-portal', 'compose.yaml');
const TRAEFIK_PROJECT = process.env.TRAEFIK_PROJECT ?? 'stackdesk-traefik';
const TRAEFIK_DASHBOARD_URL = process.env.TRAEFIK_DASHBOARD_URL ?? 'http://traefik.test/dashboard/';
const DEV_PORTAL_TRAEFIK_URL = process.env.DEV_PORTAL_TRAEFIK_URL ?? 'http://stackdesk.test';
const DEV_PORTAL_PORT = parsePort(process.env.DEV_PORTAL_PORT, 7777);
const DEV_PORTAL_FALLBACK_URL = process.env.PUBLIC_FALLBACK_URL ?? `http://127.0.0.1:${DEV_PORTAL_PORT}`;
const MINIMUM_NODE_VERSION = '22.13.0';
const CURRENT_SCHEMA_VERSION = 1;
const MODE_STRATEGIES = new Set(['legacy-override', 'compose-file-chain']);
const RECIPE_DEFINITIONS = [
  {
    id: 'generic-compose',
    name: 'Generic Docker Compose',
    type: 'docker-compose',
    description: 'Works with existing Docker Compose projects and adds conservative Traefik/local mode files.',
    capabilities: ['scan', 'prepare', 'traefik', 'localhost'],
  },
  {
    id: 'laravel-sail',
    name: 'Laravel Sail',
    type: 'laravel-sail',
    description: 'Keeps Sail-style app, Vite and Mailpit conventions available without forcing them on generic projects.',
    capabilities: ['scan', 'prepare', 'traefik', 'localhost', 'vite', 'mailpit'],
  },
  {
    id: 'node-vite',
    name: 'Node/Vite',
    type: 'node-vite',
    description: 'Routes a Compose-backed Vite development server with HMR-friendly Traefik labels.',
    capabilities: ['scan', 'prepare', 'traefik', 'localhost', 'vite', 'hmr'],
  },
  {
    id: 'node-api',
    name: 'Node API',
    type: 'node-api',
    description: 'Routes Compose-backed Node API services such as Express, Fastify, Koa and Nest.',
    capabilities: ['scan', 'prepare', 'traefik', 'localhost', 'api'],
  },
  {
    id: 'python-api',
    name: 'Python API',
    type: 'python-api',
    description: 'Routes Compose-backed Python API services such as FastAPI, Flask, Django and stdlib HTTP apps.',
    capabilities: ['scan', 'prepare', 'traefik', 'localhost', 'api', 'python'],
  },
  {
    id: 'go-api',
    name: 'Go API',
    type: 'go-api',
    description: 'Routes Compose-backed Go HTTP API services using net/http or common Go web routers.',
    capabilities: ['scan', 'prepare', 'traefik', 'localhost', 'api', 'go'],
  },
];

let commandRunner = createProcessCommandRunner();
let yamlModule = null;

export { createRecordingCommandRunner };

export function setCommandRunnerForTests(nextRunner) {
  if (!nextRunner || typeof nextRunner.run !== 'function') {
    throw new Error('Command runner must expose run(request)');
  }
  commandRunner = nextRunner;
}

export function resetCommandRunnerForTests() {
  commandRunner = createProcessCommandRunner();
}

function ensureInsideRoot(candidatePath) {
  const resolved = path.resolve(ROOT_DIR, candidatePath);
  assertPathInsideBase(resolved, ROOT_DIR, `Path must stay inside ${ROOT_DIR}: ${candidatePath}`);
  assertRealPathInsideBase(resolved, ROOT_DIR, `Path resolves outside ${ROOT_DIR}: ${candidatePath}`);

  return resolved;
}

function assertPathInsideBase(candidatePath, basePath, message) {
  const resolved = path.resolve(candidatePath);
  const base = path.resolve(basePath);
  const relative = path.relative(base, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(message);
  }
  return resolved;
}

function assertRealPathInsideBase(candidatePath, basePath, message) {
  const existing = nearestExistingPath(candidatePath);
  if (!existing) {
    return;
  }

  const realExisting = fs.realpathSync(existing);
  const realBase = fs.realpathSync(basePath);
  assertPathInsideBase(realExisting, realBase, message);
}

function nearestExistingPath(candidatePath) {
  let current = path.resolve(candidatePath);
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
  return current;
}

function ensureStatePathsSafe() {
  if (!fs.existsSync(ROOT_DIR) || !fs.statSync(ROOT_DIR).isDirectory()) {
    throw new Error(`Workspace root does not exist: ${ROOT_DIR}`);
  }
  assertPathInsideBase(STATE_DIR, ROOT_DIR, `State directory must stay inside ${ROOT_DIR}: ${STATE_DIR}`);
  assertPathInsideBase(REGISTRY_PATH, ROOT_DIR, `Registry path must stay inside ${ROOT_DIR}: ${REGISTRY_PATH}`);
  assertPathInsideBase(BACKUP_DIR, ROOT_DIR, `Backup directory must stay inside ${ROOT_DIR}: ${BACKUP_DIR}`);
  assertRealPathInsideBase(STATE_DIR, ROOT_DIR, `State directory resolves outside ${ROOT_DIR}: ${STATE_DIR}`);
  assertRealPathInsideBase(REGISTRY_PATH, ROOT_DIR, `Registry path resolves outside ${ROOT_DIR}: ${REGISTRY_PATH}`);
  assertRealPathInsideBase(BACKUP_DIR, ROOT_DIR, `Backup directory resolves outside ${ROOT_DIR}: ${BACKUP_DIR}`);
}

function defaultRegistry() {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    root: ROOT_DIR,
    projects: [],
  };
}

function normalizeManifestForWrite(project) {
  const { path: _path, modeStatus: _modeStatus, services: _services, serviceSummary: _serviceSummary, ...portable } = project;
  return {
    ...portable,
    schemaVersion: project.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    modes: normalizeModesForWrite(project.modes ?? {}),
  };
}

function normalizeModesForWrite(modes) {
  return Object.fromEntries(Object.entries(modes).map(([mode, config]) => [
    mode,
    normalizeModeConfig(config),
  ]));
}

function normalizeModeConfig(config = {}) {
  if (!config || typeof config !== 'object') {
    return {};
  }

  const { compose, composeFile, ...rest } = config;
  return {
    ...rest,
    ...(composeFile || compose ? { composeFile: composeFile ?? compose } : {}),
  };
}

function validateSchemaVersion(schemaVersion, label) {
  const version = schemaVersion ?? CURRENT_SCHEMA_VERSION;
  if (!Number.isInteger(Number(version)) || Number(version) < 1 || Number(version) > CURRENT_SCHEMA_VERSION) {
    throw new Error(`${label} schemaVersion is not supported: ${schemaVersion}`);
  }
}

function validateProjectId(id) {
  if (!/^[a-z0-9][a-z0-9-]*$/u.test(id)) {
    throw new Error(`Project id must use lowercase letters, numbers and dashes: ${id}`);
  }
}

function validateComposeProjectName(name) {
  if (!/^[a-z0-9][a-z0-9_.-]*$/u.test(name)) {
    throw new Error(`Compose project name must use lowercase letters, numbers, dots, underscores and dashes: ${name}`);
  }
}

function validatePortNumber(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 65535) {
    throw new Error(`${label} must be an integer port between 1 and 65535: ${value}`);
  }
  return number;
}

function validateProjectShape(project, label = 'Project') {
  if (!project || typeof project !== 'object' || Array.isArray(project)) {
    throw new Error(`${label} must be an object`);
  }
  if (project.id !== undefined) {
    validateProjectId(project.id);
  }
  if (project.composeProject !== undefined) {
    validateComposeProjectName(project.composeProject);
  }
  if (project.recipe !== undefined && !/^[a-z0-9][a-z0-9_.-]*$/u.test(project.recipe)) {
    throw new Error(`${label} recipe must use lowercase letters, numbers, dots, underscores and dashes: ${project.recipe}`);
  }
  if (project.composeFile !== undefined) {
    if (typeof project.composeFile !== 'string' || path.isAbsolute(project.composeFile)) {
      throw new Error(`${label} composeFile must be a relative path string`);
    }
  }
  if (project.appService !== undefined) {
    normalizeComposeServiceName(project.appService);
  }
  if (project.activeMode !== undefined && !['traefik', 'localhost'].includes(project.activeMode)) {
    throw new Error(`${label} activeMode must be traefik or localhost: ${project.activeMode}`);
  }
  if (project.modeStrategy !== undefined && !MODE_STRATEGIES.has(project.modeStrategy)) {
    throw new Error(`${label} modeStrategy must be one of ${[...MODE_STRATEGIES].join(', ')}: ${project.modeStrategy}`);
  }
  if (project.webPort !== undefined) {
    validatePortNumber(project.webPort, `${label} webPort`);
  }
  if (project.vitePort !== undefined) {
    validatePortNumber(project.vitePort, `${label} vitePort`);
  }
  for (const [key, value] of Object.entries(project.localhostPorts ?? {})) {
    validatePortNumber(value, `${label} localhostPorts.${key}`);
  }
  if (project.urls !== undefined && (!project.urls || typeof project.urls !== 'object' || Array.isArray(project.urls))) {
    throw new Error(`${label} urls must be an object`);
  }
  if (project.modes !== undefined && (!project.modes || typeof project.modes !== 'object' || Array.isArray(project.modes))) {
    throw new Error(`${label} modes must be an object`);
  }
  for (const [mode, config] of Object.entries(project.modes ?? {})) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      throw new Error(`${label} modes.${mode} must be an object`);
    }
    for (const key of ['composeFile', 'compose', 'envTemplate']) {
      if (config[key] !== undefined && typeof config[key] !== 'string') {
        throw new Error(`${label} modes.${mode}.${key} must be a relative path string`);
      }
      if (typeof config[key] === 'string' && path.isAbsolute(config[key])) {
        throw new Error(`${label} modes.${mode}.${key} must be relative to the project path: ${config[key]}`);
      }
    }
  }
}

function validateRegistryProjects(projects) {
  const seen = new Set();
  for (const [index, project] of projects.entries()) {
    validateProjectShape(project, `Registry project ${index + 1}`);
    if (!project.id) {
      throw new Error(`Registry project ${index + 1} is missing id`);
    }
    if (seen.has(project.id)) {
      throw new Error(`Registry contains duplicate project id: ${project.id}`);
    }
    seen.add(project.id);
  }
}

function isDryRun(options = {}) {
  return options.dryRun === true || options.dryRun === 'true';
}

function optionEnabled(value, fallback = true) {
  if (value === undefined || value === null) {
    return fallback;
  }
  if (value === true || value === 'true' || value === '1') {
    return true;
  }
  if (value === false || value === 'false' || value === '0') {
    return false;
  }
  return fallback;
}

function shouldRunHostProbes(options = {}) {
  if (options.noHostProbes === true || options.noHostProbes === 'true') {
    return false;
  }
  if (options.noHostChecks === true || options.noHostChecks === 'true') {
    return false;
  }
  if (options.hostChecks !== undefined) {
    return optionEnabled(options.hostChecks, true);
  }
  return optionEnabled(options.hostProbes, true);
}

function shouldRunHostToolProbes(options = {}) {
  if (options.noHostToolProbes === true || options.noHostToolProbes === 'true') {
    return false;
  }
  if (options.hostToolProbes !== undefined) {
    return optionEnabled(options.hostToolProbes, true);
  }
  return options.source === 'portal' ? false : true;
}

function createOperationPlan(command, details = {}) {
  const writes = enrichPlannedWrites(details.writes ?? []);
  const commands = details.commands ?? [];
  const backups = details.backups ?? inferPlanBackups(writes);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    dryRun: true,
    command,
    summary: details.summary ?? summarizeOperationPlan(writes, commands),
    root: ROOT_DIR,
    stateDir: STATE_DIR,
    risk: details.risk ?? inferPlanRisk(writes, commands),
    writes,
    commands,
    warnings: details.warnings ?? [],
    backups,
    steps: details.steps ?? [
      ...writes.map((write) => ({ type: 'write', action: write.action, path: write.path })),
      ...commands.map((args) => ({ type: 'command', command: args.join(' ') })),
    ],
  };
}

function enrichPlannedWrites(writes) {
  return writes.map((write) => {
    const before = fileSnapshot(write.path);
    const afterContent = plannedWriteContent(write);
    const after = afterContent === null
      ? null
      : contentSnapshot(afterContent);
    const changes = after ? before.sha256 !== after.sha256 || before.exists !== after.exists : null;
    const diff = afterContent === null
      ? { available: false, reason: 'No planned content was provided.' }
      : createSanitizedDiff(write.path, before.exists ? fs.readFileSync(write.path, 'utf8') : '', afterContent);
    const { content: _content, ...publicWrite } = write;

    return {
      ...publicWrite,
      relativePath: relativeDisplayPath(write.path),
      before,
      after,
      changes,
      effect: plannedWriteEffect(before, after, changes),
      diff,
      rollback: write.rollback ?? rollbackMetadata(write.path, before),
    };
  });
}

function fileSnapshot(filePath) {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return { exists: false, bytes: 0, sha256: null };
  }

  const content = fs.readFileSync(filePath);
  return {
    exists: true,
    bytes: content.length,
    sha256: crypto.createHash('sha256').update(content).digest('hex'),
  };
}

function contentSnapshot(content) {
  const buffer = Buffer.from(String(content), 'utf8');
  return {
    exists: true,
    bytes: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
  };
}

function plannedWriteContent(write) {
  if (typeof write.content === 'string') {
    return write.content;
  }
  if (write.source && fs.existsSync(write.source) && fs.statSync(write.source).isFile()) {
    return fs.readFileSync(write.source, 'utf8');
  }
  return null;
}

function rollbackMetadata(filePath, before) {
  if (before.exists) {
    return {
      strategy: 'restore-existing',
      needsBackup: true,
      restorePath: filePath,
      previousSha256: before.sha256,
    };
  }

  return {
    strategy: 'delete-created',
    needsBackup: false,
    restorePath: null,
  };
}

function plannedWriteEffect(before, after, changes) {
  if (!after) {
    return 'unknown';
  }
  if (!before.exists) {
    return 'create';
  }
  return changes ? 'update' : 'no-op';
}

function inferPlanBackups(writes) {
  const backupWrites = writes.filter((write) => write.rollback?.needsBackup);
  if (!backupWrites.length) {
    return [];
  }

  return [{
    strategy: 'snapshot-before-write',
    directory: BACKUP_DIR,
    files: backupWrites.map((write) => write.path),
  }];
}

function summarizeOperationPlan(writes, commands) {
  return {
    writeCount: writes.length,
    commandCount: commands.length,
    createCount: writes.filter((write) => write.effect === 'create').length,
    updateCount: writes.filter((write) => write.effect === 'update').length,
    noopCount: writes.filter((write) => write.effect === 'no-op').length,
    hasDiffs: writes.some((write) => write.diff?.available),
    rollbackReady: writes.every((write) => write.rollback?.strategy),
  };
}

function inferPlanRisk(writes, commands) {
  if (commands.some((args) => args.includes('up') || args.includes('restart'))) {
    return 'medium';
  }
  if (writes.length > 0) {
    return 'low';
  }
  return 'none';
}

function createSanitizedDiff(filePath, beforeContent, afterContent) {
  const before = sanitizeDiffContent(filePath, beforeContent);
  const after = sanitizeDiffContent(filePath, afterContent);
  const beforeLines = before.text.split('\n');
  const afterLines = after.text.split('\n');
  const changes = [];
  const max = Math.max(beforeLines.length, afterLines.length);

  for (let index = 0; index < max; index += 1) {
    const beforeLine = beforeLines[index];
    const afterLine = afterLines[index];
    if (beforeLine === afterLine) {
      continue;
    }
    if (beforeLine !== undefined) {
      changes.push(`-${beforeLine}`);
    }
    if (afterLine !== undefined) {
      changes.push(`+${afterLine}`);
    }
    if (changes.length >= MAX_PLAN_DIFF_LINES) {
      break;
    }
  }

  return {
    available: changes.length > 0 || beforeContent !== afterContent,
    format: 'line-change',
    redacted: before.redacted || after.redacted,
    truncated: changes.length >= MAX_PLAN_DIFF_LINES,
    lines: changes,
  };
}

function sanitizeDiffContent(filePath, content) {
  const text = String(content ?? '').replace(/\r\n/gu, '\n').replace(/\n$/u, '');
  let redacted = false;
  let redactingYamlBlockIndent = null;
  const lines = text.split('\n').map((line) => {
    if (redactingYamlBlockIndent !== null) {
      if (line.trim() === '') {
        return line;
      }

      const currentIndent = leadingWhitespaceLength(line);
      if (currentIndent > redactingYamlBlockIndent) {
        redacted = true;
        return `${line.slice(0, currentIndent)}[redacted]`;
      }

      redactingYamlBlockIndent = null;
    }

    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*=)(.*)$/u);
    if (match && isSensitiveKey(match[1].slice(0, -1))) {
      redacted = true;
      return `${match[1]}[redacted]`;
    }

    const yamlMatch = line.match(/^(\s*(?:-\s*)?["']?([A-Za-z_][A-Za-z0-9_.-]*)["']?\s*:\s*)(.*)$/u);
    if (yamlMatch && isSensitiveKey(yamlMatch[2]) && yamlMatch[3] !== '') {
      redacted = true;
      if (isYamlBlockScalar(yamlMatch[3])) {
        redactingYamlBlockIndent = yamlKeyIndent(line, yamlMatch[2]);
      }
      return `${yamlMatch[1]}[redacted]`;
    }
    if (yamlMatch && isSensitiveKey(yamlMatch[2]) && yamlMatch[3] === '') {
      redacted = true;
      redactingYamlBlockIndent = yamlKeyIndent(line, yamlMatch[2]);
      return `${yamlMatch[1]}[redacted]`;
    }

    const jsonMatch = line.match(/^(\s*"([^"]+)"\s*:\s*)(.*?)(,?\s*)$/u);
    if (jsonMatch && isSensitiveKey(jsonMatch[2]) && jsonMatch[3] !== '') {
      redacted = true;
      return `${jsonMatch[1]}"[redacted]"${jsonMatch[4]}`;
    }

    return line;
  });

  return {
    text: lines.join('\n'),
    redacted: redacted || isSensitivePath(filePath),
  };
}

function leadingWhitespaceLength(line) {
  return line.match(/^\s*/u)?.[0].length ?? 0;
}

function yamlKeyIndent(line, key) {
  const keyIndex = line.indexOf(key);
  return keyIndex >= 0 ? keyIndex : leadingWhitespaceLength(line);
}

function isYamlBlockScalar(value) {
  return /^[>|](?:[1-9][+-]?|[+-][1-9]?)?(?:\s*(?:#.*)?)?$/u.test(String(value ?? '').trim());
}

function isSensitivePath(filePath) {
  return path.basename(filePath).startsWith('.env');
}

function isSensitiveKey(key) {
  return /(password|passwd|secret|token|key|credential|authorization|auth)/iu.test(String(key));
}

function relativeDisplayPath(filePath) {
  const rootRelative = path.relative(ROOT_DIR, filePath);
  if (!rootRelative.startsWith('..') && !path.isAbsolute(rootRelative)) {
    return rootRelative;
  }
  return path.basename(filePath);
}

function getYamlModule() {
  if (!yamlModule) {
    yamlModule = nodeRequire('yaml');
  }
  return yamlModule;
}

function resolveNodeDependency(name) {
  try {
    return nodeRequire.resolve(name);
  } catch {
    return null;
  }
}

function compareSemver(left, right) {
  const normalize = (value) => String(value ?? '')
    .replace(/^v/u, '')
    .split(/[+-]/u)[0]
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
  const leftParts = normalize(left);
  const rightParts = normalize(right);
  const length = Math.max(leftParts.length, rightParts.length, 3);

  for (let index = 0; index < length; index += 1) {
    const leftPart = leftParts[index] ?? 0;
    const rightPart = rightParts[index] ?? 0;
    if (leftPart !== rightPart) {
      return leftPart > rightPart ? 1 : -1;
    }
  }

  return 0;
}

function parsePort(value, fallback) {
  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return fallback;
  }
  return port;
}

function addCommandCheck(checks, id, successMessage, command, args, hint = null, severity = 'error') {
  const result = runCommand(command, args, REPO_DIR, { allowFailure: true });
  const output = result.status === 0
    ? result.stdout || result.stderr
    : result.stderr || result.stdout;
  checks.push({
    id,
    ok: result.status === 0,
    severity,
    message: result.status === 0 ? successMessage : `${successMessage} failed`,
    details: {
      command: [command, ...args].join(' '),
      output: compactText(output, MAX_OUTPUT_LENGTH),
    },
    hint,
  });
}

function checkDockerComposeResetSupport() {
  let tempDir = null;
  const command = 'docker compose -f compose.yaml -f compose.reset.yaml config';

  try {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-compose-reset-'));
    const basePath = path.join(tempDir, 'compose.yaml');
    const resetPath = path.join(tempDir, 'compose.reset.yaml');

    fs.writeFileSync(basePath, `services:
  app:
    image: nginx:alpine
    ports:
      - "18080:80"
`);
    fs.writeFileSync(resetPath, `services:
  app:
    ports: !reset []
    expose:
      - "80"
`);

    const result = runCommand('docker', ['compose', '-f', basePath, '-f', resetPath, 'config'], tempDir, {
      allowFailure: true,
    });
    if (result.status !== 0) {
      return {
        ok: false,
        command,
        output: compactText(result.stdout, MAX_OUTPUT_LENGTH),
        error: compactText(result.stderr, MAX_OUTPUT_LENGTH),
      };
    }

    const config = getYamlModule().parse(result.stdout);
    const ports = config?.services?.app?.ports ?? [];
    const ok = Array.isArray(ports) && ports.length === 0;

    return {
      ok,
      command,
      output: compactText(result.stdout, MAX_OUTPUT_LENGTH),
      error: ok ? null : 'Merged config still contains published ports.',
    };
  } catch (error) {
    return {
      ok: false,
      command,
      output: null,
      error: compactText(error.message, MAX_OUTPUT_LENGTH),
    };
  } finally {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

function checkRuntimeDependencies(packageJson) {
  const dependencies = Object.keys(packageJson?.dependencies ?? {});
  const missing = dependencies.filter((name) => !resolveNodeDependency(name));
  return {
    ok: missing.length === 0,
    checked: dependencies,
    missing,
  };
}

function parsePackageManagerSpec(value) {
  const match = String(value ?? '').match(/^([^@]+)@(.+)$/u);
  if (!match) {
    return {
      name: null,
      version: null,
    };
  }

  return {
    name: match[1],
    version: match[2],
  };
}

function checkPnpmVersion(expectedPackageManager) {
  const expected = parsePackageManagerSpec(expectedPackageManager);
  const result = runCommand('pnpm', ['--version'], REPO_DIR, { allowFailure: true });
  const actual = compactText(result.stdout || result.stderr, MAX_OUTPUT_LENGTH);
  const actualVersion = result.status === 0 ? String(result.stdout).trim() : null;
  const expectedVersion = expected.name === 'pnpm' ? expected.version : null;
  const versionMatches = expectedVersion ? actualVersion === expectedVersion : true;

  return {
    ok: result.status === 0 && versionMatches,
    command: 'pnpm --version',
    expected: expectedVersion,
    actual: actualVersion,
    output: actual,
  };
}

function checkHostPort(port, host = '127.0.0.1') {
  const script = `
const net = require('node:net');
const [rawPort, rawHost] = process.argv.slice(1);
const host = rawHost || '127.0.0.1';
const port = Number(rawPort);
const server = net.createServer();
const timeout = setTimeout(() => {
  console.error(\`\${host}:\${port} check timed out\`);
  process.exit(3);
}, 2500);
server.once('error', (error) => {
  clearTimeout(timeout);
  console.error(\`\${error.code || 'ERROR'} \${error.message}\`);
  if (error.code === 'EADDRINUSE') {
    process.exit(2);
  }
  if (error.code === 'EACCES' || error.code === 'EPERM') {
    process.exit(4);
  }
  process.exit(3);
});
server.listen(port, host, () => {
  clearTimeout(timeout);
  console.log(\`\${host}:\${port} is available\`);
  server.close(() => process.exit(0));
});
`;
  const result = runCommand(process.execPath, ['-e', script, String(port), host], REPO_DIR, { allowFailure: true });
  const state = ({
    0: 'available',
    2: 'in-use',
    4: 'permission-denied',
  })[result.status] ?? 'unknown';
  return {
    ok: result.status === 0,
    command: `node -e <port-check> ${port} ${host}`,
    host,
    port,
    state,
    status: result.status,
    output: compactText(result.stdout || result.stderr, MAX_OUTPUT_LENGTH),
  };
}

function hostPortMessage(label, result) {
  if (result.ok) {
    return `${label} is available`;
  }

  if (result.state === 'in-use') {
    return `${label} is already in use`;
  }

  if (result.state === 'permission-denied') {
    return `${label} could not be checked by this user`;
  }

  return `${label} is unavailable`;
}

function hostPortHint(result, usage) {
  if (result.state === 'permission-denied') {
    return `The port check was denied by the OS. ${usage} may still work if Docker can publish the port; if it does not, adjust permissions or choose another port.`;
  }

  if (result.state === 'in-use') {
    return `If StackDesk is already running, this is expected. Otherwise stop the process using this port before relying on ${usage}.`;
  }

  return `If ${usage} fails, free this port or choose a fallback URL.`;
}

function checkDnsName(hostname) {
  const script = `
const dns = require('node:dns');
const hostname = process.argv[1];
const timeout = setTimeout(() => {
  console.error(\`\${hostname} lookup timed out\`);
  process.exit(2);
}, 2500);
dns.lookup(hostname, (error, address) => {
  clearTimeout(timeout);
  if (error) {
    console.error(\`\${error.code || 'ERROR'} \${error.message}\`);
    process.exit(1);
  }
  console.log(address);
});
`;
  const result = runCommand(process.execPath, ['-e', script, hostname], REPO_DIR, { allowFailure: true });
  return {
    ok: result.status === 0,
    command: `node -e <dns-check> ${hostname}`,
    hostname,
    status: result.status,
    output: compactText(result.stdout || result.stderr, MAX_OUTPUT_LENGTH),
  };
}

function dockerSocketStatus(cliHostOverride = null) {
  const portalSocketPath = '/var/run/docker.sock';
  const cliHost = process.env.DOCKER_HOST ?? cliHostOverride;
  const contextSocketPath = cliHost?.startsWith('unix://') ? cliHost.slice('unix://'.length) : null;
  const portalSocketExists = fs.existsSync(portalSocketPath);
  const contextSocketExists = contextSocketPath ? fs.existsSync(contextSocketPath) : null;

  return {
    ok: portalSocketExists,
    portalSocketPath,
    portalSocketExists,
    cliHost,
    contextSocketPath,
    contextSocketExists,
    message: `Portal Docker socket mount: ${portalSocketPath}`,
  };
}

function dockerContextStatus() {
  const dockerHost = process.env.DOCKER_HOST ?? null;
  if (dockerHost) {
    return {
      ok: true,
      command: null,
      dockerHost,
      host: dockerHost,
      source: 'DOCKER_HOST',
    };
  }

  const result = runCommand('docker', ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], REPO_DIR, {
    allowFailure: true,
  });
  const raw = String(result.stdout || result.stderr).trim();
  let host = null;
  if (result.status === 0 && raw) {
    try {
      host = JSON.parse(raw);
    } catch {
      host = raw;
    }
  }

  return {
    ok: result.status === 0,
    command: 'docker context inspect --format {{json .Endpoints.docker.Host}}',
    dockerHost,
    host,
    source: 'docker-context',
    output: compactText(raw, MAX_OUTPUT_LENGTH),
  };
}

function doctorNextActions(checks) {
  return checks
    .filter((check) => !check.ok)
    .map((check) => ({
      id: check.id,
      severity: check.severity,
      message: check.message,
      hint: check.hint ?? null,
    }))
    .slice(0, 20);
}

function readYamlFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) {
    return fallback;
  }

  try {
    return getYamlModule().parse(raw);
  } catch (error) {
    throw new Error(`Invalid YAML in ${filePath}: ${error.message}`);
  }
}

function writeYamlFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileAtomic(filePath, serializeYaml(value));
}

function serializeYaml(value) {
  return getYamlModule().stringify(value, { lineWidth: 120 });
}

function writeFileAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`,
  );
  const existingMode = fs.existsSync(filePath) ? fs.statSync(filePath).mode : null;
  try {
    fs.writeFileSync(tempPath, content);
    if (existingMode !== null) {
      fs.chmodSync(tempPath, existingMode);
    }
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    fs.rmSync(tempPath, { force: true });
    throw error;
  }
}

function executePlannedWrites(writes, options = {}) {
  const applied = [];
  const failAfterWrites = options.failAfterWrites ?? process.env.STACKDESK_FAIL_AFTER_WRITES;
  let writeCount = 0;

  try {
    for (const write of writes) {
      const before = captureRollbackState(write.path);
      const content = plannedWriteContent(write);
      const targetExists = fs.existsSync(write.path);
      const shouldSkip = write.action === 'create-if-missing' && targetExists;

      if (!shouldSkip) {
        if (content === null) {
          throw new Error(`Planned write is missing content: ${write.path}`);
        }
        writeFileAtomic(write.path, content);
        writeCount += 1;
        applied.push({ path: write.path, before });
      }

      if (failAfterWrites && writeCount >= Number(failAfterWrites)) {
        throw new Error(`Injected write failure after ${writeCount} write(s)`);
      }
    }

    return {
      status: 'applied',
      appliedWrites: applied.length,
    };
  } catch (error) {
    const rollbackErrors = rollbackAppliedWrites(applied);
    if (rollbackErrors.length) {
      error.message = `${error.message}. Rollback also failed: ${rollbackErrors.map((item) => item.message).join('; ')}`;
      error.rollbackErrors = rollbackErrors;
    }
    throw error;
  }
}

function captureRollbackState(filePath) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return {
      exists: false,
      content: null,
      mode: null,
    };
  }

  const stat = fs.statSync(filePath);
  return {
    exists: true,
    content: fs.readFileSync(filePath),
    mode: stat.mode,
  };
}

function rollbackAppliedWrites(applied) {
  const errors = [];
  for (const item of applied.toReversed()) {
    try {
      if (item.before.exists) {
        writeFileAtomic(item.path, item.before.content);
        fs.chmodSync(item.path, item.before.mode);
      } else {
        fs.rmSync(item.path, { force: true });
        removeEmptyParentsUntil(item.path, ROOT_DIR);
      }
    } catch (error) {
      errors.push({ path: item.path, message: error.message });
    }
  }
  return errors;
}

function removeEmptyParentsUntil(filePath, boundary) {
  let current = path.resolve(path.dirname(filePath));
  const stop = path.resolve(boundary);
  while (current !== stop) {
    const relative = path.relative(stop, current);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      return;
    }
    try {
      fs.rmdirSync(current);
    } catch {
      return;
    }
    current = path.dirname(current);
  }
}

function withWorkspaceLock(action) {
  ensureStatePathsSafe();
  const locksDir = path.join(STATE_DIR, 'locks');
  fs.mkdirSync(locksDir, { recursive: true });
  const lockPath = path.join(locksDir, 'workspace.lock');
  let fd = null;

  try {
    fd = fs.openSync(lockPath, 'wx');
    fs.writeFileSync(fd, JSON.stringify({
      pid: process.pid,
      at: new Date().toISOString(),
    }));
    return action();
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(`Another workspace action is already running: ${lockPath}`);
    }
    throw error;
  } finally {
    if (fd !== null) {
      fs.closeSync(fd);
      fs.rmSync(lockPath, { force: true });
    }
  }
}

export function readRegistry() {
  ensureStatePathsSafe();
  const registry = readYamlFile(REGISTRY_PATH, defaultRegistry());
  if (!registry || typeof registry !== 'object' || Array.isArray(registry)) {
    throw new Error(`Registry must be a YAML object: ${REGISTRY_PATH}`);
  }
  validateSchemaVersion(registry.schemaVersion, 'Registry');
  if (registry.projects !== undefined && !Array.isArray(registry.projects)) {
    throw new Error(`Registry projects must be an array: ${REGISTRY_PATH}`);
  }
  validateRegistryProjects(registry.projects ?? []);

  return {
    schemaVersion: registry.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    root: registry.root ?? ROOT_DIR,
    projects: registry.projects ?? [],
  };
}

export function writeRegistry(registry) {
  ensureStatePathsSafe();
  writeYamlFile(REGISTRY_PATH, registryForWrite(registry));
}

export function readProjectManifest(projectPath) {
  const manifestPath = path.join(projectPath, 'dev.project.yaml');
  const manifest = readYamlFile(manifestPath, null);
  if (manifest !== null && (!manifest || typeof manifest !== 'object' || Array.isArray(manifest))) {
    throw new Error(`Project manifest must be a YAML object: ${manifestPath}`);
  }
  if (manifest) {
    validateSchemaVersion(manifest.schemaVersion, 'Project manifest');
    validateProjectShape(manifest, 'Project manifest');
  }
  return manifest;
}

export function writeProjectManifest(projectPath, project) {
  writeYamlFile(path.join(projectPath, 'dev.project.yaml'), manifestForWrite(project));
}

function registryForWrite(registry) {
  return {
    schemaVersion: registry.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    root: registry.root ?? ROOT_DIR,
    projects: registry.projects ?? [],
  };
}

function manifestForWrite(project) {
  return normalizeManifestForWrite(project);
}

function registryYamlContent(registry) {
  return serializeYaml(registryForWrite(registry));
}

function manifestYamlContent(project) {
  return serializeYaml(manifestForWrite(project));
}

export function resolveProjectPath(inputPath) {
  if (!inputPath) {
    throw new Error('Project path is required');
  }

  return ensureInsideRoot(inputPath);
}

export function loadProject(idOrPath) {
  const registry = readRegistry();
  const project = registry.projects.find((item) => item.id === idOrPath);

  if (project) {
    return { registry, project: normalizeProject(project) };
  }

  const projectPath = resolveProjectPath(idOrPath);
  const manifest = readProjectManifest(projectPath);

  if (!manifest) {
    throw new Error(`Project is not registered and has no dev.project.yaml: ${idOrPath}`);
  }

  return { registry, project: normalizeProject({ ...manifest, path: projectPath }) };
}

export function normalizeProject(project) {
  validateProjectShape(project);
  const projectPath = resolveProjectPath(project.path);
  const id = project.id ?? slugify(path.basename(projectPath));
  validateProjectId(id);
  const composeProject = project.composeProject ?? id;
  const appService = project.appService ?? 'laravel.test';
  const webPort = Number(project.webPort ?? 80);
  const vitePort = Number(project.vitePort ?? 5173);
  const recipe = project.recipe ?? (project.type === 'laravel-sail' ? 'laravel-sail' : 'generic-compose');
  const composeFile = project.composeFile ?? 'compose.yaml';
  resolveProjectFile({ path: projectPath }, composeFile, 'composeFile');

  return {
    ...project,
    schemaVersion: project.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    id,
    name: project.name ?? titleCase(id),
    type: project.type ?? 'docker-compose',
    recipe,
    path: projectPath,
    composeFile,
    composeProject,
    appService,
    webPort,
    vitePort,
    activeMode: project.activeMode ?? 'traefik',
    modeStrategy: project.modeStrategy ?? 'legacy-override',
    preserveEnv: [...new Set([...(project.preserveEnv ?? []), ...DEFAULT_PRESERVE_ENV])],
    modes: project.modes ?? {},
    urls: project.urls ?? {},
    localhostPorts: project.localhostPorts ?? {},
    demoUsers: project.demoUsers ?? [],
  };
}

export function initWorkspace(options = {}) {
  ensureStatePathsSafe();
  const dryRun = isDryRun(options);
  const registryExists = fs.existsSync(REGISTRY_PATH);
  const writes = registryExists
    ? []
    : [{ action: 'create', path: REGISTRY_PATH, exists: false }];

  if (dryRun) {
    return createOperationPlan('init', { writes });
  }

  return withWorkspaceLock(() => {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    if (fs.existsSync(REGISTRY_PATH)) {
      readRegistry();
      return {
        status: 'already-initialized',
        root: ROOT_DIR,
        stateDir: STATE_DIR,
        registryPath: REGISTRY_PATH,
      };
    }

    executePlannedWrites([{
      action: 'create',
      path: REGISTRY_PATH,
      content: registryYamlContent(defaultRegistry()),
    }], options);
    return {
      status: 'initialized',
      root: ROOT_DIR,
      stateDir: STATE_DIR,
      registryPath: REGISTRY_PATH,
    };
  });
}

export function migrateLegacyWorkspace(options = {}) {
  const dryRun = isDryRun(options) || !optionEnabled(options.apply, false);
  const migration = planLegacyMigration(options);

  if (migration.conflicts.length > 0) {
    if (!dryRun) {
      throw new Error(`Legacy migration has conflicts: ${migration.conflicts.map((conflict) => conflict.message).join('; ')}`);
    }
    return legacyMigrationPlan({ ...migration, writes: [], ready: false });
  }

  if (dryRun) {
    return legacyMigrationPlan({ ...migration, ready: true });
  }

  return withWorkspaceLock(() => {
    const result = executePlannedWrites(migration.writes, options);
    return {
      status: 'migrated',
      root: ROOT_DIR,
      stateDir: STATE_DIR,
      legacySource: relativeDisplayPath(migration.legacyRegistryPath),
      targetRegistry: REGISTRY_PATH,
      migratedProjects: migration.migratedProjects,
      skippedProjects: migration.skippedProjects,
      warnings: migration.warnings,
      appliedWrites: result.appliedWrites,
    };
  });
}

function planLegacyMigration(options = {}) {
  ensureStatePathsSafe();
  const legacyRegistryPath = resolveLegacyRegistryPath(options.legacyRegistry ?? '_dev/projects.yaml');
  const warnings = [];
  const conflicts = [];
  const skippedProjects = [];
  const migratedProjects = [];
  const legacyRegistry = readLegacyRegistry(legacyRegistryPath);
  const existingRegistry = readRegistry();

  if (path.resolve(legacyRegistryPath) === path.resolve(REGISTRY_PATH)) {
    conflicts.push({
      type: 'same-registry',
      message: 'Legacy source registry and target registry are the same path.',
      path: legacyRegistryPath,
    });
  }

  if (legacyRegistry.root && path.resolve(legacyRegistry.root) !== ROOT_DIR) {
    warnings.push(`Legacy registry root is ${legacyRegistry.root}; importing into ${ROOT_DIR}.`);
  }

  const filter = options.project ? String(options.project) : null;
  const selectedProjects = [];

  for (const legacyProject of legacyRegistry.projects) {
    if (filter && !legacyProjectMatchesFilter(legacyProject, filter)) {
      skippedProjects.push({
        id: legacyProject.id ?? null,
        reason: 'project-filter',
      });
      continue;
    }
    selectedProjects.push(legacyProject);
  }

  if (filter && selectedProjects.length === 0) {
    conflicts.push({
      type: 'missing-project',
      message: `No legacy project matched --project ${filter}.`,
    });
  }

  const nextRegistry = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    root: ROOT_DIR,
    projects: [...existingRegistry.projects],
  };
  const force = optionEnabled(options.force, false) || optionEnabled(options.replace, false);

  for (const legacyProject of selectedProjects) {
    const label = legacyProject.id ? `Legacy project ${legacyProject.id}` : 'Legacy project';
    const modeConflict = conflictingModeAlias(legacyProject);
    if (modeConflict && !force) {
      conflicts.push({
        type: 'mode-alias',
        projectId: legacyProject.id ?? null,
        message: `${label} has both ${modeConflict.mode}.compose and ${modeConflict.mode}.composeFile with different values.`,
      });
      continue;
    }
    if (modeConflict && force) {
      warnings.push(`${label} has conflicting mode aliases; keeping composeFile for ${modeConflict.mode}.`);
    }

    try {
      const migratedProject = normalizeMigratedProject(legacyProject);
      validateMigratedProjectReferences(migratedProject);
      const existingIndex = nextRegistry.projects.findIndex((project) => project.id === migratedProject.id);

      if (existingIndex >= 0) {
        const existingPath = path.resolve(ROOT_DIR, nextRegistry.projects[existingIndex].path ?? '');
        if (existingPath !== migratedProject.path && !force) {
          conflicts.push({
            type: 'existing-id',
            projectId: migratedProject.id,
            message: `Project id already exists for another path: ${migratedProject.id}. Use --force to replace intentionally.`,
            existingPath,
            incomingPath: migratedProject.path,
          });
          continue;
        }
        nextRegistry.projects[existingIndex] = migratedProject;
      } else {
        const existingPathIndex = nextRegistry.projects.findIndex((project) => path.resolve(ROOT_DIR, project.path ?? '') === migratedProject.path);
        if (existingPathIndex >= 0 && !force) {
          conflicts.push({
            type: 'existing-path',
            projectId: migratedProject.id,
            message: `Project path is already registered with another id: ${migratedProject.path}. Use --force to replace intentionally.`,
            existingId: nextRegistry.projects[existingPathIndex].id ?? null,
            incomingId: migratedProject.id,
            path: migratedProject.path,
          });
          continue;
        }
        if (existingPathIndex >= 0) {
          warnings.push(`Replacing existing project ${nextRegistry.projects[existingPathIndex].id} at ${migratedProject.path}.`);
          nextRegistry.projects.splice(existingPathIndex, 1);
        }
        nextRegistry.projects.push(migratedProject);
      }

      migratedProjects.push(projectMigrationSummary(migratedProject));
    } catch (error) {
      conflicts.push({
        type: 'invalid-project',
        projectId: legacyProject.id ?? null,
        message: `${label} could not be migrated: ${error.message}`,
      });
    }
  }

  const writes = conflicts.length > 0
    ? []
    : [
        {
          action: 'upsert',
          path: REGISTRY_PATH,
          exists: fs.existsSync(REGISTRY_PATH),
          content: registryYamlContent(nextRegistry),
        },
        ...migratedProjects.map((project) => {
          const fullProject = nextRegistry.projects.find((item) => item.id === project.id);
          const manifestPath = path.join(fullProject.path, 'dev.project.yaml');
          return {
            action: 'write',
            path: manifestPath,
            exists: fs.existsSync(manifestPath),
            content: manifestYamlContent(fullProject),
          };
        }),
      ];

  if (!fs.existsSync(legacyRegistryPath)) {
    warnings.push(`Legacy registry remains absent at ${relativeDisplayPath(legacyRegistryPath)}.`);
  } else {
    warnings.push(`Legacy registry remains in place: ${relativeDisplayPath(legacyRegistryPath)}.`);
  }

  return {
    legacyRegistryPath,
    targetRegistryPath: REGISTRY_PATH,
    migratedProjects,
    skippedProjects,
    warnings,
    conflicts,
    writes,
  };
}

function legacyMigrationPlan({ legacyRegistryPath, targetRegistryPath, migratedProjects, skippedProjects, warnings, conflicts, writes, ready }) {
  const plan = createOperationPlan('migrate-legacy', {
    writes,
    warnings,
    risk: writes.length > 0 ? 'low' : 'none',
  });
  return {
    ...plan,
    ready,
    legacySource: relativeDisplayPath(legacyRegistryPath),
    targetRegistry: targetRegistryPath,
    migratedProjects,
    skippedProjects,
    conflicts,
  };
}

function resolveLegacyRegistryPath(inputPath) {
  const resolved = path.isAbsolute(inputPath)
    ? path.resolve(inputPath)
    : path.resolve(ROOT_DIR, inputPath);
  assertPathInsideBase(resolved, ROOT_DIR, `Legacy registry must stay inside ${ROOT_DIR}: ${inputPath}`);
  assertRealPathInsideBase(resolved, ROOT_DIR, `Legacy registry resolves outside ${ROOT_DIR}: ${inputPath}`);
  return resolved;
}

function readLegacyRegistry(legacyRegistryPath) {
  if (!fs.existsSync(legacyRegistryPath)) {
    throw new Error(`Legacy registry was not found: ${legacyRegistryPath}`);
  }
  const registry = readYamlFile(legacyRegistryPath, null);
  if (!registry || typeof registry !== 'object' || Array.isArray(registry)) {
    throw new Error(`Legacy registry must be a YAML or JSON object: ${legacyRegistryPath}`);
  }
  if (registry.schemaVersion !== undefined) {
    validateSchemaVersion(registry.schemaVersion, 'Legacy registry');
  }
  if (!Array.isArray(registry.projects)) {
    throw new Error(`Legacy registry projects must be an array: ${legacyRegistryPath}`);
  }
  validateRegistryProjects(registry.projects);
  return registry;
}

function legacyProjectMatchesFilter(project, filter) {
  if (project.id === filter || project.name === filter) {
    return true;
  }
  if (!project.path) {
    return false;
  }
  const projectPath = path.resolve(ROOT_DIR, project.path);
  const filterPath = path.isAbsolute(filter) ? path.resolve(filter) : path.resolve(ROOT_DIR, filter);
  return projectPath === filterPath || path.relative(ROOT_DIR, projectPath) === filter;
}

function conflictingModeAlias(project) {
  for (const [mode, config] of Object.entries(project.modes ?? {})) {
    if (config?.compose && config?.composeFile && config.compose !== config.composeFile) {
      return { mode, compose: config.compose, composeFile: config.composeFile };
    }
  }
  return null;
}

function normalizeMigratedProject(project) {
  const normalized = normalizeProject({
    ...project,
    schemaVersion: project.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    modeStrategy: project.modeStrategy ?? 'legacy-override',
  });

  return {
    ...normalized,
    modes: normalizeModesForWrite(normalized.modes ?? {}),
  };
}

function validateMigratedProjectReferences(project) {
  baseComposePath(project);
  for (const [mode, config] of Object.entries(project.modes ?? {})) {
    const configured = config.composeFile ?? config.compose;
    if (configured) {
      resolveProjectFile(project, configured, `modes.${mode}.composeFile`);
    }
    if (config.envTemplate) {
      resolveProjectFile(project, config.envTemplate, `modes.${mode}.envTemplate`);
    }
  }
}

function projectMigrationSummary(project) {
  return {
    id: project.id,
    name: project.name,
    path: project.path,
    activeMode: project.activeMode,
    modeStrategy: project.modeStrategy,
  };
}

export function listRecipes() {
  return RECIPE_DEFINITIONS.map((recipe) => ({ ...recipe }));
}

export function doctorWorkspace(options = {}) {
  const checks = [];
  const hostProbes = shouldRunHostProbes(options);
  const hostToolProbes = shouldRunHostToolProbes(options);
  const packageJson = readPackageJson(REPO_DIR);
  const add = (id, ok, message, details = {}, severity = 'error', hint = null) => {
    checks.push({
      id,
      ok: Boolean(ok),
      severity,
      message,
      details,
      hint,
    });
  };

  const nodeVersionOk = compareSemver(process.versions.node, MINIMUM_NODE_VERSION) >= 0;
  add('node-version', nodeVersionOk, nodeVersionOk
    ? `Node.js ${process.versions.node} satisfies >=${MINIMUM_NODE_VERSION}`
    : `Node.js ${process.versions.node} is below >=${MINIMUM_NODE_VERSION}`, {
    current: process.versions.node,
    minimum: MINIMUM_NODE_VERSION,
  }, 'error', `Install Node.js >=${MINIMUM_NODE_VERSION}.`);

  add('package-json', Boolean(packageJson), packageJson
    ? 'Root package.json is readable'
    : 'Root package.json is missing or invalid', {
    path: path.join(REPO_DIR, 'package.json'),
  }, 'error', 'Run doctor from a complete StackDesk checkout.');

  const packageManager = packageJson?.packageManager ?? null;
  const packageManagerSpec = parsePackageManagerSpec(packageManager);
  const packageManagerOk = packageManagerSpec.name === 'pnpm' && Boolean(packageManagerSpec.version);
  add('package-manager', packageManagerOk, packageManagerOk
    ? `Package manager is pinned: ${packageManager}`
    : 'Package manager is not pinned to pnpm', {
    packageManager,
    expected: 'pnpm@<version>',
  }, 'error', 'Keep package.json packageManager pinned to pnpm so installs are reproducible.');

  add('lockfile', fs.existsSync(path.join(REPO_DIR, 'pnpm-lock.yaml')), 'pnpm lockfile is present', {
    path: path.join(REPO_DIR, 'pnpm-lock.yaml'),
  }, 'error', 'Restore pnpm-lock.yaml before installing dependencies.');

  const dependencyCheck = checkRuntimeDependencies(packageJson);
  add('runtime-dependencies', dependencyCheck.ok, dependencyCheck.ok
    ? 'Runtime dependencies are installed'
    : 'Runtime dependencies are missing', dependencyCheck, 'error', 'Run pnpm install --frozen-lockfile from the StackDesk repository.');

  add('workspace-root', fs.existsSync(ROOT_DIR) && fs.statSync(ROOT_DIR).isDirectory(), `Workspace root: ${ROOT_DIR}`, {
    root: ROOT_DIR,
  });

  try {
    ensureStatePathsSafe();
    add('state-paths', true, 'State paths stay inside the workspace root', {
      stateDir: STATE_DIR,
      registryPath: REGISTRY_PATH,
    });
  } catch (error) {
    add('state-paths', false, error.message, {
      stateDir: STATE_DIR,
      registryPath: REGISTRY_PATH,
    });
  }

  let registry = null;
  if (!dependencyCheck.ok) {
    add('registry', false, 'Registry check skipped because runtime dependencies are missing', {
      registryPath: REGISTRY_PATH,
    }, 'warning', 'Run pnpm install --frozen-lockfile, then rerun ./devctl doctor.');
  } else {
    try {
      registry = readRegistry();
      add('registry', true, fs.existsSync(REGISTRY_PATH) ? 'Registry is readable' : 'Registry is not initialized yet', {
        registryPath: REGISTRY_PATH,
        projectCount: registry.projects.length,
      }, fs.existsSync(REGISTRY_PATH) ? 'error' : 'warning', fs.existsSync(REGISTRY_PATH) ? null : 'Run ./devctl init to create the local workspace registry.');
    } catch (error) {
      add('registry', false, error.message, { registryPath: REGISTRY_PATH });
    }
  }

  if (hostToolProbes) {
    addCommandCheck(checks, 'corepack', 'Corepack is available', 'corepack', ['--version'], 'Install Node.js with Corepack enabled, then run corepack enable.', 'warning');
    const pnpmVersion = checkPnpmVersion(packageManager);
    add('pnpm-version', pnpmVersion.ok, pnpmVersion.ok
      ? `pnpm ${pnpmVersion.actual} matches packageManager`
      : 'pnpm is missing or does not match packageManager', pnpmVersion, 'warning', packageManagerSpec.version
        ? `Run corepack prepare pnpm@${packageManagerSpec.version} --activate.`
        : 'Install pnpm through Corepack.');
    addCommandCheck(checks, 'make', 'make is available', 'make', ['--version'], 'Install make, or run the equivalent Docker Compose commands manually.', 'warning');
  } else {
    add('host-tool-probes', true, 'Host tool command probes skipped for portal diagnostics', {
      skipped: ['corepack', 'pnpm', 'make'],
      source: options.source ?? null,
    }, 'warning');
  }
  addCommandCheck(checks, 'docker-cli', 'Docker CLI is available', 'docker', ['--version'], 'Install Docker Desktop or Docker Engine and make sure docker is on PATH.');
  addCommandCheck(checks, 'docker-compose', 'Docker Compose plugin is available', 'docker', ['compose', 'version'], 'Install a Docker version with the compose plugin.');
  addCommandCheck(checks, 'docker-daemon', 'Docker daemon is responding', 'docker', ['info', '--format', '{{json .ServerVersion}}'], 'Open Docker Desktop or start the Docker daemon.');
  if (dependencyCheck.ok) {
    const composeReset = checkDockerComposeResetSupport();
    add('docker-compose-reset', composeReset.ok, composeReset.ok ? 'Docker Compose supports merge reset tags' : 'Docker Compose merge reset support failed', {
      command: composeReset.command,
      output: composeReset.output,
      error: composeReset.error,
    }, 'error', 'Upgrade Docker Compose or Docker Desktop until ./devctl doctor passes this check.');
  } else {
    add('docker-compose-reset', false, 'Docker Compose merge reset check skipped because runtime dependencies are missing', {
      command: 'docker compose -f compose.yaml -f compose.reset.yaml config',
      missing: dependencyCheck.missing,
    }, 'warning', 'Run pnpm install --frozen-lockfile, then rerun ./devctl doctor.');
  }
  addCommandCheck(checks, 'curl', 'curl is available', 'curl', ['--version'], 'Install curl or make sure it is on PATH.');

  const dockerContext = dockerContextStatus();
  add('docker-context', dockerContext.ok, dockerContext.ok ? 'Docker context is readable' : 'Docker context could not be inspected', dockerContext, 'warning', 'Run docker context ls and make sure the active Docker context is valid.');
  const dockerSocket = dockerSocketStatus(dockerContext.host);
  add('docker-socket', dockerSocket.ok, dockerSocket.message, dockerSocket, 'warning', 'The containerized portal bind-mounts /var/run/docker.sock. Make that socket available, or adapt dev-portal/compose.yaml for your Docker host.');

  add('traefik-compose', fs.existsSync(TRAEFIK_COMPOSE_FILE), `Traefik compose file: ${TRAEFIK_COMPOSE_FILE}`, {
    composeFile: TRAEFIK_COMPOSE_FILE,
  });
  add('portal-compose', fs.existsSync(DEV_PORTAL_COMPOSE_FILE), `Portal compose file: ${DEV_PORTAL_COMPOSE_FILE}`, {
    composeFile: DEV_PORTAL_COMPOSE_FILE,
  });
  addCommandCheck(checks, 'traefik-compose-config', 'Traefik compose config is valid', 'docker', ['compose', '-f', TRAEFIK_COMPOSE_FILE, 'config', '--quiet'], 'Fix _infra/traefik/compose.yaml or run pnpm run compose:check.');
  addCommandCheck(checks, 'portal-compose-config', 'Portal compose config is valid', 'docker', ['compose', '-f', DEV_PORTAL_COMPOSE_FILE, 'config', '--quiet'], 'Fix dev-portal/compose.yaml or run pnpm run compose:check.');

  if (hostProbes) {
    const traefikPort = checkHostPort(80);
    add('host-port-80', traefikPort.ok, hostPortMessage('Host port 80', traefikPort), traefikPort, 'warning', hostPortHint(traefikPort, 'Traefik .test URLs'));
    const portalPort = checkHostPort(DEV_PORTAL_PORT);
    add(`host-port-${DEV_PORTAL_PORT}`, portalPort.ok, hostPortMessage(`Host port ${DEV_PORTAL_PORT}`, portalPort), portalPort, 'warning', hostPortHint(portalPort, DEV_PORTAL_FALLBACK_URL));

    const stackdeskDns = checkDnsName('stackdesk.test');
    add('dns-stackdesk-test', stackdeskDns.ok, stackdeskDns.ok ? 'stackdesk.test resolves' : 'stackdesk.test does not resolve yet', stackdeskDns, 'warning', 'Add local DNS/hosts support for .test names, or use http://127.0.0.1:7777.');
    const traefikDns = checkDnsName('traefik.test');
    add('dns-traefik-test', traefikDns.ok, traefikDns.ok ? 'traefik.test resolves' : 'traefik.test does not resolve yet', traefikDns, 'warning', 'Add local DNS/hosts support for .test names before relying on Traefik dashboard URLs.');
  }

  const network = runRawCommand('docker', ['network', 'inspect', 'web'], REPO_DIR);
  add('docker-network-web', network.status === 0, network.status === 0
    ? 'Docker network web exists'
    : 'Docker network web is missing or Docker is unavailable', {
    network: 'web',
    error: network.status === 0 ? null : compactText(network.stderr || network.error?.message, MAX_OUTPUT_LENGTH),
  }, 'warning', 'Run ./devctl infra-up or docker network create web.');

  if (registry) {
    for (const projectEntry of registry.projects) {
      try {
        const project = normalizeProject(projectEntry);
        add(`project:${project.id}:path`, fs.existsSync(project.path), `Project path exists: ${project.id}`, {
          path: project.path,
        }, 'error', `Move the project back under ${ROOT_DIR}, or remove/re-add it with ./devctl add <path>.`);
        const expectedModeFile = modeComposePath(project, project.activeMode ?? 'traefik');
        add(`project:${project.id}:mode`, fs.existsSync(expectedModeFile), `Active mode file exists: ${project.id}`, {
          mode: project.activeMode,
          modeFile: expectedModeFile,
        }, 'warning', `Run ./devctl prepare ${project.id} to generate missing mode files.`);
        const modeStatus = detectModeStatus(project);
        add(`project:${project.id}:mode-status`, modeStatus.matches, `Mode status: ${project.id}`, modeStatus, 'warning', `Run ./devctl switch ${project.id} --mode ${project.activeMode ?? 'traefik'} to apply the recorded mode.`);
        const hostPortExposure = runtimeHostPortExposure(project);
        add(`project:${project.id}:traefik-host-ports`, hostPortExposure.ok !== false, hostPortExposureMessage(project, hostPortExposure), hostPortExposure, 'warning', hostPortExposure.ok === false
          ? `Inspect ${project.id} Compose overrides or run ./devctl switch ${project.id} --mode traefik after reviewing the plan.`
          : null);
      } catch (error) {
        add(`project:${projectEntry.id ?? 'unknown'}`, false, error.message, { project: projectEntry });
      }
    }
  }

  const failedErrors = checks.filter((check) => !check.ok && check.severity === 'error').length;
  const failedWarnings = checks.filter((check) => !check.ok && check.severity === 'warning').length;
  return {
    ok: failedErrors === 0,
    summary: {
      total: checks.length,
      failedErrors,
      failedWarnings,
    },
    environment: {
      repoDir: REPO_DIR,
      workspaceRoot: ROOT_DIR,
      stateDir: STATE_DIR,
      registryPath: REGISTRY_PATH,
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.versions.node,
      packageManager,
      diagnostics: {
        hostProbes,
        hostToolProbes,
      },
      traefik: {
        project: TRAEFIK_PROJECT,
        composeFile: TRAEFIK_COMPOSE_FILE,
        dashboardUrl: TRAEFIK_DASHBOARD_URL,
      },
      portal: {
        port: DEV_PORTAL_PORT,
        composeFile: DEV_PORTAL_COMPOSE_FILE,
        traefikUrl: DEV_PORTAL_TRAEFIK_URL,
        fallbackUrl: DEV_PORTAL_FALLBACK_URL,
      },
    },
    nextActions: doctorNextActions(checks),
    checks,
  };
}

export function scanProject(inputPath) {
  const projectPath = resolveProjectPath(inputPath);
  const detectedName = path.basename(projectPath) === 'app' ? path.basename(path.dirname(projectPath)) : path.basename(projectPath);
  const detectedId = inferProjectId(detectedName);
  const files = new Set(fs.readdirSync(projectPath));
  const composeFile = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml']
    .find((file) => files.has(file));
  const env = readDotEnv(projectPath);
  const hasSail = fs.existsSync(path.join(projectPath, 'vendor', 'bin', 'sail'));
  const packageJson = readPackageJson(projectPath);
  const hasVite = Boolean(packageJson && detectVitePackage(packageJson));
  const hasNodeApi = Boolean(packageJson && detectNodeApiPackage(packageJson));
  const hasEnv = files.has('.env');
  const hasEnvExample = files.has('.env.example');
  const hasTraefikOverride = fs.existsSync(path.join(projectPath, 'docker-compose.override.yml'))
    && fs.readFileSync(path.join(projectPath, 'docker-compose.override.yml'), 'utf8').includes('traefik.');
  const composeServices = composeFile ? composeConfigServices(projectPath, composeFile) : [];
  const appService = composeServices.includes('laravel.test')
    ? 'laravel.test'
    : composeServices.find((service) => ['app', 'api', 'web', 'server', 'backend', 'php', 'nginx'].includes(service)) ?? composeServices[0] ?? null;
  const hasPythonApi = Boolean(composeFile && detectPythonApiProject({ projectPath, composeFile, appService }));
  const hasGoApi = Boolean(composeFile && detectGoApiProject({ projectPath, composeFile, appService }));
  const recipe = inferRecipe({ hasSail, hasVite, hasNodeApi, hasPythonApi, hasGoApi, composeFile });
  const detectedPorts = detectProjectPorts({
    projectPath,
    composeFile,
    appService,
    recipe,
    env,
  });
  const confidence = inferScanConfidence({
    composeFile,
    appService,
    hasEnv,
    hasSail,
    hasVite,
    hasNodeApi,
    hasPythonApi,
    hasGoApi,
  });
  const baseWarnings = [
    !composeFile ? 'No compose file found.' : null,
    !appService ? 'Could not detect an application service.' : null,
    !hasEnv ? 'No .env file found.' : null,
    hasTraefikOverride ? null : 'No Traefik override detected.',
  ].filter(Boolean);
  const baseScan = {
    path: projectPath,
    id: detectedId,
    name: titleCase(detectedName),
    type: projectTypeFromRecipe({ recipe, composeFile }),
    recipe,
    confidence,
    capabilities: scanCapabilities({ recipe, composeFile, hasEnv, appService }),
    composeFile,
    composeServices,
    appService,
    hasEnv,
    hasEnvExample,
    hasPackageJson: Boolean(packageJson),
    hasVite,
    hasNodeApi,
    hasPythonApi,
    hasGoApi,
    hasTraefikOverride,
    detectedPorts,
    needsReview: !composeFile || !appService || !hasEnv,
    reviewWarnings: baseWarnings,
  };
  const candidate = buildProjectFromScan(baseScan);
  const portCheck = projectPortCheck(candidate);

  return {
    ...baseScan,
    portConflicts: portCheck.conflicts,
    suggestedLocalhostPorts: portCheck.suggestions,
    warnings: [...new Set([...baseWarnings, ...portCheck.warnings])],
  };
}

export function addProject(inputPath, options = {}) {
  const scan = scanProject(inputPath);
  if (scan.needsReview && !options.force) {
    throw new Error(`Project needs review before adding: ${scan.warnings.join(' ')}`);
  }

  const project = buildProjectFromScan(scan, options);
  const portCheck = projectPortCheck(project);
  const warnings = [...new Set([...(scan.reviewWarnings ?? scan.warnings), ...portCheck.warnings])];

  if (isDryRun(options)) {
    return planAddProject(project, { warnings, replace: options.replace });
  }

  return withWorkspaceLock(() => {
    executePlannedWrites(planAddProjectWrites(project, { replace: options.replace }), options);
    return project;
  });
}

export function previewProjectOnboarding(inputPath, options = {}) {
  const scan = scanProject(inputPath);
  const candidateProject = buildProjectFromScan(scan, options);
  const candidatePortCheck = projectPortCheck(candidateProject);
  const existing = readRegistry().projects.find((project) => project.id === (options.id ?? scan.id) || project.path === scan.path);

  if (scan.needsReview && !options.force) {
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      dryRun: true,
      command: 'preview-onboarding',
      ready: false,
      reason: 'Project needs review before StackDesk can prepare it.',
      scan,
      warnings: [...new Set([...(scan.reviewWarnings ?? scan.warnings), ...candidatePortCheck.warnings])],
      portConflicts: candidatePortCheck.conflicts,
      suggestedLocalhostPorts: candidatePortCheck.suggestions,
      project: null,
      plans: [],
      summary: {
        writeCount: 0,
        commandCount: 0,
        risk: 'none',
        localhostPortConflicts: candidatePortCheck.conflicts.length,
        suggestedLocalhostPorts: candidatePortCheck.suggestions,
      },
    };
  }

  if (existing && !options.forceUpdate) {
    const project = normalizeProject(existing);
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      dryRun: true,
      command: 'preview-onboarding',
      ready: false,
      reason: `Project is already registered: ${project.id}`,
      scan,
      warnings: [...new Set([...(scan.reviewWarnings ?? scan.warnings), ...candidatePortCheck.warnings])],
      portConflicts: candidatePortCheck.conflicts,
      suggestedLocalhostPorts: candidatePortCheck.suggestions,
      project: projectApiDetails(project),
      plans: [],
      summary: {
        writeCount: 0,
        commandCount: 0,
        risk: 'none',
        localhostPortConflicts: candidatePortCheck.conflicts.length,
        suggestedLocalhostPorts: candidatePortCheck.suggestions,
      },
    };
  }

  const project = candidateProject;
  const portCheck = candidatePortCheck;
  const warnings = [...new Set([...(scan.reviewWarnings ?? scan.warnings), ...portCheck.warnings])];
  const addPlan = planAddProject(project, { warnings, replace: options.replace });
  const preparePlan = createOperationPlan('prepare', {
    writes: planPrepareWrites(project),
  });
  const switchPlan = planSwitchProject(project, options.mode ?? 'traefik', {
    start: options.start !== false,
    stopFirst: Boolean(options.stopFirst || options.start !== false),
    host: options.host ? normalizeDevHost(options.host) : null,
    replace: options.replace,
  });
  const plans = [addPlan, preparePlan, switchPlan];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    dryRun: true,
    command: 'preview-onboarding',
    ready: true,
    reason: null,
    scan,
    warnings: [...new Set(plans.flatMap((plan) => plan.warnings ?? []))],
    portConflicts: portCheck.conflicts,
    suggestedLocalhostPorts: portCheck.suggestions,
    project: projectApiDetails(project),
    plans,
    summary: summarizeCombinedPlansWithPorts(plans, portCheck),
  };
}

export function onboardProject(inputPath, options = {}) {
  if (isDryRun(options)) {
    return previewProjectOnboarding(inputPath, options);
  }

  const scan = scanProject(inputPath);
  if (scan.needsReview && !options.force) {
    throw new Error(`Project needs review before onboarding: ${scan.warnings.join(' ')}`);
  }

  const existing = readRegistry().projects.find((project) => project.id === (options.id ?? scan.id) || project.path === scan.path);
  if (existing && !options.forceUpdate) {
    throw new Error(`Project is already registered: ${existing.id}`);
  }

  const project = buildProjectFromScan(scan, options);
  const mode = options.mode ?? 'traefik';
  if (!['traefik', 'localhost'].includes(mode)) {
    throw new Error(`Unsupported mode: ${mode}`);
  }
  const host = options.host ? normalizeDevHost(options.host) : null;
  const switchedProject = normalizeProject({
    ...project,
    activeMode: mode,
    urls: {
      ...project.urls,
      traefik: host ? `http://${host}` : project.urls.traefik,
    },
  });

  return withWorkspaceLock(() => {
    backupProject(switchedProject, 'onboard');
    executePlannedWrites([
      ...planAddProjectWrites(project, { replace: options.replace || options.forceUpdate }),
      ...planPrepareWrites(switchedProject),
      ...planSwitchWrites(switchedProject, mode, {
        ...options,
        host,
        replace: options.replace || options.forceUpdate,
      }),
    ], options);

    if (options.start) {
      startProject(switchedProject.id);
    }

    return switchedProject;
  });
}

function summarizeCombinedPlans(plans) {
  const writeCount = plans.reduce((total, plan) => total + plan.writes.length, 0);
  const commandCount = plans.reduce((total, plan) => total + plan.commands.length, 0);
  const riskOrder = ['none', 'low', 'medium', 'high'];
  const risk = plans.reduce((highest, plan) => (
    riskOrder.indexOf(plan.risk) > riskOrder.indexOf(highest) ? plan.risk : highest
  ), 'none');

  return {
    writeCount,
    commandCount,
    risk,
    plans: plans.map((plan) => ({
      command: plan.command,
      risk: plan.risk,
      writeCount: plan.writes.length,
      commandCount: plan.commands.length,
    })),
    rollbackReady: plans.every((plan) => plan.summary?.rollbackReady),
  };
}

function summarizeCombinedPlansWithPorts(plans, portCheck) {
  return {
    ...summarizeCombinedPlans(plans),
    localhostPortConflicts: portCheck.conflicts.length,
    suggestedLocalhostPorts: portCheck.suggestions,
  };
}

function projectPortCheck(project) {
  const registry = safeReadRegistryForPortChecks();
  const conflicts = registry ? findLocalhostPortConflicts(project, registry) : [];
  const suggestions = registry ? suggestLocalhostPorts(project, registry, conflicts) : {};
  const registryWarning = registry ? [] : ['Could not check localhost port collisions because the workspace registry is not readable.'];

  return {
    conflicts,
    suggestions,
    warnings: [
      ...registryWarning,
      ...portConflictWarnings(conflicts),
    ],
  };
}

function safeReadRegistryForPortChecks() {
  try {
    return readRegistry();
  } catch {
    return null;
  }
}

function localhostPortEntries(project) {
  const ports = { ...(project.localhostPorts ?? {}) };
  const urlPort = localhostPortFromUrl(project.urls?.localhost);
  if (!ports.app && urlPort) {
    ports.app = urlPort;
  }

  return Object.entries(ports)
    .map(([role, value]) => ({
      role,
      port: Number(value),
    }))
    .filter((entry) => Number.isInteger(entry.port) && entry.port > 0 && entry.port <= 65535)
    .sort((left, right) => left.port - right.port || left.role.localeCompare(right.role));
}

function localhostPortFromUrl(url) {
  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(url);
    if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname)) {
      return null;
    }
    if (parsed.port) {
      return integerPortOrNull(parsed.port);
    }
    if (parsed.protocol === 'http:') {
      return 80;
    }
    if (parsed.protocol === 'https:') {
      return 443;
    }
    return null;
  } catch {
    return null;
  }
}

function findLocalhostPortConflicts(project, registry) {
  const candidateEntries = localhostPortEntries(project);
  if (!candidateEntries.length) {
    return [];
  }

  const conflicts = [];
  for (const entry of registry.projects ?? []) {
    let existing;
    try {
      existing = normalizeProject(entry);
    } catch {
      continue;
    }

    if (existing.path === project.path) {
      continue;
    }

    const existingEntries = localhostPortEntries(existing);
    for (const candidate of candidateEntries) {
      for (const current of existingEntries) {
        if (candidate.port !== current.port) {
          continue;
        }

        conflicts.push({
          port: candidate.port,
          role: candidate.role,
          projectId: existing.id,
          projectName: existing.name,
          projectPath: existing.path,
          conflictingRole: current.role,
          message: `localhost:${candidate.port} (${candidate.role}) is already used by ${existing.id} (${current.role}).`,
        });
      }
    }
  }

  return conflicts.sort((left, right) => (
    left.port - right.port
    || left.projectId.localeCompare(right.projectId)
    || left.role.localeCompare(right.role)
  ));
}

function suggestLocalhostPorts(project, registry, conflicts) {
  if (!conflicts.length) {
    return {};
  }

  const usedPorts = new Set();
  for (const entry of registry.projects ?? []) {
    let existing;
    try {
      existing = normalizeProject(entry);
    } catch {
      continue;
    }

    if (existing.path === project.path) {
      continue;
    }

    for (const portEntry of localhostPortEntries(existing)) {
      usedPorts.add(portEntry.port);
    }
  }

  const conflictedRoles = new Set(conflicts.map((conflict) => conflict.role));
  const candidateEntries = localhostPortEntries(project);
  for (const entry of candidateEntries) {
    if (!conflictedRoles.has(entry.role)) {
      usedPorts.add(entry.port);
    }
  }

  const suggestions = {};
  for (const entry of candidateEntries) {
    if (!conflictedRoles.has(entry.role)) {
      continue;
    }

    let suggested = entry.port;
    do {
      suggested += 1;
    } while (suggested <= 65535 && (usedPorts.has(suggested) || Object.values(suggestions).includes(suggested)));

    if (suggested <= 65535) {
      suggestions[entry.role] = suggested;
      usedPorts.add(suggested);
    }
  }

  return suggestions;
}

function portConflictWarnings(conflicts) {
  if (!conflicts.length) {
    return [];
  }

  return conflicts.map((conflict) => (
    `Localhost port ${conflict.port} (${conflict.role}) conflicts with ${conflict.projectId} (${conflict.conflictingRole}).`
  ));
}

function buildProjectFromScan(scan, options = {}) {
  const recipe = scan.recipe;
  const webPort = Number(options.webPort ?? scan.detectedPorts?.app?.container ?? defaultWebPortForRecipe(recipe));
  const appPort = Number(options.appPort ?? scan.detectedPorts?.app?.host ?? defaultLocalhostPortForRecipe(recipe));
  const vitePort = Number(options.vitePort ?? scan.detectedPorts?.vite?.container ?? 5173);
  const viteHostPort = Number(options.viteHostPort ?? scan.detectedPorts?.vite?.host ?? vitePort);
  const mailpit = scan.detectedPorts?.mailpit ?? {};
  const localhostPorts = compactObject({
    app: appPort,
    ...(recipe === 'laravel-sail' ? { vite: viteHostPort } : {}),
    ...(recipe === 'laravel-sail' && mailpit.smtp ? { mailSmtp: mailpit.smtp } : {}),
    ...(recipe === 'laravel-sail' && mailpit.dashboard ? { mailDashboard: mailpit.dashboard } : {}),
  });

  return normalizeProject({
    id: options.id ?? scan.id,
    name: options.name ?? scan.name,
    type: scan.type,
    recipe,
    path: scan.path,
    composeFile: scan.composeFile ?? 'compose.yaml',
    composeProject: options.composeProject ?? scan.id,
    appService: scan.appService ?? defaultAppServiceForRecipe(recipe),
    activeMode: options.mode ?? 'traefik',
    modeStrategy: options.modeStrategy ?? (recipe === 'laravel-sail' ? 'legacy-override' : 'compose-file-chain'),
    webPort,
    vitePort,
    urls: {
      traefik: `http://${scan.id}.test`,
      localhost: `http://localhost:${appPort}`,
      ...(recipe === 'laravel-sail' ? { mailpit: `http://${scan.id}-mail.test` } : {}),
    },
    localhostPorts,
  });
}

function defaultAppServiceForRecipe(recipe) {
  if (recipe === 'laravel-sail') {
    return 'laravel.test';
  }
  if (isHttpApiRecipe(recipe)) {
    return 'api';
  }
  return 'app';
}

function defaultWebPortForRecipe(recipe) {
  if (recipe === 'node-vite') {
    return 5173;
  }
  if (recipe === 'node-api') {
    return 3000;
  }
  if (recipe === 'python-api') {
    return 8000;
  }
  if (recipe === 'go-api') {
    return 8080;
  }
  return 80;
}

function defaultLocalhostPortForRecipe(recipe) {
  if (recipe === 'node-vite') {
    return 5173;
  }
  if (recipe === 'node-api') {
    return 3000;
  }
  if (recipe === 'python-api') {
    return 8000;
  }
  if (recipe === 'go-api') {
    return 8080;
  }
  return 8080;
}

function registryWithProject(project, options = {}) {
  const registry = readRegistry();
  const existing = registry.projects.findIndex((item) => item.id === project.id);
  if (existing >= 0 && !options.replace) {
    const existingProject = normalizeProject(registry.projects[existing]);
    if (existingProject.path !== project.path) {
      throw new Error(`Project id already exists for another path: ${project.id}. Use --replace to overwrite intentionally.`);
    }
  }

  if (existing >= 0) {
    registry.projects[existing] = project;
  } else {
    registry.projects.push(project);
  }

  return registry;
}

function registryWithUpdatedProject(project) {
  const registry = readRegistry();
  updateRegistryProjectInMemory(registry, project);
  return registry;
}

function updateRegistryProjectInMemory(registry, project) {
  const index = registry.projects.findIndex((item) => item.id === project.id);
  if (index >= 0) {
    registry.projects[index] = project;
  } else {
    registry.projects.push(project);
  }
  return registry;
}

function planAddProject(project, options = {}) {
  return createOperationPlan('add', {
    writes: planAddProjectWrites(project, { replace: options.replace }),
    warnings: options.warnings ?? [],
  });
}

function planAddProjectWrites(project, options = {}) {
  return [
    {
      action: 'upsert',
      path: REGISTRY_PATH,
      exists: fs.existsSync(REGISTRY_PATH),
      content: registryYamlContent(registryWithProject(project, { replace: options.replace })),
    },
    {
      action: 'write',
      path: path.join(project.path, 'dev.project.yaml'),
      exists: fs.existsSync(path.join(project.path, 'dev.project.yaml')),
      content: manifestYamlContent(project),
    },
  ];
}

export function backupProject(project, label = 'backup') {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const safeLabel = normalizeBackupLabel(label);
  const backupPath = uniqueBackupPath(project.id, safeLabel, stamp);
  fs.mkdirSync(backupPath, { recursive: true });
  const copiedFiles = [];

  const candidates = [
    '.env',
    '.env.example',
    'compose.yaml',
    'compose.yml',
    'docker-compose.yml',
    'docker-compose.override.yml',
    'vite.config.js',
    'vite.config.ts',
    'dev.project.yaml',
  ];

  for (const file of candidates) {
    const source = path.join(project.path, file);
    if (fs.existsSync(source) && fs.statSync(source).isFile()) {
      const backupName = file.replaceAll('/', '__');
      const destination = path.join(backupPath, backupName);
      fs.copyFileSync(source, destination);
      copiedFiles.push({
        source: file,
        name: backupName,
        bytes: fs.statSync(destination).size,
      });
    }
  }

  fs.writeFileSync(path.join(backupPath, BACKUP_METADATA_FILE), `${JSON.stringify({
    version: 1,
    projectId: project.id,
    projectName: project.name,
    label: safeLabel,
    createdAt: backupStampToIso(stamp),
    files: copiedFiles,
  }, null, 2)}\n`);

  return backupPath;
}

function normalizeBackupLabel(label) {
  return String(label || 'backup')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    || 'backup';
}

function uniqueBackupPath(projectId, label, stamp) {
  let suffix = '';
  let attempt = 1;
  while (true) {
    const backupPath = path.join(BACKUP_DIR, `${projectId}-${label}${suffix}-${stamp}`);
    if (!fs.existsSync(backupPath)) {
      return backupPath;
    }
    attempt += 1;
    suffix = `-${attempt}`;
  }
}

export function listProjectBackups(projectId, options = {}) {
  const { registry, project } = loadProject(projectId);
  const limit = options.limit === undefined ? 20 : clampInteger(options.limit, 1, 100, 20);
  const backups = listBackupEntriesForProject(project.id, knownProjectIds(registry, project.id))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  return {
    projectId: project.id,
    backupDir: relativeDisplayPath(BACKUP_DIR),
    summary: summarizeBackups(backups),
    backups: backups.slice(0, limit),
    truncated: Math.max(0, backups.length - limit),
  };
}

function backupSummaryForProject(project) {
  return summarizeBackups(listBackupEntriesForProject(project.id, knownProjectIds(null, project.id)));
}

function listBackupEntriesForProject(projectId, projectIds = new Set([projectId])) {
  if (!fs.existsSync(BACKUP_DIR) || !fs.lstatSync(BACKUP_DIR).isDirectory()) {
    return [];
  }

  return fs.readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => backupEntryFromDirectory(projectId, entry.name, projectIds))
    .filter(Boolean);
}

function backupEntryFromDirectory(projectId, directoryName, projectIds = new Set([projectId])) {
  const prefix = `${projectId}-`;
  if (!directoryName.startsWith(prefix) || /[/\\\0]/u.test(directoryName)) {
    return null;
  }
  if (matchesLongerProjectPrefix(projectId, directoryName, projectIds)) {
    return null;
  }

  const stamp = directoryName.slice(-14);
  const separator = directoryName.at(-15);
  const label = directoryName.slice(prefix.length, -15);
  if (!/^\d{14}$/u.test(stamp) || separator !== '-' || !label) {
    return null;
  }

  const backupPath = path.resolve(BACKUP_DIR, directoryName);
  const relativeToBackupDir = path.relative(BACKUP_DIR, backupPath);
  if (relativeToBackupDir.startsWith('..') || path.isAbsolute(relativeToBackupDir)) {
    return null;
  }

  const metadata = readBackupMetadata(backupPath);
  if (metadata?.projectId && metadata.projectId !== projectId) {
    return null;
  }
  const createdAt = validIsoDate(metadata?.createdAt) ? metadata.createdAt : backupStampToIso(stamp);
  const files = backupFiles(backupPath, metadata);

  return {
    id: directoryName,
    projectId,
    label: compactText(normalizeBackupLabel(metadata?.label ?? label), 120),
    createdAt,
    relativePath: relativeDisplayPath(backupPath),
    fileCount: files.length,
    totalBytes: files.reduce((total, file) => total + (file.bytes ?? 0), 0),
    files,
  };
}

function readBackupMetadata(backupPath) {
  const metadataPath = path.join(backupPath, BACKUP_METADATA_FILE);
  if (!fs.existsSync(metadataPath) || !fs.lstatSync(metadataPath).isFile()) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  } catch {
    return null;
  }
}

function knownProjectIds(registry = null, projectId = null) {
  const ids = new Set(projectId ? [projectId] : []);
  const source = registry ?? readRegistry();
  for (const project of source.projects ?? []) {
    if (project?.id) {
      ids.add(project.id);
    }
  }
  return ids;
}

function matchesLongerProjectPrefix(projectId, directoryName, projectIds) {
  for (const id of projectIds) {
    if (id !== projectId && id.length > projectId.length && id.startsWith(`${projectId}-`) && directoryName.startsWith(`${id}-`)) {
      return true;
    }
  }
  return false;
}

function backupFiles(backupPath, metadata = null) {
  if (Array.isArray(metadata?.files)) {
    return metadata.files
      .filter((file) => file && typeof file === 'object')
      .map((file) => ({
        name: safeBackupMetadataPath(file.name ?? file.source),
        source: safeBackupMetadataPath(file.source ?? file.name),
        bytes: safeByteCount(file.bytes),
      }));
  }

  return fs.readdirSync(backupPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== BACKUP_METADATA_FILE)
    .map((entry) => {
      const filePath = path.join(backupPath, entry.name);
      const source = safeBackupMetadataPath(entry.name.replaceAll('__', '/'));
      return {
        name: source,
        source,
        bytes: fs.statSync(filePath).size,
      };
    });
}

function safeBackupMetadataPath(value) {
  const raw = compactText(value, 160);
  if (!raw) {
    return 'unknown';
  }

  const text = String(raw).replaceAll('\\', '/');
  if (text.includes('\0') || path.posix.isAbsolute(text) || path.win32.isAbsolute(raw) || text.split('/').includes('..') || isSensitiveKey(text)) {
    return 'unknown';
  }
  return text;
}

function summarizeBackups(backups) {
  const sorted = [...backups].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return {
    count: backups.length,
    latestAt: sorted[0]?.createdAt ?? null,
    latestLabel: sorted[0]?.label ?? null,
  };
}

function validIsoDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function safeByteCount(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 0;
  }
  return Math.round(bytes);
}

function backupStampToIso(stamp) {
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}.000Z`;
}

function planPrepareWrites(project) {
  const traefikPath = path.join(project.path, 'compose.modes', 'compose.traefik.yaml');
  const localhostPath = path.join(project.path, 'compose.modes', 'compose.localhost.yaml');
  const manifestPath = path.join(project.path, 'dev.project.yaml');

  return [
    {
      action: 'create-if-missing',
      path: traefikPath,
      exists: fs.existsSync(traefikPath),
      content: fs.existsSync(traefikPath) ? fs.readFileSync(traefikPath, 'utf8') : generateTraefikCompose(project),
    },
    {
      action: 'create-if-missing',
      path: localhostPath,
      exists: fs.existsSync(localhostPath),
      content: fs.existsSync(localhostPath) ? fs.readFileSync(localhostPath, 'utf8') : generateLocalhostCompose(project),
    },
    {
      action: 'write',
      path: manifestPath,
      exists: fs.existsSync(manifestPath),
      content: manifestYamlContent(project),
    },
  ];
}

export function prepareProject(projectId, options = {}) {
  if (isDryRun(options)) {
    const { project } = loadProject(projectId);
    return createOperationPlan('prepare', {
      writes: planPrepareWrites(project),
    });
  }

  return withWorkspaceLock(() => {
    const { project } = loadProject(projectId);
    backupProject(project, 'prepare');
    executePlannedWrites(planPrepareWrites(project), options);
    return project;
  });
}

export function switchProject(projectId, mode, options = {}) {
  if (!['traefik', 'localhost'].includes(mode)) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const host = options.host ? normalizeDevHost(options.host) : null;
  if (isDryRun(options)) {
    const { project } = loadProject(projectId);
    return planSwitchProject(project, mode, { ...options, host });
  }

  return withWorkspaceLock(() => {
    const { project } = loadProject(projectId);
    const nextProject = normalizeProject({
      ...project,
      activeMode: mode,
      urls: {
        ...project.urls,
        traefik: host ? `http://${host}` : project.urls.traefik,
      },
    });
    const modeInputs = validateModeInputs(nextProject, mode);

    if (options.stopFirst) {
      stopProject(project.id);
    }

    backupProject(nextProject, `switch-${mode}`);
    executePlannedWrites(planSwitchWrites(nextProject, mode, { ...options, host, modeInputs }), options);

    if (options.start) {
      startProject(nextProject.id);
    }

    return nextProject;
  });
}

function planSwitchProject(project, mode, options = {}) {
  const nextProject = normalizeProject({
    ...project,
    activeMode: mode,
    urls: {
      ...project.urls,
      traefik: options.host ? `http://${options.host}` : project.urls.traefik,
    },
  });
  const portCheck = mode === 'localhost'
    ? projectPortCheck(nextProject)
    : { conflicts: [], suggestions: {}, warnings: [] };
  const plan = createOperationPlan('switch', {
    writes: planSwitchWrites(nextProject, mode, options),
    commands: [
      ...(options.stopFirst ? [composeCommandDisplay(nextProject, ['stop'])] : []),
      ...(options.start ? [composeCommandDisplay(nextProject, ['up', '-d'])] : []),
    ],
    warnings: portCheck.warnings,
  });

  return {
    ...plan,
    portConflicts: portCheck.conflicts,
    suggestedLocalhostPorts: portCheck.suggestions,
    summary: {
      ...plan.summary,
      localhostPortConflicts: portCheck.conflicts.length,
      suggestedLocalhostPorts: portCheck.suggestions,
    },
  };
}

function planSwitchWrites(project, mode, options = {}) {
  const modeInputs = options.modeInputs ?? validateModeInputs(project, mode);
  const envPlan = buildEnvForMode(project, mode, modeInputs.modeConfig.envTemplate, { host: options.host });

  return [
    ...planPrepareWrites(project),
    ...planModeApplyWrites(project, mode, modeInputs),
    {
      action: 'update',
      path: envPlan.path,
      exists: fs.existsSync(envPlan.path),
      content: envPlan.content,
    },
    {
      action: 'upsert',
      path: REGISTRY_PATH,
      exists: fs.existsSync(REGISTRY_PATH),
      content: registryYamlContent(registryWithProject(project, { replace: options.replace })),
    },
  ];
}

export function startProject(projectId) {
  const { project } = loadProject(projectId);
  return runCompose(project, ['up', '-d']);
}

export function stopProject(projectId) {
  const { project } = loadProject(projectId);
  return runCompose(project, ['stop']);
}

export function restartProject(projectId) {
  const { project } = loadProject(projectId);
  return runCompose(project, ['restart']);
}

export function logsProject(projectId, service = null, tail = 200) {
  const { project } = loadProject(projectId);
  const args = ['logs', '--tail', String(clampInteger(tail, 1, MAX_LOG_TAIL, 200))];
  if (service) {
    args.push(normalizeComposeServiceName(service));
  }
  return runCompose(project, args);
}

export function statusProject(projectId) {
  const { project } = loadProject(projectId);
  const result = runCompose(project, ['ps', '--format', 'json'], { allowFailure: true });
  const services = parseComposeJsonLines(result.stdout);
  const serviceSummary = summarizeServices(services);
  const modeStatus = detectModeStatus(project);
  const hostPortExposure = detectHostPortExposure(project, services);
  const serviceState = deriveServiceState(result.status, serviceSummary);
  const state = !modeStatus.matches && serviceState === 'running' ? 'partial' : serviceState;

  return {
    ...projectApiDetails(project),
    state,
    modeStatus,
    hostPortExposure,
    backupSummary: backupSummaryForProject(project),
    serviceSummary,
    services,
    commandStatus: result.status,
    stderr: compactText(result.stderr, MAX_OUTPUT_LENGTH),
    updatedAt: new Date().toISOString(),
  };
}

export function listProjectsWithStatus() {
  return readRegistry().projects.map((project) => statusProject(project.id));
}

export function listCompactProjectStatuses() {
  return listProjectsWithStatus().map(compactProjectStatus);
}

export function compactProjectStatus(project) {
  const services = Array.isArray(project.services) ? project.services : [];
  const serviceSummary = project.serviceSummary ?? summarizeServices(services);
  const state = project.state ?? deriveServiceState(project.commandStatus ?? 0, serviceSummary);

  return {
    id: compactText(project.id, 80),
    name: compactText(project.name, 120),
    type: compactText(project.type, 80),
    recipe: compactText(project.recipe, 80),
    path: compactText(project.path, 500),
    activeMode: compactText(project.activeMode, 40),
    modeStrategy: compactText(project.modeStrategy, 80),
    composeFile: compactText(project.composeFile, 160),
    composeProject: compactText(project.composeProject, 120),
    appService: compactText(project.appService, 120),
    state,
    primaryUrl: selectPrimaryUrl(project),
    urls: compactUrlMap(project.urls),
    modeStatus: project.modeStatus ?? detectModeStatus(project),
    hostPortExposure: project.hostPortExposure ?? detectHostPortExposure(project, services),
    backupSummary: project.backupSummary ?? backupSummaryForProject(project),
    serviceSummary,
    services: services.slice(0, MAX_COMPACT_SERVICES).map(compactServiceStatus),
    truncatedServices: Math.max(0, services.length - MAX_COMPACT_SERVICES),
    commandStatus: project.commandStatus ?? null,
    error: project.stderr ? compactText(project.stderr, MAX_OUTPUT_LENGTH) : null,
    updatedAt: project.updatedAt ?? new Date().toISOString(),
  };
}

export function getGlobalSummary(options = {}) {
  const statuses = options.projects ?? listProjectsWithStatus();
  const projects = statuses.map(compactProjectStatus);
  const projectsByState = countBy(projects, (project) => project.state);
  const projectsByMode = countBy(projects, (project) => project.activeMode ?? 'unknown');
  const services = projects.reduce((summary, project) => {
    summary.total += project.serviceSummary.total;
    summary.running += project.serviceSummary.running;
    summary.stopped += project.serviceSummary.stopped;
    summary.unhealthy += project.serviceSummary.unhealthy;
    return summary;
  }, { total: 0, running: 0, stopped: 0, unhealthy: 0 });

  return {
    generatedAt: new Date().toISOString(),
    root: ROOT_DIR,
    state: summarizeGlobalState(projectsByState, projects.length),
    totalProjects: projects.length,
    projectsByState,
    projectsByMode,
    services,
    projects,
  };
}

export function getTraefikStatus(options = {}) {
  const network = runRawCommand('docker', ['network', 'inspect', 'web'], REPO_DIR);
  const composeExists = fs.existsSync(TRAEFIK_COMPOSE_FILE);
  const result = composeExists
    ? runCommand('docker', [
        'compose',
        '-p',
        TRAEFIK_PROJECT,
        '-f',
        TRAEFIK_COMPOSE_FILE,
        'ps',
        '--format',
        'json',
      ], REPO_DIR, { allowFailure: true })
    : {
        status: 1,
        stdout: '',
        stderr: `Traefik compose file does not exist: ${TRAEFIK_COMPOSE_FILE}`,
      };
  const services = parseComposeJsonLines(result.stdout);
  const serviceSummary = summarizeServices(services);
  const checks = options.checkUrls === false
    ? []
    : verifyUrls([{ label: 'dashboard', url: TRAEFIK_DASHBOARD_URL }], { cwd: REPO_DIR });

  return {
    id: 'traefik',
    name: 'Traefik',
    state: deriveServiceState(result.status, serviceSummary),
    composeProject: TRAEFIK_PROJECT,
    composeFile: TRAEFIK_COMPOSE_FILE,
    network: {
      name: 'web',
      exists: network.status === 0,
      error: network.status === 0 ? null : compactText(network.stderr || network.error?.message, MAX_OUTPUT_LENGTH),
    },
    urls: {
      dashboard: TRAEFIK_DASHBOARD_URL,
    },
    serviceSummary,
    services: services.map(compactServiceStatus),
    checks,
    commandStatus: result.status,
    error: result.stderr ? compactText(result.stderr, MAX_OUTPUT_LENGTH) : null,
    updatedAt: new Date().toISOString(),
  };
}

export function verifyProject(projectId) {
  const { project } = loadProject(projectId);
  return verifyUrls(projectUrlEntries(project), { cwd: project.path });
}

export function verifyUrls(urls, options = {}) {
  return normalizeUrlEntries(urls)
    .slice(0, MAX_HTTP_CHECK_URLS)
    .map((entry) => verifyUrl(entry, options));
}

export function infraUp(options = {}) {
  const network = runRawCommand('docker', ['network', 'inspect', 'web'], REPO_DIR);
  if (isDryRun(options)) {
    return createOperationPlan('infra-up', {
      commands: [
        ...(network.status === 0 ? [] : [['docker', 'network', 'create', 'web']]),
        ['docker', 'compose', '-p', TRAEFIK_PROJECT, '-f', TRAEFIK_COMPOSE_FILE, 'up', '-d'],
      ],
    });
  }
  if (network.status !== 0) {
    runCommand('docker', ['network', 'create', 'web'], REPO_DIR);
  }

  return runCommand('docker', [
    'compose',
    '-p',
    TRAEFIK_PROJECT,
    '-f',
    TRAEFIK_COMPOSE_FILE,
    'up',
    '-d',
  ], REPO_DIR);
}

function buildEnvForMode(project, mode, envTemplate, options = {}) {
  const envPath = path.join(project.path, '.env');
  const previous = fs.existsSync(envPath) ? readEnv(envPath) : {};
  const templatePath = envTemplate ? resolveProjectFile(project, envTemplate, 'envTemplate') : null;
  const base = templatePath && fs.existsSync(templatePath) ? readEnv(templatePath) : previous;
  const preserved = {};

  for (const key of project.preserveEnv) {
    if (previous[key] !== undefined && previous[key] !== '') {
      preserved[key] = previous[key];
    }
  }

  const host = options.host
    ?? project.urls?.traefik?.replace(/^https?:\/\//, '')
    ?? `${project.id}.test`;
  const localhostUrl = project.urls?.localhost ?? `http://localhost:${project.localhostPorts?.app ?? 8080}`;
  const mailHost = project.urls?.mailpit?.replace(/^https?:\/\//, '') ?? `${project.id}-mail.test`;
  const modeEnv = project.modeEnv?.[mode] ?? {};
  const generated = generatedEnvForMode(project, mode, { host, localhostUrl, mailHost });

  const next = {
    ...base,
    COMPOSE_PROJECT_NAME: project.composeProject,
    ...(project.recipe === 'laravel-sail' ? { VITE_PORT: String(project.vitePort) } : {}),
    ...generated,
    ...modeEnv,
    ...preserved,
  };

  return {
    path: envPath,
    values: next,
    content: renderEnvContent(envPath, next),
  };
}

function generatedEnvForMode(project, mode, context) {
  if (project.recipe === 'laravel-sail') {
    return generatedLaravelSailEnvForMode(project, mode, context);
  }
  if (project.recipe === 'node-vite') {
    return generatedNodeViteEnvForMode(project, mode, context);
  }
  if (project.recipe === 'node-api') {
    return generatedNodeApiEnvForMode(project, mode, context);
  }
  if (project.recipe === 'python-api') {
    return generatedPythonApiEnvForMode(project, mode, context);
  }
  if (project.recipe === 'go-api') {
    return generatedGoApiEnvForMode(project, mode, context);
  }
  return generatedGenericEnvForMode(project, mode, context);
}

function generatedGenericEnvForMode(project, mode, { host, localhostUrl }) {
  if (mode === 'traefik') {
    return {
      APP_URL: `http://${host}`,
      APP_HOST: host,
    };
  }

  return {
    APP_URL: localhostUrl,
    APP_HOST: 'localhost',
    APP_PORT: String(project.localhostPorts?.app ?? 8080),
  };
}

function generatedLaravelSailEnvForMode(project, mode, { host, localhostUrl, mailHost }) {
  if (mode === 'traefik') {
    return {
      APP_URL: `http://${host}`,
      APP_HOST: host,
      ASSET_URL: `http://${host}`,
      VITE_DEV_SERVER_URL: `http://${host}`,
      VITE_PORT: String(project.vitePort),
      VITE_HMR_HOST: host,
      VITE_HMR_CLIENT_PORT: '80',
      VITE_HMR_PATH: '/vite-hmr',
      VITE_ORIGIN_HOST: host,
      VITE_ORIGIN_PROTOCOL: 'http',
      MAILPIT_HOST: mailHost,
    };
  }

  return {
    APP_URL: localhostUrl,
    APP_HOST: 'localhost',
    APP_PORT: String(project.localhostPorts?.app ?? 8080),
    VITE_HMR_HOST: 'localhost',
    VITE_PORT: String(project.vitePort),
    VITE_HMR_CLIENT_PORT: String(project.localhostPorts?.vite ?? project.vitePort),
    VITE_HMR_PATH: '/vite-hmr',
    VITE_ORIGIN_HOST: `localhost:${project.localhostPorts?.app ?? 8080}`,
    VITE_ORIGIN_PROTOCOL: 'http',
  };
}

function generatedNodeViteEnvForMode(project, mode, { host, localhostUrl }) {
  if (mode === 'traefik') {
    return {
      APP_URL: `http://${host}`,
      APP_HOST: host,
      VITE_DEV_SERVER_URL: `http://${host}`,
      VITE_HMR_HOST: host,
      VITE_HMR_CLIENT_PORT: '80',
      VITE_HMR_PATH: '/vite-hmr',
    };
  }

  return {
    APP_URL: localhostUrl,
    APP_HOST: 'localhost',
    APP_PORT: String(project.localhostPorts?.app ?? project.webPort),
    VITE_HMR_HOST: 'localhost',
    VITE_HMR_CLIENT_PORT: String(project.localhostPorts?.app ?? project.vitePort),
    VITE_HMR_PATH: '/vite-hmr',
  };
}

function generatedNodeApiEnvForMode(project, mode, { host, localhostUrl }) {
  if (mode === 'traefik') {
    return {
      APP_URL: `http://${host}`,
      APP_HOST: host,
      PORT: String(project.webPort ?? 3000),
    };
  }

  return {
    APP_URL: localhostUrl,
    APP_HOST: 'localhost',
    APP_PORT: String(project.localhostPorts?.app ?? 3000),
    PORT: String(project.webPort ?? 3000),
  };
}

function generatedPythonApiEnvForMode(project, mode, { host, localhostUrl }) {
  if (mode === 'traefik') {
    return {
      APP_URL: `http://${host}`,
      APP_HOST: host,
      PORT: String(project.webPort ?? 8000),
    };
  }

  return {
    APP_URL: localhostUrl,
    APP_HOST: 'localhost',
    APP_PORT: String(project.localhostPorts?.app ?? 8000),
    PORT: String(project.webPort ?? 8000),
  };
}

function generatedGoApiEnvForMode(project, mode, { host, localhostUrl }) {
  if (mode === 'traefik') {
    return {
      APP_URL: `http://${host}`,
      APP_HOST: host,
      PORT: String(project.webPort ?? 8080),
    };
  }

  return {
    APP_URL: localhostUrl,
    APP_HOST: 'localhost',
    APP_PORT: String(project.localhostPorts?.app ?? 8080),
    PORT: String(project.webPort ?? 8080),
  };
}

function modeComposePath(project, mode) {
  const modeConfig = project.modes?.[mode] ?? {};
  const configured = modeConfig.composeFile ?? modeConfig.compose ?? `compose.modes/compose.${mode}.yaml`;
  return resolveProjectFile(project, configured, `modes.${mode}.composeFile`);
}

function validateModeInputs(project, mode) {
  const modeConfig = project.modes?.[mode] ?? {};
  const composeSource = modeComposePath(project, mode);
  if (modeConfig.envTemplate) {
    resolveProjectFile(project, modeConfig.envTemplate, `modes.${mode}.envTemplate`);
  }

  return {
    mode,
    modeConfig,
    composeSource,
    composeTarget: path.join(project.path, 'docker-compose.override.yml'),
  };
}

function planModeApplyWrites(project, mode, modeInputs = validateModeInputs(project, mode)) {
  if (project.modeStrategy !== 'legacy-override') {
    return [];
  }

  return [{
    action: 'copy',
    path: modeInputs.composeTarget,
    source: modeInputs.composeSource,
    exists: fs.existsSync(modeInputs.composeTarget),
    content: modeComposeContent(project, modeInputs.mode, modeInputs.composeSource),
  }];
}

function modeComposeContent(project, mode, composeSource) {
  if (fs.existsSync(composeSource)) {
    return fs.readFileSync(composeSource, 'utf8');
  }
  return mode === 'traefik' ? generateTraefikCompose(project) : generateLocalhostCompose(project);
}

function baseComposePath(project) {
  return resolveProjectFile(project, project.composeFile ?? 'compose.yaml', 'composeFile');
}

function resolveProjectFile(project, relativePath, label) {
  if (path.isAbsolute(relativePath)) {
    throw new Error(`${label} must be relative to the project path: ${relativePath}`);
  }

  const resolved = path.resolve(project.path, relativePath);
  assertPathInsideBase(resolved, project.path, `${label} must stay inside the project path: ${relativePath}`);
  assertRealPathInsideBase(resolved, project.path, `${label} resolves outside the project path: ${relativePath}`);
  return resolved;
}

function runCompose(project, args, options = {}) {
  return runCommand('docker', composeCommandArgs(project, args), project.path, options);
}

function composeCommandArgs(project, args) {
  if (project.modeStrategy !== 'compose-file-chain') {
    return ['compose', ...args];
  }

  return [
    'compose',
    '-p',
    project.composeProject,
    '-f',
    baseComposePath(project),
    '-f',
    modeComposePath(project, project.activeMode ?? 'traefik'),
    ...args,
  ];
}

function composeCommandDisplay(project, args) {
  return ['docker', ...composeCommandArgs(project, args)];
}

function runRawCommand(command, args, cwd, options = {}) {
  return normalizeCommandResult(commandRunner.run({
    command,
    args,
    cwd,
    env: options.env ?? {},
  }));
}

function runCommand(command, args, cwd, options = {}) {
  const result = runRawCommand(command, args, cwd, options);

  if (result.status !== 0 && !options.allowFailure) {
    throw new Error([
      `Command failed: ${command} ${args.join(' ')}`,
      result.stdout,
      result.stderr,
    ].filter(Boolean).join('\n'));
  }

  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? result.error?.message ?? '',
  };
}

function composeConfigServices(projectPath, composeFile) {
  const result = runRawCommand('docker', ['compose', '-f', composeFile, 'config', '--services'], projectPath);

  if (result.status !== 0) {
    return [];
  }

  return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function readDotEnv(projectPath) {
  const envPath = path.join(projectPath, '.env');
  if (!fs.existsSync(envPath)) {
    return {};
  }

  const env = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/u);
    if (!match) {
      continue;
    }

    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/u, '').trim();
    }
    env[match[1]] = value;
  }

  return env;
}

function detectProjectPorts({ projectPath, composeFile, appService, recipe, env }) {
  const ports = {};
  const appMappings = composeFile && appService
    ? detectServicePortMappings(projectPath, composeFile, appService, env)
    : [];
  const primaryAppMapping = appMappings.find((mapping) => mapping.container) ?? appMappings[0] ?? {};
  const envAppHostPort = integerPortOrNull(env.APP_PORT);
  const envAppContainerPort = isHttpApiRecipe(recipe) ? integerPortOrNull(env.PORT) : null;

  const appPort = compactObject({
    host: envAppHostPort ?? primaryAppMapping.host,
    container: primaryAppMapping.container ?? envAppContainerPort,
    source: portDetectionSource(envAppHostPort ?? envAppContainerPort, primaryAppMapping),
  });
  if (Object.keys(appPort).length > 0) {
    ports.app = appPort;
  }

  const envViteContainerPort = integerPortOrNull(env.VITE_PORT);
  const envViteHostPort = integerPortOrNull(env.FORWARD_VITE_PORT) ?? envViteContainerPort;
  if (envViteContainerPort || envViteHostPort || ['laravel-sail', 'node-vite'].includes(recipe)) {
    const vitePort = compactObject({
      host: envViteHostPort,
      container: envViteContainerPort,
      source: envViteHostPort || envViteContainerPort ? 'env' : null,
    });
    if (Object.keys(vitePort).length > 0) {
      ports.vite = vitePort;
    }
  }

  const mailSmtp = integerPortOrNull(env.FORWARD_MAILPIT_PORT);
  const mailDashboard = integerPortOrNull(env.FORWARD_MAILPIT_DASHBOARD_PORT);
  if (mailSmtp || mailDashboard) {
    ports.mailpit = compactObject({
      smtp: mailSmtp,
      dashboard: mailDashboard,
      source: 'env',
    });
  }

  return ports;
}

function detectServicePortMappings(projectPath, composeFile, serviceName, env) {
  const service = readComposeService(projectPath, composeFile, serviceName);
  const rawPorts = service?.ports;
  if (!Array.isArray(rawPorts)) {
    return [];
  }

  return rawPorts
    .map((entry) => parseComposePortMapping(entry, env))
    .filter((mapping) => mapping.host || mapping.container);
}

function readComposeService(projectPath, composeFile, serviceName) {
  if (!composeFile || !serviceName) {
    return null;
  }

  const composePath = path.join(projectPath, composeFile);
  let compose;
  try {
    compose = getYamlModule().parse(fs.readFileSync(composePath, 'utf8'));
  } catch {
    return null;
  }

  return compose?.services?.[serviceName] ?? null;
}

function parseComposePortMapping(entry, env) {
  if (typeof entry === 'number') {
    return { container: entry };
  }

  if (typeof entry === 'string') {
    const withoutProtocol = entry.trim().replace(/\/(?:tcp|udp)$/u, '');
    const parts = splitComposePortMapping(withoutProtocol);
    if (parts.length === 1) {
      return compactObject({ container: resolvePortExpression(parts[0], env) });
    }

    return compactObject({
      host: resolvePortExpression(parts.at(-2), env),
      container: resolvePortExpression(parts.at(-1), env),
    });
  }

  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    return compactObject({
      host: resolvePortExpression(entry.published ?? entry.host_port ?? entry.hostPort, env),
      container: resolvePortExpression(entry.target ?? entry.container_port ?? entry.containerPort, env),
    });
  }

  return {};
}

function splitComposePortMapping(value) {
  const parts = [];
  let current = '';
  let envDepth = 0;
  let bracketDepth = 0;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    const next = value[index + 1];

    if (char === '$' && next === '{') {
      envDepth += 1;
      current += '${';
      index += 1;
      continue;
    }
    if (char === '}' && envDepth > 0) {
      envDepth -= 1;
      current += char;
      continue;
    }
    if (char === '[' && envDepth === 0) {
      bracketDepth += 1;
      current += char;
      continue;
    }
    if (char === ']' && bracketDepth > 0 && envDepth === 0) {
      bracketDepth -= 1;
      current += char;
      continue;
    }
    if (char === ':' && envDepth === 0 && bracketDepth === 0) {
      parts.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function resolvePortExpression(value, env) {
  if (typeof value === 'number') {
    return integerPortOrNull(value);
  }
  if (typeof value !== 'string') {
    return null;
  }

  const token = value.trim();
  const variableMatch = token.match(/^\$\{([A-Za-z_][A-Za-z0-9_]*)(?:(?::-|-)([^}]+))?\}$/u);
  if (variableMatch) {
    return integerPortOrNull(env[variableMatch[1]] ?? variableMatch[2]);
  }

  const simpleVariableMatch = token.match(/^\$([A-Za-z_][A-Za-z0-9_]*)$/u);
  if (simpleVariableMatch) {
    return integerPortOrNull(env[simpleVariableMatch[1]]);
  }

  return integerPortOrNull(token);
}

function integerPortOrNull(value) {
  const number = Number(String(value ?? '').trim());
  return Number.isInteger(number) && number > 0 && number <= 65535 ? number : null;
}

function portDetectionSource(envPort, mapping) {
  if (envPort) {
    return 'env';
  }
  if (mapping.host || mapping.container) {
    return 'compose';
  }
  return null;
}

function compactObject(input) {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined));
}

function readProjectTextFiles(projectPath, shouldRead, options = {}) {
  const maxFiles = options.maxFiles ?? 32;
  const maxDepth = options.maxDepth ?? 3;
  const maxBytes = options.maxBytes ?? 64 * 1024;
  const skipDirs = new Set([
    '.git',
    '.idea',
    '.vscode',
    'node_modules',
    'vendor',
    '.venv',
    'venv',
    '__pycache__',
    'dist',
    'build',
    'target',
    'tmp',
    'storage',
  ]);
  const files = [];

  function walk(current, depth) {
    if (files.length >= maxFiles || depth > maxDepth) {
      return;
    }

    let entries = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (files.length >= maxFiles) {
        return;
      }

      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) {
          walk(fullPath, depth + 1);
        }
        continue;
      }

      if (entry.isFile() && shouldRead(fullPath)) {
        files.push(fullPath);
      }
    }
  }

  walk(projectPath, 0);

  return files.sort().map((file) => {
    try {
      return fs.readFileSync(file, 'utf8').slice(0, maxBytes);
    } catch {
      return '';
    }
  }).join('\n');
}

function readPackageJson(projectPath) {
  const packagePath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(packagePath)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  } catch {
    return null;
  }
}

function detectVitePackage(packageJson) {
  const dependencies = {
    ...(packageJson.dependencies ?? {}),
    ...(packageJson.devDependencies ?? {}),
  };
  const scripts = packageJson.scripts ?? {};
  return Boolean(dependencies.vite)
    || Object.values(scripts).some((script) => /\bvite\b/u.test(String(script)));
}

function detectNodeApiPackage(packageJson) {
  const dependencies = {
    ...(packageJson.dependencies ?? {}),
    ...(packageJson.devDependencies ?? {}),
  };
  const scripts = packageJson.scripts ?? {};
  const apiPackages = [
    'express',
    'fastify',
    'koa',
    'hapi',
    '@hapi/hapi',
    '@nestjs/core',
    'restify',
    'apollo-server',
    '@apollo/server',
  ];

  return apiPackages.some((name) => dependencies[name])
    || Object.values(scripts).some((script) => /\b(node|nodemon|tsx|ts-node|nest)\b/u.test(String(script)));
}

function detectPythonApiProject({ projectPath, composeFile, appService }) {
  const markers = [
    'pyproject.toml',
    'requirements.txt',
    'requirements-dev.txt',
    'Pipfile',
    'poetry.lock',
    'uv.lock',
    'setup.py',
  ];
  const hasMarker = markers.some((file) => fs.existsSync(path.join(projectPath, file)));
  if (!hasMarker) {
    return false;
  }

  const service = readComposeService(projectPath, composeFile, appService);
  const serviceHints = [
    service?.image,
    service?.command,
    service?.entrypoint,
    service?.build?.dockerfile,
  ].map((value) => String(value ?? '')).join('\n');
  const projectHints = readProjectTextFiles(projectPath, (file) => (
    markers.includes(path.basename(file)) || file.endsWith('.py')
  ));

  return /\b(python|uvicorn|gunicorn|fastapi|flask|django|starlette|litestar|sanic|aiohttp)\b/iu.test(serviceHints)
    || /\b(fastapi|flask|django|starlette|litestar|sanic|aiohttp|uvicorn|gunicorn|http\.server|socketserver)\b/iu.test(projectHints)
    || ['api', 'app', 'web', 'server', 'backend'].includes(appService);
}

function detectGoApiProject({ projectPath, composeFile, appService }) {
  if (!fs.existsSync(path.join(projectPath, 'go.mod'))) {
    return false;
  }

  const service = readComposeService(projectPath, composeFile, appService);
  const serviceHints = [
    service?.image,
    service?.command,
    service?.entrypoint,
    service?.build?.dockerfile,
  ].map((value) => String(value ?? '')).join('\n');
  const projectHints = readProjectTextFiles(projectPath, (file) => (
    path.basename(file) === 'go.mod' || file.endsWith('.go')
  ));

  return /\b(golang|go)\b/iu.test(serviceHints)
    || /\b(net\/http|http\.ListenAndServe|http\.HandleFunc|gin-gonic\/gin|labstack\/echo|gofiber\/fiber|go-chi\/chi|gorilla\/mux)\b/iu.test(projectHints)
    || ['api', 'app', 'web', 'server', 'backend'].includes(appService);
}

function inferRecipe({ hasSail, hasVite, hasNodeApi, hasPythonApi, hasGoApi, composeFile }) {
  if (hasSail) {
    return 'laravel-sail';
  }
  if (hasVite && composeFile) {
    return 'node-vite';
  }
  if (hasNodeApi && composeFile) {
    return 'node-api';
  }
  if (hasPythonApi && composeFile) {
    return 'python-api';
  }
  if (hasGoApi && composeFile) {
    return 'go-api';
  }
  if (composeFile) {
    return 'generic-compose';
  }
  return 'unknown';
}

function projectTypeFromRecipe({ recipe, composeFile }) {
  if (!composeFile) {
    return 'unknown';
  }
  if (['generic-compose', 'unknown'].includes(recipe)) {
    return 'docker-compose';
  }
  return recipe;
}

function inferScanConfidence({ composeFile, appService, hasEnv, hasSail, hasVite, hasNodeApi, hasPythonApi, hasGoApi }) {
  let score = 0;
  if (composeFile) {
    score += 0.4;
  }
  if (appService) {
    score += 0.3;
  }
  if (hasEnv) {
    score += 0.15;
  }
  if (hasSail) {
    score += 0.15;
  }
  if (hasVite) {
    score += 0.1;
  }
  if (hasNodeApi) {
    score += 0.1;
  }
  if (hasPythonApi) {
    score += 0.1;
  }
  if (hasGoApi) {
    score += 0.1;
  }
  return Number(Math.min(1, score).toFixed(2));
}

function scanCapabilities({ recipe, composeFile, hasEnv, appService }) {
  if (!composeFile || !appService) {
    return [];
  }

  return [
    'status',
    'start',
    'stop',
    'logs',
    'traefik',
    ...(hasEnv ? ['env'] : []),
    ...(recipe === 'laravel-sail' ? ['vite', 'mailpit'] : []),
    ...(recipe === 'node-vite' ? ['vite', 'hmr'] : []),
    ...(isHttpApiRecipe(recipe) ? ['api'] : []),
    ...(recipe === 'python-api' ? ['python'] : []),
    ...(recipe === 'go-api' ? ['go'] : []),
  ];
}

function isHttpApiRecipe(recipe) {
  return ['node-api', 'python-api', 'go-api'].includes(recipe);
}

function parseComposeJsonLines(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return [];
  }

  if (trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed).map(normalizeServiceStatus);
    } catch {
      return [];
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .map(normalizeServiceStatus);
}

function normalizeServiceStatus(service) {
  return {
    Service: compactText(service.Service, 120),
    Name: compactText(service.Name ?? service.Names, 160),
    Project: compactText(service.Project, 120),
    State: compactText(service.State, 80),
    Status: compactText(service.Status, MAX_SHORT_TEXT_LENGTH),
    Health: compactText(service.Health, 80),
    Ports: compactPorts(service.Ports),
    Publishers: compactPublishers(service.Publishers),
  };
}

function compactServiceStatus(service) {
  return {
    service: compactText(service.Service ?? service.service, 120),
    name: compactText(service.Name ?? service.name, 160),
    state: compactText(service.State ?? service.state, 80),
    status: compactText(service.Status ?? service.status, MAX_SHORT_TEXT_LENGTH),
    health: compactText(service.Health ?? service.health, 80),
    ports: compactPorts(service.Ports ?? service.ports),
    publishers: compactPublishers(service.Publishers ?? service.publishers),
  };
}

function projectApiDetails(project) {
  return {
    id: project.id,
    name: project.name,
    type: project.type,
    recipe: project.recipe,
    path: project.path,
    composeFile: project.composeFile,
    composeProject: project.composeProject,
    appService: project.appService,
    modeStrategy: project.modeStrategy,
    webPort: project.webPort,
    vitePort: project.vitePort,
    activeMode: project.activeMode,
    urls: compactUrlMap(project.urls),
    localhostPorts: project.localhostPorts ?? {},
    demoUsers: (project.demoUsers ?? []).slice(0, 20).map((user) => ({
      email: compactText(user.email, 160),
      hasPassword: Boolean(user.password),
      role: compactText(user.role ?? 'user', 80),
    })),
  };
}

function detectModeStatus(project) {
  const activeMode = project.activeMode ?? 'traefik';
  const overridePath = path.join(project.path, 'docker-compose.override.yml');
  const configuredPath = modeComposePath(project, activeMode);
  const basePath = baseComposePath(project);

  const result = {
    activeMode,
    modeStrategy: project.modeStrategy,
    overridePath,
    basePath,
    expectedPath: configuredPath,
    matches: false,
    detectedMode: null,
    reason: null,
  };

  if (project.modeStrategy === 'compose-file-chain') {
    if (!fs.existsSync(basePath)) {
      return { ...result, reason: `Base compose file is missing: ${path.relative(project.path, basePath)}` };
    }
    if (!fs.existsSync(configuredPath)) {
      return { ...result, reason: `Mode file is missing: ${path.relative(project.path, configuredPath)}` };
    }
    return { ...result, matches: true, detectedMode: activeMode };
  }

  if (!fs.existsSync(overridePath)) {
    return { ...result, reason: 'docker-compose.override.yml is missing' };
  }

  if (!fs.existsSync(configuredPath)) {
    return { ...result, reason: `Mode file is missing: ${path.relative(project.path, configuredPath)}` };
  }

  const override = normalizeComposeText(fs.readFileSync(overridePath, 'utf8'));
  const expected = normalizeComposeText(fs.readFileSync(configuredPath, 'utf8'));
  if (override === expected) {
    return { ...result, matches: true, detectedMode: activeMode };
  }

  for (const mode of ['traefik', 'localhost']) {
    const modePath = modeComposePath(project, mode);
    if (fs.existsSync(modePath) && override === normalizeComposeText(fs.readFileSync(modePath, 'utf8'))) {
      return {
        ...result,
        detectedMode: mode,
        reason: `Active override matches ${mode}, but registry says ${activeMode}`,
      };
    }
  }

  return { ...result, reason: 'Active override does not match any known mode file' };
}

function normalizeComposeText(value) {
  return String(value).replace(/\r\n/gu, '\n').trim();
}

function summarizeServices(services) {
  const summary = {
    total: services.length,
    running: 0,
    stopped: 0,
    unhealthy: 0,
    states: {},
    health: {},
  };

  for (const service of services) {
    const state = service.State || service.state || 'unknown';
    const health = service.Health || service.health || '';
    summary.states[state] = (summary.states[state] ?? 0) + 1;

    if (state === 'running') {
      summary.running += 1;
    } else {
      summary.stopped += 1;
    }

    if (health) {
      summary.health[health] = (summary.health[health] ?? 0) + 1;
      if (health === 'unhealthy') {
        summary.unhealthy += 1;
      }
    }
  }

  return summary;
}

function deriveServiceState(commandStatus, serviceSummary) {
  if (commandStatus !== 0) {
    return 'misconfigured';
  }
  if (serviceSummary.total === 0) {
    return 'stopped';
  }
  if (serviceSummary.running === serviceSummary.total && serviceSummary.unhealthy === 0) {
    return 'running';
  }
  if (serviceSummary.running > 0) {
    return 'partial';
  }
  return 'stopped';
}

function summarizeGlobalState(projectsByState, totalProjects) {
  if (totalProjects === 0) {
    return 'empty';
  }
  if ((projectsByState.misconfigured ?? 0) > 0 || (projectsByState.partial ?? 0) > 0) {
    return 'needs-attention';
  }
  if ((projectsByState.running ?? 0) === totalProjects) {
    return 'running';
  }
  if ((projectsByState.running ?? 0) > 0) {
    return 'mixed';
  }
  return 'stopped';
}

function countBy(items, getKey) {
  return items.reduce((counts, item) => {
    const key = getKey(item) || 'unknown';
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function selectPrimaryUrl(project) {
  const urls = project.urls ?? {};
  return compactText(urls[project.activeMode] ?? urls.traefik ?? urls.localhost ?? Object.values(urls).find(Boolean), 500);
}

function compactUrlMap(urls = {}) {
  return Object.fromEntries(Object.entries(urls)
    .filter(([, url]) => url)
    .map(([label, url]) => [compactText(label, 80), compactText(url, 500)]));
}

function normalizeUrlEntries(urls) {
  if (!urls) {
    return [];
  }

  if (Array.isArray(urls)) {
    return urls.map((item, index) => {
      if (typeof item === 'string') {
        return { label: `url-${index + 1}`, url: item };
      }
      return {
        label: item.label ?? item.name ?? `url-${index + 1}`,
        url: item.url ?? item.href,
        expected: item.expected,
        reason: item.reason,
      };
    }).filter((entry) => entry.url);
  }

  return Object.entries(urls)
    .filter(([, url]) => url)
    .map(([label, url]) => ({ label, url, expected: true }));
}

function verifyUrl(entry, options = {}) {
  const label = compactText(entry.label, 80);
  const url = compactText(entry.url, 500);
  const expected = entry.expected !== false;

  if (!expected && options.skipUnexpected !== false) {
    const reason = compactText(entry.reason ?? 'URL is not expected for the active mode.', MAX_SHORT_TEXT_LENGTH);
    return {
      label,
      url,
      expected: false,
      ok: false,
      healthy: false,
      reachable: false,
      skipped: true,
      status: null,
      statusCode: null,
      effectiveUrl: null,
      durationMs: 0,
      error: reason,
      output: reason,
    };
  }

  const validation = validateLocalHttpUrl(url);

  if (!validation.ok) {
    return {
      label,
      url,
      expected,
      ok: false,
      healthy: false,
      reachable: false,
      skipped: true,
      status: null,
      statusCode: null,
      effectiveUrl: null,
      durationMs: 0,
      error: validation.error,
      output: validation.error,
    };
  }

  const started = Date.now();
  const timeout = clampInteger(options.timeoutSeconds, 1, 30, HTTP_CHECK_TIMEOUT_SECONDS);
  const curlArgs = [
    '-L',
    '-sS',
    '-o',
    '/dev/null',
    '--max-time',
    String(timeout),
    '--max-redirs',
    '3',
    '--write-out',
    '%{http_code}\t%{url_effective}\t%{time_total}',
  ];
  const connectToRule = localConnectToRule(url);
  if (connectToRule) {
    curlArgs.push('--connect-to', connectToRule);
  }
  curlArgs.push(url);

  const result = runRawCommand('curl', curlArgs, options.cwd ?? ROOT_DIR);
  const [rawStatusCode, effectiveUrl, rawDuration] = (result.stdout ?? '').trim().split('\t');
  const statusCode = Number(rawStatusCode) || null;
  const durationMs = Number.isFinite(Number(rawDuration))
    ? Math.round(Number(rawDuration) * 1000)
    : Date.now() - started;
  const error = result.status === 0
    ? null
    : compactText(result.stderr || result.error?.message || result.stdout, MAX_OUTPUT_LENGTH);
  const reachable = result.status === 0 && statusCode !== null;
  const effectiveValidation = effectiveUrl ? validateLocalHttpUrl(effectiveUrl) : { ok: true };
  const ok = reachable && effectiveValidation.ok && statusCode >= 200 && statusCode < 400;

  return {
    label,
    url,
    expected,
    ok,
    healthy: ok,
    reachable,
    skipped: false,
    status: result.status,
    statusCode,
    effectiveUrl: compactText(effectiveUrl, 500),
    durationMs,
    error: error ?? (effectiveValidation.ok ? null : effectiveValidation.error),
    output: error ?? (effectiveValidation.ok ? `HTTP ${statusCode}` : effectiveValidation.error),
  };
}

function localConnectToRule(rawUrl) {
  const resolveHost = process.env.DEV_PORTAL_HTTP_RESOLVE_HOST;
  if (!resolveHost) {
    return null;
  }

  const parsed = new URL(rawUrl);
  const hostname = parsed.hostname;
  if (!isAllowedLocalHostName(hostname)) {
    return null;
  }

  const port = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
  return `${hostname}:${port}:${resolveHost}:${port}`;
}

function projectUrlEntries(project) {
  return Object.entries(project.urls ?? {})
    .filter(([, url]) => url)
    .map(([label, url]) => {
      const expected = isExpectedProjectUrl(project, label);
      return {
        label,
        url,
        expected,
        reason: expected ? null : `URL ${label} is inactive while project mode is ${project.activeMode}.`,
      };
    });
}

function isExpectedProjectUrl(project, label) {
  if (label === 'traefik') {
    return project.activeMode === 'traefik';
  }
  if (label === 'localhost') {
    return project.activeMode === 'localhost';
  }
  if (label === 'mailpit') {
    return project.activeMode === 'traefik';
  }
  return true;
}

function validateLocalHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { ok: false, error: `Unsupported URL protocol: ${parsed.protocol}` };
    }
    if (!isAllowedLocalHostName(parsed.hostname)) {
      return { ok: false, error: `HTTP checks are limited to localhost and .test hosts: ${parsed.hostname}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Invalid URL: ${error.message}` };
  }
}

function normalizeDevHost(rawHost) {
  const host = String(rawHost)
    .trim()
    .replace(/^https?:\/\//u, '')
    .replace(/\/.*$/u, '');

  if (!/^[a-z0-9.-]+(?::[0-9]+)?$/iu.test(host)) {
    throw new Error(`Invalid host: ${rawHost}`);
  }

  const hostname = host.split(':')[0];
  if (!isAllowedLocalHostName(hostname)) {
    throw new Error(`Host must be localhost or a .test name: ${rawHost}`);
  }

  return host;
}

function isAllowedLocalHostName(hostname) {
  const normalized = String(hostname ?? '').toLowerCase();
  return normalized === 'localhost'
    || normalized === '0.0.0.0'
    || normalized === '::1'
    || normalized === '[::1]'
    || normalized === 'host.docker.internal'
    || normalized.startsWith('127.')
    || normalized.endsWith('.test');
}

function normalizeComposeServiceName(service) {
  const value = String(service).trim();
  if (!/^[a-z0-9._-]+$/iu.test(value) || value.startsWith('-')) {
    throw new Error(`Invalid compose service name: ${service}`);
  }
  return value;
}

function compactPorts(ports) {
  if (!ports) {
    return ports;
  }
  if (typeof ports === 'string') {
    return compactText(ports, 500);
  }
  if (Array.isArray(ports)) {
    return ports.slice(0, 20).map((port) => compactText(port, MAX_SHORT_TEXT_LENGTH));
  }
  return compactText(JSON.stringify(ports), 500);
}

function compactPublishers(publishers) {
  if (!Array.isArray(publishers)) {
    return [];
  }

  return publishers.slice(0, 20).map((publisher) => ({
    url: compactText(publisher.URL ?? publisher.url, 120),
    targetPort: publisher.TargetPort ?? publisher.targetPort,
    publishedPort: publisher.PublishedPort ?? publisher.publishedPort,
    protocol: compactText(publisher.Protocol ?? publisher.protocol, 20),
  }));
}

function detectHostPortExposure(project, services = []) {
  const activeMode = project.activeMode ?? 'traefik';
  const expected = activeMode === 'traefik';
  const directHostPorts = [];
  const seen = new Set();

  if (expected) {
    for (const service of services) {
      const serviceNameValue = serviceNameForExposure(service);
      const containerName = compactText(service.Name ?? service.name, 160);
      for (const publisher of normalizedPublishersForExposure(service)) {
        const host = compactText(publisher.url || '0.0.0.0', 120);
        const key = [
          serviceNameValue,
          hostExposureGroup(host),
          publisher.publishedPort,
          publisher.targetPort,
          publisher.protocol ?? 'tcp',
        ].join(':');
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        directHostPorts.push({
          service: serviceNameValue,
          container: containerName,
          host,
          publishedPort: publisher.publishedPort,
          targetPort: publisher.targetPort,
          protocol: compactText(publisher.protocol ?? 'tcp', 20),
        });
      }
    }
  }

  const count = directHostPorts.length;
  return {
    ok: !expected || count === 0,
    expected,
    mode: activeMode,
    state: !expected ? 'not-traefik' : count > 0 ? 'direct-host-ports' : 'clean',
    count,
    directHostPorts: directHostPorts.slice(0, 20),
    truncated: Math.max(0, directHostPorts.length - 20),
  };
}

function runtimeHostPortExposure(project) {
  const activeMode = project.activeMode ?? 'traefik';
  if (activeMode !== 'traefik') {
    return detectHostPortExposure(project, []);
  }

  const result = runCompose(project, ['ps', '--format', 'json'], { allowFailure: true });
  if (result.status !== 0) {
    return {
      ok: true,
      expected: true,
      mode: activeMode,
      state: 'unknown',
      skipped: true,
      count: 0,
      directHostPorts: [],
      truncated: 0,
      commandStatus: result.status,
      error: compactText(result.stderr || result.error?.message, MAX_OUTPUT_LENGTH),
    };
  }

  return detectHostPortExposure(project, parseComposeJsonLines(result.stdout));
}

function hostPortExposureMessage(project, exposure) {
  if (exposure.skipped) {
    return `Traefik host-port check skipped: ${project.id}`;
  }
  if (!exposure.expected) {
    return `Direct host ports allowed outside Traefik mode: ${project.id}`;
  }
  if (exposure.ok) {
    return `No direct host ports in Traefik mode: ${project.id}`;
  }
  return `${exposure.count} direct host port${exposure.count === 1 ? '' : 's'} active in Traefik mode: ${project.id}`;
}

function normalizedPublishersForExposure(service) {
  const publishers = compactPublishers(service.Publishers ?? service.publishers);
  return publishers.filter((publisher) => Number(publisher.publishedPort) > 0);
}

function hostExposureGroup(host) {
  const normalized = String(host ?? '').trim().toLowerCase();
  if (!normalized || ['0.0.0.0', '::', '[::]', '*'].includes(normalized)) {
    return 'wildcard';
  }
  if (['127.0.0.1', 'localhost', '::1', '[::1]'].includes(normalized)) {
    return 'loopback';
  }
  return normalized;
}

function serviceNameForExposure(service) {
  return compactText(service.Service ?? service.service ?? service.Name ?? service.name ?? 'service', 120);
}

function compactText(value, maxLength = MAX_SHORT_TEXT_LENGTH) {
  if (value === undefined || value === null) {
    return value;
  }

  const text = String(value).replace(/\s+/gu, ' ').trim();
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 3))}...`;
}

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isInteger(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

function inferProjectId(name) {
  return slugify(name);
}

function readEnv(envPath) {
  const env = {};
  const raw = fs.readFileSync(envPath, 'utf8');

  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) {
      continue;
    }

    const index = line.indexOf('=');
    env[line.slice(0, index)] = line.slice(index + 1);
  }

  return env;
}

function renderEnvContent(envPath, next) {
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8').split(/\r?\n/) : [];
  const seen = new Set();
  const output = existing.map((line) => {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) {
      return line;
    }

    const key = line.slice(0, line.indexOf('='));
    if (next[key] === undefined) {
      return line;
    }

    seen.add(key);
    return `${key}=${next[key]}`;
  });

  for (const [key, value] of Object.entries(next)) {
    if (!seen.has(key)) {
      output.push(`${key}=${value}`);
    }
  }

  return `${output.join('\n').replace(/\n+$/u, '')}\n`;
}

function generateTraefikCompose(project) {
  if (project.recipe === 'laravel-sail') {
    return generateLaravelSailTraefikCompose(project);
  }
  if (project.recipe === 'node-vite') {
    return generateNodeViteTraefikCompose(project);
  }
  if (isHttpApiRecipe(project.recipe)) {
    return generateHttpApiTraefikCompose(project);
  }
  return generateGenericTraefikCompose(project);
}

function generateLocalhostCompose(project) {
  if (project.recipe === 'laravel-sail') {
    return generateLaravelSailLocalhostCompose(project);
  }
  if (project.recipe === 'node-vite') {
    return generateNodeViteLocalhostCompose(project);
  }
  if (isHttpApiRecipe(project.recipe)) {
    return generateHttpApiLocalhostCompose(project);
  }
  return generateGenericLocalhostCompose(project);
}

function generateGenericTraefikCompose(project) {
  const host = project.urls?.traefik?.replace(/^https?:\/\//, '') ?? `${project.id}.test`;
  const router = project.id;

  return `services:
  ${project.appService}:
    ports: !reset []
    expose:
      - "${project.webPort}"
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=web"
      - "traefik.http.routers.${router}.rule=Host(\`${host}\`)"
      - "traefik.http.routers.${router}.entrypoints=web"
      - "traefik.http.routers.${router}.service=${router}"
      - "traefik.http.services.${router}.loadbalancer.server.port=${project.webPort}"
    networks:
      - web

networks:
  web:
    external: true
`;
}

function generateGenericLocalhostCompose(project) {
  return `services:
  ${project.appService}: {}
`;
}

function generateNodeViteTraefikCompose(project) {
  const host = project.urls?.traefik?.replace(/^https?:\/\//, '') ?? `${project.id}.test`;
  const router = project.id;
  const vitePort = project.vitePort ?? project.webPort ?? 5173;

  return `services:
  ${project.appService}:
    ports: !reset []
    expose:
      - "${vitePort}"
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=web"
      - "traefik.http.routers.${router}.rule=Host(\`${host}\`)"
      - "traefik.http.routers.${router}.entrypoints=web"
      - "traefik.http.routers.${router}.service=${router}"
      - "traefik.http.services.${router}.loadbalancer.server.port=${vitePort}"
      - "traefik.http.routers.${router}-hmr.rule=Host(\`${host}\`) && PathPrefix(\`/vite-hmr\`)"
      - "traefik.http.routers.${router}-hmr.entrypoints=web"
      - "traefik.http.routers.${router}-hmr.priority=20"
      - "traefik.http.routers.${router}-hmr.service=${router}"
      - "traefik.http.routers.${router}-assets.rule=Host(\`${host}\`) && (PathPrefix(\`/@vite\`) || PathPrefix(\`/@id\`) || PathPrefix(\`/@fs\`) || PathPrefix(\`/@react-refresh\`) || PathPrefix(\`/node_modules\`) || PathPrefix(\`/src\`))"
      - "traefik.http.routers.${router}-assets.entrypoints=web"
      - "traefik.http.routers.${router}-assets.priority=10"
      - "traefik.http.routers.${router}-assets.service=${router}"
    networks:
      - web

networks:
  web:
    external: true
`;
}

function generateNodeViteLocalhostCompose(project) {
  const appPort = project.localhostPorts?.app ?? project.vitePort ?? 5173;
  const vitePort = project.vitePort ?? 5173;

  return `services:
  ${project.appService}:
    ports:
      - "\${APP_PORT:-${appPort}}:${vitePort}"
`;
}

function generateHttpApiTraefikCompose(project) {
  const host = project.urls?.traefik?.replace(/^https?:\/\//, '') ?? `${project.id}.test`;
  const router = project.id;
  const webPort = project.webPort ?? defaultWebPortForRecipe(project.recipe);

  return `services:
  ${project.appService}:
    ports: !reset []
    expose:
      - "${webPort}"
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=web"
      - "traefik.http.routers.${router}.rule=Host(\`${host}\`)"
      - "traefik.http.routers.${router}.entrypoints=web"
      - "traefik.http.routers.${router}.service=${router}"
      - "traefik.http.services.${router}.loadbalancer.server.port=${webPort}"
    networks:
      - web

networks:
  web:
    external: true
`;
}

function generateHttpApiLocalhostCompose(project) {
  const appPort = project.localhostPorts?.app ?? defaultLocalhostPortForRecipe(project.recipe);
  const webPort = project.webPort ?? defaultWebPortForRecipe(project.recipe);

  return `services:
  ${project.appService}:
    ports:
      - "\${APP_PORT:-${appPort}}:${webPort}"
`;
}

function generateLaravelSailTraefikCompose(project) {
  const host = project.urls?.traefik?.replace(/^https?:\/\//, '') ?? `${project.id}.test`;
  const mailHost = project.urls?.mailpit?.replace(/^https?:\/\//, '') ?? `${project.id}-mail.test`;
  const router = project.id;
  const vitePort = project.vitePort ?? 5173;

  return `services:
  ${project.appService}:
    ports: !reset []
    expose:
      - "${project.webPort}"
      - "${vitePort}"
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=web"
      - "traefik.http.routers.${router}.rule=Host(\`${host}\`)"
      - "traefik.http.routers.${router}.entrypoints=web"
      - "traefik.http.routers.${router}.service=${router}"
      - "traefik.http.services.${router}.loadbalancer.server.port=${project.webPort}"
      - "traefik.http.routers.${router}-ws.rule=Host(\`${host}\`) && PathPrefix(\`/vite-hmr\`)"
      - "traefik.http.routers.${router}-ws.entrypoints=web"
      - "traefik.http.routers.${router}-ws.priority=20"
      - "traefik.http.routers.${router}-ws.service=${router}-vite"
      - "traefik.http.routers.${router}-vite.rule=Host(\`${host}\`) && (PathPrefix(\`/@vite\`) || PathPrefix(\`/@id\`) || PathPrefix(\`/@fs\`) || PathPrefix(\`/@react-refresh\`) || PathPrefix(\`/@hmr\`) || PathPrefix(\`/resources\`) || PathPrefix(\`/node_modules\`) || PathPrefix(\`/favicon.ico\`))"
      - "traefik.http.routers.${router}-vite.entrypoints=web"
      - "traefik.http.routers.${router}-vite.priority=10"
      - "traefik.http.routers.${router}-vite.service=${router}-vite"
      - "traefik.http.services.${router}-vite.loadbalancer.server.port=${vitePort}"
    networks:
      - sail
      - web

  mailpit:
    ports: !reset []
    expose:
      - "8025"
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=web"
      - "traefik.http.routers.${router}-mail.rule=Host(\`${mailHost}\`)"
      - "traefik.http.routers.${router}-mail.entrypoints=web"
      - "traefik.http.routers.${router}-mail.service=${router}-mail"
      - "traefik.http.services.${router}-mail.loadbalancer.server.port=8025"
    networks:
      - sail
      - web

networks:
  web:
    external: true
`;
}

function generateLaravelSailLocalhostCompose(project) {
  const appPort = project.localhostPorts?.app ?? 8080;
  const viteHostPort = project.localhostPorts?.vite ?? project.vitePort ?? 5173;
  const mailSmtp = project.localhostPorts?.mailSmtp ?? 1025;
  const mailDashboard = project.localhostPorts?.mailDashboard ?? 8025;

  return `services:
  ${project.appService}:
    ports:
      - "\${APP_PORT:-${appPort}}:${project.webPort}"
      - "\${FORWARD_VITE_PORT:-${viteHostPort}}:\${VITE_PORT:-${project.vitePort}}"
    networks:
      - sail

  mailpit:
    ports:
      - "\${FORWARD_MAILPIT_PORT:-${mailSmtp}}:1025"
      - "\${FORWARD_MAILPIT_DASHBOARD_PORT:-${mailDashboard}}:8025"
    networks:
      - sail
`;
}

function slugify(value) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function titleCase(value) {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}
