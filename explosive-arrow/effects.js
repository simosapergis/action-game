'use strict';

const clamp = x => Math.max(0, Math.min(1, x));
const {sin, cos, sqrt, round, PI} = Math;
const tau = PI * 2;
const colors = [
  ['#ff4316','#ffb42c','#fffbb2'],
  ['#126eff','#26dcff','#ccffff'],
  ['#8c24ff','#eb63ff','#fff1ff'],
  clusterColors,
];
const floorY = 119;
const centerY = floorY - 18;
const hitX = 147;
const spacing = 32;

// Draw at the game's pixel resolution. Each particle has a stable trajectory
// so scrubbing backwards through a shot reproduces the same frame.
function painter(c, kind) {
  const [base,bright,core] = colors[kind];
  const brush = arrowEffects(c,floorY,colors[kind]);
  const {line,dot,disk,ring,glow,sparks,blast} = brush;
  function fire(t) {
    if(t<0 || t>1.5) return;
    const x=hitX,y=centerY;
    for(let i=0;i<19;i++) {
      const p=clamp((t-(i%6)*.035)/1.2);
      if(!p || p===1) continue;
      const a=i*2.4, u=x+cos(a)*(15+i%5*5)*sqrt(p)+p*14;
      const v=y-8-Math.abs(sin(a))*34*sqrt(p)-p*42;
      const r=(11+i%6)*sin(PI*sqrt(p));
      c.globalAlpha=clamp(1.7-p*2);
      disk(u,v,r,'#372643');
      disk(u,v-3,r*.8,'#685068');
      c.globalAlpha=1;
    }
    for(let i=0;i<24;i++) {
      const p=clamp((t-i%5*.029)/.73);
      if(!p || p===1) continue;
      const a=i*2.4, u=x+cos(a)*(14+i%7*4)*sqrt(p);
      const v=y+sin(a)*14*sqrt(p)-p*(20+i%6*7);
      const r=(12+i%7)*sin(PI*sqrt(p));
      disk(u,v,r,base);
      disk(u,v+1,r*.78,bright);
      disk(u,v+3,r*.49,core);
    }
    blast(x,y,t,39);
    sparks(x,y,t,52,115);
  }
  function ice(t) {
    for(let i=-2;i<=8;i++) {
      const a=t-Math.abs(i)*.055;
      if(a<0 || a>1.06) continue;
      const x=hitX+i*10, lean=i*2-4;
      const h=round((i%3===0?59:25+Math.abs(i%4)*5)*clamp(a/.14)*clamp((1.06-a)/.32));
      for(let j=0;j<h;j++) {
        const p=j/h, u=round(x+lean*p), w=round((1-p)*8);
        line(u-w,floorY-j,u+w,floorY-j,base);
        line(u-w,floorY-j,u,floorY-j,bright);
        dot(u-w,floorY-j,core,2);
        if(j%13===0) line(u,floorY-j,u+w,floorY-j-4,bright);
      }
      glow(x,floorY-h,12);
      sparks(x,floorY-h*.65,a,7,82);
    }
    blast(hitX,centerY,t,23);
  }
  function vortex(t) {
    if(t<0) return;
    const x=hitX+22,y=centerY-8;
    const p=clamp(t/.77);
    if(p<1) {
      const r=24*clamp(p*4)*clamp((1-p)*5);
      glow(x,y,r*2.5);
      for(let i=0;i<60;i++) {
        const d=(1-(p*2+i/60)%1)*61;
        const a=i*2.4+p*8;
        line(x+d*cos(a),y+d*sin(a)*.7,x+d*cos(a+.13),y+d*sin(a+.13)*.7,i%2?bright:core);
      }
      disk(x,y,r+2,bright);
      disk(x,y,r,'#100420');
      ring(x,y,r,r,core);
      for(let i=0;i<3;i++) ring(x,y,r*(1.55+i*.13),r*.35, i?bright:core,-.34+i*.06);
    }
    blast(x,y,t-.77,40);
    if(t>.77 && t<1.23) {
      const k=(t-.77)/.46;
      for(let i=0;i<12;i++) {
        const a=i*tau/12+.2;
        line(x+cos(a)*55*k,y+sin(a)*55*k,x+cos(a)*55,y+sin(a)*55,bright,2);
      }
    }
  }
  function cluster(t) {
    brush.cluster(t,hitX,centerY,clusterTimes.map((_,i)=>hitX+i*spacing),1);
  }
  return {...brush,explode:[fire,ice,vortex,cluster][kind]};
}
