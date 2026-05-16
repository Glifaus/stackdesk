#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { setImmediate as waitImmediate } from 'node:timers/promises';

const repoRoot = path.resolve(import.meta.dirname, '..');
const appPath = path.join(repoRoot, 'dev-portal', 'public', 'app.js');
const checks = [];
const fetchCalls = [];

function check(name, ok, details = {}) {
  checks.push({ name, ok: Boolean(ok), ...details });
}

class FakeClassList {
  constructor(owner) {
    this.owner = owner;
    this.values = new Set();
  }

  add(...names) {
    for (const name of names) {
      this.values.add(name);
    }
    this.owner.className = [...this.values].join(' ');
  }

  remove(...names) {
    for (const name of names) {
      this.values.delete(name);
    }
    this.owner.className = [...this.values].join(' ');
  }

  toggle(name, force = undefined) {
    const enabled = force === undefined ? !this.values.has(name) : Boolean(force);
    if (enabled) {
      this.add(name);
    } else {
      this.remove(name);
    }
    return enabled;
  }
}

class FakeElement {
  constructor(name) {
    this.name = name;
    this.innerHTML = '';
    this.textContent = '';
    this.value = '';
    this.disabled = false;
    this.className = '';
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.listeners = new Map();
    this.classList = new FakeClassList(this);
    this.open = false;
    this.showModalCalls = 0;
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  async dispatch(type, event = {}) {
    const listeners = this.listeners.get(type) ?? [];
    const target = event.target ?? this;
    for (const listener of listeners) {
      await listener({
        currentTarget: this,
        preventDefault() {},
        ...event,
        target,
      });
    }
  }

  append(child) {
    this.children.push(child);
  }

  remove() {
    this.removed = true;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  focus() {
    this.focused = true;
  }

  scrollIntoView() {
    this.scrolledIntoView = true;
  }

  showModal() {
    this.open = true;
    this.showModalCalls += 1;
  }
}

function createFakeButton(systemAction, renderedHtml = '') {
  return {
    dataset: { systemAction },
    disabled: false,
    classList: new FakeClassList({ className: '' }),
    renderedHtml,
    closest(selector) {
      return selector === 'button[data-system-action]' ? this : null;
    },
  };
}

function textFromHtml(html) {
  return String(html)
    .replace(/<[^>]*>/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

function renderedSystemButton(container, systemAction, expectedText) {
  const buttons = [...String(container.innerHTML).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gu)];
  const match = buttons.find(([, attrs, html]) => (
    attrs.includes(`data-system-action="${systemAction}"`)
    && textFromHtml(html).includes(expectedText)
  ));

  return match ? createFakeButton(systemAction, match[0]) : null;
}

function createDocument() {
  const elements = new Map();
  const idNames = [
    'projects',
    'summary',
    'system-panel',
    'project-count',
    'status-line',
    'refresh-meter',
    'scan-form',
    'scan-actions',
    'scan-result',
    'detail-dialog',
    'detail-kicker',
    'detail-title',
    'detail-subtitle',
    'detail-body',
    'toasts',
    'refresh',
    'pause-refresh',
    'infra-start',
    'scan-path',
  ];

  for (const id of idNames) {
    elements.set(id, new FakeElement(id));
  }

  return {
    elements,
    createElement(tagName) {
      return new FakeElement(tagName);
    },
    querySelector(selector) {
      if (!selector.startsWith('#')) {
        throw new Error(`Unsupported selector in portal interaction harness: ${selector}`);
      }
      const id = selector.slice(1);
      if (!elements.has(id)) {
        throw new Error(`Unknown element id in portal interaction harness: ${selector}`);
      }
      return elements.get(id);
    },
  };
}

const overviewPayload = {
  summary: {
    totalProjects: 0,
    root: '/workspace',
    generatedAt: '2026-05-16T10:00:00.000Z',
    state: 'empty',
    projectsByState: {},
    services: { total: 0, running: 0, unhealthy: 0 },
  },
  projects: [],
  system: {
    registry: { root: '/workspace', projectCount: 0 },
    traefik: {
      state: 'running',
      urls: { dashboard: 'http://traefik.test/dashboard/' },
    },
    portal: {
      state: 'running',
      urls: {
        traefik: 'http://stackdesk.test',
        fallback: 'http://127.0.0.1:7777',
      },
      security: { writeTokenRequired: true },
    },
    recipes: [{ id: 'generic-compose', name: 'Generic Docker Compose' }],
  },
  events: [],
};

const doctorPayload = {
  ok: true,
  summary: {
    total: 4,
    failedErrors: 0,
    failedWarnings: 1,
  },
  environment: {
    workspaceRoot: '/workspace',
    diagnostics: {
      hostProbes: false,
    },
  },
  nextActions: [{
    id: 'docker-network-web',
    severity: 'warning',
    message: 'Docker network web is missing',
    hint: 'Run ./devctl infra-up or docker network create web.',
  }],
  checks: [
    { id: 'node-version', ok: true, severity: 'error', message: 'Node.js is supported' },
    { id: 'docker-cli', ok: true, severity: 'error', message: 'Docker CLI is available' },
    { id: 'docker-network-web', ok: false, severity: 'warning', message: 'Docker network web is missing', hint: 'Run ./devctl infra-up.' },
    { id: 'portal-compose-config', ok: true, severity: 'error', message: 'Portal compose config is valid' },
  ],
};

function createResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

async function fakeFetch(rawPath) {
  const requestPath = String(rawPath);
  fetchCalls.push(requestPath);
  if (requestPath === '/api/overview') {
    return createResponse(overviewPayload);
  }
  if (requestPath === '/api/doctor') {
    return createResponse(doctorPayload);
  }
  return createResponse({ error: `Unexpected request: ${requestPath}` }, 404);
}

async function settle() {
  for (let index = 0; index < 5; index += 1) {
    await waitImmediate();
  }
}

const document = createDocument();
const window = {
  clearInterval() {},
  location: { search: '' },
  prompt() {
    throw new Error('Write token prompt should not be reached in read-only interaction evidence.');
  },
  setInterval() {
    return 1;
  },
  setTimeout() {
    return 1;
  },
};

const context = vm.createContext({
  console,
  document,
  fetch: fakeFetch,
  window,
  URLSearchParams,
  clearInterval: window.clearInterval,
  setInterval: window.setInterval,
  setTimeout: window.setTimeout,
  sessionStorage: {
    getItem() { return null; },
    removeItem() {},
    setItem() {},
  },
});

vm.runInContext(fs.readFileSync(appPath, 'utf8'), context, {
  filename: 'dev-portal/public/app.js',
});
await settle();

const systemPanel = document.elements.get('system-panel');
const detailDialog = document.elements.get('detail-dialog');
const detailTitle = document.elements.get('detail-title');
const detailSubtitle = document.elements.get('detail-subtitle');
const detailBody = document.elements.get('detail-body');

check('portal boot loads overview', fetchCalls.includes('/api/overview'), { calls: [...fetchCalls] });
check('workspace health is lazy on boot', !fetchCalls.includes('/api/doctor'), { calls: [...fetchCalls] });
check('workspace health starts idle', systemPanel.innerHTML.includes('Workspace health') && systemPanel.innerHTML.includes('Sin ejecutar'));

const doctorButton = renderedSystemButton(systemPanel, 'doctor', 'Comprobar');
check('workspace health renders check button', Boolean(doctorButton), {
  action: 'doctor',
});

if (doctorButton) {
  await systemPanel.dispatch('click', {
    target: doctorButton,
  });
  await settle();
}

check('doctor endpoint is called by system action', fetchCalls.includes('/api/doctor'), { calls: [...fetchCalls] });
check('warnings render as attention', systemPanel.innerHTML.includes('Revisar') && systemPanel.innerHTML.includes('Warnings') && systemPanel.innerHTML.includes('docker-network-web'));
check('portal doctor copy explains omitted host probes', systemPanel.innerHTML.includes('sin probes de puerto/DNS del host'));

const reportButton = renderedSystemButton(systemPanel, 'doctor-detail', 'Ver reporte');
check('doctor report action becomes available', Boolean(reportButton), {
  action: 'doctor-detail',
});

if (reportButton) {
  await systemPanel.dispatch('click', {
    target: reportButton,
  });
  await settle();
}

check('doctor detail dialog opens', detailDialog.open === true && detailDialog.showModalCalls === 1);
check('doctor detail has workspace health title', detailTitle.textContent === 'Workspace health');
check('doctor detail summarizes warning state', detailSubtitle.textContent.includes('0 errores') && detailSubtitle.textContent.includes('1 warnings'));
check('doctor detail shows host probe scope', detailBody.innerHTML.includes('Host probes') && detailBody.innerHTML.includes('Omitidos'));
check('doctor detail shows checks and next actions', detailBody.innerHTML.includes('Next actions') && detailBody.innerHTML.includes('Checks') && detailBody.innerHTML.includes('docker-network-web'));

const failures = checks.filter((item) => !item.ok);
const report = {
  ok: failures.length === 0,
  checkedAt: new Date().toISOString(),
  checks,
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);

if (failures.length) {
  process.exitCode = 1;
}
