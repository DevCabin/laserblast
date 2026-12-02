/* Simulation only: no canvas, browser events, wall clock, or audio. */
((root) => {
  'use strict';
  const CFG = Object.freeze({ duration:90, step:1/60, speed:62, strafe:39, boundX:59, boundY:32, range:330, cooldown:.14, hull:100, enemyAt:16, brakeSpeed:20, boostSpeed:108, canopyZ:12, canopyX:9, canopyY:6 });
  const SHIPS=Object.freeze({
    hunter:Object.freeze({r:8,hp:3,points:350,closing:29,chase:8,firstShot:1.5,interval:1.45,hit:9}),
    scout:Object.freeze({r:6,hp:1,points:150,closing:48,chase:5.1,firstShot:1.65,interval:2.4,hit:4}),
    raider:Object.freeze({r:10,hp:4,points:500,closing:14,chase:6.2,firstShot:1.7,interval:2.25,hit:7}),
    heavy:Object.freeze({r:13,hp:6,points:800,closing:18,chase:7,firstShot:1.85,interval:2.35,hit:11})
  });
  // Extra contacts arrive at scheduled times; the heavies are reserved for the second half.
  const WINGS=Object.freeze([
    [24,'scout',-1],[34,'raider',1],[48,'heavy',-1],[54,'scout',1],
    [62,'raider',-1],[72,'heavy',1],[82,'scout',-1]
  ]);
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  function random(g) {
    g.seed = (Math.imul(g.seed,1664525)+1013904223) >>> 0;
    return g.seed/4294967296;
  }
  function create(seed=2038) {
    const g={ seed, phase:'playing', t:0, x:0, y:0, px:0, py:0, travel:0, previousTravel:0,
      timer:5.2, speed:CFG.speed, braking:false, boosting:false, prompt:0, gun:0, flash:0, hurt:0, hull:CFG.hull, score:0, entities:[], effects:[], events:[], enemy:null, nextEnemy:CFG.enemyAt, wingIndex:0 };
    rock(g,{x:0,y:0,z:205,r:14,hp:2}); // First target lines up with the reticle.
    return g;
  }
  function rock(g, fields={}) {
    const r=fields.r??(9+random(g)*13);
    const o={kind:'rock',x:(random(g)-.5)*140,y:(random(g)-.5)*80,z:275+random(g)*75,
      r,hp:r>12?2:1, vx:(random(g)-.5)*7, vy:(random(g)-.5)*5,
      angle:random(g)*Math.PI*2, spin:(random(g)-.5)*1.7,
      shape:Array.from({length:9},()=>.72+random(g)*.28), ...fields};
    o.px=o.x;o.py=o.y;o.pz=o.z;
    g.entities.push(o);
    return o;
  }
  function fighter(g,model='hunter',side=1) {
    const spec=SHIPS[model];
    const e={kind:'fighter',model,side,x:clamp(g.x+20*side,-66,66),y:g.y+7,z:230,
      r:spec.r,hp:spec.hp,points:spec.points,age:0,fire:0,pass:false,retreat:false};
    e.px=e.x;e.py=e.y;e.pz=e.z;
    if(model==='hunter')g.enemy=e;
    g.entities.push(e);
    return e;
  }
  function damage(g,n) {
    g.hull=Math.max(0,g.hull-n);
    g.hurt=.55;
    g.events.push('damage');
  }
  function burst(g,o) {
    g.effects.push({x:o.x,y:o.y,z:o.z,age:0,size:o.r,angle:o.angle??0});
    g.events.push('burst');
  }
  function fire(g) {
    g.flash=.085;g.gun=CFG.cooldown;g.events.push('laser');
    // Target the nearest object intersecting the world-space center ray.
    const hit=g.entities.reduce((best,o)=>{
      const onRay=!o.dead && o.z>3 && o.z<=CFG.range && Math.hypot(o.x-g.x,o.y-g.y)<o.r;
      return onRay && (!best || o.z<best.z)?o:best;
    },null);
    if(!hit)return;
    hit.glow=.17;
    if(--hit.hp>0)return;
    hit.dead=true;
    g.score+=hit.kind==='fighter'?hit.points:hit.r>12?100:40;
    burst(g,hit);
    if(hit.kind==='rock' && hit.r>12) {
      for(const side of [-1,1]) rock(g,{r:hit.r*.46,hp:1,x:hit.x+side*hit.r*.56,
        y:hit.y+side*hit.r*.25,z:hit.z,vx:side*25,vy:side*13});
    }
  }
  const isPursuing=e=>e.kind==='fighter' && e.pass && !e.retreat;
  function moveFighter(g,e,dt) {
    const spec=SHIPS[e.model];
    e.age+=dt;
    if(e.overshot){
      e.z+=dt*35; // It is crossing ahead and pulling away.
      if(e.age>1.1)e.x+=e.exitSide*dt*15;
      if(e.z>CFG.range)e.dead=true;
      return;
    }
    if(!e.pass){
      const scout=e.model==='scout',hunter=e.model==='hunter';
      const nextX=g.x+(hunter?0:e.side*(scout?15:11))+Math.sin(e.age*(scout?4:1.6))*(hunter?24:scout?16:12);
      e.x+=(nextX-e.x)*dt*(scout?3:2);
      e.y+=((g.y+Math.cos(e.age*2)*12)-e.y)*dt*2;
      e.z-=(g.speed+spec.closing)*dt;
      if(e.z< -44){e.pass=true;e.age=0;e.fire=spec.firstShot;g.events.push('tail');}
      return;
    }
    const pullAway=e.age>spec.chase && !e.brakeCheck;
    e.retreat=pullAway;
    if(g.braking && !pullAway && !e.brakeCheck)e.brakeCheck=true;
    if(e.brakeCheck){
      // The pursuer cannot shed speed as quickly as the player's fighter.
      e.z+=dt*(CFG.speed+16-g.speed);
      e.x+=(g.x-e.x)*Math.min(1,dt*6);
      e.y+=(g.y-e.y)*Math.min(1,dt*6);
      if(e.z>=20){
        e.pass=false;e.overshot=true;e.age=0;e.exitSide=e.x<g.x?-1:1;
        g.prompt=2.4;g.events.push('overshoot');
      }
      return;
    }
    e.z+=dt*(pullAway?-45:((-23-e.z)*.7-Math.max(0,g.speed-CFG.speed)*1.1));
    e.x+=(g.x+(e.model==='hunter'?0:e.side*6)+Math.sin(e.age*2)*11-e.x)*dt*.65;
    e.y+=(g.y+Math.cos(e.age*2)*6-e.y)*dt*.65;
    e.fire-=dt;
    if(!pullAway && e.fire<=0){
      e.fire=spec.interval;
      if(Math.hypot(e.x-g.x,e.y-g.y)<17) damage(g,spec.hit);
      else g.events.push('miss');
    }
    if(e.z< -132)e.dead=true;
  }
  function step(g,input,dt=CFG.step) {
    g.events.length=0;
    if(g.phase!=='playing')return;
    g.t=Math.min(CFG.duration,g.t+dt);
    g.px=g.x;g.py=g.y;g.previousTravel=g.travel;
    g.braking=!!input.brake;
    g.boosting=!g.braking&&!!input.boost;
    const throttle=g.braking?CFG.brakeSpeed:g.boosting?CFG.boostSpeed:CFG.speed;
    g.speed+=(throttle-g.speed)*Math.min(1,dt*(g.braking?10:3.5));
    g.travel+=g.speed*dt;
    g.prompt=Math.max(0,g.prompt-dt);
    const limit=Math.max(1,Math.hypot(input.x||0,input.y||0));
    g.x=clamp(g.x+(input.x||0)/limit*CFG.strafe*dt,-CFG.boundX,CFG.boundX);
    g.y=clamp(g.y+(input.y||0)/limit*CFG.strafe*dt,-CFG.boundY,CFG.boundY);
    g.gun-=dt;g.flash=Math.max(0,g.flash-dt);g.hurt=Math.max(0,g.hurt-dt);
    if(input.fire && g.gun<=1e-8)fire(g);
    g.timer-=dt;
    if(g.timer<=0){
      rock(g);
      const gap=g.t<16?3.3:g.t<35?1.45:.75;
      g.timer=gap+random(g)*.42;
    }
    if(g.t>=g.nextEnemy && !g.enemy){fighter(g);g.nextEnemy=g.t+25;}
    const wave=WINGS[g.wingIndex];
    if(wave&&g.t>=wave[0]){fighter(g,wave[1],wave[2]);g.wingIndex++;}
    for(const o of g.entities){
      if(o.dead)continue;
      o.px=o.x;o.py=o.y;o.pz=o.z;o.glow=Math.max(0,(o.glow||0)-dt);
      if(o.kind==='fighter'){moveFighter(g,o,dt);continue;}
      o.z-=g.speed*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.angle+=o.spin*dt;
      if(o.pz>CFG.canopyZ && o.z<=CFG.canopyZ){
        // Interpolate to the exact instant the rock crosses the canopy plane.
        const at=(o.pz-CFG.canopyZ)/(o.pz-o.z);
        const dx=o.px-g.px+((o.x-g.x)-(o.px-g.px))*at;
        const dy=o.py-g.py+((o.y-g.y)-(o.py-g.py))*at;
        if(Math.hypot(dx/(o.r+CFG.canopyX),dy/(o.r+CFG.canopyY))<=1){
          damage(g,o.r>12?28:11);burst(g,{...o,z:18});o.dead=true;
        }
      }
      if(o.z< -14)o.dead=true;
    }
    if(g.enemy?.dead)g.enemy=null;
    g.entities=g.entities.filter(o=>!o.dead);
    for(const p of g.effects){p.z-=CFG.speed*.72*dt;p.age+=dt;}
    g.effects=g.effects.filter(p=>p.age<.44 && p.z>2);
    if(g.hull<=0)g.phase='lost';
    else if(CFG.duration-g.t<1e-7){g.t=CFG.duration;g.phase='won';}
  }
  root.LaserSim={CFG,SHIPS,WINGS,create,step,rock,clamp,isPursuing};
})(typeof module==='object'?module.exports:globalThis);
