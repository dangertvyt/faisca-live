import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/overlay.html'),panel=read('public/js/painel.js'),css=read('public/css/royal-icons.css');
const names=['coroa-top1','presente','novo-seguidor','trofeu-ranking','voz-do-chat','top1-medalha-ouro','top2-medalha-prata','top3-medalha-bronze','curtida-coracao'];
for(const name of names){
 const b=fs.readFileSync(new URL('../public/img/premium-icons/'+name+'.png',import.meta.url));
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert((html+panel).includes(name));
}
const src=html.slice(html.indexOf('let currentAlert;'),html.indexOf('function levelUp('));
const renders=[];
const box={set innerHTML(v){if(v)renders.push(v)},firstElementChild:{querySelector:()=>null,classList:{add(){}}}};
const ctx=vm.createContext({$:()=>box,W:'alertas',AbortController,clearTimeout,setTimeout:fn=>queueMicrotask(fn),esc:String,isTop:()=>false,avatarHTML:()=>'<img class="test-avatar">',PLAY_AUDIO:false,FaiscaAudio:{playVideo:async()=>true}});
vm.runInContext(src+';this.run=showAlert',ctx);
const event={show:true,imageKind:'avatar',avatar:'img',text:'Ana'};
await ctx.run({...event,eventType:'follow'});assert.match(renders.at(-1),/royal-follow[\s\S]*novo-seguidor.png/);
await ctx.run({...event,eventType:'gift',gift:{count:1,total:1}});assert.match(renders.at(-1),/royal-gift[\s\S]*presente.png/);
await ctx.run({...event,eventType:'gift',video:{file:'edit.webm'},videoBehind:false,show:false});assert.doesNotMatch(renders.at(-1),/royal-alert|royal-event-icon|test-avatar/);
assert.match(renders.at(-1),/<video/);
assert.match(css,/prefers-reduced-motion/);
assert.match(read('server.js'),/eventType: ev.type/);
console.log('OK: nove artes, seguidores/presentes separados, vídeo sem decoração e movimento reduzido.');
