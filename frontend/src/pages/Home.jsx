import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import InstalarBanner from '../components/InstalarBanner';
import LogoHub from '../components/LogoHub';
import { useAuth } from '../context/AuthContext';

export default function Home() {
  const navigate = useNavigate();
  const { carregando, autenticado, erroSessao, entrar: autenticar } = useAuth();
  const [mostrarChave, setMostrarChave] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (carregando) {
    return (
      <>
        <header className="top">
          <LogoHub />
        </header>
        <main>
          <section className="carregando">Abrindo…</section>
        </main>
      </>
    );
  }

  if (autenticado) return <Navigate to="/hub" replace />;

  async function entrar(e) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    const matricula = String(dados.get('matricula') || '').trim();
    const chave = String(dados.get('chave') || '');

    if (!matricula || !chave.trim()) {
      setErro('Preencha a matrícula e a sua senha.');
      return;
    }

    setErro('');
    setEnviando(true);

    try {
      await autenticar(matricula, chave);
      navigate('/hub', { replace: true });
    } catch (err) {
      setErro(err?.message || 'Matrícula ou chave inválida.');
      setEnviando(false);
    }
  }

  const mensagemErro = erro || erroSessao;

  return (
    <>
      <header className="top">
        <LogoHub />
      </header>

      <main>
        <section id="login">
          <div className="card">
            <h2>Entrar</h2>

            <form autoComplete="off" noValidate onSubmit={entrar}>
              <label className="campo" htmlFor="matricula">
                Matrícula:
              </label>
              <input
                id="matricula"
                className="txt"
                name="matricula"
                type="text"
                maxLength={20}
                autoCapitalize="characters"
                autoComplete="username"
                spellCheck={false}
                placeholder="A00001"
                aria-invalid={Boolean(erro)}
                required
              />

              <label className="campo" htmlFor="chave">
                Chave de acesso:
              </label>
              <input
                id="chave"
                className="txt"
                name="chave"
                type={mostrarChave ? 'text' : 'password'}
                autoCapitalize="none"
                autoComplete="current-password"
                spellCheck={false}
                placeholder="Digite sua senha"
                aria-invalid={Boolean(erro)}
                required
              />

              <label className="ver">
                <input
                  type="checkbox"
                  checked={mostrarChave}
                  onChange={(e) => setMostrarChave(e.target.checked)}
                />
                Mostrar a senha
              </label>

              <button type="submit" className="btn" disabled={enviando}>
                {enviando ? 'Entrando…' : 'Entrar'}
              </button>

              <div className="erro" role="alert" aria-live="polite">
                {mensagemErro}
              </div>
            </form>

            <div className="ajuda">
               Não tem acesso ou perdeu a chave? Fale com os{' '} <Link to="/help">administradores do MAPI</Link>.
             </div>
          </div>
        </section>

        <InstalarBanner />
      </main>
    </>
  );
}