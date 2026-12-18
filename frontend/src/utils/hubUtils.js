import { conferePacote } from './cripto';

export const K_PKG = 'hub.pkg';
export const K_FIX = 'hub.fix';
export const CONFERIR_MS = 5 * 60 * 1000;

export const TODOS = 'Todos';
export const OUTROS = 'Outros';
export const COR_GRUPO = {
  Relatórios: '#B48FD3',
  Monitoramento: '#FF9901',
  [OUTROS]: '#99CC33',
};

function lerStorage(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave) || 'null');
  } catch {
    return null;
  }
}

function gravarStorage(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

export const grupoDe = (app) => app.grupo || OUTROS;

export const semAcento = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Hash curto por matrícula + app para não guardar nomes de apps em texto aberto no aparelho
export function codigo(texto) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export const codApp = (mat, app) => codigo(`fix:${mat}:${app.chave}`);

export function lerFixados(mat) {
  const v = lerStorage(K_FIX);
  const valido = v && Array.isArray(v.c) && v.m === codigo(`m:${mat}`);
  return new Set(valido ? v.c.filter((x) => typeof x === 'string') : []);
}

export function gravarFixados(mat, set) {
  gravarStorage(K_FIX, { m: codigo(`m:${mat}`), c: [...set] });
}

export function abasDisponiveis(apps = []) {
  const grupos = [];
  apps.forEach((a) => {
    const g = grupoDe(a);
    if (!grupos.includes(g)) grupos.push(g);
  });

  if (!grupos.length || (grupos.length === 1 && grupos[0] === OUTROS)) {
    return [];
  }

  const ordem = ['Relatórios', 'Monitoramento'];
  grupos.sort(
    (x, y) =>
      (ordem.includes(x) ? ordem.indexOf(x) : 9) -
        (ordem.includes(y) ? ordem.indexOf(y) : 9) || x.localeCompare(y)
  );

  return [TODOS, ...grupos];
}

// Sempre busca na raiz ("/hub.json") para funcionar independente da rota ativa
export async function baixarPacote() {
  try {
    const r = await fetch(`/hub.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const texto = await r.text();
    const pacote = JSON.parse(texto);
    conferePacote(pacote);
    gravarStorage(K_PKG, { texto, em: Date.now() });
    return { pacote, origem: 'rede' };
  } catch (e) {
    console.error('[baixarPacote]', e);
    const guardado = lerStorage(K_PKG);
    if (guardado && guardado.texto) {
      try {
        const pacote = JSON.parse(guardado.texto);
        conferePacote(pacote);
        return { pacote, origem: 'guardado' };
      } catch {
        // Cache local corrompido: cai no erro abaixo
      }
    }
    throw new Error(
      `Não consegui baixar a lista de apps (${e?.message || 'erro desconhecido'}).`
    );
  }
}

// Cancela inscrições de push dos apps do mesmo endereço ao sair do HUB
export async function cancelarAvisos() {
  if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        try {
          const sub = reg.pushManager && (await reg.pushManager.getSubscription());
          if (sub) await sub.unsubscribe();
        } catch {
          // segue
        }
      }
    } catch {
      // segue
    }
  }
  try {
    localStorage.removeItem('ps.pushReg');
  } catch {
    // segue
  }
}