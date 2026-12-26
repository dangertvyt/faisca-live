import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {FishSpeech} from '../fish-speech.js';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'faisca-fish-'));
try{
  const file=path.join(dir,'usage.json');
  let clock=Date.UTC(2026,11,26);
  const id='a'.repeat(32),env={FISH_API_KEY:'fake-only',FISH_DAILY_CHARS:'12',FISH_USER_DAILY_CHARS:'8',FISH_AUDIO_VOICES:'Teste:'+id};
  const requests=[];
  const fetcher=async(url,opt)=>{requests.push([url,opt]);return new Response(Uint8Array.of(73,68,51),{headers:{'content-type':'audio/mpeg'}})};
  const opts={env,file,fetcher,now:()=>clock};
  const f=new FishSpeech(opts);
  assert(f.ready);
  assert(!JSON.stringify(f.status('a')).includes('fake-only'));
  assert.equal(f.status('a').voices.length,2);
  assert.equal((await f.synthesize('a','Olá!',{fishVoice:id,rate:1.2,volume:.5})).volume,.5);
  assert.equal(requests[0][0],'https://api.fish.audio/v1/tts');
  assert.equal(requests[0][1].headers.Authorization,'Bearer fake-only');
  assert.equal(JSON.parse(requests[0][1].body).reference_id,id);
  assert.equal(JSON.parse(requests[0][1].body).prosody.speed,1.2);
  await assert.rejects(f.synthesize('a','oi'),/Fila/);
  clock+=4000;
  await assert.rejects(f.synthesize('a','abcde'),/Limite/);
  await f.synthesize('b','12345678',{fishVoice:'not-approved'});
  assert.equal(JSON.parse(requests[1][1].body).reference_id,undefined);
  assert.equal(f.status('b').remaining,0);
  await assert.rejects(f.synthesize('c','x'),/Limite/);
  const restored=new FishSpeech(opts);
  assert.equal(restored.status('a').remaining,0);
  clock+=86400000;
  assert.equal(restored.status('a').remaining,8);
  assert(!new FishSpeech({...opts,env:{FISH_API_KEY:'fake-only'}}).ready);
  const failure=new FishSpeech({...opts,fetcher:async()=>new Response('denied',{status:429})});
  await assert.rejects(failure.synthesize('c','oi'),/Não foi possível/);
  assert.equal(failure.status('c').remaining,6); // reserva mesmo quando a cobrança é incerta
  // Trava no caso de arquivo contábil ilegível, não zera o orçamento.
  fs.writeFileSync(file,'{');
  assert(!new FishSpeech(opts).ready);

  const server=fs.readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const from=server.indexOf('  voiceSocket() {'),to=server.indexOf('  emitAdmin(',from);
  let generated=0;const delivered=[];
  const context={io:{sockets:{adapter:{rooms:new Map()}},to:target=>({emit:(event,data)=>delivered.push({target,event,data})})},fishSpeech:{synthesize:async()=>{generated++;return {audio:'SUQz',volume:1}}}};
  const ch=vm.runInNewContext('new (class {'+server.slice(from,to)+'})()',context);
  ch.room='c:abc';ch.adminRoom='a:abc';ch.id='abc';ch.config={tts:{fishEnabled:true}};
  await assert.rejects(ch.queueFish('teste'),/OBS/);assert.equal(generated,0);
  context.io.sockets.adapter.rooms.set(ch.room+':fish-voice',new Set(['obs-1','obs-2']));
  await ch.queueFish('teste');assert.equal(generated,1);assert.equal(delivered[0].target,'obs-1');
  assert.equal(delivered[0].event,'fishSpeech');
  ch.config.tts.fishEnabled=false;
  await assert.rejects(ch.queueFish('teste'),/Ative/);assert.equal(generated,1);
  assert.match(server,/widget === 'fish-voice' && socket.handshake.auth.preview!==true/);
  console.log('OK: Fish simulado, chave privada, orçamento persistente global/individual, limite de chamadas e fonte única OBS.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
