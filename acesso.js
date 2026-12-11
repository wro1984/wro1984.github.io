/* HUB dos apps — "Solicitar acesso".

   A pessoa que ainda não tem acesso pede aqui: matrícula, nome, e-mail e o motivo. O pedido vai para a caixa de entrada na
   nuvem (a mesma do Problemas Sistêmicos, Worker 2.2.0+, com `app: "hub"`), o MAPI busca, o administrador aprova ou recusa
   e a resposta volta pela mesma caixa. Aprovado: o CÓDIGO DE ACESSO vai por e-mail (nunca passa por aqui nem pela caixa).

   No aparelho fica só o protocolo, um token de consulta e a matrícula (localStorage `hub.pedido`), para acompanhar o pedido.
   Roda também no Node (testes). */
(function (root) {
  'use strict';
  const VERSAO = '1.6.0';
  const K = 'hub.pedido';
  const VERSAO_MINIMA_CAIXA = [2, 2, 0];
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const limpo = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const normMatricula = m => String(m == null ? '' : m).toUpperCase().replace(/[^A-Z0-9]/g, '');

  // confere os campos antes de enviar (a caixa confere de novo)
  function validar(c) {
    const matricula = normMatricula(c && c.matricula);
    const nome = limpo(c && c.nome, 120);
    const email = limpo(c && c.email, 200).toLowerCase();
    const justificativa = limpo(c && c.justificativa, 300);
    if (!/^[A-Z0-9]{3,20}$/.test(matricula)) return { ok: false, erro: 'Informe a matrícula (3 a 20 letras ou números).' };
    if (nome.length < 3) return { ok: false, erro: 'Informe o seu nome.' };
    if (!EMAIL_RE.test(email)) return { ok: false, erro: 'Informe um e-mail válido: é para ele que o código de acesso será enviado.' };
    return { ok: true, dados: { matricula, nome, email, justificativa } };
  }

  async function chamar(caixa, rota, opcoes, fetchFn) {
    const f = fetchFn || root.fetch;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
    let r;
    try {
      r = await f(String(caixa).replace(/\/+$/, '') + rota, Object.assign({ cache: 'no-store', signal: ctl && ctl.signal }, opcoes));
    } catch (e) {
      throw new Error('Sem conexão com o servidor de pedidos. Confira a internet e tente de novo.');
    } finally { if (t) clearTimeout(t); }
    let corpo = {};
    try { corpo = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) {
      const e = new Error(corpo && corpo.erro ? corpo.erro : 'Não foi possível concluir (' + r.status + ').');
      e.status = r.status; throw e;
    }
    return corpo;
  }

  const post = (caixa, rota, corpo, fetchFn) => chamar(caixa, rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }, fetchFn);

  // A caixa antiga ignoraria o `app` e abriria o pedido na fila do Problemas Sistêmicos: só aceita pedido se ela for 2.2.0+
  function versaoOk(v) {
    const p = String(v || '').split('.').map(n => parseInt(n, 10));
    for (let i = 0; i < 3; i++) {
      const a = Number.isFinite(p[i]) ? p[i] : 0;
      if (a !== VERSAO_MINIMA_CAIXA[i]) return a > VERSAO_MINIMA_CAIXA[i];
    }
    return true;
  }
  async function disponivel(caixa, fetchFn) {
    if (!caixa) return false;
    try { const r = await chamar(caixa, '/', { method: 'GET' }, fetchFn); return versaoOk(r.versao); } catch (e) { return false; }
  }

  async function enviar(caixa, dados, fetchFn) {
    const r = await post(caixa, '/solicitar', Object.assign({ app: 'hub' }, dados), fetchFn);
    if (!/^HUB-[A-Z0-9]{4,12}$/.test(String(r.protocolo || '')) || !r.token) throw new Error('Resposta inesperada do servidor de pedidos.');
    return { protocolo: r.protocolo, token: r.token };
  }

  async function consultar(caixa, ped, fetchFn) {
    const r = await post(caixa, '/status', { protocolo: ped.protocolo, token: ped.token }, fetchFn);
    return { status: r.status, motivo: r.motivo || null, atualizado_em: r.atualizado_em || null };
  }

  const TEXTOS = {
    pendente: ['Em análise', 'Seu pedido foi recebido e está aguardando a análise do administrador.'],
    aprovado: ['Aprovado', 'Seu acesso foi aprovado. O código de acesso foi enviado para o e-mail informado: use a sua matrícula e esse código para entrar.'],
    recusado: ['Recusado', 'Seu pedido não foi aprovado.'],
    revogado: ['Cancelado', 'Este acesso foi cancelado pelo administrador.'],
  };
  const textoStatus = s => TEXTOS[s] || TEXTOS.pendente;

  // pedido guardado no aparelho: {protocolo, token, matricula, em}
  function lerPedido() {
    try {
      const p = JSON.parse(root.localStorage.getItem(K) || 'null');
      return p && /^HUB-[A-Z0-9]{4,12}$/.test(p.protocolo || '') && p.token ? p : null;
    } catch (e) { return null; }
  }
  function guardarPedido(p) {
    try { root.localStorage.setItem(K, JSON.stringify({ protocolo: p.protocolo, token: p.token, matricula: normMatricula(p.matricula), em: Date.now() })); return true; } catch (e) { return false; }
  }
  function limparPedido() { try { root.localStorage.removeItem(K); } catch (e) { /* sem armazenamento */ } }

  root.HubAcesso = { versao: VERSAO, validar, disponivel, enviar, consultar, textoStatus, versaoOk, lerPedido, guardarPedido, limparPedido, normMatricula };
})(typeof window !== 'undefined' ? window : globalThis);
