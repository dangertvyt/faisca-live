// Painel do Faísca Live
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// ---------- Sessão ----------
let TOKEN = '';
const hashT = location.hash.match(/t=([\w-]+)/);
if (hashT) { TOKEN = hashT[1]; try { localStorage.setItem('faisca_token', TOKEN); } catch {} history.replaceState(null, '', location.pathname); }
if (!TOKEN) { try { TOKEN = localStorage.getItem('faisca_token') || ''; } catch {} }
if (!TOKEN) location.replace('/');

async function api(path, body, method) {
  const r = await fetch(path, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', 'x-token': TOKEN },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (r.status === 401) { logoutLocal(); throw new Error('Sessão expirada'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.error || 'Erro'); throw new Error(j.error || 'Erro'); }
  return j;
}
function logoutLocal() { try { localStorage.removeItem('faisca_token'); } catch {} location.replace('/'); }
async function logout() { try { await api('/api/logout', {}); } catch {} logoutLocal(); }

let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); }

// ---------- Estado ----------
let cfg = null, me = null, gifts = [], sounds = [], videos = [], overlayKey = '';

// ---------- Navegação ----------
const ICONS = {
  inicio: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  teclas: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 16h8"/>',
  aplicativo: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  regras: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  sons: '<path d="M11 5 6 9H3v6h3l5 4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  tts: '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
  metas: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  roleta: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/>',
  curtidas: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  premium: '<path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"/>',
  afiliados: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M17 8v6M14 11h6"/>',
  jogos: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M7 11v4M5 13h4M15 12h.01M18 14h.01"/>',
  batalha: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"/>',
  moedas: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5v1.5M12 16v1.5"/>',
  pontos: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/>',
  kakashi: '<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5z"/>',
  overlays: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const TABS = [['inicio', 'Início'], ['regras', 'Ações e eventos'], ['teclas', 'Simular teclas'], ['sons', 'Sons e vídeos'], ['tts', 'Texto-para-fala'], ['metas', 'Metas'], ['timer', 'Timer'], ['roleta', 'Roleta'], ['pontos', 'Pontos'], ['curtidas', 'Top curtidas'], ['moedas', 'Top moedas'], ['batalha', 'Batalha'], ['jogos', 'Jogos'], ['premium', '⭐ Premium'], ['afiliados', 'Afiliados'], ['kakashi', 'Kakashi sensei'], ['overlays', 'Overlays'], ['aplicativo', 'Aplicativo Windows'], ['config', 'Configurações']];
$('#nav').innerHTML = TABS.map(([id, label]) => `<button data-tab="${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>${label}</button>`).join('');
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
function showTab(id) {
  if (id === 'afiliados') loadAffiliate().catch(() => {});
  $$('.nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + id));
  store.set('faisca_tab', id);
  if (id === 'pontos') loadPoints();
  if (id === 'tts') renderVoices();
  refreshPreviews();
  window.scrollTo(0, 0);
}

// ---------- Ligação dos campos com a configuração ----------
const getPath = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k] ??= {}, o)[last] = v; }

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => { await api('/api/config', cfg); toast('Salvo ✓'); }, 700);
}

function paintPanel(){
  const theme=cfg.visual?.theme||'cinema';
  document.body.classList.add('glass-panel');
  document.body.dataset.theme=theme;
  const samples=$$('[data-look]');
  document.body.dataset.glow=Array.from(samples).some(b=>b.dataset.look===theme)?'on':'off';
  samples.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.look===theme)));
}
$$('[data-look]').forEach(b=>b.addEventListener('click',()=>{
  const sel=$('[data-bind="visual.theme"]');sel.value=b.dataset.look;sel.dispatchEvent(new Event('change'));
}));
function bindFields() {
  paintPanel();
  $$('[data-bind]').forEach(el => {
    const p = el.dataset.bind;
    const v = getPath(cfg, p);
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.hasAttribute('data-list')) el.value = (v || []).join('\n');
    else el.value = v ?? '';
    if (el._bound) return;
    el._bound = true;
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
      let val;
      if (el.type === 'checkbox') val = el.checked;
      else if (el.type === 'number' || el.type === 'range') val = el.value === '' ? 0 : Number(el.value);
      else if (el.hasAttribute('data-list')) val = el.value.split('\n').map(s => s.trim()).filter(Boolean);
      else val = el.value;
      setPath(cfg, p, val);
      if(p==='visual.theme')paintPanel();
      showValues();
      if (p.startsWith('tts.')) FaiscaAudio.setTts(cfg.tts);
      if (p === 'username') $$('[data-bind="username"]').forEach(o => { if (o !== el) o.value = val; });
      scheduleSave();
    });
  });
  showValues();
}
function showValues() { $$('[data-show]').forEach(el => { el.textContent = getPath(cfg, el.dataset.show) ?? ''; }); }

// ---------- Conexão ----------
let connStatus = 'desconectado';
function renderConn(c) {
  if (c.status === 'conectado') markOnb('live');
  connStatus = c.status;
  const pill = $('#conn-pill');
  pill.className = 'pill ' + ({ conectado: 'ok', conectando: 'warn', aguardando: 'warn' }[c.status] || 'bad');
  $('#conn-text').textContent = c.status;
  $('#conn-msg').textContent = c.message || '';
  $('#btn-connect').textContent = c.status === 'desconectado' ? 'Conectar' : 'Desconectar';
}
function connect() { api('/api/connect', {}); }
function disconnect() { api('/api/disconnect', {}); }
function toggleConnect() { connStatus === 'desconectado' ? connect() : disconnect(); }

// ---------- Estatísticas e feed ----------
const fmt = n => Number(n || 0).toLocaleString('pt-BR');
const coinText = n => fmt(n) + (Number(n) === 1 ? ' moeda' : ' moedas');
function giftPrice(n) {
  return `<small class="gift-price coin-value" title="${esc(coinText(n))}" aria-label="${esc(coinText(n))}">${fmt(n)}</small>`;
}
function renderStats(s) {
  const items = [['👀', s.viewers, 'assistindo'], ['❤️', s.likes, 'curtidas'], ['coin', s.diamonds, 'moedas'], ['🎁', s.gifts, 'presentes'], ['➕', s.follows, 'seguidores'], ['🔁', s.shares, 'compartilhamentos'], ['💬', s.messages, 'mensagens']];
  $('#stats').innerHTML = items.map(([e, v, l]) => `<div class="stat"><b>${fmt(v)}</b><span>${e === 'coin' ? '<i class="coin-icon" aria-hidden="true"></i>' : e} ${l}</span></div>`).join('');
  lastStats = s;
  renderGoalProgress();
}
let lastStats = {};
const feed = $('#feed');
function timeStr(t) { return new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
function addFeed(ev) {
  $('#feed-empty')?.remove();
  const u = ev.user || {};
  let what = '';
  if (ev.type === 'chat') what = esc(ev.comment);
  else if (ev.type === 'gift') what = `enviou <b>${ev.gift.count}x ${esc(ev.gift.name)}</b> <span class="dim">(<span class="coin-value">${fmt(ev.gift.total)}</span>)</span>`;
  else what = { follow: 'começou a seguir ❤️', share: 'compartilhou a live 🔁', subscribe: 'se inscreveu ⭐', join: 'entrou' }[ev.type] || ev.type;
  const div = document.createElement('div');
  div.className = 'feed-item k-' + ev.type;
  div.innerHTML = `<img src="${esc(u.avatar || '/img/avatar.svg')}" alt="" onerror="this.src='/img/avatar.svg'">${ev.type === 'gift' && ev.gift.image ? `<img class="gift" src="${esc(ev.gift.image)}" alt="">` : ''}<div><span class="who">${esc(u.nickname)}</span> ${what}</div><span class="t">${timeStr(ev.t)}</span>`;
  feed.prepend(div);
  while (feed.children.length > 150) feed.lastChild.remove();
}
function addLog(item) {
  const d = document.createElement('div');
  d.className = item.kind;
  d.textContent = `${timeStr(item.t)}  ${item.text}`;
  $('#log').prepend(d);
  while ($('#log').children.length > 120) $('#log').lastChild.remove();
}

function sim(type, extra = {}) { FaiscaAudio.unlock(); api('/api/simulate', { type, ...extra }); markOnb('sim'); }

// ---------- Áudio ----------
$('#obs-main').checked=store.get('faisca_obs_main',true);
$('#obs-main').addEventListener('change',()=>store.set('faisca_obs_main',$('#obs-main').checked));
const masterVol = $('#master-volume');
masterVol.value = store.get('faisca_master', 0.8);
FaiscaAudio.setMaster(masterVol.value);
masterVol.addEventListener('input', () => { FaiscaAudio.setMaster(masterVol.value); store.set('faisca_master', Number(masterVol.value)); });


function soundOptions(selected) {
  const presets = Object.entries(FaiscaAudio.PRESETS).map(([k, v]) => `<option value="preset:${k}" ${selected === 'preset:' + k ? 'selected' : ''}>${v[0]}</option>`).join('');
  const files = sounds.map(f => `<option value="file:${esc(f)}" ${selected === 'file:' + f ? 'selected' : ''}>${esc(f)}</option>`).join('');
  return `<option value="">— sem som —</option><optgroup label="Sons prontos">${presets}</optgroup>${files ? `<optgroup label="Seus sons">${files}</optgroup>` : ''}`;
}
function renderSounds() {
  $('#presets').innerHTML = Object.entries(FaiscaAudio.PRESETS).map(([k, v]) => `<div class="sound"><span>${v[0]}</span><button class="btn sm" onclick="FaiscaAudio.unlock();FaiscaAudio.playSound('preset:${k}')">▶</button></div>`).join('');
  $('#uploads').innerHTML = sounds.length ? sounds.map(f => `<div class="sound"><span title="${esc(f)}">${esc(f)}</span><span class="row tight" style="gap:4px"><button class="btn sm" data-play="${esc(f)}">▶</button><button class="btn sm danger" data-del="${esc(f)}">✕</button></span></div>`).join('') : '<div class="muted">Nenhum som enviado ainda.</div>';
  $$('.sound-select').forEach(s => { const v = s.value; s.innerHTML = soundOptions(v); s.value = v; });
}
$('#uploads').addEventListener('click', async e => {
  const p = e.target.dataset.play, d = e.target.dataset.del;
  if (p) { FaiscaAudio.unlock(); FaiscaAudio.playSound('file:' + p); }
  if (d && confirm(`Apagar "${d}"?`)) { const r = await api('/api/sounds/' + encodeURIComponent(d), undefined, 'DELETE'); sounds = r.sounds; renderSounds(); }
});
$('#upload').addEventListener('change', async e => {
  for (const file of e.target.files) {
    if (file.size > 5 * 1024 * 1024) { toast(`${file.name} passa de 5 MB`); continue; }
    const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
    try { const r = await api('/api/sounds', { name: file.name, data }); sounds = r.sounds; toast('Som enviado ✓'); } catch {}
  }
  e.target.value = '';
  renderSounds();
});

// ---------- Vídeos ----------
function videoOptions(selected) {
  return '<option value="">— sem vídeo —</option>' + videos.map(f => `<option value="${esc(f)}" ${selected === f ? 'selected' : ''}>${esc(f)}</option>`).join('');
}
function videoUrl(file) { return `/videos/${encodeURIComponent(overlayKey)}/${encodeURIComponent(file)}`; }
function renderVideos() {
  $('#video-limits').textContent = `MP4 e WebM · até ${me?.videoMaxMb || 25} MB por arquivo · ${videos.length}/${me?.videoLimit || 12} vídeos. O áudio segue a fonte de áudio selecionada no painel.`;
  $('#video-uploads').innerHTML = videos.length ? videos.map(f => `<div class="video-card">
    <video controls playsinline preload="none" src="${esc(videoUrl(f))}" aria-label="Prévia de ${esc(f)}"></video>
    <div class="row"><span class="video-name" title="${esc(f)}">${esc(f)}</span>
    <button class="btn sm danger" style="flex:0 0 auto" data-video-del="${esc(f)}" aria-label="Apagar ${esc(f)}">✕</button></div>
    <button type="button" class="btn sm primary" style="width:100%;margin-top:10px" data-use-edit="${esc(f)}">Criar regra com este vídeo</button></div>`).join('') : '<div class="muted">Nenhum vídeo enviado ainda.</div>';
  $$('.video-select').forEach(s => { const v = s.value; s.innerHTML = videoOptions(v); s.value = videos.includes(v) ? v : ''; });
  videoFieldsChanged();
}
function videoFieldsChanged() {
  R('edit-options').hidden = R('video-fields').hidden = !R('video').value;
  if (!R('video').value) R('video-behind').checked = false;
}
$('#r-video').addEventListener('change', videoFieldsChanged);
$('#video-upload').addEventListener('change', async e => {
  const input = e.target, files = [...input.files], status = $('#video-upload-status');
  input.disabled = true;
  let uploaded = 0, failures = [];
  try {
    for (const file of files) {
      if (!/\.(mp4|webm)$/i.test(file.name)) { failures.push(file.name + ': use MP4 ou WebM'); continue; }
      if (file.size > (me?.videoMaxMb || 25) * 1024 * 1024) { failures.push(file.name + ': arquivo muito grande'); continue; }
      status.textContent = 'Enviando ' + file.name + '…';
      try {
        const res = await fetch('/api/videos', { method:'POST', headers: { 'Content-Type':'application/octet-stream', 'x-token':TOKEN, 'x-file-name':encodeURIComponent(file.name) }, body:file });
        if (res.status === 401) { logoutLocal(); return; }
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || 'Falha no envio.');
        videos = j.videos; uploaded++;
      } catch (err) { failures.push(file.name + ': ' + err.message); }
    }
  } finally {
    input.value = ''; input.disabled = false;
    renderVideos();
    status.textContent = [uploaded ? uploaded + ' vídeo(s) enviado(s).' : '', ...failures].filter(Boolean).join(' · ');
    if (uploaded) toast('Vídeo enviado ✓');
  }
});
$('#video-uploads').addEventListener('click', async e => {
  const use = e.target.closest('[data-use-edit]')?.dataset.useEdit;
  if (use && videos.includes(use)) {
    $$('#video-uploads video').forEach(v=>v.pause());
    showTab('regras'); if(editRule()===false)return; R('video').value=use; R('sound').value='';
    R('name').value='Edit: '+use.replace(/\.[^.]+$/, ''); videoFieldsChanged(); R('gift').focus(); return;
  }
  const name = e.target.closest('[data-video-del]')?.dataset.videoDel;
  if (!name || !confirm(`Apagar "${name}"? O vídeo será removido das regras que o utilizam.`)) return;
  try {
    const r = await api('/api/videos/' + encodeURIComponent(name), undefined, 'DELETE');
    videos = r.videos;
    for (const rule of cfg.rules) if (rule.video?.file === name) rule.video = null;
    renderVideos(); renderRules(); toast('Vídeo removido.');
  } catch {}
});
function manualMediaAlert() {
  const file = $('#manual-video').value;
  api('/api/alert', { screen:Number($('#manual-screen').value), text:$('#manual-alert').value, sound:$('#manual-sound').value, video:file ? {file,volume:1,maxSeconds:60} : null }).then(() => toast('Alerta enviado ✓')).catch(() => {});
}

// ---------- Vozes ----------
function renderVoices() {}
function testVoice() { toast('Narração temporariamente desativada.'); }
function speakLive() { toast('Narração temporariamente desativada.'); }

// ---------- Regras ----------
const TRIGGER_LABEL = {
  gift: t => `🎁 Presente${t.giftName ? ': ' + t.giftName : ''}${t.minDiamonds > 1 ? ` (${fmt(t.minDiamonds)}+ moedas)` : ''}`,
  follow: () => '❤️ Novo seguidor', share: () => '🔁 Compartilhou', likes: t => `👍 A cada ${t.likesEvery || 100} curtidas`,
  command: t => `⌨️ Comando ${t.command || ''}`, keyword: t => `🔎 Palavra "${t.keyword || ''}"`, chat: () => '💬 Qualquer mensagem',
  subscribe: () => '⭐ Inscrição', join: () => '👋 Entrou na live'
};
const TRIGGER_ICON = { gift: '🎁', follow: '❤️', share: '🔁', likes: '👍', command: '⌨️', keyword: '🔎', chat: '💬', subscribe: '⭐', join: '👋' };
function soundName(src) { if (!src) return ''; if (src.startsWith('preset:')) return FaiscaAudio.PRESETS[src.slice(7)]?.[0] || src; return src.replace(/^file:/, ''); }
function ruleSpeechEnabled(r) {
  return typeof r.ttsEnabled === 'boolean' ? r.ttsEnabled : Boolean(String(r.tts || '').trim());
}
function ruleSpeechChanged() {
  const enabled = R('tts-enabled').checked;
  R('tts').disabled = !enabled;
  R('tts-status').textContent = !enabled
    ? 'Desativado nesta regra. O texto escrito permanece salvo.'
    : 'Texto salvo para uma futura integração. A narração está pausada.';
}
function canAddRule(){
  if(cfg.rules.length>=100){toast('Limite de 100 regras atingido.');return false;}
  if(!premium.active && cfg.rules.length>=7){toast('A partir da 8ª regra, é necessário o Premium.');return false;}
  return true;
}
function renderLimits(){
  if(!cfg)return;
  const count=cfg.rules.length;
  $('#rule-quota').textContent=premium.active?count+' de 100 regras':count+' regras · Grátis até 7. A partir da 8ª, Premium.';
  document.querySelectorAll('[data-new-screen]').forEach(b=>b.textContent=premium.active?'+ Adicionar tela':'+ Adicionar tela · Premium');
}
function renderRules() {
  renderLimits();
  $('#rules').innerHTML = cfg.rules.map(r => {
    const chips = [screenLabel(screenNumber(r.overlay?.screen))];
    if (r.sound?.src) chips.push('🔊 ' + soundName(r.sound.src));
    if (r.video?.file) chips.push('🎬 ' + r.video.file);
    if (r.overlay?.show) chips.push('🖼 alerta');
    if (ruleSpeechEnabled(r)) chips.push('🗣 Fala pausada');
    if (r.keyAction?.enabled !== false && r.keyAction?.keys?.length) chips.push('⌨ '+r.keyAction.keys.map(keyLabel).join(' + '));
    if (r.wheel) chips.push('🎡 roleta');
    if (Number(r.timerAdd)) chips.push(`⏱ ${r.timerAdd > 0 ? '+' : ''}${r.timerAdd}s`);
    if (r.obsScene || r.obsSource) chips.push('🎬 OBS');
    if (r.webhook) chips.push('🔗 webhook');
    if (r.cooldown) chips.push(`⏳ ${r.cooldown}s`);
    return `<div class="rule ${r.enabled ? '' : 'off'}">
      <div class="ico" style="background:${esc(r.overlay?.color || '#262033')}22">${TRIGGER_ICON[r.trigger.type] || '⚡'}</div>
      <div class="info"><b>${esc(r.name)}</b><small class="muted">${esc((TRIGGER_LABEL[r.trigger.type] || (() => r.trigger.type))(r.trigger))}</small><div class="chips">${chips.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div></div>
      <div class="acts">
        <label class="switch" title="Ligar/desligar"><input type="checkbox" ${r.enabled ? 'checked' : ''} data-toggle="${r.id}"></label>
        <button class="btn sm" data-test="${r.id}">▶ Testar</button>
        <button class="btn sm" data-edit="${r.id}">Editar</button>
        <button class="btn sm ghost" data-dup="${r.id}" title="Duplicar">⧉</button>
      </div></div>`;
  }).join('') || '<div class="card muted">Nenhuma regra. Clique em “Nova regra”.</div>';
}
$('#rules').addEventListener('click', e => {
  const t = e.target.closest('[data-test],[data-edit],[data-dup]');
  if (!t) return;
  if (t.dataset.test) requestRuleTest(t.dataset.test);
  if (t.dataset.edit) editRule(t.dataset.edit);
  if (t.dataset.dup) { if(!canAddRule())return; const r = cfg.rules.find(x => x.id === t.dataset.dup); cfg.rules.push({ ...structuredClone(r), id: rid(), name: r.name + ' (cópia)' }); renderRules(); scheduleSave(); }
});
$('#rules').addEventListener('change', e => {
  const id = e.target.dataset.toggle;
  if (!id) return;
  cfg.rules.find(x => x.id === id).enabled = e.target.checked;
  renderRules(); scheduleSave();
});
const rid = () => Math.random().toString(36).slice(2, 12);

let editingId = null;
const R = id => document.getElementById('r-' + id);
const KEY_ROWS = [
  ['Esc', ...Array.from({length:12}, (_,i) => 'F'+(i+1))],
  ['1','2','3','4','5','6','7','8','9','0','-','=','Backspace'],
  ['Tab','Q','W','E','R','T','Y','U','I','O','P','[',']'],
  ['CapsLock','A','S','D','F','G','H','J','K','L','Ç','Enter'],
  ['Shift','Z','X','C','V','B','N','M',',','.','/','ArrowUp'],
  ['Ctrl','Alt','Space','ArrowLeft','ArrowDown','ArrowRight'],
  ['Insert','Delete','Home','End','PageUp','PageDown']
];
const KEY_LABELS = {Space:'Espaço', ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Backspace:'⌫',CapsLock:'Caps',PageUp:'PgUp',PageDown:'PgDn',Insert:'Ins',Delete:'Del'};
const keyLabel = k => KEY_LABELS[k] || k;
let selectedKeys = [], keyPreviewTimer;
const validPanelKeys = new Set(KEY_ROWS.flat());
function renderRuleKeyboard() {
  R('key-fields').hidden = !R('key-enabled').checked;
  $$('#r-keyboard [data-key]').forEach(b => b.setAttribute('aria-pressed', String(selectedKeys.includes(b.dataset.key))));
  R('key-selected').textContent = selectedKeys.length ? 'Selecionadas: '+selectedKeys.map(keyLabel).join(' + ') : 'Nenhuma tecla selecionada';
}
function setupRuleKeyboard(action) {
  clearTimeout(keyPreviewTimer);
  selectedKeys = Array.isArray(action?.keys) ? [...new Set(action.keys.filter(k=>validPanelKeys.has(k)))].slice(0,4) : [];
  R('key-enabled').checked = !!selectedKeys.length && action?.enabled !== false;
  R('key-duration').value = action?.durationMs ?? 100;
  R('keyboard').innerHTML = KEY_ROWS.map(row => '<div class="rule-keyboard-row">'+row.map(k=>'<button type="button" data-key="'+esc(k)+'" aria-label="'+esc(keyLabel(k))+'" aria-pressed="false"'+(k==='Space'?' style="flex:4"': ['Shift','Enter','Backspace','CapsLock','Tab'].includes(k)?' style="flex:1.55"':'')+'>'+esc(keyLabel(k))+'</button>').join('')+'</div>').join('');
  renderRuleKeyboard();
}
function currentKeyAction() {
  if (!R('key-enabled').checked || !selectedKeys.length) return null;
  return {enabled:true, keys:[...selectedKeys], durationMs:Math.max(20,Math.min(5000,Math.round(Number(R('key-duration').value)||100)))};
}
function showKeyPreview(action) {
  if (!action?.keys?.length) return;
  $('#key-action-preview').hidden = false;
  $('#key-action-result').textContent = (action.ruleName ? action.ruleName + ': ' : '') + action.keys.map(keyLabel).join(' + ') + ' · ' + action.durationMs + ' ms (prévia)';
  if ($('#rule-modal').classList.contains('open')) {
    clearTimeout(keyPreviewTimer);
    $$('#r-keyboard [data-key]').forEach(b=>b.classList.toggle('key-preview',action.keys.includes(b.dataset.key)));
    keyPreviewTimer = setTimeout(()=>$$('#r-keyboard [data-key]').forEach(b=>b.classList.remove('key-preview')), Math.max(160, action.durationMs));
  }
}
R('keyboard').addEventListener('click', e => {
  const b=e.target.closest('[data-key]'); if (!b) return;
  const k=b.dataset.key;
  if (selectedKeys.includes(k)) selectedKeys=selectedKeys.filter(x=>x!==k);
  else if (selectedKeys.length<4) selectedKeys.push(k);
  else {toast('Selecione até quatro teclas.');return;}
  renderRuleKeyboard();
});
R('key-enabled').addEventListener('change',renderRuleKeyboard);
R('key-clear').addEventListener('click',()=>{selectedKeys=[];renderRuleKeyboard();});
R('key-test').addEventListener('click',()=>{
  const action=currentKeyAction();
  if (!action) {toast('Selecione pelo menos uma tecla.');return;}
  showKeyPreview(action);toast('Prévia: '+action.keys.map(keyLabel).join(' + ')+' · '+action.durationMs+' ms');
});

function editRule(id) {
  if(!id&&!canAddRule())return false;
  editingId = id || null;
  const r = id ? cfg.rules.find(x => x.id === id) : {
    name: 'Nova regra', enabled: true, trigger: { type: 'gift', giftName: '', minDiamonds: 1 }, sound: { src: 'preset:ding', volume: 1 },
    overlay: { show: true, text: '{nome} enviou {presente}!', image: 'both', duration: 5, color: '#ff7a59', animation: 'pop' }, tts: '', ttsEnabled: false, cooldown: 0
  };
  $('#rule-title').textContent = id ? 'Editar regra' : 'Nova regra';
  R('name').value = r.name; R('enabled').checked = r.enabled !== false;
  R('type').value = r.trigger.type;
  R('gift').value = r.trigger.giftName || ''; R('mindiamonds').value = r.trigger.minDiamonds ?? 0; R('gift-img').innerHTML = gthumb(R('gift').value);
  R('likes').value = r.trigger.likesEvery || 100; R('command').value = r.trigger.command || ''; R('keyword').value = r.trigger.keyword || '';
  R('cooldown').value = r.cooldown || 0; R('minpoints').value = r.minPoints || 0; R('stop').checked = !!r.stop;
  R('sound').innerHTML = soundOptions(r.sound?.src || ''); R('sound').value = r.sound?.src || '';
  R('volume').value = r.sound?.volume ?? 1;
  R('video').innerHTML = videoOptions(r.video?.file || '');
  R('video').value = videos.includes(r.video?.file) ? r.video.file : '';
  R('video-volume').value = r.video?.volume ?? 1;
  R('video-max').value = r.video?.maxSeconds ?? 60;
  videoFieldsChanged();
  const o = r.overlay || {};
  R('screen').value = String(screenNumber(o.screen));
  updateRuleScreenLink();
  R('video-behind').checked = !!R('video').value && o.videoBehind === true;
  R('list-edit').checked = o.listEdit !== false;
  R('show-photo').checked = o.showPhoto !== false && ['both','avatar'].includes(o.image || 'avatar');
  R('show-name').checked = o.showName !== false;
  R('show').checked = !!o.show; R('text').value = o.text || '';
  const img = o.image || 'avatar';
  R('image').value = ['both', 'gift', 'avatar', 'none'].includes(img) ? img : 'custom';
  R('image-url').value = ['both', 'gift', 'avatar', 'none'].includes(img) ? '' : img;
  R('duration').value = o.duration || 5; R('color').value = o.color || '#ff7a59'; R('anim').value = o.animation || 'pop';
  R('tts').value = r.tts || ''; R('tts-enabled').checked = ruleSpeechEnabled(r); ruleSpeechChanged();
  setupRuleKeyboard(r.keyAction);
  R('wheel').checked = !!r.wheel; R('timer').value = r.timerAdd || 0;
  R('obsscene').value = r.obsScene || ''; R('obssource').value = r.obsSource || ''; R('webhook').value = r.webhook || '';
  R('delete').hidden = !id;
  $('#gift-list').innerHTML = gifts.map(g => `<option value="${esc(g.name)}">${esc(g.name)} — ${coinText(g.diamonds)}</option>`).join('');
  ruleTypeChanged(); imageChanged();
  $('#rule-modal').classList.add('open');
}
R('tts-enabled').addEventListener('change', ruleSpeechChanged);
R('gift').addEventListener('input', () => { R('gift-img').innerHTML = gthumb(R('gift').value); });
function ruleTypeChanged() { const t = R('type').value; $$('[data-for]').forEach(el => el.hidden = el.dataset.for !== t); }
function imageChanged() { R('image-url-wrap').hidden = R('image').value !== 'custom'; }
R('image').addEventListener('change', () => {
  imageChanged(); R('show-photo').checked=['avatar','both'].includes(R('image').value);
});
R('show-photo').addEventListener('change', () => {
  if(!R('show-photo').checked && ['both','avatar'].includes(R('image').value)){
    R('image').value=R('image').value==='both'?'gift':'none'; imageChanged();
  } else if(R('show-photo').checked && !['both','avatar'].includes(R('image').value)){
    R('image').value=R('image').value==='gift'?'both':'avatar'; imageChanged();
  }
});
R('type').addEventListener('change', () => {
  if (R('type').value==='follow' && R('text').value==='{nome} enviou {presente}!') R('text').value='{nome} começou a seguir!';
  else if (R('type').value==='gift' && R('text').value==='{nome} começou a seguir!') R('text').value='{nome} enviou {presente}!';
});
function closeRule() { $('#rule-modal').classList.remove('open'); }
$('#rule-modal').addEventListener('click', e => { if (e.target.id === 'rule-modal') closeRule(); });
function saveRule(test) {
  const existing = editingId ? cfg.rules.find(x => x.id === editingId) : null;
  if(!existing&&!canAddRule())return;
  const r = existing || { id: rid() };
  const type = R('type').value;
  if (R('tts-enabled').checked && !R('tts').value.trim()) { toast('Escreva o texto de fala ou desative a voz desta regra.'); R('tts').focus(); return; }
  if (R('key-enabled').checked && !selectedKeys.length) { toast('Selecione pelo menos uma tecla ou desative Simular teclas.'); return; }
  Object.assign(r, {
    keyAction: currentKeyAction(),
    video: R('video').value ? {file:R('video').value, volume:Number(R('video-volume').value), maxSeconds:Math.max(1,Math.min(60,Math.round(Number(R('video-max').value)||60)))} : null,
    name: R('name').value.trim() || 'Regra', enabled: R('enabled').checked,
    trigger: { type, giftName: R('gift').value.trim(), minDiamonds: Number(R('mindiamonds').value) || 0, likesEvery: Number(R('likes').value) || 100, command: R('command').value.trim(), keyword: R('keyword').value.trim() },
    cooldown: Number(R('cooldown').value) || 0, minPoints: Number(R('minpoints').value) || 0, stop: R('stop').checked,
    sound: { src: R('sound').value, volume: Number(R('volume').value) },
    overlay: { screen:screenNumber(R('screen').value), show: R('show').checked, showPhoto:R('show-photo').checked, showName:R('show-name').checked, videoBehind:!!R('video').value && R('video-behind').checked, listEdit:R('list-edit').checked, text: R('text').value, image: R('image').value === 'custom' ? R('image-url').value.trim() : R('image').value, duration: Number(R('duration').value) || 5, color: R('color').value, animation: R('anim').value },
    tts: R('tts').value, ttsEnabled: R('tts-enabled').checked, wheel: R('wheel').checked, timerAdd: Number(R('timer').value) || 0,
    obsScene: R('obsscene').value.trim(), obsSource: R('obssource').value.trim(), webhook: R('webhook').value.trim()
  });
  if (!existing) cfg.rules.push(r);
  closeRule(); renderRules();
  clearTimeout(saveTimer);
  api('/api/config', cfg).then(() => { toast('Regra salva ✓'); if (test) requestRuleTest(r.id); });
}
function requestRuleTest(id) {
  FaiscaAudio.unlock();
  const testId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
  // Apenas um teste iniciado nesta janela pode solicitar mudança de foco no aplicativo.
  document.dispatchEvent(new CustomEvent('faisca:rule-test', { detail: { id, testId } }));
  api('/api/rule/test', {id, testId}).catch(() => {});
}

function deleteRule() {
  if (!editingId || !confirm('Apagar esta regra?')) return;
  cfg.rules = cfg.rules.filter(x => x.id !== editingId);
  closeRule(); renderRules(); scheduleSave();
}

// ---------- Metas ----------
const GOAL_TYPES = { likes: 'Curtidas', follows: 'Seguidores', diamonds: 'Moedas', shares: 'Compartilhamentos', gifts: 'Presentes', messages: 'Mensagens' };
function renderGoals() {
  $('#goals').innerHTML = cfg.goals.map((g, i) => `
    <div class="card" data-goal="${i}">
      <div class="row">
        <div class="field" style="flex:2"><label>Título</label><input type="text" data-gk="title" value="${esc(g.title)}"></div>
        <div class="field"><label>Contar</label><select data-gk="type">${Object.entries(GOAL_TYPES).map(([k, v]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field" style="flex:0 0 130px"><label>Meta</label><input type="number" data-gk="target" value="${g.target}" min="1"></div>
        <div class="field" style="flex:0 0 auto"><label>Cor</label><input type="color" data-gk="color" value="${esc(g.color)}"></div>
      </div>
      <div style="height:14px;background:var(--bg2);border-radius:8px;overflow:hidden;margin-bottom:6px"><div data-gbar style="height:100%;width:0;background:${esc(g.color)};transition:width .4s"></div></div>
      <div class="muted" data-gtxt style="font-size:.88rem;margin-bottom:10px"></div>
      <div class="overlay-link"><input type="text" readonly value="${overlayUrl('metas', { g: g.id })}"><button class="btn sm" data-copy>Copiar link</button><button class="btn sm danger" data-gdel="${i}">Apagar</button></div>
    </div>`).join('') || '<div class="card muted">Nenhuma meta.</div>';
  renderGoalProgress();
}
function renderGoalProgress() {
  if (!cfg) return;
  $$('[data-goal]').forEach(el => {
    const g = cfg.goals[el.dataset.goal]; if (!g) return;
    const v = lastStats[g.type] || 0, pct = Math.min(100, (v / Math.max(1, g.target)) * 100);
    el.querySelector('[data-gbar]').style.width = pct + '%';
    el.querySelector('[data-gtxt]').textContent = `${fmt(v)} de ${fmt(g.target)} (${Math.floor(pct)}%)`;
  });
}
$('#goals').addEventListener('input', e => {
  const card = e.target.closest('[data-goal]'), k = e.target.dataset.gk;
  if (!card || !k) return;
  const g = cfg.goals[card.dataset.goal];
  g[k] = e.target.type === 'number' ? Number(e.target.value) : e.target.value;
  if (k === 'color') card.querySelector('[data-gbar]').style.background = g.color;
  renderGoalProgress(); scheduleSave();
});
$('#goals').addEventListener('click', e => {
  if (e.target.dataset.gdel !== undefined && confirm('Apagar esta meta?')) { cfg.goals.splice(Number(e.target.dataset.gdel), 1); renderGoals(); scheduleSave(); }
});
function addGoal() { cfg.goals.push({ id: rid(), enabled: true, title: 'Nova meta', type: 'likes', target: 1000, color: '#ff7a59' }); renderGoals(); scheduleSave(); }

// ---------- Timer ----------
let timerLocal = { running: false, remaining: 0, at: Date.now() };
function hms(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':'); }
setInterval(() => { const rem = timerLocal.running ? timerLocal.remaining - (Date.now() - timerLocal.at) : timerLocal.remaining; $('#timer-big').textContent = hms(rem); }, 250);
function timerAdd(s) { api('/api/timer/add', { seconds: s }); }

// ---------- Roleta ----------
function renderWheel() {
  $('#wheel-items').innerHTML = cfg.wheel.items.map((it, i) => `
    <div class="list-row" data-wi="${i}">
      <input type="color" data-wk="color" value="${esc(it.color)}">
      <input type="text" data-wk="label" value="${esc(it.label)}" placeholder="Opção">
      <input type="number" data-wk="weight" value="${it.weight ?? 1}" min="0" step="0.5" style="width:74px" title="Peso">
      <button class="btn sm ghost" data-wdel="${i}">✕</button>
    </div>`).join('');
}
$('#wheel-items').addEventListener('input', e => {
  const row = e.target.closest('[data-wi]'), k = e.target.dataset.wk;
  if (!row || !k) return;
  cfg.wheel.items[row.dataset.wi][k] = k === 'weight' ? Number(e.target.value) : e.target.value;
  scheduleSave();
});
$('#wheel-items').addEventListener('click', e => { if (e.target.dataset.wdel !== undefined) { cfg.wheel.items.splice(Number(e.target.dataset.wdel), 1); renderWheel(); scheduleSave(); } });
const WHEEL_COLORS = ['#ff4d6d', '#ffb703', '#06d6a0', '#3a86ff', '#8338ec', '#fb5607', '#ff006e', '#2ec4b6'];
function addWheelItem() { cfg.wheel.items.push({ label: 'Nova opção', color: WHEEL_COLORS[cfg.wheel.items.length % WHEEL_COLORS.length], weight: 1 }); renderWheel(); scheduleSave(); }

// ---------- Pontos ----------
async function loadPoints() {
  const list = await api('/api/points');
  $('#points-table').innerHTML = `<tr><th>#</th><th>Pessoa</th><th>Nível</th><th>Pontos</th></tr>` + (list.map((p, i) => `
    <tr><td>${i + 1}</td><td><img src="${esc(p.avatar || '/img/avatar.svg')}" alt="" onerror="this.src='/img/avatar.svg'">${esc(p.nickname)} <span class="dim">@${esc(p.uniqueId)}</span></td><td>${p.level}</td>
    <td><input type="number" value="${p.points}" style="width:100px;padding:4px 8px" data-pu="${esc(p.uniqueId)}"></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Ninguém pontuou ainda.</td></tr>');
}
$('#points-table').addEventListener('change', e => { const u = e.target.dataset.pu; if (u) api('/api/points/set', { uniqueId: u, points: Number(e.target.value) }).then(() => toast('Pontos atualizados')); });

// ---------- Overlays ----------
function overlayUrl(w, extra = {}) {
  const q = new URLSearchParams({ k: overlayKey, w, ...extra });
  // o jogo Arena tem página própria
  return `${location.origin}/${/^arena/.test(w) ? 'arena' : 'overlay'}?${q}`;
}
const WIDGETS = [
  ['edits', '🎬 Presentes com edit', 'Mostra os presentes das regras ativas com vídeo. Copie este link como uma segunda fonte. A lista muda ao salvar as regras.'],
  ['chat', '💬 Chat', 'As mensagens do chat na tela.'],
  ['metas', '🎯 Todas as metas', 'Barras de progresso das metas ligadas.'],
  ['timer', '⏱️ Timer', 'Contagem regressiva da subathon.'],
  ['roleta', '🎡 Roleta', 'Aparece quando alguém gira a roleta.'],
  ['emojis', '✨ Chuva de emojis', 'Emojis do chat e corações das curtidas.'],
  ['ranking', '🥇 Ranking da live', 'Quem mais mandou presentes só nesta live.'],
  ['pontos', '🏆 Ranking de pontos', 'Os espectadores com mais pontos.'],
  ['topcurtidas', '❤️ Top curtidas', 'Quem mais curtiu, salvo entre as lives.'],
  ['batalha', '⚔️ Batalha de presentes', 'Dois presentes disputam; o primeiro a chegar na meta vence.'],
  ['topmoedas', 'Top moedas', 'Quem mais mandou moedas em presentes, salvo entre as lives.'],
  ['arena', '🥊 Arena (jogo de boxe)', 'O ringue com a luta. Configure na aba Jogos.'],
  ['ultimoapoio', '🎁 Último apoiador', 'Destaque quem enviou o presente mais recente e seu valor em moedas.'],
  ['contador', '📊 Contadores', 'Espectadores, curtidas e moedas.'],
  ['kakashi-painel', '⭐ Kakashi Interativo (painel da Muzi)', 'O painel Kakashi Interativo do Muse, incorporado aqui. Cole o link dele na aba Kakashi sensei.'],
  ['kakashi', '🥷 Kakashi do Faísca (alternativa)', 'Personagem próprio do Faísca que reage à live e responde o chat. Configure na aba Kakashi sensei.'],
  ['audio', '🔊 Só áudio', 'Alternativa global com fila. Não use junto com telas que já têm áudio.']
];
function screenNumber(v) { return /^(?:[1-9][0-9]?|100)$/.test(String(v)) ? Number(v) : 1; }
function screenLabel(n) {
  const name=cfg?.alertScreens?.[n-1];
  return 'Tela '+n+(name?' · '+name:'');
}
function screenExample(n){
  if(editRule()===false)return;
  R('screen').value=String(n);updateRuleScreenLink();
  R('type').value=n===1?'follow':'gift';ruleTypeChanged();
  R('name').value=n===1?'Novo seguidor':'Edit de presente';
  R('text').value=n===1?'{nome} começou a seguir!':'{nome} enviou {presente}!';
  R('image').value=n===1?'avatar':'both';imageChanged();
  if(n===2){
    R('sound').value='';R('gift').value='Rosa';R('gift-img').innerHTML=gthumb('Rosa');
    if(videos.length===1)R('video').value=videos[0];
    videoFieldsChanged();R('video-behind').checked=true;
    toast('Confira o presente e escolha o vídeo do edit.');
  }
}
let screenEditId=null, pickNewScreen=false;
function openScreenEditor(pick,id=null) {
  if(!id&&!premium.active){toast('As telas 1 a 5 são grátis. A partir da 6ª, é necessário o Premium.');return;}
  const names=cfg.alertScreens||Array(5).fill('');
  if(!id && names.length>=100){toast('Limite de 100 telas atingido.');return;}
  screenEditId=id;pickNewScreen=pick;
  $('#screen-title').textContent=id?'Renomear Tela '+id:'Adicionar Tela '+(names.length+1);
  $('#screen-name').value=id?names[id-1]:'';
  $('#screen-feedback').textContent=id?'O link continuará o mesmo.':'A tela terá um link próprio. A regra só muda ao salvar.';
  $('#screen-editor').showModal();
}
$('#screen-form').addEventListener('submit',async e=>{
  e.preventDefault(); const submit=$('#screen-submit');if(submit.disabled)return;
  submit.disabled=true;
  try{
    const result=await api('/api/screens',{id:screenEditId,name:$('#screen-name').value});
    cfg.alertScreens=result.names;renderScreenLinks();renderRules();
    if(pickNewScreen){R('screen').value=String(result.id);updateRuleScreenLink();}
    $('#screen-editor').close();toast(screenLabel(result.id)+' salva');
  }catch(err){$('#screen-feedback').textContent=err.message;}
  finally{submit.disabled=false;}
});
function screenUrl(n) {
  const extra = n === 1 ? {} : {screen:n};
  extra.audio=$('#ov-audio').checked?1:0;
  return overlayUrl('alertas',extra);
}
function updateRuleScreenLink() {
  R('screen-url').value = screenUrl(screenNumber(R('screen').value));
}
R('screen').addEventListener('change',updateRuleScreenLink);
function renderScreenLinks() {
  const screens=Array.from({length:cfg?.alertScreens?.length||5},(_,i)=>i+1);
  const options=screens.map(n=>`<option value="${n}">${esc(screenLabel(n))}</option>`).join('');
  for (const select of [R('screen'),$('#manual-screen')]){
    const current=screenNumber(select.value);select.innerHTML=options;
    select.value=String(screens.includes(current)?current:1);
  }
  $('#screen-links').innerHTML=screens.map(n=>{
    const url=esc(screenUrl(n));
    return `<div class="overlay-link" style="flex-wrap:wrap"><b style="flex:1 1 135px;overflow-wrap:anywhere">${esc(screenLabel(n))}</b><button type="button" class="btn sm ghost" onclick="openScreenEditor(false,${n})" aria-label="Renomear Tela ${n}">Renomear</button><input aria-label="Link da Tela ${n}" type="text" readonly value="${url}" style="min-width:0;flex:1 1 135px"><button class="btn sm" type="button" data-copy aria-label="Copiar link da Tela ${n}">Copiar</button><a class="btn sm" href="${url}" target="_blank" rel="noopener" aria-label="Abrir Tela ${n}">Abrir</a></div>`;
  }).join('');
  updateRuleScreenLink();
}
function renderKakashiLinks() {
  const link = $('#kk-link'); if (!link) return;
  link.value = overlayUrl('kakashi');
  $('#kk-link-open').href = link.value;
  const vila = $('#kk-link-vila');
  vila.value = overlayUrl('kakashi', { bg: 'vila' });
  $('#kk-link-vila-open').href = vila.value;
  renderKakashiPainel();
}
// ---------- Kakashi Interativo (painel da Muzi incorporado) ----------
// Link conhecido do painel, só como sugestão editável: ele pode precisar
// sincronizar pelo compartilhar no Muse e colar o link atual.
const KK_PAINEL_LINK_CONHECIDO = 'https://muse.ai/s/naruto-interativo-da-live-gp77xsxlxfxdxed4/HSHUvhDEK4A7YdHcEIpLZzayJXgeVJWN6oWFwj87_mA';
function kkPainelDireto(url, modo) {
  try {
    const u = new URL(String(url || '').trim());
    if (u.protocol !== 'https:') return '';
    u.searchParams.delete('overlay'); u.searchParams.delete('palco');
    u.searchParams.set(modo === 'palco' ? 'palco' : 'overlay', '1');
    return u.toString();
  } catch { return ''; }
}
let kkPainelPreviaSrc = '';
function renderKakashiPainel() {
  const input = $('#kk-painel-url'); if (!input) return;
  const salvo = cfg?.kakashi?.panelUrl || '';
  if (document.activeElement !== input) input.value = salvo;
  const overlay = overlayUrl('kakashi-painel');
  const palco = overlayUrl('kakashi-painel', { modo: 'palco' });
  $('#kk-painel-link-overlay').value = overlay;
  $('#kk-painel-link-overlay-open').href = overlay;
  $('#kk-painel-link-palco').value = palco;
  $('#kk-painel-link-palco-open').href = palco;
  $('#kk-painel-direto-overlay').value = kkPainelDireto(salvo, 'overlay');
  $('#kk-painel-direto-palco').value = kkPainelDireto(salvo, 'palco');
  const previa = $('#kk-painel-previa'), aviso = $('#kk-painel-previa-aviso');
  const src = kkPainelDireto(salvo, 'palco');
  if (src) {
    if (kkPainelPreviaSrc !== src) { kkPainelPreviaSrc = src; previa.src = src; }
    previa.hidden = false;
    aviso.textContent = 'Se o Kakashi aparecer aqui embaixo, está tudo certo: copie o link de overlay ou de palco pra live. Se ficar em branco, abra o link direto (logo abaixo) como fonte no OBS/LIVE Studio.';
  } else {
    kkPainelPreviaSrc = ''; previa.removeAttribute('src'); previa.hidden = true;
    aviso.textContent = '⚠️ Nenhum link salvo ainda: cole o link público do painel aqui em cima e clique em Salvar. Sem ele, o overlay do Kakashi Interativo fica vazio na live.';
  }
  const st = $('#kk-painel-status');
  if (st && !st.dataset.tocado) st.textContent = salvo
    ? '✅ Link do painel salvo. O overlay e o palco acima já mostram esse painel.'
    : 'Ainda sem link salvo. Você pode colar o link atual do compartilhar ou preencher com o link conhecido e conferir.';
}
function kkPainelExemplo() {
  const input = $('#kk-painel-url'); if (!input) return;
  input.value = KK_PAINEL_LINK_CONHECIDO;
  const st = $('#kk-painel-status');
  st.dataset.tocado = '1';
  st.textContent = 'Link conhecido preenchido como exemplo. Confira se ele é o link atual (sincronize pelo compartilhar no Muse se mudou o painel) e clique em Salvar link do painel.';
  input.focus();
}
async function kkPainelVerificar(url) {
  const st = $('#kk-painel-status'); if (!st || !url) return;
  try {
    const r = await api('/api/kakashi/painel/verificar', { url });
    st.dataset.tocado = '1';
    st.textContent = (r.incorporavel === true ? '✅ ' : r.incorporavel === false ? '⚠️ ' : 'ℹ️ ') + r.motivo;
  } catch {}
}
async function kkPainelSalvar() {
  const input = $('#kk-painel-url'); if (!input) return;
  const url = input.value.trim();
  if (url && !kkPainelDireto(url, 'palco')) { toast('Link inválido: cole o link público do painel, começando com https://'); input.focus(); return; }
  try {
    const r = await api('/api/kakashi/painel', { url });
    cfg.kakashi = { ...(cfg.kakashi || {}), panelUrl: r.panelUrl };
    const st = $('#kk-painel-status'); if (st) delete st.dataset.tocado;
    renderKakashiPainel();
    toast(r.panelUrl ? 'Link do painel salvo ✓' : 'Link do painel removido');
    if (r.panelUrl) kkPainelVerificar(r.panelUrl);
  } catch (e) { toast(e.message); }
}
async function kakashiTest(kind) {
  FaiscaAudio.unlock();
  try { await api('/api/kakashi/test', { kind }); toast('Reação do Kakashi disparada 🥷'); }
  catch (e) { toast(e.message); }
}
// ---------- Conectar a Muzi ----------
let kkMuzi = null;
function kkMuziHora(t) { return t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''; }
function renderKkMuzi(st) {
  if (st) kkMuzi = st;
  const box = $('#kk-muzi-status'); if (!box || !kkMuzi) return;
  const st2 = kkMuzi;
  $('#kk-muzi-dot').textContent = st2.conectada ? '🟢' : st2.configurada ? '🟡' : '⚪';
  box.textContent = st2.conectada ? 'Muzi conectada'
    : st2.configurada ? 'Código gerado — aguardando a Muzi conectar' : 'Muzi desconectada';
  const det = [];
  if (st2.ultimaVez) det.push('Último sinal da Muzi às ' + kkMuziHora(st2.ultimaVez) + '.');
  if (st2.ultimaFala) det.push('Última fala dela às ' + kkMuziHora(st2.ultimaFala.em) + ': “' + st2.ultimaFala.texto + '”');
  $('#kk-muzi-detalhe').textContent = det.join(' ');
  $('#kk-muzi-conectar').textContent = st2.configurada ? 'Gerar novo código' : 'Conectar a Muzi';
  $('#kk-muzi-desconectar').hidden = !st2.configurada || st2.origem === 'ambiente';
}
async function kkMuziStatus() {
  try { renderKkMuzi(await api('/api/kakashi/ponte/status')); } catch {}
}
async function kkMuziConectar() {
  try {
    const r = await api('/api/kakashi/ponte/conectar', {});
    $('#kk-muzi-codigo-input').value = r.codigo;
    $('#kk-muzi-codigo').hidden = false;
    renderKkMuzi(r.status);
    toast('Código gerado! Copie e mande pra Muzi no chat 🤝');
  } catch (e) { toast(e.message); }
}
async function kkMuziDesconectar() {
  if (!confirm('Desconectar a Muzi? O código atual para de funcionar na hora e o Kakashi volta pras falas prontas.')) return;
  try {
    const r = await api('/api/kakashi/ponte/desconectar', {});
    $('#kk-muzi-codigo').hidden = true;
    $('#kk-muzi-codigo-input').value = '';
    renderKkMuzi(r.status);
    toast('Muzi desconectada');
  } catch (e) { toast(e.message); }
}
setInterval(() => { if ($('#tab-kakashi')?.classList.contains('active')) kkMuziStatus(); }, 5000);
function renderOverlays() {
  renderKakashiLinks();
  renderScreenLinks();
  $('#overlay-list').innerHTML = WIDGETS.map(([w, title, desc]) => {
    const url = overlayUrl(w);
    return `<div class="card"><h3>${w === 'topmoedas' ? '<i class="coin-icon" aria-hidden="true"></i> ' : ''}${title}</h3><p class="muted" style="font-size:.9rem">${desc}</p>
      <div class="overlay-link" style="margin-bottom:10px"><input type="text" readonly value="${esc(url)}"><button class="btn sm" data-copy>Copiar</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir</a></div>
      ${w !== 'audio' ? `<div class="wpreview"><iframe loading="lazy" data-preview="${w}" title="Prévia ${esc(title)}"></iframe></div>` : ''}</div>`;
  }).join('');
  refreshPreviews();
}
$('#ov-audio').addEventListener('change', renderOverlays);
document.addEventListener('click', e => {
  const b=e.target.closest('[data-copy]');if(!b)return;
  const input=b.dataset.copy?document.getElementById(b.dataset.copy):b.parentElement.querySelector('input');
  if(!input)return;
  const done=()=>{markOnb('copy');toast('Link copiado ✓');};
  const fallback=()=>{input.select();try{if(document.execCommand('copy'))return done();}catch{}toast('Link selecionado. Pressione Ctrl+C.');};
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(input.value).then(done,fallback);else fallback();
});
function refreshPreviews() {
  $$('.tab:not(.active) iframe[data-preview][src]').forEach(f => { f.removeAttribute('src'); delete f.dataset.src; });
  $$('.tab.active iframe[data-preview]').forEach(f => {
    const want = overlayUrl(f.dataset.preview, { preview: 1 });
    if (f.dataset.src !== want) { f.dataset.src = want; f.src = want; }
    const box = f.parentElement;
    f.style.transform = `scale(${box.clientWidth / 1280})`;
  });
}
window.addEventListener('resize', refreshPreviews);

// ---------- OBS (roda no navegador, falando com o OBS deste computador) ----------
let obs = null, obsReady = false;
async function obsClient() {
  if (!cfg.obs.enabled) throw new Error('Controle do OBS desligado');
  if (obs && obsReady) return obs;
  obs = new OBSWebSocket();
  obs.on('ConnectionClosed', () => { obsReady = false; });
  await obs.connect(cfg.obs.url, cfg.obs.password || undefined);
  obsReady = true;
  return obs;
}
async function obsTest() {
  const out = $('#obs-result');
  out.textContent = 'Conectando…';
  try {
    obsReady = false;
    const o = await obsClient();
    const { scenes } = await o.call('GetSceneList');
    const names = scenes.map(s => s.sceneName).reverse();
    $('#obs-scenes').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
    out.textContent = `Conectado ✓ Cenas: ${names.join(', ')}`;
  } catch (e) { out.textContent = 'Não conectou: ' + (e.message || e) + '. O OBS está aberto com o WebSocket ligado?'; }
}
async function obsAction({ scene, source, seconds }) {
  if (!cfg.obs.enabled || !$('#obs-main').checked) return;
  try {
    const o = await obsClient();
    if (scene) await o.call('SetCurrentProgramScene', { sceneName: scene });
    if (source) {
      const { currentProgramSceneName: sceneName } = await o.call('GetCurrentProgramScene');
      const { sceneItemId } = await o.call('GetSceneItemId', { sceneName, sourceName: source });
      await o.call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: true });
      setTimeout(() => o.call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: false }).catch(() => {}), (seconds || 5) * 1000);
    }
  } catch (e) { addLog({ t: Date.now(), kind: 'erro', text: 'OBS: ' + (e.message || e) }); }
}

// ---------- Conta ----------
let account = { hasPassword: true, google: null, googleReady: false };
async function changePw() {
  await api('/api/password', { current: $('#pw-cur').value, next: $('#pw-new').value });
  $('#pw-cur').value = $('#pw-new').value = '';
  toast(account.hasPassword ? 'Senha trocada ✓' : 'Senha criada ✓');
  account.hasPassword = true; renderAccount();
}
// Conta: senha e Google
function renderAccount() {
  const a = account;
  $('#pw-hint').hidden = a.hasPassword;
  $('#pw-cur-f').hidden = !a.hasPassword;
  $('#pw-btn').textContent = a.hasPassword ? 'Trocar senha' : 'Criar senha';
  $('#del-pw-l').textContent = a.hasPassword ? 'Sua senha' : 'Digite seu usuário pra confirmar';
  $('#del-pw').type = a.hasPassword ? 'password' : 'text';
  $('#acc-google').hidden = !a.googleReady && !a.google;
  $('#acc-google-txt').textContent = a.google ? `Conta Google ligada: ${a.google.email}. Você pode entrar com ela.` : 'Ligue sua conta Google pra entrar com um clique.';
  $('#acc-google-link').hidden = !!a.google || !a.googleReady;
  $('#acc-google-unlink').hidden = !a.google;
}
async function googleLink() { const r = await api('/api/google/link-start', {}); location.assign(r.url); }
async function googleUnlink() {
  if (!confirm('Desligar sua conta Google? Depois você entra só com usuário e senha.')) return;
  await api('/api/google/unlink', {}); account.google = null; renderAccount(); toast('Google desligado');
}
async function resetOverlayKey() {
  if (!confirm('Gerar links novos? Você vai precisar trocar os links no LIVE Studio/OBS.')) return;
  const r = await api('/api/overlay-key/reset', {});
  overlayKey = r.overlayKey; FaiscaAudio.setSoundBase(`/sons/${overlayKey}/`); FaiscaAudio.setVideoBase(`/videos/${overlayKey}/`);
  renderOverlays(); renderGoals(); renderVideos(); toast('Links novos gerados');
}

// ---------- Socket ----------
const socket = io({ auth: { token: TOKEN } });
socket.on('authError', logoutLocal);
socket.on('screens',names=>{if(cfg && Array.isArray(names)){cfg.alertScreens=names;renderScreenLinks();renderRules();}});
socket.on('conn', renderConn);
socket.on('stats', renderStats);
socket.on('event', addFeed);
socket.on('log', addLog);
socket.on('gifts', g => { gifts = g; renderSimGifts(); renderGiftGallery(); renderBattleTab(); if (cfg && cfg.arena) $$('[data-ar-i]').forEach(row => { const t = row.querySelector('[data-ar-thumb]'); if (t) t.innerHTML = gthumb(row.querySelector('[data-ar-k=gift]').value); }); });
socket.on('timer', t => { timerLocal = { running: t.running, remaining: t.remaining, at: Date.now() }; });


socket.on('obsAction', obsAction);
socket.on('keyActionPreview', showKeyPreview);
socket.on('config', c => {
  // Outra aba mudou a configuração: atualiza se não estamos editando agora
  if (saveTimer && Date.now() < (window._lastEdit || 0) + 1500) return;
  if (JSON.stringify(c) === JSON.stringify(cfg)) return;
  cfg = c; renderAll();
});
document.addEventListener('input', () => { window._lastEdit = Date.now(); });

// Foto oficial de um presente pelo nome (vazio se ainda não chegou em nenhuma live)
// Acha o presente por qualquer nome dele (português ou inglês) ou pelo id
const gnorm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function findGift(name, id) {
  if (id) { const byId = gifts.find(x => String(x.id) === String(id)); if (byId) return byId; }
  const n = gnorm(String(name || '').split(',')[0]); if (!n) return null;
  return gifts.find(x => gnorm(x.name) === n || (x.names || []).some(y => gnorm(y) === n)) || null;
}
function giftImg(name) { const g = findGift(name); return g && g.image ? g.image : ''; }
function gthumb(name) { const u = giftImg(name); return u ? `<img class="gthumb" src="${esc(u)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''; }
function renderSimGifts() {
  const cur = $('#sim-gift').value;
  $('#sim-gift').innerHTML = gifts.map(g => `<option value="${esc(g.name)}">${esc(g.name)} (${coinText(g.diamonds)})</option>`).join('');
  if (cur && gifts.some(g => g.name === cur)) $('#sim-gift').value = cur;
  $('#sim-gift-img').innerHTML = gthumb($('#sim-gift').value);
}
$('#sim-gift').addEventListener('change', () => { $('#sim-gift-img').innerHTML = gthumb($('#sim-gift').value); });
let giftFetchInfo = null;
function renderGiftAdmin() {
  const box = $('#gift-admin'); if (!box) return;
  box.hidden = !giftFetchInfo; if (!giftFetchInfo) return;
  const f = giftFetchInfo, when = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  $('#gift-admin-msg').textContent = `Só você vê isto (administrador). ${f.catalog} presentes com foto no site. `
    + (f.lastOk ? `Última lista completa do TikTok: ${when(f.lastOk)}.` : f.error ? `A busca da lista completa falhou: ${f.error}` : 'A lista completa ainda não foi buscada: ela vem quando você conecta numa live.');
}
$('#gift-fetch').addEventListener('click', async () => {
  const b = $('#gift-fetch'); b.disabled = true; $('#gift-admin-msg').textContent = 'Buscando a lista no TikTok…';
  try { giftFetchInfo = await api('/api/presentes/buscar', {}); renderGiftAdmin(); }
  catch (e) { $('#gift-admin-msg').textContent = e.message; }
  b.disabled = false;
});
socket.on('giftFetch', f => { giftFetchInfo = f; renderGiftAdmin(); });
function renderGiftGallery() {
  renderGiftAdmin();
  const list = gifts.filter(g => g.image);
  $('#gift-gallery').innerHTML = list.length
    ? list.map(g => `<button type="button" data-gallery-gift="${esc(g.name)}" title="Criar regra para ${esc(g.name)}"><img src="${esc(g.image)}" alt="" referrerpolicy="no-referrer"><span>${esc(g.name)}</span>${giftPrice(g.diamonds)}</button>`).join('')
    : '<div class="empty">Nenhum presente ainda. Conecte a sua live: cada presente que alguém mandar entra aqui com a foto oficial do TikTok.</div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-gallery-gift]'); if (!b) return;
  const name = b.dataset.galleryGift;
  if(editRule()===false)return; R('name').value = 'Presente: ' + name; R('gift').value = name; R('mindiamonds').value = 1;
  R('text').value = '{nome} enviou {quantidade}x {presente}!'; R('gift-img').innerHTML = gthumb(name);
});

function renderAll() {
  bindFields();
  FaiscaAudio.setTts(cfg.tts);
  renderRules(); renderGoals(); renderWheel(); renderSounds(); renderVideos(); renderVoices(); renderOverlays(); renderRanks(); renderBattleTab(); renderArenaTab(); renderGiftGallery();
  renderOnb();
}

// Atalhos para o HTML
window.simGift = $('#sim-gift'); window.simCount = $('#sim-count'); window.simChat = $('#sim-chat');
window.manualAlert = $('#manual-alert'); window.manualSound = $('#manual-sound'); window.ttsTest = $('#tts-test');
window.rSound = R('sound'); window.rVolume = R('volume');

// ---------- Início ----------
(async function init() {
  me = await api('/api/me');
  if (me.account) account = me.account; cfg = me.config; gifts = me.gifts; giftFetchInfo = me.giftFetch || null; sounds = me.sounds; videos = me.videos || []; overlayKey = me.overlayKey;
  FaiscaAudio.setSoundBase(`/sons/${overlayKey}/`); FaiscaAudio.setVideoBase(`/videos/${overlayKey}/`);
  $('#me-login').textContent = me.login;
  if (me.siteKey) $('#euler-hint').textContent = 'O site já tem uma chave. Só coloque a sua se quiser usar a sua própria.';
  renderConn(me.conn); renderStats(me.stats); renderSimGifts();
  timerLocal = { running: me.timer.running, remaining: me.timer.remaining, at: Date.now() };
  me.log.forEach(addLog);
  renderAll(); renderKkMuzi(me.kakashiBridge);
  battleState = me.battle; renderBattleLive();
  premium = me.premium; PLANS = me.plans || {}; paymentsReady = !!me.paymentsReady; renderPremium(); handlePaymentReturn(); renderAccount();
  if (premium.admin) loadAdminUi();
  me_login = me.login || '';
  { let ref = me.referredBy || ''; try { ref = ref || localStorage.getItem('faisca_ref') || ''; } catch {} if (ref && !$('#pm-code').value) { $('#pm-code').value = ref; applyCode(true); } }
  const afBtn = document.querySelector('.nav button[data-tab="afiliados"]'); if (afBtn) afBtn.hidden = !me.affiliateOpen;
  const gq = new URLSearchParams(location.search).get('google');
  if (gq) { toast(gq === 'ligado' ? 'Conta Google ligada ✓' : 'Essa conta Google já está ligada em outra conta do Faísca.'); history.replaceState(null, '', location.pathname); }
  ARENA_FX = me.arenaEffects || {}; ARENA_PRESETS = me.arenaPresets || {}; arenaState = me.arena; renderArenaTab();
  showTab(store.get('faisca_tab', 'inicio'));

})();

// ---------- Top curtidas / Top moedas ----------
const RANK_UNIT = { likes: 'curtidas', coins: 'moedas' };
function renderRanks() {
  for (const k of ['likes', 'coins']) {
    const link = document.querySelector(`[data-rank-link="${k}"]`);
    if (link) link.value = overlayUrl(k === 'likes' ? 'topcurtidas' : 'topmoedas');
  }
  renderRankTables();
}
function renderRankTables() {
  const R = lastStats.ranks; if (!R) return;
  for (const k of ['likes', 'coins']) {
    const r = R[k], tb = document.querySelector(`[data-rank-table="${k}"]`); if (!r || !tb) continue;
    document.querySelector(`[data-rank-total="${k}"]`).textContent = fmt(r.total);
    const since = document.querySelector(`[data-rank-since="${k}"]`);
    if (since && r.since) since.textContent = 'Contando desde ' + new Date(r.since).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    tb.innerHTML = `<tr><th>#</th><th>Pessoa</th><th>${RANK_UNIT[k][0].toUpperCase() + RANK_UNIT[k].slice(1)}</th></tr>` + (r.top.map((v, i) => `<tr><td>${i === 0 ? '👑' : i + 1}</td><td><img src="${esc(v.avatar || '/img/avatar.svg')}" alt="" referrerpolicy="no-referrer" onerror="this.src='/img/avatar.svg'">${esc(v.nickname)} <span class="dim">@${esc(v.uniqueId || '')}</span></td><td${k === 'coins' ? ' class="coin-value"' : ''}>${fmt(v.value)}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">Ninguém ainda. Quando alguém ${k === 'likes' ? 'curtir' : 'mandar presente'} na sua live, aparece aqui.</td></tr>`);
  }
}
async function resetRank(k) {
  if (!confirm(`Zerar o ranking de ${RANK_UNIT[k]}? Todo mundo volta pra zero.`)) return;
  await api(`/api/ranks/${k}/reset`, {}); toast('Ranking zerado');
}
socket.on('stats', () => renderRankTables());

// ---------- Primeiros passos ----------
const ONB = [
  ['user', 'Coloque seu @ do TikTok', 'Fica no topo da aba Início.', null],
  ['sim', 'Teste um alerta', 'Mande um presente de mentira pelo simulador.', ['Testar agora', () => sim('gift', { count: 3 })]],
  ['copy', 'Coloque um overlay na live', 'Copie um link na aba Overlays e adicione no LIVE Studio ou no OBS.', ['Ver overlays', () => showTab('overlays')]],
  ['live', 'Conecte na sua live', 'Entre ao vivo e clique em Conectar.', null]
];
function onbDone(k) { return k === 'user' ? !!(cfg && cfg.username) : !!store.get('faisca_onb_' + k, false); }
function markOnb(k) { if (!store.get('faisca_onb_' + k, false)) { store.set('faisca_onb_' + k, true); renderOnb(); } }
function hideOnb() { store.set('faisca_onb_hide', true); renderOnb(); }
function renderOnb() {
  const box = $('#onb'); if (!box || !cfg) return;
  const done = ONB.filter(([k]) => onbDone(k)).length;
  box.hidden = store.get('faisca_onb_hide', false) || done === ONB.length;
  $('#onb-prog').textContent = `${done} de ${ONB.length}`;
  $('#onb-bar').style.width = (done / ONB.length * 100) + '%';
  $('#onb-list').innerHTML = ONB.map(([k, t, d, act], i) => `<li class="${onbDone(k) ? 'done' : ''}"><span class="ck">${onbDone(k) ? '✓' : i + 1}</span><div><b>${t}</b><small>${d}</small>${act && !onbDone(k) ? `<br><button class="link" data-onb="${k}">${act[0]}</button>` : ''}</div></li>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-onb]'); if (b) ONB.find(x => x[0] === b.dataset.onb)[3][1](); });
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.bind === 'username') renderOnb(); });

// ---------- Excluir conta ----------
async function deleteAccount() {
  const pw = $('#del-pw').value;
  if (!pw) { toast(account.hasPassword ? 'Digite sua senha para excluir a conta' : 'Digite seu usuário para excluir a conta'); return; }
  if (!confirm('Excluir sua conta de vez? Isso apaga tudo e não dá pra desfazer.')) return;
  try { await api('/api/account/delete', { password: pw }); } catch { return; }
  try { localStorage.removeItem('faisca_token'); } catch {}
  location.replace('/');
}

// ---------- Batalha de presentes ----------
// Presentes com a foto oficial do TikTok primeiro; os que ainda não têm foto aparecem só com o nome
let battleState = null;
// Só presentes com a foto oficial do TikTok
function btGiftList() {
  return gifts.filter(g => g.image).map(g => ({ name: g.name, names: g.names || [g.name], id: g.id, image: g.image, coins: g.diamonds }));
}
function renderBattleTab() {
  if (!cfg || !cfg.battle || !$('#tab-batalha')) return;
  const list = btGiftList();
  $('#bt-names').innerHTML = list.map(g => `<option value="${esc(g.name)}">`).join('');
  for (const k of ['a', 'b']) {
    const S = cfg.battle[k] || {}, chosenGift = findGift(S.name, S.giftId);
    const box = document.querySelector(`[data-bt-pick="${k}"]`);
    if (!list.length) { box.innerHTML = '<div class="empty">Nenhum presente com foto ainda. Conecte numa live: a lista completa do TikTok é buscada nessa hora, e cada presente que chegar também entra aqui.</div>'; }
    else box.innerHTML = list.map(g => `<button type="button" class="${chosenGift && String(chosenGift.id) === String(g.id) ? 'on' : ''}" data-bt-side="${k}" data-gname="${esc(g.name)}" title="${esc(g.name)}">${g.image ? `<img src="${esc(g.image)}" alt="" referrerpolicy="no-referrer">` : ''}<span>${esc(g.name)}</span>${g.coins != null ? giftPrice(g.coins) : ''}</button>`).join('');
    const snd = document.querySelector(`[data-bt-sound="${k}"]`); snd.innerHTML = soundOptions(S.winSound || ''); snd.value = S.winSound || '';
    const rs = document.querySelector(`[data-bt-rule="${k}"]`);
    rs.innerHTML = '<option value="">— nenhuma —</option>' + cfg.rules.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
    rs.value = S.ruleId || '';
  }
  const link = $('#bt-link'); if (link) link.value = overlayUrl('batalha');
  renderBattleLive();
}
function renderBattleLive() {
  const st = battleState; if (!st || !cfg || !$('#bt-va')) return;
  const L = k => cfg.battle[k].label || cfg.battle[k].name || k.toUpperCase();
  $('#bt-la').textContent = L('a'); $('#bt-lb').textContent = L('b');
  $('#bt-va').textContent = fmt(st.a); $('#bt-vb').textContent = fmt(st.b);
  $('#bt-va').style.color = cfg.battle.a.color; $('#bt-vb').style.color = cfg.battle.b.color;
  $('#bt-round').textContent = `Rodada ${st.round} · placar ${st.winsA} × ${st.winsB}`;
  $('#bt-status').textContent = st.winner ? `${L(st.winner)} venceu esta rodada!` : `Meta: ${fmt(st.goal)}`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-bt-side][data-gname]'); if (!b) return;
  const k = b.dataset.btSide, g = btGiftList().find(x => x.name === b.dataset.gname); if (!g) return;
  const S = cfg.battle[k];
  const oldLabel = S.label, oldName = S.name;
  S.name = g.name; S.giftId = g.id || ''; S.coins = g.coins || 0;
  if (!oldLabel || oldLabel === oldName) S.label = g.name;
  bindFields(); renderBattleTab(); scheduleSave();
  toast(`Lado ${k.toUpperCase()}: ${g.name}`);
});
document.addEventListener('input', e => {
  const bind = (e.target.dataset && e.target.dataset.bind) || '';
  const m = /^battle\.([ab])\.name$/.exec(bind);
  if (m) { cfg.battle[m[1]].giftId = ''; cfg.battle[m[1]].coins = 0; } // nome digitado à mão: esquece o presente escolhido antes
  if (/^battle\./.test(bind)) renderBattleLive();
});
function btAdd(side, count) { FaiscaAudio.unlock(); api('/api/battle/add', { side, count }); markOnb('sim'); }
socket.on('battle', b => { battleState = b; renderBattleLive(); });

// ---------- Jogos: Arena (boxe) ----------
let arenaState = null, ARENA_FX = {}, ARENA_PRESETS = {};
const ARENA_WIDGETS = [['arena', 'Ringue', 'A luta em si. Coloque em tela cheia.'], ['arena-powerups', 'Power-ups', 'Mostra qual presente faz o quê. A linha pula quando é usada.'], ['arena-campeoes', 'Campeões', 'Quem mais venceu lutas na sua live.'], ['arena-proximo', 'Agora / próximo', 'Quem está lutando e quem é o próximo da fila.']];
function renderArenaTab() {
  if (!cfg || !cfg.arena || !$('#tab-jogos')) return;
  const A = cfg.arena;
  $('#ar-presets').innerHTML = Object.entries(ARENA_PRESETS).map(([k, p]) => `<button class="btn sm" data-ar-preset="${k}">${esc(p.name)}</button>`).join('');
  $('#ar-pu').innerHTML = (A.powerups || []).map((p, i) => `<div class="list-row" data-ar-i="${i}">
      <span class="thumb-slot" data-ar-thumb>${gthumb(p.gift)}</span><input type="text" data-ar-k="gift" value="${esc(p.gift)}" list="bt-names" placeholder="Presente">
      <span class="muted">→</span>
      <select data-ar-k="effect">${Object.entries(ARENA_FX).map(([k, e]) => `<option value="${k}" ${p.effect === k ? 'selected' : ''}>${e.emoji} ${esc(e.name)}</option>`).join('')}</select>
      <button class="btn sm" data-ar-test="${esc(p.effect)}" title="Testar">▶</button>
      <button class="btn sm ghost" data-ar-del="${i}" title="Tirar">✕</button></div>`).join('') || '<p class="muted">Nenhum power-up. Escolha uma sugestão acima ou adicione um.</p>';
  $('#ar-fx-help').innerHTML = Object.values(ARENA_FX).map(e => `<span class="chip">${e.emoji} ${esc(e.name)}: ${esc(e.desc)}</span>`).join(' ');
  $('#ar-widgets').innerHTML = ARENA_WIDGETS.map(([w, t, d]) => `<div class="card"><h3>${t}</h3><p class="muted" style="font-size:.9rem">${d}</p>
      <div class="overlay-link" style="margin-bottom:10px"><input type="text" readonly value="${esc(overlayUrl(w))}"><button class="btn sm" data-copy>Copiar</button><a class="btn sm" href="${esc(overlayUrl(w))}" target="_blank" rel="noopener">Abrir</a></div>
      <div class="wpreview"><iframe loading="lazy" data-preview="${w}" title="Prévia ${esc(t)}"></iframe></div></div>`).join('');
  refreshPreviews();
  renderArenaLive();
}
function renderArenaLive() {
  const s = arenaState; if (!s || !$('#ar-live')) return;
  const PH = { idle: 'Ringue vazio', waiting: 'Esperando um desafiante', intro: 'Apresentando os lutadores', fight: `Lutando, round ${s.round} de ${s.rounds}`, break: 'Intervalo entre rounds', ko: 'Nocaute!', result: 'Fim da luta' };
  const f = s.f.map((x, i) => x ? `<b style="color:${i ? '#3D8BFF' : '#FF3D5A'}">${esc(x.nickname)}</b> <span class="muted">${x.hp} de vida</span>` : '<span class="muted">vazio</span>');
  $('#ar-live').innerHTML = `<div style="font-weight:700;margin-bottom:6px">${PH[s.phase] || s.phase}</div><div>${f[0]} &nbsp;×&nbsp; ${f[1]}</div><div class="muted" style="margin-top:6px">Na fila: ${s.queueSize}${s.queue.length ? ' (' + s.queue.map(q => esc(q.nickname)).join(', ') + ')' : ''} · Torcida: ${s.votes[0]} × ${s.votes[1]}</div>`;
  $('#ar-champs').innerHTML = `<tr><th>#</th><th>Lutador</th><th>Vitórias</th><th>Melhor sequência</th></tr>` + (s.champions.map((c, i) => `<tr><td>${i === 0 ? '👑' : i + 1}</td><td><img src="${esc(c.avatar || '/img/avatar.svg')}" alt="" referrerpolicy="no-referrer" onerror="this.src='/img/avatar.svg'">${esc(c.nickname)}</td><td>${c.wins}</td><td>${c.best || 0}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Ninguém venceu ainda.</td></tr>');
}
function arena(action, body = {}) { FaiscaAudio.unlock(); return api('/api/arena/' + action, body); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ar-preset],[data-ar-del],[data-ar-test],#ar-add'); if (!t || !cfg) return;
  if (t.dataset.arPreset) { cfg.arena.powerups = ARENA_PRESETS[t.dataset.arPreset].powerups.map(([gift, effect]) => ({ gift, effect })); renderArenaTab(); scheduleSave(); toast('Power-ups trocados: ' + ARENA_PRESETS[t.dataset.arPreset].name); }
  else if (t.dataset.arDel !== undefined) { cfg.arena.powerups.splice(Number(t.dataset.arDel), 1); renderArenaTab(); scheduleSave(); }
  else if (t.dataset.arTest) arena('power', { effect: t.dataset.arTest });
  else if (t.id === 'ar-add') { cfg.arena.powerups.push({ gift: '', effect: 'heal' }); renderArenaTab(); }
});
document.addEventListener('input', e => {
  const row = e.target.closest('[data-ar-i]'); if (!row || !e.target.dataset.arK) return;
  cfg.arena.powerups[row.dataset.arI][e.target.dataset.arK] = e.target.value;
  if (e.target.dataset.arK === 'effect') row.querySelector('[data-ar-test]').dataset.arTest = e.target.value;
  if (e.target.dataset.arK === 'gift') row.querySelector('[data-ar-thumb]').innerHTML = gthumb(e.target.value);
  scheduleSave();
});
document.addEventListener('change', e => { if (e.target.closest('[data-ar-i]') && e.target.tagName === 'SELECT') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
socket.on('arena', s => { arenaState = s; renderArenaLive(); });

// ---------- Premium (Mercado Pago) ----------
let premium = { active: false }, PLANS = {}, paymentsReady = false, chosenPlan = 'mensal';
const brl = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// Aba de administração: o servidor só manda pra administradores (não fica no código público do painel)
let adminLoaded = false;
async function loadAdminUi() {
  if (adminLoaded) return; adminLoaded = true;
  try {
    const ui = await api('/api/admin/ui');
    const ref = $('#tab-config'); ref.insertAdjacentHTML('afterend', ui.html);
    const btn = document.createElement('button'); btn.dataset.tab = 'admin';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>Administração';
    $('#nav').appendChild(btn);
    new Function('api', '$', '$$', 'esc', 'toast', ui.js)(api, $, $$, esc, toast);
    if (store.get('faisca_tab', '') === 'admin') showTab('admin');
  } catch { adminLoaded = false; }
}
// ---------- Cupom, código de Premium e afiliados ----------
let quote = null;
async function applyCode(silent) {
  const code = $('#pm-code').value.trim(), msg = $('#pm-code-msg');
  if (!code) { quote = null; msg.textContent = ''; renderPremium(); return; }
  try {
    quote = await api('/api/premium/quote', { plan: chosenPlan, code });
    if (quote.error) { msg.className = 'pm-code-msg err'; msg.textContent = quote.error; quote = null; }
    else { msg.className = 'pm-code-msg ok'; msg.textContent = `✓ ${quote.label}`; }
  } catch { quote = null; }
  renderPremium();
}
$('#pm-code-apply').addEventListener('click', () => applyCode());
$('#pm-code').addEventListener('keydown', e => { if (e.key === 'Enter') applyCode(); });
$('#pm-code').addEventListener('input', () => { if (quote) { quote = null; $('#pm-code-msg').textContent = ''; renderPremium(); } });
$('#pm-redeem-btn').addEventListener('click', async () => {
  const code = $('#pm-redeem').value.trim(); if (!code) return toast('Digite o código');
  const r = await api('/api/premium/redeem', { code });
  premium = r.premium; renderPremium(); $('#pm-redeem').value = '';
  toast(`Código resgatado: ${r.days} dias de Premium ✓`);
});
const brlTxt = n => 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',');
const dShort = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
async function loadAffiliate() {
  const r = await api('/api/affiliate');
  $('#af-intro').innerHTML = `Divulgue o Faísca e ganhe <b>${r.commissionPct}%</b> de cada assinatura feita com o seu código. Quem usa o seu código ganha <b>${r.buyerDiscountPct}% de desconto</b>.`;
  $('#af-closed').hidden = r.enabled || !!r.me;
  $('#af-join').hidden = !!r.me || !r.enabled;
  $('#af-panel').hidden = !r.me;
  if (!$('#af-code').value && me_login) $('#af-code').value = me_login.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!r.me) return;
  const m = r.me;
  $('#af-stats').innerHTML = `<div class="stat"><b>${m.sales}</b><span>vendas com seu código</span></div><div class="stat"><b>${brlTxt(m.earned)}</b><span>ganho no total</span></div><div class="stat"><b>${brlTxt(m.paid)}</b><span>já recebido</span></div><div class="stat"><b>${brlTxt(m.balance)}</b><span>a receber</span></div>`;
  $('#af-mycode').value = m.code;
  $('#af-link').value = `${location.origin}/?ref=${encodeURIComponent(m.code)}`;
  $('#af-how').textContent = `Quem entra pelo seu link já fica com o seu código. Quem chegar de outro jeito pode digitar ${m.code} no campo de cupom, antes de pagar.`;
  if (document.activeElement !== $('#af-pix2')) $('#af-pix2').value = m.pix;
  $('#af-sales').innerHTML = r.recent.length ? `<table class="tbl"><tr><th>Data</th><th>Plano</th><th>Valor pago</th><th>Sua comissão</th></tr>${r.recent.map(e => `<tr><td>${dShort(e.at)}</td><td>${esc(e.plan)}</td><td>${brlTxt(e.amount)}</td><td><b>${brlTxt(e.commission)}</b></td></tr>`).join('')}</table>` : '<p class="muted">Nenhuma venda ainda. Compartilhe o seu link na sua live, nos stories e com amigos que fazem live.</p>';
  $('#af-payouts').innerHTML = r.payouts.length ? r.payouts.map(p => `<div class="muted" style="font-size:.88rem">✓ ${dShort(p.at)}: ${brlTxt(p.amount)} recebido${p.note ? ' (' + esc(p.note) + ')' : ''}</div>`).join('') : '';
}
let me_login = '';
$('#af-join-btn').addEventListener('click', async () => {
  await api('/api/affiliate/join', { code: $('#af-code').value, pix: $('#af-pix').value });
  toast('Agora você é afiliado ✓'); loadAffiliate();
});
$('#af-pix-save').addEventListener('click', async () => { await api('/api/affiliate/pix', { pix: $('#af-pix2').value }); toast('Chave Pix salva ✓'); });
socket.on('affiliate', () => { if ($('#tab-afiliados').classList.contains('active')) loadAffiliate(); });
function renderPremium() {
  renderLimits();
  document.querySelectorAll('[data-premium-lock]').forEach(b => b.hidden = !!premium.active);
  const navBtn = document.querySelector('.nav button[data-tab="premium"]');
  if (navBtn) navBtn.classList.toggle('is-premium', !!premium.active);
  const st = $('#pm-status'); if (!st) return;
  if (premium.admin) st.innerHTML = '✅ Sua conta é de administrador: o Premium está sempre liberado.';
  else if (premium.forever) st.innerHTML = '✅ O Premium desta conta está liberado pra sempre.';
  else if (premium.active) st.innerHTML = `✅ Seu Premium está ativo até <b>${new Date(premium.until).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</b>. Se comprar outro plano, os dias são somados.`;
  else st.innerHTML = 'Você está no plano grátis. Inclui 7 regras e 5 telas. O Premium libera até 100 de cada, Arena e Batalha de presentes.';
  const per = { semanal: 'por 7 dias', mensal: 'por 30 dias', anual: 'por 1 ano' };
  const badge = { mensal: 'Mais escolhido', anual: 'Mais barato' };
  $('#pm-plans').innerHTML = Object.entries(PLANS).map(([k, p]) => `<label class="plan ${k === chosenPlan ? 'on' : ''}">
      <input type="radio" name="plan" value="${k}" ${k === chosenPlan ? 'checked' : ''}>
      ${badge[k] ? `<span class="tagp">${badge[k]}</span>` : ''}
      <b>${esc(p.name.replace('Premium ', ''))}</b>
      <span class="price">${brl(p.price)}</span>
      <span class="muted">${per[k] || p.days + ' dias'}</span></label>`).join('');
  if (quote && quote.plan !== chosenPlan) { const c = $('#pm-code').value; quote = null; if (c) setTimeout(() => applyCode(true), 0); }
  $('#pm-total').innerHTML = !PLANS[chosenPlan] ? '' : quote ? `<s class="muted" style="font-size:.6em">${brl(quote.base)}</s> ${brl(quote.price)}` : brl(PLANS[chosenPlan].price);
  $('#pm-pay').disabled = !paymentsReady;
  if (!paymentsReady) $('#pm-msg').innerHTML = '<span class="muted">Os pagamentos ainda não foram ligados neste site.</span>';
}
document.addEventListener('change', e => { if (e.target.name === 'plan') { chosenPlan = e.target.value; renderPremium(); } });
// O clique do botão de pagamento fica junto do botão, na aba Premium (painel.html)
// Volta do Mercado Pago (?pagamento=...&payment_id=...): o servidor confere o pagamento antes de liberar
async function handlePaymentReturn() {
  const q = new URLSearchParams(location.search);
  const status = q.get('pagamento'); if (!status) return;
  const pid = q.get('payment_id') || q.get('collection_id');
  history.replaceState(null, '', location.pathname);
  store.set('faisca_tab', 'premium'); showTab('premium');
  const msg = $('#pm-msg');
  if (status === 'falhou') { msg.innerHTML = '<span class="err">O pagamento não foi aprovado. Você pode tentar de novo com outra forma de pagamento.</span>'; return; }
  msg.textContent = 'Conferindo seu pagamento…';
  for (let i = 0; i < 6 && pid; i++) {
    try {
      const r = await api('/api/premium/verify', { payment_id: pid });
      premium = r.premium; renderPremium();
      if (r.premium.active && r.status === 'approved') { msg.innerHTML = '<span class="ok">🎉 Pagamento aprovado! Seu Premium está liberado.</span>'; return; }
      if (r.status === 'rejected' || r.status === 'cancelled') { msg.innerHTML = '<span class="err">O pagamento foi recusado. Tente de novo com outra forma de pagamento.</span>'; return; }
    } catch {}
    await new Promise(r => setTimeout(r, 4000));
  }
  msg.innerHTML = 'Seu pagamento está <b>em análise</b>, o que acontece às vezes com Pix ou boleto. Assim que for aprovado, o Premium é liberado sozinho, sem você fazer nada.';
}
socket.on('premium', p => { premium = p; renderPremium(); });
socket.on('kakashiBridge', st => renderKkMuzi(st));
// Quem não tem Premium vê o aviso ao tentar usar os testes do Arena e da Batalha
