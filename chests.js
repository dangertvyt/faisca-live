// Eventos de baú são independentes dos presentes e das moedas do ranking.
const str = x => String(x ?? '').trim();
export function normalizeChest(d, now=Date.now()) {
  const b=d?.envelopeInfo ?? d?.envelope_info;
  if (!b) return null;
  const id=str(b.envelopeId || b.envelope_id || b.envelopeIdc || b.envelope_idc || d.common?.msgId);
  if(!id || id==='0') return null;
  const raw=Number(b.unpackAt ?? b.unpack_at);
  const ms=raw>=1e12?raw:raw>=1e9?raw*1000:0;
  // Só aceita horários absolutos plausíveis; não supõe uma duração.
  const opensAt=Number.isFinite(ms) && ms>=now-86400000 && ms<=now+86400000 ? ms : null;
  return {id:id.slice(0,128),name:str(b.sendUserName ?? b.send_user_name ?? d.user?.nickname).slice(0,80)||'Remetente não informado',opensAt};
}
export class ChestTracker {
  constructor(saved=[]) {
    this.items=new Map((Array.isArray(saved)?saved:[]).filter(x=>x && typeof x.id==='string' && !x.test).map(x=>[x.id,x]));
  }
  clear(){this.items.clear();}
  add(item, now=Date.now()){
    if(!item?.id)return false;
    const old=this.items.get(item.id);
    if(old){
      if(old.opensAt===null && item.opensAt!==null) this.items.set(item.id,{...old,opensAt:item.opensAt});
      return false;
    }
    this.items.set(item.id,{...item,receivedAt:now});
    // Evita guardar indefinidamente registros de teste expirados.
    for(const [id,x] of this.items) if(x.test && x.opensAt<=now) this.items.delete(id);
    return true;
  }
  snapshot(now=Date.now()){
    const all=[...this.items.values()], real=all.filter(x=>!x.test), test=all.filter(x=>x.test && x.opensAt>now);
    const pending=real.filter(x=>x.opensAt!==null && x.opensAt>now);
    const unknown=real.filter(x=>x.opensAt===null);
    const visible=pending.length||unknown.length ? pending.concat(unknown) : test;
    return {pending:pending.length,unknown:unknown.length,test:test.length,senders:[...new Set(visible.map(x=>x.name))].slice(-6).reverse(),last:real.at(-1)?.name||test.at(-1)?.name||'',detected:real.length};
  }
  save(){return [...this.items.values()].filter(x=>!x.test);}
}
