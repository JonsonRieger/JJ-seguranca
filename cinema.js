import {createCamera,cameraLensPosition} from "./camera.js";
const one=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
const optic=one("#optic"),camera=createCamera(one("#optic-canvas"));
const rings=one(".optic-rings"),light=one(".light-field"),beam=one("#beam"),gradient=one("#beam-gradient");
const hero=one(".hero"),copy=one(".hero-content"),photo=one(".hero-photo"),shutter=one(".hero-shutter"),heroAccent=one(".hero h1 em");
const central=one("#central"),plan=one("#plan-box"),tracked=all(".stage"),links=all("#nav a");
const topOf=node=>node.getBoundingClientRect().top+scrollY;
let w,h,mobile,positions=[],cues=[],exposures=[],dockAt,dockX,dockY,heroHeight,anchors=[];
let scroll=scrollY,raf=0,last=0,aimX=0,aimY=0,yaw=-.78,pitch=-.12,lastCanvas=-999;
let mouseX=0,mouseY=0,restX=0,restY=0,lastIntent=-10000,painted=-999,currentLink="",lastBase=0;
function measure(){
  w=document.documentElement.clientWidth;h=innerHeight;mobile=w<=720;heroHeight=hero.offsetHeight;
  const maxScroll=document.documentElement.scrollHeight-h,r=plan.getBoundingClientRect();
  dockX=mobile?w*.87:r.right-Math.min(w*.038,54);
  dockY=r.top+scrollY+(mobile?-24:-16);
  dockAt=Math.max(topOf(central)-h*.24,Math.min(maxScroll*.555,dockY-h*.19));
  const big=mobile?Math.min(w*1.02,440):Math.min(w*.51,h*.87,860);
  const small=mobile?Math.min(w*.29,136):Math.min(w*.18,h*.3,275);
  positions=[{s:0,x:w*(mobile?.62:.755),y:mobile?Math.min(heroHeight*.255,235):h*.48,size:big},
    {s:heroHeight*.37,x:w*(mobile?.79:.82),y:h*(mobile?.21:.41),size:big*.62}];
  const locations=mobile?[[.86,.16],[.16,.19],[.85,.16],[.16,.19]]:[[.235,.78],[.8,.42],[.84,.26],[.21,.37]];
  cues=[];exposures=[];
  tracked.forEach((section,index)=>{
    const top=topOf(section),[nx,ny]=locations[index],arrival=Math.max(positions.at(-1).s+1,top-h*.26);
    exposures.push({section,start:top-h*.8,end:top-h*.24});
    positions.push({s:arrival,x:w*nx,y:h*ny,size:small});
    positions.push({s:Math.max(arrival+10,top+section.offsetHeight-h*.84),x:w*(nx+(nx>.5?-.045:.045)),y:h*(ny+.065),size:small*.92});
    section.querySelectorAll(".reveal").forEach((node,part)=>{
      const box=node.getBoundingClientRect(),t=box.top+scrollY;
      const start=Math.max(top-h*.66,t-h*.89)+(mobile?0:part*h*.13);
      const fx=nx<.5?.32:.70,fy=.29;
      node.style.setProperty("--fx",fx*100+"%");node.style.setProperty("--fy",fy*100+"%");
      cues.push({node,start,end:start+h*(mobile?.33:.35),x:box.left+box.width*fx,
        y:t+Math.min(box.height*fy,h*.22),radius:Math.hypot(box.width,box.height),lit:-1});
    });
  });
  cues.sort((a,b)=>a.start-b.start);
  dockAt=Math.max(positions.at(-1).s+1,dockAt);
  positions.push({s:dockAt,x:dockX,y:dockY-dockAt,size:small*.82});
  anchors=links.map(a=>({link:a,top:topOf(one(a.hash))}));
  aimX=w*.5;aimY=h*.43;painted=-999;wake();
}
function pathAt(s){
  if(s>=dockAt)return {...positions.at(-1),x:dockX,y:dockY-s};
  let i=0;
  while(i<positions.length-2 && s>positions[i+1].s)i++;
  const a=positions[i],b=positions[i+1],raw=clamp((s-a.s)/(b.s-a.s)),t=ease(raw),arc=Math.sin(Math.PI*raw)**2;
  return {x:mix(a.x,b.x,t)+arc*(b.y-a.y)*.18,y:mix(a.y,b.y,t)-arc*Math.min(Math.abs(b.x-a.x)*.11,h*.085),size:mix(a.size,b.size,t)};
}
function wake(){if(!raf&&!document.hidden)raf=requestAnimationFrame(frame);}
function frame(time){
  raf=0;if(!positions.length||document.hidden)return;
  const dt=Math.min(time-last||16,60);last=time;
  const reduced=reduce.matches;
  scroll=reduced?scrollY:mix(scroll,scrollY,1-Math.exp(-dt*.019));
  if(Math.abs(scroll-scrollY)<.35)scroll=scrollY;
  const s=scroll,progress=reduced?0:clamp(s/(heroHeight*.80)),moving=Math.abs(painted-s)>.25;
  if(moving){
    copy.style.transform="translate3d("+(-progress*w*.07)+"px,"+(-progress*h*.13)+"px,0) scale("+(1-progress*.055)+")";
    copy.style.opacity=String(1-ease(clamp(progress*1.62)));
    photo.style.transform="translateY("+progress*h*.19+"px) scale("+(1+progress*.12)+")";
    shutter.style.setProperty("--close",ease(clamp((progress-.22)/.72))*119+"%");
    heroAccent.style.transform="translateX("+progress*w*.055+"px)";
    for(const exposure of exposures){
      const amount=reduced?0:1-ease(clamp((s-exposure.start)/(exposure.end-exposure.start)));
      exposure.section.style.setProperty("--scene-dark",amount.toFixed(3));
    }
    for(const cue of cues){
      const v=reduced?1:ease(clamp((s-cue.start)/(cue.end-cue.start)));
      const radius=v>=1?null:Math.round(mix(-36,cue.radius,v));
      if(cue.lit!==radius){
        cue.node.style.setProperty("--radius",(radius??cue.radius+60)+"px");
        cue.node.classList.toggle("visible",radius===null);cue.lit=radius;
      }
    }
    central.classList.toggle("online",reduced||s>dockAt-h*.025);
    let active="";
    for(const a of anchors)if(a.top<s+h*.48)active=a.link.hash;
    if(active!==currentLink){links.forEach(a=>a.hash===active?a.setAttribute("aria-current","location"):a.removeAttribute("aria-current"));currentLink=active;}
    painted=s;
  }
  const pos=pathAt(reduced?0:s);
  if(reduced)pos.y-=s;
  if(pos.y+pos.size*.65<0){optic.style.visibility="hidden";light.style.opacity=0;if(scroll!==scrollY)wake();return;}
  optic.style.visibility="visible";
  const visitor=clamp(1-s/(heroHeight*.70)),fresh=clamp(1-(time-lastIntent)/2400);
  restX=mix(restX,mouseX*fresh,1-Math.exp(-dt*.005));restY=mix(restY,mouseY*fresh,1-Math.exp(-dt*.005));
  let cue=cues[0];
  for(const next of cues)if(s>=next.start-h*.075)cue=next;
  const docking=s>positions.at(-2).s;
  const goalX=docking?(mobile?w*.46:dockX-w*.19):cue.x;
  const goalY=docking?dockY-s+h*.17:clamp(cue.y-s,h*.16,h*.86);
  aimX=mix(aimX,goalX,1-Math.exp(-dt*.012));aimY=mix(aimY,goalY,1-Math.exp(-dt*.012));
  const idle=reduced?0:1,breathe=Math.sin(time*.00134)*idle;
  const targetYaw=mix(clamp((aimX-pos.x)/(w*.32),-1.1,1.1),-.78+restX*.31,reduced?1:visitor)+Math.sin(time*.00083)*.050*idle;
  const targetPitch=mix(clamp((pos.y-aimY)/(h*.9),-.43,.35),-.12-restY*.13,reduced?1:visitor)+breathe*.029;
  yaw=mix(yaw,targetYaw,1-Math.exp(-dt*.009));pitch=mix(pitch,targetPitch,1-Math.exp(-dt*.009));
  // The perspective object travels as one continuous canvas. Keep its backing buffer stable during each shot.
  const base=mobile?390:600;
  if(base!==lastBase){optic.style.width=base+"px";optic.style.height=base+"px";lastBase=base;}
  const left=pos.x-pos.size/2,top=pos.y-pos.size/2+breathe*1.65;
  optic.style.transformOrigin="0 0";optic.style.transform="translate3d("+left+"px,"+top+"px,0) scale("+pos.size/base+")";
  rings.style.opacity=String(visitor*.66);
  if(time-lastCanvas>(moving?15:31)||reduced){camera.draw(yaw,pitch,time);lastCanvas=time;}
  const lens=cameraLensPosition(yaw,pitch),x=left+lens.x*pos.size,y=top+lens.y*pos.size;
  const dx=aimX-x,dy=aimY-y,distance=Math.max(1,Math.hypot(dx,dy)),spread=Math.min(w*.105,distance*.21);
  const ex=aimX+dx*.17,ey=aimY+dy*.17,px=-dy/distance*spread,py=dx/distance*spread;
  beam.setAttribute("d","M"+x+","+y+" L"+(ex+px)+","+(ey+py)+" Q"+(ex+dx*.12)+","+(ey+dy*.12)+" "+(ex-px)+","+(ey-py)+"Z");
  for(const [k,v] of Object.entries({x1:x,y1:y,x2:ex,y2:ey}))gradient.setAttribute(k,v);
  light.style.opacity=reduced?"0":String((1-visitor)*clamp((dockAt+h*.08-s)/(h*.22)));
  if(!reduced||scroll!==scrollY)wake();
}
window.addEventListener("pointermove",e=>{
  if(e.pointerType!=="mouse")return;
  mouseX=clamp(e.clientX/w*2-1,-1,1);mouseY=clamp(e.clientY/h*2-1,-1,1);
  lastIntent=performance.now();wake();
},{passive:true});
window.addEventListener("scroll",wake,{passive:true});
let resizeFrame=0;
function resize(){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(measure);}
window.addEventListener("resize",resize);new ResizeObserver(resize).observe(document.body);
document.fonts.ready.then(measure);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){last=0;wake();}});
function mode(){document.body.classList.toggle("motion",!reduce.matches);measure();}
reduce.addEventListener("change",mode);mode();
