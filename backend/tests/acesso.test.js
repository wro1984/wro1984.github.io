// Confere o acesso.js (Solicitar acesso), em Node, com fetch e localStorage de mentira. Dados inventados.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function ambiente(inicial) {
  const mem = new Map(inicial ? [['hub.pedido', JSON.stringify(inicial)]] : []);
  const root = { localStorage: { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => { if (root.cheio) throw new Error('cheio'); mem.set(k, String(v)); }, removeItem: k => mem.delete(k) } };
  vm.runInContext(ler('acesso.js'), vm.createContext(root));
  return { A: root.HubAcesso, mem, root };
}
const j = o => JSON.parse(JSON.stringify(o));
const resp = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo });
function caixa(rotas) {
  const chamadas = [];
  const f = async (url, op) => {
    chamadas.push({ url, op });
    const r = rotas[(op && op.method || 'GET') + ' ' + new URL(url).pathname];
    if (!r) throw new Error('rota inesperada ' + url);
    return typeof r === 'function' ? r(op) : r;
  };
  return { f, chamadas };
}
const PEDIDO = { matricula: ' a12 3456 ', nome: '  Maria   Souza ', email: ' Maria@Exemplo.test ', justificativa: ' preciso ver o NS ' };

test('validar normaliza e recusa dado ruim', () => {
  const { A } = ambiente();
  assert.deepStrictEqual(j(A.validar(PEDIDO)), { ok: true, dados: { matricula: 'A123456', nome: 'Maria Souza', email: 'maria@exemplo.test', justificativa: 'preciso ver o NS' } });
  assert.match(A.validar({ ...PEDIDO, matricula: 'A1' }).erro, /matrícula/i);
  assert.match(A.validar({ ...PEDIDO, nome: 'Jo' }).erro, /nome/i);
  assert.match(A.validar({ ...PEDIDO, email: 'sem-arroba' }).erro, /e-mail/i);
  assert.strictEqual(A.validar({ ...PEDIDO, justificativa: '' }).ok, true);                  // motivo é opcional
  assert.strictEqual(A.validar({ ...PEDIDO, justificativa: 'x'.repeat(500) }).dados.justificativa.length, 300);
});

test('enviar manda app "hub" e devolve protocolo e token; protocolo de outro app é recusado', async () => {
  const { A } = ambiente();
  let corpo;
  const c = caixa({ 'POST /solicitar': op => { corpo = JSON.parse(op.body); return resp(201, { protocolo: 'HUB-AB12CD34', token: 't'.repeat(48) }); } });
  const r = await A.enviar('https://caixa.exemplo.test/', { matricula: 'A123456', nome: 'Maria', email: 'm@e.test', justificativa: '' }, c.f);
  assert.deepStrictEqual(j(r), { protocolo: 'HUB-AB12CD34', token: 't'.repeat(48) });
  assert.strictEqual(corpo.app, 'hub');
  assert.strictEqual(c.chamadas[0].url, 'https://caixa.exemplo.test/solicitar');
  const velha = caixa({ 'POST /solicitar': resp(201, { protocolo: 'PS-AB12CD34', token: 'x' }) });
  await assert.rejects(A.enviar('https://c.test', { matricula: 'A123456' }, velha.f), /inesperada/);
});

test('erros da caixa viram mensagem para a pessoa', async () => {
  const { A } = ambiente();
  const cheia = caixa({ 'POST /solicitar': resp(429, { erro: 'Muitos pedidos agora. Tente novamente mais tarde.' }) });
  await assert.rejects(A.enviar('https://c.test', {}, cheia.f), /Muitos pedidos/);
  await assert.rejects(A.enviar('https://c.test', {}, async () => { throw new Error('rede'); }), /Sem conexão/);
});

test('consultar devolve a situação e a recusa leva o motivo', async () => {
  const { A } = ambiente();
  const c = caixa({ 'POST /status': op => resp(200, JSON.parse(op.body).protocolo === 'HUB-OK' + '000000' ? { status: 'aprovado', motivo: null } : { status: 'recusado', motivo: 'Fora do escopo', atualizado_em: 'x' }) });
  assert.strictEqual((await A.consultar('https://c.test', { protocolo: 'HUB-OK000000', token: 't' }, c.f)).status, 'aprovado');
  const r = await A.consultar('https://c.test', { protocolo: 'HUB-XX000000', token: 't' }, c.f);
  assert.deepStrictEqual(j(r), { status: 'recusado', motivo: 'Fora do escopo', atualizado_em: 'x' });
  const nao = caixa({ 'POST /status': resp(404, { erro: 'Pedido não encontrado.' }) });
  await assert.rejects(A.consultar('https://c.test', { protocolo: 'HUB-XX000000', token: 't' }, nao.f), e => e.status === 404);
});

test('só aceita pedido se a caixa for 2.2.0 ou mais nova (a antiga abriria o pedido na fila de outro app)', async () => {
  const { A } = ambiente();
  for (const [v, ok] of [['2.2.0', true], ['2.10.1', true], ['3.0.0', true], ['2.1.0', false], ['2.1.9', false], ['1.9.9', false], [undefined, false], ['abc', false]]) {
    assert.strictEqual(A.versaoOk(v), ok, String(v));
  }
  assert.strictEqual(await A.disponivel('https://c.test', caixa({ 'GET /': resp(200, { versao: '2.2.0' }) }).f), true);
  assert.strictEqual(await A.disponivel('https://c.test', caixa({ 'GET /': resp(200, { versao: '2.1.0' }) }).f), false);
  assert.strictEqual(await A.disponivel('https://c.test', async () => { throw new Error('rede'); }), false);
  assert.strictEqual(await A.disponivel('', caixa({}).f), false);                              // sem caixa configurada: sem botão
});

test('o pedido guardado no aparelho tem só protocolo, token e matrícula (nada de nome, e-mail ou motivo)', () => {
  const { A, mem } = ambiente();
  assert.strictEqual(A.lerPedido(), null);
  assert.ok(A.guardarPedido({ protocolo: 'HUB-AB12CD34', token: 'tok', matricula: 'a 123', nome: 'Maria', email: 'm@e.test' }));
  const bruto = JSON.parse(mem.get('hub.pedido'));
  assert.deepStrictEqual(Object.keys(bruto).sort(), ['em', 'matricula', 'protocolo', 'token']);
  assert.strictEqual(bruto.matricula, 'A123');
  assert.strictEqual(A.lerPedido().protocolo, 'HUB-AB12CD34');
  A.limparPedido();
  assert.strictEqual(A.lerPedido(), null);
});

test('armazenamento cheio ou lixo guardado não quebra', () => {
  const e = ambiente(); e.root.cheio = true;
  assert.strictEqual(e.A.guardarPedido({ protocolo: 'HUB-AB12CD34', token: 't', matricula: 'A1' }), false);
  const lixo = ambiente({ protocolo: 'PS-AAAA1111', token: 't' });               // protocolo de outro app não vale
  assert.strictEqual(lixo.A.lerPedido(), null);
});

test('o textos de cada situação existem e o código só chega por e-mail', () => {
  const { A } = ambiente();
  for (const s of ['pendente', 'aprovado', 'recusado', 'revogado']) assert.ok(A.textoStatus(s)[0] && A.textoStatus(s)[1], s);
  assert.match(A.textoStatus('aprovado')[1], /e-mail/);
  assert.strictEqual(A.textoStatus('qualquer')[0], 'Em análise');
});

test('o HUB carrega config.js e acesso.js (mesma versão), guarda no CORE e a tela tem os campos', () => {
  const html = ler('index.html'), sw = ler('sw.js'), app = ler('app.js');
  const v = /const VERSION = '([\d.]+)'/.exec(app)[1];
  assert.strictEqual(new RegExp("const VERSION = '" + v + "'").test(sw), true);
  assert.strictEqual(/const VERSAO = '([\d.]+)'/.exec(ler('cripto.js'))[1], v);
  assert.strictEqual(/const VERSAO = '([\d.]+)'/.exec(ler('acesso.js'))[1], v);
  for (const f of ['config.js', 'acesso.js']) {
    assert.ok(html.includes(f + '?v=' + v), f + ' no index com a versão');
    assert.ok(sw.includes("'/" + f + "'"), f + ' no CORE');
  }
  assert.ok(html.indexOf('config.js') < html.indexOf('acesso.js') && html.indexOf('acesso.js') < html.indexOf('app.js'));
  for (const id of ['btSolicitar', 'pedidoForm', 'pedMat', 'pedNome', 'pedEmail', 'pedMotivo', 'pedStatus', 'pedProto', 'pedEntrar']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(!/\?v=1\.5\./.test(html), 'sobrou ?v= da versão anterior');
});

test('config.js só tem o endereço público da caixa (sem segredo) e o botão some sem ele', () => {
  const cfg = ler('config.js');
  assert.match(cfg, /window\.HUB_CONFIG = \{ caixa: 'https:\/\/[^']*' \}/);
  assert.ok(!/chave|token|secret|senha/i.test(cfg.replace(/\/\*[\s\S]*?\*\//, '')));
});
