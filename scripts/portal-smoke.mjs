#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
const portalPort = process.env.DEV_PORTAL_PORT ?? '7777';
const portalBase = new URL(process.env.STACKDESK_PORTAL_URL ?? `http://127.0.0.1:${portalPort}`);
const allowExternalPortal = process.env.STACKDESK_PORTAL_SMOKE_ALLOW_EXTERNAL === '1';
const attempts = parsePositiveInteger(process.env.STACKDESK_PORTAL_SMOKE_ATTEMPTS, 30);
const portalToken = process.env.STACKDESK_PORTAL_SMOKE_TOKEN ?? process.env.DEV_PORTAL_WRITE_TOKEN ?? '';

try {
  const overviewUrl = new URL('/api/overview', portalBase);
  const overview = await retry(`portal overview ${overviewUrl.href}`, () => fetchJson(overviewUrl));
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
    throw new Error(issues.join('; '));
  }

  await retry('portal favicon', () => fetchOk(new URL('/favicon.svg', portalBase), { method: 'HEAD' }));
  console.log(`Portal smoke passed: ${overviewUrl.href}`);
} catch (error) {
  console.error(`Portal smoke failed for ${portalBase.href}: ${error.message}`);
  if (!allowExternalPortal) {
    console.error('Set STACKDESK_PORTAL_SMOKE_ALLOW_EXTERNAL=1 only when intentionally reusing an already-running compatible StackDesk portal.');
  }
  process.exit(1);
}

async function retry(label, task) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 1000);
    });
  }
  throw new Error(`${label} did not pass after ${attempts} attempts: ${lastError?.message ?? 'unknown error'}`);
}

async function fetchJson(url) {
  const response = await fetchOk(url, {
    headers: {
      accept: 'application/json',
      ...portalAuthHeaders(),
    },
  });
  return response.json();
}

function portalAuthHeaders() {
  return portalToken ? { Authorization: `Bearer ${portalToken}` } : {};
}

async function fetchOk(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`${url.href} returned HTTP ${response.status}`);
  }
  return response;
}

function parsePositiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}
