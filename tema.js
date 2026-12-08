/* HUB dos apps — tema claro/escuro (escolhido no avatar do HUB).
 * A preferência é do APARELHO, não da pessoa: fica no localStorage `co-tema` ('auto' | 'claro' | 'escuro'; sem valor = 'auto', que segue o
 * aparelho, como sempre foi). Os apps do mesmo endereço (wro1984.github.io) leem a mesma chave e aplicam o mesmo tema.
 * Este arquivo é carregado no <head>, antes da tela, para não piscar o tema errado. Resolve a preferência em `data-tema` ('claro' | 'escuro')
 * no <html>; o CSS só olha `:root[data-tema=escuro]`. Roda também no Node (testes) com localStorage/matchMedia de mentira.
 * Sair do HUB NÃO apaga o tema: não é dado de ninguém, é do aparelho. */
(function (root) {
  'use strict';
  const CHAVE = 'co-tema', OPCOES = ['auto', 'claro', 'escuro'];
  const doc = () => root.document && root.document.documentElement;
  function pref() {
    let p = 'auto';
    try { p = root.localStorage.getItem(CHAVE) || 'auto'; } catch (e) { /* sem armazenamento: segue o aparelho */ }
    return OPCOES.includes(p) ? p : 'auto';
  }
  function escuroDoAparelho() {
    try { return !!(root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }
  const resolver = p => p === 'escuro' || (p === 'auto' && escuroDoAparelho()) ? 'escuro' : 'claro';
  function aplicar() {
    const p = pref(), t = resolver(p), d = doc();
    if (d) { d.dataset.tema = t; d.dataset.temaPref = p; }
    return t;
  }
  function definir(p) {
    if (!OPCOES.includes(p)) return pref();
    try { if (p === 'auto') root.localStorage.removeItem(CHAVE); else root.localStorage.setItem(CHAVE, p); } catch (e) { /* não gravou: vale só agora */ }
    aplicar();
    return p;
  }
  aplicar();
  try {
    const mq = root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)');
    if (mq && mq.addEventListener) mq.addEventListener('change', aplicar);       // aparelho trocou e a preferência é "auto"
    if (root.addEventListener) root.addEventListener('storage', e => { if (!e.key || e.key === CHAVE) aplicar(); });   // outra aba/app mudou
  } catch (e) { /* segue */ }
  const api = { CHAVE, OPCOES, pref, resolver, aplicar, definir };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CoTema = api;
})(typeof self !== 'undefined' ? self : this);
