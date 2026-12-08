// Confere o tema.js (claro/escuro/automático do HUB), em Node, com localStorage e matchMedia de mentira.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

function ambiente({ guardado = null, escuroAparelho = false } = {}) {
  const mem = new Map(guardado ? [['co-tema', guardado]] : []);
  const html = { dataset: {} }, ouvintes = {}, mq = { matches: escuroAparelho, ouvintes: [], addEventListener(n, f) { this.ouvintes.push(f); } };
  const root = {
    document: { documentElement: html },
    localStorage: { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) },
    matchMedia: () => mq,
    addEventListener: (n, f) => { ouvintes[n] = f; },
  };
  const ctx = vm.createContext(root);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'tema.js'), 'utf8'), ctx);
  return { root, html, mem, mq, ouvintes, T: root.CoTema };
}

test('sem preferência: segue o aparelho (como sempre foi)', () => {
  assert.strictEqual(ambiente({ escuroAparelho: false }).html.dataset.tema, 'claro');
  const e = ambiente({ escuroAparelho: true });
  assert.strictEqual(e.html.dataset.tema, 'escuro');
  assert.strictEqual(e.T.pref(), 'auto');
});
test('claro e escuro ganham do aparelho', () => {
  assert.strictEqual(ambiente({ guardado: 'claro', escuroAparelho: true }).html.dataset.tema, 'claro');
  assert.strictEqual(ambiente({ guardado: 'escuro', escuroAparelho: false }).html.dataset.tema, 'escuro');
});
test('definir grava, aplica e "auto" apaga a chave; valor estranho é ignorado', () => {
  const e = ambiente({ escuroAparelho: false });
  e.T.definir('escuro');
  assert.strictEqual(e.mem.get('co-tema'), 'escuro'); assert.strictEqual(e.html.dataset.tema, 'escuro'); assert.strictEqual(e.html.dataset.temaPref, 'escuro');
  e.T.definir('lixo'); assert.strictEqual(e.T.pref(), 'escuro');
  e.T.definir('auto'); assert.strictEqual(e.mem.has('co-tema'), false); assert.strictEqual(e.html.dataset.tema, 'claro');
});
test('valor guardado inválido volta para automático', () => {
  assert.strictEqual(ambiente({ guardado: 'roxo', escuroAparelho: true }).T.pref(), 'auto');
});
test('aparelho muda de tema com "auto": acompanha; com "claro": não', () => {
  const e = ambiente({ escuroAparelho: false });
  e.mq.matches = true; e.mq.ouvintes.forEach(f => f()); assert.strictEqual(e.html.dataset.tema, 'escuro');
  e.T.definir('claro'); e.mq.matches = true; e.mq.ouvintes.forEach(f => f()); assert.strictEqual(e.html.dataset.tema, 'claro');
});
test('outra aba ou app mudou a preferência: este também muda (evento storage)', () => {
  const e = ambiente({ escuroAparelho: false });
  e.mem.set('co-tema', 'escuro'); e.ouvintes.storage({ key: 'co-tema' }); assert.strictEqual(e.html.dataset.tema, 'escuro');
});
test('sem localStorage (navegador bloqueado): não quebra e segue o aparelho', () => {
  const root = { document: { documentElement: { dataset: {} } }, matchMedia: () => ({ matches: true }), addEventListener() {} };
  Object.defineProperty(root, 'localStorage', { get() { throw new Error('bloqueado'); } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'tema.js'), 'utf8'), vm.createContext(root));
  assert.strictEqual(root.document.documentElement.dataset.tema, 'escuro');
});
test('o HUB não usa mais prefers-color-scheme no CSS (só o data-tema) e carrega o tema.js no head', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /@media \(prefers-color-scheme/);
  assert.ok(html.indexOf('tema.js') < html.indexOf('<style>'), 'tema.js antes do CSS');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), /'\/tema\.js'/);
});
test('versão igual em app.js, cripto.js, sw.js e nos ?v= do index.html', () => {
  const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const v = [ler('app.js').match(/const VERSION = '([\d.]+)'/)[1], ler('cripto.js').match(/const VERSAO = '([\d.]+)'/)[1], ler('sw.js').match(/const VERSION = '([\d.]+)'/)[1]];
  const q = [...ler('index.html').matchAll(/\?v=([\d.]+)/g)].map(m => m[1]);
  assert.strictEqual(new Set([...v, ...q]).size, 1, v.concat(q).join(' '));
});
