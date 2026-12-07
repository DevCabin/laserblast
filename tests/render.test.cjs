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
