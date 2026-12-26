import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../server.js',import.meta.url),'utf8');
const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const logs=[], emits=[], saves=[];
const methods = part('  emptyStats()', '  // ---------------- Batalha de presentes')+part('  syncLiveSession(', '  async connectLive()')+part('  levelOf(points)', '  fill(template');
const impl=vm.runInNewContext('(class Test{'+methods+'}).prototype',{});
const account={};
const make=(persisted={})=>Object.assign(Object.create(impl),{
 config:{points:{enabled:true,pointsPerLevel:100},ranks:{}},
 points:persisted.points||{loyal:{p:100,n:'Fiel',a:''}},
 liveSession:persisted.liveSession||null,
 livePoints:persisted.livePoints||{},
 stats:persisted.liveStats||{...impl.emptyStats(),likes:500,diamonds:220},
 ranks:persisted.ranks||{likes:{total:500,people:{},last:{value:10}},coins:{total:220,people:{},last:{value:5}}},
 likeCounters:new Map([['test',4]]),ruleCooldowns:new Map(),ttsCooldowns:new Map(),
 save(){saves.push(structuredClone({liveSession:this.liveSession,ranks:this.ranks,liveStats:this.stats,livePoints:this.livePoints,points:this.points}))},
 emit(event,data){emits.push([event,data])},addLog(...args){logs.push(args)}
});
let ch=make();
assert(ch.syncLiveSession('Danger','1234567890123456789'));
assert.equal(ch.stats.diamonds,0);assert.equal(ch.ranks.likes.total,0);assert.equal(ch.ranks.coins.last,null);
assert.equal(ch.likeCounters.size,0);assert.equal(ch.points.loyal.p,100);assert.equal(ch.topPoints(10,true).length,0);
assert.equal(emits[0][0],'stats');assert.equal(emits[1][0],'pointsTop');
const user={uniqueId:'loyal',nickname:'Fiel',avatar:''};
ch.addRank('coins',user,10);ch.addRank('likes',user,20);ch.stats.diamonds=10;ch.stats.likes=20;
ch.addPoints(user,10);assert.equal(ch.topPoints(10,true)[0].points,10);assert.equal(ch.topPoints()[0].points,110);
let n=saves.length;
assert(ch.syncLiveSession('danger','1234567890123456789',true));assert.equal(saves.length,n);assert.equal(ch.ranks.coins.total,10);
ch.save();ch=make(saves.at(-1));
assert(ch.syncLiveSession('danger','1234567890123456789',true));assert.equal(ch.stats.diamonds,10);assert.equal(ch.topPoints(10,true)[0].points,10);
ch.endLiveSession();assert(!ch.syncLiveSession('danger','1234567890123456789',true));assert.equal(ch.ranks.likes.total,20);
assert(ch.syncLiveSession('danger','1234567890123456790'));assert.equal(ch.stats.diamonds,0);assert.equal(ch.stats.likes,0);
assert.equal(ch.ranks.coins.total,0);assert.equal(ch.ranks.likes.last,null);assert.equal(ch.topPoints(10,true).length,0);assert.equal(ch.points.loyal.p,110);
assert(ch.syncLiveSession('danger','1234567890123456791',true)); // fim perdido durante queda
assert.equal(ch.liveSession.roomId,'1234567890123456791');
ch=make();assert(!ch.syncLiveSession('danger','',false));assert(ch.syncLiveSession('danger','',true));
ch.addRank('coins',user,4);assert(ch.syncLiveSession('danger','room-known',true));assert.equal(ch.ranks.coins.total,4);
assert(ch.syncLiveSession('other','room-new',true));assert.equal(ch.ranks.coins.total,0);
assert(src.includes("socket.emit('pointsTop', ch.topPoints(10, true))"));
console.log('OK: primeira live, novo roomId, reconexão, restauração, encerramento, rankings e fidelidade.')
const overlay=fs.readFileSync(new URL('../public/overlay.html',import.meta.url),'utf8');
const countCode=overlay.slice(overlay.indexOf('function countTo('),overlay.indexOf('// ---------- Alertas ----------'));
let frame=[];
const count=vm.runInNewContext(countCode+';countTo',{fmt:n=>String(Math.round(n)),performance:{now:()=>0},requestAnimationFrame:f=>frame.push(f)});
const el={dataset:{v:'100'},textContent:'100',classList:{remove(){},add(){}}};
count(el,200);assert.equal(frame.length,1);
count(el,0);assert.equal(el.textContent,'0');
frame.shift()(900);assert.equal(el.textContent,'0');assert.equal(frame.length,0);
