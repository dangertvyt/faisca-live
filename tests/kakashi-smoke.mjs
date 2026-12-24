import assert from 'node:assert/strict';
import fs from 'node:fs';
import { kakashiDefaults, normalizeKakashi, kakashiReaction, kakashiAnswer, kakashiIdle } from '../kakashi.js';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const cfg = { ...kakashiDefaults(), enabled: true };
const user = { nickname: 'Ana', uniqueId: 'ana', avatar: '' };
const fresh = () => ({ last: {}, chatByUser: new Map() });

// desligado não reage
assert.equal(kakashiReaction(kakashiDefaults(), { type: 'join', user }, fresh()), null);

// entrou: boas-vindas com nome + fala fixa; cooldown segura o flood
let st = fresh();
let r = kakashiReaction(cfg, { type: 'join', user }, st, 1000);
assert.equal(r.kind, 'join'); assert.equal(r.audio, 'entrou');
assert.match(r.caption, /Ana/); assert.match(r.caption, /Vila da Folha/);
assert.equal(kakashiReaction(cfg, { type: 'join', user }, st, 2000), null);

// seguiu: comemoração contida
r = kakashiReaction(cfg, { type: 'follow', user }, fresh());
assert.equal(r.effect, 'celebrate'); assert.equal(r.audio, 'seguiu'); assert.match(r.caption, /Ana/);

// presente: Chidori com nome e presente
r = kakashiReaction(cfg, { type: 'gift', user, gift: { name: 'Rosa', count: 3, total: 3 } }, fresh());
assert.equal(r.effect, 'chidori'); assert.equal(r.audio, 'presente');
assert.match(r.caption, /Ana/); assert.match(r.caption, /3x Rosa/);

// chat: responde pergunta com balão; ignora conversa comum e comando
r = kakashiReaction(cfg, { type: 'chat', user, comment: 'Kakashi sensei, conta uma piada?' }, fresh());
assert.equal(r.audio, 'piada'); assert.equal(r.bubble.nickname, 'Ana');
assert.equal(kakashiAnswer('que live top', 'Ana'), null);
assert.equal(kakashiAnswer('!pontos', 'Ana'), null);
assert.equal(kakashiAnswer('oi', 'Ana').audio, 'oi');
assert.equal(kakashiAnswer('o que tem embaixo da máscara?', 'Ana').audio, 'mascara');
assert.equal(kakashiAnswer('faz um chidori pra mim', 'Ana').effect, 'chidori');
assert.match(kakashiAnswer('por que você sempre chega atrasado?', 'Ana').caption, /caminho da vida/);

// espera rotaciona as três falas
assert.deepEqual([0, 1, 2, 3].map(i => kakashiIdle(i).audio), ['espera1', 'espera2', 'espera3', 'espera1']);

// normalização segura
const n = normalizeKakashi({ enabled: true, idleSeconds: 1, volume: 9, size: 9999, position: 'x', background: 'vila' });
assert.equal(n.idleSeconds, 15); assert.equal(n.volume, 1); assert.equal(n.size, 220);
assert.equal(n.position, 'direita'); assert.equal(n.background, 'vila');

// arquivos de voz existem e integração está ligada
for (const a of ['entrou', 'seguiu', 'presente', 'saiu', 'oi', 'espera1', 'espera2', 'espera3', 'piada', 'mascara', 'guy', 'atrasado', 'livro', 'generico'])
  assert.ok(fs.existsSync(new URL(`../public/audio/kakashi/${a}.mp3`, import.meta.url)), a);
assert.match(read('server.js'), /kakashiReact\(ev\)/);
assert.match(read('server.js'), /\/api\/kakashi\/test/);
// interface é só o painel incorporado; backend/reações continuam existindo
assert.doesNotMatch(read('public/overlay.html'), /id="kakashi"/);
assert.doesNotMatch(read('public/painel.html'), /data-bind="kakashi\.enabled"/);
assert.match(read('public/js/painel.js'), /\['kakashi', 'Kakashi sensei'\]/);

console.log('OK: Kakashi reage a entrou/seguiu/presente/chat/espera, com cooldowns e voz fixa.');
