// Optical displacement geometry from the supplied Aceternity Liquid Glass component.
function sdRoundedBox(px, py, halfW, halfH, r) {
    const qx = Math.abs(px) - halfW + r;
    const qy = Math.abs(py) - halfH + r;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    const inside = Math.min(Math.max(qx, qy), 0);
    return inside + outside - r;
}
function bendFromDepth(x) {
    const u = 1 - Math.min(1, Math.max(0, x));
    const denom = (1 - u ** 4) ** 0.75;
    if (denom < 1e-6) return 0;
    const thetaI = Math.atan(Math.min(u ** 3 / denom, 8));
    const sinT = Math.sin(thetaI) / 1.5;
    if (sinT >= 1) return Math.sin(thetaI);
    return Math.sin(thetaI - Math.asin(sinT));
}
function buildPhiTable(bevelPx) {
    const n = Math.max(1, Math.ceil(bevelPx));
    const phi = new Float32Array(n + 1);
    for(let d = 1; d <= n; d++)phi[d] = phi[d - 1] + bendFromDepth(d / n);
    return phi;
}
function samplePhi(phi, depth) {
    const max = phi.length - 1;
    if (depth <= 0) return phi[0];
    if (depth >= max) return phi[max];
    const i = Math.floor(depth);
    const f = depth - i;
    return phi[i] * (1 - f) + phi[i + 1] * f;
}
function computeDisplacementData(opts) {
    const dpr = opts.dpr ?? 1;
    const gain = opts.gain ?? 1.35;
    const light = opts.light ?? {
        x: -0.55,
        y: -0.85
    };
    const lightLen = Math.hypot(light.x, light.y) || 1;
    const lx = light.x / lightLen;
    const ly = light.y / lightLen;
    const W = Math.max(1, Math.round(opts.width * dpr));
    const H = Math.max(1, Math.round(opts.height * dpr));
    const halfW = W / 2;
    const halfH = H / 2;
    const r = Math.min(opts.radius * dpr, halfW, halfH);
    const bevel = Math.max(1, opts.bevelDepth * dpr);
    const phi = buildPhiTable(bevel);
    const field = new Float32Array(W * H);
    for(let y = 0; y < H; y++){
        const py = y - halfH + 0.5;
        for(let x = 0; x < W; x++){
            const d = sdRoundedBox(x - halfW + 0.5, py, halfW, halfH, r);
            field[y * W + x] = d > 0 ? 0 : samplePhi(phi, Math.min(bevel, -d));
        }
    }
    const data = new Uint8ClampedArray(W * H * 4);
    for(let y = 0; y < H; y++){
        const py = y - halfH + 0.5;
        for(let x = 0; x < W; x++){
            const px = x - halfW + 0.5;
            const i = y * W + x << 2;
            const d = sdRoundedBox(px, py, halfW, halfH, r);
            if (d > 0) {
                data[i] = data[i + 1] = data[i + 2] = 128;
                data[i + 3] = 0;
                continue;
            }
            const x0 = Math.max(0, x - 1);
            const x1 = Math.min(W - 1, x + 1);
            const y0 = Math.max(0, y - 1);
            const y1 = Math.min(H - 1, y + 1);
            const dPhiX = (field[y * W + x1] - field[y * W + x0]) / (x1 - x0 || 1);
            const dPhiY = (field[y1 * W + x] - field[y0 * W + x]) / (y1 - y0 || 1);
            const dx = Math.max(-1, Math.min(1, dPhiX * gain));
            const dy = Math.max(-1, Math.min(1, dPhiY * gain));
            let specular = 0;
            if (d >= -bevel) {
                const gx = sdRoundedBox(px + 1, py, halfW, halfH, r) - sdRoundedBox(px - 1, py, halfW, halfH, r);
                const gy = sdRoundedBox(px, py + 1, halfW, halfH, r) - sdRoundedBox(px, py - 1, halfW, halfH, r);
                const len = Math.hypot(gx, gy) || 1;
                const dot = gx / len * lx + gy / len * ly;
                const rim = 1 - Math.min(1, -d / bevel);
                specular = (Math.max(0, dot) + Math.max(0, -dot) * 0.35) * rim;
            }
            data[i] = 128 + dx * 127;
            data[i + 1] = 128 + dy * 127;
            data[i + 2] = Math.round(specular * 255);
            data[i + 3] = 255;
        }
    }
    return {
        data,
        width: W,
        height: H
    };
}
async function generateDisplacementBlobUrl(opts) {
    const { data, width, height } = computeDisplacementData(opts);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    ctx.putImageData(new ImageData(data, width, height), 0, 0);
    const blob = await new Promise((resolve)=>canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Failed to encode displacement map");
    return URL.createObjectURL(blob);
}
function buildFilterSvg({ id, mapUrl, width, height, scale, aberration, frost }) {
    const pad = Math.ceil(scale + aberration + 4);
    const px = pad / Math.max(1, width) * 100;
    const py = pad / Math.max(1, height) * 100;
    const region = `x="-${px.toFixed(3)}%" y="-${py.toFixed(3)}%" width="${(100 + 2 * px).toFixed(3)}%" height="${(100 + 2 * py).toFixed(3)}%"`;
    const map = `<feImage href="${mapUrl}" xlink:href="${mapUrl}" x="0" y="0" width="${width}" height="${height}" result="map" preserveAspectRatio="none"/>`;
    const displace = (s, result)=>`<feDisplacementMap in="SourceGraphic" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="${result}"/>`;
    const body = aberration <= 0 ? `${displace(scale, "rgb")}` : `${displace(scale + aberration, "dispR")}
  <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
  ${displace(scale, "dispG")}
  <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green"/>
  ${displace(Math.max(0, scale - aberration), "dispB")}
  <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue"/>
  <feBlend in="red" in2="green" mode="screen" result="rg"/>
  <feBlend in="rg" in2="blue" mode="screen" result="rgb"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="0" height="0" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><filter id="${id}" color-interpolation-filters="sRGB" ${region}>
  ${map}
  ${body}
  <feGaussianBlur in="rgb" stdDeviation="${frost}"/>
</filter></svg>`;
}

const instances = new WeakMap();
let filterSerial = 0;

function numericAttribute(element, name, fallback, min, max) {
  const raw = element.getAttribute(name);
  const value = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

// Relative composition leaves transforms owned by the camera and scroll scene intact.
function additive(element, frames, timing) {
  return element.animate(frames.map(transform => ({ transform, composite: 'add' })), timing);
}

function attachCards(cards, signal) {
  const resets = [];
  for (const card of cards) {
    const layers = [...card.querySelectorAll('[data-depth]')]
      .filter(item => item.closest('[data-card-3d]') === card);
    let turn, lifts = [], origin = [0, 0], target = [0, 0], start = 0, over = false;
    const frame = ([x,y]) => `perspective(1000px) rotateY(${x}deg) rotateX(${y}deg)`;

    function point(x, y) {
      const now = performance.now();
      const elapsed = Math.min(1, (now - start) / 200);
      origin = origin.map((value, i) => value + (target[i] - value) * elapsed);
      target = [x, y];
      start = now;
      turn?.cancel();
      turn = additive(card, [frame(origin), frame(target)], {duration:200, easing:'linear', fill:'both'});
      if (!over) turn.onfinish = () => { turn.cancel(); turn = null; };
    }
    function elevate() {
      if (over) return;
      over = true;
      lifts.forEach(animation => animation.cancel());
      lifts = layers.map(item => {
        const z = numericAttribute(item, 'data-depth', 0, -200, 200);
        const roll = numericAttribute(item, 'data-depth-roll', 0, -45, 45);
        return additive(item, ['translateZ(0px) rotateZ(0deg)', `translateZ(${z}px) rotateZ(${roll}deg)`],
          {duration:200, easing:'linear', fill:'both'});
      });
    }
    function move(event) {
      if (event.pointerType === 'touch') return;
      elevate();
      const bounds = card.getBoundingClientRect();
      point((event.clientX - bounds.left - bounds.width / 2) / 25,
            (event.clientY - bounds.top - bounds.height / 2) / 25);
    }
    function leave() {
      if (!over) return;
      over = false;
      for (const animation of lifts) {
        animation.onfinish = () => animation.cancel();
        animation.reverse();
      }
      point(0, 0);
    }
    const reset = () => {
      over = false;
      turn?.cancel();
      lifts.forEach(animation => animation.cancel());
      turn = null; lifts = []; origin = target = [0, 0]; start = 0;
    };
    const hit = card.closest('[data-card-hit]') || card;
    for (const evt of ['pointerenter','pointermove']) hit.addEventListener(evt, move, {signal});
    for (const evt of ['pointerleave','pointercancel']) hit.addEventListener(evt, leave, {signal});
    resets.push(reset);
  }
  window.addEventListener('blur', () => resets.forEach(reset => reset()), {signal});
  signal.addEventListener('abort', () => resets.forEach(reset => reset()), {once:true});
}

const DEFAULT_DEPTHS = [.3,.35,.9,.85,.4,.45,.25,.2];
const EDGE_DEPTHS = [.85,.9,.3,.35,.8,.85,.4,.45];

function attachParallax(elements, signal) {
  if (!elements.length) return;
  let frameId = 0, lastTime = 0;
  let x = 0, y = 0, vx = 0, vy = 0, aimX = 0, aimY = 0;
  const groups = new Map(), visible = new Set();
  const layers = new Map(elements.map(element => {
    const group = element.closest('[data-parallax-group]') || element.parentElement;
    const index = groups.get(group) || 0;
    groups.set(group, index + 1);
    const table = group?.dataset.parallaxVariant === 'edge-focus' ? EDGE_DEPTHS : DEFAULT_DEPTHS;
    const depth = numericAttribute(element, 'data-parallax', table[index % 8], 0, 2);
    return [element, { depth, delay:(index % 8) * 120, entered:false, entrance:null }];
  }));
  function apply(element) {
    const strength = 40 * layers.get(element).depth;
    element.style.setProperty('--catalog-x', (x * strength).toFixed(3)+'px');
    element.style.setProperty('--catalog-y', (y * strength).toFixed(3)+'px');
  }
  function tick(now) {
    frameId = 0;
    if (!visible.size || document.hidden) return;
    const dt = Math.min(.048, (now - lastTime) / 1000 || 1/60);
    lastTime = now;
    // Fixed small integration steps retain the catalogue spring on 30–144 Hz displays.
    const steps = Math.max(1, Math.ceil(dt / (1/120)));
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      vx += (120 * (aimX - x) - 25 * vx) * h;
      vy += (120 * (aimY - y) - 25 * vy) * h;
      x += vx * h; y += vy * h;
    }
    const moving = Math.abs(x-aimX) + Math.abs(y-aimY) + Math.abs(vx) + Math.abs(vy) > .001;
    if (!moving) { x=aimX; y=aimY; vx=vy=0; }
    visible.forEach(apply);
    if (moving) frameId = requestAnimationFrame(tick);
  }
  function wake() {
    if (!frameId && visible.size && !document.hidden) {
      lastTime = performance.now();
      frameId = requestAnimationFrame(tick);
    }
  }
  function enter(element) {
    const layer = layers.get(element);
    visible.add(element); apply(element); wake();
    if (layer.entered) return;
    layer.entered = true;
    if (element.hasAttribute('data-parallax-position')) element.style.zIndex = String(Math.round(layer.depth * 10));
    if (element.hasAttribute('data-parallax-no-entry')) return;
    layer.entrance = element.animate([
      {opacity:0, filter:'blur(20px)', scale:'.9'},
      {opacity:1, filter:'blur(0px)', scale:'1'}
    ], {duration:800, delay:layer.delay, easing:'cubic-bezier(.25,.1,.25,1)', fill:'backwards'});
  }
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) enter(entry.target);
      else visible.delete(entry.target);
    }
  }) : null;
  for (const element of elements) observer ? observer.observe(element) : enter(element);
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    aimX = 2 * event.clientX / Math.max(1,window.innerWidth) - 1;
    aimY = 2 * event.clientY / Math.max(1,window.innerHeight) - 1;
    wake();
  }, {passive:true, signal});
  window.addEventListener('blur', () => { aimX = aimY = 0; wake(); }, {signal});
  document.addEventListener('visibilitychange', wake, {signal});
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frameId); observer?.disconnect();
    for (const [element, layer] of layers) {
      layer.entrance?.cancel();
      element.style.removeProperty('--catalog-x');
      element.style.removeProperty('--catalog-y');
      if (element.hasAttribute('data-parallax-position')) element.style.removeProperty('z-index');
    }
  }, {once:true});
}
function glassSurfaces(elements, signal) {
  const reduceTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const chromium = /Chrome|Chromium|Edg|OPR/.test(navigator.userAgent) && !/iPad|iPhone|iPod/.test(navigator.userAgent);
  const supportsRefraction = chromium && !!window.ResizeObserver && !!window.CSS?.supports('backdrop-filter', 'url(#glass)');
  for (const element of elements) {
    let stamp = 0, timer = 0, liveUrl = '', signature = '', visible = false;
    let observedWidth = 0, observedHeight = 0;
    // The optical filter sits directly on the surface, behind its text. The inset
    // layer paints the rim without adding a stacking context between glass and photo.
    const rim = document.createElement('span');
    rim.className = 'catalog-glass-rim';
    rim.setAttribute('aria-hidden','true');
    element.prepend(rim);
    const svgHost = document.createElement('span');
    svgHost.className = 'catalog-glass-defs';
    svgHost.setAttribute('aria-hidden','true');
    element.append(svgHost);

    function clearFilter() {
      element.style.removeProperty('--catalog-glass-filter');
      svgHost.replaceChildren();
      if (liveUrl) URL.revokeObjectURL(liveUrl);
      liveUrl = ''; signature = '';
    }
    async function rebuild() {
      if (signal.aborted || !visible) return;
      if (!supportsRefraction || reduceMotion.matches || reduceTransparency.matches) {
        stamp++; clearFilter(); return;
      }
      const w = Math.round(observedWidth || element.offsetWidth);
      const h = Math.round(observedHeight || element.offsetHeight);
      if (w <= 1 || h <= 1) return;
      const radiusStyle = getComputedStyle(element).borderTopLeftRadius;
      const preferredRadius = radiusStyle.endsWith('%')
        ? parseFloat(radiusStyle) / 100 * Math.min(w, h) : parseFloat(radiusStyle) || 0;
      const radius = Math.min(preferredRadius, w/2, h/2);
      const bevelDepth = numericAttribute(element, 'data-glass-bevel', 14, 1, Math.min(w,h)/2);
      const scale = numericAttribute(element, 'data-glass-scale', 48, 0, 160);
      const aberration = numericAttribute(element, 'data-glass-aberration', 4, 0, 24);
      const frost = numericAttribute(element, 'data-glass-frost', .4, 0, 8);
      const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(160000/(w*h)));
      const next = [w,h,radius,bevelDepth,scale,aberration,frost,dpr].join('/');
      if (next === signature) return;
      const version = ++stamp;
      signature = next;
      let url;
      try {
        url = await generateDisplacementBlobUrl({width:w,height:h,radius,bevelDepth,dpr});
        const image = new Image();
        image.src = url;
        await image.decode();
        if (signal.aborted || version !== stamp) return;
        const id = 'jj-glass-' + (++filterSerial);
        svgHost.innerHTML = buildFilterSvg({id,mapUrl:url,width:w,height:h,scale,aberration,frost});
        element.style.setProperty('--catalog-glass-filter', `url("#${id}") blur(.5px) saturate(1.85) brightness(1.02)`);
        if (liveUrl) URL.revokeObjectURL(liveUrl);
        liveUrl = url; url = null;
      } catch {
        if (version === stamp) clearFilter();
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    }
    function schedule() {
      clearTimeout(timer);
      if (visible) timer = setTimeout(rebuild, 60);
    }
    const size = supportsRefraction ? new ResizeObserver(([entry]) => {
      observedWidth = entry.borderBoxSize?.[0]?.inlineSize || element.offsetWidth;
      observedHeight = entry.borderBoxSize?.[0]?.blockSize || element.offsetHeight;
      schedule();
    }) : null;
    size?.observe(element);
    const inView = window.IntersectionObserver ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
    }, {rootMargin:'100px'}) : null;
    if (inView) inView.observe(element); else { visible = true; schedule(); }
    reduceMotion.addEventListener('change', schedule, {signal});
    reduceTransparency.addEventListener('change', schedule, {signal});
    signal.addEventListener('abort', () => {
      ++stamp; clearTimeout(timer); size?.disconnect(); inView?.disconnect();
      clearFilter(); rim.remove(); svgHost.remove();
    }, {once:true});
  }
}

export function initCatalog(root = document) {
  if (instances.has(root)) return instances.get(root);
  const lifecycle = new AbortController();
  const effects = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  let motion;
  function refresh() {
    motion?.abort();
    if (!effects.matches) return;
    motion = new AbortController();
    attachCards(root.querySelectorAll('[data-card-3d]'), motion.signal);
    attachParallax([...root.querySelectorAll('[data-parallax]')], motion.signal);
  }
  glassSurfaces(root.querySelectorAll('[data-glass]'), lifecycle.signal);
  refresh();
  effects.addEventListener('change', refresh, {signal:lifecycle.signal});
  const destroy = () => { motion?.abort(); lifecycle.abort(); instances.delete(root); };
  instances.set(root, destroy);
  return destroy;
}
