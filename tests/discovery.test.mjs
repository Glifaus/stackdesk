import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const REPO_DIR = path.resolve(import.meta.dirname, '..');
const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-discovery-')));
process.env.DEV_WORKSPACE_ROOT = workspace;
process.env.DEV_WORKSPACE_STATE_DIR = path.join(workspace, '.dev-workspace');
const { addProject, discoverProjects, resetCommandRunnerForTests, setCommandRunnerForTests } = await import('../_dev/lib/devctl-core.mjs');
const { createProcessCommandRunner } = await import('../_dev/lib/command-runner.mjs');

function writeProject(relativePath, composeFile = 'compose.yaml') {
  const directory = path.join(workspace, relativePath);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, composeFile), 'services:\n  web:\n    image: nginx:alpine\n');
  return directory;
}

function container({ project, directory, state = 'running', ports = '', oneoff = false }) {
  return JSON.stringify({
    ID: `${project}-id`,
    Names: `${project}-web-1`,
    Image: 'nginx:alpine',
    State: state,
    Ports: ports,
    Labels: [
      `com.docker.compose.project=${project}`,
      `com.docker.compose.project.working_dir=${directory}`,
      'com.docker.compose.service=web',
      `com.docker.compose.oneoff=${oneoff ? 'True' : 'False'}`,
    ].join(','),
  });
}

function discoverWith(containers, options) {
  const calls = [];
  const processRunner = createProcessCommandRunner();
  setCommandRunnerForTests({
    run(request) {
      if (request.command !== 'docker' || request.args[0] !== 'ps') {
        return processRunner.run(request);
      }
      calls.push(request.args);
      return containers === null
        ? { status: 1, stdout: '', stderr: 'Cannot connect to the Docker daemon' }
        : { status: 0, stdout: containers.join('\n'), stderr: '' };
    },
  });
  try {
    return { ...discoverProjects(options), calls };
  } finally {
    resetCommandRunnerForTests();
  }
}

const shop = writeProject('clients/shop');
const blog = writeProject('blog', 'docker-compose.yml');
const api = writeProject('api');
writeProject('shop-copy/node_modules/some-package');
writeProject('.cache/old');
writeProject('blog/examples/demo');
writeProject('very/deep/folder/tree/project');

test('finds every Compose project of the workspace with its real state', () => {
  const result = discoverWith([
    container({ project: 'shop', directory: shop, ports: '0.0.0.0:8080->80/tcp' }),
    container({ project: 'blog', directory: blog }),
    container({ project: 'blog', directory: blog, state: 'exited' }),
  ]);
  assert.deepEqual(result.projects.map(({ relativePath, state, containers, composeFile }) => ({ relativePath, state, containers, composeFile })), [
    { relativePath: 'clients/shop', state: 'running', containers: { running: 1, total: 1 }, composeFile: 'compose.yaml' },
    { relativePath: 'blog', state: 'partial', containers: { running: 1, total: 2 }, composeFile: 'docker-compose.yml' },
    { relativePath: 'api', state: 'stopped', containers: { running: 0, total: 0 }, composeFile: 'compose.yaml' },
  ]);
  assert.deepEqual(result.projects[0].ports, [8080]);
  assert.equal(result.docker.ok, true);
  assert.equal(result.calls.length, 1, 'one Docker call is enough');
});

test('dependencies, hidden folders and folders inside a project are not projects', () => {
  const paths = discoverWith([]).projects.map((project) => project.relativePath);
  assert.deepEqual(paths.toSorted(), ['api', 'blog', 'clients/shop']);
});

test('the search depth can be raised', () => {
  const paths = discoverWith([], { depth: 6 }).projects.map((project) => project.relativePath);
  assert.ok(paths.includes('very/deep/folder/tree/project'));
});

test('running projects outside the workspace are listed apart', () => {
  const result = discoverWith([
    container({ project: 'elsewhere', directory: '/srv/elsewhere', ports: '127.0.0.1:3000->3000/tcp' }),
    container({ project: 'stackdesk', directory: '/opt/stackdesk/dev-portal' }),
    container({ project: 'api', directory: api, state: 'exited', oneoff: true }),
  ]);
  assert.deepEqual(result.outside.map(({ composeProject, path: directory, ports }) => ({ composeProject, directory, ports })), [
    { composeProject: 'elsewhere', directory: '/srv/elsewhere', ports: [3000] },
  ]);
  assert.equal(result.projects.find((project) => project.relativePath === 'api').containers.total, 0, 'one-off containers do not count');
});

test('folders are still listed when Docker does not answer', () => {
  const result = discoverWith(null);
  assert.equal(result.docker.ok, false);
  assert.match(result.docker.error, /Cannot connect/u);
  assert.equal(result.projects.length, 3);
  assert.ok(result.projects.every((project) => project.state === 'unknown'));
});

test('linked folders are not followed out of the workspace', () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-outside-'));
  fs.writeFileSync(path.join(outside, 'compose.yaml'), 'services: {}\n');
  fs.symlinkSync(outside, path.join(workspace, 'linked'));
  assert.ok(!discoverWith([]).projects.some((project) => project.relativePath === 'linked'));
});

test('registered projects are marked with their id', () => {
  fs.writeFileSync(path.join(api, '.env'), '');
  addProject(api);
  const found = discoverWith([]).projects.find((project) => project.path === api);
  assert.equal(found.registeredProjectId, 'api');
});

test('the CLI prints JSON when it is piped and rejects a bad depth', () => {
  const run = (...args) => spawnSync(path.join(REPO_DIR, 'devctl'), ['discover', ...args], { encoding: 'utf8', env: process.env });
  const result = run('--depth', '6');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).root, workspace);
  assert.match(run('--depth', 'all').stderr, /--depth must be a number from 1 to 8/u);
});
