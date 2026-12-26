// Shared Fish Audio integration. Secrets and metering stay on the server.
import fs from 'node:fs';
const MODEL='s3-pro-free';
const validLimit=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):0;
const bounded=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):fallback;
export class FishSpeech {
  constructor({env=process.env,file,fetcher=fetch,now=Date.now}={}){
    this.key=String(env.FISH_API_KEY||'').trim();
    this.daily=validLimit(env.FISH_DAILY_CHARS);
    this.perUser=validLimit(env.FISH_USER_DAILY_CHARS);
    this.voices=[{id:'',name:'Voz padrão do Fish Audio'}];
    for(const entry of String(env.FISH_AUDIO_VOICES||'').split(',')){
      const i=entry.lastIndexOf(':');if(i<0)continue;
      const id=entry.slice(i+1).trim(),name=entry.slice(0,i).trim();
      if(name&&/^[a-f0-9]{32}$/i.test(id)&&!this.voices.some(v=>v.id===id))this.voices.push({id,name:name.slice(0,60)});
    }
    this.file=file;this.fetcher=fetcher;this.now=now;this.inFlight=new Set();this.last=new Map();this.ledger=null;
    if(file)try{this.ledger=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')this.ledgerBroken=true;}
    if(this.ledger&&(!this.ledger.users||!Number.isSafeInteger(this.ledger.total)||this.ledger.total<0||typeof this.ledger.day!=='string'))this.ledgerBroken=true;
    if(this.ledger&&Object.values(this.ledger.users||{}).some(n=>!Number.isSafeInteger(n)||n<0))this.ledgerBroken=true;
  }
  get ready(){return !!(this.key&&this.daily&&this.perUser&&this.file&&!this.ledgerBroken);}
  day(){return new Date(this.now()).toISOString().slice(0,10);}
  current(){return !this.ledgerBroken&&this.ledger?.day===this.day()?this.ledger:{day:this.day(),total:0,users:{}};}
  status(id){const l=this.current();return {ready:this.ready,model:MODEL,voices:this.voices,remaining:Math.max(0,Math.min(this.daily-l.total,this.perUser-(Object.hasOwn(l.users,id)?l.users[id]:0))),dailyUserLimit:this.perUser};}
  reserve(id,n){
    const prev=this.current(),used=Object.hasOwn(prev.users,id)?prev.users[id]:0;
    if(prev.total+n>this.daily||used+n>this.perUser)throw new Error('Limite diário de voz alcançado.');
    const next={day:prev.day,total:prev.total+n,users:{...prev.users,[id]:used+n}};
    try{const tmp=this.file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,this.file);this.ledger=next;}
    catch{this.ledgerBroken=true;throw new Error('Controle de consumo indisponível.');}
  }
  async synthesize(id,text,settings={}){
    if(!this.ready)throw new Error('Fish Audio ainda não configurado pelo administrador.');
    text=typeof text==='string'?[...text.trim()].slice(0,240).join(''):'';
    if(!text)throw new Error('Escreva um texto para falar.');
    if(this.inFlight.has(id)||this.inFlight.size>=2||this.now()-(this.last.get(id)??-Infinity)<3000)throw new Error('Fila ocupada. Aguarde alguns segundos.');
    this.reserve(id,[...text].length); // reserva antes do envio; falhas não são repetidas automaticamente
    this.inFlight.add(id);this.last.set(id,this.now());
    let providerStatus=0;
    try{
      const reference=this.voices.find(v=>v.id===settings.fishVoice)?.id;
      const r=await this.fetcher('https://api.fish.audio/v1/tts',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json',model:MODEL},body:JSON.stringify({text,format:'mp3',mp3_bitrate:64,...(reference?{reference_id:reference}:{})})});
      if(!r.ok){providerStatus=r.status;throw new Error('provedor');}
      if(!/^audio\//i.test(r.headers.get('content-type')||'')&&!/^application\/octet-stream/i.test(r.headers.get('content-type')||''))throw new Error('formato');
      const reader=r.body.getReader(),chunks=[];let size=0;
      try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024)throw new Error('limite');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
      if(!size)throw new Error('vazio');
      return {audio:Buffer.concat(chunks).toString('base64'),volume:bounded(settings.volume,0,1,1)};
    }catch{
      if(providerStatus===429)throw new Error('Limite do teste gratuito Fish Audio atingido. Aguarde e tente novamente.');
      if(providerStatus===402)throw new Error('Fish Audio não liberou a geração gratuita para esta chave. Nenhum modelo pago foi solicitado.');
      if(providerStatus===401||providerStatus===403)throw new Error('Chave Fish Audio inválida ou sem acesso ao teste gratuito.');
      throw new Error('Não foi possível gerar a voz no teste gratuito Fish Audio.');
    }
    finally{this.inFlight.delete(id);}
  }
}
