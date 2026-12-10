/* Browser glue: input becomes intent, simulation events become sound and UI. */
(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const {CFG,clamp}=LaserSim;
  const renderer=LaserRender.create(byId('view'));
  const flight=byId('flight'),stick=byId('stick'),fire=byId('fire'),brake=byId('brake'),boost=byId('boost'),pause=byId('pause'),audio=byId('audio');
  const music=byId('music'),soundtrack=byId('soundtrack');
  const specials={missile:byId('missile'),bomb:byId('bomb')};
  const counters={missile:byId('missileCount'),bomb:byId('bombCount')};
  const requested={missile:false,bomb:false};
  const sectorLabel=byId('sector-label');
  const overlay=byId('overlay'),title=byId('title'),copy=byId('copy'),action=byId('action');
  const keys=new Set(), firePointers=new Set(), brakePointers=new Set(), boostPointers=new Set();
  let tapBoost=false, tapBrake=false, tapFire=false, state=LaserSim.create(), phase='title', stickPointer=null, anchorX=0,anchorY=0,x=0,y=0;
  let sector=1, best=0, muted=false, musicOn=true, sound, chaseTag, aftWarnings=0, accumulator=0, last;
  try{best=Number(localStorage.getItem('laserblast-best'))||0;muted=localStorage.getItem('laserblast-mute')==='1';musicOn=localStorage.getItem('laserblast-music')!=='0';}catch{}
  function remember(k,v){try{localStorage.setItem(k,String(v));}catch{}}
  function soundUI(){audio.textContent=muted?'SFX off':'SFX on';audio.setAttribute('aria-pressed',String(!muted));}
  function syncMusic(){
    music.textContent=musicOn?'Music on':'Music off';
    music.setAttribute('aria-pressed',String(musicOn));
    if(musicOn&&(phase==='playing'||phase==='won')){
      // Called directly by Start/Resume/Toggle click or keyboard gesture.
      // A media error must not interrupt play or change the SFX preference.
      if(soundtrack.paused)soundtrack.play()?.catch(()=>{});
    }else soundtrack.pause();
  }
  function unlock(){
    if(muted)return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(Audio){sound??=new Audio(); if(sound.state==='suspended')sound.resume().catch(()=>{});}
    }catch{}
  }
  function play(event){
    if(muted||!sound||sound.state!=='running')return;
    const p={laser:[610,165,.075,.055,'triangle'],burst:[127,35,.22,.13,'sawtooth'],damage:[175,39,.23,.15,'triangle'],tail:[410,690,.24,.095,'square'],closing:[700,1040,.14,.065,'triangle'],overshoot:[280,550,.25,.1,'triangle'],miss:[240,490,.11,.04,'sine'],missile:[295,90,.19,.09,'sawtooth'],bomb:[175,55,.15,.09,'triangle'],pickup:[450,910,.23,.09,'sine'],serpentAlert:[590,480,.48,.105,'triangle'],serpentRumble:[75,29,.65,.13,'sawtooth'],serpent:[240,58,.66,.12,'triangle'],fireball:[320,76,.36,.075,'triangle']}[event];
    if(!p)return;
    const t=sound.currentTime,osc=sound.createOscillator(),gain=sound.createGain();
    osc.type=p[4];osc.frequency.setValueAtTime(p[0],t);osc.frequency.exponentialRampToValueAtTime(p[1],t+p[2]);
    gain.gain.setValueAtTime(p[3],t);gain.gain.exponentialRampToValueAtTime(.001,t+p[2]);
    osc.connect(gain).connect(sound.destination);osc.start(t);osc.stop(t+p[2]);
  }
  function clear(){
    requested.missile=requested.bomb=false;
    keys.clear();firePointers.clear();brakePointers.clear();boostPointers.clear();tapBoost=tapBrake=tapFire=false;stickPointer=null;x=y=0;stick.hidden=true;
    fire.dataset.held=brake.dataset.held=boost.dataset.held='false';
  }
  function updateFire(){
    const pressed=firePointers.size>0||keys.has('Space');
    fire.dataset.held=String(pressed);return pressed;
  }
  function updateBrake(){
    const pressed=brakePointers.size>0||keys.has('ShiftLeft')||keys.has('ShiftRight');
    brake.dataset.held=String(pressed);return pressed;
  }
  function updateBoost(){
    const pressed=boostPointers.size>0||keys.has('KeyE');
    boost.dataset.held=String(pressed);return pressed;
  }
  function specialUI(){
    for(const kind of Object.keys(specials)){
      const count=state.ammo[kind];
      if(counters[kind].textContent!==String(count)){
        counters[kind].textContent=String(count);
        specials[kind].setAttribute('aria-label',(kind==='missile'?'Missile':'Bomb')+', '+count+' left');
      }
      specials[kind].disabled=phase!=='playing'||count===0;
    }
  }
  function playing(){
    phase='playing';overlay.hidden=true;pause.disabled=fire.disabled=brake.disabled=boost.disabled=false;clear();specialUI();accumulator=0;last=undefined;syncMusic();
  }
  function start(seed){
    sector=1;state=LaserSim.create(seed);aftWarnings=0;soundtrack.currentTime=0;playing();
  }
  function nextSector(){
    sector++;state=LaserSim.create(undefined,sector);playing();
  }
  function show(next,headline,message,label){
    phase=next;syncMusic();clear();accumulator=0;pause.disabled=fire.disabled=brake.disabled=boost.disabled=true;specialUI();
    overlay.hidden=false;sectorLabel.textContent='SECTOR '+String(sector).padStart(2,'0')+' / '+state.plan.name.toUpperCase();title.textContent=headline;copy.textContent=message;action.textContent=label;action.focus({preventScroll:true});
  }
  function pauseGame(){if(phase==='playing')show('paused','PAUSED','Your flight is on hold.','Resume flight');}
  function finish(){
    if(state.score>best){best=state.score;remember('laserblast-best',best);}
    const cleared=state.phase==='won',next=LaserSim.sectorPlan(sector+1);
    const score='Score '+state.score+' · Best '+best;
    show(state.phase,cleared?'SECTOR CLEAR':'SHIP LOST',
      cleared?score+' · Next: '+next.name+'. '+next.hint:score,cleared?'Next Sector':'Fly again');
  }
  soundUI();specialUI();syncMusic();
  action.addEventListener('click',()=>{
    unlock();
    if(phase==='paused')playing();
    else if(phase==='won')nextSector();
    else start();
  });
  pause.addEventListener('click',pauseGame);
  audio.addEventListener('click',()=>{muted=!muted;remember('laserblast-mute',+muted);soundUI();unlock();});
  music.addEventListener('click',()=>{
    musicOn=!musicOn;remember('laserblast-music',+musicOn);syncMusic();
  });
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
  function bindHold(button,pointers,refresh,onClick){
    button.addEventListener('pointerdown',e=>{
      if(phase!=='playing'||e.button!==0)return;
      e.preventDefault();pointers.add(e.pointerId);button.setPointerCapture(e.pointerId);refresh();
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,e=>{
      pointers.delete(e.pointerId);refresh();
    });
    button.addEventListener('click',e=>{if(e.detail===0&&phase==='playing')onClick();});
  }
  bindHold(fire,firePointers,updateFire,()=>{tapFire=true;});
  bindHold(brake,brakePointers,updateBrake,()=>{tapBrake=true;});
  bindHold(boost,boostPointers,updateBoost,()=>{tapBoost=true;});
  for(const kind of Object.keys(specials)){
    specials[kind].addEventListener('click',()=>{if(phase==='playing')requested[kind]=true;});
  }
  const gameKeys=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','ShiftLeft','ShiftRight','KeyE']);
  document.addEventListener('keydown',e=>{
    if((e.code==='Escape'||e.code==='KeyP')&&!e.repeat){
      if(phase==='playing')pauseGame();else if(phase==='paused')playing();
      return;
    }
    if(phase==='playing'&&(e.code==='KeyM'||e.code==='KeyB')){
      e.preventDefault();if(!e.repeat)requested[e.code==='KeyM'?'missile':'bomb']=true;
      return;
    }
    if(phase==='playing'&&gameKeys.has(e.code)){e.preventDefault();keys.add(e.code);updateFire();updateBrake();updateBoost();}
  });
  document.addEventListener('keyup',e=>{keys.delete(e.code);updateFire();updateBrake();updateBoost();});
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
          fire:updateFire()||tapFire,brake:updateBrake()||tapBrake,boost:updateBoost()||tapBoost,missile:requested.missile,bomb:requested.bomb
        });
        requested.missile=requested.bomb=false;tapFire=tapBrake=tapBoost=false;specialUI();accumulator-=CFG.step;
        for(const event of state.events)play(event);
        if(state.phase!=='playing')finish();
      }
    }
    const chase=renderer.draw(state,phase==='playing'?accumulator/CFG.step:1);
    chaseTag=chase.tag;
    if(phase==='playing'&&chase.alert){aftWarnings++;play('closing');}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if(new URLSearchParams(location.search).has('test'))window.__test={start,pause:pauseGame,read:()=>({
    phase,sector,chaseTag,aftWarnings,bossIntro:state.bossIntro?.age??null,boss:state.boss?{name:state.boss.spec.name,hp:state.boss.hp,fireballs:state.fireballs.length}:null,sectorName:state.plan.name,x:state.x,y:state.y,t:state.t,score:state.score,hull:state.hull,ammo:{...state.ammo},
    rockCount:state.entities.filter(o=>o.kind==='rock').length,aft:state.entities.some(globalThis.LaserSim.isPursuing),overshot:state.entities.some(e=>e.overshot),aftModels:state.entities.filter(globalThis.LaserSim.isPursuing).map(e=>e.model),speed:state.speed,fire:fire.dataset.held==='true',brake:brake.dataset.held==='true',boost:boost.dataset.held==='true',boosting:state.boosting
  })};
})();
