'use strict';

const clusterTimes = [.48, .66, .84];
const clusterColors = ['#17c573','#adff37','#ffffac'];

// The game and the sample use the same particle paths and detonation times.
function arrowEffects(c, floorY, palette = clusterColors) {
  const [base,bright,core] = palette;
  const {sin,cos,sqrt,round,PI} = Math;
  const tau = PI * 2;
  const clamp = x => Math.max(0, Math.min(1, x));
  function dot(x,y,color,size=1) {
    c.fillStyle=color;
    c.fillRect(round(x-size/2),round(y-size/2),size,size);
  }
  function line(x,y,u,v,color,w=1) {
    const n=Math.ceil(Math.max(1,Math.abs(x-u),Math.abs(y-v)));
    for(let i=0;i<=n;i++) dot(x+(u-x)*i/n,y+(v-y)*i/n,color,w);
  }
  function disk(x,y,r,color) {
    c.fillStyle=color;
    for(let i=-Math.floor(r);i<=r;i++) {
      const dx=Math.floor(sqrt(r*r-i*i));
      c.fillRect(round(x)-dx,round(y)+i,dx*2+1,1);
    }
  }
  function ring(x,y,r,h,color,angle=0) {
    for(let i=0;i<r*8;i++) {
      const a=i*tau/(r*8), u=r*cos(a), v=h*sin(a);
      dot(x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),color);
    }
  }
  function glow(x,y,r,color=base) {
    if(r<=0) return;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);
    g.addColorStop(1,color+'00');
    c.save();
    c.globalCompositeOperation='lighter';
    c.fillStyle=g;
    c.fillRect(x-r,y-r,2*r,2*r);
    c.restore();
  }
  function sparks(x,y,t,count,speed) {
    if(t<0 || t>1.3) return;
    for(let i=0;i<count;i++) {
      const a=i*2.4, v=speed*(.35+(i*17%29)/40);
      const vx=v*cos(a), vy=v*sin(a)-speed*.48;
      const u=x+vx*t, b=y+vy*t+122*t*t;
      if(b>floorY+2 || t>.52+(i%9)*.09) continue;
      line(u,b,u-vx*.036,b-(vy+244*t)*.036,[base,bright,core][i%3],i%6===0?2:1);
    }
  }
  function blast(x,y,t,size) {
    if(t<0 || t>1.35) return;
    const p=clamp(t/.55);
    if(p<1) {
      c.globalAlpha=1-p;
      ring(x,floorY,2.1*size*sqrt(p),8*sqrt(p),bright);
      ring(x,y,1.55*size*sqrt(p),1.45*size*sqrt(p),core);
      c.globalAlpha=1;
    }
    glow(x,y,2*size*(1-p));
    if(t<.18) {
      const r=size*(1-t/.18);
      line(x-r*2,y,x+r*2,y,core,2);
      line(x,y-r*1.6,x,y+r,core);
      disk(x,y,r*.62,'#ffffff');
    }
    sparks(x,y,t,38,size*4);
  }
  function cluster(t,hitX,centerY,landings,facing) {
    if(t<0) return;
    blast(hitX,centerY,t,14);
    for(let i=0;i<landings.length;i++) {
      const duration=clusterTimes[i], x=landings[i];
      if(t<duration) {
        for(let j=10;j>=0;j--) {
          const p=clamp((t-j*.011)/duration);
          const u=hitX+(x-hitX)*p-facing*12*sin(p*PI);
          const v=centerY-(43+i*13)*4*p*(1-p);
          if(j) dot(u,v,bright,2);
          else {
            glow(u,v,13);
            disk(u,v,4,'#102632');
            disk(u,v,3,bright);
            disk(u,v,1,core);
          }
        }
      } else {
        const age=t-duration;
        blast(x,centerY,age,22);
        for(let j=0;j<9;j++) {
          const a=j*2.4;
          const p=clamp(age/.48);
          if(p>=1) break;
          const u=x+cos(a)*19*sqrt(p),v=centerY+sin(a)*16*sqrt(p)-p*24;
          disk(u,v,10*(1-p),base);
          disk(u,v,7*(1-p),bright);
          disk(u,v,4*(1-p),core);
        }
      }
    }
  }
  function chargeBow(x,arrowY,charge,time) {
    glow(x,arrowY,21*charge);
    disk(x,arrowY,3*charge,core);
    for(let i=0;i<18;i++) {
      const a=i*2.4+time*5,r=20*((i/18+2-charge*1.6)%1);
      dot(x+r*cos(a),arrowY+r*sin(a),i%2?bright:core);
    }
  }
  function projectile(x,y,time,trail=32) {
    for(let j=1;j<=trail;j++) {
      const u=x-j;
      dot(u,y+sin(j*.45+time*30)*j*.12,base,2);
      dot(u,y+cos(j*.34)*j*.18,bright);
    }
    line(x-18,y,x,y,core,2);
    glow(x,y,18);
    for(let i=0;i<6;i++) line(x-i,y-i*.66,x-i,y+i*.66,i<4?core:bright);
  }
  return {line,dot,disk,ring,glow,sparks,blast,cluster,chargeBow,projectile};
}
