import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Arena, arenaDefaults } from '../arena.js';
const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const arenaHtml = read('public/arena.html'), overlayHtml = read('public/overlay.html'), panel = read('public/painel.html');
const js = html => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).join('\n');
const arenaJS = js(arenaHtml), overlayJS = js(overlayHtml);
for (const [name, source] of [['arena',arenaJS], ['overlay',overlayJS], ['panel', read('public/js/painel.js')]]) new vm.Script(source, {filename:name});
const assets = ['stadium', ...['red','blue'].flatMap(team => ['guard','jab','hook','win'].map(pose => team + '-' + pose))];
for (const name of assets) {
  const b = fs.readFileSync(new URL('../public/img/arena/' + name + '.webp', import.meta.url));
  assert.equal(b.subarray(0,4).toString(), 'RIFF');
  assert.equal(b.subarray(8,12).toString(), 'WEBP');
  assert.ok(b.length < 250000);
}
assert.equal(arenaDefaults().style, 'pro');
assert.match(read('server.js'), /visual: \{ theme: 'cinema', motion: 'normal' \}/);
assert.match(panel, /data-bind="visual.theme"/);
assert.match(panel, /data-bind="visual.motion"/);
assert.match(panel, /data-bind="arena.style"/);
assert.match(read('public/js/painel.js'), /\['ultimoapoio',/);
assert.match(overlayHtml, /id="ultimoapoio"/);

function slice(source, from, to) { const a=source.indexOf(from), b=source.indexOf(to,a); assert.ok(a>=0&&b>a); return source.slice(a,b); }
// The real overlay's theme selection and latest-support renderer in an isolated DOM fixture.
const root = {innerHTML:''};
const overlayCtx = vm.createContext({
  document:{body:{dataset:{}}}, cfg:{visual:{theme:'neon',motion:'light'}}, stats:{},
  W:'ultimoapoio', $:()=>root, fmt:n=>String(n), avatarHTML:()=>'<img alt="">',
  esc:s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;')
});
vm.runInContext(slice(overlayJS,'function applyVisual()', '// ---------- Quem está'),overlayCtx);
vm.runInContext('applyVisual();renderSupport()',overlayCtx);
assert.equal(overlayCtx.document.body.dataset.theme,'neon');
assert.equal(overlayCtx.document.body.dataset.motion,'light');
assert.match(root.innerHTML,/Aguardando presente/);
vm.runInContext("stats={ranks:{coins:{last:{nickname:'<Ana>',value:25,t:1}}}};renderSupport()",overlayCtx);
assert.match(root.innerHTML,/&lt;Ana&gt;/);assert.match(root.innerHTML,/\+25/);
vm.runInContext("stats={};renderSupport();cfg={visual:{theme:'invalid',motion:'other'}};applyVisual()",overlayCtx);
assert.match(root.innerHTML,/Aguardando presente/);assert.equal(overlayCtx.document.body.dataset.theme,'cinema');

// Existing arena mechanics must still work without any graphics dependencies.
const events=[], ch={config:{arena:arenaDefaults(),tts:{readEvents:false}},emit:(name,payload)=>events.push([name,payload]),addLog(){},giftImageFor(){return ''},giftMatches:(g,n)=>g.name===n};
const game=new Arena(ch);
try {
  game.join({uniqueId:'ana',nickname:'Ana'});
  assert.equal(game.phase,'waiting');
  game.join({uniqueId:'leo',nickname:'Leo'});
  assert.equal(game.phase,'intro');
  game.onChat({uniqueId:'fan',nickname:'Fan'},'1');
  assert.deepEqual(game.votes,[1,0]);
  game.powerup({uniqueId:'ana'},'glove',1,0);
  assert.equal(game.f[0].glove,3);
  game.powerup({uniqueId:'leo'},'shield',1,1);
  assert.equal(game.state().f[1].shield,true);
  game.reset();
  assert.equal(game.phase,'idle');
  assert.ok(events.some(x=>x[0]==='arenaFx'));
} finally { game.stop(); }
console.log('OK: JS, assets, controls, themes, supporter and arena mechanics.');
