import http from 'node:http';

const port = Number(process.env.PORT ?? 3000);

const routes = {
  '/': {
    name: 'StackDesk Node Health API',
    status: 'running',
    routes: ['/', '/health', '/users/demo'],
  },
  '/health': {
    ok: true,
    service: 'node-health-api',
    checkedAt: () => new Date().toISOString(),
  },
  '/users/demo': {
    users: [
      {
        label: 'Demo Admin',
        email: 'admin@example.test',
        password: 'stackdesk-demo',
      },
    ],
  },
};

const server = http.createServer((request, response) => {
  const route = routes[request.url] ?? null;
  if (!route) {
    writeJson(response, 404, { ok: false, error: 'Not found' });
    return;
  }

  writeJson(response, 200, materialize(route));
});

function materialize(value) {
  if (Array.isArray(value)) {
    return value.map(materialize);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
      key,
      typeof entry === 'function' ? entry() : materialize(entry),
    ]));
  }
  return value;
}

function writeJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(`${JSON.stringify(payload, null, 2)}\n`);
}

server.listen(port, '0.0.0.0', () => {
  console.log(`StackDesk sample API listening on ${port}`);
});
