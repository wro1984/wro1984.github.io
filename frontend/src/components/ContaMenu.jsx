import { useEffect, useRef, useState } from 'react';

import { usePerfil } from '../context/PerfilContext';
import { useTema } from '../context/TemaContext';

const TEMAS = [
  { id: 'claro', label: 'Claro' },
  { id: 'escuro', label: 'Escuro' },
];

export default function ContaMenu({ usuario, versao, onAtualizarLista, onSair }) {
  const { tema, definirTema } = useTema();
  const { doUsuario, iniciais, selecionarFotoArquivo, removerFoto } = usePerfil();
  const [aberto, setAberto] = useState(false);
  const [erroFoto, setErroFoto] = useState('');
  const boxRef = useRef(null);
  const arquivoRef = useRef(null);

  const foto = doUsuario(usuario.matricula)?.foto;
  const meta = [usuario.matricula, usuario.perfil].filter(Boolean).join(' · ');

  // Fecha o popover ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!aberto) return;
    const fecharFora = (e) => {
      if (!boxRef.current?.contains(e.target)) setAberto(false);
    };
    const fecharEsc = (e) => {
      if (e.key === 'Escape') setAberto(false);
    };

    document.addEventListener('mousedown', fecharFora);
    document.addEventListener('keydown', fecharEsc);
    return () => {
      document.removeEventListener('mousedown', fecharFora);
      document.removeEventListener('keydown', fecharEsc);
    };
  }, [aberto]);

  async function escolherFoto(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;

    try {
      const res = await selecionarFotoArquivo(usuario.matricula, arquivo);
      if (res && res.gravou === false) {
        throw new Error('Não deu para guardar a foto neste aparelho.');
      }
      setErroFoto('');
    } catch (err) {
      setErroFoto(err.message || 'Não consegui usar essa foto.');
    }
  }

  return (
    <div className="conta-box" ref={boxRef}>
      <div className="conta-nome">
        <b>{usuario.nome}</b>
      </div>

      <button
        type="button"
        className="avatar vidro"
        aria-label="Conta e configurações"
        aria-haspopup="true"
        aria-expanded={aberto}
        aria-controls="contaPop"
        onClick={() => setAberto((v) => !v)}
      >
        {foto ? (
          <img src={foto} alt="" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0" />
          </svg>
        )}
      </button>

      {aberto && (
        <div className="conta-pop" id="contaPop">
          <div>
            <b>{usuario.nomeCompleto || usuario.nome}</b>
            <div className="meta">{meta}</div>
          </div>

          {usuario.situacao && <div className="meta">{usuario.situacao}</div>}

          <div className="foto" role="group" aria-label="Foto do perfil">
            <span className="meta">Foto</span>
            <div className="foto-linha">
              <span
                className="foto-prev"
                aria-hidden="true"
                style={foto ? { backgroundImage: `url("${foto}")` } : undefined}
              >
                {!foto ? iniciais : ''}
              </span>
              <div className="foto-acoes">
                <button type="button" onClick={() => arquivoRef.current?.click()}>
                  {foto ? 'Trocar foto' : 'Escolher foto'}
                </button>
                {foto && (
                  <button
                    type="button"
                    onClick={() => removerFoto(usuario.matricula)}
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
            {erroFoto && (
              <div className="meta erro" role="alert">
                {erroFoto}
              </div>
            )}
            <div className="meta tema-nota">
              Fica só neste aparelho. Aparece, com o seu nome, nas imagens que
              você compartilhar nos apps.
            </div>
            <input
              ref={arquivoRef}
              type="file"
              accept="image/*"
              hidden
              onChange={escolherFoto}
            />
          </div>

          <div className="tema" role="group" aria-label="Tema das telas">
            <span className="meta">Tema</span>
            <div className="tema-opcoes">
              {TEMAS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tema === id}
                  onClick={() => definirTema(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="meta tema-nota">
              Vale para o HUB e para os apps neste aparelho.
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setAberto(false);
              onAtualizarLista();
            }}
          >
            Atualizar a lista
          </button>
          <button
            type="button"
            className="sair"
            onClick={() => {
              setAberto(false);
              onSair();
            }}
          >
            Sair deste aparelho
          </button>
          <div className="meta">HUB {versao}</div>
        </div>
      )}
    </div>
  );
}