'use strict';

const scenes = [...document.querySelectorAll('canvas')].map(canvas => canvas.getContext('2d'));
const brushes = scenes.map(painter);
const assets = {};
const release = .84;
const impact = 1.18;

function render(c,kind,time) {
  const {chargeBow,projectile,explode}=brushes[kind];
  const [,bright]=colors[kind];
  const age=time-impact;
  const since=age-[0,0,.77,.48][kind];
  const pulse=since<0?0:clamp(1-(kind===3 && since<.54?since%.18:since)/.19);
  const charge=clamp((time-.28)/.56);
  c.imageSmoothingEnabled=false;
  c.save();
  c.translate(round(2*pulse*sin(since*114)),round(3*pulse*cos(since*93)));
  for(let i=0;i<3;i++) c.drawImage(assets.forest,80,176*i+53,262,123,-3,-4,262,123);
  c.drawImage(assets.forest,80,528,262,36,-3,111,262,36);
  c.fillStyle='rgba(9,5,39,'+(.12+charge*clamp(1.45-since)*.46)+')';
  c.fillRect(-3,-4,262,152);
  c.globalAlpha=pulse*.22;
  c.fillStyle=bright;
  c.fillRect(-3,-4,262,152);
  c.globalAlpha=1;
  function sprite(atlas,frame,row,x,y) {
    c.drawImage(atlas,frame*44,row*38,44,38,round(x)-22,round(y)-38,44,38);
  }
  const bowX=44;
  const arrowY=floorY-17;
  const frame=time<release ? Math.floor(charge*2.99) : Math.min(6,3+Math.floor((time-release)/.085));
  if(time<.28 || time>1.3) sprite(assets.idle,Math.floor(time*10)%32,0,bowX,floorY);
  else sprite(assets.attacks,frame,0,bowX,floorY);
  if(kind===1) explode(age);
  for(let i=2;i>=0;i--) {
    const delay=[.55*(i*spacing/(2.1*39))**2,i*.165,.77,clusterTimes[i]][kind];
    const elapsed=age-delay;
    const pulled=kind===2 ? clamp(age/.77) : 0;
    const x=hitX+spacing*i-22*Math.min(age,0)+(22-spacing*i)*pulled*.78;
    const y=floorY-pulled*9;
    if(elapsed<0) {
      sprite(assets.zombie,Math.floor(time*6+i*2)%8,0,x,y);
    } else {
      const t=clamp(elapsed/.55);
      const push=kind===2?(i-1)*39:kind===1?5:18-i*3;
      c.globalAlpha=clamp((1.28-elapsed)/.44);
      sprite(assets.zombie,Math.min(7,Math.floor(elapsed*10)),kind===0?2:1,
        x+push*(2*t-t*t),y+pulled*9*t-4*t*(1-t)*(kind===1?28:19));
      c.globalAlpha=1;
    }
  }
  if(charge>0 && time<release) {
    const x=bowX+[15,17,14][frame];
    chargeBow(x,arrowY,charge,time);
  } else if(time>=release && age<0) {
    const p=(time-release)/(impact-release);
    const x=bowX+15+(hitX-bowX-15)*p, y=arrowY-5*sin(p*PI);
    projectile(x,y,time,Math.min(32,x-bowX-13));
  }
  if(kind!==1) explode(age);
  c.restore();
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
Promise.all(['forest','attacks','zombie','idle'].map(name=>{
  const img = assets[name] = new Image();
  img.src = '../assets/'+name+(name==='forest'?'.webp':'.png');
  return img.decode();
})).then(()=>requestAnimationFrame(tick));
