# Faísca Live V6.20 — Voz com streaming
Na fonte Voz Fish Audio do OBS, o áudio MP3 chega progressivamente em vez de aguardar toda a geração. O navegador pode começar a reprodução antes de terminar o download conforme seu buffer e o ritmo do provedor. Atualize a fonte de navegador do OBS após publicar. Overlays antigos ainda usam o fluxo anterior. O botão Testar no painel mantém a geração completa para mostrar erros da API. Cache em RAM por conta, voz e texto exato (5 minutos, até 8 MiB); não mistura mensagens/nome de espectadores nem contabiliza novamente caracteres quando reaproveita áudio. Links de reprodução são aleatórios, de uso único e expiram em 15 segundos. Fila curta descarta alertas atrasados. Mantém s3-pro-free e os limites originais; a redução do atraso depende do provedor e deve ser medida em uma live real.

# Faísca Live V6.19 — Biblioteca de vozes
Em Texto-para-fala, busque vozes públicas do Fish Audio por nome/estilo e idioma, com paginação, selecione uma voz na lista e clique em Testar. Cada conta salva a sua seleção. A chave permanece no Railway. A busca usa GET /model e pode requerer permissão models:read; a síntese permanece exclusivamente s3-pro-free, sujeita a limites de teste. Use somente vozes autorizadas. Vozes cadastradas pelo administrador continuam disponíveis. A biblioteca não consulta vozes privadas da conta central; IDs públicos são verificados antes de síntese. A atualização não requer reinstalação do Windows.

# Faísca Live V6.18 — Fish Audio (beta gratuita compartilhada)

Todas as contas podem participar voluntariamente do teste, sem restrição de administrador e sem chave individual. O modelo solicitado é exclusivamente s3-pro-free; não há fallback pago. O provedor destina este modo gratuito a testes, prototipagem e desenvolvimento, sujeito a limites de uso; não é uma licença de produção comercial. Não há chave no painel, na fonte do OBS ou no código publicado.

## Configurar no Railway
Na aba Variables, configure FISH_API_KEY com uma chave de API válida gerada no Fish Audio (não cole no chat nem no GitHub). Configure FISH_DAILY_CHARS (limite global diário de caracteres) e FISH_USER_DAILY_CHARS (limite diário por conta). Sem chave ou sem os dois limites positivos, a função permanece indisponível. Nenhuma política de cobrança ou Premium foi alterada. Escolha os limites de acordo com seu orçamento; o controle não equivale ao saldo financeiro do Fish Audio. Configure também o limite de gastos da chave diretamente no provedor, se disponível. Preserve o volume DATA_DIR e execute uma única instância de servidor para manter a contabilidade persistente. O limite reinicia à meia-noite UTC e inclui reservas antes de solicitações, inclusive solicitações com erro de retorno. Não há nova tentativa automática.

Opcional: FISH_AUDIO_VOICES, lista de vozes autorizadas no formato Nome:ID,Nome:ID (IDs de 32 hexadecimais). Cadastre vozes disponíveis e autorizadas para a sua conta; sem IDs a API usa a voz padrão, sem garantia de timbre específico. O motor usa s3-pro-free, MP3, com velocidade padrão e ajuste de volume local. Não há clonagem automática de vozes. Documentação: https://docs.fish.audio/features/text-to-speech

## Usar
1. Publique os arquivos mantendo a estrutura e os dados existentes.
2. Abra Texto-para-fala, habilite Fish Audio explicitamente, escolha voz, filtros e volume. A velocidade é fixa no modelo gratuito.
3. Copie o link Voz Fish Audio para UMA fonte de navegador do OBS. Ative Controlar áudio pelo OBS. Mantenha essa fonte ativa nas cenas; não abra o mesmo link em outros navegadores durante a live. O servidor envia uma cópia para o primeiro cliente ativo. A fala do chat e de regras sai nessa fonte exclusiva, enquanto sons e vídeos permanecem nas suas telas anteriores. O botão Testar gera voz no painel e usa a cota de teste.
4. Em Ações e eventos, marque Ativar fala nesta regra e personalize o texto. Baús, seguidores e presentes usam os gatilhos existentes. Ajuste leitura do chat ou prefixos conforme necessário. Mensagens em excesso são descartadas durante a saturação; não são geradas automaticamente se não houver cliente OBS de voz. Há espaçamento de 3 segundos por conta, máximo de 2 requisições simultâneas no servidor, e fila de reprodução de até 8 falas pendentes. Os textos selecionados para narração são enviados ao provedor.

## Validação
Testes locais simularam a API e comprovaram o envio único à fonte OBS, ausência de chave no status, limites diários, persistência, controle de concorrência, falhas conservadoras, configuração sem adesão inicial e preservação dos recursos anteriores. Não foram feitas chamadas reais ou pagas ao Fish Audio nem a validação no OBS do usuário. Ainda é necessário confirmar que a chave tem acesso ao modelo gratuito; créditos do site não são créditos da API. Se o provedor recusar o teste, não é solicitado outro modelo. Não precisa reinstalar o aplicativo Windows.

# Faísca Live V6.16 — Baús e animações

- Nova overlay independente: Overlays → Baús para abrir. Copie o link para uma fonte de navegador no OBS. Mostra o número de baús detectados aguardando o horário de abertura e o remetente; não exibe cronômetro. Recebimento, deduplicação, atualização do contador e restauração na mesma live ficam no servidor.
- O conector usa WebcastEvent.ENVELOPE e envelopeInfo (envelopeId, sendUserName, unpackAt). Sem data absoluta válida, o baú é marcado como indeterminado (+ ?), sem inventar prazo. O contador não é uma consulta ao inventário pessoal do TikTok: depende dos eventos recebidos e representa baús que ainda não chegaram ao horário de abertura. Não detecta retroativamente baús anteriores à conexão nem confirma coleta individual. A disponibilidade desses eventos varia na live real; ainda precisa de validação.
- Início → Simulador → Baú (teste 20s) gera um exemplo identificado, sem somar ao ranking nem salvar baú real. Também há gatilho Baú recebido em Nova regra, com a tela e as ações de sua preferência. A fonte de baús funciona sem criar regra.
- Inclui todas as 15 artes e 15 WebMs do pacote. Coroa, seguidor, presente, curtida, baú, sino e voz do chat possuem animações silenciosas; medalhas, troféu, moedas, diamante, raio e foguete são usados como ícones estáticos para legibilidade. Presentes de 1000 moedas ou mais usam a arte de baú como efeito visual, mas nunca entram no contador de baús. Vídeos personalizados continuam sem decoração sobreposta. Voz do chat continua desativada.
- Atualize o site no Railway preservando domínio, volume e variáveis. Não reinstale o Windows. Recarregue o painel e as overlays e crie a fonte dos baús no OBS.
- Testes automatizados de lógica passaram. Não testado em uma live/OBS reais.

# Faísca Live V6.15 — Visual dos rankings e alertas

- Inclui as nove artes PNG do pacote enviado pelo criador, com coroa dourada no Top 1, medalhas de ouro/prata/bronze, troféu, ícones de curtida, presente, seguidor e voz do chat.
- Alertas comuns de seguidores e presentes têm animações próprias com raios, anéis de luz e ícones metálicos. Respeitam cores, duração, foto/nome e a opção de movimento leve. Edits em vídeo permanecem sem os novos efeitos para não encobrir o conteúdo.
- O baú e sua overlay não foram adicionados nesta versão: aguardando a imagem e as instruções do criador. A voz do chat continua em desenvolvimento.
- Publique apenas o site no Railway. Preserve domínio, volume e variáveis. Atualize o painel e recarregue as fontes existentes do OBS. Não é necessário reinstalar o aplicativo. Testes de lógica e renderização simulada passaram; aparência final deve ser conferida no OBS.

# Faísca Live V6.14 — Rankings por transmissão

Publique a pasta faisca-live no Railway, preservando domínio, variáveis e volume de dados. Não é necessário reinstalar o aplicativo Windows V1.5. Recarregue o painel e as fontes antigas do OBS sem trocar os links.

- Ao identificar uma nova sala TikTok LIVE (roomId), o servidor zera Top Curtidas, Top Moedas, ranking de presentes, contadores da live, último apoiador e o Top Pontos da overlay. O reset é publicado para todas as fontes.
- Se cair e reconectar à mesma sala, os valores continuam. Se o servidor reiniciar, a identidade e os dados da transmissão são restaurados do volume persistente.
- Os pontos de fidelidade (saldo, níveis e comandos), jogos e metas configuradas continuam independentes. O Top Pontos da overlay mostra apenas os pontos ganhos nesta transmissão; a tabela de gestão de fidelidade continua acumulada.
- Na primeira conexão após a atualização, o ranking antigo será zerado, pois não há ID de sessão registrado nas versões anteriores. De preferência atualize entre lives. O teste real depende da identificação da sala fornecida pelo TikTok.

# Faísca Live V6.13 • Windows V1.5 beta

1. Publique a pasta faisca-live no Railway, preservando o domínio, volume de dados e variáveis.
2. Feche o aplicativo anterior. Execute o instalador V1.5 da aba Aplicativo Windows. O instalador não tem assinatura digital e precisa de internet. O pacote ZIP alternativo inclui o código-fonte e o instalador em PowerShell.
3. Em Overlays → Identidade visual, escolha um dos seis novos temas. A transparência da janela inteira (inclusive textos) começa em 16% e é salva neste PC. Use 0% para restaurar a opacidade; também há um menu pelo botão direito no rodapé. A transparência da janela não muda a das fontes do OBS.
4. O plano gratuito inclui até 7 regras, contando as 5 iniciais, e as telas 1 a 5. Regras desativadas também contam. Premium permite até 100 de cada. Os excedentes existentes não são excluídos nem pausados ao terminar a assinatura. Criar novos itens acima da cota requer Premium.
5. As versões anteriores estão documentadas abaixo. Teste o instalador e o visual no Windows antes de uma live.
# Faísca Live V6.12 — Alertas imediatos e áudio por tela

Publique o site mantendo domínio, volume e variáveis do Railway. No aplicativo Windows, use Atualizar painel. Não é necessário reinstalar.

1. Em Ações e eventos, mantenha os seguidores na Tela 1 e escolha a Tela 2 para os presentes com edit. Salve as regras. Para não ignorar seguidores próximos, deixe o intervalo de espera da regra em zero.
2. Em Overlays → Alertas por tela, crie ou renomeie telas se precisar (até 100). Deixe Incluir áudio marcado e copie o link de cada tela para uma fonte Navegador distinta no OBS. Atualize as URLs antigas e recarregue as fontes. Links antigos sem parâmetro de áudio passam a tocar som. Para silenciar, copie novamente com a opção desmarcada.
3. No OBS, ative o controle de áudio pelo OBS nas propriedades de cada fonte. Confira os medidores e a faixa da transmissão. Não use a fonte Só áudio junto. Feche abas antigas e links de teste para evitar duplicação. No navegador comum, clique na página antes de testar se houver bloqueio de reprodução automática.
4. Teste dois seguidores durante um edit. Cada novo alerta interrompe imagem e som anteriores na mesma tela, inclusive se dois presentes usarem a mesma tela. As demais telas continuam. Use arquivos com faixa de áudio e volume acima de zero. O painel não reproduz alertas automaticamente. As prévias manuais continuam disponíveis.
# Faísca Live V6.10 — Edits de alertas

Atualize o site, mantendo o mesmo volume de dados, as variáveis do Railway e o domínio. Não é necessário reinstalar o aplicativo Windows V1.4.

1. Em Sons e vídeos, envie um MP4 ou WebM e clique em Criar regra com este vídeo. Também é possível começar em Ações e eventos > Nova regra.
2. Escolha Novo seguidor ou Receber presente. Para um presente específico, selecione o nome dele; o campo vazio vale para qualquer presente. Selecione o vídeo e ative Usar vídeo como fundo para colocar a foto e o texto por cima. Sem vídeo, a foto continua disponível. Escolha Nenhuma em Imagem para esconder também o ícone do presente. Para exibir apenas o vídeo, desmarque Mostrar imagem e texto do alerta. O controle do nome remove os marcadores {nome} e {usuario}, não texto digitado manualmente.
3. Em Overlays, use Alertas para a reprodução e Presentes com edit para a lista independente. Adicione os dois links como fontes separadas no OBS/LIVE Studio. Mantenha áudio em apenas uma fonte. Recarregue fontes antigas após atualizar. A lista alterna páginas a cada 7 segundos, aceita regras com nomes separados por vírgula e mostra o mínimo de moedas quando aplicável. A lista indica regras configuradas, não considera o saldo de pontos individual, a ordem de bloqueio ou o intervalo entre disparos. Sem regras elegíveis, a lista fica transparente na transmissão.
4. Regras antigas mantêm a reprodução anterior. Edite uma regra e ative o fundo se quiser mudar. Teste na fonte Alertas com Salvar e testar antes da live. Os testes locais usam eventos simulados; valide reprodução, áudio e enquadramento no seu programa de transmissão.

# Atualização V6.9.2 — Orientação de permissões do Windows

Aba Simular teclas e Aplicativo Windows explicam o uso do mesmo nível de permissões do jogo. A preferência é executar ambos normalmente; use privilégios de administrador apenas quando necessário para um emulador já elevado. A documentação do Windows explica a restrição de entrada por nível de integridade: https://learn.microsoft.com/pt-br/windows/win32/api/winuser/nf-winuser-sendinput. O instalador V1.4 com ícone original e todas as regras permanecem sem alterações.

# Atualização V6.9.1 — Instalador EXE e Windows 1.4

O instalador EXE é o download principal do aplicativo; o ZIP da mesma versão está disponível como alternativa. A V1.4 é compatível com o site V6.9 e restaura/tenta focar a janela do jogo ao clicar em Testar última (3s). A V6.9.1 atualiza o download e as instruções do site. O EXE é um instalador x64 sem assinatura digital; compila o aplicativo localmente e baixa a dependência oficial WebView2. Não foi executado em Windows neste ambiente.

# Atualização V6.9 — Aplicativo Windows 1.3

Publique esta versão no Railway antes de instalar a V1.3. O menu Aplicativo Windows e a página inicial oferecem o ZIP, e a aba Simular teclas é integrada à janela Windows. No navegador e no aplicativo V1.2, os controles nativos da aba permanecem desativados; as regras do site continuam disponíveis. O ZIP V1.2 original permanece como opção de retorno na aba Aplicativo Windows. Feche a versão anterior e execute Instalar.cmd após extrair o novo pacote.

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
3. Deixe o áudio do painel ou do overlay Só áudio ligado para os sons dos alertas. Não use duas fontes simultaneamente.

## Avisos

- O TikTok não tem uma forma oficial de ler eventos da live. O site usa a biblioteca aberta `tiktok-live-connector`, que pode parar de funcionar quando o TikTok muda alguma coisa. Se isso acontecer, rode `npm update tiktok-live-connector`.
- A narração está temporariamente desativada; sons e vídeos permanecem disponíveis.
- O Faísca Live não é afiliado ao TikTok.

## Atualização visual — Arena Pro e overlays

- Em **Overlays → Identidade visual**, escolha Cinema, Neon, Clean ou Clássico. O modo Leve limita partículas e reduz efeitos decorativos contínuos. A configuração é salva por conta e os links anteriores continuam válidos.
- Em **Jogos → Tela**, selecione Arena Pro (ilustração semirrealista com quatro poses por canto, foto de perfil na identificação e cenário de estádio) ou Arena clássica (bonecos com a foto no rosto). A lógica de combate, power-ups, fila e pontuação não mudou.
- O overlay **Último apoiador** usa o registro do último presente válido no ranking de moedas, inclusive entre lives até o ranking ser zerado.
- A demonstração local da Arena simula golpes na prévia quando o ringue está vazio, sem enviar eventos de teste ao servidor.
- Overlays e prévias continuam usando a camada transparente do navegador. Desative o fundo da Arena para retirar o estádio e manter o ringue.
- As artes originais WebP em `public/img/arena/` foram geradas para este projeto e são carregadas localmente, sem CDN ou biblioteca gráfica nova. São sprites 2D renderizados, não modelos 3D animados em tempo real.

## Vídeos nos alertas e voz feminina natural

1. Em **Sons e vídeos → Seus vídeos**, envie um MP4 (preferencialmente H.264/AAC) ou WebM compatível com o navegador. Por padrão são 12 arquivos de até 25 MB por conta. É possível conferir o arquivo pelo player de prévia e apagá-lo quando quiser.
2. Em **Ações e eventos → Nova regra → Vídeo no overlay**, selecione o arquivo, o volume (zero silencia o vídeo) e o limite de duração de 1 a 60 segundos. Ele termina antes se o arquivo acabar. Pode ser usado sozinho ou com som e texto; a imagem padrão dá lugar ao vídeo quando configurado.
3. Clique em **Salvar e testar** ou use **Sons e vídeos → Tocar na hora**. Mantenha o overlay de **Alertas** aberto no LIVE Studio/OBS. A imagem é reproduzida nesse overlay; a faixa de áudio segue a fonte de áudio configurada (o painel ou o overlay com áudio, não os dois). Filas de áudio e de visual podem ter tempos diferentes quando muitas regras disparam juntas.
4. A narração está pausada. Textos de regras permanecem salvos.
5. No Railway, mantenha um volume persistente no caminho de `DATA_DIR` (no Docker, `/data`) para preservar os arquivos entre deploys. Os vídeos são guardados separadamente em `DATA_DIR/videos` por chave de overlay; não compartilhe a chave publicamente.

## V6 — Site sem auxiliar de teclas

A seção de instalação e vinculação do auxiliar, o download, as rotas de vinculação e a execução de teclas foram retirados do site. Regras antigas mantêm a configuração histórica de teclas inativa, para uma possível migração futura ao aplicativo Windows. Os demais gatilhos e ações continuam disponíveis.

### V6.1 — Texto de fala por regra

Em **Ações e eventos → Nova regra**, ative **Ativar texto de fala (voz feminina natural)** e escreva a frase. Use os campos dinâmicos como {nome}, {presente} ou {mensagem}. Desativar a fala preserva a frase e não desativa som, vídeo, alerta nem outras ações. A leitura geral em Texto-para-fala também precisa estar ligada. Regras antigas com frase já ficam ativadas; novas regras começam com essa opção desligada.

## V6.5 — Sem narração

A síntese de voz está desativada no painel e overlays; o servidor também bloqueia eventos de fala e remove textos de fala dos alertas. Os sons, vídeos e textos de regras continuam disponíveis. Não há novo serviço ou credencial de voz. Após publicar, recarregue o painel e os overlays.

## V6.6 — Simular teclas nas regras

Em Ações e eventos → Nova regra, ative Simular teclas e clique no teclado virtual para escolher até quatro teclas simultâneas e o tempo pressionado. Salve ou teste a prévia. A configuração é salva no servidor e o evento keyActionPreview é enviado apenas ao painel autenticado quando a regra dispara. O navegador não simula teclas do Windows, Free Fire ou emulador; a execução nativa está reservada à próxima versão desktop. Não há auxiliar, código de pareamento ou instalação extra nesta versão web. A narração permanece desativada.

## V6.7 — Login Google no Windows

O aplicativo V1.1 abre o login no navegador padrão. O callback Google continua o mesmo endereço HTTPS já configurado no Google Cloud. Depois do login, o servidor envia um código descartável ao loopback 127.0.0.1 do aplicativo e o aplicativo troca o código por uma sessão HTTPS, com desafio SHA-256, estado aleatório e validade de dois minutos. O login web normal continua disponível. Não são necessárias novas variáveis ou URLs de retorno no Google Cloud. Use uma única instância do Railway (os estados OAuth e códigos temporários ficam em memória).

## V6.8 — Salvar e testar no Windows

O teste explícito de regra gera um identificador aleatório, enviado pelo painel autenticado e devolvido apenas no evento correspondente. O Faísca Windows V1.2 reconhece o teste da própria janela e tenta focar a janela selecionada antes de enviar as teclas. Se o Windows bloquear a mudança de foco, o teste aguarda até três segundos pela janela correta. Eventos normais da live não mudam o foco.
