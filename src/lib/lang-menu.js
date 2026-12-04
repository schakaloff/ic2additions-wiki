/* The language dropdown at the right of the header: pixel-art flags (src/flags/) and an arrow. */
import us from '../flags/us.svg';
import ru from '../flags/ru.svg';
import { STORE, LANGS, lang, tr } from './i18n.js';

const FLAGS = { en: us, ru };
const make = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
function flag(l) {
  const img = make('img'); img.src = FLAGS[l.id]; img.alt = ''; img.width = 24; img.height = 18;
  return img;
}

/* only flags are shown; the names are there for screen readers and as hover text */
const current = LANGS.find((l) => l.id === lang);
const box = make('details', 'lang-menu');
const now = make('summary'); now.title = current.label; now.setAttribute('aria-label', `${tr('Language')}: ${current.label}`);
now.append(flag(current));
const list = make('ul');
LANGS.filter((l) => l !== current).forEach((l) => {
  const b = make('button'); b.type = 'button'; b.dataset.lang = l.id; b.title = l.label; b.lang = l.id; b.setAttribute('aria-label', l.label);
  b.append(flag(l));
  b.addEventListener('click', () => {
    box.open = false;
    try { localStorage.setItem(STORE, l.id); } catch { return; }
    location.reload();
  });
  const li = make('li'); li.append(b); list.append(li);
});
box.append(now, list);
document.addEventListener('click', (e) => { if (!box.contains(e.target)) box.open = false; });
box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { box.open = false; now.focus(); } });
document.querySelector('header.site').append(box);
