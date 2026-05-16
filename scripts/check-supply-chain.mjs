#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGE_JSON = path.join(ROOT, 'package.json');
const WORKSPACE_YAML = path.join(ROOT, 'pnpm-workspace.yaml');
const WORKFLOW_DIR = path.join(ROOT, '.github', 'workflows');
const LIFECYCLE_SCRIPTS = new Set([
  'preinstall',
  'install',
  'postinstall',
  'prepublish',
  'prepublishOnly',
  'prepare',
]);

const errors = [];

function fail(message) {
  errors.push(message);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readYaml(filePath) {
  return YAML.parse(fs.readFileSync(filePath, 'utf8'));
}

function isExactVersion(spec) {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(String(spec));
}

function checkPackageJson() {
  const pkg = readJson(PACKAGE_JSON);

  if (!/^pnpm@11\.\d+\.\d+$/u.test(pkg.packageManager ?? '')) {
    fail('package.json must pin packageManager to an exact pnpm 11 version.');
  }

  for (const script of Object.keys(pkg.scripts ?? {})) {
    if (LIFECYCLE_SCRIPTS.has(script)) {
      fail(`Root lifecycle script is not allowed: ${script}`);
    }
  }

  for (const [group, dependencies] of Object.entries({
    dependencies: pkg.dependencies,
    devDependencies: pkg.devDependencies,
    optionalDependencies: pkg.optionalDependencies,
  })) {
    for (const [name, spec] of Object.entries(dependencies ?? {})) {
      if (!isExactVersion(spec)) {
        fail(`${group}.${name} must use an exact registry version, found ${spec}`);
      }
      if (/^(git|github|file|link|workspace|https?):/u.test(String(spec))) {
        fail(`${group}.${name} uses an unsupported source: ${spec}`);
      }
    }
  }
}

function checkPnpmWorkspace() {
  const config = readYaml(WORKSPACE_YAML);

  const expected = {
    minimumReleaseAge: 10080,
    minimumReleaseAgeStrict: true,
    minimumReleaseAgeIgnoreMissingTime: false,
    trustPolicy: 'no-downgrade',
    blockExoticSubdeps: true,
    strictDepBuilds: true,
    dangerouslyAllowAllBuilds: false,
    resolutionMode: 'time-based',
    savePrefix: '',
    engineStrict: true,
    nodeVersion: '22.13.0',
    verifyDepsBeforeRun: 'error',
    pmOnFail: 'error',
  };

  for (const [key, expectedValue] of Object.entries(expected)) {
    if (config[key] !== expectedValue) {
      fail(`pnpm-workspace.yaml must set ${key} to ${JSON.stringify(expectedValue)}.`);
    }
  }

  if (!config.allowBuilds || typeof config.allowBuilds !== 'object' || Array.isArray(config.allowBuilds)) {
    fail('pnpm-workspace.yaml must define allowBuilds as an object.');
    return;
  }

  for (const [name, allowed] of Object.entries(config.allowBuilds)) {
    if (allowed === true) {
      fail(`Dependency build scripts are not approved by default: ${name}`);
    }
  }
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(entryPath));
    } else {
      files.push(entryPath);
    }
  }
  return files;
}

function checkWorkflows() {
  const workflows = walkFiles(WORKFLOW_DIR).filter((filePath) => /\.(ya?ml)$/u.test(filePath));
  const actionUsePattern = /^\s*uses:\s*([^@\s]+)@([^\s#]+)/gmu;

  for (const workflowPath of workflows) {
    const relativePath = path.relative(ROOT, workflowPath);
    const text = fs.readFileSync(workflowPath, 'utf8');
    const executableLines = text
      .split('\n')
      .filter((line) => !line.includes('grep -RInE'))
      .join('\n');
    const safetyScanIndex = text.indexOf('- name: Safety scan');
    const verifyIndex = text.indexOf('- name: Verify');

    if (/\bpull_request_target\b/u.test(text)) {
      fail(`${relativePath} must not use pull_request_target.`);
    }
    if (/\bid-token\s*:\s*write\b/u.test(text)) {
      fail(`${relativePath} must not grant id-token: write.`);
    }
    if (/\bNODE_AUTH_TOKEN\b|\bNPM_TOKEN\b/u.test(text)) {
      fail(`${relativePath} must not expose npm publish tokens.`);
    }
    if (/\bnpm\s+(ci|install|publish|run)\b/u.test(text)) {
      fail(`${relativePath} must use pnpm, not npm.`);
    }
    if (/\bdocker\s+compose\b[^\n]*\bdown\b[^\n]*(?:^|\s)(?:-v|--volumes)(?=\s|$)|\bmigrate:fresh\b|\bdb:wipe\b|\bDROP DATABASE\b/gmu.test(executableLines)) {
      fail(`${relativePath} must not run destructive Docker or database commands.`);
    }
    if (/\bdangerouslyAllowAllBuilds\s*:\s*true\b/u.test(text)) {
      fail(`${relativePath} must not enable dangerouslyAllowAllBuilds.`);
    }
    if (!/\bnode-version\s*:\s*22\.13\.0\b/u.test(text)) {
      fail(`${relativePath} must run CI with Node.js 22.13.0.`);
    }
    for (const [, actionName, actionRef] of text.matchAll(actionUsePattern)) {
      if (!/^[0-9a-f]{40}$/u.test(actionRef)) {
        fail(`${relativePath} must pin ${actionName} to a commit SHA, found ${actionRef}.`);
      }
    }
    if (!/pnpm\/action-setup@[0-9a-f]{40}/u.test(text)) {
      fail(`${relativePath} must use pnpm/action-setup pinned to a commit SHA.`);
    }
    if (safetyScanIndex === -1 || verifyIndex === -1 || safetyScanIndex > verifyIndex) {
      fail(`${relativePath} must run Safety scan before Verify.`);
    }
  }
}

function checkLockfiles() {
  if (fs.existsSync(path.join(ROOT, 'package-lock.json'))) {
    fail('package-lock.json is not used. Commit pnpm-lock.yaml instead.');
  }
  if (!fs.existsSync(path.join(ROOT, 'pnpm-lock.yaml'))) {
    fail('pnpm-lock.yaml is required.');
  }
}

checkPackageJson();
checkPnpmWorkspace();
checkWorkflows();
checkLockfiles();

if (errors.length > 0) {
  console.error('Supply-chain policy failed:');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log('Supply-chain policy passed.');
