// Blender-rendered exploded drawing, scrubbed frame by frame on a canvas.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const FRAMES = 40;
const SMALL = Math.min(innerWidth, innerHeight * 1.4) < 900;

export function initExplode(section, { reduced }) {
  const canvas = section.querySelector('.explode-canvas');
  const ctx = canvas.getContext('2d');
  const legend = [...section.querySelectorAll('.legend li')];
  const imgs = new Array(FRAMES);
  let loaded = 0, current = -1, wanted = 0;

  const draw = (i) => {
    const img = imgs[i];
    if (!img || !img.complete || !img.naturalWidth) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    current = i;
  };

  const load = () => {
    for (let i = 0; i < FRAMES; i++) {
      const img = new Image();
      img.decoding = 'async';
      img.src = `/seq/${String(i).padStart(3, '0')}${SMALL ? '-s' : ''}.webp`;
      img.onload = () => {
        loaded++;
        if (i === wanted) draw(i);
        if (loaded === FRAMES) { section.classList.add('ready'); draw(wanted); }
      };
      imgs[i] = img;
    }
  };
  new IntersectionObserver(([en], obs) => { if (en.isIntersecting) { obs.disconnect(); load(); } }, { rootMargin: '150% 0px' }).observe(section);

  const setProgress = (p) => {
    wanted = Math.round(p * (FRAMES - 1));
    if (wanted !== current) draw(wanted);
    let idx = 0;
    legend.forEach((li, i) => { if (p >= +li.dataset.at) idx = i; });
    legend.forEach((li, i) => li.classList.toggle('on', i === idx));
  };

  if (reduced) { wanted = FRAMES - 1; setProgress(1); return; }
  ScrollTrigger.create({
    trigger: section, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (st) => setProgress(gsap.utils.clamp(0, 1, (st.progress - 0.08) / 0.84)),
  });
  setProgress(0);
}
