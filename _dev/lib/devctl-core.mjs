import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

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
const TRAEFIK_COMPOSE_FILE = path.join(REPO_DIR, '_infra', 'traefik', 'compose.yaml');
const TRAEFIK_PROJECT = process.env.TRAEFIK_PROJECT ?? 'dev-workspace-traefik';
const TRAEFIK_DASHBOARD_URL = process.env.TRAEFIK_DASHBOARD_URL ?? 'http://traefik.test/dashboard/';
const CURRENT_SCHEMA_VERSION = 1;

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
  assertRealPathInsideBase(STATE_DIR, ROOT_DIR, `State directory resolves outside ${ROOT_DIR}: ${STATE_DIR}`);
  assertRealPathInsideBase(REGISTRY_PATH, ROOT_DIR, `Registry path resolves outside ${ROOT_DIR}: ${REGISTRY_PATH}`);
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

function isDryRun(options = {}) {
  return options.dryRun === true || options.dryRun === 'true';
}

function createOperationPlan(command, details = {}) {
  return {
    dryRun: true,
    command,
    root: ROOT_DIR,
    stateDir: STATE_DIR,
    writes: details.writes ?? [],
    commands: details.commands ?? [],
    warnings: details.warnings ?? [],
  };
}

function addCommandCheck(checks, id, successMessage, command, args) {
  const result = runCommand(command, args, REPO_DIR, { allowFailure: true });
  checks.push({
    id,
    ok: result.status === 0,
    severity: 'error',
    message: result.status === 0 ? successMessage : `${successMessage} failed`,
    details: {
      command: [command, ...args].join(' '),
      output: compactText(result.stdout || result.stderr, MAX_OUTPUT_LENGTH),
    },
  });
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
    return YAML.parse(raw);
  } catch (error) {
    throw new Error(`Invalid YAML in ${filePath}: ${error.message}`);
  }
}

function writeYamlFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, YAML.stringify(value, { lineWidth: 120 }));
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

  return {
    schemaVersion: registry.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    root: registry.root ?? ROOT_DIR,
    projects: registry.projects ?? [],
  };
}

export function writeRegistry(registry) {
  ensureStatePathsSafe();
  writeYamlFile(REGISTRY_PATH, {
    schemaVersion: registry.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    root: registry.root ?? ROOT_DIR,
    projects: registry.projects ?? [],
  });
}

export function readProjectManifest(projectPath) {
  const manifestPath = path.join(projectPath, 'dev.project.yaml');
  const manifest = readYamlFile(manifestPath, null);
  if (manifest !== null && (!manifest || typeof manifest !== 'object' || Array.isArray(manifest))) {
    throw new Error(`Project manifest must be a YAML object: ${manifestPath}`);
  }
  if (manifest) {
    validateSchemaVersion(manifest.schemaVersion, 'Project manifest');
  }
  return manifest;
}

export function writeProjectManifest(projectPath, project) {
  writeYamlFile(path.join(projectPath, 'dev.project.yaml'), normalizeManifestForWrite(project));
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
  const projectPath = resolveProjectPath(project.path);
  const id = project.id ?? slugify(path.basename(projectPath));
  validateProjectId(id);
  const composeProject = project.composeProject ?? id;
  const appService = project.appService ?? 'laravel.test';
  const webPort = Number(project.webPort ?? 80);
  const vitePort = Number(project.vitePort ?? 5173);

  return {
    ...project,
    schemaVersion: project.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    id,
    name: project.name ?? titleCase(id),
    type: project.type ?? 'docker-compose',
    path: projectPath,
    composeProject,
    appService,
    webPort,
    vitePort,
    activeMode: project.activeMode ?? 'traefik',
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

  fs.mkdirSync(STATE_DIR, { recursive: true });
  if (registryExists) {
    readRegistry();
    return {
      status: 'already-initialized',
      root: ROOT_DIR,
      stateDir: STATE_DIR,
      registryPath: REGISTRY_PATH,
    };
  }

  writeRegistry(defaultRegistry());
  return {
    status: 'initialized',
    root: ROOT_DIR,
    stateDir: STATE_DIR,
    registryPath: REGISTRY_PATH,
  };
}

export function doctorWorkspace() {
  const checks = [];
  const add = (id, ok, message, details = {}, severity = 'error') => {
    checks.push({
      id,
      ok: Boolean(ok),
      severity,
      message,
      details,
    });
  };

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
  try {
    registry = readRegistry();
    add('registry', true, fs.existsSync(REGISTRY_PATH) ? 'Registry is readable' : 'Registry is not initialized yet', {
      registryPath: REGISTRY_PATH,
      projectCount: registry.projects.length,
    }, fs.existsSync(REGISTRY_PATH) ? 'error' : 'warning');
  } catch (error) {
    add('registry', false, error.message, { registryPath: REGISTRY_PATH });
  }

  addCommandCheck(checks, 'docker-cli', 'Docker CLI is available', 'docker', ['--version']);
  addCommandCheck(checks, 'docker-compose', 'Docker Compose plugin is available', 'docker', ['compose', 'version']);
  addCommandCheck(checks, 'curl', 'curl is available', 'curl', ['--version']);

  add('traefik-compose', fs.existsSync(TRAEFIK_COMPOSE_FILE), `Traefik compose file: ${TRAEFIK_COMPOSE_FILE}`, {
    composeFile: TRAEFIK_COMPOSE_FILE,
  });

  const network = spawnSync('docker', ['network', 'inspect', 'web'], { encoding: 'utf8' });
  add('docker-network-web', network.status === 0, 'Docker network web exists', {
    network: 'web',
    error: network.status === 0 ? null : compactText(network.stderr || network.error?.message, MAX_OUTPUT_LENGTH),
  }, 'warning');

  if (registry) {
    for (const projectEntry of registry.projects) {
      try {
        const project = normalizeProject(projectEntry);
        add(`project:${project.id}:path`, fs.existsSync(project.path), `Project path exists: ${project.id}`, {
          path: project.path,
        });
        const expectedModeFile = modeComposePath(project, project.activeMode ?? 'traefik');
        add(`project:${project.id}:mode`, fs.existsSync(expectedModeFile), `Active mode file exists: ${project.id}`, {
          mode: project.activeMode,
          modeFile: expectedModeFile,
        }, 'warning');
        const modeStatus = detectModeStatus(project);
        add(`project:${project.id}:mode-status`, modeStatus.matches, `Mode status: ${project.id}`, modeStatus, 'warning');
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
  const hasSail = fs.existsSync(path.join(projectPath, 'vendor', 'bin', 'sail'));
  const hasEnv = files.has('.env');
  const hasEnvExample = files.has('.env.example');
  const hasTraefikOverride = fs.existsSync(path.join(projectPath, 'docker-compose.override.yml'))
    && fs.readFileSync(path.join(projectPath, 'docker-compose.override.yml'), 'utf8').includes('traefik.');
  const composeServices = composeFile ? composeConfigServices(projectPath, composeFile) : [];
  const appService = composeServices.includes('laravel.test')
    ? 'laravel.test'
    : composeServices.find((service) => ['app', 'web', 'php', 'nginx'].includes(service)) ?? composeServices[0] ?? null;

  return {
    path: projectPath,
    id: detectedId,
    name: titleCase(detectedName),
    type: hasSail ? 'laravel-sail' : (composeFile ? 'docker-compose' : 'unknown'),
    composeFile,
    composeServices,
    appService,
    hasEnv,
    hasEnvExample,
    hasTraefikOverride,
    needsReview: !composeFile || !appService || !hasEnv,
    warnings: [
      !composeFile ? 'No compose file found.' : null,
      !appService ? 'Could not detect an application service.' : null,
      !hasEnv ? 'No .env file found.' : null,
      hasTraefikOverride ? null : 'No Traefik override detected.',
    ].filter(Boolean),
  };
}

export function addProject(inputPath, options = {}) {
  const scan = scanProject(inputPath);
  if (scan.needsReview && !options.force) {
    throw new Error(`Project needs review before adding: ${scan.warnings.join(' ')}`);
  }

  const registry = readRegistry();
  const project = normalizeProject({
    id: options.id ?? scan.id,
    name: options.name ?? scan.name,
    type: scan.type,
    path: scan.path,
    composeProject: options.composeProject ?? scan.id,
    appService: scan.appService ?? 'laravel.test',
    activeMode: options.mode ?? 'traefik',
    webPort: 80,
    vitePort: 5173,
    urls: {
      traefik: `http://${scan.id}.test`,
      localhost: `http://localhost:${options.appPort ?? 8080}`,
      mailpit: `http://${scan.id}-mail.test`,
    },
    localhostPorts: {
      app: Number(options.appPort ?? 8080),
      vite: Number(options.vitePort ?? 5173),
    },
  });

  if (isDryRun(options)) {
    return createOperationPlan('add', {
      writes: [
        { action: 'upsert', path: REGISTRY_PATH, exists: fs.existsSync(REGISTRY_PATH) },
        { action: 'write', path: path.join(project.path, 'dev.project.yaml'), exists: fs.existsSync(path.join(project.path, 'dev.project.yaml')) },
      ],
      warnings: scan.warnings,
    });
  }

  const existing = registry.projects.findIndex((item) => item.id === project.id);
  if (existing >= 0) {
    registry.projects[existing] = project;
  } else {
    registry.projects.push(project);
  }

  writeRegistry(registry);
  writeProjectManifest(project.path, project);
  return project;
}

export function backupProject(project, label = 'backup') {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const backupPath = path.join(BACKUP_DIR, `${project.id}-${label}-${stamp}`);
  fs.mkdirSync(backupPath, { recursive: true });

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
      fs.copyFileSync(source, path.join(backupPath, file.replaceAll('/', '__')));
    }
  }

  return backupPath;
}

function planPrepareWrites(project) {
  return [
    {
      action: 'create-if-missing',
      path: path.join(project.path, 'compose.modes', 'compose.traefik.yaml'),
      exists: fs.existsSync(path.join(project.path, 'compose.modes', 'compose.traefik.yaml')),
    },
    {
      action: 'create-if-missing',
      path: path.join(project.path, 'compose.modes', 'compose.localhost.yaml'),
      exists: fs.existsSync(path.join(project.path, 'compose.modes', 'compose.localhost.yaml')),
    },
    {
      action: 'write',
      path: path.join(project.path, 'dev.project.yaml'),
      exists: fs.existsSync(path.join(project.path, 'dev.project.yaml')),
    },
  ];
}

export function prepareProject(projectId, options = {}) {
  const { project } = loadProject(projectId);
  if (isDryRun(options)) {
    return createOperationPlan('prepare', {
      writes: planPrepareWrites(project),
    });
  }

  backupProject(project, 'prepare');
  ensureModeFiles(project);
  writeProjectManifest(project.path, project);
  return project;
}

export function switchProject(projectId, mode, options = {}) {
  if (!['traefik', 'localhost'].includes(mode)) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const host = options.host ? normalizeDevHost(options.host) : null;
  const { registry, project } = loadProject(projectId);
  const nextProject = normalizeProject({
    ...project,
    activeMode: mode,
    urls: {
      ...project.urls,
      traefik: host ? `http://${host}` : project.urls.traefik,
    },
  });

  if (isDryRun(options)) {
    return createOperationPlan('switch', {
      writes: [
        ...planPrepareWrites(nextProject),
        { action: 'copy', path: path.join(nextProject.path, 'docker-compose.override.yml'), source: modeComposePath(nextProject, mode), exists: fs.existsSync(path.join(nextProject.path, 'docker-compose.override.yml')) },
        { action: 'update', path: path.join(nextProject.path, '.env'), exists: fs.existsSync(path.join(nextProject.path, '.env')) },
        { action: 'upsert', path: REGISTRY_PATH, exists: fs.existsSync(REGISTRY_PATH) },
      ],
      commands: [
        ...(options.stopFirst ? [['docker', 'compose', 'stop']] : []),
        ...(options.start ? [['docker', 'compose', 'up', '-d']] : []),
      ],
    });
  }

  if (options.stopFirst) {
    stopProject(project.id);
  }

  backupProject(nextProject, `switch-${mode}`);
  ensureModeFiles(nextProject);
  applyModeFiles(nextProject, mode, { ...options, host });
  updateRegistryProject(registry, nextProject);
  writeProjectManifest(nextProject.path, nextProject);

  if (options.start) {
    startProject(nextProject.id);
  }

  return nextProject;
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
  const serviceState = deriveServiceState(result.status, serviceSummary);
  const state = !modeStatus.matches && serviceState === 'running' ? 'partial' : serviceState;

  return {
    ...projectApiDetails(project),
    state,
    modeStatus,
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
    path: compactText(project.path, 500),
    activeMode: compactText(project.activeMode, 40),
    composeProject: compactText(project.composeProject, 120),
    appService: compactText(project.appService, 120),
    state,
    primaryUrl: selectPrimaryUrl(project),
    urls: compactUrlMap(project.urls),
    modeStatus: project.modeStatus ?? detectModeStatus(project),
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
  const network = spawnSync('docker', ['network', 'inspect', 'web'], { encoding: 'utf8' });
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
  const network = spawnSync('docker', ['network', 'inspect', 'web'], { encoding: 'utf8' });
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

function updateRegistryProject(registry, project) {
  const index = registry.projects.findIndex((item) => item.id === project.id);
  if (index >= 0) {
    registry.projects[index] = project;
  } else {
    registry.projects.push(project);
  }
  writeRegistry(registry);
}

function ensureModeFiles(project) {
  const modesDir = path.join(project.path, 'compose.modes');
  fs.mkdirSync(modesDir, { recursive: true });

  const traefikFile = path.join(modesDir, 'compose.traefik.yaml');
  const localhostFile = path.join(modesDir, 'compose.localhost.yaml');

  if (!fs.existsSync(traefikFile)) {
    fs.writeFileSync(traefikFile, generateTraefikCompose(project));
  }

  if (!fs.existsSync(localhostFile)) {
    fs.writeFileSync(localhostFile, generateLocalhostCompose(project));
  }
}

function applyModeFiles(project, mode, options = {}) {
  const modeConfig = project.modes?.[mode] ?? {};
  const composeSource = modeComposePath(project, mode);
  const composeTarget = path.join(project.path, 'docker-compose.override.yml');

  if (!fs.existsSync(composeSource)) {
    throw new Error(`Compose mode file does not exist: ${composeSource}`);
  }

  fs.copyFileSync(composeSource, composeTarget);
  applyEnv(project, mode, modeConfig.envTemplate, options);
}

function applyEnv(project, mode, envTemplate, options = {}) {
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
  const generated = mode === 'traefik'
    ? {
        APP_URL: `http://${host}`,
        APP_HOST: host,
        ASSET_URL: `http://${host}`,
        VITE_DEV_SERVER_URL: `http://${host}`,
        VITE_HMR_HOST: host,
        VITE_HMR_CLIENT_PORT: '80',
        VITE_HMR_PATH: '/vite-hmr',
        VITE_ORIGIN_HOST: host,
        VITE_ORIGIN_PROTOCOL: 'http',
        MAILPIT_HOST: mailHost,
      }
    : {
        APP_URL: localhostUrl,
        APP_HOST: 'localhost',
        APP_PORT: String(project.localhostPorts?.app ?? 8080),
        VITE_HMR_HOST: 'localhost',
        VITE_HMR_CLIENT_PORT: String(project.localhostPorts?.vite ?? project.vitePort),
        VITE_HMR_PATH: '/vite-hmr',
        VITE_ORIGIN_HOST: `localhost:${project.localhostPorts?.app ?? 8080}`,
        VITE_ORIGIN_PROTOCOL: 'http',
      };

  const next = {
    ...base,
    COMPOSE_PROJECT_NAME: project.composeProject,
    VITE_PORT: String(project.vitePort),
    ...generated,
    ...modeEnv,
    ...preserved,
  };

  writeEnv(envPath, next);
}

function modeComposePath(project, mode) {
  const modeConfig = project.modes?.[mode] ?? {};
  const configured = modeConfig.composeFile ?? modeConfig.compose ?? `compose.modes/compose.${mode}.yaml`;
  return resolveProjectFile(project, configured, `modes.${mode}.composeFile`);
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
  return runCommand('docker', ['compose', ...args], project.path, options);
}

function runCommand(command, args, cwd, options = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      FORCE_COLOR: '0',
    },
  });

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
  const result = spawnSync('docker', ['compose', '-f', composeFile, 'config', '--services'], {
    cwd: projectPath,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    return [];
  }

  return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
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
    path: project.path,
    composeProject: project.composeProject,
    appService: project.appService,
    webPort: project.webPort,
    vitePort: project.vitePort,
    activeMode: project.activeMode,
    urls: compactUrlMap(project.urls),
    localhostPorts: project.localhostPorts ?? {},
    demoUsers: (project.demoUsers ?? []).slice(0, 20).map((user) => ({
      email: compactText(user.email, 160),
      password: user.password ? '********' : '',
      hasPassword: Boolean(user.password),
      role: compactText(user.role ?? 'user', 80),
    })),
  };
}

function detectModeStatus(project) {
  const activeMode = project.activeMode ?? 'traefik';
  const overridePath = path.join(project.path, 'docker-compose.override.yml');
  const configuredPath = modeComposePath(project, activeMode);

  const result = {
    activeMode,
    overridePath,
    expectedPath: configuredPath,
    matches: false,
    detectedMode: null,
    reason: null,
  };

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

  const result = spawnSync('curl', curlArgs, {
    cwd: options.cwd ?? ROOT_DIR,
    encoding: 'utf8',
  });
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
    url: compactText(publisher.URL, 120),
    targetPort: publisher.TargetPort,
    publishedPort: publisher.PublishedPort,
    protocol: compactText(publisher.Protocol, 20),
  }));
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

function writeEnv(envPath, next) {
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

  fs.writeFileSync(envPath, `${output.join('\n').replace(/\n+$/u, '')}\n`);
}

function generateTraefikCompose(project) {
  const host = project.urls?.traefik?.replace(/^https?:\/\//, '') ?? `${project.id}.test`;
  const mailHost = project.urls?.mailpit?.replace(/^https?:\/\//, '') ?? `${project.id}-mail.test`;
  const router = project.id;
  const vitePort = project.vitePort ?? 5173;

  return `services:
  ${project.appService}:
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

function generateLocalhostCompose(project) {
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
