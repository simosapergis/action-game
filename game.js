'use strict';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d', { alpha: false });
const score = document.querySelector('#kills');
const status = document.querySelector('#status');
const { width, height } = canvas;

const STEP = 1 / 60;
const GROUND = 176;
const RUN_SPEED = 114;
const ACCELERATION = RUN_SPEED / .1;
const BRAKING = RUN_SPEED / .08;
const TURN_BRAKING = RUN_SPEED / .06;
const LANDING_TICKS = 5;
const GroundPose = { brake: 0, compress: 1, recover: 2 };
const RUN_FRAMES = 8;
const RUN_FRAME_DISTANCE = 6;
const ZOMBIE_SPEED = 38;
const SHOT_SPEED = 420;
const ZOMBIE_HALF_WIDTH = 9;
const FRAME_WIDTH = 44;
const FRAME_HEIGHT = 38;
const ARROW_HALF_LENGTH = 8;
const FIREBALL_RADIUS = 3;
const FIRE_SIZE = 48;
const EXPLOSION_FRAMES = 5;
const TICKS_PER_FRAME = 5;
const Frame = { idle: 0, jump: 3, shoot: 4, shamble: 5, arrow: 7 };

const player = {
  hero: 'archer', x: 82, y: GROUND, vx: 0, vy: 0, facing: 1,
  runDistance: null, braking: false, landing: 0, release: 0,
};
const zombie = { x: 0, stride: 0 };
const impact = { x: 0, frame: Frame.shamble, remaining: 0 };
const shots = [];
const explosions = [];
const particles = [];
const pressed = new Set();
const controls = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space']);

let camera = 0;
let kills = 0;
let wantsJump = false;
let wantsShot = false;
let lastFrame;
let accumulator = 0;

const heroButtons = document.querySelectorAll('[data-hero]');
const action = document.querySelector('#action');

function selectHero(hero) {
  player.hero = hero;
  player.release = 0;
  action.textContent = hero === 'mage' ? 'Cast' : 'Shoot';
  for (const button of heroButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.hero === hero));
  }
}

function bindControls() {
  for (const button of heroButtons) {
    button.addEventListener('click', () => selectHero(button.dataset.hero));
  }
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Digit1' || event.code === 'Digit2') {
      if (!event.repeat) selectHero(event.code === 'Digit1' ? 'archer' : 'mage');
      return;
    }
    if (!controls.has(event.code)) return;
    event.preventDefault();
    if (event.repeat || pressed.has(event.code)) return;
    pressed.add(event.code);
    if (event.code === 'ArrowUp') wantsJump = true;
    if (event.code === 'Space') wantsShot = true;
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', clearInput);
}

function clearInput() {
  pressed.clear();
  player.vx = 0;
  player.braking = false;
  player.runDistance = null;
  wantsJump = false;
  wantsShot = false;
  lastFrame = undefined;
  accumulator = 0;
}

function spawnZombie() {
  zombie.x = camera + width + 24;
  zombie.stride = 0;
}

function shambleFrame() {
  return Frame.shamble + (Math.floor(zombie.stride * 4) % 2);
}

function kickUp(x, direction, pairs) {
  for (let i = 0; i < pairs; i++) {
    const origin = x + Math.random() * 4 - 2;
    const speed = direction * (20 + 45 * (i + Math.random()) / pairs);
    particles.push({
      grass: false, x: origin, y: GROUND - 1, vx: speed * .65, vy: -10 - Math.random() * 18,
      life: .22 + Math.random() * .14, age: 0,
    }, {
      grass: true, x: origin, y: GROUND - 1, vx: speed, vy: -44 - Math.random() * 45,
      life: .4, age: 0,
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += STEP;
    if (p.grass) p.vy += 460 * STEP;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    if (p.age >= p.life || p.y >= GROUND) particles.splice(i, 1);
  }
}

function movePlayer() {
  const wasBraking = player.braking;
  const previousDistance = player.runDistance ?? 0;
  const move = Number(pressed.has('ArrowRight')) - Number(pressed.has('ArrowLeft'));
  if (move) player.facing = move;
  const reversing = move * player.vx < 0;
  const rate = reversing ? TURN_BRAKING : move ? ACCELERATION : BRAKING;
  const target = reversing ? 0 : move * RUN_SPEED;
  const change = rate * STEP;
  player.vx += Math.max(-change, Math.min(change, target - player.vx));
  const previousX = player.x;
  player.x = Math.max(19, player.x + player.vx * STEP);
  if (player.x === 19 && player.vx < 0) player.vx = 0;
  player.braking = player.vx !== 0 && (!move || reversing);

  if (player.landing) player.landing--;
  if (wantsJump && player.y === GROUND) {
    player.vy = -215;
    player.landing = 0;
  }
  wantsJump = false;
  if (player.y < GROUND || player.vy < 0) {
    player.vy += 550 * STEP;
    player.y = Math.min(GROUND, player.y + player.vy * STEP);
    if (player.y === GROUND) {
      player.vy = 0;
      player.landing = LANDING_TICKS;
    }
  }

  const distance = Math.abs(player.x - previousX);
  player.runDistance = distance && player.y === GROUND && !player.braking && !player.landing
    ? (previousDistance + distance) % (RUN_FRAMES * RUN_FRAME_DISTANCE)
    : null;

  // The rear boot pushes off on frames 2 and 6 of the eight-frame loop.
  const halfStride = RUN_FRAME_DISTANCE * RUN_FRAMES / 2;
  if (player.landing === LANDING_TICKS) {
    kickUp(player.x - 6, -1, 5);
    kickUp(player.x + 6, 1, 5);
  } else if (player.y === GROUND && player.braking && !wasBraking) {
    const skid = Math.sign(player.vx);
    kickUp(player.x + 10 * skid, skid, 6);
  } else if (player.runDistance !== null &&
      previousDistance % halfStride < 2 * RUN_FRAME_DISTANCE &&
      player.runDistance % halfStride >= 2 * RUN_FRAME_DISTANCE) {
    kickUp(player.x - 5 * player.facing, -player.facing, 2);
  }

  camera = Math.max(0, player.x - 132);
}

function update() {
  updateParticles();
  movePlayer();
  player.release = Math.max(0, player.release - STEP);
  impact.remaining = Math.max(0, impact.remaining - STEP);

  for (let i = explosions.length - 1; i >= 0; i--) {
    explosions[i].age++;
    if (explosions[i].age >= EXPLOSION_FRAMES * TICKS_PER_FRAME) explosions.splice(i, 1);
  }

  if (wantsShot) {
    shots.push({
      x: player.x + player.facing * (player.hero === 'mage' ? 16 : 12),
      y: player.y - 17,
      facing: player.facing,
      hero: player.hero,
    });
    player.release = .13;
    wantsShot = false;
  }

  const previousZombieX = zombie.x;
  zombie.x -= ZOMBIE_SPEED * STEP;
  zombie.stride = (zombie.stride + STEP) % 1;
  const zombieOnScreen = zombie.x >= camera && zombie.x < camera + width;
  let hit = false;
  let remaining = 0;
  for (const shot of shots) {
    const tipOffset = shot.facing * (shot.hero === 'mage' ? FIREBALL_RADIUS : ARROW_HALF_LENGTH);
    const start = shot.x + tipOffset - previousZombieX;
    shot.x += shot.facing * SHOT_SPEED * STEP;
    const end = shot.x + tipOffset - zombie.x;
    if (zombieOnScreen && !hit && shot.y >= GROUND - 31 && shot.y <= GROUND - 3 &&
        Math.min(start, end) <= ZOMBIE_HALF_WIDTH &&
        Math.max(start, end) >= -ZOMBIE_HALF_WIDTH) {
      hit = true;
      if (shot.hero === 'mage') {
        explosions.push({ x: zombie.x, y: shot.y, age: 0 });
      }
      continue;
    }
    if (shot.x >= camera - 32 && shot.x <= camera + width + 64) {
      shots[remaining++] = shot;
    }
  }
  shots.length = remaining;

  if (hit) {
    score.value = String(++kills);
    impact.x = zombie.x;
    impact.frame = shambleFrame();
    impact.remaining = .18;
  }
  if (hit || zombie.x < camera - FRAME_WIDTH / 2) spawnZombie();
}

function drawStrip(atlas, row, stripHeight, y, speed) {
  const offset = Math.floor(camera * speed) % atlas.width;
  const first = Math.min(width, atlas.width - offset);
  context.drawImage(atlas, offset, row, first, stripHeight, 0, y, first, stripHeight);
  if (first < width) {
    const rest = width - first;
    context.drawImage(atlas, 0, row, rest, stripHeight, first, y, rest, stripHeight);
  }
}

function drawSprite(atlas, frame, x, feet, facing = 1, row = 0) {
  context.setTransform(facing, 0, 0, 1, Math.round(x - camera), Math.round(feet));
  context.drawImage(atlas, frame * FRAME_WIDTH, row * FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT,
    -FRAME_WIDTH / 2, -FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT);
  context.setTransform(1, 0, 0, 1, 0, 0);
}

// The first cell is the flying fireball. The next five show its impact.
function drawFire(fire, frame, x, y, facing = 1) {
  context.setTransform(facing, 0, 0, 1, Math.round(x - camera), Math.round(y));
  context.drawImage(fire, frame * FIRE_SIZE, 0, FIRE_SIZE, FIRE_SIZE,
    -FIRE_SIZE / 2, -FIRE_SIZE / 2, FIRE_SIZE, FIRE_SIZE);
  context.resetTransform();
}

function drawParticles() {
  for (const p of particles) {
    const x = Math.round(p.x - camera);
    const y = Math.round(p.y);
    const progress = p.age / p.life;
    if (p.grass) {
      const tilt = Math.sign(p.vx) * (p.vy < 0 ? 1 : -1);
      context.fillStyle = '#73953d';
      context.fillRect(x, y, 1, 2);
      context.fillStyle = '#c3dc62';
      context.fillRect(x + tilt, y - 1, 1, 2);
    } else {
      const radius = progress < .15 || progress > .65 ? 1 : 2;
      context.globalAlpha = .8 * (1 - progress);
      context.fillStyle = '#ba9064';
      context.fillRect(x - radius, y - radius + 1, 2 * radius + 1, 2 * radius - 1);
      context.fillStyle = '#f5d69c';
      context.fillRect(x - radius + 1, y - radius, 2 * radius - 1, radius);
      context.globalAlpha = 1;
    }
  }
}

function draw(forest, sprites, mage, fire, running, groundPoses) {
  drawStrip(forest, 0, GROUND, 0, .22);
  drawStrip(forest, GROUND, GROUND, 0, .46);
  drawStrip(forest, GROUND * 2, GROUND, 0, .72);
  drawStrip(forest, GROUND * 3, height - GROUND + 8, GROUND - 8, 1);

  if (impact.remaining > 0) {
    const fade = impact.remaining / .18;
    context.globalAlpha = fade * .65;
    drawSprite(sprites, impact.frame, impact.x + (1 - fade) * 5, GROUND - (1 - fade) * 5);
    context.globalAlpha = 1;
  }
  drawSprite(sprites, shambleFrame(), zombie.x, GROUND);
  const isMage = player.hero === 'mage';
  const row = isMage ? 1 : 0;
  if (player.release || player.y < GROUND) {
    const frame = player.release ? Frame.shoot : Frame.jump;
    drawSprite(isMage ? mage : sprites, frame, player.x, player.y, player.facing);
  } else if (player.landing) {
    const pose = player.landing > 2 ? GroundPose.compress : GroundPose.recover;
    drawSprite(groundPoses, pose, player.x, player.y, player.facing, row);
  } else if (player.braking) {
    drawSprite(groundPoses, GroundPose.brake, player.x, player.y, Math.sign(player.vx), row);
  } else if (player.runDistance !== null) {
    const frame = Math.floor(player.runDistance / RUN_FRAME_DISTANCE);
    drawSprite(running, frame, player.x, player.y, player.facing, row);
  } else {
    drawSprite(isMage ? mage : sprites, Frame.idle, player.x, player.y, player.facing);
  }
  drawParticles();
  for (const shot of shots) {
    if (shot.hero === 'mage') {
      drawFire(fire, 0, shot.x, shot.y, shot.facing);
    } else {
      drawSprite(sprites, Frame.arrow, shot.x, shot.y + 2, shot.facing);
    }
  }
  for (const explosion of explosions) {
    const frame = 1 + Math.floor(explosion.age / TICKS_PER_FRAME);
    drawFire(fire, frame, explosion.x, explosion.y);
  }
}

async function loadImage(path) {
  const image = new Image();
  image.src = path;
  await image.decode();
  return image;
}

async function start() {
  if (!context) throw new Error('Canvas 2D is unavailable.');
  const [forest, sprites, mage, fire, running, groundPoses] = await Promise.all([
    loadImage('assets/forest.webp'),
    loadImage('assets/sprites.png'),
    loadImage('assets/mage.png'),
    loadImage('assets/fire.png'),
    loadImage('assets/running.png'),
    loadImage('assets/ground-poses.png'),
  ]);
  context.imageSmoothingEnabled = false;
  spawnZombie();
  bindControls();
  status.hidden = true;

  function frame(now) {
    accumulator += Math.min((now - (lastFrame ?? now)) / 1000, STEP * 4);
    lastFrame = now;
    while (accumulator >= STEP) {
      update();
      accumulator -= STEP;
    }
    draw(forest, sprites, mage, fire, running, groundPoses);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

start().catch((error) => {
  status.textContent = 'The forest could not load. Refresh to try again.';
  console.error(error);
});
