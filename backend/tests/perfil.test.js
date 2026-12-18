// Confere o perfil.js (foto e nome do avatar), em Node, com localStorage de mentira.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

function ambiente(inicial) {
  const mem = new Map(inicial ? [['co-perfil', JSON.stringify(inicial)]] : []);
  const root = { localStorage: { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => { if (root.cheio) throw new Error('cheio'); mem.set(k, String(v)); }, removeItem: k => mem.delete(k) } };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'perfil.js'), 'utf8'), vm.createContext(root));
  return { P: root.CoPerfil, mem, root };
}
const j = o => JSON.parse(JSON.stringify(o));      // objetos criados dentro do vm têm outro prototype
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

test('identificar guarda matrícula (maiúscula, sem espaço) e nome', () => {
  const { P } = ambiente();
  assert.deepStrictEqual(j(P.identificar(' a00 01 ', ' Maria Souza ')), { mat: 'A0001', nome: 'Maria Souza' });
  assert.strictEqual(P.doUsuario('a0001').nome, 'Maria Souza');
});
test('a foto de uma pessoa nunca aparece para outra matrícula', () => {
  const { P } = ambiente();
  P.identificar('A0001', 'Maria'); assert.ok(P.definirFoto('A0001', FOTO));
  assert.strictEqual(P.doUsuario('B0002'), null);
  const p2 = P.identificar('B0002', 'João');                    // outra pessoa entrou no mesmo aparelho: recomeça, sem a foto da Maria
  assert.deepStrictEqual(j(p2), { mat: 'B0002', nome: 'João' });
  assert.strictEqual(P.doUsuario('A0001'), null);
});
test('identificar de novo (mesma pessoa) mantém a foto e atualiza o nome', () => {
  const { P } = ambiente();
  P.identificar('A0001', 'Maria'); P.definirFoto('A0001', FOTO);
  assert.deepStrictEqual(j(P.identificar('A0001', 'Maria S.')), { mat: 'A0001', nome: 'Maria S.', foto: FOTO });
});
test('só aceita imagem em base64 (jpeg/png/webp): nada de javascript:, html ou imagem remota', () => {
  const { P } = ambiente(); P.identificar('A0001', 'M');
  for (const ruim of ['javascript:alert(1)', 'https://x/y.png', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', '', null]) assert.strictEqual(P.definirFoto('A0001', ruim), false, String(ruim));
  assert.ok(P.definirFoto('A0001', 'data:image/png;base64,iVBORw0KGgo='));
});
test('remover foto mantém o nome; limpar apaga tudo (sair do HUB)', () => {
  const { P, mem } = ambiente();
  P.identificar('A0001', 'Maria'); P.definirFoto('A0001', FOTO);
  P.removerFoto('A0001'); assert.deepStrictEqual(j(P.doUsuario('A0001')), { mat: 'A0001', nome: 'Maria' });
  P.limpar(); assert.strictEqual(mem.has('co-perfil'), false);
});
test('registro estragado ou armazenamento cheio não quebram', () => {
  const e = ambiente(); e.mem.set('co-perfil', '{lixo'); assert.strictEqual(e.P.ler(), null);
  e.mem.set('co-perfil', '[1,2]'); assert.strictEqual(e.P.ler(), null);
  e.root.cheio = true; assert.strictEqual(e.P.identificar('A0001', 'M').mat, 'A0001');   // devolve o que dá, sem lançar erro
  assert.strictEqual(e.P.definirFoto('A0001', FOTO), false);
});
test('iniciais para o círculo sem foto', () => {
  const { P } = ambiente();
  assert.strictEqual(P.iniciais('Maria de Souza Lima'), 'ML'); assert.strictEqual(P.iniciais('Maria'), 'M'); assert.strictEqual(P.iniciais(''), '');
});
test('o HUB carrega o perfil.js, guarda no CORE do service worker e apaga o perfil ao sair', () => {
  const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(ler('sw.js'), /'\/perfil\.js'/);
  assert.ok(ler('index.html').indexOf('perfil.js') < ler('index.html').indexOf('app.js'), 'perfil.js antes do app.js');
  assert.match(ler('app.js'), /perderAcesso[\s\S]{0,400}CoPerfil\.limpar\(\)/);
});
