// BANNERFALL VALE — a bright storybook turn-based tactics campaign.
// 8 chapters · 9 classes · 15 terrains · 18 skills · 16 foe types ·
// 3 difficulties. Plain static files, no network, WebAudio synth sound.
'use strict';
const D = window.BV_DATA;
const $app = document.getElementById('app');
const $floaters = document.getElementById('floaters');
const W = 13, H = 9;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let INSTANT = params.get('instant') === '1' || !!SHOT;
if (INSTANT) document.body.classList.add('instant');

// ------------------------------------------------------------------- RNG
// Seeded mulberry32 so a campaign seed replays identically; shown in HUD.
let rngState = 20261213;
function seedRng(n) { rngState = (n >>> 0) || 1; }
function rand() {
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ----------------------------------------------------------------- sound
let audioCtx = null;
let muted = localStorage.getItem('bv-muted') === '1';
function beep(freq, dur, type, vol, when) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + (when || 0);
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { /* audio is decoration */ }
}
const SFX = {
  select: () => beep(660, 0.07, 'triangle', 0.05),
  move: () => beep(440, 0.09, 'sine', 0.05),
  hit: () => { beep(180, 0.14, 'square', 0.07); beep(90, 0.18, 'triangle', 0.09); },
  crit: () => { beep(1200, 0.1, 'square', 0.06); beep(160, 0.22, 'square', 0.09, 0.05); },
  miss: () => beep(900, 0.12, 'sine', 0.04),
  heal: () => { beep(784, 0.14, 'sine', 0.06); beep(1047, 0.2, 'sine', 0.06, 0.1); },
  level: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.16, 'triangle', 0.07, i * 0.09)),
  phase: () => { beep(392, 0.14, 'triangle', 0.07); beep(523, 0.18, 'triangle', 0.07, 0.11); },
  victory: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.24, 'triangle', 0.08, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => beep(f, 0.3, 'triangle', 0.08, i * 0.17)),
  coin: () => { beep(1319, 0.08, 'square', 0.045); beep(1760, 0.14, 'square', 0.045, 0.06); },
  skill: () => { beep(880, 0.12, 'sawtooth', 0.035); beep(1320, 0.16, 'sawtooth', 0.03, 0.08); },
};

// -------------------------------------------------------------- campaign
// Campaign meta-state: roster progression, gold, shop stock, settings.
// Persisted to localStorage between chapters (never mid-battle).
let C = null; // campaign
let G = null; // battle
let screen = 'title'; // title | camp | battle | end
let titleOpts = { difficulty: 'normal', classic: false, seed: 20261213 };
let campSel = null; // hero id selected in camp roster/shop
let showHelp = false;
let toastMsg = null, toastTimer = 0;

function freshRoster() {
  return D.HEROES.map(h => ({
    id: h.id, level: 1, xp: 0, alive: true, deployed: true,
    weaponTier: 0, bonus: { hp: 0, atk: 0, def: 0, res: 0, spd: 0, skl: 0, luk: 0 },
    gains: { hp: 0, atk: 0, def: 0, res: 0, spd: 0, skl: 0, luk: 0 },
    kills: 0, battles: 0,
  }));
}
function newCampaign(opts) {
  titleOpts = Object.assign({}, titleOpts, opts || {});
  seedRng(titleOpts.seed);
  C = {
    difficulty: titleOpts.difficulty, classic: !!titleOpts.classic,
    seed: titleOpts.seed, chapter: 0, gold: 900, potions: 3,
    roster: freshRoster(), cleared: [], grades: {}, totalKills: 0,
  };
  saveCampaign();
  return C;
}
function heroDef(id) { return D.HEROES.find(h => h.id === id); }
function rosterEntry(id) { return C.roster.find(r => r.id === id); }
function joinedHeroes() { return D.HEROES.filter(h => h.joins <= C.chapter); }
function heroStats(r) {
  const cls = D.CLASSES[heroDef(r.id).cls];
  const s = {};
  for (const k of ['hp', 'atk', 'def', 'res', 'spd', 'skl', 'luk']) {
    s[k] = cls[k] + (r.gains[k] || 0) + (r.bonus[k] || 0);
  }
  s.atk += r.weaponTier * 2;
  return s;
}
function saveCampaign() {
  try { localStorage.setItem('bv-save', JSON.stringify(C)); } catch (e) {}
}
function loadCampaign() {
  try {
    const raw = localStorage.getItem('bv-save');
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (!c || !Array.isArray(c.roster)) return null;
    return c;
  } catch (e) { return null; }
}
function records() {
  try { return JSON.parse(localStorage.getItem('bv-records') || '{}'); } catch (e) { return {}; }
}
function saveRecords(r) {
  try { localStorage.setItem('bv-records', JSON.stringify(r)); } catch (e) {}
}

// ---------------------------------------------------------------- battle
let uidSeq = 1;
function makeHeroUnit(r, x, y) {
  const h = heroDef(r.id), cls = D.CLASSES[h.cls], s = heroStats(r);
  return {
    uid: uidSeq++, side: 'player', heroId: r.id, cls: h.cls,
    name: h.name, title: h.title, face: h.face, icon: cls.icon, color: h.color,
    weapon: cls.weapon, move: cls.move, range: cls.range.slice(), skill: cls.skill,
    magic: !!cls.magic, healer: !!cls.healer, fly: !!cls.fly, mounted: !!cls.mounted,
    antiCav: !!cls.antiCav, antiFly: !!cls.antiFly, critBonus: cls.critBonus || 0,
    lord: !!h.lord, boss: false, level: r.level,
    x, y, hp: s.hp, maxhp: s.hp, atk: s.atk, def: s.def, res: s.res,
    spd: s.spd, skl: s.skl, luk: s.luk,
    acted: false, moved: false, movedTiles: 0, cooldown: 0, statuses: {},
    kills: 0, damageDealt: 0, healed: 0,
  };
}
function makeFoeUnit(type, x, y, lvlBonus) {
  const t = D.ENEMY_TYPES[type];
  const diff = D.DIFFICULTIES[C.difficulty];
  const chScale = 1 + C.chapter * 0.032 + (lvlBonus || 0) * 0.03;
  const mul = diff.statMul * chScale;
  const sc = v => Math.max(1, Math.round(v * mul));
  const hp = Math.round(t.hp * mul) + Math.round(C.chapter * 1.5);
  return {
    uid: uidSeq++, side: 'enemy', type, cls: null,
    name: t.name, title: t.boss ? 'Boss' : 'Ashen host', face: t.face, icon: t.icon,
    color: '#922b21', weapon: t.weapon, move: t.move, range: t.range.slice(),
    skill: t.skill || null, magic: !!t.magic, healer: !!t.healer, fly: !!t.fly,
    mounted: !!t.mounted, antiCav: !!t.antiCav, antiFly: !!t.antiFly,
    critBonus: t.critBonus || 0, lord: false, boss: !!t.boss,
    level: 1 + C.chapter + (lvlBonus || 0),
    x, y, hp, maxhp: hp, atk: sc(t.atk), def: sc(t.def), res: sc(t.res),
    spd: sc(t.spd), skl: sc(t.skl), luk: t.luk,
    acted: false, moved: false, movedTiles: 0, cooldown: 0, statuses: {},
    kills: 0, damageDealt: 0, healed: 0,
  };
}

function startChapter(idx) {
  C.chapter = idx;
  const ch = D.CHAPTERS[idx];
  seedRng(C.seed + idx * 7919 + C.cleared.length * 131);
  // Deployment: joined, alive, flagged deployed — lord always in, cap slots.
  let party = joinedHeroes()
    .map(h => rosterEntry(h.id))
    .filter(r => r.alive && (r.deployed || heroDef(r.id).lord));
  party.sort((a, b) => (heroDef(b.id).lord ? 1 : 0) - (heroDef(a.id).lord ? 1 : 0)
    || b.level - a.level || heroDef(b.id).joins - heroDef(a.id).joins);
  party = party.slice(0, ch.slots);
  if (party.length < Math.min(ch.slots, joinedHeroes().filter(h => rosterEntry(h.id).alive).length)) {
    for (const h of joinedHeroes()) {
      const r = rosterEntry(h.id);
      if (r.alive && !party.includes(r) && party.length < ch.slots) party.push(r);
    }
  }
  const units = [];
  party.forEach((r, i) => {
    const [x, y] = ch.deploy[i % ch.deploy.length];
    units.push(makeHeroUnit(r, x, y));
    r.battles++;
  });
  for (const [type, x, y, lb] of ch.foes) units.push(makeFoeUnit(type, x, y, lb));
  G = {
    chapter: idx, ch, units, turn: 1, phase: 'player', over: false, won: false,
    sel: null, cursor: { x: units[0].x, y: units[0].y }, hover: null,
    menu: false, targeting: null, forecast: null, skillPreview: null,
    undo: null, danger: false, busy: false, visited: new Set(),
    log: [], levelups: [], xpGains: {},
    stats: { kills: 0, lost: 0, gold: 0, villages: 0, crits: 0, heals: 0, skills: 0, potions: 0 },
    wavesSpawned: new Set(),
  };
  screen = 'battle';
  logLine(`⚔️ <b>${esc(ch.name)}</b> — ${objectiveText()}`, 'sys');
  const joining = D.HEROES.filter(h => h.joins === idx && idx > 0);
  for (const h of joining) logLine(`🚩 <b>${h.name}</b> the ${D.CLASSES[h.cls].name} joins the banner!`, 'good');
  render();
  return G;
}
function objectiveText() {
  const ch = G.ch;
  if (ch.objective === 'rout') return 'Rout every enemy on the map.';
  if (ch.objective === 'boss') return 'Defeat the boss.';
  if (ch.objective === 'seize') return 'Alden must seize the marked point.';
  if (ch.objective === 'defend') return `Hold out for ${ch.defendTurns} turns — the militia is coming.`;
  return '';
}
function terrainAt(x, y) { return D.TERRAIN[G.ch.map[y][x]]; }
function terrainChar(x, y) { return G.ch.map[y][x]; }
function unitAt(x, y) { return G.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null; }
function alive(side) { return G.units.filter(u => u.hp > 0 && (!side || u.side === side)); }
function logLine(html, cls) {
  G.log.push({ html, cls: cls || '' });
  if (G.log.length > 40) G.log.shift();
}
function toast(msg) {
  toastMsg = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastMsg = null; render(); }, INSTANT ? 400 : 2600);
  render();
}

// -------------------------------------------------------------- movement
function moveCost(u, x, y) {
  const c = terrainChar(x, y), t = D.TERRAIN[c];
  if (u.fly) return 1;
  if (c === 'M' && u.mounted) return 99;
  return t.cost;
}
function effMove(u) {
  return Math.max(1, u.move - (u.statuses.slow ? 3 : 0));
}
function effSpd(u) { return u.spd - (u.statuses.slow ? 4 : 0); }
function effAtk(u) { return u.atk + (u.statuses.atkup ? 3 : 0); }

// Dijkstra over the 13×9 grid. Allies can be passed through, enemies block,
// nobody may stop on an occupied tile.
function reachable(u) {
  const budget = effMove(u);
  const best = new Map([[key(u.x, u.y), 0]]);
  const prev = new Map();
  const pq = [[0, u.x, u.y]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = pq.shift();
    if (cost > best.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;
      const step = moveCost(u, nx, ny);
      if (step >= 99) continue;
      const nc = cost + step;
      if (nc > budget) continue;
      if (nc < (best.get(key(nx, ny)) ?? 999)) {
        best.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        pq.push([nc, nx, ny]);
      }
    }
  }
  const stops = new Map();
  for (const [k, cost] of best) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(x, y);
    if (!occ || occ === u) stops.set(k, { x, y, cost });
  }
  return { stops, prev };
}
function pathTo(u, tx, ty) {
  const { prev } = reachable(u);
  const path = [];
  let k = key(tx, ty);
  while (k && k !== key(u.x, u.y)) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = prev.get(k);
  }
  return path;
}
// Weapon range from a tile, hill bonus included for ranged weapons.
function rangeAt(u, x, y) {
  let [lo, hi] = u.range;
  if (hi >= 2 && terrainChar(x, y) === 'H') hi += 1;
  return [lo, hi];
}
function tilesInRange(u, x, y, range) {
  const [lo, hi] = range || rangeAt(u, x, y);
  const out = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) out.push({ x: tx, y: ty });
  }
  return out;
}
// Every tile a unit could strike next turn (move + weapon range).
function threatTiles(u) {
  const { stops } = reachable(u);
  const set = new Set();
  for (const s of stops.values()) {
    for (const t of tilesInRange(u, s.x, s.y)) set.add(key(t.x, t.y));
  }
  return set;
}
function dangerSet() {
  const set = new Set();
  for (const e of alive('enemy')) {
    for (const k of threatTiles(e)) set.add(k);
  }
  return set;
}
function targetsFrom(u, x, y) {
  const [lo, hi] = rangeAt(u, x, y);
  return alive().filter(v => v.side !== u.side && dist({ x, y }, v) >= lo && dist({ x, y }, v) <= hi);
}
function healTargetsFrom(u, x, y, range) {
  const [lo, hi] = range || [1, 1];
  return alive(u.side).filter(v => v !== u && dist({ x, y }, v) >= lo && dist({ x, y }, v) <= hi && v.hp < v.maxhp);
}

// ---------------------------------------------------------------- combat
const TRIANGLE = { sword: 'axe', axe: 'lance', lance: 'sword' };
function triangleMod(att, def) {
  if (TRIANGLE[att.weapon] === def.weapon) return { hit: 10, dmg: 2 };
  if (TRIANGLE[def.weapon] === att.weapon) return { hit: -10, dmg: -2 };
  return { hit: 0, dmg: 0 };
}
// Full damage forecast: what the panel shows and what the bot scores with.
function forecast(att, def, opts) {
  opts = opts || {};
  const ax = opts.ax ?? att.x, ay = opts.ay ?? att.y;
  const tri = triangleMod(att, def);
  const dTerr = terrainAt(def.x, def.y);
  const aTerr = terrainAt(ax, ay);
  let atkPow = effAtk(att) + tri.dmg + (opts.bonusDmg || 0);
  if (att.antiCav && (def.mounted || def.fly)) atkPow += 6;
  if (att.antiFly && def.fly) atkPow += 6;
  const guard = opts.ignoreDef ? 0 : (att.magic ? def.res : def.def) + (def.fly ? 0 : dTerr.def);
  let dmg = Math.max(0, atkPow - guard);
  if (opts.powerMul) dmg = Math.floor(dmg * opts.powerMul);
  if (def.statuses.shield) dmg = Math.floor(dmg / 2);
  let hit = 88 + att.skl * 2 + Math.floor(att.luk / 2) + tri.hit
    - (effSpd(def) * 2 + def.luk) - (def.fly ? 0 : dTerr.avo);
  if (att.range[1] >= 2 && terrainChar(ax, ay) === 'H') hit += 15;
  if (C && C.difficulty === 'hardcore' && att.side === 'enemy') hit += 8;
  hit = clamp(hit, 5, 100);
  let crit = Math.floor(att.skl / 2) + (att.critBonus || 0) - def.luk;
  if (att.cls === 'rogue' && terrainChar(ax, ay) === 'F') crit += 15;
  crit = clamp(crit, 0, 60);
  const doubles = effSpd(att) - effSpd(def) >= 4;
  // Counter: defender strikes back if attacker stands in their range.
  let counter = null;
  const dRange = rangeAt(def, def.x, def.y);
  const dd = Math.abs(ax - def.x) + Math.abs(ay - def.y);
  if (!opts.noCounter && !def.healer && dd >= dRange[0] && dd <= dRange[1]) {
    counter = forecast(def, att, { ax: def.x, ay: def.y, noCounter: true });
    // forecast() reads att position for terrain; patch defender-side tile:
    counter = counterFrom(def, att, ax, ay);
  }
  return {
    att, def, dmg, hit, crit, doubles, hits: doubles ? 2 : 1,
    counter, lethal: dmg * (doubles ? 2 : 1) >= def.hp,
    tri: tri.dmg > 0 ? 'adv' : tri.dmg < 0 ? 'dis' : '',
    terrainDef: def.fly ? 0 : dTerr.def, terrainAvo: def.fly ? 0 : dTerr.avo,
    expected: dmg * (doubles ? 2 : 1) * hit / 100,
  };
}
// Counter forecast where the "defender" (original attacker) stands at ax,ay.
function counterFrom(att, def, defX, defY) {
  const tri = triangleMod(att, def);
  const dTerr = terrainAt(defX, defY);
  let atkPow = effAtk(att) + tri.dmg;
  if (att.antiCav && (def.mounted || def.fly)) atkPow += 6;
  if (att.antiFly && def.fly) atkPow += 6;
  const guard = (att.magic ? def.res : def.def) + (def.fly ? 0 : dTerr.def);
  let dmg = Math.max(0, atkPow - guard);
  if (def.statuses.shield) dmg = Math.floor(dmg / 2);
  let hit = 88 + att.skl * 2 + Math.floor(att.luk / 2) + tri.hit
    - (effSpd(def) * 2 + def.luk) - (def.fly ? 0 : dTerr.avo);
  if (att.range[1] >= 2 && terrainChar(att.x, att.y) === 'H') hit += 15;
  hit = clamp(hit, 5, 100);
  const crit = clamp(Math.floor(att.skl / 2) + (att.critBonus || 0) - def.luk, 0, 60);
  const doubles = effSpd(att) - effSpd(def) >= 4;
  return { att, def, dmg, hit, crit, doubles, hits: doubles ? 2 : 1, counter: null,
    lethal: dmg * (doubles ? 2 : 1) >= def.hp, expected: dmg * (doubles ? 2 : 1) * hit / 100 };
}
function healAmount(u, mul) { return Math.round((u.atk + 8) * (mul || 1)); }

// ------------------------------------------------------------ XP & levels
function gainXp(u, amount, why) {
  if (u.side !== 'player' || u.hp <= 0) return;
  const r = rosterEntry(u.heroId);
  r.xp += amount;
  G.xpGains[u.heroId] = (G.xpGains[u.heroId] || 0) + amount;
  floater(u, '+' + amount + ' XP', 'xp');
  while (r.xp >= 100) {
    r.xp -= 100;
    r.level++; u.level = r.level;
    const cls = D.CLASSES[u.cls];
    const gains = [];
    for (const k of ['hp', 'atk', 'def', 'res', 'spd', 'skl', 'luk']) {
      if (rand() * 100 < cls.growth[k]) {
        r.gains[k]++; u[k === 'hp' ? 'maxhp' : k]++;
        if (k === 'hp') u.hp++;
        gains.push(k.toUpperCase() + ' +1');
      }
    }
    if (!gains.length) { r.gains.hp++; u.maxhp++; u.hp++; gains.push('HP +1'); }
    G.levelups.push({ name: u.name, face: u.face, level: r.level, gains });
    logLine(`⬆️ <b>${u.name}</b> reached level ${r.level}! ${gains.join(' · ')}`, 'good');
    floater(u, 'LEVEL UP!', 'crit');
    SFX.level();
  }
}

// --------------------------------------------------------- damage & death
function applyDamage(target, amount, source) {
  target.hp = Math.max(0, target.hp - amount);
  if (source) source.damageDealt += amount;
  if (target.hp <= 0) killUnit(target, source);
}
function killUnit(u, source) {
  logLine(u.side === 'player'
    ? `💀 <b>${u.name}</b> has fallen!`
    : `⚔️ <b>${u.name}</b> is defeated!`, u.side === 'player' ? '' : 'good');
  if (source) {
    source.kills++;
    if (source.side === 'player') {
      rosterEntry(source.heroId).kills++;
      C.totalKills++;
      G.stats.kills++;
      const gold = Math.round((40 + u.level * 12 + (u.boss ? 300 : 0)) * D.DIFFICULTIES[C.difficulty].goldMul);
      C.gold += gold; G.stats.gold += gold;
      logLine(`🪙 Spoils: <b>${gold} gold</b>.`, 'good');
    }
  }
  if (u.side === 'player') {
    G.stats.lost++;
    if (C.classic) rosterEntry(u.heroId).alive = false;
    if (G.sel === u) clearSelection();
  }
  checkEnd();
}
function floater(u, text, cls) {
  if (INSTANT && SHOT) return;
  const board = document.querySelector('.board');
  if (!board) return;
  const r = board.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'floater ' + (cls || '');
  el.textContent = text;
  el.style.left = (r.left + (u.x + 0.5) * (r.width / W)) + 'px';
  el.style.top = (r.top + u.y * (r.height / H) + 6) + 'px';
  $floaters.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}
const sleep = ms => INSTANT ? Promise.resolve() : new Promise(res => setTimeout(res, ms));

// One strike (with hit/crit rolls). Returns damage dealt.
async function strike(att, def, fc, opts) {
  opts = opts || {};
  const el = document.querySelector(`[data-uid="${att.uid}"]`);
  if (el && !INSTANT) { el.classList.add('lunge'); await sleep(150); el.classList.remove('lunge'); }
  if (rand() * 100 >= fc.hit) {
    floater(def, 'MISS', 'miss'); SFX.miss();
    logLine(`💨 <b>${att.name}</b> misses ${def.name}.`);
    return 0;
  }
  const crit = rand() * 100 < fc.crit;
  const dmg = crit ? fc.dmg * 3 : fc.dmg;
  if (crit) { G.stats.crits += att.side === 'player' ? 1 : 0; SFX.crit(); }
  else SFX.hit();
  floater(def, (crit ? '💥 ' : '') + '-' + dmg, crit ? 'crit' : '');
  const del = document.querySelector(`[data-uid="${def.uid}"]`);
  if (del && !INSTANT) del.classList.add('hurt');
  applyDamage(def, dmg, att);
  logLine(`${crit ? '💥 <b>CRITICAL!</b> ' : ''}<b>${att.name}</b> hits ${def.name} for <b>${dmg}</b>.`);
  if (opts.status && def.hp > 0) applyStatus(def, opts.status, 3);
  render();
  await sleep(300);
  return dmg;
}
function applyStatus(u, status, turns) {
  u.statuses[status] = Math.max(u.statuses[status] || 0, turns);
  const info = D.STATUS_INFO[status];
  logLine(`${info.icon} <b>${u.name}</b> is afflicted with ${info.name}.`);
  floater(u, info.icon + ' ' + info.name, 'miss');
}

// Full attack exchange: strike, counter, follow-up doubles.
async function resolveAttack(att, def, opts) {
  opts = opts || {};
  const fc = forecast(att, def, opts);
  let dealt = await strike(att, def, fc, opts);
  if (def.hp > 0 && fc.counter && att.hp > 0) {
    dealt -= 0; // counter handled below
    await strike(def, att, fc.counter);
  }
  if (def.hp > 0 && att.hp > 0 && fc.doubles) {
    await strike(att, def, fc, opts);
  } else if (def.hp > 0 && att.hp > 0 && fc.counter && fc.counter.doubles) {
    await strike(def, att, fc.counter);
  }
  if (att.side === 'player' && att.hp > 0) {
    gainXp(att, def.hp <= 0 ? 42 : 15, 'combat');
  }
  if (def.side === 'player' && def.hp > 0 && fc.counter) gainXp(def, 6, 'counter');
  return dealt;
}

// ---------------------------------------------------------------- actions
function clearSelection() {
  G.sel = null; G.menu = false; G.targeting = null;
  G.forecast = null; G.skillPreview = null; G.undo = null;
}
function selectUnit(u) {
  G.sel = u; G.menu = false; G.targeting = null; G.forecast = null;
  G.skillPreview = null; G.undo = null;
  G.cursor = { x: u.x, y: u.y };
  SFX.select();
  render();
}
async function doMove(u, tx, ty) {
  const path = pathTo(u, tx, ty);
  G.undo = { x: u.x, y: u.y, movedTiles: u.movedTiles };
  u.movedTiles += path.length;
  u.x = tx; u.y = ty; u.moved = true;
  G.cursor = { x: tx, y: ty };
  SFX.move();
  render();
  await sleep(190);
}
function finishAction(u) {
  u.acted = true; u.moved = true;
  clearSelection();
  render();
  maybeAutoEnd();
}
function maybeAutoEnd() {
  if (G.phase !== 'player' || G.over || G.busy || G.botMode) return;
  if (alive('player').every(u => u.acted)) endPlayerPhase();
}
async function doAttack(att, def, opts) {
  G.busy = true; G.forecast = null; G.targeting = null; G.menu = false;
  render();
  await resolveAttack(att, def, opts);
  G.busy = false;
  if (!G.over) finishAction(att);
  render();
}
async function doHeal(u, target, mul, cleanse) {
  G.busy = true; G.targeting = null; G.menu = false;
  const amount = Math.min(healAmount(u, mul), target.maxhp - target.hp);
  target.hp += amount; u.healed += amount; G.stats.heals++;
  if (cleanse) target.statuses = {};
  floater(target, '+' + amount, 'heal');
  logLine(`🕊️ <b>${u.name}</b> heals ${target.name} for <b>${amount}</b>${cleanse ? ' and cleanses all status' : ''}.`, 'good');
  SFX.heal();
  gainXp(u, 24, 'heal');
  render();
  await sleep(320);
  G.busy = false;
  finishAction(u);
}
async function doSkill(u, target, tile) {
  const sk = D.SKILLS[u.skill];
  G.busy = true; G.targeting = null; G.menu = false; G.skillPreview = null; G.forecast = null;
  u.cooldown = sk.cd + 1; // ticks down at own phase start
  if (u.side === 'player') G.stats.skills++;
  SFX.skill();
  logLine(`${sk.icon} <b>${u.name}</b> uses <b>${sk.name}</b>!`, u.side === 'player' ? 'good' : '');
  if (sk.kind === 'shield') {
    u.statuses.shield = 2;
    floater(u, '🛡️ Shield', 'heal');
    gainXp(u, 8, 'skill');
    render(); await sleep(280);
  } else if (sk.kind === 'rally') {
    let buffed = 0;
    for (const a of alive(u.side)) {
      if (a !== u && dist(a, u) === 1) { a.statuses.atkup = 2; floater(a, '⬆️ +3 ATK', 'heal'); buffed++; }
    }
    logLine(`📣 ${buffed} ally(ies) gain +3 ATK.`, 'good');
    gainXp(u, 10, 'skill');
    render(); await sleep(320);
  } else if (sk.kind === 'gale') {
    // Act-ending skill that grants a fresh move instead.
    u.acted = true; u.moved = false; u.movedTiles = 0;
    G.busy = false;
    G.sel = u; G.menu = false; G.undo = null;
    logLine(`🪽 <b>${u.name}</b> rides the gale — move again!`, 'good');
    render();
    return;
  } else if (sk.kind === 'heal') {
    G.busy = false;
    await doHeal(u, target, 2, true);
    return;
  } else if (sk.kind === 'aoe') {
    const cx = tile.x, cy = tile.y;
    const victims = alive().filter(v => v.side !== u.side && Math.abs(v.x - cx) <= sk.radius && Math.abs(v.y - cy) <= sk.radius);
    for (const v of victims) {
      if (v.hp <= 0) continue;
      const fc = forecast(u, v, { powerMul: sk.power, noCounter: true });
      fc.doubles = false; fc.hits = 1;
      await strike(u, v, fc, { status: sk.status });
    }
    if (u.side === 'player') gainXp(u, victims.some(v => v.hp <= 0) ? 30 : 14, 'skill');
    render(); await sleep(200);
  } else if (sk.kind === 'pierce' || sk.kind === 'charge' || sk.kind === 'poison' || sk.kind === 'slow' || sk.kind === 'drain') {
    const opts = {};
    if (sk.kind === 'pierce') opts.ignoreDef = true;
    if (sk.kind === 'charge') opts.bonusDmg = u.movedTiles * 2;
    if (sk.kind === 'poison') { opts.status = 'poison'; opts.noCounter = true; }
    if (sk.kind === 'slow') { opts.status = 'slow'; }
    const before = target.hp;
    await resolveAttack(u, target, opts);
    if (sk.kind === 'drain' && u.hp > 0) {
      const drained = Math.floor((before - Math.max(0, target.hp)) / 2);
      if (drained > 0) {
        u.hp = Math.min(u.maxhp, u.hp + drained);
        floater(u, '+' + drained, 'heal');
        logLine(`🩸 <b>${u.name}</b> drains ${drained} HP.`);
      }
    }
  }
  G.busy = false;
  if (!G.over) finishAction(u);
  render();
}
function doVisit(u) {
  const k = key(u.x, u.y);
  if (!G.visited.has(k)) {
    G.visited.add(k);
    G.stats.villages++;
    const roll = rand();
    if (roll < 0.55) {
      const gold = ri(250, 450);
      C.gold += gold; G.stats.gold += gold;
      logLine(`🏠 The village elder presses <b>${gold} gold</b> into ${u.name}’s hands.`, 'good');
      floater(u, '+' + gold + ' 🪙', 'heal'); SFX.coin();
    } else if (roll < 0.8) {
      C.potions++;
      logLine(`🏠 The village gifts a <b>Vulnerary</b> (stock: ${C.potions}).`, 'good');
      floater(u, '+🧪', 'heal'); SFX.coin();
    } else {
      u.hp = u.maxhp;
      logLine(`🏠 The village tends <b>${u.name}</b> back to full health.`, 'good');
      floater(u, 'FULL HP', 'heal'); SFX.heal();
    }
    gainXp(u, 10, 'visit');
  } else {
    logLine(`🏠 The village has already given what it can.`, 'sys');
  }
  finishAction(u);
}
function doSeize(u) {
  logLine(`🚩 <b>${u.name}</b> seizes the ${terrainAt(u.x, u.y).name}! The banner flies again.`, 'good');
  gainXp(u, 30, 'seize');
  winChapter();
}
function doPotion(u) {
  if (C.potions <= 0) return;
  C.potions--; G.stats.potions++;
  const amount = Math.min(15, u.maxhp - u.hp);
  u.hp += amount;
  floater(u, '+' + amount, 'heal');
  logLine(`🧪 <b>${u.name}</b> drinks a Vulnerary (+${amount} HP).`, 'good');
  SFX.heal();
  finishAction(u);
}
function doWait(u) {
  logLine(`⏳ <b>${u.name}</b> waits.`, 'sys');
  finishAction(u);
}
function doUndo(u) {
  if (!G.undo) return;
  u.x = G.undo.x; u.y = G.undo.y; u.movedTiles = G.undo.movedTiles;
  u.moved = false; G.undo = null; G.menu = false;
  G.cursor = { x: u.x, y: u.y };
  SFX.select();
  render();
}

// ------------------------------------------------------------ phase flow
function phaseStartTicks(side) {
  for (const u of alive(side)) {
    u.acted = false; u.moved = false; u.movedTiles = 0;
    if (u.cooldown > 0) u.cooldown--;
    const t = terrainAt(u.x, u.y);
    if (t.heal && u.hp < u.maxhp) {
      const amt = Math.min(Math.ceil(u.maxhp * t.heal), u.maxhp - u.hp);
      u.hp += amt;
      floater(u, '+' + amt, 'heal');
      logLine(`🏰 <b>${u.name}</b> recovers ${amt} HP on the ${t.name}.`, side === 'player' ? 'good' : '');
    }
    if (t.burn && !u.fly) {
      floater(u, '-' + t.burn + ' 🌋', 'miss');
      logLine(`🌋 Ash scorches <b>${u.name}</b> for ${t.burn}.`);
      applyDamage(u, t.burn, null);
    }
    if (u.hp <= 0) continue;
    for (const [status, dmg] of [['poison', 4], ['burn', 3]]) {
      if (u.statuses[status]) {
        floater(u, '-' + dmg + ' ' + D.STATUS_INFO[status].icon, 'miss');
        logLine(`${D.STATUS_INFO[status].icon} ${D.STATUS_INFO[status].name} hurts <b>${u.name}</b> for ${dmg}.`);
        applyDamage(u, dmg, null);
      }
    }
    if (u.hp <= 0) continue;
    if (u.statuses.stun) {
      u.acted = true; u.moved = true;
      logLine(`💫 <b>${u.name}</b> is stunned and loses the turn.`);
    }
    for (const s of Object.keys(u.statuses)) {
      u.statuses[s]--;
      if (u.statuses[s] <= 0) delete u.statuses[s];
    }
  }
}
function showBanner(main, sub) {
  const b = document.getElementById('banner');
  if (!b || INSTANT) return;
  b.innerHTML = esc(main) + (sub ? `<small>${esc(sub)}</small>` : '');
  b.classList.add('show');
  setTimeout(() => b.classList.remove('show'), 1050);
}
async function endPlayerPhase() {
  if (G.phase !== 'player' || G.over || G.busy) return;
  clearSelection();
  G.phase = 'enemy';
  SFX.phase();
  showBanner('ENEMY PHASE', `Turn ${G.turn} · ${G.ch.short}`);
  logLine(`🌙 <b>Enemy phase</b> — turn ${G.turn}.`, 'sys');
  spawnWaves();
  render();
  await sleep(650);
  phaseStartTicks('enemy');
  render();
  await enemyPhase();
  if (G.over) return;
  G.turn++;
  // Defend objective: survive the stated number of full turns.
  if (G.ch.objective === 'defend' && G.turn > G.ch.defendTurns) { winChapter(); return; }
  G.phase = 'player';
  SFX.phase();
  showBanner('PLAYER PHASE', `Turn ${G.turn} · ${objectiveText()}`);
  logLine(`☀️ <b>Player phase</b> — turn ${G.turn}.`, 'sys');
  phaseStartTicks('player');
  const first = alive('player').find(u => !u.acted);
  if (first) G.cursor = { x: first.x, y: first.y };
  render();
  maybeAutoEnd();
}
function spawnWaves() {
  for (const wave of G.ch.waves) {
    if (wave.turn === G.turn && !G.wavesSpawned.has(wave.turn)) {
      G.wavesSpawned.add(wave.turn);
      for (const [type, x, y, lb] of wave.foes) {
        let sx = x, sy = y;
        if (unitAt(sx, sy)) {
          outer: for (let r = 1; r < 4; r++) {
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < W && ny < H && !unitAt(nx, ny)) { sx = nx; sy = ny; break outer; }
            }
          }
        }
        const u = makeFoeUnit(type, sx, sy, lb);
        G.units.push(u);
        floater(u, '⚠️', 'crit');
      }
      logLine(`⚠️ <b>Reinforcements!</b> ${wave.foes.length} more foes arrive.`, '');
      showBanner('REINFORCEMENTS', 'More foes take the field');
    }
  }
  // One-turn warning so the player can brace.
  for (const wave of G.ch.waves) {
    if (wave.turn === G.turn + 1) {
      logLine(`🔭 Scouts report reinforcements next turn…`, 'sys');
    }
  }
}
function checkEnd() {
  if (!G || G.over) return;
  const lord = G.units.find(u => u.lord);
  if (lord && lord.hp <= 0) return loseChapter('Alden has fallen. The banner falls with him.');
  if (!alive('player').length) return loseChapter('The whole company is down.');
  const foes = alive('enemy');
  const pendingWaves = G.ch.waves.some(w => !G.wavesSpawned.has(w.turn));
  if (G.ch.objective === 'rout' && !foes.length && !pendingWaves) return winChapter();
  if (G.ch.objective === 'boss' && !foes.some(u => u.boss)) return winChapter();
  if (G.ch.objective === 'defend' && !foes.length && !pendingWaves) return winChapter();
}
function chapterScore() {
  const s = G.stats;
  const par = G.ch.par;
  let score = 1000 + s.kills * 120 + s.villages * 150 + s.crits * 40
    + Math.max(0, (par - G.turn + 1)) * 90 - s.lost * 350 - Math.max(0, G.turn - par) * 45;
  if (G.won) score += 500;
  score = Math.max(0, score);
  const grade = score >= 2400 ? 'S' : score >= 1900 ? 'A' : score >= 1400 ? 'B' : 'C';
  return { score, grade };
}
function mvpUnit() {
  const pool = G.units.filter(u => u.side === 'player');
  pool.sort((a, b) => (b.kills * 100 + b.damageDealt + b.healed) - (a.kills * 100 + a.damageDealt + a.healed));
  return pool[0] || null;
}
function winChapter() {
  if (G.over) return;
  G.over = true; G.won = true;
  const bonus = Math.round((500 + G.chapter * 120) * D.DIFFICULTIES[C.difficulty].goldMul);
  C.gold += bonus; G.stats.gold += bonus; G.clearBonus = bonus;
  if (!C.cleared.includes(G.chapter)) C.cleared.push(G.chapter);
  const { grade } = chapterScore();
  const prev = C.grades[G.chapter];
  if (!prev || 'SABC'.indexOf(grade) < 'SABC'.indexOf(prev)) C.grades[G.chapter] = grade;
  const rec = records();
  rec.chaptersCleared = Math.max(rec.chaptersCleared || 0, C.cleared.length);
  rec.bestGrade = !rec.bestGrade || 'SABC'.indexOf(grade) < 'SABC'.indexOf(rec.bestGrade) ? grade : rec.bestGrade;
  if (G.chapter === D.CHAPTERS.length - 1) rec.campaignWins = (rec.campaignWins || 0) + 1;
  saveRecords(rec);
  saveCampaign();
  SFX.victory();
  screen = 'end';
  render();
}
function loseChapter(reason) {
  if (G.over) return;
  G.over = true; G.won = false; G.loseReason = reason;
  SFX.defeat();
  screen = 'end';
  render();
}

// --------------------------------------------------------------- enemy AI
// Scores every (reachable tile × target) with the same forecast the player
// sees: kills first, then focus-fire on the wounded, healers and mages are
// prized targets, defensive terrain is a tiebreaker, ranged units keep
// their distance. Healers mend, bosses drop area skills on clusters.
function targetValue(att, def, fc) {
  let v = fc.expected * 10;
  if (fc.lethal) v += 400 + (def.lord ? 300 : 0);
  v += (1 - def.hp / def.maxhp) * 60;            // focus the wounded
  if (def.healer) v += 45;
  if (def.magic) v += 30;
  if (def.lord) v += 15;
  if (def.boss) v += 70; // boss-objective chapters: focus the boss
  if (fc.counter) v -= fc.counter.expected * 7;  // respect the counter
  if (fc.counter && fc.counter.lethal) v -= 160;
  return v;
}
function bestAttackFrom(u, side) {
  const { stops } = reachable(u);
  let best = null;
  for (const s of stops.values()) {
    const terr = terrainAt(s.x, s.y);
    const terrBonus = (u.fly ? 0 : terr.def * 4 + terr.avo * 0.25);
    for (const t of targetsFrom(u, s.x, s.y)) {
      const fc = forecast(u, t, { ax: s.x, ay: s.y });
      let score = targetValue(u, t, fc) + terrBonus;
      // Price in next-phase focus fire on the tile we'd end the turn on.
      const threats = alive(u.side === 'player' ? 'enemy' : 'player')
        .filter(f => f !== t && dist(s, f) <= effMove(f) + f.range[1])
        .map(f => Math.max(0, effAtk(f) - (f.magic ? u.res : u.def) - (u.fly ? 0 : terr.def)))
        .sort((a, b) => b - a).slice(0, 3);
      score -= Math.min(90, threats.reduce((a, b) => a + b, 0)) * (u.hp < u.maxhp * 0.5 || u.lord ? 6 : 3);
      if (u.range[1] >= 2 && dist(s, t) === 1) score -= 25; // ranged: keep distance
      if (u.skill && u.cooldown <= 0) {
        const sk = D.SKILLS[u.skill];
        if (sk.kind === 'pierce' && t.def >= 8) score += 30;
        if (sk.kind === 'charge') score += s.cost * 6;
        if (sk.kind === 'poison' && !t.statuses.poison) score += 25;
        if (sk.kind === 'slow' && !t.statuses.slow) score += 25;
      }
      if (!best || score > best.score) best = { score, x: s.x, y: s.y, target: t, fc };
    }
  }
  return best;
}
function bestHealFrom(u) {
  const { stops } = reachable(u);
  let best = null;
  for (const s of stops.values()) {
    for (const t of healTargetsFrom(u, s.x, s.y)) {
      const missing = t.maxhp - t.hp;
      const score = Math.min(healAmount(u), missing) * 9 + (t.boss ? 120 : 0)
        + (1 - t.hp / t.maxhp) * 80;
      if (!best || score > best.score) best = { score, x: s.x, y: s.y, target: t };
    }
  }
  return best;
}
function bestAoeTile(u) {
  const sk = D.SKILLS[u.skill];
  const { stops } = reachable(u);
  let best = null;
  for (const s of stops.values()) {
    for (const t of tilesInRange(u, s.x, s.y, sk.range)) {
      const victims = alive().filter(v => v.side !== u.side
        && Math.abs(v.x - t.x) <= sk.radius && Math.abs(v.y - t.y) <= sk.radius);
      if (victims.length < 2) continue;
      let score = 0;
      for (const v of victims) {
        const fc = forecast(u, v, { ax: s.x, ay: s.y, powerMul: sk.power, noCounter: true });
        score += fc.expected * 10 + (fc.lethal ? 250 : 0);
      }
      if (!best || score > best.score) best = { score, x: s.x, y: s.y, tile: t, count: victims.length };
    }
  }
  return best;
}
// Advance toward the nearest foe (or hold defensive ground) when no attack
// is in reach this turn.
function advanceTile(u, goalFn) {
  const { stops } = reachable(u);
  const foes = alive(u.side === 'player' ? 'enemy' : 'player');
  let best = null;
  for (const s of stops.values()) {
    const terr = terrainAt(s.x, s.y);
    let score = (u.fly ? 0 : terr.def * 5 + terr.avo * 0.3) - s.cost * 0.4;
    if (goalFn) score += goalFn(s);
    else if (foes.length) {
      const nearest = Math.min(...foes.map(f => dist(s, f)));
      score -= nearest * 7;
      // Don't walk into a firing squad for free: price the focus fire
      // this tile would draw next phase, hardest for the lord / wounded.
      const threats = foes
        .filter(f => dist(s, f) <= effMove(f) + f.range[1])
        .map(f => Math.max(0, effAtk(f) - (f.magic ? u.res : u.def) - (u.fly ? 0 : terr.def)))
        .sort((a, b) => b - a).slice(0, 3);
      const weight = u.lord ? 9 : u.hp < u.maxhp * 0.5 ? 7 : 4;
      score -= Math.min(110, threats.reduce((a, b) => a + b, 0)) * weight;
    }
    if (!best || score > best.score) best = { score, x: s.x, y: s.y };
  }
  return best;
}
async function aiTakeTurn(u) {
  if (u.hp <= 0 || u.acted || G.over) return;
  G.cursor = { x: u.x, y: u.y };
  render();
  await sleep(230);
  const sk = u.skill ? D.SKILLS[u.skill] : null;
  // Healers mend first.
  if (u.healer) {
    const heal = bestHealFrom(u);
    if (heal && heal.score > 60) {
      if (heal.x !== u.x || heal.y !== u.y) await doMoveSilent(u, heal.x, heal.y);
      await doHealAi(u, heal.target);
      u.acted = true; render(); return;
    }
  }
  // Area skills on clusters (bosses especially).
  if (sk && sk.kind === 'aoe' && u.cooldown <= 0) {
    const aoe = bestAoeTile(u);
    if (aoe && aoe.score > 130) {
      if (aoe.x !== u.x || aoe.y !== u.y) await doMoveSilent(u, aoe.x, aoe.y);
      await doSkillAi(u, null, aoe.tile);
      u.acted = true; render(); return;
    }
  }
  // Rally / warcry when friends are adjacent and unbuffed.
  if (sk && sk.kind === 'rally' && u.cooldown <= 0) {
    const friends = alive(u.side).filter(a => a !== u && dist(a, u) === 1 && !a.statuses.atkup);
    if (friends.length >= 2) {
      await doSkillAi(u, null, null);
      u.acted = true; render(); return;
    }
  }
  const attack = u.healer ? null : bestAttackFrom(u);
  if (attack && attack.score > -40) {
    if (attack.x !== u.x || attack.y !== u.y) await doMoveSilent(u, attack.x, attack.y);
    // Spend the skill when it clearly helps.
    let opts = {};
    let useSkill = false;
    if (sk && u.cooldown <= 0) {
      if (sk.kind === 'pierce' && attack.target.def >= 7) useSkill = true;
      if (sk.kind === 'charge' && u.movedTiles >= 3) useSkill = true;
      if (sk.kind === 'poison' && !attack.target.statuses.poison && dist(u, attack.target) <= 2) useSkill = true;
      if (sk.kind === 'slow' && !attack.target.statuses.slow) useSkill = true;
      if (sk.kind === 'drain' && u.hp < u.maxhp * 0.7) useSkill = true;
    }
    if (useSkill) await doSkillAi(u, attack.target, null);
    else await resolveAttack(u, attack.target, opts);
    u.acted = true; render(); return;
  }
  // Shield up when exposed, otherwise advance / hold.
  if (sk && sk.kind === 'shield' && u.cooldown <= 0 && u.hp < u.maxhp * 0.65) {
    await doSkillAi(u, null, null);
    u.acted = true; render(); return;
  }
  const dest = advanceTile(u);
  if (dest && (dest.x !== u.x || dest.y !== u.y)) await doMoveSilent(u, dest.x, dest.y);
  u.acted = true;
  render();
  await sleep(140);
}
async function doMoveSilent(u, tx, ty) {
  const path = pathTo(u, tx, ty);
  u.movedTiles += path.length;
  u.x = tx; u.y = ty; u.moved = true;
  G.cursor = { x: tx, y: ty };
  SFX.move();
  render();
  await sleep(210);
}
// AI variants skip player-only bookkeeping (XP, auto-end) in doHeal/doSkill.
async function doHealAi(u, target) {
  const amount = Math.min(healAmount(u), target.maxhp - target.hp);
  target.hp += amount; u.healed += amount;
  floater(target, '+' + amount, 'heal');
  logLine(`🕯️ <b>${u.name}</b> heals ${target.name} for <b>${amount}</b>.`);
  SFX.heal();
  render();
  await sleep(300);
}
async function doSkillAi(u, target, tile) {
  const sk = D.SKILLS[u.skill];
  u.cooldown = sk.cd + 1;
  SFX.skill();
  logLine(`${sk.icon} <b>${u.name}</b> uses <b>${sk.name}</b>!`);
  if (sk.kind === 'shield') {
    u.statuses.shield = 2;
    floater(u, '🛡️ Shield', 'heal');
    render(); await sleep(260);
  } else if (sk.kind === 'rally') {
    for (const a of alive(u.side)) {
      if (a !== u && dist(a, u) === 1) { a.statuses.atkup = 2; floater(a, '⬆️ +3 ATK', 'heal'); }
    }
    render(); await sleep(300);
  } else if (sk.kind === 'aoe') {
    const victims = alive().filter(v => v.side !== u.side
      && Math.abs(v.x - tile.x) <= sk.radius && Math.abs(v.y - tile.y) <= sk.radius);
    for (const v of victims) {
      if (v.hp <= 0) continue;
      const fc = forecast(u, v, { powerMul: sk.power, noCounter: true });
      fc.doubles = false; fc.hits = 1;
      await strike(u, v, fc, { status: sk.status });
    }
    render(); await sleep(180);
  } else {
    const opts = {};
    if (sk.kind === 'pierce') opts.ignoreDef = true;
    if (sk.kind === 'charge') opts.bonusDmg = u.movedTiles * 2;
    if (sk.kind === 'poison') { opts.status = 'poison'; opts.noCounter = true; }
    if (sk.kind === 'slow') opts.status = 'slow';
    const before = target.hp;
    await resolveAttack(u, target, opts);
    if (sk.kind === 'drain' && u.hp > 0) {
      const drained = Math.floor((before - Math.max(0, target.hp)) / 2);
      if (drained > 0) { u.hp = Math.min(u.maxhp, u.hp + drained); floater(u, '+' + drained, 'heal'); }
    }
  }
}
async function enemyPhase() {
  G.busy = true;
  // Healers and bosses act in a sensible order: support, ranged, melee.
  const order = alive('enemy').sort((a, b) =>
    (b.healer ? 2 : b.range[1] >= 2 ? 1 : 0) - (a.healer ? 2 : a.range[1] >= 2 ? 1 : 0));
  for (const u of order) {
    if (G.over) break;
    await aiTakeTurn(u);
  }
  G.busy = false;
  render();
}

// ------------------------------------------------------------- greedy bot
// Headless playtest driver: same forecast logic, plays the player side.
async function botUnitTurn(u) {
  if (u.hp <= 0 || u.acted || G.over) return;
  const sk = u.skill ? D.SKILLS[u.skill] : null;
  // Seize / visit when standing on the tile.
  const here = terrainChar(u.x, u.y);
  if (u.lord && (here === 'G' || here === 'O')) { doSeize(u); return; }
  if (here === 'V' && !G.visited.has(key(u.x, u.y))) { doVisit(u); return; }
  // Potion when badly hurt and no healer can reach.
  if (u.hp <= u.maxhp * 0.45 && C.potions > 0 && !u.healer) { doPotion(u); return; }
  if (u.healer) {
    const heal = bestHealFrom(u);
    if (heal && heal.score > 35) {
      if (heal.x !== u.x || heal.y !== u.y) await doMoveSilent(u, heal.x, heal.y);
      const mul = (sk && sk.kind === 'heal' && u.cooldown <= 0
        && dist(u, heal.target) <= 2 && heal.target.hp < heal.target.maxhp * 0.55) ? 2 : 1;
      if (mul === 2) u.cooldown = sk.cd + 1;
      const amount = Math.min(healAmount(u, mul), heal.target.maxhp - heal.target.hp);
      heal.target.hp += amount; u.healed += amount; G.stats.heals++;
      if (mul === 2) heal.target.statuses = {};
      gainXp(u, 24, 'heal');
      u.acted = true; render(); return;
    }
    // No one to heal: stay behind the line, potion self if hurt.
    if (u.hp < u.maxhp * 0.5 && C.potions > 0) { doPotion(u); return; }
    const dest = advanceTile(u, s => {
      const foes = alive('enemy');
      const nearest = foes.length ? Math.min(...foes.map(f => dist(s, f))) : 9;
      return Math.min(nearest, 5) * 4; // keep a respectful distance
    });
    if (dest && (dest.x !== u.x || dest.y !== u.y)) await doMoveSilent(u, dest.x, dest.y);
    u.acted = true; render(); return;
  }
  if (sk && sk.kind === 'aoe' && u.cooldown <= 0) {
    const aoe = bestAoeTile(u);
    if (aoe && aoe.score > 150) {
      if (aoe.x !== u.x || aoe.y !== u.y) await doMoveSilent(u, aoe.x, aoe.y);
      await doSkill(u, null, aoe.tile);
      return;
    }
  }
  if (sk && sk.kind === 'rally' && u.cooldown <= 0) {
    const friends = alive('player').filter(a => a !== u && dist(a, u) === 1 && !a.statuses.atkup);
    if (friends.length >= 2) { await doSkill(u, null, null); return; }
  }
  const attack = bestAttackFrom(u);
  if (u.hp < u.maxhp * 0.5 && !(attack && attack.fc.lethal)) {
    // Fall back toward the healer instead of trading at half health.
    const dest = advanceTile(u, s => {
      const foes = alive('enemy');
      const nearest = foes.length ? Math.min(...foes.map(f => dist(s, f))) : 9;
      return Math.min(nearest, 7) * 9;
    });
    if (dest && (dest.x !== u.x || dest.y !== u.y)) await doMoveSilent(u, dest.x, dest.y);
    u.acted = true; render(); return;
  }
  if (attack && attack.score > -30) {
    if (attack.x !== u.x || attack.y !== u.y) await doMoveSilent(u, attack.x, attack.y);
    let useSkill = false;
    if (sk && u.cooldown <= 0) {
      if (sk.kind === 'pierce' && attack.target.def >= 7) useSkill = true;
      if (sk.kind === 'charge' && u.movedTiles >= 3) useSkill = true;
      if (sk.kind === 'poison' && !attack.target.statuses.poison && dist(u, attack.target) <= 2) useSkill = true;
    }
    if (useSkill) await doSkill(u, attack.target, null);
    else await doAttack(u, attack.target);
    // Gale Wings: retreat after striking.
    if (u.hp > 0 && sk && sk.kind === 'gale' && u.cooldown <= 0
        && alive('enemy').some(f => dist(f, u) <= effMove(f) + f.range[1])) {
      await doSkill(u, null, null); // grants a fresh move
      clearSelection();
      const dest = advanceTile(u, s => {
        const foes = alive('enemy');
        return foes.length ? Math.min(...foes.map(f => dist(s, f))) * 5 : 0;
      });
      if (dest) await doMoveSilent(u, dest.x, dest.y);
      u.acted = true; render();
    }
    return;
  }
  if (sk && sk.kind === 'shield' && u.cooldown <= 0) {
    const foesNear = alive('enemy').some(f => dist(f, u) <= effMove(f) + f.range[1]);
    if (foesNear && u.hp < u.maxhp * 0.8) { await doSkill(u, null, null); return; }
  }
  // Advance toward objective: seize point, boss, or nearest foe. Visit
  // villages on the way when adjacent.
  const goal = G.ch.objective === 'seize'
    ? findTile(['G', 'O']) : null;
  const dest = advanceTile(u, s => {
    let score = 0;
    if (goal && u.lord) score -= dist(s, goal) * 9;
    if (terrainChar(s.x, s.y) === 'V' && !G.visited.has(key(s.x, s.y))) score += 55;
    if (G.ch.objective === 'defend') score -= Math.abs(s.x - 3) * 4;
    return score;
  });
  if (dest && (dest.x !== u.x || dest.y !== u.y)) await doMoveSilent(u, dest.x, dest.y);
  const landed = terrainChar(u.x, u.y);
  if (u.lord && (landed === 'G' || landed === 'O')) { doSeize(u); return; }
  if (landed === 'V' && !G.visited.has(key(u.x, u.y))) { doVisit(u); return; }
  u.acted = true;
  render();
}
function findTile(chars) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (chars.includes(terrainChar(x, y))) return { x, y };
  }
  return null;
}
async function botPlayChapter(maxTurns) {
  G.botMode = true;
  let guard = 0;
  while (!G.over && G.turn <= (maxTurns || 40) && guard++ < 200) {
    // Healers last so they can mend this turn's wounds.
    const order = alive('player').filter(u => !u.acted)
      .sort((a, b) => (a.healer ? 1 : 0) - (b.healer ? 1 : 0));
    for (const u of order) {
      if (G.over) break;
      await botUnitTurn(u);
    }
    if (G.over) break;
    await endPlayerPhase();
  }
  G.botMode = false;
  render();
  return { won: G.won, turn: G.turn, stats: G.stats, over: G.over };
}
function botCamp() {
  // Sensible camp spending: revive, potions, forge everyone, then tonics.
  for (const h of joinedHeroes()) {
    const r = rosterEntry(h.id);
    if (!r.alive && C.gold >= 800) { campSel = h.id; buyItem('revive'); }
  }
  while (C.potions < 4 && C.gold >= 150) { buyItem('potion'); }
  for (const h of joinedHeroes()) {
    const r = rosterEntry(h.id);
    while (r.alive && r.weaponTier < 3 && C.gold >= 400 + r.weaponTier * 250 + 300) {
      campSel = h.id;
      if (!buyItem('weapon')) break;
    }
  }
  for (const h of joinedHeroes()) {
    const r = rosterEntry(h.id);
    if (!r.alive) continue;
    campSel = h.id;
    if (C.gold >= 900) buyItem('tonic_hp');
    if (C.gold >= 900) buyItem('tonic_atk');
    if (C.gold >= 900) buyItem('tonic_def');
  }
  // Deploy: the lord, this chapter's new joiners (they need XP), then the
  // highest-level heroes up to the slot cap.
  const ch = D.CHAPTERS[C.chapter];
  const poolAll = joinedHeroes().map(h => rosterEntry(h.id)).filter(r => r.alive);
  const maxLv = Math.max(...poolAll.map(r => r.level));
  const pool = poolAll
    .sort((a, b) => {
      const rank = r => (heroDef(r.id).lord ? 1000 : 0)
        + (heroDef(r.id).cls === 'cleric' ? 400 : 0)
        + (heroDef(r.id).joins === C.chapter ? 500 : 0)
        + r.level + (maxLv - r.level) * 2; // catch-up XP for the benched
      return rank(b) - rank(a);
    });
  pool.forEach((r, i) => { r.deployed = i < ch.slots; });
  saveCampaign();
}

// --------------------------------------------------------------- rendering
function headerHtml(extra) {
  return `<header class="bar">
    <div class="logo"><span class="flag">🚩</span> BANNERFALL VALE</div>
    <div class="sub">8 chapters · 9 classes · 15 terrains · 18 skills · 16 foe types</div>
    <div class="spacer"></div>
    ${extra || ''}
    <button class="hbtn" data-act="mute" title="Mute (M)">${muted ? '🔇' : '🔊'}</button>
    <button class="hbtn" data-act="help" title="How to play (H)">? Help</button>
  </header>`;
}
function render() {
  if (G && G.botMode) return; // headless bot: state only, paint at the end
  let html = '';
  if (screen === 'title') html = renderTitle();
  else if (screen === 'camp') html = renderCamp();
  else if (screen === 'battle') html = renderBattle();
  else if (screen === 'end') html = renderEnd();
  if (showHelp) html += renderHelp();
  if (toastMsg) html += `<div class="toast">${esc(toastMsg)}</div>`;
  $app.innerHTML = html;
}
function renderTitle() {
  const save = loadCampaign();
  const rec = records();
  const diff = D.DIFFICULTIES[titleOpts.difficulty];
  const heroes = D.HEROES.map(h => `
    <div class="hero-chip">
      <div class="face" style="border-color:${h.color}">${h.face}</div>
      <div class="hn">${h.name}</div>
      <div class="hc">${D.CLASSES[h.cls].icon} ${D.CLASSES[h.cls].name}${h.joins ? ' · Ch.' + (h.joins + 1) : ''}</div>
    </div>`).join('');
  return headerHtml() + `
  <div class="screen">
    <div class="title-card">
      <div class="kicker">🚩 A STORYBOOK TACTICS CAMPAIGN 🚩</div>
      <h1>BANNER<span class="flag">FALL</span> VALE</h1>
      <div class="numbers">8 chapters · 9 classes · 15 terrains · 18 skills · 16 foe types · 3 difficulties</div>
      <div class="tagline">The Ashen King stole the Vale’s throne. Nine heroes, one banner — take it back, tile by tile.</div>
      <div class="hero-row">${heroes}</div>
    </div>
    <div class="title-cols">
      <div class="panel">
        <h3>⚔️ New campaign</h3>
        <div class="optrow">
          ${Object.entries(D.DIFFICULTIES).map(([k, d]) =>
            `<button class="btn ${titleOpts.difficulty === k ? 'sel' : ''}" data-act="difficulty" data-v="${k}">${d.name}</button>`).join('')}
        </div>
        <div class="opt-desc">${esc(diff.desc)}</div>
        <div class="optrow">
          <button class="btn ${!titleOpts.classic ? 'sel' : ''}" data-act="classic" data-v="0">🌱 Casual — fallen heroes return</button>
          <button class="btn ${titleOpts.classic ? 'sel' : ''}" data-act="classic" data-v="1">💀 Classic — permadeath</button>
        </div>
        <div class="opt-desc">Seed <b>${titleOpts.seed}</b> · <button class="btn" data-act="reseed" style="padding:1px 8px">🎲 reroll</button>
          Same seed, same campaign. Weapon triangle: ⚔️ sword &gt; 🪓 axe &gt; 🔱 lance &gt; ⚔️.</div>
        <button class="bigbtn" data-act="new-campaign">🚩 Raise the Banner — Chapter 1</button>
        ${save ? `<button class="bigbtn alt" data-act="continue" style="margin-top:8px">▶ Continue — Chapter ${save.chapter + 1} · ${save.gold} gold · ${esc(D.DIFFICULTIES[save.difficulty].name)}</button>` : ''}
      </div>
      <div class="panel">
        <h3>📜 How it plays</h3>
        <div class="records">
          🗺️ Grid battles on meadows, rivers, snow passes and ash fields — <b>15 terrains</b> with real rules (forests hide, hills extend bow range, forts heal).<br>
          🎯 Every attack shows a <b>damage forecast</b> first: damage × hits, hit %, crit %, and the counterattack.<br>
          🛡️ <b>18 skills</b> with cooldowns, status effects (poison, burn, stun, slow…), reinforcements, bosses with area attacks.<br>
          🏕️ Between chapters: campaign map, camp shop, weapon forging, deployment choices, level-ups.<br>
          🏆 Itemised victory tally with S/A/B/C grade and an MVP.
        </div>
        <div class="records" style="margin-top:8px;border-top:2px solid var(--paper2);padding-top:7px">
          <b>Records:</b> chapters cleared ${rec.chaptersCleared || 0}/8 ·
          best grade ${rec.bestGrade || '—'} · campaigns won ${rec.campaignWins || 0}
        </div>
      </div>
    </div>
  </div>`;
}
function chapterIcon(i) {
  return ['🌾', '🌉', '🌲', '🏜️', '❄️', '🏰', '🌋', '👑'][i];
}
function renderCamp() {
  const ch = D.CHAPTERS[C.chapter];
  const nodes = D.CHAPTERS.map((c, i) => {
    const x = 7 + i * 12.3, y = [62, 34, 58, 30, 55, 32, 56, 36][i];
    const state = C.cleared.includes(i) ? 'done' : i === C.chapter ? 'now' : 'locked';
    return `<div class="map-node ${state}" style="left:${x}%;top:${y}%">
      <div class="dot">${C.cleared.includes(i) ? '✅' : chapterIcon(i)}</div>
      <div class="mn">${i + 1}. ${esc(c.short)}${C.grades[i] ? ' · ' + C.grades[i] : ''}</div>
    </div>`;
  }).join('');
  const pathPts = D.CHAPTERS.map((c, i) =>
    `${(7 + i * 12.3) * 8},${[62, 34, 58, 30, 55, 32, 56, 36][i] * 2.52}`).join(' ');
  const deployCount = joinedHeroes().filter(h => {
    const r = rosterEntry(h.id);
    return r.alive && (r.deployed || h.lord);
  }).length;
  const rosterRows = joinedHeroes().map(h => {
    const r = rosterEntry(h.id), cls = D.CLASSES[h.cls], s = heroStats(r);
    return `<tr class="${campSel === h.id ? 'sel' : ''} ${r.alive ? '' : 'fallen'}" data-act="camp-select" data-v="${h.id}" style="cursor:pointer">
      <td><button class="deploy-toggle" data-act="deploy" data-v="${h.id}" title="Toggle deployment">${!r.alive ? '💀' : (r.deployed || h.lord) ? '🚩' : '⬜'}</button></td>
      <td style="font-size:19px">${h.face}</td>
      <td><b>${h.name}</b>${h.lord ? ' 👑' : ''} <small style="color:var(--muted)">${cls.icon} ${cls.name} Lv${r.level} · XP ${r.xp}</small></td>
      <td>HP ${s.hp} · ATK ${s.atk}${r.weaponTier ? ' ⚒️' + r.weaponTier : ''}</td>
      <td>DEF ${s.def} RES ${s.res} SPD ${s.spd}</td>
      <td>${D.SKILLS[cls.skill].icon} ${D.SKILLS[cls.skill].name} <small style="color:var(--muted)">· ${r.kills} kills</small></td>
    </tr>`;
  }).join('');
  const selHero = campSel ? heroDef(campSel) : null;
  const shopItems = D.SHOP.map(item => {
    let price = item.price, disabled = C.gold < price, note = '';
    if (item.id === 'weapon' && selHero) {
      const r = rosterEntry(campSel);
      price = 400 + r.weaponTier * 250;
      if (r.weaponTier >= 3) { disabled = true; note = 'MAX tier'; }
    }
    if (item.id === 'revive') {
      const fallen = joinedHeroes().some(h => !rosterEntry(h.id).alive);
      if (!fallen) { disabled = true; note = 'nobody fallen'; }
    }
    if (item.id !== 'potion' && !selHero) disabled = true;
    if (C.gold < price) disabled = true;
    return `<button class="shop-item" data-act="buy" data-v="${item.id}" ${disabled ? 'disabled' : ''}>
      <span class="si-head"><span>${item.icon} ${item.name}</span><span class="si-price">${note || price + ' 🪙'}</span></span>
      <span class="si-desc">${esc(item.desc)}</span>
    </button>`;
  }).join('');
  return headerHtml(`
    <span class="hchip">🪙 <b>${C.gold}</b> gold</span>
    <span class="hchip">🧪 <b>${C.potions}</b> vulneraries</span>
    <span class="hchip">${esc(D.DIFFICULTIES[C.difficulty].name)}${C.classic ? ' · 💀 Classic' : ' · 🌱 Casual'} · seed ${C.seed}</span>
  `) + `
  <div class="camp">
    <div class="camp-main">
      <div class="panel" style="padding:8px">
        <h3>🗺️ Campaign — the road to the Ashen Throne</h3>
        <div class="map-wrap">
          <span class="map-deco" style="left:3%;top:6%">🌲</span>
          <span class="map-deco" style="left:44%;top:78%">🌊</span>
          <span class="map-deco" style="left:70%;top:4%">🏔️</span>
          <span class="map-deco" style="left:90%;top:74%">🌋</span>
          <svg class="map-path" viewBox="0 0 800 252" preserveAspectRatio="none">
            <polyline points="${pathPts}" fill="none" stroke="#fdf6e3" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/>
          </svg>
          ${nodes}
        </div>
      </div>
      <div class="panel chapter-card">
        <div class="ch-name">${chapterIcon(C.chapter)} ${esc(ch.name)}</div>
        <div class="ch-intro">${esc(ch.intro)}</div>
        <div style="display:flex;gap:14px;align-items:center">
          <span class="hchip" style="background:var(--paper2);color:var(--ink)">🎯 ${esc(objectiveFor(ch))}</span>
          <span class="hchip" style="background:var(--paper2);color:var(--ink)">🚩 Deploy ${Math.min(deployCount, ch.slots)}/${ch.slots} heroes</span>
          <span class="hchip" style="background:var(--paper2);color:var(--ink)">👹 ${ch.foes.length} foes${ch.waves.length ? ' + reinforcements' : ''}</span>
          <span style="flex:1"></span>
          <button class="bigbtn" data-act="start-battle" style="width:auto;padding:10px 30px">⚔️ To Battle!</button>
        </div>
      </div>
      <div class="panel intel">
        <h3>🔭 Scout report — ${esc(ch.short)}</h3>
        <div style="display:flex;gap:26px">
          <div style="flex:1">
            ${[...new Set(ch.foes.map(f => f[0]))].map(t => {
              const e = D.ENEMY_TYPES[t];
              const n = ch.foes.filter(f => f[0] === t).length;
              return `<div class="row"><span>${e.face} ${esc(e.name)}${e.boss ? ' 💀 BOSS' : ''} ×${n}</span><b>${e.weapon} · rng ${e.range[0]}–${e.range[1]}${e.skill ? ' · ' + D.SKILLS[e.skill].icon + ' ' + D.SKILLS[e.skill].name : ''}</b></div>`;
            }).join('')}
          </div>
          <div style="flex:1">
            <div class="row"><span>🗺️ Ground</span><b>${[...new Set(ch.map.join('').split(''))].map(c => D.TERRAIN[c].name).join(' · ')}</b></div>
            <div class="row"><span>⚠️ Reinforcements</span><b>${ch.waves.length ? ch.waves.map(w => 'turn ' + w.turn).join(', ') : 'none scouted'}</b></div>
            <div class="row"><span>⏱️ Par</span><b>${ch.par} turns for a top grade</b></div>
            <div class="row"><span>🏠 Villages</span><b>${ch.map.join('').split('').filter(c => c === 'V').length} to visit for gifts</b></div>
          </div>
        </div>
      </div>
    </div>
    <div class="camp-side">
      <div class="panel" style="flex:1;overflow:hidden">
        <h3>🚩 Company roster — click a hero, 🚩 deploys</h3>
        <table class="roster-table">
          <tr><th></th><th></th><th>Hero</th><th>HP / ATK</th><th>Guard</th><th>Skill</th></tr>
          ${rosterRows}
        </table>
      </div>
      <div class="panel">
        <h3>🏕️ Camp shop ${selHero ? '— for ' + esc(selHero.name) : '— select a hero first'}</h3>
        <div class="shop-grid">${shopItems}</div>
      </div>
    </div>
  </div>`;
}
function objectiveFor(ch) {
  if (ch.objective === 'rout') return 'Rout every enemy';
  if (ch.objective === 'boss') return 'Defeat the boss';
  if (ch.objective === 'seize') return 'Alden seizes the point';
  return `Defend for ${ch.defendTurns} turns`;
}
function buyItem(id) {
  const item = D.SHOP.find(i => i.id === id);
  if (!item) return false;
  let price = item.price;
  const r = campSel ? rosterEntry(campSel) : null;
  if (id === 'weapon' && r) price = 400 + r.weaponTier * 250;
  if (C.gold < price) { toast('Not enough gold.'); return false; }
  if (id === 'potion') {
    C.potions++;
  } else if (!r) { toast('Select a hero in the roster first.'); return false; }
  else if (id === 'weapon') {
    if (r.weaponTier >= 3) { toast('Weapon already at tier III.'); return false; }
    r.weaponTier++;
  } else if (id === 'tonic_hp') r.bonus.hp += 4;
  else if (id === 'tonic_atk') r.bonus.atk += 2;
  else if (id === 'tonic_def') r.bonus.def += 2;
  else if (id === 'tonic_spd') r.bonus.spd += 2;
  else if (id === 'revive') {
    if (r.alive) { toast(heroDef(r.id).name + ' is not fallen.'); return false; }
    r.alive = true; r.deployed = true;
  }
  C.gold -= price;
  SFX.coin();
  saveCampaign();
  render();
  return true;
}

function unitCardHtml(u) {
  if (!u) return `<div class="panel unitcard"><h3>🚩 Company</h3><div class="hint">Select a hero to move. Blue tiles are movement, red tiles are weapon range. Hover any unit to inspect it.</div></div>`;
  const cls = u.cls ? D.CLASSES[u.cls] : null;
  const sk = u.skill ? D.SKILLS[u.skill] : null;
  const terr = terrainAt(u.x, u.y);
  const hpPct = Math.round(u.hp / u.maxhp * 100);
  const statuses = Object.keys(u.statuses).map(s =>
    `${D.STATUS_INFO[s].icon} ${D.STATUS_INFO[s].name} (${u.statuses[s]})`).join(' · ');
  const r = u.heroId ? rosterEntry(u.heroId) : null;
  return `<div class="panel unitcard ${u.side === 'enemy' ? 'foe' : ''}">
    <div class="uc-head">
      <div class="uc-face" style="border-color:${u.color}">${u.face}</div>
      <div>
        <div class="uc-name">${esc(u.name)}${u.lord ? ' 👑' : ''}${u.boss ? ' 💀' : ''}</div>
        <div class="uc-cls">${u.icon} ${cls ? cls.name : u.title} · Lv ${u.level} · ${u.weapon}${u.magic ? ' (magic)' : ''} · rng ${u.range[0]}–${u.range[1]} · move ${effMove(u)}${u.fly ? ' 🪽' : ''}</div>
      </div>
    </div>
    <div class="uc-hp"><i style="width:${hpPct}%;${hpPct <= 30 ? 'background:#e74c3c' : hpPct <= 55 ? 'background:#f39c12' : ''}"></i><span>HP ${u.hp} / ${u.maxhp}</span></div>
    ${r ? `<div class="xpbar"><i style="width:${r.xp}%"></i></div><div class="hint">XP ${r.xp}/100 · ${r.kills} kills total</div>` : ''}
    <div class="statgrid">
      <div class="st"><div class="k">ATK</div><div class="v">${effAtk(u)}</div></div>
      <div class="st"><div class="k">DEF</div><div class="v">${u.def}</div></div>
      <div class="st"><div class="k">RES</div><div class="v">${u.res}</div></div>
      <div class="st"><div class="k">SPD</div><div class="v">${effSpd(u)}</div></div>
      <div class="st"><div class="k">SKL</div><div class="v">${u.skl}</div></div>
      <div class="st"><div class="k">LUK</div><div class="v">${u.luk}</div></div>
      <div class="st"><div class="k">CRIT</div><div class="v">${clamp(Math.floor(u.skl / 2) + u.critBonus, 0, 60)}%</div></div>
      <div class="st"><div class="k">KILLS</div><div class="v">${u.kills}</div></div>
    </div>
    ${sk ? `<div class="skill-line">${sk.icon} <b>${sk.name}</b> ${u.cooldown > 0 ? `(ready in ${u.cooldown})` : '(ready!)'} — ${esc(sk.desc)}</div>` : ''}
    ${cls ? `<div class="terrain-line">${esc(cls.desc)}</div>` : ''}
    <div class="terrain-line">${terr.icon || '🌿'} Standing on <b>${terr.name}</b>: ${esc(terr.note)}</div>
    ${statuses ? `<div class="terrain-line">Status: ${statuses}</div>` : ''}
  </div>`;
}
function forecastHtml() {
  const fc = G.forecast;
  if (!fc) return '';
  const a = fc.att, d = fc.def, c = fc.counter;
  const triNote = fc.tri === 'adv' ? '⚔️ Weapon triangle advantage (+10 hit, +2 dmg)'
    : fc.tri === 'dis' ? '⚠️ Weapon triangle disadvantage (−10 hit, −2 dmg)' : 'Weapon triangle neutral';
  return `<div class="panel forecast">
    <h3>🎯 Damage forecast</h3>
    <div class="fc-vs"><span>${a.face} ${esc(a.name)}</span><span class="vs">— vs —</span><span>${d.face} ${esc(d.name)}</span></div>
    <table class="fc-table">
      <tr><th></th><th>${esc(a.name)}</th><th>${esc(d.name)}${c ? ' (counter)' : ''}</th></tr>
      <tr><td>HP</td><td><b>${a.hp}</b>/${a.maxhp}</td><td><b>${d.hp}</b>/${d.maxhp}</td></tr>
      <tr><td>Damage</td><td class="dmg">${fc.dmg}${fc.hits > 1 ? ' ×2' : ''}</td><td class="dmg">${c ? c.dmg + (c.hits > 1 ? ' ×2' : '') : '—'}</td></tr>
      <tr><td>Hit</td><td><b>${fc.hit}%</b></td><td>${c ? '<b>' + c.hit + '%</b>' : '—'}</td></tr>
      <tr><td>Crit ×3</td><td><b>${fc.crit}%</b></td><td>${c ? '<b>' + c.crit + '%</b>' : '—'}</td></tr>
    </table>
    <div class="fc-note">${triNote}. ${d.name} on ${terrainAt(d.x, d.y).name}: +${fc.terrainDef} DEF, +${fc.terrainAvo} avoid.
    ${fc.doubles ? `⚡ ${a.name} doubles (SPD +4)!` : ''} ${fc.lethal ? '💀 <b>Lethal!</b>' : ''}
    ${c && c.lethal ? '☠️ <b>Counter could kill!</b>' : ''} ${!c ? 'No counterattack.' : ''}</div>
    <div class="fc-btns">
      <button class="btn primary" data-act="confirm-attack">⚔️ Strike!</button>
      <button class="btn" data-act="cancel-forecast">↩ Back</button>
    </div>
  </div>`;
}
function actionMenuHtml() {
  const u = G.sel;
  if (!u || !G.menu) return '';
  const sk = u.skill ? D.SKILLS[u.skill] : null;
  const targets = u.healer ? [] : targetsFrom(u, u.x, u.y);
  const heals = u.healer ? healTargetsFrom(u, u.x, u.y) : [];
  const here = terrainChar(u.x, u.y);
  const btns = [];
  if (targets.length) btns.push(`<button class="btn danger" data-act="menu-attack">⚔️ Attack (${targets.length})</button>`);
  if (heals.length) btns.push(`<button class="btn" data-act="menu-heal">🕊️ Heal (${heals.length})</button>`);
  if (sk) btns.push(`<button class="btn" data-act="menu-skill" ${u.cooldown > 0 ? 'disabled' : ''}>${sk.icon} ${sk.name}${u.cooldown > 0 ? ' (' + u.cooldown + ')' : ''}</button>`);
  if (here === 'V') btns.push(`<button class="btn" data-act="menu-visit">🏠 Visit village</button>`);
  if (u.lord && (here === 'G' || here === 'O')) btns.push(`<button class="btn primary" data-act="menu-seize">🚩 SEIZE!</button>`);
  if (C.potions > 0 && u.hp < u.maxhp) btns.push(`<button class="btn" data-act="menu-potion">🧪 Vulnerary ×${C.potions} (+15)</button>`);
  if (G.undo) btns.push(`<button class="btn" data-act="menu-undo">↩ Undo move</button>`);
  btns.push(`<button class="btn" data-act="menu-wait">⏳ Wait</button>`);
  return `<div class="panel"><h3>${u.face} ${esc(u.name)} — choose action</h3>
    <div class="actionmenu">${btns.join('')}</div>
    <div class="hint" style="margin-top:6px">Or click a highlighted enemy / ally directly. Esc cancels.</div></div>`;
}
function highlights() {
  const move = new Set(), atk = new Set(), heal = new Set(), aoe = new Set();
  const u = G.sel;
  if (u && u.side === 'player' && !u.acted && G.phase === 'player') {
    if (!u.moved && !G.targeting) {
      const { stops } = reachable(u);
      for (const s of stops.values()) move.add(key(s.x, s.y));
      if (!u.healer) {
        for (const s of stops.values()) {
          for (const t of tilesInRange(u, s.x, s.y)) {
            if (!move.has(key(t.x, t.y))) atk.add(key(t.x, t.y));
          }
        }
      }
    }
    if (G.targeting === 'attack') {
      atk.clear();
      for (const t of targetsFrom(u, u.x, u.y)) atk.add(key(t.x, t.y));
    }
    if (G.targeting === 'heal') {
      for (const t of healTargetsFrom(u, u.x, u.y)) heal.add(key(t.x, t.y));
    }
    if (G.targeting === 'skill') {
      const sk = D.SKILLS[u.skill];
      if (sk.kind === 'aoe') {
        atk.clear();
        for (const t of tilesInRange(u, u.x, u.y, sk.range)) atk.add(key(t.x, t.y));
        const c = G.skillPreview || G.cursor;
        for (let dy = -sk.radius; dy <= sk.radius; dy++)
          for (let dx = -sk.radius; dx <= sk.radius; dx++) {
            const x = c.x + dx, y = c.y + dy;
            if (x >= 0 && y >= 0 && x < W && y < H) aoe.add(key(x, y));
          }
      } else if (sk.kind === 'heal') {
        for (const t of healTargetsFrom(u, u.x, u.y, sk.range)) heal.add(key(t.x, t.y));
        if (u.hp < u.maxhp) heal.add(key(u.x, u.y));
      } else if (sk.target === 'enemy') {
        atk.clear();
        const range = sk.kind === 'poison' ? [1, 2] : rangeAt(u, u.x, u.y);
        for (const t of alive('enemy')) {
          const d = dist(u, t);
          if (d >= range[0] && d <= range[1]) atk.add(key(t.x, t.y));
        }
      }
    }
  }
  const danger = G.danger ? dangerSet() : new Set();
  return { move, atk, heal, aoe, danger };
}
const TERRAIN_CLASS = {
  '.': 't-plain', 'R': 't-road', 'F': 't-forest', 'H': 't-hill', 'T': 't-fort',
  'V': 't-village', '~': 't-river', '=': 't-bridge', 'M': 't-mountain',
  'S': 't-sand', 'N': 't-snow', 'A': 't-ash', 'G': 't-gate', 'O': 't-throne', 'C': 't-castle',
};
function renderBattle() {
  const ch = G.ch;
  const hl = highlights();
  let tiles = '';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = terrainChar(x, y), t = D.TERRAIN[c];
    const k = key(x, y);
    const cls = ['tile', TERRAIN_CLASS[c]];
    if (c === '.' && (x + y) % 2) cls.push('alt');
    if (hl.move.has(k)) cls.push('move-ok');
    else if (hl.aoe.has(k)) cls.push('aoe-ok');
    else if (hl.atk.has(k)) cls.push('atk-ok');
    else if (hl.heal.has(k)) cls.push('heal-ok');
    else if (hl.danger.has(k)) cls.push('danger');
    if (G.cursor.x === x && G.cursor.y === y) cls.push('cursor');
    if (G.sel && G.sel.x === x && G.sel.y === y) cls.push('sel-tile');
    const u = unitAt(x, y);
    let unitHtml = '';
    if (u) {
      const hpPct = Math.round(u.hp / u.maxhp * 100);
      const statusIcons = Object.keys(u.statuses).map(s => D.STATUS_INFO[s].icon).join('');
      unitHtml = `<div class="unit ${u.side === 'enemy' ? 'foe' : ''} ${u.boss ? 'boss' : ''} ${u.acted && u.side === 'player' ? 'done' : ''}"
          data-uid="${u.uid}" style="border-color:${u.color}" title="${esc(u.name)}">
        ${u.face}
        <span class="cls-badge">${u.icon}</span>
        ${statusIcons ? `<span class="statuses">${statusIcons}</span>` : ''}
        <span class="lv-badge">Lv${u.level}</span>
        <span class="hpbar"><i class="${hpPct <= 30 ? 'low' : hpPct <= 55 ? 'mid' : ''}" style="width:${hpPct}%"></i></span>
        <span class="hpnum">${u.hp}/${u.maxhp}</span>
      </div>`;
    }
    const showName = ['T', 'V', 'G', 'O', '=', 'H'].includes(c);
    tiles += `<div class="${cls.join(' ')}" data-x="${x}" data-y="${y}">
      ${t.icon ? `<span class="ticon">${t.icon}</span>` : ''}
      ${showName ? `<span class="tname">${t.name.toUpperCase()}</span>` : ''}
      ${unitHtml}
    </div>`;
  }
  // Turn-order strip: acting side first, idle before done.
  const order = alive().slice().sort((a, b) => {
    const sideRank = u => (G.phase === 'player' ? (u.side === 'player' ? 0 : 1) : (u.side === 'enemy' ? 0 : 1));
    return sideRank(a) - sideRank(b) || (a.acted ? 1 : 0) - (b.acted ? 1 : 0) || effSpd(b) - effSpd(a);
  });
  const nowUid = G.sel ? G.sel.uid : (order.find(u => !u.acted) || {}).uid;
  const strip = order.map(u =>
    `<div class="ts-unit ${u.side === 'enemy' ? 'foe' : ''} ${u.acted ? 'done' : ''} ${u.uid === nowUid ? 'now' : ''}" title="${esc(u.name)}">${u.face}<span class="ts-hp">${u.hp}</span></div>`
  ).join('<span class="ts-arrow">›</span>');
  const roster = alive('player').map(u => {
    const hpPct = Math.round(u.hp / u.maxhp * 100);
    return `<div class="roster-card ${u.acted ? 'done' : ''} ${G.sel === u ? 'sel' : ''}" data-act="roster-select" data-v="${u.uid}">
      <span class="face">${u.face}</span>
      <span style="flex:1;min-width:0">
        <span class="rn">${esc(u.name)}${u.lord ? ' 👑' : ''}</span>
        <span class="rc"> ${u.icon} Lv${u.level} · ${u.hp}/${u.maxhp}${u.cooldown > 0 ? ' · ⏳' + u.cooldown : ' · ✨'}</span>
        <span class="mini-hp" style="display:block"><i style="width:${hpPct}%;${hpPct <= 30 ? 'background:#e74c3c' : ''}"></i></span>
      </span>
    </div>`;
  }).join('');
  const logHtml = G.log.slice(-3).map(l =>
    `<div class="log-line ${l.cls}">${l.html}</div>`).join('');
  const inspect = (G.hover && unitAt(G.hover.x, G.hover.y))
    || G.sel || unitAt(G.cursor.x, G.cursor.y)
    || G.units.find(u => u.lord);
  const boss = alive('enemy').find(u => u.boss);
  const pending = ch.waves.filter(w => !G.wavesSpawned.has(w.turn));
  const legend = Object.entries(D.TERRAIN).map(([c, t]) =>
    `<div class="lg"><span class="sw ${TERRAIN_CLASS[c]}">${t.icon || '🌿'}</span><span>${t.name} <small>${t.def ? '+' + t.def + 'D' : ''}${t.avo ? ' +' + t.avo + 'a' : ''}${t.cost >= 99 ? ' fly' : t.cost > 1 ? ' c' + t.cost : ''}</small></span></div>`
  ).join('');
  const phaseLabel = G.phase === 'player' ? '☀️ PLAYER PHASE' : '🌙 ENEMY PHASE';
  return headerHtml(`
    <span class="hchip">🪙 <b>${C.gold}</b></span>
    <span class="hchip">🧪 <b>${C.potions}</b></span>
    <span class="hchip">Seed <b>${C.seed}</b> · ${esc(D.DIFFICULTIES[C.difficulty].name)}${C.classic ? ' 💀' : ''}</span>
    <button class="hbtn ${G.danger ? 'on' : ''}" data-act="danger" title="Enemy danger zone (D)">⚠️ Danger</button>
    <button class="hbtn endturn" data-act="end-turn" ${G.phase !== 'player' || G.busy ? 'disabled' : ''}>End Turn ⏭</button>
  `) + `
  <div class="battle">
    <div class="col-left">
      <div class="panel objective">
        <span class="obj-tag">${chapterIcon(G.chapter)} ${esc(ch.short.toUpperCase())}</span>
        <div><b>${phaseLabel} · Turn ${G.turn}</b>${ch.objective === 'defend' ? ` / ${ch.defendTurns}` : ''}</div>
        <div>🎯 ${esc(objectiveText())}</div>
        <div class="obj-sub">👹 ${alive('enemy').length} foes left${pending.length ? ` · ⚠️ reinforcements turn ${pending[0].turn}` : ''} · 🚩 ${alive('player').filter(u => !u.acted).length}/${alive('player').length} heroes ready · par ${ch.par} turns</div>
      </div>
      ${unitCardHtml(inspect)}
      ${forecastHtml()}
      ${actionMenuHtml()}
      ${!G.forecast && !G.menu ? `<div class="panel hint">🖱️ Click a hero, then a <b style="color:var(--blue)">blue tile</b> to move. Click a foe in <b style="color:var(--red)">red range</b> for the damage forecast. <kbd>Tab</kbd> next hero · <kbd>D</kbd> danger zone · <kbd>E</kbd> end turn.</div>` : ''}
    </div>
    <div class="col-mid">
      <div class="turnstrip"><span class="ts-label">TURN<br>ORDER</span>${strip}</div>
      <div class="boardwrap"><div class="board">${tiles}</div></div>
      <div class="rosterstrip">${roster}</div>
      <div class="battlelog">${logHtml}</div>
    </div>
    <div class="col-right">
      <div class="panel">
        <h3>🗺️ Terrain legend (15)</h3>
        <div class="legend">${legend}</div>
      </div>
      <div class="panel intel">
        <h3>🔭 Battlefield intel</h3>
        <div class="row"><span>⚔️ Foes defeated</span><b>${G.stats.kills}</b></div>
        <div class="row"><span>💀 Heroes fallen</span><b>${G.stats.lost}</b></div>
        <div class="row"><span>🏠 Villages visited</span><b>${G.stats.villages}</b></div>
        <div class="row"><span>🪙 Gold earned</span><b>${G.stats.gold}</b></div>
        <div class="row"><span>💥 Critical hits</span><b>${G.stats.crits}</b></div>
        <div class="row"><span>🚨 Danger tiles</span><b>${dangerSet().size} of 117</b></div>
        ${boss ? `<div class="row"><span>💀 ${esc(boss.name)}</span><b>HP ${boss.hp}/${boss.maxhp}</b></div>` : ''}
        <div class="row"><span>⚔️ Triangle</span><b>sword&gt;axe&gt;lance&gt;sword</b></div>
        <div class="row"><span>⚡ Double attack</span><b>SPD difference ≥ 4</b></div>
      </div>
      <div class="panel controls-list">
        <h3>⌨️ Controls</h3>
        <kbd>Arrows</kbd> cursor · <kbd>Enter</kbd> confirm · <kbd>Esc</kbd> cancel<br>
        <kbd>Tab</kbd> next hero · <kbd>E</kbd> end turn · <kbd>D</kbd> danger<br>
        <kbd>U</kbd> undo move · <kbd>M</kbd> mute · <kbd>H</kbd> help
      </div>
    </div>
  </div>`;
}
function renderEnd() {
  const { score, grade } = chapterScore();
  const mvp = mvpUnit();
  const s = G.stats;
  const isFinal = G.chapter === D.CHAPTERS.length - 1;
  const levelHtml = G.levelups.length
    ? `<div style="margin-top:10px"><b>⬆️ Level-ups this chapter</b><div class="levelups">${
        G.levelups.map(l => `<span class="levelup-chip">${l.face} <b>${esc(l.name)}</b> → Lv ${l.level}<br>${l.gains.join(' · ')}</span>`).join('')
      }</div></div>`
    : '';
  return headerHtml(`<span class="hchip">🪙 <b>${C.gold}</b> gold</span>`) + `
  <div class="screen">
    <div class="panel end-card">
      <div class="kicker" style="letter-spacing:3px;color:var(--red);font-weight:bold">${esc(G.ch.name.toUpperCase())}</div>
      <h1 class="${G.won ? 'win' : 'lose'}">${G.won ? (isFinal ? '👑 THE THRONE IS YOURS!' : '🚩 VICTORY!') : '💀 DEFEAT'}</h1>
      <div style="font-style:italic;color:var(--muted)">${G.won
        ? (isFinal ? 'Malachar falls. The banner of the Vale flies over the throne once more — campaign complete!'
                   : 'The banner advances. Rest, forge, and march on.')
        : esc(G.loseReason || 'The company is broken.')}</div>
      <div style="margin-top:12px">
        <span class="grade">${grade}</span>
        <span style="display:inline-block;text-align:left;vertical-align:middle">
          <span style="font-size:30px;font-weight:bold">${score.toLocaleString()}</span> points<br>
          ${mvp ? `<span style="font-size:17px">🏆 MVP: ${mvp.face} <b>${esc(mvp.name)}</b> — ${mvp.kills} kills, ${mvp.damageDealt} damage${mvp.healed ? ', ' + mvp.healed + ' healed' : ''}</span>` : ''}
        </span>
      </div>
      <div class="tally">
        <div class="row"><span>⏱️ Turns taken (par ${G.ch.par})</span><b>${G.turn}</b></div>
        <div class="row"><span>⚔️ Foes defeated</span><b>${s.kills}</b></div>
        <div class="row"><span>💀 Heroes fallen</span><b>${s.lost}</b></div>
        <div class="row"><span>🏠 Villages visited</span><b>${s.villages}</b></div>
        <div class="row"><span>💥 Critical hits</span><b>${s.crits}</b></div>
        <div class="row"><span>✨ Skills used</span><b>${s.skills}</b></div>
        <div class="row"><span>🕊️ Heals given</span><b>${s.heals}</b></div>
        <div class="row"><span>🪙 Gold earned${G.clearBonus ? ' (incl. ' + G.clearBonus + ' clear bonus)' : ''}</span><b>${s.gold}</b></div>
      </div>
      ${levelHtml}
      <div style="margin-top:14px;border-top:2px solid var(--paper2);padding-top:10px">
        <b>🗺️ Campaign progress</b>
        <div style="display:flex;gap:6px;justify-content:center;margin-top:7px">
          ${D.CHAPTERS.map((c, i) => `<span class="hchip" style="background:${C.cleared.includes(i) ? '#d5f5e3' : i === G.chapter ? '#fdedec' : 'var(--paper2)'};color:var(--ink)">${chapterIcon(i)} ${i + 1}. ${esc(c.short)}${C.grades[i] ? ' · ' + C.grades[i] : ''}</span>`).join('')}
        </div>
        <div class="hint" style="margin-top:7px">Company: ${joinedHeroes().map(h => {
          const r = rosterEntry(h.id);
          return `${h.face} ${h.name} Lv${r.level}`;
        }).join(' · ')} · 🪙 ${C.gold} gold · 🧪 ${C.potions} vulneraries</div>
      </div>
      <div class="end-btns">
        ${G.won && !isFinal ? `<button class="bigbtn" data-act="next-chapter">🏕️ To Camp — Chapter ${G.chapter + 2} awaits</button>` : ''}
        ${G.won && isFinal ? `<button class="bigbtn" data-act="to-title">🚩 Campaign Complete — Title</button>` : ''}
        ${!G.won ? `<button class="bigbtn" data-act="retry">↩ Retry Chapter ${G.chapter + 1}</button>
                    <button class="bigbtn alt" data-act="to-camp">🏕️ Back to Camp</button>` : ''}
      </div>
    </div>
  </div>`;
}
function renderHelp() {
  const classRows = Object.values(D.CLASSES).map(c =>
    `<div>${c.icon} <b>${c.name}</b> — ${esc(c.desc)}</div>`).join('');
  return `<div class="overlay" data-act="help-close">
    <div class="panel help-card" onclick="event.stopPropagation()">
      <h2>🚩 How to play Bannerfall Vale</h2>
      <div class="help-cols">
        <div>
          <h4>THE TURN</h4>
          <div>Each hero moves once and acts once per turn: attack, heal, use a skill, drink a vulnerary, visit a village, seize, or wait. You may <b>undo a move</b> before acting. Then the enemy phase begins — the AI focus-fires wounded heroes, hunts your healer, and bosses drop area skills on clusters.</div>
          <h4>COMBAT</h4>
          <div>Every attack shows a <b>forecast</b> first: damage × hits, hit %, crit % (×3 damage), and the counterattack. <b>Weapon triangle:</b> sword &gt; axe &gt; lance &gt; sword (+10 hit, +2 damage). <b>Double attack</b> when SPD differs by 4+. Magic strikes RES; lances shred cavalry; bows shred flyers.</div>
          <h4>TERRAIN (15 TYPES)</h4>
          <div>Forest: cost 2, +2 DEF, +15 avoid. Hill: +1 DEF and ranged units gain +1 range, +15 hit. Fort/throne heal 20% per turn. Rivers and mountains stop ground units — flyers ignore them. Ash burns. Villages give gold, vulneraries or healing when visited.</div>
          <h4>SKILLS &amp; STATUS</h4>
          <div>Every class has a cooldown skill: Shield Wall, Pierce, Rally, Volley, Fireball, Radiant Mend, Charge, Gale Wings, Poison Dart (foes have 9 more). Status effects — ☠️ poison, 🔥 burn, 💫 stun, 🛡️ shield, ⬆️ +ATK, 🕸️ slow — tick at turn start and show as icons on units.</div>
        </div>
        <div>
          <h4>THE 9 CLASSES</h4>
          ${classRows}
          <h4>CAMPAIGN</h4>
          <div>8 chapters: rout, boss hunts, seizing gates, a 6-turn fort defence, and the Ashen Throne. Between chapters, spend gold in camp: vulneraries, weapon forging (+2 ATK per tier), stat tonics, phoenix draughts. Choose who deploys. Heroes gain XP and level up with class growth rates. <b>Classic</b> mode is permadeath; <b>Casual</b> heroes return next chapter. If Alden falls, the chapter is lost.</div>
          <h4>CONTROLS</h4>
          <div>Mouse: click hero → blue tile → action. Hover to inspect. Keys: arrows move the cursor, Enter confirms, Esc cancels, Tab cycles idle heroes, E ends turn, D toggles the enemy danger zone, U undoes a move, M mutes, H is this panel.</div>
        </div>
      </div>
      <button class="bigbtn" data-act="help-close" style="margin-top:14px">⚔️ Back to the battle</button>
    </div>
  </div>`;
}

// ------------------------------------------------------------------ input
async function tileClicked(x, y) {
  if (screen !== 'battle' || G.busy || G.over || G.phase !== 'player') return;
  G.cursor = { x, y };
  const clicked = unitAt(x, y);
  const u = G.sel;
  // Targeting modes first.
  if (u && G.targeting === 'attack') {
    if (clicked && clicked.side === 'enemy' && targetsFrom(u, u.x, u.y).includes(clicked)) {
      G.forecast = forecast(u, clicked);
      G.targeting = null;
      SFX.select(); render(); return;
    }
    G.targeting = null; render(); return;
  }
  if (u && G.targeting === 'heal') {
    if (clicked && healTargetsFrom(u, u.x, u.y).includes(clicked)) { await doHeal(u, clicked); return; }
    G.targeting = null; render(); return;
  }
  if (u && G.targeting === 'skill') {
    const sk = D.SKILLS[u.skill];
    if (sk.kind === 'aoe') {
      const [lo, hi] = sk.range;
      const d = dist(u, { x, y });
      if (d >= lo && d <= hi) { await doSkill(u, null, { x, y }); return; }
    } else if (sk.kind === 'heal') {
      if (clicked && (healTargetsFrom(u, u.x, u.y, sk.range).includes(clicked) || clicked === u)) {
        await doSkill(u, clicked, null); return;
      }
    } else if (sk.target === 'enemy') {
      const range = sk.kind === 'poison' ? [1, 2] : rangeAt(u, u.x, u.y);
      if (clicked && clicked.side === 'enemy') {
        const d = dist(u, clicked);
        if (d >= range[0] && d <= range[1]) { await doSkill(u, clicked, null); return; }
      }
    }
    G.targeting = null; G.skillPreview = null; render(); return;
  }
  if (G.forecast) { G.forecast = null; render(); return; }
  // Selected hero: move, attack, heal, or open menu.
  if (u && !u.acted) {
    if (clicked === u) { G.menu = true; render(); return; }
    if (clicked && clicked.side === 'enemy' && !u.healer
        && targetsFrom(u, u.x, u.y).includes(clicked)) {
      G.forecast = forecast(u, clicked);
      SFX.select(); render(); return;
    }
    if (clicked && clicked.side === 'player' && u.healer
        && healTargetsFrom(u, u.x, u.y).includes(clicked)) {
      await doHeal(u, clicked); return;
    }
    if (!u.moved) {
      const { stops } = reachable(u);
      if (stops.has(key(x, y)) && !clicked) {
        G.busy = true;
        await doMove(u, x, y);
        G.busy = false;
        G.menu = true;
        render(); return;
      }
    }
  }
  // Select a fresh hero.
  if (clicked && clicked.side === 'player' && !clicked.acted) {
    selectUnit(clicked); return;
  }
  if (clicked && clicked.side === 'player' && clicked.acted) {
    toast(clicked.name + ' has already acted this turn.');
    G.cursor = { x, y }; render(); return;
  }
  clearSelection();
  render();
}
document.addEventListener('click', async e => {
  const tile = e.target.closest('.tile');
  const btn = e.target.closest('[data-act]');
  if (tile && screen === 'battle' && !btn) {
    await tileClicked(Number(tile.dataset.x), Number(tile.dataset.y));
    return;
  }
  if (!btn) return;
  const act = btn.dataset.act, v = btn.dataset.v;
  if (act === 'mute') {
    muted = !muted;
    localStorage.setItem('bv-muted', muted ? '1' : '0');
    render();
  } else if (act === 'help') { showHelp = true; render(); }
  else if (act === 'help-close') { showHelp = false; render(); }
  else if (act === 'difficulty') { titleOpts.difficulty = v; SFX.select(); render(); }
  else if (act === 'classic') { titleOpts.classic = v === '1'; SFX.select(); render(); }
  else if (act === 'reseed') { titleOpts.seed = Math.floor(Math.random() * 900000) + 100000; render(); }
  else if (act === 'new-campaign') {
    newCampaign();
    campSel = 'alden';
    screen = 'camp';
    SFX.phase(); render();
  } else if (act === 'continue') {
    C = loadCampaign();
    if (C) { campSel = 'alden'; screen = 'camp'; render(); }
  } else if (act === 'camp-select') { campSel = v; render(); }
  else if (act === 'deploy') {
    e.stopPropagation();
    const r = rosterEntry(v);
    if (heroDef(v).lord) { toast('Alden always leads the company.'); return; }
    r.deployed = !r.deployed;
    saveCampaign(); render();
  } else if (act === 'buy') { buyItem(v); }
  else if (act === 'start-battle') { startChapter(C.chapter); SFX.phase(); }
  else if (act === 'danger') { G.danger = !G.danger; SFX.select(); render(); }
  else if (act === 'end-turn') { await endPlayerPhase(); }
  else if (act === 'roster-select') {
    const u = G.units.find(x => x.uid === Number(v));
    if (u && !u.acted && G.phase === 'player' && !G.busy) selectUnit(u);
    else if (u) { G.cursor = { x: u.x, y: u.y }; render(); }
  } else if (act === 'confirm-attack' && G.forecast) {
    const { att, def } = G.forecast;
    await doAttack(att, def);
  } else if (act === 'cancel-forecast') { G.forecast = null; render(); }
  else if (act === 'menu-attack') { G.targeting = 'attack'; G.menu = false; render(); }
  else if (act === 'menu-heal') { G.targeting = 'heal'; G.menu = false; render(); }
  else if (act === 'menu-skill' && G.sel) {
    const u = G.sel, sk = D.SKILLS[u.skill];
    G.menu = false;
    if (sk.target === 'self') await doSkill(u, null, null);
    else { G.targeting = 'skill'; G.skillPreview = { x: u.x, y: u.y }; render(); }
  }
  else if (act === 'menu-visit' && G.sel) { G.menu = false; doVisit(G.sel); }
  else if (act === 'menu-seize' && G.sel) { G.menu = false; doSeize(G.sel); }
  else if (act === 'menu-potion' && G.sel) { G.menu = false; doPotion(G.sel); }
  else if (act === 'menu-undo' && G.sel) { doUndo(G.sel); }
  else if (act === 'menu-wait' && G.sel) { G.menu = false; doWait(G.sel); }
  else if (act === 'next-chapter') {
    C.chapter = G.chapter + 1;
    // Casual mode: fallen heroes return for the next chapter.
    if (!C.classic) for (const r of C.roster) r.alive = true;
    campSel = 'alden';
    saveCampaign();
    screen = 'camp'; render();
  } else if (act === 'retry') {
    if (!C.classic) for (const r of C.roster) r.alive = true;
    startChapter(G.chapter);
  } else if (act === 'to-camp') {
    if (!C.classic) for (const r of C.roster) r.alive = true;
    C.chapter = G.chapter;
    screen = 'camp'; render();
  } else if (act === 'to-title') {
    screen = 'title'; render();
  }
});
document.addEventListener('mousemove', e => {
  if (screen !== 'battle') return;
  const tile = e.target.closest('.tile');
  if (!tile) return;
  const x = Number(tile.dataset.x), y = Number(tile.dataset.y);
  if (G.hover && G.hover.x === x && G.hover.y === y) return;
  G.hover = { x, y };
  if (G.targeting === 'skill') G.skillPreview = { x, y };
  render();
});
document.addEventListener('keydown', async e => {
  if (e.key === 'm' || e.key === 'M') {
    muted = !muted; localStorage.setItem('bv-muted', muted ? '1' : '0'); render(); return;
  }
  if (e.key === 'h' || e.key === 'H') { showHelp = !showHelp; render(); return; }
  if (screen !== 'battle' || !G) return;
  const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (moves[e.key]) {
    e.preventDefault();
    G.cursor.x = clamp(G.cursor.x + moves[e.key][0], 0, W - 1);
    G.cursor.y = clamp(G.cursor.y + moves[e.key][1], 0, H - 1);
    G.hover = { ...G.cursor };
    if (G.targeting === 'skill') G.skillPreview = { ...G.cursor };
    render();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (G.forecast) { const { att, def } = G.forecast; await doAttack(att, def); }
    else await tileClicked(G.cursor.x, G.cursor.y);
  } else if (e.key === 'Escape') {
    if (showHelp) { showHelp = false; render(); return; }
    if (G.forecast) G.forecast = null;
    else if (G.targeting) { G.targeting = null; G.skillPreview = null; }
    else if (G.menu && G.undo && G.sel) { doUndo(G.sel); return; }
    else clearSelection();
    render();
  } else if (e.key === 'Tab') {
    e.preventDefault();
    const idle = alive('player').filter(u => !u.acted);
    if (!idle.length) return;
    const idx = G.sel ? idle.indexOf(G.sel) : -1;
    selectUnit(idle[(idx + 1) % idle.length]);
  } else if (e.key === 'e' || e.key === 'E') {
    await endPlayerPhase();
  } else if (e.key === 'd' || e.key === 'D') {
    G.danger = !G.danger; render();
  } else if (e.key === 'u' || e.key === 'U') {
    if (G.sel) doUndo(G.sel);
  }
});

// ---------------------------------------------------------- shot staging
// Deterministic staged states for screenshots (?shot=battle|campaign|boss|
// victory). Real game state, arranged mid-action; sets __shotReady.
function stageRoster(levels) {
  for (const r of C.roster) {
    const lv = levels[r.id] || 1;
    r.level = lv; r.xp = (lv * 37) % 90;
    const cls = D.CLASSES[heroDef(r.id).cls];
    for (const k of Object.keys(r.gains)) {
      r.gains[k] = Math.round((lv - 1) * cls.growth[k] / 100);
    }
  }
}
function hurt(u, frac) { u.hp = Math.max(1, Math.round(u.maxhp * frac)); }
function stageShot(kind) {
  INSTANT = true;
  document.body.classList.add('instant');
  newCampaign({ difficulty: 'normal', classic: false, seed: 20261213 });
  if (kind === 'campaign') {
    C.chapter = 3;
    C.cleared = [0, 1, 2];
    C.grades = { 0: 'S', 1: 'A', 2: 'A' };
    C.gold = 1640; C.potions = 4;
    stageRoster({ alden: 5, bram: 4, cora: 5, wren: 4, ilse: 5, mira: 4, sylvi: 4, dain: 3, nyx: 3 });
    rosterEntry('alden').weaponTier = 2;
    rosterEntry('wren').weaponTier = 1;
    campSel = 'alden';
    screen = 'camp';
    render();
  } else if (kind === 'battle') {
    // Chapter 3 Greenwood, mid-battle: Wren on a hill lining up a shot.
    C.chapter = 2; C.cleared = [0, 1]; C.gold = 1180; C.potions = 3;
    stageRoster({ alden: 4, bram: 4, cora: 4, wren: 5, ilse: 4, mira: 3, sylvi: 3, dain: 3 });
    rosterEntry('sylvi').deployed = false; // Dain rides in this staged frame
    startChapter(2);
    G.turn = 4;
    const by = id => G.units.find(u => u.heroId === id);
    const foe = (type, n) => G.units.filter(u => u.type === type)[n || 0];
    Object.assign(by('alden'), { x: 5, y: 4 });
    Object.assign(by('bram'), { x: 6, y: 5 });
    Object.assign(by('cora'), { x: 5, y: 6, acted: true });
    Object.assign(by('wren'), { x: 4, y: 3 });           // on the hill
    Object.assign(by('ilse'), { x: 4, y: 5 });
    Object.assign(by('mira'), { x: 3, y: 4 });
    Object.assign(by('dain'), { x: 6, y: 2 });
    hurt(by('bram'), 0.62); hurt(by('cora'), 0.78);
    by('ilse').statuses.atkup = 2;
    Object.assign(foe('axeman', 0), { x: 7, y: 3 });     // Wren's target, dist 3
    hurt(foe('axeman', 0), 0.7);
    Object.assign(foe('brigand'), { x: 8, y: 5 });
    Object.assign(foe('thief'), { x: 7, y: 6 });
    foe('thief').statuses.poison = 2;
    hurt(foe('brigand'), 0.55);
    G.stats = { kills: 3, lost: 0, gold: 420, villages: 1, crits: 2, heals: 2, skills: 3, potions: 1 };
    G.log = [
      { html: '☀️ <b>Player phase</b> — turn 4.', cls: 'sys' },
      { html: '🔥 <b>Ilse</b> uses <b>Fireball</b>! Brigand and Thief caught in the blast.', cls: 'good' },
      { html: '☠️ <b>Thief</b> is afflicted with Poison.', cls: '' },
      { html: '📣 <b>Cora</b> rallies — Ilse gains +3 ATK.', cls: 'good' },
    ];
    G.sel = by('wren');
    G.cursor = { x: 7, y: 3 };
    G.hover = null;
    G.forecast = forecast(by('wren'), foe('axeman', 0));
    render();
  } else if (kind === 'boss') {
    // Final chapter: danger zone on, Ilse aiming Fireball at the throne guard.
    C.chapter = 7; C.cleared = [0, 1, 2, 3, 4, 5, 6]; C.gold = 2210; C.potions = 5;
    stageRoster({ alden: 9, bram: 8, cora: 9, wren: 8, ilse: 9, mira: 8, sylvi: 8, dain: 8, nyx: 8 });
    rosterEntry('alden').weaponTier = 3;
    rosterEntry('dain').deployed = false; // Nyx sneaks into this staged frame
    startChapter(7);
    G.turn = 6;
    G.danger = true;
    const by = id => G.units.find(u => u.heroId === id);
    const foe = (type, n) => G.units.filter(u => u.type === type)[n || 0];
    Object.assign(by('alden'), { x: 6, y: 4 });
    Object.assign(by('bram'), { x: 6, y: 3 });
    Object.assign(by('cora'), { x: 6, y: 5, acted: true });
    Object.assign(by('wren'), { x: 4, y: 2 });
    Object.assign(by('ilse'), { x: 7, y: 4 });
    Object.assign(by('mira'), { x: 5, y: 4 });
    Object.assign(by('sylvi'), { x: 8, y: 1 });
    Object.assign(by('nyx'), { x: 7, y: 6 });
    hurt(by('alden'), 0.66); hurt(by('bram'), 0.8); hurt(by('nyx'), 0.58);
    by('alden').statuses.shield = 1;
    by('nyx').statuses.poison = 2;
    by('cora').statuses.atkup = 1;
    hurt(foe('dreadking'), 0.72);
    foe('dreadking').statuses.burn = 2;
    hurt(foe('brute', 0), 0.6); hurt(foe('brute', 1), 0.85);
    G.stats = { kills: 5, lost: 1, gold: 980, villages: 2, crits: 4, heals: 3, skills: 6, potions: 2 };
    G.log = [
      { html: '☀️ <b>Player phase</b> — turn 6.', cls: 'sys' },
      { html: '🌑 <b>Malachar, the Ashen King</b> uses <b>Dark Nova</b>! Nyx is slowed.', cls: '' },
      { html: '🛡️ <b>Alden</b> raises Shield Wall.', cls: 'good' },
      { html: '⚠️ <b>Reinforcements!</b> 2 more foes arrive.', cls: '' },
    ];
    G.sel = by('ilse');
    G.targeting = 'skill';
    G.skillPreview = { x: 10, y: 4 };
    G.cursor = { x: 10, y: 4 };
    G.hover = { x: 10, y: 4 };
    render();
  } else if (kind === 'victory') {
    C.chapter = 4; C.cleared = [0, 1, 2, 3]; C.gold = 1875; C.potions = 3;
    stageRoster({ alden: 7, bram: 6, cora: 7, wren: 6, ilse: 7, mira: 6, sylvi: 6, dain: 5, nyx: 5 });
    startChapter(4);
    G.turn = 8;
    G.stats = { kills: 10, lost: 0, gold: 1240, villages: 2, crits: 5, heals: 4, skills: 7, potions: 1 };
    const by = id => G.units.find(u => u.heroId === id);
    Object.assign(by('wren'), { kills: 4, damageDealt: 96 });
    Object.assign(by('alden'), { kills: 3, damageDealt: 88 });
    Object.assign(by('mira'), { kills: 0, damageDealt: 0, healed: 74 });
    G.levelups = [
      { name: 'Wren', face: '🧝‍♀️', level: 7, gains: ['HP +1', 'ATK +1', 'SPD +1', 'SKL +1'] },
      { name: 'Alden', face: '🤴', level: 8, gains: ['HP +1', 'DEF +1', 'ATK +1'] },
      { name: 'Ilse', face: '🧙‍♀️', level: 8, gains: ['ATK +1', 'RES +1', 'SPD +1'] },
    ];
    winChapter();
  }
  window.__shotReady = true;
}

// ------------------------------------------------------------------- init
window.__game = {
  get screen() { return screen; },
  get campaign() { return C; },
  get battle() { return G; },
  data: D,
  newCampaign, startChapter, botPlayChapter, botCamp, forecast,
  reachable, threatTiles, alive, buyItem,
  setCampSel(id) { campSel = id; },
  setInstant(v) { INSTANT = !!v; document.body.classList.toggle('instant', INSTANT); },
  async autoCampaign(maxChapters) {
    const results = [];
    const limit = Math.min(maxChapters || 8, D.CHAPTERS.length);
    for (let i = C.chapter; i < limit; i++) {
      botCamp();
      startChapter(i);
      const r = await botPlayChapter(40);
      results.push({ chapter: i + 1, won: r.won, turn: r.turn, kills: r.stats.kills, lost: r.stats.lost });
      if (!r.won) break;
      if (!C.classic) for (const rr of C.roster) rr.alive = true;
      C.chapter = i + 1;
      saveCampaign();
    }
    return results;
  },
};
if (SHOT) stageShot(SHOT);
else render();
