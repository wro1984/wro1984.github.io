const { tema, definirTema } = useTema();

<div className="tema-opcoes" role="group" aria-label="Tema">
  <button
    type="button"
    data-tema="claro"
    aria-pressed={tema === 'claro'}
    onClick={() => definirTema('claro')}
  >
    Claro
  </button>
  <button
    type="button"
    data-tema="escuro"
    aria-pressed={tema === 'escuro'}
    onClick={() => definirTema('escuro')}
  >
    Escuro
  </button>
</div>