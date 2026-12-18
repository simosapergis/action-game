'use strict';

const clamp = n => Math.max(0, Math.min(1, n));
const round = Math.round;
const tau = Math.PI * 2;
const skyBlue = {glow: '#2465ff', edge: '#60efff'};
const thunderclap = {rise: .49, delay: .35, hold: .41, doubleStrike: true};
const blueThunderclap = {...thunderclap, ...skyBlue, radius: 72};

// Both the game and the comparison page use the same pose and effect timing.
// Coordinates are screen pixels. Time starts when the mage starts lifting.
function drawLightning(c, spell, time, {
  attacks, ground, x, feet, facing = 1, moving = false, target,
}, drawBehindCaster) {
  const {rise, delay, hold, glow, edge, doubleStrike, sigil} = spell;
  const launch = rise;
  const hit = launch + delay;
  const age = time - hit;
  const lift = clamp(time / rise) * clamp((hold + .48 - age) / .42);
  const pose = round(10 * lift * lift * (3 - 2 * lift)) / 10;
  const echo = doubleStrike && age >= .23;
  const impact = echo ? age - .23 : age;
  const pulse = impact < 0 ? 0 : clamp(1 - impact / .22);
  const palm = x + facing * 8;
  const top = feet - 35;
  const head = ground - 32;
  let seed = 775 + Math.floor(time * 16);
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  function dot(x, y, color, size = 1) {
    c.fillStyle = color;
    c.fillRect(round(x) - (size >> 1), round(y) - (size >> 1), size, size);
  }
  function line(x,y,u,v,color,size) {
    const n = Math.ceil(Math.max(Math.abs(u-x), Math.abs(v-y), 1));
    for (let i=0; i<=n; i++) dot(x+(u-x)*i/n, y+(v-y)*i/n, color, size);
  }
  function halo(x,y,r,color) {
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);
    g.addColorStop(1,color+'00');
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.fillRect(x-r,y-r,r*2,r*2);
    c.restore();
  }
  function ring(x,y,r,h,color) {
    for(let i=0;i<r*8;i++) dot(x+r*Math.cos(i/8/r*tau),y+h*Math.sin(i/8/r*tau),color);
  }
  function bolt(x,y,end,width,spread) {
    const points = [[x,y]];
    for(let i=1;i<10;i++) points.push([x+(random()-.5)*spread,y+(end-y)*i/10]);
    points.push([x,end]);
    for(let i=2;i<9;i+=3) {
      const [a,b] = points[i];
      const dir = random()<.5 ? -1 : 1;
      const dy = (end-y)*.12;
      line(a,b,a+dir*6,b+dy,edge);
      line(a+dir*6,b+dy,a+dir*4,b+dy*1.3,edge);
      line(a+dir*4,b+dy*1.3,a+dir*12,b+dy*2,edge);
    }
    for(const [color,size] of [[glow+'55',width+6],[edge,width+2],['white',width]]) {
      for(let i=1;i<points.length;i++) line(...points[i-1],...points[i],color,size);
    }
  }

  c.save();
  c.fillStyle = 'rgba(9,5,39,' + lift*.54 + ')';
  c.fillRect(0,0,c.canvas.width,c.canvas.height);
  if(pulse) {
    c.globalAlpha = pulse*.19;
    c.fillStyle = edge;
    c.fillRect(0,0,c.canvas.width,c.canvas.height);
    c.globalAlpha = 1;
  }
  drawBehindCaster();

  // Separate the brim and face from the scarf so the head pivots at the neck.
  c.save();
  c.translate(x,feet-38);
  c.scale(facing,1);
  c.translate(-22,0);
  function piece(x,y,w,h) {
    c.drawImage(attacks,x,38+y,w,h,x,y,w,h);
  }
  piece(0,19,29,moving ? 8 : 19);
  if (!moving) piece(29,28,15,10);
  piece(0,14,15,5);
  c.save();
  if (pose > .3) {
    line(22,20,25,17,'#100b20',5);
    line(22,20,25,17,'#ffa400',3);
  }
  c.translate(22-pose,20-pose);
  c.rotate(-.82*pose);
  c.translate(-22,-20);
  piece(9,0,25,14);
  piece(15,14,18,5);
  piece(26,19,4,1);
  c.restore();
  if (pose === 1) {
    dot(25,13,'#fff2c2',2);
    dot(25,12,'#180b24');
    dot(28,11,'#ffdea6');
    dot(28,10,'#180b24');
  }
  // Bent elbow leads the reach. The forearm finishes vertically.
  const elbowX = 29 + round(5*Math.sin(Math.PI*pose)) + pose;
  const elbowY = 26-11*pose;
  const handX = 30 + round(8*Math.sin(Math.PI*pose));
  const handY = 24-19*pose;
  for(const [color,width] of [['#100b20',6],['#633585',4],['#9052ae',2]]) {
    line(23,23,elbowX,elbowY,color,width);
    line(elbowX,elbowY,handX,handY+2,color,width);
  }
  dot(handX,handY+2,'#ffb529',4);
  dot(handX,handY,'#180b24',5);
  dot(handX,handY,'#ffc38b',3);
  if(pose>.55) {
    line(handX-2,handY,handX-3,handY-2,'#ffc38b');
    for(const dx of [-1,1]) line(handX+dx,handY,handX+dx,handY-2,'#fff0c1');
  }
  c.restore();

  if(lift>.1) {
    const px = x + facing*(handX-22), y = feet-41+handY;
    halo(px,y,16*lift,glow);
    for(let i=0;i<12;i++) {
      const a=i*2.4+time*4, r=16*((i/12+4-time*1.6)%1);
      dot(px+r*Math.cos(a),y+r*Math.sin(a),edge);
    }
    dot(px,y,'white',round(lift*4));
  }
  const up = clamp((time-launch)/.14);
  if(up && age<hold) bolt(palm,top,top*(1-up)-2,1,7);
  const down = clamp(1+age/.14);
  if(sigil && time>launch+.12 && age<hold+.2) {
    const radius = 23*clamp((time-launch-.12)/.24)*clamp((hold+.2-age)/.2);
    halo(target,19,32,glow);
    ring(target,19,radius,radius*.32,edge);
    ring(target,19,radius*.8,radius*.25,edge);
    for(let i=0;i<8;i++) {
      const a = i*tau/8+time*2;
      dot(target+radius*Math.cos(a),19+radius*.32*Math.sin(a),'white',3);
    }
  }
  if(target !== null && down && age<hold && !(doubleStrike && age>.14 && !echo)) {
    const y = head*down;
    if(doubleStrike) {
      for(const dir of [-1,1]) {
        line(target+dir*28,0,target+dir*14,y*.42,edge,2);
        line(target+dir*14,y*.42,target+dir*21,y*.39,edge,2);
        line(target+dir*21,y*.39,target+dir*12,y*.65,edge,2);
        line(target+dir*12,y*.65,target,y,edge,2);
      }
    }
    bolt(target,-2,y,sigil?4:2,sigil?6:17);
    halo(target,y,24,glow);
  }
  if(target !== null && impact>=0 && impact<.55) {
    const p = impact/.55;
    c.globalAlpha = 1-p;
    halo(target,head,28,glow);
    for(let i=0;i<22;i++) {
      const a=i*2.4, r=(12+i%7*4)*Math.sqrt(p);
      const x=target+r*Math.cos(a), y=head+r*Math.sin(a)+32*p*p;
      line(x,y,x+Math.cos(a)*3,y+Math.sin(a)*3,i%2?edge:'white');
    }
    if(doubleStrike) ring(target,ground-1,(spell.radius ?? 42)*Math.sqrt(p),6*Math.sqrt(p),edge);
    c.globalAlpha = 1;
  }
  c.restore();
  if (doubleStrike && pulse) {
    const shake = round(2*pulse*Math.sin(impact*88));
    if (shake) c.drawImage(c.canvas,0,shake);
  }
}
