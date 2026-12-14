// Public display data only. Never send file paths or private rule fields to this source.
export function editGifts(rules, files, catalog, norm) {
  const eligible = rules.filter(r => r.enabled && r.trigger?.type === 'gift' && r.video?.file && files.includes(r.video.file) && r.overlay?.listEdit !== false);
  if (!eligible.length) return [];
  const index = new Map(), result = new Map();
  for (const g of catalog()) for (const name of [g.id,g.name,...(g.names||[])]) {
    const k=norm(name); if(k&&!index.has(k))index.set(k,g);
  }
  for (const r of eligible) {
    const min=Math.max(0,Number(r.trigger.minDiamonds)||0);
    const names=String(r.trigger.giftName||'').split(',').map(x=>x.trim()).filter(Boolean);
    for (const n of names.length ? names : ['']) {
      const gift=index.get(norm(n)), key=gift?.id?'id:'+gift.id:'name:'+norm(n);
      const prev=result.get(key);
      if(!prev || min<prev.min)result.set(key,{name:gift?.name||n.slice(0,80)||'Qualquer presente',image:gift?.image||'',coins:Number(gift?.diamonds)||0,min});
    }
  }
  return [...result.values()].sort((a,b)=>a.coins-b.coins||a.name.localeCompare(b.name,'pt-BR'));
}
