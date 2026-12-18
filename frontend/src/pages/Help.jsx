import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import '../assets/css/help.css';

const API_URL = 'https://gentle-band-9798.wro-1984.workers.dev';
const STORAGE_KEY = 'hub.pedido';

const STATUS_TEXTOS = {
  pendente: 'Seu pedido está aguardando análise dos administradores.',
  aprovado: 'Seu acesso foi aprovado. O código será enviado ao e-mail informado.',
  recusado: 'Sua solicitação de acesso foi recusada.',
  revogado: 'Seu acesso foi cancelado pelo administrador.',
};

function limparTexto(valor, maximo) {
  return String(valor ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximo);
}

function validarFormulario(form) {
  const matricula = String(form.matricula ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  const nome = limparTexto(form.nome, 120);
  const email = limparTexto(form.email, 200).toLowerCase();
  const justificativa = limparTexto(form.mensagem, 300);

  if (!/^[A-Z0-9]{3,20}$/.test(matricula)) {
    throw new Error('Informe uma matrícula válida de 3 a 20 caracteres.');
  }

  if (nome.length < 3) {
    throw new Error('Informe seu nome completo.');
  }

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('Informe um e-mail válido.');
  }

  return {
    app: 'hub',
    matricula,
    nome,
    email,
    justificativa,
  };
}

function lerPedido() {
  try {
    const pedido = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');

    if (
      pedido &&
      /^HUB-[A-Z0-9]{4,12}$/.test(pedido.protocolo || '') &&
      pedido.token
    ) {
      return pedido;
    }
  } catch (erro) {
    console.warn('[HUB] Não foi possível recuperar o pedido salvo.');
  }

  return null;
}

function guardarPedido(pedido) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pedido));
    console.log('[HUB] Pedido salvo no localStorage.');
    return true;
  } catch (erro) {
    console.warn('[HUB] Não foi possível salvar o pedido localmente.');
    return false;
  }
}

async function chamarWorker(rota, payload, signal) {
  const url = `${API_URL}${rota}`;

  console.group(`[HUB] Requisição ${rota}`);
  console.log('URL:', url);
  console.log('Método: POST');
  console.log('Aplicação:', rota === '/solicitar' ? payload.app : 'consulta');
  console.log('Matrícula informada:', Boolean(payload.matricula));
  console.log('Nome informado:', Boolean(payload.nome));
  console.log('E-mail informado:', Boolean(payload.email));
  console.log('Justificativa informada:', Boolean(payload.justificativa));
  console.log('Protocolo:', payload.protocolo || 'novo pedido');
  console.groupEnd();

  let resposta;

  try {
    resposta = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      signal,
      body: JSON.stringify(payload),
    });
  } catch (erro) {
    console.error('[HUB] Falha na comunicação:', erro.name, erro.message);

    if (erro.name === 'AbortError') {
      throw new Error(
        'O servidor demorou para responder. Verifique a situação do pedido antes de tentar novamente.'
      );
    }

    throw new Error(
      'Não foi possível conectar ao servidor. Verifique sua internet ou o CORS do Worker.'
    );
  }

  console.log('[HUB] Status HTTP:', resposta.status);
  console.log('[HUB] Resposta OK:', resposta.ok);

  const dados = await resposta.json().catch(() => ({}));

  console.log('[HUB] Dados retornados:', {
    protocolo: dados.protocolo || null,
    tokenRecebido: Boolean(dados.token),
    status: dados.status || null,
    motivo: dados.motivo || null,
    erro: dados.erro || null,
  });

  if (!resposta.ok) {
    console.error('[HUB] Erro HTTP:', resposta.status, dados.erro);

    const erro = new Error(
      dados.erro || `Não foi possível concluir a operação (${resposta.status}).`
    );

    erro.status = resposta.status;
    throw erro;
  }

  return dados;
}

export default function Help() {
  const [form, setForm] = useState({
    matricula: '',
    nome: '',
    email: '',
    mensagem: '',
  });

  const [pedido, setPedido] = useState(lerPedido);
  const [status, setStatus] = useState('pendente');
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [consultando, setConsultando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const enviandoRef = useRef(false);
  const consultandoRef = useRef(false);

  function atualizarCampo(evento) {
    const { name, value } = evento.target;

    setForm((anterior) => ({
      ...anterior,
      [name]: value,
    }));
  }

  async function enviarSolicitacao(evento) {
    evento.preventDefault();

    if (enviandoRef.current || pedido) return;

    setErro('');
    setSucesso('');

    let payload;

    try {
      payload = validarFormulario(form);
    } catch (erroValidacao) {
      console.warn('[HUB] Validação:', erroValidacao.message);
      setErro(erroValidacao.message);
      return;
    }

    enviandoRef.current = true;
    setEnviando(true);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      console.log('[HUB] Iniciando envio da solicitação...');

      const dados = await chamarWorker(
        '/solicitar',
        payload,
        controller.signal
      );

      if (
        !/^HUB-[A-Z0-9]{4,12}$/.test(String(dados.protocolo || '')) ||
        !dados.token
      ) {
        throw new Error('Resposta inesperada do servidor de pedidos.');
      }

      const novoPedido = {
        protocolo: dados.protocolo,
        token: dados.token,
        matricula: payload.matricula,
        em: Date.now(),
      };

      guardarPedido(novoPedido);

      setPedido(novoPedido);
      setStatus('pendente');
      setMotivo('');
      setSucesso('Solicitação recebida pelo servidor com sucesso!');

      setForm({
        matricula: '',
        nome: '',
        email: '',
        mensagem: '',
      });

      console.log('[HUB] Solicitação enviada com sucesso!');
      console.log('[HUB] Protocolo gerado:', dados.protocolo);
      console.log('[HUB] Token recebido:', Boolean(dados.token));
      console.log('[HUB] Aguardando análise do MAPI.');
    } catch (erroEnvio) {
      console.error('[HUB] Erro ao enviar:', erroEnvio.message);
      setErro(erroEnvio.message);
    } finally {
      clearTimeout(timeout);
      enviandoRef.current = false;
      setEnviando(false);

      console.log('[HUB] Finalizou tentativa de envio.');
    }
  }

  async function consultarPedido(pedidoAtual = pedido) {
    if (!pedidoAtual || consultandoRef.current) return;

    consultandoRef.current = true;
    setConsultando(true);
    setErro('');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      console.log('[HUB] Consultando situação do pedido...');
      console.log('[HUB] Protocolo:', pedidoAtual.protocolo);

      const dados = await chamarWorker(
        '/status',
        {
          protocolo: pedidoAtual.protocolo,
          token: pedidoAtual.token,
        },
        controller.signal
      );

      const novoStatus = dados.status || 'pendente';

      setStatus(novoStatus);
      setMotivo(dados.motivo || '');

      console.log('[HUB] Situação atual:', novoStatus);
      console.log('[HUB] Atualizado em:', dados.atualizado_em || 'não informado');

      if (novoStatus === 'aprovado') {
        console.log('[HUB] Pedido aprovado pelo administrador.');
      }

      if (novoStatus === 'recusado') {
        console.warn('[HUB] Pedido recusado.');
      }
    } catch (erroConsulta) {
      console.error('[HUB] Erro na consulta:', erroConsulta.message);

      if (erroConsulta.status === 404) {
        setErro('Este pedido não está mais disponível. Faça uma nova solicitação.');
        return;
      }

      setErro(erroConsulta.message);
    } finally {
      clearTimeout(timeout);
      consultandoRef.current = false;
      setConsultando(false);
    }
  }

  useEffect(() => {
    if (!pedido) return;

    console.log('[HUB] Pedido encontrado:', pedido.protocolo);

    consultarPedido(pedido);

    const intervalo = setInterval(() => {
      if (!document.hidden && status === 'pendente') {
        consultarPedido(pedido);
      }
    }, 30000);

    return () => clearInterval(intervalo);
  }, [pedido, status]);

  function novaSolicitacao() {
    if (enviando || consultando) return;

    const confirmar = window.confirm(
      'Deseja iniciar uma nova solicitação? O acompanhamento do pedido atual será removido deste aparelho.'
    );

    if (!confirmar) return;

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (erro) {
      console.warn('[HUB] Não foi possível remover o pedido salvo.');
    }

    setPedido(null);
    setStatus('pendente');
    setMotivo('');
    setErro('');
    setSucesso('');

    console.log('[HUB] Acompanhamento local removido.');
  }

  return (
    <div className="pagina-help">
      <header className="top">
        <div className="marca">
          <div className="logo">🔐</div>
          <span>HUB</span>
        </div>
      </header>

      <main>
        <section className="card">
          <h2>Solicitação de Acesso</h2>

          <p className="lead">
            Preencha as informações abaixo para entrar em contato com os
            administradores do MAPI.
          </p>

          {erro && (
            <div
              role="alert"
              style={{
                color: '#dc3545',
                marginBottom: '16px',
              }}
            >
              {erro}
            </div>
          )}

          {sucesso && (
            <div
              role="status"
              style={{
                color: '#198754',
                marginBottom: '16px',
              }}
            >
              {sucesso}
            </div>
          )}

          {pedido ? (
            <div className="ajuda" aria-live="polite">
              <h3>Acompanhar solicitação</h3>

              <p>
                <strong>Protocolo:</strong> {pedido.protocolo}
              </p>

              <p>
                <strong>Matrícula:</strong> {pedido.matricula}
              </p>

              <p>
                <strong>Situação:</strong> {status}
              </p>

              <p>
                {STATUS_TEXTOS[status] ||
                  'Aguardando informações do servidor.'}
              </p>

              {motivo && (
                <p>
                  <strong>Observação:</strong> {motivo}
                </p>
              )}

              <button
                type="button"
                className="btn"
                onClick={() => consultarPedido()}
                disabled={consultando}
              >
                {consultando ? 'Consultando...' : 'Atualizar situação'}
              </button>

              <button
                type="button"
                className="btn"
                onClick={novaSolicitacao}
                disabled={consultando}
                style={{ marginTop: '12px' }}
              >
                Nova solicitação
              </button>
            </div>
          ) : (
            <form id="helpForm" onSubmit={enviarSolicitacao}>
              <label className="campo" htmlFor="matricula">
                Matrícula
              </label>

              <input
                className="txt"
                type="text"
                id="matricula"
                name="matricula"
                placeholder="Digite sua matrícula"
                value={form.matricula}
                onChange={atualizarCampo}
                maxLength={20}
                required
              />

              <label className="campo" htmlFor="nome">
                Nome completo
              </label>

              <input
                className="txt"
                type="text"
                id="nome"
                name="nome"
                placeholder="Digite seu nome completo"
                value={form.nome}
                onChange={atualizarCampo}
                maxLength={120}
                required
              />

              <label className="campo" htmlFor="email">
                E-mail
              </label>

              <input
                className="txt"
                type="email"
                id="email"
                name="email"
                placeholder="Digite seu e-mail"
                value={form.email}
                onChange={atualizarCampo}
                maxLength={200}
                required
              />

              <label className="campo" htmlFor="mensagem">
                Mensagem
              </label>

              <textarea
                className="txt"
                id="mensagem"
                name="mensagem"
                rows={5}
                placeholder="Descreva a solicitação de acesso ou recuperação da chave"
                value={form.mensagem}
                onChange={atualizarCampo}
                maxLength={300}
              />

              <button
                type="submit"
                className="btn"
                disabled={enviando}
              >
                {enviando ? 'Enviando...' : 'Enviar Solicitação'}
              </button>
            </form>
          )}

          <div className="ajuda">
            Caso tenha dificuldades para acessar o HUB, informe sua matrícula e o
            motivo da solicitação. A equipe do MAPI irá analisar seu pedido.
          </div>
        </section>

        <Link to="/hub" className="btn voltar">
          Voltar ao HUB
        </Link>
      </main>
    </div>
  );
}