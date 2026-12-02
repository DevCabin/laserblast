/* Browser glue: input becomes intent, simulation events become sound and UI. */
(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const {CFG,clamp}=LaserSim;
  const renderer=LaserRender.create(byId('view'));
  const flight=byId('flight'),stick=byId('stick'),fire=byId('fire'),pause=byId('pause'),audio=byId('audio');
  const overlay=byId('overlay'),title=byId('title'),copy=byId('copy'),action=byId('action');
  const keys=new Set(), firePointers=new Set();
  let tapFire=false, state=LaserSim.create(), phase='title', stickPointer=null, anchorX=0,anchorY=0,x=0,y=0;
  let best=0, muted=false, sound, accumulator=0, last;
  try{best=Number(localStorage.getItem('laserblast-best'))||0;muted=localStorage.getItem('laserblast-mute')==='1';}catch{}
  function remember(k,v){try{localStorage.setItem(k,String(v));}catch{}}
  function soundUI(){audio.textContent=muted?'Sound off':'Sound on';audio.setAttribute('aria-pressed',String(muted));}
  function unlock(){
    if(muted)return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(Audio){sound??=new Audio(); if(sound.state==='suspended')sound.resume().catch(()=>{});}
    }catch{}
  }
  function play(event){
    if(muted||!sound||sound.state!=='running')return;
    const p={laser:[610,165,.075,.055,'triangle'],burst:[127,35,.22,.13,'sawtooth'],damage:[175,39,.23,.15,'triangle'],tail:[410,690,.24,.095,'square'],miss:[240,490,.11,.04,'sine']}[event];
    if(!p)return;
    const t=sound.currentTime,osc=sound.createOscillator(),gain=sound.createGain();
    osc.type=p[4];osc.frequency.setValueAtTime(p[0],t);osc.frequency.exponentialRampToValueAtTime(p[1],t+p[2]);
    gain.gain.setValueAtTime(p[3],t);gain.gain.exponentialRampToValueAtTime(.001,t+p[2]);
    osc.connect(gain).connect(sound.destination);osc.start(t);osc.stop(t+p[2]);
  }
  function clear(){
    keys.clear();firePointers.clear();tapFire=false;stickPointer=null;x=y=0;stick.hidden=true;
    fire.dataset.held='false';
  }
  function updateFire(){
    const pressed=firePointers.size>0||keys.has('Space');
    fire.dataset.held=String(pressed);return pressed;
  }
  function playing(){
    phase='playing';overlay.hidden=true;pause.disabled=fire.disabled=false;clear();accumulator=0;last=undefined;
  }
  function start(seed){state=LaserSim.create(seed);playing();}
  function show(next,headline,message,label){
    phase=next;clear();accumulator=0;pause.disabled=fire.disabled=true;
    overlay.hidden=false;title.textContent=headline;copy.textContent=message;action.textContent=label;action.focus({preventScroll:true});
  }
  function pauseGame(){if(phase==='playing')show('paused','PAUSED','Your flight is on hold.','Resume flight');}
  function finish(){
    if(state.score>best){best=state.score;remember('laserblast-best',best);}
    show(state.phase,state.phase==='won'?'SECTOR CLEAR':'SHIP LOST','Score '+state.score+' · Best '+best,'Fly again');
  }
  soundUI();
  action.addEventListener('click',()=>{unlock();if(phase==='paused')playing();else start();});
  pause.addEventListener('click',pauseGame);
  audio.addEventListener('click',()=>{muted=!muted;remember('laserblast-mute',+muted);soundUI();unlock();});
  function stickMove(e){
    if(e.pointerId!==stickPointer)return;
    const dx=e.clientX-anchorX,dy=e.clientY-anchorY,r=Math.max(34,Math.hypot(dx,dy));
    x=dx/r;y=dy/r;
    stick.style.setProperty('--dx',x*26+'px');stick.style.setProperty('--dy',y*26+'px');
  }
  flight.addEventListener('pointerdown',e=>{
    if(phase!=='playing'||stickPointer!==null||e.button!==0)return;
    e.preventDefault();anchorX=e.clientX;anchorY=e.clientY;stickPointer=e.pointerId;
    const b=flight.getBoundingClientRect();stick.style.left=anchorX-b.left+'px';stick.style.top=anchorY-b.top+'px';
    stick.hidden=false;stickMove(e);flight.setPointerCapture(e.pointerId);
  });
  flight.addEventListener('pointermove',stickMove);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])flight.addEventListener(name,e=>{
    if(e.pointerId===stickPointer){x=y=0;stickPointer=null;stick.hidden=true;}
  });
  fire.addEventListener('pointerdown',e=>{
    if(phase!=='playing'||e.button!==0)return;
    e.preventDefault();firePointers.add(e.pointerId);fire.setPointerCapture(e.pointerId);updateFire();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])fire.addEventListener(name,e=>{
    firePointers.delete(e.pointerId);updateFire();
  });
  fire.addEventListener('click',e=>{if(e.detail===0 && phase==='playing')tapFire=true;});
  const gameKeys=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space']);
  document.addEventListener('keydown',e=>{
    if((e.code==='Escape'||e.code==='KeyP')&&!e.repeat){
      if(phase==='playing')pauseGame();else if(phase==='paused')playing();
      return;
    }
    if(phase==='playing'&&gameKeys.has(e.code)){e.preventDefault();keys.add(e.code);updateFire();}
  });
  document.addEventListener('keyup',e=>{keys.delete(e.code);updateFire();});
  window.addEventListener('blur',pauseGame);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseGame();});
  window.addEventListener('resize',renderer.resize);
  const down=(a,b)=>+(keys.has(a)||keys.has(b));
  function frame(now){
    const dt=last===undefined?0:Math.min(.10,(now-last)/1000);last=now;
    if(phase==='playing'){
      accumulator+=dt;
      while(phase==='playing'&&accumulator>=CFG.step){
        LaserSim.step(state,{
          x:clamp(x+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),-1,1),
          y:clamp(y+down('KeyS','ArrowDown')-down('KeyW','ArrowUp'),-1,1),
          fire:updateFire()||tapFire
        });
        tapFire=false;accumulator-=CFG.step;
        for(const event of state.events)play(event);
        if(state.phase!=='playing')finish();
      }
    }
    renderer.draw(state,phase==='playing'?accumulator/CFG.step:1);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if(new URLSearchParams(location.search).has('test'))window.__test={start,pause:pauseGame,read:()=>({
    phase,x:state.x,y:state.y,t:state.t,score:state.score,hull:state.hull,
    rockCount:state.entities.filter(o=>o.kind==='rock').length,aft:!!state.enemy?.pass,fire:updateFire()||tapFire
  })};
})();
