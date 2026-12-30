#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const repoRoot = path.resolve(import.meta.dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
const sourceWorkspace = path.join(repoRoot, 'examples', 'sample-workspace');
const keepWorkspace = process.argv.includes('--keep-workspace');
const requirePortal = process.argv.includes('--require-portal') || process.env.STACKDESK_DOGFOOD_REQUIRE_PORTAL === '1';
const portalPort = process.env.DEV_PORTAL_PORT ?? '7777';
const portalBase = new URL(process.env.STACKDESK_PORTAL_URL ?? `http://127.0.0.1:${portalPort}`);
const portalToken = process.env.STACKDESK_PORTAL_SMOKE_TOKEN ?? process.env.DEV_PORTAL_WRITE_TOKEN ?? '';
const allowExternalPortal = process.env.STACKDESK_PORTAL_SMOKE_ALLOW_EXTERNAL === '1'
  || process.env.STACKDESK_DOGFOOD_ALLOW_EXTERNAL_PORTAL === '1';
const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const workspaceRoot = fs.mkdtempSync(path.join(path.dirname(repoRoot), `stackdesk-dogfood-${suffix}-`));
const stateDir = path.join(workspaceRoot, '.dev-workspace');
const env = {
  ...process.env,
  DEV_WORKSPACE_ROOT: workspaceRoot,
  DEV_WORKSPACE_STATE_DIR: stateDir,
  DEV_PORTAL_HTTP_RESOLVE_HOST: '127.0.0.1',
  FORCE_COLOR: '0',
};
const projects = [
  {
    path: 'hello-web',
    id: `dogfood-${suffix}-hello-web`,
    name: 'Dogfood Hello Web',
    host: `dogfood-${suffix}-hello-web.localhost`,
    service: 'web',
    webPort: '80',
    healthPath: '/',
  },
  {
    path: 'node-health-api',
    id: `dogfood-${suffix}-node-health-api`,
    name: 'Dogfood Node Health API',
    host: `dogfood-${suffix}-node-health-api.localhost`,
    service: 'api',
    webPort: '3000',
    healthPath: '/health',
  },
];
const cleanupCandidates = [];
const evidence = {
  ok: false,
  workspaceRoot,
  stateDir,
  projects: [],
  portal: null,
};

try {
  log(`copying sample workspace to ${workspaceRoot}`);
  copyCleanWorkspace(sourceWorkspace, workspaceRoot);

  ensureTraefikNetwork();
  runDevctl(['init']);
  assertDiscovered({ registered: false });

  for (const project of projects) {
    runDevctl(['preview', project.path, '--mode', 'traefik', '--host', project.host, '--id', project.id, '--name', project.name, '--compose-project', project.id]);
  }

  for (const project of projects) {
    cleanupCandidates.push(project);
    runDevctl(['onboard', project.path, '--mode', 'traefik', '--start', '--host', project.host, '--id', project.id, '--name', project.name, '--compose-project', project.id]);
    assertTraefikMode(project);
    await assertHttp(project);
    const verify = JSON.parse(runDevctl(['verify', project.id]));
    if (!verify.some((check) => check.label === 'traefik' && check.ok)) {
      throw new Error(`Verification did not report a healthy Traefik URL for ${project.id}.`);
    }
    evidence.projects.push({
      id: project.id,
      host: project.host,
      service: project.service,
      directPortsPublished: false,
      traefikVerified: true,
    });
  }

  assertDiscovered({ registered: true, state: 'running' });
  evidence.discovered = true;

  evidence.portal = await checkPortal();
  if (requirePortal && !evidence.portal.ok) {
    throw new Error(`Portal check failed: ${evidence.portal.error}`);
  }

  evidence.ok = true;
  process.stdout.write(`${JSON.stringify(evidence, null, 2)}\n`);
} finally {
  for (const project of cleanupCandidates.reverse()) {
    cleanupProject(project);
  }
  if (!keepWorkspace) {
    fs.rmSync(workspaceRoot, { recursive: true, force: true });
  } else {
    log(`kept dogfood workspace at ${workspaceRoot}`);
  }
}

function copyCleanWorkspace(source, target) {
  const ignoredNames = new Set([
    '.dev-workspace',
    '.dev-workspace-test',
    '.state',
    'compose.modes',
    'dev.project.yaml',
    'docker-compose.override.yml',
  ]);
  fs.cpSync(source, target, {
    recursive: true,
    filter: (entryPath) => !ignoredNames.has(path.basename(entryPath)),
  });
}

function ensureTraefikNetwork() {
  const network = run('docker', ['network', 'inspect', 'web'], { allowFailure: true });
  if (network.status === 0) {
    return;
  }
  log('Docker network "web" is missing; attempting to start StackDesk Traefik.');
  runDevctl(['infra-up']);
}

function assertDiscovered({ registered, state }) {
  const found = JSON.parse(runDevctl(['discover'])).projects;
  for (const project of projects) {
    const entry = found.find((item) => item.relativePath === project.path);
    if (!entry) {
      throw new Error(`Discovery did not find ${project.path}.`);
    }
    if ((entry.registeredProjectId === project.id) !== registered || (state && entry.state !== state)) {
      throw new Error(`Discovery reported ${JSON.stringify(entry)} for ${project.id}.`);
    }
  }
}

function assertTraefikMode(project) {
  const projectPath = path.join(workspaceRoot, project.path);
  const config = YAML.parse(run('docker', [
    'compose',
    '-p',
    project.id,
    '-f',
    path.join(projectPath, 'compose.yaml'),
    '-f',
    path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'),
    'config',
  ], { cwd: projectPath }).stdout);
  const service = config.services?.[project.service];
  if (!service) {
    throw new Error(`Merged Compose config is missing service ${project.service}.`);
  }
  if ((service.ports ?? []).length > 0) {
    throw new Error(`Traefik mode still publishes direct host ports for ${project.id}.`);
  }
  if (!service.expose?.map(String).includes(project.webPort)) {
    throw new Error(`Traefik mode does not expose expected port ${project.webPort} for ${project.id}.`);
  }
  if (!config.networks?.web?.external) {
    throw new Error('Merged Compose config does not include external web network.');
  }
  if (!Object.hasOwn(service.networks ?? {}, 'web')) {
    throw new Error(`${project.id} is not attached to the web network.`);
  }
}

function cleanupProject(project) {
  const projectPath = path.join(workspaceRoot, project.path);
  run('docker', [
    'compose',
    '-p',
    project.id,
    '-f',
    path.join(projectPath, 'compose.yaml'),
    '-f',
    path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'),
    'down',
    '--remove-orphans',
  ], { cwd: projectPath, allowFailure: true });
}

async function assertHttp(project) {
  const url = `http://${project.host}${project.healthPath}`;
  await retry(`HTTP check for ${url}`, () => {
    const result = run('curl', [
      '-fsS',
      '--max-time',
      '5',
      '--connect-to',
      `${project.host}:80:127.0.0.1:80`,
      url,
    ], { allowFailure: true });
    return result.status === 0;
  });
}

async function checkPortal() {
  const overviewUrl = new URL('/api/overview', portalBase).href;
  const result = run('curl', ['-fsS', '--max-time', '5', ...portalCurlAuthArgs(), overviewUrl], { allowFailure: true });
  if (result.status !== 0) {
    return {
      ok: false,
      url: overviewUrl,
      error: compact(result.stderr || result.stdout),
    };
  }

  try {
    const overview = JSON.parse(result.stdout);
    const portal = overview.system?.portal;
    const issues = [];

    if (portal?.id !== 'dev-portal') {
      issues.push('portal id is not dev-portal');
    }
    if (portal?.name !== 'StackDesk') {
      issues.push('portal name is not StackDesk');
    }
    if (!allowExternalPortal && portal?.packageName !== packageJson.name) {
      issues.push(`portal packageName is ${JSON.stringify(portal?.packageName)}, expected ${packageJson.name}`);
    }
    if (!allowExternalPortal && portal?.version !== packageJson.version) {
      issues.push(`portal version is ${JSON.stringify(portal?.version)}, expected ${packageJson.version}`);
    }

    if (issues.length > 0) {
      return {
        ok: false,
        url: overviewUrl,
        error: issues.join('; '),
      };
    }

    const favicon = run('curl', ['-fsSI', '--max-time', '5', new URL('/favicon.svg', portalBase).href], { allowFailure: true });
    if (favicon.status !== 0) {
      return {
        ok: false,
        url: overviewUrl,
        error: compact(favicon.stderr || favicon.stdout),
      };
    }

    return {
      ok: true,
      url: overviewUrl,
      externalPortalAllowed: allowExternalPortal,
      version: portal?.version ?? null,
    };
  } catch (error) {
    return {
      ok: false,
      url: overviewUrl,
      error: error.message,
    };
  }
}

function portalCurlAuthArgs() {
  return portalToken ? ['-H', `Authorization: Bearer ${portalToken}`] : [];
}

async function retry(label, check, attempts = 30) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (check()) {
      return;
    }
    if (attempt === attempts) {
      throw new Error(`${label} did not pass after ${attempts} attempts.`);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 1000);
    });
  }
}

function runDevctl(args, options = {}) {
  return run(path.join(repoRoot, 'devctl'), args, { ...options, cwd: repoRoot, env }).stdout;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? repoRoot,
    env: options.env ?? env,
    encoding: 'utf8',
  });
  const status = typeof result.status === 'number' ? result.status : 1;
  if (status !== 0 && !options.allowFailure) {
    throw new Error([
      `Command failed: ${command} ${args.join(' ')}`,
      compact(result.stdout),
      compact(result.stderr),
      result.error?.message,
    ].filter(Boolean).join('\n'));
  }
  return {
    status,
    stdout: result.stdout ?? '',
    stderr: result.stderr || result.error?.message || '',
  };
}

function log(message) {
  process.stderr.write(`[dogfood] ${message}\n`);
}

function compact(value) {
  return String(value ?? '').trim().slice(0, 1000);
}
