#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const screenshotDir = path.join(repoRoot, 'docs', 'assets', 'screenshots');
const screenshotFiles = [
  { filePath: path.join(screenshotDir, 'dashboard.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'empty-workspace.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'onboarding-preview.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'attention-infrastructure.png'), minWidth: 1000, minHeight: 600, minSize: 45000 },
  { filePath: path.join(screenshotDir, 'attention-infrastructure-tablet.png'), minWidth: 760, minHeight: 900, minSize: 40000 },
  { filePath: path.join(screenshotDir, 'attention-infrastructure-mobile.png'), minWidth: 360, minHeight: 700, minSize: 30000 },
  { filePath: path.join(screenshotDir, 'action-center-mobile.png'), minWidth: 360, minHeight: 700, minSize: 30000 },
  { filePath: path.join(screenshotDir, 'session-mobile.png'), minWidth: 360, minHeight: 700, minSize: 25000 },
  { filePath: path.join(screenshotDir, 'environment-desktop.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'environment-mobile.png'), minWidth: 360, minHeight: 700, minSize: 30000 },
  { filePath: path.join(screenshotDir, 'project-detail-desktop.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'project-detail-mobile.png'), minWidth: 360, minHeight: 700, minSize: 30000 },
  { filePath: path.join(screenshotDir, 'logs-desktop.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'logs-mobile.png'), minWidth: 360, minHeight: 700, minSize: 30000 },
  { filePath: path.join(screenshotDir, 'mobile-dashboard.png'), minWidth: 360, minHeight: 700, minSize: 30000 },
  { filePath: path.join(screenshotDir, 'mobile-narrow-dashboard.png'), minWidth: 320, minHeight: 700, minSize: 25000 },
  { filePath: path.join(screenshotDir, 'mobile-tiny-dashboard.png'), minWidth: 300, minHeight: 700, minSize: 22000 },
  { filePath: path.join(screenshotDir, 'tablet-dashboard.png'), minWidth: 760, minHeight: 900, minSize: 40000 },
  { filePath: path.join(screenshotDir, 'en', 'dashboard.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'en', 'project-detail.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'en', 'environment.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'es', 'dashboard.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'es', 'project-detail.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
  { filePath: path.join(screenshotDir, 'es', 'environment.png'), minWidth: 1000, minHeight: 600, minSize: 50000 },
];
const textFiles = [
  path.join(repoRoot, 'README.md'),
  path.join(repoRoot, 'dev-portal', 'public', 'index.html'),
  path.join(repoRoot, 'dev-portal', 'public', 'styles.css'),
  path.join(repoRoot, 'dev-portal', 'public', 'app.js'),
  path.join(repoRoot, 'dev-portal', 'public', 'i18n.js'),
];
const secretPattern = new RegExp([
  ['sk-', '[A-Za-z0-9]{20,}'].join(''),
  ['xox', '[baprs]-'].join(''),
  ['ghp_', '[A-Za-z0-9]{20,}'].join(''),
  ['github', '_pat_'].join(''),
  ['OPENAI', '_API_KEY=.*[A-Za-z0-9]'].join(''),
].join('|'), 'u');

const checks = [];

function check(name, ok, details = {}) {
  checks.push({ name, ok, ...details });
}

function readText(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

function pngInfo(filePath) {
  const bytes = fs.readFileSync(filePath);
  const pngSignature = '89504e470d0a1a0a';
  const signature = bytes.subarray(0, 8).toString('hex');
  if (signature !== pngSignature) {
    return { ok: false, size: bytes.length, reason: `Expected PNG signature, found ${signature}` };
  }

  return {
    ok: true,
    size: bytes.length,
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

for (const { filePath, minWidth, minHeight, minSize } of screenshotFiles) {
  const info = fs.existsSync(filePath)
    ? pngInfo(filePath)
    : { ok: false, reason: 'Missing screenshot' };
  const relativePath = path.relative(repoRoot, filePath);

  check(`screenshot:${relativePath}`, Boolean(info.ok && info.width >= minWidth && info.height >= minHeight && info.size >= minSize), {
    ...info,
    minWidth,
    minHeight,
    minSize,
  });
}

const index = readText('dev-portal/public/index.html');
for (const asset of ['/styles.css', '/i18n.js', '/app.js', '/portal-icon.svg', '/favicon.svg']) {
  check(`index references ${asset}`, index.includes(asset), { asset });
}
for (const snippet of ['<header', '<main', '<dialog', 'aria-live', 'scan-form', 'projects', 'language-switch']) {
  check(`index landmark ${snippet}`, index.includes(snippet), { snippet });
}

const styles = readText('dev-portal/public/styles.css');
for (const selector of ['.app-nav', '.view-panel', '.workspace-grid', '.attention-rail', '.settings-grid', '.empty-workspace', '.infra-stack', '.attention-panel', '.action-center-list', '.doctor-panel', '.docker-port-panel', '.folder-browser', '.glossary-grid', '.verify-evidence', '.project-insights', '.insight-item', '.credential-state', '.backup-list', '.activity-list', '.logs-viewer', '.switch-preview', '.switch-command-card', '.ai-panel', '.project-card', '.project-card-summary', '.filter-summary', '.list-insight', '.detail-nav', '.detail-dialog', '.environment-grid', '@media (max-width: 980px)', '@media (max-width: 760px)']) {
  check(`css contract ${selector}`, styles.includes(selector), { selector });
}
check('scan preview uses page scroll instead of clipping inside an inner panel', !/\.scan-actions\s*\{[^}]*max-height/su.test(styles) && !/\.scan-actions\s*\{[^}]*overflow:\s*auto/su.test(styles), {
  selector: '.scan-actions',
});
check('project list exposes horizontal overflow instead of clipping actions', /\.project-list-table\s*\{[^}]*overflow-x:\s*auto/su.test(styles) && !/\.project-list-table\s*\{[^}]*overflow:\s*hidden/su.test(styles), {
  selector: '.project-list-table',
});
check('project list actions column is bounded and can wrap', /\.project-list-row\s*\{[^}]*grid-template-columns:[^}]*minmax\(178px,\s*0\.95fr\)/su.test(styles) && /\.project-list-row\s*>\s*span\s*\{[^}]*min-width:\s*0/su.test(styles), {
  selector: '.project-list-row',
});

const app = readText('dev-portal/public/app.js');
check('operations view groups recovery and diagnostics in one column', app.includes('infra-stack-main') && app.indexOf('${renderRecoveryCenter()}') < app.indexOf('${renderWorkspaceHealth()}'), {
  renderer: 'renderSystemPanel',
});
check('operations view collapses missing docker port column', app.includes("externalPortsCard ? 'has-ports' : 'no-ports'") && styles.includes('.infra-grid.no-ports'), {
  renderer: 'renderSystemPanel',
});
check('view navigation accounts for responsive headers', app.includes('function scrollViewIntoPlace') && app.includes('wasCurrentView') && styles.includes('@media (max-width: 860px)') && /@media \(max-width: 860px\)[\s\S]*?\.topbar\s*\{[\s\S]*?position:\s*static/su.test(styles), {
  renderer: 'setView',
});
for (const renderer of ['renderEmptyState', 'renderAttentionList', 'showActionCenter', 'renderExternalDockerPorts', 'renderExternalDockerPortsDetail', 'renderWorkspaceHealth', 'renderVerificationEvidence', 'renderProjectInsights', 'renderHostPortExposure', 'showEnvironmentDetail', 'renderFolderBrowser', 'showGlossary', 'renderBackupHistory', 'renderProjectActivity', 'renderLogsViewer', 'renderSwitchPreview', 'renderRemovePreview', 'renderAiAnalysis', 'renderDemoUsers', 'renderPortConflicts', 'primaryProjectAction']) {
  check(`ui renderer ${renderer}`, app.includes(`function ${renderer}`), { renderer });
}
check('ui localization contract is present', app.includes('LANGUAGE_STORAGE_KEY') && app.includes('function applyLanguage') && app.includes('function translateCopy'), {
  renderer: 'i18n',
});
const requiredEnglishCopy = [
  'Atención ahora',
  'Atención e infraestructura',
  'Entorno y administración',
  'Ajustes y administración',
  'Vistas principales',
  'Filtros de proyectos',
  'Oculto hasta autenticar',
  'Escanea un proyecto Compose, revisa el plan y prepara su modo Traefik o localhost.',
  'Alta guiada de proyecto',
  'Progreso de alta',
  'Recomendado',
  'Registra, prepara labels y arranca el stack con URL .test local.',
  'Recovery proyecto',
  'Preview sin cambios',
  'Ejecutar recovery',
  'Autorecuperacion',
  'Activar autorecuperacion',
  'Flujo enfocado',
  'Contexto del proyecto',
  'Detalle completo',
  'Formato usuarios: email | rol | referencia. No se aceptan passwords crudos desde este editor.',
];
for (const key of requiredEnglishCopy) {
  check(`english copy covers ${key}`, app.includes(`'${key}':`), { key });
}
check('ui doctor warnings require attention', app.includes('function doctorNeedsAttention') && app.includes('failedWarnings ?? 0'), {
  renderer: 'renderWorkspaceHealth',
});
check('ui accessibility affordances are present', app.includes('aria-labelledby="${escapeHtml(titleId)}"') && app.includes('Logs de ${project.name') && styles.includes('outline: 3px solid var(--primary)'), {
  renderer: 'renderProjectCard',
});
check('project list has table semantics', app.includes('role="columnheader"') && app.includes('role="cell"'), {
  renderer: 'renderProjectListRow',
});
check('environment view redacts sensitive external paths', app.includes('function compactSensitivePath') && app.includes('function isPathWithinRoot') && app.includes('Ruta externa oculta'), {
  renderer: 'showEnvironmentDetail',
});

for (const filePath of textFiles) {
  const relativePath = path.relative(repoRoot, filePath);
  const text = fs.readFileSync(filePath, 'utf8');
  check(`secret scan ${relativePath}`, !secretPattern.test(text), { path: relativePath });
}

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
