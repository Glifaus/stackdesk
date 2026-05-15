import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  assertSafeWriteRequest,
  ensurePortalWriteToken,
  sanitizeEventDetails,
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

test('portal write requests keep Origin checks as defense in depth', () => {
  assert.throws(() => assertSafeWriteRequest(request('POST', {
    origin: 'http://example.com',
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
    nested: {
      writeToken: 'secret',
      visible: 'safe',
    },
  });

  assert.deepEqual(sanitized, {
    ok: 'true',
    nested: {
      visible: 'safe',
    },
  });
});
