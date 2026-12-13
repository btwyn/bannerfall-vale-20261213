// BANNERFALL VALE — static game data: terrain, classes, skills, heroes,
// enemy types, the eight campaign chapters and the camp shop catalogue.
// Everything here is original; the engine in game.js reads these tables.
'use strict';

// ---------------------------------------------------------------- terrain
// cost: movement points to enter (99 = impassable for ground units).
// def: bonus DEF/RES while standing here. avo: bonus avoid (hit% down).
// heal: fraction of max HP restored at the start of the owner's phase.
const TERRAIN = {
  '.': { name: 'Plain',    icon: '',   cost: 1,  def: 0, avo: 0,  note: 'Open grass. No bonus.' },
  'R': { name: 'Road',     icon: '🛤️', cost: 1,  def: 0, avo: 5,  note: 'Swift going: +5 avoid.' },
  'F': { name: 'Forest',   icon: '🌲', cost: 2,  def: 2, avo: 15, note: 'Cost 2 · +2 DEF · +15 avoid. Rogues crit +15 here.' },
  'H': { name: 'Hill',     icon: '⛰️', cost: 2,  def: 1, avo: 10, note: 'Cost 2 · +1 DEF · ranged units +1 range, +15 hit.' },
  'T': { name: 'Fort',     icon: '🏰', cost: 2,  def: 3, avo: 10, heal: 0.2, note: 'Cost 2 · +3 DEF · heals 20% HP each turn.' },
  'V': { name: 'Village',  icon: '🏠', cost: 1,  def: 1, avo: 5,  note: 'Visit with any hero for gold or a gift.' },
  '~': { name: 'River',    icon: '🌊', cost: 99, def: 0, avo: 0,  note: 'Impassable except for flyers.' },
  '=': { name: 'Bridge',   icon: '🌉', cost: 1,  def: 0, avo: 0,  note: 'Cross the river here.' },
  'M': { name: 'Mountain', icon: '🏔️', cost: 3,  def: 2, avo: 15, note: 'Cost 3 on foot, impassable for cavalry, flyers ignore it. +2 DEF.' },
  'S': { name: 'Sand',     icon: '🏜️', cost: 2,  def: 0, avo: 5,  note: 'Cost 2 · +5 avoid. Flyers ignore the drag.' },
  'N': { name: 'Snow',     icon: '❄️', cost: 2,  def: 1, avo: 5,  note: 'Cost 2 · +1 DEF · +5 avoid.' },
  'A': { name: 'Ash',      icon: '🌋', cost: 1,  def: 0, avo: 0,  burn: 3, note: 'Smouldering ground: 3 damage at turn start.' },
  'G': { name: 'Gate',     icon: '🚪', cost: 2,  def: 2, avo: 10, note: 'Seize point. Alden must claim it. +2 DEF.' },
  'O': { name: 'Throne',   icon: '👑', cost: 2,  def: 3, avo: 10, heal: 0.2, note: 'Seize point. Alden must claim it. +3 DEF, heals 20%.' },
  'C': { name: 'Castle',   icon: '🧱', cost: 1,  def: 1, avo: 5,  note: 'Stone floors of the Ashen keep: +1 DEF, +5 avoid.' },
};

// ----------------------------------------------------------------- skills
// kind drives the engine: shield / pierce / rally / aoe / heal / charge /
// gale / poison / buff / slow. cd = cooldown in turns after use.
const SKILLS = {
  shieldwall: { name: 'Shield Wall', icon: '🛡️', cd: 3, kind: 'shield', target: 'self',
    desc: 'Gain Shield: halve all damage until your next turn.' },
  pierce: { name: 'Pierce', icon: '🎯', cd: 3, kind: 'pierce', target: 'enemy',
    desc: 'A lance thrust that ignores terrain and armour (DEF counts as 0).' },
  rally: { name: 'Rally', icon: '📣', cd: 3, kind: 'rally', target: 'self',
    desc: 'Adjacent allies gain +3 ATK for 2 turns. You may still move first.' },
  volley: { name: 'Volley', icon: '🏹', cd: 4, kind: 'aoe', target: 'tile', range: [2, 4], radius: 1, power: 0.7,
    desc: 'Rain arrows on a 3×3 area at range 2–4 for 70% damage. No counter.' },
  fireball: { name: 'Fireball', icon: '🔥', cd: 4, kind: 'aoe', target: 'tile', range: [1, 3], radius: 1, power: 0.8, status: 'burn',
    desc: 'Explode a 3×3 area at range 1–3 for 80% magic damage and Burn.' },
  mendplus: { name: 'Radiant Mend', icon: '✨', cd: 3, kind: 'heal', target: 'ally', range: [0, 2],
    desc: 'Heal an ally within 2 tiles for double staff power and cleanse status.' },
  charge: { name: 'Charge', icon: '🐎', cd: 3, kind: 'charge', target: 'enemy',
    desc: 'Strike with +2 damage per tile you moved this turn.' },
  galewings: { name: 'Gale Wings', icon: '🪽', cd: 4, kind: 'gale', target: 'self',
    desc: 'Move again after acting — reposition up to your full Move.' },
  poisondart: { name: 'Poison Dart', icon: '☠️', cd: 3, kind: 'poison', target: 'enemy',
    desc: 'A thrown dart (range 1–2) that Poisons: 4 damage per turn for 3 turns.' },
  cleave: { name: 'Cleave', icon: '🪓', cd: 3, kind: 'aoe', target: 'tile', range: [1, 1], radius: 1, power: 0.75,
    desc: 'A sweeping axe blow hitting a whole 3×3 area.' },
  darknova: { name: 'Dark Nova', icon: '🌑', cd: 4, kind: 'aoe', target: 'tile', range: [1, 3], radius: 1, power: 0.85, status: 'slow',
    desc: 'A 3×3 burst of shadow that Slows everyone caught in it.' },
  frostnova: { name: 'Frost Nova', icon: '🧊', cd: 4, kind: 'aoe', target: 'tile', range: [1, 3], radius: 1, power: 0.8, status: 'stun',
    desc: 'A 3×3 burst of ice that may Stun everyone caught in it.' },
  emberrain: { name: 'Ember Rain', icon: '☄️', cd: 4, kind: 'aoe', target: 'tile', range: [2, 4], radius: 1, power: 0.8, status: 'burn',
    desc: 'Burning cinders fall on a 3×3 area and set it ablaze.' },
  warcry: { name: 'Warcry', icon: '😤', cd: 4, kind: 'rally', target: 'self',
    desc: 'Adjacent allies gain +3 ATK for 2 turns.' },
  snipe: { name: 'Snipe', icon: '🔭', cd: 3, kind: 'pierce', target: 'enemy',
    desc: 'A carefully aimed shot that ignores armour.' },
  hexslow: { name: 'Withering Hex', icon: '🕸️', cd: 3, kind: 'slow', target: 'enemy',
    desc: 'Magic that Slows the target: −3 Move and −4 SPD for 2 turns.' },
  drain: { name: 'Soul Drain', icon: '🩸', cd: 3, kind: 'drain', target: 'enemy',
    desc: 'Magic that heals the caster for half the damage dealt.' },
  kingsguard: { name: "King's Guard", icon: '⚜️', cd: 3, kind: 'shield', target: 'self',
    desc: 'Gain Shield: halve all damage until your next turn.' },
};

// ---------------------------------------------------------------- classes
// weapon: sword / lance / axe / bow / tome / staff / dagger.
// Triangle: sword > axe > lance > sword (+10 hit, +2 dmg; reverse −10/−2).
const CLASSES = {
  knight:    { name: 'Knight',         icon: '⚔️', weapon: 'sword',  move: 5, range: [1, 1], skill: 'shieldwall',
    hp: 26, atk: 9,  def: 9,  res: 4, spd: 6,  skl: 8,  luk: 5,
    growth: { hp: 80, atk: 55, def: 60, res: 30, spd: 40, skl: 55, luk: 40 },
    desc: 'Armoured lord of the Vale. Sword tank, Shield Wall.' },
  lancer:    { name: 'Lancer',         icon: '🔱', weapon: 'lance',  move: 5, range: [1, 1], skill: 'pierce', antiCav: true,
    hp: 24, atk: 9,  def: 7,  res: 4, spd: 7,  skl: 9,  luk: 5,
    growth: { hp: 75, atk: 55, def: 50, res: 35, spd: 50, skl: 65, luk: 45 },
    desc: 'Lance wall. +6 damage vs cavalry and flyers, Pierce ignores armour.' },
  axefighter:{ name: 'Axefighter',     icon: '🪓', weapon: 'axe',    move: 5, range: [1, 1], skill: 'rally',
    hp: 28, atk: 11, def: 6,  res: 3, spd: 7,  skl: 7,  luk: 6,
    growth: { hp: 90, atk: 65, def: 45, res: 25, spd: 50, skl: 50, luk: 50 },
    desc: 'Hardest hitter on foot. Rally buffs every adjacent ally.' },
  archer:    { name: 'Archer',         icon: '🏹', weapon: 'bow',    move: 5, range: [2, 3], skill: 'volley', antiFly: true,
    hp: 21, atk: 9,  def: 5,  res: 4, spd: 9,  skl: 11, luk: 7,
    growth: { hp: 65, atk: 55, def: 35, res: 35, spd: 65, skl: 75, luk: 55 },
    desc: 'Range 2–3, +6 vs flyers. Hills stretch her range to 4.' },
  mage:      { name: 'Mage',           icon: '🔮', weapon: 'tome',   move: 5, range: [1, 2], skill: 'fireball', magic: true,
    hp: 20, atk: 11, def: 4,  res: 8, spd: 8,  skl: 9,  luk: 6,
    growth: { hp: 60, atk: 70, def: 30, res: 60, spd: 55, skl: 60, luk: 50 },
    desc: 'Magic strikes RES, not DEF. Fireball burns a 3×3 area.' },
  cleric:    { name: 'Cleric',         icon: '🕊️', weapon: 'staff',  move: 5, range: [1, 1], skill: 'mendplus', healer: true,
    hp: 21, atk: 8,  def: 5,  res: 9, spd: 8,  skl: 7,  luk: 9,
    growth: { hp: 65, atk: 50, def: 35, res: 65, spd: 55, skl: 50, luk: 70 },
    desc: 'Heals allies at range 1 (staff power = ATK + 8). Radiant Mend cleanses.' },
  cavalier:  { name: 'Cavalier',       icon: '🐴', weapon: 'sword',  move: 7, range: [1, 1], skill: 'charge', mounted: true,
    hp: 25, atk: 10, def: 7,  res: 4, spd: 9,  skl: 8,  luk: 6,
    growth: { hp: 80, atk: 60, def: 50, res: 30, spd: 60, skl: 55, luk: 50 },
    desc: 'Move 7. Charge turns a long gallop into bonus damage.' },
  pegasus:   { name: 'Pegasus Knight', icon: '🦄', weapon: 'lance',  move: 7, range: [1, 1], skill: 'galewings', fly: true,
    hp: 22, atk: 9,  def: 5,  res: 8, spd: 11, skl: 9,  luk: 8,
    growth: { hp: 70, atk: 55, def: 35, res: 60, spd: 75, skl: 60, luk: 60 },
    desc: 'Flies over rivers and mountains. Gale Wings: act, then move again.' },
  rogue:     { name: 'Rogue',          icon: '🗡️', weapon: 'dagger', move: 6, range: [1, 1], skill: 'poisondart',
    hp: 22, atk: 9,  def: 5,  res: 5, spd: 12, skl: 11, luk: 9, critBonus: 15,
    growth: { hp: 70, atk: 55, def: 35, res: 40, spd: 80, skl: 75, luk: 65 },
    desc: 'Move 6, +15 crit (+15 more in forest). Poison Dart at range 1–2.' },
};

// Named heroes. joins = chapter index (0-based) where they enter the roster.
const HEROES = [
  { id: 'alden', name: 'Alden', title: 'Banner Lord',   cls: 'knight',     face: '🤴', color: '#c0392b', joins: 0, lord: true },
  { id: 'bram',  name: 'Bram',  title: 'Gate Lancer',   cls: 'lancer',     face: '🧔', color: '#2471a3', joins: 0 },
  { id: 'cora',  name: 'Cora',  title: 'Woodcutter',    cls: 'axefighter', face: '👩‍🦰', color: '#b9770e', joins: 0 },
  { id: 'wren',  name: 'Wren',  title: 'Hill Archer',   cls: 'archer',     face: '🧝‍♀️', color: '#1e8449', joins: 0 },
  { id: 'ilse',  name: 'Ilse',  title: 'Ember Mage',    cls: 'mage',       face: '🧙‍♀️', color: '#7d3c98', joins: 0 },
  { id: 'mira',  name: 'Mira',  title: 'Dawn Cleric',   cls: 'cleric',     face: '👱‍♀️', color: '#d4ac0d', joins: 0 },
  { id: 'sylvi', name: 'Sylvi', title: 'Sky Rider',     cls: 'pegasus',    face: '👩‍✈️', color: '#148f77', joins: 1 },
  { id: 'dain',  name: 'Dain',  title: 'Road Cavalier', cls: 'cavalier',   face: '🧑‍🦱', color: '#935116', joins: 2 },
  { id: 'nyx',   name: 'Nyx',   title: 'Vale Rogue',    cls: 'rogue',      face: '🥷', color: '#2e4053', joins: 3 },
];

// ------------------------------------------------------------ enemy types
const ENEMY_TYPES = {
  brigand:   { name: 'Brigand',      icon: '🗡️', face: '🦹', weapon: 'sword',  move: 5, range: [1, 1],
    hp: 22, atk: 8,  def: 5, res: 3, spd: 7,  skl: 7,  luk: 3 },
  spearman:  { name: 'Spearman',     icon: '🔱', face: '💂', weapon: 'lance',  move: 5, range: [1, 1], antiCav: true,
    hp: 23, atk: 8,  def: 6, res: 3, spd: 6,  skl: 8,  luk: 3 },
  axeman:    { name: 'Axeman',       icon: '🪓', face: '🧌', weapon: 'axe',    move: 5, range: [1, 1], skill: 'warcry',
    hp: 26, atk: 10, def: 5, res: 2, spd: 6,  skl: 6,  luk: 3 },
  bowman:    { name: 'Bowman',       icon: '🏹', face: '🏹', weapon: 'bow',    move: 5, range: [2, 3], antiFly: true,
    hp: 20, atk: 8,  def: 4, res: 3, spd: 8,  skl: 9,  luk: 4 },
  hexer:     { name: 'Hexer',        icon: '🔮', face: '🧙', weapon: 'tome',   move: 5, range: [1, 2], magic: true, skill: 'hexslow',
    hp: 19, atk: 10, def: 3, res: 7, spd: 7,  skl: 8,  luk: 4 },
  acolyte:   { name: 'Acolyte',      icon: '🕯️', face: '🧕', weapon: 'staff',  move: 5, range: [1, 1], healer: true,
    hp: 20, atk: 7,  def: 4, res: 8, spd: 7,  skl: 6,  luk: 6 },
  rider:     { name: 'Raider',       icon: '🐴', face: '🏇', weapon: 'sword',  move: 7, range: [1, 1], mounted: true, skill: 'charge',
    hp: 24, atk: 9,  def: 6, res: 3, spd: 9,  skl: 7,  luk: 4 },
  wyvern:    { name: 'Wyvern',       icon: '🐉', face: '🐲', weapon: 'lance',  move: 7, range: [1, 1], fly: true,
    hp: 24, atk: 10, def: 6, res: 4, spd: 8,  skl: 7,  luk: 3 },
  thief:     { name: 'Thief',        icon: '🗡️', face: '🦊', weapon: 'dagger', move: 6, range: [1, 1], critBonus: 15, skill: 'poisondart',
    hp: 20, atk: 8,  def: 4, res: 4, spd: 12, skl: 10, luk: 7 },
  brute:     { name: 'Brute',        icon: '🪓', face: '👹', weapon: 'axe',    move: 4, range: [1, 1], skill: 'cleave',
    hp: 34, atk: 12, def: 8, res: 3, spd: 4,  skl: 6,  luk: 2 },
  frostbow:  { name: 'Frost Archer', icon: '❄️', face: '☃️', weapon: 'bow',    move: 5, range: [2, 3], antiFly: true, skill: 'snipe',
    hp: 21, atk: 9,  def: 5, res: 5, spd: 9,  skl: 11, luk: 5 },
  ashmage:   { name: 'Ash Mage',     icon: '🌋', face: '👺', weapon: 'tome',   move: 5, range: [1, 2], magic: true, skill: 'emberrain',
    hp: 21, atk: 12, def: 4, res: 8, spd: 8,  skl: 9,  luk: 4 },
  // Bosses — named, tougher, with area skills and a throne/fort to hold.
  warlord:   { name: 'Ghor the Warlord',  icon: '🪓', face: '👑', weapon: 'axe',   move: 5, range: [1, 1], skill: 'cleave', boss: true,
    hp: 42, atk: 14, def: 10, res: 5, spd: 7,  skl: 10, luk: 6 },
  frostlord: { name: 'Vesskar, Frost Revenant', icon: '🧊', face: '💀', weapon: 'tome', move: 5, range: [1, 2], magic: true, skill: 'frostnova', boss: true,
    hp: 40, atk: 15, def: 7,  res: 11, spd: 8,  skl: 11, luk: 6 },
  ashwyrm:   { name: 'Cindermaw the Ash Wyrm', icon: '🐉', face: '🔥', weapon: 'lance', move: 7, range: [1, 1], fly: true, skill: 'emberrain', boss: true,
    hp: 46, atk: 15, def: 9,  res: 7,  spd: 9,  skl: 10, luk: 6 },
  dreadking: { name: 'Malachar, the Ashen King', icon: '⚔️', face: '👿', weapon: 'sword', move: 6, range: [1, 1], skill: 'darknova', boss: true,
    hp: 54, atk: 16, def: 12, res: 9,  spd: 10, skl: 13, luk: 8 },
};

// --------------------------------------------------------------- chapters
// map: 9 rows × 13 cols of terrain chars. deploy: hero start tiles (in
// roster order). foes: [type, x, y, levelBonus]. waves: reinforcements
// arriving at the start of the enemy phase of that turn.
const CHAPTERS = [
  {
    name: 'Chapter 1 · Banners over Brindleford',
    short: 'Brindleford Meadow', biome: 'meadow', objective: 'rout', slots: 6, par: 7,
    intro: 'Raiders burned the mill at dawn. Alden raises the Vale banner for the first time — drive every raider from the meadow.',
    map: [
      '....F....F...',
      '..F....V..F..',
      '....HH...F...',
      '.F...TT....F.',
      '.....TT..H...',
      '..V....F.....',
      '....F....HH..',
      '.F......F....',
      '....F....V...',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3]],
    foes: [
      ['brigand', 9, 2, 0], ['brigand', 10, 6, 0], ['axeman', 8, 4, 0],
      ['spearman', 11, 4, 0], ['bowman', 11, 1, 0], ['brigand', 8, 7, 0],
      ['rider', 12, 8, 1],
    ],
    waves: [],
  },
  {
    name: 'Chapter 2 · The Miller’s Crossing',
    short: 'Miller’s Crossing', biome: 'river', objective: 'rout', slots: 7, par: 8,
    intro: 'The raiders hold both bridges over the Siltwater. Sylvi the sky-rider joins you — flyers cross rivers that stop everyone else.',
    map: [
      '.....F~...F..',
      '..F...~..H...',
      '....F.=.F....',
      '.....F~..V...',
      '.V..H.~...F..',
      '....F.~.TT...',
      '..F...=..TT..',
      '....H.~...F..',
      '.F....~....V.',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3], [1, 6]],
    foes: [
      ['spearman', 8, 2, 0], ['brigand', 9, 4, 0], ['bowman', 10, 1, 0],
      ['axeman', 8, 6, 1], ['hexer', 11, 5, 0], ['brigand', 10, 7, 0],
      ['rider', 12, 3, 1], ['spearman', 9, 8, 0],
    ],
    waves: [
      { turn: 4, foes: [['rider', 12, 0, 1], ['brigand', 12, 8, 0]] },
    ],
  },
  {
    name: 'Chapter 3 · Ambush in the Greenwood',
    short: 'Greenwood Ambush', biome: 'forest', objective: 'boss', slots: 7, par: 8,
    intro: 'Ghor the Warlord has taken the old fort in the Greenwood. Forests blunt arrows and blades alike — defeat Ghor himself.',
    map: [
      'FF..F...F.FF.',
      'F...FF...F..F',
      '..F....V...F.',
      '.F..HH..F.TT.',
      '....HH..F.TT.',
      '..V...F....F.',
      '.F..F....F...',
      'F....FF....FF',
      '.FF...F..F.F.',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3], [1, 6]],
    foes: [
      ['axeman', 7, 2, 1], ['brigand', 8, 5, 1], ['bowman', 9, 1, 1],
      ['thief', 6, 7, 1], ['spearman', 9, 6, 1], ['acolyte', 11, 2, 1],
      ['axeman', 10, 5, 2], ['warlord', 11, 4, 2],
    ],
    waves: [
      { turn: 3, foes: [['thief', 0, 8, 1], ['brigand', 12, 8, 1]] },
    ],
  },
  {
    name: 'Chapter 4 · The Sunken Gate',
    short: 'Sunken Gate Desert', biome: 'desert', objective: 'seize', slots: 7, par: 9,
    intro: 'Beyond the dunes stands the Sunken Gate, last road into the Ashen King’s country. Nyx slips out of the heat haze to guide you. Seize the gate.',
    map: [
      'SS..S..M.SSS.',
      'S..V.S....S..',
      '..S...SS..H..',
      '.SS..H...TT..',
      '....S....TG..',
      '..V...S..TT..',
      '.S..SS...H...',
      'S....S..V.S..',
      '.SS..M..S.SS.',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3], [1, 6]],
    foes: [
      ['rider', 7, 2, 2], ['spearman', 8, 4, 2], ['bowman', 9, 6, 2],
      ['hexer', 10, 2, 2], ['brute', 10, 4, 2], ['acolyte', 11, 6, 2],
      ['rider', 11, 1, 3], ['thief', 7, 7, 2], ['axeman', 9, 3, 2],
    ],
    waves: [
      { turn: 5, foes: [['wyvern', 12, 0, 2], ['rider', 12, 8, 2]] },
    ],
  },
  {
    name: 'Chapter 5 · The Howling Pass',
    short: 'Howling Pass', biome: 'snow', objective: 'boss', slots: 7, par: 9,
    intro: 'Snow chokes the pass and Vesskar, the Frost Revenant, walks it at night. Mountains slow feet, not wings. Break the Revenant.',
    map: [
      'NN.M.N..M.NN.',
      'N...N..V..N..',
      '..N..MM...H..',
      '.N..H....TT..',
      '....NN...TT..',
      '..V..N..H....',
      '.N...MM..N...',
      'N..H....V..N.',
      '.NN.M.N...NN.',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3], [1, 6]],
    foes: [
      ['spearman', 7, 3, 2], ['frostbow', 9, 1, 2], ['axeman', 8, 5, 2],
      ['hexer', 10, 6, 2], ['wyvern', 9, 7, 2], ['acolyte', 11, 2, 2],
      ['brute', 10, 4, 3], ['frostlord', 11, 4, 3],
    ],
    waves: [
      { turn: 4, foes: [['wyvern', 12, 0, 3], ['frostbow', 12, 8, 3]] },
    ],
  },
  {
    name: 'Chapter 6 · Holdfast at Dusk',
    short: 'Holdfast at Dusk', biome: 'fort', objective: 'defend', defendTurns: 6, slots: 8, par: 6,
    intro: 'The garrison is gone and the Ashen host is coming at dusk. Hold the twin forts for 6 turns until the Vale militia arrives.',
    map: [
      '..F...R...F..',
      '.V...RRR....F',
      '....F.R.F....',
      '..TT..R..HH..',
      '..TT.RRR.....',
      '..TT..R..F...',
      '....F.R....V.',
      '.F...RRR...F.',
      '..F...R...F..',
    ],
    deploy: [[3, 4], [3, 3], [3, 5], [4, 2], [2, 2], [2, 6], [4, 6], [1, 4]],
    foes: [
      ['brigand', 10, 1, 4], ['rider', 11, 3, 4], ['axeman', 10, 5, 4],
      ['bowman', 12, 4, 4], ['spearman', 11, 6, 4], ['hexer', 12, 7, 4],
    ],
    waves: [
      { turn: 2, foes: [['rider', 12, 0, 4], ['brigand', 12, 2, 4]] },
      { turn: 3, foes: [['wyvern', 12, 4, 4], ['axeman', 12, 6, 4]] },
      { turn: 4, foes: [['brute', 12, 3, 5], ['acolyte', 12, 5, 4], ['rider', 12, 8, 4]] },
      { turn: 5, foes: [['thief', 12, 1, 4], ['bowman', 12, 7, 4]] },
    ],
  },
  {
    name: 'Chapter 7 · Cindermaw’s Roost',
    short: 'Cindermaw’s Roost', biome: 'ash', objective: 'boss', slots: 8, par: 9,
    intro: 'Ash falls like grey snow. Cindermaw, the great ash wyrm, nests above the caldera road — and the ground itself burns.',
    map: [
      'AA..A..M.AA..',
      'A..V.A....A..',
      '..A...AA..H..',
      '.AA..H...TT..',
      '....A....TT..',
      '..V...A..H...',
      '.A..AA...A...',
      'A....A..V.A..',
      '.AA..M..A.AA.',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3], [1, 6], [2, 4]],
    foes: [
      ['ashmage', 8, 2, 5], ['wyvern', 9, 4, 5], ['brute', 9, 6, 5],
      ['frostbow', 11, 1, 5], ['acolyte', 11, 6, 5], ['rider', 8, 7, 5],
      ['hexer', 10, 3, 5], ['ashwyrm', 11, 4, 6],
    ],
    waves: [
      { turn: 4, foes: [['wyvern', 12, 0, 5], ['ashmage', 12, 8, 5]] },
    ],
  },
  {
    name: 'Chapter 8 · The Ashen Throne',
    short: 'The Ashen Throne', biome: 'castle', objective: 'seize', slots: 8, par: 10,
    intro: 'Malachar, the Ashen King, waits on the throne he stole from the Vale. Seize it back — whatever it costs the banner.',
    map: [
      'CCCTCCRCCTCCC',
      'CCVCCRCCCVCCC',
      'CCCCTTRTTCCCC',
      'CTCCTTRTTCCTC',
      'RRRRRTTRRRROC',
      'CTCCTTRTTCCTC',
      'CCCCTTRTTCCCC',
      'CCVCCRCCCVCCC',
      'CCCTCCRCCTCCC',
    ],
    deploy: [[1, 4], [2, 3], [2, 5], [1, 2], [0, 5], [0, 3], [1, 6], [2, 4]],
    foes: [
      ['brute', 7, 3, 6], ['brute', 7, 5, 6], ['ashmage', 9, 2, 6],
      ['frostbow', 9, 6, 6], ['acolyte', 10, 3, 6], ['wyvern', 10, 6, 6],
      ['thief', 8, 4, 6], ['dreadking', 11, 4, 7],
    ],
    waves: [
      { turn: 4, foes: [['rider', 12, 0, 6], ['rider', 12, 8, 6]] },
      { turn: 7, foes: [['wyvern', 12, 4, 6], ['ashmage', 12, 2, 6]] },
    ],
  },
];

// ------------------------------------------------------------------- shop
const SHOP = [
  { id: 'potion',  name: 'Vulnerary',    icon: '🧪', price: 150, desc: 'Shared stock. A hero drinks it to heal 15 HP (uses their action).' },
  { id: 'weapon',  name: 'Forge Weapon', icon: '🔨', price: 400, desc: 'Selected hero: +2 ATK permanently (tiers I–III, price rises).' },
  { id: 'tonic_hp',  name: 'Heart Tonic',  icon: '❤️', price: 300, desc: 'Selected hero: +4 max HP permanently.' },
  { id: 'tonic_atk', name: 'Might Tonic',  icon: '💪', price: 350, desc: 'Selected hero: +2 ATK permanently.' },
  { id: 'tonic_def', name: 'Guard Tonic',  icon: '🛡️', price: 300, desc: 'Selected hero: +2 DEF permanently.' },
  { id: 'tonic_spd', name: 'Swift Tonic',  icon: '👟', price: 300, desc: 'Selected hero: +2 SPD permanently (double attacks!).' },
  { id: 'revive',  name: 'Phoenix Draught', icon: '🐦‍🔥', price: 800, desc: 'Bring a fallen hero back for the next chapter (Classic mode).' },
];

const DIFFICULTIES = {
  story:    { name: 'Story',    desc: 'Gentler foes (−15% stats). For the tale.', statMul: 0.85, goldMul: 1.2 },
  normal:   { name: 'Normal',   desc: 'The intended campaign.', statMul: 1.0, goldMul: 1.0 },
  hardcore: { name: 'Hardcore', desc: 'Foes +18% stats, sharper aim. For banner veterans.', statMul: 1.18, goldMul: 1.35 },
};

const STATUS_INFO = {
  poison: { icon: '☠️', name: 'Poison', desc: '4 damage at turn start.' },
  burn:   { icon: '🔥', name: 'Burn',   desc: '3 damage at turn start.' },
  stun:   { icon: '💫', name: 'Stun',   desc: 'Loses their next turn.' },
  shield: { icon: '🛡️', name: 'Shield', desc: 'Damage halved.' },
  atkup:  { icon: '⬆️', name: '+ATK',   desc: '+3 ATK from Rally / Warcry.' },
  slow:   { icon: '🕸️', name: 'Slow',   desc: '−3 Move, −4 SPD.' },
};

window.BV_DATA = { TERRAIN, SKILLS, CLASSES, HEROES, ENEMY_TYPES, CHAPTERS, SHOP, DIFFICULTIES, STATUS_INFO };
