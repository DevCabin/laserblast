/* World depth first, glass and cockpit second, crisp instrument labels last. */
(() => {
  'use strict';
  const {CFG,clamp}=LaserSim;
  const lerp=(a,b,t)=>a+(b-a)*t;
  function create(canvas) {
    const ctx=canvas.getContext('2d'), buffer=document.createElement('canvas');
    const g=buffer.getContext('2d');
    let w,h,d,cssW,cssH,ratio,flightX,flightY;
    const stars=Array.from({length:200},(_,i)=>({
      x:Math.sin(i*115.71+5)*Math.cos(i*3.8)*225,
      y:Math.cos(i*43.17)*Math.sin(i*2.6+1)*154,
      z:(i*137)%590,size:i%17===0?2:1,color:['#49647f','#76a9c3','#c2d7ea','#f5cdad'][i%4]
    }));
    function resize(){
      const bounds=canvas.getBoundingClientRect();
      cssW=Math.max(1,bounds.width);cssH=Math.max(1,bounds.height);
      ratio=Math.min(2,devicePixelRatio||1);
      canvas.width=Math.round(cssW*ratio);canvas.height=Math.round(cssH*ratio);
      buffer.width=cssW<940?430:540;buffer.height=Math.max(170,Math.round(buffer.width*cssH/cssW));
      w=buffer.width;h=buffer.height;d=w*.59;
    }
    function poly(points,fill,stroke){
      g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.lineTo(...p);
      g.closePath();g.fillStyle=fill;g.fill();
      if(stroke){g.strokeStyle=stroke;g.stroke();}
    }
    function project(x,y,z){
      const scale=d/z;
      return {x:w*.5+(x-flightX)*scale,y:h*.445+(y-flightY)*scale,scale};
    }
    function space(travel,time,speed){
      g.fillStyle='#050813';g.fillRect(0,0,w,h);
      const glow=g.createRadialGradient(w*.65,h*.38,5,w*.65,h*.38,w*.49);
      glow.addColorStop(0,'#263353');glow.addColorStop(.45,'#101a31');glow.addColorStop(1,'#05081300');
      g.fillStyle=glow;g.fillRect(0,0,w,h);
      for(const s of stars){
        const z=14+((s.z-travel)%590+590)%590;
        const p=project(s.x,s.y,z);
        if(p.x<0||p.x>w||p.y<0||p.y>h)continue;
        g.fillStyle=s.color;g.globalAlpha=clamp(.9-z/1000,.2,1);
        const size=s.size+(z<55?1:0);
        g.fillRect(Math.round(p.x),Math.round(p.y),size,size);
        if(z<68){const q=project(s.x,s.y,z+4+Math.max(0,speed-CFG.speed)*.23);g.strokeStyle=s.color;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.stroke();}
      }
      g.globalAlpha=1;
      // A distant limb makes lateral travel readable without a fixed horizon.
      const px=w*.79-flightX*.16, py=h*.28-flightY*.16,r=w*.078;
      const planet=g.createRadialGradient(px-r*.37,py-r*.48,0,px,py,r);
      planet.addColorStop(0,'#6c5974');planet.addColorStop(.55,'#37334e');planet.addColorStop(1,'#101322');
      g.beginPath();g.arc(px,py,r,0,7);g.fillStyle=planet;g.fill();
      g.save();g.clip();g.strokeStyle='#7b657466';g.lineWidth=2;
      for(let i=0;i<8;i++){g.beginPath();g.ellipse(px+Math.cos(time*.03+i)*4,py+r*(i*.21-1),r,6,-.14,0,7);g.stroke();}
      g.restore();
    }
    function rock(o,r){
      const q=o.shape.map((s,i)=>{const a=i*2*Math.PI/o.shape.length+o.angle;return [Math.cos(a)*s*r,Math.sin(a)*s*r]});
      poly(q,o.glow?'#d3ece7':'#524c65','#acabbe');
      poly([q[0],q[1],q[2],[-r*.24,-r*.21],q[8]],o.glow?'#afebe1':'#77738a');
      poly([q[3],q[4],q[5],q[6],[r*.15,r*.28]],'#302d47');
      poly([[0,-r*.36],[r*.38,-r*.16],[r*.2,r*.13],[-r*.17,r*.01]],'#3b384d');
    }
    const liveries={
      hunter:{base:'#422536',rim:'#fab287',drive:'#fc665c',wings:[[-1,.3],[-.38,-.14],[0,-.68],[.38,-.14],[1,.3],[.76,.52],[0,.34],[-.76,.52]]},
      scout:{base:'#154448',rim:'#78ffda',drive:'#36edb3',wings:[[-1,.12],[-.53,-.41],[-.21,-.12],[0,-.89],[.21,-.12],[.53,-.41],[1,.12],[.34,.51],[0,.34],[-.34,.51]]},
      raider:{base:'#442650',rim:'#e3adff',drive:'#d46fff',wings:[[-1,-.34],[-.55,-.57],[-.23,-.36],[0,-.64],[.23,-.36],[.55,-.57],[1,-.34],[1,.59],[.46,.73],[0,.48],[-.46,.73],[-1,.59]]},
      heavy:{base:'#481427',rim:'#ff506b',drive:'#ffbc68',wings:[[-1,-.12],[-.87,-.58],[-.43,-.56],[-.22,-.84],[.22,-.84],[.43,-.56],[.87,-.58],[1,-.12],[.80,.68],[.4,.59],[0,.82],[-.4,.59],[-.80,.68]]}
    };
    function fighter(r,model,back=false,glow=false){
      const look=liveries[model]||liveries.hunter;
      const tint=glow?'#ffffff':back&&model==='hunter'?'#ff966d':look.rim;
      poly(look.wings.map(([x,y])=>[x*r,y*r]),look.base,tint);
      poly([[0,-r*.55],[r*.24,r*.06],[0,r*.44],[-r*.24,r*.06]],tint);
      g.fillStyle=look.drive;g.fillRect(-r*.51,r*.31,r*.17,r*.2);g.fillRect(r*.34,r*.31,r*.17,r*.2);
    }
    function world(state,alpha){
      const depths=state.entities.filter(o=>o.z>3).sort((a,b)=>b.z-a.z);
      for(const o of depths){
        const z=lerp(o.pz,o.z,alpha);
        if(z<=3)continue;
        const p=project(lerp(o.px,o.x,alpha),lerp(o.py,o.y,alpha),z),r=p.scale*o.r;
        if(p.x+r<0||p.x-r>w||p.y+r<0||p.y-r>h)continue;
        g.save();g.translate(Math.round(p.x),Math.round(p.y));
        if(o.kind==='rock')rock(o,r);else fighter(r,o.model,false,o.glow>0);
        g.restore();
      }
      for(const e of state.effects){
        const p=project(e.x,e.y,e.z),radius=p.scale*e.size;
        g.globalAlpha=1-e.age/.44;
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6+e.angle,l=radius*(.15+e.age*(2+i%3));
          g.fillStyle=i%2?'#efa77c':'#b3fcf4';g.fillRect(p.x+Math.cos(a)*l,p.y+Math.sin(a)*l,Math.max(1,radius*.16),Math.max(1,radius*.16));
        }
        g.globalAlpha=1;
      }
    }
    function aft(state){
      const a={x:w*.40,y:h*.027,w:w*.20,h:h*.126};
      g.fillStyle='#071d2b';g.fillRect(a.x,a.y,a.w,a.h);g.strokeStyle='#6ba7ad';g.strokeRect(a.x,a.y,a.w,a.h);
      g.save();g.beginPath();g.rect(a.x+1,a.y+1,a.w-2,a.h-2);g.clip();
      for(let i=0;i<31;i++){
        g.fillStyle=i%5?'#385563':'#84b9bf';g.fillRect(a.x+(i*83)%a.w,a.y+(i*37+state.travel*.025)%a.h,1,1);
      }
      const contacts=state.entities.filter(e=>e.kind==='fighter'&&e.z<0).sort((l,r)=>l.z-r.z);
      for(const e of contacts){
        const x=a.x+a.w*.5+clamp((state.x-e.x)*1.18,-a.w*.41,a.w*.41);
        const y=a.y+a.h*.52+clamp((e.y-state.y)*.7,-a.h*.31,a.h*.31);
        const size=clamp(240/-e.z*(e.r/8),3,Math.min(14,a.h*.36));
        g.save();g.translate(x,y);fighter(size,e.model,true,e.glow>0);g.restore();
      }
      g.restore();
      return a;
    }
    function cockpit(state){
      const canopy='#101c2a',edge='#416070';
      poly([[0,0],[w*.13,0],[w*.073,h*.28],[w*.125,h*.79],[0,h*.9]],canopy,edge);
      poly([[w,0],[w*.87,0],[w*.927,h*.28],[w*.875,h*.79],[w,h*.9]],canopy,edge);
      poly([[0,h*.76],[w*.14,h*.81],[w*.31,h*.89],[w*.69,h*.89],[w*.86,h*.81],[w,h*.76],[w,h],[0,h]],'#0b1520',edge);
      poly([[w*.24,h*.97],[w*.31,h*.89],[w*.69,h*.89],[w*.76,h*.97]],'#162938','#345663');
      g.strokeStyle='#71d6d1';
      for(const s of [-1,1]){
        const x=w*.5+s*19;g.beginPath();g.moveTo(x,h*.445);g.lineTo(x+s*5,h*.445);g.stroke();
        g.strokeStyle='#4b898e';g.strokeRect(s<0?w*.115:w*.824,h*.89,w*.06,h*.04);
        g.strokeStyle='#71d6d1';
      }
      if(state.flash>0){
        g.lineWidth=2;
        for(const x of [w*.23,w*.77]){
          g.strokeStyle='#8fffee';g.beginPath();g.moveTo(x,h*.91);g.lineTo(w*.5,h*.445);g.stroke();
        }
        g.lineWidth=1;
      }
      g.strokeStyle='#b4fff0';g.strokeRect(Math.round(w*.5)-4,Math.round(h*.445)-4,8,8);
      if(state.hurt>0){
        g.fillStyle='rgba(248,68,58,'+Math.min(.32,state.hurt*.55)+')';g.fillRect(0,0,w,h);
      }
    }
    function draw(state,alpha){
      flightX=lerp(state.px,state.x,alpha);flightY=lerp(state.py,state.y,alpha);
      space(lerp(state.previousTravel,state.travel,alpha),state.t,state.speed);
      world(state,alpha);cockpit(state);const a=aft(state);
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.imageSmoothingEnabled=false;
      ctx.drawImage(buffer,0,0,cssW,cssH);
      ctx.globalAlpha=.09;ctx.fillStyle='#010305';
      for(let y=0;y<cssH;y+=4)ctx.fillRect(0,y,cssW,1);
      ctx.globalAlpha=1;
      const font=clamp(cssH*.044,11,21);
      ctx.font='700 '+font+'px monospace';ctx.textAlign='center';
      const tails=state.entities.filter(globalThis.LaserSim.isPursuing).length;
      ctx.fillStyle=tails?'#ff9b80':'#a1eae7';
      ctx.fillText(state.prompt>0?'OVERSHOT · FIRE':tails?(tails>1?'AFT ×'+tails+' · BRAKE':'AFT · HOLD BRAKE'):'AFT CAM',cssW*.5,(a.y+a.h)*cssH/h+font+3);
      ctx.textAlign='left';
      ctx.fillStyle=state.boosting?'#f3d191':'#a1eae7';
      ctx.fillText((state.braking?'BRAKE':state.boosting?'BOOST':'SPD')+' '+Math.round(state.speed),cssW*.045,font+8);
      ctx.textAlign='center';
      ctx.fillStyle='#a1eae7';
      ctx.fillText('HULL '+state.hull+'%  /  '+String(state.score).padStart(4,'0')+' PTS  /  '+Math.ceil(CFG.duration-state.t)+'s',cssW*.5,cssH*.948);
    }
    resize();
    return {resize,draw};
  }
  globalThis.LaserRender={create};
})();
