# HUB dos apps — wro1984.github.io

Tela inicial dos apps do Centro de Operações no celular (PWA). A pessoa entra **uma vez** (matrícula + chave) e vê os
atalhos dos apps liberados para ela. Publicado pelo GitHub Pages na **raiz** de <https://wro1984.github.io/> a partir da
branch `main`. **Todo push na `main` vai para o ar em cerca de 1 minuto**, para todos os usuários.

Leia este arquivo inteiro antes de mudar qualquer coisa.

## Como funciona

```
MAPI (Comunicação → HUB dos apps) ──► hub.json CRIPTOGRAFADO ──► este repo ──► HUB no celular ──► atalhos dos apps
catálogo, perfis, acessos             (commit automático)                  matrícula + chave      /CO_PROB/, /CO_Painel/…
```

- O repositório e o site são **públicos**. A lista de apps de cada pessoa só existe aqui **cifrada**, no `hub.json`.
- Quem gera e publica o `hub.json` é o **MAPI** (repositório `wro1984/mapi5`, módulo `hub.py`, ver `HUB.md` de lá).
  Catálogo de apps, perfis, acessos e chaves são geridos no MAPI, não aqui.
- O HUB fica na **raiz** de propósito: instalado no celular, ele abrange todos os apps em `/CO_PROB/`, `/CO_Painel/` e os
  próximos (o atalho abre dentro do app instalado, sem cair no navegador).

## Regras que não podem ser quebradas

1. **Nunca editar, apagar ou "consertar" o `hub.json`.** Ele é sobrescrito pelo MAPI a cada ação de acesso.
2. **Nunca commitar dados abertos nem segredos** (listas de pessoas, chaves, tokens). O histórico do git é público.
   Para testar, use `tests/fixtures/hub.json` (dados inventados).
3. **Não mudar o formato da criptografia sozinho.** `cripto.js` precisa continuar igual ao que o MAPI gera em `hub.py`:
   - `hub.json`: `{app:"hub", v:1, gerado_em, kdf:{alg:"PBKDF2-SHA256", iter}, acessos:{id:{salt, iv, ct}}}`;
   - `id` = SHA-256 de `"hub:" + MATRÍCULA` (maiúscula, sem espaços);
   - chave da pessoa = PBKDF2-SHA256 (`kdf.iter`, hoje 600 mil) da chave normalizada; `ct` = AES-GCM do JSON
     `{matricula, nome, perfil, apps:[{chave, nome, descricao, icone, imagem, grupo, url}]}`; `imagem` (desde a 1.2) é o
     ícone da tela inicial do app; o HUB só mostra imagem https do **mesmo endereço** (senão, o emoji `icone`);
     `grupo` (desde a 1.3: `Relatórios` ou `Monitoramento`, e `Homologação` desde a 1.6.1, definido no MAPI; vazio = aba "Outros") só organiza a tela;
   - **normalização da chave** (`normCodigo`): tira acento, mantém só `A-Z a-z 0-9`, depois maiúscula. Igual a
     `norm_codigo` do MAPI, senão ninguém entra. Não reduza a força do PBKDF2 sem decisão do TI/Segurança.
4. **O service worker (`sw.js`) fica na raiz e só pode responder pelos arquivos do HUB** (lista `CORE`). Os pedidos dos
   outros apps passam direto, sem cache. Nunca faça ele responder, guardar ou apagar algo fora do HUB, nem apagar caches
   que não comecem com `hub-v`: isso quebraria os outros apps de todo mundo.
5. **A credencial fica no IndexedDB `co-hub-acesso`** (CryptoKey não extraível). Os apps do mesmo endereço vão usar esse
   banco no login único: não mude o nome nem o formato (`{id, matricula, chave, salt, desde}`) sem mudar os apps juntos.
6. **Sair do HUB é sair de todos os apps neste aparelho**: apaga a credencial, a foto e o nome do avatar (`co-perfil`) e cancela as inscrições de aviso (push) de
   todos os service workers deste endereço. Cada app apaga os próprios dados quando abre sem acesso.
7. **Não carregar nada de fora**: sem CDNs, fontes externas, analytics. Os atalhos só aceitam endereços `https://`. A única chamada de saída é ao Worker da caixa (Solicitar acesso).

## Solicitar acesso (desde a 1.6.0)

Quem ainda não tem acesso toca em **Solicitar acesso** na tela de entrada (`acesso.js`, endereço da caixa em `config.js`).
O pedido (matrícula, nome, e-mail, motivo) vai para a **caixa de entrada do Problemas Sistêmicos** (Cloudflare Worker, versão
**2.2.0 ou mais nova**, `POST /solicitar` com `app: "hub"`, protocolo `HUB-…`); o MAPI busca, o administrador aprova ou recusa
(Comunicação → HUB dos apps → Solicitações de acesso) e a resposta volta por `POST /status`.

- **O código de acesso nunca passa por aqui nem pela caixa**: aprovado, ele chega por e-mail. A tela só mostra a situação.
- No aparelho fica só `hub.pedido` = `{protocolo, token, matricula, em}` (nada de nome, e-mail ou motivo).
- O botão só aparece se `config.js` tiver o endereço **e** a caixa responder versão ≥ 2.2.0 (`GET /`): a caixa antiga ignora o
  `app` e abriria o pedido na fila do Problemas Sistêmicos. Não remova essa conferência.
- `config.js` só leva o endereço público da caixa. Nunca coloque chave ou token ali.
- Ordem para colocar no ar: (1) publicar o Worker 2.2.0, (2) subir o MAPI com as solicitações e ligar a busca, (3) este push.

## Antes de cada push

1. Atualize a versão com o mesmo número em `app.js` (`VERSION`), `cripto.js` (`VERSAO`), `sw.js` (`VERSION`) e nos
   `?v=` do `index.html` (inclui `tema.js`). Versões diferentes = o HUB recusa abrir (de propósito).
2. Arquivo novo que o HUB usa? Inclua em `CORE` no `sw.js`.
3. `npm test` (abre o pacote de exemplo cifrado pelo MAPI) e teste no navegador em ~390 px, claro e escuro.
4. `git pull` antes do push (o MAPI faz commits no `hub.json`). Use merge, não force-push.

## Testar localmente

```
python -m http.server 8000      # na raiz do repositório, com um hub.json de teste (ex.: o "pacote" de tests/fixtures/hub.json)
```
Abra <http://localhost:8000> e entre com `A0001` / `lago-vento-pedra` (dados de `tests/fixtures/hub.json`).
**Não commite** o `hub.json` de teste no lugar do publicado pelo MAPI (`git checkout hub.json`).

## Estrutura

| Arquivo | Papel |
|---|---|
| `index.html` | estrutura e estilos (paleta da empresa, modo escuro; layout **A2 moderno** desde a 1.3: celular em coluna, a partir de 900 px barra no topo + tabela) |
| `app.js` | entrada, abas por grupo, busca, fixados, conferência a cada 5 min, sair, instalação |
| `tema.js` | tema claro/escuro/automático (`co-tema`), carregado no `<head>`; roda também no Node (`tests/tema.test.js`) |
| `perfil.js` | foto e nome do avatar (`co-perfil`, só neste aparelho, por matrícula); roda também no Node (`tests/perfil.test.js`) |
| `cripto.js` | abrir o `hub.json`, credencial no aparelho (roda também no Node, para os testes) |
| `sw.js` | cache offline **só** dos arquivos do HUB |
| `manifest.webmanifest`, `icons/` | instalação no celular (escopo `/`) |
| `tests/` | teste da criptografia com pacote de exemplo |
| `hub.json` | **gerado pelo MAPI — não editar** |

## Tela dos apps (layout A2 moderno, 1.3)

- Abas por grupo (Todos · Relatórios · Monitoramento · Outros) com a contagem; sem nenhum `grupo` no pacote, sem abas.
- **Homologação (1.6.1):** o grupo `Homologação` (definido no MAPI) **não vira aba**: aparece num **bloco à parte abaixo da lista**, com borda tracejada verde-água, título, selo
  **EM TESTE**, a frase "Estes apps estão em teste: os números podem mudar e não valem como oficiais." e a etiqueta **HML** em cada app (também nos Fixados). Só na visão "Todos"
  (ou sem abas); a contagem de "Todos" é só a produção. Quem só tem apps de homologação vê só o bloco. Uma aba a mais na barra que rola passava despercebida no celular.
- **Fixados** (estrela) são só uma preferência do aparelho: ficam no `localStorage` `hub.fix` como **códigos curtos** (por matrícula + app),
  nunca como lista legível de apps (regra do repositório: nada da lista de apps em texto aberto). Sair do HUB apaga.
- **Foto do avatar (1.5):** no menu do avatar a pessoa escolhe uma foto do aparelho; o HUB a reduz a JPEG quadrado 256 px em **base64** e guarda em `localStorage`
  `co-perfil` = `{mat, nome, foto}`, **só neste aparelho** (nada vai para o servidor nem para o GitHub). Os apps do mesmo endereço leem o registro **só se `mat` for a da
  credencial** e mostram foto e nome nas imagens que a pessoa compartilhar. Outra pessoa que entre no mesmo aparelho recomeça sem a foto. Sair do HUB apaga.
- **Tema (1.4):** a pessoa escolhe **Automático · Claro · Escuro** no menu do avatar. Preferência do **aparelho** (não da pessoa): `localStorage` `co-tema`
  (`auto` = sem a chave = segue o aparelho, como antes). `tema.js` roda no `<head>` e põe `data-tema` (`claro`/`escuro`) no `<html>`; o CSS só olha
  `:root[data-tema=escuro]` (nada de `prefers-color-scheme` solto). Os apps do mesmo endereço leem a mesma chave. Sair do HUB **não** apaga o tema. Busca ignora acento; `Ctrl+K` foca a busca no computador.
- Tabela e barra do topo valem a partir de 900 px; abaixo disso é a coluna do celular. Teste nos dois (390 e 1280 px).
