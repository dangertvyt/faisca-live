# Kakashi sensei no Faísca Live

## Só o Kakashi Interativo (painel da Muzi)

O painel **"Kakashi Interativo da Live"** que já existe no Muse (Espaço
`naruto-interativo-da-live`) **não é refeito aqui**: ele é incorporado ao
Faísca pelo link público, do jeitinho que ele é, junto ao site. Não existe
outro Kakashi na interface: nada de personagem desenhado, prévia simples ou
botões de teste.

Na aba **Kakashi sensei** do painel só tem:

1. **⭐ Kakashi Interativo (painel da Muzi)** — o link conhecido já vem
   preenchido; confira (se o painel mudou, sincronize pelo compartilhar no
   Muse e cole o link atual), clique em **Salvar link do painel** e confira
   a **prévia incorporada**. Depois copie o link de **overlay** (transparente)
   ou de **palco** (tela cheia com a Vila da Folha) pro TikTok LIVE Studio
   (Adicionar fonte → Link) ou OBS (Fonte → Navegador, 1080×1920).
   Se a prévia ficar em branco (página que bloqueia incorporação), a mesma
   seção tem os **links diretos** do painel pra usar como fonte.
2. **🤝 Conectar a Muzi** — status e código de conexão pra Muzi acompanhar a
   live e falar pelo painel com a voz neural.

Links do overlay:

- **Overlay transparente**: `/overlay?k=<chave>&w=kakashi-painel` — incorpora
  o painel repassando `?overlay=1`.
- **Palco tela cheia**: `/overlay?k=<chave>&w=kakashi-painel&modo=palco` —
  repassa `?palco=1`.
- **Link antigo** `w=kakashi` (com ou sem `&bg=vila`) também incorpora o
  painel salvo — `bg=vila` vira palco. Nenhum link mostra personagem
  desenhado.

O link do painel fica salvo na configuração da conta (`kakashi.panelUrl`,
só `https` é aceito). Sem link salvo, o overlay fica vazio/transparente
(não quebra a live) e o aviso aparece só na prévia do painel. Não espalhe o
link do painel: quem tiver ele pode mexer no palco.

Endpoints: `POST /api/kakashi/painel` `{ url }` (autenticado; 400 se o link
não for https válido; vazio remove) e `POST /api/kakashi/painel/verificar`
checagem de incorporação (só domínio `muse.ai`).

## Conectar a Muzi (ponte de voz)

A seção **Conectar a Muzi** gera um código de conexão (mostrado uma única
vez; no servidor fica só o hash SHA-256 na conta). O dono copia o código e
manda pra Muzi no chat; com ele, a Muzi acompanha a live de fora:

- `POST /api/kakashi/ponte/ping` — sinal de vida (status vira "Conectada"
  por 90s a cada sinal/fala/polling).
- `GET /api/kakashi/ponte/eventos?desde=<cursor>` — eventos recentes da
  conta (entrou, seguiu, presente, comentario, compartilhou, inscrito) com
  nome, usuário, avatar, texto/presente e timestamp; buffer em memória dos
  últimos 200, com cursor pra polling.
- `POST /api/kakashi/ponte/fala` — `{ texto (≤300), nome?, reacao?,
  pergunta?, avatar?, eventoId?, audioBase64? (MP3 ≤2 MB, assinatura
  conferida) }`.

Autenticação pelo header `x-ponte-token: <código>` (ou
`Authorization: Bearer <código>`), vinculado à conta que gerou o código.
Alternativa pelo ambiente: `KAKASHI_BRIDGE_TOKEN` + `KAKASHI_BRIDGE_USER`.
Sem código e sem env, os endpoints respondem 404; código errado, 401.
O botão **Desconectar** revoga o código na hora.

O backend de reações/eventos (`kakashi.js`, falas fixas em
`public/audio/kakashi/`) continua existindo por baixo, sem interface
própria: ele alimenta a ponte e não aparece em tela nenhuma.

## Deploy no Railway

Nada muda: mesmo projeto Node, nenhuma variável nova obrigatória. Suba esta
pasta no lugar da atual e abra a aba **Kakashi sensei**.

## Arquivos

- `kakashi.js` — configuração, validação do link do painel, reações/eventos
  do backend e ponte.
- `server.js` — endpoints do painel (`/api/kakashi/painel*`) e da ponte
  (`/api/kakashi/ponte/*`).
- `public/overlay.html` — widget `w=kakashi-painel` incorporando o painel;
  `w=kakashi` antigo cai no mesmo widget.
- `public/painel.html` + `public/js/painel.js` — aba Kakashi sensei só com
  o painel incorporado e Conectar a Muzi.
- `tests/kakashi-painel-smoke.mjs` — garante que a interface é só o painel
  e que o link antigo incorpora o painel.
- `tests/kakashi-smoke.mjs` / `tests/ponte-smoke.mjs` — backend e ponte.

## Limitações honestas

- Se a página do painel bloquear incorporação (iframe), a prévia fica em
  branco e o Faísca avisa ao salvar; nesse caso use o link direto do painel
  como fonte no OBS/LIVE Studio — mesmo painel, sem passar pelo Faísca.
- A voz com nome depende da Muzi conectada acompanhando a live.
