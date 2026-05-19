import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  assertSafeWriteRequest,
  createPortalPasswordHash,
  createPortalSessionForTests,
  ensurePortalWriteToken,
  redactRuntimeOutput,
  sanitizeEventDetails,
  verifyPortalPassword,
  verifyPortalWriteToken,
} from '../dev-portal/server.mjs';

function request(method, headers = {}) {
  return { method, headers };
}

test('portal write requests require a token even without Origin', () => {
  assert.doesNotThrow(() => assertSafeWriteRequest(request('GET'), {
    tokenDetails: { token: 'secret' },
  }));

  assert.throws(() => assertSafeWriteRequest(request('POST'), {
    tokenDetails: { token: 'secret' },
  }), (error) => error.status === 401 && /required/.test(error.message));
});

test('portal write token accepts header or bearer token and rejects wrong values', () => {
  assert.equal(verifyPortalWriteToken('secret', 'secret'), true);
  assert.equal(verifyPortalWriteToken('wrong', 'secret'), false);

  assert.doesNotThrow(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://stackdesk.test',
    'x-stackdesk-write-token': 'secret',
  }), {
    tokenDetails: { token: 'secret' },
  }));

  assert.doesNotThrow(() => assertSafeWriteRequest(request('POST', {
    origin: 'https://stackdesk.test',
    'x-stackdesk-write-token': 'secret',
  }), {
    tokenDetails: { token: 'secret' },
  }));

  assert.doesNotThrow(() => assertSafeWriteRequest(request('DELETE', {
    origin: 'http://localhost:7777',
    authorization: 'Bearer secret',
  }), {
    tokenDetails: { token: 'secret' },
  }));

  assert.throws(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://stackdesk.test',
    'x-stackdesk-write-token': 'wrong',
  }), {
    tokenDetails: { token: 'secret' },
  }), (error) => error.status === 403 && /invalid/.test(error.message));
});

test('portal password hashes verify without exposing the original password', () => {
  const hash = createPortalPasswordHash('correct-password', { salt: 'fixed-test-salt', cost: 1024, keyLength: 32 });

  assert.equal(hash.includes('correct-password'), false);
  assert.equal(verifyPortalPassword('correct-password', hash), true);
  assert.equal(verifyPortalPassword('wrong-password', hash), false);
});

test('portal session roles authorize by capability', () => {
  const adminSession = createPortalSessionForTests({ username: 'admin', role: 'admin' });
  const operatorSession = createPortalSessionForTests({ username: 'ops', role: 'operator' });
  const viewerSession = createPortalSessionForTests({ username: 'viewer', role: 'viewer' });

  assert.doesNotThrow(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://stackdesk.test',
    cookie: `stackdesk_session=${adminSession}`,
  }), { capability: 'project:configure' }));

  assert.doesNotThrow(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://stackdesk.test',
    cookie: `stackdesk_session=${operatorSession}`,
  }), { capability: 'project:operate' }));

  assert.throws(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://stackdesk.test',
    cookie: `stackdesk_session=${operatorSession}`,
  }), { capability: 'project:configure' }), (error) => error.status === 403 && /operator/.test(error.message));

  assert.throws(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://stackdesk.test',
    cookie: `stackdesk_session=${viewerSession}`,
  }), { capability: 'project:operate' }), (error) => error.status === 403 && /viewer/.test(error.message));
});

test('portal write requests keep Origin checks as defense in depth', () => {
  assert.throws(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://example.com',
    'x-stackdesk-write-token': 'secret',
  }), {
    tokenDetails: { token: 'secret' },
  }), (error) => error.status === 403 && /Origin/.test(error.message));

  assert.throws(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://localhost:9999',
    'x-stackdesk-write-token': 'secret',
  }), {
    tokenDetails: { token: 'secret' },
  }), (error) => error.status === 403 && /Origin/.test(error.message));
});

test('portal generated token file is 0600 and reusable', { skip: process.platform === 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stackdesk-token-'));
  const tokenFile = path.join(dir, 'portal-write-token');
  const first = ensurePortalWriteToken({ envToken: '', tokenFile });
  const second = ensurePortalWriteToken({ envToken: '', tokenFile });
  const mode = fs.statSync(tokenFile).mode & 0o777;

  assert.equal(first.source, 'file');
  assert.equal(first.tokenFile, tokenFile);
  assert.equal(first.token, second.token);
  assert.equal(mode, 0o600);
});

test('portal event sanitization removes secret-bearing keys', () => {
  const sanitized = sanitizeEventDetails({
    ok: true,
    token: 'secret',
    authorization: 'Bearer secret',
    password: 'secret',
    message: 'Command failed with API_TOKEN=secret-value and Authorization: Bearer abc123',
    nested: {
      writeToken: 'secret',
      visible: 'safe',
    },
  });

  assert.deepEqual(sanitized, {
    ok: 'true',
    message: 'Command failed with API_TOKEN=[redacted] and Authorization: [redacted]',
    nested: {
      visible: 'safe',
    },
  });
});

test('portal runtime output redacts secret-like log lines', () => {
  const output = redactRuntimeOutput([
    'api | API_TOKEN=super-secret-token',
    'api | DATABASE_PASSWORD=super-secret-password',
    'api | https://user:pass@example.test/private',
    'api | Authorization: Bearer secret-bearer',
  ].join('\n'));

  assert.equal(output.includes('super-secret-token'), false);
  assert.equal(output.includes('super-secret-password'), false);
  assert.equal(output.includes('user:pass'), false);
  assert.equal(output.includes('secret-bearer'), false);
  assert.match(output, /\[redacted/u);
});
