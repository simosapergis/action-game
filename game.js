'use strict';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d', { alpha: false });
const score = document.querySelector('#kills');
const status = document.querySelector('#status');
const { width, height } = canvas;

const STEP = 1 / 60;
const GROUND = 176;
const RUN_SPEED = 114;
const ZOMBIE_SPEED = 38;
const ARROW_SPEED = 420;
const ZOMBIE_HALF_WIDTH = 9;
const FRAME_WIDTH = 44;
const FRAME_HEIGHT = 38;
const ARROW_HALF_LENGTH = 8;
const Frame = { idle: 0, run: 1, jump: 3, shoot: 4, shamble: 5, arrow: 7 };

const player = { x: 82, y: GROUND, vy: 0, facing: 1, stride: 0, release: 0 };
const zombie = { x: 0, stride: 0 };
const impact = { x: 0, frame: Frame.shamble, remaining: 0 };
const arrows = [];
const pressed = new Set();
const controls = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space']);

let camera = 0;
let kills = 0;
let wantsJump = false;
let wantsShot = false;
let lastFrame;
let accumulator = 0;

function bindKeyboard() {
  window.addEventListener('keydown', (event) => {
    if (!controls.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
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
  player.x = Math.max(19, player.x + move * RUN_SPEED * STEP);
  player.stride = move ? (player.stride + STEP) % 1 : 0;

  if (wantsJump && player.y === GROUND) player.vy = -215;
  wantsJump = false;
  if (player.y < GROUND || player.vy < 0) {
    player.vy += 550 * STEP;
    player.y = Math.min(GROUND, player.y + player.vy * STEP);
    if (player.y === GROUND) player.vy = 0;
  }

  camera = Math.max(0, player.x - 132);
  player.release = Math.max(0, player.release - STEP);
  impact.remaining = Math.max(0, impact.remaining - STEP);

  if (wantsShot) {
    arrows.push({ x: player.x + player.facing * 12, y: player.y - 17, facing: player.facing });
    player.release = .13;
    wantsShot = false;
  }

  const previousZombieX = zombie.x;
  zombie.x -= ZOMBIE_SPEED * STEP;
  zombie.stride = (zombie.stride + STEP) % 1;
  const zombieOnScreen = zombie.x >= camera && zombie.x < camera + width;
  let hit = false;
  let remaining = 0;
  for (const arrow of arrows) {
    const tipOffset = arrow.facing * ARROW_HALF_LENGTH;
    const start = arrow.x + tipOffset - previousZombieX;
    arrow.x += arrow.facing * ARROW_SPEED * STEP;
    const end = arrow.x + tipOffset - zombie.x;
    if (zombieOnScreen && !hit && arrow.y >= GROUND - 31 && arrow.y <= GROUND - 3 &&
        Math.min(start, end) <= ZOMBIE_HALF_WIDTH &&
        Math.max(start, end) >= -ZOMBIE_HALF_WIDTH) {
      hit = true;
      continue;
    }
    if (arrow.x >= camera - 32 && arrow.x <= camera + width + 64) {
      arrows[remaining++] = arrow;
    }
  }
  arrows.length = remaining;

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

function drawSprite(atlas, frame, x, feet, facing = 1) {
  context.setTransform(facing, 0, 0, 1, Math.round(x - camera), Math.round(feet));
  context.drawImage(atlas, frame * FRAME_WIDTH, 0, FRAME_WIDTH, FRAME_HEIGHT,
    -FRAME_WIDTH / 2, -FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT);
  context.setTransform(1, 0, 0, 1, 0, 0);
}

function draw(forest, sprites) {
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
  const playerFrame = player.release > 0 ? Frame.shoot
    : player.y < GROUND ? Frame.jump
    : player.stride ? Frame.run + (Math.floor(player.stride * 8) % 2)
    : Frame.idle;
  drawSprite(sprites, playerFrame, player.x, player.y, player.facing);
  for (const arrow of arrows) {
    drawSprite(sprites, Frame.arrow, arrow.x, arrow.y + 2, arrow.facing);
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
  const [forest, sprites] = await Promise.all([
    loadImage('assets/forest.webp'),
    loadImage('assets/sprites.png'),
  ]);
  context.imageSmoothingEnabled = false;
  spawnZombie();
  bindKeyboard();
  status.hidden = true;

  function frame(now) {
    accumulator += Math.min((now - (lastFrame ?? now)) / 1000, STEP * 4);
    lastFrame = now;
    while (accumulator >= STEP) {
      update();
      accumulator -= STEP;
    }
    draw(forest, sprites);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

start().catch((error) => {
  status.textContent = 'The forest could not load. Refresh to try again.';
  console.error(error);
});
