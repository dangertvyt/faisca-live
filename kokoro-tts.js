// Voz Dora, exclusivamente local. O worker Python é iniciado sob demanda.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const TTS_VOICE = 'pf_dora';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function speechRequest(text, rate) {
  return { text, rate: Math.max(.8,Math.min(1.25,Number(rate)||1)) };
}
export function createKokoroTts({python=process.env.KOKORO_PYTHON || '/opt/kokoro-venv/bin/python',
    workerPath=fileURLToPath(new URL('./kokoro_worker.py',import.meta.url)), idleMs=120000, timeoutMs=90000,
    generate=null}={}) {
  const ready=Boolean(generate || (fs.existsSync(python)&&fs.existsSync(workerPath)));
  let child=null, active=null, idleTimer=null, sequence=Promise.resolve();
  const cache=new Map(), pending=new Map(), limits=new Map();
  function closeWorker(proc) {
    if (child===proc) child=null;
    proc?.kill('SIGKILL');
  }
  function getWorker() {
    if(child) return child;
    const proc=spawn(python,['-u',workerPath],{stdio:['pipe','pipe','pipe'],env:{...process.env,PYTHONUNBUFFERED:'1',HF_HUB_OFFLINE:'1',OMP_NUM_THREADS:process.env.KOKORO_THREADS||'2',MKL_NUM_THREADS:process.env.KOKORO_THREADS||'2'}});
    child=proc;
    const rl=createInterface({input:proc.stdout});
    const died=()=>{
      if(child===proc)child=null;
      if(active?.proc===proc)active.finish(fail(503,'Motor de voz Dora indisponível.'));
      rl.close();
    };
    proc.once('error',died);proc.once('exit',died);
    proc.stdin.on('error',died);
    proc.stderr.on('data',data=>{console.warn('[kokoro]',String(data).trim().slice(0,300));});
    rl.on('line',line=>{
      if(active?.proc!==proc)return;
      try {
        const result=JSON.parse(line);
        if(!result.ok || typeof result.audio!=='string')throw Error('Áudio inválido');
        active.finish(null,Buffer.from(result.audio,'base64'));
      } catch {active.finish(fail(502,'Não foi possível gerar a voz Dora.'));}
    });
    return proc;
  }
  function workerGenerate(req) {
    clearTimeout(idleTimer);
    return new Promise((resolve,reject)=>{
      const proc=getWorker();
      let timer;
      function finish(err,audio) {
        if(active?.proc!==proc || active.finish!==finish)return;
        clearTimeout(timer);active=null;
        idleTimer=setTimeout(()=>closeWorker(proc),idleMs);idleTimer.unref?.();
        if(err)reject(err);else resolve(audio);
      }
      active={proc,finish};
      timer=setTimeout(()=>{finish(fail(504,'A geração de voz demorou demais.'));closeWorker(proc);},timeoutMs);
      try {proc.stdin.write(JSON.stringify(req)+'\n');} catch {finish(fail(503,'Motor de voz Dora indisponível.'));closeWorker(proc);}
    });
  }
  function consume(text,id) {
    const minute=Math.floor(Date.now()/60000);
    for(const [key,value] of limits) if(value.minute!==minute)limits.delete(key);
    const entry=limits.get(id)||{minute,chars:0};
    if(entry.chars+[...text].length>3000)throw fail(429,'Muitas solicitações de voz. Aguarde um minuto.');
    entry.chars += [...text].length;limits.set(id,entry);
  }
  async function synthesize(raw,rate,id) {
    if(!ready)throw fail(503,'Motor de voz Dora não instalado.');
    const text=typeof raw==='string'?raw.trim():'';
    if(!text || [...text].length>600)throw fail(400,'O texto de fala precisa ter entre 1 e 600 caracteres.');
    const req=speechRequest(text,rate);
    const key=crypto.createHash('sha256').update(JSON.stringify(req)).digest('hex');
    if(cache.has(key))return cache.get(key);
    if(pending.has(key))return pending.get(key);
    if(pending.size>=6)throw fail(429,'Fila de voz ocupada. Tente novamente.');
    consume(text,id);
    const job=sequence.then(async()=>{
      const audio=await (generate || workerGenerate)(req);
      if(!Buffer.isBuffer(audio)||audio.length<44||audio.length>5*1024*1024||audio.subarray(0,4).toString()!=='RIFF'||audio.subarray(8,12).toString()!=='WAVE')throw fail(502,'Áudio Dora inválido.');
      if(cache.size>=16)cache.delete(cache.keys().next().value);
      cache.set(key,audio);return audio;
    });
    // Uma falha jamais impede as próximas solicitações.
    sequence=job.catch(()=>{});
    pending.set(key,job);
    try{return await job;}finally{pending.delete(key);}
  }
  function stop() {
    clearTimeout(idleTimer);
    if(active)active.finish(fail(503,'Motor de voz encerrado.'));
    clearTimeout(idleTimer);
    closeWorker(child);
  }
  return {ready,synthesize,stop};
}
