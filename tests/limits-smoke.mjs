import vm from 'node:vm';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const server=read('server.js');
const routes={};
vm.runInNewContext(server.slice(server.indexOf("app.post('/api/screens'"),server.indexOf("app.post('/api/connect'")),{
 app:{post:(url,auth,fn)=>routes[url]=fn},auth(){},defaultConfig:()=>({}),deepMerge:(_,body)=>body,TTS_VOICE:'',normalizeKeyAction:()=>null,ruleSpeechEnabled:()=>false,normalizeVideoAction:()=>null,normalizeKakashi:x=>x||{},validPanelUrl:()=>'',panelEmbedUrl:()=>'',frameBlockReason:()=>''
});
const rules=n=>Array.from({length:n},(_,id)=>({id:'r'+id,overlay:{screen:1}}));
let premium=false;
const ch={config:{alertScreens:Array(5).fill(''),rules:rules(5)},isPremium:()=>premium,save(){},emitAdmin(){},emit(){},battleEmit(){},overlayConfig(){},listVideos:()=>[]};
function request(path,body){
 let code=200;
 routes['/api/'+path]({ch,body},{status(n){code=n;return this},json(){}});
 return code;
}
const save=n=>request('config',{rules:rules(n),tts:{},alertScreens:Array(20).fill('')});
assert.equal(save(6),200);assert.equal(save(7),200);assert.equal(save(8),403);
assert.equal(ch.config.rules.length,7);assert.equal(ch.config.alertScreens.length,5);
assert.equal(request('screens',{id:5,name:'teste'}),200);
assert.equal(request('screens',{name:'sexta'}),403);
premium=true;assert.equal(save(8),200);assert.equal(request('screens',{name:'sexta'}),200);
premium=false;assert.equal(save(8),200);assert.equal(save(9),403);assert.equal(ch.config.alertScreens.length,6);
assert.equal(save(7),200);assert.equal(save(8),403);
for(const id of ['aurora','pulse','arc','solar','acid','violet']){
 assert(read('public/painel.html').includes('data-look="'+id+'"'));
 assert(read('public/css/glass.css').includes('body[data-theme="'+id+'"]'));
 assert(read('public/overlay.html').includes("'"+id+"'"));
}
console.log('OK: 7 regras, 5 telas, Premium, preservação e 6 temas.');
