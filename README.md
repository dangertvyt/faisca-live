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
| 12 sons prontos + envio dos seus sons (MP3, WAV, OGG, M4A) | Sons |
| Leitura do chat em voz alta com filtros (prefixo, palavras e usuários bloqueados, só seguidores, pontos mínimos, espera por pessoa) | Texto-para-fala |
| Metas com barra de progresso (curtidas, seguidores, diamantes, compartilhamentos, presentes, mensagens) | Metas |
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
| `DATA_DIR` | Pasta onde salvar contas, pontos e sons | `./data` |
| `EULER_API_KEY` | Chave do Euler Stream do site | vazio |
| `IDLE_DISCONNECT_MIN` | Desliga a conexão de quem fechou painel e overlays depois de X minutos | 15 |
| `MAX_SOUND_MB` | Tamanho máximo de cada som | 5 |
| `MAX_SOUNDS` | Quantos sons cada conta pode enviar | 40 |

---

## Como o streamer usa

1. Cria a conta, coloca o @ e clica em **Conectar**.
2. Em **Overlays**, copia os links e adiciona no **TikTok LIVE Studio** (Adicionar fonte → Link) ou no **OBS** (Fonte → Navegador, 1280×720).
3. Deixa a aba do painel aberta com **Áudio nesta aba** ligado (é ela que toca os sons e a voz), ou usa o overlay **Só áudio** dentro do LIVE Studio/OBS.

## Avisos

- O TikTok não tem uma forma oficial de ler eventos da live. O site usa a biblioteca aberta `tiktok-live-connector`, que pode parar de funcionar quando o TikTok muda alguma coisa. Se isso acontecer, rode `npm update tiktok-live-connector`.
- A voz do texto-para-fala vem do navegador. No Chrome e no Edge há vozes em português bem naturais.
- O Faísca Live não é afiliado ao TikTok.

## Identidade visual Creator Studio

A página inicial e o painel agora usam o tema premium em `public/css/premium.css`.
Os recursos de marca estão em `public/img/logo-premium.png` (PNG 512×512, transparente),
`public/img/logo-premium.svg` (vetor editável) e `public/img/faisca-background.webp`
(arte de fundo comprimida para web). Os overlays da transmissão não recebem o novo
fundo: continuam com sua configuração original para o OBS e o TikTok LIVE Studio.

O servidor, as dependências e as rotas de API continuam iguais. Para atualizar uma
instalação existente, preserve seu diretório de dados e as variáveis de ambiente.
