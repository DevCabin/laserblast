const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {LaserSim}=require('../src/sim.js');

test('the opening planet drifts and fades, leaving open sky before a new planet appears',()=>{
  let arcs=[],position=[0,0];
  const ctx=new Proxy({
    translate(x,y){position=[x,y];},
    arc(x,y,r){arcs.push({x:position[0]+x,y:position[1]+y,r,alpha:this.globalAlpha});}
  },{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:800,height:450})};
  const env=vm.createContext({LaserSim,devicePixelRatio:1,document:{createElement:()=>canvas}});
  vm.runInContext(fs.readFileSync(require.resolve('../src/render.js'),'utf8'),env);
  const renderer=env.LaserRender.create(canvas),state=LaserSim.create();
  state.entities=[];
  const at=travel=>{
    arcs=[];state.travel=state.previousTravel=travel;
    renderer.draw(state,0);return arcs;
  };
  const [opening]=at(0),[leaving]=at(930);
  assert.equal(opening.alpha,1);
  assert.ok(leaving.alpha>0&&leaving.alpha<.5&&leaving.x>opening.x&&leaving.r>opening.r);
  assert.deepEqual(at(1250),[]);
  assert.ok(at(2000)[0].x<opening.x);
  assert.deepEqual(at(3230),[]);
  assert.equal(at(4000).length,1); // Craters use ellipses; this is the third world's limb.
});

test('each hull retains its shape in both camera views and still flashes on hit',()=>{
  const models=['scout','hunter','raider','skimmer','wraith','heavy'];
  let path=[],capture=false,marks=[],scopes=[];
  const ctx=new Proxy({
    strokeStyle:'',
    save(){scopes.push([capture,this.strokeStyle]);},
    restore(){[capture,this.strokeStyle]=scopes.pop();},
    translate(){capture=true;},
    beginPath(){path=[];},
    moveTo(x,y){path.push(['move',x,y]);},
    lineTo(x,y){path.push(['line',x,y]);},
    ellipse(x,y,rx,ry){path.push(['oval',x,y,rx,ry]);},
    stroke(){if(capture&&path.length)marks.push([path,this.strokeStyle]);}
  },{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:800,height:450})};
  const env=vm.createContext({LaserSim,devicePixelRatio:1,document:{createElement:()=>canvas}});
  vm.runInContext(fs.readFileSync(require.resolve('../src/render.js'),'utf8'),env);
  const renderer=env.LaserRender.create(canvas),state=LaserSim.create();
  state.travel=state.previousTravel=1250; // Open sky, so translated planets do not appear in our drawing trace.
  const at=(model,z,hit)=>{
    marks=[];
    state.entities=[{kind:'fighter',model,z,pz:z,x:0,px:0,y:0,py:0,r:8,glow:+hit}];
    renderer.draw(state,0);
    assert.ok(marks.length,model+' at '+z);
    return {colors:marks.map(m=>m[1]),signature:marks.map(m=>m[0].map(p=>p[0]).join(',')).join('|')};
  };
  const unique=new Set();
  for(const model of models){
    const front=at(model,105,false),rear=at(model,-60,false);
    assert.equal(front.signature,rear.signature,model);
    assert.equal(front.colors[0],rear.colors[0],model);
    assert.equal(at(model,105,true).colors[0],'#ffffff',model);
    assert.equal(at(model,-60,true).colors[0],'#ffffff',model);
    unique.add(front.signature);
  }
  assert.equal(unique.size,models.length);
  assert.match(at('skimmer',-60,false).signature,/oval/);
});

function cockpitTrace(reduce=false){
  const results={brackets:[],labels:[],fills:[],blits:[]};
  let line=[],saved=[];
  const ctx=new Proxy({
    strokeStyle:'',fillStyle:'',
    save(){saved.push([this.strokeStyle,this.fillStyle]);},
    restore(){[this.strokeStyle,this.fillStyle]=saved.pop();},
    beginPath(){line=[];},
    moveTo(x,y){line.push([x,y]);},
    lineTo(x,y){line.push([x,y]);},
    stroke(){
      if(['#ffd080','#ff947b','#a5fff0'].includes(this.strokeStyle))results.brackets.push({color:this.strokeStyle,line});
    },
    fillText(str){results.labels.push(str);},
    fillRect(){results.fills.push(this.fillStyle);},
    drawImage(_buffer,...args){results.blits.push(args);}
  },{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:667,height:375})};
  const env=vm.createContext({LaserSim,devicePixelRatio:1,matchMedia:()=>({matches:reduce}),document:{createElement:()=>canvas}});
  vm.runInContext(fs.readFileSync(require.resolve('../src/render.js'),'utf8'),env);
  const renderer=env.LaserRender.create(canvas);
  return state=>{
    for(const a of Object.values(results))a.length=0;
    results.cue=renderer.draw(state,1);
    return results;
  };
}
const ship=(x,y,z)=>({kind:'fighter',model:'hunter',x,y,z,px:x,py:y,pz:z,r:8,pass:true,age:.4});
const bounds=line=>{
  const x=line.map(p=>p[0]),y=line.map(p=>p[1]);
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
};
test('aft focuses the closest active contact, then follows that same hull across the windshield',()=>{
  const draw=cockpitTrace(),state=LaserSim.create(),left=ship(8,0,-36),other=ship(-8,0,-51),retreat=ship(0,0,-18);
  retreat.retreat=true;
  state.entities=[left,other,retreat];
  let {brackets,labels}=draw(state);
  assert.equal(brackets.length,1);
  assert.equal(brackets[0].color,'#ffd080');
  assert.ok(bounds(brackets[0].line)[0]<215);
  assert.equal(labels[0],'AFT ×2 · HOLD BRAKE');
  left.brakeCheck=true;left.z=left.pz=2;
  ({brackets,labels}=draw(state));
  assert.equal(brackets.length,0);
  assert.equal(labels[0],'AFT · PASSING');
  left.x=left.px=90;left.z=left.pz=28;left.age=.2;left.overshot=true;left.pass=false;
  ({brackets,labels}=draw(state));
  assert.equal(brackets.length,0);
  assert.equal(labels[0],'AFT · PASSING');
  left.x=left.px=8;
  ({brackets,labels}=draw(state));
  assert.equal(brackets.length,1);
  assert.equal(brackets[0].color,'#a5fff0');
  assert.ok(bounds(brackets[0].line)[2]>230); // Forward projection runs opposite the mirror.
  assert.equal(labels[0],'AHEAD · FIRE');
  left.dead=true; // A destroyed contact cannot leave a stale bracket.
  ({brackets,labels}=draw(state));
  assert.equal(brackets[0].color,'#ffd080');
  assert.equal(labels[0],'AFT · HOLD BRAKE');
  assert.equal(draw(LaserSim.create()).labels[0],'AFT CAM');
});
test('landscape aft corners stay in the mirror and a charging heavy lights five lamps',()=>{
  const draw=cockpitTrace(),state=LaserSim.create();
  state.entities=[{...ship(-70,70,-30),model:'heavy',charge:.8}];
  let {brackets,fills}=draw(state);
  assert.equal(brackets.length,1);
  const [l,t,r,b]=bounds(brackets[0].line);
  assert.ok(l>=174&&r<=256&&t>=8&&b<=36);
  assert.equal(fills.filter(fill=>fill==='#fff1bc').length,5);
  state.entities[0].charge=0;
  assert.equal(draw(state).fills.filter(fill=>fill==='#fff1bc').length,0);
});

test('aft range cues use depth, warn once per hull, and reset for a new run',()=>{
  const draw=cockpitTrace(),state=LaserSim.create(),contact=ship(0,0,-58);
  state.entities=[contact];
  assert.equal(draw(state).cue.tag,'AFT · HOLD BRAKE');
  const depth=z=>{contact.z=contact.pz=z;return draw(state);};
  assert.equal(depth(-39).cue.alert,false);
  let result=depth(-32);
  assert.equal(result.cue.tag,'CLOSING · BRAKE');
  assert.equal(result.cue.alert,true);
  assert.equal(result.brackets[0].color,'#ff947b');
  assert.equal(result.fills.filter(fill=>fill==='#ff947b').length,3);
  assert.equal(depth(-36).cue.tag,'CLOSING · BRAKE'); // No flicker as range changes slightly.
  assert.equal(depth(-42).cue.tag,'AFT · HOLD BRAKE');
  assert.equal(depth(-29).cue.alert,false); // Never beep twice for one pass.
  contact.brakeCheck=true;
  assert.equal(draw(state).cue.tag,'AFT · PASSING');
  assert.equal(draw(state).cue.alert,false);
  contact.dead=true;
  const next=ship(0,0,-25);
  state.entities.push(next);
  assert.equal(draw(state).cue.alert,true);
  const fresh=LaserSim.create();
  fresh.entities=[next];
  assert.equal(draw(fresh).cue.alert,true);
});

test('boss overlay shows the variant and replaces the zero-second timer',()=>{
  const draw=cockpitTrace();
  for(const sector of [2,4]){
    const state=LaserSim.create(2038,sector);
    state.t=LaserSim.CFG.duration-LaserSim.CFG.step;
    LaserSim.step(state,{});
    for(let i=0;i<101;i++)LaserSim.step(state,{});
    const ui=draw(state);
    assert.ok(ui.labels.includes(state.boss.spec.name));
    assert.ok(ui.labels.includes('AIM FOR THE HEAD'));
    assert.ok(ui.labels.some(label=>label.endsWith(' /  BOSS')));
    assert.ok(ui.fills.includes(state.boss.spec.color));
    for(let i=0;i<145;i++)LaserSim.step(state,{});
    assert.ok(draw(state).labels.includes('FIREBALL INCOMING'));
  }
});

test('announcement draws over the frozen view, then shakes unless motion is reduced',()=>{
  const regular=cockpitTrace(),reduced=cockpitTrace(true),state=LaserSim.create(2038,2);
  state.t=LaserSim.CFG.duration-LaserSim.CFG.step;
  LaserSim.step(state,{});
  const opening=regular(state);
  assert.ok(opening.labels.includes('WARNING / BOSS INBOUND'));
  assert.ok(opening.labels.includes('JADE SERPENT'));
  assert.deepEqual(opening.blits[0],[0,0,667,375]);
  for(let i=0;i<68;i++)LaserSim.step(state,{});
  assert.ok(regular(state).blits[0][2]>667);
  assert.deepEqual(reduced(state).blits[0],[0,0,667,375]);
  assert.ok(reduced(state).labels.includes('WARNING / BOSS INBOUND'));
  for(let i=0;i<40;i++)LaserSim.step(state,{});
  assert.ok(!regular(state).labels.includes('WARNING / BOSS INBOUND'));
  assert.ok(regular(state).labels.includes('AIM FOR THE HEAD'));
});
