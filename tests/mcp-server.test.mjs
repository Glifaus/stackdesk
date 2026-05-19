import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '..');
const serverScript = path.join(repoRoot, 'scripts', 'stackdesk-mcp-server.mjs');

function tempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-mcp-'));
}

function startMcpServer(workspace) {
  const child = spawn(process.execPath, [serverScript], {
    cwd: repoRoot,
    env: {
      ...process.env,
      DEV_WORKSPACE_ROOT: workspace,
      DEV_WORKSPACE_STATE_DIR: path.join(workspace, '.dev-workspace-test'),
      FORCE_COLOR: '0',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const pending = new Map();
  let stdout = '';
  let stderr = '';

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
    while (stdout.includes('\n')) {
      const index = stdout.indexOf('\n');
      const line = stdout.slice(0, index).trim();
      stdout = stdout.slice(index + 1);
      if (!line) {
        continue;
      }
      const message = JSON.parse(line);
      const entry = pending.get(message.id);
      if (entry) {
        pending.delete(message.id);
        entry.resolve(message);
      }
    }
  });

  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });

  let nextId = 1;

  return {
    child,
    stderr: () => stderr,
    request(method, params = {}) {
      const id = nextId;
      nextId += 1;
      const payload = { jsonrpc: '2.0', id, method, params };
      const promise = new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
      });
      child.stdin.write(`${JSON.stringify(payload)}\n`);
      return promise;
    },
    notify(method, params = {}) {
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
    },
    close() {
      child.stdin.end();
      child.kill();
    },
  };
}

test('MCP server exposes StackDesk tools and workspace metadata over stdio', async () => {
  const workspace = tempWorkspace();
  const client = startMcpServer(workspace);

  try {
    const initialized = await client.request('initialize', {
      protocolVersion: '2024-11-05',
      clientInfo: { name: 'stackdesk-test', version: '0.0.0' },
      capabilities: {},
    });
    assert.equal(initialized.error, undefined);
    assert.equal(initialized.result.serverInfo.name, 'stackdesk-mcp');
    assert.deepEqual(initialized.result.capabilities, { tools: {} });

    client.notify('notifications/initialized');

    const tools = await client.request('tools/list');
    const names = tools.result.tools.map((entry) => entry.name);
    assert.ok(names.includes('stackdesk_workspace_info'));
    assert.ok(names.includes('stackdesk_onboard_folder'));
    assert.ok(names.includes('stackdesk_start_project'));
    assert.ok(names.includes('stackdesk_recovery_plan'));
    assert.ok(names.includes('stackdesk_recover_project'));
    assert.ok(names.includes('stackdesk_verification_history'));
    assert.ok(names.includes('stackdesk_stop_stackdesk'));

    const info = await client.request('tools/call', {
      name: 'stackdesk_workspace_info',
      arguments: { includeRegistry: true },
    });
    assert.equal(info.error, undefined);
    assert.equal(info.result.isError, undefined);
    const payload = JSON.parse(info.result.content[0].text);
    assert.equal(payload.workspaceRoot, workspace);
    assert.equal(payload.registry.projects.length, 0);

    assert.equal(client.stderr(), '');
  } finally {
    client.close();
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});
