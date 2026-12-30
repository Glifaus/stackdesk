import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import YAML from 'yaml';
import {
  analyzeProjectWithAi,
  createRecordingCommandRunner,
  doctorWorkspace,
  infraDown,
  portalDown,
  portalUp,
  resetCommandRunnerForTests,
  scanProject as scanProjectCore,
  setCommandRunnerForTests,
  stackdeskDown,
  stackdeskUp,
} from '../_dev/lib/devctl-core.mjs';
import { createProcessCommandRunner, normalizeCommandResult } from '../_dev/lib/command-runner.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..');
const devctl = path.join(repoRoot, 'devctl');

function runDevctl(args, options = {}) {
  return execFileSync(devctl, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      DEV_WORKSPACE_ROOT: options.workspaceRoot ?? repoRoot,
      DEV_WORKSPACE_STATE_DIR: options.stateDir ?? path.join(options.workspaceRoot ?? repoRoot, '.dev-workspace-test'),
      FORCE_COLOR: '0',
      ...(options.env ?? {}),
    },
  });
}

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dev-workspace-portal-'));
}

function copyGenericFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'generic-compose');
  const target = path.join(workspace, 'generic-compose');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function copyLaravelSailFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'laravel-sail');
  const target = path.join(workspace, 'laravel-sail');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function copyMultiServiceFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'multi-service');
  const target = path.join(workspace, 'multi-service');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function copyNodeViteFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'node-vite');
  const target = path.join(workspace, 'node-vite');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function copyNodeApiFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'node-api');
  const target = path.join(workspace, 'node-api');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function copyPythonApiFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'python-api');
  const target = path.join(workspace, 'python-api');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function copyGoApiFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'go-api');
  const target = path.join(workspace, 'go-api');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function createMisconfiguredFixture(workspace) {
  const source = path.join(repoRoot, 'examples', 'fixtures', 'misconfigured');
  const target = path.join(workspace, 'misconfigured');
  fs.cpSync(source, target, { recursive: true });
  return target;
}

function createLegacyRegistry(workspace, projects) {
  const legacyDir = path.join(workspace, '_dev');
  fs.mkdirSync(legacyDir, { recursive: true });
  fs.writeFileSync(path.join(legacyDir, 'projects.yaml'), JSON.stringify({
    root: workspace,
    projects,
  }, null, 2));
}

function legacyGenericProject(workspace, overrides = {}) {
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(path.join(projectPath, 'compose.modes'), { recursive: true });
  fs.writeFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'services:\n  web:\n    expose:\n      - "80"\n');
  return {
    id: 'legacy-app',
    name: 'Legacy App',
    type: 'docker-compose',
    path: projectPath,
    composeProject: 'legacy-app',
    appService: 'web',
    activeMode: 'traefik',
    webPort: 80,
    urls: {
      traefik: 'http://legacy-app.test',
      localhost: 'http://localhost:8080',
    },
    modes: {
      traefik: {
        compose: 'compose.modes/compose.traefik.yaml',
      },
    },
    demoUsers: [{
      email: 'demo@example.com',
      password: 'super-secret-password',
      role: 'Demo',
    }],
    ...overrides,
  };
}

function runDevctlResult(args, options = {}) {
  const workspaceRoot = options.workspaceRoot ?? repoRoot;
  return spawnSync(devctl, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      ...(options.env ?? {}),
      DEV_WORKSPACE_ROOT: workspaceRoot,
      DEV_WORKSPACE_STATE_DIR: options.stateDir ?? path.join(workspaceRoot, '.dev-workspace-test'),
      FORCE_COLOR: '0',
    },
  });
}

function composeConfig(projectPath, composeProject, files) {
  const args = [
    'compose',
    '-p',
    composeProject,
    ...files.flatMap((file) => ['-f', file]),
    'config',
  ];
  const output = execFileSync('docker', args, {
    cwd: projectPath,
    encoding: 'utf8',
    env: {
      ...process.env,
      FORCE_COLOR: '0',
    },
  });

  return YAML.parse(output);
}

function servicePorts(config, serviceName) {
  return config.services?.[serviceName]?.ports ?? [];
}

function serviceExpose(config, serviceName) {
  return (config.services?.[serviceName]?.expose ?? []).map(String);
}

function normalizedPublishedPorts(ports) {
  return ports
    .map((port) => ({
      published: Number(port.published),
      target: Number(port.target),
      protocol: port.protocol ?? 'tcp',
    }))
    .sort((left, right) => left.target - right.target || left.published - right.published || left.protocol.localeCompare(right.protocol));
}

function expectedPublishedPorts(ports) {
  return ports
    .map((port) => ({
      published: port.published,
      target: port.target,
      protocol: port.protocol ?? 'tcp',
    }))
    .sort((left, right) => left.target - right.target || left.published - right.published || left.protocol.localeCompare(right.protocol));
}

async function importCoreForWorkspace(workspace, stateDir = path.join(workspace, '.state')) {
  const previousRoot = process.env.DEV_WORKSPACE_ROOT;
  const previousState = process.env.DEV_WORKSPACE_STATE_DIR;
  process.env.DEV_WORKSPACE_ROOT = workspace;
  process.env.DEV_WORKSPACE_STATE_DIR = stateDir;
  try {
    return await import(`../_dev/lib/devctl-core.mjs?workspace=${Date.now()}-${Math.random()}`);
  } finally {
    restoreEnv('DEV_WORKSPACE_ROOT', previousRoot);
    restoreEnv('DEV_WORKSPACE_STATE_DIR', previousState);
  }
}

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test('registry starts empty in a fresh workspace', () => {
  const workspace = tempWorkspace();
  const output = runDevctl(['registry'], { workspaceRoot: workspace });
  const registry = JSON.parse(output);

  assert.equal(registry.root, workspace);
  assert.deepEqual(registry.projects, []);
});

test('help works as a first-class CLI entry point', () => {
  const globalHelp = runDevctl(['--help']);
  const noArgsHelp = runDevctl([]);
  const helpCommand = runDevctl(['help']);

  assert.match(globalHelp, /StackDesk devctl/);
  assert.match(globalHelp, /Commands:/);
  assert.match(globalHelp, /onboard/);
  assert.match(globalHelp, /registry/);
  assert.match(globalHelp, /Safety:/);
  assert.match(noArgsHelp, /StackDesk devctl/);
  assert.equal(helpCommand, globalHelp);
});

test('mcp-opencode-config preserves equals signs in inline workspace paths', () => {
  const output = execFileSync(path.join(repoRoot, 'stackdesk'), [
    'mcp-opencode-config', 'user@host', '--remote-path', '/opt/stackdesk', '--workspace=/srv/a=b=c',
  ], { encoding: 'utf8' });

  const remoteCommand = JSON.parse(output).mcp['stackdesk-vps'].command.at(-1);
  assert.match(remoteCommand, /DEV_WORKSPACE_ROOT=\/srv\/a=b=c /);
});

test('tls status exposes local HTTPS readiness metadata', () => {
  const workspace = tempWorkspace();
  const output = JSON.parse(runDevctl(['tls', 'status'], { workspaceRoot: workspace }));

  assert.equal(output.enabled, true);
  assert.equal(output.websecurePort, 443);
  assert.equal(output.cleanPadlockRequiresTrust, true);
  assert.equal(output.trustCommand, './devctl tls trust');
  assert.equal(output.untrustCommand, './devctl tls untrust');
  assert.equal(typeof output.trustStore.supported, 'boolean');
  assert.match(output.urls.portal, /^https:\/\//u);
  assert.match(output.urls.dashboard, /^https:\/\//u);
});

test('tls trust dry-run is explicit and reversible', () => {
  const workspace = tempWorkspace();
  const trust = JSON.parse(runDevctl(['tls', 'trust', '--dry-run'], { workspaceRoot: workspace }));
  const untrust = JSON.parse(runDevctl(['tls', 'untrust', '--dry-run'], { workspaceRoot: workspace }));

  assert.equal(trust.command, 'tls-trust');
  assert.equal(trust.dryRun, true);
  assert.equal(trust.trust.action, 'trust');
  assert.equal(trust.trust.certFile.endsWith('.crt'), true);
  assert.ok(Array.isArray(trust.trust.commands));
  assert.equal(typeof trust.note, 'string');
  assert.equal(untrust.command, 'tls-untrust');
  assert.equal(untrust.dryRun, true);
  assert.equal(untrust.trust.action, 'untrust');
  assert.ok(Array.isArray(untrust.trust.commands));
});

test('tls init dry-run includes explicit local hosts for browser-compatible SANs', () => {
  const workspace = tempWorkspace();
  const output = JSON.parse(runDevctl(['tls', 'init', '--dry-run'], { workspaceRoot: workspace }));

  assert.equal(output.command, 'tls-init');
  assert.equal(output.dryRun, true);
  assert.equal(typeof output.certificateCoversNames, 'boolean');
  assert.ok(output.names.dns.includes('stackdesk.test'));
  assert.ok(output.names.dns.includes('traefik.test'));
  assert.ok(output.names.ip.includes('127.0.0.1'));
});

test('tls trust refreshes stale server cert without rotating an existing root CA', () => {
  const workspace = tempWorkspace();
  const tlsDir = path.join(workspace, '.stackdesk-test-tls');
  fs.mkdirSync(tlsDir, { recursive: true });
  fs.writeFileSync(path.join(tlsDir, 'stackdesk-local-root-ca.crt'), 'existing root');
  fs.writeFileSync(path.join(tlsDir, 'stackdesk-local-root-ca.key'), 'existing root key');
  fs.writeFileSync(path.join(tlsDir, 'stackdesk-local.crt'), 'stale leaf');
  fs.writeFileSync(path.join(tlsDir, 'stackdesk-local.key'), 'stale leaf key');

  const output = JSON.parse(runDevctl(['tls', 'trust', '--dry-run'], {
    workspaceRoot: workspace,
    env: {
      STACKDESK_TRAEFIK_CERTS_DIR: tlsDir,
      STACKDESK_TRAEFIK_TLS_DYNAMIC_FILE: path.join(tlsDir, 'tls-local.yaml'),
    },
  }));

  const commands = output.init.commands.map((command) => command.join(' '));
  assert.equal(output.command, 'tls-trust');
  assert.equal(output.init.rootCertificateGenerated, false);
  assert.ok(commands.some((command) => command.includes('openssl req -new')));
  assert.ok(commands.some((command) => command.includes('openssl x509 -req')));
  assert.equal(commands.some((command) => command.includes('openssl req -x509')), false);
});

test('command help works from help topic and command flag', () => {
  const switchHelp = runDevctl(['help', 'switch']);
  const scanHelp = runDevctl(['scan', '--help']);
  const statusHelp = runDevctl(['status', '--help']);
  const logsHelp = runDevctl(['logs', '--help']);
  const onboardHelp = runDevctl(['onboard', '--help']);
  const tlsHelp = runDevctl(['help', 'tls']);

  assert.match(switchHelp, /Switch a registered project between Traefik and localhost modes/);
  assert.match(switchHelp, /--mode <mode>/);
  assert.match(scanHelp, /Inspect a project path without writing files/);
  assert.match(scanHelp, /\.\/devctl scan <path>/);
  assert.match(statusHelp, /\.\/devctl status \[id\]/);
  assert.match(logsHelp, /--service <name>/);
  assert.match(logsHelp, /--tail <lines>/);
  assert.match(onboardHelp, /--dry-run/);
  assert.match(onboardHelp, /--host <host>/);
  assert.match(tlsHelp, /tls trust/);
  assert.match(tlsHelp, /tls untrust/);
});

test('command runner treats spawn errors and timeouts as failed results', () => {
  const error = new Error('spawnSync ETIMEDOUT');
  const result = normalizeCommandResult({ status: null, stdout: '', stderr: '', error, signal: 'SIGTERM' });

  assert.equal(result.status, 1);
  assert.equal(result.signal, 'SIGTERM');
  assert.equal(result.stderr, 'spawnSync ETIMEDOUT');
});

test('command runner falls back to the default timeout for non-integer values', () => {
  const runner = createProcessCommandRunner();
  for (const timeout of ['30s', '50abc']) {
    const result = runner.run({
      command: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 300)'],
      timeout,
    });

    assert.equal(result.signal, null, `timeout ${timeout} should not kill the command`);
    assert.equal(result.status, 0);
  }
});

test('infra and portal controls expose non-destructive dry-run plans', () => {
  const infraStop = infraDown({ dryRun: true });
  const portalStart = portalUp({ dryRun: true });
  const portalStop = portalDown({ dryRun: true });
  const stackStop = stackdeskDown({ dryRun: true });

  assert.deepEqual(infraStop.commands.at(-1).slice(-1), ['down']);
  assert.equal(infraStop.commands.flat().includes('--volumes'), false);
  assert.deepEqual(portalStart.commands.at(-1).slice(-3), ['up', '-d', '--build']);
  assert.deepEqual(portalStop.commands.at(-1).slice(-1), ['down']);
  assert.equal(portalStop.commands.flat().includes('--volumes'), false);
  assert.equal(stackStop.commands[0].some((item) => item.endsWith('dev-portal/compose.yaml')), true);
  assert.equal(stackStop.commands[1].some((item) => item.endsWith('_infra/traefik/compose.yaml')), true);
});

test('stackdesk up starts infra before the portal', () => {
  const traefikCompose = path.join(repoRoot, '_infra', 'traefik', 'compose.yaml');
  const portalCompose = path.join(repoRoot, 'dev-portal', 'compose.yaml');
  const runner = createRecordingCommandRunner([
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0 },
    {
      command: 'docker',
      args: ['compose', '-p', 'stackdesk-traefik', '-f', traefikCompose, 'up', '-d'],
      status: 0,
      stdout: 'traefik started\n',
    },
    {
      command: 'docker',
      args: ['compose', '-p', 'stackdesk', '-f', portalCompose, 'up', '-d', '--build'],
      status: 0,
      stdout: 'portal started\n',
    },
  ]);

  setCommandRunnerForTests(runner);
  try {
    const result = stackdeskUp();

    assert.equal(result.status, 0);
    assert.deepEqual(result.steps.map((step) => step.name), ['infra-up', 'portal-up']);
    assert.match(result.stdout, /traefik started/);
    assert.match(result.stdout, /portal started/);
    assert.deepEqual(runner.calls.map((call) => call.args.at(-1)), ['web', '-d', '--build']);
  } finally {
    resetCommandRunnerForTests();
  }
});

test('unknown command points users back to help', () => {
  const result = runDevctlResult(['not-a-command']);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unknown command: not-a-command/);
  assert.match(result.stderr, /Run \.\/devctl --help to see commands/);
});

test('status handles an empty workspace', () => {
  const workspace = tempWorkspace();
  const output = runDevctl(['status'], { workspaceRoot: workspace });

  assert.deepEqual(JSON.parse(output), []);
});

test('scan detects a generic compose fixture', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'generic-compose');
  const output = runDevctl(['scan', fixture], { workspaceRoot: repoRoot });
  const scan = JSON.parse(output);

  assert.equal(scan.type, 'docker-compose');
  assert.equal(scan.recipe, 'generic-compose');
  assert.ok(scan.confidence >= 0.8);
  assert.ok(scan.capabilities.includes('traefik'));
  assert.equal(scan.composeFile, 'compose.yaml');
  assert.equal(scan.appService, 'web');
  assert.equal(scan.hasEnv, true);
  assert.equal(scan.needsReview, false);
});

test('scan detects a multi-service fixture and routes only the app service', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'multi-service');
  const output = runDevctl(['scan', fixture], { workspaceRoot: repoRoot });
  const scan = JSON.parse(output);

  assert.equal(scan.type, 'docker-compose');
  assert.equal(scan.recipe, 'generic-compose');
  assert.equal(scan.composeFile, 'compose.yaml');
  assert.deepEqual([...scan.composeServices].sort(), ['app', 'db', 'worker']);
  assert.equal(scan.appService, 'app');
  assert.equal(scan.detectedPorts.app.host, 8090);
  assert.equal(scan.detectedPorts.app.container, 80);
  assert.ok(scan.capabilities.includes('traefik'));
  assert.equal(scan.needsReview, false);
});

test('scan detects a node vite fixture', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'node-vite');
  const output = runDevctl(['scan', fixture], { workspaceRoot: repoRoot });
  const scan = JSON.parse(output);

  assert.equal(scan.type, 'node-vite');
  assert.equal(scan.recipe, 'node-vite');
  assert.equal(scan.composeFile, 'compose.yaml');
  assert.equal(scan.appService, 'app');
  assert.equal(scan.hasVite, true);
  assert.ok(scan.confidence >= 0.9);
  assert.ok(scan.capabilities.includes('vite'));
  assert.ok(scan.capabilities.includes('hmr'));
  assert.equal(scan.needsReview, false);
});

test('scan detects a node api fixture and prefers api service over db', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'node-api');
  const output = runDevctl(['scan', fixture], { workspaceRoot: repoRoot });
  const scan = JSON.parse(output);

  assert.equal(scan.type, 'node-api');
  assert.equal(scan.recipe, 'node-api');
  assert.equal(scan.composeFile, 'compose.yaml');
  assert.equal(scan.appService, 'api');
  assert.equal(scan.hasNodeApi, true);
  assert.ok(scan.confidence >= 0.9);
  assert.ok(scan.capabilities.includes('api'));
  assert.equal(scan.needsReview, false);
});

test('ai analyze summarizes project scripts without executing them', () => {
  const workspace = tempWorkspace();
  const projectPath = copyNodeApiFixture(workspace);
  fs.writeFileSync(path.join(projectPath, 'setup.sh'), [
    '#!/usr/bin/env sh',
    'docker compose up -d',
    'php artisan migrate:fresh --seed',
  ].join('\n'));

  const output = JSON.parse(runDevctl(['ai', 'analyze', projectPath], { workspaceRoot: workspace }));

  assert.equal(output.command, 'ai-analyze');
  assert.equal(output.provider, 'local-rule-engine');
  assert.equal(output.privacy.sendsProjectFiles, false);
  assert.ok(output.scripts.some((script) => script.file === 'setup.sh' && script.risk === 'danger'));
  assert.ok(output.risks.some((risk) => risk.severity === 'danger'));
});

test('ai openai provider sends redacted context and preserves local findings', async () => {
  const projectPath = path.join(repoRoot, `.tmp-ai-openai-${Date.now()}`);
  let capturedRequest = null;
  fs.cpSync(path.join(repoRoot, 'examples', 'fixtures', 'node-api'), projectPath, { recursive: true });
  fs.writeFileSync(path.join(projectPath, 'setup.sh'), [
    '#!/usr/bin/env sh',
    'curl -H "Authorization: Bearer secret-token-value" https://user:password@example.test/install --api-key hidden-value',
  ].join('\n'));

  try {
    const output = await analyzeProjectWithAi(projectPath, {
      provider: 'openai',
      model: 'gpt-test',
      openAiApiKey: 'sk-test-secret',
      openAiFetch: async (url, request) => {
        capturedRequest = { url, request };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'resp_test',
            output_text: JSON.stringify({
              summary: 'Proyecto Node API listo para revisar con contexto redactado.',
              confidence: 91,
              risks: [{ severity: 'info', title: 'Contexto limitado', detail: 'No se enviaron archivos fuente.' }],
              recommendations: [{ tone: 'running', title: 'Usar Traefik', detail: 'Preparar el modo Traefik como ruta principal.' }],
              questions: [],
              nextActions: ['Ejecutar preview en modo Traefik.'],
            }),
            usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
          }),
        };
      },
    });

    const bodyText = capturedRequest.request.body;
    const requestBody = JSON.parse(bodyText);

    assert.equal(capturedRequest.url, 'https://api.openai.com/v1/responses');
    assert.equal(requestBody.model, 'gpt-test');
    assert.equal(requestBody.max_output_tokens, 3200);
    assert.equal(output.provider, 'openai');
    assert.equal(output.remote.ok, true);
    assert.equal(output.privacy.sendsProjectFiles, false);
    assert.equal(output.privacy.sendsRedactedContext, true);
    assert.equal(bodyText.includes('sk-test-secret'), false);
    assert.equal(bodyText.includes('secret-token-value'), false);
    assert.equal(bodyText.includes('user:password'), false);
    assert.equal(bodyText.includes('hidden-value'), false);
    assert.equal(bodyText.includes(projectPath), false);
    assert.ok(output.risks.some((risk) => risk.title === 'Contexto limitado'));
    assert.ok(output.recommendations.some((item) => item.title === 'Usar Traefik'));
  } finally {
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('ai openai provider does not read project env keys unless explicitly allowed', async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousProvider = process.env.STACKDESK_AI_PROVIDER;
  const projectPath = path.join(repoRoot, `.tmp-ai-env-key-${Date.now()}`);
  let called = false;

  delete process.env.OPENAI_API_KEY;
  delete process.env.STACKDESK_AI_PROVIDER;
  fs.cpSync(path.join(repoRoot, 'examples', 'fixtures', 'node-api'), projectPath, { recursive: true });
  fs.writeFileSync(path.join(projectPath, '.env'), [
    'OPENAI_API_KEY=sk-project-secret',
    'APP_PORT=4123',
  ].join('\n'));

  try {
    const output = await analyzeProjectWithAi(projectPath, {
      provider: 'openai',
      openAiFetch: async () => {
        called = true;
        throw new Error('fetch should not be called');
      },
    });

    assert.equal(called, false);
    assert.equal(output.provider, 'local-rule-engine');
    assert.equal(output.remote.ok, false);
    assert.equal(output.remote.error.includes('API key'), true);
  } finally {
    restoreEnv('OPENAI_API_KEY', previousKey);
    restoreEnv('STACKDESK_AI_PROVIDER', previousProvider);
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('scan detects a Laravel Sail fixture with Vite and Mailpit ports', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'laravel-sail');
  const output = runDevctl(['scan', fixture], { workspaceRoot: repoRoot });
  const scan = JSON.parse(output);

  assert.equal(scan.type, 'laravel-sail');
  assert.equal(scan.recipe, 'laravel-sail');
  assert.equal(scan.composeFile, 'compose.yaml');
  assert.equal(scan.appService, 'laravel.test');
  assert.equal(scan.detectedPorts.app.host, 8080);
  assert.equal(scan.detectedPorts.app.container, 80);
  assert.equal(scan.detectedPorts.vite.host, 5173);
  assert.equal(scan.detectedPorts.vite.container, 5173);
  assert.equal(scan.detectedPorts.mailpit.smtp, 1025);
  assert.equal(scan.detectedPorts.mailpit.dashboard, 8025);
  assert.ok(scan.capabilities.includes('vite'));
  assert.ok(scan.capabilities.includes('mailpit'));
  assert.equal(scan.needsReview, false);
});

test('scan detects python and go api fixtures with detected ports', () => {
  const pythonFixture = path.join(repoRoot, 'examples', 'fixtures', 'python-api');
  const goFixture = path.join(repoRoot, 'examples', 'fixtures', 'go-api');
  const python = JSON.parse(runDevctl(['scan', pythonFixture], { workspaceRoot: repoRoot }));
  const go = JSON.parse(runDevctl(['scan', goFixture], { workspaceRoot: repoRoot }));

  assert.equal(python.type, 'python-api');
  assert.equal(python.recipe, 'python-api');
  assert.equal(python.appService, 'api');
  assert.equal(python.hasPythonApi, true);
  assert.equal(python.detectedPorts.app.host, 8008);
  assert.equal(python.detectedPorts.app.container, 8000);
  assert.ok(python.capabilities.includes('python'));
  assert.ok(python.capabilities.includes('api'));
  assert.equal(python.needsReview, false);

  assert.equal(go.type, 'go-api');
  assert.equal(go.recipe, 'go-api');
  assert.equal(go.appService, 'api');
  assert.equal(go.hasGoApi, true);
  assert.equal(go.detectedPorts.app.host, 8098);
  assert.equal(go.detectedPorts.app.container, 8080);
  assert.ok(go.capabilities.includes('go'));
  assert.ok(go.capabilities.includes('api'));
  assert.equal(go.needsReview, false);
});

test('sample workspace scans runnable demos and detects non-default ports', () => {
  const sampleRoot = path.join(repoRoot, 'examples', 'sample-workspace');
  const web = JSON.parse(runDevctl(['scan', 'hello-web'], { workspaceRoot: sampleRoot }));
  const api = JSON.parse(runDevctl(['scan', 'node-health-api'], { workspaceRoot: sampleRoot }));

  assert.equal(web.recipe, 'generic-compose');
  assert.equal(web.appService, 'web');
  assert.equal(web.detectedPorts.app.host, 8088);
  assert.equal(web.detectedPorts.app.container, 80);
  assert.equal(web.needsReview, false);

  assert.equal(api.recipe, 'node-api');
  assert.equal(api.appService, 'api');
  assert.equal(api.detectedPorts.app.host, 3008);
  assert.equal(api.detectedPorts.app.container, 3000);
  assert.equal(api.needsReview, false);
});

test('sample workspace preview preserves detected localhost ports without writing', () => {
  const sampleRoot = path.join(repoRoot, 'examples', 'sample-workspace');
  const preview = JSON.parse(runDevctl(['preview', 'node-health-api'], { workspaceRoot: sampleRoot }));

  assert.equal(preview.ready, true);
  assert.equal(preview.project.id, 'node-health-api');
  assert.equal(preview.project.localhostPorts.app, 3008);
  assert.equal(preview.project.webPort, 3000);
  assert.equal(preview.project.urls.localhost, 'http://localhost:3008');
  assert.equal(fs.existsSync(path.join(sampleRoot, 'node-health-api', 'dev.project.yaml')), false);
});

test('scan reports registered localhost port conflicts without requiring review', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const existingPath = copyLaravelSailFixture(workspace);
  const projectPath = copyGenericFixture(workspace);

  runDevctl(['add', existingPath], { workspaceRoot: workspace, stateDir });
  const scan = JSON.parse(runDevctl(['scan', projectPath], { workspaceRoot: workspace, stateDir }));

  assert.equal(scan.needsReview, false);
  assert.equal(scan.detectedPorts.app.host, 8080);
  assert.equal(scan.portConflicts.length, 1);
  assert.equal(scan.portConflicts[0].port, 8080);
  assert.equal(scan.portConflicts[0].role, 'app');
  assert.equal(scan.portConflicts[0].projectId, 'laravel-sail');
  assert.equal(scan.suggestedLocalhostPorts.app, 8081);
  assert.ok(scan.warnings.some((warning) => warning.includes('8080')));
});

test('preview propagates port conflicts without blocking onboarding plan', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const existingPath = copyLaravelSailFixture(workspace);
  const projectPath = copyGenericFixture(workspace);

  runDevctl(['add', existingPath], { workspaceRoot: workspace, stateDir });
  const preview = JSON.parse(runDevctl(['preview', projectPath], { workspaceRoot: workspace, stateDir }));

  assert.equal(preview.ready, true);
  assert.equal(preview.portConflicts.length, 1);
  assert.equal(preview.summary.localhostPortConflicts, 1);
  assert.equal(preview.suggestedLocalhostPorts.app, 8081);
  assert.deepEqual(preview.plans.map((plan) => plan.command), ['add', 'prepare', 'switch']);
});

test('preview recomputes port conflicts after explicit port overrides', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const existingPath = copyLaravelSailFixture(workspace);
  const projectPath = copyGenericFixture(workspace);

  runDevctl(['add', existingPath], { workspaceRoot: workspace, stateDir });
  const preview = JSON.parse(runDevctl(['preview', projectPath, '--app-port', '8082'], { workspaceRoot: workspace, stateDir }));

  assert.equal(preview.ready, true);
  assert.equal(preview.project.localhostPorts.app, 8082);
  assert.deepEqual(preview.portConflicts, []);
  assert.equal(preview.summary.localhostPortConflicts, 0);
  assert.equal(preview.warnings.some((warning) => warning.includes('8080')), false);
});

test('node vite port conflicts use the single published host port', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const existingPath = copyLaravelSailFixture(workspace);
  const projectPath = copyNodeViteFixture(workspace);

  runDevctl(['add', existingPath], { workspaceRoot: workspace, stateDir });
  const scan = JSON.parse(runDevctl(['scan', projectPath], { workspaceRoot: workspace, stateDir }));

  assert.equal(scan.portConflicts.length, 1);
  assert.equal(scan.portConflicts[0].port, 5173);
  assert.equal(scan.portConflicts[0].role, 'app');
  assert.equal(scan.portConflicts[0].conflictingRole, 'vite');
  assert.deepEqual(Object.keys(scan.suggestedLocalhostPorts), ['app']);
});

test('legacy localhost URLs participate in port conflict detection', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const legacyPath = path.join(workspace, 'legacy-app');
  fs.mkdirSync(legacyPath, { recursive: true });
  fs.writeFileSync(path.join(legacyPath, 'compose.yaml'), 'services:\n  web:\n    image: nginx:alpine\n');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'legacy-app',
      name: 'Legacy App',
      type: 'docker-compose',
      recipe: 'generic-compose',
      path: legacyPath,
      composeFile: 'compose.yaml',
      composeProject: 'legacy-app',
      appService: 'web',
      urls: {
        localhost: 'http://localhost:8080',
      },
    }],
  }));

  const scan = JSON.parse(runDevctl(['scan', projectPath], { workspaceRoot: workspace, stateDir }));

  assert.equal(scan.portConflicts.length, 1);
  assert.equal(scan.portConflicts[0].projectId, 'legacy-app');
  assert.equal(scan.portConflicts[0].port, 8080);
});

test('legacy localhost URLs without explicit ports use scheme defaults', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const legacyPath = path.join(workspace, 'legacy-http');
  fs.mkdirSync(legacyPath, { recursive: true });
  fs.writeFileSync(path.join(legacyPath, 'compose.yaml'), 'services:\n  web:\n    image: nginx:alpine\n');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'legacy-http',
      name: 'Legacy HTTP',
      type: 'docker-compose',
      recipe: 'generic-compose',
      path: legacyPath,
      composeFile: 'compose.yaml',
      composeProject: 'legacy-http',
      appService: 'web',
      urls: {
        localhost: 'http://localhost',
      },
    }],
  }));

  const preview = JSON.parse(runDevctl(['preview', projectPath, '--app-port', '80'], { workspaceRoot: workspace, stateDir }));

  assert.equal(preview.portConflicts.length, 1);
  assert.equal(preview.portConflicts[0].projectId, 'legacy-http');
  assert.equal(preview.portConflicts[0].port, 80);
});

test('port suggestions avoid non-conflicting ports from the same candidate', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const existingPath = copyGenericFixture(workspace);
  const projectPath = copyLaravelSailFixture(workspace);

  runDevctl(['add', existingPath], { workspaceRoot: workspace, stateDir });
  const preview = JSON.parse(runDevctl(['preview', projectPath, '--vite-host-port', '8081'], {
    workspaceRoot: workspace,
    stateDir,
  }));

  assert.equal(preview.portConflicts.length, 1);
  assert.equal(preview.portConflicts[0].role, 'app');
  assert.equal(preview.suggestedLocalhostPorts.app, 8082);
});

test('add dry-run includes port conflict warnings but still plans writes', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const existingPath = copyLaravelSailFixture(workspace);
  const projectPath = copyGenericFixture(workspace);

  runDevctl(['add', existingPath], { workspaceRoot: workspace, stateDir });
  const plan = JSON.parse(runDevctl(['add', projectPath, '--dry-run'], { workspaceRoot: workspace, stateDir }));

  assert.equal(plan.command, 'add');
  assert.ok(plan.writes.length > 0);
  assert.ok(plan.warnings.some((warning) => warning.includes('8080')));
});

test('init dry-run does not write registry', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const output = runDevctl(['init', '--dry-run'], { workspaceRoot: workspace, stateDir });
  const plan = JSON.parse(output);

  assert.equal(plan.dryRun, true);
  assert.equal(plan.command, 'init');
  assert.equal(fs.existsSync(stateDir), false);
});

test('init creates a YAML registry and is idempotent', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const first = JSON.parse(runDevctl(['init'], { workspaceRoot: workspace, stateDir }));
  const second = JSON.parse(runDevctl(['init'], { workspaceRoot: workspace, stateDir }));
  const registryPath = path.join(stateDir, 'projects.yaml');
  const raw = fs.readFileSync(registryPath, 'utf8');
  const registry = YAML.parse(raw);

  assert.equal(first.status, 'initialized');
  assert.equal(second.status, 'already-initialized');
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.root, workspace);
  assert.deepEqual(registry.projects, []);
  assert.equal(raw.trim().startsWith('{'), false);
});

test('add writes YAML registry and portable project manifest', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const output = runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir });
  const project = JSON.parse(output);
  const registry = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));
  const manifest = YAML.parse(fs.readFileSync(path.join(projectPath, 'dev.project.yaml'), 'utf8'));

  assert.equal(project.id, 'generic-compose');
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.projects[0].path, projectPath);
  assert.equal(registry.projects[0].recipe, 'generic-compose');
  assert.equal(registry.projects[0].modeStrategy, 'compose-file-chain');
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.id, 'generic-compose');
  assert.equal(manifest.recipe, 'generic-compose');
  assert.equal(manifest.modeStrategy, 'compose-file-chain');
  assert.deepEqual(manifest.localhostPorts, { app: 8080 });
  assert.equal(Object.hasOwn(manifest, 'path'), false);
});

test('remove unregisters a project without deleting project files', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir });

  const dryRun = JSON.parse(runDevctl(['remove', 'generic-compose', '--dry-run'], { workspaceRoot: workspace, stateDir }));
  const registryBefore = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));
  assert.equal(dryRun.command, 'remove');
  assert.equal(dryRun.dryRun, true);
  assert.equal(dryRun.summary.writeCount, 1);
  assert.equal(registryBefore.projects.length, 1);

  const removed = JSON.parse(runDevctl(['unregister', 'generic-compose'], { workspaceRoot: workspace, stateDir }));
  const registryAfter = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));

  assert.equal(removed.removed, true);
  assert.equal(removed.id, 'generic-compose');
  assert.equal(removed.registryProjectCount, 0);
  assert.deepEqual(registryAfter.projects, []);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), true);
  assert.equal(fs.existsSync(path.join(projectPath, 'compose.yaml')), true);
});

test('remove can unregister a project whose path no longer exists', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir });
  fs.rmSync(projectPath, { recursive: true, force: true });

  const removed = JSON.parse(runDevctl(['remove', 'generic-compose'], { workspaceRoot: workspace, stateDir }));
  const registryAfter = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));

  assert.equal(removed.removed, true);
  assert.equal(removed.project.path, projectPath);
  assert.deepEqual(registryAfter.projects, []);
});

test('CLI prepare and switch redact demo passwords from project output', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyNodeApiFixture(workspace);
  const options = { workspaceRoot: workspace, stateDir };

  runDevctl([
    'onboard',
    projectPath,
    '--id',
    'node-api-secret-cli',
    '--name',
    'Node Api Secret CLI',
    '--mode',
    'traefik',
  ], options);

  const registryPath = path.join(stateDir, 'projects.yaml');
  const registry = YAML.parse(fs.readFileSync(registryPath, 'utf8'));
  const project = registry.projects.find((item) => item.id === 'node-api-secret-cli');
  project.demoUsers = [{
    email: 'admin@example.test',
    password: 'cli-response-secret',
    passwordRef: 'seed:admin-password',
    role: 'Admin',
  }];
  fs.writeFileSync(registryPath, YAML.stringify(registry));

  const preparedRaw = runDevctl(['prepare', 'node-api-secret-cli'], options);
  const prepared = JSON.parse(preparedRaw);
  assert.equal(preparedRaw.includes('cli-response-secret'), false);
  assert.equal(prepared.demoUsers[0].hasPassword, true);
  assert.equal(prepared.demoUsers[0].credentialRef, 'seed:admin-password');
  assert.equal(Object.hasOwn(prepared.demoUsers[0], 'password'), false);

  const switchedRaw = runDevctl(['switch', 'node-api-secret-cli', '--mode', 'localhost'], options);
  const switched = JSON.parse(switchedRaw);
  assert.equal(switchedRaw.includes('cli-response-secret'), false);
  assert.equal(switched.activeMode, 'localhost');
  assert.equal(switched.demoUsers[0].hasPassword, true);
  assert.equal(Object.hasOwn(switched.demoUsers[0], 'password'), false);
});

test('migrate-legacy dry-run imports old registry metadata without writing', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const legacyProject = legacyGenericProject(workspace);
  createLegacyRegistry(workspace, [legacyProject]);

  const plan = JSON.parse(runDevctl(['migrate-legacy'], { workspaceRoot: workspace, stateDir }));

  assert.equal(plan.command, 'migrate-legacy');
  assert.equal(plan.ready, true);
  assert.equal(plan.legacySource, '_dev/projects.yaml');
  assert.equal(plan.migratedProjects.length, 1);
  assert.equal(plan.migratedProjects[0].id, 'legacy-app');
  assert.equal(plan.writes.length, 2);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(legacyProject.path, 'dev.project.yaml')), false);
  assert.doesNotMatch(JSON.stringify(plan), /super-secret-password/);
  assert.match(JSON.stringify(plan), /\[redacted\]/);
});

test('migrate-legacy dry-run redacts multiline demo passwords', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const legacyProject = legacyGenericProject(workspace, {
    demoUsers: [{
      email: 'demo@example.com',
      password: ' first-line-secret\n second-line-secret',
      role: 'Demo',
    }],
  });
  createLegacyRegistry(workspace, [legacyProject]);

  const plan = JSON.parse(runDevctl(['migrate-legacy'], { workspaceRoot: workspace, stateDir }));
  const serialized = JSON.stringify(plan);

  assert.doesNotMatch(serialized, /first-line-secret/);
  assert.doesNotMatch(serialized, /second-line-secret/);
  assert.match(serialized, /\[redacted\]/);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
});

test('migrate-legacy apply writes current registry and portable manifests', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const legacyProject = legacyGenericProject(workspace);
  createLegacyRegistry(workspace, [legacyProject]);

  const result = JSON.parse(runDevctl(['migrate-legacy', '--apply'], { workspaceRoot: workspace, stateDir }));
  const registry = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));
  const manifest = YAML.parse(fs.readFileSync(path.join(legacyProject.path, 'dev.project.yaml'), 'utf8'));

  assert.equal(result.status, 'migrated');
  assert.equal(result.appliedWrites, 2);
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.projects[0].id, 'legacy-app');
  assert.equal(registry.projects[0].path, legacyProject.path);
  assert.equal(registry.projects[0].modes.traefik.composeFile, 'compose.modes/compose.traefik.yaml');
  assert.equal(Object.hasOwn(registry.projects[0].modes.traefik, 'compose'), false);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.id, 'legacy-app');
  assert.equal(manifest.modeStrategy, 'legacy-override');
  assert.equal(manifest.modes.traefik.composeFile, 'compose.modes/compose.traefik.yaml');
  assert.equal(Object.hasOwn(manifest.modes.traefik, 'compose'), false);
  assert.equal(Object.hasOwn(manifest, 'path'), false);
});

test('migrate-legacy blocks conflicting mode aliases before writing', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const legacyProject = legacyGenericProject(workspace, {
    modes: {
      traefik: {
        compose: 'compose.modes/compose.traefik.yaml',
        composeFile: 'compose.modes/other-traefik.yaml',
      },
    },
  });
  createLegacyRegistry(workspace, [legacyProject]);

  const plan = JSON.parse(runDevctl(['migrate-legacy', '--dry-run'], { workspaceRoot: workspace, stateDir }));
  const apply = runDevctlResult(['migrate-legacy', '--apply'], { workspaceRoot: workspace, stateDir });

  assert.equal(plan.ready, false);
  assert.equal(plan.writes.length, 0);
  assert.equal(plan.conflicts[0].type, 'mode-alias');
  assert.notEqual(apply.status, 0);
  assert.match(apply.stderr, /Legacy migration has conflicts/);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
});

test('migrate-legacy blocks same path registered with a different id', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const legacyProject = legacyGenericProject(workspace);
  createLegacyRegistry(workspace, [legacyProject]);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'renamed-app',
      name: 'Renamed App',
      type: 'docker-compose',
      path: legacyProject.path,
      composeFile: 'compose.yaml',
      composeProject: 'renamed-app',
      appService: 'web',
    }],
  }));

  const plan = JSON.parse(runDevctl(['migrate-legacy'], { workspaceRoot: workspace, stateDir }));
  const apply = runDevctlResult(['migrate-legacy', '--apply'], { workspaceRoot: workspace, stateDir });
  const registry = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));

  assert.equal(plan.ready, false);
  assert.equal(plan.writes.length, 0);
  assert.equal(plan.conflicts[0].type, 'existing-path');
  assert.notEqual(apply.status, 0);
  assert.match(apply.stderr, /Legacy migration has conflicts/);
  assert.equal(registry.projects.length, 1);
  assert.equal(registry.projects[0].id, 'renamed-app');
});

test('migrate-legacy rolls back partial writes on failure', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const legacyProject = legacyGenericProject(workspace);
  createLegacyRegistry(workspace, [legacyProject]);
  const core = await importCoreForWorkspace(workspace, stateDir);

  assert.throws(() => core.migrateLegacyWorkspace({ apply: true, failAfterWrites: 1 }), /Injected write failure/);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(legacyProject.path, 'dev.project.yaml')), false);
});

test('workspace root rejects outside project paths', () => {
  const workspace = tempWorkspace();
  const outside = tempWorkspace();
  fs.writeFileSync(path.join(outside, 'compose.yaml'), 'services: {}\n');
  fs.writeFileSync(path.join(outside, '.env'), 'APP_ENV=local\n');
  const result = runDevctlResult(['scan', outside], { workspaceRoot: workspace });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /inside/);
});

test('workspace root rejects symlink escapes', { skip: process.platform === 'win32' }, () => {
  const workspace = tempWorkspace();
  const outside = tempWorkspace();
  const outsideProject = path.join(outside, 'app');
  fs.mkdirSync(outsideProject);
  fs.writeFileSync(path.join(outsideProject, 'compose.yaml'), 'services: {}\n');
  fs.writeFileSync(path.join(outsideProject, '.env'), 'APP_ENV=local\n');
  const linkedProject = path.join(workspace, 'linked-app');
  fs.symlinkSync(outsideProject, linkedProject);
  const result = runDevctlResult(['scan', linkedProject], { workspaceRoot: workspace });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /outside/);
});

test('switch dry-run honors modes composeFile contract', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const customMode = path.join(projectPath, 'compose.modes', 'custom-traefik.yaml');
  fs.mkdirSync(path.dirname(customMode), { recursive: true });
  fs.writeFileSync(customMode, 'services:\n  web:\n    expose:\n      - "80"\n');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      schemaVersion: 1,
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      vitePort: 5173,
      urls: { traefik: 'http://generic-compose.test' },
      modes: {
        traefik: { composeFile: 'compose.modes/custom-traefik.yaml' },
      },
    }],
  }));

  const plan = JSON.parse(runDevctl(['switch', 'generic-compose', '--mode', 'traefik', '--dry-run'], {
    workspaceRoot: workspace,
    stateDir,
  }));
  const overrideWrite = plan.writes.find((write) => write.path.endsWith('docker-compose.override.yml'));

  assert.equal(plan.command, 'switch');
  assert.equal(overrideWrite.source, customMode);
  assert.equal(fs.existsSync(path.join(projectPath, 'docker-compose.override.yml')), false);
});

test('generic compose prepare uses conservative modes without Sail or Mailpit assumptions', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });

  const traefikMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  const localhostMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.localhost.yaml'), 'utf8');

  assert.match(traefikMode, /traefik\.enable=true/);
  assert.match(traefikMode, /ports: !reset \[\]/);
  assert.doesNotMatch(traefikMode, /mailpit|sail/);
  assert.doesNotMatch(localhostMode, /mailpit|sail/);
});

for (const fixture of [
  {
    id: 'generic-compose',
    copy: copyGenericFixture,
    recipe: 'generic-compose',
    service: 'web',
    expose: ['80'],
    localhostPorts: [{ published: 8080, target: 80 }],
  },
  {
    id: 'multi-service',
    copy: copyMultiServiceFixture,
    recipe: 'generic-compose',
    service: 'app',
    expose: ['80'],
    localhostPorts: [{ published: 8090, target: 80 }],
    untouchedServices: ['worker', 'db'],
  },
  {
    id: 'node-vite',
    copy: copyNodeViteFixture,
    recipe: 'node-vite',
    service: 'app',
    expose: ['5173'],
    localhostPorts: [{ published: 5173, target: 5173 }],
    labelFragments: ['vite-hmr', '@react-refresh'],
  },
  {
    id: 'node-api',
    copy: copyNodeApiFixture,
    recipe: 'node-api',
    service: 'api',
    expose: ['3000'],
    localhostPorts: [{ published: 3000, target: 3000 }],
    untouchedServices: ['db'],
  },
  {
    id: 'python-api',
    copy: copyPythonApiFixture,
    recipe: 'python-api',
    service: 'api',
    expose: ['8000'],
    localhostPorts: [{ published: 8008, target: 8000 }],
  },
  {
    id: 'go-api',
    copy: copyGoApiFixture,
    recipe: 'go-api',
    service: 'api',
    expose: ['8080'],
    localhostPorts: [{ published: 8098, target: 8080 }],
  },
  {
    id: 'laravel-sail',
    copy: copyLaravelSailFixture,
    recipe: 'laravel-sail',
    service: 'laravel.test',
    expose: ['80', '5173'],
    localhostPorts: [
      { published: 8080, target: 80 },
      { published: 5173, target: 5173 },
    ],
    mailpit: true,
    untouchedServices: ['mysql', 'redis'],
    labelFragments: ['vite-hmr', 'mailpit'],
  },
]) {
  test(`traefik compose merge resets inherited app ports semantically for ${fixture.id}`, () => {
    const workspace = tempWorkspace();
    const stateDir = path.join(workspace, '.state');
    const projectPath = fixture.copy(workspace);
    const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

    runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });

    const traefikConfig = composeConfig(projectPath, `semantic-reset-${fixture.id}`, [
      'compose.yaml',
      'compose.modes/compose.traefik.yaml',
    ]);
    const localhostConfig = composeConfig(projectPath, `semantic-localhost-${fixture.id}`, [
      'compose.yaml',
      'compose.modes/compose.localhost.yaml',
    ]);
    const appLabels = traefikConfig.services[fixture.service].labels ?? {};
    const traefikMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
    const localhostPorts = servicePorts(localhostConfig, fixture.service);

    assert.equal(project.recipe, fixture.recipe);
    assert.deepEqual(servicePorts(traefikConfig, fixture.service), []);
    assert.ok(traefikConfig.networks.web.external);
    assert.equal(Object.hasOwn(traefikConfig.services[fixture.service].networks ?? {}, 'web'), true);
    assert.equal(appLabels['traefik.enable'], 'true');
    assert.equal(appLabels[`traefik.http.services.${project.id}.loadbalancer.server.port`], String(project.webPort));
    for (const exposedPort of fixture.expose) {
      assert.ok(serviceExpose(traefikConfig, fixture.service).includes(exposedPort));
    }
    assert.deepEqual(normalizedPublishedPorts(localhostPorts), expectedPublishedPorts(fixture.localhostPorts));
    for (const labelFragment of fixture.labelFragments ?? []) {
      assert.match(traefikMode, new RegExp(labelFragment));
    }
    if (fixture.mailpit) {
      assert.deepEqual(servicePorts(traefikConfig, 'mailpit'), []);
      assert.ok(serviceExpose(traefikConfig, 'mailpit').includes('8025'));
      assert.deepEqual(normalizedPublishedPorts(servicePorts(localhostConfig, 'mailpit')), expectedPublishedPorts([
        { published: 1025, target: 1025 },
        { published: 8025, target: 8025 },
      ]));
    }
    for (const serviceName of fixture.untouchedServices ?? []) {
      assert.ok(traefikConfig.services[serviceName]);
      assert.deepEqual(servicePorts(traefikConfig, serviceName), []);
      assert.equal(Object.keys(traefikConfig.services[serviceName].labels ?? {}).some((label) => label.startsWith('traefik.')), false);
      assert.equal(Object.hasOwn(traefikConfig.services[serviceName].networks ?? {}, 'web'), false);
      assert.deepEqual(servicePorts(localhostConfig, serviceName), []);
    }
  });
}

test('laravel sail switch applies legacy override without starting services', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyLaravelSailFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const overridePath = path.join(projectPath, 'docker-compose.override.yml');
  const override = fs.readFileSync(overridePath, 'utf8');

  assert.equal(project.modeStrategy, 'legacy-override');
  assert.match(override, /ports: !reset \[\]/);
  assert.match(override, /mailpit/);
  assert.equal(override, fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8'));
});

test('compose-file-chain mode does not write docker-compose.override.yml', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));
  const plan = JSON.parse(runDevctl(['switch', project.id, '--mode', 'traefik', '--dry-run', '--start'], {
    workspaceRoot: workspace,
    stateDir,
  }));

  assert.equal(project.modeStrategy, 'compose-file-chain');
  assert.equal(plan.writes.some((write) => write.path.endsWith('docker-compose.override.yml')), false);
  assert.ok(plan.commands.some((command) => command.includes('-f') && command.includes('up')));
  assert.equal(fs.existsSync(path.join(projectPath, 'docker-compose.override.yml')), false);
});

test('generic compose switch updates env conservatively and preserves env file permissions', { skip: process.platform === 'win32' }, () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const envPath = path.join(projectPath, '.env');
  fs.chmodSync(envPath, 0o600);

  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));
  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const env = fs.readFileSync(envPath, 'utf8');
  const mode = fs.statSync(envPath).mode & 0o777;

  assert.match(env, /APP_URL=http:\/\/generic-compose\.localhost/);
  assert.doesNotMatch(env, /VITE_|MAILPIT_HOST/);
  assert.equal(mode, 0o600);
});

test('node vite prepare generates HMR-friendly modes and env without Laravel assumptions', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyNodeViteFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const traefikMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  const localhostMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.localhost.yaml'), 'utf8');
  const env = fs.readFileSync(path.join(projectPath, '.env'), 'utf8');
  const manifest = YAML.parse(fs.readFileSync(path.join(projectPath, 'dev.project.yaml'), 'utf8'));

  assert.equal(project.recipe, 'node-vite');
  assert.equal(project.webPort, 5173);
  assert.equal(project.localhostPorts.app, 5173);
  assert.equal(Object.hasOwn(project.localhostPorts, 'vite'), false);
  assert.equal(manifest.recipe, 'node-vite');
  assert.match(traefikMode, /vite-hmr/);
  assert.match(traefikMode, /loadbalancer\.server\.port=5173/);
  assert.match(traefikMode, /ports: !reset \[\]/);
  assert.match(localhostMode, /APP_PORT:-5173/);
  assert.match(env, /VITE_HMR_HOST=node-vite\.localhost/);
  assert.match(env, /VITE_HMR_CLIENT_PORT=80/);
  assert.doesNotMatch(env, /MAILPIT_HOST/);
  assert.doesNotMatch(traefikMode, /mailpit|sail/);
});

test('traefik https preview generates websecure labels and secure HMR env', () => {
  const workspace = tempWorkspace();
  const projectPath = copyNodeViteFixture(workspace);
  const output = JSON.parse(runDevctl(['preview', projectPath, '--https'], { workspaceRoot: workspace }));
  const rendered = JSON.stringify(output);

  assert.equal(output.project.https, true);
  assert.equal(output.project.urls.traefik, 'https://node-vite.localhost');
  assert.match(rendered, /entrypoints=websecure/u);
  assert.match(rendered, /tls=true/u);
  assert.match(rendered, /VITE_HMR_CLIENT_PORT=443/u);
  assert.match(rendered, /APP_URL=https:\/\/node-vite\.localhost/u);
});

test('traefik https switch adapts existing legacy mode files instead of leaving HTTP labels', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyLaravelSailFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));
  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const output = JSON.parse(runDevctl(['switch', project.id, '--mode', 'traefik', '--https', '--dry-run'], { workspaceRoot: workspace, stateDir }));
  const traefikWrite = output.writes.find((write) => write.relativePath === 'laravel-sail/compose.modes/compose.traefik.yaml');
  const overrideWrite = output.writes.find((write) => write.relativePath === 'laravel-sail/docker-compose.override.yml');
  const envWrite = output.writes.find((write) => write.relativePath === 'laravel-sail/.env');
  const rendered = JSON.stringify(output);

  assert.equal(traefikWrite?.action, 'update');
  assert.equal(overrideWrite?.action, 'copy');
  assert.match(rendered, /entrypoints=websecure/u);
  assert.match(rendered, /tls=true/u);
  assert.match(JSON.stringify(envWrite?.diff?.lines ?? []), /VITE_ORIGIN_PROTOCOL=https/u);
});

test('node api prepare generates API modes and env without frontend assumptions', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyNodeApiFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const traefikMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  const localhostMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.localhost.yaml'), 'utf8');
  const env = fs.readFileSync(path.join(projectPath, '.env'), 'utf8');
  const manifest = YAML.parse(fs.readFileSync(path.join(projectPath, 'dev.project.yaml'), 'utf8'));

  assert.equal(project.recipe, 'node-api');
  assert.equal(project.appService, 'api');
  assert.equal(project.webPort, 3000);
  assert.equal(project.localhostPorts.app, 3000);
  assert.equal(manifest.recipe, 'node-api');
  assert.match(traefikMode, /loadbalancer\.server\.port=3000/);
  assert.match(traefikMode, /ports: !reset \[\]/);
  assert.match(localhostMode, /APP_PORT:-3000/);
  assert.match(env, /APP_URL=http:\/\/node-api\.localhost/);
  assert.match(env, /PORT=3000/);
  assert.doesNotMatch(env, /VITE_|MAILPIT_HOST/);
  assert.doesNotMatch(traefikMode, /vite-hmr|mailpit|sail/);
});

test('python api prepare generates API modes and env without Node assumptions', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyPythonApiFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const traefikMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  const localhostMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.localhost.yaml'), 'utf8');
  const env = fs.readFileSync(path.join(projectPath, '.env'), 'utf8');

  assert.equal(project.recipe, 'python-api');
  assert.equal(project.webPort, 8000);
  assert.equal(project.localhostPorts.app, 8008);
  assert.match(traefikMode, /loadbalancer\.server\.port=8000/);
  assert.match(traefikMode, /ports: !reset \[\]/);
  assert.match(localhostMode, /APP_PORT:-8008/);
  assert.match(env, /APP_URL=http:\/\/python-api\.localhost/);
  assert.match(env, /PORT=8000/);
  assert.doesNotMatch(env, /VITE_|MAILPIT_HOST/);
});

test('go api prepare generates API modes and env without Python assumptions', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGoApiFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));

  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  runDevctl(['switch', project.id, '--mode', 'traefik'], { workspaceRoot: workspace, stateDir });

  const traefikMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  const localhostMode = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.localhost.yaml'), 'utf8');
  const env = fs.readFileSync(path.join(projectPath, '.env'), 'utf8');

  assert.equal(project.recipe, 'go-api');
  assert.equal(project.webPort, 8080);
  assert.equal(project.localhostPorts.app, 8098);
  assert.match(traefikMode, /loadbalancer\.server\.port=8080/);
  assert.match(traefikMode, /ports: !reset \[\]/);
  assert.match(localhostMode, /APP_PORT:-8098/);
  assert.match(env, /APP_URL=http:\/\/go-api\.localhost/);
  assert.match(env, /PORT=8080/);
  assert.doesNotMatch(env, /VITE_|MAILPIT_HOST/);
});

test('operation plans include after snapshots diffs and rollback metadata without raw content', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const project = JSON.parse(runDevctl(['add', projectPath], { workspaceRoot: workspace, stateDir }));
  runDevctl(['prepare', project.id], { workspaceRoot: workspace, stateDir });
  const plan = JSON.parse(runDevctl(['switch', project.id, '--mode', 'traefik', '--dry-run', '--start'], {
    workspaceRoot: workspace,
    stateDir,
  }));
  const envWrite = plan.writes.find((write) => write.path.endsWith('.env'));

  assert.equal(plan.command, 'switch');
  assert.equal(plan.summary.rollbackReady, true);
  assert.ok(envWrite.after.sha256);
  assert.equal(envWrite.rollback.strategy, 'restore-existing');
  assert.equal(envWrite.diff.available, true);
  assert.equal(envWrite.diff.redacted, true);
  assert.equal(Object.hasOwn(envWrite, 'content'), false);
  assert.ok(plan.backups.some((backup) => backup.strategy === 'snapshot-before-write'));
});

test('preview plans add prepare and switch before onboarding writes anything', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyNodeApiFixture(workspace);
  const preview = JSON.parse(runDevctl(['preview', projectPath], { workspaceRoot: workspace, stateDir }));

  assert.equal(preview.command, 'preview-onboarding');
  assert.equal(preview.ready, true);
  assert.equal(preview.project.id, 'node-api');
  assert.deepEqual(preview.plans.map((plan) => plan.command), ['add', 'prepare', 'switch']);
  assert.ok(preview.summary.writeCount > 0);
  assert.ok(preview.summary.commandCount > 0);
  assert.ok(preview.plans.some((plan) => plan.commands.some((command) => command.includes('up'))));
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
});

test('add rolls back registry if a later onboarding write fails', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const core = await importCoreForWorkspace(workspace, stateDir);

  assert.throws(() => core.addProject(projectPath, { failAfterWrites: 1 }), /Injected write failure/);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
});

test('switch rolls back env and manifest if a later write fails', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const core = await importCoreForWorkspace(workspace, stateDir);

  const project = core.addProject(projectPath);
  core.prepareProject(project.id);
  const envPath = path.join(projectPath, '.env');
  const manifestPath = path.join(projectPath, 'dev.project.yaml');
  const beforeEnv = fs.readFileSync(envPath, 'utf8');
  const beforeManifest = fs.readFileSync(manifestPath, 'utf8');

  assert.throws(() => core.switchProject(project.id, 'localhost', { failAfterWrites: 2 }), /Injected write failure/);
  assert.equal(fs.readFileSync(envPath, 'utf8'), beforeEnv);
  assert.equal(fs.readFileSync(manifestPath, 'utf8'), beforeManifest);
});

test('onboard rolls back combined add prepare and switch writes on failure', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyNodeApiFixture(workspace);
  const core = await importCoreForWorkspace(workspace, stateDir);

  assert.throws(() => core.onboardProject(projectPath, { start: false, failAfterWrites: 3 }), /Injected write failure/);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'compose.modes', 'compose.localhost.yaml')), false);
});

test('backup history lists metadata without exposing file contents', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.appendFileSync(path.join(projectPath, '.env'), '\nPASSWORD=super-secret-value\n');
  const core = await importCoreForWorkspace(workspace, stateDir);

  const project = core.addProject(projectPath);
  const registry = core.readRegistry();
  core.writeRegistry({
    ...registry,
    projects: [
      ...registry.projects,
      { ...registry.projects[0], id: `${project.id}-api`, name: 'Foreign API' },
    ],
  });
  fs.mkdirSync(core.BACKUP_DIR, { recursive: true });
  fs.mkdirSync(path.join(core.BACKUP_DIR, `${project.id}-invalid`));
  fs.mkdirSync(path.join(core.BACKUP_DIR, `other-${project.id}-prepare-20260516120000`));
  const overlappingProjectBackup = path.join(core.BACKUP_DIR, `${project.id}-api-prepare-20260516123000`);
  fs.mkdirSync(overlappingProjectBackup);
  fs.writeFileSync(path.join(overlappingProjectBackup, '.stackdesk-backup.json'), JSON.stringify({
    projectId: `${project.id}-api`,
    label: 'foreign',
    createdAt: '2026-05-16T12:30:00.000Z',
    files: [{ source: '.env', bytes: 20 }],
  }));
  const overlappingLegacyBackup = path.join(core.BACKUP_DIR, `${project.id}-api-legacy-20260516123100`);
  fs.mkdirSync(overlappingLegacyBackup);
  fs.writeFileSync(path.join(overlappingLegacyBackup, '.env'), 'legacy');
  const fallbackBackup = path.join(core.BACKUP_DIR, `${project.id}-manual-20260516124500`);
  fs.mkdirSync(fallbackBackup);
  fs.writeFileSync(path.join(fallbackBackup, '..__outside.env'), 'outside');
  fs.writeFileSync(path.join(fallbackBackup, 'C:\\Users\\example\\private\\password.env'), 'outside');
  fs.writeFileSync(path.join(fallbackBackup, 'token.env'), 'outside');

  core.prepareProject(project.id);
  const prepareBackup = fs.readdirSync(core.BACKUP_DIR).find((entry) => entry.startsWith(`${project.id}-prepare-`));
  fs.writeFileSync(path.join(core.BACKUP_DIR, prepareBackup, '.stackdesk-backup.json'), JSON.stringify({
    label: 'Prepare!',
    createdAt: false,
    files: [
      { name: '.env', bytes: -20 },
      { source: '/Users/example/private/token.env', name: 'C:\\Users\\example\\private\\password.env', bytes: 20 },
      { source: '../outside/.env', name: '../outside/.env', bytes: 20 },
      null,
      'invalid',
    ],
  }));
  core.switchProject(project.id, 'localhost');

  const history = core.listProjectBackups(project.id);
  const labels = history.backups.map((backup) => backup.label);

  assert.equal(history.backupDir, path.relative(workspace, core.BACKUP_DIR));
  assert.equal(history.summary.count, 3);
  assert.ok(labels.includes('prepare'));
  assert.ok(labels.includes('switch-localhost'));
  assert.equal(labels.includes('foreign'), false);
  assert.equal(labels.includes('api-legacy'), false);
  assert.ok(labels.includes('manual'));
  assert.ok(history.backups.every((backup) => /^\d{4}-\d{2}-\d{2}T/u.test(backup.createdAt)));
  assert.ok(history.backups.some((backup) => backup.files.some((file) => file.source === '.env')));
  assert.ok(history.backups.some((backup) => backup.files.some((file) => file.source === 'unknown')));
  assert.equal(JSON.stringify(history).includes(core.BACKUP_DIR), false);
  assert.equal(JSON.stringify(history).includes('super-secret-value'), false);
  assert.equal(JSON.stringify(history).includes('/Users/example'), false);
  assert.equal(JSON.stringify(history).includes('C:\\Users'), false);
  assert.equal(JSON.stringify(history).includes('../outside'), false);
  assert.equal(JSON.stringify(history).toLowerCase().includes('password'), false);
  assert.equal(JSON.stringify(history).toLowerCase().includes('token'), false);
});

test('manual backup can restore StackDesk managed files with pre-restore safety snapshot', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  const envPath = path.join(projectPath, '.env');
  fs.writeFileSync(envPath, 'APP_PORT=8080\nORIGINAL=yes\n');
  const core = await importCoreForWorkspace(workspace, stateDir);

  const project = core.addProject(projectPath);
  const backup = core.createProjectBackup(project.id, { label: 'manual-check' });
  const backupPath = path.join(core.BACKUP_DIR, backup.backup.id);
  fs.writeFileSync(envPath, 'APP_PORT=9999\nBROKEN=yes\n');

  const restored = core.restoreProjectBackup(project.id, backup.backup.id);
  const history = core.listProjectBackups(project.id);
  const restoredEnv = fs.readFileSync(envPath, 'utf8');

  assert.equal(restored.command, 'restore-backup');
  assert.equal(restored.restoredFrom.id, backup.backup.id);
  assert.ok(restored.preRestoreBackup.id.includes('pre-restore-manual-check'));
  assert.ok(restored.restoredFiles.some((file) => file.source === '.env'));
  assert.equal(restoredEnv.includes('ORIGINAL=yes'), true);
  assert.equal(restoredEnv.includes('BROKEN=yes'), false);
  assert.ok(history.backups.some((item) => item.id === backup.backup.id));
  assert.ok(history.backups.some((item) => item.id === restored.preRestoreBackup.id));
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(core.BACKUP_DIR).mode & 0o777, 0o700);
    assert.equal(fs.statSync(backupPath).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(backupPath, '.env')).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.join(backupPath, '.stackdesk-backup.json')).mode & 0o777, 0o600);
  }
});

test('registry rejects unsupported schemaVersion', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), 'schemaVersion: 999\nprojects: []\n');
  const result = runDevctlResult(['registry'], { workspaceRoot: workspace, stateDir });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /schemaVersion/);
});

test('registry rejects duplicate project ids', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [
      { id: 'generic-compose', path: projectPath },
      { id: 'generic-compose', path: projectPath },
    ],
  }));
  const result = runDevctlResult(['registry'], { workspaceRoot: workspace, stateDir });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /duplicate/);
});

test('registry rejects invalid ids', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{ id: 'bad/name', path: projectPath }],
  }));
  const result = runDevctlResult(['registry'], { workspaceRoot: workspace, stateDir });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Project id/);
});

test('registry rejects invalid ports independently', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{ id: 'generic-compose', path: projectPath, webPort: 99999 }],
  }));
  const result = runDevctlResult(['registry'], { workspaceRoot: workspace, stateDir });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /webPort/);
});

test('add rejects duplicate id for a different path without writing the second manifest', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const firstPath = copyGenericFixture(workspace);
  const secondPath = path.join(workspace, 'second-compose');
  fs.cpSync(firstPath, secondPath, { recursive: true });

  JSON.parse(runDevctl(['add', firstPath, '--id', 'shared-id'], { workspaceRoot: workspace, stateDir }));
  const result = runDevctlResult(['add', secondPath, '--id', 'shared-id'], { workspaceRoot: workspace, stateDir });
  const registry = YAML.parse(fs.readFileSync(path.join(stateDir, 'projects.yaml'), 'utf8'));

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /already exists/);
  assert.equal(registry.projects.length, 1);
  assert.equal(registry.projects[0].path, firstPath);
  assert.equal(fs.existsSync(path.join(secondPath, 'dev.project.yaml')), false);
});

test('recipes command lists supported recipes', () => {
  const workspace = tempWorkspace();
  const recipes = JSON.parse(runDevctl(['recipes'], { workspaceRoot: workspace }));

  assert.ok(recipes.some((recipe) => recipe.id === 'generic-compose'));
  assert.ok(recipes.some((recipe) => recipe.id === 'laravel-sail'));
  assert.ok(recipes.some((recipe) => recipe.id === 'node-vite'));
  assert.ok(recipes.some((recipe) => recipe.id === 'node-api'));
  assert.ok(recipes.some((recipe) => recipe.id === 'python-api'));
  assert.ok(recipes.some((recipe) => recipe.id === 'go-api'));
});

test('status reports direct host ports while a project is in traefik mode', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      urls: { traefik: 'http://generic-compose.test' },
    }],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = createRecordingCommandRunner([
    {
      command: 'docker',
      args: ['compose', 'ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({
        Service: 'web',
        Name: 'generic-compose-web-1',
        Project: 'generic-compose',
        State: 'running',
        Status: 'Up 1 minute',
        Health: '',
        Publishers: [
          { URL: '0.0.0.0', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp' },
          { URL: '::', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp' },
          { URL: '127.0.0.1', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp' },
          { URL: '::1', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp' },
        ],
      })}\n`,
    },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    const status = core.statusProject('generic-compose');
    const compact = core.compactProjectStatus(status);

    assert.equal(status.hostPortExposure.ok, false);
    assert.equal(status.hostPortExposure.state, 'direct-host-ports');
    assert.equal(status.hostPortExposure.count, 2);
    assert.equal(status.hostPortExposure.directHostPorts[0].service, 'web');
    assert.deepEqual(status.hostPortExposure.directHostPorts.map((port) => port.host), ['0.0.0.0', '127.0.0.1']);
    assert.equal(status.hostPortExposure.directHostPorts[0].publishedPort, 8080);
    assert.equal(compact.hostPortExposure.count, 2);
    assert.equal(compact.services[0].publishers[0].publishedPort, 8080);
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('status ignores direct host ports outside traefik mode', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'localhost',
      webPort: 80,
      urls: { localhost: 'http://localhost:8080' },
    }],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = createRecordingCommandRunner([
    {
      command: 'docker',
      args: ['compose', 'ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({
        Service: 'web',
        Name: 'generic-compose-web-1',
        Project: 'generic-compose',
        State: 'running',
        Status: 'Up 1 minute',
        Health: '',
        Publishers: [
          { URL: '0.0.0.0', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp' },
        ],
      })}\n`,
    },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    const status = core.statusProject('generic-compose');

    assert.equal(status.hostPortExposure.ok, true);
    assert.equal(status.hostPortExposure.expected, false);
    assert.equal(status.hostPortExposure.state, 'not-traefik');
    assert.equal(status.hostPortExposure.count, 0);
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('status surfaces localhost ports occupied by unregistered Docker containers', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      urls: {
        traefik: 'http://generic-compose.test',
        localhost: 'http://localhost:8080',
      },
      localhostPorts: {
        app: 8080,
      },
    }],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = createRecordingCommandRunner([
    {
      command: 'docker',
      args: ['compose', 'ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({
        Service: 'web',
        Name: 'generic-compose-web-1',
        Project: 'generic-compose',
        State: 'running',
        Status: 'Up 1 minute',
        Health: '',
        Publishers: [],
      })}\n`,
    },
    {
      command: 'docker',
      args: ['ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({
        ID: 'abc123',
        Names: 'external-web-1',
        Image: 'nginx:alpine',
        Labels: 'com.docker.compose.project=external-stack,com.docker.compose.service=web',
        Ports: '0.0.0.0:8080->80/tcp, [::]:8080->80/tcp',
        State: 'running',
      })}\n${JSON.stringify({
        ID: 'def456',
        Names: 'generic-compose-web-1',
        Image: 'nginx:alpine',
        Labels: 'com.docker.compose.project=generic-compose,com.docker.compose.service=web',
        Ports: '0.0.0.0:8081->80/tcp',
        State: 'running',
      })}\n`,
    },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    const status = core.statusProject('generic-compose');
    const compact = core.compactProjectStatus(status);
    const plan = core.switchProject('generic-compose', 'localhost', { dryRun: true });

    assert.equal(status.hostPortExposure.ok, true);
    assert.equal(status.localhostPortConflicts.ok, false);
    assert.equal(status.localhostPortConflicts.count, 1);
    assert.equal(status.localhostPortConflicts.conflicts[0].container, 'external-web-1');
    assert.equal(status.localhostPortConflicts.conflicts[0].composeProject, 'external-stack');
    assert.equal(status.localhostPortConflicts.conflicts[0].port, 8080);
    assert.equal(compact.localhostPortConflicts.count, 1);
    assert.ok(plan.portConflicts.some((conflict) => conflict.source === 'docker' && conflict.container === 'external-web-1'));
    assert.equal(plan.suggestedLocalhostPorts.app, 8081);
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('doctor reports stable check shape', () => {
  const workspace = tempWorkspace();
  const result = runDevctlResult(['doctor'], { workspaceRoot: workspace });
  const report = JSON.parse(result.stdout);

  assert.equal(result.status, report.ok ? 0 : 1);
  assert.equal(typeof report.ok, 'boolean');
  assert.equal(typeof report.environment, 'object');
  assert.equal(Array.isArray(report.nextActions), true);
  assert.equal(Array.isArray(report.checks), true);
  assert.ok(report.checks.some((check) => check.id === 'workspace-root'));
  assert.ok(report.checks.some((check) => check.id === 'registry'));
  assert.ok(report.checks.some((check) => check.id === 'node-version'));
  assert.ok(report.checks.some((check) => check.id === 'package-manager'));
  assert.ok(report.checks.some((check) => check.id === 'runtime-dependencies'));
  assert.ok(report.checks.some((check) => check.id === 'corepack'));
  assert.ok(report.checks.some((check) => check.id === 'pnpm-version'));
  assert.ok(report.checks.some((check) => check.id === 'make'));
  assert.ok(report.checks.some((check) => check.id === 'docker-daemon'));
  assert.ok(report.checks.some((check) => check.id === 'docker-compose-reset'));
  assert.ok(report.checks.some((check) => check.id === 'traefik-compose-config'));
  assert.ok(report.checks.some((check) => check.id === 'portal-compose-config'));
  assert.ok(report.checks.some((check) => check.id === 'host-port-80'));
  assert.ok(report.checks.some((check) => check.id === 'host-port-7777'));
  assert.ok(report.checks.some((check) => check.id === 'dns-stackdesk'));
});

test('doctor warns when traefik mode still publishes direct host ports', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      urls: { traefik: 'http://generic-compose.test' },
    }],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = createRecordingCommandRunner([
    { command: 'corepack', args: ['--version'], status: 0, stdout: '0.34.0\n' },
    { command: 'pnpm', args: ['--version'], status: 0, stdout: '11.0.8\n' },
    { command: 'make', args: ['--version'], status: 0, stdout: 'GNU Make 4.4\n' },
    { command: 'docker', args: ['--version'], status: 0, stdout: 'Docker version 29.0.0\n' },
    { command: 'docker', args: ['compose', 'version'], status: 0, stdout: 'Docker Compose version v2.40.0\n' },
    { command: 'docker', args: ['info', '--format', '{{json .ServerVersion}}'], status: 0, stdout: '"29.0.0"\n' },
    { command: 'docker', args: ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], status: 0, stdout: '"unix:///var/run/docker.sock"\n' },
    {
      command: 'docker',
      args: ['compose', 'ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({
        Service: 'web',
        Name: 'generic-compose-web-1',
        Project: 'generic-compose',
        State: 'running',
        Status: 'Up 1 minute',
        Health: '',
        Publishers: [
          { URL: '0.0.0.0', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp' },
        ],
      })}\n`,
    },
    { command: 'docker', argsPrefix: ['compose', '-f'], status: 0, stdout: '' },
    { command: 'curl', args: ['--version'], status: 0, stdout: 'curl 8.0.0\n' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0, stdout: '[]\n' },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    const report = core.doctorWorkspace({ hostProbes: false });
    const exposure = report.checks.find((check) => check.id === 'project:generic-compose:traefik-host-ports');

    assert.equal(report.ok, true);
    assert.equal(exposure.ok, false);
    assert.equal(exposure.severity, 'warning');
    assert.equal(exposure.details.count, 1);
    assert.match(exposure.message, /direct host port/);
    assert.ok(report.nextActions.some((action) => action.id === 'project:generic-compose:traefik-host-ports'));
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('doctor honors a custom portal port in checks and environment', () => {
  const workspace = tempWorkspace();
  const result = runDevctlResult(['doctor'], {
    workspaceRoot: workspace,
    env: {
      DEV_PORTAL_PORT: '8888',
      PUBLIC_FALLBACK_URL: 'http://127.0.0.1:8888',
    },
  });
  const report = JSON.parse(result.stdout);
  const portalPort = report.checks.find((check) => check.id === 'host-port-8888');

  assert.equal(report.environment.portal.port, 8888);
  assert.equal(report.environment.portal.fallbackUrl, 'http://127.0.0.1:8888');
  assert.equal(portalPort.details.port, 8888);
});

test('doctor reports backup directories outside the workspace root', () => {
  const workspace = tempWorkspace();
  const result = runDevctlResult(['doctor'], {
    workspaceRoot: workspace,
    env: {
      DEV_WORKSPACE_BACKUP_DIR: path.join(os.tmpdir(), 'stackdesk-outside-backups'),
    },
  });
  const report = JSON.parse(result.stdout);
  const statePaths = report.checks.find((check) => check.id === 'state-paths');

  assert.equal(statePaths.ok, false);
  assert.match(statePaths.message, /Backup directory must stay inside/);
});

test('doctor can skip host probes for portal/container diagnostics', () => {
  const runner = createRecordingCommandRunner([
    { command: 'corepack', args: ['--version'], status: 0, stdout: '0.34.0\n' },
    { command: 'pnpm', args: ['--version'], status: 0, stdout: '11.0.8\n' },
    { command: 'make', args: ['--version'], status: 0, stdout: 'GNU Make 4.4\n' },
    { command: 'docker', args: ['--version'], status: 0, stdout: 'Docker version 28.0.0\n' },
    { command: 'docker', args: ['compose', 'version'], status: 0, stdout: 'Docker Compose version v2.38.0\n' },
    { command: 'docker', args: ['info', '--format', '{{json .ServerVersion}}'], status: 0, stdout: '"28.0.0"\n' },
    { command: 'docker', args: ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], status: 0, stdout: '"unix:///var/run/docker.sock"\n' },
    { command: 'docker', argsPrefix: ['compose', '-f'], status: 0, stdout: '' },
    { command: 'curl', args: ['--version'], status: 0, stdout: 'curl 8.0.0\n' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0, stdout: '[]\n' },
  ]);

  setCommandRunnerForTests(runner);
  try {
    const report = doctorWorkspace({ hostProbes: false });

    assert.equal(report.environment.diagnostics.hostProbes, false);
    assert.equal(report.environment.diagnostics.hostToolProbes, true);
    assert.equal(report.checks.some((check) => check.id.startsWith('host-port-')), false);
    assert.equal(report.checks.some((check) => check.id.startsWith('dns-')), false);
    assert.equal(runner.calls.some((call) => call.command === process.execPath), false);
  } finally {
    resetCommandRunnerForTests();
  }
});

test('portal doctor skips host tool probes that belong to the host CLI', () => {
  const runner = createRecordingCommandRunner([
    { command: 'docker', args: ['--version'], status: 0, stdout: 'Docker version 28.0.0\n' },
    { command: 'docker', args: ['compose', 'version'], status: 0, stdout: 'Docker Compose version v2.38.0\n' },
    { command: 'docker', args: ['info', '--format', '{{json .ServerVersion}}'], status: 0, stdout: '"28.0.0"\n' },
    { command: 'docker', args: ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], status: 0, stdout: '"unix:///var/run/docker.sock"\n' },
    { command: 'docker', argsPrefix: ['compose', '-f'], status: 0, stdout: '' },
    { command: 'curl', args: ['--version'], status: 0, stdout: 'curl 8.0.0\n' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0, stdout: '[]\n' },
  ]);

  setCommandRunnerForTests(runner);
  try {
    const report = doctorWorkspace({ source: 'portal', hostProbes: false });

    assert.equal(report.environment.diagnostics.hostProbes, false);
    assert.equal(report.environment.diagnostics.hostToolProbes, false);
    assert.ok(report.checks.some((check) => check.id === 'host-tool-probes' && check.ok));
    assert.equal(report.checks.some((check) => check.id === 'pnpm-version'), false);
    assert.equal(runner.calls.some((call) => ['corepack', 'pnpm', 'make'].includes(call.command)), false);
  } finally {
    resetCommandRunnerForTests();
  }
});

test('portal compose fallback URL follows custom portal port', () => {
  const result = spawnSync('docker', ['compose', '-f', 'dev-portal/compose.yaml', 'config'], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      DEV_PORTAL_PORT: '8888',
      FORCE_COLOR: '0',
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PUBLIC_FALLBACK_URL: http:\/\/127\.0\.0\.1:8888/);
  assert.match(result.stdout, /published: "8888"/);
});

test('doctor distinguishes Docker daemon failures from Docker CLI availability', () => {
  const runner = createRecordingCommandRunner([
    { command: 'corepack', args: ['--version'], status: 0, stdout: '0.34.0\n' },
    { command: 'pnpm', args: ['--version'], status: 0, stdout: '11.0.8\n' },
    { command: 'make', args: ['--version'], status: 0, stdout: 'GNU Make 4.4\n' },
    { command: 'docker', args: ['--version'], status: 0, stdout: 'Docker version 28.0.0\n' },
    { command: 'docker', args: ['compose', 'version'], status: 0, stdout: 'Docker Compose version v2.38.0\n' },
    { command: 'docker', args: ['info', '--format', '{{json .ServerVersion}}'], status: 1, stderr: 'Cannot connect to the Docker daemon\n' },
    { command: 'docker', args: ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], status: 0, stdout: '"unix:///var/run/docker.sock"\n' },
    {
      command: 'docker',
      argsPrefix: ['compose', '-f'],
      run(request) {
        if (request.args.includes('--quiet')) {
          return { status: 0, stdout: '' };
        }

        return {
          status: 0,
          stdout: `services:
  app:
    image: nginx:alpine
    expose:
      - "80"
`,
        };
      },
    },
    { command: 'curl', args: ['--version'], status: 0, stdout: 'curl 8.0.0\n' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 1, stderr: 'network web not found\n' },
    { command: process.execPath, argsPrefix: ['-e'], status: 0, stdout: 'ok\n' },
  ]);

  setCommandRunnerForTests(runner);
  try {
    const report = doctorWorkspace();
    const dockerCli = report.checks.find((check) => check.id === 'docker-cli');
    const dockerDaemon = report.checks.find((check) => check.id === 'docker-daemon');
    const webNetwork = report.checks.find((check) => check.id === 'docker-network-web');

    assert.equal(dockerCli.ok, true);
    assert.equal(dockerDaemon.ok, false);
    assert.equal(dockerDaemon.severity, 'error');
    assert.equal(webNetwork.ok, false);
    assert.equal(webNetwork.severity, 'warning');
    assert.equal(report.ok, false);
    assert.ok(report.nextActions.some((action) => action.id === 'docker-daemon'));
  } finally {
    resetCommandRunnerForTests();
  }
});

test('doctor port checks distinguish permission failures from busy ports', () => {
  const runner = createRecordingCommandRunner([
    { command: 'corepack', args: ['--version'], status: 0, stdout: '0.34.0\n' },
    { command: 'pnpm', args: ['--version'], status: 0, stdout: '11.0.8\n' },
    { command: 'make', args: ['--version'], status: 0, stdout: 'GNU Make 4.4\n' },
    { command: 'docker', args: ['--version'], status: 0, stdout: 'Docker version 28.0.0\n' },
    { command: 'docker', args: ['compose', 'version'], status: 0, stdout: 'Docker Compose version v2.38.0\n' },
    { command: 'docker', args: ['info', '--format', '{{json .ServerVersion}}'], status: 0, stdout: '"28.0.0"\n' },
    { command: 'docker', args: ['context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'], status: 0, stdout: '"unix:///var/run/docker.sock"\n' },
    {
      command: 'docker',
      argsPrefix: ['compose', '-f'],
      run(request) {
        if (request.args.includes('--quiet')) {
          return { status: 0, stdout: '' };
        }

        return {
          status: 0,
          stdout: `services:
  app:
    image: nginx:alpine
    expose:
      - "80"
`,
        };
      },
    },
    { command: 'curl', args: ['--version'], status: 0, stdout: 'curl 8.0.0\n' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0, stdout: '[]\n' },
    {
      command: process.execPath,
      argsPrefix: ['-e'],
      run(request) {
        if (request.args[1].includes('node:dns')) {
          return { status: 0, stdout: '127.0.0.1\n' };
        }
        const port = request.args[2];
        if (port === '80') {
          return { status: 4, stderr: 'EPERM listen EPERM: operation not permitted 127.0.0.1:80\n' };
        }
        return { status: 2, stderr: 'EADDRINUSE listen EADDRINUSE: address already in use 127.0.0.1:7777\n' };
      },
    },
  ]);

  setCommandRunnerForTests(runner);
  try {
    const report = doctorWorkspace();
    const traefikPort = report.checks.find((check) => check.id === 'host-port-80');
    const portalPort = report.checks.find((check) => check.id === 'host-port-7777');

    assert.equal(traefikPort.details.state, 'permission-denied');
    assert.match(traefikPort.message, /could not be checked/);
    assert.equal(portalPort.details.state, 'in-use');
    assert.match(portalPort.message, /already in use/);
  } finally {
    resetCommandRunnerForTests();
  }
});

test('command runner adapter can simulate Docker compose service discovery', () => {
  const fixture = path.join(repoRoot, 'examples', 'fixtures', 'node-api');
  const runner = createRecordingCommandRunner([{
    command: 'docker',
    args: ['compose', '-f', 'compose.yaml', 'config', '--services'],
    status: 0,
    stdout: 'db\napi\n',
  }]);

  setCommandRunnerForTests(runner);
  try {
    const scan = scanProjectCore(fixture);
    assert.equal(scan.appService, 'api');
    assert.equal(scan.recipe, 'node-api');
  } finally {
    resetCommandRunnerForTests();
  }

  assert.deepEqual(runner.calls[0].args, ['compose', '-f', 'compose.yaml', 'config', '--services']);
  assert.ok(runner.calls.every((call) => call.command === 'docker' && call.args.includes('config')));
});

test('project lifecycle commands use operation-specific Docker compose timeouts', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      urls: { traefik: 'http://generic-compose.test' },
    }],
  }));

  const previousStartTimeout = process.env.STACKDESK_START_TIMEOUT_MS;
  process.env.STACKDESK_START_TIMEOUT_MS = '700000';
  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = core.createRecordingCommandRunner([
    { command: 'docker', args: ['compose', 'up', '-d'], status: 0 },
    { command: 'docker', args: ['compose', 'stop'], status: 0 },
    { command: 'docker', args: ['compose', 'restart'], status: 0 },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    core.startProject('generic-compose');
    core.stopProject('generic-compose');
    core.restartProject('generic-compose');

    assert.equal(runner.calls[0].timeout, 700000);
    assert.equal(runner.calls[1].timeout, 300000);
    assert.equal(runner.calls[2].timeout, 600000);
  } finally {
    core.resetCommandRunnerForTests();
    restoreEnv('STACKDESK_START_TIMEOUT_MS', previousStartTimeout);
  }
});

test('recovery plan uses docker compose up for partial registered projects', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      urls: { traefik: 'http://generic-compose.test' },
    }],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = core.createRecordingCommandRunner([
    {
      command: 'docker',
      args: ['compose', 'ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({ Service: 'web', State: 'running', Status: 'Up 1 minute', Publishers: [] })}\n${JSON.stringify({ Service: 'db', State: 'exited', Status: 'Exited', Publishers: [] })}\n`,
    },
    { command: 'docker', args: ['ps', '--format', 'json'], status: 0, stdout: '' },
    { command: 'docker', args: ['network', 'inspect', 'web'], status: 0 },
    {
      command: 'docker',
      args: ['compose', '-p', 'stackdesk-traefik', '-f', path.join(repoRoot, '_infra', 'traefik', 'compose.yaml'), 'ps', '--format', 'json'],
      status: 0,
      stdout: `${JSON.stringify({ Service: 'traefik', State: 'running', Status: 'Up 1 minute' })}\n`,
    },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    const plan = core.getRecoveryPlan({ projectId: 'generic-compose' });

    assert.equal(plan.ready, true);
    assert.equal(plan.actions.length, 1);
    assert.equal(plan.actions[0].kind, 'project');
    assert.equal(plan.actions[0].recoverable, true);
    assert.deepEqual(plan.actions[0].commands[0], ['docker', 'compose', 'up', '-d']);
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('recovery plan does not propose infra writes when Docker is unreadable', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = core.createRecordingCommandRunner([
    {
      command: 'docker',
      args: ['network', 'inspect', 'web'],
      status: 1,
      stderr: 'permission denied while trying to connect to the docker API',
    },
    {
      command: 'docker',
      args: ['compose', '-p', 'stackdesk-traefik', '-f', path.join(repoRoot, '_infra', 'traefik', 'compose.yaml'), 'ps', '--format', 'json'],
      status: 1,
      stderr: 'permission denied while trying to connect to the docker API',
    },
  ]);

  core.setCommandRunnerForTests(runner);
  try {
    const plan = core.getRecoveryPlan();

    assert.equal(plan.ready, false);
    assert.equal(plan.actions.length, 1);
    assert.equal(plan.actions[0].kind, 'infra');
    assert.equal(plan.actions[0].recoverable, false);
    assert.deepEqual(plan.actions[0].commands, []);
    assert.match(plan.warnings[0], /could not be inspected/u);
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('verify can persist sanitized HTTP evidence history', async () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      name: 'Generic Compose',
      type: 'docker-compose',
      path: projectPath,
      composeProject: 'generic-compose',
      appService: 'web',
      activeMode: 'traefik',
      webPort: 80,
      urls: { traefik: 'http://generic-compose.test' },
    }],
  }));

  const core = await importCoreForWorkspace(workspace, stateDir);
  const runner = core.createRecordingCommandRunner([{
    command: 'curl',
    argsPrefix: ['-L', '-sS', '-o', '/dev/null'],
    status: 0,
    stdout: '200\thttp://generic-compose.test/\t0.012',
  }]);

  core.setCommandRunnerForTests(runner);
  try {
    const checks = core.verifyProject('generic-compose', { persist: true, source: 'test' });
    const history = core.listProjectVerificationHistory('generic-compose');

    assert.equal(checks[0].ok, true);
    assert.equal(history.count, 1);
    assert.equal(history.latest.summary.ok, 1);
    assert.equal(history.latest.checks[0].url, 'http://generic-compose.test/');
    assert.equal(fs.existsSync(path.join(stateDir, 'http-verification.jsonl')), true);
  } finally {
    core.resetCommandRunnerForTests();
  }
});

test('misconfigured fixture scans with review warnings and add does not write', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = createMisconfiguredFixture(workspace);
  const scan = JSON.parse(runDevctl(['scan', projectPath], { workspaceRoot: workspace, stateDir }));
  const add = runDevctlResult(['add', projectPath], { workspaceRoot: workspace, stateDir });

  assert.equal(scan.needsReview, true);
  assert.ok(scan.warnings.some((warning) => warning.includes('compose')));
  assert.notEqual(add.status, 0);
  assert.equal(fs.existsSync(path.join(stateDir, 'projects.yaml')), false);
  assert.equal(fs.existsSync(path.join(projectPath, 'dev.project.yaml')), false);
});

test('switch rejects unsafe composeFile and envTemplate paths before writing', () => {
  const workspace = tempWorkspace();
  const stateDir = path.join(workspace, '.state');
  const projectPath = copyGenericFixture(workspace);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'projects.yaml'), YAML.stringify({
    schemaVersion: 1,
    root: workspace,
    projects: [{
      id: 'generic-compose',
      path: projectPath,
      modes: {
        traefik: {
          composeFile: '../secret.yaml',
          envTemplate: '../../.env',
        },
      },
    }],
  }));
  const result = runDevctlResult(['switch', 'generic-compose', '--mode', 'traefik'], {
    workspaceRoot: workspace,
    stateDir,
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /project path|relative/);
  assert.equal(fs.existsSync(path.join(projectPath, 'docker-compose.override.yml')), false);
});
