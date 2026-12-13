// Google Cloud Text-to-Speech, voz feminina fixa. Sem fallback do sistema.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const GOOGLE_VOICE = 'pt-BR-Neural2-A';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SYNTH_URL = 'https://texttospeech.googleapis.com/v1/text:synthesize';
export function speechRequest(text, rate) {
  return { input: { text }, voice: { languageCode: 'pt-BR', name: GOOGLE_VOICE, ssmlGender: 'FEMALE' },
    audioConfig: { audioEncoding: 'MP3', speakingRate: Math.max(.8, Math.min(1.25, Number(rate) || 1)), pitch: 0 } };
}
export function createGoogleTts({credentials, dataDir, dailyLimit = 25000, fetcher = fetch} = {}) {
  let account;
  try { account = JSON.parse(credentials || 'null'); if (!account?.client_email || !account?.private_key) account = null; } catch { account = null; }
  const ready = !!account;
  let token = '', expiry = 0, tokenPending = null;
  const cache = new Map(), pending = new Map(), limits = new Map();
  const quotaFile = path.join(dataDir, 'google-tts-quota.json');
  dailyLimit = Math.max(1, Math.min(1000000, Math.floor(Number(dailyLimit) || 25000)));
  let quota = {};
  try { quota = JSON.parse(fs.readFileSync(quotaFile, 'utf8')); } catch {}
  const fail = (status, message) => Object.assign(new Error(message), {status});
  function consume(n, id) {
    const now = Date.now(), date = new Date(now).toISOString().slice(0,10);
    if (quota.date !== date) quota = {date, chars: 0};
    const minute = Math.floor(now / 60000);
    for (const [key, entry] of limits) if (entry.minute !== minute) limits.delete(key);
    const entry = limits.get(id) || {minute, chars:0};
    if (entry.chars + n > 3000 || quota.chars + n > dailyLimit) throw fail(429, 'Limite de fala Google atingido.');
    const updated = {date, chars: quota.chars+n};
    // Falhe de modo seguro se não for possível registrar o consumo no volume.
    fs.writeFileSync(quotaFile+'.tmp', JSON.stringify(updated));
    fs.renameSync(quotaFile+'.tmp', quotaFile);
    quota = updated; entry.chars += n; limits.set(id,entry);
  }
  async function accessToken() {
    if (token && expiry > Date.now()+60000) return token;
    if (tokenPending) return tokenPending;
    tokenPending = (async () => {
      const now = Math.floor(Date.now()/1000), b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
      const base = b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:account.client_email,scope:'https://www.googleapis.com/auth/cloud-platform',aud:TOKEN_URL,iat:now,exp:now+3600});
      const signature = crypto.sign('RSA-SHA256',Buffer.from(base),account.private_key).toString('base64url');
      const res = await fetcher(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:base+'.'+signature}),signal:AbortSignal.timeout(10000)});
      if (!res.ok) throw fail(502,'Não foi possível autenticar a voz do Google.');
      const json=await res.json();
      if (!json.access_token) throw fail(502,'Credencial da voz inválida.');
      token=json.access_token; expiry=Date.now()+(Number(json.expires_in)||3600)*1000; return token;
    })();
    try { return await tokenPending; } finally {tokenPending=null;}
  }
  async function synthesize(raw, rate, id) {
    if (!ready) throw fail(503,'Voz feminina Google ainda não configurada no servidor.');
    const text=typeof raw === 'string' ? raw.trim() : '';
    if (!text || Buffer.byteLength(text,'utf8')>4000) throw fail(400,'Texto de fala inválido ou muito longo.');
    const body=speechRequest(text,rate), key=crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
    if (cache.has(key)) return cache.get(key);
    if (pending.has(key)) return pending.get(key);
    if (pending.size>=10) throw fail(429,'Fila de voz ocupada.');
    consume([...text].length,id);
    const job=(async()=>{
      const access=await accessToken();
      const res=await fetcher(SYNTH_URL,{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      if (!res.ok) throw fail(502,'O Google não conseguiu gerar a fala.');
      const result=await res.json();
      if (typeof result.audioContent!=='string' || !result.audioContent) throw fail(502,'Áudio Google indisponível.');
      const buffer=Buffer.from(result.audioContent,'base64');
      if (!buffer.length || buffer.length>2*1024*1024) throw fail(502,'Áudio Google inválido.');
      if (cache.size>=40) cache.delete(cache.keys().next().value);
      cache.set(key,buffer);
      return buffer;
    })();
    pending.set(key,job);
    try {return await job;} finally {pending.delete(key);}
  }
  return {ready,synthesize};
}
