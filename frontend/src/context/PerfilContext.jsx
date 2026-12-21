import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
const CHAVE = 'co-perfil';
const LADO = 256;
const MAX_ARQ = 15 * 1024 * 1024; // 15 MB
export function normalizarMat(mat) {
 return String(mat == null ? '' : mat).toUpperCase().replace(/\s+/g, '');
}
export function obterIniciais(nome) {
 const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
 if (!partes.length) return '';
 const primeira = partes[0][0];
 const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
 return (primeira + ultima).toUpperCase();
}
function lerStorage() {
 try {
   const p = JSON.parse(window.localStorage.getItem(CHAVE) || 'null');
   return p && typeof p === 'object' && !Array.isArray(p) ? p : null;
 } catch {
   return null;
 }
}
function gravarStorage(p) {
 try {
   if (!p || (!p.nome && !p.foto)) {
     window.localStorage.removeItem(CHAVE);
   } else {
     window.localStorage.setItem(CHAVE, JSON.stringify(p));
   }
   return true;
 } catch {
   // Armazenamento cheio ou bloqueado: mantém em memória até recarregar
   return false;
 }
}
export function fotoDeArquivo(file) {
 return new Promise((resolve, reject) => {
   if (!file || !/^image\//.test(file.type || '')) {
     return reject(new Error('Escolha uma imagem (JPG, PNG ou WebP).'));
   }
   if (file.size > MAX_ARQ) {
     return reject(new Error('Imagem grande demais (máx. 15 MB).'));
   }
   const url = URL.createObjectURL(file);
   const img = new Image();
   img.onload = () => {
     try {
       const lado = Math.min(img.naturalWidth, img.naturalHeight);
       const canvas = document.createElement('canvas');
       const ctx = canvas.getContext('2d');
       canvas.width = LADO;
       canvas.height = LADO;
       ctx.fillStyle = '#fff';
       ctx.fillRect(0, 0, LADO, LADO);
       ctx.drawImage(
         img,
         (img.naturalWidth - lado) / 2,
         (img.naturalHeight - lado) / 2,
         lado,
         lado,
         0,
         0,
         LADO,
         LADO
       );
       resolve(canvas.toDataURL('image/jpeg', 0.85));
     } catch (erro) {
       reject(erro);
     } finally {
       URL.revokeObjectURL(url);
     }
   };
   img.onerror = () => {
     URL.revokeObjectURL(url);
     reject(new Error('Não consegui abrir essa imagem.'));
   };
   img.src = url;
 });
}
const PerfilContext = createContext(null);
export function PerfilProvider({ children }) {
 const [perfil, setPerfil] = useState(lerStorage);
 const doUsuario = useCallback((mat) => {
   const salvo = lerStorage();
   const matNorm = normalizarMat(mat);
   if (salvo && normalizarMat(salvo.mat) === matNorm) return salvo;
   if (perfil && normalizarMat(perfil.mat) === matNorm) return { ...perfil };
   return null;
 }, [perfil]);
 // Chamado ao abrir/autenticar no HUB: isola os dados por matrícula
 const identificar = useCallback((mat, nome) => {
   const matNorm = normalizarMat(mat);
   if (!matNorm) return null;
   const atual = doUsuario(matNorm) || { mat: matNorm };
   const nomeLimpo = String(nome || '').trim();
   if (nomeLimpo) {
     atual.nome = nomeLimpo;
   } else {
     delete atual.nome;
   }
   gravarStorage(atual);
   setPerfil({ ...atual });
   return atual;
 }, [doUsuario]);
 const definirFoto = useCallback((mat, dataUrl) => {
   if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl || '')) {
     return false;
   }
   const matNorm = normalizarMat(mat);
   if (!matNorm) return false;
   const atual = doUsuario(matNorm) || { mat: matNorm };
   atual.foto = dataUrl;
   const gravou = gravarStorage(atual);
   setPerfil({ ...atual });
   return gravou;
 }, [doUsuario]);
 // Atalho prático para usar direto no <input type="file" />
 const selecionarFotoArquivo = useCallback(async (mat, file) => {
   const dataUrl = await fotoDeArquivo(file);
   const gravou = definirFoto(mat, dataUrl);
   return { dataUrl, gravou };
 }, [definirFoto]);
 const removerFoto = useCallback((mat) => {
   const atual = doUsuario(mat);
   if (!atual) return true;
   delete atual.foto;
   const gravou = gravarStorage(atual);
   setPerfil({ ...atual });
   return gravou;
 }, [doUsuario]);
 // Chamado ao sair do HUB: apaga tudo do aparelho
 const limpar = useCallback(() => {
   try {
     window.localStorage.removeItem(CHAVE);
   } catch {
     // Segue mesmo se o storage estiver bloqueado
   }
   setPerfil(null);
 }, []);
 // Sincroniza se outra aba ou sub-app alterar/limpar o 'co-perfil'
 useEffect(() => {
   const aoMudarStorage = (e) => {
     if (e.key && e.key !== CHAVE) return;
     const salvo = lerStorage();
     setPerfil((anterior) => {
       if (!salvo) {
         return anterior?.mat ? { mat: anterior.mat } : null;
       }
       if (anterior?.mat && normalizarMat(salvo.mat) !== normalizarMat(anterior.mat)) {
         return { mat: anterior.mat };
       }
       return salvo;
     });
   };
   window.addEventListener('storage', aoMudarStorage);
   return () => window.removeEventListener('storage', aoMudarStorage);
 }, []);
 const iniciais = useMemo(() => obterIniciais(perfil?.nome), [perfil?.nome]);
 return (
<PerfilContext.Provider
     value={{
       perfil,
       iniciais,
       identificar,
       definirFoto,
       selecionarFotoArquivo,
       removerFoto,
       limpar,
       doUsuario,
     }}
>
     {children}
</PerfilContext.Provider>
 );
}
export function usePerfil() {
 const contexto = useContext(PerfilContext);
 if (!contexto) {
   throw new Error('usePerfil deve ser usado dentro de <PerfilProvider>');
 }
 return contexto;
}