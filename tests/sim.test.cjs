const test=require('node:test');
const assert=require('node:assert/strict');
const {LaserSim:{CFG,create,rock,step}}=require('../src/sim.js');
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
test('sortie ends on loss, freezes, and a clean restart can win at 90 seconds',()=>{
  const g=create();g.hull=1;
  run(g,3.4);assert.equal(g.phase,'lost');
  const end=g.t;run(g,2);assert.equal(g.t,end);
  const h=create();h.entities=[];h.timer=Infinity;h.nextEnemy=Infinity;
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
