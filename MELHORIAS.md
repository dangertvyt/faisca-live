# Faísca Live — análise e próximas evoluções

## Entregue nesta versão
- Arena Pro com personagens originais semirrealistas em 4 poses por equipe, estádio em WebP, HUD e identificação por avatar. O usuário pode retornar à Arena Clássica.
- Temas Cinema, Neon, Clean e Clássico nos overlays, preservando as cores de cada meta, alerta e batalha.
- Modo Leve para limitar confetes e reduzir efeitos contínuos. É uma redução de custo visual, não uma promessa de FPS.
- Overlay de último apoiador com foto, nome e moedas do último presente registrado no ranking de moedas (persistente até zerar esse ranking).
- Prévia local de luta e ajustes de tamanho para fontes verticais. Prévia fora da aba ativa é descarregada.
- Sem alterações na mecânica de combate, API de pagamento, autenticação, cupons, afiliados ou acervo de presentes.

## Próximas prioridades (propostas, não implementadas)
1. **Editor de overlays**: posicionamento, zoom, cor, fonte, bordas, escala, exportação/importação e configuração independente para cada widget; prévias 16:9 e 9:16.
2. **Jogos**: seletor de arenas e skins, corrida da torcida, cabo de guerra, boss cooperativo e batalha de equipes com regras transparentes de participação.
3. **Engajamento**: tela de agradecimentos, sequência de presentes, últimos seguidores, metas diárias, missões e recompensas por pontos.
4. **Operação**: painel central de simulação por evento e diagnóstico de conexão com histórico, exportação de configuração e backup restaurável.
5. **Escalabilidade**: contas e dados atualmente em JSON no volume; migrar para banco transacional antes de escalar para vários servidores. Separar módulos de autenticação, eventos, pagamentos, catálogo e administração.
6. **Segurança/confiabilidade**: validar a configuração de entrada com esquema, revisar destinos dos webhooks, restringir o conteúdo enviado a links de overlay ao mínimo necessário, adicionar testes de concorrência, recuperação após falha e idempotência de vendas/comissões. Não publicar tokens/chaves no repositório. Manter backups do volume /data e monitorar os limites do provedor de eventos do TikTok.

## Testes e limites
- Execute `node tests/visual-smoke.mjs` na raiz: testa a sintaxe JS inline, existência e formato das artes, seleção de tema, último apoiador e funções básicas do motor de luta.
- O teste automatizado usa dados simulados. O ambiente de edição não tinha todas as dependências npm instaladas nem um executável de navegador funcional; por isso a integração real e o enquadramento renderizado em OBS/LIVE Studio precisam ser validados após a instalação. As artes são sprites 2D de 4 poses, e não modelos 3D animados em tempo real; a luva gigante na Arena Pro é sinalizada visualmente por brilho e pelo HUD, enquanto o efeito de combate continua o original.
- Para instalar localmente: `npm ci` e `npm start`. Não altere nem apague o volume persistente de produção.
