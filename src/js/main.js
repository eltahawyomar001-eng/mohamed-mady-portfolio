import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { initExplode } from './explode.js';
import { initGantt } from './gantt.js';

gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
if (reduced) root.classList.add('calm');

// ---------- language ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
function setLang(l) {
  root.dataset.lang = l;
  root.lang = l;
  store.set('lang', l);
  document.dispatchEvent(new CustomEvent('langchange'));
}
const saved = store.get('lang');
setLang(saved === 'en' || saved === 'de' ? saved : (navigator.language || 'de').startsWith('de') ? 'de' : 'de');
document.querySelector('.lang').addEventListener('click', () => setLang(root.dataset.lang === 'de' ? 'en' : 'de'));

// ---------- contact links assembled at runtime (keeps scrapers out) ----------
document.querySelectorAll('[data-mail]').forEach((a) => { const [u, d] = a.dataset.mail.split('|'); a.href = `mailto:${u}@${d}`; });
document.querySelectorAll('[data-tel]').forEach((a) => { a.href = `tel:${a.dataset.tel}`; });

// ---------- smooth scroll ----------
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (ev) => {
  const id = a.getAttribute('href');
  const el = id.length > 1 && document.querySelector(id);
  if (!el) return;
  ev.preventDefault();
  if (lenis) lenis.scrollTo(el, { offset: id === '#top' ? 0 : -10, duration: 1.4 });
  else el.scrollIntoView();
}));

// ---------- top bar steps aside while reading downwards ----------
const bar = document.querySelector('.topbar');
let lastY = scrollY;
addEventListener('scroll', () => {
  const y = scrollY;
  bar.classList.toggle('away', y > lastY + 4 && y > 400);
  if (y < lastY - 4 || y < 400) bar.classList.remove('away');
  lastY = y;
}, { passive: true });

// ---------- loader ----------
const loader = document.querySelector('.loader');
const loaderMin = new Promise((r) => setTimeout(r, reduced ? 0 : 1250));

// ---------- the live model ----------
const stage = document.querySelector('.stage');
const canvas = stage.querySelector('.gl');
const steps = stage.querySelector('.steps');
const stepItems = [...steps.querySelectorAll('li')];
const heroCopy = stage.querySelector('.hero-copy');
const note = stage.querySelector('.model-note');
const sectionCopy = stage.querySelector('.section-copy');
const labels = [...stage.querySelectorAll('.labels > span')];

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch { return false; }
}

async function startModel() {
  if (!webglOK()) { root.classList.add('no-webgl'); return; }
  const { createScene } = await import('./scene.js');
  const s = createScene(canvas, { mobile });
  let visible = true, raf = 0;
  const loop = () => { raf = requestAnimationFrame(loop); if (visible) s.frame(labels); };
  addEventListener('resize', () => s.resize());
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(stage);
  addEventListener('pointermove', (ev) => {
    s.pointer.x = (ev.clientX / innerWidth) * 2 - 1;
    s.pointer.y = (ev.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // intro: the plan draws itself on the ground
  if (reduced) { s.intro = 1; s.hero = 1; }
  else gsap.to({ v: 0 }, { v: 1, duration: 2.2, delay: 0.9, ease: 'power2.inOut', onUpdate() { s.intro = this.targets()[0].v; } });

  if (!reduced) {
    ScrollTrigger.create({
      trigger: stage, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate(st) {
        const q = st.progress;
        s.hero = q / 0.56;
        s.cut = (q - 0.6) / 0.36;
        const h = Math.min(1, q / 0.06);
        heroCopy.style.opacity = String(1 - h);
        heroCopy.style.transform = `translateY(${-h * 40}px)`;
        stage.style.setProperty('--scrim', String(q < 0.6 ? Math.max(0.35, 1 - h) : 0.85));
        const showSteps = q > 0.035 && q < 0.575;
        steps.classList.toggle('on', showSteps);
        note.classList.toggle('on', showSteps);
        sectionCopy.classList.toggle('on', q > 0.62);
        const hp = Math.min(1, q / 0.56);
        let idx = 0;
        stepItems.forEach((li, i) => { if (hp >= +li.dataset.at) idx = i; });
        stepItems.forEach((li, i) => li.classList.toggle('on', i === idx));
        steps.style.setProperty('--p', hp.toFixed(3));
        steps.dataset.count = `${idx + 1} / ${stepItems.length}`;
      },
    });
  } else {
    heroCopy.style.opacity = '1';
  }
  loop();
}

// ---------- reveal on view ----------
const io = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
}), { rootMargin: '0px 0px -12% 0px' });
document.querySelectorAll('.reveal, .sections').forEach((el) => io.observe(el));

// ---------- image / plan "x-ray" ----------
document.querySelectorAll('.xray').forEach((fig) => {
  const setXY = (ev) => {
    const r = fig.getBoundingClientRect();
    fig.style.setProperty('--x', `${((ev.clientX - r.left) / r.width) * 100}%`);
    fig.style.setProperty('--y', `${((ev.clientY - r.top) / r.height) * 100}%`);
  };
  fig.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') { setXY(ev); fig.classList.add('open'); } });
  fig.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') fig.classList.remove('open'); });
  fig.addEventListener('click', (ev) => { setXY(ev); fig.classList.toggle('open'); });
  fig.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fig.classList.toggle('open'); } });
});

// ---------- the book: load the flip engine only when it is close ----------
const bookSec = document.querySelector('.mappe');
const bookIO = new IntersectionObserver(async ([en]) => {
  if (!en.isIntersecting) return;
  bookIO.disconnect();
  const { initBook } = await import('./book.js');
  initBook(bookSec, { reduced });
}, { rootMargin: '900px 0px' });
bookIO.observe(bookSec);

initExplode(document.querySelector('.explode'), { reduced });
initGantt(document.querySelector('.gantt'));

Promise.all([document.fonts.ready, loaderMin]).then(() => {
  loader.classList.add('done');
  startModel();
});
