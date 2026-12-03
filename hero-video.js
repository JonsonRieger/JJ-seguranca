// Keep the photographic poster on screen until a frame has actually been decoded.
const film = document.querySelector("#hero-film");
const hero = document.querySelector("#inicio");
const portrait = matchMedia("(max-width: 720px) and (orientation: portrait)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const reducedData = matchMedia("(prefers-reduced-data: reduce)");
const connection = navigator.connection;
const avcOnly = new Set();
let inView = hero.getBoundingClientRect().bottom > 0 && hero.getBoundingClientRect().top < innerHeight;
let profile = "";
let revision = 0;
let playRequest = null;
let pageActive = true;

function posterOnly() {
  return reducedMotion.matches || reducedData.matches || connection?.saveData === true;
}

function shouldPlay() {
  return pageActive && !document.hidden && inView && !posterOnly();
}

function clearFilm() {
  if (!profile) return;
  revision++;
  profile = "";
  playRequest = null;
  film.pause();
  film.classList.remove("has-frame");
  film.replaceChildren();
  film.removeAttribute("src");
  film.load();
}

function addSource(path, type) {
  const source = document.createElement("source");
  source.src = path;
  source.type = type;
  film.append(source);
}

function pauseFilm() {
  if (playRequest !== null) {
    revision++;
    playRequest = null;
  }
  film.pause();
}

function syncFilm() {
  if (posterOnly()) { clearFilm(); return; }
  if (!shouldPlay()) {
    pauseFilm();
    return;
  }

  const next = portrait.matches ? "mobile" : "desktop";
  if (profile !== next) {
    profile = next;
    revision++;
    playRequest = null;
    film.classList.remove("has-frame");
    film.replaceChildren();
    const stem = "assets/hero-fachada" + (portrait.matches ? "-mobile" : "");
    const av1 = portrait.matches ? "av01.0.04M.08" : "av01.0.05M.08";
    if (!avcOnly.has(next)) addSource(stem + ".webm", 'video/webm; codecs="' + av1 + '"');
    addSource(stem + ".mp4", "video/mp4");
    film.defaultMuted = film.muted = true;
    film.load();
  }
  if (!film.paused || playRequest === revision) return;
  const request = revision;
  playRequest = request;
  film.play().catch(() => {
    if (revision === request && film.paused) film.classList.remove("has-frame");
  }).finally(() => {
    if (playRequest === request) playRequest = null;
  });
}

film.addEventListener("playing", () => {
  const request = revision;
  const showFrame = () => {
    if (request === revision && shouldPlay() && !film.paused) film.classList.add("has-frame");
  };
  if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(showFrame);
  else showFrame();
});
film.addEventListener("error", () => {
  film.classList.remove("has-frame");
  // Some devices advertise AV1 and then reject the stream at decode time.
  if (film.error && profile && !avcOnly.has(profile) && film.currentSrc.endsWith(".webm")) {
    avcOnly.add(profile);
    clearFilm();
    syncFilm();
  }
});
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio > .015;
    syncFilm();
  }, {threshold:[0,.015]}).observe(hero);
} else {
  window.addEventListener("scroll", () => {
    const rect = hero.getBoundingClientRect();
    const visible = rect.bottom > 0 && rect.top < innerHeight;
    if (visible !== inView) { inView = visible; syncFilm(); }
  }, {passive: true});
}
for (const preference of [portrait, reducedMotion, reducedData]) preference.addEventListener("change", syncFilm);
connection?.addEventListener?.("change", syncFilm);
document.addEventListener("visibilitychange", syncFilm);
window.addEventListener("pagehide", () => { pageActive = false; pauseFilm(); });
window.addEventListener("pageshow", () => { pageActive = true; syncFilm(); });
// A browser in low-power mode may permit playback only after the first gesture.
hero.addEventListener("pointerdown", syncFilm, {once: true, passive: true});
syncFilm();
