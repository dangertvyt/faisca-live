// Ponte de teclado: apenas uma tecla da lista permitida, comandos efêmeros e isolados por conta.
import crypto from 'node:crypto';

export const KEY_CODES = Object.freeze([
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...'0123456789',
  ...Array.from({length:12}, (_,i)=>'F'+(i+1)),
  'SPACE','ENTER','ESC','TAB','UP','DOWN','LEFT','RIGHT','SHIFT','CTRL','BACKSPACE'
]);
const KEYS = new Set(KEY_CODES);
const int = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min,Math.min(max,Math.round(n))) : def;
};
export function normalizeKeyAction(a) {
  if (!a || a.enabled !== true || typeof a.key !== 'string') return null;
  const key = a.key.trim().toUpperCase();
  if (!KEYS.has(key)) return null;
  return {enabled:true,key,holdMs:int(a.holdMs,120,40,2000),repeat:int(a.repeat,1,1,4),gapMs:int(a.gapMs,150,80,750)};
}
export const keyHash = value => crypto.createHash('sha256').update(value).digest('hex');
export const newBridgeToken = () => 'fk_' + crypto.randomBytes(32).toString('hex');
export const validBridgeToken = value => typeof value === 'string' && /^fk_[a-f0-9]{64}$/.test(value);

// Entrega uma vez, sem reenvio offline. O aplicativo mantém uma requisição longa aberta.
export class KeyboardBridge {
  constructor(now = Date.now) { this.now=now; this.queue=[]; this.lastSeen=null; this.lastEnqueue=null; this.pending=null; this.lastResult=null; }
  online() { return this.lastSeen !== null && this.now()-this.lastSeen < 18000; }
  status(paired) { return {paired:!!paired,online:!!paired && this.online(),lastSeen:this.lastSeen,lastResult:this.lastResult}; }
  prune() { this.queue=this.queue.filter(x=>x.expiresAt>this.now()); }
  reset(reason='revoked') {
    this.queue=[]; this.lastSeen=null; this.lastEnqueue=null; this.lastResult=null;
    this.pending?.finish(null,reason);
  }
  enqueue(raw) {
    const a=normalizeKeyAction(raw); if(!a) return {ok:false,reason:'invalid'};
    if(!this.online()) return {ok:false,reason:'offline'};
    const now=this.now();
    if(this.lastEnqueue!==null && now-this.lastEnqueue<180) return {ok:false,reason:'busy'};
    this.prune();
    if(this.queue.length>=6) return {ok:false,reason:'busy'};
    this.lastEnqueue=now;
    const cmd={id:crypto.randomBytes(10).toString('hex'),key:a.key,holdMs:a.holdMs,repeat:a.repeat,gapMs:a.gapMs,expiresAt:now+4000};
    if(this.pending) this.pending.finish(cmd);
    else this.queue.push(cmd);
    return {ok:true};
  }
  poll(deliver, waitMs=12000) {
    this.lastSeen=this.now();
    this.pending?.finish(null,'superseded');
    this.prune();
    if(this.queue.length) { deliver(this.queue.shift()); return ()=>{}; }
    let finished=false, timer;
    const p={finish:(command,reason)=>{
      if(finished) return;
      finished=true; clearTimeout(timer);
      if(this.pending===p) this.pending=null;
      deliver(command,reason);
    }};
    this.pending=p;
    timer=setTimeout(()=>p.finish(null),waitMs);
    timer.unref?.();
    return ()=>{
      if(finished) return;
      finished=true; clearTimeout(timer);
      if(this.pending===p) this.pending=null;
    };
  }
  result(id,status) {
    if(typeof id!=='string'||!/^[a-f0-9]{20}$/.test(id)||!['sent','inactive','blocked','error','stopped'].includes(status)) return false;
    this.lastResult={id,status,at:this.now()};
    return true;
  }
}
