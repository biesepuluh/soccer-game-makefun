'use strict';

/*
  Turbo Turf Soccer
  A complete offline five-a-side browser soccer game.
  Structure: configuration, utilities, audio, input, match state, AI,
  physics/actions, rendering, scenarios, and the main loop.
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

const DIFFICULTY = {
  easy:   { label: 'Easy',   redSpeed: 0.82, reaction: 0.78, steal: 0.46, shotError: 0.17, keeper: 0.82 },
  normal: { label: 'Normal', redSpeed: 1.00, reaction: 1.00, steal: 0.66, shotError: 0.095, keeper: 1.00 },
  hard:   { label: 'Hard',   redSpeed: 1.12, reaction: 1.22, steal: 0.83, shotError: 0.052, keeper: 1.13 }
};

const FORMATION = [
  { role: 'GK',  number: 1, x: 0.045, y: 0.50, speed: 232 },
  { role: 'DEF', number: 4, x: 0.225, y: 0.27, speed: 240 },
  { role: 'DEF', number: 5, x: 0.225, y: 0.73, speed: 240 },
  { role: 'MID', number: 8, x: 0.425, y: 0.50, speed: 252 },
  { role: 'FWD', number: 9, x: 0.605, y: 0.50, speed: 262 }
];

const MENU_BUTTONS = {
  start: { x: 490, y: 486, w: 300, h: 62 },
  easy: { x: 405, y: 398, w: 140, h: 44 },
  normal: { x: 570, y: 398, w: 140, h: 44 },
  hard: { x: 735, y: 398, w: 140, h: 44 }
};
const FULLTIME_BUTTON = { x: 490, y: 508, w: 300, h: 58 };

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
  timeLeft: MATCH_SECONDS,
  elapsed: 0,
  countdown: 0,
  goalTimer: 0,
  lastScorer: null,
  kickoffTeam: 'blue',
  score: { blue: 0, red: 0 },
  players: [],
  ball: { x: FIELD.cx, y: FIELD.cy, vx: 0, vy: 0, owner: null, intended: null, noCaptureUntil: 0, spin: 0 },
  activeId: null,
  charge: 0,
  charging: false,
  switchCooldown: 0,
  particles: [],
  shake: 0,
  frozen: false,
  stats: null,
  message: '',
  messageTimer: 0
};

function freshStats() {
  return {
    blue: { shots: 0, passes: 0, tackles: 0 },
    red: { shots: 0, passes: 0, tackles: 0 },
    possession: { blue: 0, red: 0 }
  };
}
game.stats = freshStats();

const speckles = Array.from({ length: 210 }, (_, i) => ({
  x: FIELD.x + ((i * 173) % FIELD.w),
  y: FIELD.y + ((i * 97) % FIELD.h),
  r: 0.8 + ((i * 37) % 10) / 8,
  a: 0.04 + ((i * 19) % 10) / 180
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

function createPlayers() {
  game.players = [];
  for (const team of ['blue', 'red']) {
    FORMATION.forEach((slot, i) => {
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
        stealCharge: 0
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
  }
  const taker = teammates(kickoffTeam).find(p => p.role === 'FWD');
  taker.x = FIELD.cx + (kickoffTeam === 'blue' ? -22 : 22);
  taker.y = FIELD.cy;
  taker.face = kickoffTeam === 'blue' ? 0 : Math.PI;
  // Kickoff fairness: the defending team starts in its own half, outside the centre circle.
  for (const p of game.players) {
    if (p.team !== kickoffTeam) {
      p.x = p.team === 'blue' ? Math.min(p.x, FIELD.cx - 48) : Math.max(p.x, FIELD.cx + 48);
    } else if (p.role === 'MID') {
      p.x = FIELD.cx + (kickoffTeam === 'blue' ? -58 : 58);
      p.y = FIELD.cy;
    }
  }
  game.ball.x = FIELD.cx;
  game.ball.y = FIELD.cy;
  game.ball.vx = 0;
  game.ball.vy = 0;
  game.ball.owner = taker;
  game.ball.intended = null;
  game.ball.noCaptureUntil = game.elapsed + 0.2;
  game.activeId = kickoffTeam === 'blue' ? taker.id : nearestPlayer(outfield('blue'), game.ball).id;
  game.charge = 0;
  game.charging = false;
  game.particles = [];
}

function startMatch() {
  AudioEngine.ensure();
  resetRng(20261208);
  game.score = { blue: 0, red: 0 };
  game.stats = freshStats();
  game.timeLeft = MATCH_SECONDS;
  game.elapsed = 0;
  game.lastScorer = null;
  resetPositions('blue');
  game.mode = 'countdown';
  game.countdown = 1.05;
  showMessage('Kick off!', 1.1);
  setStatus('Match started. Blue kicks off.');
}

function togglePause() {
  if (game.mode === 'paused') {
    game.mode = game.previousMode === 'paused' ? 'playing' : game.previousMode;
    setStatus('Match resumed.');
  } else if (['playing', 'countdown', 'goal'].includes(game.mode)) {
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
  const accel = p.stunTimer > 0 ? 520 : 1850;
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
  const ballNear = dist(p, game.ball) < 165 && !game.ball.owner;
  if (ballNear) return { x: game.ball.x, y: game.ball.y };
  return {
    x: own.x + dir * 34,
    y: clamp(FIELD.cy + (game.ball.y - FIELD.cy) * 0.58, GOAL.top + 18, GOAL.bottom - 18)
  };
}

function supportTarget(p) {
  const owner = game.ball.owner;
  if (!owner) return formationTarget(p);
  if (owner.team === p.team) {
    if (p.role === 'FWD') {
      const dir = p.team === 'blue' ? 1 : -1;
      return {
        x: clamp(owner.x + dir * 190, FIELD.x + 40, FIELD.right - 40),
        y: owner.y < FIELD.cy ? FIELD.y + 405 : FIELD.y + 155
      };
    }
    if (p.role === 'MID') {
      const dir = p.team === 'blue' ? 1 : -1;
      return {
        x: clamp(owner.x - dir * 95, FIELD.x + 35, FIELD.right - 35),
        y: clamp(owner.y + (owner.y < FIELD.cy ? 105 : -105), FIELD.y + 35, FIELD.bottom - 35)
      };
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
  const sprint = input.keys.has('shift');
  const hasBall = game.ball.owner === p;
  let maxSpeed = p.speed * (sprint ? 1.24 : 1) * (hasBall ? 0.94 : 1);
  if (p.slowTimer > 0) maxSpeed *= 0.55;
  if (p.stunTimer > 0) maxSpeed *= 0.35;
  accelerate(p, (ix / mag) * maxSpeed, (iy / mag) * maxSpeed, dt);
  if (hasBall) {
    p.face = angleLerp(p.face, angleTo(p, input.pointer), 0.42);
  } else if (ix === 0 && iy === 0) {
    p.face = angleLerp(p.face, angleTo(p, game.ball), 0.08);
  }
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

function releaseBall(p, angle, speed, intended = null, isShot = false) {
  const ball = game.ball;
  ball.owner = null;
  ball.intended = intended;
  ball.x = p.x + Math.cos(angle) * 23;
  ball.y = p.y + Math.sin(angle) * 23;
  ball.vx = Math.cos(angle) * speed + p.vx * 0.18;
  ball.vy = Math.sin(angle) * speed + p.vy * 0.18;
  ball.noCaptureUntil = game.elapsed + (isShot ? 0.20 : 0.16);
  p.kickCooldown = 0.22;
  spawnDust(ball.x, ball.y, isShot ? 7 : 4);
  AudioEngine.kick(isShot ? clamp(speed / 1000, 0.25, 1) : 0.35);
}

function passBall(p, aimAngle = null) {
  if (game.ball.owner !== p || p.kickCooldown > 0) return false;
  const receiver = choosePassReceiver(p, aimAngle);
  if (!receiver) return false;
  const tx = receiver.x + receiver.vx * 0.22;
  const ty = receiver.y + receiver.vy * 0.22;
  const angle = Math.atan2(ty - p.y, tx - p.x);
  const d = Math.hypot(tx - p.x, ty - p.y);
  releaseBall(p, angle, clamp(d * 1.85, 350, 660), receiver, false);
  game.stats[p.team].passes += 1;
  return true;
}

function shootBall(p, aimAngle, charge = 0.55) {
  if (game.ball.owner !== p || p.kickCooldown > 0) return false;
  const settings = DIFFICULTY[game.difficulty];
  const pressure = nearestPlayer(opponents(p.team), p);
  const pressureFactor = pressure && dist(pressure, p) < 70 ? 1.7 : 1;
  const error = p.team === 'red' ? settings.shotError : 0.035;
  const angle = aimAngle + (rand() - 0.5) * error * pressureFactor;
  releaseBall(p, angle, 540 + clamp(charge, 0, 1) * 440, null, true);
  game.stats[p.team].shots += 1;
  game.shake = Math.max(game.shake, 2.5 + charge * 2.5);
  return true;
}

function attemptTackle(defender, forceSuccess = false) {
  const carrier = game.ball.owner;
  if (!carrier || carrier.team === defender.team || defender.tackleCooldown > 0) return false;
  defender.tackleCooldown = 0.58;
  const d = dist(defender, carrier);
  const settings = DIFFICULTY[game.difficulty];
  const baseChance = defender.team === 'red' ? settings.steal : 0.72;
  const chance = clamp(baseChance + (38 - d) / 90, 0.12, 0.94);
  if (d <= 42 && (forceSuccess || rand() < chance)) {
    const angle = angleTo(defender, carrier);
    game.ball.owner = null;
    game.ball.intended = null;
    game.ball.x = carrier.x + Math.cos(angle) * 18;
    game.ball.y = carrier.y + Math.sin(angle) * 18;
    game.ball.vx = Math.cos(angle) * 285 + defender.vx * 0.35;
    game.ball.vy = Math.sin(angle) * 285 + defender.vy * 0.35;
    game.ball.noCaptureUntil = game.elapsed + 0.28;
    carrier.stunTimer = 0.34;
    game.stats[defender.team].tackles += 1;
    spawnDust(carrier.x, carrier.y, 6);
    AudioEngine.tackle();
    if (defender.team === 'blue') showMessage('Tackle won!', 0.8);
    return true;
  }
  defender.slowTimer = 0.42;
  return false;
}

function updateRedCarrier(p, dt) {
  const goal = attackGoal('red');
  const settings = DIFFICULTY[game.difficulty];
  p.decisionTimer -= dt;
  const nearestBlue = nearestPlayer(outfield('blue'), p);
  const pressure = nearestBlue ? dist(nearestBlue, p) : 999;
  const goalDist = dist(p, goal);
  if (p.decisionTimer <= 0) {
    p.decisionTimer = 0.34 / settings.reaction;
    if (goalDist < 385 && Math.abs(p.y - FIELD.cy) < 210) {
      const cornerY = FIELD.cy + (rand() < 0.5 ? -56 : 56);
      shootBall(p, Math.atan2(cornerY - p.y, goal.x - p.x), 0.55 + rand() * 0.35);
      return;
    }
    if (pressure < 82) {
      const receiver = choosePassReceiver(p, angleTo(p, goal));
      if (receiver && dist(receiver, nearestPlayer(outfield('blue'), receiver) || receiver) > 62) {
        passBall(p, angleTo(p, goal));
        return;
      }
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
        passBall(p, angleTo(p, attackGoal(p.team)));
        p.decisionTimer = 0.8;
      }
      return;
    }
    const target = keeperTarget(p);
    moveToward(p, target, maxSpeed * (p.team === 'red' ? settings.keeper : 1), dt, 10);
    p.face = angleLerp(p.face, angleTo(p, ball), 0.25);
    return;
  }

  if (owner === p && p.team === 'red') {
    updateRedCarrier(p, dt);
    return;
  }

  let target = formationTarget(p);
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
  game.ball.owner = p;
  game.ball.intended = null;
  game.ball.vx = p.vx;
  game.ball.vy = p.vy;
  p.stealCharge = 0;
  if (p.role === 'GK') p.decisionTimer = 0.7;
  if (p.team === 'blue') game.activeId = p.id;
}

function deflectByKeeper(p) {
  const ball = game.ball;
  const angle = angleTo(p, ball) + (rand() - 0.5) * 0.55;
  const speed = Math.max(260, length(ball.vx, ball.vy) * 0.52);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.noCaptureUntil = game.elapsed + 0.24;
  spawnDust(ball.x, ball.y, 5);
  AudioEngine.bounce();
  showMessage(p.team === 'blue' ? 'Saved!' : 'Keeper save!', 0.8);
}

function updateBall(dt) {
  const ball = game.ball;
  if (ball.owner) {
    const owner = ball.owner;
    game.stats.possession[owner.team] += dt;
    ball.x = owner.x + Math.cos(owner.face) * 22;
    ball.y = owner.y + Math.sin(owner.face) * 22;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.spin += length(owner.vx, owner.vy) * dt * 0.045;
    const dribbleInMouth = ball.y > GOAL.top + BALL_R * 0.35 && ball.y < GOAL.bottom - BALL_R * 0.35;
    if (ball.x < FIELD.x - 3 && dribbleInMouth) { onGoal('red'); return; }
    if (ball.x > FIELD.right + 3 && dribbleInMouth) { onGoal('blue'); return; }
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const friction = Math.exp(-0.92 * dt);
  ball.vx *= friction;
  ball.vy *= friction;
  ball.spin += length(ball.vx, ball.vy) * dt * 0.055;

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

  if (game.elapsed < ball.noCaptureUntil) return;
  const speed = length(ball.vx, ball.vy);
  const sorted = game.players.slice().sort((a, b) => dist(a, ball) - dist(b, ball));
  for (const p of sorted) {
    const d = dist(p, ball);
    const intendedBonus = ball.intended && ball.intended.id === p.id ? 190 : 0;
    const captureLimit = (p.role === 'GK' ? 560 : 435) + intendedBonus;
    if (p.role === 'GK' && d < 36 && speed > captureLimit) {
      deflectByKeeper(p);
      return;
    }
    if (d < p.radius + BALL_R + 5 && speed <= captureLimit) {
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
  const colors = team === 'blue' ? ['#4da3ff', '#ffffff', '#ffd84d', '#7ee787'] : ['#ff5a5a', '#ffffff', '#ffd84d', '#ffb86b'];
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
  game.mode = 'goal';
  game.goalTimer = 2.35;
  game.ball.owner = null;
  game.ball.vx *= 0.12;
  game.ball.vy *= 0.12;
  game.shake = 9;
  spawnConfetti(team === 'blue' ? FIELD.right - 18 : FIELD.x + 18, FIELD.cy, team);
  AudioEngine.goal();
  setStatus(`${team === 'blue' ? 'Blue' : 'Red'} scored. Score Blue ${game.score.blue}, Red ${game.score.red}.`);
}

function finishMatch() {
  game.mode = 'fulltime';
  game.timeLeft = 0;
  game.charging = false;
  AudioEngine.whistle(true);
  const result = game.score.blue > game.score.red ? 'Blue wins' : game.score.red > game.score.blue ? 'Red wins' : 'Draw';
  setStatus(`Full time. ${result}. Blue ${game.score.blue}, Red ${game.score.red}.`);
}

function update(dt) {
  if (game.frozen) return;
  game.elapsed += dt;
  game.shake = Math.max(0, game.shake - dt * 18);
  game.switchCooldown = Math.max(0, game.switchCooldown - dt);
  if (game.messageTimer > 0) game.messageTimer -= dt;
  updateParticles(dt);

  for (const p of game.players) {
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.slowTimer = Math.max(0, p.slowTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
  }

  if (game.mode === 'menu' || game.mode === 'paused' || game.mode === 'fulltime') {
    for (const p of game.players) p.runPhase += dt * 2.2;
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
      if (game.timeLeft <= 0) finishMatch();
      else {
        resetPositions(game.lastScorer === 'blue' ? 'red' : 'blue');
        game.mode = 'countdown';
        game.countdown = 0.85;
      }
    }
    return;
  }
  if (game.mode !== 'playing') return;

  game.timeLeft -= dt;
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

function drawField() {
  ctx.fillStyle = '#0d2b18';
  ctx.fillRect(0, 0, W, H);
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 ? '#2f9448' : '#27853f';
    ctx.fillRect(FIELD.x + (FIELD.w / bands) * i, FIELD.y, FIELD.w / bands + 1, FIELD.h);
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
}

function drawGoal(x, side) {
  ctx.fillStyle = 'rgba(240,248,255,0.18)';
  ctx.fillRect(x, GOAL.top, GOAL.depth, GOAL.h);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(x + i * 6, GOAL.top); ctx.lineTo(x + i * 6, GOAL.bottom); ctx.stroke();
  }
  for (let i = 1; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(x, GOAL.top + i * (GOAL.h / 8)); ctx.lineTo(x + GOAL.depth, GOAL.top + i * (GOAL.h / 8)); ctx.stroke();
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
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 13, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActive) {
    ctx.strokeStyle = `rgba(255,216,77,${0.72 + Math.sin(game.elapsed * 7) * 0.18})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.3, 24, 0, Math.PI * 2); ctx.stroke();
  }

  const perp = p.face + Math.PI / 2;
  const stride = Math.sin(p.runPhase) * clamp(speed / 240, 0, 1) * 7;
  ctx.fillStyle = '#17202a';
  for (const side of [-1, 1]) {
    const fx = p.x + Math.cos(perp) * 8 * side + Math.cos(p.face) * stride * side;
    const fy = p.y + Math.sin(perp) * 8 * side + Math.sin(p.face) * stride * side + 8;
    ctx.beginPath(); ctx.arc(fx, fy, 4.2, 0, Math.PI * 2); ctx.fill();
  }

  const jersey = p.team === 'blue' ? '#2477ff' : '#ef3f45';
  const trim = p.team === 'blue' ? '#bfe0ff' : '#ffd0d0';
  ctx.fillStyle = jersey;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.35, PLAYER_R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.35, PLAYER_R - 4, p.face - 0.75, p.face + 0.75); ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(p.x + Math.cos(p.face) * 7, p.y + Math.sin(p.face) * 7 + bob * 0.35, 5.2, 0, Math.PI * 2); ctx.fill();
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
}

function drawBall() {
  const b = game.ball;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 7, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1b2633';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b2633';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 5.2, b.y + Math.sin(a) * 5.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2); ctx.fill();
}

function drawAim() {
  const owner = game.ball.owner;
  if (!owner || owner.team !== 'blue' || game.mode !== 'playing') return;
  const angle = angleTo(owner, input.pointer);
  const lenAim = 82 + game.charge * 105;
  const x2 = game.ball.x + Math.cos(angle) * lenAim;
  const y2 = game.ball.y + Math.sin(angle) * lenAim;
  ctx.strokeStyle = game.charging ? 'rgba(255,216,77,0.95)' : 'rgba(255,255,255,0.55)';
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
    drawRoundedRect(owner.x - 32, owner.y - 40, 64 * game.charge, 5, 3, game.charge > 0.82 ? '#ff5a5a' : '#ffd84d');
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

function drawHUD() {
  drawRoundedRect(18, 12, W - 36, 68, 16, 'rgba(5,18,28,0.86)', 'rgba(255,255,255,0.16)', 1);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TURBO TURF SOCCER', 640, 23);

  ctx.fillStyle = '#4da3ff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('BLUE', 456, 50);
  drawRoundedRect(468, 28, 56, 42, 9, '#2477ff');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.fillText(String(game.score.blue), 496, 50);

  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText(formatTime(game.timeLeft), 640, 50);

  drawRoundedRect(724, 28, 56, 42, 9, '#ef3f45');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.fillText(String(game.score.red), 752, 50);
  ctx.fillStyle = '#ff7b7b';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RED', 792, 50);

  ctx.textAlign = 'left';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(`Shots ${game.stats.blue.shots}–${game.stats.red.shots}`, 38, 50);
  ctx.textAlign = 'right';
  ctx.fillText(`${DIFFICULTY[game.difficulty].label}${AudioEngine.muted ? ' · Muted' : ''}`, W - 38, 50);

  if (game.messageTimer > 0 && game.message) {
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(game.message).width + 34;
    drawRoundedRect(640 - w / 2, 86, w, 34, 17, 'rgba(5,18,28,0.78)');
    ctx.fillStyle = '#ffd84d';
    ctx.fillText(game.message, 640, 103);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / Arrows move · Mouse aim · Hold Click or Space shoot · E / Right-click pass · Q switch · Shift sprint · P pause', 640, 692);
}

function drawButton(rect, label, selected = false, primary = false) {
  drawRoundedRect(rect.x, rect.y, rect.w, rect.h, 13, primary ? '#ffd84d' : selected ? '#2477ff' : 'rgba(255,255,255,0.12)', selected || primary ? '#ffffff' : 'rgba(255,255,255,0.35)', selected ? 3 : 1);
  ctx.fillStyle = primary ? '#17202a' : '#ffffff';
  ctx.font = primary ? '900 24px system-ui, sans-serif' : '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

function drawMenu() {
  ctx.fillStyle = 'rgba(3,12,8,0.58)';
  ctx.fillRect(0, 0, W, H);
  drawRoundedRect(300, 126, 680, 492, 28, 'rgba(5,24,18,0.92)', 'rgba(255,255,255,0.22)', 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd84d';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('TURBO TURF', 640, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('SOCCER', 640, 240);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.fillText('Five-a-side arcade football. Beat the red AI before the clock runs out.', 640, 286);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('Move: WASD / Arrows   ·   Aim: Mouse   ·   Shoot: Hold Click / Space', 640, 326);
  ctx.fillText('Pass: E / Right-click   ·   Switch: Q   ·   Sprint: Shift   ·   Tackle: Click', 640, 352);
  drawButton(MENU_BUTTONS.easy, 'Easy', game.difficulty === 'easy');
  drawButton(MENU_BUTTONS.normal, 'Normal', game.difficulty === 'normal');
  drawButton(MENU_BUTTONS.hard, 'Hard', game.difficulty === 'hard');
  drawButton(MENU_BUTTONS.start, 'KICK OFF', false, true);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillText('Press Enter to start · M toggles sound', 640, 578);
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

function drawFulltime() {
  ctx.fillStyle = 'rgba(3,12,8,0.62)';
  ctx.fillRect(0, 0, W, H);
  drawRoundedRect(330, 150, 620, 440, 28, 'rgba(5,24,18,0.94)', 'rgba(255,255,255,0.22)', 2);
  const winner = game.score.blue > game.score.red ? 'BLUE WINS!' : game.score.red > game.score.blue ? 'RED WINS' : 'DRAW';
  const color = game.score.blue > game.score.red ? '#4da3ff' : game.score.red > game.score.blue ? '#ff7b7b' : '#ffd84d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(winner, 640, 222);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.fillText(`${game.score.blue} – ${game.score.red}`, 640, 302);
  const totalPossession = Math.max(0.001, game.stats.possession.blue + game.stats.possession.red);
  const bluePossession = Math.round((game.stats.possession.blue / totalPossession) * 100);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillText(`Shots  Blue ${game.stats.blue.shots} · Red ${game.stats.red.shots}`, 640, 378);
  ctx.fillText(`Passes  Blue ${game.stats.blue.passes} · Red ${game.stats.red.passes}`, 640, 410);
  ctx.fillText(`Possession  Blue ${bluePossession}% · Red ${100 - bluePossession}%`, 640, 442);
  drawButton(FULLTIME_BUTTON, 'PLAY AGAIN', false, true);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillText('Press Enter or R to restart', 640, 578);
}

function render() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((rand() - 0.5) * game.shake, (rand() - 0.5) * game.shake);
  }
  drawField();
  drawAim();
  const sorted = game.players.slice().sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(p);
  drawBall();
  drawParticles();
  ctx.restore();
  drawHUD();
  if (game.mode === 'menu') drawMenu();
  if (game.mode === 'countdown') drawCenterBanner(String(Math.max(1, Math.ceil(game.countdown))), game.kickoffTeam === 'blue' ? 'Blue kickoff' : 'Red kickoff');
  if (game.mode === 'goal') drawCenterBanner('GOAL!', `${game.lastScorer === 'blue' ? 'Blue' : 'Red'} scores · ${game.score.blue}–${game.score.red}`, game.lastScorer === 'blue' ? '#4da3ff' : '#ff7b7b');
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
    if (pointInRect(point, MENU_BUTTONS.easy)) game.difficulty = 'easy';
    else if (pointInRect(point, MENU_BUTTONS.normal)) game.difficulty = 'normal';
    else if (pointInRect(point, MENU_BUTTONS.hard)) game.difficulty = 'hard';
    else if (pointInRect(point, MENU_BUTTONS.start)) startMatch();
    return;
  }
  if (game.mode === 'fulltime') {
    if (pointInRect(point, FULLTIME_BUTTON)) startMatch();
    return;
  }
  if (event.button === 2) {
    const active = activePlayer();
    if (active) passBall(active, angleTo(active, point));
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
  if (key === 'p' || key === 'escape') { togglePause(); return; }
  if (key === 'm') { AudioEngine.muted = !AudioEngine.muted; showMessage(AudioEngine.muted ? 'Sound off' : 'Sound on', 0.9); return; }
  if ((key === 'q' || key === 'tab') && game.mode === 'playing') { switchActive(); return; }
  if (key === 'e' && game.mode === 'playing') {
    const active = activePlayer();
    if (active) passBall(active, angleTo(active, input.pointer));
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
  game.score = { blue: 0, red: 0 };
  game.stats = freshStats();
  game.elapsed = 0;
  game.timeLeft = MATCH_SECONDS;
  game.frozen = false;
  resetPositions('blue');
  if (name === 'kickoff') {
    game.mode = 'playing';
    game.timeLeft = 120;
    input.pointer = { x: FIELD.right, y: FIELD.cy, down: false };
  } else if (name === 'attack') {
    game.mode = 'playing';
    game.score = { blue: 1, red: 1 };
    game.timeLeft = 72;
    game.stats.blue.shots = 3;
    game.stats.red.shots = 2;
    game.stats.possession = { blue: 31, red: 17 };
    placePlayer('blue-4', 948, 448, -0.18);
    placePlayer('blue-3', 812, 318, 0.15);
    placePlayer('blue-1', 520, 292, 0.1);
    placePlayer('blue-2', 535, 500, -0.1);
    placePlayer('blue-0', 105, 392, 0);
    placePlayer('red-1', 1038, 344, Math.PI + 0.25);
    placePlayer('red-2', 1058, 512, Math.PI - 0.2);
    placePlayer('red-3', 900, 250, Math.PI);
    placePlayer('red-4', 760, 520, Math.PI);
    placePlayer('red-0', 1180, 398, Math.PI);
    const fwd = playerById('blue-4');
    game.ball.owner = fwd;
    game.ball.x = fwd.x + 22;
    game.ball.y = fwd.y - 4;
    game.activeId = fwd.id;
    input.pointer = { x: FIELD.right, y: FIELD.cy - 34, down: true };
    game.charging = true;
    input.chargeHeld = true;
    game.charge = 0.64;
    spawnDust(930, 455, 5);
  } else if (name === 'goal') {
    game.mode = 'goal';
    game.score = { blue: 2, red: 1 };
    game.timeLeft = 48;
    game.lastScorer = 'blue';
    game.goalTimer = 2;
    game.stats.blue.shots = 5;
    game.stats.red.shots = 3;
    placePlayer('blue-4', 1055, 438, -0.2);
    placePlayer('blue-3', 870, 330, 0.1);
    placePlayer('red-0', 1172, 430, Math.PI);
    placePlayer('red-1', 1030, 330, Math.PI);
    placePlayer('red-2', 1045, 520, Math.PI);
    game.ball.owner = null;
    game.ball.x = FIELD.right + 17;
    game.ball.y = FIELD.cy - 24;
    game.ball.vx = 0;
    game.ball.vy = 0;
    game.activeId = 'blue-4';
    spawnConfetti(FIELD.right - 25, FIELD.cy, 'blue');
  } else if (name === 'fulltime') {
    game.mode = 'fulltime';
    game.score = { blue: 3, red: 2 };
    game.timeLeft = 0;
    game.stats.blue = { shots: 8, passes: 21, tackles: 6 };
    game.stats.red = { shots: 6, passes: 17, tackles: 5 };
    game.stats.possession = { blue: 66, red: 54 };
    placePlayer('blue-4', 760, 420, 0);
    placePlayer('red-4', 520, 340, Math.PI);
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
    ball: { x: game.ball.x, y: game.ball.y, vx: game.ball.vx, vy: game.ball.vy },
    players: game.players.map(p => ({ id: p.id, team: p.team, role: p.role, x: p.x, y: p.y, vx: p.vx, vy: p.vy })),
    stats: JSON.parse(JSON.stringify(game.stats)),
    difficulty: game.difficulty
  };
}

createPlayers();
resetPositions('blue');
game.mode = 'menu';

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
  shoot: () => {
    const active = activePlayer();
    return active ? shootBall(active, angleTo(active, input.pointer), 0.75) : false;
  },
  pass: () => {
    const active = activePlayer();
    return active ? passBall(active, angleTo(active, input.pointer)) : false;
  },
  tackle: () => {
    const active = activePlayer();
    return active ? attemptTackle(active) : false;
  },
  setTimeLeft: seconds => { game.timeLeft = seconds; },
  forceGoal: team => onGoal(team)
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
