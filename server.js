// Faísca Live — servidor (site multiusuário)
// Cada conta tem seu próprio canal: conexão com a live, configurações, pontos, timer e roleta.

import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { TikTokLiveConnection, WebcastEvent, ControlEvent, fetchRoomGiftsFromEulerRoute } from 'tiktok-live-connector';
import { Arena, arenaDefaults, ARENA_EFFECTS, ARENA_PRESETS } from './arena.js';
import { parseDesktopGoogle, desktopRedirect, DesktopGoogleCodes } from './desktop-google.js';
import { normalizeKeyAction } from './key-actions.js';
import { editGifts } from './edits.js';
import { kakashiDefaults, normalizeKakashi, kakashiReaction, kakashiIdle, ponteReacao, ponteEvento, validMp3, validPanelUrl, panelEmbedUrl, frameBlockReason } from './kakashi.js';
import { TTS_VOICE, safeVideoName, validVideoName, validVideoHeader, normalizeVideoAction } from './video.js';
import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const CHANNELS_DIR = path.join(DATA_DIR, 'canais');
const SOUNDS_ROOT = path.join(DATA_DIR, 'sons');
const VIDEOS_ROOT = path.join(DATA_DIR, 'videos');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const SITE_EULER_KEY = process.env.EULER_API_KEY || '';      // chave Euler Stream do site (recomendado)
const IDLE_DISCONNECT_MIN = Number(process.env.IDLE_DISCONNECT_MIN || 15);
const MAX_SOUND_MB = Number(process.env.MAX_SOUND_MB || 5);
const MAX_SOUNDS = Number(process.env.MAX_SOUNDS || 40);
const MAX_VIDEO_MB = Math.max(1, Math.min(100, Number(process.env.MAX_VIDEO_MB) || 25));
const MAX_VIDEOS = Math.max(1, Math.min(50, Math.floor(Number(process.env.MAX_VIDEOS) || 12)));
// Ponte Muzi ("Conectar a Muzi"): o caminho normal é gerar o código de conexão
// na aba Kakashi do painel (token guardado só como hash na conta). Como
// alternativa, KAKASHI_BRIDGE_TOKEN + KAKASHI_BRIDGE_USER (login da conta no
// Faísca) ligam a ponte direto pelo ambiente. Sem código e sem env: desligada.
const BRIDGE_ENV_TOKEN = process.env.KAKASHI_BRIDGE_TOKEN || '';
const BRIDGE_ENV_USER = String(process.env.KAKASHI_BRIDGE_USER || '').trim().toLowerCase();
// Com a Muzi conectada, a fala fixa espera esse tempo pela fala dela (com o
// nome na voz) antes de tocar; 0 desliga a espera.
const BRIDGE_HOLD_MS = Math.max(0, Math.min(30000, Number(process.env.KAKASHI_BRIDGE_HOLD_MS ?? 6000) || 0));
const BRIDGE_ONLINE_MS = 90000; // último sinal da Muzi até 90s = "Conectada"
const bridgeState = new Map(); // id da conta -> { lastSeenAt, lastFala } (memória)
const bridgeHash = token => crypto.createHash('sha256').update(String(token)).digest('hex');

// ---------------------------------------------------------------------------
// Premium (Mercado Pago Checkout Pro)
// ---------------------------------------------------------------------------
const PLANS = {
  semanal: { name: 'Premium Semanal', price: 24.90, days: 7 },
  mensal:  { name: 'Premium Mensal',  price: 49.90, days: 30 },
  anual:   { name: 'Premium Anual',   price: 99.90, days: 365 }
};
const PREMIUM_FEATURES = ['arena', 'battle']; // o que só o Premium libera
const MP_TOKEN = process.env.MP_ACCESS_TOKEN || '';
const MP_SIGNING_KEY = process.env.MP_WEBHOOK_SECRET || '';
const ADMIN_LOGINS = new Set(String(process.env.ADMIN_LOGINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
const configuredAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
const publicAppUrl = Boolean(configuredAppUrl && /^https:\/\//i.test(configuredAppUrl) && !/^https:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/i.test(configuredAppUrl));
const mpClient = MP_TOKEN ? new MercadoPagoConfig({ accessToken: MP_TOKEN, options: { timeout: 10000 } }) : null;

fs.mkdirSync(CHANNELS_DIR, { recursive: true });
fs.mkdirSync(SOUNDS_ROOT, { recursive: true });
fs.mkdirSync(VIDEOS_ROOT, { recursive: true });

const uid = (n = 8) => crypto.randomBytes(n).toString('base64url').slice(0, n + 2);
const noEmoji = s => String(s || '').replace(/\p{Extended_Pictographic}/gu, '').trim();

// ---------------------------------------------------------------------------
// Configuração padrão de um canal
// ---------------------------------------------------------------------------
function defaultConfig() {
  return {
    v: 6,
    alertScreens: Array(5).fill(''),
    visual: { theme: 'cinema', motion: 'normal' },
    username: '',
    signApiKey: '',
    tts: {
      enabled: true, mode: 'all', prefix: '!', template: '{nome} disse: {mensagem}',
      voice: TTS_VOICE, rate: 1, pitch: 1, volume: 1, maxLength: 150, readName: true,
      skipLinks: true, skipCommands: true, minPoints: 0, cooldownPerUser: 0,
      blockedWords: [], blockedUsers: [], readEvents: true, onlyFollowers: false
    },
    rules: [
      rule('Novo seguidor', { type: 'follow' }, 'preset:ding', { text: '{nome} começou a seguir!', image: 'avatar', duration: 5, color: '#ff4d6d', animation: 'pop' }),
      rule('Qualquer presente', { type: 'gift', giftName: '', minDiamonds: 1 }, 'preset:moeda', { text: '{nome} enviou {quantidade}x {presente}!', image: 'both', duration: 6, color: '#ffb703', animation: 'slide' }, '{nome} enviou {presente}'),
      rule('Presente grande (100+ moedas)', { type: 'gift', giftName: '', minDiamonds: 100 }, 'preset:fanfarra', { text: 'UAU! {nome} mandou {presente}!', image: 'both', duration: 8, color: '#8338ec', animation: 'zoom' }, 'Muito obrigado {nome}!'),
      rule('Compartilhou a live', { type: 'share' }, 'preset:pop', { text: '{nome} compartilhou a live!', image: 'avatar', duration: 4, color: '#06d6a0', animation: 'slide' }),
      { ...rule('Comando !roleta', { type: 'command', command: '!roleta' }, '', { show: false }), wheel: true, cooldown: 30, enabled: false }
    ],
    goals: [
      { id: uid(), enabled: true, title: 'Meta de curtidas', type: 'likes', target: 10000, color: '#ff4d6d' },
      { id: uid(), enabled: true, title: 'Meta de seguidores', type: 'follows', target: 50, color: '#3a86ff' }
    ],
    timer: { title: 'Subathon', startMinutes: 60, perDiamond: 5, perFollow: 30, perShare: 10, perSubscribe: 300, per100Likes: 0, maxHours: 24 },
    wheel: {
      title: 'Roleta', spinSeconds: 6, announce: true,
      items: [
        { label: '10 flexões', color: '#ff4d6d', weight: 1 },
        { label: 'Cantar uma música', color: '#ffb703', weight: 1 },
        { label: 'Falar com sotaque', color: '#06d6a0', weight: 1 },
        { label: 'Nada! 😅', color: '#3a86ff', weight: 1 },
        { label: 'Dancinha', color: '#8338ec', weight: 1 },
        { label: 'Imitar alguém do chat', color: '#fb5607', weight: 1 }
      ]
    },
    points: { enabled: true, perChat: 1, perLike: 0.1, perFollow: 50, perShare: 20, perDiamond: 2, perJoin: 0, pointsPerLevel: 100, command: '!pontos' },
    // Rankings que ficam salvos entre uma live e outra (até zerar)
    // Jogo Arena (boxe)
    arena: arenaDefaults(),
    // Batalha de presentes: dois presentes disputam, quem chegar primeiro na meta vence a rodada
    battle: {
      title: 'Batalha de presentes', goal: 500, mode: 'count', autoRestart: true, restartSeconds: 10, showScore: true,
      a: { name: 'Rose', label: 'Rosa', image: '', color: '#FF3D7F', winSound: 'preset:fanfarra', winTts: '{lado} venceu a batalha!', ruleId: '' },
      b: { name: 'Heart Me', label: 'Heart Me', image: '', color: '#FFFFFF', winSound: 'preset:fanfarra', winTts: '{lado} venceu a batalha!', ruleId: '' }
    },
    ranks: {
      likes: { title: 'Top curtidas', topN: 5, color: '#FF3D7F', showTotal: true, showLast: true },
      coins: { title: 'Top moedas', topN: 5, color: '#FFD23F', showTotal: true, showLast: true }
    },
    chat: { maxMessages: 8, showAvatars: true, hideAfterSeconds: 0, showEvents: true, showLevels: true },
    kakashi: kakashiDefaults(),
    emojis: { enabled: true, likesHearts: true, maxPerMessage: 6 },
    obs: { enabled: false, url: 'ws://127.0.0.1:4455', password: '' }
  };
}

// Regras antigas com texto ficam ativadas, as sem texto ficam desligadas.
function ruleSpeechEnabled(r) {
  return typeof r.ttsEnabled === 'boolean' ? r.ttsEnabled : Boolean(String(r.tts || '').trim());
}
function rule(name, trigger, sound, overlay = {}, tts = '') {
  return {
    id: uid(), enabled: true, name, trigger,
    sound: { src: sound, volume: 1 }, video: null,
    overlay: { show: true, text: '', image: 'avatar', duration: 5, color: '#ff4d6d', animation: 'pop', ...overlay },
    tts, ttsEnabled: Boolean(tts.trim()), obsScene: '', obsSource: '', webhook: '', keyAction: null, timerAdd: 0, wheel: false, cooldown: 0, minPoints: 0, stop: false
  };
}

function deepMerge(base, extra) {
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (extra && typeof extra === 'object') for (const k of Object.keys(extra)) out[k] = k in base ? deepMerge(base[k], extra[k]) : extra[k];
    return out;
  }
  return extra === undefined || extra === null ? base : extra;
}

function loadJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function saveJson(file, obj) { const tmp = file + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj)); fs.renameSync(tmp, file); }

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------
// Índice em memória: login -> id, token -> id, overlayKey -> id
const index = { byLogin: new Map(), byToken: new Map(), byOverlay: new Map(), byGoogle: new Map(), byAffiliate: new Map(), byBridge: new Map() };
for (const f of fs.readdirSync(CHANNELS_DIR).filter(f => f.endsWith('.json'))) {
  const acc = loadJson(path.join(CHANNELS_DIR, f), null);
  if (!acc?.id) continue;
  index.byLogin.set(acc.login, acc.id);
  for (const t of acc.tokens || []) index.byToken.set(t, acc.id);
  index.byOverlay.set(acc.overlayKey, acc.id);
  if (acc.google?.sub) index.byGoogle.set(acc.google.sub, acc.id);
  if (acc.affiliate?.code) index.byAffiliate.set(acc.affiliate.code, acc.id);
  if (acc.kakashiBridge?.hash) index.byBridge.set(acc.kakashiBridge.hash, acc.id);
}

// ---------------------------------------------------------------------------
// Cupons, códigos de parceria e afiliados (configurados no painel de administração)
// ---------------------------------------------------------------------------
const SITE_FILE = path.join(DATA_DIR, 'site.json');
const site = loadJson(SITE_FILE, {});
site.coupons ||= []; site.partnerCodes ||= []; site.sales ||= [];
site.affiliate = { enabled: true, commissionPct: 20, buyerDiscountPct: 10, ...(site.affiliate || {}) };
function saveSite() { saveJson(SITE_FILE, site); }
const round2 = n => Math.round(n * 100) / 100;
const normCode = c => String(c || '').trim().toUpperCase().replace(/\s+/g, '');
const CODE_RE = /^[A-Z0-9_-]{3,24}$/;
function codeTaken(code) {
  return site.coupons.some(c => c.code === code) || site.partnerCodes.some(c => c.code === code) || index.byAffiliate.has(code);
}
const expired = c => c.expires && Date.now() > c.expires;
// Preço de um plano com um código (cupom do site ou código de afiliado)
function quotePlan(ch, plan, rawCode) {
  const P = PLANS[plan]; if (!P) return { error: 'Plano inválido.' };
  const code = normCode(rawCode);
  let discount = 0, kind = null, label = '', error = '';
  if (code) {
    const c = site.coupons.find(x => x.code === code);
    const partner = site.partnerCodes.find(x => x.code === code);
    const affId = index.byAffiliate.get(code);
    if (c) {
      if (!c.active || expired(c)) error = 'Esse cupom não está mais valendo.';
      else if (c.maxUses && c.uses >= c.maxUses) error = 'Esse cupom já foi usado o máximo de vezes.';
      else if (c.plans?.length && !c.plans.includes(plan)) error = 'Esse cupom não vale pra este plano.';
      else { discount = c.type === 'fixed' ? Number(c.value) : P.price * Number(c.value) / 100; kind = 'coupon'; label = c.type === 'fixed' ? `Cupom ${code}: ${brlStr(c.value)} de desconto` : `Cupom ${code}: ${c.value}% de desconto`; }
    } else if (affId && site.affiliate.enabled) {
      if (affId === ch.id) error = 'Você não pode usar o seu próprio código de afiliado.';
      else { discount = P.price * site.affiliate.buyerDiscountPct / 100; kind = 'affiliate'; label = `Código ${code}: ${site.affiliate.buyerDiscountPct}% de desconto`; }
    } else if (partner) error = 'Esse é um código de Premium grátis. Use em "Tenho um código de Premium".';
    else error = 'Código não encontrado.';
  }
  discount = round2(Math.max(0, Math.min(discount, P.price - 1)));
  return { plan, base: P.price, price: round2(P.price - discount), discount, code: error ? '' : code, kind: error ? null : kind, label, error };
}
function brlStr(n) { return 'R$ ' + Number(n).toFixed(2).replace('.', ','); }
// Resumo de afiliado (o que a pessoa ganhou, recebeu e tem pra receber)
function affiliateSummary(acc) {
  const a = acc.affiliate; if (!a) return null;
  const earned = round2((a.earnings || []).reduce((t, e) => t + e.commission, 0));
  const paid = round2((a.paidOut || []).reduce((t, e) => t + e.amount, 0));
  return { code: a.code, pix: a.pix || '', joined: a.joined, sales: (a.earnings || []).length, earned, paid, balance: round2(earned - paid) };
}

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') };
}
function checkPassword(pw, acc) {
  if (!acc.hash || !acc.salt) return false; // conta criada pelo Google, sem senha
  const { hash } = hashPassword(pw, acc.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(acc.hash, 'hex'));
}
const accFile = id => path.join(CHANNELS_DIR, id + '.json');

// ---------------------------------------------------------------------------
// Servidor web
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server);

// Ponte Muzi: autentica pelo código de conexão antes de aceitar o corpo
// (o áudio vai em base64). Funções declaradas mais abaixo são içadas.
app.post('/api/kakashi/ponte/fala', bridgeAuth, express.json({ limit: '4mb' }), ponteFala,
  (err, req, res, next) => err?.type === 'entity.too.large'
    ? res.status(413).json({ error: 'Áudio grande demais (máx. 2 MB).' }) : next(err));
app.post('/api/kakashi/ponte/ping', bridgeAuth, (req, res) => res.json(pontePing(req.ch)));
app.get('/api/kakashi/ponte/eventos', bridgeAuth, ponteEventos);

// Autentique antes de aceitar o corpo binário; não aumente o limite das outras APIs.
app.post('/api/videos', auth, express.raw({ type: 'application/octet-stream', limit: Math.floor(MAX_VIDEO_MB * 1024 * 1024) }), uploadVideo, (err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: `O vídeo pode ter no máximo ${MAX_VIDEO_MB} MB.` });
  return next(err);
});
app.use(express.json({ limit: `${MAX_SOUND_MB * 1.5 + 1}mb` }));
// Termos e Privacidade: o e-mail de contato vem da variável CONTACT_EMAIL
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
for (const page of ['termos', 'privacidade']) {
  app.get(['/' + page, '/' + page + '.html'], (_req, res) => {
    const html = fs.readFileSync(path.join(__dirname, 'public', page + '.html'), 'utf8');
    const contato = CONTACT_EMAIL
      ? `<a href="mailto:${CONTACT_EMAIL.replace(/[<>"&]/g, '')}">${CONTACT_EMAIL.replace(/[<>"&]/g, '')}</a>`
      : 'pelo contato informado pelo responsável por este site';
    res.type('html').send(html.replace('__CONTATO__', contato));
  });
}
// Pacotes Windows versionados, servidos como anexos (nenhum instalador é executado no servidor).
for (const name of ['Faisca-Live-Setup-V1.5.exe','Faisca-Live-Windows-V1.5.zip','Faisca-Live-Setup-V1.4.exe', 'Faisca-Live-Windows-V1.4.zip', 'Faisca-Live-Windows-V1.3.zip', 'Faisca-Live-Windows-V1.2-Teste-Direto.zip']) {
  app.get('/downloads/' + name, (_req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(path.join(__dirname, 'downloads', name), name);
  });
}
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.use('/sons', express.static(SOUNDS_ROOT, { maxAge: '1h' }));
app.use('/videos', express.static(VIDEOS_ROOT, { index: false, dotfiles: 'deny', maxAge: 0, setHeaders: res => res.setHeader('X-Content-Type-Options', 'nosniff') }));

// Proteção simples contra tentativas de senha em massa
const attempts = new Map();
function tooMany(ip) {
  const now = Date.now();
  const a = (attempts.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  a.push(now); attempts.set(ip, a);
  return a.length > 20;
}

// ---------------------------------------------------------------------------
// Canal (um por conta)
// ---------------------------------------------------------------------------
const channels = new Map(); // id -> Channel

// ---------------------------------------------------------------------------
// Catálogo de presentes do site: as fotos oficiais que o próprio TikTok manda
// nos eventos de presente, juntadas das lives de todas as contas.
// ---------------------------------------------------------------------------
const CATALOG_FILE = path.join(DATA_DIR, 'presentes.json');
// id -> { id, name (nome mostrado, em português quando o TikTok manda), names (todos os nomes já vistos), diamonds, image, pt }
const giftCatalog = new Map();
const isOfficialImg = u => typeof u === 'string' && /^https:\/\//i.test(u);
const normName = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
try {
  for (const g of JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'))) {
    if (!g || !g.id || !g.name || !isOfficialImg(g.image)) continue;
    giftCatalog.set(String(g.id), { ...g, names: Array.isArray(g.names) && g.names.length ? g.names : [g.name] });
  }
} catch {}
let catalogDirty = false, giftsBroadcastT = null;
// lang: 'pt' (lista em português do TikTok), 'en' (lista em inglês) ou vazio (evento de presente da live)
function catalogAdd(g, lang = '') {
  if (!g || !g.id || !g.name || !isOfficialImg(g.image) || String(g.id).startsWith('sim')) return false;
  const id = String(g.id), old = giftCatalog.get(id), name = String(g.name).slice(0, 60);
  const names = [...new Set([...(old?.names || []), name])];
  const pt = lang === 'pt' || !!old?.pt;
  const shown = lang === 'pt' ? name : (old?.pt ? old.name : (lang === 'en' && old ? old.name : name));
  const next = { id, name: shown, names, diamonds: Number(g.diamonds) || old?.diamonds || 0, image: g.image, pt };
  if (old && old.name === next.name && old.image === next.image && old.diamonds === next.diamonds && old.names.length === names.length && old.pt === pt) return false;
  giftCatalog.set(id, next); catalogDirty = true;
  // avisa os painéis abertos (agrupado, pra não mandar a cada presente)
  if (!giftsBroadcastT) giftsBroadcastT = setTimeout(() => { giftsBroadcastT = null; for (const ch of channels.values()) { ch.emitAdmin('gifts', ch.giftList()); ch.refreshEdits(); } }, 2000);
  return true;
}
function catalogList() { return [...giftCatalog.values()].sort((a, b) => a.diamonds - b.diamonds || a.name.localeCompare(b.name)); }
function catalogByName(name) {
  const n = normName(name); if (!n) return null;
  for (const g of giftCatalog.values()) if (g.names.some(x => normName(x) === n)) return g;
  return null;
}
function catalogImage(name) { return catalogByName(name)?.image || ''; }
// Todos os nomes (em qualquer idioma) e o id de um presente, pra comparar com o que a pessoa escolheu
function giftKeys(gift) {
  const keys = new Set([normName(gift?.name)]);
  const id = String(gift?.id || '');
  if (id) keys.add(id);
  const c = (id && giftCatalog.get(id)) || catalogByName(gift?.name);
  if (c) { keys.add(String(c.id)); for (const n of c.names) keys.add(normName(n)); }
  keys.delete('');
  return keys;
}
// wanted: nomes separados por vírgula (ex.: "Rose, Rosa") ou ids
function giftMatches(gift, wanted) {
  const want = String(wanted || '').split(',').map(normName).filter(Boolean);
  if (!want.length) return false;
  const keys = giftKeys(gift);
  return want.some(w => keys.has(w));
}
setInterval(() => {
  if (!catalogDirty) return; catalogDirty = false;
  fs.writeFile(CATALOG_FILE, JSON.stringify(catalogList()), e => { if (e) { catalogDirty = true; console.error('catálogo de presentes:', e.message); } });
}, 10000).unref();

// Lista completa de presentes do TikTok (nome em português + foto oficial), buscada quando uma live conecta.
// Tenta pela Euler Stream e, se não der, direto no TikTok. Repete no máximo a cada 12 h quando dá certo.
const giftFetch = { lastOk: 0, lastTry: 0, count: 0, error: '' };
function findGiftArray(raw, depth = 0) {
  if (!raw || depth > 5) return null;
  if (Array.isArray(raw)) return raw.length && raw.some(g => g && typeof g === 'object' && (g.name || g.giftName) && (g.image || g.icon)) ? raw : null;
  if (typeof raw !== 'object') return null;
  for (const k of ['gifts', 'giftList', 'gift_list', 'data']) { const r = findGiftArray(raw[k], depth + 1); if (r) return r; }
  for (const v of Object.values(raw)) { const r = findGiftArray(v, depth + 1); if (r) return r; }
  return null;
}
async function fetchTikTokGiftList(conn, force = false) {
  const now = Date.now();
  if (!force && (now - giftFetch.lastOk < 12 * 3600e3 || now - giftFetch.lastTry < 20 * 60e3)) return;
  const wc = conn?.webClient, roomId = conn?.roomId;
  if (!wc || !roomId) return;
  giftFetch.lastTry = now;
  const errors = []; let total = 0;
  for (const [lang, tag] of [['en-US', 'en'], ['pt-BR', 'pt']]) {
    let list = [];
    if (wc.apiClient) {
      try { list = normalizeGiftList(findGiftArray(await fetchRoomGiftsFromEulerRoute({ webClient: wc, apiClient: wc.apiClient, roomId, webcastLanguage: lang })) || []); }
      catch (e) { errors.push(`Euler (${tag}): ${String(e?.message || e).slice(0, 120)}`); }
    }
    if (!list.length) {
      try {
        const raw = await wc.getJsonObjectFromWebcastApi('gift/list/', { ...wc.clientParams, room_id: roomId, app_language: lang, browser_language: lang, webcast_language: lang }, false);
        list = normalizeGiftList(findGiftArray(raw) || []);
        if (!list.length) errors.push(`TikTok (${tag}): lista vazia`);
      } catch (e) { errors.push(`TikTok (${tag}): ${String(e?.message || e).slice(0, 120)}`); }
    }
    for (const g of list) catalogAdd(g, tag);
    total += list.length;
  }
  giftFetch.error = total ? '' : errors.join(' · ');
  if (total) { giftFetch.lastOk = Date.now(); giftFetch.count = total; }
  console.log(total ? `[presentes] lista do TikTok: ${total} presentes recebidos (catálogo: ${giftCatalog.size})` : `[presentes] não deu pra buscar a lista do TikTok: ${giftFetch.error}`);
  for (const ch of channels.values()) if (ch.isAdmin()) ch.emitAdmin('giftFetch', giftFetchInfo());
}
function giftFetchInfo() { return { catalog: giftCatalog.size, lastOk: giftFetch.lastOk, lastTry: giftFetch.lastTry, error: giftFetch.error }; }

class Channel {
  constructor(acc) {
    this.id = acc.id;
    this.acc = acc;
    this.config = deepMerge(defaultConfig(), acc.config || {});
    this.config.tts.voice = TTS_VOICE;
    this.config.tts.pitch = 1;
    // v2: alertas de presente passam a mostrar a foto da pessoa junto com o presente
    if (!acc.config?.v || acc.config.v < 2) {
      for (const r of this.config.rules) if (r.trigger?.type === 'gift' && r.overlay?.image === 'gift') r.overlay.image = 'both';
      this.config.v = 2;
    }
    // v5: o LIVE Fest saiu; no lugar dele entram os rankings de curtidas e de moedas
    if (this.config.v < 5) {
      delete this.config.fest;
      this.config.rules = this.config.rules.filter(r => !/voto do fest/i.test(r.trigger?.giftName || ''));
      this.config.goals = (this.config.goals || []).filter(g => g.type !== 'festVotes');
      delete acc.fest;
      this.config.v = 5;
    }
    // V6: sem auxiliar Windows; teclas são configuráveis e geram prévia web.
    const migratedV6 = acc.config?.v !== 6 || !!acc.keyBridgeHash || this.config.rules.some(r => typeof r.ttsEnabled !== 'boolean');
    for (const r of this.config.rules) r.ttsEnabled = ruleSpeechEnabled(r);
    this.config.v = 6;
    delete acc.keyBridgeHash;
    this.points = acc.points || {};
    // Rankings salvos: quem mais curtiu e quem mais mandou moedas (em presentes)
    this.ranks = acc.ranks && typeof acc.ranks === 'object' ? acc.ranks : {};
    for (const k of ['likes', 'coins']) this.ranks[k] ||= { total: 0, people: {}, last: null, since: Date.now() };
    // Placar da batalha (fica salvo) e imagens reais dos presentes de cada lado
    this.battle = Object.assign({ a: 0, b: 0, winsA: 0, winsB: 0, round: 1, winner: null, endedAt: 0, imgA: '', imgB: '' }, acc.battle || {});
    this.battleTimer = null;
    this.arena = new Arena(this, acc.arena || {});
    this.room = 'c:' + acc.id;
    this.adminRoom = 'a:' + acc.id;
    this.connection = null;
    this.wantConnected = false;
    this.reconnectTimer = null;
    this.gifts = Array.isArray(acc.gifts) ? acc.gifts : [];
    this.conn = { status: 'desconectado', message: '', username: '' };
    this.log = [];
    this.stats = this.emptyStats();
    this.likeCounters = new Map();
    this.kakashiState = { last: {}, chatByUser: new Map() };
    this.bridgeEvents = []; this.bridgeSeq = 0; this.bridgePending = []; // eventos p/ Muzi ler + falas fixas esperando a dela
    this.kakashiIdleIdx = 0; this.kakashiLastAt = 0; this.kakashiEventAt = Date.now();
    this.ruleCooldowns = new Map();
    this.ttsCooldowns = new Map();
    this.timer = { running: false, endsAt: 0, remaining: this.config.timer.startMinutes * 60000 };
    this.wheelQueue = []; this.wheelBusyUntil = 0;
    this.dirty = migratedV6;
    this.lastActivity = Date.now();
    this.soundsDir = path.join(SOUNDS_ROOT, acc.overlayKey);
    this.videosDir = path.join(VIDEOS_ROOT, acc.overlayKey);
  }

  // ---------------- Premium ----------------
  premiumUntil() { return Number(this.acc.premiumUntil) || 0; }
  isAdmin() { return ADMIN_LOGINS.has(String(this.acc.login).toLowerCase()); }
  isPremium() { return this.isAdmin() || !!this.acc.premiumForever || this.premiumUntil() > Date.now(); }
  premiumInfo() { return { active: this.isPremium(), until: this.premiumUntil(), forever: !!this.acc.premiumForever, admin: this.isAdmin(), features: PREMIUM_FEATURES }; }
  // Administrador liberou ou tirou o Premium desta conta
  setPremiumByAdmin(action, days, by) {
    const acc = this.acc;
    if (action === 'forever') acc.premiumForever = true;
    else if (action === 'remove') { acc.premiumForever = false; acc.premiumUntil = 0; }
    else acc.premiumUntil = Math.max(Date.now(), this.premiumUntil()) + days * 86400000;
    (acc.premiumGrants ||= []).push({ action, days, by, at: Date.now() });
    acc.premiumGrants = acc.premiumGrants.slice(-50);
    this.save();
    this.addLog('premium', action === 'remove' ? 'O Premium desta conta foi desligado.' : 'O Premium desta conta foi liberado.');
    this.emitAdmin('premium', this.premiumInfo());
    this.emit('premiumState', { active: this.isPremium() });
  }
  // Libera o Premium depois de um pagamento aprovado (uma vez por pagamento)
  grantPremium(paymentId, plan, amount) {
    const P = PLANS[plan]; if (!P) return false;
    this.acc.payments ||= {};
    if (this.acc.payments[paymentId]?.granted) return false;
    const base = Math.max(Date.now(), this.premiumUntil());
    this.acc.premiumUntil = base + P.days * 86400000;
    this.acc.payments[paymentId] = { plan, amount, granted: Date.now() };
    this.save();
    this.addLog('premium', `Pagamento aprovado: ${P.name}. Premium até ${new Date(this.acc.premiumUntil).toLocaleDateString('pt-BR')}`);
    this.emitAdmin('premium', this.premiumInfo());
    this.emit('premiumState', { active: true });
    return true;
  }

  // Todos os presentes que a conta pode escolher: catálogo do site + os da própria live.
  // Só foto oficial do TikTok; os nomes comuns sem foto ainda entram, mas sem imagem.
  giftList() {
    const out = [], seen = new Set();
    const isSeen = g => [...giftKeys(g)].some(k => seen.has(k));
    for (const g of [...catalogList(), ...this.gifts]) {
      if (!isOfficialImg(g.image) || isSeen(g)) continue;
      for (const k of giftKeys(g)) seen.add(k);
      const c = giftCatalog.get(String(g.id));
      out.push({ id: g.id, name: g.name, names: c ? c.names : [g.name], diamonds: g.diamonds, image: g.image });
    }
    // nomes comuns sem foto ainda: só servem pro simulador e pra sugestão de nomes nas regras
    for (const f of FAKE_GIFTS) if (!isSeen(f)) { for (const k of giftKeys(f)) seen.add(k); out.push({ ...f, names: [f.name], image: '' }); }
    return out.sort((a, b) => a.diamonds - b.diamonds || a.name.localeCompare(b.name));
  }
  // Foto oficial de um presente pelo nome (as imagens dadas primeiro, se forem oficiais)
  giftMatches(gift, wanted) { return giftMatches(gift, wanted); }
  giftImageFor(name, ...prefer) {
    for (const u of prefer) if (isOfficialImg(u)) return u;
    const n = String(name || '').trim().toLowerCase(); if (!n) return '';
    const own = this.gifts.find(x => x.name.toLowerCase() === n && isOfficialImg(x.image));
    return catalogImage(name) || own?.image || '';
  }
  emptyStats() { return { viewers: 0, likes: 0, sessionLikes: 0, diamonds: 0, follows: 0, shares: 0, gifts: 0, subscribes: 0, joins: 0, messages: 0, topGifters: {} }; }
  publicStats() {
    const top = Object.values(this.stats.topGifters).sort((a, b) => b.diamonds - a.diamonds).slice(0, 10);
    return { ...this.stats, topGifters: top, ranks: this.ranksPublic() };
  }
  ranksPublic() {
    const out = {};
    for (const k of ['likes', 'coins']) {
      const R = this.ranks[k], C = this.config.ranks?.[k] || {};
      const n = Math.max(1, Math.min(20, Number(C.topN) || 5));
      out[k] = { total: R.total, last: R.last, since: R.since, top: Object.values(R.people).sort((a, b) => b.value - a.value).slice(0, n) };
    }
    return out;
  }
  // Soma no ranking salvo (k = 'likes' ou 'coins')
  addRank(k, u, amount) {
    amount = Number(amount) || 0;
    if (!amount || !u) return;
    const R = this.ranks[k], key = u.uniqueId || u.id;
    const p = R.people[key] || { uniqueId: u.uniqueId, nickname: u.nickname, avatar: u.avatar, value: 0 };
    p.value += amount; p.nickname = u.nickname || p.nickname; p.avatar = u.avatar || p.avatar;
    R.people[key] = p;
    R.total += amount;
    R.last = { uniqueId: u.uniqueId, nickname: u.nickname, avatar: u.avatar, value: amount, t: Date.now() };
    // limita o tamanho guardado (mantém os 2000 maiores)
    const keys = Object.keys(R.people);
    if (keys.length > 2500) {
      const keep = new Set(keys.sort((a, b) => R.people[b].value - R.people[a].value).slice(0, 2000));
      for (const x of keys) if (!keep.has(x)) delete R.people[x];
    }
    this.dirty = true;
  }
  // ---------------- Batalha de presentes ----------------
  battleSideOf(gift) {
    const B = this.config.battle || {};
    const id = String(gift.id || '');
    for (const side of ['a', 'b']) {
      const S = B[side] || {};
      if ((S.giftId && String(S.giftId) === id) || giftMatches(gift, S.name)) return side;
    }
    return null;
  }
  battleState() {
    const B = this.config.battle || {}, st = this.battle;
    return { a: st.a, b: st.b, winsA: st.winsA, winsB: st.winsB, round: st.round, winner: st.winner, endedAt: st.endedAt,
      goal: Math.max(1, Number(B.goal) || 500),
      imgA: this.giftImageFor(B.a?.name, B.a?.image, st.imgA), imgB: this.giftImageFor(B.b?.name, B.b?.image, st.imgB) };
  }
  battleEmit() { this.emit('battle', this.battleState()); }
  battleGift(u, gift) {
    if (!this.isPremium()) return; // Batalha de presentes é Premium
    const side = this.battleSideOf(gift);
    if (!side) return;
    const B = this.config.battle, st = this.battle;
    // guarda a imagem real do presente desse lado (vinda do TikTok)
    if (isOfficialImg(gift.image)) { const k = side === 'a' ? 'imgA' : 'imgB'; if (st[k] !== gift.image) { st[k] = gift.image; this.dirty = true; } }
    if (st.winner) return; // entre uma rodada e outra não conta
    const amount = B.mode === 'coins' ? gift.total : gift.count;
    if (!amount) return;
    st[side] += amount;
    this.dirty = true;
    this.emit('battleHit', { side, amount, user: { nickname: u.nickname, avatar: u.avatar, uniqueId: u.uniqueId } });
    const goal = Math.max(1, Number(B.goal) || 500);
    if (st[side] >= goal) this.battleWin(side, u);
    else this.battleEmit();
  }
  battleWin(side, u) {
    const B = this.config.battle, st = this.battle, S = B[side] || {};
    st.winner = side; st.endedAt = Date.now();
    if (side === 'a') st.winsA++; else st.winsB++;
    this.dirty = true;
    this.battleEmit();
    const label = S.label || S.name || (side === 'a' ? 'Lado A' : 'Lado B');
    this.addLog('batalha', `Rodada ${st.round}: ${label} venceu (${st.a} x ${st.b})`);
    const tts = this.config.tts.readEvents ? noEmoji(String(S.winTts || '').replaceAll('{lado}', label).replaceAll('{nome}', u?.nickname || '')) : '';
    if (S.winSound || tts) this.emit('alert', { id: uid(), show: false, text: '', sound: S.winSound ? { src: S.winSound, volume: 1 } : null, tts });
    // ação própria do lado vencedor: dispara uma das regras
    const r = S.ruleId && this.config.rules.find(x => x.id === S.ruleId);
    if (r) this.executeRule(r, { type: 'gift', user: u || fakeUser('Batalha'), gift: { name: label, count: 1, total: 0 }, comment: '' });
    clearTimeout(this.battleTimer);
    if (B.autoRestart) this.battleTimer = setTimeout(() => this.battleNewRound(), Math.max(3, Number(B.restartSeconds) || 10) * 1000);
  }
  battleNewRound() {
    clearTimeout(this.battleTimer);
    const st = this.battle;
    if (st.winner) st.round++;
    st.a = 0; st.b = 0; st.winner = null; st.endedAt = 0;
    this.dirty = true; this.battleEmit();
  }
  battleResetAll() {
    clearTimeout(this.battleTimer);
    Object.assign(this.battle, { a: 0, b: 0, winsA: 0, winsB: 0, round: 1, winner: null, endedAt: 0 });
    this.dirty = true; this.battleEmit();
  }

  editList() { return editGifts(this.config.rules, this.listVideos(), () => this.giftList(), normName); }
  refreshEdits() {
    const room = this.room + ':edits';
    if (io.sockets.adapter.rooms.get(room)?.size) io.to(room).emit('editGifts', this.editList());
  }
  overlayConfig() { const { signApiKey, obs, ...rest } = this.config; return { ...rest, rules: (rest.rules || []).map(({ keyAction, ...rule }) => rule) }; }

  // Pausa global: inclusive overlays antigos não recebem texto para narrar.
  emit(ev, data) {
    if (ev === 'speak') return;
    if (ev === 'alert' && data?.tts) {
      data = { ...data, tts: '' };
      if (!data.show && !data.sound && !data.video) return;
    }
    if (ev === 'alert') {
      const screen = Number.isInteger(data.screen) && data.screen >= 1 && data.screen <= 100 ? data.screen : 1;
      // Socket.IO performs a union: the panel and the global audio source receive each event once.
      io.to([this.room + ':screen:' + screen, this.adminRoom, this.room + ':audio']).emit(ev, {...data, screen});
      return;
    }
    if (ev === 'config') this.refreshEdits();
    io.to(this.room).emit(ev, data);
  }
  emitAdmin(ev, data) { io.to(this.adminRoom).emit(ev, data); }

  save() {
    this.acc.config = this.config;
    this.acc.points = this.points;
    this.acc.ranks = this.ranks;
    this.acc.battle = this.battle;
    this.acc.arena = this.arena.save();
    saveJson(accFile(this.id), this.acc);
    this.dirty = false;
  }

  addLog(kind, text) {
    const item = { t: Date.now(), kind, text };
    this.log.push(item); if (this.log.length > 150) this.log.shift();
    this.emitAdmin('log', item);
  }

  setConn(status, message = '') {
    this.conn = { ...this.conn, status, message };
    this.emitAdmin('conn', this.conn);
    this.emit('connStatus', { status });
    this.addLog('sistema', message || status);
  }

  // ---------------- Conexão com o TikTok ----------------
  clearReconnect() { if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; } }
  scheduleReconnect(seconds, why) {
    this.clearReconnect();
    if (!this.wantConnected) return;
    this.setConn('aguardando', `${why} Tentando de novo em ${seconds}s...`);
    this.reconnectTimer = setTimeout(() => this.connectLive(), seconds * 1000);
  }

  async connectLive() {
    this.clearReconnect();
    const username = (this.config.username || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/, '').replace(/\/.*$/, '');
    if (!username) { this.setConn('desconectado', 'Coloque seu @ do TikTok em Configurações.'); return; }
    this.wantConnected = true;
    await this.dropConnection();

    // enableExtendedGiftInfo fica desligado: buscar a lista de presentes exige plano pago na Euler Stream.
    // Nome, imagem e valor de cada presente já vêm junto com o evento do presente.
    const opts = { enableExtendedGiftInfo: false, processInitialData: false };
    const key = this.config.signApiKey || SITE_EULER_KEY;
    if (key) opts.signApiKey = key;
    const conn = new TikTokLiveConnection(username, opts);
    this.connection = conn;
    this.conn.username = username;
    this.setConn('conectando', `Conectando em @${username}...`);
    this.bindLiveEvents(conn);

    try {
      await conn.connect();
      if (this.connection !== conn) return;
      this.setConn('conectado', `Conectado na live de @${username}!`);
      fetchTikTokGiftList(conn).catch(e => console.error('[presentes]', e?.message || e));
    } catch (err) {
      if (this.connection !== conn) return;
      const msg = String(err?.message || err);
      const offline = err?.constructor?.name === 'UserOfflineError' || /offline|not live|isn't live|ended/i.test(msg);
      if (offline) this.scheduleReconnect(30, `@${username} não está ao vivo agora.`);
      else if (/rate ?limit|429/i.test(msg)) this.scheduleReconnect(60, 'Limite de conexões atingido.');
      else if (/requires a .*plan|premium/i.test(msg)) this.scheduleReconnect(60, 'A Euler Stream pediu um plano pago para esta conexão.');
      else if (/room ?id/i.test(msg)) this.scheduleReconnect(30, `Não achei a live de @${username} (você está ao vivo e o @ está certo?).`);
      else this.scheduleReconnect(25, `Falha ao conectar: ${msg.slice(0, 160).replace(/\.+$/, '')}.`);
    }
  }

  async dropConnection() {
    if (!this.connection) return;
    const c = this.connection; this.connection = null;
    try { c.removeAllListeners(); await c.disconnect(); } catch {}
  }

  async disconnectLive(message = 'Desconectado.') {
    this.wantConnected = false;
    this.clearReconnect();
    await this.dropConnection();
    this.setConn('desconectado', message);
  }

  bindLiveEvents(conn) {
    const on = (ev, fn) => conn.on(ev, d => { if (this.connection === conn) { try { fn(d || {}); } catch (e) { console.error(e); } } });
    on(WebcastEvent.CHAT, d => this.handleEvent({ type: 'chat', user: normUser(d.user), comment: d.comment || d.content || '' }));
    on(WebcastEvent.GIFT, d => {
      const g = d.giftDetails || d.gift || {};
      const ext = d.extendedGiftInfo || {};
      const giftType = g.giftType ?? g.type ?? ext.type;
      // Guarda cada presente visto (nome, imagem, valor) para o simulador e a lista das regras usarem os reais
      const gid = String(d.giftId || g.id || '');
      const gname = g.giftName || g.name || ext.name || '';
      const gimg = d.giftPictureUrl || pickImage(g.giftImage) || pickImage(g.image) || pickImage(g.icon) || pickImage(ext.image) || '';
      catalogAdd({ id: gid, name: gname, diamonds: Number(g.diamondCount ?? 0), image: gimg });
      if (gid && gname && gimg && !this.gifts.some(x => x.id === gid)) {
        this.gifts.push({ id: gid, name: gname, diamonds: Number(g.diamondCount ?? 0), image: gimg });
        this.gifts.sort((a, b) => a.diamonds - b.diamonds);
        this.acc.gifts = this.gifts; this.dirty = true;
        this.emitAdmin('gifts', this.giftList());
      }
      if (giftType === 1 && !d.repeatEnd) return; // sequência ainda em andamento
      const known = this.gifts.find(x => x.id === gid);
      const count = Math.max(1, Number(d.repeatCount || d.comboCount || 1));
      const diamonds = Number(g.diamondCount ?? ext.diamond_count ?? ext.diamondCount ?? known?.diamonds ?? 0);
      this.handleEvent({
        type: 'gift', user: normUser(d.user),
        gift: {
          id: gid, name: (giftCatalog.get(gid)?.pt && giftCatalog.get(gid).name) || gname || known?.name || 'presente',
          image: gimg || known?.image || catalogImage(gname) || '',
          diamonds, count, total: diamonds * count
        }
      });
    });
    on(WebcastEvent.FOLLOW, d => this.handleEvent({ type: 'follow', user: normUser(d.user) }));
    on(WebcastEvent.SHARE, d => this.handleEvent({ type: 'share', user: normUser(d.user) }));
    on(WebcastEvent.MEMBER, d => this.handleEvent({ type: 'join', user: normUser(d.user) }));
    on(WebcastEvent.LIKE, d => this.handleEvent({ type: 'like', user: normUser(d.user), likes: { count: Number(d.likeCount ?? d.count ?? 1), total: Number(d.totalLikeCount ?? d.total ?? 0) } }));
    if (WebcastEvent.SUBSCRIBE) on(WebcastEvent.SUBSCRIBE, d => this.handleEvent({ type: 'subscribe', user: normUser(d.user) }));
    on(WebcastEvent.ROOM_USER, d => { const v = Number(d.viewerCount ?? d.total ?? 0); if (v) { this.stats.viewers = v; this.emit('stats', this.publicStats()); } });
    on(WebcastEvent.STREAM_END, () => { this.addLog('sistema', 'A live terminou.'); this.scheduleReconnect(30, 'A live terminou.'); });
    on(ControlEvent.DISCONNECTED, () => { if (this.wantConnected) this.scheduleReconnect(10, 'A conexão caiu.'); });
    on(ControlEvent.ERROR, e => this.addLog('erro', String(e?.info || e?.message || e).slice(0, 200)));
  }

  // ---------------- Pontos ----------------
  levelOf(points) { return Math.floor(points / Math.max(1, Number(this.config.points.pointsPerLevel) || 100)) + 1; }
  addPoints(user, amount) {
    if (!this.config.points.enabled || !user?.uniqueId || !amount) return;
    const p = this.points[user.uniqueId] || { n: user.nickname, a: user.avatar, p: 0 };
    const before = this.levelOf(p.p);
    p.p += amount; p.n = user.nickname || p.n; p.a = user.avatar || p.a;
    this.points[user.uniqueId] = p;
    this.dirty = true;
    const after = this.levelOf(p.p);
    if (after > before && after > 1) this.emit('levelup', { user, level: after });
  }
  topPoints(n = 10) {
    return Object.entries(this.points)
      .map(([uniqueId, p]) => ({ uniqueId, nickname: p.n, avatar: p.a, points: Math.floor(p.p), level: this.levelOf(p.p) }))
      .sort((a, b) => b.points - a.points).slice(0, n);
  }

  fill(template, ev) {
    if (!template) return '';
    const u = ev.user || {};
    const p = this.points[u.uniqueId]?.p || 0;
    return String(template)
      .replaceAll('{nome}', u.nickname || '')
      .replaceAll('{usuario}', u.uniqueId ? '@' + u.uniqueId : '')
      .replaceAll('{presente}', ev.gift?.name || '')
      .replaceAll('{quantidade}', String(ev.gift?.count ?? ''))
      .replaceAll('{diamantes}', String(ev.gift?.total ?? ''))
      .replaceAll('{moedas}', String(ev.gift?.total ?? ''))
      .replaceAll('{mensagem}', ev.comment || '')
      .replaceAll('{curtidas}', String(ev.likes?.count ?? ''))
      .replaceAll('{pontos}', String(Math.floor(p)))
      .replaceAll('{nivel}', String(this.levelOf(p)));
  }

  // ---------------- Eventos ----------------
  handleEvent(ev) {
    ev.t = Date.now();
    const pev = ponteEvento(ev, this.bridgeSeq + 1);
    if (pev) {
      this.bridgeSeq = pev.id; ev.bridgeSeq = pev.id;
      this.bridgeEvents.push(pev);
      if (this.bridgeEvents.length > 200) this.bridgeEvents.splice(0, this.bridgeEvents.length - 200);
    }
    const u = ev.user, P = this.config.points, T = this.config.timer, S = this.stats;
    this.lastActivity = Date.now();

    switch (ev.type) {
      case 'chat': S.messages++; this.addPoints(u, P.perChat); if (this.isPremium()) this.arena.onChat(u, ev.comment); break;
      case 'gift': {
        S.gifts += ev.gift.count; S.diamonds += ev.gift.total;
        const key = u.uniqueId || u.id;
        const tg = S.topGifters[key] || { uniqueId: u.uniqueId, nickname: u.nickname, avatar: u.avatar, diamonds: 0 };
        tg.diamonds += ev.gift.total; tg.nickname = u.nickname; tg.avatar = u.avatar || tg.avatar;
        S.topGifters[key] = tg;
        this.addPoints(u, P.perDiamond * ev.gift.total);
        this.addRank('coins', u, ev.gift.total);
        this.battleGift(u, ev.gift);
        if (this.isPremium()) this.arena.onGift(u, ev.gift);
        this.timerAdd(T.perDiamond * ev.gift.total, `${u.nickname}: ${ev.gift.count}x ${ev.gift.name}`);
        break;
      }
      case 'follow': if (this.isPremium()) this.arena.onFollowShare(u); S.follows++; this.addPoints(u, P.perFollow); this.timerAdd(T.perFollow, `${u.nickname} seguiu`); break;
      case 'share': if (this.isPremium()) this.arena.onFollowShare(u); S.shares++; this.addPoints(u, P.perShare); this.timerAdd(T.perShare, `${u.nickname} compartilhou`); break;
      case 'subscribe': S.subscribes++; this.timerAdd(T.perSubscribe, `${u.nickname} se inscreveu`); break;
      case 'join': S.joins++; this.addPoints(u, P.perJoin); break;
      case 'like': {
        S.sessionLikes += ev.likes.count;
        this.addRank('likes', u, ev.likes.count);
        if (this.isPremium()) this.arena.onLike(u, ev.likes.count);
        S.likes = ev.likes.total ? Math.max(S.likes, ev.likes.total) : S.likes + ev.likes.count;
        this.addPoints(u, P.perLike * ev.likes.count);
        if (Number(T.per100Likes)) this.timerAdd(Number(T.per100Likes) * ev.likes.count / 100, null);
        break;
      }
    }

    this.emitAdmin(ev.type === 'like' || ev.type === 'join' ? 'eventLight' : 'event', ev);

    const C = this.config;
    if (ev.type === 'chat') {
      this.emit('chat', { user: u, comment: ev.comment, t: ev.t, level: C.points.enabled ? this.levelOf(this.points[u.uniqueId]?.p || 0) : 0 });
      if (C.emojis.enabled) {
        const emojis = (ev.comment.match(/\p{Extended_Pictographic}/gu) || []).slice(0, C.emojis.maxPerMessage);
        if (emojis.length) this.emit('emojis', { emojis });
      }
      this.chatCommands(ev);
      this.maybeSpeakChat(ev);
    } else if (C.chat.showEvents && ['gift', 'follow', 'share', 'subscribe'].includes(ev.type)) {
      const txt = { gift: `enviou ${ev.gift?.count}x ${ev.gift?.name}`, follow: 'começou a seguir', share: 'compartilhou a live', subscribe: 'se inscreveu' }[ev.type];
      this.emit('chat', { user: u, comment: txt, t: ev.t, system: true, image: ev.gift?.image || '' });
    }
    if (ev.type === 'like' && C.emojis.enabled && C.emojis.likesHearts) this.emit('emojis', { emojis: Array(Math.min(4, ev.likes.count)).fill('❤️') });

    this.emit('stats', this.publicStats()); // antes das regras, para o alerta já saber quem é o top 1
    this.runRules(ev);
    this.kakashiReact(ev);
  }

  chatCommands(ev) {
    const text = ev.comment.trim().toLowerCase();
    const cmd = (this.config.points.command || '!pontos').toLowerCase();
    if (this.config.points.enabled && text === cmd) {
      const pts = Math.floor(this.points[ev.user.uniqueId]?.p || 0);
      const msg = `${ev.user.nickname} tem ${pts} pontos (nível ${this.levelOf(pts)})`;
      this.emit('alert', { id: uid(), show: true, text: msg, image: ev.user.avatar, duration: 4, color: '#3a86ff', animation: 'pop', sound: null, tts: '' });
      this.addLog('pontos', msg);
    }
  }

  maybeSpeakChat(ev) {
    const T = this.config.tts, u = ev.user;
    if (!T.enabled || T.mode === 'off') return;
    let msg = ev.comment.trim();
    if (!msg) return;
    if ((T.blockedUsers || []).map(s => s.toLowerCase().replace('@', '')).includes((u.uniqueId || '').toLowerCase())) return;
    if (T.mode === 'prefix') { if (!msg.startsWith(T.prefix)) return; msg = msg.slice(T.prefix.length).trim(); }
    else if (T.skipCommands && msg.startsWith('!')) return;
    if (T.onlyFollowers && !u.isFollower) return;
    if (T.minPoints > 0 && (this.points[u.uniqueId]?.p || 0) < T.minPoints) return;
    if (T.cooldownPerUser > 0) {
      const last = this.ttsCooldowns.get(u.uniqueId) || 0;
      if (Date.now() - last < T.cooldownPerUser * 1000) return;
      this.ttsCooldowns.set(u.uniqueId, Date.now());
    }
    if (T.skipLinks) msg = msg.replace(/https?:\/\/\S+|\b\S+\.(com|net|br|io|gg|ly)\b\S*/gi, 'link');
    const lower = msg.toLowerCase();
    if ((T.blockedWords || []).some(w => w && lower.includes(w.toLowerCase()))) return;
    msg = noEmoji(msg);
    if (!msg) return;
    if (msg.length > T.maxLength) msg = msg.slice(0, T.maxLength);
    this.emit('speak', { text: T.readName ? this.fill(T.template, { ...ev, comment: msg }) : msg, source: 'chat' });
  }

  ruleMatches(r, ev) {
    const tr = r.trigger || {};
    switch (tr.type) {
      case 'gift': {
        if (ev.type !== 'gift') return false;
        if (tr.giftName && !giftMatches(ev.gift, tr.giftName)) return false;
        return ev.gift.total >= (Number(tr.minDiamonds) || 0);
      }
      case 'follow': case 'share': case 'subscribe': case 'join': case 'chat': return ev.type === tr.type;
      case 'command': {
        if (ev.type !== 'chat') return false;
        const c = (tr.command || '').trim().toLowerCase();
        return !!c && ev.comment.trim().toLowerCase().split(/\s+/)[0] === c;
      }
      case 'keyword': {
        const k = (tr.keyword || '').trim().toLowerCase();
        return ev.type === 'chat' && !!k && ev.comment.toLowerCase().includes(k);
      }
      case 'likes': {
        if (ev.type !== 'like') return false;
        const every = Math.max(1, Number(tr.likesEvery) || 100);
        const acc = (this.likeCounters.get(r.id) || 0) + ev.likes.count;
        if (acc >= every) { this.likeCounters.set(r.id, acc % every); return true; }
        this.likeCounters.set(r.id, acc); return false;
      }
      default: return false;
    }
  }

  runRules(ev) {
    for (const r of this.config.rules) {
      if (!r.enabled || !this.ruleMatches(r, ev)) continue;
      if (r.minPoints && (this.points[ev.user?.uniqueId]?.p || 0) < r.minPoints) continue;
      const cd = Number(r.cooldown) || 0;
      if (cd > 0) {
        if (Date.now() - (this.ruleCooldowns.get(r.id) || 0) < cd * 1000) continue;
        this.ruleCooldowns.set(r.id, Date.now());
      }
      this.executeRule(r, ev);
      if (r.stop) break;
    }
  }

  executeRule(r, ev, testId = null) {
    const o = r.overlay || {};
    const avatar = ev.user?.avatar || '', giftImage = ev.gift?.image || '';
    let image = '', imageKind = 'none';
    if (o.image === 'both') { image = avatar || giftImage; imageKind = avatar ? 'both' : (giftImage ? 'gift' : 'none'); }
    else if (o.image === 'gift') { image = giftImage || avatar; imageKind = giftImage ? 'gift' : 'avatar'; }
    else if (o.image === 'avatar') { image = avatar; imageKind = 'avatar'; }
    else if (o.image && o.image !== 'none') { image = o.image; imageKind = 'custom'; }
    if ((o.showPhoto === false || (o.showPhoto !== undefined && o.image === 'gift')) && ['avatar','both'].includes(imageKind)) {
      image = imageKind === 'both' ? giftImage : ''; imageKind = image ? 'gift' : 'none';
    }
    const template = o.showName === false ? String(o.text || '').replace(/\{(?:nome|usuario)\}/g,'').replace(/\s+/g,' ').trim() : o.text;
    const alert = {
      screen: Number.isInteger(o.screen) && o.screen >= 1 && o.screen <= 100 ? o.screen : 1,
      videoBehind: o.videoBehind === true,
      id: uid(), rule: r.name, show: !!o.show, text: this.fill(template, ev), image: image || '',
      imageKind, avatar, giftImage, gift: ev.gift ? { name: ev.gift.name, count: ev.gift.count, total: ev.gift.total } : null,
      user: ev.user ? { uniqueId: ev.user.uniqueId, nickname: ev.user.nickname } : null,
      duration: Number(o.duration) || 5, color: o.color || '#ff4d6d', animation: o.animation || 'pop',
      sound: r.sound?.src ? { src: r.sound.src, volume: Number(r.sound.volume ?? 1) } : null,
      video: r.video ? normalizeVideoAction(r.video, this.listVideos()) : null,
      tts: this.config.tts.readEvents && ruleSpeechEnabled(r) ? noEmoji(this.fill(r.tts, ev)) : ''
    };
    if (alert.show || alert.sound || alert.tts || alert.video) this.emit('alert', alert);
    this.addLog('regra', `"${r.name}" disparada por ${ev.user?.nickname || 'alguém'}`);
    if (r.keyAction) {
      const keyAction = normalizeKeyAction(r.keyAction);
      if (keyAction) this.emitAdmin('keyActionPreview', { ...keyAction, ruleId: r.id, ruleName: r.name, ...(testId ? { testId } : {}) });
    }
    // Ações no OBS rodam no navegador do streamer (o painel fala com o OBS do PC dele)
    if (r.obsScene || r.obsSource) this.emitAdmin('obsAction', { scene: r.obsScene, source: r.obsSource, seconds: Number(o.duration) || 5 });
    if (r.webhook) callWebhook(this, r.webhook, r, ev);
    if (Number(r.timerAdd)) this.timerAdd(Number(r.timerAdd), `regra ${r.name}`);
    if (r.wheel) this.spinWheel(ev.user);
  }

  // ---------------- Timer ----------------
  timerState() {
    const remaining = this.timer.running ? Math.max(0, this.timer.endsAt - Date.now()) : this.timer.remaining;
    return { running: this.timer.running, remaining, title: this.config.timer.title, serverNow: Date.now() };
  }
  timerEmit() { this.emit('timer', this.timerState()); }
  timerAdd(seconds, reason) {
    seconds = Number(seconds) || 0;
    if (!seconds) return;
    const max = (Number(this.config.timer.maxHours) || 24) * 3600000;
    const next = Math.min(max, Math.max(0, this.timerState().remaining + seconds * 1000));
    if (this.timer.running) this.timer.endsAt = Date.now() + next; else this.timer.remaining = next;
    this.timerEmit();
    if (reason) this.emit('timerAdded', { seconds: Math.round(seconds), reason });
  }
  timerAction(a, seconds) {
    const t = this.timer;
    if (a === 'start' && !t.running && t.remaining > 0) { t.running = true; t.endsAt = Date.now() + t.remaining; }
    if (a === 'pause' && t.running) { t.remaining = Math.max(0, t.endsAt - Date.now()); t.running = false; }
    if (a === 'reset') { t.running = false; t.remaining = this.config.timer.startMinutes * 60000; }
    if (a === 'add') this.timerAdd(seconds, 'manual');
    this.timerEmit();
  }
  // Kakashi sensei: reage aos eventos e puxa conversa com o chat parado
  kakashiReact(ev) {
    if (['chat', 'gift', 'follow', 'join'].includes(ev.type)) this.kakashiEventAt = Date.now();
    const r = kakashiReaction(this.config.kakashi, ev, this.kakashiState);
    if (!r) return;
    this.kakashiLastAt = Date.now();
    // Com a Muzi conectada, a fala fixa espera um pouco pela fala dela (voz
    // neural falando o nome). Se ela mandar, a fixa é suprimida; se não
    // mandar a tempo, a fixa toca como sempre.
    if (BRIDGE_HOLD_MS > 0 && bridgeOnline(this.id) && ['join', 'follow', 'gift', 'chat'].includes(r.kind)) {
      if (this.bridgePending.length >= 20) { const old = this.bridgePending.shift(); clearTimeout(old.timer); this.emit('kakashi', old.reaction); }
      const item = { kind: r.kind, nome: (r.user?.nickname || '').toLowerCase(), seq: ev.bridgeSeq || 0, reaction: r, timer: null };
      item.timer = setTimeout(() => {
        this.bridgePending = this.bridgePending.filter(x => x !== item);
        this.emit('kakashi', r);
      }, BRIDGE_HOLD_MS);
      item.timer.unref?.();
      this.bridgePending.push(item);
      return;
    }
    this.emit('kakashi', r);
  }
  // Fala vinda da Muzi: prioridade na fila e suprime a fixa correspondente
  // se ela ainda estiver esperando/na fila.
  kakashiPonte(reaction, eventoId = 0) {
    let suprimiu = false;
    const nome = (reaction.user?.nickname || '').toLowerCase();
    this.bridgePending = this.bridgePending.filter(item => {
      const match = (eventoId && item.seq === eventoId) ||
        (item.kind === reaction.kind && (!nome || !item.nome || item.nome === nome));
      if (match) { clearTimeout(item.timer); suprimiu = true; return false; }
      return true;
    });
    this.kakashiLastAt = Date.now();
    this.kakashiEventAt = Date.now();
    this.emit('kakashi', reaction);
    return suprimiu;
  }
  kakashiTest(kind) {
    const user = fakeUser('Shinobi Teste');
    const ev = { join: { type: 'join', user }, follow: { type: 'follow', user },
      gift: { type: 'gift', user, gift: { name: 'Rosa', count: 1, total: 1 } },
      chat: { type: 'chat', user, comment: 'Kakashi sensei, conta uma piada?' } }[kind];
    const r = kind === 'idle' ? kakashiIdle(this.kakashiIdleIdx++)
      : ev && kakashiReaction({ ...this.config.kakashi, enabled: true }, ev, { last: {}, chatByUser: new Map() });
    if (r) { this.kakashiLastAt = Date.now(); this.emit('kakashi', r); }
    return !!r;
  }
  tick() {
    const K = normalizeKakashi(this.config.kakashi);
    if (K.enabled && K.idleEnabled && this.conn.status === 'conectado') {
      const quiet = Date.now() - Math.max(this.kakashiEventAt, this.kakashiLastAt);
      if (quiet > K.idleSeconds * 1000) {
        this.kakashiLastAt = Date.now();
        this.emit('kakashi', kakashiIdle(this.kakashiIdleIdx++));
      }
    }
    if (this.timer.running && Date.now() >= this.timer.endsAt) {
      this.timer.running = false; this.timer.remaining = 0; this.timerEmit();
      this.addLog('timer', 'O timer chegou a zero!');
      this.emit('alert', { id: uid(), show: true, text: '⏰ O tempo acabou!', image: '', duration: 6, color: '#ff006e', animation: 'zoom', sound: { src: 'preset:sirene', volume: 1 }, tts: '' });
    }
  }

  // ---------------- Roleta ----------------
  spinWheel(user) {
    const items = this.config.wheel.items.filter(i => i.label);
    if (!items.length) return;
    const total = items.reduce((s, i) => s + Math.max(0, Number(i.weight) || 1), 0);
    let r = Math.random() * total, idx = 0;
    for (; idx < items.length; idx++) { r -= Math.max(0, Number(items[idx].weight) || 1); if (r <= 0) break; }
    idx = Math.min(idx, items.length - 1);
    if (this.wheelQueue.length > 20) return;
    this.wheelQueue.push({ id: uid(), items, resultIndex: idx, user: user || null, spinSeconds: Number(this.config.wheel.spinSeconds) || 6, title: this.config.wheel.title });
    this.pumpWheel();
  }
  pumpWheel() {
    if (Date.now() < this.wheelBusyUntil || !this.wheelQueue.length) return;
    const spin = this.wheelQueue.shift();
    const total = (spin.spinSeconds + 4) * 1000;
    this.wheelBusyUntil = Date.now() + total;
    this.emit('wheel', spin);
    const label = spin.items[spin.resultIndex].label;
    this.addLog('roleta', `Roleta${spin.user ? ' de ' + spin.user.nickname : ''}: ${label}`);
    setTimeout(() => { if (this.config.wheel.announce) this.emit('speak', { text: `Roleta: ${noEmoji(label)}`, source: 'wheel' }); }, spin.spinSeconds * 1000 + 300);
    setTimeout(() => this.pumpWheel(), total + 50);
  }

  // ---------------- Simulador ----------------
  simulate(body = {}) {
    const user = fakeUser(body.name);
    switch (body.type) {
      case 'chat': return this.handleEvent({ type: 'chat', user, comment: String(body.comment || 'Oi, tudo bem? 😄🔥').slice(0, 300) });
      case 'gift': {
        const all = this.giftList();
        const want = String(body.giftName || '').trim();
        // sorteia entre os presentes baratos que já têm foto oficial
        const withImg = all.filter(x => x.image), cheap = withImg.filter(x => x.diamonds <= 100);
        const pool = cheap.length ? cheap : (withImg.length ? withImg : FAKE_GIFTS.slice(0, 5));
        // se o nome não existe na lista, simula um presente com esse nome
        const c = want && catalogByName(want);
        const g = (want && (all.find(x => x.name.toLowerCase() === want.toLowerCase()) || (c && { id: c.id, name: c.name, diamonds: c.diamonds, image: c.image }) || { id: 'sim-' + want.toLowerCase().replace(/\W+/g, '-'), name: want, diamonds: 0, image: '' }))
          || pool[Math.floor(Math.random() * pool.length)];
        const count = Math.min(999, Math.max(1, Number(body.count) || 1));
        return this.handleEvent({ type: 'gift', user, gift: { id: g.id, name: g.name, image: g.image || catalogImage(g.name) || '', diamonds: g.diamonds, count, total: g.diamonds * count } });
      }
      case 'like': return this.handleEvent({ type: 'like', user, likes: { count: Math.min(500, Number(body.count) || 15), total: 0 } });
      case 'follow': case 'share': case 'subscribe': case 'join': return this.handleEvent({ type: body.type, user });
    }
  }

  testRule(id, testId = null) {
    const r = this.config.rules.find(x => x.id === id);
    if (!r) return false;
    const list = this.giftList(), want = String(r.trigger.giftName || '').trim().toLowerCase();
    const g = (want && list.find(x => giftMatches(x, want))) || list.find(x => x.image && x.diamonds >= (r.trigger.minDiamonds || 0)) || FAKE_GIFTS[2];
    this.executeRule(r, { type: r.trigger.type, user: fakeUser('Teste'), comment: r.trigger.command || 'mensagem de teste', gift: r.trigger.type === 'gift' ? { ...g, image: g.image || '', count: 3, total: g.diamonds * 3 } : null, likes: { count: 100 } }, testId);
    return true;
  }

  listVideos() {
    try { return fs.readdirSync(this.videosDir, { withFileTypes: true }).filter(f => f.isFile() && validVideoName(f.name)).map(f => f.name).sort(); } catch { return []; }
  }
  listSounds() {
    try { return fs.readdirSync(this.soundsDir).filter(f => /\.(mp3|wav|ogg|m4a|webm)$/i.test(f)); } catch { return []; }
  }
}

function getChannel(id) {
  if (channels.has(id)) return channels.get(id);
  const acc = loadJson(accFile(id), null);
  if (!acc) return null;
  const ch = new Channel(acc);
  channels.set(id, ch);
  return ch;
}

// Salvar, ticks e desligar canais parados
setInterval(() => { for (const ch of channels.values()) ch.tick(); }, 500);
setInterval(() => {
  for (const ch of channels.values()) {
    if (ch.dirty) ch.save();
    ch.emit('pointsTop', ch.topPoints(10));
    const listeners = (io.sockets.adapter.rooms.get(ch.room)?.size || 0) + (io.sockets.adapter.rooms.get(ch.room + ':edits')?.size || 0);
    if (listeners) ch.lastActivity = Date.now();
    if (!listeners && Date.now() - ch.lastActivity > IDLE_DISCONNECT_MIN * 60000) {
      if (ch.wantConnected) ch.disconnectLive('Desconectado por inatividade (nenhum painel ou overlay aberto).');
      if (!ch.wantConnected && !ch.timer.running && ['idle', 'waiting'].includes(ch.arena.phase)) { ch.arena.stop(); if (ch.dirty) ch.save(); channels.delete(ch.id); }
    }
  }
}, 5000);

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function pickImage(img) {
  if (!img) return '';
  if (typeof img === 'string') return img;
  return img.urlList?.[0] || img.url_list?.[0] || img.url?.[0] || img.urls?.[0] || '';
}
function normalizeGiftList(raw) {
  const list = Array.isArray(raw) ? raw : (raw?.gifts || raw?.giftList || []);
  return list.map(g => ({ id: String(g.id ?? g.giftId ?? ''), name: g.name || g.giftName || '', diamonds: g.diamondCount ?? g.diamond_count ?? 0, image: pickImage(g.image) || pickImage(g.icon) || '' }))
    .filter(g => g.name).sort((a, b) => a.diamonds - b.diamonds);
}
function normUser(u = {}) {
  const uniqueId = u.uniqueId || u.displayId || u.unique_id || '';
  return {
    id: String(u.userId || u.id || uniqueId), uniqueId,
    nickname: u.nickname || uniqueId || 'alguém',
    avatar: u.profilePicture?.urls?.[0] || pickImage(u.profilePicture) || pickImage(u.avatarMedium) || pickImage(u.avatarLarge) || pickImage(u.avatarThumb) || '',
    isFollower: (u.followRole ?? u.followInfo?.followStatus ?? 0) > 0
  };
}
const FAKE_NAMES = ['Ana', 'Lucas', 'Bia', 'Pedro', 'Julia', 'Gabriel', 'Lara', 'Rafa', 'Duda', 'Caio'];
const FAKE_GIFTS = [
  { id: '5655', name: 'Rose', diamonds: 1 }, { id: '5269', name: 'TikTok', diamonds: 1 },
  { id: '5487', name: 'Finger Heart', diamonds: 5 }, { id: '6064', name: 'GG', diamonds: 1 },
  { id: '5879', name: 'Doughnut', diamonds: 30 }, { id: '6267', name: 'Corgi', diamonds: 299 },
  { id: '6369', name: 'Lion', diamonds: 29999 }, { id: '7934', name: 'Universe', diamonds: 34999 }
];
function fakeUser(name) {
  const n = String(name || FAKE_NAMES[Math.floor(Math.random() * FAKE_NAMES.length)]).slice(0, 30);
  const id = n.toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(Math.random() * 90 + 10);
  return { id, uniqueId: id, nickname: n, avatar: `/img/avatar.svg?n=${encodeURIComponent(n)}`, isFollower: true };
}

// Webhook: só endereços públicos (evita acesso à rede interna do servidor)
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const l = ip.toLowerCase();
  return l === '::1' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:');
}
async function callWebhook(ch, url, r, ev) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) throw new Error('use http ou https');
    const { address } = await dns.lookup(u.hostname);
    if (isPrivateIp(address)) throw new Error('endereço não permitido');
    const res = await fetch(u, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ regra: r.name, evento: ev.type, usuario: ev.user, presente: ev.gift || null, mensagem: ev.comment || null }) });
    ch.addLog('acao', `Webhook chamado (${res.status})`);
  } catch (e) { ch.addLog('erro', `Webhook: ${e.message}`); }
}

// ---------------------------------------------------------------------------
// API: contas
// ---------------------------------------------------------------------------
const LOGIN_RE = /^[a-z0-9._-]{3,30}$/;
app.post('/api/register', (req, res) => {
  if (tooMany(req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Espere alguns minutos.' });
  const login = String(req.body?.login || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const tiktok = String(req.body?.tiktok || '').trim().replace(/^@/, '').slice(0, 40);
  if (!LOGIN_RE.test(login)) return res.status(400).json({ error: 'O usuário deve ter de 3 a 30 letras, números, ponto, traço ou _.' });
  if (password.length < 6) return res.status(400).json({ error: 'A senha precisa ter pelo menos 6 caracteres.' });
  if (index.byLogin.has(login)) return res.status(409).json({ error: 'Esse usuário já existe.' });
  const id = uid(12), token = uid(24), overlayKey = uid(12);
  const { salt, hash } = hashPassword(password);
  const config = defaultConfig(); config.username = tiktok;
  const acc = { id, login, salt, hash, tokens: [token], overlayKey, created: Date.now(), config, points: {} };
  const refCode = normCode(req.body?.ref); if (refCode && index.byAffiliate.has(refCode)) acc.referredBy = refCode;
  saveJson(accFile(id), acc);
  index.byLogin.set(login, id); index.byToken.set(token, id); index.byOverlay.set(overlayKey, id);
  res.json({ token });
});
app.post('/api/login', (req, res) => {
  if (tooMany(req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Espere alguns minutos.' });
  const login = String(req.body?.login || '').trim().toLowerCase();
  const id = index.byLogin.get(login);
  const ch = id && getChannel(id);
  if (!ch || !checkPassword(String(req.body?.password || ''), ch.acc)) return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
  const token = uid(24);
  ch.acc.tokens = [...(ch.acc.tokens || []).slice(-4), token];
  index.byToken.set(token, id);
  ch.save();
  res.json({ token });
});

// ---------------------------------------------------------------------------
// Entrar com o Google (OAuth 2.0, fluxo com código no servidor)
// Variáveis: GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (Google Cloud → Credenciais)
// ---------------------------------------------------------------------------
const G_ID = process.env.GOOGLE_CLIENT_ID || '';
const G_KEY = process.env.GOOGLE_CLIENT_SECRET || '';
const googleReady = !!(G_ID && G_KEY);
const desktopGoogleCodes = new DesktopGoogleCodes();
const googleStates = new Map(); // state -> { exp, link: id da conta (quando é pra ligar numa conta existente) }
function siteBase(req) {
  if (/^https:\/\//i.test(configuredAppUrl)) return configuredAppUrl.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}
function readCookie(req, name) {
  const m = String(req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
function googleLoginFromEmail(email, name) {
  let base = String(email || '').split('@')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  if (base.length < 3) base = (normName(name).replace(/[^a-z0-9]/g, '') || 'usuario').slice(0, 24);
  if (base.length < 3) base = 'usuario';
  let login = base;
  for (let i = 0; index.byLogin.has(login); i++) login = base + Math.floor(Math.random() * 9000 + 1000);
  return login;
}
app.get('/api/site', (_req, res) => res.json({ google: googleReady }));
function newGoogleState(link, ref = '', desktop = null) {
  const now = Date.now();
  for (const [k, v] of googleStates) if (v.exp < now) googleStates.delete(k);
  const state = uid(24);
  googleStates.set(state, { exp: now + 10 * 60e3, link, ref, desktop });
  return state;
}
// Painel: ligar o Google numa conta que já existe (código de uso único, sem o token no endereço)
app.post('/api/google/link-start', auth, (req, res) => {
  if (!googleReady) return res.status(503).json({ error: 'O login com Google ainda não foi ligado neste site.' });
  res.json({ url: '/auth/google?s=' + newGoogleState(req.ch.id) });
});
// Começa o login com Google
app.get('/auth/google', (req, res) => {
  if (!googleReady) return res.redirect('/?erro=google-off#entrar');
  let desktop;
  try { desktop = parseDesktopGoogle(req.query); } catch { return res.status(400).send('Retorno desktop inválido.'); }
  let state = String(req.query.s || '');
  if (desktop && state) return res.status(400).send('Retorno desktop inválido.');
  const pending = state && googleStates.get(state);
  if (state && (!pending || pending.exp < Date.now() || !pending.link)) return res.redirect('/?erro=google-expirou#entrar');
  if (!state) state = newGoogleState(null, normCode(req.query.ref), desktop);
  res.setHeader('Set-Cookie', `g_state=${state}; Path=/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${req.secure ? '; Secure' : ''}`);
  const q = new URLSearchParams({ client_id: G_ID, redirect_uri: siteBase(req) + '/auth/google/callback', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q);
});
app.get('/auth/google/callback', async (req, res) => {
  const state = String(req.query.state || ''), saved = googleStates.get(state);
  const valid = googleReady && saved && saved.exp >= Date.now() && readCookie(req, 'g_state') === state;
  if (!valid) return res.redirect('/?erro=google-expirou#entrar');
  googleStates.delete(state);
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  const fail = code => res.redirect(saved.desktop ? desktopRedirect(saved.desktop,{error:code}) : `/?erro=${code}#entrar`);
  if (req.query.error) return fail('google-cancelado');
  res.setHeader('Set-Cookie', `g_state=; Path=/auth/google; HttpOnly; SameSite=Lax; Max-Age=0`);
  try {
    const tok = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: String(req.query.code || ''), client_id: G_ID, client_secret: G_KEY, redirect_uri: siteBase(req) + '/auth/google/callback', grant_type: 'authorization_code' })
    }).then(r => r.json());
    if (!tok.access_token) throw new Error(tok.error_description || tok.error || 'sem access_token');
    const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + tok.access_token } }).then(r => r.json());
    if (!info.sub || !info.email || info.email_verified === false) throw new Error('conta Google sem e-mail confirmado');
    const google = { sub: String(info.sub), email: String(info.email).toLowerCase(), name: String(info.name || '').slice(0, 80), picture: String(info.picture || '') };
    let id = index.byGoogle.get(google.sub);
    if (saved.link) {
      // ligar numa conta existente
      if (id && id !== saved.link) return res.redirect('/painel?google=em-uso');
      const ch = getChannel(saved.link); if (!ch) return fail('sessao');
      if (ch.acc.google?.sub && ch.acc.google.sub !== google.sub) index.byGoogle.delete(ch.acc.google.sub);
      ch.acc.google = google; index.byGoogle.set(google.sub, ch.id); ch.save();
      return res.redirect('/painel?google=ligado');
    }
    if (!id) {
      // primeira vez: cria a conta (sem senha; dá pra criar uma depois no painel)
      id = uid(12);
      const login = googleLoginFromEmail(google.email, google.name), overlayKey = uid(12);
      const acc = { id, login, tokens: [], overlayKey, created: Date.now(), config: defaultConfig(), points: {}, google };
      if (saved.ref && index.byAffiliate.has(saved.ref)) acc.referredBy = saved.ref;
      saveJson(accFile(id), acc);
      index.byLogin.set(login, id); index.byOverlay.set(overlayKey, id); index.byGoogle.set(google.sub, id);
    }
    const ch = getChannel(id); if (!ch) return fail('google-erro');
    ch.acc.google = { ...ch.acc.google, ...google };
    if (saved.desktop) {
      ch.save();
      const code = desktopGoogleCodes.issue(id, saved.desktop);
      return res.redirect(desktopRedirect(saved.desktop,{code}));
    }
    const token = uid(24);
    ch.acc.tokens = [...(ch.acc.tokens || []).slice(-4), token];
    index.byToken.set(token, id); ch.save();
    res.redirect('/painel#t=' + token);
  } catch (e) {
    console.error('[google]', e?.message || e);
    fail('google-erro');
  }
});
// O retorno ao Windows leva apenas um código curto; a sessão é emitida por HTTPS.
app.post('/api/desktop/google/exchange', (req, res) => {
  res.setHeader('Cache-Control','no-store');
  if (tooMany(req.ip)) return res.status(429).json({error:'Muitas tentativas. Aguarde.'});
  const id = desktopGoogleCodes.redeem(req.body);
  const ch = id && getChannel(id);
  if (!ch) return res.status(401).json({error:'Código inválido ou expirado. Entre novamente.'});
  const token = uid(24);
  ch.acc.tokens = [...(ch.acc.tokens || []).slice(-4), token];
  index.byToken.set(token,id);
  ch.save();
  res.json({token});
});
app.post('/api/google/unlink', auth, (req, res) => {
  const acc = req.ch.acc;
  if (!acc.google) return res.json({ ok: true });
  if (!acc.hash) return res.status(400).json({ error: 'Crie uma senha antes de desligar o Google, senão você não consegue mais entrar.' });
  index.byGoogle.delete(acc.google.sub); delete acc.google; req.ch.save();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Ponte Muzi ("Conectar a Muzi")
// A Muzi acompanha a live de fora: lê os eventos recentes, gera a voz neural
// falando o nome da pessoa e manda a fala pronta pro Kakashi tocar.
// Autenticação: código de conexão gerado no painel (guardado só como hash
// SHA-256 na conta) ou, como alternativa, KAKASHI_BRIDGE_TOKEN do ambiente
// vinculado à conta de KAKASHI_BRIDGE_USER. Sem nenhum dos dois, os
// endpoints da ponte respondem 404 (ponte desligada, nada vaza).
// ---------------------------------------------------------------------------
const bridgeRate = new Map(); // chave -> timestamps (janela de 1 min)
function bridgeLimited(key, max) {
  const now = Date.now();
  const hits = (bridgeRate.get(key) || []).filter(t => now - t < 60000);
  hits.push(now); bridgeRate.set(key, hits);
  if (bridgeRate.size > 5000) bridgeRate.clear();
  return hits.length > max;
}
function bridgeOnline(id) {
  const st = bridgeState.get(id);
  return !!st && Date.now() - st.lastSeenAt < BRIDGE_ONLINE_MS;
}
function bridgeTouch(ch) {
  const was = bridgeOnline(ch.id);
  const st = bridgeState.get(ch.id) || {};
  st.lastSeenAt = Date.now();
  bridgeState.set(ch.id, st);
  if (!was) ch.emitAdmin('kakashiBridge', bridgeStatus(ch)); // virou "Conectada"
  return st;
}
function bridgeStatus(ch) {
  const st = bridgeState.get(ch.id) || {};
  const viaPainel = !!ch.acc.kakashiBridge?.hash;
  const viaEnv = !!BRIDGE_ENV_TOKEN && BRIDGE_ENV_USER === String(ch.acc.login).toLowerCase();
  return {
    configurada: viaPainel || viaEnv,
    origem: viaPainel ? 'painel' : viaEnv ? 'ambiente' : null,
    conectada: bridgeOnline(ch.id),
    codigoGeradoEm: ch.acc.kakashiBridge?.createdAt || null,
    ultimaVez: st.lastSeenAt || null,
    ultimaFala: st.lastFala || ch.acc.kakashiBridge?.lastFala || null
  };
}
function bridgeAuth(req, res, next) {
  if (!BRIDGE_ENV_TOKEN && !index.byBridge.size) return res.status(404).json({ error: 'Ponte desligada.' });
  const falhas = (bridgeRate.get('falha:' + req.ip) || []).filter(t => Date.now() - t < 600000);
  if (falhas.length >= 30) return res.status(429).json({ error: 'Muitas tentativas. Espere alguns minutos.' });
  const header = req.get('x-ponte-token') || (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const token = String(header || '').trim();
  let ch = null;
  if (token) {
    const id = index.byBridge.get(bridgeHash(token));
    if (id) ch = getChannel(id);
    else if (BRIDGE_ENV_TOKEN && BRIDGE_ENV_USER) {
      const a = Buffer.from(bridgeHash(token), 'hex'), b = Buffer.from(bridgeHash(BRIDGE_ENV_TOKEN), 'hex');
      if (crypto.timingSafeEqual(a, b)) {
        const envId = index.byLogin.get(BRIDGE_ENV_USER);
        if (envId) ch = getChannel(envId);
      }
    }
  }
  if (!ch) {
    bridgeRate.set('falha:' + req.ip, [...falhas, Date.now()]);
    return res.status(401).json({ error: 'Código de conexão inválido.' });
  }
  req.ch = ch;
  next();
}
function pontePing(ch) {
  bridgeTouch(ch);
  return { ok: true, usuario: ch.acc.login, kakashiLigado: normalizeKakashi(ch.config.kakashi).enabled, live: ch.conn.status };
}
function ponteEventos(req, res) {
  const ch = req.ch;
  if (bridgeLimited('eventos:' + ch.id, 240)) return res.status(429).json({ error: 'Polling rápido demais.' });
  bridgeTouch(ch);
  const desde = Math.max(0, Math.floor(Number(req.query.desde) || 0));
  const eventos = ch.bridgeEvents.filter(e => e.id > desde);
  res.json({ eventos, cursor: ch.bridgeSeq, agora: Date.now(), live: ch.conn.status, kakashiLigado: normalizeKakashi(ch.config.kakashi).enabled });
}
function ponteFala(req, res) {
  const ch = req.ch, b = req.body || {};
  if (bridgeLimited('fala:' + ch.id, 40)) return res.status(429).json({ error: 'Muitas falas em pouco tempo.' });
  const texto = String(b.texto || '').trim().slice(0, 300);
  if (!texto) return res.status(400).json({ error: 'Falta o texto da fala.' });
  const nome = String(b.nome || '').trim().slice(0, 60);
  const pergunta = String(b.pergunta || '').trim().slice(0, 200);
  const avatar = /^https:\/\//i.test(String(b.avatar || '')) ? String(b.avatar).slice(0, 500) : '';
  const r = ponteReacao(b.reacao || 'generico');
  if (!r) return res.status(400).json({ error: 'Reação inválida (entrou, seguiu, presente, pergunta, espera ou generico).' });
  let audioData = null;
  if (b.audioBase64) {
    const b64 = String(b.audioBase64).replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '');
    if (b64.length > 2_900_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64))
      return res.status(400).json({ error: 'Áudio inválido ou grande demais (máx. 2 MB).' });
    const buf = Buffer.from(b64, 'base64');
    if (buf.length > 2 * 1024 * 1024) return res.status(413).json({ error: 'Áudio grande demais (máx. 2 MB).' });
    if (!validMp3(buf)) return res.status(400).json({ error: 'O áudio precisa ser MP3.' });
    audioData = 'data:audio/mpeg;base64,' + buf.toString('base64');
  }
  const reaction = {
    kind: r.kind, effect: r.effect, audio: null, audioData,
    caption: texto, ponte: true,
    user: nome ? { nickname: nome, uniqueId: '', avatar } : null,
    bubble: pergunta ? { nickname: nome || 'shinobi', text: pergunta } : null
  };
  const suprimiuFixa = ch.kakashiPonte(reaction, Math.floor(Number(b.eventoId) || 0));
  const st = bridgeTouch(ch);
  st.lastFala = { texto, nome, reacao: String(b.reacao || 'generico'), em: Date.now() };
  if (ch.acc.kakashiBridge) { ch.acc.kakashiBridge.lastFala = st.lastFala; ch.save(); }
  ch.emitAdmin('kakashiBridge', bridgeStatus(ch));
  res.json({ ok: true, suprimiuFixa });
}

// Autenticação das rotas do painel (o painel de administração fica mais abaixo)
function auth(req, res, next) {
  const token = req.get('x-token') || '';
  const id = index.byToken.get(token);
  const ch = id && getChannel(id);
  if (!ch || !(ch.acc.tokens || []).includes(token)) return res.status(401).json({ error: 'Sessão expirada. Entre de novo.' });
  req.ch = ch; req.token = token;
  next();
}

app.post('/api/logout', auth, (req, res) => {
  req.ch.acc.tokens = req.ch.acc.tokens.filter(t => t !== req.token);
  index.byToken.delete(req.token); req.ch.save();
  res.json({ ok: true });
});
app.post('/api/password', auth, (req, res) => {
  const { current, next } = req.body || {};
  if (req.ch.acc.hash && !checkPassword(String(current || ''), req.ch.acc)) return res.status(403).json({ error: 'Senha atual incorreta.' });
  if (String(next || '').length < 6) return res.status(400).json({ error: 'A nova senha precisa ter pelo menos 6 caracteres.' });
  Object.assign(req.ch.acc, hashPassword(String(next)));
  for (const t of req.ch.acc.tokens) if (t !== req.token) index.byToken.delete(t);
  req.ch.acc.tokens = [req.token];
  req.ch.save();
  res.json({ ok: true });
});
app.post('/api/overlay-key/reset', auth, (req, res) => {
  const ch = req.ch, old = ch.acc.overlayKey, key = uid(12);
  index.byOverlay.delete(old); index.byOverlay.set(key, ch.id);
  const oldDir = ch.soundsDir; ch.acc.overlayKey = key; ch.soundsDir = path.join(SOUNDS_ROOT, key);
  if (fs.existsSync(oldDir)) fs.renameSync(oldDir, ch.soundsDir);
  const oldVideos = ch.videosDir; ch.videosDir = path.join(VIDEOS_ROOT, key);
  if (fs.existsSync(oldVideos)) fs.renameSync(oldVideos, ch.videosDir);
  ch.save();
  io.in(ch.room + ':edits').disconnectSockets(true);
  io.in(ch.room).fetchSockets().then(ss => ss.forEach(s => { if (!s.data.admin) s.disconnect(true); }));
  res.json({ overlayKey: key });
});

// ---------------------------------------------------------------------------
// API: painel
// ---------------------------------------------------------------------------
// Administrador: busca a lista completa de presentes agora (precisa estar conectado numa live)
app.post('/api/presentes/buscar', auth, async (req, res) => {
  if (!req.ch.isAdmin()) return res.status(403).json({ error: 'Só o administrador do site pode fazer isso.' });
  const conn = req.ch.connection;
  if (!conn || !conn.roomId) return res.status(409).json({ error: 'Conecte numa live primeiro. A lista de presentes vem da sala da live.' });
  await fetchTikTokGiftList(conn, true);
  res.json(giftFetchInfo());
});

// Catálogo público (sem dados de conta): usado nas prévias dos overlays e na página inicial
app.get('/api/presentes', (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json(catalogList().map(({ id, name, names, diamonds, image }) => ({ id, name, names, diamonds, image })));
});

app.get('/api/me', auth, (req, res) => {
  const ch = req.ch;
  res.json({ referredBy: ch.acc.referredBy || '', affiliateOpen: site.affiliate.enabled || !!ch.acc.affiliate, account: { hasPassword: !!ch.acc.hash, google: ch.acc.google ? { email: ch.acc.google.email } : null, googleReady }, premium: ch.premiumInfo(), plans: PLANS, paymentsReady: !!mpClient, login: ch.acc.login, overlayKey: ch.acc.overlayKey, config: ch.config, conn: ch.conn, stats: ch.publicStats(), timer: ch.timerState(), log: ch.log.slice(-80), gifts: ch.giftList(), giftFetch: ch.isAdmin() ? giftFetchInfo() : null, pointsTop: ch.topPoints(10), battle: ch.battleState(), arena: ch.arena.state(), arenaEffects: ARENA_EFFECTS, arenaPresets: ARENA_PRESETS, sounds: ch.listSounds(), videos: ch.listVideos(), kakashiBridge: bridgeStatus(ch), videoMaxMb: MAX_VIDEO_MB, videoLimit: MAX_VIDEOS, siteKey: !!SITE_EULER_KEY });
});
app.post('/api/screens', auth, (req,res)=>{
  const ch=req.ch, names=ch.config.alertScreens;
  const id=req.body?.id ?? names.length+1;
  if(!Number.isInteger(id) || id<1 || id>names.length+1 || id>100)
    return res.status(400).json({error:'Tela inválida ou limite de 100 telas atingido.'});
  if(id>names.length && id>5 && !ch.isPremium())return res.status(403).json({error:'A partir da 6ª tela, é necessário o Premium.'});
  names[id-1]=String(req.body?.name || '').trim().slice(0,40);
  ch.save();
  ch.emitAdmin('screens',names);
  res.json({id,names});
});
app.post('/api/config', auth, (req, res) => {
  const ch = req.ch, prevUser = ch.config.username;
  const body = JSON.stringify(req.body || {});
  if (body.length > 300000) return res.status(413).json({ error: 'Configuração grande demais.' });
  const next = deepMerge(defaultConfig(), req.body || {});
  next.v = 6;
  // The separate screens endpoint owns the list; stale panel tabs cannot erase a new screen.
  next.alertScreens = ch.config.alertScreens;
  next.tts.voice = TTS_VOICE;
  next.tts.pitch = 1;
  next.kakashi = normalizeKakashi(next.kakashi); // inclui validar o link do painel da Muzi (só https)
  if(!Array.isArray(next.rules)||next.rules.length>100)return res.status(400).json({error:'Use até 100 regras.'});
  if(!ch.isPremium() && next.rules.length>7){
    const old=new Set(ch.config.rules.map(r=>r.id));
    if(next.rules.some(r=>!old.delete(r?.id)))return res.status(403).json({error:'A partir da 8ª regra, é necessário o Premium.'});
  }
  const videos = ch.listVideos();
  for (const r of next.rules) {
    if (!r || typeof r !== 'object') return res.status(400).json({error:'Regra inválida.'});
    // Validação no servidor: apenas teclas conhecidas, até quatro por ação.
    const previous = ch.config.rules.find(old => old.id === r.id);
    const rawKeyAction = Object.hasOwn(r, 'keyAction') ? r.keyAction : previous?.keyAction;
    r.keyAction = normalizeKeyAction(rawKeyAction);
    if (rawKeyAction?.enabled === true && !r.keyAction) return res.status(400).json({error:'Selecione de uma a quatro teclas válidas.'});
    // Preserve o estado explícito e nunca apague a frase ao desativar.
    r.tts = typeof r.tts === 'string' ? r.tts : '';
    r.ttsEnabled = ruleSpeechEnabled(r);
    if (r.ttsEnabled && !r.tts.trim()) return res.status(400).json({error:'Escreva o texto de fala ou desative a voz da regra.'});
    if (r.overlay && typeof r.overlay === 'object') {
      const screen = r.overlay.screen ?? previous?.overlay?.screen;
      r.overlay.screen = Number.isInteger(screen) && screen >= 1 && screen <= next.alertScreens.length ? screen : 1;
    }
    r.video = normalizeVideoAction(r.video, videos);
  }
  ch.config = next;
  ch.save();
  ch.emit('config', ch.overlayConfig());
  ch.battleEmit();
  ch.emitAdmin('config', ch.config);
  if (prevUser !== ch.config.username && ch.wantConnected) ch.connectLive();
  res.json({ ok: true });
});
app.post('/api/connect', auth, (req, res) => { req.ch.connectLive(); res.json({ ok: true }); });
app.post('/api/disconnect', auth, async (req, res) => { await req.ch.disconnectLive(); res.json({ ok: true }); });
app.post('/api/simulate', auth, (req, res) => { req.ch.simulate(req.body); res.json({ ok: true }); });
app.post('/api/kakashi/test', auth, (req, res) => res.json({ ok: req.ch.kakashiTest(String(req.body?.kind || '')) }));
// Opção PRINCIPAL do Kakashi: o painel "Kakashi Interativo da Live" que já
// existe no Muse, incorporado ao Faísca pelo link público (compartilhar).
// O painel não é refeito aqui; o Faísca só mostra ele dentro do overlay.
app.post('/api/kakashi/painel', auth, (req, res) => {
  const ch = req.ch;
  const bruto = String(req.body?.url || '').trim();
  const url = bruto ? validPanelUrl(bruto) : '';
  if (bruto && !url) return res.status(400).json({ error: 'Link inválido. Cole o link público do painel, começando com https://' });
  ch.config.kakashi = { ...normalizeKakashi(ch.config.kakashi), panelUrl: url };
  ch.save();
  ch.emit('config', ch.overlayConfig());
  ch.emitAdmin('config', ch.config);
  res.json({ ok: true, panelUrl: url, overlay: panelEmbedUrl(url, 'overlay'), palco: panelEmbedUrl(url, 'palco') });
});
// Confere se a página do painel aceita ser incorporada (iframe). Só consulta
// o domínio do Muse, pra não virar buscador de URL qualquer no servidor.
app.post('/api/kakashi/painel/verificar', auth, async (req, res) => {
  const url = validPanelUrl(req.body?.url || req.ch.config.kakashi?.panelUrl || '');
  if (!url) return res.json({ verificado: false, incorporavel: null, motivo: 'Nenhum link válido pra conferir.' });
  const host = new URL(url).hostname.toLowerCase();
  if (host !== 'muse.ai' && !host.endsWith('.muse.ai'))
    return res.json({ verificado: false, incorporavel: null, motivo: 'Link fora do muse.ai: não deu pra conferir automaticamente. Veja a prévia abaixo.' });
  try {
    const r = await fetch(panelEmbedUrl(url, 'palco'), { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'FaiscaLive/6.13 (checagem de incorporacao)' } });
    const bloqueio = frameBlockReason(r.headers);
    try { await r.body?.cancel(); } catch {}
    if (!r.ok) return res.json({ verificado: true, incorporavel: false, motivo: `O link respondeu ${r.status}. Confira se ele é o link atual do compartilhar e se o painel foi sincronizado.` });
    if (bloqueio) return res.json({ verificado: true, incorporavel: false, motivo: `A página bloqueia incorporação (${bloqueio}). Use o link direto do palco como fonte de navegador no OBS/LIVE Studio.` });
    res.json({ verificado: true, incorporavel: true, motivo: 'A página aceita incorporação. Se a prévia ficar em branco, use o link direto do palco.' });
  } catch {
    res.json({ verificado: false, incorporavel: null, motivo: 'Não deu pra conferir o link agora. Veja a prévia abaixo; se ficar em branco, use o link direto do palco.' });
  }
});
// "Conectar a Muzi": gera o código de conexão (mostrado uma única vez; no
// servidor fica só o hash), mostra o status e desconecta (revoga o código).
app.get('/api/kakashi/ponte/status', auth, (req, res) => res.json(bridgeStatus(req.ch)));
app.post('/api/kakashi/ponte/conectar', auth, (req, res) => {
  const ch = req.ch;
  if (ch.acc.kakashiBridge?.hash) index.byBridge.delete(ch.acc.kakashiBridge.hash);
  const codigo = 'muzi_' + crypto.randomBytes(32).toString('base64url');
  ch.acc.kakashiBridge = { hash: bridgeHash(codigo), createdAt: Date.now() };
  index.byBridge.set(ch.acc.kakashiBridge.hash, ch.id);
  bridgeState.delete(ch.id);
  ch.save();
  ch.emitAdmin('kakashiBridge', bridgeStatus(ch));
  res.json({ codigo, status: bridgeStatus(ch) });
});
app.post('/api/kakashi/ponte/desconectar', auth, (req, res) => {
  const ch = req.ch;
  if (ch.acc.kakashiBridge?.hash) index.byBridge.delete(ch.acc.kakashiBridge.hash);
  delete ch.acc.kakashiBridge;
  bridgeState.delete(ch.id);
  ch.save();
  ch.emitAdmin('kakashiBridge', bridgeStatus(ch));
  res.json({ ok: true, status: bridgeStatus(ch) });
});
app.post('/api/rule/test', auth, (req, res) => {
  const testId = typeof req.body?.testId === 'string' && /^[a-f0-9]{32}$/.test(req.body.testId) ? req.body.testId : null;
  res.json({ ok: req.ch.testRule(req.body?.id, testId) });
});
app.post('/api/stats/reset', auth, (req, res) => { const ch = req.ch; ch.stats = ch.emptyStats(); ch.likeCounters.clear(); ch.emit('stats', ch.publicStats()); res.json({ ok: true }); });
app.post('/api/timer/:action', auth, (req, res) => { req.ch.timerAction(req.params.action, Number(req.body?.seconds) || 0); res.json(req.ch.timerState()); });
app.post('/api/wheel/spin', auth, (req, res) => { req.ch.spinWheel(null); res.json({ ok: true }); });
app.post('/api/speak', auth, (req, res) => {
  res.status(503).json({ error: 'Narração temporariamente desativada.' });
});
app.post('/api/alert', auth, (req, res) => {
  const b = req.body || {};
  const video = normalizeVideoAction(b.video, req.ch.listVideos());
  if (b.video && !video) return res.status(400).json({ error: 'Vídeo não encontrado.' });
  req.ch.emit('alert', { id: uid(), screen: b.screen, video, show: true, text: String(b.text || '').slice(0, 200), image: '', duration: 5, color: b.color || '#ff4d6d', animation: 'pop', sound: b.sound ? { src: b.sound, volume: 1 } : null, tts: '' });
  res.json({ ok: true });
});
app.get('/api/points', auth, (req, res) => res.json(req.ch.topPoints(300)));
// Jogo Arena: simulador e controles
function needPremium(req, res, next) {
  if (req.ch.isPremium()) return next();
  res.status(402).json({ error: 'Esta função é do Premium. Assine na aba Premium.', premium: true });
}
app.post('/api/arena/:action', auth, needPremium, (req, res) => {
  const ch = req.ch, A = ch.arena, a = req.params.action, b = req.body || {};
  const side = b.side === 1 || b.side === '1' ? 1 : b.side === 0 || b.side === '0' ? 0 : null;
  switch (a) {
    case 'join': A.join(fakeUser(b.name), 'teste'); break;
    case 'power': A.powerup(fakeUser('Teste'), String(b.effect || ''), 1, side); break;
    case 'cheer': { for (let i = 0; i < 5; i++) A.onChat(fakeUser(), side === 1 ? '2' : '1'); break; }
    case 'energy': if (side !== null) { A.addEnergy(side, 40); A.emit(); } break;
    case 'skip': A.skip(); break;
    case 'reset': A.reset(); break;
    case 'champions-reset': A.resetChampions(); break;
    default: return res.status(400).json({ error: 'Ação desconhecida.' });
  }
  res.json(A.state());
});
app.post('/api/battle/:action', auth, needPremium, (req, res) => {
  const ch = req.ch, a = req.params.action;
  if (a === 'round') ch.battleNewRound();
  else if (a === 'reset') ch.battleResetAll();
  else if (a === 'add') {
    const side = req.body?.side === 'b' ? 'b' : 'a', S = ch.config.battle[side] || {};
    const name = String(S.name || '').split(',')[0].trim() || 'Presente';
    const count = Math.min(999, Math.max(1, Number(req.body?.count) || 1));
    ch.handleEvent({ type: 'gift', user: fakeUser(), gift: { id: S.giftId || 'sim-' + side, name, image: ch.giftImageFor(name, S.image, ch.battle[side === 'a' ? 'imgA' : 'imgB']), diamonds: Number(S.coins) || 1, count, total: (Number(S.coins) || 1) * count } });
  } else return res.status(400).json({ error: 'Ação desconhecida.' });
  res.json(ch.battleState());
});
app.post('/api/ranks/:kind/reset', auth, (req, res) => {
  const ch = req.ch, k = req.params.kind;
  if (!['likes', 'coins'].includes(k)) return res.status(400).json({ error: 'Ranking desconhecido.' });
  ch.ranks[k] = { total: 0, people: {}, last: null, since: Date.now() };
  ch.dirty = true; ch.emit('stats', ch.publicStats());
  res.json({ ok: true });
});
app.post('/api/points/reset', auth, (req, res) => { req.ch.points = {}; req.ch.dirty = true; req.ch.emit('pointsTop', []); res.json({ ok: true }); });
app.post('/api/points/set', auth, (req, res) => {
  const { uniqueId, points } = req.body || {};
  const p = req.ch.points[uniqueId];
  if (p) { p.p = Math.max(0, Number(points) || 0); req.ch.dirty = true; }
  res.json({ ok: true });
});
app.post('/api/sounds', auth, (req, res) => {
  const ch = req.ch, { name, data } = req.body || {};
  if (!name || !data) return res.status(400).json({ error: 'Arquivo inválido.' });
  const safe = path.basename(String(name)).replace(/[^\w.\- ]+/g, '_').slice(0, 80);
  if (!/\.(mp3|wav|ogg|m4a|webm)$/i.test(safe)) return res.status(400).json({ error: 'Use mp3, wav, ogg, m4a ou webm.' });
  const buf = Buffer.from(String(data).split(',').pop(), 'base64');
  if (buf.length > MAX_SOUND_MB * 1024 * 1024) return res.status(413).json({ error: `O som pode ter no máximo ${MAX_SOUND_MB} MB.` });
  if (ch.listSounds().length >= MAX_SOUNDS) return res.status(400).json({ error: `Limite de ${MAX_SOUNDS} sons atingido.` });
  fs.mkdirSync(ch.soundsDir, { recursive: true });
  fs.writeFileSync(path.join(ch.soundsDir, safe), buf);
  res.json({ ok: true, file: safe, sounds: ch.listSounds() });
});
app.delete('/api/sounds/:name', auth, (req, res) => {
  const f = path.join(req.ch.soundsDir, path.basename(req.params.name));
  if (fs.existsSync(f)) fs.unlinkSync(f);
  res.json({ ok: true, sounds: req.ch.listSounds() });
});

// Arquivos de vídeo separados dos sons, por conta e chave de overlay.
function uploadVideo(req, res) {
  const ch = req.ch;
  let name;
  try { name = safeVideoName(decodeURIComponent(req.get('x-file-name') || '')); } catch { return res.status(400).json({ error: 'Nome do arquivo inválido.' }); }
  if (!name || !validVideoHeader(name, req.body)) return res.status(400).json({ error: 'Selecione um vídeo MP4 ou WebM válido.' });
  if (req.body.length > MAX_VIDEO_MB * 1024 * 1024) return res.status(413).json({ error: `O vídeo pode ter no máximo ${MAX_VIDEO_MB} MB.` });
  const names = ch.listVideos();
  if (names.some(f => f.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'Já existe um vídeo com esse nome. Renomeie o arquivo.' });
  if (names.length >= MAX_VIDEOS) return res.status(400).json({ error: `Limite de ${MAX_VIDEOS} vídeos atingido.` });
  fs.mkdirSync(ch.videosDir, { recursive: true });
  fs.writeFileSync(path.join(ch.videosDir, name), req.body, { flag: 'wx' });
  res.json({ ok: true, file: name, videos: ch.listVideos() });
}
app.delete('/api/videos/:name', auth, (req, res) => {
  const ch = req.ch, name = req.params.name;
  if (!validVideoName(name) || !ch.listVideos().includes(name)) return res.status(404).json({ error: 'Vídeo não encontrado.' });
  fs.unlinkSync(path.join(ch.videosDir, name));
  for (const r of ch.config.rules) if (r.video?.file === name) r.video = null;
  ch.save();
  ch.emit('config', ch.overlayConfig());
  ch.emitAdmin('config', ch.config);
  res.json({ ok: true, videos: ch.listVideos() });
});

// ---------------- Pagamentos (Checkout Pro) ----------------
// Cria a preferência do plano escolhido e devolve o init_point (página de pagamento do Mercado Pago)
app.post('/api/premium/checkout', auth, async (req, res) => {
  const plan = String(req.body?.plan || '');
  const P = PLANS[plan];
  if (!P) return res.status(400).json({ error: 'Plano inválido.' });
  if (!mpClient) return res.status(503).json({ error: 'Os pagamentos ainda não foram ligados neste site. O dono do site precisa colocar a credencial do Mercado Pago.' });
  const ch = req.ch;
  const q = quotePlan(ch, plan, req.body?.code);
  if (q.error) return res.status(400).json({ error: q.error });
  const baseUrl = configuredAppUrl || `${req.protocol}://${req.get('host')}`;
  const ref = `${ch.id}:${plan}:${uid(8)}`;
  try {
    const preference = new Preference(mpClient);
    const result = await preference.create({
      body: {
        items: [{ id: `faisca-${plan}`, title: `Faísca Live: ${P.name}`, description: `${P.days} dias de Premium (Arena e Batalha de presentes)${q.code ? ' · ' + q.label : ''}`, quantity: 1, unit_price: q.price, currency_id: 'BRL' }],
        back_urls: { success: `${baseUrl}/painel?pagamento=sucesso`, failure: `${baseUrl}/painel?pagamento=falhou`, pending: `${baseUrl}/painel?pagamento=pendente` },
        // auto_return só com APP_URL público começando com https:// (o Mercado Pago recusa localhost)
        ...(publicAppUrl ? { auto_return: 'approved' } : {}),
        ...(publicAppUrl ? { notification_url: `${configuredAppUrl}/webhooks/mp` } : {}),
        external_reference: ref,
        metadata: { account: ch.id, plan, code: q.code || '' },
        statement_descriptor: 'FAISCA LIVE'
      },
      requestOptions: { idempotencyKey: ref }
    });
    ch.acc.pending ||= {};
    ch.acc.pending[ref] = { plan, price: q.price, code: q.code, kind: q.kind, created: Date.now() };
    for (const [k, v] of Object.entries(ch.acc.pending)) if (Date.now() - v.created > 30 * 86400000) delete ch.acc.pending[k];
    ch.save();
    // Sempre init_point: o Mercado Pago não tem mais ambiente separado de testes
    res.json({ init_point: result.init_point });
  } catch (e) {
    console.error('[mp] erro ao criar preferência:', e?.message || e);
    res.status(502).json({ error: 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.' });
  }
});

// Confere um pagamento direto no Mercado Pago e libera o Premium se estiver aprovado
async function confirmPayment(paymentId) {
  if (!mpClient || !paymentId) return { ok: false };
  const p = await new Payment(mpClient).get({ id: String(paymentId) });
  const ref = String(p.external_reference || '');
  const [accId, plan] = ref.split(':');
  const ch = accId && getChannel(accId);
  if (!ch || !PLANS[plan]) return { ok: false, status: p.status };
  // o valor pago precisa bater com o preço combinado (plano, ou plano com desconto salvo no pedido)
  const order = ch.acc.pending?.[ref];
  const expected = order && order.plan === plan && Number(order.price) > 0 ? Number(order.price) : PLANS[plan].price;
  const paidOk = Math.abs(Number(p.transaction_amount) - expected) < 0.01 && p.currency_id === 'BRL';
  if (p.status === 'approved' && paidOk) {
    if (ch.grantPremium(String(p.id), plan, p.transaction_amount)) afterSale(ch, String(p.id), plan, Number(p.transaction_amount), order);
    return { ok: true, status: p.status, ch };
  }
  return { ok: false, status: p.status, ch };
}

// Depois de uma venda aprovada (uma vez por pagamento): conta o cupom e paga a comissão do afiliado
function afterSale(ch, paymentId, plan, amount, order) {
  const sale = { paymentId, at: Date.now(), login: ch.acc.login, plan, amount, code: order?.code || '', kind: order?.kind || null };
  if (order?.kind === 'coupon') { const c = site.coupons.find(x => x.code === order.code); if (c) c.uses = (c.uses || 0) + 1; }
  if (order?.kind === 'affiliate') {
    const affId = index.byAffiliate.get(order.code), aff = affId && affId !== ch.id && getChannel(affId);
    if (aff && aff.acc.affiliate) {
      const commission = round2(amount * site.affiliate.commissionPct / 100);
      (aff.acc.affiliate.earnings ||= []).push({ paymentId, plan, amount, commission, at: Date.now(), buyer: ch.acc.login });
      aff.save(); sale.commission = commission; sale.affiliate = aff.acc.login;
      aff.addLog('premium', `Você ganhou ${brlStr(commission)} de comissão: alguém assinou com o seu código ${order.code}.`);
      aff.emitAdmin('affiliate', affiliateSummary(aff.acc));
    }
  }
  site.sales.push(sale); site.sales = site.sales.slice(-2000); saveSite();
}

// Preço com cupom/código (mostra no painel antes de pagar)
app.post('/api/premium/quote', auth, (req, res) => {
  const q = quotePlan(req.ch, String(req.body?.plan || ''), req.body?.code);
  res.json(q);
});
// Código de Premium grátis (parceiros e influenciadores)
app.post('/api/premium/redeem', auth, (req, res) => {
  if (tooMany(req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Espere alguns minutos.' });
  const code = normCode(req.body?.code), ch = req.ch;
  const c = site.partnerCodes.find(x => x.code === code);
  if (!c) return res.status(404).json({ error: site.coupons.some(x => x.code === code) || index.byAffiliate.has(code) ? 'Esse é um código de desconto. Use no campo de cupom, antes de pagar.' : 'Código não encontrado.' });
  if (!c.active || expired(c)) return res.status(400).json({ error: 'Esse código não está mais valendo.' });
  if ((c.redeemed || []).includes(ch.id)) return res.status(400).json({ error: 'Você já usou esse código.' });
  if (c.maxUses && (c.redeemed || []).length >= c.maxUses) return res.status(400).json({ error: 'Esse código já foi usado o máximo de vezes.' });
  (c.redeemed ||= []).push(ch.id); saveSite();
  ch.setPremiumByAdmin('add', c.days, 'código ' + code);
  res.json({ ok: true, days: c.days, premium: ch.premiumInfo() });
});
app.get('/api/affiliate', auth, (req, res) => {
  const A = site.affiliate, acc = req.ch.acc;
  res.json({ enabled: A.enabled, commissionPct: A.commissionPct, buyerDiscountPct: A.buyerDiscountPct, me: affiliateSummary(acc),
    recent: (acc.affiliate?.earnings || []).slice(-15).reverse().map(e => ({ at: e.at, plan: e.plan, amount: e.amount, commission: e.commission })),
    payouts: (acc.affiliate?.paidOut || []).slice(-10).reverse() });
});
app.post('/api/affiliate/join', auth, (req, res) => {
  const acc = req.ch.acc;
  if (!site.affiliate.enabled) return res.status(400).json({ error: 'O programa de afiliados está fechado no momento.' });
  if (acc.affiliate) return res.json({ me: affiliateSummary(acc) });
  const pix = String(req.body?.pix || '').trim().slice(0, 120);
  if (pix.length < 5) return res.status(400).json({ error: 'Coloque a sua chave Pix pra receber as comissões.' });
  let code = normCode(req.body?.code) || normCode(acc.login).replace(/[^A-Z0-9_-]/g, '');
  if (!CODE_RE.test(code)) return res.status(400).json({ error: 'O código deve ter de 3 a 24 letras, números, traço ou _.' });
  if (codeTaken(code)) return res.status(409).json({ error: 'Esse código já existe. Escolha outro.' });
  acc.affiliate = { code, pix, joined: Date.now(), earnings: [], paidOut: [] };
  index.byAffiliate.set(code, acc.id); req.ch.save();
  res.json({ me: affiliateSummary(acc) });
});
app.post('/api/affiliate/pix', auth, (req, res) => {
  const acc = req.ch.acc; if (!acc.affiliate) return res.status(400).json({ error: 'Você ainda não é afiliado.' });
  const pix = String(req.body?.pix || '').trim().slice(0, 120);
  if (pix.length < 5) return res.status(400).json({ error: 'Chave Pix inválida.' });
  acc.affiliate.pix = pix; req.ch.save(); res.json({ me: affiliateSummary(acc) });
});

// Volta do Mercado Pago: o painel manda o payment_id e o servidor confere no Mercado Pago (não confia na URL)
app.post('/api/premium/verify', auth, async (req, res) => {
  try {
    const r = await confirmPayment(req.body?.payment_id);
    if (r.ch && r.ch.id !== req.ch.id) return res.status(403).json({ error: 'Esse pagamento é de outra conta.' });
    res.json({ status: r.status || 'desconhecido', premium: req.ch.premiumInfo() });
  } catch (e) {
    res.status(502).json({ error: 'Não foi possível conferir o pagamento agora.', premium: req.ch.premiumInfo() });
  }
});

// Webhook do Mercado Pago: valida a assinatura (x-signature) e confere o pagamento na API
const seenNotifications = new Map();
app.post('/webhooks/mp', (req, res) => {
  const dataId = String(req.query['data.id'] || req.body?.data?.id || '');
  const type = String(req.body?.type || req.query.type || '');
  if (MP_SIGNING_KEY) {
    const signature = String(req.headers['x-signature'] || '');
    const requestId = String(req.headers['x-request-id'] || '');
    const parts = Object.fromEntries(signature.split(',').map(p => p.split('=').map(x => x.trim())));
    const { ts, v1 } = parts;
    if (!ts || !v1 || !dataId || !requestId) return res.status(400).end();
    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const expected = crypto.createHmac('sha256', MP_SIGNING_KEY).update(manifest).digest('hex');
    const valid = expected.length === v1.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
    if (!valid) return res.status(401).end();
  }
  res.status(200).end(); // responde na hora; processa depois
  if (type !== 'payment' || !dataId) return;
  const key = type + ':' + dataId;
  if (seenNotifications.has(key) && Date.now() - seenNotifications.get(key) < 60000) return;
  seenNotifications.set(key, Date.now());
  if (seenNotifications.size > 5000) seenNotifications.clear();
  // Nada é liberado sem conferir o pagamento direto na API do Mercado Pago
  queueMicrotask(() => confirmPayment(dataId).catch(e => console.error('[mp] webhook:', e?.message || e)));
});

// ---------------------------------------------------------------------------
// Administração: só para os logins em ADMIN_LOGINS. Para os outros, as rotas nem existem (404).
// ---------------------------------------------------------------------------
function requireAdmin(req, res, next) {
  if (!req.ch.isAdmin()) return res.status(404).json({ error: 'Não encontrado.' });
  next();
}
const ADMIN_DIR = path.join(__dirname, 'admin');
app.get('/api/admin/ui', auth, requireAdmin, (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ html: fs.readFileSync(path.join(ADMIN_DIR, 'ui.html'), 'utf8'), js: fs.readFileSync(path.join(ADMIN_DIR, 'ui.js'), 'utf8') });
});
function accountSummary(acc) {
  return {
    id: acc.id, login: acc.login, created: acc.created || 0, google: acc.google?.email || '', tiktok: acc.config?.username || '',
    until: Number(acc.premiumUntil) || 0, forever: !!acc.premiumForever, admin: ADMIN_LOGINS.has(String(acc.login).toLowerCase())
  };
}
app.get('/api/admin/accounts', auth, requireAdmin, (req, res) => {
  const q = normName(req.query.q).replace(/^@/, '');
  const all = [];
  for (const id of index.byLogin.values()) {
    const acc = channels.get(id)?.acc || loadJson(accFile(id), null);
    if (acc) all.push(accountSummary(acc));
  }
  const now = Date.now();
  const found = all.filter(a => !q || [a.login, a.google, a.tiktok].some(x => normName(x).includes(q)))
    .sort((a, b) => b.created - a.created);
  res.set('Cache-Control', 'no-store');
  res.json({
    total: all.length, premium: all.filter(a => a.admin || a.forever || a.until > now).length, google: all.filter(a => a.google).length,
    accounts: found.slice(0, 50), more: found.length > 50
  });
});
function allAccounts() {
  const out = [];
  for (const id of index.byLogin.values()) { const acc = channels.get(id)?.acc || loadJson(accFile(id), null); if (acc) out.push(acc); }
  return out;
}
app.get('/api/admin/site', auth, requireAdmin, (_req, res) => {
  const affiliates = allAccounts().filter(a => a.affiliate).map(a => ({ id: a.id, login: a.login, ...affiliateSummary(a) })).sort((x, y) => y.balance - x.balance || y.sales - x.sales);
  const since = Date.now() - 30 * 86400000, last30 = site.sales.filter(x => x.at > since);
  res.set('Cache-Control', 'no-store');
  res.json({
    affiliate: site.affiliate, plans: PLANS,
    coupons: site.coupons, partnerCodes: site.partnerCodes.map(c => ({ ...c, redeemed: undefined, used: (c.redeemed || []).length })),
    affiliates,
    sales: { count30: last30.length, total30: round2(last30.reduce((t, x) => t + x.amount, 0)), countAll: site.sales.length, totalAll: round2(site.sales.reduce((t, x) => t + x.amount, 0)), recent: site.sales.slice(-20).reverse() }
  });
});
app.post('/api/admin/coupons', auth, requireAdmin, (req, res) => {
  const b = req.body || {}, code = normCode(b.code);
  if (!CODE_RE.test(code)) return res.status(400).json({ error: 'O código deve ter de 3 a 24 letras, números, traço ou _.' });
  if (codeTaken(code)) return res.status(409).json({ error: 'Já existe um código com esse nome.' });
  const type = b.type === 'fixed' ? 'fixed' : 'percent', value = round2(Number(b.value) || 0);
  if (value <= 0 || (type === 'percent' && value > 95)) return res.status(400).json({ error: type === 'percent' ? 'O desconto vai de 1% a 95%.' : 'Coloque o valor do desconto em reais.' });
  const plans = (Array.isArray(b.plans) ? b.plans : []).filter(x => PLANS[x]);
  const expires = b.expires ? new Date(b.expires + 'T23:59:59-03:00').getTime() || 0 : 0;
  site.coupons.push({ code, type, value, plans, maxUses: Math.max(0, Math.round(Number(b.maxUses) || 0)), uses: 0, expires, note: String(b.note || '').slice(0, 80), active: true, created: Date.now() });
  saveSite(); res.json({ ok: true });
});
app.post('/api/admin/codes', auth, requireAdmin, (req, res) => {
  const b = req.body || {};
  let code = normCode(b.code);
  if (!code) do { code = 'FAISCA-' + crypto.randomBytes(3).toString('hex').toUpperCase(); } while (codeTaken(code));
  if (!CODE_RE.test(code)) return res.status(400).json({ error: 'O código deve ter de 3 a 24 letras, números, traço ou _.' });
  if (codeTaken(code)) return res.status(409).json({ error: 'Já existe um código com esse nome.' });
  const days = Math.round(Number(b.days) || 0);
  if (days < 1 || days > 3660) return res.status(400).json({ error: 'Coloque quantos dias de Premium o código dá (de 1 a 3660).' });
  const expires = b.expires ? new Date(b.expires + 'T23:59:59-03:00').getTime() || 0 : 0;
  site.partnerCodes.push({ code, days, maxUses: Math.max(0, Math.round(Number(b.maxUses) || 0)), redeemed: [], expires, note: String(b.note || '').slice(0, 80), active: true, created: Date.now() });
  saveSite(); res.json({ ok: true, code });
});
app.post('/api/admin/code-action', auth, requireAdmin, (req, res) => {
  const { kind, code, action } = req.body || {};
  const list = kind === 'coupon' ? site.coupons : kind === 'partner' ? site.partnerCodes : null;
  const i = list ? list.findIndex(x => x.code === normCode(code)) : -1;
  if (i < 0) return res.status(404).json({ error: 'Código não encontrado.' });
  if (action === 'toggle') list[i].active = !list[i].active;
  else if (action === 'delete') list.splice(i, 1);
  else return res.status(400).json({ error: 'Ação inválida.' });
  saveSite(); res.json({ ok: true });
});
app.post('/api/admin/affiliate-settings', auth, requireAdmin, (req, res) => {
  const b = req.body || {};
  const pct = (v, d) => Math.max(0, Math.min(90, Math.round(Number(v ?? d))));
  site.affiliate = { enabled: !!b.enabled, commissionPct: pct(b.commissionPct, 20), buyerDiscountPct: pct(b.buyerDiscountPct, 10) };
  saveSite(); res.json({ ok: true, affiliate: site.affiliate });
});
app.post('/api/admin/affiliate-paid', auth, requireAdmin, (req, res) => {
  const id = String(req.body?.id || ''), amount = round2(Number(req.body?.amount) || 0);
  const ch = /^[\w-]{4,40}$/.test(id) && getChannel(id);
  if (!ch || !ch.acc.affiliate) return res.status(404).json({ error: 'Afiliado não encontrado.' });
  const sum = affiliateSummary(ch.acc);
  if (amount <= 0 || amount > sum.balance + 0.001) return res.status(400).json({ error: `O valor tem que ser entre R$ 0,01 e o saldo (${brlStr(sum.balance)}).` });
  (ch.acc.affiliate.paidOut ||= []).push({ amount, at: Date.now(), note: String(req.body?.note || '').slice(0, 80), by: req.ch.acc.login });
  ch.save(); ch.addLog('premium', `Você recebeu ${brlStr(amount)} de comissão de afiliado.`);
  ch.emitAdmin('affiliate', affiliateSummary(ch.acc));
  res.json({ ok: true });
});
app.post('/api/admin/premium', auth, requireAdmin, (req, res) => {
  const { id, action } = req.body || {};
  const days = Math.round(Number(req.body?.days) || 0);
  if (!['add', 'forever', 'remove'].includes(action)) return res.status(400).json({ error: 'Ação inválida.' });
  if (action === 'add' && (days < 1 || days > 3660)) return res.status(400).json({ error: 'Número de dias inválido.' });
  const ch = typeof id === 'string' && /^[\w-]{4,40}$/.test(id) && getChannel(id);
  if (!ch) return res.status(404).json({ error: 'Conta não encontrada.' });
  ch.setPremiumByAdmin(action, days, req.ch.acc.login);
  console.log(`[admin] ${req.ch.acc.login}: ${action}${action === 'add' ? ' ' + days + ' dias' : ''} → ${ch.acc.login}`);
  res.json(accountSummary(ch.acc));
});

app.get('/healthz', (_req, res) => res.json({ ok: true, canais: channels.size }));

// Excluir conta (pede a senha): apaga configurações, pontos, votos e sons
app.post('/api/account/delete', auth, async (req, res) => {
  const ch = req.ch;
  const typed = String(req.body?.password || '');
  if (ch.acc.hash ? !checkPassword(typed, ch.acc) : typed.trim().toLowerCase() !== ch.acc.login) return res.status(403).json({ error: ch.acc.hash ? 'Senha incorreta.' : 'Digite o seu usuário pra confirmar.' });
  await ch.disconnectLive('Conta excluída.');
  ch.arena.stop(); clearTimeout(ch.battleTimer);
  index.byLogin.delete(ch.acc.login);
  index.byOverlay.delete(ch.acc.overlayKey);
  if (ch.acc.google?.sub) index.byGoogle.delete(ch.acc.google.sub);
  if (ch.acc.affiliate?.code) index.byAffiliate.delete(ch.acc.affiliate.code);
  for (const t of ch.acc.tokens || []) index.byToken.delete(t);
  channels.delete(ch.id);
  ch.dirty = false;
  try { fs.unlinkSync(accFile(ch.id)); } catch {}
  try { fs.rmSync(ch.soundsDir, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(ch.videosDir, { recursive: true, force: true }); } catch {}
  io.in(ch.room + ':edits').disconnectSockets(true);
  io.in(ch.room).disconnectSockets(true);
  res.json({ ok: true });
});

// Página não encontrada
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Endereço não encontrado.' });
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// ---------------------------------------------------------------------------
// Socket.IO: painel (token) e overlays (chave do overlay)
// ---------------------------------------------------------------------------
io.on('connection', socket => {
  const { token, overlay } = socket.handshake.auth || {};
  let ch = null;
  if (token) {
    const id = index.byToken.get(token);
    ch = id && getChannel(id);
    if (!ch || !ch.acc.tokens.includes(token)) { socket.emit('authError'); return socket.disconnect(true); }
    socket.data.admin = true;
    socket.join(ch.adminRoom);
  } else if (overlay) {
    const id = index.byOverlay.get(String(overlay));
    ch = id && getChannel(id);
    if (!ch) { socket.emit('authError'); return socket.disconnect(true); }
  } else return socket.disconnect(true);

  if (!socket.data.admin && socket.handshake.auth.widget === 'edits') {
    socket.join(ch.room + ':edits');
    socket.emit('editGifts', ch.editList());
    return;
  }
  if (!socket.data.admin) {
    const {widget, screen} = socket.handshake.auth;
    if (widget === 'audio') socket.join(ch.room + ':audio');
    else if (!widget || widget === 'alertas') {
      const n = Number.isInteger(screen) && screen >= 1 && screen <= 100 ? screen : 1;
      socket.join(ch.room + ':screen:' + n);
    }
  }
  socket.join(ch.room);
  ch.lastActivity = Date.now();
  socket.emit('config', socket.data.admin ? ch.config : ch.overlayConfig());
  socket.emit('stats', ch.publicStats());
  socket.emit('timer', ch.timerState());
  socket.emit('pointsTop', ch.topPoints(10));
  socket.emit('battle', ch.battleState());
  socket.emit('arena', ch.arena.state());
  socket.emit('premiumState', { active: ch.isPremium() });
  if (socket.data.admin) socket.emit('premium', ch.premiumInfo());
  socket.emit('connStatus', { status: ch.conn.status });
  if (socket.data.admin) socket.emit('conn', ch.conn);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  ⚡ Faísca Live no ar: http://localhost:${PORT}\n`);
  if (!SITE_EULER_KEY) console.log('  Dica: defina EULER_API_KEY para evitar limites de conexão com muitos usuários.\n');
});

// Salva tudo ao desligar
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { for (const ch of channels.values()) if (ch.dirty) ch.save(); process.exit(0); });
