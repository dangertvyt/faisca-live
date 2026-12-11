// Arena — jogo de boxe na live.
// Quem manda o presente de entrada sobe no ringue com a foto de perfil. Quem vence fica no ringue.
// O chat torce digitando 1 ou 2; curtidas e presentes do time dão energia; presentes escolhidos viram power-ups.

export const ARENA_EFFECTS = {
  glove:     { name: 'Luva gigante',     emoji: '🥊', desc: 'Os próximos 3 socos batem em dobro' },
  lightning: { name: 'Raio',             emoji: '⚡', desc: 'Tira 18 de vida e deixa o rival tonto' },
  shield:    { name: 'Escudo',           emoji: '🛡️', desc: 'Bloqueia os socos por 6 segundos' },
  banana:    { name: 'Casca de banana',  emoji: '🍌', desc: 'O rival escorrega e fica 3 segundos no chão' },
  heal:      { name: 'Cura',             emoji: '💚', desc: 'Recupera 25 de vida' },
  power:     { name: 'Soco poderoso',    emoji: '💥', desc: 'O próximo soco bate três vezes mais forte' }
};

export const ARENA_PRESETS = {
  fair:  { name: 'Jogo limpo', powerups: [['Ice Cream Cone', 'heal'], ['Hand Hearts', 'power'], ['Finger Heart', 'shield'], ['GG', 'glove']] },
  chaos: { name: 'Caos', powerups: [['GG', 'banana'], ['TikTok', 'lightning'], ['Doughnut', 'glove'], ['Ice Cream Cone', 'heal'], ['Perfume', 'shield'], ['Finger Heart', 'power'], ['Confetti', 'lightning'], ['Hand Hearts', 'banana'], ['Corgi', 'glove']] },
  big:   { name: 'Só presentes grandes', powerups: [['Corgi', 'glove'], ['Money Gun', 'lightning'], ['Galaxy', 'power'], ['Lion', 'lightning'], ['Universe', 'heal']] },
  fans:  { name: 'Força da torcida', powerups: [['Finger Heart', 'heal'], ['Doughnut', 'power']] }
};

export function arenaDefaults() {
  return {
    joinGift: 'Rose', joinCommand: '!entrar', rounds: 3, roundSeconds: 30, winnerStays: true, maxQueue: 30,
    teamVotes: true, likeEnergy: true, giftEnergy: true, followEnergy: true,
    powerups: ARENA_PRESETS.fair.powerups.map(([gift, effect]) => ({ gift, effect })),
    background: true, hints: true
  };
}

const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Arena {
  constructor(ch, saved = {}) {
    this.ch = ch;
    this.champions = saved.champions || {};   // uniqueId -> { nickname, avatar, wins, best }
    this.phase = 'idle';                       // idle | waiting | intro | fight | break | ko | result
    this.f = [null, null];                     // lutadores [lado 1, lado 2]
    this.queue = [];
    this.round = 0;
    this.phaseEndsAt = 0;
    this.teams = new Map();                    // uniqueId -> 0|1
    this.votes = [0, 0];
    this.winner = null;
    this.lastFx = [];
    this.timer = null;
    this.tickTimer = null;
    this.dirtyState = true;
  }

  get cfg() { return this.ch.config.arena; }
  save() { return { champions: this.champions }; }

  person(u) { return { uniqueId: u.uniqueId || u.id || u.nickname, nickname: u.nickname || 'alguém', avatar: u.avatar || '' }; }
  newFighter(p) { return { ...p, hp: 100, energy: 0, stunUntil: 0, shieldUntil: 0, power: 0, glove: 0, streak: this.champions[p.uniqueId]?.streak || 0, punches: 0, hits: 0 }; }
  inRing(id) { return this.f.some(x => x && x.uniqueId === id); }

  state() {
    const C = this.cfg;
    const champs = Object.entries(this.champions).map(([uniqueId, c]) => ({ uniqueId, ...c })).sort((a, b) => b.wins - a.wins).slice(0, 5);
    return {
      phase: this.phase, round: this.round, rounds: Number(C.rounds) || 3, phaseEndsAt: this.phaseEndsAt, now: Date.now(),
      f: this.f.map(x => x && { uniqueId: x.uniqueId, nickname: x.nickname, avatar: x.avatar, hp: Math.round(x.hp), energy: Math.round(x.energy), stunned: x.stunUntil > Date.now(), shield: x.shieldUntil > Date.now(), power: x.power, glove: x.glove, streak: x.streak }),
      queue: this.queue.slice(0, 5).map(q => ({ nickname: q.nickname, avatar: q.avatar })), queueSize: this.queue.length,
      votes: this.votes, winner: this.winner, champions: champs,
      joinGift: C.joinGift, joinGiftImage: this.giftImage(String(C.joinGift || '').split(',')[0]), joinCommand: C.joinCommand,
      powerups: (C.powerups || []).map(p => ({ gift: p.gift, effect: p.effect, ...ARENA_EFFECTS[p.effect], image: this.giftImage(p.gift) }))
    };
  }
  giftImage(name) {
    return this.ch.giftImageFor(name);
  }
  emit() { this.ch.emit('arena', this.state()); }
  fx(e) { this.ch.emit('arenaFx', { ...e, t: Date.now() }); }

  // ---------- Entrada ----------
  join(u, how = 'presente') {
    const p = this.person(u);
    if (this.inRing(p.uniqueId) || this.queue.some(q => q.uniqueId === p.uniqueId)) return false;
    if (this.queue.length >= (Number(this.cfg.maxQueue) || 30)) return false;
    this.queue.push(p);
    this.fx({ type: 'join', who: p, how });
    this.ch.addLog('arena', `${p.nickname} entrou na fila da Arena`);
    this.maybeStart();
    this.emit();
    return true;
  }

  maybeStart() {
    if (!['idle', 'waiting'].includes(this.phase)) return;
    if (!this.f[0] && this.f[1]) { this.f[0] = this.f[1]; this.f[1] = null; }
    while ((!this.f[0] || !this.f[1]) && this.queue.length) {
      const next = this.newFighter(this.queue.shift());
      if (!this.f[0]) this.f[0] = next; else this.f[1] = next;
    }
    if (this.f[0] && this.f[1]) this.startFight();
    else if (this.f[0]) this.setPhase('waiting', 0);
    else this.setPhase('idle', 0);
  }

  setPhase(phase, ms, then) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.phaseEndsAt = ms ? Date.now() + ms : 0;
    if (ms && then) this.timer = setTimeout(then, ms);
    this.emit();
  }

  startFight() {
    this.round = 0; this.winner = null;
    this.teams.clear(); this.votes = [0, 0];
    for (const x of this.f) { x.hp = 100; x.energy = 0; x.stunUntil = 0; x.shieldUntil = 0; x.power = 0; x.glove = 0; x.punches = 0; x.hits = 0; }
    this.fx({ type: 'intro', a: this.f[0].nickname, b: this.f[1].nickname });
    this.ch.addLog('arena', `Luta: ${this.f[0].nickname} x ${this.f[1].nickname}`);
    this.setPhase('intro', 3500, () => this.startRound());
  }

  startRound() {
    this.round++;
    this.fx({ type: 'round', round: this.round });
    this.setPhase('fight', (Number(this.cfg.roundSeconds) || 30) * 1000, () => this.endRound());
    this.startTicks();
  }

  endRound() {
    this.stopTicks();
    const rounds = clamp(Number(this.cfg.rounds) || 3, 1, 5);
    if (this.round < rounds) {
      this.fx({ type: 'bell', round: this.round });
      this.setPhase('break', 4000, () => this.startRound());
    } else {
      // decisão por pontos (quem tem mais vida); empate: quem acertou mais socos
      const [a, b] = this.f;
      const w = a.hp !== b.hp ? (a.hp > b.hp ? 0 : 1) : (a.hits >= b.hits ? 0 : 1);
      this.finish(w, 'pontos');
    }
  }

  startTicks() { this.stopTicks(); this.tickTimer = setInterval(() => this.tick(), 250); }
  stopTicks() { clearInterval(this.tickTimer); this.tickTimer = null; }

  tick() {
    if (this.phase !== 'fight') return;
    const now = Date.now();
    let changed = false;
    for (const i of [0, 1]) {
      const me = this.f[i], foe = this.f[1 - i];
      if (!me || !foe) continue;
      me.energy = Math.max(0, me.energy - 0.25);
      if (me.stunUntil > now) continue;
      const chance = 0.14 + me.energy * 0.003;
      if (Math.random() > chance) continue;
      // soco!
      let dmg = rand(3, 7) * (1 + me.energy / 160);
      let kind = 'jab';
      if (me.power > 0) { dmg *= 3; me.power = 0; kind = 'power'; }
      if (me.glove > 0) { dmg *= 2; me.glove--; kind = kind === 'power' ? 'power' : 'glove'; }
      if (Math.random() < 0.12) { dmg *= 1.6; if (kind === 'jab') kind = 'hook'; }
      me.punches++;
      if (foe.shieldUntil > now) { this.fx({ type: 'punch', side: i, kind, blocked: true, dmg: 0 }); changed = true; continue; }
      dmg = Math.round(dmg);
      foe.hp = Math.max(0, foe.hp - dmg);
      me.hits++;
      this.fx({ type: 'punch', side: i, kind, dmg, hp: foe.hp });
      changed = true;
      if (foe.hp <= 0) { this.knockout(i); return; }
    }
    if (changed) this.emit();
  }

  knockout(w) {
    this.stopTicks();
    this.fx({ type: 'ko', side: w });
    this.setPhase('ko', 4200, () => this.finish(w, 'nocaute'));
  }

  finish(w, how) {
    this.stopTicks();
    const win = this.f[w], lose = this.f[1 - w];
    this.winner = { side: w, nickname: win.nickname, avatar: win.avatar, how };
    const c = this.champions[win.uniqueId] || { nickname: win.nickname, avatar: win.avatar, wins: 0, best: 0, streak: 0 };
    c.wins++; c.streak = (c.streak || 0) + 1; c.best = Math.max(c.best || 0, c.streak); c.nickname = win.nickname; c.avatar = win.avatar || c.avatar;
    this.champions[win.uniqueId] = c;
    if (this.champions[lose.uniqueId]) this.champions[lose.uniqueId].streak = 0;
    win.streak = c.streak;
    this.ch.dirty = true;
    this.fx({ type: 'winner', side: w, how, nickname: win.nickname, streak: c.streak });
    this.ch.addLog('arena', `${win.nickname} venceu ${lose.nickname} por ${how}`);
    this.ch.emit('alert', { id: Math.random().toString(36).slice(2), show: false, text: '', sound: { src: 'preset:fanfarra', volume: .8 }, tts: this.ch.config.tts.readEvents ? `${win.nickname} venceu por ${how}!` : '' });
    this.setPhase('result', 5500, () => {
      // quem venceu fica (se ligado), quem perdeu sai
      const stays = this.cfg.winnerStays !== false;
      this.f = stays ? [win, null] : [null, null];
      if (stays) { win.hp = 100; }
      this.winner = null;
      this.phase = 'idle';
      this.maybeStart();
    });
  }

  // ---------- Interações ----------
  sideOf(u) {
    const id = u.uniqueId || u.id;
    const fi = this.f.findIndex(x => x && x.uniqueId === id);
    if (fi >= 0) return fi;
    if (this.teams.has(id)) return this.teams.get(id);
    return null;
  }

  onChat(u, text) {
    const t = text.trim().toLowerCase();
    const C = this.cfg;
    if (C.joinCommand && t === C.joinCommand.trim().toLowerCase()) { this.join(u, 'comando'); return; }
    if (C.teamVotes !== false && (t === '1' || t === '2') && ['intro', 'fight', 'break'].includes(this.phase)) {
      const id = u.uniqueId || u.id, side = t === '1' ? 0 : 1;
      if (this.inRing(id)) return;
      const prev = this.teams.get(id);
      if (prev === side) return;
      if (prev !== undefined) this.votes[prev]--;
      this.teams.set(id, side); this.votes[side]++;
      this.emit();
    }
  }

  addEnergy(side, amount) {
    const f = this.f[side];
    if (!f || this.phase !== 'fight') return;
    f.energy = clamp(f.energy + amount, 0, 100);
  }

  onLike(u, count) {
    if (this.cfg.likeEnergy === false) return;
    const s = this.sideOf(u);
    if (s !== null) { this.addEnergy(s, count * 0.6); }
  }
  onFollowShare(u) {
    if (this.cfg.followEnergy === false) return;
    const s = this.sideOf(u);
    if (s !== null) this.addEnergy(s, 12);
  }

  onGift(u, gift) {
    const C = this.cfg;
    const g = norm(gift.name);
    const joinNames = String(C.joinGift || '').split(',').map(norm).filter(Boolean);
    if (joinNames.includes(g)) { this.join(u, 'presente'); return; }
    const pu = (C.powerups || []).find(p => norm(p.gift) === g);
    if (pu) { this.powerup(u, pu.effect, gift.count); return; }
    if (C.giftEnergy !== false) { const s = this.sideOf(u); if (s !== null) this.addEnergy(s, Math.min(60, gift.total * 2)); }
  }

  powerup(u, effect, times = 1, forcedSide = null) {
    if (!['fight', 'intro', 'break'].includes(this.phase) || !ARENA_EFFECTS[effect]) return;
    // lado que recebe a ajuda: o próprio lutador, o time escolhido no chat, ou quem está perdendo
    let side = forcedSide ?? this.sideOf(u);
    if (side === null || side === undefined) side = this.f[0].hp <= this.f[1].hp ? 0 : 1;
    const me = this.f[side], foe = this.f[1 - side], now = Date.now();
    times = clamp(Number(times) || 1, 1, 5);
    switch (effect) {
      case 'glove': me.glove += 3 * times; break;
      case 'power': me.power = 1; break;
      case 'shield': me.shieldUntil = Math.max(me.shieldUntil, now) + 6000 * times; break;
      case 'heal': me.hp = clamp(me.hp + 25 * times, 0, 100); break;
      case 'banana': foe.stunUntil = now + 3000; break;
      case 'lightning': foe.hp = Math.max(1, foe.hp - 18 * times); foe.stunUntil = now + 1500; break;
    }
    this.fx({ type: 'powerup', effect, side, by: { nickname: u.nickname, avatar: u.avatar }, times });
    this.emit();
  }

  // ---------- Controle pelo painel ----------
  reset() {
    this.stopTicks(); clearTimeout(this.timer);
    this.f = [null, null]; this.queue = []; this.round = 0; this.winner = null; this.teams.clear(); this.votes = [0, 0];
    this.setPhase('idle', 0);
  }
  skip() {
    if (this.f[0] && this.f[1] && ['intro', 'fight', 'break'].includes(this.phase)) {
      this.stopTicks();
      const w = this.f[0].hp >= this.f[1].hp ? 0 : 1;
      this.finish(w, 'decisão');
    }
  }
  resetChampions() { this.champions = {}; this.ch.dirty = true; this.emit(); }
  stop() { this.stopTicks(); clearTimeout(this.timer); }
}
