// Static DOM port of the supplied macbook-scroll.tsx. The parent owns the scene's
// scroll interval. Moving the existing SVG preserves its IDs and live zone state.
const mounted = new WeakMap();
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const mix = (a, b, t) => a + (b - a) * t;

// Keyboard artwork is local. Its six rows follow the supplied keypad, including
// the dimensions of the modifier keys, the inverted-T cluster and the Touch ID key.
const icons = {
  dim: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1m0 16v1M3 12h1m16 0h1M5.6 5.6l.8.8m11.2 11.2.8.8M5.6 18.4l.8-.8m11.2-11.2.8-.8"/>',
  bright: '<circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
  moon: '<path d="M19.5 16.8A9 9 0 0 1 8.2 4.5a9 9 0 1 0 11.3 12.3Z"/>',
  previous: '<path d="m18 5-9 7 9 7zM5 5v14"/>',
  play: '<path d="m5 4 11 8-11 8zM19 5v14"/>',
  next: '<path d="m6 5 9 7-9 7zM19 5v14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m0-5-5 5"/>',
  low: '<path d="M3 9h4l5-4v14l-5-4H3zm13 1a4 4 0 0 1 0 4"/>',
  high: '<path d="M3 9h4l5-4v14l-5-4H3zm13 0a5 5 0 0 1 0 6m2-9a9 9 0 0 1 0 12"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  control: '<path d="m5 15 7-7 7 7"/>',
  option: '<path d="M3 5h4l7.5 14H21m-7-14h7"/>',
  command: '<path d="M8 8H5a3 3 0 1 1 3-3v14a3 3 0 1 1-3-3h14a3 3 0 1 1-3 3V5a3 3 0 1 1 3 3Z"/>',
  up: '<path fill="currentColor" stroke="none" d="m12 5 8 13H4z"/>',
  down: '<path fill="currentColor" stroke="none" d="m12 19 8-13H4z"/>',
  left: '<path fill="currentColor" stroke="none" d="m5 12 13-8v16z"/>',
  right: '<path fill="currentColor" stroke="none" d="m19 12-13-8v16z"/>'
};
function icon(name) {
  return '<svg class="nb-key-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
}
function legend(text) {
  return '<span>' + text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</span>';
}
function key(content, width = 24, className = '') {
  return '<div class="nb-key"><div class="nb-keycap ' + className + '" style="--nb-key-width:' + width + 'px"><div class="nb-legend">' + content + '</div></div></div>';
}
const letters = text => [...text].map(letter => key(legend(letter))).join('');
const symbols = (upper, lower) => key(legend(upper) + legend(lower));
const modifier = (name, glyph, width, reverse = false) => key(icon(glyph) + legend(name), width, 'nb-mod' + (reverse ? ' nb-mod-reverse' : ''));

function keyboard() {
  const functions = ['dim', 'bright', 'table', 'search', 'mic', 'moon', 'previous', 'play', 'next', 'mute', 'low', 'high'];
  const numbers = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F8', 'F10', 'F11', 'F12'];
  const arrow = name => key(icon(name));
  const arrows = '<div class="nb-arrows">' + arrow('up') + '<div>' + arrow('left') + arrow('down') + arrow('right') + '</div></div>';
  const rows = [
    key(legend('esc'), 40, 'nb-leg-left') + functions.map((name, i) => key(icon(name) + legend(numbers[i]), 24, 'nb-function')).join('') + key('<i class="nb-touch-ring"></i>'),
    key(legend('~') + legend(String.fromCharCode(96)), 24, 'nb-tilde') + [...'!@#$%^&*()'].map((s, i) => symbols(s, String((i+1)%10))).join('') + symbols('—', '_') + symbols('+', '=') + key(legend('delete'), 40, 'nb-leg-right'),
    key(legend('tab'), 40, 'nb-leg-left') + letters('QWERTYUIOP') + symbols('{', '[') + symbols('}', ']') + symbols('|', String.fromCharCode(92)),
    key(legend('caps lock'), 44.8, 'nb-leg-left') + letters('ASDFGHJKL') + symbols(':', ';') + symbols('"', "'") + key(legend('return'), 45.6, 'nb-leg-right'),
    key(legend('shift'), 58.4, 'nb-leg-left') + letters('ZXCVBNM') + symbols('<', ',') + symbols('>', '.') + symbols('?', '/') + key(legend('shift'), 58.4, 'nb-leg-right'),
    key(legend('fn') + icon('globe'), 24, 'nb-mod') + modifier('control', 'control', 24) + modifier('option', 'option', 24) + modifier('command', 'command', 32) + key('', 131.2) + modifier('command', 'command', 32, true) + modifier('option', 'option', 24, true) + arrows
  ];
  return rows.map(row => '<div class="nb-row">' + row + '</div>').join('');
}

function createFrame() {
  const frame = document.createElement('div');
  frame.className = 'nb-frame';
  const speaker = '<div class="nb-speaker-bay"><div class="nb-speaker"></div></div>';
  frame.innerHTML =
    '<div class="nb-camera"><div class="nb-device-scale"><div class="nb-world"><div class="nb-device">' +
    '<div class="nb-lid"><div class="nb-back" aria-hidden="true"><div class="nb-back-inset"><img class="nb-back-mark" width="15" height="15" alt="" src="assets/jj-emblema.webp"></div></div>' +
    '<div class="nb-screen"><div class="nb-bezel"><div class="nb-glass"></div></div></div></div>' +
    '<div class="nb-base" aria-hidden="true"><div class="nb-hinge-bay"><div class="nb-hinge"></div></div>' +
    '<div class="nb-deck">' + speaker + '<div class="nb-keyboard-bay"><div class="nb-keys">' + keyboard() + '</div></div>' + speaker + '</div>' +
    '<div class="nb-trackpad"></div><div class="nb-thumb"></div><i class="nb-port" data-notebook-port="left"></i><i class="nb-port" data-notebook-port="right"></i></div>' +
    '</div></div></div></div>';
  return frame;
}

/**
 * host needs a width and a height. Forward the normalized scroll progress of its
 * pinned scene to the returned draw function. The core geometry stays in the
 * source's 16-pixel-rem coordinate system; only the external framing fits the host.
 */
export function mountNotebook(host, planSvg) {
  if (!host || !planSvg) throw new TypeError('O notebook precisa de um contêiner e de uma planta.');
  const previous = mounted.get(host);
  if (previous) previous.destroy();
  const origin = document.createComment('planta');
  planSvg.before(origin);
  const frame = createFrame();
  const screen = frame.querySelector('.nb-glass');
  screen.append(planSvg);
  host.classList.add('notebook-host');
  host.append(frame);
  const title = host.closest('section')?.querySelector('[data-notebook-title]');
  const baseTitleTransform = title?.style.transform || '';
  const baseTitleOpacity = title?.style.opacity || '';
  let progress = 0, rendered = NaN, fit = 1, viewportHeight = 0, mobile = false, closed = false;

  function draw(value = progress) {
    if (closed) return;
    progress = Number.isFinite(value) ? clamp(value, 0, 1) : 0;
    if (progress === rendered) return;
    rendered = progress;
    const opening = clamp(progress / .3, 0, 1);
    const sx = mix(1.2, mobile ? 1 : 1.5, opening);
    const sy = mix(.6, mobile ? 1 : 1.5, opening);
    const angle = mix(-28, 0, clamp((progress - .12) / (.3 - .12), 0, 1));
    const travel = 1500 * progress;
    // Frame the real projected bottom, so the keyboard can pass above the LCD
    // during the handover exactly as it does when scrolling the catalogue demo.
    const radians = angle * Math.PI / 180;
    const perspective = 800 / (800 - 384 * Math.sin(radians));
    const visibleScreen = 96 + (travel + 384 * Math.cos(radians) * sy - 96) * perspective - travel;
    const visibleBase = 544 - travel;
    const visualHeight = (visibleBase + visibleScreen + Math.hypot(visibleBase - visibleScreen, 12)) / 2;
    frame.style.setProperty('--nb-top', ((viewportHeight - fit * visualHeight) / 2) + 'px');
    frame.style.setProperty('--nb-world-y', -travel + 'px');
    frame.style.setProperty('--nb-screen-y', travel + 'px');
    frame.style.setProperty('--nb-sx', String(sx));
    frame.style.setProperty('--nb-sy', String(sy));
    frame.style.setProperty('--nb-rx', angle + 'deg');
    if (title) {
      title.style.transform = 'translateY(' + (100 * opening) + 'px)';
      title.style.opacity = String(1 - clamp(progress / .2, 0, 1));
    }
  }

  function measure() {
    if (closed) return;
    // The story camera can zoom the host. Fit the hardware in its local
    // coordinates so a resize or a mid-scene reload does not apply that zoom twice.
    const width = host.clientWidth || host.getBoundingClientRect().width;
    const height = host.clientHeight || host.getBoundingClientRect().height;
    viewportHeight = height;
    mobile = window.innerWidth < 768;
    const libraryScale = mobile ? (window.innerWidth < 640 ? .35 : .5) : 1;
    const maxWidth = mobile ? 614.4 : 768;
    fit = Math.max(.01, Math.min((width - 6) / maxWidth, (height - 6) / (mobile ? 544 : 576)));
    frame.style.setProperty('--nb-catalog-scale', String(libraryScale));
    frame.style.setProperty('--nb-fit', String(fit / libraryScale));
    rendered = NaN;
    draw();
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
  observer?.observe(host);
  window.addEventListener('resize', measure, {passive: true});
  draw.destroy = () => {
    if (closed) return;
    closed = true;
    observer?.disconnect();
    window.removeEventListener('resize', measure);
    if (origin.parentNode) origin.replaceWith(planSvg);
    frame.remove();
    host.classList.remove('notebook-host');
    if (title) {
      title.style.transform = baseTitleTransform;
      title.style.opacity = baseTitleOpacity;
    }
    mounted.delete(host);
  };
  mounted.set(host, draw);
  measure();
  return draw;
}
