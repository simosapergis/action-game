'use strict';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d', { alpha: false });
const score = document.querySelector('#kills');
const status = document.querySelector('#status');
const { width, height } = canvas;

const STEP = 1 / 60;
const GROUND = 176;
const RUN_SPEED = 114;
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

const player = { hero: 'archer', x: 82, y: GROUND, vy: 0, facing: 1, runDistance: null, release: 0 };
const zombie = { x: 0, stride: 0 };
const impact = { x: 0, frame: Frame.shamble, remaining: 0 };
const shots = [];
const explosions = [];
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

function update() {
  const move = Number(pressed.has('ArrowRight')) - Number(pressed.has('ArrowLeft'));
  if (move) player.facing = move;
  const previousX = player.x;
  player.x = Math.max(19, player.x + move * RUN_SPEED * STEP);

  if (wantsJump && player.y === GROUND) player.vy = -215;
  wantsJump = false;
  if (player.y < GROUND || player.vy < 0) {
    player.vy += 550 * STEP;
    player.y = Math.min(GROUND, player.y + player.vy * STEP);
    if (player.y === GROUND) player.vy = 0;
  }

  const distance = Math.abs(player.x - previousX);
  player.runDistance = distance && player.y === GROUND
    ? ((player.runDistance ?? 0) + distance) % (RUN_FRAMES * RUN_FRAME_DISTANCE)
    : null;

  camera = Math.max(0, player.x - 132);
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

function draw(forest, sprites, mage, fire, running) {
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
  if (player.runDistance !== null && !player.release) {
    const frame = Math.floor(player.runDistance / RUN_FRAME_DISTANCE);
    drawSprite(running, frame, player.x, player.y, player.facing, isMage ? 1 : 0);
  } else {
    const frame = player.release > 0 ? Frame.shoot : player.y < GROUND ? Frame.jump : Frame.idle;
    drawSprite(isMage ? mage : sprites, frame, player.x, player.y, player.facing);
  }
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
  const [forest, sprites, mage, fire, running] = await Promise.all([
    loadImage('assets/forest.webp'),
    loadImage('assets/sprites.png'),
    loadImage('assets/mage.png'),
    loadImage('assets/fire.png'),
    loadImage('assets/running.png'),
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
    draw(forest, sprites, mage, fire, running);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

start().catch((error) => {
  status.textContent = 'The forest could not load. Refresh to try again.';
  console.error(error);
});
