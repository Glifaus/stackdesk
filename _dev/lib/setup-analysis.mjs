// Local, rule-based review of a project before it is onboarded: what its setup
// scripts do, what could go wrong and what to do next. Nothing leaves the machine.
import fs from 'node:fs';
import path from 'node:path';
import { redactCommandText } from './text.mjs';

export function inspectProjectScripts(projectPath, packageJson) {
  const scripts = [
    ...inspectPackageScripts(packageJson),
    ...inspectMakefileTargets(projectPath),
    ...inspectShellScripts(projectPath),
  ];

  return scripts
    .sort((left, right) => riskWeight(right.risk) - riskWeight(left.risk) || left.file.localeCompare(right.file))
    .slice(0, 40);
}

function inspectPackageScripts(packageJson) {
  if (!packageJson?.scripts || typeof packageJson.scripts !== 'object') {
    return [];
  }

  return Object.entries(packageJson.scripts).slice(0, 24).map(([name, command]) => {
    const commandText = redactCommandText(String(command));
    const classification = classifyScriptCommand(`${name} ${commandText}`);
    return {
      source: 'package.json',
      file: 'package.json',
      name,
      command: commandText,
      risk: classification.risk,
      category: classification.category,
      reason: classification.reason,
    };
  });
}

function inspectMakefileTargets(projectPath) {
  const makefilePath = ['Makefile', 'makefile'].map((file) => path.join(projectPath, file)).find((file) => fs.existsSync(file));
  if (!makefilePath) {
    return [];
  }

  const lines = safeReadText(makefilePath).split(/\r?\n/u);
  const targets = [];
  let current = null;

  for (const line of lines) {
    const targetMatch = line.match(/^([A-Za-z0-9_.-]+)\s*:(?![=])/u);
    if (targetMatch) {
      if (current) {
        targets.push(current);
      }
      current = { name: targetMatch[1], commands: [] };
      continue;
    }
    if (current && /^\t/u.test(line)) {
      current.commands.push(line.trim());
    }
  }
  if (current) {
    targets.push(current);
  }

  return targets
    .filter((target) => !target.name.startsWith('.'))
    .slice(0, 24)
    .map((target) => {
      const commandText = redactCommandText(target.commands.slice(0, 4).join(' && ') || `make ${target.name}`);
      const classification = classifyScriptCommand(`${target.name} ${commandText}`);
      return {
        source: 'make',
        file: path.basename(makefilePath),
        name: target.name,
        command: commandText,
        risk: classification.risk,
        category: classification.category,
        reason: classification.reason,
      };
    });
}

function inspectShellScripts(projectPath) {
  const candidates = [];
  for (const name of safeReadDir(projectPath)) {
    const fullPath = path.join(projectPath, name);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile() && /(?:^setup|^bootstrap|^install|^start|^run|\.sh$)/iu.test(name)) {
      candidates.push(fullPath);
    }
  }

  const scriptsDir = path.join(projectPath, 'scripts');
  for (const name of safeReadDir(scriptsDir)) {
    const fullPath = path.join(scriptsDir, name);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile() && /\.(?:sh|bash|zsh)$/iu.test(name)) {
      candidates.push(fullPath);
    }
  }

  return candidates.slice(0, 24).map((file) => {
    const text = safeReadText(file).slice(0, 16000);
    const classification = classifyScriptCommand(text);
    return {
      source: 'shell',
      file: path.relative(projectPath, file),
      name: path.basename(file),
      command: redactCommandText(representativeScriptLine(text) || path.basename(file)),
      risk: classification.risk,
      category: classification.category,
      reason: classification.reason,
    };
  });
}

function safeReadDir(dirPath) {
  try {
    return fs.readdirSync(dirPath);
  } catch {
    return [];
  }
}

function safeReadText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function representativeScriptLine(text) {
  const lines = text.split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('set '));
  return lines.find((line) => classifyScriptCommand(line).risk === 'danger')
    ?? lines.find((line) => classifyScriptCommand(line).risk === 'review')
    ?? lines[0];
}

function classifyScriptCommand(value) {
  const text = String(value ?? '');
  const dangerous = [
    { pattern: /\bmigrate:fresh\b/iu, reason: 'Runs Laravel migrate:fresh and can reset local databases.' },
    { pattern: /\bdb:wipe\b|\bdb:drop\b|\bdrop\s+database\b/iu, reason: 'Can drop or empty a database.' },
    { pattern: /\bprisma\s+migrate\s+reset\b/iu, reason: 'Can reset a database managed by Prisma.' },
    { pattern: /\brails\s+db:(?:drop|reset)\b/iu, reason: 'Can drop or reset a Rails database.' },
    { pattern: /\bdocker\s+compose\b[^\n;&|]*\bdown\b[^\n;&|]*(?:-v|--volumes)\b/iu, reason: 'Stops Compose and deletes volumes.' },
    { pattern: /\bdocker\b[^\n;&|]*\bvolume\s+rm\b/iu, reason: 'Deletes Docker volumes.' },
    { pattern: /\brm\s+-rf\s+(?:\/|\$|~|\.)/iu, reason: 'Uses rm -rf and needs a manual review.' },
  ];
  for (const item of dangerous) {
    if (item.pattern.test(text)) {
      return { risk: 'danger', category: 'destructive', reason: item.reason };
    }
  }

  const review = [
    { pattern: /\bmigrate\b|\balembic\b|\bsequelize\b|\bknex\b|\bdb:migrate\b/iu, reason: 'Changes the database schema; review it before running it automatically.', category: 'database' },
    { pattern: /\bseed\b|\bdb:seed\b|\bfixtures?\b/iu, reason: 'Can change local data; better kept as an explicit step.', category: 'database' },
    { pattern: /\bsudo\b|\bchmod\b|\bchown\b/iu, reason: 'Changes host permissions or runs privileged operations.', category: 'host' },
    { pattern: /\brestore\b|\bbackup\b|\bdump\b/iu, reason: 'Looks like backup/restore tooling; check the target paths.', category: 'data' },
  ];
  for (const item of review) {
    if (item.pattern.test(text)) {
      return { risk: 'review', category: item.category, reason: item.reason };
    }
  }

  const safe = [
    { pattern: /\b(?:npm|pnpm|yarn|bun)\s+(?:install|run|dev|start|build)\b/iu, reason: 'Common Node development command.', category: 'node' },
    { pattern: /\bcomposer\s+install\b/iu, reason: 'Installs PHP dependencies without resetting data.', category: 'dependencies' },
    { pattern: /\bdocker\s+compose\b[^\n;&|]*\bup\b/iu, reason: 'Starts Compose services.', category: 'start' },
    { pattern: /\bsail\s+up\b/iu, reason: 'Starts Laravel Sail services.', category: 'start' },
  ];
  for (const item of safe) {
    if (item.pattern.test(text)) {
      return { risk: 'safe', category: item.category, reason: item.reason };
    }
  }

  return { risk: 'unknown', category: 'unknown', reason: 'No destructive pattern found, but StackDesk cannot prove what it does.' };
}

function riskWeight(risk) {
  return {
    danger: 4,
    review: 3,
    unknown: 2,
    safe: 1,
  }[risk] ?? 0;
}

export function aiProjectSummary(scan, scripts, risks, recipeName) {
  const dangerous = risks.filter((risk) => risk.severity === 'danger').length;
  const review = risks.filter((risk) => risk.severity === 'review').length;
  const stack = recipeName ?? scan.type ?? 'compose';
  const service = scan.appService ? `service ${scan.appService}` : 'no app service detected';
  const posture = scan.needsReview ? 'needs a review before it is prepared' : 'looks ready to preview and onboard';
  const scriptCopy = scripts.length ? `${scripts.length} scripts reviewed` : 'no startup scripts detected';

  return `${scan.name} looks like a ${stack} project with ${service}; ${posture}. ${scriptCopy}. ${dangerous} high risks and ${review} points to review.`;
}

export function aiConfidence(scan, scripts, risks) {
  let score = Math.round((scan.confidence ?? 0.5) * 100);
  if (scan.composeFile && scan.appService) score += 8;
  if (scan.hasEnv || scan.hasEnvExample) score += 4;
  if (scripts.some((script) => script.risk === 'danger')) score -= 18;
  if (risks.some((risk) => risk.severity === 'danger')) score -= 10;
  if (scan.needsReview) score -= 20;
  return Math.max(5, Math.min(98, score));
}

export function aiSignals(scan, scripts) {
  return [
    { label: 'Recipe', value: scan.recipe ?? scan.type ?? 'unknown', tone: scan.recipe ? 'running' : 'partial' },
    { label: 'Compose', value: scan.composeFile ?? 'Not detected', tone: scan.composeFile ? 'running' : 'misconfigured' },
    { label: 'App service', value: scan.appService ?? 'Not detected', tone: scan.appService ? 'running' : 'partial' },
    { label: 'Env', value: scan.hasEnv ? '.env present' : (scan.hasEnvExample ? '.env.example present' : 'No env'), tone: scan.hasEnv ? 'running' : 'partial' },
    { label: 'Scripts', value: `${scripts.length} detected`, tone: scripts.some((script) => script.risk === 'danger') ? 'misconfigured' : 'running' },
  ];
}

export function aiRiskFindings(scan, scripts) {
  const risks = [];
  if (!scan.composeFile) {
    risks.push({
      severity: 'danger',
      title: 'No Compose file detected',
      detail: 'StackDesk needs a compose.yaml, compose.yml, docker-compose.yaml or docker-compose.yml to prepare Traefik.',
    });
  }
  if (!scan.appService) {
    risks.push({
      severity: 'review',
      title: 'Unclear app service',
      detail: 'Could not tell which service should receive the Traefik labels.',
    });
  }
  if (!scan.hasEnv && !scan.hasEnvExample) {
    risks.push({
      severity: 'review',
      title: 'No environment template',
      detail: 'There is no .env or .env.example. StackDesk can prepare Compose, but variables may be missing at startup.',
    });
  }
  for (const warning of scan.warnings ?? []) {
    risks.push({
      severity: /conflict|No compose|Could not/iu.test(warning) ? 'review' : 'info',
      title: 'Scan notice',
      detail: warning,
    });
  }
  for (const script of scripts.filter((item) => ['danger', 'review'].includes(item.risk))) {
    risks.push({
      severity: script.risk,
      title: `${script.file}: ${script.name}`,
      detail: script.reason,
      evidence: script.command,
    });
  }
  return risks.slice(0, 30);
}

export function aiRecommendations(scan, project, scripts, risks) {
  const recommendations = [];
  if (!scan.needsReview) {
    recommendations.push({
      tone: 'running',
      title: 'Use Traefik as the first mode',
      detail: `Preparing ${project?.urls?.traefik ?? scan.id} avoids new localhost collisions and keeps the local fallback separate.`,
    });
  }
  if (scan.portConflicts?.length) {
    recommendations.push({
      tone: 'partial',
      title: 'Resolve the localhost fallback before starting in that mode',
      detail: 'Some ports are taken. Traefik can work, but localhost will need other ports.',
    });
  }
  if (scripts.some((script) => script.risk === 'danger')) {
    recommendations.push({
      tone: 'misconfigured',
      title: 'Do not run setup scripts automatically',
      detail: 'Some scripts contain destructive patterns. Keep them as reference and start through Compose/StackDesk.',
    });
  }
  if (scripts.some((script) => script.category === 'database')) {
    recommendations.push({
      tone: 'partial',
      title: 'Keep migrations apart from startup',
      detail: 'Migrations should be a manual or documented action, not part of the default start.',
    });
  }
  if (project) {
    recommendations.push({
      tone: 'running',
      title: 'Suggested manifest ready to preview',
      detail: `Service ${project.appService}, Compose project ${project.composeProject}, URL ${project.urls?.traefik}.`,
    });
  }
  if (risks.length === 0) {
    recommendations.push({
      tone: 'running',
      title: 'No relevant risks',
      detail: 'The project seems to fit the standard StackDesk flow.',
    });
  }
  return recommendations.slice(0, 12);
}

export function aiOpenQuestions(scan, scripts) {
  const questions = [];
  if (!scan.appService && scan.composeServices?.length) {
    questions.push(`Which service should receive the web traffic? Options: ${scan.composeServices.slice(0, 8).join(', ')}.`);
  }
  if (!scan.hasEnv) {
    questions.push('Is there a local .env outside the repository that StackDesk should preserve?');
  }
  if (scripts.some((script) => script.risk === 'danger')) {
    questions.push('Are the destructive scripts only for manual resets, or part of the usual setup?');
  }
  if (scan.detectedPorts?.app?.host && scan.portConflicts?.length) {
    questions.push(`Keep port ${scan.detectedPorts.app.host} for localhost, or accept another suggestion?`);
  }
  return questions.slice(0, 8);
}

export function aiNextActions(scan, recommendations, risks) {
  if (risks.some((risk) => risk.severity === 'danger')) {
    return [
      'Review the high risks before preparing the project.',
      `Run ./devctl preview ${scan.path} --mode traefik once that is clear.`,
    ];
  }
  if (scan.needsReview) {
    return [
      'Answer the open questions or write dev.project.yaml by hand.',
      `Run ./devctl ai analyze ${scan.path} again.`,
    ];
  }
  return [
    `Run ./devctl preview ${scan.path} --mode traefik.`,
    `If the plan fits, use ./devctl onboard ${scan.path} --mode traefik --start.`,
    ...(recommendations.some((item) => item.tone === 'partial') ? ['Review the notices before using localhost mode.'] : []),
  ];
}
