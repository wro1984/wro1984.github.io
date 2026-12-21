# HUB dos apps — wro1984.github.io

Tela inicial dos apps do Centro de Operações no celular (PWA em **React + Vite**). A pessoa entra **uma vez** (matrícula + chave)
e vê os atalhos dos apps liberados para ela. Publicado pelo GitHub Pages na **raiz** de <https://wro1984.github.io/> a partir da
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
- O código fica em `frontend/` (React 19, React Router 7, Vite). O `hub.json` publicado fica em `frontend/public/hub.json`
  e é servido em `/hub.json`.

## Regras que não podem ser quebradas

1. **Nunca editar, apagar ou "consertar" o `hub.json`.** Ele é sobrescrito pelo MAPI a cada ação de acesso.
2. **Nunca commitar dados abertos nem segredos** (listas de pessoas, chaves, tokens). O histórico do git é público.
   Para testar, use `backend/tests/fixtures/hub.json` (dados inventados).
3. **Não mudar o formato da criptografia sozinho.** `frontend/src/utils/cripto.js` precisa continuar igual ao que o MAPI gera em `hub.py`:
   - `hub.json`: `{app:"hub", v:1, gerado_em, kdf:{alg:"PBKDF2-SHA256", iter}, acessos:{id:{salt, iv, ct}}}`;
   - o HUB recusa pacote com `app` ou `v` diferentes, `alg` diferente de PBKDF2-SHA256 ou `iter` fora de 100 mil a 2 milhões;
   - `id` = SHA-256 de `"hub:" + MATRÍCULA` (maiúscula, sem espaços);
   - chave da pessoa = PBKDF2-SHA256 (`kdf.iter`, hoje 600 mil) da chave normalizada; `ct` = AES-GCM do JSON
     `{matricula, nome, perfil, apps:[{chave, nome, descricao, icone, imagem, grupo, url}]}`;
   - `imagem` é o ícone da tela inicial do app; o HUB só mostra imagem `https` do **mesmo endereço**
     (png, jpg, webp ou svg, até 300 caracteres), senão usa o emoji `icone`;
   - `grupo` (`Relatórios` ou `Monitoramento`, definido no MAPI; vazio = aba "Outros") só organiza a tela;
   - o HUB descarta qualquer app cuja `url` não seja `https://`;
   - **normalização da chave** (`normCodigo`): tira acento, mantém só `A-Z a-z 0-9`, depois maiúscula. Igual a
     `norm_codigo` do MAPI, senão ninguém entra. Não reduza a força do PBKDF2 sem decisão do TI/Segurança.
4. **O service worker (`frontend/public/sw.js`, servido em `/sw.js`) fica na raiz e só pode responder pelos arquivos do HUB.**
   Hoje isso é: a lista `CORE` (`/`, `/index.html`, `/manifest.webmanifest` e os três ícones), as rotas `/home`, `/hub`, `/help`
   e tudo em `/assets/` (bundles do Vite). Os pedidos dos outros apps passam direto, sem cache, e `/hub.json` vai sempre à rede.
   Nunca faça ele responder, guardar ou apagar algo fora do HUB, nem apagar caches que não comecem com `hub-v`:
   isso quebraria os outros apps de todo mundo. Só é registrado em produção (`import.meta.env.PROD`, em `main.jsx`).
5. **A credencial fica no IndexedDB `co-hub-acesso`** (store `cred`, chave `atual`; `CryptoKey` não extraível). Os apps do
   mesmo endereço vão usar esse banco no login único: não mude o nome nem o formato (`{id, matricula, chave, salt, desde}`)
   sem mudar os apps juntos.
6. **Sair do HUB é sair de todos os apps neste aparelho.** `sair()` (em `AuthContext.jsx`) cancela as inscrições de aviso (push) de
   todos os service workers deste endereço, apaga o IndexedDB `co-hub-acesso`, o `hub.pkg` (última lista guardada), os fixados
   (`hub.fix`) e o `co-perfil` (foto e nome do avatar). Cada app apaga os próprios dados quando abre sem acesso. O tema
   (`co-tema`) e o pedido de acesso (`hub.pedido`) **não** são apagados.
7. **Não carregar nada de fora**: sem CDNs, fontes externas, analytics. Os atalhos só aceitam endereços `https://`. A única
   chamada de saída é ao Worker da caixa (Solicitar acesso), mais o `/hub.json` do próprio site.

## Solicitar acesso

Quem ainda não tem acesso abre a tela **Solicitação de Acesso** (`/help`, `pages/Help.jsx`), pelo link "administradores do MAPI"
na tela de entrada. O pedido (matrícula, nome, e-mail, motivo) vai para a **caixa de entrada do Problemas Sistêmicos**
(Cloudflare Worker): o MAPI busca, o administrador aprova ou recusa (Comunicação → HUB dos apps → Solicitações de acesso) e
a resposta volta por `POST /status`.

- Endereço do Worker: constante `API_URL` no topo de `Help.jsx` (endereço público; **nunca** coloque chave ou token ali).
- `POST /solicitar` com `{app:"hub", matricula, nome, email, justificativa}` → `{protocolo:"HUB-…", token}`.
- `POST /status` com `{protocolo, token}` → `{status, motivo}`, com `status` = `pendente`, `aprovado`, `recusado` ou `revogado`.
  Resposta 404 = o pedido não existe mais (a tela pede nova solicitação).
- A tela consulta de novo a cada 30 s enquanto o pedido está `pendente` e a aba está visível. Cada chamada tem limite de 15 s.
- **O código de acesso nunca passa por aqui nem pela caixa**: aprovado, ele chega por e-mail. A tela só mostra a situação.
- No aparelho fica só `hub.pedido` = `{protocolo, token, matricula, em}` (nada de nome, e-mail ou motivo).
- A caixa precisa ser a versão **2.2.0 ou mais nova**: a caixa antiga ignora o `app` e abriria o pedido na fila do Problemas
  Sistêmicos. A versão antiga do HUB conferia isso (`GET /`) antes de mostrar o botão; **o HUB em React não confere mais**.
  Se publicar ou trocar o Worker, confirme a versão antes.
- Ordem para colocar no ar mudanças que afetem o protocolo: (1) publicar o Worker, (2) subir o MAPI, (3) este push.

## Antes de cada push

1. Atualize a versão com o mesmo número em `frontend/src/utils/cripto.js` (`VERSAO`, mostrada no menu da conta como "HUB x.y.z")
   e `frontend/public/sw.js` (`VERSION`, nome do cache `hub-v<versão>`). Hoje: **2.0.0**. Nenhuma conferência automática
   impede números diferentes; mantê-los iguais é convenção.
2. Arquivo novo que o HUB precisa abrir offline e não vem de `/assets/`? Inclua em `CORE` no `sw.js`. Rota nova do React? Inclua em `DO_HUB`.
3. Dentro de `frontend/`: `npm run lint` e `npm run build`. Teste no navegador em ~390 px e em 1280 px, claro e escuro
   (`npm run preview` serve o build, com o service worker ativo).
4. `git pull` antes do push (o MAPI faz commits no `hub.json`). Use merge, não force-push.
5. Os testes de `backend/tests/` ainda são da versão em JavaScript puro (esperam `cripto.js`, `tema.js`, `perfil.js`, `app.js`,
   `sw.js` e `index.html` na raiz de `backend/`) e **não rodam** neste layout. Não conte com `npm test` até serem portados.

## Testar localmente

```
cd frontend
npm install
npm run dev          # http://localhost:5173
```
O `hub.json` real do MAPI já está em `frontend/public/`. Para testar com dados inventados, copie o objeto `pacote` de
`backend/tests/fixtures/hub.json` para `frontend/public/hub.json` e entre com `A0001` / `lago-vento-pedra`.
**Não commite** o `hub.json` de teste no lugar do publicado pelo MAPI (`git checkout frontend/public/hub.json`).
No `npm run dev` o service worker não é registrado (só em produção).

## Estrutura

```
frontend/
  index.html                 meta/PWA, ícones e script inline que aplica o tema antes do React (evita piscar)
  vite.config.js, eslint.config.js, package.json
  public/                    copiado como está para a raiz do site
    hub.json                 gerado pelo MAPI — não editar
    sw.js                    cache offline só dos arquivos do HUB
    manifest.webmanifest     instalação no celular (escopo "/")
    icons/                   icon-192, icon-512, icon-maskable-512
  src/
    main.jsx                 providers (Router → Tema → Perfil → Auth) e registro do service worker
    App.jsx                  rotas: "/" → /hub, /home, /hub, /help, qualquer outra → "/"
    pages/
      Home.jsx               entrada (matrícula + chave)
      Hub.jsx                lista de apps: abas por grupo, busca, fixados, atualização
      Help.jsx               Solicitação de Acesso
    components/
      AppIcone.jsx           imagem do app, ou emoji se faltar ou falhar
      ContaMenu.jsx          menu do avatar: foto, tema, atualizar lista, sair, versão
      InstalarBanner.jsx     aviso "Instalar o HUB" (usa o hook abaixo)
      LogoHub.jsx
    context/
      AuthContext.jsx        sessão: entrar, conferir a lista, perder acesso, sair
      PerfilContext.jsx      foto e nome do avatar (`co-perfil`)
      TemaContext.jsx        tema claro/escuro (`co-tema`)
    hooks/useInstalarPWA.js  captura o `beforeinstallprompt`
    utils/
      cripto.js              abrir o hub.json, credencial no IndexedDB
      hubUtils.js            baixar o pacote, fixados, abas, aviso push
    assets/css/              index.css (base, tema, instalar), hub.css (lista), help.css (solicitação)
backend/
  tests/                     testes antigos e `fixtures/hub.json` (pacote de exemplo cifrado pelo MAPI); ver "Antes de cada push"
```

## Tela de entrada (Home)

- Matrícula + chave. Com tudo certo vai para `/hub`; já autenticado, `/home` redireciona para `/hub`.
- A chave é normalizada por `normCodigo` e a matrícula por `normMatricula` (maiúscula, sem espaços), em `cripto.js`.
- Se o `/hub.json` não baixar, o HUB usa a última lista guardada (`hub.pkg`) e mostra "sem internet · última lista guardada".
- Sem criptografia no navegador (`crypto.subtle` indisponível, por exemplo fora de https) o HUB avisa e não deixa entrar.

## Tela dos apps (Hub)

- Abas por grupo (Todos · Relatórios · Monitoramento · Outros) com a contagem; sem nenhum `grupo` no pacote, sem abas.
- **Conferência da lista:** a cada 5 minutos (`CONFERIR_MS`) com a aba visível e ao voltar para a aba depois de mais de 60 s.
  Se o acesso foi removido ou a chave trocada (`sem_acesso`), o HUB faz o mesmo que "Sair" e mostra o motivo.
- **Fixados** (estrela) são só uma preferência do aparelho: ficam no `localStorage` `hub.fix` como **códigos curtos** (por matrícula + app),
  nunca como lista legível de apps (regra do repositório: nada da lista de apps em texto aberto). Sair do HUB apaga.
- **Foto do avatar:** no menu do avatar a pessoa escolhe uma foto do aparelho (até 15 MB); o HUB a reduz a JPEG quadrado 256 px em **base64** e guarda em `localStorage`
  `co-perfil` = `{mat, nome, foto}`, **só neste aparelho** (nada vai para o servidor nem para o GitHub). Os apps do mesmo endereço leem o registro **só se `mat` for a da
  credencial** e mostram foto e nome nas imagens que a pessoa compartilhar. Outra pessoa que entre no mesmo aparelho recomeça sem a foto. Sair do HUB apaga.
- **Tema:** o menu do avatar oferece **Claro** e **Escuro**. Preferência do **aparelho** (não da pessoa): `localStorage` `co-tema`.
  Sem a chave, o tema segue o aparelho (`prefers-color-scheme`), e `definirTema('auto')` volta a isso, mas a tela não tem botão para "Automático".
  O script inline do `index.html` põe `data-tema` no `<html>` antes do React carregar e o `TemaContext` o mantém;
  o CSS só olha `:root[data-tema="escuro"]` (nada de `prefers-color-scheme` solto). Os apps do mesmo endereço leem a mesma chave.
  Sair do HUB **não** apaga o tema.
- Busca ignora acento e procura no nome, na descrição e no grupo; `Ctrl+K` (ou `Cmd+K`) foca a busca no computador.
- Barra do topo e tabela valem a partir de 900 px; abaixo disso é a coluna do celular. Teste nos dois (390 e 1280 px).