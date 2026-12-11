/* HUB dos apps — endereços de fora usados pelo HUB.
   `caixa`: a caixa de entrada na nuvem (Cloudflare Worker, versão 2.2.0 ou mais nova) que recebe os pedidos de acesso feitos aqui.
   O MAPI busca os pedidos de lá. Vazio = o botão "Solicitar acesso" não aparece. Só endereço público: nada secreto aqui. */
window.HUB_CONFIG = { caixa: 'https://gentle-band-9798.wro-1984.workers.dev' };
