#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const args = new Set(process.argv.slice(2));

if (args.has('--help') || args.has('-h')) {
  process.stdout.write(`StackDesk Docker image smoke

Usage:
  node scripts/docker-image-smoke.mjs [--keep-image] [--keep-container]

Environment:
  STACKDESK_IMAGE              Image tag to build. Defaults to stackdesk:smoke-<timestamp>.
  STACKDESK_IMAGE_KEEP=1       Keep the built image.
  STACKDESK_IMAGE_DELETE=1     Delete an explicitly provided STACKDESK_IMAGE tag after the smoke.
  STACKDESK_CONTAINER_KEEP=1   Keep the smoke container.

The smoke builds the root Dockerfile, starts the image without mounting the
source checkout, verifies the portal API and public assets, then removes the
temporary container and image by default.
`);
  process.exit(0);
}

const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
const timestamp = new Date().toISOString().replaceAll(':', '').replace(/\.\d{3}Z$/u, 'Z');
const revision = commandText('git', ['rev-parse', 'HEAD']) || 'unknown';
const explicitImage = Boolean(process.env.STACKDESK_IMAGE);
const image = process.env.STACKDESK_IMAGE ?? `stackdesk:smoke-${slug(timestamp)}`;
const containerName = `stackdesk-image-smoke-${slug(timestamp)}`;
const proxyContainerName = `stackdesk-image-smoke-proxy-${slug(timestamp)}`;
const networkName = `stackdesk-image-smoke-${slug(timestamp)}`;
const smokeToken = crypto.randomBytes(32).toString('base64url');
const keepImage = args.has('--keep-image')
  || process.env.STACKDESK_IMAGE_KEEP === '1'
  || (explicitImage && process.env.STACKDESK_IMAGE_DELETE !== '1');
const keepContainer = args.has('--keep-container') || process.env.STACKDESK_CONTAINER_KEEP === '1';
const workspaceParent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-image-smoke-')));
const workspaceRoot = path.join(workspaceParent, 'workspace');
const projectPath = path.join(workspaceRoot, 'hello-web');
const projectId = `image-smoke-${slug(timestamp)}-web`;
const composeProject = projectId;
let hostPort = null;
let appPort = null;
let imageBuilt = false;
let containerStarted = false;
let proxyStarted = false;
let networkCreated = false;
let projectStarted = false;
let ok = false;

try {
  fs.mkdirSync(workspaceRoot, { recursive: true });
  if (process.platform !== 'win32') {
    fs.chmodSync(workspaceRoot, 0o777);
  }

  hostPort = await freePort();
  appPort = await freePort();
  writeSmokeProject(projectPath, appPort);

  run('docker', [
    'build',
    '--pull=false',
    '--build-arg',
    `STACKDESK_VERSION=${packageJson.version}`,
    '--build-arg',
    `STACKDESK_REVISION=${revision}`,
    '--build-arg',
    `STACKDESK_CREATED=${new Date().toISOString()}`,
    '-t',
    image,
    '.',
  ], { cwd: repoRoot });
  imageBuilt = true;

  run('docker', ['network', 'create', networkName], { cwd: repoRoot });
  networkCreated = true;

  const socketPath = '/var/run/docker.sock';
  const dockerSocketMounted = fs.existsSync(socketPath);
  if (dockerSocketMounted) {
    const socketGroups = new Set([String(fs.statSync(socketPath).gid), '0']);
    const proxyRunArgs = [
      'run',
      '-d',
      '--name',
      proxyContainerName,
      '--read-only',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges:true',
      '--tmpfs',
      '/tmp',
      '--network',
      networkName,
      '-e',
      'HOST=0.0.0.0',
      '-e',
      'PORT=2375',
      '-v',
      `${socketPath}:${socketPath}:ro`,
    ];
    for (const groupId of socketGroups) {
      proxyRunArgs.push('--group-add', groupId);
    }
    proxyRunArgs.push(image, 'node', '/app/scripts/docker-socket-proxy.mjs');
    run('docker', proxyRunArgs, { cwd: repoRoot });
    proxyStarted = true;
  }

  const runArgs = [
    'run',
    '-d',
    '--name',
    containerName,
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '--tmpfs',
    '/tmp',
    '-p',
    `127.0.0.1:${hostPort}:7777`,
    '-e',
    'HOST=0.0.0.0',
    '-e',
    'PORT=7777',
    '-e',
    `DEV_WORKSPACE_ROOT=${workspaceRoot}`,
    '-e',
    `DEV_WORKSPACE_STATE_DIR=${path.join(workspaceRoot, '.dev-workspace')}`,
    '-e',
    `PUBLIC_FALLBACK_URL=http://127.0.0.1:${hostPort}`,
    '-e',
    `DEV_PORTAL_WRITE_TOKEN=${smokeToken}`,
    '--network',
    networkName,
    '-v',
    `${workspaceRoot}:${workspaceRoot}`,
  ];

  if (dockerSocketMounted) {
    runArgs.push('-e', `DOCKER_HOST=tcp://${proxyContainerName}:2375`);
  }
  runArgs.push(image);

  run('docker', runArgs, { cwd: repoRoot });
  containerStarted = true;

  const portalAuth = { Authorization: `Bearer ${smokeToken}` };
  const system = await retryJson(`http://127.0.0.1:${hostPort}/api/system`, { headers: portalAuth });
  const overview = await retryJson(`http://127.0.0.1:${hostPort}/api/overview`, { headers: portalAuth });
  const favicon = await fetch(`http://127.0.0.1:${hostPort}/favicon.svg`);
  if (!favicon.ok) {
    throw new Error(`favicon check failed: HTTP ${favicon.status}`);
  }

  assertEqual(system.portal?.packageName, packageJson.name, 'portal package name');
  assertEqual(system.portal?.version, packageJson.version, 'portal version');
  assertEqual(overview.system?.registry?.projectCount, 0, 'empty registry project count');
  assertEqual(overview.system?.portal?.state, 'running', 'portal state');

  const doctor = await retryJson(`http://127.0.0.1:${hostPort}/api/doctor`, { headers: portalAuth });
  if (!doctor.ok) {
    throw new Error(`portal doctor failed: ${JSON.stringify(doctor.nextActions ?? doctor.summary)}`);
  }
  assertDoctorCheck(doctor, 'docker-daemon');
  assertDoctorCheck(doctor, 'docker-compose');

  run('docker', ['exec', containerName, '/app/devctl', 'init']);
  projectStarted = true;
  run('docker', [
    'exec',
    containerName,
    '/app/devctl',
    'onboard',
    projectPath,
    '--mode',
    'localhost',
    '--start',
    '--id',
    projectId,
    '--name',
    'Image Smoke Web',
    '--app-port',
    String(appPort),
    '--compose-project',
    composeProject,
  ]);
  const projectStatus = JSON.parse(run('docker', ['exec', containerName, '/app/devctl', 'status', projectId]));
  assertEqual(projectStatus.state, 'running', 'managed project state');
  await retryText(`http://127.0.0.1:${appPort}`);

  ok = true;
  process.stdout.write(`${JSON.stringify({
    ok: true,
    image,
    containerName,
    hostPort,
    packageName: system.portal?.packageName,
    version: system.portal?.version,
    dockerSocketMounted,
    dockerProxy: proxyStarted,
    sourceMounted: false,
    samePathWorkspaceMount: true,
    managedProject: {
      id: projectId,
      composeProject,
      state: projectStatus.state,
      appPort,
    },
    workspaceRoot,
  }, null, 2)}\n`);
} finally {
  if (projectStarted) {
    cleanupSmokeProject();
  }
  if (containerStarted && !keepContainer) {
    run('docker', ['rm', '-f', containerName], { allowFailure: true });
  }
  if (proxyStarted && !keepContainer) {
    run('docker', ['rm', '-f', proxyContainerName], { allowFailure: true });
  }
  if (networkCreated && !keepContainer) {
    run('docker', ['network', 'rm', networkName], { allowFailure: true });
  }
  cleanupWorkspace();
  if (!keepImage) {
    run('docker', ['image', 'rm', image], { allowFailure: true });
  }
}

if (!ok) {
  process.exit(1);
}

async function retryJson(url, options = {}) {
  const attempts = options.attempts ?? 30;
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: options.headers ?? {} });
      if (response.ok) {
        return await response.json();
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 1000);
    });
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message ?? 'unknown error'}`);
}

async function retryText(url, attempts = 60) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return await response.text();
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 1000);
    });
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message ?? 'unknown error'}`);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label} mismatch: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function assertDoctorCheck(report, id) {
  const check = report.checks?.find((entry) => entry.id === id);
  if (!check?.ok) {
    throw new Error(`doctor check failed: ${id}`);
  }
}

function writeSmokeProject(target, port) {
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, '.env'), `APP_PORT=${port}\n`);
  fs.writeFileSync(path.join(target, 'compose.yaml'), [
    'services:',
    '  web:',
    '    image: nginx:alpine',
    '    ports:',
    '      - "${APP_PORT:-8080}:80"',
    '',
  ].join('\n'));
  if (process.platform !== 'win32') {
    fs.chmodSync(target, 0o777);
  }
}

function cleanupSmokeProject() {
  const composeArgs = [
    'compose',
    '-p',
    composeProject,
    '-f',
    path.join(projectPath, 'compose.yaml'),
  ];
  const modeFile = path.join(projectPath, 'compose.modes', 'compose.localhost.yaml');
  if (fs.existsSync(modeFile)) {
    composeArgs.push('-f', modeFile);
  }
  composeArgs.push(
    'down',
    '--remove-orphans',
  );
  run('docker', composeArgs, { cwd: projectPath, allowFailure: true });
}

function cleanupWorkspace() {
  if (!fs.existsSync(workspaceParent)) {
    return;
  }
  if (imageBuilt) {
    run('docker', [
      'run',
      '--rm',
      '--user',
      '0',
      '-v',
      `${workspaceParent}:${workspaceParent}`,
      '--entrypoint',
      '/bin/rm',
      image,
      '-rf',
      workspaceRoot,
    ], { allowFailure: true });
  }
  fs.rmSync(workspaceParent, { recursive: true, force: true });
}

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd: options.cwd ?? repoRoot,
    env: minimalEnv(),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 32,
  });
  const status = typeof result.status === 'number' ? result.status : 1;
  if (status !== 0 && !options.allowFailure) {
    throw new Error([
      `Command failed: ${command} ${commandArgs.join(' ')}`,
      compact(result.stdout),
      compact(result.stderr || result.error?.message),
    ].filter(Boolean).join('\n'));
  }
  return result.stdout ?? '';
}

function commandText(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    cwd: repoRoot,
    env: minimalEnv(),
    encoding: 'utf8',
  });
  return result.status === 0 ? result.stdout.trim() : null;
}

function minimalEnv() {
  return Object.fromEntries([
    'PATH',
    'HOME',
    'USER',
    'LOGNAME',
    'TMPDIR',
    'DOCKER_HOST',
    'DOCKER_CONTEXT',
    'DOCKER_CONFIG',
    'HTTP_PROXY',
    'HTTPS_PROXY',
    'NO_PROXY',
    'http_proxy',
    'https_proxy',
    'no_proxy',
    'SSL_CERT_FILE',
    'NODE_EXTRA_CA_CERTS',
  ].filter((key) => process.env[key] !== undefined)
    .map((key) => [key, process.env[key]]));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === 'object') {
          resolve(address.port);
          return;
        }
        reject(new Error('Could not allocate a free local port.'));
      });
    });
  });
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '').slice(0, 48);
}

function compact(value) {
  return String(value ?? '').trim().slice(0, 4000);
}
