#!/usr/bin/env node
import http from 'node:http';

const DEFAULT_HOST = '0.0.0.0';
const DEFAULT_PORT = 2375;
const DEFAULT_SOCKET = '/var/run/docker.sock';

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const READ_PATTERNS = [
  /^\/_ping$/u,
  /^\/version$/u,
  /^\/info$/u,
  /^\/containers\/json$/u,
  /^\/containers\/[^/]+\/json$/u,
  /^\/containers\/[^/]+\/logs$/u,
  /^\/networks$/u,
  /^\/networks\/[^/]+$/u,
  /^\/images\/json$/u,
  /^\/images\/.+\/json$/u,
  /^\/volumes$/u,
  /^\/volumes\/[^/]+$/u,
];

const WRITE_POST_PATTERNS = [
  /^\/containers\/create$/u,
  /^\/containers\/[^/]+\/start$/u,
  /^\/containers\/[^/]+\/stop$/u,
  /^\/containers\/[^/]+\/restart$/u,
  /^\/containers\/[^/]+\/wait$/u,
  /^\/networks\/create$/u,
  /^\/networks\/[^/]+\/connect$/u,
  /^\/networks\/[^/]+\/disconnect$/u,
  /^\/volumes\/create$/u,
  /^\/images\/create$/u,
];

const BUILD_PATTERNS = [
  /^\/build$/u,
];

const WRITE_DELETE_PATTERNS = [
  /^\/containers\/[^/]+$/u,
  /^\/networks\/[^/]+$/u,
];

export function normalizeDockerApiPath(rawUrl = '/') {
  const parsed = new URL(rawUrl, 'http://docker.local');
  return parsed.pathname.replace(/^\/v\d+(?:\.\d+)?(?=\/)/u, '') || '/';
}

export function isAllowedDockerRequest(method, rawUrl, options = {}) {
  const normalizedMethod = String(method ?? 'GET').toUpperCase();
  const pathname = normalizeDockerApiPath(rawUrl);
  const allowWrite = options.allowWrite ?? envFlag('STACKDESK_DOCKER_PROXY_ALLOW_WRITE', true);
  const allowBuild = options.allowBuild ?? envFlag('STACKDESK_DOCKER_PROXY_ALLOW_BUILD', true);

  if (['GET', 'HEAD'].includes(normalizedMethod)) {
    return READ_PATTERNS.some((pattern) => pattern.test(pathname));
  }

  if (normalizedMethod === 'POST') {
    if (allowBuild && BUILD_PATTERNS.some((pattern) => pattern.test(pathname))) {
      return true;
    }
    return allowWrite && WRITE_POST_PATTERNS.some((pattern) => pattern.test(pathname));
  }

  if (normalizedMethod === 'DELETE') {
    return allowWrite && WRITE_DELETE_PATTERNS.some((pattern) => pattern.test(pathname));
  }

  return false;
}

export function createDockerSocketProxy(options = {}) {
  const socketPath = options.socketPath ?? process.env.DOCKER_SOCKET_PATH ?? DEFAULT_SOCKET;
  const allowWrite = options.allowWrite ?? envFlag('STACKDESK_DOCKER_PROXY_ALLOW_WRITE', true);
  const allowBuild = options.allowBuild ?? envFlag('STACKDESK_DOCKER_PROXY_ALLOW_BUILD', true);

  return http.createServer((clientRequest, clientResponse) => {
    if (!isAllowedDockerRequest(clientRequest.method, clientRequest.url, { allowWrite, allowBuild })) {
      sendJson(clientResponse, 403, {
        error: 'Docker API endpoint is not allowed by StackDesk socket proxy',
        method: clientRequest.method,
        path: normalizeDockerApiPath(clientRequest.url),
      });
      clientRequest.resume();
      return;
    }

    const proxyRequest = http.request({
      socketPath,
      method: clientRequest.method,
      path: clientRequest.url,
      headers: filterRequestHeaders(clientRequest.headers),
    }, (proxyResponse) => {
      clientResponse.writeHead(proxyResponse.statusCode ?? 502, filterResponseHeaders(proxyResponse.headers));
      proxyResponse.pipe(clientResponse);
    });

    proxyRequest.on('error', (error) => {
      sendJson(clientResponse, 502, {
        error: 'Docker socket proxy request failed',
        message: error.message,
      });
    });

    clientRequest.pipe(proxyRequest);
  });
}

function filterRequestHeaders(headers) {
  return Object.fromEntries(Object.entries(headers)
    .filter(([key]) => !HOP_BY_HOP_HEADERS.has(key.toLowerCase()))
    .filter(([key]) => key.toLowerCase() !== 'host'));
}

function filterResponseHeaders(headers) {
  return Object.fromEntries(Object.entries(headers)
    .filter(([key]) => !HOP_BY_HOP_HEADERS.has(key.toLowerCase())));
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(`${JSON.stringify(payload, null, 2)}\n`);
}

function envFlag(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createDockerSocketProxy();
  const host = process.env.HOST ?? DEFAULT_HOST;
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  server.listen(port, host, () => {
    process.stdout.write(`StackDesk Docker socket proxy listening on http://${host}:${port}\n`);
  });
}
