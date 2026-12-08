'use strict';

/*
  Turbo Turf Soccer — World Final Edition
  A complete offline five-a-side browser soccer game.
  Structure: configuration (national teams, weather, difficulty),
  utilities, audio, input, match state, formations and cup
  progression, player stamina and skill moves, through-balls and
  switch play, counter-pressing AI with angle-bisector goalkeeping,
  fouls and free kicks, golden-goal overtime, penalty shootouts,
  ball physics (including chipped shots, shot arcs and goalkeeper
  dives), instant goal replays, statistics and commentary, stadium
  rendering, deterministic scenarios, and the main loop.
*/

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('statusText');

const W = 1280;
const H = 720;
const FIELD = { x: 64, y: 96, w: 1152, h: 560 };
FIELD.right = FIELD.x + FIELD.w;
FIELD.bottom = FIELD.y + FIELD.h;
FIELD.cx = FIELD.x + FIELD.w / 2;
FIELD.cy = FIELD.y + FIELD.h / 2;
const GOAL = { h: 154, depth: 30 };
GOAL.top = FIELD.cy - GOAL.h / 2;
GOAL.bottom = FIELD.cy + GOAL.h / 2;

const MATCH_SECONDS = 120;
const PLAYER_R = 16;
const BALL_R = 9;

// Difficulty genuinely changes AI speed, reaction time, tackle
// success, shot placement quality, keeper strength, and how long the
// AI counter-presses after losing the ball.
const DIFFICULTY = {
  easy:   { label: 'Amateur', redSpeed: 0.82, reaction: 0.78, steal: 0.46, shotError: 0.17, keeper: 0.82, pressTime: 1.4, placement: 0.25, foulChance: 0.16 },
  normal: { label: 'Pro',     redSpeed: 1.00, reaction: 1.00, steal: 0.66, shotError: 0.095, keeper: 1.00, pressTime: 2.4, placement: 0.6, foulChance: 0.24 },
  hard:   { label: 'Legend',  redSpeed: 1.12, reaction: 1.22, steal: 0.83, shotError: 0.052, keeper: 1.13, pressTime: 3.4, placement: 0.92, foulChance: 0.32 }
};

// Eight national teams with distinct kits. The player picks their
// team on the menu; the opponent can be cycled or left to auto-pick.
const TEAMS = [
  { code: 'ARG', name: 'Argentina',   primary: '#63a8de', trim: '#ffffff', shorts: '#0f2a4a', gk: '#facc15', hud: '#9fd0ff' },
  { code: 'FRA', name: 'France',      primary: '#173a9e', trim: '#ffffff', shorts: '#f8fafc', gk: '#22c55e', hud: '#93b4ff' },
  { code: 'BRA', name: 'Brazil',      primary: '#facc15', trim: '#16a34a', shorts: '#1d4ed8', gk: '#111827', hud: '#ffe066' },
  { code: 'ESP', name: 'Spain',       primary: '#dc2626', trim: '#facc15', shorts: '#1e3a8a', gk: '#06b6d4', hud: '#ff9d9d' },
  { code: 'ENG', name: 'England',     primary: '#f8fafc', trim: '#1d4ed8', shorts: '#0f2a5c', gk: '#f97316', hud: '#e5eefc' },
  { code: 'GER', name: 'Germany',     primary: '#1f2937', trim: '#facc15', shorts: '#111827', gk: '#e879f9', hud: '#cbd5e1' },
  { code: 'POR', name: 'Portugal',    primary: '#7f1d1d', trim: '#16a34a', shorts: '#14532d', gk: '#facc15', hud: '#f0a3a3' },
  { code: 'NED', name: 'Netherlands', primary: '#f97316', trim: '#ffffff', shorts: '#111827', gk: '#38bdf8', hud: '#ffb37a' }
];

// Match conditions. Rain makes the ball skid further (lower ground
// friction), players turn a little slower on the wet turf, and the
// night setting lights the stadium floodlights.
const WEATHERS = {
  day:   { label: 'Clear Day',      friction: 0.95, night: false, rain: false, grip: 1 },
  night: { label: 'Night Floodlit', friction: 0.92, night: true,  rain: false, grip: 1 },
  rain:  { label: 'Rain',           friction: 0.60, night: true,  rain: true,  grip: 0.85 }
};
const WEATHER_KEYS = ['day', 'night', 'rain'];

const FORMATIONS = {
  balanced: {
    label: 'Balanced 2-1-1',
    slots: [
      { role: 'GK',  number: 1, x: 0.045, y: 0.50, speed: 232 },
      { role: 'DEF', number: 4, x: 0.225, y: 0.27, speed: 240 },
      { role: 'DEF', number: 5, x: 0.225, y: 0.73, speed: 240 },
      { role: 'MID', number: 8, x: 0.425, y: 0.50, speed: 252 },
      { role: 'FWD', number: 9, x: 0.605, y: 0.50, speed: 262 }
    ]
  },
  attacking: {
    label: 'Attacking 1-1-2',
    slots: [
      { role: 'GK',  number: 1,  x: 0.045, y: 0.50, speed: 232 },
      { role: 'DEF', number: 4,  x: 0.205, y: 0.50, speed: 244 },
      { role: 'MID', number: 8,  x: 0.405, y: 0.34, speed: 254 },
      { role: 'FWD', number: 9,  x: 0.595, y: 0.31, speed: 264 },
      { role: 'FWD', number: 10, x: 0.595, y: 0.69, speed: 264 }
    ]
  },
  defensive: {
    label: 'Defensive 2-2-1',
    slots: [
      { role: 'GK',  number: 1, x: 0.045, y: 0.50, speed: 232 },
      { role: 'DEF', number: 4, x: 0.200, y: 0.29, speed: 240 },
      { role: 'DEF', number: 5, x: 0.200, y: 0.71, speed: 240 },
      { role: 'MID', number: 6, x: 0.385, y: 0.36, speed: 250 },
      { role: 'MID', number: 8, x: 0.440, y: 0.60, speed: 254 }
    ]
  }
};

// Cup Run: win three knockout rounds against rising difficulty to lift
// the trophy. A draw replays the round; a loss ends the run.
const CUP_ROUNDS = [
  { name: 'Quarter-final', difficulty: 'easy' },
  { name: 'Semi-final', difficulty: 'normal' },
  { name: 'Final', difficulty: 'hard' }
];

const STAMINA = { sprintDrain: 0.34, regen: 0.20, dashCost: 0.30, exhaustedBelow: 0.05, recoverAbove: 0.28 };
const DASH = { speed: 640, time: 0.16, cooldown: 1.6 };
const CHIP = { minCharge: 0.85, vz: 270, gravity: 640, outfieldReach: 26, keeperCatch: 72, keeperDiveReach: 98 };

const MENU_BUTTONS = {
  oppPrev: { x: 820, y: 200, w: 40, h: 34 },
  oppNext: { x: 1022, y: 200, w: 40, h: 34 },
  day: { x: 200, y: 302, w: 140, h: 38 },
  night: { x: 350, y: 302, w: 180, h: 38 },
  rain: { x: 540, y: 302, w: 110, h: 38 },
  easy: { x: 670, y: 302, w: 130, h: 38 },
  normal: { x: 810, y: 302, w: 110, h: 38 },
  hard: { x: 930, y: 302, w: 130, h: 38 },
  balanced: { x: 200, y: 366, w: 200, h: 38 },
  attacking: { x: 412, y: 366, w: 200, h: 38 },
  defensive: { x: 624, y: 366, w: 200, h: 38 },
  friendly: { x: 200, y: 420, w: 200, h: 38 },
  cup: { x: 412, y: 420, w: 200, h: 38 },
  shootout: { x: 624, y: 420, w: 220, h: 38 },
  start: { x: 490, y: 486, w: 300, h: 56 }
};
// Your-team picker: eight national teams in two rows of four.
const TEAM_BUTTONS = TEAMS.map((team, i) => ({
  x: 200 + (i % 4) * 122, y: 200 + Math.floor(i / 4) * 42, w: 112, h: 34, teamIndex: i
}));
const OPPONENT_BOX = { x: 866, y: 200, w: 150, h: 34 };
const FULLTIME_BUTTON = { x: 490, y: 572, w: 300, h: 50 };

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const length = (x, y) => Math.hypot(x, y);
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const formatTime = seconds => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}

// Small deterministic RNG keeps AI choices stable and screenshots repeatable.
let rngState = 987654321;
function rand() {
  rngState |= 0;
  rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function resetRng(seed = 987654321) { rngState = seed; }

const AudioEngine = {
  ctx: null,
  muted: false,
  unlocked: false,
  unlock() {
    this.unlocked = true;
    this.ensure();
  },
  ensure() {
    if (!this.unlocked) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, duration = 0.12, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + duration);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  },
  kick(power = 0.5) { this.tone(150, 0.13, 'sine', 0.10 + power * 0.08, 58); },
  bounce() { this.tone(185, 0.055, 'triangle', 0.035, 120); },
  tackle() { this.tone(95, 0.12, 'square', 0.05, 55); },
  whistle(long = false) {
    this.tone(2150, long ? 0.42 : 0.16, 'square', 0.035, 2050);
    if (long) this.tone(2150, 0.32, 'square', 0.03, 2050, 0.46);
  },
  goal() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.075, null, i * 0.09));
    this.whistle(false);
  }
};

const input = {
  keys: new Set(),
  pointer: { x: FIELD.right, y: FIELD.cy, down: false },
  chargeHeld: false
};

const game = {
  mode: 'menu',
  previousMode: 'menu',
  difficulty: 'normal',
  formationKey: 'balanced',
  cup: { active: false, round: 0, state: 'in', lastResult: null },
  timeLeft: MATCH_SECONDS,
  elapsed: 0,
  countdown: 0,
  goalTimer: 0,
  lastScorer: null,
  lastScorerPlayer: null,
  kickoffTeam: 'blue',
  score: { blue: 0, red: 0 },
  players: [],
  ball: { x: FIELD.cx, y: FIELD.cy, vx: 0, vy: 0, z: 0, vz: 0, owner: null, intended: null, shotBy: null, lastTouch: null, noCaptureUntil: 0, spin: 0, trail: [], shotOrigin: null, shotChip: false, through: false, throughTarget: null, throughUntil: 0 },
  activeId: null,
  charge: 0,
  charging: false,
  switchCooldown: 0,
  particles: [],
  shake: 0,
  frozen: false,
  stats: null,
  message: '',
  messageTimer: 0,
  momentum: 0,
  ticker: '',
  tickerTimer: 0,
  netBulge: { side: null, t: 0 },
  minuteWarned: false,
  saveBanner: 0,
  saveInfo: null,
  lastShotArc: null,
  replay: null,
  lastThrough: null,
  teamBlueIdx: 0,
  teamRedIdx: 1,
  weather: 'night',
  menuMode: 'cup',
  goldenGoal: false,
  goldenGoalClock: 0,
  pressTimer: 0,
  pressTeam: null,
  lastOwnerTeam: null,
  freekick: null,
  wallIds: [],
  shootout: null,
  shootoutDecidedCup: false
};

function freshStats() {
  return {
    blue: { shots: 0, onTarget: 0, passes: 0, passDone: 0, tackles: 0, saves: 0, through: 0, throughDone: 0, fouls: 0 },
    red: { shots: 0, onTarget: 0, passes: 0, passDone: 0, tackles: 0, saves: 0, through: 0, throughDone: 0, fouls: 0 },
    possession: { blue: 0, red: 0 }
  };
}

function teamDef(team) {
  return TEAMS[team === 'blue' ? game.teamBlueIdx : game.teamRedIdx];
}
function teamCode(team) { return teamDef(team).code; }
function teamName(team) { return teamDef(team).name; }
function weatherDef() { return WEATHERS[game.weather]; }
game.stats = freshStats();

const speckles = Array.from({ length: 210 }, (_, i) => ({
  x: FIELD.x + ((i * 173) % FIELD.w),
  y: FIELD.y + ((i * 97) % FIELD.h),
  r: 0.8 + ((i * 37) % 10) / 8,
  a: 0.04 + ((i * 19) % 10) / 180
}));

// Stadium crowd behind each goal, precomputed so rendering stays pure
// and screenshots repeatable. Blue end on the left, red end on the right.
const crowd = Array.from({ length: 560 }, (_, i) => {
  const side = i % 2;
  const col = (i * 29) % 6;
  const row = Math.floor(i / 12);
  return {
    x: side === 0 ? 10 + col * 8 + ((i * 7) % 5) : W - 58 + col * 8 + ((i * 7) % 5),
    y: FIELD.y + 8 + (row % 62) * 8.6 + ((i * 11) % 4),
    r: 1.6 + ((i * 13) % 10) / 9,
    side,
    ci: i % 5,
    bob: (i % 7) * 0.9
  };
});

// Deterministic rain streaks, animated from the match clock.
const raindrops = Array.from({ length: 150 }, (_, i) => ({
  x: ((i * 211) % (W + 120)) - 60,
  y: (i * 137) % H,
  speed: 480 + ((i * 53) % 220),
  len: 12 + ((i * 29) % 12)
}));
const puddles = Array.from({ length: 14 }, (_, i) => ({
  x: FIELD.x + 70 + ((i * 271) % (FIELD.w - 140)),
  y: FIELD.y + 60 + ((i * 167) % (FIELD.h - 120)),
  rx: 26 + ((i * 41) % 34),
  phase: (i % 7) * 0.9
}));

function teamGoal(team) {
  return team === 'blue' ? { x: FIELD.x, y: FIELD.cy } : { x: FIELD.right, y: FIELD.cy };
}
function attackGoal(team) {
  return team === 'blue' ? { x: FIELD.right, y: FIELD.cy } : { x: FIELD.x, y: FIELD.cy };
}
function playerById(id) { return game.players.find(p => p.id === id) || null; }
function activePlayer() { return playerById(game.activeId); }
function teammates(team) { return game.players.filter(p => p.team === team); }
function opponents(team) { return game.players.filter(p => p.team !== team); }
function outfield(team) { return teammates(team).filter(p => p.role !== 'GK'); }
function nearestPlayer(list, point, excludeId = null) {
  let best = null;
  let bestD = Infinity;
  for (const p of list) {
    if (p.id === excludeId) continue;
    const d = dist(p, point);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
function setStatus(text) {
  if (statusText && statusText.textContent !== text) statusText.textContent = text;
}
function showMessage(text, seconds = 1.6) {
  game.message = text;
  game.messageTimer = seconds;
}

// Commentary ticker: one live line describing the latest event, also
// mirrored to the screen-reader status region.
function commentary(text) {
  game.ticker = text;
  game.tickerTimer = 4.2;
  setStatus(text);
}
function playerLabel(p) {
  return p ? `${teamCode(p.team)} #${p.number}` : 'the ball';
}

function redFormationKey() {
  // The red AI answers an attacking blue shape with numbers up front on
  // Hard, and otherwise mirrors the chosen formation.
  if (game.difficulty === 'hard' && game.formationKey !== 'attacking') return 'attacking';
  return game.formationKey;
}

function createPlayers() {
  game.players = [];
  for (const team of ['blue', 'red']) {
    const slots = FORMATIONS[team === 'blue' ? game.formationKey : redFormationKey()].slots;
    slots.forEach((slot, i) => {
      const fx = team === 'blue' ? slot.x : 1 - slot.x;
      const homeX = FIELD.x + fx * FIELD.w;
      const homeY = FIELD.y + slot.y * FIELD.h;
      game.players.push({
        id: `${team}-${i}`,
        team,
        role: slot.role,
        number: slot.number,
        x: homeX,
        y: homeY,
        homeX,
        homeY,
        vx: 0,
        vy: 0,
        face: team === 'blue' ? 0 : Math.PI,
        speed: slot.speed,
        radius: PLAYER_R,
        runPhase: rand() * Math.PI * 2,
        kickCooldown: 0,
        tackleCooldown: 0,
        slowTimer: 0,
        stunTimer: 0,
        decisionTimer: rand() * 0.3,
        stealCharge: 0,
        stamina: 1,
        exhausted: false,
        dashTimer: 0,
        dashCooldown: 0,
        dashDir: 0,
        diveTimer: 0,
        diveDir: 0,
        kickTimer: 0,
        kickDir: 0,
        throughRun: null,
        trailClock: 0,
        goals: 0,
        shots: 0,
        saves: 0,
        tacklesWon: 0
      });
    });
  }
}

function resetPositions(kickoffTeam = 'blue') {
  game.kickoffTeam = kickoffTeam;
  for (const p of game.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.face = p.team === 'blue' ? 0 : Math.PI;
    p.kickCooldown = 0;
    p.tackleCooldown = 0;
    p.slowTimer = 0;
    p.stunTimer = 0;
    p.stealCharge = 0;
    p.dashTimer = 0;
    p.diveTimer = 0;
    p.kickTimer = 0;
    p.throughRun = null;
    p.stamina = Math.min(1, p.stamina + 0.25);
  }
  // Kickoff taker: the most advanced outfield player, so every
  // formation (including the striker-less defensive shape) restarts well.
  const taker = outfield(kickoffTeam).slice().sort((a, b) =>
    kickoffTeam === 'blue' ? b.homeX - a.homeX : a.homeX - b.homeX)[0];
  taker.x = FIELD.cx + (kickoffTeam === 'blue' ? -22 : 22);
  taker.y = FIELD.cy;
  taker.face = kickoffTeam === 'blue' ? 0 : Math.PI;
  // Kickoff fairness: the defending team starts in its own half, outside the centre circle.
  const support = outfield(kickoffTeam).filter(p => p.id !== taker.id)
    .sort((a, b) => dist(a, taker) - dist(b, taker))[0];
  for (const p of game.players) {
    if (p.team !== kickoffTeam) {
      p.x = p.team === 'blue' ? Math.min(p.x, FIELD.cx - 48) : Math.max(p.x, FIELD.cx + 48);
    } else if (support && p.id === support.id) {
      p.x = FIELD.cx + (kickoffTeam === 'blue' ? -58 : 58);
      p.y = FIELD.cy;
    }
  }
  game.ball.x = FIELD.cx;
  game.ball.y = FIELD.cy;
  game.ball.vx = 0;
  game.ball.vy = 0;
  game.ball.z = 0;
  game.ball.vz = 0;
  game.ball.trail = [];
  game.ball.owner = taker;
  game.ball.intended = null;
  game.ball.shotBy = null;
  game.ball.shotOrigin = null;
  game.ball.shotChip = false;
  game.ball.through = false;
  game.ball.throughTarget = null;
  game.ball.lastTouch = taker;
  game.ball.noCaptureUntil = game.elapsed + 0.2;
  game.activeId = kickoffTeam === 'blue' ? taker.id : nearestPlayer(outfield('blue'), game.ball).id;
  game.charge = 0;
  game.charging = false;
  game.particles = [];
}

function startMatch() {
  AudioEngine.ensure();
  if (game.menuMode === 'shootout') { startShootout(false); return; }
  game.cup.active = game.menuMode === 'cup';
  resetRng(20261208);
  // Cup Run restarts a finished run from the quarter-final; an active
  // run keeps its round and locks the difficulty to that round.
  if (game.cup.active && game.cup.state !== 'in') {
    game.cup = { active: true, round: 0, state: 'in', lastResult: null };
  }
  if (game.cup.active) game.difficulty = CUP_ROUNDS[game.cup.round].difficulty;
  createPlayers();
  game.score = { blue: 0, red: 0 };
  game.stats = freshStats();
  game.timeLeft = MATCH_SECONDS;
  game.elapsed = 0;
  game.lastScorer = null;
  game.lastScorerPlayer = null;
  game.momentum = 0;
  game.minuteWarned = false;
  game.netBulge = { side: null, t: 0 };
  game.saveBanner = 0;
  game.saveInfo = null;
  game.lastShotArc = null;
  game.replay = null;
  game.lastThrough = null;
  game.goldenGoal = false;
  game.goldenGoalClock = 0;
  game.pressTimer = 0;
  game.pressTeam = null;
  game.lastOwnerTeam = null;
  game.freekick = null;
  game.wallIds = [];
  game.shootout = null;
  game.shootoutDecidedCup = false;
  resetPositions('blue');
  game.mode = 'countdown';
  game.countdown = 1.05;
  showMessage('Kick off!', 1.1);
  commentary(game.cup.active
    ? `Cup Run ${CUP_ROUNDS[game.cup.round].name}: ${teamName('blue')} vs ${teamName('red')} (${DIFFICULTY[game.difficulty].label}, ${weatherDef().label}). Win to advance!`
    : `Kick off! ${teamName('blue')} attacks the ${teamName('red')} goal. ${weatherDef().label}.`);
}

function togglePause() {
  if (game.mode === 'paused') {
    game.mode = game.previousMode === 'paused' ? 'playing' : game.previousMode;
    setStatus('Match resumed.');
  } else if (['playing', 'countdown', 'goal', 'freekick'].includes(game.mode)) {
    game.previousMode = game.mode;
    game.mode = 'paused';
    setStatus('Match paused.');
  }
}

function switchActive() {
  if (game.switchCooldown > 0) return;
  const sorted = outfield('blue').slice().sort((a, b) => dist(a, game.ball) - dist(b, game.ball));
  const idx = sorted.findIndex(p => p.id === game.activeId);
  const next = sorted[(idx + 1) % sorted.length] || sorted[0];
  if (next) {
    game.activeId = next.id;
    game.switchCooldown = 0.22;
  }
}

function ensureActive() {
  const owner = game.ball.owner;
  if (owner && owner.team === 'blue') {
    game.activeId = owner.id;
    return;
  }
  const current = activePlayer();
  const nearest = nearestPlayer(outfield('blue'), game.ball);
  if (!current || current.team !== 'blue' || current.role === 'GK') {
    game.activeId = nearest.id;
    return;
  }
  // Gentle auto-switch only when another Blue player is clearly better placed.
  if (nearest && nearest.id !== current.id && dist(nearest, game.ball) + 85 < dist(current, game.ball) && game.switchCooldown <= 0) {
    game.activeId = nearest.id;
    game.switchCooldown = 0.35;
  }
}

function moveToward(p, target, maxSpeed, dt, arriveRadius = 18) {
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = length(dx, dy);
  let desiredX = 0;
  let desiredY = 0;
  if (d > 0.5) {
    const speedScale = d < arriveRadius ? Math.max(0.18, d / arriveRadius) : 1;
    desiredX = (dx / d) * maxSpeed * speedScale;
    desiredY = (dy / d) * maxSpeed * speedScale;
  }
  accelerate(p, desiredX, desiredY, dt);
}

function accelerate(p, desiredX, desiredY, dt) {
  const accel = (p.stunTimer > 0 ? 520 : 1850) * weatherDef().grip;
  const dvx = desiredX - p.vx;
  const dvy = desiredY - p.vy;
  const dv = length(dvx, dvy);
  const maxDelta = accel * dt;
  if (dv > maxDelta && dv > 0) {
    p.vx += (dvx / dv) * maxDelta;
    p.vy += (dvy / dv) * maxDelta;
  } else {
    p.vx = desiredX;
    p.vy = desiredY;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, FIELD.x + p.radius, FIELD.right - p.radius);
  p.y = clamp(p.y, FIELD.y + p.radius, FIELD.bottom - p.radius);
  const speed = length(p.vx, p.vy);
  if (speed > 12) {
    p.face = angleLerp(p.face, Math.atan2(p.vy, p.vx), 0.28);
    p.runPhase += speed * dt * 0.055;
  }
}

function formationTarget(p) {
  const progress = clamp((game.ball.x - FIELD.x) / FIELD.w, 0, 1);
  const shift = (progress - 0.5) * (p.role === 'FWD' ? 170 : 125);
  return {
    x: clamp(p.homeX + shift, FIELD.x + 28, FIELD.right - 28),
    y: clamp(p.homeY + (game.ball.y - p.homeY) * 0.18, FIELD.y + 28, FIELD.bottom - 28)
  };
}

function keeperTarget(p) {
  const own = teamGoal(p.team);
  const dir = p.team === 'blue' ? 1 : -1;
  const ball = game.ball;
  // Shot reading: when an opponent's shot is travelling toward this
  // goal, the keeper steps to where the ball will cross the line —
  // but only once the shot is close enough to read, and never with
  // perfect information (keeperError is fixed when the shot is struck).
  if (ball.shotBy && ball.shotBy.team !== p.team && !ball.owner) {
    const towardGoal = p.team === 'blue' ? ball.vx < -40 : ball.vx > 40;
    if (towardGoal && Math.abs(ball.x - own.x) < 460) {
      const t = Math.abs((own.x - ball.x) / ball.vx);
      return {
        x: own.x + dir * 30,
        y: clamp(ball.y + ball.vy * t + (ball.keeperError || 0), GOAL.top + 14, GOAL.bottom - 14)
      };
    }
  }
  const ballNear = dist(p, ball) < 165 && !ball.owner;
  if (ballNear) return { x: ball.x, y: ball.y };
  // Angle-bisector positioning: the keeper stands on the bisector of
  // the angle the ball subtends at the two posts, advancing off his
  // line as the ball gets closer to narrow the shooting angle.
  const u1 = { x: own.x - ball.x, y: GOAL.top - ball.y };
  const u2 = { x: own.x - ball.x, y: GOAL.bottom - ball.y };
  const l1 = length(u1.x, u1.y) || 1;
  const l2 = length(u2.x, u2.y) || 1;
  const bx = u1.x / l1 + u2.x / l2;
  const by = u1.y / l1 + u2.y / l2;
  const bl = length(bx, by) || 1;
  const ballDist = dist(ball, own);
  const depth = clamp(118 - ballDist * 0.085, 26, 74);
  const keeperX = own.x + dir * depth;
  const t = Math.abs(bx / bl) > 0.05 ? (keeperX - ball.x) / (bx / bl) : 0;
  const y = t > 0 ? ball.y + (by / bl) * t : FIELD.cy + (ball.y - FIELD.cy) * 0.58;
  return {
    x: keeperX,
    y: clamp(y, GOAL.top + 16, GOAL.bottom - 16)
  };
}

function supportTarget(p) {
  const owner = game.ball.owner;
  if (!owner) return formationTarget(p);
  if (owner.team === p.team) {
    if (p.role === 'FWD') {
      const dir = p.team === 'blue' ? 1 : -1;
      const goal = attackGoal(p.team);
      const progress = dir === 1 ? (owner.x - FIELD.x) / FIELD.w : (FIELD.right - owner.x) / FIELD.w;
      if (progress > 0.58 && owner.id !== p.id) {
        // Far-post run: once the attack reaches the final third the
        // striker attacks the far post for the cutback or cross.
        return {
          x: clamp(goal.x - dir * 96, FIELD.x + 40, FIELD.right - 40),
          y: owner.y < FIELD.cy ? GOAL.bottom - 18 : GOAL.top + 18
        };
      }
      // Diagonal through-run: sprint across the last defender into
      // the far channel, slanting back toward goal so a through-ball
      // can be threaded into the space ahead.
      const farChannel = owner.y < FIELD.cy ? FIELD.y + 405 : FIELD.y + 155;
      return {
        x: clamp(owner.x + dir * 235, FIELD.x + 40, FIELD.right - 40),
        y: clamp(lerp(farChannel, FIELD.cy, 0.32), FIELD.y + 40, FIELD.bottom - 40)
      };
    }
    if (p.role === 'MID') {
      const dir = p.team === 'blue' ? 1 : -1;
      // When the carrier is a defender, the midfielder runs beyond
      // diagonally to become the through-ball option; otherwise he
      // drops in behind as the safe recycle pass.
      if (owner.role === 'DEF') {
        return {
          x: clamp(owner.x + dir * 210, FIELD.x + 35, FIELD.right - 35),
          y: clamp(owner.y + (owner.y < FIELD.cy ? 150 : -150), FIELD.y + 40, FIELD.bottom - 40)
        };
      }
      // Edge-of-box cutback spot when the striker carries it wide.
      if (owner.role === 'FWD' && Math.abs(owner.y - FIELD.cy) > 120) {
        const goal = attackGoal(p.team);
        return {
          x: clamp(goal.x - dir * 175, FIELD.x + 35, FIELD.right - 35),
          y: clamp(FIELD.cy + (owner.y < FIELD.cy ? 46 : -46), FIELD.y + 35, FIELD.bottom - 35)
        };
      }
      return {
        x: clamp(owner.x - dir * 95, FIELD.x + 35, FIELD.right - 35),
        y: clamp(owner.y + (owner.y < FIELD.cy ? 105 : -105), FIELD.y + 35, FIELD.bottom - 35)
      };
    }
    // Overlap: when the attack reaches the final third, the nearest
    // defender sprints beyond the carrier on the wide side, opening a
    // cut-back lane.
    if (p.role === 'DEF') {
      const dir = p.team === 'blue' ? 1 : -1;
      const progress = dir === 1 ? (owner.x - FIELD.x) / FIELD.w : (FIELD.right - owner.x) / FIELD.w;
      const nearestDef = nearestPlayer(teammates(p.team).filter(q => q.role === 'DEF'), owner);
      if (progress > 0.62 && nearestDef && nearestDef.id === p.id) {
        return {
          x: clamp(owner.x + dir * 120, FIELD.x + 35, FIELD.right - 35),
          y: owner.y < FIELD.cy ? FIELD.y + 60 : FIELD.bottom - 60
        };
      }
    }
    return formationTarget(p);
  }
  return formationTarget(p);
}

function updateControlled(p, dt) {
  let ix = 0;
  let iy = 0;
  if (input.keys.has('arrowleft') || input.keys.has('a')) ix -= 1;
  if (input.keys.has('arrowright') || input.keys.has('d')) ix += 1;
  if (input.keys.has('arrowup') || input.keys.has('w')) iy -= 1;
  if (input.keys.has('arrowdown') || input.keys.has('s')) iy += 1;
  const mag = length(ix, iy) || 1;
  const hasBall = game.ball.owner === p;
  // Stamina: sprinting drains the meter; an exhausted player must
  // recover past the threshold before the sprint bonus returns.
  const wantsSprint = input.keys.has('shift') && (ix !== 0 || iy !== 0);
  if (p.exhausted && p.stamina > STAMINA.recoverAbove) p.exhausted = false;
  const sprinting = wantsSprint && !p.exhausted && p.stamina > STAMINA.exhaustedBelow;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
    if (p.stamina <= STAMINA.exhaustedBelow) p.exhausted = true;
    p.trailClock -= dt;
    if (p.trailClock <= 0) { spawnDust(p.x, p.y + 8, 1); p.trailClock = 0.09; }
  } else {
    p.stamina = Math.min(1, p.stamina + STAMINA.regen * dt);
  }
  let maxSpeed = p.speed * (sprinting ? 1.26 : 1) * (hasBall ? 0.94 : 1);
  if (p.slowTimer > 0) maxSpeed *= 0.55;
  if (p.stunTimer > 0) maxSpeed *= 0.35;
  if (p.dashTimer > 0) {
    // Skill dash: a short burst along the dash direction that also
    // shrugs off tackles while it lasts.
    accelerate(p, Math.cos(p.dashDir) * DASH.speed, Math.sin(p.dashDir) * DASH.speed, dt);
  } else {
    accelerate(p, (ix / mag) * maxSpeed, (iy / mag) * maxSpeed, dt);
  }
  if (hasBall) {
    p.face = angleLerp(p.face, angleTo(p, input.pointer), 0.42);
  } else if (ix === 0 && iy === 0) {
    p.face = angleLerp(p.face, angleTo(p, game.ball), 0.08);
  }
}

// F key: skill dash for the controlled player. Costs stamina, has a
// cooldown, and beats a tackle timed during the burst.
function tryDash(p) {
  if (!p || game.mode !== 'playing' || p.dashCooldown > 0 || p.dashTimer > 0) return false;
  if (p.stamina < STAMINA.dashCost) { showMessage('Too tired to dash!', 0.8); return false; }
  let dx = 0;
  let dy = 0;
  if (input.keys.has('arrowleft') || input.keys.has('a')) dx -= 1;
  if (input.keys.has('arrowright') || input.keys.has('d')) dx += 1;
  if (input.keys.has('arrowup') || input.keys.has('w')) dy -= 1;
  if (input.keys.has('arrowdown') || input.keys.has('s')) dy += 1;
  p.dashDir = (dx !== 0 || dy !== 0) ? Math.atan2(dy, dx) : p.face;
  p.dashTimer = DASH.time;
  p.dashCooldown = DASH.cooldown;
  p.stamina = Math.max(0, p.stamina - STAMINA.dashCost);
  spawnDust(p.x, p.y + 6, 7);
  AudioEngine.tone(320, 0.1, 'triangle', 0.05, 520);
  return true;
}

function choosePassReceiver(passer, aimAngle = null) {
  const mates = teammates(passer.team).filter(p => p.id !== passer.id && p.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const d = dist(passer, mate);
    if (d < 55) continue;
    const angle = angleTo(passer, mate);
    const alignment = aimAngle === null ? 0.45 : Math.cos(angle - aimAngle);
    const progress = passer.team === 'blue' ? (mate.x - passer.x) / FIELD.w : (passer.x - mate.x) / FIELD.w;
    const nearestOpp = nearestPlayer(opponents(passer.team), mate);
    const openness = nearestOpp ? clamp(dist(mate, nearestOpp) / 180, 0, 1) : 1;
    const score = alignment * 2.1 + progress * 1.4 + openness * 0.9 - d / 900;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best || nearestPlayer(mates, passer, passer.id);
}

function releaseBall(p, angle, speed, intended = null, isShot = false, chip = false) {
  const ball = game.ball;
  ball.owner = null;
  ball.intended = intended;
  ball.shotBy = isShot ? p : null;
  ball.shotOrigin = isShot ? { x: p.x, y: p.y } : null;
  ball.shotChip = isShot ? chip : false;
  ball.through = false;
  ball.throughTarget = null;
  ball.lastTouch = p;
  game.lastOwnerTeam = p.team;
  p.kickTimer = isShot ? 0.38 : 0.24;
  p.kickDir = angle;
  ball.x = p.x + Math.cos(angle) * 23;
  ball.y = p.y + Math.sin(angle) * 23;
  ball.vx = Math.cos(angle) * speed + p.vx * 0.18;
  ball.vy = Math.sin(angle) * speed + p.vy * 0.18;
  // A fully charged shot becomes a chip: the ball leaves the ground
  // and can only be gathered once it drops, unless the keeper reaches it.
  ball.z = 0;
  ball.vz = chip ? CHIP.vz : 0;
  ball.noCaptureUntil = game.elapsed + (isShot ? 0.20 : 0.16);
  p.kickCooldown = 0.22;
  spawnDust(ball.x, ball.y, isShot ? 7 : 4);
  AudioEngine.kick(isShot ? clamp(speed / 1000, 0.25, 1) : 0.35);
}

function passTo(p, receiver, leadTime = 0.22) {
  if (!receiver) return false;
  const tx = receiver.x + receiver.vx * leadTime;
  const ty = receiver.y + receiver.vy * leadTime;
  const angle = Math.atan2(ty - p.y, tx - p.x);
  const d = Math.hypot(tx - p.x, ty - p.y);
  releaseBall(p, angle, clamp(d * 1.85, 350, 680), receiver, false);
  game.stats[p.team].passes += 1;
  return true;
}

function passBall(p, aimAngle = null) {
  if (game.ball.owner !== p || p.kickCooldown > 0) return false;
  return passTo(p, choosePassReceiver(p, aimAngle));
}

// Distance from a point to the segment a→b; used to judge whether a
// passing lane is actually clear of defenders.
function laneClearance(from, to, opponentsList) {
  let best = Infinity;
  const abx = to.x - from.x;
  const aby = to.y - from.y;
  const len2 = abx * abx + aby * aby || 1;
  for (const opp of opponentsList) {
    const t = clamp(((opp.x - from.x) * abx + (opp.y - from.y) * aby) / len2, 0, 1);
    const px = from.x + abx * t;
    const py = from.y + aby * t;
    best = Math.min(best, Math.hypot(opp.x - px, opp.y - py));
  }
  return best;
}

// The space a runner should attack: ahead of his current position,
// slanting diagonally across the defence toward the far channel.
function throughLeadPoint(passer, runner) {
  const dir = passer.team === 'blue' ? 1 : -1;
  const slant = runner.y < FIELD.cy ? 84 : -84;
  return {
    x: clamp(runner.x + dir * 140 + runner.vx * 0.3, FIELD.x + 46, FIELD.right - 46),
    y: clamp(runner.y + slant + runner.vy * 0.3, FIELD.y + 44, FIELD.bottom - 44)
  };
}

// Pick the teammate whose diagonal run opens the best through-ball:
// forward progress, space at the lead point, a clear lane, and (for
// the human) alignment with the mouse aim.
function throughPreview(passer, aimAngle = null) {
  const mates = teammates(passer.team).filter(p => p.id !== passer.id && p.role !== 'GK');
  const opps = opponents(passer.team);
  const dir = passer.team === 'blue' ? 1 : -1;
  let best = null;
  for (const runner of mates) {
    const lead = throughLeadPoint(passer, runner);
    const progress = ((lead.x - passer.x) * dir) / FIELD.w;
    if (progress < 0.04) continue;
    const nearestOpp = nearestPlayer(opps, lead);
    const openness = nearestOpp ? dist(lead, nearestOpp) : 300;
    const lane = laneClearance(passer, lead, opps);
    const d = dist(passer, lead);
    let score = progress * 2.4 + clamp(openness / 170, 0, 1.4) + clamp(lane / 130, 0, 1.2) - d / 1400;
    // A lead point in the opposing keeper's lap is a gift, not a chance.
    const oppKeeper = opps.find(q => q.role === 'GK');
    if (oppKeeper) {
      const keeperDist = dist(lead, oppKeeper);
      if (keeperDist < 115) score -= (115 - keeperDist) / 55;
    }
    if (aimAngle !== null) score += Math.cos(angleTo(passer, lead) - aimAngle) * 0.9;
    if (runner.role === 'FWD') score += 0.35;
    if (!best || score > best.score) best = { runner, lead, score, openness, lane };
  }
  return best;
}

// Shift+E / T: thread the ball into space ahead of the best runner,
// who sprints diagonally to meet it in behind the defence.
function throughBall(p, aimAngle = null) {
  if (game.ball.owner !== p || p.kickCooldown > 0) return false;
  const preview = throughPreview(p, aimAngle);
  if (!preview) return passBall(p, aimAngle);
  const { runner, lead } = preview;
  // Aim at the meeting point on the runner's diagonal, not the far
  // end of his run: he collects the ball in stride, ahead of the
  // recovering keeper, instead of waiting for it in the box.
  const meet = { x: runner.x + (lead.x - runner.x) * 0.7, y: runner.y + (lead.y - runner.y) * 0.7 };
  const angle = Math.atan2(meet.y - p.y, meet.x - p.x);
  const d = dist(p, meet);
  releaseBall(p, angle, clamp(d * 1.8, 420, 720), runner, false);
  const ball = game.ball;
  ball.through = true;
  ball.throughTarget = { x: lead.x, y: lead.y };
  ball.throughUntil = game.elapsed + 1.7;
  runner.throughRun = { x: lead.x, y: lead.y, until: game.elapsed + 1.7, fromX: runner.x, fromY: runner.y };
  game.lastThrough = { team: p.team, runnerId: runner.id, fromX: p.x, fromY: p.y, toX: lead.x, toY: lead.y, timer: 1.25 };
  game.stats[p.team].passes += 1;
  game.stats[p.team].through += 1;
  game.momentum = clamp(game.momentum + (p.team === 'blue' ? 0.14 : -0.14), -1, 1);
  commentary(`Threaded through! ${playerLabel(runner)} is in behind the defence!`);
  return true;
}

// Switch play: when one flank is crowded, swing the ball to the
// far-side teammate standing in space.
function switchPlay(p) {
  const mates = teammates(p.team).filter(q => q.id !== p.id && q.role !== 'GK');
  const farSide = mates.filter(q => (q.y - FIELD.cy) * (p.y - FIELD.cy) < 0 || Math.abs(q.y - p.y) > 240);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of farSide) {
    const nearestOpp = nearestPlayer(opponents(p.team), mate);
    const openness = nearestOpp ? dist(mate, nearestOpp) : 300;
    const lane = laneClearance(p, mate, opponents(p.team));
    const score = openness + lane * 0.7 - dist(p, mate) * 0.12;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  if (!best || bestScore < 120) return false;
  if (!passTo(p, best, 0.3)) return false;
  commentary(`${playerLabel(p)} switches play to the open side!`);
  return true;
}

// Smarter shot placement: pick the corner farther from the keeper,
// tucked closer to the post as placement skill rises. A keeper who
// has advanced off his line invites the chip.
function pickShotTarget(p) {
  const goal = attackGoal(p.team);
  const keeper = opponents(p.team).find(q => q.role === 'GK');
  const settings = DIFFICULTY[game.difficulty];
  const skill = p.team === 'red' ? settings.placement : 0.65;
  const farTop = keeper ? keeper.y > FIELD.cy : rand() < 0.5;
  const inset = lerp(34, 9, skill) + rand() * 10;
  const targetY = farTop ? GOAL.top + inset : GOAL.bottom - inset;
  const keeperAdvanced = keeper ? Math.abs(keeper.x - goal.x) > 62 : false;
  return {
    x: goal.x,
    y: clamp(targetY, GOAL.top + 6, GOAL.bottom - 6),
    chip: keeperAdvanced && rand() < 0.3 + skill * 0.3
  };
}

function shootBall(p, aimAngle, charge = 0.55) {
  if (game.ball.owner !== p || p.kickCooldown > 0) return false;
  const settings = DIFFICULTY[game.difficulty];
  const pressure = nearestPlayer(opponents(p.team), p);
  const pressureFactor = pressure && dist(pressure, p) < 70 ? 1.7 : 1;
  const error = p.team === 'red' ? settings.shotError : 0.035;
  const angle = aimAngle + (rand() - 0.5) * error * pressureFactor;
  const chip = charge >= CHIP.minCharge;
  releaseBall(p, angle, chip ? 500 + charge * 210 : 540 + clamp(charge, 0, 1) * 440, null, true, chip);
  // The defending keeper reads the shot with imperfect information:
  // a fixed lateral error, smaller for stronger keepers.
  const keeperSkill = p.team === 'blue' ? settings.keeper : 1;
  game.ball.keeperError = (rand() - 0.5) * 2 * 42 / keeperSkill;
  game.stats[p.team].shots += 1;
  p.shots += 1;
  game.momentum = clamp(game.momentum + (p.team === 'blue' ? 0.22 : -0.22), -1, 1);
  game.shake = Math.max(game.shake, 2.5 + charge * 2.5);
  if (chip) commentary(`${playerLabel(p)} chips it toward goal!`);
  return true;
}

function attemptTackle(defender, forceSuccess = false) {
  const carrier = game.ball.owner;
  if (!carrier || carrier.team === defender.team || defender.tackleCooldown > 0) return false;
  defender.tackleCooldown = 0.58;
  const d = dist(defender, carrier);
  const settings = DIFFICULTY[game.difficulty];
  const baseChance = defender.team === 'red' ? settings.steal : 0.72;
  // A carrier mid skill-dash shrugs off most tackles.
  const dashFactor = carrier.dashTimer > 0 ? 0.45 : 1;
  const chance = clamp((baseChance + (38 - d) / 90) * dashFactor, 0.08, 0.94);
  if (d <= 42 && (forceSuccess || rand() < chance)) {
    const angle = angleTo(defender, carrier);
    game.ball.owner = null;
    game.ball.intended = null;
    game.ball.shotBy = null;
    game.ball.lastTouch = defender;
    game.ball.x = carrier.x + Math.cos(angle) * 18;
    game.ball.y = carrier.y + Math.sin(angle) * 18;
    game.ball.vx = Math.cos(angle) * 285 + defender.vx * 0.35;
    game.ball.vy = Math.sin(angle) * 285 + defender.vy * 0.35;
    game.ball.z = 0;
    game.ball.vz = 0;
    game.ball.noCaptureUntil = game.elapsed + 0.28;
    carrier.stunTimer = 0.34;
    game.stats[defender.team].tackles += 1;
    defender.tacklesWon += 1;
    spawnDust(carrier.x, carrier.y, 6);
    AudioEngine.tackle();
    if (defender.team === 'blue') {
      showMessage('Tackle won!', 0.8);
      commentary(`${playerLabel(defender)} wins it back with a crunching tackle!`);
    }
    return true;
  }
  defender.slowTimer = 0.42;
  // A mistimed hard tackle concedes a foul: lunging from behind the
  // carrier or at full stretch risks the whistle and a free kick.
  const fromBehind = Math.cos(angleTo(carrier, defender) - carrier.face) < -0.35;
  const foulChance = (defender.team === 'red' ? settings.foulChance : 0.22) * (fromBehind ? 1.7 : 1) * (d > 34 ? 1.25 : 1);
  if (d <= 52 && rand() < foulChance) {
    setupFreeKick(carrier.team, carrier.x, carrier.y, defender);
    return false;
  }
  return false;
}

// Free kick restart: ball placed at the foul spot, the defending
// team builds a two-man wall on the line to goal, play resumes with
// the taker in possession. Wall players can block a direct shot.
function setupFreeKick(attackingTeam, x, y, fouler) {
  game.stats[fouler.team].fouls += 1;
  const goal = attackGoal(attackingTeam);
  const spot = { x: clamp(x, FIELD.x + 60, FIELD.right - 60), y: clamp(y, FIELD.y + 50, FIELD.bottom - 50) };
  const taker = nearestPlayer(outfield(attackingTeam), spot);
  const defenders = outfield(fouler.team).slice().sort((a, b) => dist(a, spot) - dist(b, spot));
  const wall = defenders.slice(0, 2);
  const toGoal = Math.atan2(goal.y - spot.y, goal.x - spot.x);
  const wallDist = 78;
  wall.forEach((w, i) => {
    const off = (i - (wall.length - 1) / 2) * 30;
    w.x = clamp(spot.x + Math.cos(toGoal) * wallDist + Math.cos(toGoal + Math.PI / 2) * off, FIELD.x + 24, FIELD.right - 24);
    w.y = clamp(spot.y + Math.sin(toGoal) * wallDist + Math.sin(toGoal + Math.PI / 2) * off, FIELD.y + 24, FIELD.bottom - 24);
    w.vx = 0; w.vy = 0;
    w.face = toGoal + Math.PI;
  });
  for (const p of game.players) {
    if (p.id === taker.id || wall.includes(p) || p.role === 'GK') continue;
    if (dist(p, spot) < 95) {
      const away = Math.atan2(p.y - spot.y, p.x - spot.x);
      p.x = clamp(spot.x + Math.cos(away) * 105, FIELD.x + 24, FIELD.right - 24);
      p.y = clamp(spot.y + Math.sin(away) * 105, FIELD.y + 24, FIELD.bottom - 24);
    }
  }
  taker.x = spot.x - Math.cos(toGoal) * 24;
  taker.y = spot.y - Math.sin(toGoal) * 24;
  taker.vx = 0; taker.vy = 0;
  taker.face = toGoal;
  game.ball.x = spot.x;
  game.ball.y = spot.y;
  game.ball.vx = 0; game.ball.vy = 0; game.ball.z = 0; game.ball.vz = 0;
  game.ball.owner = taker;
  game.ball.intended = null;
  game.ball.shotBy = null;
  game.ball.shotOrigin = null;
  game.ball.through = false;
  game.ball.lastTouch = taker;
  game.ball.noCaptureUntil = game.elapsed + 0.3;
  game.wallIds = wall.map(w => w.id);
  game.freekick = { team: attackingTeam, x: spot.x, y: spot.y, timer: 1.5, takerId: taker.id, wallUntil: game.elapsed + 5 };
  game.charging = false;
  game.charge = 0;
  game.mode = 'freekick';
  if (attackingTeam === 'blue') game.activeId = taker.id;
  else taker.decisionTimer = 0.9;
  AudioEngine.whistle(false);
  showMessage('Free kick!', 1.4);
  commentary(`Foul by ${playerLabel(fouler)}! ${teamName(attackingTeam)} free kick — wall is set.`);
}

function updateRedCarrier(p, dt) {
  const goal = attackGoal('red');
  const settings = DIFFICULTY[game.difficulty];
  p.decisionTimer -= dt;
  const nearestBlue = nearestPlayer(outfield('blue'), p);
  const pressure = nearestBlue ? dist(nearestBlue, p) : 999;
  const goalDist = dist(p, goal);
  // Late urgency: a trailing red side shoots earlier and presses the
  // clock; a leading red side protects the ball instead.
  const trailing = game.score.red < game.score.blue;
  const lateGame = game.timeLeft < 35;
  const shootRange = trailing && lateGame ? 460 : 385;
  if (p.decisionTimer <= 0) {
    p.decisionTimer = 0.34 / settings.reaction;
    if (goalDist < shootRange && Math.abs(p.y - FIELD.cy) < 210) {
      const target = pickShotTarget(p);
      shootBall(p, Math.atan2(target.y - p.y, target.x - p.x), target.chip ? 0.95 : 0.55 + rand() * 0.35);
      return;
    }
    // Through-ball: if a runner has slipped in behind with a clear
    // lane, thread it into the space instead of dribbling on.
    const preview = throughPreview(p, angleTo(p, goal));
    if (preview && preview.score > 1.75 && preview.lane > 46 && rand() < 0.5 * settings.reaction) {
      if (throughBall(p, angleTo(p, goal))) return;
    }
    if (pressure < 82) {
      // Crowded flank: switch play to the far side when it is open.
      if (rand() < 0.55 && switchPlay(p)) return;
      const receiver = choosePassReceiver(p, angleTo(p, goal));
      if (receiver && dist(receiver, nearestPlayer(outfield('blue'), receiver) || receiver) > 62) {
        passBall(p, angleTo(p, goal));
        return;
      }
    } else if (rand() < 0.16 && switchPlay(p)) {
      return;
    }
  }
  let tx = goal.x;
  let ty = FIELD.cy + Math.sin(game.elapsed * 1.7 + p.number) * 55;
  if (nearestBlue && pressure < 105) {
    const away = Math.atan2(p.y - nearestBlue.y, p.x - nearestBlue.x);
    tx += Math.cos(away) * 120;
    ty += Math.sin(away) * 120;
  }
  moveToward(p, { x: tx, y: ty }, p.speed * settings.redSpeed * 0.94, dt, 8);
}

function updateAIPlayer(p, dt) {
  const settings = DIFFICULTY[game.difficulty];
  const ball = game.ball;
  const owner = ball.owner;
  let maxSpeed = p.speed * (p.team === 'red' ? settings.redSpeed : 0.96);
  if (p.slowTimer > 0) maxSpeed *= 0.55;
  if (p.stunTimer > 0) maxSpeed *= 0.35;

  if (p.role === 'GK') {
    if (owner === p) {
      // AI goalkeepers distribute the ball instead of holding it indefinitely.
      p.decisionTimer -= dt;
      const own = teamGoal(p.team);
      const dir = p.team === 'blue' ? 1 : -1;
      moveToward(p, { x: own.x + dir * 58, y: FIELD.cy }, maxSpeed * 0.72, dt, 12);
      p.face = angleLerp(p.face, angleTo(p, attackGoal(p.team)), 0.3);
      if (p.decisionTimer <= 0) {
        // Distribution picks the open side: the teammate with the
        // most space around him and a clear lane, favouring width so
        // the attack starts away from the press.
        const mates = outfield(p.team);
        let best = null;
        let bestScore = -Infinity;
        for (const mate of mates) {
          const nearestOpp = nearestPlayer(opponents(p.team), mate);
          const openness = nearestOpp ? dist(mate, nearestOpp) : 300;
          const lane = laneClearance(p, mate, opponents(p.team));
          const width = Math.abs(mate.y - FIELD.cy) / FIELD.h;
          const score = openness + lane * 0.8 + width * 130 - dist(p, mate) * 0.1;
          if (score > bestScore) { bestScore = score; best = mate; }
        }
        if (best) {
          passTo(p, best, 0.28);
          commentary(`${playerLabel(p)} distributes to the open side.`);
        } else {
          passBall(p, angleTo(p, attackGoal(p.team)));
        }
        p.decisionTimer = 0.8;
      }
      return;
    }
    const target = keeperTarget(p);
    // Reaction limit: a keeper set for the shot cannot sprint at full
    // speed sideways, so well-placed corners beat the dive.
    const readingShot = ball.shotBy && ball.shotBy.team !== p.team && !ball.owner;
    moveToward(p, target, maxSpeed * (p.team === 'red' ? settings.keeper : 1) * (readingShot ? 0.45 : 1), dt, 10);
    p.face = angleLerp(p.face, angleTo(p, ball), 0.25);
    return;
  }

  if (owner === p && p.team === 'red') {
    updateRedCarrier(p, dt);
    return;
  }

  // Through-ball runner: sprint diagonally to meet the ball in the
  // space it was threaded into, ahead of the recovering defence.
  if (p.throughRun && game.elapsed < p.throughRun.until && ball.through && ball.intended && ball.intended.id === p.id) {
    moveToward(p, { x: p.throughRun.x, y: p.throughRun.y }, maxSpeed * 1.3, dt, 9);
    p.face = angleLerp(p.face, angleTo(p, ball), 0.2);
    return;
  }
  if (p.throughRun && game.elapsed >= p.throughRun.until) p.throughRun = null;

  let target = formationTarget(p);
  // Counter-press: for a few seconds after losing possession the two
  // nearest players hunt the ball carrier while the rest squeeze up.
  if (game.pressTimer > 0 && game.pressTeam === p.team && owner && owner.team !== p.team) {
    const hunters = outfield(p.team).slice().sort((a, b) => dist(a, owner) - dist(b, owner));
    if (hunters[0] && hunters[0].id === p.id || hunters[1] && hunters[1].id === p.id) {
      target = { x: owner.x + owner.vx * 0.18, y: owner.y + owner.vy * 0.18 };
      if (p.team === 'red' && dist(p, owner) < 34) {
        p.stealCharge += dt * settings.reaction * 1.3;
        if (p.stealCharge > 0.3) { attemptTackle(p); p.stealCharge = 0; }
      }
      moveToward(p, target, maxSpeed * 1.09, dt, 10);
      return;
    }
    target = {
      x: clamp(p.homeX + (owner.x - p.homeX) * 0.3, FIELD.x + 28, FIELD.right - 28),
      y: clamp(p.homeY + (owner.y - p.homeY) * 0.35, FIELD.y + 28, FIELD.bottom - 28)
    };
    moveToward(p, target, maxSpeed, dt, 16);
    return;
  }
  if (p.team === 'blue') {
    const nearestMate = nearestPlayer(outfield('blue'), ball, activePlayer() ? activePlayer().id : null);
    if (owner && owner.team === 'blue') {
      target = supportTarget(p);
    } else if (owner && owner.team === 'red') {
      if (nearestMate && nearestMate.id === p.id) {
        const ownGoal = teamGoal('blue');
        target = {
          x: owner.x + (ownGoal.x - owner.x) * 0.18,
          y: owner.y + (ownGoal.y - owner.y) * 0.18
        };
      }
    } else if (!owner && nearestMate && nearestMate.id === p.id && dist(p, ball) + 35 < dist(activePlayer(), ball)) {
      target = { x: ball.x + ball.vx * 0.12, y: ball.y + ball.vy * 0.12 };
    }
  } else {
    const redOut = outfield('red');
    const presser = nearestPlayer(redOut, ball);
    const cover = nearestPlayer(redOut, ball, presser ? presser.id : null);
    if (owner && owner.team === 'red') {
      target = supportTarget(p);
    } else if (owner && owner.team === 'blue') {
      if (presser && presser.id === p.id) {
        target = { x: owner.x + owner.vx * 0.16, y: owner.y + owner.vy * 0.16 };
        if (dist(p, owner) < 34) {
          p.stealCharge += dt * settings.reaction;
          if (p.stealCharge > 0.34) {
            attemptTackle(p);
            p.stealCharge = 0;
          }
        } else {
          p.stealCharge = Math.max(0, p.stealCharge - dt);
        }
      } else if (cover && cover.id === p.id) {
        const goal = teamGoal('red');
        target = { x: owner.x + (goal.x - owner.x) * 0.24, y: owner.y + (goal.y - owner.y) * 0.24 };
      }
    } else if (!owner && presser && presser.id === p.id) {
      target = { x: ball.x + ball.vx * 0.14, y: ball.y + ball.vy * 0.14 };
    }
  }
  moveToward(p, target, maxSpeed, dt, 16);
}

function isCounterPresser(p) {
  const owner = game.ball.owner;
  if (game.pressTimer <= 0 || game.pressTeam !== p.team || !owner || owner.team === p.team || p.role === 'GK') return false;
  const hunters = outfield(p.team).slice().sort((a, b) => dist(a, owner) - dist(b, owner));
  return (hunters[0] && hunters[0].id === p.id) || (hunters[1] && hunters[1].id === p.id);
}

function separatePlayers() {
  for (let i = 0; i < game.players.length; i++) {
    for (let j = i + 1; j < game.players.length; j++) {
      const a = game.players[i];
      const b = game.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = length(dx, dy);
      const min = a.radius + b.radius - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function captureBall(p) {
  const ball = game.ball;
  // Losing possession triggers the counter-press window.
  if (game.lastOwnerTeam && game.lastOwnerTeam !== p.team && game.mode === 'playing') {
    game.pressTeam = game.lastOwnerTeam;
    game.pressTimer = game.lastOwnerTeam === 'red' ? DIFFICULTY[game.difficulty].pressTime : 2.2;
    if (game.lastOwnerTeam === 'red') commentary(`${teamName('red')} counter-presses to win it straight back!`);
  }
  game.lastOwnerTeam = p.team;
  if (game.freekick && p.id !== game.freekick.takerId) { game.wallIds = []; game.freekick = null; }
  // A completed pass credits the passing team; a keeper gathering an
  // opponent's shot counts as a save and an on-target attempt.
  if (ball.intended && ball.intended.id === p.id && ball.lastTouch && ball.lastTouch.team === p.team) {
    game.stats[p.team].passDone += 1;
    if (ball.through) {
      game.stats[p.team].throughDone += 1;
      commentary(`${playerLabel(p)} collects the through-ball in behind!`);
    }
  }
  if (p.role === 'GK' && ball.shotBy && ball.shotBy.team !== p.team) {
    game.stats[p.team].saves += 1;
    game.stats[ball.shotBy.team].onTarget += 1;
    p.saves += 1;
    commentary(`${playerLabel(p)} holds the shot! Safe hands.`);
  }
  ball.owner = p;
  ball.intended = null;
  ball.shotBy = null;
  ball.shotOrigin = null;
  ball.through = false;
  ball.throughTarget = null;
  p.throughRun = null;
  ball.lastTouch = p;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = p.vx;
  ball.vy = p.vy;
  p.stealCharge = 0;
  if (p.role === 'GK') p.decisionTimer = 0.7;
  if (p.team === 'blue') game.activeId = p.id;
}

function deflectByKeeper(p) {
  const ball = game.ball;
  // Full-stretch dive: the keeper lunges toward the ball and turns it
  // away from the goal mouth, wide of the far post when possible.
  p.diveTimer = 0.5;
  p.diveDir = angleTo(p, ball);
  const goal = teamGoal(p.team);
  const side = ball.y < FIELD.cy ? -1 : 1;
  const angle = Math.atan2((ball.y + side * 130) - p.y, (goal.x + (p.team === 'blue' ? 150 : -150)) - p.x) + (rand() - 0.5) * 0.2;
  const speed = Math.max(300, length(ball.vx, ball.vy) * 0.55);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = Math.max(ball.z, 10);
  ball.vz = 90;
  ball.noCaptureUntil = game.elapsed + 0.24;
  if (ball.shotBy && ball.shotBy.team !== p.team) {
    game.stats[p.team].saves += 1;
    game.stats[ball.shotBy.team].onTarget += 1;
    p.saves += 1;
    // Freeze the drama: keep the shot arc and raise the big SAVED
    // banner so the fingertips moment reads at a glance.
    game.lastShotArc = {
      fromX: ball.shotOrigin ? ball.shotOrigin.x : ball.x + 260,
      fromY: ball.shotOrigin ? ball.shotOrigin.y : ball.y,
      contactX: ball.x,
      contactY: ball.y,
      keeperId: p.id,
      shooterId: ball.shotBy.id,
      timer: 1.6
    };
    game.saveBanner = 1.6;
    game.saveInfo = { keeperId: p.id, shooterId: ball.shotBy.id };
    ball.shotBy = null;
    ball.shotOrigin = null;
    showMessage('SAVED!', 1.0);
    commentary(`What a save by ${playerLabel(p)}! Fingertips turn it away!`);
  }
  ball.lastTouch = p;
  spawnDust(ball.x, ball.y, 6);
  AudioEngine.bounce();
}

function updateBall(dt) {
  const ball = game.ball;
  if (ball.owner) {
    const owner = ball.owner;
    game.stats.possession[owner.team] += dt;
    game.momentum = clamp(game.momentum + (owner.team === 'blue' ? dt * 0.05 : -dt * 0.05), -1, 1);
    ball.x = owner.x + Math.cos(owner.face) * 22;
    ball.y = owner.y + Math.sin(owner.face) * 22;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.z = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    ball.spin += length(owner.vx, owner.vy) * dt * 0.045;
    const dribbleInMouth = ball.y > GOAL.top + BALL_R * 0.35 && ball.y < GOAL.bottom - BALL_R * 0.35;
    if (ball.x < FIELD.x - 3 && dribbleInMouth) { onGoal('red'); return; }
    if (ball.x > FIELD.right + 3 && dribbleInMouth) { onGoal('blue'); return; }
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Airborne ball (chips and deflections): gravity pulls it back down;
  // the first bounce keeps a little height, then it rolls.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= CHIP.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 130 ? Math.abs(ball.vz) * 0.32 : 0;
      if (ball.vz > 0) AudioEngine.bounce();
    }
  }
  const friction = Math.exp(-(ball.z > 2 ? 0.18 : weatherDef().friction) * dt);
  ball.vx *= friction;
  ball.vy *= friction;
  ball.spin += length(ball.vx, ball.vy) * dt * 0.055;
  // Motion trail for fast balls: the visual signature of a struck shot.
  const speedNow = length(ball.vx, ball.vy);
  if (speedNow > 190) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, life: 0.22 });
    if (ball.trail.length > 14) ball.trail.shift();
  }
  for (const t of ball.trail) t.life -= dt;
  ball.trail = ball.trail.filter(t => t.life > 0);
  // A shot that dies without reaching the goal was off target.
  if (ball.shotBy && speedNow < 45 && ball.z === 0) { ball.shotBy = null; ball.shotOrigin = null; }
  // A through-ball that runs out of steam releases its runner.
  if (ball.through && (game.elapsed > ball.throughUntil || speedNow < 40)) {
    if (ball.intended) ball.intended.throughRun = null;
    ball.through = false;
    ball.throughTarget = null;
  }

  // Goal posts.
  const posts = [
    { x: FIELD.x, y: GOAL.top }, { x: FIELD.x, y: GOAL.bottom },
    { x: FIELD.right, y: GOAL.top }, { x: FIELD.right, y: GOAL.bottom }
  ];
  for (const post of posts) {
    const d = dist(ball, post);
    if (d < BALL_R + 5 && d > 0.01) {
      const nx = (ball.x - post.x) / d;
      const ny = (ball.y - post.y) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
      ball.x = post.x + nx * (BALL_R + 6);
      ball.y = post.y + ny * (BALL_R + 6);
      AudioEngine.bounce();
      if (ball.shotBy) {
        game.stats[ball.shotBy.team].onTarget += 1;
        commentary(`Off the post! ${playerLabel(ball.shotBy)} was inches away!`);
        ball.shotBy = null;
        game.shake = Math.max(game.shake, 3);
      }
    }
  }

  const inMouth = ball.y > GOAL.top + BALL_R * 0.35 && ball.y < GOAL.bottom - BALL_R * 0.35;
  if (ball.x < FIELD.x - 3 && inMouth) { onGoal('red'); return; }
  if (ball.x > FIELD.right + 3 && inMouth) { onGoal('blue'); return; }

  if (ball.y < FIELD.y + BALL_R) { ball.y = FIELD.y + BALL_R; ball.vy = Math.abs(ball.vy) * 0.72; AudioEngine.bounce(); }
  if (ball.y > FIELD.bottom - BALL_R) { ball.y = FIELD.bottom - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.72; AudioEngine.bounce(); }
  if (ball.x < FIELD.x + BALL_R && !inMouth) { ball.x = FIELD.x + BALL_R; ball.vx = Math.abs(ball.vx) * 0.72; AudioEngine.bounce(); }
  if (ball.x > FIELD.right - BALL_R && !inMouth) { ball.x = FIELD.right - BALL_R; ball.vx = -Math.abs(ball.vx) * 0.72; AudioEngine.bounce(); }
  if (ball.x < FIELD.x - GOAL.depth) ball.x = FIELD.x - GOAL.depth;
  if (ball.x > FIELD.right + GOAL.depth) ball.x = FIELD.right + GOAL.depth;

  // Free-kick wall: a shot struck into the wall is blocked and
  // rebounds loose instead of reaching the goal.
  if (ball.shotBy && game.wallIds.length && ball.z < 34) {
    for (const wid of game.wallIds) {
      const w = playerById(wid);
      if (w && w.team !== ball.shotBy.team && dist(w, ball) < 24) {
        const nx = (ball.x - w.x) / (dist(w, ball) || 1);
        const ny = (ball.y - w.y) / (dist(w, ball) || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.45;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.45;
        ball.z = Math.max(ball.z, 8);
        ball.vz = 70;
        ball.noCaptureUntil = game.elapsed + 0.2;
        game.stats[ball.shotBy.team].onTarget += 1;
        commentary(`Into the wall! ${playerLabel(w)} blocks the free kick!`);
        ball.shotBy = null;
        ball.shotOrigin = null;
        game.wallIds = [];
        AudioEngine.bounce();
        return;
      }
    }
  }
  if (game.elapsed < ball.noCaptureUntil) return;
  const speed = length(ball.vx, ball.vy);
  const sorted = game.players.slice().sort((a, b) => dist(a, ball) - dist(b, ball));
  for (const p of sorted) {
    const d = dist(p, ball);
    const intendedBonus = ball.intended && ball.intended.id === p.id ? 190 : 0;
    const captureLimit = (p.role === 'GK' ? 560 : 435) + intendedBonus;
    if (p.role === 'GK') {
      // Keepers gather low balls and catch chips up to head height;
      // anything faster or higher at full stretch becomes a dive.
      if (d < 36 && speed > captureLimit && ball.z < CHIP.keeperDiveReach) { deflectByKeeper(p); return; }
      if (d < 36 && speed > captureLimit * 0.96 && ball.z < CHIP.keeperDiveReach && ball.shotBy && ball.shotBy.team !== p.team) { deflectByKeeper(p); return; }
      if (d < p.radius + BALL_R + 5 && speed <= captureLimit && ball.z <= CHIP.keeperCatch) { captureBall(p); return; }
      continue;
    }
    // Outfield players cannot gather a ball still in the air.
    if (d < p.radius + BALL_R + 5 && speed <= captureLimit && ball.z <= CHIP.outfieldReach) {
      captureBall(p);
      return;
    }
  }
}

function spawnDust(x, y, count = 5) {
  for (let i = 0; i < count; i++) {
    game.particles.push({
      type: 'dust', x, y,
      vx: (rand() - 0.5) * 90, vy: (rand() - 0.5) * 70,
      life: 0.35 + rand() * 0.3, maxLife: 0.65, size: 2 + rand() * 4
    });
  }
}

function spawnConfetti(x, y, team) {
  const td = teamDef(team);
  const colors = [td.primary, td.trim, '#ffd84d', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    game.particles.push({
      type: 'confetti', x, y,
      vx: (rand() - 0.5) * 520, vy: -80 - rand() * 320,
      life: 1.2 + rand() * 1.1, maxLife: 2.3,
      size: 4 + rand() * 6, rot: rand() * Math.PI, color: colors[i % colors.length]
    });
  }
}

function updateParticles(dt) {
  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (particle.type === 'confetti') {
      particle.vy += 430 * dt;
      particle.rot += dt * 7;
    }
  }
  game.particles = game.particles.filter(p => p.life > 0);
}

function onGoal(team) {
  game.score[team] += 1;
  game.lastScorer = team;
  const scorer = game.ball.shotBy && game.ball.shotBy.team === team ? game.ball.shotBy : game.ball.lastTouch;
  game.lastScorerPlayer = scorer && scorer.team === team ? scorer : null;
  if (game.lastScorerPlayer) game.lastScorerPlayer.goals += 1;
  if (game.ball.shotBy && game.ball.shotBy.team === team) game.stats[team].onTarget += 1;
  // Instant replay record: where the shot was struck, where it
  // crossed the line, and who scored — drawn during the celebration.
  game.replay = {
    team,
    scorerLabel: scorer && scorer.team === team ? playerLabel(scorer) : (team === 'blue' ? 'Blue' : 'Red'),
    scorerId: scorer && scorer.team === team ? scorer.id : null,
    fromX: game.ball.shotOrigin ? game.ball.shotOrigin.x : (scorer ? scorer.x : FIELD.cx),
    fromY: game.ball.shotOrigin ? game.ball.shotOrigin.y : (scorer ? scorer.y : FIELD.cy),
    toX: game.ball.x,
    toY: game.ball.y,
    chip: game.ball.shotChip,
    scoreLine: `${game.score.blue}–${game.score.red}`
  };
  game.mode = 'goal';
  game.goalTimer = 2.35;
  game.ball.owner = null;
  game.ball.shotBy = null;
  game.ball.vx *= 0.12;
  game.ball.vy *= 0.12;
  game.ball.vz = 0;
  game.ball.z = 0;
  game.netBulge = { side: team === 'blue' ? 'right' : 'left', t: 1 };
  game.shake = 9;
  game.momentum = clamp(game.momentum + (team === 'blue' ? 0.35 : -0.35), -1, 1);
  spawnConfetti(team === 'blue' ? FIELD.right - 18 : FIELD.x + 18, FIELD.cy, team);
  AudioEngine.goal();
  commentary(game.goldenGoal
    ? `GOLDEN GOAL! ${playerLabel(game.lastScorerPlayer) || teamName(team)} wins it for ${teamName(team)}! ${teamCode('blue')} ${game.score.blue}–${game.score.red} ${teamCode('red')}.`
    : game.lastScorerPlayer
      ? `GOAL! ${playerLabel(game.lastScorerPlayer)} scores! ${teamCode('blue')} ${game.score.blue}–${game.score.red} ${teamCode('red')}.`
      : `GOAL! ${teamName(team)} scores! ${teamCode('blue')} ${game.score.blue}–${game.score.red} ${teamCode('red')}.`);
}

function matchMvp() {
  let best = null;
  let bestScore = -1;
  for (const p of game.players) {
    const score = p.goals * 3 + p.saves * 1.5 + p.shots * 0.5 + p.tacklesWon * 0.7;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

function applyCupResult(blueWon) {
  if (!game.cup.active || game.cup.state !== 'in') return;
  if (blueWon) {
    game.cup.lastResult = 'won';
    if (game.cup.round >= CUP_ROUNDS.length - 1) {
      game.cup.state = 'won';
    } else {
      game.cup.round += 1;
    }
  } else {
    game.cup.lastResult = 'lost';
    game.cup.state = 'out';
  }
}

function enterGoldenGoal(kickoffTeam) {
  game.goldenGoal = true;
  game.goldenGoalClock = 30;
  game.timeLeft = 30;
  game.minuteWarned = true;
  AudioEngine.whistle(false);
  showMessage('Golden goal!', 1.8);
  commentary(`Level at full time! GOLDEN GOAL overtime — next goal wins the ${CUP_ROUNDS[game.cup.round].name}!`);
  if (kickoffTeam) {
    resetPositions(kickoffTeam);
    game.mode = 'countdown';
    game.countdown = 0.85;
  } else {
    game.mode = 'playing';
  }
}

function finishMatch() {
  // Knockout tie level at full time: golden-goal overtime, next goal
  // wins. Still level after overtime, penalties decide the tie.
  if (game.cup.active && game.cup.state === 'in' && game.score.blue === game.score.red && !game.shootoutDecidedCup) {
    if (!game.goldenGoal) {
      enterGoldenGoal(null);
      return;
    }
    commentary('Still level after golden-goal overtime — penalties will decide it!');
    startShootout(true);
    return;
  }
  game.mode = 'fulltime';
  game.timeLeft = 0;
  game.charging = false;
  game.goldenGoal = false;
  AudioEngine.whistle(true);
  const blueWon = game.score.blue > game.score.red;
  const result = blueWon ? `${teamName('blue')} wins` : game.score.red > game.score.blue ? `${teamName('red')} wins` : 'Draw';
  if (game.cup.active && game.cup.state === 'in') {
    applyCupResult(blueWon);
    if (game.cup.state === 'won') commentary(`FULL TIME! ${teamName('blue')} lifts the Turbo Turf Cup!`);
    else if (blueWon) commentary(`FULL TIME! ${teamName('blue')} advances to the ${CUP_ROUNDS[game.cup.round].name}!`);
    else commentary(`FULL TIME! ${teamName('red')} ends the Cup Run. Run it back?`);
  } else {
    commentary(`Full time. ${result}. ${teamCode('blue')} ${game.score.blue}, ${teamCode('red')} ${game.score.red}.`);
  }
}

// ---------- Penalty shootout ----------
// Best of five kicks each, then sudden death. Blue kicks are aimed
// with the mouse; against red kicks the player moves the keeper with
// the mouse and clicks to commit the dive.
const PENALTY_SPOT = { x: FIELD.right - 104, y: FIELD.cy };

function freshShootout(forCup) {
  return {
    forCup,
    kicks: { blue: [], red: [] },
    turn: 'blue',
    phase: 'aim',
    timer: 0,
    defendTimer: 0,
    aim: { x: FIELD.right, y: GOAL.top + 18 },
    diveY: FIELD.cy,
    keeperFromY: FIELD.cy,
    keeperToY: FIELD.cy,
    ballFrom: { x: PENALTY_SPOT.x, y: PENALTY_SPOT.y },
    ballTo: { x: FIELD.right, y: FIELD.cy },
    flight: 0,
    result: '',
    resultTeam: null,
    winner: null,
    decided: false
  };
}

function startShootout(forCup) {
  AudioEngine.ensure();
  resetRng(forCup ? 777001 : 20261208);
  createPlayers();
  game.shootout = freshShootout(forCup);
  game.mode = 'penalty';
  game.charging = false;
  game.charge = 0;
  game.ball.trail = [];
  game.particles = [];
  setupPenaltyKick();
  commentary(forCup
    ? `Penalty shootout decides the ${CUP_ROUNDS[game.cup.round].name}! Aim with the mouse, click to shoot.`
    : `Penalty shootout: ${teamName('blue')} vs ${teamName('red')}. Aim with the mouse, click to shoot.`);
}

function shootoutScore(team) {
  return game.shootout.kicks[team].filter(k => k === 'goal').length;
}

function shootoutDecided() {
  const so = game.shootout;
  const b = shootoutScore('blue');
  const r = shootoutScore('red');
  const bTaken = so.kicks.blue.length;
  const rTaken = so.kicks.red.length;
  if (bTaken >= 5 && rTaken >= 5) {
    if (bTaken === rTaken && b !== r) return b > r ? 'blue' : 'red';
    return null;
  }
  const bLeft = 5 - bTaken;
  const rLeft = 5 - rTaken;
  if (b > r + rLeft) return 'blue';
  if (r > b + bLeft) return 'red';
  return null;
}

function setupPenaltyKick() {
  const so = game.shootout;
  so.phase = so.turn === 'blue' ? 'aim' : 'defend';
  so.timer = 0;
  so.defendTimer = 2.0;
  so.flight = 0;
  so.result = '';
  so.diveY = FIELD.cy;
  const shooterTeam = so.turn;
  const keeperTeam = shooterTeam === 'blue' ? 'red' : 'blue';
  const shooter = outfield(shooterTeam).slice().sort((a, b) => b.number - a.number)[0];
  const keeper = teammates(keeperTeam).find(p => p.role === 'GK');
  for (const p of game.players) {
    p.vx = 0; p.vy = 0; p.diveTimer = 0; p.kickTimer = 0;
    if (p.id === shooter.id) {
      p.x = PENALTY_SPOT.x - 26; p.y = PENALTY_SPOT.y + 14; p.face = 0;
    } else if (p.id === keeper.id) {
      p.x = FIELD.right - 16; p.y = FIELD.cy; p.face = Math.PI;
    } else {
      // Everyone else watches from the touchlines, blue along the
      // top, red along the bottom.
      const mates = teammates(p.team).filter(q => q.id !== shooter.id && q.id !== keeper.id);
      const idx = mates.indexOf(p);
      p.x = p.team === 'blue' ? 150 + idx * 70 : 920 + idx * 70;
      p.y = p.team === 'blue' ? FIELD.y + 44 : FIELD.bottom - 44;
      p.face = p.team === 'blue' ? Math.PI / 2 : -Math.PI / 2;
    }
  }
  game.ball.x = PENALTY_SPOT.x;
  game.ball.y = PENALTY_SPOT.y;
  game.ball.vx = 0; game.ball.vy = 0; game.ball.z = 0; game.ball.vz = 0;
  game.ball.owner = null;
  game.ball.shotBy = null;
  game.ball.trail = [];
  so.ballFrom = { x: PENALTY_SPOT.x, y: PENALTY_SPOT.y };
  so.shooterId = shooter.id;
  so.keeperId = keeper.id;
  so.keeperFromY = FIELD.cy;
  so.keeperToY = FIELD.cy;
  if (so.turn === 'blue') game.activeId = shooter.id;
}

function firePenaltyKick(target, keeperToY) {
  const so = game.shootout;
  const shooter = playerById(so.shooterId);
  so.ballTo = { x: target.x, y: target.y };
  so.keeperToY = clamp(keeperToY, GOAL.top + 10, GOAL.bottom - 10);
  so.phase = 'flight';
  so.flight = 0;
  shooter.kickTimer = 0.38;
  shooter.kickDir = Math.atan2(target.y - shooter.y, target.x - shooter.x);
  AudioEngine.kick(0.85);
}

function resolvePenaltyKick() {
  const so = game.shootout;
  const target = so.ballTo;
  const keeper = playerById(so.keeperId);
  const inGoal = target.y > GOAL.top + 4 && target.y < GOAL.bottom - 4 && target.x >= FIELD.right - 6;
  let outcome;
  if (!inGoal) {
    outcome = 'miss';
    so.result = 'MISSED!';
  } else if (Math.abs(target.y - so.keeperToY) < (Math.min(Math.abs(target.y - GOAL.top), Math.abs(target.y - GOAL.bottom)) < 20 ? 24 : 38)) {
    // A shot tucked inside the post beats even a well-read dive:
    // the keeper's effective reach shrinks near the corners.
    outcome = 'save';
    so.result = 'SAVED!';
    keeper.saves += 1;
    keeper.diveTimer = 0.5;
    keeper.diveDir = Math.atan2(so.keeperToY - keeper.y, 30);
    game.stats[keeper.team].saves += 1;
  } else {
    outcome = 'goal';
    so.result = 'GOAL!';
    game.stats[so.turn].onTarget += 1;
    spawnConfetti(FIELD.right - 20, FIELD.cy, so.turn);
    AudioEngine.goal();
  }
  game.stats[so.turn].shots += 1;
  so.kicks[so.turn].push(outcome);
  so.resultTeam = so.turn;
  so.phase = 'result';
  so.timer = 1.5;
  const b = shootoutScore('blue');
  const r = shootoutScore('red');
  commentary(`${so.result} ${teamCode('blue')} ${b}–${r} ${teamCode('red')} on penalties.`);
}

function finishShootout() {
  const so = game.shootout;
  so.phase = 'done';
  so.decided = true;
  const blueWon = so.winner === 'blue';
  if (so.forCup) {
    game.shootoutDecidedCup = true;
    if (blueWon) game.score.blue += 1; else game.score.red += 1;
    finishMatch();
    return;
  }
  commentary(blueWon
    ? `${teamName('blue')} wins the shootout ${shootoutScore('blue')}–${shootoutScore('red')}!`
    : `${teamName('red')} wins the shootout ${shootoutScore('red')}–${shootoutScore('blue')}.`);
}

function updateShootout(dt) {
  const so = game.shootout;
  if (!so) return;
  const keeper = playerById(so.keeperId);
  if (so.phase === 'aim') {
    // Blue kick: mouse aim clamped around the goal frame so shots
    // can be dragged wide or over the bar.
    so.aim.x = clamp(input.pointer.x, FIELD.right - 30, FIELD.right + 26);
    so.aim.y = clamp(input.pointer.y, GOAL.top - 34, GOAL.bottom + 34);
    if (keeper) keeper.y = clamp(FIELD.cy + Math.sin(game.elapsed * 2.2) * 8, GOAL.top + 16, GOAL.bottom - 16);
  } else if (so.phase === 'defend') {
    // Red kick: keeper tracks the mouse; click commits the dive,
    // otherwise the shot fires when the timer runs out.
    so.diveY = clamp(input.pointer.y, GOAL.top + 12, GOAL.bottom - 12);
    if (keeper) keeper.y = clamp(keeper.y + clamp(so.diveY - keeper.y, -420 * dt, 420 * dt), GOAL.top + 12, GOAL.bottom - 12);
    so.defendTimer -= dt;
    if (so.defendTimer <= 0) aiPenaltyKick();
  } else if (so.phase === 'flight') {
    so.flight += dt / 0.42;
    const t = clamp(so.flight, 0, 1);
    game.ball.x = lerp(so.ballFrom.x, so.ballTo.x, t);
    game.ball.y = lerp(so.ballFrom.y, so.ballTo.y, t);
    game.ball.z = Math.sin(t * Math.PI) * 14;
    game.ball.trail.push({ x: game.ball.x, y: game.ball.y, z: game.ball.z, life: 0.22 });
    if (game.ball.trail.length > 14) game.ball.trail.shift();
    if (keeper) {
      keeper.y = lerp(so.keeperFromY, so.keeperToY, clamp(t * 1.25, 0, 1));
      keeper.diveTimer = 0.5;
      keeper.diveDir = Math.atan2(so.keeperToY - so.keeperFromY, 26);
    }
    if (so.flight >= 1) resolvePenaltyKick();
  } else if (so.phase === 'result') {
    so.timer -= dt;
    if (so.timer <= 0) {
      so.winner = shootoutDecided();
      if (so.winner) { finishShootout(); return; }
      so.turn = so.turn === 'blue' ? 'red' : 'blue';
      setupPenaltyKick();
    }
  }
  for (const t of game.ball.trail) t.life -= dt;
  game.ball.trail = game.ball.trail.filter(t => t.life > 0);
}

function playerPenaltyKick() {
  const so = game.shootout;
  if (!so || so.phase !== 'aim') return;
  const settings = DIFFICULTY[game.difficulty];
  // The keeper reads the shot with an error that shrinks on Legend.
  const readError = (rand() - 0.5) * 2 * lerp(110, 48, settings.placement);
  const keeperToY = clamp(so.aim.y + readError, GOAL.top + 12, GOAL.bottom - 12);
  so.keeperFromY = playerById(so.keeperId).y;
  firePenaltyKick({ x: so.aim.x, y: so.aim.y }, keeperToY);
}

function aiPenaltyKick() {
  const so = game.shootout;
  if (!so || so.phase !== 'defend') return;
  const settings = DIFFICULTY[game.difficulty];
  // AI picks a corner; placement skill tucks it closer to the post
  // and occasionally drags it wide on Amateur.
  const top = rand() < 0.5;
  const inset = lerp(38, 10, settings.placement);
  let y = top ? GOAL.top + inset + rand() * 14 : GOAL.bottom - inset - rand() * 14;
  if (rand() < (1 - settings.placement) * 0.16) y = top ? GOAL.top - 10 - rand() * 14 : GOAL.bottom + 10 + rand() * 14;
  so.keeperFromY = playerById(so.keeperId).y;
  firePenaltyKick({ x: FIELD.right + 8, y }, so.diveY);
}

function update(dt) {
  if (game.frozen) return;
  game.elapsed += dt;
  game.shake = Math.max(0, game.shake - dt * 18);
  game.switchCooldown = Math.max(0, game.switchCooldown - dt);
  if (game.messageTimer > 0) game.messageTimer -= dt;
  if (game.tickerTimer > 0) game.tickerTimer -= dt;
  if (game.saveBanner > 0) game.saveBanner -= dt;
  if (game.lastShotArc && game.lastShotArc.timer > 0) game.lastShotArc.timer -= dt;
  if (game.lastThrough && game.lastThrough.timer > 0) game.lastThrough.timer -= dt;
  if (game.netBulge.t > 0) game.netBulge.t = Math.max(0, game.netBulge.t - dt * 1.4);
  if (game.pressTimer > 0) game.pressTimer -= dt;
  if (game.freekick && game.elapsed > game.freekick.wallUntil) { game.wallIds = []; game.freekick = null; }
  game.momentum *= Math.exp(-0.08 * dt);
  updateParticles(dt);

  for (const p of game.players) {
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.slowTimer = Math.max(0, p.slowTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.kickTimer = Math.max(0, p.kickTimer - dt);
    if (p.id !== game.activeId) p.stamina = Math.min(1, p.stamina + STAMINA.regen * 0.7 * dt);
  }

  if (game.mode === 'menu' || game.mode === 'paused' || game.mode === 'fulltime') {
    for (const p of game.players) p.runPhase += dt * 2.2;
    return;
  }
  if (game.mode === 'penalty') {
    for (const p of game.players) p.runPhase += dt * 2.2;
    updateShootout(dt);
    return;
  }
  if (game.mode === 'freekick') {
    for (const p of game.players) p.runPhase += dt * 2.2;
    if (game.freekick) {
      game.freekick.timer -= dt;
      if (game.freekick.timer <= 0) {
        game.mode = 'playing';
        const taker = playerById(game.freekick.takerId);
        if (taker && taker.team === 'red') taker.decisionTimer = 0.15;
        AudioEngine.whistle(false);
      }
    } else {
      game.mode = 'playing';
    }
    return;
  }
  if (game.mode === 'countdown') {
    game.countdown -= dt;
    if (game.countdown <= 0) {
      game.mode = 'playing';
      AudioEngine.whistle(false);
    }
    return;
  }
  if (game.mode === 'goal') {
    game.goalTimer -= dt;
    game.ball.x += game.ball.vx * dt;
    game.ball.y += game.ball.vy * dt;
    game.ball.x = clamp(game.ball.x, FIELD.x - GOAL.depth + BALL_R, FIELD.right + GOAL.depth - BALL_R);
    game.ball.y = clamp(game.ball.y, GOAL.top + BALL_R, GOAL.bottom - BALL_R);
    game.ball.vx *= Math.exp(-4 * dt);
    game.ball.vy *= Math.exp(-4 * dt);
    if (game.goalTimer <= 0) {
      if (game.goldenGoal) {
        finishMatch();
      } else if (game.timeLeft <= 0) {
        if (game.cup.active && game.cup.state === 'in' && game.score.blue === game.score.red && !game.shootoutDecidedCup) {
          enterGoldenGoal(game.lastScorer === 'blue' ? 'red' : 'blue');
        } else {
          finishMatch();
        }
      } else {
        resetPositions(game.lastScorer === 'blue' ? 'red' : 'blue');
        game.mode = 'countdown';
        game.countdown = 0.85;
      }
    }
    return;
  }
  if (game.mode !== 'playing') return;

  game.timeLeft -= dt;
  if (!game.minuteWarned && game.timeLeft <= 30 && game.timeLeft > 0) {
    game.minuteWarned = true;
    commentary(game.score.blue === game.score.red
      ? 'Thirty seconds left — next goal wins it!'
      : `Thirty seconds left! ${teamName(game.score.blue > game.score.red ? 'blue' : 'red')} leads ${game.score.blue}–${game.score.red}.`);
  }
  ensureActive();
  const active = activePlayer();
  if (active) updateControlled(active, dt);
  for (const p of game.players) {
    if (active && p.id === active.id) continue;
    updateAIPlayer(p, dt);
  }
  separatePlayers();

  if (game.charging && game.ball.owner && game.ball.owner.team === 'blue') {
    game.charge = clamp(game.charge + dt / 0.82, 0, 1);
  } else if (!input.chargeHeld) {
    game.charge = Math.max(0, game.charge - dt * 2.4);
  }
  updateBall(dt);
  ensureActive();

  if (game.timeLeft <= 0 && game.mode === 'playing') finishMatch();
}

function drawRoundedRect(x, y, w, h, r, fill, stroke = null, lineWidth = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}

// Stadium surround: crowd ends behind each goal, corner floodlight
// glow, and ad boards along the touchlines. Everything is drawn from
// precomputed arrays, so a frozen frame is byte-stable.
function drawStadium() {
  const night = weatherDef().night;
  // Floodlight pylons in the four corners: masts, lamp banks, glow,
  // and beams sweeping the goalmouths. Night matches glow harder.
  for (const [fx, fy] of [[26, 30], [W - 26, 30], [26, H - 26], [W - 26, H - 26]]) {
    for (const [gr, ga] of night ? [[210, 0.05], [150, 0.08], [95, 0.12], [50, 0.16]] : [[120, 0.04], [70, 0.06]]) {
      ctx.fillStyle = `rgba(255,250,210,${ga})`;
      ctx.beginPath(); ctx.arc(fx, fy, gr, 0, Math.PI * 2); ctx.fill();
    }
    const beamX = fx < W / 2 ? FIELD.x + 130 : FIELD.right - 130;
    ctx.fillStyle = night ? 'rgba(255,250,205,0.07)' : 'rgba(255,250,205,0.03)';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(beamX - 80, FIELD.cy - 160);
    ctx.lineTo(beamX + 80, FIELD.cy + 160);
    ctx.closePath(); ctx.fill();
    // Mast and lamp bank.
    ctx.strokeStyle = 'rgba(200,215,230,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, fy + (fy < H / 2 ? 26 : -26)); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#101c28';
    ctx.fillRect(fx - 13, fy - 8, 26, 16);
    ctx.fillStyle = night ? '#fff7cc' : '#dbe7f3';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.beginPath(); ctx.arc(fx - 8 + c * 8, fy - 4 + r * 8, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Tiered stands behind each goal, crowd in the selected teams'
  // colours. The ends bounce harder after a goal or a big save.
  for (const sx of [0, W - 62]) {
    for (let tier = 0; tier < 3; tier++) {
      ctx.fillStyle = tier % 2 ? 'rgba(16,32,48,0.85)' : 'rgba(10,22,34,0.85)';
      ctx.fillRect(sx, FIELD.y + tier * 8, 62, FIELD.h - tier * 16);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(sx, FIELD.y - 4, 62, 4);
  }
  const palettes = [teamDef('blue'), teamDef('red')].map(td => [td.primary, td.trim, '#ffd84d', '#e5e7eb', td.hud]);
  const bounce = (game.mode === 'goal' && game.lastScorer === 'blue') || game.saveBanner > 0 ? 2.4 : 0.7;
  for (const fan of crowd) {
    const y = fan.y + Math.sin(game.elapsed * 3.1 + fan.bob) * bounce * 0.4;
    ctx.fillStyle = palettes[fan.side][fan.ci];
    ctx.beginPath(); ctx.arc(fan.x, y, fan.r, 0, Math.PI * 2); ctx.fill();
  }
  // LED ad boards under the bottom touchline, striped in team colours.
  const final = game.cup.active && game.cup.round >= 2;
  const boards = [
    `${teamCode('blue')} vs ${teamCode('red')}`,
    final ? 'WORLD FINAL' : 'CUP RUN',
    'PENALTIES',
    'GOLDEN GOAL',
    'COUNTER-PRESS',
    'FREE KICKS'
  ];
  const bw = FIELD.w / boards.length;
  boards.forEach((text, i) => {
    const x = FIELD.x + i * bw;
    drawRoundedRect(x + 3, FIELD.bottom + 8, bw - 6, 20, 5, i % 2 ? '#123a5e' : '#5e1220', 'rgba(255,255,255,0.25)', 1);
    ctx.fillStyle = i % 2 ? teamDef('blue').primary : teamDef('red').primary;
    ctx.fillRect(x + 3, FIELD.bottom + 8, bw - 6, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + bw / 2, FIELD.bottom + 19);
  });
}

function drawField() {
  const w = weatherDef();
  ctx.fillStyle = w.night ? '#071426' : '#0d2b18';
  ctx.fillRect(0, 0, W, H);
  drawStadium();
  const bands = 12;
  const palette = game.weather === 'day' ? ['#2c9647', '#35a852'] : game.weather === 'rain' ? ['#1d5c30', '#226838'] : ['#237a3c', '#2a8a46'];
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = palette[i % 2];
    ctx.fillRect(FIELD.x + (FIELD.w / bands) * i, FIELD.y, FIELD.w / bands + 1, FIELD.h);
  }
  // Checker mow: faint horizontal bands crossing the stripes.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let j = 0; j < 6; j += 2) {
    ctx.fillRect(FIELD.x, FIELD.y + (FIELD.h / 6) * j, FIELD.w, FIELD.h / 6);
  }
  if (w.night) {
    // Floodlit pools of light on the turf (stepped flat ellipses).
    for (const [lx, ly, lr] of [[FIELD.cx, FIELD.cy, 430], [FIELD.x + 150, FIELD.cy, 280], [FIELD.right - 150, FIELD.cy, 280]]) {
      for (const [scale, alpha] of [[1, 0.045], [0.66, 0.05], [0.38, 0.055]]) {
        ctx.fillStyle = `rgba(255,248,205,${alpha})`;
        ctx.beginPath(); ctx.ellipse(lx, ly, lr * scale, lr * scale * 0.62, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (w.rain) {
    // Wet sheen and puddles with ripples.
    ctx.fillStyle = 'rgba(170,205,255,0.07)';
    ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
    for (const pd of puddles) {
      ctx.fillStyle = 'rgba(160,200,255,0.13)';
      ctx.beginPath(); ctx.ellipse(pd.x, pd.y, pd.rx, pd.rx * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(200,225,255,0.35)';
      ctx.lineWidth = 1;
      const ripple = ((game.elapsed * 0.9 + pd.phase) % 1);
      ctx.beginPath(); ctx.ellipse(pd.x, pd.y, pd.rx * ripple, pd.rx * 0.36 * ripple, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Worn patches in front of each goal and around the centre spot.
  for (const [wx, wy, wr] of [[FIELD.x + 70, FIELD.cy, 90], [FIELD.right - 70, FIELD.cy, 90], [FIELD.cx, FIELD.cy, 70]]) {
    const worn = ctx.createRadialGradient(wx, wy, 6, wx, wy, wr);
    worn.addColorStop(0, 'rgba(190,170,90,0.20)');
    worn.addColorStop(1, 'rgba(190,170,90,0)');
    ctx.fillStyle = worn;
    ctx.beginPath(); ctx.ellipse(wx, wy, wr, wr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const s of speckles) {
    ctx.fillStyle = `rgba(255,255,255,${s.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Goals and nets sit just outside the touchlines.
  drawGoal(FIELD.x - GOAL.depth, 'left');
  drawGoal(FIELD.right, 'right');

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.beginPath();
  ctx.moveTo(FIELD.cx, FIELD.y);
  ctx.lineTo(FIELD.cx, FIELD.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD.cx, FIELD.cy, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath(); ctx.arc(FIELD.cx, FIELD.cy, 4, 0, Math.PI * 2); ctx.fill();

  ctx.strokeRect(FIELD.x, FIELD.cy - 150, 150, 300);
  ctx.strokeRect(FIELD.right - 150, FIELD.cy - 150, 150, 300);
  ctx.strokeRect(FIELD.x, FIELD.cy - 82, 58, 164);
  ctx.strokeRect(FIELD.right - 58, FIELD.cy - 82, 58, 164);
  for (const spotX of [FIELD.x + 104, FIELD.right - 104]) {
    ctx.beginPath(); ctx.arc(spotX, FIELD.cy, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(FIELD.x + 150, FIELD.cy, 58, -0.93, 0.93); ctx.stroke();
  ctx.beginPath(); ctx.arc(FIELD.right - 150, FIELD.cy, 58, Math.PI - 0.93, Math.PI + 0.93); ctx.stroke();
  if (w.night) {
    ctx.fillStyle = 'rgba(0,0,12,0.10)';
    ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, 22);
    ctx.fillRect(FIELD.x, FIELD.bottom - 22, FIELD.w, 22);
    ctx.fillRect(FIELD.x, FIELD.y, 22, FIELD.h);
    ctx.fillRect(FIELD.right - 22, FIELD.y, 22, FIELD.h);
  }
}

// Rain streaks and splashes over the pitch.
function drawWeather() {
  if (!weatherDef().rain) return;
  ctx.strokeStyle = 'rgba(185,220,255,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const drop of raindrops) {
    const y = ((drop.y + game.elapsed * drop.speed) % (H + 40)) - 20;
    const x = drop.x + y * 0.12;
    ctx.moveTo(x, y);
    ctx.lineTo(x - drop.len * 0.22, y + drop.len);
  }
  ctx.stroke();
}

function drawGoal(x, side) {
  // Net bulge: a fresh goal ripples the net outward for a moment.
  const bulge = game.netBulge.side === side ? Math.sin(game.netBulge.t * Math.PI) * 9 : 0;
  const bulgeDir = side === 'left' ? -1 : 1;
  ctx.fillStyle = 'rgba(240,248,255,0.18)';
  ctx.fillRect(x, GOAL.top, GOAL.depth, GOAL.h);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const sway = Math.sin((i / 5) * Math.PI) * bulge * bulgeDir;
    ctx.beginPath(); ctx.moveTo(x + i * 6 + sway, GOAL.top); ctx.lineTo(x + i * 6 + sway, GOAL.bottom); ctx.stroke();
  }
  for (let i = 1; i < 8; i++) {
    const sway = Math.sin((i / 8) * Math.PI) * bulge * bulgeDir;
    ctx.beginPath(); ctx.moveTo(x + sway, GOAL.top + i * (GOAL.h / 8)); ctx.lineTo(x + GOAL.depth + sway, GOAL.top + i * (GOAL.h / 8)); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  const postX = side === 'left' ? FIELD.x : FIELD.right;
  for (const y of [GOAL.top, GOAL.bottom]) {
    ctx.beginPath(); ctx.arc(postX, y, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayer(p) {
  const isActive = p.id === game.activeId && p.team === 'blue';
  const speed = length(p.vx, p.vy);
  const bob = Math.sin(p.runPhase) * clamp(speed / 260, 0, 1) * 2;
  const td = teamDef(p.team);
  const jersey = p.role === 'GK' ? td.gk : td.primary;
  const trim = td.trim;
  const shorts = td.shorts;
  const shadowOff = weatherDef().night ? (p.x < FIELD.cx ? 8 : -8) : 3;
  ctx.fillStyle = weatherDef().night ? 'rgba(0,0,0,0.36)' : 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + shadowOff, p.y + 13, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isCounterPresser(p)) {
    ctx.strokeStyle = `rgba(255,140,40,${0.75 + Math.sin(game.elapsed * 9) * 0.2})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 7, 0, Math.PI * 2); ctx.stroke();
  }

  if (isActive) {
    ctx.strokeStyle = `rgba(255,216,77,${0.72 + Math.sin(game.elapsed * 7) * 0.18})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.3, 24, 0, Math.PI * 2); ctx.stroke();
  }
  // Dash after-image ring while a skill dash is live.
  if (p.dashTimer > 0) {
    ctx.strokeStyle = 'rgba(126,231,135,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 9, 0, Math.PI * 2); ctx.stroke();
  }

  // Goalkeeper dive pose: body at full stretch along the dive,
  // gloves reaching for the ball, legs trailing, motion arcs behind.
  if (p.role === 'GK' && p.diveTimer > 0) {
    const stretch = clamp(p.diveTimer / 0.5, 0, 1);
    const reach = 22 + stretch * 20;
    const gx = p.x + Math.cos(p.diveDir) * reach;
    const gy = p.y + Math.sin(p.diveDir) * reach;
    // Stretched ground shadow sells the airborne lunge.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + Math.cos(p.diveDir) * 10, p.y + Math.sin(p.diveDir) * 10 + 12, 30, 7, p.diveDir, 0, Math.PI * 2);
    ctx.fill();
    // Motion arcs trailing the dive.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    for (const back of [16, 27]) {
      ctx.beginPath();
      ctx.arc(p.x - Math.cos(p.diveDir) * back, p.y - Math.sin(p.diveDir) * back, 13, p.diveDir + 2.2, p.diveDir + 4.1);
      ctx.stroke();
    }
    // Trailing legs.
    ctx.strokeStyle = shorts;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(p.diveDir) * 10, p.y - Math.sin(p.diveDir) * 10);
      ctx.lineTo(p.x - Math.cos(p.diveDir) * 24 + Math.cos(p.diveDir + Math.PI / 2) * 6 * side,
        p.y - Math.sin(p.diveDir) * 24 + Math.sin(p.diveDir + Math.PI / 2) * 6 * side);
      ctx.stroke();
    }
    // Stretched torso and arms.
    ctx.strokeStyle = jersey;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(p.diveDir) * 12, p.y - Math.sin(p.diveDir) * 12);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // Gloves at full reach, fingertips spread.
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(10,20,30,0.55)';
    ctx.lineWidth = 1.5;
    for (const side of [-1, 1]) {
      const px = gx + Math.cos(p.diveDir + Math.PI / 2) * 6.5 * side;
      const py = gy + Math.sin(p.diveDir + Math.PI / 2) * 6.5 * side;
      ctx.beginPath(); ctx.arc(px, py, 5.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath(); ctx.arc(p.x + Math.cos(p.diveDir) * 9, p.y + Math.sin(p.diveDir) * 9, 5.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath(); ctx.arc(p.x + Math.cos(p.diveDir) * 9, p.y + Math.sin(p.diveDir) * 9, 5.4, p.diveDir + Math.PI * 0.6, p.diveDir + Math.PI * 1.4); ctx.fill();
    drawPlayerLabels(p, isActive);
    return;
  }

  // Striking pose: the shooting leg follows through for a beat after
  // a shot or pass leaves the boot.
  if (p.kickTimer > 0) {
    const swing = clamp(p.kickTimer / 0.38, 0, 1);
    const kx = p.x + Math.cos(p.kickDir) * (16 + swing * 12);
    const ky = p.y + Math.sin(p.kickDir) * (16 + swing * 12);
    ctx.strokeStyle = '#17202a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(kx, ky, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  const perp = p.face + Math.PI / 2;
  const stride = Math.sin(p.runPhase) * clamp(speed / 240, 0, 1) * 7;
  ctx.fillStyle = '#17202a';
  for (const side of [-1, 1]) {
    const fx = p.x + Math.cos(perp) * 8 * side + Math.cos(p.face) * stride * side;
    const fy = p.y + Math.sin(perp) * 8 * side + Math.sin(p.face) * stride * side + 8;
    ctx.beginPath(); ctx.arc(fx, fy, 4.2, 0, Math.PI * 2); ctx.fill();
  }

  // Kit: striped jersey, shorts band, head with hair, facing wedge.
  ctx.save();
  ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.35, PLAYER_R, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = jersey;
  ctx.fillRect(p.x - PLAYER_R, p.y - PLAYER_R + bob * 0.35, PLAYER_R * 2, PLAYER_R * 2);
  ctx.fillStyle = trim;
  ctx.fillRect(p.x - 2.5, p.y - PLAYER_R + bob * 0.35, 5, PLAYER_R * 2);
  ctx.fillStyle = shorts;
  ctx.fillRect(p.x - PLAYER_R, p.y + 7 + bob * 0.35, PLAYER_R * 2, 9);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.35, PLAYER_R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = trim;
  ctx.beginPath();
  const wx = p.x + Math.cos(p.face) * (PLAYER_R + 3);
  const wy = p.y + Math.sin(p.face) * (PLAYER_R + 3) + bob * 0.35;
  ctx.moveTo(wx, wy);
  ctx.lineTo(p.x + Math.cos(p.face - 0.5) * (PLAYER_R - 3), p.y + Math.sin(p.face - 0.5) * (PLAYER_R - 3) + bob * 0.35);
  ctx.lineTo(p.x + Math.cos(p.face + 0.5) * (PLAYER_R - 3), p.y + Math.sin(p.face + 0.5) * (PLAYER_R - 3) + bob * 0.35);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(p.x + Math.cos(p.face) * 6, p.y + Math.sin(p.face) * 6 + bob * 0.35, 5.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath(); ctx.arc(p.x + Math.cos(p.face) * 6, p.y + Math.sin(p.face) * 6 + bob * 0.35, 5.4, p.face + Math.PI * 0.65, p.face + Math.PI * 1.35); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,20,30,0.55)';
  ctx.lineWidth = 2;
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(String(p.number), p.x, p.y + 5 + bob * 0.35);
  ctx.fillText(String(p.number), p.x, p.y + 5 + bob * 0.35);

  if (game.ball.owner === p) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2); ctx.stroke();
  }
  drawPlayerLabels(p, isActive);
}

// Role tag under every player, plus the stamina meter and dash
// cooldown pip under the controlled player.
function drawPlayerLabels(p, isActive) {
  if (game.mode === 'playing' || game.mode === 'goal' || game.mode === 'countdown') {
    ctx.font = '700 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const label = p.role;
    const w = ctx.measureText(label).width + 8;
    drawRoundedRect(p.x - w / 2, p.y + 19, w, 11, 5, 'rgba(5,18,28,0.55)');
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(label, p.x, p.y + 25);
  }
  if (isActive && game.mode === 'playing') {
    drawRoundedRect(p.x - 20, p.y + 32, 40, 5, 3, 'rgba(0,0,0,0.5)');
    drawRoundedRect(p.x - 19, p.y + 33, 38 * clamp(p.stamina, 0, 1), 3, 2, p.exhausted ? '#ff5a5a' : '#7ee787');
    if (p.dashCooldown <= 0) {
      ctx.fillStyle = '#7ee787';
      ctx.beginPath(); ctx.arc(p.x + 26, p.y + 34, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Curved shot trajectory: the arc a struck shot travels, drawn from
// the boot through the ball to its goalmouth target. After a save
// the arc persists briefly so the fingertips moment stays legible.
function drawShotArc() {
  const ball = game.ball;
  let from = null;
  let contact = null;
  let live = false;
  if (ball.shotBy && !ball.owner && ball.shotOrigin) {
    from = ball.shotOrigin;
    contact = { x: ball.x, y: ball.y - ball.z * 0.32 };
    live = true;
  } else if (game.lastShotArc && game.lastShotArc.timer > 0) {
    from = { x: game.lastShotArc.fromX, y: game.lastShotArc.fromY };
    contact = { x: game.lastShotArc.contactX, y: game.lastShotArc.contactY };
  }
  if (!from || !contact) return;
  const goalSide = contact.x < from.x ? FIELD.x : FIELD.right;
  const targetY = clamp(contact.y + (live ? ball.vy * Math.abs((goalSide - ball.x) / (ball.vx || 1)) : 0), GOAL.top + 8, GOAL.bottom - 8);
  const midX = (from.x + contact.x) / 2;
  const midY = (from.y + contact.y) / 2 - 26;
  // Travelled arc, bright.
  ctx.strokeStyle = 'rgba(255,216,77,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(midX, midY, contact.x, contact.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Projected remainder to the goalmouth, fainter, with a target ring.
  ctx.strokeStyle = 'rgba(255,216,77,0.38)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.moveTo(contact.x, contact.y);
  ctx.quadraticCurveTo((contact.x + goalSide) / 2, (contact.y + targetY) / 2 - 8, goalSide, targetY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,90,90,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(goalSide, targetY, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(goalSide, targetY, 3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,90,90,0.9)'; ctx.fill();
  // Boot marker where the shot was struck.
  ctx.fillStyle = 'rgba(255,216,77,0.95)';
  ctx.beginPath(); ctx.arc(from.x, from.y, 4, 0, Math.PI * 2); ctx.fill();
  // Contact starburst at the keeper's fingertips.
  if (!live || game.saveBanner > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.4;
      ctx.beginPath();
      ctx.moveTo(contact.x + Math.cos(a) * 13, contact.y + Math.sin(a) * 13);
      ctx.lineTo(contact.x + Math.cos(a) * 26, contact.y + Math.sin(a) * 26);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,216,77,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(contact.x, contact.y, 17, 0, Math.PI * 2); ctx.stroke();
  }
}

// Through-ball paths: the lane the ball will travel and the diagonal
// run arrow of the runner attacking the space. Shown live while the
// ball is in flight and as a preview while blue holds possession.
function drawThroughPaths() {
  const ball = game.ball;
  const drawLane = (fromX, fromY, toX, toY, alpha, label) => {
    ctx.strokeStyle = `rgba(64,224,255,${alpha})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.quadraticCurveTo((fromX + toX) / 2, (fromY + toY) / 2 - 14, toX, toY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(64,224,255,${Math.min(1, alpha + 0.25)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(toX, toY, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(toX, toY, 4, 0, Math.PI * 2); ctx.fillStyle = `rgba(64,224,255,${alpha})`; ctx.fill();
    if (label) {
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width + 16;
      drawRoundedRect(toX - w / 2, toY - 32, w, 17, 8, 'rgba(4,40,54,0.85)');
      ctx.fillStyle = '#a5f3fc';
      ctx.fillText(label, toX, toY - 23);
    }
  };
  const drawRunArrow = (runner, toX, toY, alpha) => {
    if (!runner) return;
    const angle = Math.atan2(toY - runner.y, toX - runner.x);
    ctx.strokeStyle = `rgba(255,216,77,${alpha})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(runner.x + Math.cos(angle) * 20, runner.y + Math.sin(angle) * 20);
    ctx.lineTo(toX - Math.cos(angle) * 16, toY - Math.sin(angle) * 16);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,216,77,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(toX - Math.cos(angle) * 8, toY - Math.sin(angle) * 8);
    ctx.lineTo(toX - Math.cos(angle - 0.45) * 20, toY - Math.sin(angle - 0.45) * 20);
    ctx.lineTo(toX - Math.cos(angle + 0.45) * 20, toY - Math.sin(angle + 0.45) * 20);
    ctx.closePath(); ctx.fill();
  };
  if (ball.through && ball.throughTarget && game.lastThrough) {
    drawLane(game.lastThrough.fromX, game.lastThrough.fromY, ball.throughTarget.x, ball.throughTarget.y, 0.9, 'THROUGH-BALL');
    drawRunArrow(playerById(game.lastThrough.runnerId), ball.throughTarget.x, ball.throughTarget.y, 0.95);
    return;
  }
  if (game.lastThrough && game.lastThrough.timer > 0) {
    const a = clamp(game.lastThrough.timer / 1.25, 0, 1) * 0.75;
    drawLane(game.lastThrough.fromX, game.lastThrough.fromY, game.lastThrough.toX, game.lastThrough.toY, a, null);
    drawRunArrow(playerById(game.lastThrough.runnerId), game.lastThrough.toX, game.lastThrough.toY, a);
    return;
  }
  // Preview while blue holds the ball: the Shift+E option, live.
  const owner = ball.owner;
  if (owner && owner.team === 'blue' && game.mode === 'playing') {
    const preview = throughPreview(owner, angleTo(owner, input.pointer));
    if (preview) {
      drawLane(ball.x, ball.y, preview.lead.x, preview.lead.y, 0.55, 'SHIFT+E THROUGH');
      drawRunArrow(preview.runner, preview.lead.x, preview.lead.y, 0.8);
    }
  }
}

function drawBall() {
  const b = game.ball;
  // Motion trail: fading ghosts behind a fast ball, brighter and
  // longer on a struck shot so the strike reads in a still frame.
  const trailBoost = b.shotBy || game.saveBanner > 0 ? 1.5 : 1;
  const struck = b.shotBy || game.saveBanner > 0 || game.mode === 'penalty';
  for (const t of b.trail) {
    const a = clamp(t.life / 0.22, 0, 1) * 0.4 * trailBoost;
    if (struck) {
      ctx.fillStyle = `rgba(255,216,77,${clamp(a * 0.7, 0, 0.55)})`;
      ctx.beginPath(); ctx.arc(t.x, t.y - t.z * 0.32, BALL_R * (0.62 + a * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(255,255,255,${clamp(a, 0, 0.7)})`;
    ctx.beginPath(); ctx.arc(t.x, t.y - t.z * 0.32, BALL_R * (0.42 + a * 0.45), 0, Math.PI * 2); ctx.fill();
  }
  // Ground shadow stays on the turf; the ball rises above it on chips.
  const lift = b.z * 0.32;
  const scale = 1 + b.z / 340;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 7, 9 * scale, 4 * scale, 0, 0, Math.PI * 2); ctx.fill();
  const bx = b.x;
  const by = b.y - lift;
  const r = BALL_R * scale;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1b2633';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b2633';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * 5.2 * scale, by + Math.sin(a) * 5.2 * scale, 2.1 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(bx, by, 2.4 * scale, 0, Math.PI * 2); ctx.fill();
}

function drawAim() {
  const owner = game.ball.owner;
  if (!owner || owner.team !== 'blue' || game.mode !== 'playing') return;
  // Pass lane: a faint line to the receiver E would pick right now.
  const receiver = choosePassReceiver(owner, angleTo(owner, input.pointer));
  if (receiver) {
    ctx.strokeStyle = 'rgba(126,231,135,0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 8]);
    ctx.beginPath(); ctx.moveTo(game.ball.x, game.ball.y); ctx.lineTo(receiver.x, receiver.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(126,231,135,0.75)';
    ctx.beginPath(); ctx.arc(receiver.x, receiver.y, PLAYER_R + 8, 0, Math.PI * 2); ctx.stroke();
  }
  const angle = angleTo(owner, input.pointer);
  const lenAim = 82 + game.charge * 105;
  const x2 = game.ball.x + Math.cos(angle) * lenAim;
  const y2 = game.ball.y + Math.sin(angle) * lenAim;
  const chipReady = game.charge >= CHIP.minCharge;
  ctx.strokeStyle = chipReady ? 'rgba(126,231,135,0.95)' : game.charging ? 'rgba(255,216,77,0.95)' : 'rgba(255,255,255,0.55)';
  ctx.lineWidth = game.charging ? 4 : 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath(); ctx.moveTo(game.ball.x, game.ball.y); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(angle - 0.42) * 13, y2 - Math.sin(angle - 0.42) * 13);
  ctx.lineTo(x2 - Math.cos(angle + 0.42) * 13, y2 - Math.sin(angle + 0.42) * 13);
  ctx.closePath(); ctx.fill();

  if (game.charging || game.charge > 0.02) {
    drawRoundedRect(owner.x - 34, owner.y - 42, 68, 9, 5, 'rgba(0,0,0,0.45)');
    drawRoundedRect(owner.x - 32, owner.y - 40, 64 * game.charge, 5, 3, chipReady ? '#7ee787' : game.charge > 0.82 ? '#ff5a5a' : '#ffd84d');
    if (chipReady) {
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ee787';
      ctx.fillText('CHIP!', owner.x, owner.y - 50);
    }
  }
}

function drawParticles() {
  for (const particle of game.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    if (particle.type === 'dust') {
      ctx.fillStyle = `rgba(238,230,190,${alpha * 0.5})`;
      ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.save();
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.fillRect(-particle.size / 2, -particle.size / 4, particle.size, particle.size / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

function drawCrest(cx, cy, team) {
  const td = teamDef(team);
  const fill = td.primary;
  const trim = td.trim;
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy - 14);
  ctx.lineTo(cx + 13, cy - 14);
  ctx.lineTo(cx + 13, cy + 2);
  ctx.quadraticCurveTo(cx + 13, cy + 12, cx, cy + 16);
  ctx.quadraticCurveTo(cx - 13, cy + 12, cx - 13, cy + 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,20,30,0.6)';
  ctx.lineWidth = 2;
  ctx.font = '900 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(td.code, cx, cy);
  ctx.fillText(td.code, cx, cy);
}

function drawHUD() {
  drawRoundedRect(18, 10, W - 36, 78, 16, 'rgba(5,18,28,0.88)', 'rgba(255,255,255,0.16)', 1);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(game.cup.active
    ? (game.cup.round >= 2 ? 'TURBO TURF WORLD FINAL' : `TURBO TURF CUP · ${CUP_ROUNDS[game.cup.round].name.toUpperCase()}`)
    : game.mode === 'penalty' ? 'PENALTY SHOOTOUT' : 'TURBO TURF SOCCER', 640, 22);
  if (game.mode === 'playing' || game.mode === 'goal' || game.mode === 'penalty' || game.mode === 'freekick') {
    drawRoundedRect(812, 14, 56, 16, 8, '#e11d48');
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('● LIVE', 840, 22);
  }

  drawCrest(438, 46, 'blue');
  ctx.fillStyle = teamDef('blue').hud;
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(teamCode('blue'), 420, 42);
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(teamName('blue'), 420, 60);
  drawRoundedRect(468, 25, 56, 42, 9, teamDef('blue').primary);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,20,30,0.55)';
  ctx.lineWidth = 3;
  ctx.textAlign = 'center';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.strokeText(String(game.score.blue), 496, 46);
  ctx.fillText(String(game.score.blue), 496, 46);

  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillStyle = game.goldenGoal ? '#ffd84d' : '#ffffff';
  ctx.fillText(formatTime(game.timeLeft), 640, 42);
  ctx.fillStyle = '#ffffff';
  // Clock progress: a thin bar draining under the match clock.
  drawRoundedRect(580, 60, 120, 4, 2, 'rgba(255,255,255,0.18)');
  drawRoundedRect(580, 60, 120 * clamp(game.timeLeft / MATCH_SECONDS, 0, 1), 4, 2, game.timeLeft <= 30 ? '#ff5a5a' : '#ffd84d');

  drawRoundedRect(724, 25, 56, 42, 9, teamDef('red').primary);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.strokeText(String(game.score.red), 752, 46);
  ctx.fillText(String(game.score.red), 752, 46);
  drawCrest(872, 46, 'red');
  ctx.fillStyle = teamDef('red').hud;
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(teamCode('red'), 792, 42);
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(teamName('red'), 792, 60);

  ctx.textAlign = 'left';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(`Shots ${game.stats.blue.shots}–${game.stats.red.shots} · On target ${game.stats.blue.onTarget}–${game.stats.red.onTarget}`, 38, 34);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(FORMATIONS[game.formationKey].label, 38, 56);
  ctx.textAlign = 'right';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(`${DIFFICULTY[game.difficulty].label}${AudioEngine.muted ? ' · Muted' : ''}`, W - 38, 34);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(`${game.mode === 'penalty' ? 'Shootout' : game.cup.active ? 'Cup Run' : 'Friendly'} · ${weatherDef().label}`, W - 38, 56);

  // Possession split bar with a momentum needle riding on top.
  const totalPossession = Math.max(0.001, game.stats.possession.blue + game.stats.possession.red);
  const blueShare = game.stats.possession.blue / totalPossession;
  const barX = 470;
  const barW = 340;
  drawRoundedRect(barX, 72, barW, 7, 4, teamDef('red').primary);
  drawRoundedRect(barX, 72, barW * blueShare, 7, 4, teamDef('blue').primary);
  const needleX = barX + barW / 2 + game.momentum * (barW / 2 - 4);
  ctx.fillStyle = '#ffd84d';
  ctx.beginPath();
  ctx.moveTo(needleX, 68);
  ctx.lineTo(needleX - 5, 79);
  ctx.lineTo(needleX + 5, 79);
  ctx.closePath(); ctx.fill();
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(blueShare * 100)}%`, barX - 8, 76);
  ctx.textAlign = 'left';
  ctx.fillText(`${100 - Math.round(blueShare * 100)}%`, barX + barW + 8, 76);

  if (game.messageTimer > 0 && game.message && game.saveBanner <= 0) {
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(game.message).width + 34;
    drawRoundedRect(640 - w / 2, 92, w, 34, 17, 'rgba(5,18,28,0.78)');
    ctx.fillStyle = '#ffd84d';
    ctx.fillText(game.message, 640, 109);
  }

  // Commentary ticker along the bottom touchline.
  if (game.tickerTimer > 0 && game.ticker) {
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = Math.min(920, ctx.measureText(game.ticker).width + 44);
    drawRoundedRect(640 - w / 2, 686, w, 24, 12, 'rgba(5,18,28,0.85)', 'rgba(255,216,77,0.35)', 1);
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText(game.ticker, 640, 698);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD move · Mouse aim · Click shoot (full = chip) · E pass · Shift+E through-ball · F dash · Q switch · P pause', 640, 698);
  }
}

function drawButton(rect, label, selected = false, primary = false) {
  drawRoundedRect(rect.x, rect.y, rect.w, rect.h, 13, primary ? '#ffd84d' : selected ? '#2477ff' : 'rgba(255,255,255,0.12)', selected || primary ? '#ffffff' : 'rgba(255,255,255,0.35)', selected ? 3 : 1);
  ctx.fillStyle = primary ? '#17202a' : '#ffffff';
  ctx.font = primary ? '900 24px system-ui, sans-serif' : '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

function drawTeamButton(rect, team, selected) {
  drawRoundedRect(rect.x, rect.y, rect.w, rect.h, 9, selected ? 'rgba(255,216,77,0.92)' : 'rgba(255,255,255,0.10)', selected ? '#ffffff' : 'rgba(255,255,255,0.3)', selected ? 3 : 1);
  // Kit chip: shirt block with trim stripe and shorts band.
  const cx = rect.x + 16;
  const cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = team.primary;
  ctx.fillRect(cx - 11, cy - 11, 22, 22);
  ctx.fillStyle = team.trim;
  ctx.fillRect(cx - 3, cy - 11, 6, 22);
  ctx.fillStyle = team.shorts;
  ctx.fillRect(cx - 11, cy + 5, 22, 6);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = selected ? '#17202a' : '#ffffff';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.code, rect.x + 34, cy);
}

function drawMenu() {
  ctx.fillStyle = 'rgba(3,12,8,0.58)';
  ctx.fillRect(0, 0, W, H);
  drawRoundedRect(170, 54, 940, 612, 28, 'rgba(5,24,18,0.94)', 'rgba(255,255,255,0.22)', 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd84d';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('TURBO TURF SOCCER', 640, 94);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.fillText('World Final Edition — five-a-side arcade football with national teams, weather, golden goals and penalties.', 640, 120);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('Move: WASD / Arrows   ·   Aim: Mouse   ·   Shoot: Hold Click / Space (full = chip)   ·   Pass: E', 640, 142);
  ctx.fillText('Through-ball: Shift+E / T   ·   Dash: F   ·   Switch: Q   ·   Sprint: Shift   ·   Pause: P', 640, 162);

  ctx.textAlign = 'left';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('YOUR TEAM', 200, 188);
  ctx.fillText('OPPONENT', 820, 188);
  for (const b of TEAM_BUTTONS) drawTeamButton(b, TEAMS[b.teamIndex], game.teamBlueIdx === b.teamIndex);
  drawButton(MENU_BUTTONS.oppPrev, '◀');
  drawButton(MENU_BUTTONS.oppNext, '▶');
  drawTeamButton(OPPONENT_BOX, teamDef('red'), false);
  ctx.textAlign = 'center';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText(`${teamName('blue')} vs ${teamName('red')}`, 941, 256);

  ctx.textAlign = 'left';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('WEATHER', 200, 290);
  ctx.fillText('DIFFICULTY', 670, 290);
  drawButton(MENU_BUTTONS.day, 'Clear Day', game.weather === 'day');
  drawButton(MENU_BUTTONS.night, 'Night Floodlit', game.weather === 'night');
  drawButton(MENU_BUTTONS.rain, 'Rain', game.weather === 'rain');
  drawButton(MENU_BUTTONS.easy, 'Amateur', game.difficulty === 'easy');
  drawButton(MENU_BUTTONS.normal, 'Pro', game.difficulty === 'normal');
  drawButton(MENU_BUTTONS.hard, 'Legend', game.difficulty === 'hard');

  ctx.textAlign = 'left';
  ctx.fillText('FORMATION', 204, 348);
  drawButton(MENU_BUTTONS.balanced, 'Balanced 2-1-1', game.formationKey === 'balanced');
  drawButton(MENU_BUTTONS.attacking, 'Attacking 1-1-2', game.formationKey === 'attacking');
  drawButton(MENU_BUTTONS.defensive, 'Defensive 2-2-1', game.formationKey === 'defensive');

  ctx.textAlign = 'left';
  ctx.fillText('MODE', 204, 402);
  drawButton(MENU_BUTTONS.friendly, 'Friendly', game.menuMode === 'friendly');
  drawButton(MENU_BUTTONS.cup, 'Cup Run', game.menuMode === 'cup');
  drawButton(MENU_BUTTONS.shootout, 'Penalty Shootout', game.menuMode === 'shootout');
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.textAlign = 'left';
  ctx.fillText('Cup ties level at full time go to', 856, 430);
  ctx.fillText('golden-goal overtime, then penalties.', 856, 448);

  const startLabel = game.menuMode === 'shootout' ? 'START SHOOTOUT'
    : game.menuMode === 'cup' ? `PLAY ${CUP_ROUNDS[game.cup.round].name.toUpperCase()}` : 'KICK OFF';
  drawButton(MENU_BUTTONS.start, startLabel, false, true);
  ctx.textAlign = 'center';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillText(game.menuMode === 'cup'
    ? `Cup Run: win the ${CUP_ROUNDS[game.cup.round].name} (${DIFFICULTY[CUP_ROUNDS[game.cup.round].difficulty].label} AI) to advance · three wins lift the cup`
    : game.menuMode === 'shootout'
      ? 'Best of five kicks each, then sudden death · aim with the mouse, click to shoot · move the keeper to save'
      : 'Two-minute friendly · Enter starts · M sound', 640, 564);
  ctx.fillText('Menu keys: ←/→ team · ↑/↓ opponent · W weather · D difficulty · 1/2/3 formation · C mode · Enter start', 640, 588);
}

function drawCenterBanner(title, subtitle, color = '#ffd84d') {
  drawRoundedRect(390, 286, 500, 150, 24, 'rgba(5,18,28,0.86)', 'rgba(255,255,255,0.22)', 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(title, 640, 340);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(subtitle, 640, 392);
}

// The hero save banner: a full-width SAVED! strip with the keeper's
// name and the match context, popping in over the fingertips moment.
function drawSaveBanner() {
  if (game.saveBanner <= 0) return;
  const keeper = game.saveInfo ? playerById(game.saveInfo.keeperId) : null;
  const pop = 1 + clamp(game.saveBanner - 1.3, 0, 0.3) * 0.5;
  const w = 560 * pop;
  const x = 640 - w / 2;
  const y = 104;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(x, y, w, 92, 20, 'rgba(5,18,28,0.9)', '#ffd84d', 3);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(58 * pop)}px system-ui, sans-serif`;
  ctx.strokeStyle = 'rgba(10,20,30,0.85)';
  ctx.lineWidth = 7;
  ctx.strokeText('SAVED!', 640, y + 36);
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('SAVED!', 640, y + 36);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const context = game.cup.active && game.cup.round >= 2 ? 'World Final' : 'Full stretch';
  ctx.fillText(keeper ? `${playerLabel(keeper)} fingertip save · ${context} · ${teamCode('blue')} ${game.score.blue}–${game.score.red} ${teamCode('red')} · ${formatTime(game.timeLeft)}` : `Full stretch · ${game.score.blue}–${game.score.red}`, 640, y + 72);
}

// Instant replay overlay during a goal celebration: a broadcast
// panel with a mini-pitch, the shot trajectory, and the scorer,
// plus the trajectory drawn on the main pitch.
function drawReplay() {
  const replay = game.replay;
  if (!replay || game.mode !== 'goal') return;
  // Main-pitch trajectory from boot to net.
  ctx.strokeStyle = 'rgba(255,216,77,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(replay.fromX, replay.fromY);
  ctx.quadraticCurveTo((replay.fromX + replay.toX) / 2, (replay.fromY + replay.toY) / 2 - 30, replay.toX, replay.toY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,216,77,0.95)';
  ctx.beginPath(); ctx.arc(replay.fromX, replay.fromY, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(replay.toX, replay.toY, 11, 0, Math.PI * 2); ctx.stroke();

  // Broadcast panel on the side away from the goalmouth action.
  const panelW = 316;
  const panelH = 168;
  const px = replay.team === 'blue' ? 22 : W - panelW - 22;
  const py = 486;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(px, py, panelW, panelH, 16, 'rgba(5,18,28,0.92)', 'rgba(255,255,255,0.28)', 2);
  ctx.restore();
  // REPLAY tag.
  drawRoundedRect(px + 12, py + 10, 86, 24, 7, '#e11d48');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('● REPLAY', px + 55, py + 23);
  ctx.textAlign = 'right';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText(replay.scoreLine, px + panelW - 14, py + 23);
  // Mini pitch.
  const mx = px + 16;
  const my = py + 44;
  const mw = panelW - 32;
  const mh = 74;
  ctx.fillStyle = '#1d6b34';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mx, my, mw, mh);
  ctx.beginPath(); ctx.moveTo(mx + mw / 2, my); ctx.lineTo(mx + mw / 2, my + mh); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx + mw / 2, my + mh / 2, 12, 0, Math.PI * 2); ctx.stroke();
  const toMini = (x, y) => ({
    x: mx + clamp((x - FIELD.x) / FIELD.w, 0, 1) * mw,
    y: my + clamp((y - FIELD.y) / FIELD.h, 0, 1) * mh
  });
  const mFrom = toMini(replay.fromX, replay.fromY);
  const mTo = toMini(replay.toX, replay.toY);
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(mFrom.x, mFrom.y);
  ctx.quadraticCurveTo((mFrom.x + mTo.x) / 2, (mFrom.y + mTo.y) / 2 - 10, mTo.x, mTo.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = replay.team === 'blue' ? '#4da3ff' : '#ff7b7b';
  ctx.beginPath(); ctx.arc(mFrom.x, mFrom.y, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(mTo.x, mTo.y, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd84d';
  ctx.beginPath(); ctx.arc(mTo.x, mTo.y, 7, 0, Math.PI * 2); ctx.stroke();
  // Scorer line.
  ctx.textAlign = 'left';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${replay.scorerLabel} scores${replay.chip ? ' · chip shot' : ''}`, px + 14, py + 136);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText('Shot trajectory · boot to net', px + 14, py + 154);
}

function drawTrophy(cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffd84d';
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-22, -26);
  ctx.lineTo(22, -26);
  ctx.lineTo(18, 2);
  ctx.quadraticCurveTo(16, 14, 0, 16);
  ctx.quadraticCurveTo(-16, 14, -18, 2);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-24, -16, 8, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(24, -16, 8, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  ctx.fillRect(-4, 16, 8, 10);
  ctx.fillRect(-14, 26, 28, 6);
  ctx.restore();
}

function drawFulltime() {
  ctx.fillStyle = 'rgba(3,12,8,0.62)';
  ctx.fillRect(0, 0, W, H);
  drawRoundedRect(290, 88, 700, 552, 28, 'rgba(5,24,18,0.94)', 'rgba(255,255,255,0.22)', 2);
  const winner = game.score.blue > game.score.red ? `${teamName('blue').toUpperCase()} WINS!` : game.score.red > game.score.blue ? `${teamName('red').toUpperCase()} WINS` : 'DRAW';
  const color = game.score.blue > game.score.red ? teamDef('blue').hud : game.score.red > game.score.blue ? teamDef('red').hud : '#ffd84d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(winner, 640, 136);
  drawCrest(520, 184, 'blue');
  drawCrest(760, 184, 'red');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 60px system-ui, sans-serif';
  ctx.fillText(`${game.score.blue} – ${game.score.red}`, 640, 186);
  if (game.shootoutDecidedCup && game.shootout) {
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd84d';
    ctx.fillText(`Decided on penalties: ${teamCode('blue')} ${shootoutScore('blue')}–${shootoutScore('red')} ${teamCode('red')}`, 640, 218);
  }

  // Two-column match statistics.
  const totalPossession = Math.max(0.001, game.stats.possession.blue + game.stats.possession.red);
  const bluePossession = Math.round((game.stats.possession.blue / totalPossession) * 100);
  const passAcc = team => game.stats[team].passes > 0 ? Math.round((game.stats[team].passDone / game.stats[team].passes) * 100) : 0;
  const rows = [
    ['Shots', game.stats.blue.shots, game.stats.red.shots],
    ['On target', game.stats.blue.onTarget, game.stats.red.onTarget],
    ['Passes', `${game.stats.blue.passDone}/${game.stats.blue.passes}`, `${game.stats.red.passDone}/${game.stats.red.passes}`],
    ['Pass accuracy', `${passAcc('blue')}%`, `${passAcc('red')}%`],
    ['Through balls', `${game.stats.blue.throughDone}/${game.stats.blue.through}`, `${game.stats.red.throughDone}/${game.stats.red.through}`],
    ['Tackles won', game.stats.blue.tackles, game.stats.red.tackles],
    ['Fouls', game.stats.blue.fouls || 0, game.stats.red.fouls || 0],
    ['Saves', game.stats.blue.saves, game.stats.red.saves],
    ['Possession', `${bluePossession}%`, `${100 - bluePossession}%`]
  ];
  let ry = 232;
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = teamDef('blue').hud;
  ctx.textAlign = 'right';
  ctx.fillText(teamCode('blue'), 520, ry);
  ctx.fillStyle = teamDef('red').hud;
  ctx.textAlign = 'left';
  ctx.fillText(teamCode('red'), 760, ry);
  ry += 6;
  for (const [label, blue, red] of rows) {
    ry += 20;
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'right';
    ctx.fillText(String(blue), 520, ry);
    ctx.textAlign = 'left';
    ctx.fillText(String(red), 760, ry);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.textAlign = 'center';
    ctx.fillText(label.toUpperCase(), 640, ry);
  }
  drawRoundedRect(440, ry + 14, 400, 9, 5, teamDef('red').primary);
  drawRoundedRect(440, ry + 14, 400 * (bluePossession / 100), 9, 5, teamDef('blue').primary);

  const mvp = matchMvp();
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.textAlign = 'center';
  ctx.fillText(mvp ? `MVP: ${playerLabel(mvp)} (${mvp.role}) — ${mvp.goals}G · ${mvp.shots} shots · ${mvp.saves} saves · ${mvp.tacklesWon} tackles` : '', 640, ry + 46);

  let buttonLabel = 'PLAY AGAIN';
  if (game.cup.active) {
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    if (game.cup.state === 'won') {
      drawTrophy(640, ry + 88, 0.8);
      ctx.fillText(`${teamName('blue').toUpperCase()} — TURBO TURF CUP CHAMPIONS!`, 640, ry + 128);
      buttonLabel = 'NEW CUP RUN';
    } else if (game.cup.state === 'out') {
      ctx.fillText(`Cup Run over — ${teamName('red')} takes the tie.`, 640, ry + 80);
      buttonLabel = 'NEW CUP RUN';
    } else {
      ctx.fillText(`${CUP_ROUNDS[game.cup.round - 1].name} won — ${CUP_ROUNDS[game.cup.round].name} next (${DIFFICULTY[CUP_ROUNDS[game.cup.round].difficulty].label} AI).`, 640, ry + 80);
      buttonLabel = `PLAY ${CUP_ROUNDS[game.cup.round].name.toUpperCase()}`;
    }
  }
  drawButton(FULLTIME_BUTTON, buttonLabel, false, true);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillText('Press Enter or R to restart · Esc for menu', 640, 634);
}

function drawGoldenGoalTag() {
  drawRoundedRect(490, 132, 300, 26, 13, 'rgba(120,72,0,0.88)', '#ffd84d', 1.5);
  ctx.fillStyle = '#ffd84d';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ GOLDEN GOAL — NEXT GOAL WINS ★', 640, 145);
}

function drawFreeKickOverlay() {
  const fk = game.freekick;
  if (!fk) return;
  // Spot ring and the wall line.
  ctx.strokeStyle = 'rgba(255,216,77,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(fk.x, fk.y, 14 + Math.sin(game.elapsed * 6) * 2, 0, Math.PI * 2); ctx.stroke();
  const wall = game.wallIds.map(id => playerById(id)).filter(Boolean);
  if (wall.length) {
    const wx = wall.reduce((a, w) => a + w.x, 0) / wall.length;
    const wy = wall.reduce((a, w) => a + w.y, 0) / wall.length;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(fk.x, fk.y); ctx.lineTo(wx, wy); ctx.stroke();
    ctx.setLineDash([]);
    for (const w of wall) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(w.x, w.y, PLAYER_R + 6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = 'WALL';
    const wpx = ctx.measureText(label).width + 16;
    drawRoundedRect(wx - wpx / 2, wy - 40, wpx, 17, 8, 'rgba(5,18,28,0.85)');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, wx, wy - 31);
  }
  drawCenterBanner('FREE KICK', `${teamName(fk.team)} ball · wall is set`, '#ffd84d');
}

function drawPenaltyPips(cx, cy, team) {
  const kicks = game.shootout.kicks[team];
  const total = Math.max(5, kicks.length);
  for (let i = 0; i < total; i++) {
    const x = cx + (i - (total - 1) / 2) * 24;
    const outcome = kicks[i];
    ctx.beginPath(); ctx.arc(x, cy, 8, 0, Math.PI * 2);
    if (outcome === 'goal') {
      ctx.fillStyle = '#22c55e'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (outcome) {
      ctx.fillStyle = '#e11d48'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, cy - 4); ctx.lineTo(x + 4, cy + 4);
      ctx.moveTo(x + 4, cy - 4); ctx.lineTo(x - 4, cy + 4);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}

function drawPenaltyOverlay() {
  const so = game.shootout;
  if (!so) return;
  const b = shootoutScore('blue');
  const r = shootoutScore('red');
  const suddenDeath = so.kicks.blue.length >= 5 && so.kicks.red.length >= 5;
  // Shootout scoreboard panel.
  drawRoundedRect(380, 96, 520, 96, 18, 'rgba(5,18,28,0.9)', 'rgba(255,216,77,0.5)', 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText(suddenDeath ? 'PENALTY SHOOTOUT · SUDDEN DEATH' : 'PENALTY SHOOTOUT', 640, 116);
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillStyle = teamDef('blue').hud;
  ctx.textAlign = 'right';
  ctx.fillText(teamCode('blue'), 560, 142);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`${b} – ${r}`, 640, 142);
  ctx.fillStyle = teamDef('red').hud;
  ctx.textAlign = 'left';
  ctx.fillText(teamCode('red'), 720, 142);
  drawPenaltyPips(520, 172, 'blue');
  drawPenaltyPips(760, 172, 'red');

  // Penalty spot marker.
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(PENALTY_SPOT.x, PENALTY_SPOT.y, 10, 0, Math.PI * 2); ctx.stroke();

  if (so.phase === 'aim') {
    ctx.strokeStyle = 'rgba(255,216,77,0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.moveTo(PENALTY_SPOT.x, PENALTY_SPOT.y); ctx.lineTo(so.aim.x, so.aim.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ffd84d';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(so.aim.x, so.aim.y, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(so.aim.x - 22, so.aim.y); ctx.lineTo(so.aim.x - 8, so.aim.y);
    ctx.moveTo(so.aim.x + 8, so.aim.y); ctx.lineTo(so.aim.x + 22, so.aim.y);
    ctx.moveTo(so.aim.x, so.aim.y - 22); ctx.lineTo(so.aim.x, so.aim.y - 8);
    ctx.moveTo(so.aim.x, so.aim.y + 8); ctx.lineTo(so.aim.x, so.aim.y + 22);
    ctx.stroke();
    drawRoundedRect(470, 648, 340, 28, 14, 'rgba(5,18,28,0.88)');
    ctx.fillStyle = '#ffd84d';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${teamName('blue')} to kick — aim, then click to shoot`, 640, 662);
  } else if (so.phase === 'defend') {
    const keeper = playerById(so.keeperId);
    if (keeper) {
      ctx.strokeStyle = 'rgba(64,224,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(keeper.x, so.diveY, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(64,224,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(keeper.x, GOAL.top); ctx.lineTo(keeper.x, GOAL.bottom); ctx.stroke();
    }
    drawRoundedRect(450, 648, 380, 28, 14, 'rgba(5,18,28,0.88)');
    ctx.fillStyle = '#a5f3fc';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${teamName('red')} to kick — move the keeper, click to dive (${Math.max(0, so.defendTimer).toFixed(1)}s)`, 640, 662);
  } else if (so.phase === 'result') {
    drawCenterBanner(so.result, `${teamCode('blue')} ${b}–${r} ${teamCode('red')} on penalties`, so.result === 'GOAL!' ? '#7ee787' : '#ff7b7b');
  } else if (so.phase === 'done') {
    const blueWon = so.winner === 'blue';
    drawCenterBanner(blueWon ? `${teamName('blue').toUpperCase()} WINS!` : `${teamName('red').toUpperCase()} WINS`, `Shootout ${b}–${r} · Click/Esc for menu · R to play again`, blueWon ? teamDef('blue').hud : teamDef('red').hud);
  }
}

function render() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((rand() - 0.5) * game.shake, (rand() - 0.5) * game.shake);
  }
  drawField();
  drawShotArc();
  drawThroughPaths();
  drawAim();
  const sorted = game.players.slice().sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(p);
  drawBall();
  drawParticles();
  drawWeather();
  ctx.restore();
  drawHUD();
  drawSaveBanner();
  if (game.mode === 'freekick') drawFreeKickOverlay();
  if (game.mode === 'penalty') drawPenaltyOverlay();
  if (game.goldenGoal && (game.mode === 'playing' || game.mode === 'countdown')) drawGoldenGoalTag();
  if (game.mode === 'menu') drawMenu();
  if (game.mode === 'countdown') drawCenterBanner(String(Math.max(1, Math.ceil(game.countdown))), `${teamName(game.kickoffTeam)} kickoff`);
  if (game.mode === 'goal') {
    // Scorer celebration ring under the banner.
    if (game.lastScorerPlayer) {
      const sp = game.lastScorerPlayer;
      ctx.strokeStyle = `rgba(255,216,77,${0.65 + Math.sin(game.elapsed * 9) * 0.25})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, PLAYER_R + 12 + Math.sin(game.elapsed * 6) * 2, 0, Math.PI * 2); ctx.stroke();
    }
    drawCenterBanner(game.goldenGoal ? 'GOLDEN GOAL!' : 'GOAL!', game.lastScorerPlayer
      ? `${playerLabel(game.lastScorerPlayer)} scores · ${teamCode('blue')} ${game.score.blue}–${game.score.red} ${teamCode('red')}`
      : `${teamName(game.lastScorer)} scores · ${teamCode('blue')} ${game.score.blue}–${game.score.red} ${teamCode('red')}`, game.lastScorer === 'blue' ? '#4da3ff' : '#ff7b7b');
    drawReplay();
  }
  if (game.mode === 'paused') drawCenterBanner('PAUSED', 'Press P to resume');
  if (game.mode === 'fulltime') drawFulltime();
}

function pointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height)
  };
}

function cycleOpponent(dir) {
  let idx = game.teamRedIdx;
  do { idx = (idx + dir + TEAMS.length) % TEAMS.length; } while (idx === game.teamBlueIdx);
  game.teamRedIdx = idx;
  createPlayers();
  resetPositions('blue');
}

function beginChargeOrTackle() {
  if (game.mode !== 'playing') return;
  const active = activePlayer();
  if (!active) return;
  if (game.ball.owner === active) {
    game.charging = true;
    input.chargeHeld = true;
    game.charge = Math.max(game.charge, 0.04);
  } else if (game.ball.owner && game.ball.owner.team === 'red') {
    attemptTackle(active);
  }
}
function releaseCharge() {
  if (!game.charging) return;
  const active = activePlayer();
  game.charging = false;
  input.chargeHeld = false;
  if (active && game.ball.owner === active && game.mode === 'playing') {
    shootBall(active, angleTo(active, input.pointer), game.charge);
  }
  game.charge = 0;
}

canvas.addEventListener('pointermove', event => {
  input.pointer = { ...canvasPoint(event), down: input.pointer.down };
});
canvas.addEventListener('pointerdown', event => {
  AudioEngine.unlock();
  const point = canvasPoint(event);
  input.pointer = { ...point, down: true };
  canvas.setPointerCapture(event.pointerId);
  if (game.mode === 'menu') {
    const teamBtn = TEAM_BUTTONS.find(b => pointInRect(point, b));
    if (teamBtn) {
      game.teamBlueIdx = teamBtn.teamIndex;
      if (game.teamRedIdx === game.teamBlueIdx) game.teamRedIdx = (game.teamBlueIdx + 1) % TEAMS.length;
      createPlayers(); resetPositions('blue');
    }
    else if (pointInRect(point, MENU_BUTTONS.oppPrev)) cycleOpponent(-1);
    else if (pointInRect(point, MENU_BUTTONS.oppNext) || pointInRect(point, OPPONENT_BOX)) cycleOpponent(1);
    else if (pointInRect(point, MENU_BUTTONS.day)) game.weather = 'day';
    else if (pointInRect(point, MENU_BUTTONS.night)) game.weather = 'night';
    else if (pointInRect(point, MENU_BUTTONS.rain)) game.weather = 'rain';
    else if (pointInRect(point, MENU_BUTTONS.easy)) game.difficulty = 'easy';
    else if (pointInRect(point, MENU_BUTTONS.normal)) game.difficulty = 'normal';
    else if (pointInRect(point, MENU_BUTTONS.hard)) game.difficulty = 'hard';
    else if (pointInRect(point, MENU_BUTTONS.balanced)) { game.formationKey = 'balanced'; createPlayers(); resetPositions('blue'); }
    else if (pointInRect(point, MENU_BUTTONS.attacking)) { game.formationKey = 'attacking'; createPlayers(); resetPositions('blue'); }
    else if (pointInRect(point, MENU_BUTTONS.defensive)) { game.formationKey = 'defensive'; createPlayers(); resetPositions('blue'); }
    else if (pointInRect(point, MENU_BUTTONS.friendly)) { game.menuMode = 'friendly'; game.cup.active = false; }
    else if (pointInRect(point, MENU_BUTTONS.cup)) { game.menuMode = 'cup'; game.cup.active = true; }
    else if (pointInRect(point, MENU_BUTTONS.shootout)) { game.menuMode = 'shootout'; game.cup.active = false; }
    else if (pointInRect(point, MENU_BUTTONS.start)) startMatch();
    return;
  }
  if (game.mode === 'fulltime') {
    if (pointInRect(point, FULLTIME_BUTTON)) startMatch();
    return;
  }
  if (game.mode === 'penalty') {
    const so = game.shootout;
    if (so && so.phase === 'aim') playerPenaltyKick();
    else if (so && so.phase === 'defend') aiPenaltyKick();
    else if (so && so.phase === 'done') { game.mode = 'menu'; game.shootout = null; createPlayers(); resetPositions('blue'); }
    return;
  }
  if (game.mode === 'freekick') return;
  if (event.button === 2) {
    const active = activePlayer();
    if (active) {
      if (event.shiftKey) throughBall(active, angleTo(active, point));
      else passBall(active, angleTo(active, point));
    }
    return;
  }
  if (event.button === 0) beginChargeOrTackle();
});
canvas.addEventListener('pointerup', event => {
  input.pointer.down = false;
  if (event.button === 0) releaseCharge();
});
canvas.addEventListener('pointercancel', () => {
  input.pointer.down = false;
  releaseCharge();
});
canvas.addEventListener('contextmenu', event => event.preventDefault());

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ', 'tab'].includes(key)) event.preventDefault();
  AudioEngine.unlock();
  if (key === 'enter' && (game.mode === 'menu' || game.mode === 'fulltime')) { startMatch(); return; }
  if (key === 'r' && game.mode !== 'menu') { startMatch(); return; }
  if (key === 'escape' && game.mode === 'fulltime') { game.mode = 'menu'; createPlayers(); resetPositions('blue'); return; }
  if (key === 'p' || key === 'escape') { togglePause(); return; }
  if (key === 'm') { AudioEngine.muted = !AudioEngine.muted; showMessage(AudioEngine.muted ? 'Sound off' : 'Sound on', 0.9); return; }
  if (game.mode === 'menu' && (key === '1' || key === '2' || key === '3')) {
    game.formationKey = key === '1' ? 'balanced' : key === '2' ? 'attacking' : 'defensive';
    createPlayers();
    resetPositions('blue');
    return;
  }
  if (game.mode === 'menu' && (key === 'arrowleft' || key === 'arrowright')) {
    const dir = key === 'arrowright' ? 1 : -1;
    let idx = game.teamBlueIdx;
    do { idx = (idx + dir + TEAMS.length) % TEAMS.length; } while (idx === game.teamRedIdx);
    game.teamBlueIdx = idx;
    createPlayers(); resetPositions('blue');
    return;
  }
  if (game.mode === 'menu' && (key === 'arrowup' || key === 'arrowdown')) {
    cycleOpponent(key === 'arrowdown' ? 1 : -1);
    return;
  }
  if (game.mode === 'menu' && key === 'w') {
    game.weather = WEATHER_KEYS[(WEATHER_KEYS.indexOf(game.weather) + 1) % WEATHER_KEYS.length];
    return;
  }
  if (game.mode === 'menu' && key === 'd') {
    const keys = ['easy', 'normal', 'hard'];
    game.difficulty = keys[(keys.indexOf(game.difficulty) + 1) % keys.length];
    return;
  }
  if (game.mode === 'menu' && key === 'c') {
    const modes = ['friendly', 'cup', 'shootout'];
    game.menuMode = modes[(modes.indexOf(game.menuMode) + 1) % modes.length];
    game.cup.active = game.menuMode === 'cup';
    return;
  }
  if (game.mode === 'penalty' && key === ' ') {
    const so = game.shootout;
    if (so && so.phase === 'aim') playerPenaltyKick();
    else if (so && so.phase === 'defend') aiPenaltyKick();
    return;
  }
  if (game.mode === 'penalty' && key === 'escape' && game.shootout && game.shootout.phase === 'done') {
    game.mode = 'menu'; game.shootout = null; createPlayers(); resetPositions('blue');
    return;
  }
  if ((key === 'q' || key === 'tab') && game.mode === 'playing') { switchActive(); return; }
  if (key === 'f' && game.mode === 'playing' && !event.repeat) { tryDash(activePlayer()); return; }
  if (key === 'e' && game.mode === 'playing') {
    const active = activePlayer();
    if (active) {
      if (event.shiftKey) throughBall(active, angleTo(active, input.pointer));
      else passBall(active, angleTo(active, input.pointer));
    }
    return;
  }
  if (key === 't' && game.mode === 'playing') {
    const active = activePlayer();
    if (active) throughBall(active, angleTo(active, input.pointer));
    return;
  }
  if (key === ' ' && !event.repeat) beginChargeOrTackle();
  input.keys.add(key === ' ' ? 'space' : key);
});
window.addEventListener('keyup', event => {
  const key = event.key.toLowerCase();
  if (key === ' ') releaseCharge();
  input.keys.delete(key === ' ' ? 'space' : key);
});
window.addEventListener('blur', () => {
  input.keys.clear();
  releaseCharge();
  if (game.mode === 'playing') togglePause();
});

function placePlayer(id, x, y, face = null) {
  const p = playerById(id);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  if (face !== null) p.face = face;
}

function setupScenario(name) {
  resetRng(424242);
  input.keys.clear();
  input.chargeHeld = false;
  game.charging = false;
  game.charge = 0;
  game.score = { blue: 0, red: 0 };
  game.stats = freshStats();
  game.elapsed = 0;
  game.timeLeft = MATCH_SECONDS;
  game.frozen = false;
  game.momentum = 0;
  game.netBulge = { side: null, t: 0 };
  game.lastScorerPlayer = null;
  game.saveBanner = 0;
  game.saveInfo = null;
  game.lastShotArc = null;
  game.replay = null;
  game.lastThrough = null;
  game.cup = { active: false, round: 0, state: 'in', lastResult: null };
  game.formationKey = 'balanced';
  game.teamBlueIdx = 0;
  game.teamRedIdx = 1;
  game.weather = 'night';
  game.menuMode = 'cup';
  game.goldenGoal = false;
  game.goldenGoalClock = 0;
  game.pressTimer = 0;
  game.pressTeam = null;
  game.lastOwnerTeam = null;
  game.freekick = null;
  game.wallIds = [];
  game.shootout = null;
  game.shootoutDecidedCup = false;
  createPlayers();
  resetPositions('blue');
  if (name === 'kickoff') {
    game.mode = 'playing';
    game.timeLeft = 120;
    input.pointer = { x: FIELD.right, y: FIELD.cy, down: false };
  } else if (name === 'save') {
    // Cup Final, twelve seconds left, Blue protecting a 2–1 lead:
    // Red's striker rifles one toward the top corner and the blue
    // keeper is at full stretch, fingertips on the ball. The freeze
    // catches the peak: shot arc, ball trail, starburst contact,
    // and the big SAVED banner over a bouncing home end.
    game.mode = 'playing';
    game.cup = { active: true, round: 2, state: 'in', lastResult: null };
    game.difficulty = 'hard';
    game.score = { blue: 2, red: 1 };
    game.timeLeft = 12;
    game.stats.blue = { shots: 7, onTarget: 4, passes: 22, passDone: 17, tackles: 6, saves: 3, through: 3, throughDone: 2 };
    game.stats.red = { shots: 9, onTarget: 5, passes: 20, passDone: 14, tackles: 5, saves: 2, through: 2, throughDone: 1 };
    game.stats.possession = { blue: 52, red: 56 };
    game.momentum = -0.55;
    placePlayer('red-4', 428, 306, Math.PI + 0.32);
    placePlayer('red-3', 566, 478, Math.PI);
    placePlayer('red-1', 828, 296, Math.PI);
    placePlayer('red-2', 848, 504, Math.PI);
    placePlayer('red-0', 1180, 392, Math.PI);
    placePlayer('blue-0', 142, 340, -0.5);
    placePlayer('blue-1', 266, 296, Math.PI + 0.4);
    placePlayer('blue-2', 252, 482, Math.PI - 0.2);
    placePlayer('blue-3', 478, 416, Math.PI);
    placePlayer('blue-4', 652, 244, Math.PI + 0.2);
    const keeper = playerById('blue-0');
    keeper.diveTimer = 0.5;
    keeper.diveDir = -0.5;
    keeper.saves = 3;
    const shooter = playerById('red-4');
    shooter.shots = 4;
    shooter.kickTimer = 0.3;
    shooter.kickDir = Math.PI + 0.32;
    // Ball exactly at the keeper's fingertips: glove reach at full
    // stretch is 42px along the dive direction.
    game.ball.owner = null;
    game.ball.shotBy = shooter;
    game.ball.shotOrigin = { x: 428, y: 306 };
    game.ball.shotChip = false;
    game.ball.lastTouch = shooter;
    game.ball.x = 142 + Math.cos(-0.5) * 44;
    game.ball.y = 340 + Math.sin(-0.5) * 44;
    game.ball.vx = -580;
    game.ball.vy = -88;
    game.ball.z = 20;
    game.ball.vz = 30;
    game.ball.noCaptureUntil = 0;
    game.ball.trail = [];
    for (let i = 12; i >= 1; i--) {
      game.ball.trail.push({
        x: game.ball.x + i * 23,
        y: game.ball.y + i * 3.4 - Math.sin((i / 12) * Math.PI) * 10,
        z: 20 - i * 1.4,
        life: 0.22 - i * 0.014
      });
    }
    game.lastShotArc = {
      fromX: 428, fromY: 306,
      contactX: game.ball.x, contactY: game.ball.y - game.ball.z * 0.32,
      keeperId: 'blue-0', shooterId: 'red-4', timer: 1.6
    };
    game.saveBanner = 1.45;
    game.saveInfo = { keeperId: 'blue-0', shooterId: 'red-4' };
    game.activeId = 'blue-1';
    showMessage('SAVED!', 1.4);
    commentary(`What a save by ${playerLabel(keeper)}! Fingertips turn it away in the World Final!`);
    input.pointer = { x: game.ball.x, y: game.ball.y, down: false };
  } else if (name === 'attack') {
    // Cup Final, level at 2–2: Blue #8 holds the ball while #9
    // spins diagonally in behind the red defence. The cyan
    // through-ball lane and the gold run arrow show the Shift+E
    // option live, with the red keeper set and defenders split.
    game.mode = 'playing';
    game.cup = { active: true, round: 2, state: 'in', lastResult: null };
    game.difficulty = 'hard';
    game.score = { blue: 2, red: 2 };
    game.timeLeft = 38;
    game.stats.blue = { shots: 6, onTarget: 3, passes: 18, passDone: 14, tackles: 5, saves: 2, through: 2, throughDone: 1 };
    game.stats.red = { shots: 5, onTarget: 2, passes: 15, passDone: 11, tackles: 6, saves: 2, through: 1, throughDone: 1 };
    game.stats.possession = { blue: 44, red: 38 };
    game.momentum = 0.45;
    placePlayer('blue-3', 742, 344, -0.18);
    placePlayer('blue-4', 902, 248, 0.42);
    placePlayer('blue-1', 820, 566, -0.3);
    placePlayer('blue-2', 520, 486, -0.1);
    placePlayer('blue-0', 105, 392, 0);
    placePlayer('red-1', 1018, 300, Math.PI + 0.3);
    placePlayer('red-2', 1052, 536, Math.PI - 0.25);
    placePlayer('red-3', 858, 470, Math.PI);
    placePlayer('red-4', 700, 540, Math.PI);
    placePlayer('red-0', 1182, 392, Math.PI);
    const mid = playerById('blue-3');
    const fwd = playerById('blue-4');
    fwd.goals = 1;
    fwd.shots = 3;
    fwd.stamina = 0.78;
    fwd.vx = 190;
    fwd.vy = 120;
    fwd.runPhase = 2.4;
    mid.stamina = 0.84;
    game.ball.owner = mid;
    game.ball.lastTouch = mid;
    game.ball.x = mid.x + 20;
    game.ball.y = mid.y - 4;
    game.activeId = mid.id;
    // Aim the mouse at the space #9 is attacking so the live
    // through-ball preview picks his diagonal run.
    const preview = throughPreview(mid, angleTo(mid, { x: 1045, y: 352 }));
    input.pointer = preview ? { x: preview.lead.x, y: preview.lead.y, down: false } : { x: 1045, y: 352, down: false };
    game.charging = false;
    input.chargeHeld = false;
    game.charge = 0;
    spawnDust(884, 262, 5);
    commentary(`${playerLabel(fwd)} spins in behind — the through-ball is on!`);
  } else if (name === 'goal') {
    game.mode = 'goal';
    game.cup = { active: true, round: 2, state: 'in', lastResult: null };
    game.difficulty = 'hard';
    game.score = { blue: 3, red: 2 };
    game.timeLeft = 29;
    game.lastScorer = 'blue';
    game.goalTimer = 1.7;
    game.stats.blue = { shots: 8, onTarget: 5, passes: 21, passDone: 16, tackles: 6, saves: 3, through: 3, throughDone: 2 };
    game.stats.red = { shots: 7, onTarget: 3, passes: 17, passDone: 12, tackles: 5, saves: 2, through: 2, throughDone: 1 };
    game.stats.possession = { blue: 44, red: 35 };
    game.momentum = 0.6;
    placePlayer('blue-4', 1052, 436, -0.2);
    placePlayer('blue-3', 868, 322, 0.1);
    placePlayer('blue-1', 560, 300, 0.1);
    placePlayer('blue-2', 575, 495, -0.1);
    placePlayer('blue-0', 105, 392, 0);
    placePlayer('red-0', 1170, 432, Math.PI);
    placePlayer('red-1', 1028, 326, Math.PI);
    placePlayer('red-2', 1044, 522, Math.PI);
    placePlayer('red-3', 880, 470, Math.PI);
    placePlayer('red-4', 640, 330, Math.PI);
    const scorer = playerById('blue-4');
    scorer.goals = 2;
    scorer.shots = 4;
    scorer.kickTimer = 0.3;
    scorer.kickDir = -0.2;
    game.lastScorerPlayer = scorer;
    game.goldenGoal = true;
    game.ball.owner = null;
    game.ball.x = FIELD.right + 16;
    game.ball.y = FIELD.cy - 22;
    game.ball.vx = 0;
    game.ball.vy = 0;
    game.ball.shotOrigin = { x: scorer.x, y: scorer.y };
    // Instant replay of the winner: trajectory from #9's boot into
    // the far corner, shown on the pitch and in the replay panel.
    game.replay = {
      team: 'blue',
      scorerLabel: playerLabel(scorer),
      scorerId: scorer.id,
      fromX: scorer.x,
      fromY: scorer.y,
      toX: game.ball.x,
      toY: game.ball.y,
      chip: false,
      scoreLine: '3–2'
    };
    game.activeId = 'blue-4';
    game.netBulge = { side: 'right', t: 0.85 };
    spawnConfetti(FIELD.right - 25, FIELD.cy, 'blue');
    spawnConfetti(scorer.x, scorer.y - 10, 'blue');
    // Pre-step the celebration so the frozen frame catches the
    // confetti mid-burst instead of at the spawn point.
    for (let i = 0; i < 20; i++) updateParticles(1 / 60);
    commentary(`GOLDEN GOAL! ${playerLabel(scorer)} curls it into the corner! ${teamCode('blue')} 3–2 ${teamCode('red')} — World Final won!`);
  } else if (name === 'fulltime') {
    game.mode = 'fulltime';
    game.score = { blue: 3, red: 2 };
    game.timeLeft = 0;
    game.cup = { active: true, round: 2, state: 'won', lastResult: 'won' };
    game.stats.blue = { shots: 9, onTarget: 5, passes: 24, passDone: 19, tackles: 7, saves: 3, through: 4, throughDone: 3, fouls: 2 };
    game.stats.red = { shots: 7, onTarget: 3, passes: 19, passDone: 13, tackles: 5, saves: 2, through: 3, throughDone: 1, fouls: 3 };
    game.stats.possession = { blue: 68, red: 52 };
    const star = playerById('blue-4');
    star.goals = 2;
    star.shots = 4;
    star.tacklesWon = 1;
    const keeper = playerById('blue-0');
    keeper.saves = 3;
    placePlayer('blue-4', 760, 420, 0);
    placePlayer('red-4', 520, 340, Math.PI);
    commentary(`FULL TIME! ${teamName('blue')} lifts the Turbo Turf Cup!`);
  } else if (name === 'penalty') {
    // World Final shootout in the rain: Argentina's fifth kick has
    // just flown into the top corner past the diving keeper.
    // ARG leads 4–3 on penalties; France must score to stay alive.
    game.cup = { active: true, round: 2, state: 'in', lastResult: null };
    game.difficulty = 'hard';
    game.weather = 'rain';
    game.score = { blue: 2, red: 2 };
    game.timeLeft = 0;
    game.stats.blue = { shots: 8, onTarget: 5, passes: 21, passDone: 16, tackles: 6, saves: 3, through: 3, throughDone: 2, fouls: 2 };
    game.stats.red = { shots: 7, onTarget: 4, passes: 19, passDone: 13, tackles: 5, saves: 2, through: 2, throughDone: 1, fouls: 3 };
    game.stats.possession = { blue: 58, red: 62 };
    startShootout(true);
    const so = game.shootout;
    so.kicks = { blue: ['goal', 'goal', 'miss', 'goal', 'goal'], red: ['goal', 'save', 'goal', 'goal'] };
    so.turn = 'blue';
    so.phase = 'result';
    so.result = 'GOAL!';
    so.resultTeam = 'blue';
    so.timer = 1.5;
    so.ballTo = { x: FIELD.right + 10, y: GOAL.top + 16 };
    so.keeperToY = GOAL.bottom - 38;
    so.keeperFromY = FIELD.cy;
    const keeper = playerById('red-0');
    keeper.x = FIELD.right - 16;
    keeper.y = GOAL.bottom - 38;
    keeper.diveTimer = 0.5;
    keeper.diveDir = 1.15;
    keeper.saves = 2;
    const shooter = playerById('blue-4');
    shooter.x = PENALTY_SPOT.x - 26;
    shooter.y = PENALTY_SPOT.y + 14;
    shooter.face = 0;
    shooter.kickTimer = 0.32;
    shooter.kickDir = Math.atan2(GOAL.top + 16 - shooter.y, FIELD.right - shooter.x);
    shooter.goals = 2;
    game.ball.x = FIELD.right + 10;
    game.ball.y = GOAL.top + 16;
    game.ball.z = 10;
    game.ball.trail = [];
    for (let i = 12; i >= 1; i--) {
      const t = i / 12;
      game.ball.trail.push({
        x: lerp(game.ball.x, PENALTY_SPOT.x, t),
        y: lerp(game.ball.y, PENALTY_SPOT.y, t) - Math.sin(t * Math.PI) * 8,
        z: 10 * (1 - t),
        life: 0.22 - i * 0.014
      });
    }
    game.netBulge = { side: 'right', t: 0.8 };
    spawnConfetti(FIELD.right - 25, FIELD.cy, 'blue');
    for (let i = 0; i < 16; i++) updateParticles(1 / 60);
    commentary(`GOAL! ${teamCode('blue')} leads 4–3 on penalties — ${teamCode('red')} must score to stay alive!`);
  } else if (name === 'menu') {
    game.mode = 'menu';
    game.menuMode = 'cup';
    game.cup.active = true;
    game.difficulty = 'normal';
    game.weather = 'night';
  } else if (name === 'freekick') {
    game.mode = 'playing';
    game.difficulty = 'hard';
    game.score = { blue: 1, red: 1 };
    game.timeLeft = 64;
    game.stats.possession = { blue: 30, red: 26 };
    placePlayer('blue-4', 952, 318, 0);
    placePlayer('red-1', 1010, 300, Math.PI);
    placePlayer('red-2', 1036, 356, Math.PI);
    placePlayer('red-0', 1182, 392, Math.PI);
    setupFreeKick('blue', 952, 318, playerById('red-1'));
  }
  render();
}

function publicState() {
  return {
    mode: game.mode,
    score: { ...game.score },
    timeLeft: game.timeLeft,
    elapsed: game.elapsed,
    activeId: game.activeId,
    ownerId: game.ball.owner ? game.ball.owner.id : null,
    ball: { x: game.ball.x, y: game.ball.y, vx: game.ball.vx, vy: game.ball.vy, z: game.ball.z, through: game.ball.through, throughTarget: game.ball.throughTarget },
    saveBanner: game.saveBanner,
    replay: game.replay,
    lastThrough: game.lastThrough,
    players: game.players.map(p => ({ id: p.id, team: p.team, role: p.role, x: p.x, y: p.y, vx: p.vx, vy: p.vy, stamina: p.stamina, goals: p.goals, saves: p.saves, throughRun: p.throughRun })),
    stats: JSON.parse(JSON.stringify(game.stats)),
    difficulty: game.difficulty,
    formation: game.formationKey,
    cup: { ...game.cup },
    momentum: game.momentum,
    teams: { blue: teamCode('blue'), red: teamCode('red') },
    weather: game.weather,
    goldenGoal: game.goldenGoal,
    pressTimer: game.pressTimer,
    pressTeam: game.pressTeam,
    freekick: game.freekick ? { team: game.freekick.team, takerId: game.freekick.takerId, wallIds: [...game.wallIds] } : null,
    shootout: game.shootout ? {
      kicks: JSON.parse(JSON.stringify(game.shootout.kicks)),
      turn: game.shootout.turn,
      phase: game.shootout.phase,
      winner: game.shootout.winner,
      score: { blue: shootoutScore('blue'), red: shootoutScore('red') }
    } : null
  };
}

createPlayers();
resetPositions('blue');
game.mode = 'menu';
game.cup.active = game.menuMode === 'cup';

const params = new URLSearchParams(window.location.search);
if (params.get('demo') === '1') {
  setupScenario(params.get('scene') || 'kickoff');
  if (params.get('freeze') === '1') game.frozen = true;
}

window.__SOCCER__ = {
  game,
  input,
  startMatch,
  setupScenario,
  getState: publicState,
  step: dt => { update(dt); render(); },
  shoot: (charge = 0.75) => {
    const active = activePlayer();
    return active ? shootBall(active, angleTo(active, input.pointer), charge) : false;
  },
  pass: () => {
    const active = activePlayer();
    return active ? passBall(active, angleTo(active, input.pointer)) : false;
  },
  through: () => {
    const active = activePlayer();
    return active ? throughBall(active, angleTo(active, input.pointer)) : false;
  },
  throughPreview: () => {
    const active = activePlayer();
    if (!active) return null;
    const preview = throughPreview(active, angleTo(active, input.pointer));
    return preview ? { runnerId: preview.runner.id, lead: preview.lead, score: preview.score } : null;
  },
  tackle: () => {
    const active = activePlayer();
    return active ? attemptTackle(active) : false;
  },
  dash: () => tryDash(activePlayer()),
  seed: n => resetRng(n),
  setFormation: key => { game.formationKey = key; createPlayers(); resetPositions('blue'); },
  setCup: (active, round = 0) => { game.cup = { active, round, state: 'in', lastResult: null }; },
  setTimeLeft: seconds => { game.timeLeft = seconds; },
  forceGoal: team => onGoal(team),
  startShootout: forCup => startShootout(!!forCup),
  penaltyKick: () => playerPenaltyKick(),
  aiPenaltyKick: () => aiPenaltyKick(),
  setWeather: key => { game.weather = key; },
  setTeams: (b, r) => { game.teamBlueIdx = b; game.teamRedIdx = r; createPlayers(); resetPositions('blue'); },
  setMenuMode: mode => { game.menuMode = mode; game.cup.active = mode === 'cup'; },
  forceFoul: () => {
    const carrier = game.ball.owner || playerById('blue-4');
    const fouler = nearestPlayer(opponents(carrier.team), carrier);
    setupFreeKick(carrier.team, carrier.x, carrier.y, fouler);
  },
  finishMatch: () => finishMatch(),
  pickShotTarget: id => pickShotTarget(playerById(id))
};

let lastTime = performance.now();
function loop(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 0.033);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
