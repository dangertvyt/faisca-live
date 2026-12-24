import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { kakashiDefaults, normalizeKakashi, validPanelUrl, panelEmbedUrl, frameBlockReason } from '../kakashi.js';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const LINK = 'https://muse.ai/s/naruto-interativo-da-live-gp77xsxlxfxdxed4/HSHUvhDEK4A7YdHcEIpLZzayJXgeVJWN6oWFwj87_mA';

// link do painel: só https, sem credencial embutida
assert.equal(validPanelUrl(LINK), LINK);
assert.equal(validPanelUrl('  ' + LINK + '  '), LINK);
assert.equal(validPanelUrl('http://muse.ai/s/x'), '');
assert.equal(validPanelUrl('javascript:alert(1)'), '');
assert.equal(validPanelUrl('https://user:senha@muse.ai/s/x'), '');
assert.equal(validPanelUrl('não é link'), '');
assert.equal(validPanelUrl(''), '');
assert.equal(validPanelUrl(null), '');

// modos: overlay transparente e palco, sem duplicar parâmetro
assert.equal(panelEmbedUrl(LINK, 'overlay'), LINK + '?overlay=1');
assert.equal(panelEmbedUrl(LINK, 'palco'), LINK + '?palco=1');
assert.equal(panelEmbedUrl(LINK + '?palco=1&x=2', 'overlay'), LINK + '?x=2&overlay=1');
assert.equal(panelEmbedUrl('', 'palco'), '');
assert.equal(panelEmbedUrl('http://inseguro.example', 'palco'), '');

// config: padrão vazio, normalização valida o link
assert.equal(kakashiDefaults().panelUrl, '');
assert.equal(normalizeKakashi({ panelUrl: LINK }).panelUrl, LINK);
assert.equal(normalizeKakashi({ panelUrl: 'http://muse.ai/s/x' }).panelUrl, '');
assert.equal(normalizeKakashi({}).panelUrl, '');

// bloqueio de incorporação por cabeçalho
assert.equal(frameBlockReason({ 'x-frame-options': 'DENY' }), 'X-Frame-Options: deny');
assert.equal(frameBlockReason({ 'x-frame-options': 'SAMEORIGIN' }), 'X-Frame-Options: sameorigin');
assert.match(frameBlockReason({ 'content-security-policy': "frame-ancestors 'self'" }), /frame-ancestors/);
assert.match(frameBlockReason({ 'content-security-policy': "default-src 'self'; frame-ancestors 'none'" }), /frame-ancestors/);
assert.equal(frameBlockReason({ 'content-security-policy': 'frame-ancestors *' }), '');
assert.equal(frameBlockReason({}), '');
assert.equal(frameBlockReason(null), '');

// integração: endpoints, overlay incorporando e painel com a opção principal
const server = read('server.js');
assert.match(server, /\/api\/kakashi\/painel'/);
assert.match(server, /\/api\/kakashi\/painel\/verificar/);
assert.match(server, /normalizeKakashi\(next\.kakashi\)/);
const overlay = read('public/overlay.html');
assert.match(overlay, /id="kakashi-painel"/);
assert.match(overlay, /kk-painel-frame/);
assert.match(overlay, /applyKakashiPainel/);
assert.match(overlay, /modo'\) === 'palco' \? 'palco' : 'overlay'/);
const painel = read('public/painel.html');
assert.match(painel, /Kakashi Interativo \(painel da Muzi\)/);
assert.match(painel, /kk-painel-url/);
assert.match(painel, /kk-painel-previa/);
assert.match(painel, /Alternativa: Kakashi do Faísca/);
// a opção do painel vem antes da alternativa
assert.ok(painel.indexOf('Kakashi Interativo (painel da Muzi)') < painel.indexOf('Alternativa: Kakashi do Faísca'));
const painelJs = read('public/js/painel.js');
assert.match(painelJs, /kkPainelSalvar/);
assert.match(painelJs, /kakashi-painel/);
assert.match(painelJs, /KK_PAINEL_LINK_CONHECIDO/);

// o JS do overlay monta o src do iframe certo em cada modo
const trecho = overlay.slice(overlay.indexOf('let kkPainelSrc'), overlay.indexOf('// ---------- Kakashi sensei (alternativa'));
function rodaOverlay(panelUrl, query, preview = false) {
  const frame = { style: {}, removeAttribute() { delete this.src; } };
  const aviso = { hidden: true };
  vm.runInNewContext(trecho + ';applyKakashiPainel()', {
    W: 'kakashi-painel', PREVIEW: preview, q: new URLSearchParams(query),
    cfg: { kakashi: { panelUrl } }, $: id => id === 'kk-painel-frame' ? frame : aviso, URL, URLSearchParams
  });
  return { frame, aviso };
}
assert.equal(rodaOverlay(LINK, '').frame.src, LINK + '?overlay=1');
assert.equal(rodaOverlay(LINK, 'modo=palco').frame.src, LINK + '?palco=1');
const semLink = rodaOverlay('', '');
assert.equal(semLink.frame.src, undefined);
assert.equal(semLink.frame.style.display, 'none');
assert.equal(semLink.aviso.hidden, true); // na live fica vazio, sem aviso
assert.equal(rodaOverlay('', '', true).aviso.hidden, false); // aviso só na prévia

console.log('OK: painel Kakashi Interativo valida link, monta overlay/palco, detecta bloqueio e é a opção principal.');
