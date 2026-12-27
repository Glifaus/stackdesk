import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import YAML from 'yaml';
import { compareComposeConfigs } from '../_dev/lib/compose-safety.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..');
const devctl = path.join(repoRoot, 'devctl');

const APP_WITH_DB = `services:
  web:
    image: nginx:alpine
    ports: ["8080:80"]
    depends_on: [db]
  db:
    image: postgres:16-alpine
    volumes: ["data:/var/lib/postgresql/data"]
volumes:
  data: {}
`;

const ISOLATING_MODE = 'services:\n  web:\n    networks: [web]\nnetworks:\n  web:\n    external: true\n';

const SAIL = (mail) => `services:
  laravel.test:
    image: nginx:alpine
    ports: ["8080:80"]
    networks: [sail]
  mysql:
    image: mysql:8
    networks: [sail]
  ${mail}:
    image: alpine:3.20
    networks: [sail]
networks:
  sail:
    driver: bridge
`;

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of ['COMPOSE_PROJECT_NAME', 'COMPOSE_FILE', 'APP_PORT', 'APP_URL', 'APP_HOST']) {
    delete env[key];
  }
  return env;
}

function workspaceWith(folder, files) {
  const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-safety-')));
  const projectPath = path.join(workspace, folder);
  for (const [name, content] of Object.entries({ '.env': 'APP_NAME=demo\n', ...files })) {
    const target = path.join(projectPath, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return { workspace, projectPath };
}

function run(workspace, ...args) {
  return spawnSync(devctl, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    env: cleanEnv({
      DEV_WORKSPACE_ROOT: workspace,
      DEV_WORKSPACE_STATE_DIR: path.join(workspace, '.state'),
      FORCE_COLOR: '0',
    }),
  });
}

function runOk(workspace, ...args) {
  const result = run(workspace, ...args);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function composeConfig(projectPath, args = []) {
  const result = spawnSync('docker', ['compose', ...args, 'config', '--format', 'json'], {
    cwd: projectPath,
    encoding: 'utf8',
    env: cleanEnv(),
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function managedConfig(project) {
  const mode = path.join('compose.modes', `compose.${project.activeMode}.yaml`);
  return composeConfig(project.path, project.modeStrategy === 'compose-file-chain'
    ? ['-p', project.composeProject, '-f', project.composeFile, '-f', mode]
    : []);
}

function snapshotFiles(directory) {
  return Object.fromEntries(fs.readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
    .map((file) => [path.relative(directory, file), fs.readFileSync(file, 'utf8')]));
}

function volumeNames(config) {
  return Object.values(config.volumes ?? {}).map((volume) => volume.name).sort();
}

function routerLabels(projectPath, service = 'web') {
  const content = fs.readFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), 'utf8');
  return YAML.parse(content, { logLevel: 'silent' }).services[service].labels;
}

const RECIPE_FILES = {
  generic: {},
  'node-vite': { 'package.json': JSON.stringify({ scripts: { dev: 'vite' }, devDependencies: { vite: '7.0.0' } }) },
  'node-api': { 'package.json': JSON.stringify({ scripts: { dev: 'node server.js' }, dependencies: { express: '5.0.0' } }) },
};

for (const [recipe, files] of Object.entries(RECIPE_FILES)) {
  test(`traefik mode keeps the app on the implicit default network (${recipe})`, () => {
    const { workspace } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB, ...files });
    const config = managedConfig(runOk(workspace, 'onboard', 'shop'));

    assert.deepEqual(Object.keys(config.services.web.networks).sort(), ['default', 'web']);
    assert.deepEqual(Object.keys(config.services.db.networks), ['default']);
  });
}

test('traefik mode keeps explicitly declared networks without adding default', () => {
  const compose = `services:
  web:
    image: nginx:alpine
    ports: ["8080:80"]
    networks: [backend]
  db:
    image: postgres:16-alpine
    networks: [backend]
networks:
  backend: {}
`;
  const { workspace } = workspaceWith('shop', { 'compose.yaml': compose });
  const config = managedConfig(runOk(workspace, 'onboard', 'shop'));

  assert.deepEqual(Object.keys(config.services.web.networks).sort(), ['backend', 'web']);
});

test('sail projects without a sail network keep the network they use', () => {
  const compose = SAIL('mailpit').replaceAll('sail', 'internal');
  const { workspace } = workspaceWith('shop', { 'compose.yaml': compose, 'vendor/bin/sail': '#!/bin/sh\n' });
  const project = runOk(workspace, 'onboard', 'shop');

  assert.equal(project.recipe, 'laravel-sail');
  assert.deepEqual(Object.keys(managedConfig(project).services['laravel.test'].networks).sort(), ['internal', 'web']);
  runOk(workspace, 'switch', 'shop', '--mode', 'localhost');
  assert.deepEqual(Object.keys(composeConfig(project.path).services['laravel.test'].networks), ['internal']);
});

test('a project reached through a symlinked folder is not reported as changed', { skip: process.platform === 'win32' }, () => {
  const { workspace, projectPath } = workspaceWith('real-shop', {
    'compose.yaml': APP_WITH_DB.replace('ports: ["8080:80"]', 'ports: ["8080:80"]\n    volumes: ["./src:/app"]'),
    'src/index.html': 'ok',
  });
  const link = path.join(path.dirname(workspace), `${path.basename(workspace)}-link`);
  fs.symlinkSync(workspace, link);
  const project = runOk(link, 'onboard', path.join(link, path.basename(projectPath)));
  assert.equal(project.id, 'real-shop');

  const inherited = spawnSync(devctl, ['switch', 'real-shop', '--mode', 'localhost'], {
    cwd: path.join(link, 'real-shop'),
    encoding: 'utf8',
    env: cleanEnv({
      DEV_WORKSPACE_ROOT: link,
      DEV_WORKSPACE_STATE_DIR: path.join(link, '.state'),
      PWD: path.join(link, 'real-shop'),
    }),
  });
  assert.equal(inherited.status, 0, inherited.stderr);
});

const NAME_CASES = [
  ['folder with underscore', 'my_shop', {}, 'my_shop'],
  ['folder in camelCase', 'myShop', {}, 'myshop'],
  ['folder with dots', 'my.shop', {}, 'myshop'],
  ['COMPOSE_PROJECT_NAME in .env', 'shop', { '.env': 'COMPOSE_PROJECT_NAME=legacy_shop\n' }, 'legacy_shop'],
  ['top-level name', 'shop', { 'compose.yaml': `name: named_shop\n${APP_WITH_DB}` }, 'named_shop'],
  ['name in the user override', 'shop', { 'docker-compose.override.yml': 'name: override_shop\n' }, 'override_shop'],
];

for (const [label, folder, files, expected] of NAME_CASES) {
  test(`onboarding keeps the Compose project name and volumes: ${label}`, () => {
    const { workspace, projectPath } = workspaceWith(folder, { 'compose.yaml': APP_WITH_DB, ...files });
    const before = composeConfig(projectPath);
    assert.equal(before.name, expected);

    const project = runOk(workspace, 'onboard', folder);
    const after = managedConfig(project);

    assert.equal(project.composeProject, expected);
    assert.equal(after.name, expected);
    assert.deepEqual(volumeNames(after), volumeNames(before));
    assert.match(fs.readFileSync(path.join(projectPath, '.env'), 'utf8'), new RegExp(`^COMPOSE_PROJECT_NAME=${expected}$`, 'mu'));
  });
}

test('an explicit compose project name is still honored', () => {
  const { workspace } = workspaceWith('my_shop', { 'compose.yaml': APP_WITH_DB });
  const project = runOk(workspace, 'onboard', 'my_shop', '--compose-project', 'chosen');

  assert.equal(project.composeProject, 'chosen');
});

test('sail projects without mailpit get a valid configuration and no mailpit URL', () => {
  const { workspace, projectPath } = workspaceWith('shop', {
    'compose.yaml': SAIL('mailhog'),
    'vendor/bin/sail': '#!/bin/sh\n',
  });
  const project = runOk(workspace, 'onboard', 'shop');

  assert.equal(project.urls.mailpit, undefined);
  assert.deepEqual(Object.keys(managedConfig(project).services).sort(), ['laravel.test', 'mailhog', 'mysql']);
  assert.doesNotMatch(fs.readFileSync(path.join(projectPath, '.env'), 'utf8'), /MAILPIT/u);
  const switched = runOk(workspace, 'switch', 'shop', '--mode', 'localhost');
  assert.equal(switched.urls.mailpit, undefined);
  composeConfig(projectPath);
});

test('switching HTTPS off and on again keeps the Traefik file valid and complete', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
  const file = path.join(projectPath, 'compose.modes', 'compose.traefik.yaml');
  runOk(workspace, 'onboard', 'shop', '--https');
  const secure = fs.readFileSync(file, 'utf8');

  managedConfig(runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--http'));
  const plain = routerLabels(projectPath).join('\n');
  assert.doesNotMatch(plain, /websecure|tls=true|https-redirect|-http\./u);
  assert.match(plain, /routers\.shop\.entrypoints=web$/mu);

  managedConfig(runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--https'));
  assert.equal(fs.readFileSync(file, 'utf8'), secure);
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--https');
  assert.equal(fs.readFileSync(file, 'utf8'), secure);
});

test('switching HTTPS off keeps hand-written changes in the Traefik file', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
  const file = path.join(projectPath, 'compose.modes', 'compose.traefik.yaml');
  runOk(workspace, 'onboard', 'shop', '--https');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
    .replace('    labels:\n', '    environment:\n      CUSTOM: "1"\n    labels:\n      - "custom.label=yes"\n'));

  const config = managedConfig(runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--http'));
  assert.equal(config.services.web.environment.CUSTOM, '1');
  assert.equal(config.services.web.labels['custom.label'], 'yes');
  assert.doesNotMatch(routerLabels(projectPath).join('\n'), /websecure|tls=true|https-redirect/u);

  runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--https');
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--https');
  const labels = routerLabels(projectPath);
  assert.equal(labels.filter((label) => label === 'traefik.http.routers.shop.tls=true').length, 1);
  assert.ok(labels.includes('traefik.http.routers.shop.entrypoints=websecure'));
});

const BLOCKED_CASES = [
  ['pinned volume names in the user override', {
    'docker-compose.override.yml': 'volumes:\n  data:\n    name: precious_data\n',
  }, /precious_data/u],
  ['loopback-only ports in the user override', {
    'docker-compose.override.yml': 'services:\n  db:\n    ports: !override ["127.0.0.1:5432:5432"]\n',
    'compose.yaml': APP_WITH_DB.replace('image: postgres:16-alpine', 'image: postgres:16-alpine\n    ports: ["5432:5432"]'),
  }, /5432/u],
  ['app sharing the host network', {
    'compose.yaml': APP_WITH_DB.replace('ports: ["8080:80"]', 'network_mode: host'),
  }, /network_mode/u],
  ['user override that hides a published port', {
    'docker-compose.override.yml': 'services:\n  db:\n    ports: !reset []\n',
    'compose.yaml': APP_WITH_DB.replace('image: postgres:16-alpine', 'image: postgres:16-alpine\n    ports: ["5432:5432"]'),
  }, /port 5432/u],
  ['stale mode file that isolates the app', {
    'compose.modes/compose.traefik.yaml': ISOLATING_MODE,
  }, /compose\.modes/u],
];

for (const [label, files, expected] of BLOCKED_CASES) {
  test(`onboarding refuses to write when it would break the project: ${label}`, () => {
    const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB, ...files });
    const before = snapshotFiles(workspace);

    const preview = runOk(workspace, 'preview', 'shop');
    assert.equal(preview.ready, false);
    assert.match(preview.reason, expected);
    assert.ok(preview.configIssues.length > 0);

    const result = run(workspace, 'onboard', 'shop');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
    assert.deepEqual(snapshotFiles(projectPath), Object.fromEntries(Object.entries(before)
      .map(([file, content]) => [path.relative('shop', file), content])));
    assert.deepEqual(runOk(workspace, 'registry').projects, []);
  });
}

test('sail onboarding does not replace an override StackDesk did not write', () => {
  const override = 'services:\n  mysql:\n    environment:\n      TUNED: "1"\n';
  const { workspace, projectPath } = workspaceWith('shop', {
    'compose.yaml': SAIL('mailpit'),
    'vendor/bin/sail': '#!/bin/sh\n',
    'docker-compose.override.yml': override,
  });

  assert.match(runOk(workspace, 'preview', 'shop').reason, /docker-compose\.override\.yml/u);
  const result = run(workspace, 'onboard', 'shop');
  assert.notEqual(result.status, 0);
  assert.equal(fs.readFileSync(path.join(projectPath, 'docker-compose.override.yml'), 'utf8'), override);

  runOk(workspace, 'onboard', 'shop', '--allow-config-changes');
  assert.match(fs.readFileSync(path.join(projectPath, 'docker-compose.override.yml'), 'utf8'), /traefik\.enable/u);
});

test('allowing config changes never accepts an invalid Compose configuration', () => {
  const { workspace } = workspaceWith('shop', {
    'compose.yaml': APP_WITH_DB.replace('ports: ["8080:80"]', 'network_mode: host'),
  });
  assert.notEqual(run(workspace, 'onboard', 'shop', '--allow-config-changes').status, 0);
});

test('switch and prepare refuse before touching a project they would break', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
  runOk(workspace, 'onboard', 'shop', '--mode', 'localhost');
  fs.writeFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), ISOLATING_MODE);
  const before = snapshotFiles(projectPath);

  const plan = runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--dry-run');
  assert.match(plan.warnings.join('\n'), /db/u);
  assert.ok(plan.configIssues.length > 0);
  assert.notEqual(run(workspace, 'switch', 'shop', '--mode', 'traefik').status, 0);
  assert.deepEqual(snapshotFiles(projectPath), before);

  runOk(workspace, 'switch', 'shop', '--mode', 'localhost');
});

test('prepare and its dry run refuse a stale mode file that isolates the app', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
  runOk(workspace, 'onboard', 'shop');
  fs.writeFileSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'), ISOLATING_MODE);
  const before = snapshotFiles(projectPath);

  assert.match(runOk(workspace, 'prepare', 'shop', '--dry-run').configIssues.join('\n'), /db/u);
  assert.notEqual(run(workspace, 'prepare', 'shop').status, 0);
  assert.notEqual(run(workspace, 'switch', 'shop', '--mode', 'traefik').status, 0);
  assert.deepEqual(snapshotFiles(projectPath), before);

  fs.rmSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'));
  managedConfig(runOk(workspace, 'switch', 'shop', '--mode', 'traefik'));
});

test('secrets in .env never reach the config check output', () => {
  const { workspace } = workspaceWith('shop', {
    '.env': 'DB_PASSWORD=hunter2-secret\n',
    'compose.yaml': APP_WITH_DB.replace('ports: ["8080:80"]', 'network_mode: host\n    environment: ["DB_PASSWORD=${DB_PASSWORD}"]'),
  });
  const preview = run(workspace, 'preview', 'shop');
  const apply = run(workspace, 'onboard', 'shop');
  assert.doesNotMatch(`${preview.stdout}${preview.stderr}${apply.stdout}${apply.stderr}`, /hunter2-secret/u);
});

// Cases found by independent review.

const SAIL_BIN = { 'vendor/bin/sail': '#!/bin/sh\n' };
const read = (projectPath, file) => fs.readFileSync(path.join(projectPath, file), 'utf8');
const write = (projectPath, file, content) => {
  fs.mkdirSync(path.dirname(path.join(projectPath, file)), { recursive: true });
  fs.writeFileSync(path.join(projectPath, file), content);
};

function editRegistry(workspace, change) {
  const file = path.join(workspace, '.state', 'projects.yaml');
  const registry = YAML.parse(fs.readFileSync(file, 'utf8'));
  change(registry.projects[0]);
  fs.writeFileSync(file, YAML.stringify(registry));
}

for (const [label, name, env, expected] of [
  ['default value', '${SHOP_NAME:-special_shop}', '', 'special_shop'],
  ['value from .env', '${STACK_NAME}', 'STACK_NAME=acme\n', 'acme'],
]) {
  test(`an interpolated project name is read as Compose resolves it: ${label}`, () => {
    const { workspace } = workspaceWith('shop', { 'compose.yaml': `name: ${name}\n${APP_WITH_DB}`, '.env': `A=1\n${env}` });
    assert.equal(runOk(workspace, 'onboard', 'shop').composeProject, expected);
  });
}

test('two projects cannot silently share a Compose project name', () => {
  const { workspace } = workspaceWith('blog/app', { 'compose.yaml': APP_WITH_DB });
  fs.cpSync(path.join(workspace, 'blog'), path.join(workspace, 'store'), { recursive: true });
  runOk(workspace, 'onboard', 'blog/app');

  assert.match(runOk(workspace, 'preview', 'store/app').reason, /blog.*--compose-project/su);
  for (const command of ['onboard', 'add']) {
    const result = run(workspace, command, 'store/app');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /--compose-project/u);
  }
  assert.equal(runOk(workspace, 'onboard', 'store/app', '--compose-project', 'store').composeProject, 'store');
});

test('a project registered with a wrong name is not renamed by a later switch or prepare', () => {
  const { workspace, projectPath } = workspaceWith('My_Shop', { 'compose.yaml': APP_WITH_DB });
  runOk(workspace, 'add', 'My_Shop');
  editRegistry(workspace, (project) => { project.composeProject = 'my-shop'; });
  const before = snapshotFiles(projectPath);

  for (const args of [['switch', 'my-shop', '--mode', 'traefik'], ['prepare', 'my-shop']]) {
    const result = run(workspace, ...args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /my_shop/u);
  }
  assert.deepEqual(snapshotFiles(projectPath), before);
});

test('an unused profile that Compose cannot load does not disable the check', () => {
  const extra = `  web-prod:
    image: nginx:alpine
    profiles: [prod]
    env_file: .env.production
`;
  const { workspace } = workspaceWith('shop', {
    'compose.yaml': APP_WITH_DB.replace('volumes:\n  data', `${extra}volumes:\n  data`),
    'compose.modes/compose.traefik.yaml': ISOLATING_MODE,
  });
  const result = run(workspace, 'onboard', 'shop');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /db/u);
});

test('a current configuration Compose cannot read stops the operation instead of skipping the check', () => {
  const broken = 'services:\n  mysql:\n    ports: {bad\n';
  const { workspace, projectPath } = workspaceWith('shop', {
    'compose.yaml': SAIL('mailpit'), ...SAIL_BIN, 'docker-compose.override.yml': broken,
  });
  assert.notEqual(run(workspace, 'onboard', 'shop').status, 0);
  assert.equal(read(projectPath, 'docker-compose.override.yml'), broken);
});

test('a broken StackDesk override is reported and can be repaired', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': SAIL('mailhog'), ...SAIL_BIN });
  runOk(workspace, 'onboard', 'shop');
  const broken = `${read(projectPath, 'docker-compose.override.yml')}`.replace('services:\n', 'services:\n  mailpit:\n    expose: ["8025"]\n');
  write(projectPath, 'docker-compose.override.yml', broken);
  write(projectPath, 'compose.modes/compose.traefik.yaml', broken);

  const result = run(workspace, 'switch', 'shop', '--mode', 'traefik');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /docker-compose\.override\.yml/u);
  fs.rmSync(path.join(projectPath, 'docker-compose.override.yml'));
  fs.rmSync(path.join(projectPath, 'compose.modes', 'compose.traefik.yaml'));
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik');
  composeConfig(projectPath);
});

test('registering first does not let a switch replace the user override', () => {
  const override = 'services:\n  mysql:\n    environment:\n      TUNED: "1"\n';
  const { workspace, projectPath } = workspaceWith('shop', {
    'compose.yaml': SAIL('mailpit'), ...SAIL_BIN, 'docker-compose.override.yml': override,
  });
  runOk(workspace, 'add', 'shop');
  assert.ok(runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--dry-run').configIssues.length > 0);
  assert.notEqual(run(workspace, 'switch', 'shop', '--mode', 'traefik').status, 0);
  assert.equal(read(projectPath, 'docker-compose.override.yml'), override);
});

test('editing a mode file and switching again applies it, but a hand-edited override is protected', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': SAIL('mailpit'), ...SAIL_BIN });
  runOk(workspace, 'onboard', 'shop');
  const mode = 'compose.modes/compose.traefik.yaml';
  write(projectPath, mode, read(projectPath, mode).replace('    labels:\n', '    environment:\n      EDITED: "1"\n    labels:\n'));
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik');
  assert.match(read(projectPath, 'docker-compose.override.yml'), /EDITED/u);

  write(projectPath, 'docker-compose.override.yml', `${read(projectPath, 'docker-compose.override.yml')}# mine\n`);
  assert.notEqual(run(workspace, 'switch', 'shop', '--mode', 'localhost').status, 0);
  assert.match(read(projectPath, 'docker-compose.override.yml'), /# mine/u);
});

test('sail stops when Compose would not load the override StackDesk writes', () => {
  for (const files of [
    { 'compose.override.yaml': 'services:\n  mysql:\n    environment: {A: "1"}\n' },
    { '.env': 'COMPOSE_FILE=compose.yaml:extra.yaml\n', 'extra.yaml': 'services:\n  mysql:\n    environment: {A: "1"}\n' },
  ]) {
    const { workspace } = workspaceWith('shop', { 'compose.yaml': SAIL('mailpit'), ...SAIL_BIN, ...files });
    const result = run(workspace, 'onboard', 'shop');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /would not load/u);
  }
});

for (const [label, files] of [
  ['override file', { 'compose.override.yaml': 'services:\n  db:\n    environment: {POSTGRES_PASSWORD: dev}\n' }],
  ['COMPOSE_FILE', { '.env': 'COMPOSE_FILE=compose.yaml:extra.yaml\n', 'extra.yaml': 'services:\n  db:\n    environment: {POSTGRES_PASSWORD: dev}\n' }],
]) {
  test(`onboarding reports user settings that would stop applying: ${label}`, () => {
    const { workspace } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB, ...files });
    const result = run(workspace, 'onboard', 'shop');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /stop applying to: db/u);

    runOk(workspace, 'onboard', 'shop', '--allow-config-changes');
    runOk(workspace, 'switch', 'shop', '--mode', 'localhost');
    runOk(workspace, 'prepare', 'shop');
  });
}

test('differences that belong only to a mode file do not block switching', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': SAIL('mailpit'), ...SAIL_BIN });
  runOk(workspace, 'onboard', 'shop', '--mode', 'localhost');
  write(projectPath, 'compose.modes/compose.localhost.yaml', 'services:\n  adminer:\n    image: adminer\n');
  write(projectPath, 'compose.modes/compose.traefik.yaml', 'services:\n  laravel.test:\n    networks: [sail, public]\nnetworks:\n  public: {external: true, name: traefik-public}\n');
  runOk(workspace, 'switch', 'shop', '--mode', 'localhost');
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik');
  runOk(workspace, 'switch', 'shop', '--mode', 'localhost');
});

test('switching between mode files that use different data is refused', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
  runOk(workspace, 'onboard', 'shop', '--mode', 'localhost');
  write(projectPath, 'compose.modes/compose.localhost.yaml', 'volumes:\n  data: {name: existing_data}\n');
  const result = run(workspace, 'switch', 'shop', '--mode', 'traefik');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /existing_data/u);
});

test('compose files in a subfolder and custom mode paths are checked and written where Compose loads them', () => {
  const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
  runOk(workspace, 'add', 'shop');
  write(projectPath, 'docker/compose.yaml', APP_WITH_DB.replace('ports: ["8080:80"]', 'ports: ["8080:80"]\n    volumes: ["./html:/srv"]'));
  editRegistry(workspace, (project) => {
    project.composeFile = 'docker/compose.yaml';
    project.composeProject = 'docker';
    project.modes = { traefik: { composeFile: 'docker/traefik.yaml' } };
  });
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--https');
  assert.match(read(projectPath, 'docker/traefik.yaml'), /websecure/u);
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--http');
  assert.doesNotMatch(read(projectPath, 'docker/traefik.yaml'), /websecure/u);
});

test('values from an env template are expanded like Compose will do', () => {
  const { workspace, projectPath } = workspaceWith('shop', {
    'compose.yaml': APP_WITH_DB.replace('data:/var', '${DATA_DIR:-./d}:/var'),
    '.env': 'DATA_DIR=./d\n',
    '.env.traefik': 'DATA_DIR=./d # datos\n',
    '.env.localhost': 'DATA_DIR="${HOME}/elsewhere"\n',
  });
  runOk(workspace, 'onboard', 'shop');
  editRegistry(workspace, (project) => {
    project.modes = { traefik: { envTemplate: '.env.traefik' }, localhost: { envTemplate: '.env.localhost' } };
  });
  runOk(workspace, 'switch', 'shop', '--mode', 'traefik');
  const result = run(workspace, 'switch', 'shop', '--mode', 'localhost');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /different folder/u);
  assert.match(read(projectPath, '.env'), /# datos/u);
});

for (const definition of ['{}', '{name: shop_net}']) {
  test(`a private network that the project calls web stays private: ${definition}`, () => {
    const { workspace } = workspaceWith('shop', {
      'compose.yaml': APP_WITH_DB.replace('image: postgres:16-alpine', 'image: postgres:16-alpine\n    networks: [web, default]')
        .replace('volumes:\n  data: {}', `networks:\n  web: ${definition}\nvolumes:\n  data: {}`),
    });
    const config = managedConfig(runOk(workspace, 'onboard', 'shop'));
    const names = (service) => Object.keys(config.services[service].networks).map((key) => config.networks[key]);
    assert.ok(names('db').every((network) => !network.external));
    assert.ok(names('web').some((network) => network.external && network.name === 'web'));
  });
}

test('secrets are not echoed when Compose rejects or changes something', () => {
  const secret = 'abc$Tr0ub4dorXyz';
  const rejected = workspaceWith('shop', {
    '.env': `DB_PASSWORD=${secret}\n`,
    'compose.yaml': APP_WITH_DB.replace('ports: ["8080:80"]', 'network_mode: host\n    environment: ["A=${FOO_UNSET}", "B=${BAR_UNSET}", "P=${DB_PASSWORD}"]'),
  });
  const failure = run(rejected.workspace, 'onboard', 'shop').stderr;
  assert.match(failure, /network_mode/u);
  assert.doesNotMatch(failure, /Tr0ub4dor|level=warning/u);

  const moved = workspaceWith('shop', {
    '.env': 'API_TOKEN=sup3rs3cret\n',
    'compose.yaml': APP_WITH_DB,
    'compose.override.yaml': 'services:\n  web:\n    volumes: ["./${API_TOKEN}:/srv/${API_TOKEN}"]\nvolumes:\n  data: {name: "x_${API_TOKEN}"}\n',
  });
  const changed = run(moved.workspace, 'preview', 'shop');
  assert.ok(JSON.parse(changed.stdout).configIssues.length > 1);
  assert.doesNotMatch(JSON.stringify(JSON.parse(changed.stdout).configIssues), /sup3rs3cret/u);
});

const LABEL_STYLES = {
  'double quotes': (labels) => labels.map((label) => `      - "${label}"`).join('\n'),
  'single quotes and comments': (labels) => labels.map((label) => `      - '${label}' # note`).join('\n'),
  'no quotes': (labels) => labels.map((label) => `      - ${label}`).join('\n'),
  map: (labels) => labels.map((label) => `      ${label.replace('=', ': "')}"`).join('\n'),
};

for (const [style, render] of Object.entries(LABEL_STYLES)) {
  test(`HTTPS can be turned off and on in an edited file: ${style}`, () => {
    const { workspace, projectPath } = workspaceWith('shop', { 'compose.yaml': APP_WITH_DB });
    runOk(workspace, 'onboard', 'shop', '--https');
    write(projectPath, 'compose.modes/compose.traefik.yaml', `services:
  web:
    ports: !reset []
    networks: [default, web]
    labels:
${render([
    'traefik.enable=true',
    'traefik.http.routers.shop.rule=Host(`shop.test`)',
    'traefik.http.routers.shop.entrypoints=websecure',
    'traefik.http.routers.shop.tls=true',
    'traefik.http.routers.shop.tls.certresolver=le',
    'traefik.http.routers.shop.middlewares=www-https-redirect',
    'traefik.http.routers.shop-http.rule=Host(`shop.test`)',
    'traefik.http.routers.shop-http.entrypoints=web',
    'traefik.http.routers.shop-http.middlewares=compress@file,shop-https-redirect',
    'traefik.http.middlewares.shop-https-redirect.redirectscheme.scheme=https',
  ])}
networks:
  web:
    external: true
`);
    const labels = (project) => managedConfig(project).services.web.labels;
    const plain = labels(runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--http'));
    assert.equal(plain['traefik.http.routers.shop.entrypoints'], 'web');
    assert.equal(plain['traefik.http.routers.shop.middlewares'], 'www-https-redirect');
    assert.deepEqual(Object.keys(plain).filter((key) => /\.tls|shop-http/u.test(key)), []);
    assert.equal(managedConfig(runOk(workspace, 'switch', 'shop', '--mode', 'traefik')).services.web.ports, undefined);

    const secure = labels(runOk(workspace, 'switch', 'shop', '--mode', 'traefik', '--https'));
    assert.equal(secure['traefik.http.routers.shop.entrypoints'], 'websecure');
    assert.equal(secure['traefik.http.routers.shop.tls'], 'true');
  });
}

test('compareComposeConfigs reports each kind of loss', () => {
  const base = {
    name: 'shop',
    services: { web: { networks: { default: null } }, db: { networks: { default: null } } },
    networks: { default: { name: 'shop_default' } },
  };
  const change = (patch) => compareComposeConfigs({ reference: base, active: base }, { ...base, ...patch }).join('\n');

  assert.equal(change({}), '');
  assert.match(change({ name: 'other', networks: { default: { name: 'other_default' } } }), /from "shop" to "other"/u);
  assert.match(change({ services: { web: base.services.web } }), /"db" would disappear/u);
  assert.match(change({ services: { ...base.services, db: { networks: { default: null }, ports: [{ target: 5432, published: '5432' }] } } }), /5432/u);

  const loopback = { ...base, services: { ...base.services, db: { networks: { default: null }, ports: [{ target: 5432, host_ip: '127.0.0.1', published: '5432' }] } } };
  const dynamic = { ...base, services: { ...base.services, db: { networks: { default: null }, ports: [{ target: 5432 }] } } };
  assert.match(compareComposeConfigs({ reference: loopback, active: loopback }, dynamic).join('\n'), /5432/u);
});
