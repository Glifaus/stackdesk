import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import '../dev-portal/public/i18n.js';
import { PLACEHOLDER, readLiterals, visibleTexts, wordsOnlyIn } from './helpers/ui-copy.mjs';

const REPO_DIR = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(REPO_DIR, 'dev-portal', 'public');
const { copy, languages, translate } = globalThis.StackDeskI18n;
const spanishWords = wordsOnlyIn(Object.keys(copy.en), Object.values(copy.en));

function readSource(...segments) {
  return fs.readFileSync(path.join(REPO_DIR, ...segments), 'utf8');
}

function spanishIn(text) {
  return (text.toLowerCase().match(/\p{L}{2,}/gu) ?? [])
    .filter((word) => spanishWords.has(word) || /[áéíóúñ]/u.test(word));
}

test('every portal text has an English translation', () => {
  const sources = [
    ...readLiterals(fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8')),
    { line: 0, text: fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8') },
  ];
  const missing = new Set();
  for (const source of sources) {
    for (const text of visibleTexts(source.text)) {
      if (!languages.includes(text.toLowerCase()) && spanishIn(translate('en', text.replaceAll(PLACEHOLDER, '7'))).length) {
        missing.add(`${source.line ? `app.js:${source.line}` : 'index.html'} ${text.replaceAll(PLACEHOLDER, '{}')}`);
      }
    }
  }
  assert.deepEqual([...missing], [], 'add these texts to dev-portal/public/i18n.js');
});

test('the CLI, the API and the MCP server answer in English', () => {
  const files = [
    ...fs.readdirSync(path.join(REPO_DIR, '_dev', 'lib')).map((name) => ['_dev', 'lib', name]),
    ['_dev', 'devctl.mjs'],
    ['dev-portal', 'server.mjs'],
    ['scripts', 'install-wizard.mjs'],
    ['scripts', 'stackdesk-mcp-server.mjs'],
    ['scripts', 'stackdesk-runner.mjs'],
    ['scripts', 'uninstall-wizard.mjs'],
  ];
  const spanish = files.flatMap((file) => readLiterals(readSource(...file))
    // Ids, flags and paths are not prose.
    .filter(({ text }) => /\p{L}+\s+\p{L}+/u.test(text) && spanishIn(text).length > 1)
    .map(({ line, text }) => `${file.at(-1)}:${line} ${text.replaceAll(PLACEHOLDER, '{}')}`));
  assert.deepEqual(spanish, []);
});

test('notices joined in one line are translated one by one', () => {
  assert.equal(
    translate('en', 'HTTP con fallos · 2 URLs no respondieron en la ultima verificacion.'),
    'HTTP failures · 2 URLs did not respond in the last verification.',
  );
  assert.equal(translate('en', 'Traefik Activo · portal Parado · 3 puertos externos · 1 avisos'), 'Traefik running · portal stopped · 3 external ports · 1 notices');
});

test('project names and unknown texts are left as they are', () => {
  assert.equal(translate('en', 'Northwind Payments'), 'Northwind Payments');
  assert.equal(translate('en', 'Logs de billing-api'), 'Logs for billing-api');
});

test('Spanish keeps its own markup and translates what the API sends', () => {
  assert.equal(translate('es', 'Centro de acciones'), 'Centro de acciones');
  assert.equal(translate('es', 'No Compose file detected'), 'Sin Compose detectable');
  assert.equal(translate('es', 'Starts Compose services.'), 'Arranca servicios Compose.');
});
