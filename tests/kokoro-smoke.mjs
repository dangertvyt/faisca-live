import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createKokoroTts, speechRequest, TTS_VOICE } from '../kokoro-tts.js';
assert.equal(TTS_VOICE,'pf_dora');
assert.deepEqual(speechRequest('Olá',99),{text:'Olá',rate:1.25});
const bad=createKokoroTts({python:'/not-installed'});
assert.equal(bad.ready,false);
await assert.rejects(()=>bad.synthesize('olá',1,'c'),{status:503});
function wave(){const b=Buffer.alloc(48);b.write('RIFF');b.write('WAVE',8);return b;}
let calls=[],running=0,peak=0;
const svc=createKokoroTts({generate:async req=>{
  calls.push(req);running++;peak=Math.max(peak,running);
  await new Promise(r=>setTimeout(r,10));running--;
  if(req.text==='erro')throw Error('fake error');
  return wave();
}});
assert.equal(svc.ready,true);
await Promise.all([svc.synthesize('olá',1,'c'),svc.synthesize('olá',1,'c'),svc.synthesize('obrigado',1,'c')]);
assert.equal(peak,1);assert.equal(calls.length,2);
await svc.synthesize('olá',1,'c');assert.equal(calls.length,2);
await assert.rejects(()=>svc.synthesize('a'.repeat(601),1,'c'),{status:400});
await assert.rejects(()=>svc.synthesize('erro',1,'c'));
assert.equal((await svc.synthesize('depois do erro',1,'c')).subarray(0,4).toString(),'RIFF');
// Test real process IPC against a deterministic fixture; no model required here.
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'faisca-kokoro-'));
try {
  const fixture=path.join(dir,'worker.py');
  fs.writeFileSync(fixture,`import sys, json, base64
for line in sys.stdin:
    req=json.loads(line)
    if req["text"]=="falha":
        print(json.dumps({"ok":False}),flush=True)
    else:
        data=b"RIFF"+bytes(4)+b"WAVE"+bytes(36)
        print(json.dumps({"ok":True,"audio":base64.b64encode(data).decode()}),flush=True)
`);
  const python=process.env.PYTHON || '/usr/bin/python3';
  if(fs.existsSync(python)) {
    const worker=createKokoroTts({python,workerPath:fixture,idleMs:50,timeoutMs:3000});
    try {
      assert.equal((await worker.synthesize('Olá',1,'c')).subarray(8,12).toString(),'WAVE');
      await assert.rejects(()=>worker.synthesize('falha',1,'c'),{status:502});
      assert.equal((await worker.synthesize('nova fala',1,'c')).length,48);
      await new Promise(r=>setTimeout(r,100));
      assert.equal((await worker.synthesize('reinício',1,'c')).length,48);
    } finally {worker.stop();}
  }
} finally{fs.rmSync(dir,{recursive:true,force:true});}
const workerCode=fs.readFileSync(new URL('../kokoro_worker.py',import.meta.url),'utf8');
assert.match(workerCode,/lang_code="p"/);
assert.match(workerCode,/voice="pf_dora"/);
assert.doesNotMatch(workerCode,/voice=request/);
const docker=fs.readFileSync(new URL('../Dockerfile',import.meta.url),'utf8');
assert.match(docker,/kokoro_worker\.py --smoke/);
assert.match(docker,/HF_HUB_OFFLINE=1/);
console.log('OK: Dora fixa, protocolo subprocesso, fila, cache, WAV e recuperação de falhas.');
