import { openCube } from './cube-view.js';

const $ = (id) => document.getElementById(id);
const WIDGETS = { cube: (box) => { // a button that opens an interactive piece next to the text
  const b = Object.assign(document.createElement('button'), { className: 'widget-btn', textContent: 'Open the cube' });
  b.addEventListener('click', openCube);
  box.appendChild(b);
} };
let sections = [], sec = 0, idx = 0, base = '';

export function hideBook() { $('book-page').hidden = true; $('book-audio').pause(); }

export async function showBook(name, secId) {
  let data;
  try {
    const r = await fetch(`data/books/${name}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
  } catch {
    data = { title: 'Not available', pages: [{ text: ['This book is not available yet.'] }] };
  }
  $('book-title').textContent = data.title || '';
  // "sections" = chapters made of page pictures; "pages" = a single section of text/images
  sections = data.sections ? [...data.sections].reverse() : [{ title: '', pages: data.pages || [] }]; // newest chapter first
  base = `data/books/${name}/`;
  sec = Math.max(0, sections.findIndex((s) => s.id === secId)); idx = 0;
  renderTabs();
  render();
  setAudio();
  $('book-page').hidden = false;
  $('book-page').scrollTop = 0;
}

const pagesOf = (s) => s.pages || (s.images || []).map((src) => ({ images: [src] }));

// narration for the current section; it keeps playing while pages are flipped
function setAudio() {
  const a = $('book-audio'), src = sections[sec]?.audio;
  a.pause();
  if (src) { a.src = base + src; a.hidden = false; } else { a.removeAttribute('src'); a.load(); a.hidden = true; }
}

function renderTabs() {
  const tabs = $('book-tabs');
  tabs.hidden = sections.length < 2;
  if (tabs.hidden) { tabs.replaceChildren(); return; }
  tabs.replaceChildren(...sections.map((s, i) => {
    const b = Object.assign(document.createElement('button'), { textContent: s.title });
    b.addEventListener('click', () => { sec = i; idx = 0; renderTabs(); render(); setAudio(); $('book-page').scrollTop = 0; });
    if (i === sec) b.classList.add('active');
    return b;
  }));
}

function render() {
  const pages = pagesOf(sections[sec] || {});
  const p = pages[idx] || { text: ['No pages here yet.'] };
  const nodes = [];
  if (p.label) $('book-count').dataset.label = p.label;
  if (p.heading) nodes.push(Object.assign(document.createElement('h3'), { textContent: p.heading }));
  for (const t of p.text || []) {
    const h = t.startsWith('## ');
    nodes.push(Object.assign(document.createElement(h ? 'h3' : 'p'), { textContent: h ? t.slice(3) : t }));
  }
  const imgs = (p.images || []).map((src) => Object.assign(document.createElement('img'), { src: base + src, alt: '' }));
  const both = imgs.length && (p.text || []).length;
  const textBox = document.createElement('div');
  textBox.className = 'book-text';
  textBox.append(...nodes);
  if (WIDGETS[p.widget]) WIDGETS[p.widget](textBox);
  const picBox = document.createElement('div');
  picBox.className = 'book-pic';
  picBox.append(...imgs);
  $('book-content').className = both ? 'spread' : '';
  $('book-page').classList.toggle('wide', !!both);
  $('book-content').replaceChildren(...(both ? [picBox, textBox] : [textBox, picBox]));
  $('book-count').textContent = pages.length > 1 ? `${idx + 1} / ${pages.length}` : '';
  $('book-prev').disabled = idx === 0;
  $('book-next').disabled = idx >= pages.length - 1;
  $('book-nav').hidden = pages.length <= 1;
}

const go = (d) => {
  const n = pagesOf(sections[sec] || {}).length;
  if (idx + d >= 0 && idx + d < n) { idx += d; render(); $('book-page').scrollTop = 0; }
};
$('book-prev').addEventListener('click', () => go(-1));
$('book-next').addEventListener('click', () => go(1));
