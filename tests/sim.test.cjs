const test=require('node:test');
const assert=require('node:assert/strict');
const {LaserSim:{CFG,SHIPS,WINGS,ROCKS,ROCK_MIX,ARMORY,create,rock,step,isPursuing,SERPENTS,BOSS_INTRO}}=require('../src/sim.js');
function run(g,seconds,input={}){for(let i=0;i<Math.round(seconds/CFG.step);i++)step(g,input);}
test('replays are deterministic, including generated rock shapes',()=>{
  const a=create(123),b=create(123);
  run(a,8,{x:.2,fire:true});run(b,8,{x:.2,fire:true});
  assert.deepEqual(a,b);
});
test('first rock breaks into two; one laser cannot kill it',()=>{
  const g=create(), original=g.entities[0];
  step(g,{fire:true});
  assert.equal(original.hp,1);
  for(let i=0;i<15 && !original.dead;i++)step(g,{fire:true});
  assert.equal(g.score,100);
  assert.equal(g.entities.length,2);
  assert.ok(g.entities.every(o=>o.kind==='rock'&&o.r<original.r));
});
test('the center ray ignores objects behind you and stops at the nearest target',()=>{
  const g=create();
  const back=rock(g,{x:0,y:0,z:-10,r:5,hp:1});
  const near=rock(g,{x:0,y:0,z:40,r:5,hp:1});
  step(g,{fire:true});
  assert.equal(back.hp,1);assert.equal(near.dead,true);assert.equal(g.entities[0].hp,2);
});
test('dead ahead a rock damages hull; moving out of its path avoids it',()=>{
  const a=create(),b=create();
  run(a,3.4);run(b,3.4,{x:1});
  assert.ok(a.hull<100);assert.equal(b.hull,100);
});
test('diagonal stick does not grant extra speed; position stays bounded',()=>{
  const g=create();step(g,{x:1,y:1});
  assert.ok(Math.abs(Math.hypot(g.x,g.y)-CFG.step*CFG.strafe)<1e-10);
  run(g,4,{x:1,y:1});
  assert.deepEqual([g.x,g.y],[CFG.boundX,CFG.boundY]);
});
test('a fighter approaches from ahead, then shoots from the aft view',()=>{
  const g=create();g.timer=Infinity;g.entities=[];
  run(g,16.2);assert.equal(g.enemy.kind,'fighter');assert.ok(g.enemy.z>0);
  run(g,3.1);assert.equal(g.enemy.pass,true);assert.ok(g.enemy.z<0);
  run(g,2);assert.ok(g.hull<100);
});
test('mission ends on loss, freezes, and a clean restart can win at 90 seconds',()=>{
  const g=create();g.hull=1;
  run(g,3.4);assert.equal(g.phase,'lost');
  const end=g.t;run(g,2);assert.equal(g.t,end);
  const h=create();h.entities=[];h.timer=Infinity;h.nextEnemy=Infinity;h.wingIndex=WINGS.length;
  run(h,90);assert.equal(h.phase,'won');assert.equal(h.t,90);
});
test('an ordinary hold-fire run with varied steering can complete all 90 seconds',()=>{
  const g=create();let min=100;
  for(let i=0;i<5400 && g.phase==='playing';i++){
    const t=i*CFG.step;
    step(g,{x:t<1?0:Math.cos(t*.86),y:t<1?0:Math.sin(t*1.06),fire:true});
    min=Math.min(min,g.hull);
  }
  assert.equal(g.phase,'won');assert.ok(g.score>=100);assert.ok(min<=100);
});
test('opening presents one target; later rocks arrive gradually',()=>{
  const g=create();
  run(g,4,{fire:true});
  assert.equal(g.score,100);
  assert.equal(g.entities.length,0);
  run(g,2);
  assert.equal(g.entities.length,1);
  run(g,3.5);
  assert.ok(g.entities.length<=2);
});
test('a center pass clips the canopy exactly once; an edge pass is harmless',()=>{
  const g=create();g.entities=[];g.timer=Infinity;
  rock(g,{x:14,y:0,z:13,r:8,hp:1,vx:0,vy:0});
  rock(g,{x:34,y:0,z:13,r:8,hp:1,vx:0,vy:0});
  run(g,.5);
  assert.equal(g.hull,89);
  run(g,.5);assert.equal(g.hull,89);
});
test('braking slows traversal, sends the tail ahead, and makes it shootable',()=>{
  const g=create();g.timer=Infinity;g.entities=[];
  run(g,19.6);
  assert.ok(g.enemy.pass);
  const chase=g.enemy;
  const before=g.travel;
  run(g,1.8,{brake:true});
  assert.ok(g.travel-before<1.8*CFG.speed);
  assert.ok(chase.overshot && !chase.pass && chase.z>0);
  assert.equal(g.hull,100);
  run(g,.6,{fire:true});
  assert.equal(g.score,350);assert.equal(g.enemy,null);
});
test('boost speeds up forward travel, brake wins simultaneous input, and cruise returns on release',()=>{
  const g=create();
  run(g,1,{boost:true});
  assert.ok(g.speed>CFG.speed&&g.travel>CFG.speed);
  assert.equal(g.boosting,true);
  run(g,1,{boost:true,brake:true});
  assert.ok(g.speed<CFG.speed);assert.equal(g.boosting,false);
  run(g,2);
  assert.ok(Math.abs(g.speed-CFG.speed)<.1);
});
test('the first scout and hunter can pursue at the same time without replacing each other',()=>{
  const g=create();g.timer=Infinity;g.entities=[];
  run(g,15);assert.equal(g.entities.length,0);
  run(g,1.4);const hunter=g.enemy;
  assert.equal(hunter.model,'hunter');
  run(g,7.8);
  const scout=g.entities.find(e=>e.model==='scout');
  assert.ok(scout);assert.equal(scout.hp,1);assert.equal(g.enemy,hunter);
  run(g,2.65);
  assert.ok(isPursuing(scout) && isPursuing(hunter));
});
test('a scout is worth 150 and the armored raider takes four hits for 500',()=>{
  const g=create();g.timer=Infinity;g.entities=[];g.nextEnemy=Infinity;
  run(g,24.1);
  const scout=g.entities.find(e=>e.model==='scout');
  Object.assign(scout,{x:0,y:0,z:100});step(g,{fire:true});assert.equal(g.score,150);
  run(g,10);
  const raider=g.entities.find(e=>e.model==='raider');
  for(let i=1;i<=4;i++){
    Object.assign(raider,{x:0,y:0,z:100});g.gun=0;step(g,{fire:true});
    assert.equal(raider.hp,4-i);
    assert.equal(g.score,i<4?150:650);
  }
});

test('every ship type transitions to aft pursuit and can be brake-checked',()=>{
  for(const [at,model] of [[CFG.enemyAt,'hunter'],...WINGS]){
    const g=create();g.timer=Infinity;g.entities=[];g.t=at-CFG.step/2;
    if(model==='hunter')g.wingIndex=WINGS.length;
    else {g.nextEnemy=Infinity;g.wingIndex=WINGS.findIndex(w=>w[1]===model);}
    step(g,{});
    const ship=g.entities.find(e=>e.model===model);
    assert.ok(ship && ship.z>0);
    for(let i=0;i<270&&!isPursuing(ship);i++)step(g,{});
    assert.ok(isPursuing(ship));assert.ok(ship.z<0);
    run(g,1.8,{brake:true});
    assert.ok(ship.overshot,model);assert.ok(!isPursuing(ship));
  }
});
test('red heavies are intermittent after halfway and take six hits for 800 points',()=>{
  const heavyTimes=WINGS.filter(w=>w[1]==='heavy').map(w=>w[0]);
  assert.deepEqual(heavyTimes,[48,72]);
  assert.ok(heavyTimes.every(t=>t>CFG.duration/2));
  assert.ok(Object.entries(SHIPS).every(([model,s])=>model==='heavy'||s.hp<SHIPS.heavy.hp));
  const g=create();g.timer=Infinity;g.entities=[];g.nextEnemy=Infinity;
  g.t=48-CFG.step/2;g.wingIndex=WINGS.findIndex(w=>w[1]==='heavy');step(g,{});
  const heavy=g.entities.find(e=>e.model==='heavy');
  for(let i=1;i<=6;i++){
    Object.assign(heavy,{x:0,y:0,z:100});g.gun=0;step(g,{fire:true});
    assert.equal(heavy.hp,6-i);assert.equal(g.score,i===6?800:0);
  }
});

test('the early asteroid schedule introduces stone, ice and iron gradually',()=>{
  const g=create();
  g.nextEnemy=Infinity;g.wingIndex=WINGS.length;g.hull=1000;
  const found=[];
  for(let i=0;i<1000;i++){
    const index=g.rockIndex;
    step(g,{x:1,y:1});
    if(index!==g.rockIndex)found.push(g.entities.at(-1).type);
  }
  assert.deepEqual(found,ROCK_MIX.slice(0,4));
  assert.deepEqual(found,['stone','ice','stone','iron']);
});

test('ice shatters in one hit into three outward-moving shards; iron takes four and does not split',()=>{
  for(const [type,hits,count] of [['ice',1,3],['iron',4,0]]){
    const g=create();g.entities=[];
    const target=rock(g,{type,x:0,y:0,z:200,vx:0,vy:0});
    for(let i=1;i<=hits;i++){
      g.gun=0;step(g,{fire:true});
      assert.equal(target.hp,hits-i);
      assert.equal(g.score,i===hits?ROCKS[type].points:0);
    }
    assert.equal(g.entities.length,count);
    for(const e of g.entities){
      assert.equal(e.type,'shard');
      assert.ok(e.x*e.vx+e.y*e.vy>0);
    }
  }
});

test('all rock types use their own impact damage and cannot hit twice',()=>{
  for(const [type,{damage}] of Object.entries(ROCKS)){
    const g=create();g.entities=[];
    rock(g,{type,x:0,y:0,z:13,vx:0,vy:0});
    run(g,.5);assert.equal(g.hull,100-damage,type);
    run(g,.5);assert.equal(g.hull,100-damage,type);
  }
});

test('the skimmer dives and the wraith sweeps horizontally before pursuing',()=>{
  for(const model of ['skimmer','wraith']){
    const g=create();g.entities=[];g.timer=Infinity;g.nextEnemy=Infinity;
    g.wingIndex=WINGS.findIndex(w=>w[1]===model);g.t=WINGS[g.wingIndex][0];
    step(g,{});
    const e=g.entities[0],startY=e.y;
    assert.equal(e.hp,model==='skimmer'?2:3);
    run(g,1.45);
    assert.equal(e.pass,false);
    if(model==='skimmer')assert.ok(startY< -25&&e.y>15);
    else assert.ok(-e.side*e.x>22&&Math.abs(e.y)<10);
  }
});

function emptyFlight(){
  const g=create();
  g.entities=[];g.timer=Infinity;g.nextEnemy=Infinity;g.wingIndex=WINGS.length;
  return g;
}
function spawnWing(model){
  const g=emptyFlight();
  g.wingIndex=WINGS.findIndex(w=>w[1]===model);
  g.t=WINGS[g.wingIndex][0]-CFG.step/2;
  step(g,{});
  return [g,g.entities[0]];
}

test('the saucer slides sideways at entry height before diving and pursuing',()=>{
  const [g,ship]=spawnWing('skimmer');
  const {x,y}=ship;
  run(g,.35);
  assert.ok(ship.side*(ship.x-x)>7);
  assert.equal(ship.y,y);
  assert.equal(ship.pass,false);
  run(g,1.1);
  assert.ok(ship.y>15&&ship.x<x); // It dives back across the entry lane.
  run(g,1.5);
  assert.ok(isPursuing(ship)&&ship.z<0);
});

test('heavy warning lights ramp before the original attack, then go dark',()=>{
  const [g,ship]=spawnWing('heavy'),spec=SHIPS.heavy;
  assert.equal(ship.charge,0);
  for(let i=0;i<240&&!ship.pass;i++)step(g,{});
  assert.equal(ship.pass,true);
  assert.equal(ship.fire,spec.firstShot);
  let firstLit=null,level=0;
  while(g.hull===100&&ship.age<spec.firstShot+.1){
    step(g,{});
    if(g.hull<100)break;
    if(ship.charge>0){
      firstLit??=ship.age;
      assert.ok(ship.charge>level&&ship.charge<=1);
      level=ship.charge;
    }
  }
  assert.ok(firstLit>=spec.firstShot-.65-1e-8&&firstLit<=spec.firstShot-.65+CFG.step+1e-8);
  assert.equal(g.hull,100-spec.hit);
  assert.ok(ship.age>=spec.firstShot-1e-8&&ship.age<=spec.firstShot+CFG.step+1e-8);
  assert.equal(ship.fire,spec.interval);
  assert.equal(ship.charge,0);

  // Brake and retreat each stop the attack rather than leave warning lights lit.
  for(const cancel of ['brake','retreat']){
    const [flight,heavy]=spawnWing('heavy');
    for(let i=0;i<360&&heavy.charge===0;i++)step(flight,{});
    assert.ok(heavy.charge>0);
    if(cancel==='retreat')heavy.age=spec.chase;
    step(flight,{brake:cancel==='brake'});
    assert.equal(heavy.charge,0);
    assert.equal(flight.hull,100);
  }
});

test('missiles start at three, cross the forward field, and stop granting shots at zero',()=>{
  const g=emptyFlight();
  const back=rock(g,{type:'iron',x:0,y:0,z:-8,vx:0,vy:0});
  const offAxis=rock(g,{type:'stone',x:50,y:0,z:40,vx:0,vy:0});
  const front=rock(g,{type:'iron',x:0,y:0,z:95,vx:0,vy:0});
  assert.deepEqual(g.ammo,{missile:3,bomb:3});
  step(g,{missile:true});run(g,.22);
  assert.equal(g.ammo.missile,2);assert.equal(front.hp,0);assert.equal(back.hp,4);assert.equal(offAxis.hp,2);
  step(g,{missile:true});step(g,{missile:true});step(g,{missile:true});
  assert.equal(g.ammo.missile,0);assert.equal(g.ordnance.length,2);
});

test('one aft bomb takes out one active tail, leaving other tails and forward targets alone',()=>{
  const g=emptyFlight();
  const tail=(z,extra={})=>({kind:'fighter',model:'heavy',r:13,hp:6,points:800,x:0,y:0,age:0,fire:5,side:1,z,pass:true,retreat:false,...extra});
  const near=tail(-18),far=tail(-30),front=tail(80,{pass:false});
  g.entities.push(near,far,front);
  step(g,{bomb:true});run(g,.27);
  assert.equal(g.ammo.bomb,2);
  assert.equal(near.dead,true);assert.notEqual(far.dead,true);assert.notEqual(front.dead,true);
  assert.equal(g.score,800);assert.equal(g.pickups.length,0);assert.ok(g.aftFlash>0);
});

test('an untriggered bomb expires without refunding the spent stock',()=>{
  const g=emptyFlight();
  step(g,{bomb:true});run(g,ARMORY.bombTime+.1);
  assert.equal(g.ammo.bomb,2);assert.equal(g.ordnance.length,0);
});

test('forward alien kills sometimes yield either ammo type; only canopy collection adds it',()=>{
  const observations=new Set();
  for(const seed of [0,123456,100000000,15872,2560,2038,320000000,61000000,71000000,10000,7000,1337]){
    const g=emptyFlight();g.lootSeed=seed;
    g.entities.push({kind:'fighter',model:'scout',r:6,hp:1,points:150,x:0,y:0,z:50,pass:false});
    step(g,{fire:true});
    const pickup=g.pickups[0];
    assert.deepEqual(g.ammo,{missile:3,bomb:3});
    observations.add(pickup?.kind??'none');
    if(!pickup)continue;
    run(g,.7);
    assert.equal(g.ammo[pickup.kind],4);
    assert.equal(g.pickups.length,0);
  }
  assert.deepEqual(observations,new Set(['none','bomb','missile']));
  const miss=emptyFlight();
  miss.pickups.push({kind:'missile',x:40,y:0,z:13});
  run(miss,.1);assert.equal(miss.ammo.missile,3);assert.equal(miss.pickups.length,0);
  miss.ammo.bomb=ARMORY.cap;
  miss.pickups.push({kind:'bomb',x:0,y:0,z:13});
  run(miss,.1);assert.equal(miss.ammo.bomb,ARMORY.cap);assert.equal(miss.pickupCue.full,true);
});

function missileTestAlien(x,z){
  return {kind:'fighter',model:'scout',r:6,hp:1,points:150,x,y:0,z,side:1,age:0,fire:5,pass:false};
}

test('a missile seeks the nearest forward alien even off the reticle and past a rock',()=>{
  const g=emptyFlight();
  const behind={...missileTestAlien(0,-10),pass:true},near=missileTestAlien(41,130),far=missileTestAlien(0,210);
  const stone=rock(g,{type:'iron',x:0,y:0,z:52,vx:0,vy:0});
  g.entities.push(far,near,behind);
  step(g,{missile:true});
  assert.equal(g.ordnance[0].target,near);
  run(g,.35);
  assert.equal(near.dead,true);assert.equal(far.hp,1);assert.equal(behind.hp,1);assert.equal(stone.hp,4);
});

test('a missile finds another forward alien if its first target disappears',()=>{
  const g=emptyFlight(),near=missileTestAlien(20,130),far=missileTestAlien(-40,240);
  g.entities.push(near,far);
  step(g,{missile:true});
  near.dead=true;
  step(g,{});
  assert.equal(g.ordnance[0].target,far);
  run(g,.60);
  assert.equal(far.dead,true);
  assert.equal(g.ammo.missile,2);
});

test('sector plans preserve the first run and cycle through two different openings',()=>{
  const legacy=create(2038),outer=create(2038,1),ice=create(2038,2),iron=create(2038,3),loop=create(2038,4);
  assert.deepEqual(legacy,outer);
  assert.equal(loop.plan,outer.plan);
  assert.deepEqual(loop.entities,outer.entities);
  assert.equal(loop.serpentSpec,SERPENTS[4]);
  assert.deepEqual([outer.plan.name,ice.plan.name,iron.plan.name],['Outer Belt','Glacier Run','Iron Wake']);
  assert.deepEqual([outer,ice,iron].map(g=>g.entities[0].type),['stone','ice','iron']);
  run(iron,4.8);
  assert.equal(iron.hull,CFG.hull); // First iron is visible but not a mandatory center hit.
});

test('Glacier Run launches paired saucers while Iron Wake saves its heavies for late',()=>{
  function encounters(sector){
    const g=create(2038,sector),rocks=[],wings=[];
    for(let i=0;i<5400;i++){
      const before=new Set(g.entities),past=g.t;
      step(g,{x:g.x<0?-1:1});
      for(const o of g.entities){
        if(before.has(o))continue;
        if(o.kind==='rock')rocks.push(o.type);
        else if(o.kind==='fighter'&&o.model!=='hunter')wings.push([Math.round(past),o.model,o.side]);
      }
      // Observe the full spawn schedule independent of whether this idle pilot survives.
      g.hull=CFG.hull;if(g.phase==='lost')g.phase='playing';
    }
    return {rocks,wings};
  }
  const ice=encounters(2),iron=encounters(3);
  assert.deepEqual(ice.wings.filter(([,type])=>type==='skimmer'),[[22,'skimmer',-1],[25,'skimmer',1],[45,'skimmer',1],[48,'skimmer',-1]]);
  assert.deepEqual(iron.wings.filter(([,type])=>type==='heavy'),[[64,'heavy',1],[77,'heavy',-1]]);
  assert.ok(ice.rocks.filter(kind=>kind==='ice').length>ice.rocks.length/2);
  assert.ok(iron.rocks.filter(kind=>kind==='iron').length>iron.rocks.length/2);
  assert.ok(iron.rocks.length<ice.rocks.length*.65);
});

function flyField(sector){
  const g=create(2038,sector);
  for(let i=0;i<5400&&g.phase==='playing';i++){
    const t=i*CFG.step,pursued=g.entities.some(isPursuing);
    step(g,{x:t<1?0:Math.cos(t*.86+1),y:t<1?0:Math.sin(t*1.06),fire:true,brake:pursued&&t%4.5<.85});
  }
  return g;
}
function beginBossIntro(sector){
  const g=create(2038,sector);
  g.t=CFG.duration-CFG.step;
  step(g,{});
  return g;
}
function enterBoss(sector){
  const g=beginBossIntro(sector);run(g,BOSS_INTRO.total+.02);return g;
}
test('a fixed input trace reaches the 90-second boundary in all four sectors',()=>{
  for(const sector of [1,2,3,4]){
    const g=flyField(sector),spec=SERPENTS[sector];
    assert.equal(g.phase,spec?'playing':'won',g.plan.name);
    assert.equal(g.t,90);
    assert.ok(g.hull>0&&g.score>0);
    assert.equal(!!g.bossIntro,!!spec);
    if(spec){
      assert.equal(g.boss,null);
      run(g,BOSS_INTRO.total+.02);
      assert.equal(g.boss.spec,spec);
      assert.deepEqual(g.entities,[g.boss]);
    }
  }
});
test('boss entrance freezes flight and ammo, then rumbles before the boss appears',()=>{
  const g=beginBossIntro(2);
  const snapshot=JSON.stringify({entities:g.entities,hull:g.hull,ammo:g.ammo,travel:g.travel});
  const events=[...g.events];
  for(let i=0;i<100;i++){
    step(g,{x:1,y:1,fire:true,missile:true,brake:true});
    events.push(...g.events);
    if(i===66){assert.equal(g.boss,null);assert.ok(g.bossIntro.age>BOSS_INTRO.freeze);}
    if(g.boss)break;
    assert.equal(g.t,90);
    assert.equal(JSON.stringify({entities:g.entities,hull:g.hull,ammo:g.ammo,travel:g.travel}),snapshot);
    assert.equal(g.x,0);
  }
  assert.deepEqual(events,['serpentAlert','serpentRumble','serpent']);
  assert.ok(g.boss);
  assert.equal(g.ammo.missile,ARMORY.starting);
});

test('Jade fires three and Ember five, with the latter alternating diagonal fans',()=>{
  const a=enterBoss(2),b=enterBoss(4);
  assert.notEqual(a.boss.spec.color,b.boss.spec.color);
  assert.ok(a.boss.hp<b.boss.hp);
  assert.ok(a.boss.spec.interval>b.boss.spec.interval);
  const startX=a.boss.x;
  run(a,1);
  assert.ok(Math.abs(a.boss.x-startX)>20);
  assert.equal(a.boss.body.length,14);
  run(a,1.9);run(b,2.9);
  assert.equal(a.fireballs.length,3);
  assert.equal(b.fireballs.length,5);
  assert.equal(new Set(a.fireballs.map(o=>o.vy)).size,1);
  const slope=shots=>(shots[4].vy-shots[0].vy)/(shots[4].vx-shots[0].vx);
  assert.ok(slope(b.fireballs)>0);
  run(b,b.boss.spec.interval);
  assert.equal(b.fireballs.length,5);
  assert.ok(slope(b.fireballs)<0);
});
test('the jaw telegraph precedes slow fireballs that can be dodged by leaving the fan',()=>{
  const hit=enterBoss(2),dodge=enterBoss(2);
  run(hit,2.45);run(dodge,2.45);
  assert.ok(hit.boss.warning>0&&hit.fireballs.length===0);
  run(hit,.45);run(dodge,.45);
  const z=hit.fireballs[1].z;
  run(hit,1);run(dodge,1,{y:1});
  assert.ok(Math.abs(z-hit.fireballs[1].z-58)<1e-6);
  assert.equal(hit.hull,100);
  run(hit,1.5);run(dodge,1.5);
  assert.equal(hit.hull,100-SERPENTS[2].damage);
  assert.equal(dodge.hull,100);
});
test('hull loss during a boss still ends the mission',()=>{
  const g=enterBoss(4);
  g.hull=SERPENTS[4].damage;
  run(g,6);
  assert.equal(g.phase,'lost');
});
test('a missile connects with the head and carries over starting from remaining ammo',()=>{
  const g=enterBoss(2);
  g.ammo.missile=1;
  step(g,{missile:true});
  assert.equal(g.ordnance[0].target,g.boss);
  run(g,.63);
  assert.equal(g.ammo.missile,0);
  assert.equal(g.boss.hp,SERPENTS[2].hp-ARMORY.missileDamage);
});
test('both sectors can be cleared with only regular fire and normal steering after the clock stops',()=>{
  for(const sector of [2,4]){
    const g=flyField(sector);
    run(g,BOSS_INTRO.total+.02);
    const score=g.score;
    const steer=delta=>Math.max(-1,Math.min(1,delta/8));
    for(let i=0;i<1800&&g.phase==='playing';i++){
      step(g,{x:steer(g.boss.x-g.x),y:steer(g.boss.y-g.y),fire:true});
    }
    assert.equal(g.phase,'won',g.boss.spec.name);
    assert.equal(g.score,score+g.boss.spec.points);
    assert.equal(g.boss.hp,0);
    assert.equal(g.fireballs.length,0);
  }
});
