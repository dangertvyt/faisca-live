// Kakashi sensei interativo — reações aos eventos da live.
// A voz é um banco de falas fixas em MP3 (voz neural masculina) em
// public/audio/kakashi/. O nome de quem fez a ação vai na legenda e no
// balão, porque a narração dinâmica (TTS) do Faísca está desativada e a
// voz do aparelho é robotizada. Arquitetura pronta: para falar o nome,
// basta gerar o MP3 da fala e trocar `audio` pelo arquivo gerado.

export function kakashiDefaults() {
  return {
    enabled: false,
    reactJoin: true,      // boas-vindas com o nome de quem entrou
    reactFollow: true,    // comemoração contida
    reactGift: true,      // Chidori + agradecimento
    reactChat: true,      // responde perguntas e cumprimentos
    idleEnabled: true,    // falas de espera com o chat parado
    idleSeconds: 90,      // tempo de chat parado até ele puxar conversa
    volume: 1,
    size: 100,            // tamanho do personagem (%)
    position: 'direita',  // esquerda | centro | direita
    background: 'transparente', // transparente (overlay) | vila (palco)
    // Opção PRINCIPAL: link público do painel "Kakashi Interativo da Live"
    // (Espaço do Muse), incorporado no Faísca via iframe — o painel não é
    // refeito aqui, é o mesmo painel, junto ao site.
    panelUrl: ''
  };
}

// Link do painel da Muzi: só https, sem usuário/senha embutidos.
export function validPanelUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 500) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return '';
    return u.toString();
  } catch { return ''; }
}

// Link do painel no modo pedido: 'overlay' (transparente, ?overlay=1) ou
// 'palco' (tela cheia com a Vila da Folha, ?palco=1). '' se não há link válido.
export function panelEmbedUrl(raw, modo) {
  const valid = validPanelUrl(raw);
  if (!valid) return '';
  const u = new URL(valid);
  u.searchParams.delete('overlay');
  u.searchParams.delete('palco');
  u.searchParams.set(modo === 'palco' ? 'palco' : 'overlay', '1');
  return u.toString();
}

// Os cabeçalhos da página do painel permitem incorporação em iframe?
// Retorna '' se libera, ou o motivo do bloqueio (X-Frame-Options / CSP).
export function frameBlockReason(headers) {
  const get = name => {
    if (!headers) return '';
    if (typeof headers.get === 'function') return headers.get(name) || '';
    return headers[name] || headers[name.toLowerCase()] || '';
  };
  const xfo = String(get('x-frame-options')).trim().toLowerCase();
  if (xfo === 'deny' || xfo === 'sameorigin') return `X-Frame-Options: ${xfo}`;
  const csp = String(get('content-security-policy')).toLowerCase();
  const m = csp.match(/frame-ancestors\s+([^;]+)/);
  if (m) {
    const fontes = m[1].trim().split(/\s+/);
    if (fontes.includes("'none'") || (fontes.length === 1 && fontes[0] === "'self'"))
      return `Content-Security-Policy: frame-ancestors ${m[1].trim()}`;
  }
  return '';
}

const num = (v, min, max, fb) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
};

export function normalizeKakashi(raw) {
  const d = kakashiDefaults(), c = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: c.enabled === true,
    reactJoin: c.reactJoin !== false,
    reactFollow: c.reactFollow !== false,
    reactGift: c.reactGift !== false,
    reactChat: c.reactChat !== false,
    idleEnabled: c.idleEnabled !== false,
    idleSeconds: num(c.idleSeconds, 15, 1800, d.idleSeconds),
    volume: num(c.volume, 0, 1, d.volume),
    size: num(c.size, 40, 220, d.size),
    position: ['esquerda', 'centro', 'direita'].includes(c.position) ? c.position : d.position,
    background: c.background === 'vila' ? 'vila' : 'transparente',
    panelUrl: validPanelUrl(c.panelUrl)
  };
}

const IDLE = [
  { audio: 'espera1', caption: 'E aí, shinobi que chegou agora. Manda um oi no chat.' },
  { audio: 'espera2', caption: 'Tá quieto por aqui... Quem quer conversar com o Kakashi sensei?' },
  { audio: 'espera3', caption: 'Manda uma pergunta aí, shinobi. Eu respondo, sem pressa.' }
];

export function kakashiIdle(index) {
  const f = IDLE[Math.abs(Math.floor(index) || 0) % IDLE.length];
  return { kind: 'idle', effect: 'idle', audio: f.audio, caption: f.caption, bubble: null, user: null };
}

// Respostas prontas no estilo calmo e seco do Kakashi.
// Retorna null quando a mensagem não é pra ele (sem pergunta/cumprimento),
// pra ele não responder tudo que passa no chat.
export function kakashiAnswer(comment, nickname) {
  const text = String(comment || '').trim();
  const t = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!t || t.startsWith('!')) return null;
  const nome = nickname || 'shinobi';
  const bubble = { nickname: nome, text: text.slice(0, 160) };
  const say = (audio, caption, effect = 'talk') => ({ kind: 'chat', effect, audio, caption, bubble });

  if (/\bchidori\b/.test(t)) return say('presente', `Segura esse Chidori, ${nome}... com cuidado.`, 'chidori');
  if (/piada|engracad/.test(t)) return say('piada', `Quer uma piada, ${nome}? O Guy desafiou o relógio pra uma corrida. O relógio desistiu no aquecimento.`);
  if (/mascara|embaixo|rosto/.test(t)) return say('mascara', `O que tem embaixo da máscara, ${nome}? Outra máscara. Mistério resolvido.`);
  if (/\bguy\b|mais forte|quem ganha/.test(t)) return say('guy', `Quem é mais forte, eu ou o Guy, ${nome}? Eu. Mas não conta pra ele, ele vai querer revanche.`);
  if (/atrasad|atraso|demorou/.test(t)) return say('atrasado', `Por que eu sempre chego atrasado, ${nome}? Me perdi no caminho da vida.`);
  if (/livro|leitura|lendo/.test(t)) return say('livro', `Meu livro favorito, ${nome}? Digamos que não é pra genin.`);
  if (/^(oi|ola|eae|e ai|salve|boa noite|boa tarde|bom dia)\b/.test(t) || /\b(oi|salve)\b.*\b(kakashi|sensei)\b/.test(t))
    return say('oi', `Oi, ${nome}. Como você está hoje?`);
  const pergunta = text.includes('?') || /^(quem|qual|como|quando|onde|por ?que|o que|voce|vc|kakashi|sensei)\b/.test(t);
  const praEle = /\b(kakashi|sensei|shinobi)\b/.test(t);
  if (pergunta || praEle)
    return say('generico', `Boa pergunta, ${nome}. Um ninja de verdade observa primeiro e responde depois.`);
  return null;
}

// Monta a reação para um evento da live (join/follow/gift/chat).
// `state` guarda os cooldowns por canal: { last: {join, follow, chat}, chatByUser: Map }
export function kakashiReaction(config, ev, state, now = Date.now()) {
  const C = normalizeKakashi(config);
  if (!C.enabled || !ev?.user) return null;
  const nome = ev.user.nickname || 'shinobi';
  const user = { nickname: nome, uniqueId: ev.user.uniqueId || '', avatar: ev.user.avatar || '' };
  state.last ||= {};
  const cooled = (key, seconds) => {
    if (state.last[key] && now - state.last[key] < seconds * 1000) return true;
    state.last[key] = now;
    return false;
  };

  switch (ev.type) {
    case 'join':
      if (!C.reactJoin || cooled('join', 15)) return null;
      return { kind: 'join', effect: 'wave', audio: 'entrou', user, bubble: null,
        caption: `Oi, ${nome}. Chegou na Vila da Folha. Fica à vontade, mas sem fazer bagunça.` };
    case 'follow':
      if (!C.reactFollow || cooled('follow', 5)) return null;
      return { kind: 'follow', effect: 'celebrate', audio: 'seguiu', user, bubble: null,
        caption: `Obrigado por seguir, ${nome}. Bom trabalho.` };
    case 'gift': {
      if (!C.reactGift) return null;
      const g = ev.gift || {};
      const qtd = Math.max(1, Number(g.count) || 1);
      return { kind: 'gift', effect: 'chidori', audio: 'presente', user, bubble: null,
        caption: `Obrigado pelo presente, ${nome}. ${qtd > 1 ? qtd + 'x ' : ''}${g.name || 'presente'}, muito gentil da sua parte.` };
    }
    case 'chat': {
      if (!C.reactChat || cooled('chat', 8)) return null;
      state.chatByUser ||= new Map();
      const key = user.uniqueId || nome;
      if (now - (state.chatByUser.get(key) || 0) < 30000) return null;
      const answer = kakashiAnswer(ev.comment, nome);
      if (!answer) { delete state.last.chat; return null; }
      state.chatByUser.set(key, now);
      return { ...answer, user };
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Ponte Muzi ("Conectar a Muzi"): a Muzi gera a voz neural com o nome da
// pessoa durante a live e manda a fala pronta pro Faísca tocar no Kakashi.
// O Faísca expõe os eventos recentes pra ela ler e decidir a fala.
// ---------------------------------------------------------------------------

// Reação pedida pela Muzi -> tipo/efeito internos do widget.
export const PONTE_REACOES = {
  entrou:   { kind: 'join',     effect: 'wave' },
  seguiu:   { kind: 'follow',   effect: 'celebrate' },
  presente: { kind: 'gift',     effect: 'chidori' },
  pergunta: { kind: 'chat',     effect: 'talk' },
  espera:   { kind: 'idle',     effect: 'idle' },
  generico: { kind: 'chat',     effect: 'talk' }
};
export function ponteReacao(reacao) {
  return PONTE_REACOES[String(reacao || '').toLowerCase()] || null;
}

// Assinatura de MP3: tag ID3 ou frame MPEG (0xFF, bits de sync 111).
export function validMp3(buf) {
  if (!buf || buf.length < 100) return false;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true; // "ID3"
  return buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x06) !== 0;
}

// Evento interno da live -> evento da ponte (o que a Muzi lê no polling).
const PONTE_TIPOS = { join: 'entrou', follow: 'seguiu', gift: 'presente', chat: 'comentario', share: 'compartilhou', subscribe: 'inscrito' };
export function ponteEvento(ev, seq) {
  const tipo = PONTE_TIPOS[ev?.type];
  if (!tipo || !ev.user) return null;
  const out = {
    id: seq, tipo,
    nome: ev.user.nickname || 'shinobi',
    usuario: ev.user.uniqueId || '',
    avatar: ev.user.avatar || '',
    em: ev.t || Date.now()
  };
  if (ev.type === 'chat') out.texto = String(ev.comment || '').slice(0, 300);
  if (ev.type === 'gift' && ev.gift) out.presente = {
    nome: String(ev.gift.name || 'presente').slice(0, 60),
    quantidade: Math.max(1, Number(ev.gift.count) || 1),
    moedas: Number(ev.gift.total) || 0
  };
  return out;
}
