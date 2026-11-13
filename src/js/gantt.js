// Career as a Bauzeitenplan. Dates as in the CV (month/year).
const START = 2015, END = 2027; // axis Jan 2015 .. Jan 2027
const TODAY = [2026, 11];

const ROWS = [
  { k: 'studium', from: [2015, 9], to: [2022, 1], de: ['B.Sc. Architektur', 'Obour Institutes, Kairo'], en: ['B.Sc. Architecture', 'Obour Institutes, Cairo'], mile: true },
  { k: 'bau', from: [2021, 4], to: [2022, 5], de: ['Architekturaufsicht, Bauüberwachung', 'Ahmed Abdelhamid Büro, Kairo'], en: ['Site supervision, architecture', 'Ahmed Abdelhamid office, Cairo'] },
  { k: 'plan', from: [2022, 6], to: [2022, 11], de: ['FF&E Engineer', 'Amer Vision, Kairo'], en: ['FF&E engineer', 'Amer Vision, Cairo'] },
  { k: 'plan', from: [2022, 12], to: [2023, 3], de: ['Architekt', 'Palais Chic, Dubai'], en: ['Architect', 'Palais Chic, Dubai'] },
  { k: 'studium', from: [2023, 4], to: [2025, 4], de: ['M.A. Architektur und Kulturerbe', 'Hochschule Anhalt, Dessau'], en: ['M.A. Architecture and Cultural Heritage', 'Hochschule Anhalt, Dessau'], mile: true },
  { k: 'weitere', from: [2023, 9], to: [2025, 7], de: ['Schichtleiter, neben dem Studium', 'Frittenwerk, Leipzig'], en: ['Shift supervisor, alongside study', 'Frittenwerk, Leipzig'] },
  { k: 'plan', from: [2024, 6], to: [2024, 9], de: ['Praktikum Architektur', 'Architekturbüro Ni Zhang, Dessau'], en: ['Architecture internship', 'Ni Zhang architects, Dessau'] },
  { k: 'weitere', from: [2025, 7], to: [2026, 2], de: ['AI Prompt Evaluation Specialist', 'TELUS Digital, Essen'], en: ['AI prompt evaluation specialist', 'TELUS Digital, Essen'] },
  { k: 'bau', from: [2026, 2], to: [2026, 9], de: ['Techniker, Aufmaß und Planung', 'Seibel & Weyer, Bottrop'], en: ['Technician, surveys and drawings', 'Seibel & Weyer, Bottrop'] },
  { k: 'plan', from: [2026, 10], to: TODAY, now: true, de: ['Architekt, LPH 1 bis 5', 'Co:mer Architekten, Essen'], en: ['Architect, work stages 1 to 5', 'Co:mer Architekten, Essen'] },
];

const pos = ([y, m]) => ((y + (m - 1) / 12 - START) / (END - START)) * 100;
const fmt = ([y, m]) => `${String(m).padStart(2, '0')}/${y}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function initGantt(el) {
  el.style.setProperty('--years', String(END - START));
  const years = [];
  for (let y = START; y <= END; y += 1) if ((y - START) % 2 === 0) years.push(`<span style="left:${pos([y, 1])}%">${y}</span>`);
  const head = `<div class="g-axis" role="row"><div role="columnheader"><span lang="de">Tätigkeit</span><span lang="en">Role</span></div><div class="g-years" role="columnheader">${years.join('')}</div></div>`;
  const rows = ROWS.map((r, i) => {
    const l = pos(r.from), w = Math.max(0.8, pos(r.to) - l);
    const when = `${fmt(r.from)} bis ${r.now ? 'heute' : fmt(r.to)}`;
    const whenEn = `${fmt(r.from)} to ${r.now ? 'today' : fmt(r.to)}`;
    return `<div class="g-row" role="row">
      <div class="g-label" role="cell"><b><span lang="de">${esc(r.de[0])}</span><span lang="en">${esc(r.en[0])}</span></b>
        <span><span lang="de">${esc(r.de[1])} · ${when}</span><span lang="en">${esc(r.en[1])} · ${whenEn}</span></span></div>
      <div class="g-track" role="cell">
        <div class="g-bar k-${r.k}${r.now ? ' now' : ''}" style="--l:${l}%;--w:${w}%;--i:${i}"></div>
        ${r.mile ? `<div class="g-mile" style="left:${pos(r.to)}%" title="Abschluss"></div>` : ''}
        <div class="g-today" style="left:${pos(TODAY)}%"></div>
      </div></div>`;
  }).join('');
  el.innerHTML = head + rows;
}
