// Finds the Compose projects of a workspace: the folders that hold a Compose
// file, matched with the containers Docker already has for each one.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_COMPOSE_FILES } from './compose-safety.mjs';

export const DEFAULT_DISCOVERY_DEPTH = 3;
const MAX_DISCOVERY_DEPTH = 8;
const MAX_VISITED_FOLDERS = 5000;
const SKIPPED_FOLDERS = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', 'venv', '__pycache__']);
const STATE_ORDER = ['running', 'partial', 'stopped', 'unknown'];

export function discoverComposeProjects({ root, containers, registered = [], ignoredPaths = [], ownProjects = [], depth }) {
  const { folders, truncated } = findComposeFolders(root, discoveryDepth(depth), new Set(ignoredPaths));
  const stacks = groupByStack(containers ?? []);
  const realRoot = realPath(root);
  const registeredIds = new Map(registered.map((project) => [path.resolve(project.path), project.id]));

  const projects = folders.map(({ directory, composeFile }) => {
    const realDirectory = realPath(directory);
    const stack = stacks.find((item) => item.path === realDirectory);
    return {
      path: directory,
      relativePath: path.relative(root, directory),
      name: path.basename(directory),
      composeFile,
      composeProject: stack?.composeProject ?? null,
      ...stackStatus(stack, containers !== null),
      registeredProjectId: registeredIds.get(directory) ?? null,
    };
  });

  return {
    root,
    projects: projects.toSorted((left, right) => STATE_ORDER.indexOf(left.state) - STATE_ORDER.indexOf(right.state)
      || left.relativePath.localeCompare(right.relativePath)),
    outside: stacks
      .filter((stack) => !isInside(stack.path, realRoot) && !ownProjects.includes(stack.composeProject))
      .map((stack) => ({ composeProject: stack.composeProject, path: stack.path, ...stackStatus(stack, true) }))
      .toSorted((left, right) => left.composeProject.localeCompare(right.composeProject)),
    truncated,
  };
}

function discoveryDepth(value) {
  const depth = Number(value ?? DEFAULT_DISCOVERY_DEPTH);
  if (!Number.isInteger(depth) || depth < 1 || depth > MAX_DISCOVERY_DEPTH) {
    throw new Error(`--depth must be a number from 1 to ${MAX_DISCOVERY_DEPTH}: ${value}`);
  }
  return depth;
}

function findComposeFolders(root, depth, ignoredPaths) {
  const folders = [];
  let level = [root];
  let visited = 0;

  // Level by level, so that a huge folder cannot hide the ones next to it.
  for (let current = 0; current <= depth && level.length; current += 1) {
    const next = [];
    for (const directory of level) {
      if (visited >= MAX_VISITED_FOLDERS) {
        return { folders, truncated: true };
      }
      visited += 1;

      const entries = readFolder(directory);
      const files = new Set(entries.filter((entry) => !entry.isDirectory()).map((entry) => entry.name));
      const composeFile = DEFAULT_COMPOSE_FILES.find((name) => files.has(name));
      if (composeFile && directory !== root) {
        folders.push({ directory, composeFile });
        continue;
      }
      next.push(...entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED_FOLDERS.has(entry.name))
        .map((entry) => path.join(directory, entry.name))
        .filter((child) => !ignoredPaths.has(child)));
    }
    level = next;
  }
  return { folders, truncated: false };
}

function readFolder(directory) {
  try {
    return fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    // A folder this user cannot read holds nothing StackDesk could manage.
    return [];
  }
}

function groupByStack(containers) {
  const stacks = new Map();
  for (const container of containers) {
    if (!container.composeProject || !container.workingDir || container.oneOff) {
      continue;
    }
    const directory = realPath(container.workingDir);
    const key = `${container.composeProject}\n${directory}`;
    const stack = stacks.get(key) ?? { composeProject: container.composeProject, path: directory, containers: [] };
    stack.containers.push(container);
    stacks.set(key, stack);
  }
  return [...stacks.values()];
}

function stackStatus(stack, dockerAnswered) {
  const total = stack?.containers.length ?? 0;
  const running = stack?.containers.filter((container) => container.state === 'running').length ?? 0;
  const ports = stack?.containers.flatMap((container) => container.publishers.map((publisher) => publisher.publishedPort)) ?? [];
  return {
    state: !dockerAnswered ? 'unknown' : running === 0 ? 'stopped' : running === total ? 'running' : 'partial',
    containers: { running, total },
    ports: [...new Set(ports)].toSorted((left, right) => left - right),
  };
}

function realPath(directory) {
  try {
    return fs.realpathSync(directory);
  } catch {
    return path.resolve(directory);
  }
}

function isInside(candidate, root) {
  const relative = path.relative(root, candidate);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}
