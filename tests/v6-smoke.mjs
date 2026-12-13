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
assert.match(server, /next\.tts\.voice = GOOGLE_VOICE/);
for (const file of ['companion','public/downloads/Faisca-Teclas-Windows.zip','keyboard.js']) {
  assert.equal(fs.existsSync(new URL('../'+file, import.meta.url)), false);
}
const audioSource=read('public/js/audio.js');
assert.doesNotMatch(audioSource,/speechSynthesis|SpeechSynthesisUtterance/);
let requests=[], played=[], fail=false;
const context=vm.createContext({window:{},AbortController,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},
  fetch:async(url,options)=>{requests.push({url,options});return fail?{ok:false,status:503}:{ok:true,blob:async()=>({})}},
  Audio:class {constructor(url){this.url=url;}play(){played.push(this);queueMicrotask(()=>this.onended());return Promise.resolve()}pause(){}},
  setTimeout:(fn,t)=>setTimeout(fn,Math.min(t,30)),clearTimeout,console,queueMicrotask});
vm.runInContext(audioSource,context);
const audio=context.window.FaiscaAudio;
audio.setSpeechAuth({'x-token':'test'});
audio.setTts({voice:'Microsoft Francisca',rate:1.2,pitch:0,volume:1});
for (const msg of ['chat: Olá','regra: Obrigado','fala manual: Bem-vindos']) {
  assert.equal(await audio.speak(msg),'ok');
  const req=requests.at(-1);
  assert.equal(req.url,'/api/tts/audio');
  assert.equal(req.options.headers['x-token'],'test');
  assert.deepEqual(JSON.parse(req.options.body),{text:msg,rate:1.2});
}
assert.equal(played.length,3);
fail=true;
assert.equal(await audio.speak('não usar outra voz'),'unavailable');
assert.equal(played.length,3);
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
console.log('OK: voz Google exata sem alternativa, erros de voz, roteamento e fala manual; auxiliar retirado.');
