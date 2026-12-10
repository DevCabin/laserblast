/* World depth first, glass and cockpit second, crisp instrument labels last. */
(() => {
  'use strict';
  const {CFG,BOSS_INTRO,clamp,isPursuing}=LaserSim;
  const lerp=(a,b,t)=>a+(b-a)*t;
  const AFT_NEAR=-33,AFT_FAR=-40,AFT_ALERT='#ff947b';
  function create(canvas) {
    const ctx=canvas.getContext('2d'), buffer=document.createElement('canvas');
    const g=buffer.getContext('2d');
    const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    let w,h,d,cssW,cssH,ratio,flightX,flightY;
    let trackedRun=null,trackedShip=null,nearContact=null,warned=new WeakSet();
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
    // Distance windows, not wall-clock timers. Boost passes scenery sooner;
    // pausing freezes it with everything else. The gaps leave open sky.
    const flybys=[
      {from:0,to:1120,side:1,y:.29,size:.078,lit:'#6c5974',mid:'#37334e',dark:'#101322',band:'#7b6574',kind:'bands'},
      {from:1400,to:3090,side:-1,y:.34,size:.086,lit:'#69c3c2',mid:'#285461',dark:'#101e38',band:'#8ebfbd',kind:'rings'},
      {from:3470,to:5270,side:1,y:.23,size:.062,lit:'#edb47e',mid:'#884533',dark:'#2c1b2a',band:'#46253b',kind:'craters'}
    ];
    const smooth=t=>{const v=clamp(t,0,1);return v*v*(3-2*v);};
    function planets(travel){
      for(const body of flybys){
        const t=(travel-body.from)/(body.to-body.from);
        if(t<0||t>=1)continue;
        const alpha=(body.from===0?1:smooth(t/.28))*smooth((1-t)/.46);
        const x=w*(.5+body.side*(.22+t*.40))-flightX*.16;
        const y=h*(body.y-.11*t)-flightY*.16;
        const r=w*body.size*(.72+t*.64);
        g.save();g.translate(x,y);g.globalAlpha=alpha;
        if(body.kind==='rings'){
          g.strokeStyle=body.band;g.lineWidth=r*.13;
          g.beginPath();g.ellipse(0,0,r*1.8,r*.38,-.30,0,Math.PI*2);g.stroke();
        }
        const light=g.createRadialGradient(-r*.37,-r*.48,0,0,0,r);
        light.addColorStop(0,body.lit);light.addColorStop(.58,body.mid);light.addColorStop(1,body.dark);
        g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fillStyle=light;g.fill();
        if(body.kind==='bands'){
          g.clip();g.strokeStyle=body.band+'66';g.lineWidth=2;
          for(let i=0;i<8;i++){g.beginPath();g.ellipse(Math.cos(i)*3,r*(i*.21-1),r,r*.17,-.14,0,Math.PI*2);g.stroke();}
        } else if(body.kind==='rings'){
          g.strokeStyle=body.band;g.lineWidth=r*.13;
          g.beginPath();g.ellipse(0,0,r*1.8,r*.38,-.30,0,Math.PI);g.stroke();
        } else {
          g.fillStyle=body.band+'88';
          for(const [cx,cy,cr] of [[-.39,-.22,.21],[.24,.24,.17],[.22,-.42,.12],[-.24,.47,.09]]){
            g.beginPath();g.ellipse(cx*r,cy*r,cr*r,cr*r*.77,-.18,0,Math.PI*2);g.fill();
          }
        }
        g.restore();
      }
    }
    function space(travel,speed){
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
      planets(travel);
    }
    const minerals={
      stone:['#524c65','#acabbe','#77738a','#302d47','#3b384d'],
      ice:['#445669','#8195a1','#667f8b','#293849','#8a9da6'],
      iron:['#504038','#8d7667','#796459','#332a29','#8f7460'],
      shard:['#5b586f','#aba9bc','#8d88a2','#38344c','#433d57']
    };
    function rock(o,r){
      const [base,rim,light,shadow,core]=minerals[o.type]||minerals.stone;
      const q=o.shape.map((s,i)=>{const a=i*2*Math.PI/o.shape.length+o.angle;return [Math.cos(a)*s*r,Math.sin(a)*s*r]});
      poly(q,o.glow?'#d3ece7':base,rim);
      poly([q[0],q[1],q[2],[-r*.24,-r*.21],q[8]],o.glow?'#afebe1':light);
      poly([q[3],q[4],q[5],q[6],[r*.15,r*.28]],shadow);
      poly([[0,-r*.36],[r*.38,-r*.16],[r*.2,r*.13],[-r*.17,r*.01]],core);
    }
    // Palette order: hull, shadow, armor, outline, canopy, lamps.
    const fleet={
      scout:['#216863','#102f37','#51988e','#8be8d0','#b7fff7','#53ffd5'],
      hunter:['#814437','#3d2933','#bb7261','#ffc39c','#a6ebfb','#ff884e'],
      raider:['#593b79','#281d45','#8266a5','#e6b9ff','#cff2ff','#b68cff'],
      skimmer:['#2b5c7c','#142b4a','#498eaf','#93e7ff','#c5f5ff','#75eaff'],
      wraith:['#766248','#3c302d','#a48b60','#ffe1a0','#d4f6f0','#ffe07d'],
      heavy:['#793c50','#3d2133','#a9606e','#ff8092','#c2e9f2','#ffb46f']
    };
    function fighter(r,model,hit=false,charge=0){
      const [hull,shade,plate,rim,glass,light]=fleet[model]||fleet.hunter;
      const edge=hit?'#ffffff':rim, detail=r>=7;
      const path=(pts,fill,stroke)=>poly(pts.map(([x,y])=>[x*r,y*r]),fill,stroke);
      const oval=(x,y,rx,ry,fill,stroke)=>{
        g.beginPath();g.ellipse(x*r,y*r,rx*r,ry*r,0,0,Math.PI*2);
        g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.stroke();}
      };
      const mirrored=(pts,fill,stroke)=>{
        for(const side of [-1,1])path(pts.map(([x,y])=>[x*side,y]),fill,stroke);
      };
      const lamps=(points)=>{
        if(!detail)return;
        for(const [x,y,s=.10] of points){
          g.fillStyle=light;g.fillRect((x-s/2)*r,(y-.038)*r,s*r,Math.max(1,.076*r));
        }
      };
      const canopy=(top,bottom,width)=>{
        path([[0,top],[width,(top+bottom)*.5],[width*.57,bottom],[-width*.57,bottom],[-width,(top+bottom)*.5]],hit?'#fff':glass);
      };

      if(model==='skimmer'){
        // A saucer has an actual curved hull and dome, not a faceted fighter.
        oval(0,.15,.96,.38,shade,edge);
        oval(0,-.02,.96,.31,hull,edge);
        oval(0,-.22,.38,.26,detail?plate:glass,edge);
        if(detail)oval(-.08,-.29,.19,.10,glass);
        lamps([[-.68,.16],[-.45,.24],[0,.29],[.45,.24],[.68,.16]]);
      } else if(model==='scout'){
        // A compact wedge interceptor with a cut-back trailing edge and two nacelles.
        path([[0,-.88],[.91,.47],[.57,.62],[.24,.39],[0,.55],[-.24,.39],[-.57,.62],[-.91,.47]],hull,edge);
        mirrored([[.17,-.16],[.70,.47],[.56,.51],[.19,.31]],shade);
        path([[0,-.82],[.18,.20],[.09,.47],[-.09,.47],[-.18,.20]],plate);
        canopy(-.32,.11,.14);
        lamps([[-.50,.46,.14],[.50,.46,.14]]);
      } else if(model==='raider'){
        // Four swept wings and four tip pods give it a readable cross-wing profile.
        mirrored([[.09,-.11],[.77,-.71],[.92,-.65],[.74,-.32],[.17,.22]],hull,edge);
        mirrored([[.11,.07],[.74,.38],[.91,.70],[.73,.74],[.12,.43]],hull,edge);
        mirrored([[.69,-.73],[.88,-.79],[.98,-.59],[.79,-.52]],plate,edge);
        mirrored([[.72,.58],[.91,.53],[.98,.75],[.78,.80]],plate,edge);
        path([[0,-.52],[.19,-.20],[.22,.37],[.10,.63],[-.10,.63],[-.22,.37],[-.19,-.20]],shade,edge);
        canopy(-.32,.23,.15);
        lamps([[-.86,-.65],[.86,-.65],[-.86,.67],[.86,.67]]);
      } else if(model==='wraith'){
        // Long split nose, twin bridged hulls, and inner gaps instead of one filled blob.
        mirrored([[.19,-.79],[.43,-.69],[.50,-.29],[.85,-.27],[.96,-.06],[.84,.50],[.54,.55],[.33,.28],[.20,.40]],hull,edge);
        path([[-.55,-.07],[.55,-.07],[.49,.22],[-.49,.22]],shade);
        mirrored([[.23,-.64],[.35,-.51],[.38,-.14],[.25,-.10]],glass);
        mirrored([[.52,-.12],[.83,-.08],[.73,.37],[.58,.40]],plate);
        lamps([[-.69,.36,.15],[.69,.36,.15]]);
      } else if(model==='heavy'){
        // The big red contact is a capital ship: pointed keel, stepped bridge, rows of windows.
        path([[0,-.89],[.91,.35],[.84,.61],[.57,.71],[-.57,.71],[-.84,.61],[-.91,.35]],hull,edge);
        path([[0,-.84],[.17,.43],[.84,.59],[.56,.70],[-.56,.70],[-.84,.59],[-.15,.43]],shade);
        path([[0,-.45],[.35,.29],[.27,.47],[-.27,.47],[-.35,.29]],plate);
        path([[-.24,.20],[-.13,.01],[.13,.01],[.24,.20],[.18,.30],[-.18,.30]],shade,edge);
        lamps([[-.44,.49],[-.29,.53],[-.11,.56],[.11,.56],[.29,.53],[.44,.49]]);
        if(charge>0){
          // Warm warning lights stand out at aft-camera size without replacing the hit outline.
          g.save();
          g.fillStyle='#fff1bc';
          for(const x of [-.41,-.21,0,.21,.41]){
            g.globalAlpha=.58+.42*charge;
            const size=Math.max(1.05,r*(.10+.095*charge));
            g.fillRect(x*r-size*.5,r*.50-size*.5,size,size);
          }
          g.restore();
        }
        if(detail){
          mirrored([[.37,.19],[.52,.31],[.57,.42],[.35,.37]],plate);
          mirrored([[.19,.04],[.26,.10],[.24,.17],[.17,.10]],plate);
          g.fillStyle=glass;g.fillRect(-.13*r,.13*r,.26*r,Math.max(1,.07*r));
        }
      } else {
        // The common hunter is a swept-wing fighter: longer nose, side intakes, twin pods.
        path([[0,-.89],[.21,-.31],[.95,.28],[.94,.47],[.52,.40],[.32,.65],[.14,.55],[-.14,.55],[-.32,.65],[-.52,.40],[-.94,.47],[-.95,.28],[-.21,-.31]],hull,edge);
        mirrored([[.20,-.20],[.76,.26],[.48,.25],[.24,.43]],plate);
        mirrored([[.20,.04],[.38,.23],[.30,.51],[.21,.48]],shade);
        path([[0,-.83],[.21,.08],[.12,.56],[-.12,.56],[-.21,.08]],shade);
        canopy(-.43,.16,.15);
        lamps([[-.33,.49,.12],[.33,.49,.12]]);
      }
    }
    const supplyColor=kind=>kind==='missile'?'#ffe49d':'#ffad92';
    function supply(x,y,r,kind){
      g.save();g.translate(Math.round(x),Math.round(y));
      poly([[0,-r],[r,0],[0,r],[-r,0]],'#14232d',supplyColor(kind));
      g.fillStyle=supplyColor(kind);
      if(kind==='missile'){g.fillRect(-1,-r*.46,2,r*.9);g.fillRect(-r*.34,r*.17,r*.68,2);}
      else {g.fillRect(-r*.3,-r*.1,r*.6,r*.44);g.fillRect(0,-r*.35,2,2);}
      g.restore();
    }
    function serpent(b,alpha){
      const nodes=b.body.map((n,i)=>{
        const q=b.prevBody[i];
        const p=project(lerp(q.x,n.x,alpha),lerp(q.y,n.y,alpha),lerp(q.z,n.z,alpha));
        return {...p,r:p.scale*lerp(11,2,i/(b.body.length-1))};
      });
      for(let i=nodes.length-1;i>0;i--){
        const p=nodes[i],next=nodes[i-1];
        g.lineCap='round';g.lineWidth=p.r*1.8;g.strokeStyle=b.spec.shade;
        g.beginPath();g.moveTo(p.x,p.y);g.lineTo(next.x,next.y);g.stroke();
        g.lineWidth=1;
        g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(next.y-p.y,next.x-p.x));
        const r=p.r;
        poly([[-r,-r*.56],[0,-r],[r*.7,-r*.54],[r*.56,r*.57],[0,r],[-r,r*.52]],b.spec.shade,b.spec.color);
        g.fillStyle=b.spec.color;g.fillRect(-r*.15,-r*.36,Math.max(1,r*.21),r*.72);
        g.restore();
      }
      const p=nodes[0],neck=nodes[1],r=p.scale*b.r;
      g.save();g.translate(p.x,p.y);
      g.rotate(Math.atan2(p.y-neck.y,p.x-neck.x));
      poly([[-r,-r*.86],[-r*.22,-r*.69],[r*.74,-r*.54],[r,0],[r*.74,r*.54],[-r*.22,r*.69],[-r,r*.86],[-r*.66,0]],b.glow>0?'#fff5ec':b.spec.shade,b.spec.color);
      poly([[-r*.44,-r*.53],[r*.38,-r*.29],[r*.08,0],[r*.38,r*.29],[-r*.44,r*.53]],b.spec.color);
      g.fillStyle='#0d1420';
      g.fillRect(-r*.17,-r*.49,r*.15,r*.24);g.fillRect(-r*.17,r*.25,r*.15,r*.24);
      g.fillStyle='#ffe3b3';
      g.fillRect(r*.47,-r*.44,r*.14,r*.15);g.fillRect(r*.47,r*.29,r*.14,r*.15);
      if(b.warning>0){
        g.globalAlpha=.35+b.warning*.65;
        poly([[r*.56,0],[r*.76,-r*.27],[r*1.26,0],[r*.76,r*.27]],'#ffb85f','#fff0c9');
      }
      g.restore();
    }
    function fireball(o,alpha){
      const z=lerp(o.pz,o.z,alpha),p=project(lerp(o.px,o.x,alpha),lerp(o.py,o.y,alpha),z);
      const r=clamp(6*p.scale,3,56),tail=project(o.x-o.vx*.15,o.y-o.vy*.15,o.z+12);
      poly([[tail.x,tail.y],[p.x-r*.8,p.y-r*.51],[p.x+r*.8,p.y+r*.51]],'#ef5d3d');
      poly([[p.x-r,p.y],[p.x-r*.52,p.y-r*.74],[p.x+r*.43,p.y-r*.74],[p.x+r,p.y],[p.x+r*.52,p.y+r*.74],[p.x-r*.43,p.y+r*.74]],'#ff803e','#ffd384');
      poly([[p.x-r*.6,p.y],[p.x,p.y-r*.48],[p.x+r*.59,p.y],[p.x,p.y+r*.48]],'#fff0bc');
    }
    function world(state,alpha,tracked){
      let lead=null;
      const depths=state.entities.filter(o=>o.z>3).sort((a,b)=>b.z-a.z);
      for(const o of depths){
        if(o.kind==='serpent'){g.save();serpent(o,alpha);g.restore();continue;}
        const z=lerp(o.pz,o.z,alpha);
        if(z<=3)continue;
        const p=project(lerp(o.px,o.x,alpha),lerp(o.py,o.y,alpha),z),r=p.scale*o.r;
        if(p.x+r<0||p.x-r>w||p.y+r<0||p.y-r>h)continue;
        g.save();g.translate(Math.round(p.x),Math.round(p.y));
        if(o.kind==='rock')rock(o,r);else fighter(r,o.model,o.glow>0,o.charge);
        // Don't cue a target hidden by the cockpit, or too close to fit a readable bracket.
        if(o===tracked&&(o.brakeCheck||o.overshot)&&p.x>=w*.13&&p.x<=w*.87&&p.y>=h*.18&&p.y<=h*.78&&r<=w*.18)lead={...p,r};
        g.restore();
      }
      for(const o of state.ordnance){
        if(o.kind!=='missile')continue;
        const z=lerp(o.pz,o.z,alpha),p=project(lerp(o.px,o.x,alpha),lerp(o.py,o.y,alpha),z);
        const r=clamp(p.scale*2.3,1.5,9);
        poly([[p.x,p.y-r],[p.x+r*.7,p.y+r*.4],[p.x,p.y+r],[p.x-r*.7,p.y+r*.4]],'#ffe49d');
        g.fillStyle='#f69466';g.fillRect(p.x-r*.3,p.y+r*.53,r*.6,r);
      }
      for(const o of state.pickups){
        const p=project(o.x,o.y,lerp(o.pz,o.z,alpha));
        supply(p.x,p.y,clamp(p.scale*5,4,16),o.kind);
      }
      for(const o of state.fireballs)fireball(o,alpha);
      for(const e of state.effects){
        const p=project(e.x,e.y,e.z),radius=p.scale*e.size;
        g.globalAlpha=1-e.age/.44;
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6+e.angle,l=radius*(.15+e.age*(2+i%3));
          g.fillStyle=i%2?'#efa77c':'#b3fcf4';g.fillRect(p.x+Math.cos(a)*l,p.y+Math.sin(a)*l,Math.max(1,radius*.16),Math.max(1,radius*.16));
        }
        g.globalAlpha=1;
      }
      return lead;
    }
    // Choose by depth in the aft view; once brake-check starts, keep the same
    // object through the gap between the cameras, even with matching ship models.
    function chooseContact(state){
      if(trackedRun!==state){trackedRun=state;trackedShip=nearContact=null;warned=new WeakSet();}
      if(trackedShip&&!trackedShip.dead&&state.entities.includes(trackedShip)&&
          ((trackedShip.brakeCheck&&isPursuing(trackedShip))||(trackedShip.overshot&&trackedShip.age<1.2)))return trackedShip;
      trackedShip=null;
      for(const ship of state.entities){
        if(ship.dead||ship.z>=0||!isPursuing(ship))continue;
        if(!trackedShip||ship.z>trackedShip.z)trackedShip=ship;
      }
      return trackedShip;
    }
    function corners(x,y,r,color,bounds){
      const x0=Math.max(x-r,bounds.l),x1=Math.min(x+r,bounds.r);
      const y0=Math.max(y-r,bounds.t),y1=Math.min(y+r,bounds.b);
      if(x1-x0<4||y1-y0<4)return;
      const k=Math.min(5,(x1-x0)*.29,(y1-y0)*.29);
      g.save();g.lineWidth=1.25;g.strokeStyle=color;g.beginPath();
      for(const [a,b] of [[x0,1],[x1,-1]])for(const [c,d] of [[y0,1],[y1,-1]]){
        g.moveTo(a,c+d*k);g.lineTo(a,c);g.lineTo(a+b*k,c);
      }
      g.stroke();g.restore();
    }
    function aft(state,tracked,close){
      const a={x:w*.40,y:h*.027,w:w*.20,h:h*.126};
      g.fillStyle='#071d2b';g.fillRect(a.x,a.y,a.w,a.h);g.strokeStyle='#6ba7ad';g.strokeRect(a.x,a.y,a.w,a.h);
      g.save();g.beginPath();g.rect(a.x+1,a.y+1,a.w-2,a.h-2);g.clip();
      for(let i=0;i<31;i++){
        g.fillStyle=i%5?'#385563':'#84b9bf';g.fillRect(a.x+(i*83)%a.w,a.y+(i*37+state.travel*.025)%a.h,1,1);
      }
      const contacts=state.entities.filter(e=>e.kind==='fighter'&&!e.dead&&e.z<0).sort((l,r)=>l.z-r.z);
      let focus=null;
      for(const e of contacts){
        const x=a.x+a.w*.5+clamp((state.x-e.x)*1.18,-a.w*.41,a.w*.41);
        const y=a.y+a.h*.52+clamp((e.y-state.y)*.7,-a.h*.31,a.h*.31);
        const size=clamp(240/-e.z*(e.r/8),3,Math.min(14,a.h*.36));
        g.save();g.translate(x,y);fighter(size,e.model,e.glow>0,e.charge);g.restore();
        if(e===tracked)focus={x,y,size};
      }
      for(const o of state.ordnance){
        if(o.kind!=='bomb')continue;
        const x=a.x+a.w*.5+clamp((state.x-o.x)*1.18,-a.w*.41,a.w*.41);
        const y=a.y+a.h*.52+clamp((o.y-state.y)*.7,-a.h*.31,a.h*.31);
        supply(x,y,clamp(5.6-o.age*2,3,6),'bomb');
      }
      if(state.aftFlash>0){g.fillStyle='rgba(255,157,100,'+(state.aftFlash*1.4)+')';g.fillRect(a.x,a.y,a.w,a.h);}
      if(focus)corners(focus.x,focus.y,focus.size+2,close?AFT_ALERT:'#ffd080',{l:a.x+2,r:a.x+a.w-2,t:a.y+2,b:a.y+a.h-2});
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
      const intro=state.bossIntro;
      if(intro)alpha=1;
      flightX=lerp(state.px,state.x,alpha);flightY=lerp(state.py,state.y,alpha);
      space(lerp(state.previousTravel,state.travel,alpha),state.speed);
      const tracked=chooseContact(state),lead=world(state,alpha,tracked);
      const passing=!!(tracked&&(tracked.brakeCheck||tracked.overshot));
      const tailing=tracked&&!passing;
      // Read actual depth. This is a range cue, not a timer or a change to pursuit.
      const close=!!(tailing&&tracked.z>=(nearContact===tracked?AFT_FAR:AFT_NEAR));
      nearContact=close?tracked:null;
      const alert=!intro&&close&&!warned.has(tracked);
      if(alert)warned.add(tracked);
      cockpit(state);const a=aft(state,tracked,close);
      if(lead)corners(lead.x,lead.y,lead.r+3,'#a5fff0',{l:w*.13,r:w*.87,t:h*.181,b:h*.785});
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.imageSmoothingEnabled=false;
      const shake=intro&&intro.age>=BOSS_INTRO.freeze&&!reducedMotion?.matches;
      if(shake){
        const t=intro.age-BOSS_INTRO.freeze,decay=1-t/(BOSS_INTRO.total-BOSS_INTRO.freeze);
        const x=Math.sin(t*77)*7*decay,y=Math.cos(t*94)*5*decay;
        ctx.drawImage(buffer,-8+x,-8+y,cssW+16,cssH+16);
      }else ctx.drawImage(buffer,0,0,cssW,cssH);
      ctx.globalAlpha=.09;ctx.fillStyle='#010305';
      for(let y=0;y<cssH;y+=4)ctx.fillRect(0,y,cssW,1);
      ctx.globalAlpha=1;
      const font=clamp(cssH*.044,11,21);
      ctx.font='700 '+font+'px monospace';ctx.textAlign='center';
      const aftCount=state.entities.filter(e=>!e.dead&&e.z<0&&isPursuing(e)).length;
      const tag=lead?'AHEAD · FIRE':passing?'AFT · PASSING':close?'CLOSING · BRAKE':aftCount?(aftCount>1?'AFT ×'+aftCount+' · HOLD BRAKE':'AFT · HOLD BRAKE'):'AFT CAM';
      if(tailing){
        const width=Math.max(4,font*.50),gap=3;
        const lit=close?3:tracked.z>=-55?2:1;
        for(let i=0;i<3;i++){
          ctx.fillStyle=i<lit?(close?AFT_ALERT:'#ffd080'):'#35545f';
          ctx.fillRect(cssW*.5-(3*width+2*gap)/2+i*(width+gap),a.y*cssH/h+3,width,2);
        }
      }
      ctx.fillStyle=lead?'#a5fff0':close?AFT_ALERT:tracked?'#ffd080':'#a1eae7';
      ctx.fillText(tag,cssW*.5,(a.y+a.h)*cssH/h+font+3);
      if(state.t>0&&state.t<3.5){
        ctx.globalAlpha=Math.min(1,(3.5-state.t)*1.25);
        ctx.fillStyle='#a1eae7';ctx.fillText(state.plan.name.toUpperCase(),cssW*.5,cssH*.285);
        ctx.globalAlpha=1;
      }
      if(state.pickupCue){
        const {kind,full}=state.pickupCue;
        ctx.fillStyle=supplyColor(kind);
        ctx.fillText(full?kind.toUpperCase()+' STOCK FULL':'+1 '+kind.toUpperCase(),cssW*.5,cssH*.60);
      }
      const boss=state.boss&&!state.boss.dead?state.boss:null;
      if(boss){
        const bw=Math.min(cssW*.55,280), bx=(cssW-bw)/2,by=cssH*.825;
        ctx.fillStyle='#0b2028';ctx.fillRect(bx,by,bw,5);
        ctx.fillStyle=boss.spec.color;ctx.fillRect(bx,by,bw*boss.hp/boss.spec.hp,5);
        ctx.fillText(boss.spec.name,cssW*.5,by-5);
        ctx.fillStyle=boss.warning>0?'#ffb575':'#c6e3e2';
        ctx.font='700 '+Math.max(10,font*.72)+'px monospace';
        ctx.fillText(boss.warning>0?'FIREBALL INCOMING':'AIM FOR THE HEAD',cssW*.5,by+font*.85);
        ctx.font='700 '+font+'px monospace';
      }
      ctx.textAlign='left';
      ctx.fillStyle=state.boosting?'#f3d191':'#a1eae7';
      ctx.fillText((state.braking?'BRAKE':state.boosting?'BOOST':'SPD')+' '+Math.round(state.speed),cssW*.045,font+8);
      ctx.textAlign='center';
      ctx.fillStyle='#a1eae7';
      ctx.fillText('HULL '+state.hull+'%  /  '+String(state.score).padStart(4,'0')+' PTS  /  '+(boss||intro?'BOSS':Math.ceil(CFG.duration-state.t)+'s'),cssW*.5,cssH*.948);
      if(intro){
        const scale=clamp(cssW*.049,14,28),mid=cssH*.473,hw=Math.min(cssW*.88,370);
        ctx.fillStyle='rgba(8, 15, 27, .92)';
        ctx.fillRect((cssW-hw)/2,mid-scale*1.6,hw,scale*3.6);
        ctx.fillStyle=state.serpentSpec.color;
        ctx.fillRect((cssW-hw)/2,mid-scale*1.6,hw,2);
        ctx.font='700 '+Math.round(scale*.64)+'px monospace';ctx.fillStyle='#ffd084';
        ctx.fillText('WARNING / BOSS INBOUND',cssW*.5,mid-scale*.58);
        ctx.font='700 '+scale+'px monospace';ctx.fillStyle=state.serpentSpec.color;
        ctx.fillText(state.serpentSpec.name,cssW*.5,mid+scale*.67);
      }
      return {tag,alert:!intro&&alert};
    }
    resize();
    return {resize,draw};
  }
  globalThis.LaserRender={create};
})();
