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

function cockpitTrace(){
  const results={brackets:[],labels:[],fills:[]};
  let line=[],saved=[];
  const ctx=new Proxy({
    strokeStyle:'',fillStyle:'',
    save(){saved.push([this.strokeStyle,this.fillStyle]);},
    restore(){[this.strokeStyle,this.fillStyle]=saved.pop();},
    beginPath(){line=[];},
    moveTo(x,y){line.push([x,y]);},
    lineTo(x,y){line.push([x,y]);},
    stroke(){
      if(['#ffd080','#a5fff0'].includes(this.strokeStyle))results.brackets.push({color:this.strokeStyle,line});
    },
    fillText(str){results.labels.push(str);},
    fillRect(){results.fills.push(this.fillStyle);}
  },{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:667,height:375})};
  const env=vm.createContext({LaserSim,devicePixelRatio:1,document:{createElement:()=>canvas}});
  vm.runInContext(fs.readFileSync(require.resolve('../src/render.js'),'utf8'),env);
  const renderer=env.LaserRender.create(canvas);
  return state=>{
    for(const a of Object.values(results))a.length=0;
    renderer.draw(state,1);
    return results;
  };
}
const ship=(x,y,z)=>({kind:'fighter',model:'hunter',x,y,z,px:x,py:y,pz:z,r:8,pass:true,age:.4});
const bounds=line=>{
  const x=line.map(p=>p[0]),y=line.map(p=>p[1]);
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
};
test('aft focuses the closest active contact, then follows that same hull across the windshield',()=>{
  const draw=cockpitTrace(),state=LaserSim.create(),left=ship(8,0,-32),other=ship(-8,0,-51),retreat=ship(0,0,-18);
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

test('each sector gets its own landmarks and sky without modifying flight state',()=>{
  let fills=[],arcs=[],ellipses=[],gradients=[];
  const ctx=new Proxy({
    fillRect(){fills.push(this.fillStyle);},
    arc(_x,_y,_r){arcs.push(this.globalAlpha);},
    ellipse(...args){ellipses.push(args);},
    createRadialGradient(...args){gradients.push(args);return {addColorStop(){}};}
  },{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:667,height:375})};
  const env=vm.createContext({LaserSim,devicePixelRatio:1,document:{createElement:()=>canvas}});
  vm.runInContext(fs.readFileSync(require.resolve('../src/render.js'),'utf8'),env);
  const game=env.LaserRender.create(canvas);
  function at(sector,travel){
    const state=LaserSim.create(2038,sector);
    state.entities=[];state.travel=state.previousTravel=travel;
    fills=[];arcs=[];ellipses=[];gradients=[];
    const before=JSON.stringify(state);
    game.draw(state,1);
    assert.equal(JSON.stringify(state),before);
    return {bg:fills[0],arcs,ellipses,gradients};
  }
  const outer=at(1,0),ice=at(2,0),iron=at(3,0),loop=at(4,0);
  assert.deepEqual([outer.bg,ice.bg,iron.bg],['#050813','#040c15','#0d090e']);
  assert.deepEqual(loop,outer);
  assert.equal(ice.ellipses.length,2); // Both arcs of the ring, behind and in front.
  assert.equal(iron.gradients.length,3); // Sky, corona, then the sun surface.
  assert.equal(iron.ellipses.length,0);
  assert.ok(at(2,1450).arcs[0]>0&&at(2,1450).arcs[0]<1);
  assert.ok(at(3,1500).arcs[0]>0&&at(3,1500).arcs[0]<1);
  assert.deepEqual(at(2,1950).arcs,[]);
  assert.deepEqual(at(3,2120).arcs,[]);
});
