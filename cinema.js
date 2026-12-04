import {createCamera} from "./camera.js";

const one = selector => document.querySelector(selector);
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (from, to, t) => from + (to - from) * t;
const ease = value => { const t = clamp(value); return t*t*(3-2*t); };
const documentTop = el => el.getBoundingClientRect().top + scrollY;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const hero = one("#inicio"), copy = one(".hero-content"), accent = one(".hero h1 em");
const film = one(".hero-photo"), shutter = one(".hero-shutter"), pier = one(".hero-pier");
const housing = one("#optic"), camera = createCamera(one("#optic-canvas"));
const central = one("#central"), anchor = one("#camera-anchor"), dialog = one("#detail-dialog");
const sections = Array.from(document.querySelectorAll(".stage"));
const nav = Array.from(document.querySelectorAll("#nav a"), link => ({link, node:one(link.hash)}));
const shots = Array.from(document.querySelectorAll(".stage .reveal"), node => ({
  node, section:node.closest(".stage"),
  subject:node.querySelector("h2, .project-img, button") || node,
  details:Array.from(node.querySelectorAll("button, .project-caption, h2, p:not(.eyebrow)"))
}));
const envSection = one("#ambientes");
shots.splice(1,0,{node:envSection.querySelector(".env-pin"),section:envSection,subject:envSection,details:[]});
for (const shot of shots) shot.pinned=shot.section.matches("#solucoes,#ambientes");
const timers = new WeakMap();
const typeSelector = ".projects h2,.projects p,.stage .project-caption > span,.about h2,.about p,.about .text-link";
let lines = [];
const clearance = {x:0, y:0, goalX:0, goalY:0, measuredAt:NaN};
let width, height, headerHeight, heroHeight, mobile, route = [], dockAt, dockX, dockY;
let attention = null, attentionSince = 0, lastLock = -Infinity;
let position = scrollY, lastY = scrollY, speed = 0, lastPaint = -Infinity;
let raf = 0, previousTime = 0, lastDraw = -Infinity, bufferSize = 0, currentLink = "";
let atStart = true, epoch = 0;
const pointer = {x:0, y:0, time:-Infinity, subject:null};
const pan = {angle:-.73, velocity:0}, tilt = {angle:-.11, velocity:0};
const bank = {angle:0, velocity:0};
let focus = 0;

// The motor has bounded acceleration and speed. Tilt settles a little later
// than pan, so the head carries its weight into a turn and comes to rest.
function servo(axis, target, dt, frequency, maxSpeed, damping = .94) {
  const steps = Math.max(1, Math.ceil(dt * 120));
  const step = dt / steps;
  for (let i = 0; i < steps; i++) {
    const acceleration = frequency*frequency*(target-axis.angle) - 2*damping*frequency*axis.velocity;
    axis.velocity = clamp(axis.velocity + clamp(acceleration, -42, 42)*step, -maxSpeed, maxSpeed);
    axis.angle += axis.velocity * step;
  }
}

function setWaiting(el) {
  clearTimeout(timers.get(el));
  el.dataset.phase = "waiting";
}

function develop(el, immediate) {
  if (el.dataset.phase === "ready" || (!immediate && el.dataset.phase === "developing")) return;
  clearTimeout(timers.get(el));
  el.dataset.phase = immediate ? "ready" : "developing";
  if (!immediate) timers.set(el, setTimeout(() => { el.dataset.phase = "ready"; }, 1250));
}

function expose(shot, immediate = false) {
  develop(shot.node, immediate);
  develop(shot.section, immediate);
}

function resetExposures() {
  sections.forEach(setWaiting);
  shots.forEach(shot => setWaiting(shot.node));
  attention = null;
  lastLock = -Infinity;
}

function buildRoute() {
  const large = mobile ? Math.min(width*1.02, 440) : Math.min(width*.51, height*.87, 860);
  const small = mobile ? Math.min(width*.315, 148) : Math.min(width*.20, height*.32, 294);
  const at = (s, x, y, size) => ({s, x:x*width, y:y*height, size});
  route = [
    at(0, mobile?.62:.755, mobile?Math.min(heroHeight*.255,235)/height:.48, large),
    at(heroHeight*.15, mobile?.66:.775, mobile?.235:.47, large*.96),
    at(heroHeight*.40, mobile?.82:.83, mobile?.20:.395, large*.62)
  ];
  const stations = mobile ? [[.90,.145],[.14,.24],[.92,.148],[.105,.17]]
    : [[.385,.22],[.84,.30],[.855,.235],[.195,.425]];
  sections.forEach((section, index) => {
    const top = documentTop(section), [x,y] = stations[index];
    const arrival = Math.max(route.at(-1).s+1, top-height*.34);
    route.push(at(arrival, x, y, small));
    if(index<2) {
      const travel=section.offsetHeight-height;
      const intermediate=index===0?(mobile?[.89,.24]:[.36,.77]):(mobile?[.86,.22]:[.78,.55]);
      route.push(at(top+travel*.48,...intermediate,small*.84));
    }
    const drift = mobile ? .017 : .038;
    route.push(at(Math.max(arrival+10,top+section.offsetHeight-height*.83),
      x+(x>.5?-drift:drift), y+(mobile?.028:.048), small*.93));
  });
  const rect = anchor.getBoundingClientRect();
  dockX=rect.left; dockY=rect.top+scrollY;
  const focalSize=mobile?Math.min(width*1.64,height*.95):Math.min(width*.92,height*1.45,1150);
  anchor.style.setProperty('--dock-size',focalSize+'px');
  dockAt=Math.max(route.at(-1).s+2,dockY-height*.48);
  const approach=dockAt-height*.38;
  if (approach>route.at(-1).s+1)
    route.push(at(approach,mobile?.32:.37,.42,mix(small,focalSize,.38)));
  route.push({s:dockAt,x:dockX,y:dockY-dockAt,size:focalSize});
  // Shape-preserving cubic tangents keep velocity continuous through the waypoints.
  route.forEach((key, i) => {
    key.tangent = {};
    for (const prop of ["x","y","size"]) {
      const a=route[i-1], b=route[i+1];
      const before = a ? (key[prop]-a[prop])/(key.s-a.s) : 0;
      const after = b ? (b[prop]-key[prop])/(b.s-key.s) : 0;
      key.tangent[prop] = before*after>0 ? 2*before*after/(before+after) : 0;
    }
  });
}

function poseAt(s) {
  if (s >= dockAt) return {x:dockX, y:dockY-s, size:route.at(-1).size};
  let i = 0;
  while (i < route.length-2 && s > route[i+1].s) i++;
  const a=route[i], b=route[i+1], span=b.s-a.s, t=clamp((s-a.s)/span);
  const t2=t*t, t3=t2*t;
  const interpolate = prop => (2*t3-3*t2+1)*a[prop] + (t3-2*t2+t)*span*a.tangent[prop]
    + (-2*t3+3*t2)*b[prop] + (t3-t2)*span*b.tangent[prop];
  const arc = Math.sin(Math.PI*t)**2 * Math.min(Math.abs(b.x-a.x)*.065,height*.058);
  const y = interpolate("y") - arc;
  return {x:interpolate("x"), y:mix(y,dockY-s,ease(1-(dockAt-s)/(height*.16))), size:interpolate("size")};
}

function mark(el, fraction = .42) {
  const r = el.getBoundingClientRect();
  return {x:r.left+r.width*fraction, y:r.top+scrollY+Math.min(r.height*.48,104)};
}

// Typography occupies only part of its column. Measure the printed lines once
// so the camera can slide past a caption without obscuring it or jumping lanes.
function measureLines() {
  const range = document.createRange();
  const pageY = scrollY;
  lines = [];
  for (const block of document.querySelectorAll(typeSelector)) {
    const words = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      if (!words.currentNode.textContent.trim()) continue;
      range.selectNodeContents(words.currentNode);
      for (const box of range.getClientRects()) {
        if (box.width > 1) lines.push({left:box.left, right:box.right, top:box.top+pageY, bottom:box.bottom+pageY});
      }
    }
  }
  clearance.measuredAt = NaN;
}

function clearType(pose, pageY, dt) {
  if (pageY < heroHeight*.53 || pageY >= dockAt-height*.52) {
    clearance.x = clearance.y = clearance.goalX = clearance.goalY = 0;
    clearance.measuredAt = NaN;
    return;
  }
  if (!Number.isFinite(clearance.measuredAt) || Math.abs(pageY-clearance.measuredAt) > .7) {
    clearance.measuredAt = pageY;
    const size = pose.size;
    const left = size*.49+5, right = size*.49+5, above = size*.33+5, below = size*.40+5;
    const x = pose.x, y = pose.y+pageY;
    const nearby = lines.filter(line =>
      line.bottom > y-above-size && line.top < y+below+size &&
      line.right > x-left-size && line.left < x+right+size);
    function overlap(dx,dy) {
      let area = 0;
      for (const line of nearby) {
        const w = Math.min(x+dx+right,line.right)-Math.max(x+dx-left,line.left);
        const h = Math.min(y+dy+below,line.bottom)-Math.max(y+dy-above,line.top);
        if (w>0 && h>0) area += w*h;
      }
      return area;
    }
    let best = 100*overlap(0,0), bestX = 0, bestY = 0;
    if (best > 0) {
      function consider(dx,dy) {
        if (Math.abs(dx)>size || Math.abs(dy)>size || x+dx<width*.042 || x+dx>width*.96 ||
            pose.y+dy<headerHeight+above*.45 || pose.y+dy>height-below*.5) return;
        const travel = dx*dx+dy*dy;
        const continuity = (dx-clearance.goalX)**2+(dy-clearance.goalY)**2;
        const cost = travel + .12*continuity + 100*overlap(dx,dy);
        if (cost<best) { best=cost; bestX=dx; bestY=dy; }
      }
      for (const line of nearby) {
        consider(line.left-right-x,0); consider(line.right+left-x,0);
        consider(0,line.top-below-y); consider(0,line.bottom+above-y);
      }
    }
    clearance.goalX=bestX; clearance.goalY=bestY;
  }
  const settling = 1-Math.exp(-dt*11);
  clearance.x=mix(clearance.x,clearance.goalX,settling);
  clearance.y=mix(clearance.y,clearance.goalY,settling);
  const release=ease((dockAt-pageY)/(height*.22));
  pose.x+=clearance.x*release;
  pose.y+=clearance.y*release;
}

function measure() {
  width = document.documentElement.clientWidth;
  height = innerHeight;
  mobile = width <= 720;
  headerHeight = one(".header").offsetHeight;
  heroHeight = hero.offsetHeight;
  buildRoute();
  for (const shot of shots) {
    if (shot.pinned) {
      shot.top=documentTop(shot.section);
      shot.bottom=shot.top+shot.section.offsetHeight;
      shot.mark={x:width*(shot.section===envSection?.32:.66),y:shot.top+height*.43};
      shot.points=[];
      continue;
    }
    const r = shot.node.getBoundingClientRect();
    shot.top = r.top+scrollY;
    shot.bottom = r.bottom+scrollY;
    shot.mark = mark(shot.subject,shot.node.matches(".project-card")?.53:.38);
    shot.points = shot.details.map(el=>mark(el));
    Array.from(shot.node.children).forEach((child, i) =>
      child.style.setProperty("--develop-delay", Math.min(i*32,150)+"ms"));
  }
  nav.forEach(item => { item.top=documentTop(item.node); });
  measureLines();
  lastPaint = -Infinity;
  wake();
}

function chooseShot(y, time) {
  const visible = shots.filter(shot => shot.top-y < height*.90 && shot.bottom-y > headerHeight+12);
  if (attention && visible.includes(attention) &&
      (attention.node.dataset.phase === "waiting" || time-lastLock < 240)) return attention;
  const pending = visible.find(shot => shot.node.dataset.phase === "waiting");
  if (pending) return pending;
  if (attention && visible.includes(attention) && attention.mark.y-y > headerHeight) return attention;
  return visible.reduce((best,shot) => !best || Math.abs(shot.mark.y-y-height*.5) <
    Math.abs(best.mark.y-y-height*.5) ? shot : best, null);
}

// An idle observer looks, holds, then chooses a slightly different direction.
// During a hold there is a very small bearing correction, not a floating chassis.
const patrol = [[-.74,-.11],[-.16,-.032],[-.53,.078],[-.88,-.055],[-.41,-.15]];
function patrolAt(seconds) {
  const beat=seconds/3.05, index=Math.floor(beat)%patrol.length;
  const blend=ease((beat-Math.floor(beat)-.49)/.47);
  const a=patrol[index],b=patrol[(index+1)%patrol.length];
  return {yaw:mix(a[0],b[0],blend),pitch:mix(a[1],b[1],blend)};
}

function aimAt(x,y,pose) {
  const dx=x-pose.x, dy=pose.y-y;
  const depth=Math.max(Math.min(width,height)*.24,Math.abs(dx)*.45,Math.abs(dy)*1.17);
  return {yaw:Math.atan2(dx,depth),pitch:Math.atan2(dy,Math.hypot(depth,dx))};
}

function paintPage(y, still) {
  const exit=still?0:clamp(y/(heroHeight*.8));
  copy.style.transform="translate3d("+(-exit*width*.07)+"px,"+(-exit*height*.13)+"px,0) scale("+(1-exit*.055)+")";
  copy.style.opacity=String(1-ease(clamp(exit*1.62)));
  film.style.transform="translateY("+exit*height*.19+"px) scale("+(1+exit*.12)+")";
  shutter.style.setProperty("--close",ease((exit-.22)/.72)*119+"%");
  accent.style.transform="translateX("+exit*width*.055+"px)";
  central.classList.toggle("online",still||y>dockAt-height*.025);
  let active="";
  for (const item of nav) if (item.top < y+height*.48) active=item.link.hash;
  if (active!==currentLink) {
    nav.forEach(({link})=>link.hash===active?link.setAttribute("aria-current","location"):link.removeAttribute("aria-current"));
    currentLink=active;
  }
  lastPaint=y;
}

function placeMount(pose, pageY, still) {
  const release = still ? 0 : ease((pageY/heroHeight-.16)/.28);
  const onScreen = pageY < heroHeight && release < 1;
  pier.classList.toggle("mounted",onScreen);
  if (!onScreen) return;
  const edge = pose.x + pose.size*.066 + release*width*.14;
  // The back face of the fixed flange projects to (0.691, 0.636) in the square render.
  pier.style.transform="translate3d("+edge+"px,0,0)";
  pier.style.opacity=String(1-release);
  pier.style.setProperty("--contact-x",(pose.x+pose.size*.191-edge)+"px");
  pier.style.setProperty("--contact-y",(pose.y+pageY+pose.size*.136)+"px");
  pier.style.setProperty("--plate-width",pose.size*.20+"px");
  pier.style.setProperty("--plate-height",pose.size*.216+"px");
}

function drawPose(pose, roll, yaw, pitch, time, opticalFocus) {
  // Smaller backing buffers on the distant shots save fill rate. The fixed tier
  // prevents reallocation on every scroll tick while the model changes size.
  const large=mobile?390:620, small=mobile?144:248;
  const base=pose.size>large*1.22?(mobile?600:900):pose.size>(bufferSize>=large?small*1.25:small*1.53)?large:small;
  if (base!==bufferSize) {
    housing.style.width=housing.style.height=base+"px";
    housing.style.transformOrigin="0 0";
    bufferSize=base;
  }
  housing.style.transform="translate3d("+pose.x+"px,"+pose.y+"px,0) rotate("+roll+"rad) scale("+
    pose.size/base+") translate(-50%,-50%)";
  camera.draw(yaw,pitch,time,opticalFocus);
}

function wake() {
  if (!raf && !document.hidden && !dialog.open) raf=requestAnimationFrame(frame);
}

function frame(time) {
  raf=0;
  if (!route.length || document.hidden || dialog.open) return;
  if (!epoch) epoch=time;
  const still=reducedMotion.matches, actual=Math.max(0,scrollY);
  const elapsed=Math.max(.001,(time-(previousTime||time-16.7))*.001),dt=Math.min(elapsed,.055);
  previousTime=time;
  const delta=actual-lastY, jumped=Math.abs(delta)>height*1.55;
  speed=mix(speed,clamp(delta/elapsed,-height*4,height*4),1-Math.exp(-dt*10));
  position=(still||jumped)?actual:mix(position,actual,1-Math.exp(-dt*18));
  if (Math.abs(position-actual)<.22) position=actual;
  lastY=actual;
  if (actual>heroHeight*.85) atStart=false;
  if (!still && !atStart && actual<8) { resetExposures(); atStart=true; }
  const moved=Math.abs(position-lastPaint)>.2;
  if (moved) paintPage(position,still);
  for (const shot of shots) {
    if (shot.node.dataset.phase==="waiting" && (still || shot.bottom-actual<=headerHeight))
      expose(shot,true);
  }
  const pose=poseAt(still?0:position);
  const courseX=pose.x;
  if (still) pose.y-=actual;
  else clearType(pose,position,dt);
  if (moved) placeMount(pose,position,still);
  if (pose.y+pose.size*.65<0) {
    housing.style.visibility="hidden";
    if (position!==actual) wake();
    return;
  }
  housing.style.visibility="visible";
  if (still) { drawPose(pose,0,-.73,-.11,time,.35); return; }

  const seconds=(time-epoch)*.001;
  const next=chooseShot(actual,time);
  if (next!==attention) { attention=next;attentionSince=time; }
  const visitor=attention ? 0 : 1-ease((position/heroHeight-.13)/.38);
  let target={x:mobile?width*.45:dockX-width*.19,y:dockY-actual+height*.2};
  if (attention && position<dockAt-height*.09) {
    let pageMark=attention.mark;
    if(attention.pinned) {
      const env=attention.section===envSection;
      const usable=height-headerHeight;
      const pinTop=Math.min(Math.max(attention.top-actual,headerHeight),attention.bottom-actual-usable);
      const sectionProgress=clamp((actual-attention.top)/Math.max(1,attention.bottom-attention.top-usable));
      const scan=Math.sin(sectionProgress*Math.PI*(env?8:12));
      pageMark={x:width*((env?(mobile?.38:.33):(mobile?.47:.71))+.07*scan),
        y:actual+pinTop+usable*((env?(mobile?.62:.46):(mobile?.60:.52))+.038*scan)};
    }
    if (attention.node.dataset.phase!=="waiting" && attention.points.length) {
      const reading=attention.points.filter(p=>p.y-actual>headerHeight+18 && p.y-actual<height*.85);
      if (reading.length && time-attentionSince>1650)
        pageMark=reading[Math.floor((time-attentionSince-1650)/2550)%reading.length];
      if (pointer.subject?.section===attention.section && time-pointer.time<1900) pageMark=pointer.subject;
    }
    target={x:pageMark.x,y:clamp(pageMark.y-actual,headerHeight+16,height*.91)};
  } else if (!attention && position<dockAt-height*.34) {
    const ahead=shots.find(shot=>shot.bottom>actual+headerHeight);
    if (ahead) target={x:ahead.mark.x,y:clamp(ahead.mark.y-actual,headerHeight+20,height*.91)};
  }
  const directed=aimAt(target.x,target.y,pose), idle=patrolAt(seconds);
  const pointerWeight=1-ease((time-pointer.time-950)/2200);
  const userAim=aimAt(pointer.x,pointer.y,pose);
  const heroPan=mix(idle.yaw,clamp(userAim.yaw,-1.06,.72),pointerWeight*.91);
  const heroTilt=mix(idle.pitch,clamp(userAim.pitch,-.34,.34),pointerWeight*.85);
  const front=ease((position-dockAt+height*.67)/(height*.61));
  const desiredYaw=mix(mix(directed.yaw,heroPan,visitor)+Math.sin(seconds*1.22)*.010,0,front);
  const desiredPitch=mix(mix(directed.pitch,heroTilt,visitor)+Math.sin(seconds*.94+.7)*.008,.052,front);
  if (jumped && front>.99) {pan.angle=0;tilt.angle=.052;pan.velocity=tilt.velocity=0;}
  servo(pan,desiredYaw,dt,13,3.6,.89);
  servo(tilt,desiredPitch,dt,11,2.65,.94);
  const lead=poseAt(clamp(position+speed*.11,0,dockAt));
  const rolling=position>dockAt||visitor>.98?0:clamp((lead.x-courseX)/width*.36,-.038,.038);
  servo(bank,rolling,dt,9,.25);
  const error=Math.hypot(pan.angle-directed.yaw,tilt.angle-directed.pitch);
  const locked=error<.115 && Math.hypot(pan.velocity,tilt.velocity)<.96;
  if (attention?.node.dataset.phase==="waiting" && visitor<.44 &&
      ((locked && time-attentionSince>85) || (attention.top-actual<height*.36 && time-attentionSince>640))) {
    expose(attention);
    lastLock=time;
  }
  const sharp=visitor>.6?.6:1-ease((error-.035)/.43);
  focus=mix(focus,sharp,1-Math.exp(-dt*(sharp>focus?6.4:10)));
  const inMotion=Math.abs(speed)>35 || Math.abs(pan.velocity)+Math.abs(tilt.velocity)>.24;
  if (time-lastDraw>=(inMotion?15:32)) {
    drawPose(pose,bank.angle,pan.angle,tilt.angle,time,focus);
    lastDraw=time;
  }
  wake();
}

window.addEventListener("pointermove",e=>{
  if (e.pointerType!=="mouse" || reducedMotion.matches) return;
  pointer.x=e.clientX;pointer.y=e.clientY;pointer.time=performance.now();
  const control=e.target.closest?.(".stage button,.stage a");
  if (control!==pointer.control) {
    pointer.control=control;
    pointer.subject=control?{...mark(control,.5),section:control.closest(".stage")}:null;
  }
  wake();
},{passive:true});
document.addEventListener("focusin",e=>{
  const shot=shots.find(item=>item.node.contains(e.target));
  if (shot) { expose(shot,true);attention=shot;attentionSince=performance.now();wake(); }
});
window.addEventListener("scroll",wake,{passive:true});
let resizeFrame=0;
function resize() { cancelAnimationFrame(resizeFrame); resizeFrame=requestAnimationFrame(measure); }
window.addEventListener("resize",resize);
new ResizeObserver(resize).observe(document.body);
document.fonts.ready.then(measure);
document.addEventListener("visibilitychange",()=>{ if (!document.hidden) {previousTime=0;wake();} });
dialog.addEventListener("close",wake);
window.addEventListener("pageshow",resize);
function mode() {
  document.body.classList.toggle("motion",!reducedMotion.matches);
  resetExposures();measure();
  // Restored scroll positions and anchor arrivals must be readable immediately.
  for (const shot of shots) if (reducedMotion.matches || (scrollY>100 && shot.top<scrollY+height*.76))
    expose(shot,true);
}
reducedMotion.addEventListener("change",mode);
mode();
