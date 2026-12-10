/* Optional Chromium smoke test. Supply Playwright with NODE_PATH if installed externally. */
const assert=require('node:assert/strict');
let chromium;
try { ({chromium}=require('playwright')); }
catch (error) { if(error.code!=='MODULE_NOT_FOUND')throw error; ({chromium}=require('playwright-core')); }
const url=(process.env.GAME_URL||'http://127.0.0.1:8901')+'/?test=1';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
  const errors=[];
  async function open(options){
    const p=await browser.newPage(options);
    p.on('pageerror',e=>errors.push(e.message));
    const res=await p.goto(url);assert.ok(res.ok());
    await p.getByRole('button',{name:'Start Mission'}).click();
    await p.waitForFunction(()=>window.__test.read().phase==='playing');
    return p;
  }
  try{
    const desktop=await open({viewport:{width:1280,height:720}});
    await desktop.keyboard.down('Space');
    await desktop.waitForFunction(()=>window.__test.read().score>=100);
    await desktop.keyboard.up('Space');
    await desktop.keyboard.press('Escape');
    const t=await desktop.evaluate(()=>window.__test.read().t);
    await desktop.waitForTimeout(150);
    assert.equal(await desktop.evaluate(()=>window.__test.read().t),t);
    await desktop.keyboard.press('Escape');
    await desktop.waitForFunction(t=>window.__test.read().t>t,t);
    await desktop.keyboard.down('e');
    await desktop.waitForFunction(()=>window.__test.read().speed>79);
    await desktop.keyboard.down('Shift');
    await desktop.waitForFunction(()=>window.__test.read().speed<46);
    await desktop.keyboard.up('Shift');
    await desktop.keyboard.up('e');
    await desktop.waitForFunction(()=>Math.abs(window.__test.read().speed-62)<2);
    // Fly unarmed until the first contact closes, then brake using the normal input.
    await desktop.waitForFunction(()=>window.__test.read().chaseTag==='CLOSING · BRAKE');
    assert.equal(await desktop.evaluate(()=>window.__test.read().aftWarnings),1);
    await desktop.keyboard.down('Shift');
    await desktop.waitForFunction(()=>window.__test.read().chaseTag==='AFT · PASSING');
    await desktop.waitForFunction(()=>window.__test.read().chaseTag==='AHEAD · FIRE');
    await desktop.keyboard.up('Shift');
    assert.equal(await desktop.evaluate(()=>window.__test.read().aftWarnings),1);
    await desktop.close();
    const phone=await open({viewport:{width:667,height:375},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const cdp=await phone.context().newCDPSession(phone);
    const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const box=await phone.getByRole('button',{name:'Fire laser'}).boundingBox();
    const gun={id:2,x:box.x+box.width/2,y:box.y+box.height/2};
    const thumb={id:1,x:110,y:240};
    await send('touchStart',[thumb]);
    await send('touchStart',[thumb,gun]);
    await phone.waitForFunction(()=>window.__test.read().score>=100);
    await send('touchMove',[{...thumb,x:153,y:206},gun]);
    await phone.waitForFunction(()=>{const s=window.__test.read();return s.fire&&s.x>3&&s.y< -2;});
    await send('touchCancel',[]);
    await phone.waitForFunction(()=>!window.__test.read().fire);
    await phone.waitForTimeout(80);
    const released=await phone.evaluate(()=>window.__test.read());
    await phone.waitForTimeout(120);
    assert.equal((await phone.evaluate(()=>window.__test.read())).x,released.x);
    const speedPoint=async(name,id)=>{
      const b=await phone.getByRole('button',{name,exact:true}).boundingBox();
      return {id,x:b.x+b.width/2,y:b.y+b.height/2};
    };
    const boost=await speedPoint('BOOST',3),brake=await speedPoint('BRAKE',4);
    await send('touchStart',[boost]);
    await phone.waitForFunction(()=>{const s=window.__test.read();return s.boost&&s.speed>79;});
    await send('touchStart',[boost,brake]);
    await phone.waitForFunction(()=>{const s=window.__test.read();return s.brake&&s.speed<46;});
    await send('touchCancel',[]);
    await phone.waitForFunction(()=>{const s=window.__test.read();return !s.boost&&!s.brake&&Math.abs(s.speed-62)<2;});
    await phone.getByRole('button',{name:'Pause',exact:true}).tap();
    await phone.getByRole('button',{name:'Resume flight'}).tap();
    await phone.waitForFunction(()=>window.__test.read().phase==='playing'&&!window.__test.read().fire);
    assert.deepEqual(errors,[]);
    console.log('Desktop and landscape touch: launch, fire, strafe, pause/resume, boost, brake override, release, and aft chase handoff: pass');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
