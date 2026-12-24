# Kakashi sensei no Faísca Live

Personagem interativo que reage sozinho aos eventos que o Faísca já lê da
live do TikTok, chamando o público de shinobi, com o nome da pessoa
automático (nada de digitar na mão).

## O que ele faz

- **Entrou na live** → boas-vindas com o nome, acenando.
- **Seguiu** → comemoração contida (pulinhos + brilhos), agradecendo pelo nome.
- **Presente** → Chidori com raios na mão + agradecimento com nome e presente.
- **Pergunta no chat** → balão com a pergunta e resposta no estilo calmo e
  seco do Kakashi (piada, máscara, Guy, atraso, livro, Chidori, cumprimento
  e resposta genérica pra outras perguntas). Conversa comum e comandos
  (`!pontos` etc.) ele ignora.
- **Chat parado** → falas de espera puxando conversa (tempo configurável).

Cooldowns evitam flood: boas-vindas no máx. 1 a cada 15s, seguidor 1 a cada
5s, resposta de chat 1 a cada 8s (e 30s por pessoa). No overlay as falas
entram numa fila e tocam uma de cada vez.

## Voz

Banco de falas fixas em MP3 com voz neural masculina em
`public/audio/kakashi/` (entrou, seguiu, presente, oi, espera1–3, piada,
mascara, guy, atrasado, livro, generico). Sem a Muzi conectada, o nome da
pessoa vai na legenda e no balão, porque a narração dinâmica do Faísca está
desativada e a voz do aparelho é robotizada. Com a Muzi conectada (abaixo),
ela gera a voz neural falando o nome e manda a fala pronta pro Kakashi.

## Como usar

1. No painel, abra a aba **Kakashi sensei** e ligue **"Ligar o Kakashi na
   live"** (vem desligado por padrão). Ajuste reações, volume, tamanho,
   posição e fundo (transparente ou Vila da Folha).
2. Copie o **link do Kakashi** na mesma aba (também aparece em Overlays) e
   adicione como fonte: TikTok LIVE Studio → Adicionar fonte → Link; OBS →
   Fonte → Navegador (sugestão 1080×1920 na vertical). Há um segundo link de
   palco com a Vila da Folha (`&bg=vila`).
3. Use os botões **Testar agora** com o overlay aberto pra conferir cada
   reação antes da live (funcionam mesmo com ele desligado). O simulador do
   painel também dispara as reações, porque usa os mesmos eventos.

## Conectar a Muzi (ponte de voz)

Na aba **Kakashi sensei** do painel, a seção **Conectar a Muzi** gera um
código de conexão (mostrado uma única vez; no servidor fica só o hash
SHA-256 na conta). O dono copia o código e manda pra Muzi no chat; com ele,
a Muzi acompanha a live de fora:

- `POST /api/kakashi/ponte/ping` — sinal de vida (status vira "Conectada"
  por 90s a cada sinal/fala/polling).
- `GET /api/kakashi/ponte/eventos?desde=<cursor>` — eventos recentes da
  conta (entrou, seguiu, presente, comentario, compartilhou, inscrito) com
  nome, usuário, avatar, texto/presente e timestamp; buffer em memória dos
  últimos 200, com cursor pra polling.
- `POST /api/kakashi/ponte/fala` — `{ texto (≤300), nome?, reacao?
  (entrou|seguiu|presente|pergunta|espera|generico), pergunta?, avatar?,
  eventoId?, audioBase64? (MP3 ≤2 MB, assinatura conferida) }`. A fala entra
  com prioridade na fila do overlay e suprime a fala fixa correspondente
  ainda na fila.

Autenticação pelo header `x-ponte-token: <código>` (ou
`Authorization: Bearer <código>`). O código é vinculado à conta que o gerou
no painel. Alternativa pelo ambiente: `KAKASHI_BRIDGE_TOKEN` +
`KAKASHI_BRIDGE_USER` (login da conta no Faísca). Sem código gerado e sem
env, os endpoints da ponte respondem 404 (desligada); código errado, 401.
Há rate limit simples (falas, polling e tentativas erradas).

Com a Muzi conectada, a fala fixa de cada evento espera até
`KAKASHI_BRIDGE_HOLD_MS` (padrão 6000; 0 desliga) pela fala dela antes de
tocar — assim não fala duas vezes o mesmo evento. Se ela não mandar, a fixa
toca como sempre. O botão **Desconectar** revoga o código na hora; gerar um
novo código também mata o anterior. O painel mostra status
Conectada/aguardando/desconectada, último sinal e última fala, sem nunca
mostrar o código de novo.

## Deploy no Railway

Nada muda: é o mesmo projeto Node. Suba esta pasta no lugar da atual
(`npm start` / Dockerfile / `railway.json` como já estavam) e o Kakashi já
vem junto. As contas existentes ganham a configuração nova com ele desligado;
ninguém é afetado até ligar na aba dele. Variáveis de ambiente: as mesmas de
sempre (veja `.env.example`); nenhuma nova é obrigatória — a Muzi conecta
pelo código gerado no painel. As opcionais da ponte
(`KAKASHI_BRIDGE_TOKEN`, `KAKASHI_BRIDGE_USER`, `KAKASHI_BRIDGE_HOLD_MS`)
estão documentadas no `.env.example`.

## Arquivos

- `kakashi.js` — reações, respostas, cooldowns e configuração (novo).
- `server.js` — liga o Kakashi aos eventos, fala de espera no `tick`, rota
  `POST /api/kakashi/test` (autenticada) pros botões de teste e os endpoints
  da ponte Muzi (`/api/kakashi/ponte/*`).
- `public/overlay.html` — widget `w=kakashi`: personagem em SVG (cabelo
  prateado, máscara, bandana inclinada, colete de jounin), balão, legenda,
  Chidori, fila de falas e palco Vila da Folha.
- `public/painel.html` + `public/js/painel.js` — aba Kakashi sensei,
  links e botões de teste.
- `public/js/audio.js` — `playSound` aceita caminho local (`/audio/...`).
- `public/audio/kakashi/*.mp3` — falas fixas.
- `tests/kakashi-smoke.mjs` — teste das reações (rode com
  `node tests/kakashi-smoke.mjs`).
- `tests/ponte-smoke.mjs` — teste da ponte Muzi (reações, eventos, MP3 e
  integração no servidor/painel/overlay).

## Limitações honestas

- Sem a Muzi conectada, o nome vai na legenda, não na voz (ver "Voz").
  Com ela conectada, a voz fala o nome, mas depende dela acompanhando a
  live; se ela sair, o Kakashi volta pras falas prontas sozinho.
- Respostas de chat são prontas por padrão de pergunta, não IA: pergunta
  fora dos padrões recebe a resposta genérica dele.
- Quem sai da live não gera reação (o TikTok não manda esse evento de forma
  confiável); o `saiu.mp3` ficou no banco pra uso futuro.
- A fala de espera só roda com a live conectada (`conectado`), pra não
  falar sozinho com o overlay aberto fora de live.
