import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isAllowedDockerRequest,
  normalizeDockerApiPath,
} from '../scripts/docker-socket-proxy.mjs';

test('docker socket proxy normalizes versioned Docker API paths', () => {
  assert.equal(normalizeDockerApiPath('/v1.49/containers/json?all=1'), '/containers/json');
  assert.equal(normalizeDockerApiPath('/_ping'), '/_ping');
});

test('docker socket proxy allows Compose-oriented read endpoints', () => {
  assert.equal(isAllowedDockerRequest('GET', '/v1.49/info'), true);
  assert.equal(isAllowedDockerRequest('GET', '/v1.49/containers/json?all=1'), true);
  assert.equal(isAllowedDockerRequest('GET', '/v1.49/containers/demo/logs?stdout=1'), true);
  assert.equal(isAllowedDockerRequest('GET', '/v1.49/networks/web'), true);
  assert.equal(isAllowedDockerRequest('GET', '/v1.49/images/nginx:alpine/json'), true);
});

test('docker socket proxy allows narrow write endpoints and blocks shell exec', () => {
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/containers/create'), true);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/containers/demo/start'), true);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/networks/create'), true);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/images/create?fromImage=nginx'), true);
  assert.equal(isAllowedDockerRequest('DELETE', '/v1.49/containers/demo?force=1'), true);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/containers/demo/exec'), false);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/exec/demo/start'), false);
  assert.equal(isAllowedDockerRequest('DELETE', '/v1.49/volumes/database'), false);
});

test('docker socket proxy can disable writes and builds independently', () => {
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/containers/demo/start', { allowWrite: false }), false);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/build', { allowBuild: true }), true);
  assert.equal(isAllowedDockerRequest('POST', '/v1.49/build', { allowBuild: false }), false);
});
