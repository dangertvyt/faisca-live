import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { safeVideoName, validVideoName, validVideoHeader, normalizeVideoAction } from '../video.js';
const read = f => fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
assert.equal(safeVideoName('Reação incrível.MP4'), 'Reacao incrivel.mp4');
assert.equal(safeVideoName('file.html'),null);
assert.equal(validVideoName('../x.mp4'),false);
assert.equal(validVideoName('x.webm'),true);
const mp4=Buffer.from('00000018667479706d703432','hex');
const webm=Buffer.from('1a45dfa30000000000000000','hex');
assert.ok(validVideoHeader('video.mp4',mp4));
assert.ok(validVideoHeader('video.webm',webm));
assert.equal(validVideoHeader('video.mp4',webm),false);
assert.equal(validVideoHeader('video.webm',Buffer.from('<html></html>')),false);
assert.equal(normalizeVideoAction({file:'../x.mp4'}),null);
assert.equal(normalizeVideoAction({file:'x.mp4'},['other.mp4']),null);
assert.deepEqual(normalizeVideoAction({file:'x.mp4',volume:0,maxSeconds:99},['x.mp4']),{file:'x.mp4',volume:0,maxSeconds:60});
assert.deepEqual(normalizeVideoAction({file:'x.mp4',volume:2,maxSeconds:-1}),{file:'x.mp4',volume:1,maxSeconds:1});
const server=read('server.js');
assert.match(server,/app\.post\('\/api\/videos', auth, express\.raw/);
const uploadCode=server.slice(server.indexOf('function uploadVideo('),server.indexOf("app.delete('/api/videos/"));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'faisca-video-test-'));
try {
  const directory=path.join(root,'owner');
  const ch={videosDir:directory,listVideos:()=>fs.existsSync(directory)?fs.readdirSync(directory):[]};
  const context=vm.createContext({fs,path,validVideoHeader,safeVideoName,MAX_VIDEO_MB:1,MAX_VIDEOS:2});
  vm.runInContext(uploadCode,context);
  function send(name,body) {
    let status=200,json;
    context.uploadVideo({ch,body,get:()=>encodeURIComponent(name)},{status(n){status=n;return this},json(j){json=j;return this}});
    return {status,json};
  }
  assert.equal(send('A.mp4',mp4).status,200);
  assert.deepEqual(fs.readFileSync(path.join(directory,'A.mp4')),mp4);
  assert.equal(send('a.mp4',mp4).status,409);
  assert.equal(send('B.webm',webm).status,200);
  assert.equal(send('C.webm',webm).status,400);
  assert.equal(send('bad.mp4',webm).status,400);
  assert.equal(fs.existsSync(path.join(root,'C.webm')),false);
} finally { fs.rmSync(root,{recursive:true,force:true}); }

// Motor real de áudio, sem navegador: escolha exclusiva da voz e reprodução limitada.
const google={name:'Microsoft Francisca Online (Natural) - Portuguese (Brazil)',lang:'pt-BR',voiceURI:'pt-BR-FranciscaNeural'};
const ms={name:'Microsoft Francisca',lang:'pt-BR',voiceURI:'ms'};
const otherGoogle={name:'Google português',lang:'pt-PT',voiceURI:'pt'};
let nativeVoices=[ms,otherGoogle,google], utterances=[], audioVideos=[];
const speechSynthesis={
  getVoices:()=>nativeVoices,
  speak:u=>{utterances.push(u);u.onend?.();},addEventListener(){},removeEventListener(){},cancel(){}
};
function makeVideo() {
  return {setAttribute(){},removeAttribute(){},load(){},remove(){this.removed=true;},pause(){this.paused=true;},play(){this.onplaying?.();queueMicrotask(()=>this.onended?.());return Promise.resolve();}};
}
const context=vm.createContext({
  window:{speechSynthesis},SpeechSynthesisUtterance:class {constructor(text){this.text=text}},
  setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,30)),clearTimeout,console,
  document:{createElement:t=>{assert.equal(t,'video');return makeVideo();},body:{append:v=>audioVideos.push(v)}}
});
vm.runInContext(read('public/js/audio.js'),context);
const audio=context.window.FaiscaAudio;
assert.equal(audio.voices().length,1);
assert.equal(audio.voices()[0],google);
audio.setTts({voice:'ms',volume:0});
await audio.speak('teste');
assert.equal(utterances[0].voice,google);
assert.equal(utterances[0].volume,0);
nativeVoices=[ms,otherGoogle];
await audio.speak('não usar outra voz');
assert.equal(utterances.length,1);
assert.equal(audio.voices().length,0);
audio.setVideoBase('/videos/my-key/');
const visual=makeVideo();
assert.equal(await audio.playVideo({file:'Video 1.mp4',volume:0.5,maxSeconds:2},visual,true),true);
assert.equal(visual.src,'/videos/my-key/Video%201.mp4');
assert.equal(visual.muted,true);
assert.equal(visual.volume,0.4);
assert.equal(visual.paused,true);
assert.equal(await audio.playVideo({file:'video.webm',volume:1,maxSeconds:1}),true);
assert.equal(audioVideos[0].removed,true);
const panel=read('public/painel.html'), overlay=read('public/overlay.html'), panelJs=read('public/js/painel.js');
for(const id of ['video-upload','video-uploads','manual-video','r-video','r-video-max','r-video-volume','google-voice-status']) assert.ok(panel.includes('id="'+id+'"'));
assert.match(panel, /id="voice-select" disabled/);
assert.match(panelJs,/normalize|video: R\('video'\)/);
assert.match(overlay,/a\.show !== false \|\| a\.video/);
assert.match(overlay,/skipVideo: W === 'alertas'/);
assert.match(server,/alert\.show \|\| alert\.sound \|\| alert\.tts \|\| alert\.video/);
console.log('OK: formatos, upload isolado, duplicatas, limites, reprodução simulada e voz feminina natural pt-BR.');
