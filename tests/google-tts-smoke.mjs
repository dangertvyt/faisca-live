import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createGoogleTts, speechRequest, GOOGLE_VOICE } from '../google-tts.js';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'faisca-tts-'));
try {
  assert.equal(GOOGLE_VOICE,'pt-BR-Neural2-A');
  assert.equal(speechRequest('ola',99).voice.ssmlGender,'FEMALE');
  assert.equal(speechRequest('ola',99).audioConfig.pitch,0);
  const inactive=createGoogleTts({dataDir:dir,fetcher:()=>{throw Error('não chamar')}});
  assert.equal(inactive.ready,false);
  await assert.rejects(()=>inactive.synthesize('olá',1,'c'),{status:503});
  const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
  const credentials=JSON.stringify({client_email:'test@example.invalid',private_key:privateKey.export({format:'pem',type:'pkcs8'})});
  let calls=[];
  const svc=createGoogleTts({credentials,dataDir:dir,dailyLimit:10,fetcher:async(url,opts)=>{
    calls.push({url,opts});
    return {ok:true,json:async()=>url.includes('oauth2')?{access_token:'fake',expires_in:3600}:{audioContent:Buffer.from('test mp3').toString('base64')}};
  }});
  assert.equal(svc.ready,true);
  const a=await svc.synthesize('hello',1,'c');
  assert.equal(a.toString(),'test mp3');
  const body=JSON.parse(calls[1].opts.body);
  assert.deepEqual(body.voice,{languageCode:'pt-BR',name:'pt-BR-Neural2-A',ssmlGender:'FEMALE'});
  assert.equal(calls[1].opts.headers.Authorization,'Bearer fake');
  await svc.synthesize('hello',1,'c');
  assert.equal(calls.length,2);
  await assert.rejects(()=>svc.synthesize('mais de cinco',1,'c'),{status:429});
  assert.equal(calls.length,2);
  const persisted=JSON.parse(fs.readFileSync(path.join(dir,'google-tts-quota.json')));
  assert.equal(persisted.chars,5);
} finally {fs.rmSync(dir,{recursive:true,force:true});}
console.log('OK: voz feminina Google fixa, autenticação simulada, MP3, cache e limite persistente.');
