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
let cfg = null, me = null, gifts = [], sounds = [], overlayKey = '';

// ---------- Navegação ----------
const ICONS = {
  inicio: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  regras: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  sons: '<path d="M11 5 6 9H3v6h3l5 4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  tts: '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
  metas: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  roleta: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/>',
  fest: '<path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"/>',
  pontos: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/>',
  overlays: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const TABS = [['inicio', 'Início'], ['regras', 'Ações e eventos'], ['sons', 'Sons'], ['tts', 'Texto-para-fala'], ['metas', 'Metas'], ['timer', 'Timer'], ['roleta', 'Roleta'], ['pontos', 'Pontos'], ['fest', 'LIVE Fest'], ['overlays', 'Overlays'], ['config', 'Configurações']];
$('#nav').innerHTML = TABS.map(([id, label]) => `${({inicio:'CONTROLE',regras:'INTERAÇÃO',overlays:'ESTÚDIO'})[id] ? '<div class="nav-label">'+({inicio:'CONTROLE',regras:'INTERAÇÃO',overlays:'ESTÚDIO'})[id]+'</div>' : ''}<button data-tab="${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>${label}</button>`).join('');
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
function showTab(id) {
  $$('.nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + id));
  const title = $('#workspace-title');
  if (title) title.textContent = id === 'inicio' ? 'Visão geral' : (TABS.find(([key]) => key === id)?.[1] || 'Painel');
  $$('.nav button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === id ? 'page' : 'false'));
  store.set('faisca_tab', id);
  if (id === 'pontos') loadPoints();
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

function bindFields() {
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
function renderStats(s) {
  const items = [['👀', s.viewers, 'assistindo'], ['❤️', s.likes, 'curtidas'], ['💎', s.diamonds, 'diamantes'], ['🎁', s.gifts, 'presentes'], ['➕', s.follows, 'seguidores'], ['🔁', s.shares, 'compartilhamentos'], ['💬', s.messages, 'mensagens']];
  $('#stats').innerHTML = items.map(([e, v, l], i) => `<div class="stat stat-${i}"><div class="stat-top"><span>${l}</span><span class="stat-icon" aria-hidden="true">${e}</span></div><b>${fmt(v)}</b></div>`).join('');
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
  else if (ev.type === 'gift') what = `enviou <b>${ev.gift.count}x ${esc(ev.gift.name)}</b> <span class="dim">(${fmt(ev.gift.total)} 💎)</span>`;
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

function sim(type, extra = {}) { FaiscaAudio.unlock(); api('/api/simulate', { type, ...extra }); }

// ---------- Áudio ----------
const audioHere = $('#audio-here');
audioHere.checked = store.get('faisca_audio_here', true);
audioHere.addEventListener('change', () => { store.set('faisca_audio_here', audioHere.checked); if (audioHere.checked) unlockAudio(); checkAudioBanner(); });
const masterVol = $('#master-volume');
masterVol.value = store.get('faisca_master', 0.8);
FaiscaAudio.setMaster(masterVol.value);
masterVol.addEventListener('input', () => { FaiscaAudio.setMaster(masterVol.value); store.set('faisca_master', Number(masterVol.value)); });
function unlockAudio() { FaiscaAudio.unlock(); setTimeout(checkAudioBanner, 100); }
function checkAudioBanner() { $('#audio-banner').hidden = !audioHere.checked || FaiscaAudio.unlocked; }
document.addEventListener('pointerdown', () => { if (!FaiscaAudio.unlocked) { FaiscaAudio.unlock(); setTimeout(checkAudioBanner, 100); } });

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

// ---------- Vozes ----------
function renderVoices() {
  const sel = $('#voice-select');
  const vs = FaiscaAudio.voices();
  const pt = vs.filter(v => /^pt/i.test(v.lang)), others = vs.filter(v => !/^pt/i.test(v.lang));
  const opt = v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`;
  sel.innerHTML = `<option value="">Automática (português)</option>${pt.length ? `<optgroup label="Português">${pt.map(opt).join('')}</optgroup>` : ''}${others.length ? `<optgroup label="Outras">${others.map(opt).join('')}</optgroup>` : ''}`;
  if (cfg) sel.value = cfg.tts.voice || '';
}
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = renderVoices;
function testVoice() { FaiscaAudio.unlock(); FaiscaAudio.setTts(cfg.tts); FaiscaAudio.say($('#tts-test').value); }

// ---------- Regras ----------
const TRIGGER_LABEL = {
  gift: t => `🎁 Presente${t.giftName ? ': ' + t.giftName : ''}${t.minDiamonds > 1 ? ` (${t.minDiamonds}+ 💎)` : ''}`,
  follow: () => '❤️ Novo seguidor', share: () => '🔁 Compartilhou', likes: t => `👍 A cada ${t.likesEvery || 100} curtidas`,
  command: t => `⌨️ Comando ${t.command || ''}`, keyword: t => `🔎 Palavra "${t.keyword || ''}"`, chat: () => '💬 Qualquer mensagem',
  subscribe: () => '⭐ Inscrição', join: () => '👋 Entrou na live'
};
const TRIGGER_ICON = { gift: '🎁', follow: '❤️', share: '🔁', likes: '👍', command: '⌨️', keyword: '🔎', chat: '💬', subscribe: '⭐', join: '👋' };
function soundName(src) { if (!src) return ''; if (src.startsWith('preset:')) return FaiscaAudio.PRESETS[src.slice(7)]?.[0] || src; return src.replace(/^file:/, ''); }
function renderRules() {
  $('#rules').innerHTML = cfg.rules.map(r => {
    const chips = [];
    if (r.sound?.src) chips.push('🔊 ' + soundName(r.sound.src));
    if (r.overlay?.show) chips.push('🖼 alerta');
    if (r.tts) chips.push('🗣 fala');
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
  if (t.dataset.test) { FaiscaAudio.unlock(); api('/api/rule/test', { id: t.dataset.test }); }
  if (t.dataset.edit) editRule(t.dataset.edit);
  if (t.dataset.dup) { const r = cfg.rules.find(x => x.id === t.dataset.dup); cfg.rules.push({ ...structuredClone(r), id: rid(), name: r.name + ' (cópia)' }); renderRules(); scheduleSave(); }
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
function editRule(id) {
  editingId = id || null;
  const r = id ? cfg.rules.find(x => x.id === id) : {
    name: 'Nova regra', enabled: true, trigger: { type: 'gift', giftName: '', minDiamonds: 1 }, sound: { src: 'preset:ding', volume: 1 },
    overlay: { show: true, text: '{nome} enviou {presente}!', image: 'both', duration: 5, color: '#ff7a59', animation: 'pop' }, tts: '', cooldown: 0
  };
  $('#rule-title').textContent = id ? 'Editar regra' : 'Nova regra';
  R('name').value = r.name; R('enabled').checked = r.enabled !== false;
  R('type').value = r.trigger.type;
  R('gift').value = r.trigger.giftName || ''; R('mindiamonds').value = r.trigger.minDiamonds ?? 0;
  R('likes').value = r.trigger.likesEvery || 100; R('command').value = r.trigger.command || ''; R('keyword').value = r.trigger.keyword || '';
  R('cooldown').value = r.cooldown || 0; R('minpoints').value = r.minPoints || 0; R('stop').checked = !!r.stop;
  R('sound').innerHTML = soundOptions(r.sound?.src || ''); R('sound').value = r.sound?.src || '';
  R('volume').value = r.sound?.volume ?? 1;
  const o = r.overlay || {};
  R('show').checked = !!o.show; R('text').value = o.text || '';
  const img = o.image || 'avatar';
  R('image').value = ['both', 'gift', 'avatar', 'none'].includes(img) ? img : 'custom';
  R('image-url').value = ['both', 'gift', 'avatar', 'none'].includes(img) ? '' : img;
  R('duration').value = o.duration || 5; R('color').value = o.color || '#ff7a59'; R('anim').value = o.animation || 'pop';
  R('tts').value = r.tts || ''; R('wheel').checked = !!r.wheel; R('timer').value = r.timerAdd || 0;
  R('obsscene').value = r.obsScene || ''; R('obssource').value = r.obsSource || ''; R('webhook').value = r.webhook || '';
  R('delete').hidden = !id;
  $('#gift-list').innerHTML = gifts.map(g => `<option value="${esc(g.name)}">${esc(g.name)} — ${g.diamonds} 💎</option>`).join('');
  ruleTypeChanged(); imageChanged();
  $('#rule-modal').classList.add('open');
}
function ruleTypeChanged() { const t = R('type').value; $$('[data-for]').forEach(el => el.hidden = el.dataset.for !== t); }
function imageChanged() { R('image-url-wrap').hidden = R('image').value !== 'custom'; }
R('image').addEventListener('change', imageChanged);
function closeRule() { $('#rule-modal').classList.remove('open'); }
$('#rule-modal').addEventListener('click', e => { if (e.target.id === 'rule-modal') closeRule(); });
function saveRule(test) {
  const existing = editingId ? cfg.rules.find(x => x.id === editingId) : null;
  const r = existing || { id: rid() };
  const type = R('type').value;
  Object.assign(r, {
    name: R('name').value.trim() || 'Regra', enabled: R('enabled').checked,
    trigger: { type, giftName: R('gift').value.trim(), minDiamonds: Number(R('mindiamonds').value) || 0, likesEvery: Number(R('likes').value) || 100, command: R('command').value.trim(), keyword: R('keyword').value.trim() },
    cooldown: Number(R('cooldown').value) || 0, minPoints: Number(R('minpoints').value) || 0, stop: R('stop').checked,
    sound: { src: R('sound').value, volume: Number(R('volume').value) },
    overlay: { show: R('show').checked, text: R('text').value, image: R('image').value === 'custom' ? R('image-url').value.trim() : R('image').value, duration: Number(R('duration').value) || 5, color: R('color').value, animation: R('anim').value },
    tts: R('tts').value, wheel: R('wheel').checked, timerAdd: Number(R('timer').value) || 0,
    obsScene: R('obsscene').value.trim(), obsSource: R('obssource').value.trim(), webhook: R('webhook').value.trim()
  });
  if (!existing) cfg.rules.push(r);
  closeRule(); renderRules();
  clearTimeout(saveTimer);
  api('/api/config', cfg).then(() => { toast('Regra salva ✓'); if (test) { FaiscaAudio.unlock(); api('/api/rule/test', { id: r.id }); } });
}
function deleteRule() {
  if (!editingId || !confirm('Apagar esta regra?')) return;
  cfg.rules = cfg.rules.filter(x => x.id !== editingId);
  closeRule(); renderRules(); scheduleSave();
}

// ---------- Metas ----------
const GOAL_TYPES = { festVotes: 'Votos do LIVE Fest', likes: 'Curtidas', follows: 'Seguidores', diamonds: 'Diamantes', shares: 'Compartilhamentos', gifts: 'Presentes', messages: 'Mensagens' };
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
  return `${location.origin}/overlay?${q}`;
}
const WIDGETS = [
  ['alertas', '🔔 Alertas', 'Mostra os alertas das suas regras.'],
  ['chat', '💬 Chat', 'As mensagens do chat na tela.'],
  ['metas', '🎯 Todas as metas', 'Barras de progresso das metas ligadas.'],
  ['timer', '⏱️ Timer', 'Contagem regressiva da subathon.'],
  ['roleta', '🎡 Roleta', 'Aparece quando alguém gira a roleta.'],
  ['emojis', '✨ Chuva de emojis', 'Emojis do chat e corações das curtidas.'],
  ['ranking', '🥇 Ranking de presentes', 'Quem mais mandou presentes nesta live.'],
  ['pontos', '🏆 Ranking de pontos', 'Os espectadores com mais pontos.'],
  ['fest', '⭐ LIVE Fest', 'Painel fixo com os votos, a meta e quem mais votou.'],
  ['contador', '📊 Contadores', 'Espectadores, curtidas e diamantes.'],
  ['audio', '🔊 Só áudio', 'Toca sons e a voz sem mostrar nada (para o LIVE Studio capturar o áudio).']
];
function renderOverlays() {
  const audio = $('#ov-audio').checked;
  $('#overlay-list').innerHTML = WIDGETS.map(([w, title, desc]) => {
    const url = overlayUrl(w, audio && w === 'alertas' ? { audio: 1 } : {});
    return `<div class="card"><h3>${title}</h3><p class="muted" style="font-size:.9rem">${desc}</p>
      <div class="overlay-link" style="margin-bottom:10px"><input type="text" readonly value="${esc(url)}"><button class="btn sm" data-copy>Copiar</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir</a></div>
      ${w !== 'audio' ? `<div class="wpreview"><iframe data-preview="${w}" title="Prévia ${esc(title)}"></iframe></div>` : ''}</div>`;
  }).join('');
  refreshPreviews();
}
$('#ov-audio').addEventListener('change', renderOverlays);
document.addEventListener('click', e => {
  if (e.target.matches('[data-copy]')) {
    const input = e.target.parentElement.querySelector('input');
    navigator.clipboard?.writeText(input.value).then(() => toast('Link copiado ✓'), () => { input.select(); document.execCommand('copy'); toast('Link copiado ✓'); });
  }
});
function refreshPreviews() {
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
  if (!cfg.obs.enabled || !audioHere.checked) return; // só a aba "principal" executa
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
async function changePw() {
  await api('/api/password', { current: $('#pw-cur').value, next: $('#pw-new').value });
  $('#pw-cur').value = $('#pw-new').value = '';
  toast('Senha trocada ✓');
}
async function resetOverlayKey() {
  if (!confirm('Gerar links novos? Você vai precisar trocar os links no LIVE Studio/OBS.')) return;
  const r = await api('/api/overlay-key/reset', {});
  overlayKey = r.overlayKey; FaiscaAudio.setSoundBase(`/sons/${overlayKey}/`);
  renderOverlays(); renderGoals(); toast('Links novos gerados');
}

// ---------- Socket ----------
const socket = io({ auth: { token: TOKEN } });
socket.on('authError', logoutLocal);
socket.on('conn', renderConn);
socket.on('stats', renderStats);
socket.on('event', addFeed);
socket.on('log', addLog);
socket.on('gifts', g => { gifts = g; renderSimGifts(); renderFest(); });
socket.on('timer', t => { timerLocal = { running: t.running, remaining: t.remaining, at: Date.now() }; });
socket.on('alert', a => { if (audioHere.checked) FaiscaAudio.alert(a); });
socket.on('speak', s => { if (audioHere.checked) FaiscaAudio.say(s.text); });
socket.on('obsAction', obsAction);
socket.on('config', c => {
  // Outra aba mudou a configuração: atualiza se não estamos editando agora
  if (saveTimer && Date.now() < (window._lastEdit || 0) + 1500) return;
  if (JSON.stringify(c) === JSON.stringify(cfg)) return;
  cfg = c; renderAll();
});
document.addEventListener('input', () => { window._lastEdit = Date.now(); });

function renderSimGifts() {
  $('#sim-gift').innerHTML = gifts.map(g => `<option value="${esc(g.name)}">${esc(g.name)} (${g.diamonds} 💎)</option>`).join('');
}

function renderAll() {
  bindFields();
  FaiscaAudio.setTts(cfg.tts);
  renderRules(); renderGoals(); renderWheel(); renderSounds(); renderVoices(); renderOverlays(); renderFest();
  $('#setup-banner').hidden = !!cfg.username;
}

// Atalhos para o HTML
window.simGift = $('#sim-gift'); window.simCount = $('#sim-count'); window.simChat = $('#sim-chat');
window.manualAlert = $('#manual-alert'); window.manualSound = $('#manual-sound'); window.ttsTest = $('#tts-test');
window.rSound = R('sound'); window.rVolume = R('volume');

// ---------- Início ----------
(async function init() {
  me = await api('/api/me');
  cfg = me.config; gifts = me.gifts; sounds = me.sounds; overlayKey = me.overlayKey;
  FaiscaAudio.setSoundBase(`/sons/${overlayKey}/`);
  $('#me-login').textContent = me.login;
  if (me.siteKey) $('#euler-hint').textContent = 'O site já tem uma chave. Só coloque a sua se quiser usar a sua própria.';
  renderConn(me.conn); renderStats(me.stats); renderSimGifts();
  timerLocal = { running: me.timer.running, remaining: me.timer.remaining, at: Date.now() };
  me.log.forEach(addLog);
  renderAll();
  showTab(store.get('faisca_tab', 'inicio'));
  checkAudioBanner();
})();

// ---------- LIVE Fest ----------
function renderFest() {
  const link = $('#fest-link'); if (link) link.value = overlayUrl('fest');
  $('#fest-gifts').innerHTML = gifts.map(g => `<option value="${esc(g.name)}">${esc(g.name)} — ${g.diamonds} 💎</option>`).join('');
  renderFestPick();
  renderFestTable();
}
function renderFestTable() {
  const f = lastStats.fest; if (!f || !$('#fest-table')) return;
  $('#fest-total').textContent = fmt(f.total);
  $('#fest-table').innerHTML = `<tr><th>#</th><th>Pessoa</th><th>Votos</th></tr>` + (f.top.map((v, i) => `<tr><td>${i === 0 ? '👑' : i + 1}</td><td><img src="${esc(v.avatar || '/img/avatar.svg')}" alt="" referrerpolicy="no-referrer" onerror="this.src='/img/avatar.svg'">${esc(v.nickname)}</td><td>${fmt(v.votes)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nenhum voto ainda.</td></tr>');
}
async function resetFest() { if (!confirm('Zerar todos os votos do LIVE Fest?')) return; await api('/api/fest/reset', {}); toast('Votos zerados'); }
socket.on('stats', () => renderFestTable());

const festNames = () => String(cfg.fest.giftNames || '').split(',').map(x => x.trim()).filter(Boolean);
function renderFestPick() {
  const box = $('#fest-pick'); if (!box || !cfg) return;
  const chosen = festNames().map(x => x.toLowerCase());
  // presentes reais (com imagem do TikTok) + o Voto do Fest, que aparece sempre
  const normN = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const isVote = n => /vot[eo]/.test(normN(n)) && /fest/.test(normN(n));
  const real = gifts.filter(g => g.image && !g.image.startsWith('/img/'));
  if (!real.some(g => isVote(g.name))) real.unshift({ name: 'Voto do Fest', diamonds: 0, image: '/img/voto.svg' });
  box.innerHTML = real.length ? real.map(g => `<button type="button" class="${chosen.includes(g.name.toLowerCase()) || (isVote(g.name) && chosen.some(isVote)) ? 'on' : ''}" data-gname="${esc(g.name)}" title="${esc(g.name)}"><img src="${esc(g.image)}" alt="" referrerpolicy="no-referrer"><span>${esc(g.name)}</span><small>${g.diamonds} 💎</small></button>`).join('')
    : '<div class="empty">Nenhum presente chegou ainda. Conecte na sua live e, assim que alguém mandar o voto, ele aparece aqui para você clicar.</div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('#fest-pick button[data-gname]'); if (!b) return;
  const name = b.dataset.gname;
  let list = festNames();
  const i = list.findIndex(x => x.toLowerCase() === name.toLowerCase());
  if (i >= 0) list.splice(i, 1); else list.push(name);
  cfg.fest.giftNames = list.join(', ');
  const inp = $('#fest-sim'); if (inp) inp.value = cfg.fest.giftNames;
  renderFestPick(); scheduleSave();
  toast(i >= 0 ? `${name} não conta mais como voto` : `${name} agora conta como voto ✓`);
});
document.addEventListener('input', e => { if (e.target.id === 'fest-sim') renderFestPick(); });
