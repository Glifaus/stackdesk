const $ = (selector) => document.querySelector(selector);

const projectsEl = $('#projects');
const summaryEl = $('#summary');
const systemPanel = $('#system-panel');
const projectCountEl = $('#project-count');
const statusLineEl = $('#status-line');
const refreshMeter = $('#refresh-meter');
const scanForm = $('#scan-form');
const scanActions = $('#scan-actions');
const scanResult = $('#scan-result');
const detailDialog = $('#detail-dialog');
const detailKicker = $('#detail-kicker');
const detailTitle = $('#detail-title');
const detailSubtitle = $('#detail-subtitle');
const detailBody = $('#detail-body');
const toastsEl = $('#toasts');

const state = {
  projects: [],
  summary: null,
  system: null,
  events: [],
  paused: false,
  loading: false,
  lastScan: null,
  lastPreview: null,
  visibleUsers: new Set(),
  verificationEvidence: new Map(),
  backupHistory: new Map(),
  doctor: null,
  doctorLoading: false,
  doctorError: null,
};

let refreshTimer = null;

async function api(path, options = {}) {
  const method = String(options.method ?? 'GET').toUpperCase();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers ?? {}),
  };
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['X-StackDesk-Write-Token'] = getWriteToken();
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
  });
  const body = await response.json();
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem('stackdesk.writeToken');
    }
    throw new Error(body.error ?? 'Request failed');
  }
  return body;
}

function getWriteToken() {
  const existing = sessionStorage.getItem('stackdesk.writeToken');
  if (existing) {
    return existing;
  }

  const token = window.prompt('Introduce el token local de escritura de StackDesk. Puedes verlo en .dev-workspace/portal-write-token.');
  if (!token) {
    throw new Error('Token de escritura requerido para esta accion.');
  }
  sessionStorage.setItem('stackdesk.writeToken', token.trim());
  return token.trim();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function stateLabel(value) {
  return {
    running: 'Activo',
    stopped: 'Parado',
    partial: 'Parcial',
    misconfigured: 'Error',
    empty: 'Sin proyectos',
    mixed: 'Mixto',
    'needs-attention': 'Revisar',
  }[value] ?? value ?? 'Desconocido';
}

function serviceStateClass(service) {
  return String(service.State ?? service.state ?? 'stopped').toLowerCase();
}

function serviceName(service) {
  return service.Service ?? service.service ?? 'service';
}

function serviceStatus(service) {
  return service.Health || service.health || service.Status || service.status || service.State || service.state || '';
}

function urlEntries(project) {
  return Object.entries(project.urls ?? {}).filter(([, url]) => Boolean(url));
}

function primaryUrl(project) {
  const urls = project.urls ?? {};
  return urls[project.activeMode] ?? urls.traefik ?? urls.localhost ?? Object.values(urls).find(Boolean);
}

function percent(value) {
  return `${Math.round(Number(value ?? 0) * 100)}%`;
}

function recipeDefinition(recipeId) {
  return (state.system?.recipes ?? []).find((recipe) => recipe.id === recipeId) ?? null;
}

function normalizeRootPath(value) {
  const text = String(value ?? '').trim();
  if (!text || text === '/' || /^[A-Za-z]:[\\/]?$/u.test(text)) {
    return text;
  }
  return text.replace(/[\\/]+$/u, '');
}

function isPathWithinRoot(value, root) {
  const text = String(value ?? '').trim();
  const normalizedRoot = normalizeRootPath(root);
  if (!text || !normalizedRoot) {
    return false;
  }
  if (normalizedRoot === '/') {
    return text.startsWith('/');
  }
  if (text === normalizedRoot) {
    return true;
  }
  return text.startsWith(`${normalizedRoot}/`) || text.startsWith(`${normalizedRoot}\\`);
}

function compactPath(value) {
  const text = String(value ?? '');
  const root = state.summary?.root;
  if (isPathWithinRoot(text, root)) {
    const normalizedRoot = normalizeRootPath(root);
    return `.${text.slice(normalizedRoot.length) || '/'}`;
  }
  return text;
}

function compactOptionalPath(value) {
  const text = String(value ?? '').trim();
  return text ? compactPath(text) : 'No configurado';
}

function looksAbsolutePath(value) {
  const text = String(value ?? '').trim();
  return text.startsWith('/') || text.startsWith('\\\\') || /^[A-Za-z]:[\\/]/u.test(text);
}

function compactSensitivePath(value) {
  const text = String(value ?? '').trim();
  if (!text) {
    return 'No configurado';
  }

  const compacted = compactPath(text);
  if (compacted !== text) {
    return compacted;
  }

  return looksAbsolutePath(text) ? 'Ruta externa oculta' : text;
}

function domId(...parts) {
  return parts
    .filter((part) => part !== undefined && part !== null)
    .join('-')
    .replace(/[^A-Za-z0-9_-]+/gu, '-');
}

function diagnosticProbeLabel(value) {
  if (value === undefined || value === null) {
    return 'Sin ejecutar';
  }

  return value === false ? 'Omitidos en portal' : 'CLI completo';
}

function confidenceTone(value) {
  const score = Number(value ?? 0);
  if (score >= 0.9) {
    return 'high';
  }
  if (score >= 0.75) {
    return 'medium';
  }
  return 'low';
}

function riskTone(value) {
  return {
    none: 'running',
    low: 'running',
    medium: 'partial',
    high: 'misconfigured',
  }[value] ?? 'stopped';
}

function capabilityLabel(value) {
  return {
    api: 'API',
    env: '.env',
    go: 'Go',
    hmr: 'HMR',
    localhost: 'Localhost',
    logs: 'Logs',
    mailpit: 'Mailpit',
    python: 'Python',
    scan: 'Scan',
    start: 'Arrancar',
    status: 'Status',
    stop: 'Parar',
    traefik: 'Traefik',
    vite: 'Vite',
  }[value] ?? value;
}

function renderSummary() {
  const summary = state.summary;
  const projects = state.projects;
  const byState = summary?.projectsByState ?? {};
  const attention = attentionItems().length;
  const traefikState = state.system?.traefik?.state ?? 'unknown';
  const services = summary?.services ?? { total: 0, running: 0, unhealthy: 0 };

  summaryEl.innerHTML = [
    metricCard('Proyectos', summary?.totalProjects ?? projects.length, `${byState.running ?? 0} activos`, 'running'),
    metricCard('Atencion', attention, attention ? `${attention} items` : 'Todo tranquilo', attention ? 'partial' : 'running'),
    metricCard('Servicios', `${services.running}/${services.total}`, `${services.unhealthy ?? 0} unhealthy`, services.unhealthy ? 'partial' : 'running'),
    metricCard('Traefik', stateLabel(traefikState), 'Puerto 80 y red web', traefikState),
  ].join('');
}

function metricCard(label, value, note, tone) {
  return `
    <article class="metric-card" data-tone="${escapeHtml(tone)}">
      <span class="metric-label">${escapeHtml(label)}</span>
      <span class="metric-value">${escapeHtml(value)}</span>
      <span class="metric-note">${escapeHtml(note)}</span>
    </article>
  `;
}

function renderSystem() {
  const system = state.system ?? {};
  const traefik = system.traefik ?? {};
  const portal = system.portal ?? {};
  const events = state.events ?? [];

  systemPanel.innerHTML = `
    <div>
      <h2>Infraestructura</h2>
      <p>Traefik ${escapeHtml(stateLabel(traefik.state))} · portal ${escapeHtml(stateLabel(portal.state))}</p>
    </div>
    <div class="system-links">
      ${systemLink('Traefik', traefik.urls?.dashboard ?? 'http://traefik.test/dashboard/')}
      ${systemLink('Portal', portal.urls?.traefik ?? 'http://stackdesk.test')}
      ${systemLink('Fallback', portal.urls?.fallback ?? portal.urls?.localhost ?? 'http://127.0.0.1:7777')}
    </div>
    <div class="system-actions">
      <button class="button secondary" data-system-action="environment-detail" type="button">Entorno</button>
    </div>
    <div class="metric-foot">
      <span class="status-badge ${escapeHtml(traefik.state ?? 'stopped')}">Traefik ${escapeHtml(stateLabel(traefik.state))}</span>
      <span class="status-badge running">Portal activo</span>
    </div>
    ${renderAttentionList()}
    ${renderWorkspaceHealth()}
    ${events.length ? `
      <div class="event-list">
        ${events.slice(0, 3).map((event) => `<span class="project-meta">${escapeHtml(event.type)} · ${escapeHtml(event.at)}</span>`).join('')}
      </div>
    ` : ''}
  `;
}

function doctorTone(report) {
  if (!report) {
    return state.doctorError ? 'misconfigured' : 'stopped';
  }
  if ((report.summary?.failedErrors ?? 0) > 0) {
    return 'misconfigured';
  }
  if ((report.summary?.failedWarnings ?? 0) > 0) {
    return 'partial';
  }
  return report.ok ? 'running' : 'partial';
}

function doctorNeedsAttention(report) {
  return !report?.ok || (report.summary?.failedWarnings ?? 0) > 0;
}

function renderWorkspaceHealth() {
  const report = state.doctor;
  const tone = doctorTone(report);
  const summary = report?.summary ?? {};
  const nextActions = (report?.nextActions ?? []).slice(0, 4);
  const hostProbes = report?.environment?.diagnostics?.hostProbes;
  const status = state.doctorLoading
    ? 'Comprobando'
    : report
      ? (doctorNeedsAttention(report) ? 'Revisar' : 'Listo')
      : 'Sin ejecutar';

  return `
    <div class="doctor-panel" data-state="${escapeHtml(tone)}">
      <div class="attention-head">
        <strong>Workspace health</strong>
        <span class="status-badge ${escapeHtml(state.doctorLoading ? 'partial' : tone)}">${escapeHtml(status)}</span>
      </div>
      ${report ? `
        <div class="doctor-metrics">
          ${doctorMetric('Checks', summary.total ?? 0, 'total')}
          ${doctorMetric('Errores', summary.failedErrors ?? 0, 'error')}
          ${doctorMetric('Warnings', summary.failedWarnings ?? 0, 'warning')}
        </div>
        <p>${hostProbes === false ? 'Diagnostico del portal sin probes de puerto/DNS ni herramientas del host.' : 'Diagnostico completo del host.'}</p>
        ${nextActions.length ? `
          <div class="attention-list">
            ${nextActions.map((item) => `
              <div class="attention-item" data-tone="${escapeHtml(item.severity === 'error' ? 'misconfigured' : 'partial')}">
                <strong>${escapeHtml(item.id)}</strong>
                <span>${escapeHtml(item.hint ?? item.message)}</span>
              </div>
            `).join('')}
          </div>
        ` : '<p>Sin acciones pendientes en este diagnostico.</p>'}
      ` : `
        <p>${state.doctorError ? escapeHtml(state.doctorError) : 'Ejecuta un diagnostico operativo cuando algo no cuadre.'}</p>
      `}
      <div class="doctor-actions">
        <button class="button secondary" data-system-action="doctor" type="button" ${state.doctorLoading ? 'disabled aria-disabled="true"' : ''}>
          ${state.doctorLoading ? 'Comprobando...' : 'Comprobar'}
        </button>
        ${report ? '<button class="button ghost" data-system-action="doctor-detail" type="button">Ver reporte</button>' : ''}
      </div>
    </div>
  `;
}

function doctorMetric(label, value, tone) {
  return `
    <div class="doctor-metric" data-tone="${escapeHtml(tone)}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function projectInsights(project) {
  const insights = [];
  const evidence = verificationEvidenceFor(project);
  const services = project.services ?? [];
  const serviceSummary = project.serviceSummary ?? {};
  const serviceTotal = serviceSummary.total ?? services.length;
  const activeUrl = primaryUrl(project);
  const backupCount = project.backupSummary?.count ?? 0;

  if (project.state === 'misconfigured') {
    insights.push(projectInsight('critical', 'Setup incompleto', 'Revisa manifest, compose o permisos antes de arrancar.', true));
  } else if (project.state === 'partial') {
    insights.push(projectInsight('warning', 'Arranque parcial', 'Hay servicios que no estan en estado esperado.', true));
  } else if (project.state === 'running') {
    insights.push(projectInsight('ok', 'Stack activo', activeUrl ? 'Listo para abrir y verificar.' : 'Activo, pero sin URL principal.'));
  } else {
    insights.push(projectInsight('neutral', 'Parado', 'Listo para arrancar cuando lo necesites.'));
  }

  if (project.modeStatus?.matches === false) {
    insights.push(projectInsight('warning', 'Modo desalineado', `Detectado ${project.modeStatus.detectedMode ?? 'custom'} frente a ${project.activeMode}.`, true));
  }

  if (hasHostPortExposure(project)) {
    insights.push(projectInsight(
      'warning',
      'Puertos host activos',
      hostPortExposureInsightDetail(project),
      hostPortExposureNeedsAttention(project),
    ));
  }

  if ((serviceSummary.unhealthy ?? 0) > 0) {
    insights.push(projectInsight('critical', 'Servicios unhealthy', `${serviceSummary.unhealthy} servicios reportan health negativo.`, true));
  } else if (serviceTotal === 0) {
    insights.push(projectInsight('neutral', 'Sin contenedores', 'Compose no esta exponiendo servicios ahora mismo.'));
  }

  if (!activeUrl && ['running', 'partial'].includes(project.state)) {
    insights.push(projectInsight('warning', 'Sin URL principal', 'No hay ruta Traefik o localhost lista para abrir.', true));
  }

  if (evidence) {
    if (evidence.failed > 0) {
      insights.push(projectInsight('critical', 'HTTP con fallos', `${evidence.failed} URLs no respondieron en la ultima verificacion.`, true));
    } else if (evidence.skipped > 0) {
      insights.push(projectInsight('warning', 'HTTP parcial', `${evidence.skipped} checks omitidos en la ultima verificacion.`));
    } else if (evidence.total > 0) {
      insights.push(projectInsight('ok', 'HTTP verificado', `${evidence.ok}/${evidence.total} URLs alcanzables.`));
    }
  } else if (activeUrl && project.state === 'running') {
    insights.push(projectInsight('warning', 'Sin verificacion HTTP', 'Ejecuta Verificar para guardar evidencia de alcance.'));
  }

  if (backupCount > 0) {
    insights.push(projectInsight('ok', 'Backups disponibles', `${backupCount} snapshots registrados.`));
  } else {
    insights.push(projectInsight('warning', 'Sin backups', 'Aun no hay snapshot de seguridad registrado.'));
  }

  return insights.sort((left, right) => insightRank(left) - insightRank(right));
}

function verificationEvidenceFor(project) {
  const evidence = state.verificationEvidence.get(project.id);
  if (!evidence) {
    return null;
  }
  if (evidence.signature && evidence.signature !== verificationSignature(project)) {
    return null;
  }
  return evidence;
}

function verificationSignature(project) {
  return JSON.stringify({
    activeMode: project.activeMode ?? null,
    state: project.state ?? null,
    urls: urlEntries(project),
  });
}

function projectInsight(tone, title, detail, attention = false) {
  return { tone, title, detail, attention };
}

function hasHostPortExposure(project) {
  const exposure = project?.hostPortExposure;
  return project?.activeMode === 'traefik'
    && ['running', 'partial'].includes(project?.state)
    && exposure?.ok === false
    && (exposure.directHostPorts?.length ?? 0) > 0;
}

function hostPortExposureNeedsAttention(project) {
  const ports = project?.hostPortExposure?.directHostPorts ?? [];
  return ports.some((port) => !isLoopbackExposureHost(port.host));
}

function isLoopbackExposureHost(host) {
  return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(String(host ?? '').trim().toLowerCase());
}

function hostPortExposureInsightDetail(project) {
  const summary = hostPortExposureSummary(project);
  if (hostPortExposureNeedsAttention(project)) {
    return `Traefik sigue como principal; también queda publicado directamente ${summary}.`;
  }
  return `Traefik sigue como principal; también queda directo ${summary} como fallback localhost.`;
}

function hostPortExposureSummary(project) {
  const ports = project?.hostPortExposure?.directHostPorts ?? [];
  const visible = ports.slice(0, 3).map((port) => {
    const host = String(port.host ?? '').trim();
    return host && !isLoopbackExposureHost(host) ? `${host}:${port.publishedPort}` : `:${port.publishedPort}`;
  }).join(', ');
  const extra = (project?.hostPortExposure?.count ?? ports.length) - ports.slice(0, 3).length;
  return `${visible}${extra > 0 ? ` y ${extra} más` : ''}`;
}

function insightRank(item) {
  return {
    critical: 0,
    warning: 1,
    neutral: 2,
    ok: 3,
  }[item.tone] ?? 4;
}

function renderProjectInsights(project, options = {}) {
  const limit = options.limit ?? 3;
  const insights = projectInsights(project);
  const visible = insights.slice(0, limit);

  return `
    <div class="project-insights" data-density="${escapeHtml(options.density ?? 'compact')}">
      ${visible.map((item) => `
        <div class="insight-item" data-tone="${escapeHtml(item.tone)}">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.detail)}</span>
        </div>
      `).join('')}
      ${insights.length > visible.length ? `<span class="project-meta">+${escapeHtml(insights.length - visible.length)} senales mas</span>` : ''}
    </div>
  `;
}

function attentionItems() {
  const items = [];
  const traefikState = state.system?.traefik?.state ?? 'unknown';

  if (traefikState !== 'running') {
    items.push({
      tone: 'partial',
      title: 'Traefik',
      detail: 'Las rutas .test esperan a la infraestructura.',
    });
  }

  for (const project of state.projects) {
    for (const insight of projectInsights(project).filter((item) => item.attention)) {
      items.push({
        tone: insight.tone === 'critical' ? 'misconfigured' : 'partial',
        title: project.name ?? project.id,
        detail: `${insight.title}: ${insight.detail}`,
      });
    }
  }

  return items;
}

function renderAttentionList() {
  const items = attentionItems();
  const visibleItems = items.slice(0, 5);

  if (!items.length) {
    return `
      <div class="attention-panel" data-state="clear">
        <div class="attention-head">
          <strong>Atencion</strong>
          <span class="status-badge running">Limpio</span>
        </div>
        <p>Sin incidencias en el inventario actual.</p>
      </div>
    `;
  }

  return `
    <div class="attention-panel" data-state="active">
      <div class="attention-head">
        <strong>Atencion</strong>
        <span class="status-badge partial">${escapeHtml(items.length)} items</span>
      </div>
      <div class="attention-list">
        ${visibleItems.map((item) => `
          <div class="attention-item" data-tone="${escapeHtml(item.tone)}">
            <strong>${escapeHtml(item.title)}</strong>
            <span>${escapeHtml(item.detail)}</span>
          </div>
        `).join('')}
        ${items.length > visibleItems.length ? `<span class="project-meta">+${escapeHtml(items.length - visibleItems.length)} mas</span>` : ''}
      </div>
    </div>
  `;
}

function systemLink(label, url) {
  return `<a class="system-link" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`;
}

function renderProjects() {
  if (!state.projects.length) {
    projectsEl.innerHTML = renderEmptyState();
    projectCountEl.textContent = '0 proyectos registrados.';
    return;
  }

  projectCountEl.textContent = `${state.projects.length} proyectos registrados.`;
  projectsEl.innerHTML = state.projects.map(renderProjectCard).join('');
}

function renderEmptyState() {
  const root = state.summary?.root ?? state.system?.registry?.root ?? 'Workspace';
  const recipes = state.system?.recipes?.length ?? 0;
  const traefikState = state.system?.traefik?.state ?? 'unknown';
  const portalUrl = state.system?.portal?.urls?.fallback ?? 'http://127.0.0.1:7777';

  return `
    <section class="empty-workspace">
      <div class="empty-hero">
        <span class="eyebrow">Workspace limpio</span>
        <h3>Listo para conectar el primer stack local.</h3>
        <p>${escapeHtml(compactPath(root))}</p>
      </div>
      <div class="empty-facts">
        ${emptyFact('Traefik', stateLabel(traefikState), '.test routes', traefikState)}
        ${emptyFact('Portal', 'Activo', portalUrl.replace(/^https?:\/\//, ''), 'running')}
        ${emptyFact('Recetas', recipes, 'Compose, Node, Python, Go, Sail', 'running')}
      </div>
      <div class="empty-actions">
        <button class="button primary" data-empty-action="focus-scan" type="button">Añadir proyecto</button>
        <button class="button secondary" data-empty-action="refresh" type="button">Refrescar estado</button>
      </div>
    </section>
  `;
}

function emptyFact(label, value, note, tone) {
  return `
    <div class="empty-fact" data-tone="${escapeHtml(tone)}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderProjectCard(project) {
  const services = project.services ?? [];
  const users = project.demoUsers ?? [];
  const usersVisible = state.visibleUsers.has(project.id);
  const summary = project.serviceSummary ?? {};
  const activeUrl = primaryUrl(project);
  const evidence = verificationEvidenceFor(project);
  const titleId = domId('project-title', project.id);

  return `
    <article class="project-card" data-state="${escapeHtml(project.state)}" aria-labelledby="${escapeHtml(titleId)}">
      <div class="project-head">
        <div class="project-title">
          <h3 id="${escapeHtml(titleId)}">${escapeHtml(project.name)}</h3>
          <div class="project-meta">
            <span>${escapeHtml(project.id)}</span>
            <span>${escapeHtml(project.recipe ?? project.type)}</span>
            <span>${escapeHtml(project.activeMode)}</span>
            <span>${escapeHtml(project.modeStrategy ?? 'legacy-override')}</span>
            ${project.modeStatus && !project.modeStatus.matches ? `<span>override: ${escapeHtml(project.modeStatus.detectedMode ?? 'custom')}</span>` : ''}
            <span>${escapeHtml(summary.running ?? 0)}/${escapeHtml(summary.total ?? services.length)} servicios</span>
            <span>${escapeHtml(project.backupSummary?.count ?? 0)} backups</span>
          </div>
        </div>
        <span class="status-badge ${escapeHtml(project.state)}">${escapeHtml(stateLabel(project.state))}</span>
      </div>

      <div class="url-list">
        ${urlEntries(project).map(([label, url]) => `
          <a class="url-button" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">
            <strong>${escapeHtml(label)}</strong>
            <span>${escapeHtml(url.replace(/^https?:\/\//, ''))}</span>
          </a>
        `).join('')}
      </div>

      <div class="service-list">
        ${services.slice(0, 6).map((service) => `
          <div class="service-pill ${escapeHtml(serviceStateClass(service))}">
            <strong>${escapeHtml(serviceName(service))}</strong>
            <span>${escapeHtml(serviceStatus(service))}</span>
          </div>
        `).join('') || '<div class="service-pill stopped"><strong>sin contenedores</strong><span>compose ps vacio</span></div>'}
      </div>

      ${renderProjectInsights(project)}
      ${renderVerificationEvidence(evidence)}

      <div class="project-footer">
        <div class="users-block">
          <div class="users-head">
            <span>${escapeHtml(users.length)} usuarios demo</span>
            <button class="button ghost tiny" data-action="toggle-users" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`${usersVisible ? 'Ocultar' : 'Mostrar'} usuarios demo de ${project.name ?? project.id}`)}">
              ${usersVisible ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          <div class="user-list ${usersVisible ? '' : 'is-hidden'}">
            ${renderDemoUsers(users)}
          </div>
        </div>

        <div class="row-actions">
          ${primaryProjectAction(project, activeUrl)}
          ${actionButton(project, 'restart', 'Reiniciar', 'secondary')}
          ${actionButton(project, 'stop', 'Parar', 'danger')}
          <button class="button secondary" data-action="verify" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Verificar URLs de ${project.name ?? project.id}`)}">Verificar</button>
          <button class="button secondary" data-action="logs" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Logs de ${project.name ?? project.id}`)}">Logs</button>
          <button class="button secondary" data-action="detail" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Detalle de ${project.name ?? project.id}`)}">Detalle</button>
        </div>
        ${activeUrl ? `<span class="project-meta">Principal: ${escapeHtml(activeUrl)}</span>` : ''}
      </div>
    </article>
  `;
}

function renderVerificationEvidence(evidence) {
  if (!evidence || evidence.total === 0) {
    return `
      <div class="verify-evidence" data-state="empty">
        <strong>Verificacion</strong>
        <span>${evidence ? 'Sin URLs verificables.' : 'Sin comprobacion HTTP reciente.'}</span>
      </div>
    `;
  }

  const details = [
    evidence.skipped ? `${evidence.skipped} skip` : null,
    evidence.failed ? `${evidence.failed} fallos` : null,
    evidence.failed || evidence.skipped ? null : 'Todo alcanzable',
  ].filter(Boolean).join(' · ');

  return `
    <div class="verify-evidence" data-state="${escapeHtml(evidence.ok === evidence.total ? 'ok' : 'attention')}">
      <strong>${escapeHtml(evidence.ok)}/${escapeHtml(evidence.total)} HTTP ok</strong>
      <span>${escapeHtml(details)} · ${escapeHtml(evidence.checkedAtLabel)}</span>
    </div>
  `;
}

function summarizeVerification(checks, project = null) {
  const total = checks.length;
  const ok = checks.filter((item) => item.ok).length;
  const skipped = checks.filter((item) => item.skipped).length;
  const failed = total - ok - skipped;

  return {
    total,
    ok,
    skipped,
    failed,
    checkedAt: new Date().toISOString(),
    checkedAtLabel: new Date().toLocaleTimeString(),
    signature: project ? verificationSignature(project) : null,
  };
}

function renderDemoUsers(users = []) {
  return users.map((user) => `
    <div class="user-card">
      <strong>${escapeHtml(user.role ?? 'Demo')}</strong>
      <span>${escapeHtml(user.email ?? 'sin email')}</span>
      <span class="credential-state ${user.hasPassword ? 'has-secret' : 'empty'}">
        ${user.hasPassword ? 'Password guardado · redacted' : 'Sin password registrado'}
      </span>
    </div>
  `).join('') || '<span class="project-meta">Sin usuarios registrados</span>';
}

function primaryProjectAction(project, activeUrl) {
  if (project.state === 'running' && activeUrl) {
    return `
      <a class="button primary" href="${escapeHtml(activeUrl)}" target="_blank" rel="noreferrer" aria-label="${escapeHtml(`Abrir ${project.name ?? project.id}`)}">
        Abrir
      </a>
    `;
  }

  return actionButton(project, 'start', 'Arrancar', 'primary');
}

function actionButton(project, action, label, tone = 'secondary') {
  const disabled = isActionDisabled(project, action);
  return `
    <button
      class="button ${escapeHtml(tone)}"
      data-action="${escapeHtml(action)}"
      data-id="${escapeHtml(project.id)}"
      type="button"
      ${disabled ? 'disabled aria-disabled="true"' : ''}
      aria-label="${escapeHtml(`${label} ${project.name ?? project.id}`)}"
      title="${escapeHtml(actionHint(project, action))}"
    >${escapeHtml(label)}</button>
  `;
}

function isActionDisabled(project, action) {
  const currentState = project?.state;
  if (currentState === 'misconfigured') {
    return ['start', 'restart', 'stop'].includes(action);
  }
  if (action === 'start') {
    return currentState === 'running';
  }
  if (action === 'restart') {
    return currentState === 'stopped';
  }
  if (action === 'stop') {
    return currentState === 'stopped';
  }
  if (action === 'switch-traefik') {
    return project?.activeMode === 'traefik' && project?.modeStatus?.matches !== false;
  }
  if (action === 'switch-localhost') {
    return project?.activeMode === 'localhost' && project?.modeStatus?.matches !== false;
  }
  return false;
}

function actionHint(project, action) {
  if (!isActionDisabled(project, action)) {
    return '';
  }
  if (action === 'start') {
    return 'El proyecto ya esta activo.';
  }
  if (action === 'restart') {
    return project?.state === 'stopped' ? 'El proyecto esta parado; usa Arrancar.' : 'No disponible con el estado actual.';
  }
  if (action === 'stop') {
    return 'El proyecto no esta arrancado.';
  }
  if (action === 'switch-traefik' || action === 'switch-localhost') {
    return 'Este modo ya esta activo.';
  }
  return 'No disponible con el estado actual.';
}

function switchModeFromAction(action) {
  if (action === 'switch-traefik') {
    return 'traefik';
  }
  if (action === 'switch-localhost') {
    return 'localhost';
  }
  return null;
}

function renderAll() {
  renderSummary();
  renderSystem();
  renderProjects();
  const generatedAt = state.summary?.generatedAt ? new Date(state.summary.generatedAt).toLocaleTimeString() : 'ahora';
  statusLineEl.textContent = `${stateLabel(state.summary?.state)} · actualizado ${generatedAt}`;
  refreshMeter.textContent = state.paused ? 'Auto-refresh pausado' : 'Auto-refresh activo';
  refreshMeter.classList.toggle('is-paused', state.paused);
}

async function refresh(options = {}) {
  if (state.loading) {
    return;
  }

  state.loading = true;
  if (!options.silent && !state.projects.length) {
    projectsEl.innerHTML = '<div class="loading-state"><span class="spinner"></span><span>Cargando proyectos...</span></div>';
  }

  try {
    const overview = await api('/api/overview');
    state.projects = overview.projects ?? [];
    state.summary = overview.summary ?? null;
    state.system = overview.system ?? null;
    state.events = overview.events ?? [];
    const projectIds = new Set(state.projects.map((project) => project.id));
    for (const projectId of state.verificationEvidence.keys()) {
      if (!projectIds.has(projectId)) {
        state.verificationEvidence.delete(projectId);
      }
    }
    for (const project of state.projects) {
      const evidence = state.verificationEvidence.get(project.id);
      if (evidence?.signature && evidence.signature !== verificationSignature(project)) {
        state.verificationEvidence.delete(project.id);
      }
    }
    renderAll();
  } catch (error) {
    showToast('No se pudo refrescar', error.message, 'error');
    projectsEl.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  } finally {
    state.loading = false;
  }
}

function showToast(title, message, tone = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${tone}`;
  toast.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(message)}</span>`;
  toastsEl.append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function projectById(id) {
  return state.projects.find((project) => project.id === id);
}

async function handleProjectAction(action, id, button) {
  const project = projectById(id);

  if (action === 'toggle-users') {
    if (state.visibleUsers.has(id)) {
      state.visibleUsers.delete(id);
    } else {
      state.visibleUsers.add(id);
    }
    renderProjects();
    return;
  }

  if (action === 'detail') {
    showProjectDetail(project);
    return;
  }

  if (action === 'logs') {
    const result = await api(`/api/projects/${encodeURIComponent(id)}/logs?tail=220`);
    showProjectDetail(project, {
      title: 'Logs',
      content: `<pre>${escapeHtml(result.stdout || result.stderr || 'Sin logs.')}</pre>`,
    });
    return;
  }

  if (action === 'verify') {
    const result = await api(`/api/projects/${encodeURIComponent(id)}/verify`);
    const evidence = summarizeVerification(result, project);
    state.verificationEvidence.set(id, evidence);
    renderAll();
    showProjectDetail(project, {
      title: 'Verificacion HTTP',
      content: renderChecks(result),
    });
    showToast('Verificacion completada', `${id}: ${evidence.ok}/${evidence.total} ok`);
    return;
  }

  if (action === 'switch-traefik' || action === 'switch-localhost') {
    const mode = switchModeFromAction(action);
    const plan = await api(`/api/projects/${encodeURIComponent(id)}/switch-preview?mode=${encodeURIComponent(mode)}&start=0`);
    showProjectDetail(project, {
      title: `Preview cambio a ${mode}`,
      content: renderSwitchPreview(project, mode, plan),
    });
    return { keepDetail: true };
  }

  if (action === 'apply-switch') {
    const mode = button?.dataset?.mode;
    const start = button?.dataset?.start === 'true';
    const previewDigest = button?.dataset?.previewDigest;
    button?.classList.add('is-loading');
    state.verificationEvidence.delete(id);
    await api(`/api/projects/${encodeURIComponent(id)}/switch`, {
      method: 'POST',
      body: JSON.stringify({ mode, start, previewDigest }),
    });
    showToast('Modo actualizado', start ? `${id} ahora usa ${mode} y se arrancara` : `${id} ahora usa ${mode}`);
    await refresh({ silent: true });
    return;
  }

  button?.classList.add('is-loading');
  if (['start', 'stop', 'restart'].includes(action)) {
    state.verificationEvidence.delete(id);
  }
  await api(`/api/projects/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  showToast('Accion completada', `${id}: ${action}`);
  await refresh({ silent: true });
}

function showProjectDetail(project, extra = null) {
  if (!project) {
    return;
  }

  detailKicker.textContent = project.activeMode ?? 'Proyecto';
  detailTitle.textContent = extra?.title ? `${extra.title}: ${project.name ?? project.id}` : project.name ?? project.id;
  detailSubtitle.textContent = `${compactOptionalPath(project.path)} · ${stateLabel(project.state)}`;

  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Resumen</h3>
      <div class="detail-grid">
        ${field('Estado', stateLabel(project.state))}
        ${field('Modo', project.activeMode)}
        ${field('Receta', project.recipe ?? project.type)}
        ${field('Estrategia', project.modeStrategy ?? 'legacy-override')}
        ${field('Modo aplicado', project.modeStatus?.matches ? 'Sincronizado' : project.modeStatus?.reason ?? 'Sin comprobar')}
        ${field('Compose project', project.composeProject)}
        ${field('Compose file', project.composeFile ?? 'compose.yaml')}
        ${field('Servicio app', project.appService)}
        ${field('Ruta', compactOptionalPath(project.path))}
        ${field('URL principal', primaryUrl(project) ?? 'Sin URL')}
      </div>
      <div class="dialog-action-row">
        ${primaryProjectAction(project, primaryUrl(project))}
        ${actionButton(project, 'restart', 'Reiniciar', 'secondary')}
        ${actionButton(project, 'stop', 'Parar', 'danger')}
        ${actionButton(project, 'switch-traefik', 'Preview Traefik', 'secondary')}
        ${actionButton(project, 'switch-localhost', 'Preview Localhost', 'secondary')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Evidencia</h3>
      ${renderProjectInsights(project, { limit: 6, density: 'detail' })}
      ${renderVerificationEvidence(verificationEvidenceFor(project))}
      ${renderHostPortExposure(project)}
    </section>
    <section class="detail-section">
      <h3>Backups</h3>
      <div id="backup-history" data-project-id="${escapeHtml(project.id)}">
        ${renderBackupHistory(project, state.backupHistory.get(project.id))}
      </div>
    </section>
    <section class="detail-section">
      <h3>URLs</h3>
      <div class="url-list">
        ${urlEntries(project).map(([label, url]) => `<a class="url-button" href="${escapeHtml(url)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(url)}</span></a>`).join('')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Servicios</h3>
      <div class="service-list">
        ${(project.services ?? []).map((service) => `
          <div class="service-pill ${escapeHtml(serviceStateClass(service))}">
            <strong>${escapeHtml(serviceName(service))}</strong>
            <span>${escapeHtml(serviceStatus(service))}</span>
          </div>
        `).join('')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Usuarios demo</h3>
      <div class="user-list">
        ${renderDemoUsers(project.demoUsers ?? [])}
      </div>
    </section>
    ${extra ? `<section class="detail-section"><h3>${escapeHtml(extra.title)}</h3>${extra.content}</section>` : ''}
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  loadBackupHistory(project.id);
}

function field(label, value) {
  return `
    <div class="field">
      <span class="field-label">${escapeHtml(label)}</span>
      <span class="field-value">${escapeHtml(value)}</span>
    </div>
  `;
}

function renderChecks(checks) {
  return `
    <div class="result-table">
      ${checks.map((check) => `
        <div class="result-row">
          <strong>${escapeHtml(check.label)}</strong>
          <span>${escapeHtml(check.url)}${check.skipped ? ` · ${escapeHtml(check.output)}` : ''}</span>
          <span class="${check.ok ? 'result-ok' : 'result-fail'}">${check.skipped ? 'skip' : check.statusCode ?? 'fail'}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderHostPortExposure(project) {
  if (!hasHostPortExposure(project)) {
    return '';
  }

  const ports = project.hostPortExposure.directHostPorts ?? [];
  const notice = hostPortExposureNeedsAttention(project)
    ? 'Hay puertos publicados directamente en el host. Revísalo si esperabas que este stack solo entrara por Traefik.'
    : 'Puede ser intencional en stacks legacy. Retíralo cuando ya no necesites el fallback localhost.';
  return `
    <div class="notice-list">
      <div class="notice">
        <strong>Puertos host activos</strong>
        <span>${escapeHtml(notice)}</span>
      </div>
      <div class="result-table">
        ${ports.map((port) => `
          <div class="result-row">
            <strong>${escapeHtml(port.service)}</strong>
            <span>${escapeHtml(port.host)}:${escapeHtml(port.publishedPort)} -> ${escapeHtml(port.targetPort)}/${escapeHtml(port.protocol ?? 'tcp')}</span>
            <span class="result-fail">host</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderBackupHistory(project, history = null) {
  if (history?.loading) {
    return '<span class="project-meta">Cargando historial de backups...</span>';
  }

  if (history?.error) {
    return `<span class="notice">No se pudo cargar backup history: ${escapeHtml(history.error)}</span>`;
  }

  const backups = history?.data?.backups ?? [];
  if (!backups.length) {
    const count = project.backupSummary?.count ?? 0;
    return `<span class="project-meta">${count ? 'Historial pendiente de cargar.' : 'Sin backups registrados.'}</span>`;
  }

  return `
    <div class="backup-list">
      ${backups.map((backup) => `
        <div class="backup-item">
          <div class="backup-head">
            <strong>${escapeHtml(backup.label)}</strong>
            <span>${escapeHtml(new Date(backup.createdAt).toLocaleString())}</span>
          </div>
          <div class="backup-files">
            ${(backup.files ?? []).slice(0, 5).map((file) => `<span>${escapeHtml(backupDisplayPath(file.source ?? file.name, 'archivo no mostrado'))} · ${escapeHtml(formatBytes(file.bytes))}</span>`).join('')}
            ${(backup.files?.length ?? 0) > 5 ? `<span>+${escapeHtml(backup.files.length - 5)} mas</span>` : ''}
          </div>
          <small>${escapeHtml(backup.fileCount)} archivos · ${escapeHtml(formatBytes(backup.totalBytes))} · ${escapeHtml(backupDisplayPath(backup.relativePath, 'ruta no mostrada'))}</small>
        </div>
      `).join('')}
      ${history.data.truncated ? `<span class="project-meta">+${escapeHtml(history.data.truncated)} backups mas</span>` : ''}
    </div>
  `;
}

function backupDisplayPath(value, fallback = 'ruta no mostrada') {
  const text = String(value ?? '').trim().replaceAll('\\', '/');
  if (!text || text.includes('\0') || text.startsWith('/') || /^[A-Za-z]:\//u.test(text) || text.split('/').includes('..') || containsSensitiveToken(text)) {
    return fallback;
  }
  return text;
}

function containsSensitiveToken(value) {
  return /(password|passwd|secret|token|credential|authorization|auth)/iu.test(String(value));
}

function formatBytes(value) {
  const bytes = Number(value ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function loadBackupHistory(projectId) {
  const current = state.backupHistory.get(projectId);
  if (current?.loading) {
    return;
  }

  state.backupHistory.set(projectId, {
    loading: true,
    data: current?.data ?? null,
    error: null,
  });
  renderBackupHistorySection(projectId);

  try {
    const data = await api(`/api/projects/${encodeURIComponent(projectId)}/backups?limit=8`);
    state.backupHistory.set(projectId, { loading: false, data, error: null });
  } catch (error) {
    state.backupHistory.set(projectId, { loading: false, data: null, error: error.message });
  }

  renderBackupHistorySection(projectId);
}

function renderBackupHistorySection(projectId) {
  if (!detailDialog.open) {
    return;
  }

  const target = document.querySelector('#backup-history');
  const project = projectById(projectId);
  if (!target || target.dataset?.projectId !== projectId || !project) {
    return;
  }

  target.innerHTML = renderBackupHistory(project, state.backupHistory.get(projectId));
}

function renderDoctorChecks(report) {
  return `
    <div class="result-table">
      ${(report?.checks ?? []).map((check) => `
        <div class="result-row">
          <strong>${escapeHtml(check.id)}</strong>
          <span>${escapeHtml(check.message)}${check.hint ? ` · ${escapeHtml(check.hint)}` : ''}</span>
          <span class="${check.ok ? 'result-ok' : 'result-fail'}">${escapeHtml(check.ok ? 'ok' : check.severity)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function showDoctorDetail() {
  const report = state.doctor;
  if (!report) {
    return;
  }

  detailKicker.textContent = 'Sistema';
  detailTitle.textContent = 'Workspace health';
  detailSubtitle.textContent = `${report.summary.failedErrors} errores · ${report.summary.failedWarnings} warnings`;
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Resumen</h3>
      <div class="detail-grid">
        ${field('Estado', doctorNeedsAttention(report) ? 'Revisar' : 'Listo')}
        ${field('Checks', report.summary.total)}
        ${field('Errores', report.summary.failedErrors)}
        ${field('Warnings', report.summary.failedWarnings)}
        ${field('Host probes', report.environment?.diagnostics?.hostProbes ? 'Activos' : 'Omitidos')}
        ${field('Host tool probes', report.environment?.diagnostics?.hostToolProbes ? 'Activos' : 'Omitidos')}
        ${field('Workspace', report.environment?.workspaceRoot)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Next actions</h3>
      ${report.nextActions?.length ? renderDoctorNextActions(report.nextActions) : '<span class="project-meta">Sin acciones pendientes</span>'}
    </section>
    <section class="detail-section">
      <h3>Checks</h3>
      ${renderDoctorChecks(report)}
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
}

function showEnvironmentDetail() {
  const system = state.system ?? {};
  const registry = system.registry ?? {};
  const portal = system.portal ?? {};
  const traefik = system.traefik ?? {};
  const diagnostics = state.doctor?.environment?.diagnostics ?? {};
  const security = portal.security ?? {};
  const processInfo = portal.process ?? {};
  const recipes = system.recipes ?? [];

  detailKicker.textContent = 'Sistema';
  detailTitle.textContent = 'Entorno local';
  detailSubtitle.textContent = `${compactOptionalPath(state.summary?.root ?? registry.root)} · ${stateLabel(portal.state)}`;
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Workspace</h3>
      <div class="environment-grid">
        ${field('Root', compactOptionalPath(state.summary?.root ?? registry.root))}
        ${field('Registry', `${registry.projectCount ?? state.projects.length} proyectos`)}
        ${field('Estado', stateLabel(state.summary?.state))}
        ${field('Servicios', `${state.summary?.services?.running ?? 0}/${state.summary?.services?.total ?? 0} running`)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Portal</h3>
      <div class="environment-grid">
        ${field('Nombre', portal.name ?? 'StackDesk')}
        ${field('Versión', portal.version ?? 'local')}
        ${field('Fallback', portal.urls?.fallback ?? 'http://127.0.0.1:7777')}
        ${field('Traefik URL', portal.urls?.traefik ?? 'No configurado')}
        ${field('Proceso', processInfo.pid ? `pid ${processInfo.pid} · ${processInfo.host}:${processInfo.port}` : 'No disponible')}
        ${field('Uptime', portal.uptimeSeconds !== undefined ? `${Math.round(Number(portal.uptimeSeconds))}s` : 'No disponible')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Traefik</h3>
      <div class="environment-grid">
        ${field('Estado', stateLabel(traefik.state))}
        ${field('Proyecto Compose', traefik.composeProject ?? 'No configurado')}
        ${field('Compose file', compactOptionalPath(traefik.composeFile))}
        ${field('Dashboard', traefik.urls?.dashboard ?? 'No configurado')}
        ${field('Red web', traefik.network?.exists ? 'Disponible' : 'No detectada')}
        ${field('Servicios', `${traefik.serviceSummary?.running ?? 0}/${traefik.serviceSummary?.total ?? 0} running`)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Seguridad</h3>
      <div class="environment-grid">
        ${field('Token escritura', security.writeTokenRequired ? 'Requerido' : 'No requerido')}
        ${field('Origen token', security.writeTokenSource ?? 'No configurado')}
        ${field('Token file', compactSensitivePath(security.writeTokenFile))}
        ${field('Header', security.writeTokenHeader ?? 'X-StackDesk-Write-Token')}
        ${field('Host probes', diagnosticProbeLabel(diagnostics.hostProbes))}
        ${field('Host tools', diagnosticProbeLabel(diagnostics.hostToolProbes))}
      </div>
      <div class="notice-list">
        <div class="notice">
          <strong>Token protegido</strong>
          <span>El valor del token no se muestra en la API ni en esta vista; las rutas externas se ocultan.</span>
        </div>
      </div>
    </section>
    <section class="detail-section">
      <h3>Recetas activas</h3>
      <div class="capability-list">
        ${recipes.map((recipe) => `<span class="capability-chip">${escapeHtml(recipe.name ?? recipe.id)}</span>`).join('') || '<span class="project-meta">Sin recetas cargadas</span>'}
      </div>
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
}

function renderDoctorNextActions(actions) {
  return `
    <div class="attention-list">
      ${actions.map((item) => `
        <div class="attention-item" data-tone="${escapeHtml(item.severity === 'error' ? 'misconfigured' : 'partial')}">
          <strong>${escapeHtml(item.id)}</strong>
          <span>${escapeHtml(item.hint ?? item.message)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderScan(result, preview = null) {
  state.lastScan = result;
  state.lastPreview = preview;
  const existing = state.projects.find((project) => project.id === result.id || project.path === result.path);
  scanResult.classList.remove('is-hidden');
  scanResult.textContent = JSON.stringify(preview ?? result, null, 2);
  scanResult.classList.add('is-hidden');
  const scanSummary = renderScanOverview(result, preview, existing);

  if (result.needsReview) {
    scanActions.innerHTML = `
      ${scanSummary}
      ${renderScanWarnings(result)}
      <div class="scan-action-bar">
        <button class="button secondary" data-scan-action="toggle-json" type="button">Ver JSON</button>
      </div>
    `;
    return;
  }

  if (existing) {
    scanActions.innerHTML = `
      ${scanSummary}
      <div class="notice">Ya registrado como ${escapeHtml(existing.id)}.</div>
      <div class="scan-action-bar">
        <button class="button secondary" data-action="detail" data-id="${escapeHtml(existing.id)}" type="button">Ver detalle</button>
        <button class="button secondary" data-scan-action="toggle-json" type="button">Ver JSON</button>
      </div>
    `;
    return;
  }

  const planPreview = preview ? renderPlanPreview(preview) : '';

  scanActions.innerHTML = `
    ${scanSummary}
    ${renderScanWarnings(result)}
    ${planPreview}
    <div class="scan-action-bar">
      <button class="button secondary" data-scan-action="register" type="button">Registrar sin preparar</button>
      <button class="button primary" data-scan-action="prepare-start" type="button">Preparar y arrancar en Traefik</button>
      <button class="button ghost" data-scan-action="toggle-json" type="button">Ver JSON</button>
    </div>
  `;
}

function renderScanOverview(result, preview, existing) {
  const recipe = recipeDefinition(result.recipe);
  const confidence = confidenceTone(result.confidence);
  const project = preview?.project ?? null;
  const primary = project?.urls?.traefik ?? `http://${result.id}.test`;
  const localhost = project?.urls?.localhost ?? (result.detectedPorts?.app?.host ? `http://localhost:${result.detectedPorts.app.host}` : null);
  const status = existing ? 'Registrado' : (result.needsReview ? 'Requiere revision' : 'Listo para preparar');

  return `
    <section class="scan-shell" data-confidence="${escapeHtml(confidence)}">
      <div class="scan-hero">
        <div class="scan-identity">
          <span class="eyebrow">Onboarding preview</span>
          <h3>${escapeHtml(result.name ?? result.id)}</h3>
          <p>${escapeHtml(compactPath(result.path))}</p>
        </div>
        <div class="confidence-widget">
          <span class="status-badge ${escapeHtml(result.needsReview ? 'partial' : 'running')}">${escapeHtml(status)}</span>
          <strong>${escapeHtml(percent(result.confidence))}</strong>
          <span>confianza</span>
          <div class="confidence-meter" aria-hidden="true"><span style="width: ${escapeHtml(percent(result.confidence))}"></span></div>
        </div>
      </div>

      <div class="scan-grid">
        ${scanFact('Receta', result.recipe ?? result.type, recipe?.name ?? 'Detectada automaticamente')}
        ${scanFact('Servicio app', result.appService ?? 'Sin detectar', result.composeServices?.length ? `${result.composeServices.length} servicios Compose` : 'Sin servicios')}
        ${scanFact('Compose', result.composeFile ?? 'Sin compose', result.hasTraefikOverride ? 'Traefik ya detectado' : 'StackDesk generara labels')}
        ${scanFact('URLs', primary.replace(/^https?:\/\//, ''), localhost ? `Fallback ${localhost.replace(/^https?:\/\//, '')}` : 'Sin fallback local')}
      </div>

      ${recipe?.description ? `<p class="recipe-copy">${escapeHtml(recipe.description)}</p>` : ''}
      ${renderDetectedPorts(result)}
      ${renderPortConflicts(preview ?? result)}
      ${renderCapabilityChips(result.capabilities)}
    </section>
  `;
}

function scanFact(label, value, note) {
  return `
    <div class="scan-fact">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderDetectedPorts(result) {
  const ports = Object.entries(result.detectedPorts ?? {});
  if (!ports.length) {
    return `
      <div class="port-panel">
        <span class="port-label">Puertos</span>
        <p>No se han detectado puertos explicitos; se usaran los defaults seguros de la receta.</p>
      </div>
    `;
  }

  return `
    <div class="port-panel">
      <span class="port-label">Puertos detectados</span>
      <div class="port-grid">
        ${ports.map(([name, value]) => renderPortItem(name, value)).join('')}
      </div>
    </div>
  `;
}

function renderPortItem(name, value) {
  const details = [];
  if (value.host) {
    details.push(`host ${value.host}`);
  }
  if (value.container) {
    details.push(`container ${value.container}`);
  }
  if (value.smtp) {
    details.push(`smtp ${value.smtp}`);
  }
  if (value.dashboard) {
    details.push(`dashboard ${value.dashboard}`);
  }

  return `
    <div class="port-item">
      <strong>${escapeHtml(name)}</strong>
      <span>${escapeHtml(details.join(' -> ') || 'detectado')}</span>
      <small>${escapeHtml(value.source ?? 'compose')}</small>
    </div>
  `;
}

function renderPortConflicts(source) {
  const conflicts = source?.portConflicts ?? [];
  if (!conflicts.length) {
    return '';
  }

  const suggestions = source?.suggestedLocalhostPorts ?? {};

  return `
    <div class="port-panel" data-tone="warning">
      <span class="port-label">Conflictos localhost</span>
      <div class="port-grid">
        ${conflicts.map((conflict) => `
          <div class="port-item">
            <strong>${escapeHtml(`:${conflict.port}`)}</strong>
            <span>${escapeHtml(`${conflict.role} coincide con ${conflict.projectId}`)}</span>
            <small>${suggestions[conflict.role] ? `Sugerido ${escapeHtml(suggestions[conflict.role])}` : escapeHtml(conflict.conflictingRole ?? 'registrado')}</small>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderCapabilityChips(capabilities = []) {
  if (!capabilities.length) {
    return '';
  }

  return `
    <div class="capability-list" aria-label="Capacidades detectadas">
      ${capabilities.map((capability) => `<span class="capability-chip">${escapeHtml(capabilityLabel(capability))}</span>`).join('')}
    </div>
  `;
}

function renderScanWarnings(result) {
  const warnings = result.warnings ?? [];
  if (!warnings.length) {
    return '';
  }

  return `
    <div class="warning-list">
      ${warnings.map((warning) => `<span class="notice">${escapeHtml(warning)}</span>`).join('')}
    </div>
  `;
}

function renderPlanPreview(preview, options = {}) {
  if (!preview.ready) {
    return `
      <section class="plan-panel" data-risk="none">
        <div class="plan-head">
          <strong>${escapeHtml(options.title ?? 'Preview no disponible')}</strong>
          <span>${escapeHtml(preview.reason ?? 'Requiere revision.')}</span>
        </div>
      </section>
    `;
  }

  const writes = preview.plans.flatMap((plan) => plan.writes.map((write) => ({
    command: plan.command,
    ...write,
  })));
  const commands = preview.plans.flatMap((plan) => plan.commands);
  const diffs = writes.filter((write) => write.diff?.available && write.diff.lines?.length).slice(0, 2);

  return `
    <section class="plan-panel" data-risk="${escapeHtml(preview.summary.risk)}">
      <div class="plan-head">
        <strong>${escapeHtml(options.title ?? 'Plan de onboarding')}</strong>
        <span class="status-badge ${escapeHtml(riskTone(preview.summary.risk))}">Riesgo ${escapeHtml(preview.summary.risk)}</span>
      </div>

      <div class="plan-metrics">
        ${planMetric('Escrituras', preview.summary.writeCount, 'archivos/registry')}
        ${planMetric('Comandos', preview.summary.commandCount, commands.length ? 'stop/up previstos' : 'sin ejecucion')}
        ${planMetric('Rollback', preview.summary.rollbackReady ? 'Listo' : 'Revisar', 'snapshots antes de escribir')}
        ${preview.summary.localhostPortConflicts ? planMetric('Puertos', preview.summary.localhostPortConflicts, 'conflictos localhost') : ''}
      </div>

      <div class="plan-timeline">
        ${preview.plans.map((plan) => `
          <div class="plan-step" data-risk="${escapeHtml(plan.risk)}">
            <strong>${escapeHtml(plan.command)}</strong>
            <span>${escapeHtml(plan.summary.writeCount)} writes · ${escapeHtml(plan.summary.commandCount)} comandos</span>
          </div>
        `).join('')}
      </div>

      <div class="write-grid">
        ${writes.slice(0, 6).map(renderWriteRow).join('')}
        ${writes.length > 6 ? `<span class="project-meta">+${escapeHtml(writes.length - 6)} cambios mas</span>` : ''}
      </div>

      ${commands.length ? `<pre class="plan-command">${escapeHtml(commands.map((command) => command.join(' ')).join('\n'))}</pre>` : ''}
      ${renderDiffPreview(diffs)}
      <span class="project-meta">Los diffs de .env se muestran con secretos redacted.</span>
    </section>
  `;
}

function renderSwitchPreview(project, mode, plan) {
  const preview = operationPreviewFromPlan(plan);
  const start = plan.commands?.some((command) => command.includes('up')) ?? false;
  const dryRunCommand = devctlSwitchCommand(project.id, mode, { dryRun: true, start });
  const applyCommand = devctlSwitchCommand(project.id, mode, { start });

  return `
    <div class="switch-preview">
      <div class="switch-preview-copy">
        <span class="eyebrow">Modo seguro</span>
        <p>Revisa archivos, backups y comandos antes de cambiar de ${escapeHtml(project.activeMode)} a ${escapeHtml(mode)}.</p>
      </div>
      <div class="switch-command-grid">
        ${switchCommandCard('Preview CLI', dryRunCommand)}
        ${switchCommandCard('Aplicar CLI', applyCommand)}
      </div>
      ${renderPortConflicts(plan)}
      ${renderPlanPreview(preview, { title: 'Plan de cambio de modo' })}
      <div class="switch-preview-actions">
        <button class="button primary" data-action="apply-switch" data-id="${escapeHtml(project.id)}" data-mode="${escapeHtml(mode)}" data-start="${escapeHtml(String(start))}" data-preview-digest="${escapeHtml(plan.planDigest)}" type="button">Aplicar cambio</button>
        <button class="button ghost" data-action="detail" data-id="${escapeHtml(project.id)}" type="button">Cancelar</button>
      </div>
    </div>
  `;
}

function operationPreviewFromPlan(plan) {
  return {
    ready: true,
    summary: {
      ...plan.summary,
      risk: plan.risk,
    },
    plans: [plan],
  };
}

function devctlSwitchCommand(projectId, mode, options = {}) {
  return [
    './devctl',
    'switch',
    shellToken(projectId),
    '--mode',
    shellToken(mode),
    options.dryRun ? '--dry-run' : null,
    options.start ? '--start' : null,
  ].filter(Boolean).join(' ');
}

function shellToken(value) {
  const text = String(value ?? '');
  return /^[A-Za-z0-9_.:-]+$/u.test(text)
    ? text
    : `'${text.replaceAll("'", "'\\''")}'`;
}

function switchCommandCard(label, command) {
  return `
    <div class="switch-command-card">
      <span>${escapeHtml(label)}</span>
      <code>${escapeHtml(command)}</code>
    </div>
  `;
}

function planMetric(label, value, note) {
  return `
    <div class="plan-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderWriteRow(write) {
  const effect = write.effect ?? (write.before?.exists ? 'update' : 'create');
  return `
    <div class="write-row">
      <span>${escapeHtml(write.command)}</span>
      <strong>${escapeHtml(write.relativePath ?? write.path)}</strong>
      <small>${escapeHtml(write.action)} · ${escapeHtml(effect)} · rollback ${escapeHtml(write.rollback?.strategy ?? 'n/a')}</small>
    </div>
  `;
}

function renderDiffPreview(diffs) {
  if (!diffs.length) {
    return '';
  }

  return `
    <div class="diff-list">
      ${diffs.map((write) => `
        <div class="diff-block">
          <strong>${escapeHtml(write.relativePath ?? write.path)}</strong>
          <pre>${escapeHtml(write.diff.lines.slice(0, 8).join('\n'))}</pre>
        </div>
      `).join('')}
    </div>
  `;
}

projectsEl.addEventListener('click', async (event) => {
  const emptyButton = event.target.closest('button[data-empty-action]');
  if (emptyButton) {
    await handleEmptyAction(emptyButton.dataset.emptyAction);
    return;
  }

  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }

  button.disabled = true;
  try {
    await handleProjectAction(button.dataset.action, button.dataset.id, button);
  } catch (error) {
    showToast('Accion fallida', error.message, 'error');
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
  }
});

async function handleEmptyAction(action) {
  if (action === 'focus-scan') {
    $('#scan-path').focus();
    scanForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (action === 'refresh') {
    await refresh({ silent: true });
  }
}

detailBody.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }

  button.disabled = true;
  try {
    const result = await handleProjectAction(button.dataset.action, button.dataset.id, button);
    if (result?.keepDetail) {
      return;
    }
    const fresh = projectById(button.dataset.id);
    if (fresh && detailDialog.open) {
      showProjectDetail(fresh);
    }
  } catch (error) {
    showToast('Accion fallida', error.message, 'error');
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
  }
});

scanForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const projectPath = $('#scan-path').value.trim();
  await runScan(projectPath);
});

async function runScan(projectPath) {
  scanActions.innerHTML = '';
  scanResult.classList.add('is-hidden');

  try {
    const scan = await api(`/api/projects/scan?path=${encodeURIComponent(projectPath)}`);
    let preview = null;
    if (!scan.needsReview && !state.projects.some((project) => project.id === scan.id || project.path === scan.path)) {
      preview = await api(`/api/projects/preview?path=${encodeURIComponent(projectPath)}&mode=traefik&start=1`);
    }
    renderScan(scan, preview);
  } catch (error) {
    showToast('Scan fallido', error.message, 'error');
    scanResult.classList.remove('is-hidden');
    scanResult.textContent = error.message;
  }
}

scanActions.addEventListener('click', async (event) => {
  const detailButton = event.target.closest('button[data-action]');
  if (detailButton) {
    try {
      await handleProjectAction(detailButton.dataset.action, detailButton.dataset.id, detailButton);
    } catch (error) {
      showToast('Accion fallida', error.message, 'error');
    }
    return;
  }

  const button = event.target.closest('button[data-scan-action]');
  if (!button || !state.lastScan) {
    return;
  }

  if (button.dataset.scanAction === 'toggle-json') {
    const hidden = scanResult.classList.toggle('is-hidden');
    button.textContent = hidden ? 'Ver JSON' : 'Ocultar JSON';
    return;
  }

  button.disabled = true;
  try {
    let project;
    if (button.dataset.scanAction === 'prepare-start') {
      project = await api('/api/projects/onboard', {
        method: 'POST',
        body: JSON.stringify({
          path: state.lastScan.path,
          id: state.lastScan.id,
          name: state.lastScan.name,
          mode: 'traefik',
          start: true,
        }),
      });
    } else {
      project = await api('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          path: state.lastScan.path,
          id: state.lastScan.id,
          name: state.lastScan.name,
        }),
      });
    }

    showToast('Proyecto registrado', project.id);
    state.lastScan = null;
    state.lastPreview = null;
    scanActions.innerHTML = '';
    scanResult.classList.add('is-hidden');
    await refresh({ silent: true });
  } catch (error) {
    showToast('Registro fallido', error.message, 'error');
  } finally {
    button.disabled = false;
  }
});

$('#refresh').addEventListener('click', () => refresh({ silent: true }));

systemPanel.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-system-action]');
  if (!button) {
    return;
  }

  if (button.dataset.systemAction === 'doctor-detail') {
    showDoctorDetail();
    return;
  }

  if (button.dataset.systemAction === 'environment-detail') {
    showEnvironmentDetail();
    return;
  }

  if (button.dataset.systemAction !== 'doctor') {
    return;
  }

  state.doctorLoading = true;
  state.doctorError = null;
  renderSystem();
  try {
    state.doctor = await api('/api/doctor');
    const needsAttention = doctorNeedsAttention(state.doctor);
    showToast('Diagnostico completado', needsAttention ? 'Hay acciones pendientes' : 'Workspace listo', needsAttention ? 'warning' : 'success');
  } catch (error) {
    state.doctor = null;
    state.doctorError = error.message;
    showToast('Diagnostico fallido', error.message, 'error');
  } finally {
    state.doctorLoading = false;
    renderSystem();
  }
});

$('#pause-refresh').addEventListener('click', (event) => {
  state.paused = !state.paused;
  event.currentTarget.textContent = state.paused ? 'Reanudar' : 'Pausar';
  event.currentTarget.setAttribute('aria-pressed', String(state.paused));
  renderAll();
});

$('#infra-start').addEventListener('click', async (event) => {
  event.currentTarget.disabled = true;
  try {
    await api('/api/infra/start', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    showToast('Traefik listo', 'Infraestructura arrancada');
    await refresh({ silent: true });
  } catch (error) {
    showToast('No se pudo arrancar Traefik', error.message, 'error');
  } finally {
    event.currentTarget.disabled = false;
  }
});

function startAutoRefresh() {
  window.clearInterval(refreshTimer);
  refreshTimer = window.setInterval(() => {
    if (!state.paused) {
      refresh({ silent: true });
    }
  }, 10000);
}

async function boot() {
  await refresh();
  const initialScanPath = new URLSearchParams(window.location.search).get('scan');
  if (initialScanPath) {
    $('#scan-path').value = initialScanPath;
    await runScan(initialScanPath);
  }
  startAutoRefresh();
}

boot();
