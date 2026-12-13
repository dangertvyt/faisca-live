# ⚡ Faísca Live

Site de ferramentas para TikTok LIVE: alertas de presentes, texto-para-fala, ações e eventos, metas, timer de subathon, roleta, pontos e níveis, chat na tela, chuva de emojis, rankings e controle do OBS.

Cada pessoa cria uma conta, coloca o próprio @ do TikTok e recebe links de overlay só dela.

---

## O que tem

| Função | Onde fica no painel |
|---|---|
| Conexão automática com a live (espera você entrar ao vivo e conecta sozinho) | Início |
| Simulador de presentes, seguidores, curtidas e mensagens | Início |
| Ações e eventos: quando (presente, seguidor, compartilhar, X curtidas, comando, palavra, mensagem, inscrição, entrada) → faça (som, alerta na tela, fala, roleta, timer, OBS, webhook) | Ações e eventos |
| 12 sons prontos + envio de sons (MP3, WAV, OGG, M4A) e vídeos (MP4, WebM) | Sons e vídeos |
| Leitura do chat em voz alta com filtros (prefixo, palavras e usuários bloqueados, só seguidores, pontos mínimos, espera por pessoa) | Texto-para-fala |
| Metas com barra de progresso (curtidas, seguidores, moedas, compartilhamentos, presentes, mensagens) | Metas |
| Top curtidas: ranking de quem mais curtiu, salvo entre as lives, com overlay animado | Top curtidas |
| Top moedas: ranking de quem mais mandou moedas em presentes, salvo entre as lives, com overlay animado | Top moedas |
| Batalha de presentes: dois presentes disputam, quem chegar primeiro na meta vence a rodada | Batalha |
| Fotos oficiais dos presentes do TikTok: o site guarda a foto de cada presente que chega em qualquer live conectada (arquivo `presentes.json` no volume) e usa em todo lugar | Ações e eventos |
| Arena: jogo de boxe com a foto de quem entra, rounds, nocaute em câmera lenta, torcida 1/2 e power-ups por presente | Jogos |
| Timer de subathon que ganha tempo com presentes, seguidores, compartilhamentos, inscrições e curtidas | Timer |
| Roleta com opções, cores e chances | Roleta |
| Pontos e níveis para os espectadores, comando `!pontos` e ranking | Pontos |
| Overlays: alertas, chat, metas, timer, roleta, emojis, ranking de presentes, ranking de pontos, contadores e “só áudio” | Overlays |
| Troca de cena e mostrar/esconder fonte no OBS | Configurações + regras |
| Webhooks para ligar com Streamer.bot, IFTTT, plugins de jogos etc. | Regras |

**O que ficou de fora** (precisa de programa instalado no PC ou de contas de outros serviços): pedidos de música do Spotify, plugins de Minecraft/GTA/Roblox, Voicemod, Stream Deck, simular teclas no PC, robô que responde no chat e vozes de IA pagas. Os webhooks servem de ponte para vários desses.

---

## Testar no seu computador

1. Instale o **Node.js 20 ou mais novo**: https://nodejs.org
2. Abra a pasta do projeto no terminal e rode:
   ```
   npm install
   npm start
   ```
3. Abra **http://localhost:3000**, crie uma conta e use o simulador.

---

## Colocar o site no ar (para todo mundo usar)

O site precisa de um servidor que fique ligado o tempo todo, porque é ele que fica conectado nas lives. Hospedagem só de arquivos (tipo GitHub Pages) **não funciona**.

### Passo 1: subir o código no GitHub
1. Crie uma conta em https://github.com e clique em **New repository**. Nome: `faisca-live`. Deixe como **Private** se não quiser que outros vejam o código. Clique em **Create repository**.
2. Na página do repositório, clique em **uploading an existing file**.
3. Descompacte o zip no computador, abra a pasta `faisca-live`, selecione **tudo que está dentro dela** e arraste para a página. Clique em **Commit changes**.

### Passo 2: colocar no ar pelo Railway
1. Entre em https://railway.com com a sua conta do GitHub.
2. **New Project** → **Deploy from GitHub repo** → escolha `faisca-live`. Ele monta tudo sozinho (usa o `Dockerfile` e o `railway.json`).
3. No serviço, clique com o botão direito (ou em **+ Create**) → **Volume**, e monte em **`/data`**. Sem isso, as contas somem quando o site reinicia.
4. Em **Variables**, adicione `EULER_API_KEY` com a sua chave (veja abaixo).
5. Em **Settings → Networking**, clique em **Generate Domain**. Esse é o link do seu site.

Toda vez que você mudar algo no GitHub, o Railway atualiza o site sozinho.

> O GitHub Pages não serve para este site: ele só hospeda páginas paradas, e o Faísca precisa de um servidor ligado para ficar conectado nas lives. O GitHub guarda o código e o Railway roda o site.

### Opção VPS (Hostinger, Contabo, DigitalOcean…)
```
docker build -t faisca-live .
docker run -d --name faisca -p 80:3000 -v faisca-dados:/data -e EULER_API_KEY=suachave --restart unless-stopped faisca-live
```
Coloque um domínio com HTTPS na frente (Cloudflare ou Caddy).

---

## Chave Euler Stream (importante com muitos usuários)

A conexão com as lives passa por um serviço chamado Euler Stream, que assina os pedidos ao TikTok. Sem chave, há um limite baixo de conexões e o site começa a mostrar “limite atingido”. Crie uma chave em https://www.eulerstream.com e coloque na variável `EULER_API_KEY`. Quanto mais gente usando ao mesmo tempo, maior o plano que você vai precisar. Cada usuário também pode colocar a própria chave em Configurações.

## Variáveis de ambiente

| Variável | Para quê | Padrão |
|---|---|---|
| `PORT` | Porta do servidor | 3000 |
| `DATA_DIR` | Pasta onde salvar contas, pontos, sons e vídeos | `./data` |
| `EULER_API_KEY` | Chave do Euler Stream do site | vazio |
| `IDLE_DISCONNECT_MIN` | Desliga a conexão de quem fechou painel e overlays depois de X minutos | 15 |
| `MAX_SOUND_MB` | Tamanho máximo de cada som | 5 |
| `MAX_SOUNDS` | Quantos sons cada conta pode enviar | 40 |
| `MAX_VIDEO_MB` | Tamanho máximo de cada vídeo (1–100 MB) | 25 |
| `MAX_VIDEOS` | Quantos vídeos cada conta pode enviar (1–50) | 12 |
| `CONTACT_EMAIL` | E-mail de contato mostrado nos Termos e na Privacidade | vazio |
| `APP_URL` | Endereço público do site, com https (ex.: https://faisca.up.railway.app). Necessário pro Mercado Pago avisar os pagamentos | vazio |
| `MP_ACCESS_TOKEN` | Access Token do Mercado Pago (Credenciais de produção = cobrança real; de teste = sem cobrança) | vazio |
| `MP_WEBHOOK_SECRET` | Assinatura secreta das notificações (Webhooks) do Mercado Pago | vazio |
| `ADMIN_LOGINS` | Usuários do Faísca que têm Premium liberado sempre (o dono do site), separados por vírgula | vazio |
| (painel de admin) | A conta em `ADMIN_LOGINS` ganha a aba Administração: vendas, cupons de desconto, códigos de Premium grátis pra parceiros, afiliados (comissão paga por Pix, marcada no painel) e Premium manual | — |
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth do Google (Aplicativo da Web). Com ele e o de baixo, aparece o botão "Entrar com o Google" | vazio |
| `GOOGLE_CLIENT_SECRET` | Chave secreta desse mesmo cliente OAuth. URI de redirecionamento: `https://SEU-SITE/auth/google/callback` | vazio |

---

## Como o streamer usa

1. Cria a conta, coloca o @ e clica em **Conectar**.
2. Em **Overlays**, copia os links e adiciona no **TikTok LIVE Studio** (Adicionar fonte → Link) ou no **OBS** (Fonte → Navegador, 1280×720).
3. Deixa a aba do painel aberta com **Áudio nesta aba** ligado (é ela que toca os sons e a voz), Capture o som do Chrome ou do desktop no OBS/LIVE Studio. O overlay **Só áudio** também reproduz o áudio do Google Cloud; não use duas fontes de áudio simultaneamente.

## Avisos

- O TikTok não tem uma forma oficial de ler eventos da live. O site usa a biblioteca aberta `tiktok-live-connector`, que pode parar de funcionar quando o TikTok muda alguma coisa. Se isso acontecer, rode `npm update tiktok-live-connector`.
- O texto-para-fala usa exclusivamente a voz feminina Google Cloud Neural2-A. É necessário configurar a conta de serviço no Railway. Se indisponível, não será usada outra voz.
- O Faísca Live não é afiliado ao TikTok.

## Atualização visual — Arena Pro e overlays

- Em **Overlays → Identidade visual**, escolha Cinema, Neon, Clean ou Clássico. O modo Leve limita partículas e reduz efeitos decorativos contínuos. A configuração é salva por conta e os links anteriores continuam válidos.
- Em **Jogos → Tela**, selecione Arena Pro (ilustração semirrealista com quatro poses por canto, foto de perfil na identificação e cenário de estádio) ou Arena clássica (bonecos com a foto no rosto). A lógica de combate, power-ups, fila e pontuação não mudou.
- O overlay **Último apoiador** usa o registro do último presente válido no ranking de moedas, inclusive entre lives até o ranking ser zerado.
- A demonstração local da Arena simula golpes na prévia quando o ringue está vazio, sem enviar eventos de teste ao servidor.
- Overlays e prévias continuam usando a camada transparente do navegador. Desative o fundo da Arena para retirar o estádio e manter o ringue.
- As artes originais WebP em `public/img/arena/` foram geradas para este projeto e são carregadas localmente, sem CDN ou biblioteca gráfica nova. São sprites 2D renderizados, não modelos 3D animados em tempo real.

## Vídeos nos alertas e voz exclusiva do Google

1. Em **Sons e vídeos → Seus vídeos**, envie um MP4 (preferencialmente H.264/AAC) ou WebM compatível com o navegador. Por padrão são 12 arquivos de até 25 MB por conta. É possível conferir o arquivo pelo player de prévia e apagá-lo quando quiser.
2. Em **Ações e eventos → Nova regra → Vídeo no overlay**, selecione o arquivo, o volume (zero silencia o vídeo) e o limite de duração de 1 a 60 segundos. Ele termina antes se o arquivo acabar. Pode ser usado sozinho ou com som e texto; a imagem padrão dá lugar ao vídeo quando configurado.
3. Clique em **Salvar e testar** ou use **Sons e vídeos → Tocar na hora**. Mantenha o overlay de **Alertas** aberto no LIVE Studio/OBS. A imagem é reproduzida nesse overlay; a faixa de áudio segue a fonte de áudio configurada (o painel ou o overlay com áudio, não os dois). Filas de áudio e de visual podem ter tempos diferentes quando muitas regras disparam juntas.
4. Em **Texto-para-fala**, a única voz aceita é Google português do Brasil, sem alternativa automática. O mesmo motor lê o chat, as regras, as ações de jogos e a fala manual. Teste pelo botão **Testar**; **Falar na live** envia a frase às fontes com áudio habilitado. A disponibilidade depende das credenciais Google Cloud, da conexão e da captura de áudio.
5. No Railway, mantenha um volume persistente no caminho de `DATA_DIR` (no Docker, `/data`) para preservar os arquivos entre deploys. Os vídeos são guardados separadamente em `DATA_DIR/videos` por chave de overlay; não compartilhe a chave publicamente.

## V6 — Site sem auxiliar de teclas

A seção de instalação e vinculação do auxiliar, o download, as rotas de vinculação e a execução de teclas foram retirados do site. Regras antigas mantêm a configuração histórica de teclas inativa, para uma possível migração futura ao aplicativo Windows. Os demais gatilhos e ações continuam disponíveis.

### V6.1 — Texto de fala por regra

Em **Ações e eventos → Nova regra**, ative **Ativar texto de fala (voz do Google)** e escreva a frase. Use os campos dinâmicos como {nome}, {presente} ou {mensagem}. Desativar a fala preserva a frase e não desativa som, vídeo, alerta nem outras ações. A leitura geral em Texto-para-fala também precisa estar ligada. Regras antigas com frase já ficam ativadas; novas regras começam com essa opção desligada.

## V6.2 — Voz feminina fixa do Google Cloud

A voz do navegador foi removida integralmente. Chat, regras, eventos e fala manual pedem MP3 ao servidor, que usa exclusivamente o modelo feminino **pt-BR-Neural2-A**. O tom é fixo e neutro, sem fallback. Não é uma garantia de timbre idêntico ao Google Tradutor.

**Configuração necessária no Railway:**

1. No Google Cloud, habilite a API Cloud Text-to-Speech e configure o faturamento do projeto conforme exigido pelo Google. A API tem franquia e pode cobrar se excedida. Nenhuma conta ou cobrança foi ativada por esta versão.
2. Crie uma conta de serviço com permissões necessárias para usar Cloud Text-to-Speech no projeto; gere uma chave JSON se sua política permitir. Nunca publique o JSON no GitHub nem compartilhe o segredo.
3. Na aba Variables do Railway, crie `GOOGLE_TTS_SERVICE_ACCOUNT_JSON` e cole o conteúdo integral do arquivo JSON como valor privado.
4. Opcionalmente, defina `GOOGLE_TTS_DAILY_CHARS` (padrão 25000 caracteres/dia por servidor, limitado a 1 milhão). O limite é salvo em DATA_DIR; mantenha volume persistente. A cobrança real depende do projeto e da franquia compartilhada; o limite não é garantia de ausência de cobrança.
5. Faça redeploy e recarregue o painel e todas as fontes do OBS/LIVE Studio para descartar scripts antigos. Abra Texto-para-fala e clique em Testar. Se o Google não estiver configurado ou falhar, não haverá fala. Sons e vídeos enviados continuam inalterados.

Documentação oficial: https://cloud.google.com/text-to-speech/docs/authentication e https://cloud.google.com/text-to-speech/pricing
