/* Lightweight script integration check. This does not emulate browser gestures. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
test('the HTML script order boots and routes independent steering, fire and throttle pointers',()=>{
  const home=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(home,'index.html'),'utf8');
  function target(){
    const listeners={};
    return {dataset:{},style:{setProperty(){}},
      addEventListener(type,fn){(listeners[type]??=[]).push(fn);},
      dispatch(type,props={}){for(const f of listeners[type]??[])f({preventDefault(){},...props});},
      getBoundingClientRect(){return {width:667,height:375,left:0,top:0};},
      focus(){},setAttribute(){},setPointerCapture(){},getContext(){return context2d;}
    };
  }
  const context2d=new Proxy({}, {get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});
  const nodes=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],target()]));
  const track=nodes.soundtrack;
  Object.assign(track,{currentTime:0,paused:true,starts:0,play(){this.paused=false;this.starts++;return Promise.resolve();},pause(){this.paused=true;}});
  const prefs={};
  const storage={getItem:k=>prefs[k]??null,setItem:(k,v)=>{prefs[k]=v;}};
  const document=Object.assign(target(),{createElement:target,getElementById:id=>nodes[id]});
  const frame=[];
  const env={document,localStorage:storage,devicePixelRatio:1,location:{search:'?test=1'},URLSearchParams,
    requestAnimationFrame:f=>frame.push(f),addEventListener(){}};
  env.window=env;
  vm.createContext(env);
  for(const match of html.matchAll(/<script defer src="([^"]+)"/g)){
    vm.runInContext(fs.readFileSync(path.join(home,match[1]),'utf8'),env);
  }
  const input=(pointerId,clientX,clientY)=>({pointerId,clientX,clientY,button:0});
  let t=0;
  const tick=n=>{for(let i=0;i<n;i++)frame.shift()(t+=17);};
  tick(1);
  assert.equal(env.__test.read().phase,'title');
  assert.equal(track.paused,true);assert.equal(track.starts,0);
  nodes.action.dispatch('click');tick(2);
  assert.equal(track.paused,false);
  nodes.audio.dispatch('click');assert.equal(track.paused,false);assert.equal(prefs['laserblast-mute'],'1');
  nodes.music.dispatch('click');assert.equal(track.paused,true);assert.equal(prefs['laserblast-music'],'0');
  assert.equal(nodes.audio.textContent,'SFX off');
  nodes.music.dispatch('click');assert.equal(track.paused,false);assert.equal(prefs['laserblast-music'],'1');
  nodes.flight.dispatch('pointerdown',input(20,110,210));
  nodes.fire.dispatch('pointerdown',input(21,550,250));tick(20);
  assert.equal(env.__test.read().score,100);
  nodes.flight.dispatch('pointermove',input(20,160,185));tick(8);
  const {x,y}=env.__test.read();assert.ok(x>0&&y<0);
  nodes.fire.dispatch('pointerup',input(21,550,250));
  tick(8);assert.equal(env.__test.read().fire,false);assert.ok(env.__test.read().x>x);
  nodes.boost.dispatch('pointerdown',input(23,420,270));tick(26);
  assert.equal(env.__test.read().boost,true);assert.ok(env.__test.read().speed>75);
  nodes.brake.dispatch('pointerdown',input(22,480,270));tick(12);
  assert.equal(env.__test.read().brake,true);assert.ok(env.__test.read().speed<50);assert.equal(env.__test.read().boosting,false);
  nodes.brake.dispatch('pointercancel',input(22,480,270));assert.equal(env.__test.read().brake,false);
  tick(10);assert.equal(env.__test.read().boosting,true);
  nodes.boost.dispatch('lostpointercapture',input(23,420,270));tick(2);
  assert.equal(env.__test.read().boost,false);
  nodes.flight.dispatch('lostpointercapture',input(20,160,185));
  const releasesAt=env.__test.read().x;tick(8);assert.equal(env.__test.read().x,releasesAt);
  track.currentTime=14;
  nodes.pause.dispatch('click');assert.equal(track.paused,true);
  const pausedAt=env.__test.read().t;
  tick(14);assert.equal(env.__test.read().t,pausedAt);
  nodes.action.dispatch('click');tick(10);assert.ok(env.__test.read().t>pausedAt);
  assert.equal(track.paused,false);assert.equal(track.currentTime,14);
  const ammo=kind=>env.__test.read().ammo[kind];
  assert.equal(ammo('missile'),3);assert.equal(ammo('bomb'),3);
  document.dispatch('keydown',{code:'KeyM'});tick(4);
  document.dispatch('keydown',{code:'KeyM',repeat:true});tick(4);
  assert.equal(ammo('missile'),2);
  document.dispatch('keydown',{code:'KeyB'});tick(4);
  assert.equal(ammo('bomb'),2);
  nodes.bomb.dispatch('click',{detail:1});tick(4);
  assert.equal(ammo('bomb'),1);
  nodes.pause.dispatch('click');assert.equal(nodes.missile.disabled,true);
  document.dispatch('keydown',{code:'KeyM'});nodes.action.dispatch('click');tick(4);
  assert.equal(ammo('missile'),2);
  env.__test.start();tick(4);assert.equal(track.currentTime,0);
  assert.equal(ammo('missile'),3);assert.equal(ammo('bomb'),3);
  // Simulate sector boundaries via the real browser frame and button handlers.
  const originalStep=env.LaserSim.step;
  const endSector=phase=>{
    env.LaserSim.step=state=>{state.phase=phase;};
    tick(4);
    env.LaserSim.step=originalStep;
  };
  const playbackCalls=track.starts;
  const names=['Outer Belt','Glacier Run','Iron Wake'];
  for(const cleared of [1,2,3,4]){
    track.currentTime=cleared*75;
    endSector('won');
    assert.equal(nodes.action.textContent,'Next Sector');
    assert.ok(nodes.copy.textContent.includes('Next: '+names[cleared%3]));
    assert.equal(track.paused,false);assert.equal(track.currentTime,cleared*75);
    if(cleared===1){
      nodes.music.dispatch('click');assert.equal(track.paused,true);
      nodes.music.dispatch('click');assert.equal(track.paused,false);
    }
    nodes.action.dispatch('click');tick(4);
    assert.equal(env.__test.read().sector,cleared+1);
    assert.equal(env.__test.read().sectorName,names[cleared%3]);
    assert.equal(track.currentTime,cleared*75);assert.equal(track.paused,false);
  }
  assert.equal(track.starts,playbackCalls+1); // Only clicking Music on restarted playback.
  endSector('lost');
  assert.equal(track.paused,true);
  assert.equal(nodes.action.textContent,'Fly again');
  nodes.action.dispatch('click');tick(4);
  assert.equal(env.__test.read().sector,1);
  assert.equal(env.__test.read().sectorName,'Outer Belt');
  assert.equal(track.currentTime,0);assert.equal(track.paused,false);
});
