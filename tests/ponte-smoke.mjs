import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ponteReacao, ponteEvento, validMp3 } from '../kakashi.js';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// reações da Muzi -> tipo/efeito do widget
assert.deepEqual(ponteReacao('entrou'), { kind: 'join', effect: 'wave' });
assert.deepEqual(ponteReacao('seguiu'), { kind: 'follow', effect: 'celebrate' });
assert.deepEqual(ponteReacao('presente'), { kind: 'gift', effect: 'chidori' });
assert.deepEqual(ponteReacao('pergunta'), { kind: 'chat', effect: 'talk' });
assert.deepEqual(ponteReacao('espera'), { kind: 'idle', effect: 'idle' });
assert.deepEqual(ponteReacao('generico'), { kind: 'chat', effect: 'talk' });
assert.equal(ponteReacao('explodir'), null);
assert.equal(ponteReacao(''), null);

// assinatura MP3: aceita ID3 e frame MPEG, rejeita o resto
const mp3 = fs.readFileSync(new URL('../public/audio/kakashi/entrou.mp3', import.meta.url));
assert.equal(validMp3(mp3), true);
assert.equal(validMp3(Buffer.concat([Buffer.from('ID3'), Buffer.alloc(200)])), true);
assert.equal(validMp3(Buffer.from('não é mp3'.repeat(30))), false);
assert.equal(validMp3(Buffer.alloc(10)), false);
assert.equal(validMp3(null), false);

// eventos internos -> eventos que a Muzi lê no polling
const user = { nickname: 'Bia', uniqueId: 'bia.shinobi', avatar: 'https://x/y.png' };
let e = ponteEvento({ type: 'join', user, t: 123 }, 7);
assert.deepEqual(e, { id: 7, tipo: 'entrou', nome: 'Bia', usuario: 'bia.shinobi', avatar: 'https://x/y.png', em: 123 });
e = ponteEvento({ type: 'chat', user, comment: 'oi sensei', t: 124 }, 8);
assert.equal(e.tipo, 'comentario'); assert.equal(e.texto, 'oi sensei');
e = ponteEvento({ type: 'gift', user, gift: { name: 'Rosa', count: 3, total: 3 }, t: 125 }, 9);
assert.equal(e.tipo, 'presente'); assert.deepEqual(e.presente, { nome: 'Rosa', quantidade: 3, moedas: 3 });
assert.equal(ponteEvento({ type: 'like', user }, 10), null);
assert.equal(ponteEvento({ type: 'join' }, 11), null);

// integração: endpoints, código com hash, seção "Conectar a Muzi" no painel
const server = read('server.js');
assert.match(server, /\/api\/kakashi\/ponte\/fala/);
assert.match(server, /\/api\/kakashi\/ponte\/eventos/);
assert.match(server, /\/api\/kakashi\/ponte\/ping/);
assert.match(server, /\/api\/kakashi\/ponte\/conectar/);
assert.match(server, /\/api\/kakashi\/ponte\/desconectar/);
assert.match(server, /KAKASHI_BRIDGE_TOKEN/);
assert.match(server, /bridgeHash\(codigo\)/); // só o hash fica guardado
assert.match(read('public/painel.html'), /Conectar a Muzi/);
assert.match(read('public/js/painel.js'), /kkMuziConectar/);
assert.match(read('public/overlay.html'), /r\.ponte/); // prioridade/supressão na fila
assert.match(read('public/js/audio.js'), /data:audio\//);

console.log('OK: ponte Muzi mapeia reações/eventos, valida MP3 e está ligada no servidor, painel e overlay.');
