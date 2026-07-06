const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const roundValue = document.getElementById("roundValue");
const ballValue = document.getElementById("ballValue");
const scoreValue = document.getElementById("scoreValue");
const message = document.getElementById("message");
const restartButton = document.getElementById("restartButton");
const speedButton = document.getElementById("speedButton");

const COLS = 7;
const WIDTH = 375;
const HEIGHT = 812;
const CELL = WIDTH / COLS;
const ROWS = Math.ceil(HEIGHT / CELL);
const FLOOR_Y = HEIGHT - 142;
const PLAYFIELD_TOP = 34;
const FLOWERBED_WIDTH = 26;
const LANE_LEFT = FLOWERBED_WIDTH;
const LANE_RIGHT = WIDTH - FLOWERBED_WIDTH;
const FAR_GAP_WIDTH = CELL * 1.55;
const BALL_RADIUS = 7;
const BALL_SPEED = 8.8;
const LAUNCH_GAP = 95;
const MIN_AIM_LENGTH = 28;
const HARD_BRICK_INTERVAL = 5;
const INITIAL_BALLS = 3;
const PICKUP_CHANCE = 0.28;
const GENERATION_ROWS = 3;
const AUTO_RUSH_DELAY = 3000;
const STUCK_BALL_DELAY = 30000;
const ENCOURAGE_INTERVAL = 10;
const FIREWORK_DURATION = 1900;
const SPRITE_ALPHA_HIT_THRESHOLD = 28;
const HIT_COOLDOWN_FRAMES = 2;
const HIT_ANGLE_NUDGE = 0.045;
const REPEAT_HIT_EXTRA_NUDGE = 0.018;
const STUCK_HIT_NUDGE_MULTIPLIER = 2.4;
const STUCK_STEER_STRENGTH = 0.28;
const EMPTY_BOUNCE_DELAY = 8000;
const FLOWERBED_STEER_AFTER = 4;
const FLOWERBED_STEER_STRENGTH = 0.16;
const PLACEMENT_GAP = CELL * 0.48;
const STAGGER_OFFSET = CELL * 0.18;
const SPAWN_SLIDE_SPEED = 0.12;

const encouragements = [
  ["道路越来越顺了", "继续清理，城市正在恢复秩序"],
  ["节奏很稳", "保持这个角度，下一波也能拿下"],
  ["清障队状态在线", "再坚持几回合就能刷新记录"],
  ["干得漂亮", "路面越干净，连击越舒服"],
];

const palette = {
  bg: "#505962",
  road: "#535c64",
  roadDark: "#3f474f",
  curb: "#cfd4cf",
  sidewalk: "#9aa095",
  ink: "#273448",
  muted: "#7d8789",
  blue: "#1687ed",
  blueDeep: "#0667c8",
  sky: "#5fc4ff",
  paper: "#ffffff",
  paperEdge: "#dbe3ec",
  red: "#b85b5e",
  orange: "#e85b17",
  cone: "#e85b17",
  coneDark: "#a73809",
  box: "#c4883e",
  boxDark: "#8e5a22",
  banana: "#f4c35a",
  leaf: "#69a33e",
  leafDark: "#315327",
  gold: "#ffd44a",
};

const state = {
  round: 0,
  score: 0,
  totalBalls: INITIAL_BALLS,
  baseX: WIDTH / 2,
  baseY: FLOOR_Y,
  bricks: [],
  pickups: [],
  balls: [],
  waitingBalls: 0,
  launchTimer: 0,
  launchVelocity: { x: 0, y: 0 },
  running: false,
  gameOver: false,
  aimTarget: { x: WIDTH / 2, y: FLOOR_Y - CELL * 2.6 },
  nextRoundBonusBalls: 0,
  nextRoundPower: false,
  powerThisRound: false,
  speedMultiplier: 1,
  autoRush: false,
  holdBoost: false,
  runElapsed: 0,
  clearCelebrationUntil: 0,
  fireworks: [],
  lastTime: 0,
  lastHud: { round: null, balls: null, score: null },
};

let messageTimer = 0;
let brickIdSeed = 0;

const obstacleAssetPaths = {
  cone: "./assets/figma/obstacle-cone.png",
  box: "./assets/figma/obstacle-box.png",
  trashBag: "./assets/figma/obstacle-bag2.png",
  banana: "./assets/figma/obstacle-trash-bag.png",
  bottle: "./assets/figma/obstacle-bottle.png",
  paperBall: "./assets/figma/obstacle-banana.png",
  carton: "./assets/figma/obstacle-box.png",
  leaf: "./assets/figma/obstacle-paper.png",
  can: "./assets/figma/obstacle-bottle.png",
  paper: "./assets/figma/obstacle-paper.png",
};

const sceneAssetPaths = {
  road: "./assets/figma/road-bg.png",
  vehicle: "./assets/figma/cleaner-vehicle.png",
};

const obstacleImages = Object.fromEntries(
  Object.entries(obstacleAssetPaths).map(([name, src]) => {
    const image = new Image();
    image.decoding = "async";
    image.addEventListener("load", () => warmAssetMask(name), { once: true });
    image.src = src;
    return [name, image];
  }),
);

const sceneImages = Object.fromEntries(
  Object.entries(sceneAssetPaths).map(([name, src]) => {
    const image = new Image();
    image.src = src;
    return [name, image];
  }),
);

const assetMasks = new Map();

function randomItem(items) {
  return items[randInt(0, items.length - 1)];
}

function obstacleAssetFor(variant, kind) {
  if (kind === "hard") return randomItem(["cone", "trashBag"]);
  if (variant.gridW > 1 || variant.gridH > 1) return randomItem(["box", "carton"]);
  if (variant.shape === "triangle") return randomItem(["banana", "leaf"]);
  if (variant.shape === "circle") return randomItem(["bottle", "can", "paperBall"]);
  return randomItem(["box", "paperBall", "trashBag", "can"]);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randInt(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function brickFootprints(round) {
  const shapes = [
    { gridW: 1, gridH: 1, shape: "rect" },
    { gridW: 1, gridH: 1, shape: "round" },
    { gridW: 1, gridH: 1, shape: "circle" },
    { gridW: 1, gridH: 1, shape: "triangle" },
    { gridW: 2, gridH: 1, shape: "round" },
    { gridW: 1, gridH: 2, shape: "round" },
  ];
  if (round >= 8) shapes.push({ gridW: 2, gridH: 1, shape: "rect" });
  if (round >= 12) shapes.push({ gridW: 2, gridH: 2, shape: "round" });
  if (round >= 16) shapes.push({ gridW: 3, gridH: 1, shape: "rect" });
  return shapes;
}

function makeOccupancy() {
  const occupied = Array.from({ length: GENERATION_ROWS }, () => Array(COLS).fill(false));
  occupied.rects = [];
  return occupied;
}

function canPlace(occupied, col, row, gridW, gridH) {
  if (col < 0 || row < 0 || col + gridW > COLS || row + gridH > occupied.length) return false;
  for (let y = row; y < row + gridH; y += 1) {
    for (let x = col; x < col + gridW; x += 1) {
      if (occupied[y][x]) return false;
    }
  }
  return true;
}

function reserveCells(occupied, col, row, gridW, gridH) {
  for (let y = row; y < row + gridH; y += 1) {
    for (let x = col; x < col + gridW; x += 1) {
      if (occupied[y] && x >= 0 && x < COLS) occupied[y][x] = true;
    }
  }
}

function reserveExistingTopCells(occupied) {
  for (const brick of state.bricks) {
    const startRow = Math.max(0, brick.row);
    const endRow = Math.min(occupied.length, brick.row + (brick.gridH ?? 1));
    for (let row = startRow; row < endRow; row += 1) {
      reserveCells(occupied, brick.col, row, brick.gridW ?? 1, 1);
    }
    if (brick.row < occupied.length) {
      occupied.rects.push({ x: brick.x, y: brick.y, w: brick.w, h: brick.h });
    }
  }
  for (const pickup of state.pickups) {
    if (pickup.row >= 0 && pickup.row < occupied.length) {
      reserveCells(occupied, pickup.col, pickup.row, 1, 1);
    }
  }
}

function hasPlacementGap(occupied, rect, gap = PLACEMENT_GAP) {
  return !occupied.rects.some((other) => (
    rect.x < other.x + other.w + gap &&
    rect.x + rect.w + gap > other.x &&
    rect.y < other.y + other.h + gap &&
    rect.y + rect.h + gap > other.y
  ));
}

function reservePlacementRect(occupied, rect) {
  occupied.rects.push(rect);
}

function placeBrick(occupied, options = {}) {
  const variants = shuffled(brickFootprints(state.round));
  for (const variant of variants) {
    if (options.kind === "hard" && variant.gridW * variant.gridH > 2 && state.round < 14) continue;
    const cells = [];
    for (let row = 0; row <= occupied.length - variant.gridH; row += 1) {
      for (let col = 1; col <= COLS - variant.gridW - 1; col += 1) {
        cells.push({ col, row });
      }
    }
    for (const cell of shuffled(cells)) {
      if (!canPlace(occupied, cell.col, cell.row, variant.gridW, variant.gridH)) continue;
      const pad = options.kind === "hard" ? 8 : variant.shape === "circle" || variant.shape === "triangle" ? 10 : 9;
      const area = variant.gridW * variant.gridH;
      const baseHp = options.hp ?? state.round;
      const hp = Math.max(1, Math.round(options.hp ?? baseHp * (1 + (area - 1) * 0.58)));
      const baseX = cell.col * CELL + pad;
      const baseY = PLAYFIELD_TOP + cell.row * CELL + pad;
      const w = variant.gridW * CELL - pad * 2;
      const h = variant.gridH * CELL - pad * 2;
      const jitterX = (Math.random() - 0.5) * STAGGER_OFFSET * 2;
      const jitterY = (Math.random() - 0.5) * STAGGER_OFFSET * 1.3;
      const x = clamp(baseX + jitterX, LANE_LEFT + 6, LANE_RIGHT - 6 - w);
      const y = Math.max(PLAYFIELD_TOP + 2, baseY + jitterY);
      const rect = { x, y, w, h };
      if (!hasPlacementGap(occupied, rect)) continue;
      reserveCells(occupied, cell.col, cell.row, variant.gridW, variant.gridH);
      reservePlacementRect(occupied, rect);
      return {
        id: ++brickIdSeed,
        col: cell.col,
        row: cell.row,
        gridW: variant.gridW,
        gridH: variant.gridH,
        x,
        y,
        w,
        h,
        pad,
        staggerY: y - baseY,
        spawnOffsetY: options.spawnFromBack === false ? 0 : -(y + h + CELL * 0.35),
        hp,
        maxHp: hp,
        kind: options.kind ?? "normal",
        shape: options.shape ?? variant.shape,
        asset: options.asset ?? obstacleAssetFor(variant, options.kind ?? "normal"),
      };
    }
  }
  return null;
}

function placePickup(occupied) {
  const cells = [];
  for (let row = 0; row < occupied.length; row += 1) {
    for (let col = 1; col < COLS - 1; col += 1) {
      if (!occupied[row][col]) cells.push({ col, row });
    }
  }
  if (!cells.length) return null;
  const cell = cells[randInt(0, cells.length - 1)];
  reserveCells(occupied, cell.col, cell.row, 1, 1);
  return {
    col: cell.col,
    row: cell.row,
    gridW: 1,
    gridH: 1,
    x: clamp(cell.col * CELL + CELL / 2, LANE_LEFT + CELL * 0.5, LANE_RIGHT - CELL * 0.5),
    y: PLAYFIELD_TOP + cell.row * CELL + CELL / 2,
    r: 10,
    type: "add1",
  };
}

function pickupChanceForRound(round) {
  if (round <= 5) return 0.58;
  if (round <= 12) return 0.48;
  if (round <= 20) return 0.4;
  return PICKUP_CHANCE;
}

function pickupCountForRound(round) {
  if (round <= 8) return 1;
  if (round <= 20) return Math.random() < 0.26 ? 2 : 1;
  return Math.random() < 0.16 ? 2 : 1;
}

function normalObstacleCountForRound(round) {
  if (round <= 8) return 1;
  if (round <= 20) return Math.random() < 0.82 ? 1 : 2;
  if (round <= 36) return Math.random() < 0.5 ? randInt(1, 2) : 3;
  return randInt(2, 4);
}

function hpTargetMultiplier(round, kind = "normal") {
  if (kind === "boss") {
    if (round <= 10) return 1.8 + Math.random() * 1.6;
    if (round <= 20) return 2.1 + Math.random() * 2.3;
    const ramp = clamp((round - HARD_BRICK_INTERVAL) / 20, 0, 1);
    const min = 2.6 + ramp;
    const max = 5.2 + ramp * 2.8;
    return clamp(min + Math.random() * (max - min), 2.6, 8);
  }
  if (round <= 5) return 1.05 + Math.random() * 0.7;
  if (round <= 10) return 1.2 + Math.random() * 0.9;
  if (round <= 20) return 1.45 + Math.random() * 1.3;
  const ramp = clamp((round - 1) / 14, 0, 1);
  const baseMin = 1.9 + ramp * 0.9;
  const baseMax = 3.8 + ramp * 1.8;
  return clamp(baseMin + Math.random() * (baseMax - baseMin), 1.9, 5.6);
}

function resetGame() {
  Object.assign(state, {
    round: 0,
    score: 0,
    totalBalls: INITIAL_BALLS,
    baseX: WIDTH / 2,
    baseY: FLOOR_Y,
    bricks: [],
    pickups: [],
    balls: [],
    waitingBalls: 0,
    launchTimer: 0,
    launchVelocity: { x: 0, y: 0 },
    running: false,
    gameOver: false,
    aimTarget: { x: WIDTH / 2, y: FLOOR_Y - CELL * 2.6 },
    nextRoundBonusBalls: 0,
    nextRoundPower: false,
    powerThisRound: false,
    speedMultiplier: state.speedMultiplier,
    autoRush: false,
    holdBoost: false,
    runElapsed: 0,
    clearCelebrationUntil: 0,
    fireworks: [],
    lastHud: { round: null, balls: null, score: null },
  });
  brickIdSeed = 0;
  nextRound();
  showMessage("瞄准清理路线", "点击道路发射清障球");
}

function nextRound() {
  state.round += 1;
  state.autoRush = false;
  state.runElapsed = 0;
  state.totalBalls += state.nextRoundBonusBalls;
  state.nextRoundBonusBalls = 0;
  state.powerThisRound = state.nextRoundPower;
  state.nextRoundPower = false;
  state.baseX = WIDTH / 2;
  state.baseY = FLOOR_Y;

  for (const brick of state.bricks) {
    brick.row += 1;
    brick.y = PLAYFIELD_TOP + brick.row * CELL + (brick.pad ?? 4) + (brick.staggerY ?? 0);
  }

  for (const pickup of state.pickups) {
    pickup.row += 1;
    pickup.y = PLAYFIELD_TOP + pickup.row * CELL + CELL / 2;
  }

  const reachedLaunchLine = state.bricks.some(
    (brick) => brick.y + brick.h >= FLOOR_Y,
  );
  if (reachedLaunchLine) {
    state.gameOver = true;
    state.running = false;
    showMessage("道路堵住了", "点击右上角重新清理");
    updateHud();
    return;
  }

  const occupied = makeOccupancy();
  reserveExistingTopCells(occupied);
  const isBossRound = state.round % HARD_BRICK_INTERVAL === 0;
  if (isBossRound) {
    const hp = Math.round(state.totalBalls * hpTargetMultiplier(state.round, "boss"));
    const boss = placeBrick(occupied, { hp, kind: "hard" });
    if (boss) {
      boss.isBoss = true;
      state.bricks.push(boss);
    }
  }

  const count = isBossRound ? 0 : normalObstacleCountForRound(state.round);
  for (let i = 0; i < count; i += 1) {
    const hp = Math.max(2, Math.round(state.totalBalls * hpTargetMultiplier(state.round)));
    const brick = placeBrick(occupied, { hp, kind: "normal" });
    if (brick) state.bricks.push(brick);
  }

  if (isBossRound) showMessage("Boss 路障出现", "集中火力清掉厚血量障碍", 1800);

  if (state.round > 1 && Math.random() < pickupChanceForRound(state.round)) {
    const pickupTarget = pickupCountForRound(state.round);
    for (let i = 0; i < pickupTarget; i += 1) {
      const pickup = placePickup(occupied);
      if (pickup) state.pickups.push(pickup);
    }
  }

  if (state.round > 1 && state.round % ENCOURAGE_INTERVAL === 0) {
    const [title, detail] = encouragements[(state.round / ENCOURAGE_INTERVAL - 1) % encouragements.length];
    showMessage(title, detail, 2600);
  }

  updateHud();
}

function updateHud() {
  if (state.lastHud.round !== state.round) {
    roundValue.textContent = state.round;
    state.lastHud.round = state.round;
  }
  if (state.lastHud.balls !== state.totalBalls) {
    ballValue.textContent = state.totalBalls;
    state.lastHud.balls = state.totalBalls;
  }
  if (state.lastHud.score !== state.score) {
    scoreValue.textContent = state.score;
    state.lastHud.score = state.score;
  }
}

function showMessage(title, detail, duration = 0) {
  window.clearTimeout(messageTimer);
  message.querySelector("strong").textContent = title;
  message.querySelector("span").textContent = detail;
  message.classList.add("is-visible");
  if (duration > 0 || title === "瞄准清理路线") {
    messageTimer = window.setTimeout(hideMessage, duration || 2200);
  }
}

function hideMessage() {
  window.clearTimeout(messageTimer);
  message.classList.remove("is-visible");
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const source = event.touches ? event.touches[0] : event;
  return {
    x: ((source.clientX - rect.left) / rect.width) * WIDTH,
    y: ((source.clientY - rect.top) / rect.height) * HEIGHT,
  };
}

function aimVelocity(start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < MIN_AIM_LENGTH || dy >= -6) return null;

  const angle = Math.atan2(dy, dx);
  const minAngle = (10 * Math.PI) / 180;
  if (angle < -Math.PI + minAngle || angle > -minAngle) return null;

  return {
    x: Math.cos(angle) * BALL_SPEED,
    y: Math.sin(angle) * BALL_SPEED,
  };
}

function setAimTarget(point) {
  if (state.running || state.gameOver) return;
  state.aimTarget = {
    x: clamp(point.x, LANE_LEFT + BALL_RADIUS, LANE_RIGHT - BALL_RADIUS),
    y: clamp(point.y, BALL_RADIUS, FLOOR_Y - MIN_AIM_LENGTH),
  };
}

function updateAimFromPointer(event) {
  if (state.running || state.gameOver) return;
  event.preventDefault();
  setAimTarget(canvasPoint(event));
}

function fireFromPointer(event) {
  if (state.running || state.gameOver) return;
  event.preventDefault();
  setAimTarget(canvasPoint(event));
  const velocity = aimVelocity({ x: state.baseX, y: state.baseY }, state.aimTarget);

  if (!velocity) {
    showMessage("角度太平了", "点得更靠上一点清理路障");
    return;
  }

  state.launchVelocity = velocity;
  state.running = true;
  state.waitingBalls = state.totalBalls;
  state.launchTimer = 0;
  state.autoRush = false;
  state.holdBoost = false;
  state.runElapsed = 0;
  hideMessage();
}

function launchBall() {
  state.balls.push({
    x: state.baseX,
    y: state.baseY,
    vx: state.launchVelocity.x,
    vy: state.launchVelocity.y,
    active: true,
    power: state.powerThisRound ? 3 : 1,
    hitCooldown: 0,
    launchedAt: performance.now(),
    lastBrickHitAt: performance.now(),
    lastHitBrickId: null,
    hitStreak: 0,
    flowerbedHitStreak: 0,
    lastNudgeSource: null,
    nudgeStreak: 0,
  });
  state.waitingBalls -= 1;
}

function circleRectHit(ball, rect) {
  const closestX = clamp(ball.x, rect.x, rect.x + rect.w);
  const closestY = clamp(ball.y, rect.y, rect.y + rect.h);
  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  return dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS;
}

function circleRectContact(ball, rect) {
  const closestX = clamp(ball.x, rect.x, rect.x + rect.w);
  const closestY = clamp(ball.y, rect.y, rect.y + rect.h);
  let dx = ball.x - closestX;
  let dy = ball.y - closestY;
  let distance = Math.hypot(dx, dy);

  if (distance === 0) {
    const left = Math.abs(ball.x - rect.x);
    const right = Math.abs(rect.x + rect.w - ball.x);
    const top = Math.abs(ball.y - rect.y);
    const bottom = Math.abs(rect.y + rect.h - ball.y);
    const minEdge = Math.min(left, right, top, bottom);
    if (minEdge === left) dx = -1;
    else if (minEdge === right) dx = 1;
    else if (minEdge === top) dy = -1;
    else dy = 1;
    distance = 1;
  }

  return {
    hit: distance <= BALL_RADIUS,
    nx: dx / distance,
    ny: dy / distance,
    penetration: BALL_RADIUS - distance,
  };
}

function spriteDrawRect(brick) {
  const image = obstacleImages[brick.asset];
  if (!image || !image.complete || !image.naturalWidth || !image.naturalHeight) return null;
  const bounds = obstacleBounds(brick);
  const scale = Math.min(bounds.w / image.naturalWidth, bounds.h / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  return {
    x: brick.x + brick.w / 2 - w / 2,
    y: brick.y + brick.h / 2 + bounds.y - h / 2,
    w,
    h,
    image,
  };
}

function getAssetMask(assetName) {
  if (assetMasks.has(assetName)) return assetMasks.get(assetName);
  const image = obstacleImages[assetName];
  if (!image || !image.complete || !image.naturalWidth || !image.naturalHeight) return null;

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = image.naturalWidth;
  maskCanvas.height = image.naturalHeight;
  const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });
  maskCtx.drawImage(image, 0, 0);
  const imageData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
  const mask = { width: maskCanvas.width, height: maskCanvas.height, alpha: imageData.data };
  assetMasks.set(assetName, mask);
  return mask;
}

function warmAssetMask(assetName) {
  const run = () => getAssetMask(assetName);
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 800 });
  } else {
    window.setTimeout(run, 0);
  }
}

function spriteAlphaAt(assetName, drawRect, x, y) {
  const mask = getAssetMask(assetName);
  if (!mask) return 255;
  if (x < drawRect.x || x > drawRect.x + drawRect.w || y < drawRect.y || y > drawRect.y + drawRect.h) {
    return 0;
  }
  const u = clamp(Math.floor(((x - drawRect.x) / drawRect.w) * mask.width), 0, mask.width - 1);
  const v = clamp(Math.floor(((y - drawRect.y) / drawRect.h) * mask.height), 0, mask.height - 1);
  return mask.alpha[(v * mask.width + u) * 4 + 3];
}

function circleSpriteHit(ball, brick) {
  const drawRect = spriteDrawRect(brick);
  if (!drawRect) return circleRectHit(ball, brick);
  if (!circleRectHit(ball, drawRect)) return false;

  const samples = [
    [ball.x, ball.y],
    [ball.x + BALL_RADIUS, ball.y],
    [ball.x - BALL_RADIUS, ball.y],
    [ball.x, ball.y + BALL_RADIUS],
    [ball.x, ball.y - BALL_RADIUS],
  ];
  return samples.some(([x, y]) => spriteAlphaAt(brick.asset, drawRect, x, y) > SPRITE_ALPHA_HIT_THRESHOLD);
}

function isStuckBall(ball) {
  return ball.launchedAt && performance.now() - ball.launchedAt >= STUCK_BALL_DELAY;
}

function angleDelta(from, to) {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function steerLongRunningBall(ball) {
  if (!isStuckBall(ball)) return;
  const speed = Math.hypot(ball.vx, ball.vy) || BALL_SPEED;
  const currentAngle = Math.atan2(ball.vy, ball.vx);
  const target = ball.y > HEIGHT * 0.56
    ? { x: state.baseX, y: FLOOR_Y + BALL_RADIUS * 3 }
    : { x: WIDTH / 2, y: -BALL_RADIUS * 4 };
  const targetAngle = Math.atan2(target.y - ball.y, target.x - ball.x);
  const turn = clamp(angleDelta(currentAngle, targetAngle), -STUCK_STEER_STRENGTH, STUCK_STEER_STRENGTH);
  const nextAngle = currentAngle + turn;
  ball.vx = Math.cos(nextAngle) * speed;
  ball.vy = Math.sin(nextAngle) * speed;
}

function steerBallTowardPoint(ball, target, strength) {
  const speed = Math.hypot(ball.vx, ball.vy) || BALL_SPEED;
  const currentAngle = Math.atan2(ball.vy, ball.vx);
  const targetAngle = Math.atan2(target.y - ball.y, target.x - ball.x);
  const turn = clamp(angleDelta(currentAngle, targetAngle), -strength, strength);
  const nextAngle = currentAngle + turn;
  ball.vx = Math.cos(nextAngle) * speed;
  ball.vy = Math.sin(nextAngle) * speed;
}

function nearestBrickCenter(ball) {
  let best = null;
  let bestDistance = Infinity;
  for (const brick of state.bricks) {
    if (brick.hp <= 0) continue;
    const rect = spriteDrawRect(brick) ?? brick;
    const x = rect.x + rect.w / 2;
    const y = rect.y + rect.h / 2;
    const dx = x - ball.x;
    const dy = y - ball.y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x, y };
    }
  }
  return best;
}

function nudgeBallDirection(ball, sourceId) {
  const speed = Math.hypot(ball.vx, ball.vy) || BALL_SPEED;
  const repeated = ball.lastNudgeSource === sourceId;
  ball.nudgeStreak = repeated ? Math.min((ball.nudgeStreak || 0) + 1, 6) : 1;
  ball.lastNudgeSource = sourceId;

  const alternatingSign = ball.nudgeStreak % 2 === 0 ? -1 : 1;
  const randomSign = Math.random() < 0.5 ? -1 : 1;
  const sign = repeated ? alternatingSign : randomSign;
  const nudgeMultiplier = isStuckBall(ball) ? STUCK_HIT_NUDGE_MULTIPLIER : 1;
  const amount = sign * (HIT_ANGLE_NUDGE + (ball.nudgeStreak - 1) * REPEAT_HIT_EXTRA_NUDGE) * nudgeMultiplier;
  const angle = Math.atan2(ball.vy, ball.vx) + amount;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;

  if (Math.abs(ball.vx) < speed * 0.16) {
    ball.vx = Math.sign(ball.vx || sign) * speed * 0.16;
    ball.vy = Math.sign(ball.vy || -1) * Math.sqrt(Math.max(0, speed * speed - ball.vx * ball.vx));
  }
  steerLongRunningBall(ball);
}

function handleFlowerbedBounce(ball, sourceId) {
  ball.flowerbedHitStreak = Math.min((ball.flowerbedHitStreak || 0) + 1, 12);
  nudgeBallDirection(ball, sourceId);

  const idleTime = performance.now() - (ball.lastBrickHitAt || ball.launchedAt || performance.now());
  if (ball.flowerbedHitStreak < FLOWERBED_STEER_AFTER && idleTime < EMPTY_BOUNCE_DELAY) return;

  const target = nearestBrickCenter(ball);
  if (!target) return;
  const streakBoost = Math.max(0, ball.flowerbedHitStreak - FLOWERBED_STEER_AFTER) * 0.018;
  const idleBoost = idleTime >= EMPTY_BOUNCE_DELAY ? 0.035 : 0;
  steerBallTowardPoint(ball, target, Math.min(0.24, FLOWERBED_STEER_STRENGTH + streakBoost + idleBoost));
}

function nudgeBallAfterHit(ball, brick) {
  const repeated = ball.lastHitBrickId === brick.id;
  ball.hitStreak = repeated ? Math.min((ball.hitStreak || 0) + 1, 6) : 1;
  ball.lastHitBrickId = brick.id;
  ball.lastBrickHitAt = performance.now();
  ball.flowerbedHitStreak = 0;
  nudgeBallDirection(ball, `brick-${brick.id}`);
}

function resolveBrick(ball, brick, contact) {
  const hitRect = spriteDrawRect(brick) ?? brick;
  const hit = contact ?? circleRectContact(ball, hitRect);
  const dot = ball.vx * hit.nx + ball.vy * hit.ny;
  if (dot < 0) {
    ball.vx -= 2 * dot * hit.nx;
    ball.vy -= 2 * dot * hit.ny;
  } else if (Math.abs(hit.nx) > Math.abs(hit.ny)) {
    ball.vx = hit.nx < 0 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
  } else {
    ball.vy = hit.ny < 0 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
  }
  ball.x += hit.nx * (Math.max(0, hit.penetration) + 0.9);
  ball.y += hit.ny * (Math.max(0, hit.penetration) + 0.9);
  nudgeBallAfterHit(ball, brick);

  const damage = 1;
  const scoreGain = Math.min(brick.hp, damage);
  brick.hp -= damage;
  brick.hitFlash = 1;
  brick.numberFlash = 1;
  ball.hitCooldown = HIT_COOLDOWN_FRAMES;
  state.score += scoreGain;
}

function update(dt) {
  if (!state.running) return;

  const brickCountBefore = state.bricks.length;
  state.launchTimer -= dt;
  if (state.waitingBalls > 0 && state.launchTimer <= 0) {
    launchBall();
    state.launchTimer = LAUNCH_GAP;
  }

  for (const ball of state.balls) {
    if (!ball.active) continue;

    ball.hitCooldown = Math.max(0, (ball.hitCooldown || 0) - 1);

    const moveSteps = Math.max(1, Math.ceil(Math.hypot(ball.vx, ball.vy) / (BALL_RADIUS * 0.72)));
    for (let step = 0; step < moveSteps; step += 1) {
      ball.x += ball.vx / moveSteps;
      ball.y += ball.vy / moveSteps;

      if (ball.x < LANE_LEFT + BALL_RADIUS) {
        ball.x = LANE_LEFT + BALL_RADIUS;
        ball.vx = Math.abs(ball.vx);
        handleFlowerbedBounce(ball, "flowerbed-left");
      }
      if (ball.x > LANE_RIGHT - BALL_RADIUS) {
        ball.x = LANE_RIGHT - BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx);
        handleFlowerbedBounce(ball, "flowerbed-right");
      }
      if (ball.y < BALL_RADIUS) {
        const gapLeft = WIDTH / 2 - FAR_GAP_WIDTH / 2;
        const gapRight = WIDTH / 2 + FAR_GAP_WIDTH / 2;
        if (ball.x > gapLeft && ball.x < gapRight) {
          ball.active = false;
          break;
        } else {
          ball.y = BALL_RADIUS;
          ball.vy = Math.abs(ball.vy);
          handleFlowerbedBounce(ball, "flowerbed-back");
        }
      }

      if (ball.hitCooldown <= 0) {
        for (const brick of state.bricks) {
          const hitRect = spriteDrawRect(brick) ?? brick;
          const contact = circleRectContact(ball, hitRect);
          if (contact.hit && circleSpriteHit(ball, brick)) {
            resolveBrick(ball, brick, contact);
            step = moveSteps;
            break;
          }
        }
      }
    }

    if (!ball.active) continue;

    for (const pickup of state.pickups) {
      const dx = ball.x - pickup.x;
      const dy = ball.y - pickup.y;
      if (!pickup.collected && Math.hypot(dx, dy) < BALL_RADIUS + pickup.r) {
        pickup.collected = true;
        state.nextRoundBonusBalls += 1;
        state.score += 4;
      }
    }

    if (ball.y > FLOOR_Y || ball.x < LANE_LEFT - BALL_RADIUS || ball.x > LANE_RIGHT + BALL_RADIUS) {
      ball.active = false;
    }
  }

  state.bricks = state.bricks.filter((brick) => brick.hp > 0);
  if (brickCountBefore > 0 && state.bricks.length === 0) {
    startClearCelebration(performance.now());
  }
  state.pickups = state.pickups.filter((pickup) => !pickup.collected);

  if (
    state.waitingBalls === 0 &&
    state.balls.length > 0 &&
    state.balls.every((ball) => !ball.active)
  ) {
    state.running = false;
    state.autoRush = false;
    state.holdBoost = false;
    state.balls = [];
    nextRound();
  }

  updateHud();
}

function startClearCelebration(time) {
  state.clearCelebrationUntil = Math.max(state.clearCelebrationUntil, time + FIREWORK_DURATION);
  state.fireworks = [];
  const bursts = [
    { x: WIDTH * 0.32, y: HEIGHT * 0.28, color: "#ffd44a" },
    { x: WIDTH * 0.68, y: HEIGHT * 0.34, color: "#65c3ff" },
    { x: WIDTH * 0.5, y: HEIGHT * 0.22, color: "#ff7a2b" },
  ];

  for (const burst of bursts) {
    for (let i = 0; i < 28; i += 1) {
      const angle = (Math.PI * 2 * i) / 28 + Math.random() * 0.16;
      const speed = 1.2 + Math.random() * 2.8;
      state.fireworks.push({
        x: burst.x,
        y: burst.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        color: burst.color,
        life: 1,
        decay: 0.012 + Math.random() * 0.008,
        size: 2 + Math.random() * 2.2,
      });
    }
  }

  showMessage("清屏", "道路全线畅通，奖励烟花已点亮", 1800);
}

function updateFireworks() {
  if (!state.fireworks.length) return;
  for (const particle of state.fireworks) {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vy += 0.035;
    particle.life -= particle.decay;
  }
  state.fireworks = state.fireworks.filter((particle) => particle.life > 0);
}

function updateSpawnAnimations() {
  for (const brick of state.bricks) {
    if (!brick.spawnOffsetY) continue;
    brick.spawnOffsetY += (0 - brick.spawnOffsetY) * SPAWN_SLIDE_SPEED;
    if (Math.abs(brick.spawnOffsetY) < 0.5) brick.spawnOffsetY = 0;
  }
}

function drawBackground() {
  const road = sceneImages.road;
  if (road?.complete && road.naturalWidth && road.naturalHeight) {
    ctx.drawImage(road, 0, 0, WIDTH, HEIGHT);
    return;
  }

  const fallback = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  fallback.addColorStop(0, "#5d666d");
  fallback.addColorStop(0.58, palette.road);
  fallback.addColorStop(1, palette.roadDark);
  ctx.fillStyle = fallback;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawLaneMarkings();
}

function brickColor(brick) {
  if (brick.kind === "hard") return palette.blue;
  const t = clamp(brick.hp / Math.max(1, state.round), 0, 1);
  if (t > 0.66) return palette.blue;
  if (t > 0.33) return palette.cone;
  return palette.paper;
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function softShadow(color = "rgba(26, 70, 115, 0.22)", blur = 12, offsetY = 6) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = offsetY;
  ctx.shadowOffsetX = 0;
}

function clearShadow() {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function blueGradient(x, y, h) {
  const gradient = ctx.createLinearGradient(x, y, x, y + h);
  gradient.addColorStop(0, "#66c7ff");
  gradient.addColorStop(0.48, palette.blue);
  gradient.addColorStop(1, palette.blueDeep);
  return gradient;
}

function drawOutlinedNumber(text, x, y, size) {
  ctx.save();
  ctx.font = `900 italic ${size}px Avenir Next, Trebuchet MS, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = palette.red;
  ctx.lineWidth = Math.max(3, size * 0.14);
  ctx.strokeText(text, x, y + 1);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

function drawFolder(brick) {
  const x = brick.x;
  const y = brick.y + brick.h * 0.08;
  const w = brick.w;
  const h = brick.h * 0.88;
  const r = Math.min(9, w * 0.12);
  const tabW = w * 0.42;
  const tabH = Math.min(16, h * 0.24);

  ctx.save();
  softShadow();
  ctx.fillStyle = brick.kind === "hard" ? "#2b67d7" : "#43aef7";
  roundRect(x + 3, y - tabH, tabW, tabH + 8, r);
  ctx.fill();
  clearShadow();

  ctx.fillStyle = "#dfe6ed";
  roundRect(x + w * 0.12, y - 2, w * 0.76, Math.max(9, h * 0.16), 4);
  ctx.fill();

  softShadow("rgba(18, 85, 153, 0.26)", 10, 5);
  ctx.fillStyle = blueGradient(x, y, h);
  roundRect(x, y, w, h, r);
  ctx.fill();
  clearShadow();

  const shine = ctx.createLinearGradient(x, y, x, y + h);
  shine.addColorStop(0, "rgba(255,255,255,0.36)");
  shine.addColorStop(0.32, "rgba(255,255,255,0.08)");
  shine.addColorStop(1, "rgba(0,71,144,0.1)");
  ctx.fillStyle = shine;
  roundRect(x + 3, y + 3, w - 6, h - 6, Math.max(4, r - 3));
  ctx.fill();

  ctx.strokeStyle = "rgba(4, 100, 197, 0.5)";
  ctx.lineWidth = 1.5;
  roundRect(x + 1, y + 1, w - 2, h - 2, Math.max(3, r - 1));
  ctx.stroke();
  ctx.restore();
}

function drawEnvelope(brick) {
  const x = brick.x;
  const y = brick.y + brick.h * 0.12;
  const w = brick.w;
  const h = brick.h * 0.82;
  ctx.save();
  softShadow();
  ctx.fillStyle = blueGradient(x, y, h);
  roundRect(x, y, w, h, Math.min(8, w * 0.11));
  ctx.fill();
  clearShadow();

  ctx.fillStyle = "#f9fbfd";
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 4);
  ctx.lineTo(x + w / 2, y + h * 0.48);
  ctx.lineTo(x + w - 3, y + 4);
  ctx.lineTo(x + w - 3, y + h * 0.22);
  ctx.lineTo(x + 3, y + h * 0.22);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(3, 95, 188, 0.36)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 5, y + h - 5);
  ctx.lineTo(x + w / 2, y + h * 0.54);
  ctx.lineTo(x + w - 5, y + h - 5);
  ctx.moveTo(x + 5, y + 7);
  ctx.lineTo(x + w / 2, y + h * 0.48);
  ctx.lineTo(x + w - 5, y + 7);
  ctx.stroke();
  ctx.restore();
}

function drawDocument(brick) {
  const x = brick.x + brick.w * 0.06;
  const y = brick.y;
  const w = brick.w * 0.88;
  const h = brick.h;
  const fold = Math.min(18, w * 0.28);
  ctx.save();
  softShadow("rgba(64, 85, 108, 0.22)", 11, 6);
  ctx.fillStyle = "#ffffff";
  roundRect(x, y, w, h, 7);
  ctx.fill();
  clearShadow();

  ctx.fillStyle = "#fff4e8";
  ctx.beginPath();
  ctx.moveTo(x + w - fold, y);
  ctx.lineTo(x + w, y + fold);
  ctx.lineTo(x + w - fold, y + fold);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.orange;
  ctx.beginPath();
  ctx.moveTo(x + w - fold + 3, y + 2);
  ctx.lineTo(x + w - 2, y + fold - 2);
  ctx.lineTo(x + w - fold + 3, y + fold - 2);
  ctx.closePath();
  ctx.fill();

  const labelW = Math.min(48, w * 0.48);
  ctx.fillStyle = palette.orange;
  roundRect(x - 5, y + h * 0.2, labelW, 20, 4);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 14px Avenir Next, Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PPT", x - 5 + labelW / 2, y + h * 0.2 + 10);

  ctx.fillStyle = "#45aef6";
  ctx.beginPath();
  ctx.moveTo(x + w * 0.36, y + h * 0.58);
  ctx.arc(x + w * 0.36, y + h * 0.58, Math.min(14, w * 0.18), 0.5 * Math.PI, 1.5 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffb13a";
  ctx.beginPath();
  ctx.moveTo(x + w * 0.36, y + h * 0.58);
  ctx.arc(x + w * 0.36, y + h * 0.58, Math.min(14, w * 0.18), -0.5 * Math.PI, 0.28 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#c8d2de";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.58, y + h * 0.52 + i * 7);
    ctx.lineTo(x + w * 0.82, y + h * 0.52 + i * 7);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(137, 154, 172, 0.36)";
  ctx.lineWidth = 1;
  roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 7);
  ctx.stroke();
  ctx.restore();
}

function drawBadge(x, y, text) {
  ctx.save();
  softShadow("rgba(12, 100, 188, 0.28)", 8, 4);
  ctx.fillStyle = blueGradient(x - 12, y - 12, 24);
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fill();
  clearShadow();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 14px Avenir Next, Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

function drawSpriteFit(assetName, centerX, centerY, maxW, maxH, options = {}) {
  const image = obstacleImages[assetName];
  if (!image || !image.complete || !image.naturalWidth || !image.naturalHeight) return false;
  const scale = Math.min(maxW / image.naturalWidth, maxH / image.naturalHeight) * (options.scale ?? 1);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.save();
  if (options.shadow !== false) softShadow("rgba(20, 22, 18, 0.28)", 12, 7);
  ctx.drawImage(image, centerX - w / 2, centerY - h / 2, w, h);
  ctx.restore();
  return true;
}

function obstacleBounds(brick) {
  const area = (brick.gridW ?? 1) * (brick.gridH ?? 1);
  const baseW = brick.w + 26 + Math.max(0, (brick.gridW - 1) * 18);
  const baseH = brick.h + 30 + Math.max(0, (brick.gridH - 1) * 18);
  if (brick.asset === "cone") return { w: baseW * 1.08, h: baseH * 1.48, y: -5 };
  if (brick.asset === "trashBag") return { w: baseW * 1.12, h: baseH * 1.12, y: 2 };
  if (brick.asset === "banana" || brick.asset === "leaf") return { w: baseW * 1.28, h: baseH * 1.05, y: 8 };
  if (brick.asset === "bottle" || brick.asset === "can") return { w: baseW * 1.3, h: baseH * 1.08, y: 4 };
  if (brick.asset === "paperBall") return { w: baseW * 1.04, h: baseH * 1.04, y: 2 };
  return { w: baseW * (area > 1 ? 1.04 : 1.12), h: baseH * (area > 1 ? 1.04 : 1.12), y: 0 };
}

function drawRoadTexture() {
  ctx.save();
  for (let i = 0; i < 210; i += 1) {
    const x = (i * 47) % WIDTH;
    const y = (i * 83) % HEIGHT;
    const alpha = 0.035 + ((i % 5) * 0.009);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.restore();
}

function drawLaneMarkings() {
  ctx.save();
  ctx.strokeStyle = "rgba(244, 242, 232, 0.72)";
  ctx.lineWidth = 5;
  ctx.lineCap = "butt";
  ctx.setLineDash([28, 24]);
  ctx.beginPath();
  ctx.moveTo(WIDTH / 2, 8);
  ctx.lineTo(WIDTH / 2, HEIGHT - 4);
  ctx.stroke();
  ctx.restore();
}

function drawLaunchBoundary() {
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.moveTo(LANE_LEFT, HEIGHT - 40);
  ctx.lineTo(LANE_RIGHT, HEIGHT - 40);
  ctx.stroke();
  ctx.restore();
}

function drawFlowerbeds() {
  const gapLeft = WIDTH / 2 - FAR_GAP_WIDTH / 2;
  const gapRight = WIDTH / 2 + FAR_GAP_WIDTH / 2;
  ctx.save();

  const drawBed = (x, y, w, h) => {
    const soil = ctx.createLinearGradient(x, y, x + w, y + h);
    soil.addColorStop(0, "#4f6f3b");
    soil.addColorStop(1, "#213a25");
    ctx.fillStyle = soil;
    roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(226, 228, 214, 0.42)";
    ctx.lineWidth = 1.5;
    roundRect(x + 1, y + 1, w - 2, h - 2, 3);
    ctx.stroke();
  };

  drawBed(0, 0, FLOWERBED_WIDTH, HEIGHT);
  drawBed(LANE_RIGHT, 0, FLOWERBED_WIDTH, HEIGHT);
  drawBed(0, 0, gapLeft, FLOWERBED_WIDTH);
  drawBed(gapRight, 0, WIDTH - gapRight, FLOWERBED_WIDTH);

  const flowers = [
    "#ff7a9b", "#ffd44a", "#ffffff", "#8ee0ff",
  ];
  const drawCluster = (x, y, seed) => {
    ctx.fillStyle = "#79b64d";
    ctx.beginPath();
    ctx.arc(x - 4, y + 1, 5, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 1, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flowers[seed % flowers.length];
    ctx.beginPath();
    ctx.arc(x, y - 3, 2.2, 0, Math.PI * 2);
    ctx.arc(x - 3, y, 2.1, 0, Math.PI * 2);
    ctx.arc(x + 3, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  };

  for (let y = 20; y < HEIGHT - 24; y += 44) {
    drawCluster(FLOWERBED_WIDTH * 0.5, y, y);
    drawCluster(LANE_RIGHT + FLOWERBED_WIDTH * 0.5, y + 18, y + 1);
  }
  for (let x = 15; x < gapLeft - 8; x += 38) drawCluster(x, FLOWERBED_WIDTH * 0.48, x);
  for (let x = gapRight + 14; x < WIDTH - 8; x += 38) drawCluster(x, FLOWERBED_WIDTH * 0.48, x + 2);

  ctx.restore();
}

function drawStreetEdge(side) {
  const isLeft = side === "left";
  const curbX = isLeft ? 42 : WIDTH - 50;
  const buildingX = isLeft ? -18 : WIDTH - 22;
  const sidewalkX = isLeft ? 0 : WIDTH - 42;

  ctx.save();
  ctx.fillStyle = palette.sidewalk;
  ctx.fillRect(sidewalkX, 0, 42, HEIGHT);
  ctx.fillStyle = palette.curb;
  ctx.fillRect(curbX, 0, 8, HEIGHT);
  ctx.fillStyle = "rgba(255,255,255,0.24)";
  ctx.fillRect(isLeft ? curbX + 6 : curbX, 0, 2, HEIGHT);

  for (let y = 8; y < HEIGHT; y += 52) {
    ctx.strokeStyle = "rgba(78,82,78,0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sidewalkX, y);
    ctx.lineTo(sidewalkX + 42, y + 10);
    ctx.stroke();
  }

  drawBuilding(buildingX, 4, isLeft ? 34 : 40, 120, isLeft);
  drawBuilding(buildingX, 390, isLeft ? 40 : 34, 140, isLeft);

  const treeX = isLeft ? 26 : WIDTH - 26;
  drawTree(treeX, 70, 1.08);
  drawTree(treeX, 318, 0.9);
  drawTree(treeX, 592, 1.1);
  drawPlanter(isLeft ? 18 : WIDTH - 32, 186, 1);
  drawPlanter(isLeft ? 18 : WIDTH - 32, 470, 0.9);
  ctx.restore();
}

function drawBuilding(x, y, w, h, leftSide) {
  ctx.save();
  const wall = ctx.createLinearGradient(x, y, x + w, y);
  wall.addColorStop(0, "#d6bf95");
  wall.addColorStop(1, "#efe0bc");
  ctx.fillStyle = wall;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#b85a31";
  ctx.beginPath();
  if (leftSide) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w + 12, y);
    ctx.lineTo(x + w + 3, y - 16);
    ctx.lineTo(x - 8, y - 16);
  } else {
    ctx.moveTo(x - 12, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w + 8, y - 16);
    ctx.lineTo(x - 3, y - 16);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#76a5b6";
  for (let row = 0; row < 3; row += 1) {
    roundRect(x + (leftSide ? w - 18 : 8), y + 18 + row * 30, 12, 18, 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTree(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#5b3b22";
  roundRect(-5, 16, 10, 32, 4);
  ctx.fill();
  const leaves = [
    [-13, 4, 18], [6, 3, 19], [-2, -12, 21], [-18, -10, 15], [17, -11, 16],
  ];
  for (const [lx, ly, r] of leaves) {
    const grad = ctx.createRadialGradient(lx - 5, ly - 5, 2, lx, ly, r);
    grad.addColorStop(0, "#94c845");
    grad.addColorStop(1, palette.leafDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlanter(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#7b6d57";
  roundRect(-13, 10, 26, 20, 3);
  ctx.fill();
  ctx.fillStyle = "#385733";
  ctx.beginPath();
  ctx.arc(-6, 8, 10, 0, Math.PI * 2);
  ctx.arc(6, 6, 11, 0, Math.PI * 2);
  ctx.arc(0, -2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff5c9";
  ctx.beginPath();
  ctx.arc(8, -4, 2, 0, Math.PI * 2);
  ctx.arc(-5, 0, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCone(brick) {
  const x = brick.x + brick.w / 2;
  const y = brick.y + brick.h * 0.98;
  const w = Math.max(42, brick.w * 0.98);
  const h = Math.max(58, brick.h * 1.28);
  ctx.save();
  softShadow("rgba(36, 24, 14, 0.32)", 10, 7);
  ctx.fillStyle = palette.coneDark;
  roundRect(x - w * 0.52, y - h * 0.08, w * 1.04, h * 0.18, 8);
  ctx.fill();
  clearShadow();

  const coneGrad = ctx.createLinearGradient(x, y - h, x, y);
  coneGrad.addColorStop(0, "#ff7a2b");
  coneGrad.addColorStop(0.45, palette.cone);
  coneGrad.addColorStop(1, palette.coneDark);
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.bezierCurveTo(x + w * 0.34, y - h * 0.56, x + w * 0.38, y - h * 0.22, x + w * 0.24, y - h * 0.04);
  ctx.lineTo(x - w * 0.24, y - h * 0.04);
  ctx.bezierCurveTo(x - w * 0.38, y - h * 0.22, x - w * 0.34, y - h * 0.56, x, y - h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#fff4e8";
  ctx.beginPath();
  ctx.moveTo(x - w * 0.21, y - h * 0.55);
  ctx.lineTo(x + w * 0.21, y - h * 0.55);
  ctx.lineTo(x + w * 0.27, y - h * 0.39);
  ctx.lineTo(x - w * 0.27, y - h * 0.39);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#61240b";
  ctx.beginPath();
  ctx.ellipse(x, y - h + 5, w * 0.12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBox(brick) {
  const x = brick.x;
  const y = brick.y + brick.h * 0.05;
  const w = brick.w;
  const h = brick.h * 0.92;
  ctx.save();
  softShadow("rgba(38, 25, 12, 0.3)", 12, 8);
  ctx.fillStyle = palette.box;
  roundRect(x, y, w, h, 5);
  ctx.fill();
  clearShadow();

  const top = ctx.createLinearGradient(x, y, x, y + h);
  top.addColorStop(0, "#e8b86e");
  top.addColorStop(1, palette.box);
  ctx.fillStyle = top;
  roundRect(x + 1, y + 1, w - 2, h - 2, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w * 0.18, y - h * 0.16);
  ctx.lineTo(x + w * 0.98, y - h * 0.12);
  ctx.lineTo(x + w, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(110, 69, 28, 0.38)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.5, y);
  ctx.lineTo(x + w * 0.5, y + h);
  ctx.moveTo(x + w * 0.18, y + h * 0.28);
  ctx.lineTo(x + w * 0.82, y + h * 0.18);
  ctx.stroke();
  ctx.fillStyle = "rgba(62, 45, 30, 0.56)";
  ctx.font = "900 8px Avenir Next, Trebuchet MS, sans-serif";
  ctx.fillText("↑", x + w * 0.16, y + h - 8);
  ctx.fillText("▣", x + w * 0.32, y + h - 8);
  ctx.restore();
}

function drawBananaPeel(brick) {
  const x = brick.x + brick.w / 2;
  const y = brick.y + brick.h * 0.72;
  const s = Math.max(0.8, Math.min(1.35, brick.w / 42));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  softShadow("rgba(34, 25, 8, 0.3)", 9, 6);
  ctx.strokeStyle = "#be8120";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.fillStyle = palette.banana;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.quadraticCurveTo(dir * 14, 6, dir * 31, 0);
    ctx.quadraticCurveTo(dir * 20, 18, dir * 2, 18);
    ctx.quadraticCurveTo(dir * 6, 2, 0, -18);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.quadraticCurveTo(-7, -2, -2, 24);
  ctx.quadraticCurveTo(12, 6, 7, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  clearShadow();
  ctx.fillStyle = "#6a421a";
  roundRect(-5, -27, 10, 8, 4);
  ctx.fill();
  ctx.restore();
}

function brickPath(brick, inset = 0) {
  const x = brick.x + inset;
  const y = brick.y + inset;
  const w = brick.w - inset * 2;
  const h = brick.h - inset * 2;
  if (brick.shape === "circle") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    return;
  }
  if (brick.shape === "triangle") {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    return;
  }
  if (brick.shape === "rect") {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    return;
  }
  roundRect(x, y, w, h, Math.min(12, w * 0.18, h * 0.18));
}

function drawBricks(time) {
  const orderedBricks = [...state.bricks].sort((a, b) => (
    (a.y + (a.spawnOffsetY || 0) + a.h) - (b.y + (b.spawnOffsetY || 0) + b.h)
  ));
  for (const brick of orderedBricks) {
    brick.hitFlash = Math.max(0, (brick.hitFlash || 0) - 0.08);
    brick.numberFlash = Math.max(0, (brick.numberFlash || 0) - 0.1);
    const pulse = brick.hitFlash * 4;
    const numberScale = 1 + brick.numberFlash * 0.18;
    if (!brick.asset) {
      brick.asset = obstacleAssetFor(brick, brick.kind);
    }
    const bounds = obstacleBounds(brick);
    const centerX = brick.x + brick.w / 2;
    const centerY = brick.y + brick.h / 2 + bounds.y;
    ctx.save();
    ctx.translate(0, (brick.spawnOffsetY || 0) - pulse);
    const drewSprite = drawSpriteFit(brick.asset, centerX, centerY, bounds.w, bounds.h);
    if (!drewSprite) {
      if (brick.kind === "hard" || brick.gridH > 1) {
        drawCone(brick);
      } else if (brick.gridW > 1 || brick.shape === "round" || brick.shape === "circle") {
        drawBox(brick);
      } else {
        drawBananaPeel(brick);
      }
    }
    ctx.save();
    ctx.translate(centerX, centerY + (brick.asset === "cone" ? 5 : 1) - pulse * 0.35);
    ctx.scale(numberScale, numberScale);
    drawOutlinedNumber(String(brick.hp), 0, 0, brick.gridW > 1 || brick.gridH > 1 ? 24 : 22);
    ctx.restore();
    ctx.restore();
  }
}

function drawPickups(time) {
  for (const pickup of state.pickups) {
    const bob = Math.sin(time / 220 + pickup.x) * 2.4;
    const asset = "paperBall";
    ctx.save();
    ctx.translate(pickup.x, pickup.y + bob);
    ctx.rotate(Math.sin(time / 500 + pickup.x) * 0.16);
    const drewSprite = drawSpriteFit(asset, 0, 0, 38, 34, { shadow: true });
    if (!drewSprite) {
      softShadow("rgba(36, 24, 14, 0.22)", 9, 5);
      ctx.fillStyle = "#dff6ff";
      roundRect(-pickup.r - 5, -pickup.r - 3, pickup.r * 2 + 10, pickup.r * 2 + 8, 5);
      ctx.fill();
      clearShadow();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 9px Avenir Next, Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+1", 0, 1);
    ctx.restore();
  }
}

function drawBalls() {
  const previewCount = state.running ? state.waitingBalls : state.totalBalls;
  if (!state.running && !state.gameOver) {
    drawBall(state.baseX, state.baseY - 54, BALL_RADIUS + 2, palette.blue);
    ctx.fillStyle = "#dff6ff";
    ctx.font = "900 13px Avenir Next, Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`x${state.totalBalls}`, state.baseX, state.baseY + 28);
  }

  for (const ball of state.balls) {
    if (!ball.active) continue;
    drawBall(ball.x, ball.y, BALL_RADIUS + (ball.power > 1 ? 2 : 0), ball.power > 1 ? palette.gold : palette.blue);
  }

  if (state.running && previewCount > 0) {
    ctx.fillStyle = "#dff6ff";
    ctx.font = "800 12px Avenir Next, Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`待清理 x${previewCount}`, 12, HEIGHT - 18);
  }
}

function drawBall(x, y, r, color) {
  ctx.save();
  softShadow("rgba(0, 43, 80, 0.38)", 10, 5);
  const gradient = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.2, x, y, r);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.14, color === palette.gold ? "#fff59a" : "#8ee0ff");
  gradient.addColorStop(0.58, color);
  gradient.addColorStop(1, color === palette.gold ? "#e6a300" : "#0059bf");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  clearShadow();
  ctx.fillStyle = "rgba(255,255,255,0.62)";
  ctx.beginPath();
  ctx.arc(x - r * 0.34, y - r * 0.38, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(36, 65, 82, 0.56)";
  ctx.beginPath();
  ctx.arc(x + r * 0.35, y - r * 0.42, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPaddle() {
  const vehicle = sceneImages.vehicle;
  if (vehicle?.complete && vehicle.naturalWidth && vehicle.naturalHeight) {
    const w = 150;
    const h = (vehicle.naturalHeight / vehicle.naturalWidth) * w;
    ctx.save();
    softShadow("rgba(14, 22, 26, 0.34)", 13, 9);
    ctx.drawImage(vehicle, state.baseX - w / 2, HEIGHT - h + 4, w, h);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.fillStyle = "#eff2ee";
  roundRect(state.baseX - 58, FLOOR_Y - 6, 116, 82, 11);
  ctx.fill();
  ctx.restore();
}

function drawAim() {
  if (state.running || state.gameOver) return;
  const start = { x: state.baseX, y: state.baseY };
  const velocity = aimVelocity(start, state.aimTarget);
  const dx = state.aimTarget.x - start.x;
  const dy = state.aimTarget.y - start.y;
  const length = clamp(Math.hypot(dx, dy), 0, 168);
  const angle = Math.atan2(dy, dx);
  const end = {
    x: start.x + Math.cos(angle) * length,
    y: start.y + Math.sin(angle) * length,
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = velocity ? "rgba(22, 135, 237, 0.82)" : "rgba(184,91,94,0.72)";
  ctx.setLineDash([2, 11]);
  ctx.shadowColor = "rgba(22, 135, 237, 0.28)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.restore();
}

function drawGameOver() {
  if (!state.gameOver) return;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = "center";
  ctx.font = "900 42px Avenir Next, Trebuchet MS, sans-serif";
  ctx.strokeStyle = palette.red;
  ctx.lineWidth = 5;
  ctx.strokeText("GAME OVER", WIDTH / 2, HEIGHT / 2 - 18);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("GAME OVER", WIDTH / 2, HEIGHT / 2 - 18);
  ctx.fillStyle = palette.muted;
  ctx.font = "800 16px Avenir Next, Trebuchet MS, sans-serif";
  ctx.fillText(`坚持到第 ${state.round} 回合，得分 ${state.score}`, WIDTH / 2, HEIGHT / 2 + 18);
  ctx.restore();
}

function drawFireworks(time) {
  if (!state.fireworks.length && time > state.clearCelebrationUntil) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const particle of state.fireworks) {
    const alpha = clamp(particle.life, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * alpha, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = particle.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(particle.x, particle.y);
    ctx.lineTo(particle.x - particle.vx * 5, particle.y - particle.vy * 5);
    ctx.stroke();
  }
  ctx.restore();

  if (time < state.clearCelebrationUntil) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 italic 42px Avenir Next, Trebuchet MS, sans-serif";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(184, 91, 94, 0.9)";
    ctx.strokeText("清屏", WIDTH / 2, HEIGHT * 0.2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("清屏", WIDTH / 2, HEIGHT * 0.2);
    ctx.restore();
  }
}

function render(time) {
  drawBackground();
  drawFlowerbeds();
  drawLaunchBoundary();
  drawBricks(time);
  drawPickups(time);
  drawAim();
  drawPaddle();
  drawBalls();
  drawFireworks(time);
  drawGameOver();
}

function frame(time) {
  const dt = state.lastTime ? Math.min(time - state.lastTime, 34) : 16;
  state.lastTime = time;
  if (state.running) {
    state.runElapsed += dt;
    state.autoRush = state.runElapsed >= AUTO_RUSH_DELAY;
  } else {
    state.autoRush = false;
    state.holdBoost = false;
  }
  const steps = state.holdBoost ? 5 : state.autoRush ? 3 : state.speedMultiplier;
  for (let i = 0; i < steps; i += 1) {
    update(dt);
  }
  updateSpawnAnimations();
  updateFireworks();
  render(time);
  speedButton.textContent = state.holdBoost ? "5x" : state.autoRush ? "3x" : `${state.speedMultiplier}x`;
  speedButton.classList.toggle("is-auto", state.autoRush);
  speedButton.classList.toggle("is-boost", state.holdBoost);
  speedButton.setAttribute("aria-label", state.holdBoost ? "长按五倍速" : state.autoRush ? "发球三秒后自动三倍速" : "切换二倍速");
  requestAnimationFrame(frame);
}

function startHoldBoost(event) {
  if (!state.running || state.gameOver) return;
  event.preventDefault();
  state.holdBoost = true;
  if (canvas.setPointerCapture && event.pointerId != null) {
    canvas.setPointerCapture(event.pointerId);
  }
}

function stopHoldBoost(event) {
  state.holdBoost = false;
  if (canvas.releasePointerCapture && event?.pointerId != null && canvas.hasPointerCapture?.(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
}

canvas.addEventListener("pointermove", updateAimFromPointer);
canvas.addEventListener("pointerdown", fireFromPointer);
canvas.addEventListener("pointerdown", startHoldBoost);
canvas.addEventListener("pointerup", stopHoldBoost);
canvas.addEventListener("pointercancel", stopHoldBoost);
canvas.addEventListener("pointerleave", stopHoldBoost);
window.addEventListener("blur", stopHoldBoost);
restartButton.addEventListener("click", resetGame);
speedButton.addEventListener("click", () => {
  state.speedMultiplier = state.speedMultiplier === 1 ? 2 : 1;
  speedButton.textContent = `${state.speedMultiplier}x`;
  speedButton.setAttribute("aria-pressed", String(state.speedMultiplier === 2));
});

resetGame();
requestAnimationFrame(frame);
