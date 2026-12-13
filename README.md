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
| `DATA_DIR` | Pasta onde salvar contas, pontos e sons | `./data` |
| `EULER_API_KEY` | Chave do Euler Stream do site | vazio |
| `IDLE_DISCONNECT_MIN` | Desliga a conexão de quem fechou painel e overlays depois de X minutos | 15 |
| `MAX_SOUND_MB` | Tamanho máximo de cada som | 5 |
| `MAX_SOUNDS` | Quantos sons cada conta pode enviar | 40 |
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
3. Deixa a aba do painel aberta com **Áudio nesta aba** ligado (é ela que toca os sons e a voz), ou usa o overlay **Só áudio** dentro do LIVE Studio/OBS.

## Avisos

- O TikTok não tem uma forma oficial de ler eventos da live. O site usa a biblioteca aberta `tiktok-live-connector`, que pode parar de funcionar quando o TikTok muda alguma coisa. Se isso acontecer, rode `npm update tiktok-live-connector`.
- A voz do texto-para-fala vem do navegador. No Chrome e no Edge há vozes em português bem naturais.
- O Faísca Live não é afiliado ao TikTok.

## Atualização visual — Arena Pro e overlays

- Em **Overlays → Identidade visual**, escolha Cinema, Neon, Clean ou Clássico. O modo Leve limita partículas e reduz efeitos decorativos contínuos. A configuração é salva por conta e os links anteriores continuam válidos.
- Em **Jogos → Tela**, selecione Arena Pro (ilustração semirrealista com quatro poses por canto, foto de perfil na identificação e cenário de estádio) ou Arena clássica (bonecos com a foto no rosto). A lógica de combate, power-ups, fila e pontuação não mudou.
- O overlay **Último apoiador** usa o registro do último presente válido no ranking de moedas, inclusive entre lives até o ranking ser zerado.
- A demonstração local da Arena simula golpes na prévia quando o ringue está vazio, sem enviar eventos de teste ao servidor.
- Overlays e prévias continuam usando a camada transparente do navegador. Desative o fundo da Arena para retirar o estádio e manter o ringue.
- As artes originais WebP em `public/img/arena/` foram geradas para este projeto e são carregadas localmente, sem CDN ou biblioteca gráfica nova. São sprites 2D renderizados, não modelos 3D animados em tempo real.

## Simular teclas (Faísca Teclas)

Na aba **Ações e eventos → Nova regra → Fazer**, ligue **Simular teclas**,
escolha uma tecla, o tempo pressionado (40 a 2.000 ms), as repetições (1 a 4)
e o intervalo. Funciona com os gatilhos já existentes, como seguidores, presentes e curtidas.

1. Em **Configurações → Faísca Teclas**, baixe o auxiliar Windows e extraia o ZIP.
2. Com Python 3 instalado, abra `ABRIR-FAISCA-TECLAS.cmd`. Não é necessário instalar bibliotecas.
3. Gere um código privado no painel; informe o endereço do site e o código no auxiliar.
4. Capture a janela de jogo/emulador e autorize a conexão.
5. Deixe a janela selecionada em primeiro plano. Em **Salvar e testar**, você tem 4 segundos para voltar ao jogo.

Por segurança o auxiliar não recebe o token da conta, não troca o foco,
não aceita combinações/atalhos de sistema e não envia teclas para outras janelas.
O código exclusivo pode ser revogado no painel; a fila é limitada e os comandos expiram em 4 s.
A execução depende de o jogo aceitar entradas simuladas pelo Windows (SendInput).
O auxiliar não tenta contornar proteções de jogos. Use em jogos e modos que permitam a interação.
O teste de transporte local pode ser executado com `node tests/keyboard-smoke.mjs`.
