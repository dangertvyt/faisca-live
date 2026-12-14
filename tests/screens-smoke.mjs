import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const server=read('server.js'),html=read('public/overlay.html'),js=read('public/js/painel.js');
function part(src,a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j)}
let create,status,result;
vm.runInNewContext(part(server,"app.post('/api/screens'", "app.post('/api/config'"),{app:{post:(u,auth,f)=>create=f},auth(){}});
const channel={isPremium:()=>true,config:{alertScreens:Array(5).fill('')},save(){},emitAdmin(){}};
const call=body=>create({body,ch:channel},{status(n){status=n;return this},json(o){result=o}});
for(let i=6;i<=100;i++){call({id:null,name:'Teste '+i});assert.equal(result.id,i)}
call({id:6,name:'Edit'});assert.equal(result.names[5],'Edit');assert.equal(result.names.length,100);
call({});assert.equal(status,400);
const links=vm.runInNewContext(part(js,'function overlayUrl(', 'const WIDGETS')+part(js,'function screenUrl(', 'function updateRuleScreenLink(')+';screenUrl',{URLSearchParams,overlayKey:'abc',location:{origin:'https://test.local'},$:()=>({checked:true})});
assert.equal(links(1),'https://test.local/overlay?k=abc&w=alertas&audio=1');
let sent;
const ch=vm.runInNewContext('({'+part(server,'  emit(ev, data) {','  emitAdmin(ev, data)')+'})',{io:{to:rooms=>({emit:(event,data)=>sent={rooms,data}})}});
Object.assign(ch,{room:'demo',adminRoom:'admin'});
for(const n of [1,2,6,100]){
 const q=new URL(links(n)).searchParams;assert.equal(q.get('audio'),'1');
 const screen=vm.runInNewContext(part(html,'const ALERT_SCREEN =',';',)+';ALERT_SCREEN',{q});
 assert.equal(screen,n);
 let room;
 vm.runInNewContext(part(server,'  if (!socket.data.admin) {\n    const {widget, screen}', '  socket.join(ch.room);'),{ch,socket:{data:{},handshake:{auth:{widget:'alertas',screen}},join:r=>room=r}});
 assert.equal(room,'demo:screen:'+n);
 for(const target of [undefined,1,2,6,100]){
 ch.emit('alert',{screen:target,video:{file:'test.webm'},sound:{src:'test.mp3'}});
 const expected=(target??1)===n;assert.equal(sent.rooms.includes(room),expected);
 for(const enabled of [true,false]){
 let video=0,audio=0;
 vm.runInNewContext(part(html,"socket.on('alert',", "document.addEventListener('pointerdown'"),{socket:{on:(e,f)=>f(sent.data)},W:'alertas',ALERT_SCREEN:n,PLAY_AUDIO:enabled,showAlert:()=>{video++;if(enabled)audio++},FaiscaAudio:{alert:()=>audio++}});
 assert.equal(video,+expected);assert.equal(audio,+(expected&&enabled));
 }
 }
}
console.log('Telas: criação, renomeação, links, salas, imagem e som OK');
