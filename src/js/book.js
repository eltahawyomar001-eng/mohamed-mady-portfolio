// The portfolio as a book: every 16:9 PDF spread was split into a left and a
// right page, so an open book shows the original spreads.
import { PageFlip } from 'page-flip';

const SPREADS = 19;
const MONO = '<svg class="mono" viewBox="-12 -22 536 514" aria-hidden="true"><path d="M32 462 L32 12 L208 12 C318.457 12 408 112.736 408 237 C408 361.264 318.457 462 208 462 Z"/><path d="M32 12 L250 264 L470 12 L470 462"/><path d="M250 264 L250 457"/><path d="M32 144 L146 144"/></svg>';

export function initBook(section, { reduced }) {
  const host = section.querySelector('.book');
  const pages = [];
  pages.push(`<div class="page cover" data-density="hard">${MONO}<div><h3>Portfolio</h3><p>Mohamed Mady · M.A. Architektur und Kulturerbe</p></div></div>`);
  for (let i = 1; i <= SPREADS; i++) {
    for (const side of ['l', 'r']) {
      const n = String(i).padStart(2, '0');
      pages.push(`<div class="page page--${side === 'l' ? 'left' : 'right'}"><img src="/mappe/${n}-${side}.webp" alt="Portfolio Seite ${i}${side === 'l' ? ' links' : ' rechts'}" loading="lazy" width="720" height="810"></div>`);
    }
  }
  pages.push(`<div class="page cover" data-density="hard"><div></div><div><p>mohamed-mady.vercel.app</p></div></div>`);
  host.innerHTML = pages.join('');

  const flip = new PageFlip(host, {
    width: 520, height: 585, size: 'stretch', minWidth: 260, maxWidth: 620, minHeight: 292, maxHeight: 698,
    showCover: true, maxShadowOpacity: 0.45, mobileScrollSupport: false, usePortrait: true,
    flippingTime: reduced ? 1 : 900, drawShadow: true,
  });
  flip.loadFromHTML(host.querySelectorAll('.page'));

  const count = section.querySelector('.book-count');
  const total = flip.getPageCount();
  const update = () => { count.textContent = `${flip.getCurrentPageIndex() + 1} / ${total}`; };
  flip.on('flip', update);
  update();
  section.querySelector('.book-prev').addEventListener('click', () => flip.flipPrev());
  section.querySelector('.book-next').addEventListener('click', () => flip.flipNext());

  // open the cover once, when the book comes into view
  if (!reduced) {
    new IntersectionObserver(([en], obs) => {
      if (en.intersectionRatio > 0.55) { obs.disconnect(); setTimeout(() => flip.flipNext(), 350); }
    }, { threshold: [0.55] }).observe(host);
  }
}
