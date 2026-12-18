/* HUB dos apps — acesso e criptografia do hub.json publicado pelo MAPI. */

export const VERSAO = '1.5.0';

const C =
  typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle
    ? globalThis.crypto
    : null;

export const temCripto = Boolean(C);

const enc = new TextEncoder();
const APP = 'hub';
const PREFIXO = 'hub:';
const ITER_MIN = 100000;
const ITER_MAX = 2000000;
const MSG_LOGIN = 'Matrícula ou chave incorreta, ou acesso ainda não liberado.';

const DB = 'co-hub-acesso';
const ST = 'cred';

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export const normMatricula = (m) =>
  String(m || '').trim().toUpperCase().replace(/\s+/g, '');

// Igual a nsp.norm_codigo do MAPI: sem acento, só letras/números, maiúscula DEPOIS de filtrar
export const normCodigo = (c) =>
  String(c || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase();

function erro(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

export async function idDe(matricula) {
  return hex(await C.subtle.digest('SHA-256', enc.encode(PREFIXO + normMatricula(matricula))));
}

async function chaveDoCodigo(codigo, salt, iter) {
  const base = await C.subtle.importKey(
    'raw',
    enc.encode(normCodigo(codigo)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return C.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

export function conferePacote(p) {
  if (!p || p.app !== APP || p.v !== 1 || !p.acessos || typeof p.acessos !== 'object' || !p.kdf) {
    throw erro('formato', 'hub.json em formato desconhecido.');
  }
  const it = p.kdf.iter;
  if (p.kdf.alg !== 'PBKDF2-SHA256' || !Number.isInteger(it) || it < ITER_MIN || it > ITER_MAX) {
    throw erro('formato', 'hub.json com parâmetros de segurança inválidos.');
  }
}

// Só aceita imagem https do mesmo endereço do HUB
function imagemOk(v) {
  if (
    typeof v !== 'string' ||
    !/^https:\/\/[^\s"'<>]+\.(png|jpe?g|webp|svg)$/i.test(v) ||
    v.length > 300
  ) {
    return '';
  }
  try {
    if (
      typeof globalThis.location !== 'undefined' &&
      globalThis.location.protocol === 'https:' &&
      new URL(v).origin !== globalThis.location.origin
    ) {
      return '';
    }
  } catch {
    return '';
  }
  return v;
}

function limpar(c) {
  const txt = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const apps = (Array.isArray(c?.apps) ? c.apps : [])
    .filter((a) => a && typeof a.url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(a.url))
    .map((a) => ({
      chave: txt(a.chave, 40),
      nome: txt(a.nome, 80) || 'App',
      descricao: txt(a.descricao, 200),
      icone: txt(a.icone, 16),
      imagem: imagemOk(a.imagem),
      grupo: txt(a.grupo, 40),
      url: a.url,
    }));

  return {
    matricula: txt(c?.matricula, 20),
    nome: txt(c?.nome, 200),
    perfil: txt(c?.perfil, 60),
    apps,
  };
}

async function abrirConteudo(item, chave) {
  let texto;
  try {
    texto = await C.subtle.decrypt({ name: 'AES-GCM', iv: b64(item.iv) }, chave, b64(item.ct));
  } catch {
    throw erro('codigo', MSG_LOGIN);
  }
  try {
    return limpar(JSON.parse(new TextDecoder().decode(texto)));
  } catch {
    throw erro('corrompido', 'A lista de apps publicada está corrompida.');
  }
}

// Primeiro acesso: matrícula + chave -> credencial (CryptoKey não extraível) + conteúdo
export async function entrar(pacote, matricula, codigo) {
  if (!C) {
    throw erro(
      'sem_cripto',
      'Este navegador não tem criptografia (abra pelo endereço https do HUB).'
    );
  }

  conferePacote(pacote);

  console.log('[CRIPTO] 1. Pacote validado');

  const id = await idDe(matricula);
  const item = pacote.acessos[id];

  console.log('[CRIPTO] 2. Registro encontrado:', Boolean(item));

  if (!item) {
    throw erro('codigo', MSG_LOGIN);
  }

  console.log('[CRIPTO] 3. Derivando chave criptográfica');

  const chave = await chaveDoCodigo(
    codigo,
    b64(item.salt),
    pacote.kdf.iter
  );

  console.log('[CRIPTO] 4. Chave derivada');

  const conteudo = await abrirConteudo(item, chave);

  console.log('[CRIPTO] 5. Conteúdo descriptografado');

  return {
    cred: {
      id,
      matricula: normMatricula(matricula),
      chave,
      salt: item.salt,
      desde: Date.now(),
    },
    conteudo,
  };
}

// Próximos acessos: usa a credencial guardada no IndexedDB
export async function abrir(pacote, cred) {
  if (!C) {
    throw erro('sem_cripto', 'Este navegador não tem criptografia (abra pelo endereço https do HUB).');
  }
  conferePacote(pacote);
  const item = pacote.acessos[cred.id];
  if (!item) {
    throw erro('sem_acesso', 'Seu acesso ao HUB foi removido. Se precisar, peça de novo ao administrador.');
  }
  if (item.salt !== cred.salt) {
    throw erro('sem_acesso', 'Sua chave foi trocada. Entre de novo com a chave nova.');
  }
  try {
    return await abrirConteudo(item, cred.chave);
  } catch (e) {
    if (e.code === 'codigo') {
      throw erro('sem_acesso', 'Sua chave não abre mais o HUB. Entre de novo.');
    }
    throw e;
  }
}

// ---------- IndexedDB (co-hub-acesso) ----------
function abrirDb() {
  return new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === 'undefined' || !globalThis.indexedDB) {
      reject(new Error('sem IndexedDB'));
      return;
    }
    const rq = globalThis.indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => {
      rq.result.createObjectStore(ST);
    };
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
}

async function op(mode, fn) {
  const d = await abrirDb();
  return new Promise((resolve, reject) => {
    const t = d.transaction(ST, mode);
    let out;
    const r = fn(t.objectStore(ST));
    if (r) {
      r.onsuccess = () => {
        out = r.result;
      };
    }
    t.oncomplete = () => {
      d.close();
      resolve(out);
    };
    t.onerror = () => {
      d.close();
      reject(t.error);
    };
  });
}

export const lerCred = () => op('readonly', (s) => s.get('atual')).catch(() => null);
export const salvarCred = (c) => op('readwrite', (s) => s.put(c, 'atual'));
export const apagarTudo = () =>
  new Promise((resolve) => {
    if (typeof globalThis.indexedDB === 'undefined' || !globalThis.indexedDB) {
      resolve();
      return;
    }
    const rq = globalThis.indexedDB.deleteDatabase(DB);
    rq.onsuccess = rq.onerror = rq.onblocked = () => resolve();
  });