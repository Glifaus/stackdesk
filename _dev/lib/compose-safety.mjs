// Pure helpers that decide whether a generated Compose setup still describes the user's project.
// They receive the JSON printed by `docker compose config` and never run commands or touch files.

export const DEFAULT_COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'];
// Compose loads only the first one it finds, in this order.
export const DEFAULT_OVERRIDE_FILES = [
  'compose.override.yml',
  'compose.override.yaml',
  'docker-compose.override.yml',
  'docker-compose.override.yaml',
];

const SHARED_PROXY_NETWORK = 'web';

/** Same rule Docker Compose applies to a folder name when nothing else sets the project name. */
export function composeProjectNameFromFolder(folder) {
  return String(folder).toLowerCase().replace(/[^a-z0-9_-]/gu, '').replace(/^[_-]+/u, '');
}

/**
 * Lists what the user would lose if `after` replaced the current setup. An empty list means it is safe.
 * `reference` is the project without StackDesk's mode file: networks, ports and services that only one mode adds are not a loss.
 * `active` is what runs today, mode file included: the project name and the data in use must match it.
 * `exposed` names the services whose ports StackDesk publishes on purpose.
 */
export function compareComposeConfigs({ reference, active }, after, { exposed = [] } = {}) {
  const issues = [];
  if (active.name !== after.name) {
    issues.push(`The Compose project name would change from "${active.name}" to "${after.name}", so Docker would create new containers and empty volumes. If "${after.name}" is right, pass --compose-project ${after.name}.`);
  }

  for (const [name, service] of Object.entries(reference.services ?? {})) {
    const next = after.services?.[name];
    if (!next) {
      issues.push(`Service "${name}" would disappear from the project.`);
      continue;
    }
    issues.push(
      ...networkIssues(name, service, next, reference, after),
      ...portIssues(name, service, next, exposed),
    );
  }
  for (const [name, service] of Object.entries(active.services ?? {})) {
    if (after.services?.[name]) {
      issues.push(...mountIssues(name, service, after.services[name], active, after));
    }
  }
  return [...issues, ...sharedNetworkIssues(reference, after)];
}

/** Services whose settings differ between two configurations of the same project. */
export function servicesWithDifferentSettings(current, next) {
  return Object.entries(current.services ?? {})
    .filter(([name, service]) => JSON.stringify(service) !== JSON.stringify(next.services?.[name]))
    .map(([name]) => name);
}

function mountIssues(name, service, next, before, after) {
  const nextMounts = new Map(mounts(next).map((mount) => [mount.target, mount]));
  return mounts(service).flatMap((mount) => {
    const replacement = nextMounts.get(mount.target);
    const current = mountSource(mount, before);
    if (!replacement) {
      return [`Service "${name}" would lose the data mounted at ${mount.target} (${current.label}).`];
    }
    const proposed = mountSource(replacement, after);
    if (current.key === proposed.key) {
      return [];
    }
    return [mount.type === 'bind' && replacement.type === 'bind'
      ? `Service "${name}" would mount a different folder at ${mount.target}.`
      : `Service "${name}" would use ${proposed.label} instead of ${current.label} at ${mount.target}.`];
  });
}

function mounts(service) {
  return (service.volumes ?? []).filter((mount) => mount.source && ['volume', 'bind'].includes(mount.type));
}

function mountSource(mount, config) {
  if (mount.type === 'bind') {
    return { key: `bind:${mount.source}`, label: 'a folder of this machine' };
  }
  const name = config.volumes?.[mount.source]?.name ?? mount.source;
  return { key: `volume:${withoutProjectPrefix(name, config)}`, label: `volume "${name}"` };
}

function networkIssues(name, service, next, before, after) {
  const kept = new Set(serviceNetworks(next, after).map((network) => network.key));
  return serviceNetworks(service, before)
    .filter((network) => !network.shared && !kept.has(network.key))
    .flatMap((network) => {
      const peers = Object.entries(before.services)
        .filter(([peer, config]) => peer !== name && serviceNetworks(config, before).some((item) => item.key === network.key))
        .map(([peer]) => peer);
      if (!peers.length && !network.external) {
        return [];
      }
      return [`Service "${name}" would leave network "${network.name}"${peers.length ? ` and could no longer reach ${peers.join(', ')}` : ''}.`];
    });
}

function serviceNetworks(service, config) {
  return Object.keys(service.networks ?? {}).map((key) => {
    const definition = config.networks?.[key] ?? {};
    const name = definition.name ?? key;
    const external = Boolean(definition.external);
    return {
      key: withoutProjectPrefix(name, config),
      name,
      external,
      // StackDesk adds and removes this one itself when it changes mode.
      shared: external && name === SHARED_PROXY_NETWORK,
    };
  });
}

function withoutProjectPrefix(name, config) {
  return name.startsWith(`${config.name}_`) ? `<project>${name.slice(config.name.length)}` : name;
}

/** A private network whose key StackDesk reuses would silently become the network shared by every project. */
function sharedNetworkIssues(reference, after) {
  return Object.entries(reference.networks ?? {})
    .filter(([key, network]) => !network?.external && after.networks?.[key]?.external)
    .map(([key, network]) => `Network "${network?.name ?? key}" would become an external network shared with other projects.`);
}

function portIssues(name, service, next, exposed) {
  const current = service.ports ?? [];
  return (next.ports ?? [])
    .filter((port) => !isLoopback(port.host_ip))
    .filter((port) => {
      const same = current.filter((item) => item.target === port.target && samePortProtocol(item, port));
      return same.length ? same.every((item) => isLoopback(item.host_ip)) : !exposed.includes(name);
    })
    .map((port) => `Service "${name}" would publish port ${port.published ?? port.target} on every network interface, which it does not do today.`);
}

function samePortProtocol(left, right) {
  return (left.protocol ?? 'tcp') === (right.protocol ?? 'tcp');
}

function isLoopback(host) {
  return /^(?:127\.|::1$|\[::1\]$)/u.test(String(host ?? ''));
}

/**
 * Adds or removes HTTPS in a Traefik mode file that may contain manual edits.
 * It edits labels through the YAML document, so list or map form, quoting and comments are preserved.
 */
export function adaptTraefikComposeTls(YAML, content, enabled) {
  const document = YAML.parseDocument(content, { logLevel: 'silent' });
  const services = document.get('services');
  if (document.errors.length || !YAML.isMap(services)) {
    throw new Error('Could not change HTTPS because the Traefik mode file is not valid YAML.');
  }
  for (const { value: service } of services.items) {
    const labels = YAML.isMap(service) ? service.get('labels', true) : null;
    if (YAML.isCollection(labels)) {
      adaptLabels(YAML, document, labels, enabled);
    }
  }
  return document.toString({ lineWidth: 0 });
}

function adaptLabels(YAML, document, labels, enabled) {
  const entries = labels.items.map((item) => labelEntry(YAML, labels, item)).filter(Boolean);
  const routers = new Map();
  for (const entry of entries) {
    const [, router, setting] = entry.key.match(/^traefik\.http\.routers\.([^.]+)\.(.+)$/iu) ?? [];
    if (router) {
      routers.set(router, { ...routers.get(router), [setting]: entry });
    }
  }
  const redirects = new Set([...routers.keys()].filter((router) => isGeneratedRedirect(router, routers.get(router))));

  if (enabled) {
    for (const [router, settings] of routers) {
      if (redirects.has(router) || !hasEntrypoint(settings, 'web')) {
        continue;
      }
      settings.entrypoints.write(replaceEntrypoint(settings.entrypoints.value, 'web', 'websecure'));
      if (!Object.keys(settings).some((setting) => setting === 'tls' || setting.startsWith('tls.'))) {
        const key = `traefik.http.routers.${router}.tls`;
        if (YAML.isMap(labels)) {
          labels.set(key, 'true');
        } else {
          const item = document.createNode(`${key}=true`);
          item.type = 'QUOTE_DOUBLE';
          labels.items.splice(labels.items.indexOf(settings.entrypoints.item) + 1, 0, item);
        }
      }
    }
    return;
  }

  const remove = new Set();
  for (const [router, settings] of routers) {
    if (redirects.has(router)) {
      Object.values(settings).forEach((entry) => remove.add(entry.item));
      const middleware = `traefik.http.middlewares.${router.replace(/-http$/u, '')}-https-redirect.`;
      entries.filter((entry) => entry.key.startsWith(middleware)).forEach((entry) => remove.add(entry.item));
      continue;
    }
    if (!hasEntrypoint(settings, 'websecure')) {
      continue;
    }
    settings.entrypoints.write(replaceEntrypoint(settings.entrypoints.value, 'websecure', 'web'));
    Object.entries(settings)
      .filter(([setting]) => setting === 'tls' || setting.startsWith('tls.'))
      .forEach(([, entry]) => remove.add(entry.item));
  }
  labels.items = labels.items.filter((item) => !remove.has(item));
}

function labelEntry(YAML, labels, item) {
  if (YAML.isMap(labels)) {
    return {
      item,
      key: String(item.key?.value ?? item.key),
      value: String(item.value?.value ?? ''),
      write(value) { labels.set(item.key, value); },
    };
  }
  if (!YAML.isScalar(item)) {
    return null;
  }
  const [key, ...rest] = String(item.value).split('=');
  return { item, key, value: rest.join('='), write(value) { item.value = `${key}=${value}`; } };
}

/** `<router>-http` sending visitors to HTTPS is the pair StackDesk adds next to each secure router. */
function isGeneratedRedirect(router, settings) {
  const middleware = `${router.replace(/-http$/u, '')}-https-redirect`;
  return router.endsWith('-http')
    && (settings.middlewares?.value ?? '').split(',').some((name) => name.trim().split('@')[0] === middleware);
}

function entrypoints(value) {
  return value.split(',').map((name) => name.trim());
}

function hasEntrypoint(settings, name) {
  return Boolean(settings.entrypoints) && entrypoints(settings.entrypoints.value).includes(name);
}

function replaceEntrypoint(value, from, to) {
  return [...new Set(entrypoints(value).map((name) => (name === from ? to : name)))].join(',');
}
