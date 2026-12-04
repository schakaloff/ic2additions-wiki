/* The site's two languages. English is what the code and data files are written in; the Russian for each English string
 * is in data/ru/text.json (`npm test` names any that are missing). Item and fluid names come from the game's own
 * Russian files through scripts/build-data.py. Changing language reloads the page, so text can be translated once. */
export const STORE = 'ic2a-lang';
export const LANGS = [{ id: 'en', label: 'English' }, { id: 'ru', label: 'Русский' }];

function pick() {
  if (typeof document === 'undefined') return 'en';             // Node tests
  try { const saved = localStorage.getItem(STORE); if (LANGS.some((l) => l.id === saved)) return saved; } catch { /* storage blocked */ }
  return /^ru\b/i.test(navigator.language || '') ? 'ru' : 'en';
}
export const lang = pick();
export const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
const dict = lang === 'ru' ? (await import('../../data/ru/text.json')).default : {};

const raw = (s) => dict[s] ?? s;
const PLACE = /\{(\w+)\}/g;

/* `s` in the current language, with {name} places filled from `vars` */
export const tr = (s, vars) => (vars ? raw(s).replace(PLACE, (all, k) => (k in vars ? vars[k] : all)) : raw(s));
/* the same for sentences with links in them: a list of strings and nodes to append */
export const trx = (s, vars) => raw(s).split(/(\{\w+\})/).flatMap((bit) => {
  const k = /^\{(\w+)\}$/.exec(bit)?.[1];
  return k && k in vars ? [vars[k]].flat() : bit ? [bit] : [];
});
/* counted words. English has "one|many"; Russian has three forms: 1 / 2-4 / 5 and up */
export function trn(count, forms, vars) {
  const list = raw(forms).split('|');
  const ten = count % 10, hundred = count % 100;
  const i = lang === 'ru' && list.length === 3
    ? (!Number.isInteger(count) ? 1 : ten === 1 && hundred !== 11 ? 0 : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? 1 : 2)
    : (count === 1 ? 0 : 1);
  const all = { n: count.toLocaleString(locale), ...vars };
  return list[i].replace(PLACE, (m, k) => (k in all ? all[k] : m));
}

/* a copy of a text file with every sentence translated; ids and numbers have no entry, so they stay */
export const trDeep = (v) => (typeof v === 'string' ? raw(v) : Array.isArray(v) ? v.map(trDeep)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trDeep(x)])) : v);

/* the words written in the HTML files */
export function translatePage(root = document) {
  const walker = root.createTreeWalker(root.documentElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue.replace(/\s+/g, ' ').trim();
    if (text && dict[text]) node.nodeValue = node.nodeValue.replace(/\S[\s\S]*\S|\S/, () => dict[text]);
  }
  root.querySelectorAll('[title], [placeholder], [aria-label], [alt], meta[name=description]').forEach((e) => {
    ['title', 'placeholder', 'aria-label', 'alt', 'content'].forEach((a) => { const v = e.getAttribute(a); if (v && dict[v]) e.setAttribute(a, dict[v]); });
  });
  root.title = raw(root.title);
}
if (typeof document !== 'undefined') {
  document.documentElement.lang = lang;
  if (lang !== 'en') translatePage();
  document.documentElement.classList.remove('translating');
}
