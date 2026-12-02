/* Optional Chromium smoke test. Supply Playwright with NODE_PATH if installed externally. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=(process.env.GAME_URL||'http://127.0.0.1:8901')+'/?test=1';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
  const errors=[];
  async function open(options){
    const p=await browser.newPage(options);
    p.on('pageerror',e=>errors.push(e.message));
    const res=await p.goto(url);assert.ok(res.ok());
    await p.getByRole('button',{name:'Launch sortie'}).click();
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
    await phone.getByRole('button',{name:'Pause',exact:true}).tap();
    await phone.getByRole('button',{name:'Resume flight'}).tap();
    await phone.waitForFunction(()=>window.__test.read().phase==='playing'&&!window.__test.read().fire);
    assert.deepEqual(errors,[]);
    console.log('Desktop launch, hit, pause/resume; landscape touch hold-fire, strafe, and cancel: pass');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
