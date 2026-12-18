import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const CHAVE = 'co-tema';

function lerPref() {
  try {
    const salva = window.localStorage.getItem(CHAVE);
    return salva === 'claro' || salva === 'escuro' ? salva : 'auto';
  } catch {
    return 'auto';
  }
}

function lerSistema() {
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'escuro'
      : 'claro';
  } catch {
    return 'claro';
  }
}

const TemaContext = createContext(null);

export function TemaProvider({ children }) {
  const [pref, setPref] = useState(lerPref);
  const [sistema, setSistema] = useState(lerSistema);

  // Enquanto pref === 'auto', segue o aparelho; ao escolher na UI, fixa a escolha
  const tema = pref === 'auto' ? sistema : pref;

  const definirTema = useCallback((novo) => {
    if (novo !== 'auto' && novo !== 'claro' && novo !== 'escuro') return;
    try {
      if (novo === 'auto') window.localStorage.removeItem(CHAVE);
      else window.localStorage.setItem(CHAVE, novo);
    } catch {
      // Storage indisponível: aplica apenas na sessão atual
    }
    setPref(novo);
  }, []);

  const alternarTema = useCallback(() => {
    definirTema(tema === 'escuro' ? 'claro' : 'escuro');
  }, [tema, definirTema]);

  useEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const aoMudarSistema = (e) => setSistema(e.matches ? 'escuro' : 'claro');
    const aoMudarAba = (e) => {
      if (!e.key || e.key === CHAVE) setPref(lerPref());
    };

    mq?.addEventListener?.('change', aoMudarSistema);
    window.addEventListener('storage', aoMudarAba);
    return () => {
      mq?.removeEventListener?.('change', aoMudarSistema);
      window.removeEventListener('storage', aoMudarAba);
    };
  }, []);

  return (
    <TemaContext.Provider value={{ tema, pref, definirTema, alternarTema }}>
      {children}
    </TemaContext.Provider>
  );
}

export function useTema() {
  const ctx = useContext(TemaContext);
  if (!ctx) throw new Error('useTema deve ser usado dentro de <TemaProvider>');
  return ctx;
}