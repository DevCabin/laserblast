/* Simulation only: no canvas, browser events, wall clock, or audio. */
((root) => {
  'use strict';
  const CFG = Object.freeze({ duration:90, step:1/60, speed:62, strafe:39, boundX:59, boundY:32, range:330, cooldown:.14, hull:100, enemyAt:16, brakeSpeed:20, boostSpeed:108, canopyZ:12, canopyX:9, canopyY:6 });
  const ARMORY=Object.freeze({starting:3,cap:9,dropChance:.45,missileDamage:5,missileSpeed:460,bombTime:1.4});
  const SERPENTS=Object.freeze({
    2:Object.freeze({name:'JADE SERPENT',color:'#68e9b2',shade:'#195a59',hp:22,pace:1.35,interval:3.0,spread:3,damage:12,points:1800}),
    4:Object.freeze({name:'EMBER SERPENT',color:'#ff8469',shade:'#7e324e',hp:30,pace:1.65,interval:2.35,spread:5,damage:15,points:2600})
  });
  const FIREBALL_SPEED=58;
  const BOSS_INTRO=Object.freeze({freeze:1.0,total:1.65});
  const HEAVY_WARNING=.65,SKIMMER_SLIDE=.44,SKIMMER_APEX=Math.PI/(2*1.04);
  const SHIPS=Object.freeze({
    hunter:Object.freeze({r:8,hp:3,points:350,closing:29,chase:8,firstShot:1.5,interval:1.45,hit:9}),
    scout:Object.freeze({r:6,hp:1,points:150,closing:48,chase:5.1,firstShot:1.65,interval:2.4,hit:4}),
    raider:Object.freeze({r:10,hp:4,points:500,closing:14,chase:6.2,firstShot:1.7,interval:2.25,hit:7}),
    skimmer:Object.freeze({r:7,hp:2,points:250,closing:38,chase:5.4,firstShot:1.9,interval:2.6,hit:5}),
    wraith:Object.freeze({r:9,hp:3,points:425,closing:22,chase:6.4,firstShot:1.7,interval:2,hit:8}),
    heavy:Object.freeze({r:13,hp:6,points:800,closing:18,chase:7,firstShot:1.85,interval:2.35,hit:11})
  });
  // Extra contacts arrive at scheduled times; the heavies are reserved for the second half.
  const WINGS=Object.freeze([
    [24,'scout',-1],[34,'raider',1],[42,'skimmer',1],[48,'heavy',-1],
    [62,'wraith',-1],[72,'heavy',1],[82,'scout',-1]
  ]);
  const ROCKS=Object.freeze({
    stone:Object.freeze({r:14,hp:2,points:100,damage:28,children:2}),
    ice:Object.freeze({r:12,hp:1,points:80,damage:16,children:3}),
    iron:Object.freeze({r:17,hp:4,points:200,damage:34,children:0}),
    shard:Object.freeze({r:6,hp:1,points:40,damage:11,children:0})
  });
  // Readable introductions, then repeating mixes across the 90-second run.
  const ROCK_MIX=Object.freeze(['stone','ice','stone','iron','ice','stone','ice','iron','stone','stone','ice']);
  // Each row is an encounter plan, not a difficulty multiplier. A phase is
  // [end time (seconds), rock interval]; a wing is [time, model, entry side].
  function encounter(name,hint,rockMix,rockPace,wings,opening='stone',grace=5.2){
    return Object.freeze({name,hint,rockMix:Object.freeze(rockMix),
      rockPace:Object.freeze(rockPace.map(row=>Object.freeze(row))),
      wings:Object.freeze(wings.map(row=>Object.freeze(row))),opening,grace});
  }
  const SECTORS=Object.freeze([
    encounter('Outer Belt','Clear the field and watch your six.',ROCK_MIX,[[16,3.3],[35,1.45],[91,.75]],WINGS),
    encounter('Glacier Run','Ice breaks into shards. Watch for saucers in pairs.',
      ['ice','ice','stone','ice','ice','ice','stone'],
      [[12,2.9],[32,1.1],[40,3.0],[61,1.3],[72,2.8],[91,1.2]],
      [[22,'skimmer',-1],[25,'skimmer',1],[45,'skimmer',1],[48,'skimmer',-1],[60,'wraith',1],[74,'heavy',-1],[83,'scout',1]],
      'ice',4.7),
    encounter('Iron Wake','Pick a lane around the iron. Save a missile for the late heavies.',
      ['iron','stone','iron','iron','stone','iron','ice'],
      [[20,4.5],[43,2.45],[57,3.9],[75,2.7],[91,3.5]],
      [[25,'raider',-1],[36,'wraith',1],[52,'scout',-1],[64,'heavy',1],[67,'raider',-1],[77,'heavy',-1],[84,'scout',1]],
      'iron',7.0)
  ]);
  function sectorPlan(number=1){
    const n=Number.isSafeInteger(number)&&number>0?number:1;
    return SECTORS[(n-1)%SECTORS.length];
  }
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  function random(g,key='seed') {
    g[key] = (Math.imul(g[key],1664525)+1013904223) >>> 0;
    return g[key]/4294967296;
  }
  function create(seed=2038,sector=1) {
    const plan=sectorPlan(sector);
    const g={ seed,plan,serpentSpec:SERPENTS[sector],boss:null,bossIntro:null,fireballs:[], lootSeed:(seed^0xa5731e9b)>>>0, ammo:{missile:ARMORY.starting,bomb:ARMORY.starting},
      ordnance:[], pickups:[], pickupCue:null, aftFlash:0, phase:'playing', t:0, x:0, y:0, px:0, py:0, travel:0, previousTravel:0,
      timer:plan.grace, rockIndex:0, speed:CFG.speed, braking:false, boosting:false, prompt:0, gun:0, flash:0, hurt:0, hull:CFG.hull, score:0, entities:[], effects:[], events:[], enemy:null, nextEnemy:CFG.enemyAt, wingIndex:0 };
    // Keep the original opening lesson exactly as it was. Later sectors put
    // their signature rock in view immediately, with a dodge lane around iron.
    if(plan.opening==='stone')rock(g,{x:0,y:0,z:205,r:14,hp:2});
    if(plan.opening==='ice')rock(g,{type:'ice',x:0,y:0,z:224,vx:0,vy:0});
    if(plan.opening==='iron')rock(g,{type:'iron',x:32,y:-4,z:240,vx:0,vy:0});
    return g;
  }
  function rock(g, fields={}) {
    const type=fields.type??(fields.r!==undefined&&fields.r<=12?'shard':'stone');
    const spec=ROCKS[type];
    const roll=fields.r===undefined?random(g):.5;
    const r=fields.r??(type==='stone'?13+roll*7:spec.r+(roll-.5)*5);
    const drift=type==='ice'?2:type==='iron'?.35:1;
    const o={kind:'rock',type,x:(random(g)-.5)*140,y:(random(g)-.5)*80,z:275+random(g)*75,
      r,hp:spec.hp,points:spec.points,damage:spec.damage,children:spec.children,
      vx:(random(g)-.5)*7*drift,vy:(random(g)-.5)*5*drift,
      angle:random(g)*Math.PI*2,spin:(random(g)-.5)*1.7*drift,
      shape:Array.from({length:9},(_,i)=>type==='ice'
        ?(i%2?.55+random(g)*.18:.86+random(g)*.14):.72+random(g)*.28), ...fields};
    o.px=o.x;o.py=o.y;o.pz=o.z;
    g.entities.push(o);
    return o;
  }
  function fighter(g,model='hunter',side=1) {
    const spec=SHIPS[model];
    const e={kind:'fighter',model,side,x:clamp(g.x+20*side,-66,66),y:g.y+(model==='skimmer'?-30:7),z:230,
      r:spec.r,hp:spec.hp,points:spec.points,age:0,fire:0,charge:0,pass:false,retreat:false};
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
    if(hit)hitTarget(g,hit,1);
  }
  function hitTarget(g,hit,amount) {
    hit.glow=.17;
    hit.hp=Math.max(0,hit.hp-amount);
    if(hit.hp>0)return;
    hit.dead=true;
    if(hit.kind==='fighter')hit.charge=0;
    if(hit.kind==='serpent'){
      g.fireballs.length=0;
      for(const node of hit.body.filter((_,i)=>i%3===0))burst(g,{...node,r:9});
    }
    g.score+=hit.points;
    burst(g,hit);
    if(hit.kind==='fighter' && hit.z>3 && random(g,'lootSeed')<ARMORY.dropChance){
      const kind=random(g,'lootSeed')<.5?'missile':'bomb';
      g.pickups.push({kind,x:hit.x,y:hit.y,z:Math.max(hit.z,CFG.canopyZ+1),pz:Math.max(hit.z,CFG.canopyZ+1)});
    }
    if(hit.kind==='rock' && hit.children===2) {
      for(const side of [-1,1]) rock(g,{type:'shard',r:hit.r*.46,x:hit.x+side*hit.r*.56,
        y:hit.y+side*hit.r*.25,z:hit.z,vx:side*25,vy:side*13});
    } else if(hit.kind==='rock' && hit.children===3) {
      // Send the small pieces outward so a deliberate shot opens a path.
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3+Math.PI/2,c=Math.cos(a),s=Math.sin(a);
        rock(g,{type:'shard',r:hit.r*.30,x:hit.x+c*hit.r*.52,y:hit.y+s*hit.r*.52,z:hit.z,vx:c*30,vy:s*30});
      }
    }
  }
  const isPursuing=e=>e.kind==='fighter' && e.pass && !e.retreat;
  const visibleAlien=e=>(e.kind==='fighter'||e.kind==='serpent')&&!e.dead&&e.z>3&&e.z<=CFG.range;
  function nearestAlien(g){
    let target=null,distance=Infinity;
    for(const e of g.entities){
      if(!visibleAlien(e))continue;
      const next=Math.hypot(e.x-g.x,e.y-g.y,e.z);
      if(next<distance){distance=next;target=e;}
    }
    return target;
  }
  function lockMissile(o,target){
    o.target=target;
    o.lockAge=0;
    o.lockTime=clamp(target.z/ARMORY.missileSpeed,.18,.58);
    o.origin={x:o.x,y:o.y,z:o.z};
  }
  function launchOrdnance(g,input) {
    for(const kind of ['missile','bomb']){
      if(!input[kind]||g.ammo[kind]<=0)continue;
      g.ammo[kind]--;
      const z=kind==='missile'?4:-8;
      const shot={kind,x:g.x,y:g.y,z,px:g.x,py:g.y,pz:z,age:0};
      if(kind==='missile'){
        const target=nearestAlien(g);
        if(target)lockMissile(shot,target);
      }
      g.ordnance.push(shot);
      g.events.push(kind);
    }
  }
  function updateOrdnance(g,dt) {
    for(const o of g.ordnance){
      o.age+=dt;o.px=o.x;o.py=o.y;o.pz=o.z;
      if(o.kind==='missile'){
        if(o.target&&!visibleAlien(o.target)){
          const replacement=nearestAlien(g);
          if(replacement)lockMissile(o,replacement);
          else o.target=null;
        }
        if(o.target){
          // An arcade animation between the launch point and the selected sprite.
          o.lockAge+=dt;
          const t=clamp(o.lockAge/o.lockTime,0,1),bend=t*t;
          o.x=o.origin.x+(o.target.x-o.origin.x)*bend;
          o.y=o.origin.y+(o.target.y-o.origin.y)*bend;
          o.z=o.origin.z+(o.target.z-o.origin.z)*t;
          if(t===1){hitTarget(g,o.target,ARMORY.missileDamage);o.dead=true;}
          continue;
        }
        o.z+=(ARMORY.missileSpeed-g.speed)*dt;
        // Check the whole interval so small fast contacts do not get skipped.
        const hit=g.entities.reduce((best,e)=>{
          if(e.dead||e.z<=3||e.z>CFG.range||Math.hypot(e.x-o.x,e.y-o.y)>e.r+2)return best;
          const z0=e.pz??e.z;
          if(o.pz>z0+3||o.z<e.z-3)return best;
          return !best||e.z<best.z?e:best;
        },null);
        if(hit){hitTarget(g,hit,ARMORY.missileDamage);o.dead=true;}
        if(o.z>CFG.range)o.dead=true;
      } else {
        o.z-=g.speed*.28*dt;
        if(o.age>=.23){
          const target=g.entities.filter(e=>!e.dead&&isPursuing(e)&&e.z<0&&
            Math.abs(e.z-o.z)<=27&&Math.hypot(e.x-o.x,e.y-o.y)<=25)
            .sort((a,b)=>Math.abs(a.z-o.z)-Math.abs(b.z-o.z))[0];
          if(target){hitTarget(g,target,target.hp);g.aftFlash=.35;o.dead=true;}
        }
        if(o.age>=ARMORY.bombTime)o.dead=true;
      }
    }
    g.ordnance=g.ordnance.filter(o=>!o.dead);
  }
  function updatePickups(g,dt) {
    for(const p of g.pickups){
      p.pz=p.z;p.z-=g.speed*dt;
      if(p.pz>=CFG.canopyZ&&p.z<=CFG.canopyZ){
        const t=(p.pz-CFG.canopyZ)/(p.pz-p.z);
        if(Math.hypot(p.x-(g.px+(g.x-g.px)*t),p.y-(g.py+(g.y-g.py)*t))<=16){
          const full=g.ammo[p.kind]>=ARMORY.cap;
          if(!full)g.ammo[p.kind]++;
          g.pickupCue={kind:p.kind,time:1.35,full};g.events.push('pickup');
        }
        p.dead=true;
      }
    }
    g.pickups=g.pickups.filter(p=>!p.dead);
  }
  function moveFighter(g,e,dt) {
    const spec=SHIPS[e.model];
    e.age+=dt;
    e.charge=0;
    if(e.overshot){
      e.z+=dt*35; // It is crossing ahead and pulling away.
      if(e.age>1.1)e.x+=e.exitSide*dt*15;
      if(e.z>CFG.range)e.dead=true;
      return;
    }
    if(!e.pass){
      const scout=e.model==='scout',hunter=e.model==='hunter';
      const nextX=g.x+(hunter?0:e.side*(scout?15:11))+Math.sin(e.age*(scout?4:1.6))*(hunter?24:scout?16:12);
      if(e.model==='skimmer'){
        // Slide out at the entry altitude, then catch up to the original dive arc.
        const setUp=Math.sin(clamp(e.age/SKIMMER_SLIDE,0,1)*Math.PI/2);
        const release=1-clamp((e.age-SKIMMER_SLIDE)/.62,0,1);
        const diveAge=e.age<SKIMMER_APEX
          ?SKIMMER_APEX*clamp((e.age-SKIMMER_SLIDE)/(SKIMMER_APEX-SKIMMER_SLIDE),0,1)
          :e.age;
        e.x+=(g.x+e.side*(17-e.age*5+(3+23*setUp)*release)-e.x)*dt*2.5;
        e.y+=(g.y-30+57*Math.sin(Math.min(Math.PI,diveAge*1.04))-e.y)*dt*4;
      } else if(e.model==='wraith'){
        // Sweep across the windshield twice; a broader rhythm than the scout's darting.
        e.x+=(g.x+e.side*39*Math.cos(e.age*2.3)-e.x)*dt*4.5;
        e.y+=(g.y+7*Math.sin(e.age*2.3)-e.y)*dt*2;
      } else {
        e.x+=(nextX-e.x)*dt*(scout?3:2);
        e.y+=((g.y+Math.cos(e.age*2)*12)-e.y)*dt*2;
      }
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
    }else if(!pullAway&&e.model==='heavy'&&e.fire<HEAVY_WARNING){
      // Display the existing shot countdown without changing its timing.
      e.charge=1-e.fire/HEAVY_WARNING;
    }
    if(e.z< -132)e.dead=true;
  }
  // Coordinates for a stylized arcade creature. Reuse its pose for the head
  // hitbox, canvas silhouette, and fireball spawn so the three agree.
  function serpentPose(b,age){
    const t=age*b.spec.pace;
    b.body=[];
    for(let i=0;i<14;i++){
      const a=t-i*.25;
      b.body.push({x:32*Math.sin(a),y:15*Math.sin(2*a+.5),z:139+i*4+14*Math.cos(a)+Math.max(0,1-age)*90});
    }
    Object.assign(b,b.body[0]);
  }
  function startSerpent(g){
    // Give the encounter a clean stage rather than stacking it on an aft chase.
    g.entities.length=0;g.pickups.length=0;g.ordnance.length=0;
    g.enemy=null;g.prompt=0;g.aftFlash=0;g.pickupCue=null;
    const spec=g.serpentSpec;
    const b={kind:'serpent',spec,r:15,hp:spec.hp,points:spec.points,age:0,fireIn:2.85,warning:0,volley:0};
    serpentPose(b,0);b.prevBody=b.body;b.px=b.x;b.py=b.y;b.pz=b.z;
    g.entities.push(b);g.boss=b;g.events.push('serpent');
  }
  function moveSerpent(g,b,dt){
    b.age+=dt;
    b.prevBody=b.body;
    serpentPose(b,b.age);
    b.fireIn-=dt;
    b.warning=clamp(1-b.fireIn/.85,0,1);
    if(b.fireIn<=0){
      b.fireIn=b.spec.interval;b.warning=0;
      const {x,y,z}=b,flight=(z-CFG.canopyZ)/FIREBALL_SPEED;
      // Fan out from the jaws. The returning variant alternates diagonals.
      const axis=b.spec.spread===5?Math.PI*(b.volley%2?.75:.25):0;
      b.volley++;
      for(let i=0;i<b.spec.spread;i++){
        const offset=(i-(b.spec.spread-1)/2)*32;
        g.fireballs.push({x,y,z,px:x,py:y,pz:z,
          vx:(g.x+offset*Math.cos(axis)-x)/flight,vy:(g.y+offset*Math.sin(axis)-y)/flight,damage:b.spec.damage});
      }
      g.events.push('fireball');
    }
  }
  function moveFireballs(g,dt){
    for(const o of g.fireballs){
      o.px=o.x;o.py=o.y;o.pz=o.z;
      o.x+=o.vx*dt;o.y+=o.vy*dt;o.z-=FIREBALL_SPEED*dt;
      if(o.z<=CFG.canopyZ){
        const t=clamp((o.pz-CFG.canopyZ)/(o.pz-o.z),0,1);
        const dx=o.px-g.px+((o.x-g.x)-(o.px-g.px))*t;
        const dy=o.py-g.py+((o.y-g.y)-(o.py-g.py))*t;
        if(Math.hypot(dx/15,dy/12)<=1){
          damage(g,o.damage);burst(g,{...o,z:18,r:9});
        }
        o.dead=true;
      }
    }
    g.fireballs=g.fireballs.filter(o=>!o.dead);
  }
  function step(g,input,dt=CFG.step) {
    g.events.length=0;
    if(g.phase!=='playing')return;
    if(g.bossIntro){
      const before=g.bossIntro.age;
      g.bossIntro.age+=dt;
      if(before<BOSS_INTRO.freeze&&g.bossIntro.age>=BOSS_INTRO.freeze)g.events.push('serpentRumble');
      if(g.bossIntro.age>=BOSS_INTRO.total){
        g.bossIntro=null;startSerpent(g);
        g.px=g.x;g.py=g.y;g.previousTravel=g.travel;
      }
      return;
    }
    g.t=Math.min(CFG.duration,g.t+dt);
    if(!g.boss&&g.serpentSpec&&CFG.duration-g.t<1e-7){
      g.t=CFG.duration;g.bossIntro={age:0};g.events.push('serpentAlert');
      return;
    }
    g.px=g.x;g.py=g.y;g.previousTravel=g.travel;
    g.braking=!!input.brake;
    g.boosting=!g.braking&&!!input.boost;
    const throttle=g.braking?CFG.brakeSpeed:g.boosting?CFG.boostSpeed:CFG.speed;
    g.speed+=(throttle-g.speed)*Math.min(1,dt*(g.braking?10:3.5));
    g.travel+=g.speed*dt;
    g.prompt=Math.max(0,g.prompt-dt);g.aftFlash=Math.max(0,g.aftFlash-dt);
    if(g.pickupCue&&(g.pickupCue.time-=dt)<=0)g.pickupCue=null;
    const limit=Math.max(1,Math.hypot(input.x||0,input.y||0));
    g.x=clamp(g.x+(input.x||0)/limit*CFG.strafe*dt,-CFG.boundX,CFG.boundX);
    g.y=clamp(g.y+(input.y||0)/limit*CFG.strafe*dt,-CFG.boundY,CFG.boundY);
    g.gun-=dt;g.flash=Math.max(0,g.flash-dt);g.hurt=Math.max(0,g.hurt-dt);
    launchOrdnance(g,input);
    if(input.fire && g.gun<=1e-8)fire(g);
    if(!g.boss){
      g.timer-=dt;
      if(g.timer<=0){
        const plan=g.plan;
        rock(g,{type:plan.rockMix[g.rockIndex++%plan.rockMix.length]});
        const gap=plan.rockPace.find(([until])=>g.t<until)[1];
        g.timer=gap+random(g)*.42;
      }
      if(g.t>=g.nextEnemy && !g.enemy){fighter(g);g.nextEnemy=g.t+25;}
      const wave=g.plan.wings[g.wingIndex];
      if(wave&&g.t>=wave[0]){fighter(g,wave[1],wave[2]);g.wingIndex++;}
    }
    for(const o of g.entities){
      if(o.dead)continue;
      o.px=o.x;o.py=o.y;o.pz=o.z;o.glow=Math.max(0,(o.glow||0)-dt);
      if(o.kind==='serpent'){moveSerpent(g,o,dt);continue;}
      if(o.kind==='fighter'){moveFighter(g,o,dt);continue;}
      o.z-=g.speed*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.angle+=o.spin*dt;
      if(o.pz>CFG.canopyZ && o.z<=CFG.canopyZ){
        // Interpolate to the exact instant the rock crosses the canopy plane.
        const at=(o.pz-CFG.canopyZ)/(o.pz-o.z);
        const dx=o.px-g.px+((o.x-g.x)-(o.px-g.px))*at;
        const dy=o.py-g.py+((o.y-g.y)-(o.py-g.py))*at;
        if(Math.hypot(dx/(o.r+CFG.canopyX),dy/(o.r+CFG.canopyY))<=1){
          damage(g,o.damage);burst(g,{...o,z:18});o.dead=true;
        }
      }
      if(o.z< -14)o.dead=true;
    }
    updateOrdnance(g,dt);updatePickups(g,dt);moveFireballs(g,dt);
    if(g.enemy?.dead)g.enemy=null;
    g.entities=g.entities.filter(o=>!o.dead);
    for(const p of g.effects){p.z-=CFG.speed*.72*dt;p.age+=dt;}
    g.effects=g.effects.filter(p=>p.age<.44 && p.z>2);
    if(g.hull<=0)g.phase='lost';
    else if(CFG.duration-g.t<1e-7&&(!g.boss||g.boss.dead)){g.t=CFG.duration;g.phase='won';}
  }
  root.LaserSim={CFG,SHIPS,WINGS,ROCKS,ROCK_MIX,ARMORY,SECTORS,SERPENTS,BOSS_INTRO,sectorPlan,create,step,rock,clamp,isPursuing};
})(typeof module==='object'?module.exports:globalThis);
