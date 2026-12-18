'use strict';

const scenes = [...document.querySelectorAll('canvas')].map(canvas => canvas.getContext('2d'));
const ground = 105;
const assets = {};
const spells = [
  {rise: .37, delay: .31, hold: .18, ...skyBlue},
  {sigil: true, rise: .65, delay: .51, hold: .48, glow: '#882cff', edge: '#efaaff'},
  {...thunderclap, glow: '#ff620c', edge: '#ffdb69'},
  blueThunderclap,
];

function render(c, kind, time) {
  const {rise,delay,hold} = spells[kind];
  const hit = .38 + rise + delay;
  const age = time - hit;
  const mob = round(195 - 24 * Math.min(time, hit));
  const target = mob - 4;
  c.imageSmoothingEnabled = false;
  for(let i=0;i<3;i++) c.drawImage(assets.forest,80,176*i+71,224,105,0,0,224,105);
  c.drawImage(assets.forest,80,528,224,29,0,97,224,29);
  c.fillStyle = 'rgba(9,5,39,.12)';
  c.fillRect(0,0,224,126);
  drawLightning(c, spells[kind], time-.38, {
    attacks: assets.attacks, ground, x: 52, feet: ground, target,
  }, () => {
    const fallen = age - hold;
    c.globalAlpha = clamp((1.12-fallen)/.32);
    const stride = Math.floor(time*6)%8;
    const frame = age<0 ? stride : Math.min(7,Math.max(0,Math.floor(fallen*10)));
    c.drawImage(assets.zombie,frame*44,age<0?0:38,44,38,mob-22,ground-38,44,38);
    c.globalAlpha = 1;
  });
}

const slider = document.querySelector('input');
const pauseButton = document.querySelector('#pause');
const slowButton = document.querySelector('#slow');
let elapsed = 0, last = 0, playing = true, speed = 1;
function play(value) {
  playing = value;
  pauseButton.textContent = playing ? 'Pause' : 'Play';
}
function draw(ms) {
  scenes.forEach((ctx,i)=>render(ctx,i,ms/1000));
  slider.value = ms;
  document.querySelector('output').textContent = (ms/1000).toFixed(2)+' s';
}
function tick(now) {
  if(playing) {
    elapsed = (elapsed + Math.min(80,now-last)*speed)%3600;
    draw(elapsed);
  }
  last = now;
  requestAnimationFrame(tick);
}
pauseButton.onclick = ()=>play(!playing);
slowButton.onclick = ()=>{
  speed = speed===1 ? .5 : 1;
  slowButton.setAttribute('aria-pressed',String(speed===.5));
};
document.querySelector('#reset').onclick = ()=>{ elapsed=0; play(true); };
slider.oninput = ()=>{ play(false); elapsed=+slider.value; draw(elapsed); };
Promise.all(['forest','attacks','zombie'].map(name=>{
  const img = assets[name] = new Image();
  img.src = '../assets/'+name+(name==='forest'?'.webp':'.png');
  return img.decode();
})).then(()=>requestAnimationFrame(tick));
