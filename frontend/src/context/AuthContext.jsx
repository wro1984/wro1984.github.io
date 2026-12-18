import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePerfil } from './PerfilContext';
import {
  abrir as abrirPacote,
  apagarTudo,
  entrar as entrarPacote,
  lerCred,
  salvarCred,
  temCripto,
} from '../utils/cripto';
import {
  baixarPacote,
  cancelarAvisos,
  CONFERIR_MS,
  K_FIX,
  K_PKG,
} from '../utils/hubUtils';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { identificar, limpar } = usePerfil();

  const [carregando, setCarregando] = useState(true);
  const [cred, setCred] = useState(null);
  const [conteudo, setConteudo] = useState(null);
  const [origem, setOrigem] = useState('');
  const [situacao, setSituacao] = useState('');
  const [erroSessao, setErroSessao] = useState('');

  const conferidoEmRef = useRef(0);
  const credRef = useRef(cred);
  const identificarRef = useRef(identificar);
  const limparRef = useRef(limpar);

  useEffect(() => {
    credRef.current = cred;
    identificarRef.current = identificar;
    limparRef.current = limpar;
  }, [cred, identificar, limpar]);

  const perderAcesso = useCallback(async (msg = '') => {
    await cancelarAvisos();
    await apagarTudo();
    try {
      localStorage.removeItem(K_PKG);
      localStorage.removeItem(K_FIX);
    } catch {
      // segue
    }
    limparRef.current();
    credRef.current = null;
    setCred(null);
    setConteudo(null);
    setOrigem('');
    setSituacao('');
    setErroSessao(msg);
  }, []);

  const aplicarConteudo = useCallback((novoConteudo, credAtual, novaOrigem) => {
    const mat = novoConteudo.matricula || credAtual.matricula;
    identificarRef.current(mat, novoConteudo.nome);
    setConteudo(novoConteudo);
    setOrigem(novaOrigem);
    setSituacao(
      novaOrigem === 'guardado' ? 'sem internet · última lista guardada' : 'atualizado agora'
    );
    setErroSessao('');
    conferidoEmRef.current = Date.now();
  }, []);

  const conferir = useCallback(
    async (credAlvo = credRef.current) => {
      if (!credAlvo) return 'erro';

      let baixado;
      try {
        baixado = await baixarPacote();
      } catch (e) {
        setSituacao(e.message);
        return 'erro';
      }

      try {
        const aberto = await abrirPacote(baixado.pacote, credAlvo);
        aplicarConteudo(aberto, credAlvo, baixado.origem);
        return 'ok';
      } catch (e) {
        if (e.code === 'sem_acesso') {
          await perderAcesso(e.message);
          return 'sem_acesso';
        }
        setSituacao(e.message);
        return 'erro';
      }
    },
    [aplicarConteudo, perderAcesso]
  );

  // Leitura inicial da credencial no IndexedDB
  useEffect(() => {
    let ativo = true;

    async function iniciar() {
      if (!temCripto) {
        if (ativo) {
          setErroSessao('Este navegador não tem criptografia: abra o HUB pelo endereço https.');
          setCarregando(false);
        }
        return;
      }

      const credSalva = await lerCred();
      if (!ativo) return;

      if (!credSalva) {
        setCarregando(false);
        return;
      }

      credRef.current = credSalva;
      setCred(credSalva);
      const status = await conferir(credSalva);

      if (ativo && status === 'erro') {
        setErroSessao('Não consegui abrir a lista de apps. Confira a internet e tente de novo.');
      }
      if (ativo) setCarregando(false);
    }

    iniciar();
    return () => {
      ativo = false;
    };
  }, [conferir]);

  // Conferência a cada 5 min e ao voltar para a aba (> 60s)
  useEffect(() => {
    if (!cred) return;

    const aoVoltar = () => {
      if (!document.hidden && Date.now() - conferidoEmRef.current > 60 * 1000) {
        conferir(cred);
      }
    };
    const intervalo = setInterval(() => {
      if (!document.hidden) conferir(cred);
    }, CONFERIR_MS);

    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [cred, conferir]);

const entrar = useCallback(
  async (mat, chave) => {
    try {
      console.log('[AUTH] 1. Iniciando autenticação');

      const baixado = await baixarPacote();

      console.log('[AUTH] 2. Pacote baixado:', {
        origem: baixado.origem,
        app: baixado.pacote?.app,
        versao: baixado.pacote?.v,
      });

      console.log('[AUTH] 3. Validando matrícula e chave');

      const r = await entrarPacote(baixado.pacote, mat, chave);

      console.log('[AUTH] 4. Credenciais validadas');

      try {
        await salvarCred(r.cred);
        console.log('[AUTH] 5. Credencial salva');
      } catch (erro) {
        console.warn('[AUTH] Falha ao salvar credencial:', erro);
        // Sem IndexedDB: a sessão vale apenas enquanto a página estiver aberta.
      }

      credRef.current = r.cred;
      setCred(r.cred);

      aplicarConteudo(r.conteudo, r.cred, baixado.origem);

      console.log('[AUTH] 6. Estado de autenticação atualizado');
    } catch (erro) {
      console.error('[AUTH] Falha na autenticação:', {
        nome: erro?.name,
        codigo: erro?.code,
        mensagem: erro?.message,
      });

      throw erro;
    }
  },
  [aplicarConteudo]
);

  const sair = useCallback(async () => {
    if (
      !window.confirm(
        'Sair deste aparelho? Você vai precisar da matrícula e da chave para entrar de novo.'
      )
    ) {
      return false;
    }
    await perderAcesso('');
    return true;
  }, [perderAcesso]);

  return (
    <AuthContext.Provider
      value={{
        carregando,
        autenticado: Boolean(cred && conteudo),
        cred,
        conteudo,
        origem,
        situacao,
        erroSessao,
        entrar,
        conferir,
        sair,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>');
  return ctx;
}