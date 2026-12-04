import { initCatalog } from "./catalog.js";
import { mountNotebook } from "./notebook.js";

const clamp = value => Math.min(1, Math.max(0, value));
const span = (value, start, end) => clamp((value-start)/(end-start));
const smooth = t => t*t*(3-2*t);
const rounded = value => value.toFixed(3);

// The first part of each chapter is a reading hold. Only the last part
// hands the frame to its successor. The same curve runs backwards.
function chapterAt(progress, count) {
  const unit = Math.min(count-.00001, progress*count);
  const from = Math.floor(unit);
  const blend = from===count-1 ? 0 : smooth(span(unit-from,.53,.99));
  return {from, blend, index: blend<.5 ? from : from+1, unit};
}

function serviceCarousel(section) {
  const deck=section.querySelector('.service-deck');
  const slides=[...section.querySelectorAll('.service-slide')];
  const meter=section.querySelector('.service-progress');
  const counter=meter.querySelector('span');
  let current=0;
  function step(event) {
    const direction={ArrowRight:1,ArrowLeft:-1}[event.key];
    if (!direction || !section.classList.contains('is-scrubbed')) return;
    event.preventDefault();
    const next=Math.max(0,Math.min(slides.length-1,current+direction));
    const pin=section.querySelector('.story-pin');
    const top=section.getBoundingClientRect().top+scrollY-document.querySelector('.header').offsetHeight;
    const travel=section.offsetHeight-pin.offsetHeight;
    window.scrollTo({top:top+travel*(next+.23)/slides.length,behavior:'instant'});
    deck.focus({preventScroll:true});
  }
  deck.addEventListener('keydown',step);
  return (p,staticPage) => {
    const state=chapterAt(p,slides.length);
    current=state.index;
    deck.tabIndex=staticPage?-1:0;
    counter.textContent=String(current+1).padStart(2,'0');
    meter.style.setProperty('--service-prog',rounded((state.from+state.blend+1)/slides.length));
    slides.forEach((slide,i)=>{
      const d=i-state.from-state.blend, distance=Math.abs(d);
      slide.hidden=!staticPage && distance>2.15;
      slide.inert=!staticPage && current!==i;
      if (staticPage) {
        slide.removeAttribute('aria-current'); slide.removeAttribute('style'); return;
      }
      slide.setAttribute('aria-current',String(i===current));
      if (slide.hidden) return;
      const scale=1-.105*Math.min(1.75,distance);
      slide.style.zIndex=String(50-Math.round(distance*12));
      slide.style.opacity=rounded(Math.max(0,1-Math.min(1,distance)*.56-Math.max(0,distance-1)*.36));
      slide.style.setProperty('--neighbor-label',rounded(1-smooth(span(distance,.17,.96))*.91));
      slide.style.transform='translate3d('+rounded(d*46)+'%,'+rounded(distance*3.4)+'%,'+rounded(-distance*78)+'px) rotateY('+rounded(d*-19)+'deg) rotateZ('+rounded(d*2.8)+'deg) scale('+rounded(scale)+')';
    });
  };
}

function environments(section) {
  const chapters=[...section.querySelectorAll('.env-chapter')].map(el=>({
    el, image:el.querySelector('.env-drift'), type:el.querySelector('.env-type')
  }));
  const marks=[...section.querySelectorAll('.env-meter span')];
  return (p,staticPage)=>{
    const state=chapterAt(p,chapters.length);
    chapters.forEach(({el,image,type},i)=>{
      if (staticPage) {
        el.hidden=false;el.removeAttribute('aria-hidden');el.removeAttribute('style');
        image.removeAttribute('style');type.removeAttribute('style');return;
      }
      const entering=i===state.from+1 && state.blend>0;
      el.hidden=i!==state.from && !entering;
      el.setAttribute('aria-hidden',String(i!==state.index));
      marks[i].setAttribute('aria-current',String(i===state.index));
      marks[i].style.setProperty('--read',rounded(clamp(state.unit-i)));
      if (el.hidden) return;
      el.style.zIndex=entering?'2':'1';
      el.style.opacity=entering?rounded(state.blend):'1';
      const exposure=entering?.6+.4*state.blend:1;
      image.style.filter='brightness('+rounded(exposure)+')';
      const turn=clamp(state.unit-i);
      image.style.transform='translateX('+rounded((turn-.5)*(i%2?2.3:-2.3))+'%) scale('+rounded(1.015+.045*turn)+')';
      type.style.opacity=rounded(entering?smooth(span(state.blend,.45,.9)):1-smooth(span(state.blend,.02,.48)));
      type.style.transform='translateY('+rounded(entering?(1-state.blend)*20:-state.blend*14)+'px)';
    });
  };
}

function notebookScene(section) {
  const host=section.querySelector('#notebook-host'), plan=host.querySelector('svg');
  const draw=mountNotebook(host,plan);
  const set=section.querySelector('.laptop-set'), title=section.querySelector('.studio-intro');
  const view=plan.querySelector('.blueprint-drawing'), network=plan.querySelector('.plan-network path');
  const coverage=plan.querySelector('.camera-coverage'), gate=plan.querySelector('.plan-door');
  const perimeter=plan.querySelector('.perimeter-line'), nodes=plan.querySelector('.plan-nodes');
  const signal=plan.querySelector('.plan-signal'), routeLength=network.getTotalLength();
  const captions=[...section.querySelectorAll('.plan-caption p')];
  const camera=[ [0,1,0,0],[.27,1,0,0],[.43,1.37,34,9],[.54,1.37,34,9],
    [.64,1.32,-15,-16],[.73,1.32,-15,-16],[.86,1.07,0,0],[1,1.02,0,0] ];
  return (p,staticPage)=>{
    const time=staticPage?1:p;
    draw(time);
    const open=span(time,0,.30);
    title.style.opacity=staticPage?'1':rounded(1-span(time,0,.20));
    title.style.transform=staticPage?'none':'translateY('+rounded(100*open)+'px)';
    set.style.setProperty('--machine-lift',rounded(6*(1-open)-3.4*open)+'vh');
    set.style.setProperty('--inspection',rounded(staticPage?1:1+.12*smooth(span(time,.32,.59))-.07*smooth(span(time,.76,.95))));
    let i=0;while(i<camera.length-2 && time>camera[i+1][0])i++;
    const a=camera[i],b=camera[i+1],blend=smooth(span(time,a[0],b[0]));
    const sample=k=>rounded(a[k]+(b[k]-a[k])*blend);
    view.style.transform='translate('+sample(2)+'px,'+sample(3)+'px) scale('+sample(1)+')';
    const wired=smooth(span(time,.23,.74));
    network.style.strokeDashoffset=rounded(1-wired);
    const point=network.getPointAtLength(wired*routeLength);
    signal.setAttribute('cx',point.x);signal.setAttribute('cy',point.y);
    signal.style.opacity=rounded(smooth(span(time,.23,.29))*(1-smooth(span(time,.70,.77))));
    coverage.style.opacity=rounded(.08+.91*smooth(span(time,.27,.46)));
    gate.style.opacity=rounded(smooth(span(time,.51,.64)));
    perimeter.style.strokeDashoffset=rounded(1-smooth(span(time,.69,.89)));
    nodes.style.opacity=rounded(.27+.73*smooth(span(time,.26,.50)));
    const spans=[[.23,.30,.51,.56],[.51,.57,.71,.76],[.71,.78,1,1.03]];
    captions.forEach((caption,j)=>{
      const [start,up,down,end]=spans[j];
      const opacity=staticPage?1:smooth(span(time,start,up))*(1-smooth(span(time,down,end)));
      caption.style.opacity=rounded(opacity);
      caption.setAttribute('aria-hidden',String(opacity<.3));
    });
  };
}

function cableRig(journey) {
  const anchor=journey.querySelector('#camera-anchor');
  const computer=journey.querySelector('#central');
  const cables=[...journey.querySelectorAll('.cable')].map(group=>({
    side:group.dataset.side==='left'?-1:1, paths:[...group.querySelectorAll(':scope > path')],
    plug:group.querySelector('.cable-plug'),port:journey.querySelector('[data-notebook-port="'+group.dataset.side+'"]')
  }));
  return (y,staticPage)=>{
    const layer=journey.querySelector('.cable-bed');
    const bounds=journey.getBoundingClientRect();
    if (staticPage || bounds.top>innerHeight || computer.getBoundingClientRect().bottom<0) {
      layer.style.visibility='hidden';return;
    }
    const top=bounds.top+y, rect=anchor.getBoundingClientRect(), anchorY=rect.top-bounds.top;
    const w=bounds.width, h=innerHeight;
    const camSize=parseFloat(getComputedStyle(anchor).getPropertyValue('--dock-size'))||Math.min(w*.84,h*1.42,1140);
    const start=top+anchorY-h*.44;
    const end=computer.getBoundingClientRect().top+y-h*.09;
    const t=smooth(span(y,start,Math.max(start+h*.55,end)));
    const fade=1-smooth(span(y,computer.getBoundingClientRect().top+y+h*.2,computer.getBoundingClientRect().top+y+h*.85));
    layer.style.opacity=rounded(fade);
    layer.style.visibility=t>0 && fade>0?'visible':'hidden';
    if (!t || !fade) return;
    for (const {side,paths,plug,port} of cables) {
      const dest=port.getBoundingClientRect();
      const sx=rect.left-bounds.left+camSize*(side<0?.056:.124), sy=anchorY+camSize*.17;
      const ex=dest.left+dest.width/2-bounds.left, ey=dest.top+dest.height/2-bounds.top;
      const bend=side<0?Math.max(12,Math.min(ex-w*.07,w*.18)):Math.min(w-12,Math.max(ex+w*.07,w*.82));
      const d='M'+sx+' '+sy+' C'+sx+' '+(sy+h*.21)+' '+bend+' '+(sy+h*.17)+' '+bend+' '+(sy+h*.46)+
        ' S'+(bend+side*w*.055)+' '+ey+' '+ex+' '+ey;
      const progress=side<0?t:smooth(span(t,.08,1));
      for(const path of paths){path.setAttribute('d',d);path.style.strokeDasharray='1';path.style.strokeDashoffset=rounded(1-progress);}
      const guide=paths[0],length=guide.getTotalLength();
      const tip=guide.getPointAtLength(length*progress),behind=guide.getPointAtLength(Math.max(0,length*progress-2));
      plug.setAttribute('transform','translate('+tip.x+' '+tip.y+') rotate('+(Math.atan2(tip.y-behind.y,tip.x-behind.x)*180/Math.PI)+')');
      plug.style.opacity=progress>.015?'1':'0';
    }
  };
}

export function initStories() {
  const section=id=>document.getElementById(id);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const sections=[section('solucoes'),section('ambientes'),section('central')];
  const painters=[serviceCarousel(sections[0]),environments(sections[1]),notebookScene(sections[2])];
  const wire=cableRig(document.querySelector('.signal-journey'));
  const positions=[];
  let frame=0,refresh=true;
  function paint() {
    frame=0;
    const y=Math.max(0,scrollY), still=motion.matches;
    if(refresh){
      for(const [i,el] of sections.entries()){
        el.classList.toggle('is-scrubbed',!still);
        const pin=el.querySelector('.story-pin'), header=document.querySelector('.header').offsetHeight;
        positions[i]={top:el.getBoundingClientRect().top+y-header,span:Math.max(1,el.offsetHeight-pin.offsetHeight),last:-1};
      }
      refresh=false;
    }
    positions.forEach((scene,i)=>{
      const p=clamp((y-scene.top)/scene.span);
      if(p!==scene.last){painters[i](p,still);scene.last=p;}
    });
    wire(y,still);
  }
  const wake=()=>{if(!frame)frame=requestAnimationFrame(paint);};
  const measure=()=>{refresh=true;wake();};
  paint();
  initCatalog();
  window.addEventListener('scroll',wake,{passive:true});
  window.addEventListener('resize',measure);
  window.addEventListener('pageshow',measure);
  motion.addEventListener('change',measure);
  new ResizeObserver(measure).observe(document.body);
  document.fonts.ready.then(measure);
}
