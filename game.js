const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const ui = {
  levelName: document.getElementById("levelName"),
  score: document.getElementById("score"),
  combo: document.getElementById("combo"),
  lives: document.getElementById("lives"),
  overlay: document.getElementById("overlay"),
  overlayKicker: document.getElementById("overlayKicker"),
  overlayTitle: document.getElementById("overlayTitle"),
  overlayText: document.getElementById("overlayText"),
  primaryAction: document.getElementById("primaryAction"),
  pauseButton: document.getElementById("pauseButton"),
  restartButton: document.getElementById("restartButton"),
  muteButton: document.getElementById("muteButton"),
  objective: document.getElementById("objective"),
  objectiveMeter: document.getElementById("objectiveMeter"),
  levelBadge: document.getElementById("levelBadge"),
  timer: document.getElementById("timer"),
  cores: document.getElementById("cores"),
  bestScore: document.getElementById("bestScore"),
  challengeList: document.getElementById("challengeList"),
  challengeCount: document.getElementById("challengeCount"),
  levelSelect: document.getElementById("levelSelect")
};

const COLS = 48;
const ROWS = 32;
const CELL = 20;
const STORAGE_KEY = "neonTrailProgress";

const levels = [
  {
    name: "Circuit Run",
    objective: "Collect 8 cores before time runs out.",
    time: 70,
    speed: 8,
    trail: 18,
    cores: 8,
    hazards: 8,
    drones: 0,
    walls: "corners",
    challenges: [
      { key: "combo6", text: "Build a 6x combo" },
      { key: "fast45", text: "Finish with 45 seconds left" },
      { key: "noHit", text: "Clear without losing a life" }
    ]
  },
  {
    name: "Pulse Gates",
    objective: "Collect 10 cores while gates narrow the route.",
    time: 75,
    speed: 8.8,
    trail: 22,
    cores: 10,
    hazards: 12,
    drones: 1,
    walls: "gates",
    challenges: [
      { key: "power2", text: "Use 2 powerups" },
      { key: "score1800", text: "Score 1,800 points" },
      { key: "noHit", text: "Clear without losing a life" }
    ]
  },
  {
    name: "Overdrive",
    objective: "Reach 2,300 points. Boost rewards are higher here.",
    time: 80,
    speed: 9.6,
    trail: 24,
    scoreGoal: 2300,
    cores: 11,
    hazards: 14,
    drones: 1,
    walls: "lanes",
    boostBonus: 1.6,
    challenges: [
      { key: "combo10", text: "Build a 10x combo" },
      { key: "core8", text: "Collect 8 cores" },
      { key: "fast30", text: "Finish with 30 seconds left" }
    ]
  },
  {
    name: "Blackout Maze",
    objective: "Collect 12 cores through low-visibility corridors.",
    time: 85,
    speed: 9.8,
    trail: 26,
    cores: 12,
    hazards: 16,
    drones: 2,
    walls: "maze",
    blackout: true,
    challenges: [
      { key: "score2800", text: "Score 2,800 points" },
      { key: "magnet1", text: "Use a magnet pickup" },
      { key: "noHit", text: "Clear without losing a life" }
    ]
  },
  {
    name: "Drone Swarm",
    objective: "Collect 14 cores while drones hunt the trail.",
    time: 90,
    speed: 10.5,
    trail: 28,
    cores: 14,
    hazards: 18,
    drones: 4,
    walls: "split",
    challenges: [
      { key: "combo12", text: "Build a 12x combo" },
      { key: "shieldBlock", text: "Block a crash with shield" },
      { key: "score3600", text: "Score 3,600 points" }
    ]
  },
  {
    name: "Neon Gauntlet",
    objective: "Collect 18 cores and score 5,000 points.",
    time: 100,
    speed: 11.2,
    trail: 32,
    cores: 18,
    scoreGoal: 5000,
    hazards: 24,
    drones: 5,
    walls: "gauntlet",
    blackout: true,
    challenges: [
      { key: "combo15", text: "Build a 15x combo" },
      { key: "fast25", text: "Finish with 25 seconds left" },
      { key: "noHit", text: "Clear without losing a life" }
    ]
  }
];

const colors = {
  player: "#19f6ff",
  trail: "#0bbad3",
  core: "#8dff70",
  hazard: "#ff4e64",
  wall: "#334158",
  drone: "#ff3df2",
  shield: "#19f6ff",
  boost: "#ffd166",
  magnet: "#ff3df2",
  slow: "#8dff70"
};

const state = {
  levelIndex: 0,
  unlocked: 1,
  best: 0,
  status: "ready",
  muted: false,
  score: 0,
  lives: 3,
  combo: 1,
  maxCombo: 1,
  cores: 0,
  timeLeft: 0,
  player: { x: 6, y: 16 },
  dir: { x: 1, y: 0 },
  nextDir: { x: 1, y: 0 },
  trail: [],
  walls: [],
  hazards: [],
  drones: [],
  pickups: [],
  particles: [],
  effects: {},
  moveAcc: 0,
  frameTime: 0,
  hits: 0,
  powerupsUsed: 0,
  shieldBlocks: 0,
  usedMagnet: false,
  challengeDone: new Set()
};

let audioContext = null;

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    state.unlocked = Math.max(1, Math.min(levels.length, data.unlocked || 1));
    state.best = Math.max(0, data.best || 0);
  } catch {
    state.unlocked = 1;
    state.best = 0;
  }
}

function saveProgress() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ unlocked: state.unlocked, best: state.best })
  );
}

function beep(type = "core") {
  if (state.muted) return;
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  const tones = {
    core: [620, 0.045],
    power: [360, 0.08],
    hit: [110, 0.12],
    win: [780, 0.16]
  };
  const [freq, length] = tones[type] || tones.core;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  osc.connect(gain).connect(audioContext.destination);
  osc.start(now);
  osc.stop(now + length);
}

function startLevel(index = state.levelIndex) {
  const level = levels[index];
  state.levelIndex = index;
  state.status = "ready";
  state.score = 0;
  state.lives = 3;
  state.combo = 1;
  state.maxCombo = 1;
  state.cores = 0;
  state.timeLeft = level.time;
  state.player = { x: 6, y: Math.floor(ROWS / 2) };
  state.dir = { x: 1, y: 0 };
  state.nextDir = { x: 1, y: 0 };
  state.trail = [];
  state.walls = buildWalls(level.walls);
  state.hazards = [];
  state.drones = [];
  state.pickups = [];
  state.particles = [];
  state.effects = {};
  state.moveAcc = 0;
  state.frameTime = performance.now();
  state.hits = 0;
  state.powerupsUsed = 0;
  state.shieldBlocks = 0;
  state.usedMagnet = false;
  state.challengeDone = new Set();

  seedHazards(level.hazards);
  seedDrones(level.drones);
  spawnPickup("core");
  spawnPickup(randomPowerup());
  if (index > 1) spawnPickup(randomPowerup());

  updateStaticUI();
  renderLevels();
  showOverlay("Ready", level.name, level.objective, "Start Run");
}

function beginRun() {
  if (state.status === "won") {
    const next = Math.min(state.levelIndex + 1, levels.length - 1);
    startLevel(next);
    return;
  }

  if (state.status === "lost") {
    startLevel(state.levelIndex);
    return;
  }

  state.status = "running";
  state.frameTime = performance.now();
  ui.overlay.hidden = true;
}

function showOverlay(kicker, title, text, buttonText) {
  ui.overlayKicker.textContent = kicker;
  ui.overlayTitle.textContent = title;
  ui.overlayText.textContent = text;
  ui.primaryAction.textContent = buttonText;
  ui.overlay.hidden = false;
}

function buildWalls(pattern) {
  const walls = new Set();
  const add = (x, y) => {
    if (x > 0 && x < COLS - 1 && y > 0 && y < ROWS - 1) walls.add(key(x, y));
  };

  for (let x = 0; x < COLS; x++) {
    walls.add(key(x, 0));
    walls.add(key(x, ROWS - 1));
  }
  for (let y = 0; y < ROWS; y++) {
    walls.add(key(0, y));
    walls.add(key(COLS - 1, y));
  }

  if (pattern === "corners") {
    for (let i = 3; i < 11; i++) {
      add(i, 5);
      add(COLS - i - 1, ROWS - 6);
      add(8, i);
      add(COLS - 9, ROWS - i - 1);
    }
  }

  if (pattern === "gates") {
    for (let y = 4; y < ROWS - 4; y++) {
      if (y < 13 || y > 18) add(17, y);
      if (y < 8 || y > 23) add(31, y);
    }
  }

  if (pattern === "lanes") {
    for (let x = 8; x < COLS - 8; x++) {
      if (x % 9 !== 0) {
        add(x, 9);
        add(x, 22);
      }
    }
  }

  if (pattern === "maze") {
    for (let x = 7; x < COLS - 7; x++) {
      if (x !== 16 && x !== 33) {
        add(x, 6);
        add(x, 25);
      }
    }
    for (let y = 8; y < ROWS - 8; y++) {
      if (y !== 14 && y !== 20) {
        add(12, y);
        add(24, y);
        add(36, y);
      }
    }
  }

  if (pattern === "split") {
    for (let y = 5; y < ROWS - 5; y++) {
      if (y % 6 !== 0) {
        add(15, y);
        add(32, y);
      }
    }
    for (let x = 16; x < 32; x++) {
      if (x % 7 !== 0) add(x, 16);
    }
  }

  if (pattern === "gauntlet") {
    for (let x = 5; x < COLS - 5; x++) {
      if (x % 8 !== 0) {
        add(x, 7);
        add(x, 15);
        add(x, 24);
      }
    }
    for (let y = 4; y < ROWS - 4; y++) {
      if (y % 9 !== 0) {
        add(10, y);
        add(23, y);
        add(37, y);
      }
    }
  }

  return walls;
}

function seedHazards(count) {
  for (let i = 0; i < count; i++) {
    const cell = freeCell();
    state.hazards.push({ ...cell, pulse: Math.random() * Math.PI * 2 });
  }
}

function seedDrones(count) {
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 }
  ];
  for (let i = 0; i < count; i++) {
    const cell = freeCell();
    state.drones.push({
      ...cell,
      dir: dirs[i % dirs.length],
      moveAcc: 0,
      speed: 3.1 + i * 0.35
    });
  }
}

function freeCell() {
  for (let attempts = 0; attempts < 500; attempts++) {
    const x = 2 + Math.floor(Math.random() * (COLS - 4));
    const y = 2 + Math.floor(Math.random() * (ROWS - 4));
    if (isFree(x, y)) return { x, y };
  }
  return { x: 3, y: 3 };
}

function isFree(x, y) {
  if (state.walls.has(key(x, y))) return false;
  if (state.trail.some((p) => p.x === x && p.y === y)) return false;
  if (state.player.x === x && state.player.y === y) return false;
  if (state.hazards.some((p) => p.x === x && p.y === y)) return false;
  if (state.drones.some((p) => p.x === x && p.y === y)) return false;
  if (state.pickups.some((p) => p.x === x && p.y === y)) return false;
  return true;
}

function randomPowerup() {
  return ["shield", "boost", "magnet", "slow"][Math.floor(Math.random() * 4)];
}

function spawnPickup(type) {
  const cell = freeCell();
  state.pickups.push({ ...cell, type, pulse: Math.random() * Math.PI * 2 });
}

function key(x, y) {
  return `${x},${y}`;
}

function setDirection(dir) {
  const next = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  }[dir];
  if (!next) return;
  if (state.dir.x + next.x === 0 && state.dir.y + next.y === 0) return;
  state.nextDir = next;
}

function tick(delta) {
  if (state.status !== "running") return;
  state.timeLeft -= delta;
  if (state.timeLeft <= 0) {
    lose("Time expired", "The grid shut down before the objective was complete.");
    return;
  }

  for (const name of Object.keys(state.effects)) {
    state.effects[name] -= delta;
    if (state.effects[name] <= 0) delete state.effects[name];
  }

  updateDrones(delta);
  attractCores(delta);

  const level = levels[state.levelIndex];
  const speed = level.speed * (state.effects.boost ? 1.28 : 1);
  state.moveAcc += delta * speed;
  while (state.moveAcc >= 1) {
    movePlayer();
    state.moveAcc -= 1;
  }

  updateParticles(delta);
  updateChallenges();
  if (isLevelComplete()) win();
}

function movePlayer() {
  const level = levels[state.levelIndex];
  state.dir = state.nextDir;
  const next = {
    x: state.player.x + state.dir.x,
    y: state.player.y + state.dir.y
  };

  const trailHit = state.trail.some((p) => p.x === next.x && p.y === next.y);
  const wallHit = state.walls.has(key(next.x, next.y));
  const hazardHit = state.hazards.some((p) => p.x === next.x && p.y === next.y);
  const droneHit = state.drones.some((p) => p.x === next.x && p.y === next.y);

  if (trailHit || wallHit || hazardHit || droneHit) {
    crash(next);
    return;
  }

  state.trail.unshift({ ...state.player });
  state.player = next;
  while (state.trail.length > level.trail) state.trail.pop();
  collectAt(next.x, next.y);
}

function crash(at) {
  burst(at.x, at.y, colors.hazard, 18);
  if (state.effects.shield) {
    delete state.effects.shield;
    state.shieldBlocks++;
    state.combo = 1;
    state.trail = state.trail.slice(0, Math.ceil(state.trail.length / 2));
    beep("hit");
    return;
  }

  state.lives--;
  state.hits++;
  state.combo = 1;
  beep("hit");

  if (state.lives <= 0) {
    lose("Run failed", "No lives remain. Restart the level and try a cleaner route.");
    return;
  }

  state.player = { x: 6, y: Math.floor(ROWS / 2) };
  state.dir = { x: 1, y: 0 };
  state.nextDir = { x: 1, y: 0 };
  state.trail = [];
}

function collectAt(x, y) {
  const index = state.pickups.findIndex((p) => p.x === x && p.y === y);
  if (index === -1) return;

  const pickup = state.pickups.splice(index, 1)[0];
  burst(x, y, colors[pickup.type] || colors.core, 12);

  if (pickup.type === "core") {
    const level = levels[state.levelIndex];
    const boostBonus = state.effects.boost ? level.boostBonus || 1.35 : 1;
    state.cores++;
    state.score += Math.round(100 * state.combo * boostBonus);
    state.combo++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    beep("core");
    spawnPickup("core");
    if (Math.random() < 0.34) spawnPickup(randomPowerup());
    return;
  }

  state.powerupsUsed++;
  if (pickup.type === "magnet") state.usedMagnet = true;
  const durations = { shield: 9, boost: 6, magnet: 7, slow: 7 };
  state.effects[pickup.type] = durations[pickup.type];
  state.score += 60;
  beep("power");
}

function updateDrones(delta) {
  const slow = state.effects.slow ? 0.48 : 1;
  for (const drone of state.drones) {
    drone.moveAcc += delta * drone.speed * slow;
    if (drone.moveAcc < 1) continue;
    drone.moveAcc = 0;

    const chase = Math.random() < 0.42;
    if (chase) {
      const dx = Math.sign(state.player.x - drone.x);
      const dy = Math.sign(state.player.y - drone.y);
      drone.dir = Math.abs(state.player.x - drone.x) > Math.abs(state.player.y - drone.y)
        ? { x: dx, y: 0 }
        : { x: 0, y: dy };
    }

    const next = { x: drone.x + drone.dir.x, y: drone.y + drone.dir.y };
    if (state.walls.has(key(next.x, next.y)) || state.hazards.some((p) => p.x === next.x && p.y === next.y)) {
      drone.dir = { x: -drone.dir.x, y: -drone.dir.y };
      continue;
    }
    drone.x = next.x;
    drone.y = next.y;
    if (drone.x === state.player.x && drone.y === state.player.y) crash(drone);
  }
}

function attractCores(delta) {
  if (!state.effects.magnet) return;
  for (const pickup of state.pickups) {
    if (pickup.type !== "core") continue;
    const dist = Math.abs(pickup.x - state.player.x) + Math.abs(pickup.y - state.player.y);
    if (dist > 7 || Math.random() > delta * 8) continue;
    pickup.x += Math.sign(state.player.x - pickup.x);
    pickup.y += Math.sign(state.player.y - pickup.y);
    if (pickup.x === state.player.x && pickup.y === state.player.y) {
      collectAt(pickup.x, pickup.y);
      break;
    }
  }
}

function isLevelComplete() {
  const level = levels[state.levelIndex];
  const coreDone = !level.cores || state.cores >= level.cores;
  const scoreDone = !level.scoreGoal || state.score >= level.scoreGoal;
  return coreDone && scoreDone;
}

function objectiveProgress() {
  const level = levels[state.levelIndex];
  const coreProgress = level.cores ? state.cores / level.cores : 1;
  const scoreProgress = level.scoreGoal ? state.score / level.scoreGoal : 1;
  return Math.max(0, Math.min(1, Math.min(coreProgress, scoreProgress)));
}

function win() {
  state.status = "won";
  state.best = Math.max(state.best, state.score);
  state.unlocked = Math.max(state.unlocked, Math.min(levels.length, state.levelIndex + 2));
  updateChallenges(true);
  saveProgress();
  renderLevels();
  beep("win");
  const nextText = state.levelIndex === levels.length - 1 ? "Play Again" : "Next Level";
  showOverlay("Level Complete", levels[state.levelIndex].name, `Score ${state.score}. Challenges complete: ${state.challengeDone.size}/3.`, nextText);
}

function lose(title, text) {
  state.status = "lost";
  state.best = Math.max(state.best, state.score);
  saveProgress();
  showOverlay("Try Again", title, text, "Restart Level");
}

function updateChallenges(force = false) {
  const level = levels[state.levelIndex];
  for (const challenge of level.challenges) {
    if (state.challengeDone.has(challenge.key)) continue;
    if (challengeMet(challenge.key) || (force && challenge.key === "noHit" && state.hits === 0)) {
      state.challengeDone.add(challenge.key);
    }
  }
}

function challengeMet(keyName) {
  if (keyName === "noHit") return state.status === "won" && state.hits === 0;
  if (keyName === "shieldBlock") return state.shieldBlocks >= 1;
  if (keyName === "magnet1") return state.usedMagnet;
  if (keyName === "power2") return state.powerupsUsed >= 2;
  if (keyName.startsWith("combo")) return state.maxCombo >= Number(keyName.replace("combo", ""));
  if (keyName.startsWith("core")) return state.cores >= Number(keyName.replace("core", ""));
  if (keyName.startsWith("score")) return state.score >= Number(keyName.replace("score", ""));
  if (keyName.startsWith("fast")) return state.status === "won" && state.timeLeft >= Number(keyName.replace("fast", ""));
  return false;
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x * CELL + CELL / 2,
      y: y * CELL + CELL / 2,
      vx: (Math.random() - 0.5) * 150,
      vy: (Math.random() - 0.5) * 150,
      life: 0.35 + Math.random() * 0.35,
      color
    });
  }
}

function updateParticles(delta) {
  for (const p of state.particles) {
    p.x += p.vx * delta;
    p.y += p.vy * delta;
    p.life -= delta;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function draw() {
  const level = levels[state.levelIndex];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground(level);
  drawCells(state.walls, colors.wall, 0.75);

  for (const hazard of state.hazards) {
    hazard.pulse += 0.05;
    drawDiamond(hazard.x, hazard.y, colors.hazard, 0.76 + Math.sin(hazard.pulse) * 0.14);
  }

  for (let i = state.trail.length - 1; i >= 0; i--) {
    const p = state.trail[i];
    const alpha = 0.2 + (1 - i / state.trail.length) * 0.55;
    drawCell(p.x, p.y, colors.trail, alpha);
  }

  for (const pickup of state.pickups) {
    pickup.pulse += 0.06;
    drawPickup(pickup);
  }

  for (const drone of state.drones) {
    drawDrone(drone);
  }

  drawPlayer();
  drawParticles();

  if (level.blackout) drawBlackout();
}

function drawBackground(level) {
  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = level.blackout ? "rgba(82, 104, 130, 0.09)" : "rgba(75, 100, 132, 0.17)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * CELL, 0);
    ctx.lineTo(x * CELL, ROWS * CELL);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL);
    ctx.lineTo(COLS * CELL, y * CELL);
    ctx.stroke();
  }
}

function drawCells(cells, color, alpha) {
  for (const cell of cells) {
    const [x, y] = cell.split(",").map(Number);
    drawCell(x, y, color, alpha);
  }
}

function drawCell(x, y, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.shadowBlur = 12;
  ctx.shadowColor = color;
  ctx.fillRect(x * CELL + 2, y * CELL + 2, CELL - 4, CELL - 4);
  ctx.restore();
}

function drawDiamond(x, y, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.shadowBlur = 16;
  ctx.shadowColor = color;
  ctx.translate(x * CELL + CELL / 2, y * CELL + CELL / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
}

function drawPickup(pickup) {
  const radius = 5 + Math.sin(pickup.pulse) * 1.5;
  const color = colors[pickup.type] || colors.core;
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowBlur = 18;
  ctx.shadowColor = color;
  ctx.beginPath();
  ctx.arc(pickup.x * CELL + CELL / 2, pickup.y * CELL + CELL / 2, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDrone(drone) {
  ctx.save();
  ctx.strokeStyle = colors.drone;
  ctx.lineWidth = 2;
  ctx.shadowBlur = 18;
  ctx.shadowColor = colors.drone;
  const cx = drone.x * CELL + CELL / 2;
  const cy = drone.y * CELL + CELL / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy);
  ctx.lineTo(cx + 5, cy);
  ctx.moveTo(cx, cy - 5);
  ctx.lineTo(cx, cy + 5);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer() {
  const color = state.effects.shield ? colors.shield : colors.player;
  drawCell(state.player.x, state.player.y, color, 1);
  if (state.effects.shield) {
    ctx.save();
    ctx.strokeStyle = colors.shield;
    ctx.shadowBlur = 18;
    ctx.shadowColor = colors.shield;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(state.player.x * CELL + CELL / 2, state.player.y * CELL + CELL / 2, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    ctx.restore();
  }
}

function drawBlackout() {
  const cx = state.player.x * CELL + CELL / 2;
  const cy = state.player.y * CELL + CELL / 2;
  const radius = 150;
  const gradient = ctx.createRadialGradient(cx, cy, 30, cx, cy, radius);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
  gradient.addColorStop(0.68, "rgba(0, 0, 0, 0.18)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.72)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function renderLevels() {
  ui.levelSelect.innerHTML = "";
  levels.forEach((level, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${index + 1}. ${level.name.split(" ")[0]}`;
    button.className = index === state.levelIndex ? "active" : "";
    if (index >= state.unlocked) {
      button.classList.add("locked");
      button.disabled = true;
    }
    button.addEventListener("click", () => startLevel(index));
    ui.levelSelect.appendChild(button);
  });
}

function updateStaticUI() {
  const level = levels[state.levelIndex];
  ui.levelName.textContent = `Level ${state.levelIndex + 1}: ${level.name}`;
  ui.objective.textContent = level.objective;
  ui.levelBadge.textContent = `${state.levelIndex + 1} / ${levels.length}`;
  ui.bestScore.textContent = state.best;
  ui.challengeList.innerHTML = "";
  for (const challenge of level.challenges) {
    const item = document.createElement("li");
    item.dataset.key = challenge.key;
    item.innerHTML = `<span class="challenge-dot"></span><span>${challenge.text}</span>`;
    ui.challengeList.appendChild(item);
  }
}

function updateDynamicUI() {
  ui.score.textContent = state.score;
  ui.combo.textContent = `${state.combo}x`;
  ui.lives.textContent = state.lives;
  ui.timer.textContent = Math.max(0, Math.ceil(state.timeLeft));
  ui.cores.textContent = state.cores;
  ui.bestScore.textContent = state.best;
  ui.objectiveMeter.style.width = `${objectiveProgress() * 100}%`;
  ui.pauseButton.textContent = state.status === "paused" ? "Resume" : "Pause";
  ui.muteButton.textContent = state.muted ? "Sound Off" : "Sound On";

  for (const item of ui.challengeList.querySelectorAll("li")) {
    item.classList.toggle("done", state.challengeDone.has(item.dataset.key));
  }
  ui.challengeCount.textContent = `${state.challengeDone.size} / 3`;
}

function loop(now) {
  const delta = Math.min(0.05, (now - state.frameTime) / 1000 || 0);
  state.frameTime = now;
  tick(delta);
  draw();
  updateDynamicUI();
  requestAnimationFrame(loop);
}

function togglePause() {
  if (state.status === "running") {
    state.status = "paused";
    showOverlay("Paused", levels[state.levelIndex].name, "Resume when you are ready to keep the run alive.", "Resume");
    return;
  }
  if (state.status === "paused") {
    state.status = "running";
    state.frameTime = performance.now();
    ui.overlay.hidden = true;
  }
}

window.addEventListener("keydown", (event) => {
  const dirs = {
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right"
  };
  if (dirs[event.code]) {
    event.preventDefault();
    setDirection(dirs[event.code]);
  }
  if (event.code === "Space") {
    event.preventDefault();
    if (state.status === "ready" || state.status === "won" || state.status === "lost") beginRun();
    else togglePause();
  }
});

document.querySelectorAll(".mobile-pad button").forEach((button) => {
  button.addEventListener("pointerdown", () => setDirection(button.dataset.dir));
});

ui.primaryAction.addEventListener("click", beginRun);
ui.pauseButton.addEventListener("click", togglePause);
ui.restartButton.addEventListener("click", () => startLevel(state.levelIndex));
ui.muteButton.addEventListener("click", () => {
  state.muted = !state.muted;
  updateDynamicUI();
});

loadProgress();
startLevel(0);
requestAnimationFrame(loop);
