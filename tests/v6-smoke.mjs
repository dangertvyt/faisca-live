import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = name => fs.readFileSync(new URL('../'+name, import.meta.url), 'utf8');
const server = read('server.js'), panel = read('public/painel.html'), panelJS = read('public/js/painel.js'), overlay = read('public/overlay.html');
assert.doesNotMatch(panel, /teclas-config|key-bridge-|r-key-|Baixar auxiliar Windows|Gerar código/);
assert.doesNotMatch(panelJS, /refreshKeyBridge|keyBridgeBusy|\/api\/teclas/);
assert.doesNotMatch(server, /\/api\/teclas|KeyboardBridge|keyBridge\.enqueue/);
assert.match(server, /r\.keyAction = previous\?\.keyAction \|\| null/);
assert.match(server, /delete acc\.keyBridgeHash/);
assert.match(server, /next\.tts\.voice = TTS_VOICE/);
for (const file of ['companion','public/downloads/Faisca-Teclas-Windows.zip','keyboard.js']) {
  assert.equal(fs.existsSync(new URL('../'+file, import.meta.url)), false);
}
const google={name:'Microsoft Francisca Online (Natural) - Portuguese (Brazil)',lang:'pt-BR'};
const thalita={name:'Microsoft Thalita Online (Natural) - Portuguese (Brazil)',lang:'pt-BR'};
const others=[{name:'Microsoft Francisca',lang:'pt-BR'}, {name:'Microsoft Antonio Online (Natural) - Portuguese (Brazil)',lang:'pt-BR'}, {name:'Google português do Brasil',lang:'pt-PT'}];
let voices=[...others,thalita,google], spoken=[], failed=false;
const synth={getVoices:()=>voices,addEventListener(){},removeEventListener(){},cancel(){},speak:u=>{spoken.push(u);failed?u.onerror():u.onend()}};
const context=vm.createContext({window:{speechSynthesis:synth},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout:(fn,t)=>setTimeout(fn, Math.min(t,20)),clearTimeout,console});
vm.runInContext(read('public/js/audio.js'),context);
const audio=context.window.FaiscaAudio;
audio.setTts({voice:'Microsoft Francisca',rate:1.2,pitch:0,volume:1});
for (const msg of ['chat: Olá', 'regra: Obrigado', 'fala manual: Bem-vindos']) {
  assert.equal(await audio.speak(msg),'ok');
  assert.equal(spoken.at(-1).voice,google);
  assert.equal(spoken.at(-1).rate,1.2);
  assert.equal(spoken.at(-1).pitch,1);
}
voices=others;
assert.equal(await audio.speak('não usar outra voz'), 'unavailable');
assert.equal(spoken.length,3);
voices=[...others,thalita];
assert.equal(await audio.speak('segunda voz feminina'),'ok');
assert.equal(spoken.at(-1).voice,thalita);
voices=[google];failed=true;
assert.equal(await audio.speak('erro de reprodução'), 'error');
assert.equal(spoken.at(-1).voice,google);
for (const js of [panelJS,overlay]) {
  assert.match(js,/socket\.on\('alert',.*FaiscaAudio\.alert\(a/);
  assert.match(js,/socket\.on\('speak',.*FaiscaAudio\.say\(s\.text/);
}
assert.match(panel,/onclick="speakLive\(\)"/);
assert.match(panelJS,/await api\('\/api\/speak', \{text\}\)/);
// Execute the actual manual speech route with isolated request/response fixtures.
const start=server.indexOf("app.post('/api/speak'");
const end=server.indexOf("app.post('/api/alert'",start);
let route;
vm.runInNewContext(server.slice(start,end),{app:{post:(url,auth,handler)=>route=handler},auth(){}});
function manual(text) {
  let status=200, output, sent=[];
  route({body:{text},ch:{emit:(name,payload)=>sent.push({name,...payload})}},{status(n){status=n;return this},json(v){output=v;return this}});
  return {status,output,sent};
}
assert.equal(manual('   ').status,400);
assert.equal(manual('   ').sent.length,0);
assert.equal(manual(' Olá! ').sent[0].text,'Olá!');
assert.equal(manual(' Olá! ').sent[0].name,'speak');
assert.equal(manual('a'.repeat(400)).sent[0].text.length,300);
console.log('OK: vozes femininas naturais sem fallback masculino, erros de voz, roteamento e fala manual; auxiliar retirado.');
