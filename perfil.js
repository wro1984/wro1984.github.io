/* HUB dos apps — foto e nome da pessoa (avatar).
 * Guardados SÓ neste aparelho, no localStorage `co-perfil` = {mat, nome?, foto?}; `foto` é uma imagem JPEG quadrada (256 px) em base64 (data URL).
 * Servem para os apps do mesmo endereço (wro1984.github.io) mostrarem quem compartilhou uma tela; nada disso vai para o servidor nem para o GitHub.
 * O registro é da MATRÍCULA que entrou: quem lê (HUB ou app) confere `mat` antes de usar; Sair do HUB apaga tudo (não é dado do aparelho, é da pessoa).
 * Roda também no Node (testes). `fotoDeArquivo` só no navegador. */
(function (root) {
  'use strict';
  const CHAVE = 'co-perfil', LADO = 256, MAX_ARQ = 15 * 1024 * 1024;
  const norm = m => String(m == null ? '' : m).toUpperCase().replace(/\s+/g, '');
  function ler() {
    try { const p = JSON.parse(root.localStorage.getItem(CHAVE) || 'null'); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; } catch (e) { return null; }
  }
  function gravar(p) {
    try {
      if (!p || (!p.nome && !p.foto)) root.localStorage.removeItem(CHAVE); else root.localStorage.setItem(CHAVE, JSON.stringify(p));
      return true;
    } catch (e) { return false; }                       // cheio ou bloqueado: a foto vale só até recarregar
  }
  const doUsuario = mat => { const p = ler(); return p && norm(p.mat) === norm(mat) ? p : null; };
  // chamado a cada abertura do HUB: se o registro guardado é de outra matrícula, começa de novo (a foto de uma pessoa nunca aparece para outra)
  function identificar(mat, nome) {
    const p = doUsuario(mat) || { mat: norm(mat) };
    const n = String(nome || '').trim();
    if (n) p.nome = n; else delete p.nome;
    gravar(p); return p;
  }
  function definirFoto(mat, dataUrl) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl || '')) return false;
    const p = doUsuario(mat) || { mat: norm(mat) };
    p.foto = dataUrl; return gravar(p);
  }
  function removerFoto(mat) { const p = doUsuario(mat); if (!p) return true; delete p.foto; return gravar(p); }
  function limpar() { try { root.localStorage.removeItem(CHAVE); } catch (e) { /* segue */ } }
  const iniciais = nome => { const t = String(nome || '').trim().split(/\s+/).filter(Boolean); return t.length ? (t[0][0] + (t.length > 1 ? t[t.length - 1][0] : '')).toUpperCase() : ''; };
  // imagem escolhida no aparelho -> JPEG quadrado (recorte central), em base64
  function fotoDeArquivo(file) {
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type || '')) return rej(new Error('Escolha uma imagem (JPG, PNG ou WebP).'));
      if (file.size > MAX_ARQ) return rej(new Error('Imagem grande demais (máx. 15 MB).'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        try {
          const l = Math.min(img.naturalWidth, img.naturalHeight), cv = document.createElement('canvas'), cx = cv.getContext('2d');
          cv.width = cv.height = LADO; cx.fillStyle = '#fff'; cx.fillRect(0, 0, LADO, LADO);
          cx.drawImage(img, (img.naturalWidth - l) / 2, (img.naturalHeight - l) / 2, l, l, 0, 0, LADO, LADO);
          res(cv.toDataURL('image/jpeg', 0.85));
        } catch (e) { rej(e); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Não consegui abrir essa imagem.')); };
      img.src = url;
    });
  }
  const api = { CHAVE, LADO, norm, ler, doUsuario, identificar, definirFoto, removerFoto, limpar, iniciais, fotoDeArquivo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CoPerfil = api;
})(typeof self !== 'undefined' ? self : this);
