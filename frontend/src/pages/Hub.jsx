import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import '../assets/css/hub.css';
import { AppIcone } from '../components/AppIcone';
import ContaMenu from '../components/ContaMenu';
import InstalarBanner from '../components/InstalarBanner';
import LogoHub from '../components/LogoHub';
import { useAuth } from '../context/AuthContext';
import { VERSAO } from '../utils/cripto';
import {
  abasDisponiveis,
  codApp,
  gravarFixados,
  grupoDe,
  lerFixados,
  semAcento,
  TODOS,
} from '../utils/hubUtils';

export default function Hub() {
  const {
    carregando,
    autenticado,
    cred,
    conteudo,
    origem,
    situacao,
    conferir,
    sair,
  } = useAuth();

  const mat = conteudo?.matricula || cred?.matricula || '';
  const apps = conteudo?.apps || [];

  const [busca, setBusca] = useState('');
  const [aba, setAba] = useState(TODOS);
  const [estadoFixos, setEstadoFixos] = useState(() => ({
    mat,
    set: mat ? lerFixados(mat) : new Set(),
  }));
  const buscaRef = useRef(null);

  useEffect(() => {
    if (!autenticado) return;

    const aoTeclar = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        buscaRef.current?.focus();
      }
    };

    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [autenticado]);

  if (carregando) {
    return (
      <main>
        <section className="carregando">Abrindo…</section>
      </main>
    );
  }

  if (!autenticado) return <Navigate to="/home" replace />;

  const fixos =
    estadoFixos.mat === mat
      ? estadoFixos.set
      : mat
      ? lerFixados(mat)
      : new Set();

  const abas = abasDisponiveis(apps);
  const abaAtiva = abas.includes(aba) ? aba : TODOS;
  const termo = semAcento(busca.trim());
  const bate = (app) =>
    !termo ||
    semAcento(`${app.nome} ${app.descricao || ''} ${grupoDe(app)}`).includes(
      termo
    );

  const visiveis = apps.filter(
    (app) => (abaAtiva === TODOS || grupoDe(app) === abaAtiva) && bate(app)
  );
  const fixados = apps.filter((app) => fixos.has(codApp(mat, app)));

  const primeiroNome = (conteudo.nome || '').trim().split(/\s+/)[0];
  const usuario = {
    matricula: mat,
    nome: primeiroNome || mat,
    nomeCompleto: conteudo.nome || mat,
    perfil: conteudo.perfil || '',
    situacao:
      situacao ||
      (origem === 'guardado'
        ? 'sem internet · última lista guardada'
        : 'atualizado agora'),
  };

  function alternarFixo(app) {
    const proximo = new Set(fixos);
    const codigo = codApp(mat, app);
    if (proximo.has(codigo)) proximo.delete(codigo);
    else proximo.add(codigo);
    gravarFixados(mat, proximo);
    setEstadoFixos({ mat, set: proximo });
  }

  return (
    <main className="pagina-hub">
      <section id="hub">
        <div className="topo">
          <LogoHub />

          <div className="saud">
            <small>
              {origem === 'guardado'
                ? 'Sem internet · última lista guardada'
                : 'Centro de Operações'}
            </small>
            <h2>{primeiroNome ? `Olá, ${primeiroNome}` : 'Olá'}</h2>
          </div>

          <ContaMenu
            usuario={usuario}
            versao={VERSAO}
            onAtualizarLista={() => conferir()}
            onSair={() => sair()}
          />

          <div className="busca">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={buscaRef}
              type="search"
              aria-label="Buscar app"
              placeholder="Buscar app"
              autoComplete="off"
              spellCheck={false}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>

          {abas.length > 0 && (
            <div className="abas vidro" role="tablist" aria-label="Grupos">
              {abas.map((nomeAba) => {
                const qtd = apps.filter(
                  (app) =>
                    (nomeAba === TODOS || grupoDe(app) === nomeAba) && bate(app)
                ).length;

                return (
                  <button
                    key={nomeAba}
                    type="button"
                    role="tab"
                    className="aba"
                    aria-selected={abaAtiva === nomeAba}
                    onClick={() => setAba(nomeAba)}
                  >
                    {nomeAba}
                    <span className="n">{qtd}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="corpo">
          {!apps.length ? (
            <div className="vazio vidro">
              <div className="vazio-ic" aria-hidden="true">
                🔒
              </div>
              <b>Nenhum app liberado ainda</b>
              <span>
                Fale com o administrador do MAPI para liberar os apps do seu
                perfil.
              </span>
            </div>
          ) : (
            <>
              {fixados.length > 0 && !termo && abaAtiva === TODOS && (
                <section className="fixados" aria-label="Fixados">
                  <h3>Fixados</h3>
                  <div className="fix-grade">
                    {fixados.map((app) => (
                      <a
                        key={app.chave || app.url}
                        className="fix vidro"
                        href={app.url}
                      >
                        <AppIcone app={app} />
                        {app.nome}
                      </a>
                    ))}
                  </div>
                </section>
              )}

              <div className="lista vidro">
                <div className="lista-cab" aria-hidden="true">
                  <span>App</span>
                  <span>Descrição</span>
                  <span />
                </div>

                {!visiveis.length ? (
                  <div className="sem">Nenhum app encontrado.</div>
                ) : (
                  visiveis.map((app) => {
                    const fixo = fixos.has(codApp(mat, app));

                    return (
                      <div key={app.chave || app.url} className="item">
                        <a className="linha" href={app.url}>
                          <AppIcone app={app} />
                          <span className="tx">
                            <span className="nome">{app.nome}</span>
                            <span className="desc">{app.descricao || ''}</span>
                          </span>
                          <span className="abrir">Abrir</span>
                        </a>

                        <button
                          type="button"
                          className="estrela"
                          aria-pressed={fixo}
                          aria-label={`${fixo ? 'Desafixar' : 'Fixar'} ${app.nome}`}
                          onClick={() => alternarFixo(app)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />
                          </svg>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {!fixados.length && apps.length > 3 && !termo && (
                <p className="dica">
                  Toque na estrela para fixar os apps que você mais usa.
                </p>
              )}
            </>
          )}
        </div>
      </section>

      <InstalarBanner />
    </main>
  );
}