// Shared Fish Audio integration. Secrets and metering stay on the server.
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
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
    this.file=file;this.fetcher=fetcher;this.now=now;this.inFlight=new Set();this.last=new Map();this.ledger=null;this.catalog=new Map();this.catalogPages=new Map();this.catalogInFlight=0;this.catalogTimes=[];this.audioCache=new Map();this.cacheBytes=0;this.tickets=new Map();
    if(file)try{this.ledger=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')this.ledgerBroken=true;}
    if(this.ledger&&(!this.ledger.users||!Number.isSafeInteger(this.ledger.total)||this.ledger.total<0||typeof this.ledger.day!=='string'))this.ledgerBroken=true;
    if(this.ledger&&Object.values(this.ledger.users||{}).some(n=>!Number.isSafeInteger(n)||n<0))this.ledgerBroken=true;
  }
  get ready(){return !!(this.key&&this.daily&&this.perUser&&this.file&&!this.ledgerBroken);}
  day(){return new Date(this.now()).toISOString().slice(0,10);}
  current(){return !this.ledgerBroken&&this.ledger?.day===this.day()?this.ledger:{day:this.day(),total:0,users:{}};}
  status(id){const l=this.current();return {ready:this.ready,model:MODEL,voices:this.voices,remaining:Math.max(0,Math.min(this.daily-l.total,this.perUser-(Object.hasOwn(l.users,id)?l.users[id]:0))),dailyUserLimit:this.perUser};}
  publicVoice(v){
    const id=v?._id||v?.id;
    if(typeof id!=='string'||!/^[a-f0-9]{32}$/i.test(id)||v.visibility!=='public'||v.type!=='tts'||v.state!=='trained'||v.dmca_taken_down===true||typeof v.title!=='string')return null;
    return {id,name:v.title.trim().slice(0,100)||'Voz pública',languages:Array.isArray(v.languages)?v.languages.filter(x=>typeof x==='string').slice(0,8):[]};
  }
  rememberVoice(v){
    if(this.catalog.size>=500)this.catalog.delete(this.catalog.keys().next().value);
    this.catalog.set(v.id,{voice:v,expires:this.now()+300000});return v;
  }
  async catalogRequest(url){
    if(!this.key)throw new Error('Fish Audio ainda não configurado.');
    const now=this.now();
    this.catalogTimes=this.catalogTimes.filter(t=>now-t<60000);
    if(this.catalogInFlight>=2||this.catalogTimes.length>=30)throw new Error('Biblioteca ocupada. Aguarde alguns segundos.');
    this.catalogInFlight++;this.catalogTimes.push(now);
    try{
      const r=await this.fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+this.key,Accept:'application/json'}});
      if(!r.ok)throw new Error('Biblioteca Fish Audio indisponível. Confira a permissão de leitura de vozes da chave.');
      return await r.json();
    }finally{this.catalogInFlight--;}
  }
  async listVoices({q='',language='pt',page=1}={}){
    q=typeof q==='string'?q.trim().slice(0,80):'';
    language=['pt','en','es',''].includes(language)?language:'pt';
    page=Math.max(1,Math.min(10,Number.isInteger(Number(page))?Number(page):1));
    const params=new URLSearchParams({page_size:'20',page_number:String(page),sort_by:'score'});
    if(q)params.set('title',q);
    if(language)params.set('language',language);
    const cacheKey=params.toString(),cached=this.catalogPages.get(cacheKey);
    if(cached&&cached.expires>this.now())return cached.result;
    const result=await this.catalogRequest('https://api.fish.audio/model?'+cacheKey);
    if(!Array.isArray(result.items))throw new Error('Resposta inválida da biblioteca.');
    const voices=result.items.slice(0,20).map(v=>this.publicVoice(v)).filter(Boolean).map(v=>this.rememberVoice(v));
    const out={voices,page,hasMore:page<10&&(result.has_more===true||(result.has_more===undefined&&Number(result.total)>page*20))};
    if(this.catalogPages.size>=100)this.catalogPages.delete(this.catalogPages.keys().next().value);
    this.catalogPages.set(cacheKey,{result:out,expires:this.now()+120000});return out;
  }
  async resolveVoice(id){
    if(!id)return '';
    if(typeof id!=='string'||!/^[a-f0-9]{32}$/i.test(id))throw new Error('Voz inválida. Escolha uma voz da biblioteca.');
    if(this.voices.some(v=>v.id===id))return id;
    const cached=this.catalog.get(id);
    if(cached&&cached.expires>this.now())return id;
    const v=this.publicVoice(await this.catalogRequest('https://api.fish.audio/model/'+id));
    if(!v||v.id!==id)throw new Error('Voz não está disponível na biblioteca pública.');
    this.rememberVoice(v);return id;
  }
  reserve(id,n){
    const prev=this.current(),used=Object.hasOwn(prev.users,id)?prev.users[id]:0;
    if(prev.total+n>this.daily||used+n>this.perUser)throw new Error('Limite diário de voz alcançado.');
    const next={day:prev.day,total:prev.total+n,users:{...prev.users,[id]:used+n}};
    try{const tmp=this.file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,this.file);this.ledger=next;}
    catch{this.ledgerBroken=true;throw new Error('Controle de consumo indisponível.');}
  }
  cleanText(text){return typeof text==='string'?[...text.trim()].slice(0,240).join(''):'';}
  issueStream(id,text,settings={},allowed=()=>true){
    if(!this.ready)throw new Error('Fish Audio ainda não configurado pelo administrador.');
    text=this.cleanText(text);if(!text)throw new Error('Escreva um texto para falar.');
    const now=this.now();
    for(const [token,t] of this.tickets)if(t.expires<=now)this.tickets.delete(token);
    if(this.tickets.size>=100||[...this.tickets.values()].filter(t=>t.id===id).length>=3)throw new Error('Fila de voz ocupada.');
    const token=randomBytes(24).toString('hex');
    this.tickets.set(token,{id,text,settings:{fishVoice:settings.fishVoice,volume:settings.volume},allowed,expires:now+15000});
    return {url:'/api/fish/stream/'+token,volume:bounded(settings.volume,0,1,1),expiresIn:15000};
  }
  takeStream(token){
    if(typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token))return null;
    const t=this.tickets.get(token);this.tickets.delete(token);
    return t&&t.expires>this.now()&&t.allowed()?t:null;
  }
  cacheGet(key){
    const item=this.audioCache.get(key);
    if(!item)return null;
    if(item.expires<=this.now()){this.audioCache.delete(key);this.cacheBytes-=item.audio.length;return null;}
    return item.audio;
  }
  cachePut(key,audio){
    const prev=this.audioCache.get(key);
    if(prev){this.cacheBytes-=prev.audio.length;this.audioCache.delete(key);}
    while(this.audioCache.size>=100||this.cacheBytes+audio.length>8*1024*1024){
      const first=this.audioCache.keys().next().value;if(first===undefined)return;
      this.cacheBytes-=this.audioCache.get(first).audio.length;this.audioCache.delete(first);
    }
    this.audioCache.set(key,{audio,expires:this.now()+300000});this.cacheBytes+=audio.length;
  }
  async synthesize(id,text,settings={},stream={}){
    if(!this.ready)throw new Error('Fish Audio ainda não configurado pelo administrador.');
    text=this.cleanText(text);
    if(!text)throw new Error('Escreva um texto para falar.');
    if(this.inFlight.has(id)||this.inFlight.size>=2||this.now()-(this.last.get(id)??-Infinity)<3000)throw new Error('Fila ocupada. Aguarde alguns segundos.');
    this.inFlight.add(id);this.last.set(id,this.now());
    let providerStatus=0,voiceResolved=false,localLimitError=null;
    try{
      const reference=await this.resolveVoice(settings.fishVoice);voiceResolved=true;
      if(stream.signal?.aborted)throw new Error('cancelado');
      const cacheKey=JSON.stringify([id,MODEL,reference,text]);
      const cached=this.cacheGet(cacheKey);
      if(cached){
        if(stream.onChunk)await stream.onChunk(cached);
        return {audio:stream.onChunk?undefined:cached.toString('base64'),volume:bounded(settings.volume,0,1,1)};
      }
      try{this.reserve(id,[...text].length);}catch(e){localLimitError=e;throw e;} // reserva antes da chamada real
      const signal=stream.signal?AbortSignal.any([stream.signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000);
      const r=await this.fetcher('https://api.fish.audio/v1/tts',{method:'POST',redirect:'error',signal,headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json',model:MODEL},body:JSON.stringify({text,format:'mp3',mp3_bitrate:64,...(reference?{reference_id:reference}:{})})});
      if(!r.ok){providerStatus=r.status;throw new Error('provedor');}
      if(!/^audio\//i.test(r.headers.get('content-type')||'')&&!/^application\/octet-stream/i.test(r.headers.get('content-type')||''))throw new Error('formato');
      const reader=r.body.getReader(),chunks=[];let size=0;
      try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024)throw new Error('limite');const chunk=Buffer.from(value);chunks.push(chunk);if(stream.onChunk)await stream.onChunk(chunk);}}finally{await reader.cancel().catch(()=>{});}
      if(!size)throw new Error('vazio');
      const audio=Buffer.concat(chunks);this.cachePut(cacheKey,audio);
      return {audio:stream.onChunk?undefined:audio.toString('base64'),volume:bounded(settings.volume,0,1,1)};
    }catch{
      if(localLimitError)throw localLimitError;
      if(!voiceResolved)throw new Error('Não foi possível usar a voz selecionada. Escolha outra voz pública ou a padrão.');
      if(providerStatus===429)throw new Error('Limite do teste gratuito Fish Audio atingido. Aguarde e tente novamente.');
      if(providerStatus===402)throw new Error('Fish Audio não liberou a geração gratuita para esta chave. Nenhum modelo pago foi solicitado.');
      if(providerStatus===401||providerStatus===403)throw new Error('Chave Fish Audio inválida ou sem acesso ao teste gratuito.');
      throw new Error('Não foi possível gerar a voz no teste gratuito Fish Audio.');
    }
    finally{this.inFlight.delete(id);}
  }
}
