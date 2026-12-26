import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeChest,ChestTracker} from '../chests.js';
const now=Date.UTC(2026,11,26,18);
const a=normalizeChest({envelopeInfo:{envelopeId:'1',sendUserName:'Ana',unpackAt:now/1000+30}},now);
const b=normalizeChest({envelopeInfo:{envelopeId:'2',sendUserName:'Lucas',unpackAt:now/1000+60}},now);
const c=normalizeChest({envelopeInfo:{envelopeId:'3',sendUserName:'Bia'}},now);
assert.equal(a.opensAt,now+30000);
assert.equal(normalizeChest({envelopeInfo:{sendUserName:'Ana'}},now),null);
const t=new ChestTracker();
assert(t.add(a,now));assert(!t.add(a,now));assert(t.add(b,now));assert.equal(t.snapshot(now).pending,2);
assert.equal(t.snapshot(now+40000).pending,1);assert.equal(t.snapshot(now+60000).pending,0);
t.add(c,now);assert.equal(t.snapshot(now).unknown,1);
assert(!t.add({...c,opensAt:now+80000},now));assert.equal(t.snapshot(now).unknown,0);
assert.equal(t.snapshot(now).pending,3);
const restored=new ChestTracker(t.save());assert.equal(restored.snapshot(now).pending,3);
restored.clear();assert.equal(restored.snapshot(now).pending,0);
restored.add({id:'test',name:'Sim',opensAt:now+20000,test:true},now);
assert.equal(restored.snapshot(now).test,1);assert.equal(restored.snapshot(now).pending,0);assert.equal(restored.save().length,0);
assert.equal(restored.snapshot(now+21000).test,0);
for(const p of ['bau-tesouro','novo-seguidor','presente','coroa-top1','curtida-coracao','sino-alerta','voz-do-chat']){
 assert(fs.existsSync(new URL('../public/img/premium-icons/'+p+'-animado.webm',import.meta.url)));
}
const srv=fs.readFileSync(new URL('../server.js',import.meta.url),'utf8');assert(srv.includes('WebcastEvent.ENVELOPE'));assert(srv.includes("socket.emit('chests'"));
console.log('OK: baús duplicados, abertura, duração desconhecida, persistência, reset da live e testes separados.');
