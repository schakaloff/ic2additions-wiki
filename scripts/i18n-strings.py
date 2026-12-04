"""Lists every English string the site shows that needs a translation: the hand-written data (through the bundle and the
text files) and the strings the code passes to t(), tn() and tx(). `python3 scripts/i18n-strings.py` prints the ones
data/ru/text.json lacks."""
import json, re, sys
from pathlib import Path
W = Path(__file__).resolve().parent.parent
read = lambda p: json.loads((W / p).read_text())

def strings():
    out = {}
    def add(s):
        if isinstance(s, str) and re.search('[A-Za-z]{2}', s): out[s] = 1
    b = read('src/generated/bundle.json')
    for c in b['categories'] + b['itemCategories']: add(c['title']); add(c.get('blurb'))
    for m in b['machines'] + b['ic2Machines']:
        add(m.get('title')); add(m.get('summary')); add(m.get('description'))
        for s in m.get('stats', []): add(s['label']); add(s['value'])
    for s in b['structures'].values():
        for x in s['steps']: add(x)
    for x in b['obtainNotes'].values(): add(x)
    for d in b['digitalMiner']['drills']:
        if not d['key']: add(d['name'])
    for l in b['reactor']['schemes'].values():
        for s in l:
            for k in ('name', 'tag', 'text', 'source'): add(s[k])
    def walk(v):
        if isinstance(v, str): add(v)
        elif isinstance(v, list):
            for x in v: walk(x)
        elif isinstance(v, dict):
            for k, x in v.items():
                if k not in ('id', 'machines', 'items'): walk(x)
    g = read('data/getting-started.json'); walk(g)
    rod = read('data/rod-text.json'); walk(rod)
    walk(read('data/power-text.json'))
    t = read('data/tool-text.json')
    for d in t['drills'].values(): add(d['text'])
    walk([t['drillRules'], t['areaRule'], t['veinRule'], t['vajras'], t['vajraRules'], t['vajraModes']])
    gt = t['gravitool']; walk([gt['text'], gt['rules'], [[m[0], m[2]] for m in gt['modes']]])
    a = read('data/armor-text.json')
    walk([v for k, v in a.items() if k != 'sets'])
    for s in a['sets'].values():
        walk([s.get('name'), s.get('text'), s.get('powered'), s.get('modes')])
        for lines in list(s.get('pieces', {}).values()) + [s.get('everyPiece', [])]:
            for x in lines:
                if x not in a['shared']: add(x)
    w = read('data/weapon-text.json'); walk(w)
    # strings in the code
    code = [*W.glob('src/pages/*.js'), *W.glob('src/lib/*.js'), W / 'src/reactor/planner.js', W / 'src/reactor/charts.js']
    for f in code:
        if f.name == 'i18n.js': continue
        for m in re.finditer(r"""(?:(?<![\w.])|(?<=\.\.\.))(?:tr|trx)\(\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")""", f.read_text()):
            out[unquote(m[1])] = 1
        for m in re.finditer(r"""(?:(?<![\w.])|(?<=\.\.\.))trn\([^'"`]*?,\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")""", f.read_text()):
            out[unquote(m[1])] = 1
    # words in the HTML files
    from html.parser import HTMLParser
    class P(HTMLParser):
        skip = 0
        def handle_starttag(s, tag, attrs):
            if tag in ('script', 'style'): s.skip += 1
            a = dict(attrs)
            for k in ('title', 'placeholder', 'aria-label', 'alt'):
                if a.get(k): add(a[k])
            if tag == 'meta' and a.get('name') == 'description': add(a['content'])
        def handle_endtag(s, tag):
            if tag in ('script', 'style'): s.skip -= 1
        def handle_data(s, d):
            if not s.skip: add(' '.join(d.split()))
    for f in W.glob('*.html'): P().feed(f.read_text())
    for fuel in ('Thorium', 'Uranium', 'Plutonium', 'Neptunium', 'Americium', 'Curium', 'Berkelium', 'Californium', 'MOX'): out[fuel] = 1   # sim.js names, passed to tr() as variables
    return list(out)

def unquote(q):
    return re.sub(r'\\(.)', lambda m: {'n': '\n'}.get(m[1], m[1]), q[1:-1])

if __name__ == '__main__':
    p = W / 'data/ru/text.json'
    have = json.loads(p.read_text()) if p.exists() else {}
    all_ = strings()
    missing = [s for s in all_ if s not in have]
    if '--json' in sys.argv: print(json.dumps(all_, ensure_ascii=False))
    else:
        for i, s in enumerate(missing): print(f'{i}\t{s}')
        print(f'# {len(missing)} of {len(all_)} missing', file=sys.stderr)
