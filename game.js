'use strict';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d', { alpha: false });
const score = document.querySelector('#kills');
const status = document.querySelector('#status');
const defeat = document.querySelector('#defeat');
const outcome = document.querySelector('#outcome');
const continueButton = document.querySelector('#continue');
const restartButton = document.querySelector('#restart');
const { width: desktopWidth, height } = canvas;
let width = desktopWidth;

const STEP = 1 / 60;
const GROUND = 176;
const RUN_SPEED = 114;
const ACCELERATION = RUN_SPEED / .1;
const BRAKING = RUN_SPEED / .08;
const TURN_BRAKING = RUN_SPEED / .06;
const LANDING_TICKS = 5;
const GroundPose = { brake: 0, compress: 1, recover: 2 };
const Transition = { lean: 0, drive: 1, plant: 2, pivot: 3, pushOff: 4, lift: 5 };
const JUMP_SPEED = 215;
const GRAVITY = 550;
const IDLE_FRAMES = 32;
const IDLE_FRAME_TICKS = 6;
const RUN_FRAMES = 8;
const RUN_FRAME_DISTANCE = 6;
const ZOMBIE_SPEED = 38;
const ZOMBIE_FRAMES = 8;
const ZOMBIE_FRAME_DISTANCE = 4;
const DEATH_FRAME_TICKS = 6;
const DEATH_FADE_TICKS = 12;
const DEATH_TICKS = ZOMBIE_FRAMES * DEATH_FRAME_TICKS + DEATH_FADE_TICKS;
const ZombieRow = { walk: 0, collapse: 1, burn: 2, swipe: 3 };
const SWIPE_RANGE = 24;
const SWIPE_FRAME_TICKS = 5;
const CONTACT_TICK = 4 * SWIPE_FRAME_TICKS;
const SWIPE_CYCLE_TICKS = ZOMBIE_FRAMES * SWIPE_FRAME_TICKS + 30;
const REACTION_FRAMES = 5;
const REACTION_FRAME_TICKS = 3;
const MAX_HP = 100;
const SWIPE_DAMAGE = 20;
const POTION_CHANCE = .3;
const POTION_HEAL = 40;
const POTION_LIFETIME = 20;
const HEAL_DISPLAY_TIME = .8;
const FALL_FRAMES = 8;
const FALL_FRAME_TICKS = 6;
const FALL_DURATION = FALL_FRAMES * FALL_FRAME_TICKS;
const SHOT_SPEED = 420;
const ZOMBIE_HALF_WIDTH = 9;
const FRAME_WIDTH = 44;
const FRAME_HEIGHT = 38;
const ARROW_HALF_LENGTH = 8;
const FIREBALL_RADIUS = 3;
const FIRE_SIZE = 48;
const EXPLOSION_FRAMES = 5;
const TICKS_PER_FRAME = 5;
const ATTACK_FRAMES = 7;
const ATTACK_FRAME_TICKS = 3;
const RELEASE_FRAME = 3;
const STRIKE_TICK = Math.ceil((blueThunderclap.rise + blueThunderclap.delay) / STEP);
const STRIKE_HOLD = Math.ceil(blueThunderclap.hold / STEP);
const CAST_TICKS = STRIKE_TICK + STRIKE_HOLD + Math.ceil(.48 / STEP);
const Frame = { jump: 3, arrow: 7 };

const heroNames = { archer: 'Archer', mage: 'Mage' };
const health = { archer: MAX_HP, mage: MAX_HP };
const initialPlayer = {
  hero: 'archer', x: 82, y: GROUND, vx: 0, vy: 0, facing: 1,
  runDistance: null, braking: false, turning: false, landing: 0, attackTick: null, attack: null, strikeX: null, hitTick: null,
};
const player = { ...initialPlayer };
let fallTick = null;
const pack = [];
const PACK_SIZE = 3;
const PACK_SPACING = 32;
const BEAST_HP = 100;
const SPLASH_DAMAGE = 50;
const STAGGER_TICKS = 18;
const deaths = [];
const shots = [];
const clusters = [];
const arrowFX = arrowEffects(context, GROUND);
const CLUSTER_DRAW = Math.round(.56 / STEP);
const CLUSTER_RECOVERY = 5;
const SPLASH_RADIUS = blueThunderclap.radius;
const particles = [];
const potions = [];
let healNotice = null;
const pressed = new Set();
const controls = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'KeyF']);

let camera = 0;
let idleTick = 0;
let kills = 0;
let wantsJump = false;
let queuedAttack = null;
let lastFrame;
let accumulator = 0;

const heroButtons = document.querySelectorAll('[data-hero]');
const action = document.querySelector('#action');
const touchPrimary = document.querySelector('#touch-primary');
const touchSecondary = document.querySelector('#touch-secondary');
const touchScore = document.querySelector('#touch-kills');
const stick = document.querySelector('.stick');
const mobilePortrait = matchMedia('(max-width: 960px) and (pointer: coarse) and (orientation: portrait)');
const mobileLandscape = matchMedia('(max-width: 960px) and (pointer: coarse) and (orientation: landscape)');
let stickPointer = null;
let stickTilt = 0;
let stickJumpReady = true;

function updateHeroes() {
  touchPrimary.disabled = touchSecondary.disabled = stick.disabled = fallTick !== null;
  for (const button of heroButtons) {
    const hero = button.dataset.hero;
    const hp = health[hero];
    button.setAttribute('aria-pressed', String(hero === player.hero));
    button.disabled = !hp || (fallTick !== null && fallTick < FALL_DURATION);
    button.classList.toggle('low', hp <= MAX_HP * .4);
    button.style.setProperty('--health', hp / MAX_HP * 100 + '%');
    button.querySelector('.hp').textContent = hp + ' HP';
  }
}

function selectHero(hero) {
  if (!health[hero] || hero === player.hero || (fallTick !== null && defeat.hidden)) return;
  if (fallTick !== null) {
    fallTick = null;
    defeat.hidden = true;
    Object.assign(player, initialPlayer, { x: player.x, facing: player.facing });
  }
  player.hero = hero;
  player.attackTick = null;
  player.attack = null;
  player.hitTick = null;
  queuedAttack = null;
  action.textContent = hero === 'mage' ? 'Fireball' : 'Shoot';
  document.querySelector('#secondary').textContent = hero === 'mage' ? 'Blue Thunderclap' : 'Cluster Shot';
  touchPrimary.textContent = hero === 'mage' ? 'Fireball' : 'Arrow';
  touchSecondary.setAttribute('aria-label', hero === 'mage' ? 'Blue Thunderclap' : 'Cluster Shot');
  updateHeroes();
}

function restart() {
  clearInput();
  fallTick = null;
  defeat.hidden = true;
  for (const hero of Object.keys(health)) health[hero] = MAX_HP;
  Object.assign(player, initialPlayer, { hero: player.hero });
  clusters.length = shots.length = deaths.length = particles.length = potions.length = 0;
  healNotice = null;
  camera = kills = idleTick = 0;
  score.value = touchScore.value = '0';
  spawnPack();
  updateHeroes();
}

function takeHit() {
  player.hitTick = 0;
  health[player.hero] = Math.max(0, health[player.hero] - SWIPE_DAMAGE);
  if (!health[player.hero]) {
    fallTick = 0;
    healNotice = null;
    pressed.clear();
    resetStick();
    queuedAttack = null;
    wantsJump = false;
    player.attackTick = null;
    player.attack = null;
    player.vy = 0;
    clusters.length = shots.length = 0;
  }
  updateHeroes();
}

function updateFall() {
  if (fallTick === FALL_DURATION) return;
  fallTick++;
  updateParticles();
  player.vy += GRAVITY * STEP;
  player.y = Math.min(GROUND, player.y + player.vy * STEP);
  for (const zombie of pack) {
    if (zombie.swipeTick !== null && zombie.swipeTick < ZOMBIE_FRAMES * SWIPE_FRAME_TICKS) zombie.swipeTick++;
  }
  if (fallTick === FALL_DURATION) {
    const survivor = Object.keys(health).find(hero => health[hero] > 0);
    outcome.textContent = survivor ? heroNames[player.hero] + ' fell' : 'Game over';
    continueButton.hidden = !survivor;
    if (survivor) {
      continueButton.dataset.hero = survivor;
      continueButton.textContent = 'Play as ' + heroNames[survivor];
    }
    defeat.hidden = false;
    updateHeroes();
    (survivor ? continueButton : restartButton).focus({ preventScroll: true });
  }
}

function bindControls() {
  continueButton.addEventListener('click', () => selectHero(continueButton.dataset.hero));
  restartButton.addEventListener('click', restart);
  bindFullscreen();
  for (const button of heroButtons) {
    button.addEventListener('click', () => selectHero(button.dataset.hero));
  }
  for (const button of [touchPrimary, touchSecondary]) {
    const special = button === touchSecondary;
    button.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' && event.button === 0) queueAttack(special);
    });
    button.addEventListener('click', (event) => {
      if (event.detail === 0 || event.pointerType !== 'touch') queueAttack(special);
    });
  }
  stick.addEventListener('pointerdown', (event) => {
    if (stickPointer !== null || event.button !== 0 || fallTick !== null) return;
    stickPointer = event.pointerId;
    stick.setPointerCapture(stickPointer);
    updateStick(event);
  });
  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId === stickPointer) updateStick(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, (event) => {
      if (event.pointerId === stickPointer) resetStick();
    });
  }
  window.addEventListener('resize', resetStick);
  window.addEventListener('keydown', (event) => {
    if (mobilePortrait.matches || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!defeat.hidden && event.code === 'KeyR' && !event.repeat) restart();
    if (event.code === 'Digit1' || event.code === 'Digit2') {
      if (!event.repeat) selectHero(event.code === 'Digit1' ? 'archer' : 'mage');
      return;
    }
    if (fallTick !== null || !controls.has(event.code)) return;
    event.preventDefault();
    if (event.repeat || pressed.has(event.code)) return;
    pressed.add(event.code);
    if (event.code === 'ArrowUp') wantsJump = true;
    if (event.code === 'Space') queueAttack(false);
    if (event.code === 'KeyF') queueAttack(true);
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', clearInput);
  mobilePortrait.addEventListener('change', clearInput);
  document.addEventListener('visibilitychange', clearInput);
}

function bindFullscreen() {
  const button = document.querySelector('#touch-fullscreen');
  const message = document.querySelector('#fullscreen-status');
  if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) return;
  button.hidden = false;
  let autoEnter = false;

  function enterFullscreen() {
    autoEnter = false;
    return document.documentElement.requestFullscreen();
  }

  function tryAutomaticFullscreen() {
    if (!autoEnter || !mobileLandscape.matches || document.fullscreenElement ||
        !navigator.userActivation?.isActive) return;
    enterFullscreen().catch(() => {
      // The manual button remains available if the browser blocks this attempt.
    });
  }

  function armFullscreen() {
    autoEnter = mobileLandscape.matches && !document.fullscreenElement;
    tryAutomaticFullscreen();
  }

  mobileLandscape.addEventListener('change', armFullscreen);
  armFullscreen();
  // Touch input activates fullscreen on release, including a joystick drag.
  document.addEventListener('pointerup', (event) => {
    if (event.target !== button) tryAutomaticFullscreen();
  });
  document.addEventListener('click', (event) => {
    if (event.target !== button) tryAutomaticFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    button.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
    message.hidden = true;
  });
  button.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await enterFullscreen();
    } catch {
      message.textContent = 'Fullscreen is unavailable in this browser window.';
      message.hidden = false;
    }
  });
}

function bindCanvasSize() {
  const stage = canvas.parentElement;
  function resizeCanvas() {
    const bounds = stage.getBoundingClientRect();
    const nextWidth = mobileLandscape.matches && bounds.height > 0
      ? Math.max(1, Math.round(height * bounds.width / bounds.height))
      : desktopWidth;
    if (width === nextWidth) return;
    width = canvas.width = nextWidth;
    context.imageSmoothingEnabled = false;
  }

  new ResizeObserver(resizeCanvas).observe(stage);
  mobileLandscape.addEventListener('change', resizeCanvas);
  resizeCanvas();
}

function queueAttack(special) {
  if (fallTick !== null) return;
  queuedAttack = special ? (player.hero === 'mage' ? 'lightning' : 'cluster') : 'primary';
}

function updateStick(event) {
  const bounds = stick.getBoundingClientRect();
  const travel = bounds.width * .22;
  const dx = (event.clientX - bounds.left - bounds.width / 2) / travel;
  const dy = (event.clientY - bounds.top - bounds.height / 2) / travel;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const horizontal = dx / distance;
  const vertical = dy / distance;
  stick.style.setProperty('--stick-x', horizontal * travel + 'px');
  stick.style.setProperty('--stick-y', vertical * travel + 'px');
  stickTilt = Math.sign(horizontal) * Math.max(0, (Math.abs(horizontal) - .18) / .82);
  if (vertical > -.3) stickJumpReady = true;
  if (vertical < -.56 && stickJumpReady) {
    stickJumpReady = false;
    wantsJump = true;
  }
}

function resetStick() {
  const pointer = stickPointer;
  stickPointer = null;
  if (pointer !== null && stick.hasPointerCapture(pointer)) stick.releasePointerCapture(pointer);
  stickTilt = 0;
  stickJumpReady = true;
  stick.style.removeProperty('--stick-x');
  stick.style.removeProperty('--stick-y');
}

function clearInput() {
  pressed.clear();
  resetStick();
  player.vx = 0;
  player.braking = false;
  player.turning = false;
  player.runDistance = null;
  wantsJump = false;
  queuedAttack = null;
  lastFrame = undefined;
  accumulator = 0;
}

function spawnPack() {
  pack.length = 0;
  for (let i = 0; i < PACK_SIZE; i++) {
    const x = camera + width + 24 + i * PACK_SPACING;
    pack.push({ x, previousX: x, stride: i * 9, swipeTick: null, hp: BEAST_HP, stagger: 0 });
  }
}

function onScreen(zombie) {
  return zombie.x >= camera && zombie.x < camera + width;
}

function lightningTarget() {
  let nearest = null;
  for (const zombie of pack) {
    if (onScreen(zombie) && (!nearest || Math.abs(zombie.x - player.x) < Math.abs(nearest.x - player.x))) {
      nearest = zombie;
    }
  }
  return nearest;
}

function inSwipeRange(zombie) {
  const gap = zombie.x - player.x;
  return gap >= 0 && gap <= SWIPE_RANGE && player.y >= GROUND - 20;
}

function updateZombie(zombie, ahead) {
  zombie.previousX = zombie.x;
  if (zombie.stagger > 0) {
    zombie.stagger--;
    return;
  }
  if (zombie.swipeTick !== null) {
    zombie.swipeTick++;
    if (zombie.swipeTick < SWIPE_CYCLE_TICKS) return;
    zombie.swipeTick = null;
  }
  if (inSwipeRange(zombie)) {
    zombie.swipeTick = 0;
    return;
  }
  // Keep the pack in order when the front zombie stops to swipe.
  if (ahead && zombie.x - ahead.x < PACK_SPACING + ZOMBIE_SPEED * STEP) return;
  zombie.x -= ZOMBIE_SPEED * STEP;
  zombie.stride = (zombie.stride + ZOMBIE_SPEED * STEP) % (ZOMBIE_FRAMES * ZOMBIE_FRAME_DISTANCE);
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
  const keyboardMove = Number(pressed.has('ArrowRight')) - Number(pressed.has('ArrowLeft'));
  const move = keyboardMove || stickTilt;
  if (move) player.facing = Math.sign(move);
  player.turning = move * player.vx < 0;
  const rate = player.turning ? TURN_BRAKING : move ? ACCELERATION : BRAKING;
  const target = player.turning ? 0 : move * RUN_SPEED;
  const change = rate * STEP;
  player.vx += Math.max(-change, Math.min(change, target - player.vx));
  const previousX = player.x;
  player.x = Math.max(19, player.x + player.vx * STEP);
  if (player.x === 19 && player.vx < 0) player.vx = 0;
  player.braking = player.vx !== 0 && (!move || player.turning);

  if (player.landing) player.landing--;
  if (wantsJump && player.y === GROUND) {
    player.vy = -JUMP_SPEED;
    player.landing = 0;
  }
  wantsJump = false;
  if (player.y < GROUND || player.vy < 0) {
    player.vy += GRAVITY * STEP;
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

function projectileFrame() {
  if (player.attack !== 'cluster') return Math.floor(player.attackTick / ATTACK_FRAME_TICKS);
  if (player.attackTick < CLUSTER_DRAW) return Math.floor(RELEASE_FRAME * player.attackTick / CLUSTER_DRAW);
  return RELEASE_FRAME + Math.floor((player.attackTick - CLUSTER_DRAW) / CLUSTER_RECOVERY);
}

function updateAttack() {
  if (player.attackTick !== null) {
    player.attackTick++;
    const finished = player.attack === 'lightning' ? player.attackTick >= CAST_TICKS : projectileFrame() >= ATTACK_FRAMES;
    if (finished) {
      player.attackTick = null;
      player.attack = null;
    }
  }
  // Keep one extra press buffered until the current follow-through finishes.
  if (queuedAttack && player.attackTick === null) {
    player.attack = queuedAttack;
    player.strikeX = null;
    player.attackTick = 0;
    queuedAttack = null;
  }
  const release = player.attack === 'cluster' ? CLUSTER_DRAW : RELEASE_FRAME * ATTACK_FRAME_TICKS;
  if (player.attack !== 'lightning' && player.attackTick === release) {
    shots.push({
      x: player.x,
      cluster: player.attack === 'cluster',
      launchOffset: player.hero === 'mage' ? 16 : 12,
      y: player.y - 17,
      facing: player.facing,
      hero: player.hero,
    });
  }
}

function updatePotions() {
  if (healNotice) {
    healNotice.age += STEP;
    if (healNotice.age >= HEAL_DISPLAY_TIME) healNotice = null;
  }
  const hero = player.hero;
  for (let i = potions.length - 1; i >= 0; i--) {
    const drop = potions[i];
    drop.age += STEP;
    if (drop.age >= POTION_LIFETIME) {
      potions.splice(i, 1);
      continue;
    }
    if (health[hero] === MAX_HP || Math.abs(drop.x - player.x) > 12 || player.y < GROUND - 16) continue;
    const amount = Math.min(POTION_HEAL, MAX_HP - health[hero]);
    health[hero] += amount;
    potions.splice(i, 1);
    healNotice = { amount, x: player.x, y: player.y - FRAME_HEIGHT, age: 0 };
    updateHeroes();
  }
}

function update() {
  if (fallTick !== null) {
    updateFall();
    return;
  }
  // Keep the wind phase continuous across movement and character changes.
  idleTick = (idleTick + 1) % (IDLE_FRAMES * IDLE_FRAME_TICKS);
  updateParticles();
  movePlayer();
  updatePotions();
  if (player.hitTick !== null) {
    player.hitTick++;
    if (player.hitTick >= REACTION_FRAMES * REACTION_FRAME_TICKS) player.hitTick = null;
  }
  for (let i = deaths.length - 1; i >= 0; i--) {
    deaths[i].age++;
    if (deaths[i].age >= DEATH_TICKS) deaths.splice(i, 1);
  }

  updateAttack();

  for (let i = 0; i < pack.length; i++) updateZombie(pack[i], pack[i - 1]);
  if (player.attack === 'lightning' && player.attackTick === STRIKE_TICK) strikePack();
  updateClusters();
  updateShots();

  for (let i = pack.length - 1; i >= 0; i--) {
    const zombie = pack[i];
    if (!zombie.hp || zombie.x < camera - FRAME_WIDTH / 2) pack.splice(i, 1);
  }
  if (!pack.length) spawnPack();
  // Resolve swipes last so defeated or staggered zombies cannot hit back.
  for (const zombie of pack) {
    if (zombie.swipeTick === CONTACT_TICK && inSwipeRange(zombie)) takeHit();
    if (fallTick !== null) break;
  }
}

function defeatZombie(zombie, row, facing, y, age = 0) {
  zombie.hp = 0;
  deaths.push({ x: zombie.x, y, facing, age, row });
  score.value = touchScore.value = String(++kills);
  if (Math.random() < POTION_CHANCE) potions.push({ x: zombie.x, age: 0 });
}

function strikePack() {
  const target = lightningTarget();
  if (!target) return;
  player.strikeX = target.x - 4;
  // Resolve damage once. The second flash stays on the original impact.
  defeatZombie(target, ZombieRow.collapse, 1, GROUND - 32, -STRIKE_HOLD);
  for (const zombie of nearbyBeasts(target)) splash(zombie, blueThunderclap.edge);
}

function nearbyBeasts(target) {
  return pack.filter(z => z !== target && z.hp > 0 && Math.abs(z.x - target.x) <= SPLASH_RADIUS);
}

function splash(zombie, color) {
  if (zombie.hp <= SPLASH_DAMAGE) {
    defeatZombie(zombie, ZombieRow.collapse, 1, GROUND - 32);
  } else {
    zombie.hp -= SPLASH_DAMAGE;
    zombie.swipeTick = null;
    zombie.stagger = STAGGER_TICKS;
    zombie.sparkColor = color;
  }
}

function launchCluster(target, shot) {
  defeatZombie(target, ZombieRow.collapse, shot.facing, shot.y);
  // Assign each neighbor once at impact. Unassigned charges are visual only.
  const neighbors = nearbyBeasts(target).sort((a,b) => Math.abs(a.x-target.x) - Math.abs(b.x-target.x));
  const charges = clusterTimes.map((time,i) => ({
    tick: Math.ceil(time / STEP),
    victim: neighbors[i-1],
    x: target.x + i * shot.facing * PACK_SPACING,
  }));
  clusters.push({ x: target.x, y: shot.y, facing: shot.facing, age: 0, charges });
}

function updateClusters() {
  for (let i = clusters.length - 1; i >= 0; i--) {
    const burst = clusters[i];
    burst.age++;
    for (const charge of burst.charges) {
      const victim = charge.victim;
      if (!victim || !victim.hp || !pack.includes(victim)) continue;
      charge.x = victim.x;
      if (burst.age === charge.tick) {
        splash(victim, clusterColors[1]);
        charge.victim = null;
      }
    }
    if (burst.age * STEP > clusterTimes.at(-1) + 1.35) clusters.splice(i, 1);
  }
}

function updateShots() {
  let remaining = 0;
  for (const shot of shots) {
    const tipOffset = shot.facing * (shot.hero === 'mage' ? FIREBALL_RADIUS : ARROW_HALF_LENGTH);
    const start = shot.x + (shot.launchOffset ? 0 : tipOffset);
    shot.x += shot.facing * (shot.launchOffset + SHOT_SPEED * STEP);
    shot.launchOffset = 0;
    const end = shot.x + tipOffset;
    let victim = null;
    if (shot.y >= GROUND - 31 && shot.y <= GROUND - 3) {
      // Sweep in travel order, including the point-blank launch gap.
      for (let i = 0; i < pack.length; i++) {
        const zombie = pack[shot.facing === 1 ? i : pack.length - 1 - i];
        if (!zombie.hp || !onScreen(zombie)) continue;
        const from = start - zombie.previousX;
        const to = end - zombie.x;
        if (Math.min(from, to) <= ZOMBIE_HALF_WIDTH && Math.max(from, to) >= -ZOMBIE_HALF_WIDTH) {
          victim = zombie;
          break;
        }
      }
    }
    if (victim && shot.cluster) {
      launchCluster(victim, shot);
    } else if (victim) {
      defeatZombie(victim, shot.hero === 'mage' ? ZombieRow.burn : ZombieRow.collapse, shot.facing, shot.y);
    } else if (shot.x >= camera - 32 && shot.x <= camera + width + 64) {
      shots[remaining++] = shot;
    }
  }
  shots.length = remaining;
}

function drawStrip(atlas, row, stripHeight, y, speed) {
  let offset = Math.floor(camera * speed) % atlas.width;
  for (let x = 0; x < width;) {
    const length = Math.min(width - x, atlas.width - offset);
    context.drawImage(atlas, offset, row, length, stripHeight, x, y, length, stripHeight);
    x += length;
    offset = 0;
  }
}

function drawSprite(atlas, frame, x, feet, facing = 1, row = 0, cropTop = 0) {
  context.setTransform(facing, 0, 0, 1, Math.round(x - camera), Math.round(feet));
  const h = FRAME_HEIGHT - cropTop;
  context.drawImage(atlas, frame * FRAME_WIDTH, row * FRAME_HEIGHT + cropTop, FRAME_WIDTH, h,
    -FRAME_WIDTH / 2, -h, FRAME_WIDTH, h);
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

function transitionPose() {
  if (player.y < GROUND) {
    const ascentTime = (player.vy + JUMP_SPEED) / GRAVITY;
    if (ascentTime < .06) return Transition.pushOff;
    if (ascentTime < .12) return Transition.lift;
  } else if (!player.landing) {
    const speed = Math.abs(player.vx);
    if (player.turning) return speed > RUN_SPEED / 3 ? Transition.plant : Transition.pivot;
    if (player.runDistance !== null && speed < RUN_SPEED) {
      return speed <= RUN_SPEED / 2 ? Transition.lean : Transition.drive;
    }
  }
  return null;
}

function drawZombies(zombies) {
  for (const death of deaths) {
    const frame = Math.min(ZOMBIE_FRAMES - 1, Math.floor(Math.max(0, death.age) / DEATH_FRAME_TICKS));
    const recoil = Math.min(Math.max(0, death.age), 10) * .6 * death.facing;
    context.globalAlpha = Math.min(1, (DEATH_TICKS - death.age) / DEATH_FADE_TICKS);
    drawSprite(zombies, frame, death.x + recoil, GROUND, death.facing, death.row);
    context.globalAlpha = 1;
  }
  for (const zombie of pack) {
    const swiping = zombie.swipeTick !== null;
    const frame = swiping ? Math.min(ZOMBIE_FRAMES - 1, Math.floor(zombie.swipeTick / SWIPE_FRAME_TICKS))
      : Math.floor(zombie.stride / ZOMBIE_FRAME_DISTANCE);
    const recoil = Math.round(3 * zombie.stagger / STAGGER_TICKS);
    drawSprite(zombies, frame, zombie.x + recoil, GROUND, 1, swiping ? ZombieRow.swipe : ZombieRow.walk);
    if (zombie.hp < BEAST_HP) {
      const x = Math.round(zombie.x - camera);
      context.fillStyle = '#100b20';
      context.fillRect(x - 9, GROUND - 40, 18, 4);
      context.fillStyle = '#ffac62';
      context.fillRect(x - 8, GROUND - 39, Math.round(16 * zombie.hp / BEAST_HP), 2);
      if (zombie.stagger) {
        context.fillStyle = zombie.sparkColor;
        for (let i = 0; i < 9; i++) {
          const phase = i * 2.4 + zombie.stagger * .24;
          context.fillRect(x + Math.round(12 * Math.cos(phase)), GROUND - 17 + Math.round(15 * Math.sin(phase)), 2, 2);
        }
      }
    }
  }
}

function drawPotions(potion) {
  context.save();
  for (const drop of potions) {
    const x = Math.round(drop.x - camera);
    const bounce = Math.sin(Math.PI * Math.min(1, drop.age / .45));
    const y = GROUND - potion.height - Math.round(12 * bounce + Math.sin(drop.age * 5));
    context.globalAlpha = Math.min(1, POTION_LIFETIME - drop.age);
    context.drawImage(potion, x - 6, y);
    if (drop.age % 1 < .4) {
      context.fillStyle = '#fff6bc';
      context.fillRect(x + 5, y + 1, 5, 1);
      context.fillRect(x + 7, y - 1, 1, 5);
    }
  }
  if (healNotice) {
    const x = Math.round(healNotice.x - camera);
    const y = Math.round(healNotice.y - healNotice.age * 16);
    const label = '+' + healNotice.amount + ' HP';
    context.globalAlpha = Math.min(1, (HEAL_DISPLAY_TIME - healNotice.age) * 4);
    context.font = 'bold 9px monospace';
    context.textAlign = 'center';
    context.fillStyle = '#101523';
    context.fillText(label, x, y + 1);
    context.fillStyle = '#97ffac';
    context.fillText(label, x, y);
  }
  context.restore();
}

function draw({ forest, sprites, mage, fire, running, groundPoses, transitions, idle, attacks, zombies, reactions, fall, potion }) {
  drawStrip(forest, 0, GROUND, 0, .22);
  drawStrip(forest, GROUND, GROUND, 0, .46);
  drawStrip(forest, GROUND * 2, GROUND, 0, .72);
  drawStrip(forest, GROUND * 3, height - GROUND + 8, GROUND - 8, 1);

  const isMage = player.hero === 'mage';
  const row = isMage ? 1 : 0;
  const transition = transitionPose();
  const moving = player.runDistance !== null || player.y < GROUND;
  function drawAttackLegs() {
    const airborne = player.y < GROUND;
    const legs = airborne ? (isMage ? mage : sprites) : running;
    const pose = airborne ? Frame.jump : Math.floor(player.runDistance / RUN_FRAME_DISTANCE);
    drawSprite(legs, pose, player.x, player.y, player.facing, airborne ? 0 : row, 27);
  }

  if (player.attack === 'lightning') {
    const tracking = player.attackTick < STRIKE_TICK;
    const next = tracking && lightningTarget();
    const target = tracking ? (next ? next.x - 4 : null) : player.strikeX;
    drawLightning(context, blueThunderclap, player.attackTick * STEP, {
      attacks, ground: GROUND, x: Math.round(player.x - camera), feet: Math.round(player.y),
      facing: player.facing, moving, target: target === null ? null : Math.round(target - camera),
    }, () => {
      drawZombies(zombies);
      if (moving) drawAttackLegs();
    });
  } else {
    drawZombies(zombies);
    if (fallTick !== null) {
      const frame = Math.min(FALL_FRAMES - 1, Math.floor(fallTick / FALL_FRAME_TICKS));
      drawSprite(fall, frame, player.x, player.y, player.facing, row);
    } else if (player.attackTick !== null) {
      const frame = projectileFrame();
      // The lower two attack rows leave room for the running or jumping legs.
      if (moving) drawAttackLegs();
      drawSprite(attacks, frame, player.x, player.y, player.facing, moving ? row + 2 : row);
      if (player.attack === 'cluster' && frame < RELEASE_FRAME) {
        const x = Math.round(player.x - camera) + player.facing * [15,17,14][frame];
        arrowFX.chargeBow(x, Math.round(player.y) - 17, player.attackTick / CLUSTER_DRAW, player.attackTick * STEP);
      }
    } else if (player.hitTick !== null && player.y === GROUND && (!player.vx || player.hitTick < REACTION_FRAME_TICKS)) {
      const frame = Math.floor(player.hitTick / REACTION_FRAME_TICKS);
      drawSprite(reactions, frame, player.x, player.y, player.facing, row);
    } else if (transition !== null) {
      // Plant the leading foot in the old direction before turning the torso.
      const facing = transition === Transition.plant ? -player.facing : player.facing;
      drawSprite(transitions, transition, player.x, player.y, facing, row);
    } else if (player.y < GROUND) {
      drawSprite(isMage ? mage : sprites, Frame.jump, player.x, player.y, player.facing);
    } else if (player.landing) {
      const pose = player.landing > 2 ? GroundPose.compress : GroundPose.recover;
      drawSprite(groundPoses, pose, player.x, player.y, player.facing, row);
    } else if (player.braking) {
      drawSprite(groundPoses, GroundPose.brake, player.x, player.y, Math.sign(player.vx), row);
    } else if (player.runDistance !== null) {
      const frame = Math.floor(player.runDistance / RUN_FRAME_DISTANCE);
      drawSprite(running, frame, player.x, player.y, player.facing, row);
    } else {
      const frame = Math.floor(idleTick / IDLE_FRAME_TICKS);
      drawSprite(idle, frame, player.x, player.y, player.facing, row);
    }
  }
  drawParticles();
  drawPotions(potion);
  const sparkTick = fallTick ?? player.hitTick;
  if (sparkTick !== null && sparkTick < 6) {
    const x = Math.round(player.x - camera) + 6;
    const y = GROUND - 18;
    const spread = 2 + sparkTick;
    context.fillStyle = sparkTick < 3 ? '#fff5be' : '#ffae55';
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        context.fillRect(x + dx * spread, y + dy * spread, 2, 2);
      }
    }
  }
  for (const shot of shots) {
    if (shot.cluster) {
      context.save();
      context.translate(Math.round(shot.x - camera), Math.round(shot.y));
      context.scale(shot.facing, 1);
      arrowFX.projectile(ARROW_HALF_LENGTH, 0, idleTick * STEP);
      context.restore();
    } else if (shot.hero === 'mage') {
      drawFire(fire, 0, shot.x, shot.y, shot.facing);
    } else {
      drawSprite(sprites, Frame.arrow, shot.x, shot.y + 2, shot.facing);
    }
  }
  for (const death of deaths) {
    if (death.row !== ZombieRow.burn || death.age >= EXPLOSION_FRAMES * TICKS_PER_FRAME) continue;
    const frame = 1 + Math.floor(death.age / TICKS_PER_FRAME);
    drawFire(fire, frame, death.x, death.y);
  }
  for (const burst of clusters) {
    const time = burst.age * STEP;
    const landings = burst.charges.map(charge => Math.round(charge.x - camera));
    arrowFX.cluster(time, Math.round(burst.x - camera), Math.round(burst.y), landings, burst.facing);
    const since = time - clusterTimes.findLast(t => t <= time);
    if (since < .18) {
      const pulse = 1 - since / .18;
      context.drawImage(canvas, 0, Math.round(2 * pulse * Math.cos(since * 93)));
      context.fillStyle = 'rgba(173,255,55,' + pulse * .12 + ')';
      context.fillRect(0, 0, width, height);
    }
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
  const paths = {
    forest: 'forest.webp', sprites: 'sprites.png', mage: 'mage.png', fire: 'fire.png',
    running: 'running.png', groundPoses: 'ground-poses.png', transitions: 'transitions.png',
    idle: 'idle.png', attacks: 'attacks.png', zombies: 'zombie.png', reactions: 'reactions.png',
    fall: 'fall.png', potion: 'potion.png',
  };
  const assets = Object.fromEntries(await Promise.all(
    Object.entries(paths).map(async ([name, file]) => [name, await loadImage('assets/' + file)])
  ));
  context.imageSmoothingEnabled = false;
  bindCanvasSize();
  spawnPack();
  updateHeroes();
  bindControls();
  status.hidden = true;

  function frame(now) {
    if (mobilePortrait.matches) {
      requestAnimationFrame(frame);
      return;
    }
    accumulator += Math.min((now - (lastFrame ?? now)) / 1000, STEP * 4);
    lastFrame = now;
    while (accumulator >= STEP) {
      update();
      accumulator -= STEP;
    }
    draw(assets);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

start().catch((error) => {
  status.textContent = 'The forest could not load. Refresh to try again.';
  console.error(error);
});
