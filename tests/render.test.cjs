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
