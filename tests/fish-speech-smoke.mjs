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
  assert.equal(f.status('a').model,'s3-pro-free');
  assert(!JSON.stringify(f.status('a')).includes('fake-only'));
  assert.equal(f.status('a').voices.length,2);
  assert.equal((await f.synthesize('a','Olá!',{fishVoice:id,rate:1.2,volume:.5})).volume,.5);
  assert.equal(requests[0][0],'https://api.fish.audio/v1/tts');
  assert.equal(requests[0][1].headers.Authorization,'Bearer fake-only');
  assert.equal(JSON.parse(requests[0][1].body).reference_id,id);
  assert.equal(requests[0][1].headers.model,'s3-pro-free');
  assert.equal(JSON.parse(requests[0][1].body).prosody,undefined);
  await assert.rejects(f.synthesize('a','oi'),/Fila/);
  clock+=4000;
  await assert.rejects(f.synthesize('a','abcde'),/Limite/);
  await f.synthesize('b','12345678',{fishVoice:''});
  assert.equal(JSON.parse(requests[1][1].body).reference_id,undefined);
  assert.equal(f.status('b').remaining,0);
  await assert.rejects(f.synthesize('c','x'),/Limite/);
  const restored=new FishSpeech(opts);
  assert.equal(restored.status('a').remaining,0);
  clock+=86400000;
  assert.equal(restored.status('a').remaining,8);
  assert(!new FishSpeech({...opts,env:{FISH_API_KEY:'fake-only'}}).ready);
  let rejected=0;
  const failure=new FishSpeech({...opts,fetcher:async(url,opt)=>{rejected++;assert.equal(opt.headers.model,'s3-pro-free');return new Response('denied',{status:429})}});
  await assert.rejects(failure.synthesize('c','oi'),/Limite do teste gratuito/);
  assert.equal(rejected,1);
  const noCredit=new FishSpeech({...opts,fetcher:async(url,opt)=>{rejected++;assert.equal(opt.headers.model,'s3-pro-free');return new Response('denied',{status:402})}});
  await assert.rejects(noCredit.synthesize('d','oi'),/Nenhum modelo pago/);
  assert.equal(rejected,2);
  assert.equal(failure.status('c').remaining,6); // reserva mesmo quando a cobrança é incerta
  // Biblioteca pública: busca por idioma e nome, cache, seleção persistida por ID,
  // validação após reinício e rejeição de voz privada ou removida.
  const publicId='b'.repeat(32),privateId='c'.repeat(32),removedId='d'.repeat(32);
  const publicVoice={_id:publicId,title:'Narradora PT',visibility:'public',type:'tts',state:'trained',languages:['pt']};
  const privateVoice={...publicVoice,_id:privateId,visibility:'private'};
  const removedVoice={...publicVoice,_id:removedId,dmca_taken_down:true};
  const catalogCalls=[],catalogOpts={...opts,file:path.join(dir,'catalog-usage.json'),fetcher:async(url,opt)=>{
    catalogCalls.push([url,opt]);
    if(url.includes('/model?'))return Response.json({items:[publicVoice,privateVoice,removedVoice],has_more:true});
    if(url.endsWith(publicId))return Response.json(publicVoice);
    if(url.endsWith(privateId))return Response.json(privateVoice);
    if(url.endsWith('/v1/tts'))return new Response(Uint8Array.of(73,68,51),{headers:{'content-type':'audio/mpeg'}});
    return new Response('',{status:404});
  }};
  const catalog=new FishSpeech(catalogOpts);
  const page=await catalog.listVoices({q:'narradora',language:'pt',page:1});
  assert.deepEqual(page.voices,[{id:publicId,name:'Narradora PT',languages:['pt']}]);
  assert(page.hasMore);
  const searchUrl=new URL(catalogCalls[0][0]);
  assert.equal(searchUrl.searchParams.get('language'),'pt');
  assert.equal(searchUrl.searchParams.get('title'),'narradora');
  assert.equal(searchUrl.searchParams.get('self'),null);
  await catalog.listVoices({q:'narradora',language:'pt',page:1});assert.equal(catalogCalls.length,1);
  await catalog.synthesize('a','oi',{fishVoice:publicId});
  assert.equal(JSON.parse(catalogCalls.at(-1)[1].body).reference_id,publicId);
  const restarted=new FishSpeech(catalogOpts);
  clock+=4000;
  await restarted.synthesize('a','oi',{fishVoice:publicId});
  assert(catalogCalls.some(([url])=>url.endsWith('/model/'+publicId)));
  assert.equal(JSON.parse(catalogCalls.at(-1)[1].body).reference_id,publicId);
  clock+=4000;
  await assert.rejects(restarted.synthesize('b','oi',{fishVoice:privateId}),/voz selecionada/);
  assert(catalogCalls.at(-1)[0].endsWith('/model/'+privateId));
  for(const [url,opt] of catalogCalls.filter(([url])=>url.endsWith('/v1/tts')))assert.equal(opt.headers.model,'s3-pro-free');
  // Streaming progressivo, token descartável e cache por conta/voz/texto completo.
  const chunks=[],calls=[];
  let release,started;
  const firstChunk=new Promise(resolve=>{started=resolve;});
  const gate=new Promise(resolve=>{release=resolve;});
  const streamOpts={...opts,env:{...env,FISH_DAILY_CHARS:'2000',FISH_USER_DAILY_CHARS:'500'},file:path.join(dir,'stream-usage.json'),fetcher:async(url,opt)=>{
    calls.push(JSON.parse(opt.body));
    return new Response(new ReadableStream({async start(controller){
      controller.enqueue(Uint8Array.of(73,68,51));await gate;
      controller.enqueue(Uint8Array.of(1,2,3));controller.close();
    }}),{headers:{'content-type':'audio/mpeg'}});
  }};
  const streaming=new FishSpeech(streamOpts);
  const token=streaming.issueStream('conta1','Obrigado, Pedro!',{fishVoice:id},()=>true);
  const ticket=streaming.takeStream(token.url.split('/').at(-1));
  assert(ticket);assert.equal(streaming.takeStream(token.url.split('/').at(-1)),null);
  let complete=false;
  const playing=streaming.synthesize(ticket.id,ticket.text,ticket.settings,{onChunk:bytes=>{chunks.push(bytes);started();}}).then(()=>{complete=true;});
  await firstChunk;assert.equal(complete,false);assert.equal(chunks.length,1);
  release();await playing;assert.equal(chunks.length,2);assert.equal(calls.length,1);
  const remaining=streaming.status('conta1').remaining;
  clock+=4000;
  await streaming.synthesize('conta1','Obrigado, Pedro!',{fishVoice:id},{onChunk:()=>{}});
  assert.equal(calls.length,1);assert.equal(streaming.status('conta1').remaining,remaining);
  clock+=4000;
  await streaming.synthesize('conta1','Obrigado, Maria!',{fishVoice:id});
  assert.equal(calls.length,2);assert.equal(calls[1].text,'Obrigado, Maria!');
  await streaming.synthesize('conta2','Obrigado, Pedro!',{fishVoice:id});
  assert.equal(calls.length,3);
  assert(calls.every(x=>!Object.hasOwn(x,'prosody')));
  const denied=streaming.issueStream('conta1','teste',{},()=>false);
  assert.equal(streaming.takeStream(denied.url.split('/').at(-1)),null);
  const expired=streaming.issueStream('conta1','teste',{});
  clock+=16000;
  assert.equal(streaming.takeStream(expired.url.split('/').at(-1)),null);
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
  context.io.sockets.sockets=new Map([['obs-1',{handshake:{auth:{fishStream:true}}}]]);
  context.fishSpeech.issueStream=(id,text,settings,allowed)=>{assert.equal(text,'Pedro');assert(allowed());return {url:'/api/fish/stream/'+'a'.repeat(48)};};
  await ch.queueFish('Pedro');assert.equal(generated,1);assert(delivered.at(-1).data.url);
  ch.config.tts.fishEnabled=false;
  await assert.rejects(ch.queueFish('teste'),/Ative/);assert.equal(generated,1);
  assert.match(server,/widget === 'fish-voice' && socket.handshake.auth.preview!==true/);
  // Cliente: reprodução serial, URL exclusivamente local, descarte de filas e cancelamento.
  const played=[];
  class FakeAudio{
    constructor(url){this.url=url;played.push(this);}
    play(){return Promise.resolve();}
    pause(){this.paused=true;}
    removeAttribute(){}
    load(){}
  }
  const windows={};
  vm.runInNewContext(fs.readFileSync(new URL('../public/js/audio.js',import.meta.url),'utf8'),{window:windows,Audio:FakeAudio,AbortController,setTimeout,clearTimeout,console});
  const engine=windows.FaiscaAudio;
  const link=n=>({url:'/api/fish/stream/'+n.repeat(48)});
  engine.playFish(link('a'));engine.playFish(link('b'));engine.playFish(link('c'));engine.playFish(link('d'));
  engine.playFish({url:'https://foreign.invalid/secret'});
  assert.equal(played.length,1);played[0].onended();
  await new Promise(resolve=>setImmediate(resolve));assert.equal(played[1].url,link('c').url);
  engine.clearFish();await new Promise(resolve=>setImmediate(resolve));
  assert(played[1].paused);assert.equal(played.length,2);
  console.log('OK: Fish simulado, chave privada, orçamento persistente global/individual, limite de chamadas e fonte única OBS.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
