// Domain of the local URLs. `.localhost` names reach this machine without any
// setup; `.test` names need local DNS or hosts entries.
const LOCAL_DOMAINS = ['localhost', 'test'];

export function resolveLocalDomain(value) {
  const domain = String(value ?? '').trim().toLowerCase().replace(/^\./u, '') || LOCAL_DOMAINS[0];
  if (!LOCAL_DOMAINS.includes(domain)) {
    throw new Error(`STACKDESK_DOMAIN must be ${LOCAL_DOMAINS.join(' or ')}: ${value}`);
  }
  return domain;
}

export const LOCAL_DOMAIN = resolveLocalDomain(process.env.STACKDESK_DOMAIN);

export function localHost(name, domain = LOCAL_DOMAIN) {
  return `${name}.${domain}`;
}

// Every name StackDesk may answer on, so that changing the domain never breaks
// a URL that already worked.
export function localHostVariants(name) {
  return LOCAL_DOMAINS.map((domain) => localHost(name, domain));
}

export function isLocalDevHost(hostname) {
  const name = String(hostname ?? '').toLowerCase();
  return ['localhost', '0.0.0.0', '::1', '[::1]', 'host.docker.internal'].includes(name)
    || name.startsWith('127.')
    || LOCAL_DOMAINS.some((domain) => name.endsWith(`.${domain}`));
}
