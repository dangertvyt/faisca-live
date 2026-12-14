import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
const html=read('overlay.html');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function screen(n,extra=''){
 const sounds=[],videos=[];
 class Media{
  constructor(url){if(url)sounds.push(this);else videos.push(this)}
  play(){this.onplaying?.();this.started=true;return Promise.resolve()}
  pause(){this.stopped=true} load(){} removeAttribute(){} remove(){}
 }
 const box={set innerHTML(s){
  this.value=s;const v=s.includes('<video')?new Media():null;
  this.firstElementChild={classList:{add(){}},querySelector:k=>k==='video'?v:null};
 }};
 let send;
 const ctx=vm.createContext({window:{},AbortController,URLSearchParams,location:{search:'?w=alertas&screen='+n+extra},Audio:Media,console,setTimeout:()=>1,clearTimeout(){},$:()=>box,isTop:()=>false,esc:String,socket:{on:(k,f)=>send=f}});
 vm.runInContext(read('js/audio.js'),ctx);
 ctx.FaiscaAudio=ctx.window.FaiscaAudio;
 vm.runInContext(part('const q = new URLSearchParams','const GOAL_ID')+part('let currentAlert;', 'function levelUp(')+part("socket.on('alert',","document.addEventListener('pointerdown'"),ctx);
 return {send,sounds,videos,box};
}
const one=screen(1),two=screen(2,'&audio=1'),silent=screen(1,'&audio=0');
function send(a){for(const s of [one,two,silent])s.send(a)}
const follow=i=>send({screen:1,text:'Name'+i,sound:{src:'file:f.mp3'}});
follow(0);
send({screen:2,text:'Edit',video:{file:'edit.mp4',volume:1}});
for(let i=1;i<=25;i++)follow(i);
await new Promise(r=>setImmediate(r));
assert.match(one.box.value,/Name25/);
assert.equal(one.sounds.length,26);assert(one.sounds.slice(0,-1).every(s=>s.stopped));
assert(!one.sounds.at(-1).stopped);
assert.equal(two.sounds.length,0);assert.equal(one.videos.length,0);
assert.equal(silent.sounds.length,0);
const gift=two.videos[0];assert(gift.started&&!gift.stopped&&!gift.muted&&gift.volume>0);
send({screen:2,text:'Next',video:{file:'next.webm'}});
await new Promise(r=>setImmediate(r));
assert(gift.stopped);assert.match(two.box.value,/Next/);assert(!two.videos[1].stopped);
assert(!one.sounds.at(-1).stopped);
console.log('OK: 26 seguidores, corte imediato, vídeo independente com som, troca de edit e opção sem áudio.');
