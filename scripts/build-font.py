#!/usr/bin/env python3
"""Builds the web fonts in src/fonts/ from the bitmap font inside a Minecraft client jar (1.20 or newer: older jars
have no Minecraft-style Russian letters). Needs Pillow, fontTools and brotli. Only needed to remake the fonts.

    python3 scripts/build-font.py path/to/client.jar
"""
import io, json, sys, zipfile
from pathlib import Path
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

PX = 100                      # font units per game pixel; the em is 8 pixels, as high as a line of game text
OUT = Path(__file__).resolve().parent.parent / 'src' / 'fonts'


def read_glyphs(jar):
    """{codepoint: (set of (x, y) pixels with y counted up from the baseline, advance in pixels)}"""
    glyphs = {}

    def load(name):
        ns, path = name.split(':') if ':' in name else ('minecraft', name)
        return jar.read(f'assets/{ns}/{path}')

    def provider(p):
        if p['type'] == 'reference':
            if not p['id'].endswith('unifont'):
                for q in json.loads(load('font/' + p['id'].split(':')[-1] + '.json'))['providers']:
                    provider(q)
        elif p['type'] == 'space':
            for ch, advance in p['advances'].items():
                glyphs.setdefault(ord(ch), (set(), advance))
        elif p['type'] == 'bitmap':
            sheet = Image.open(io.BytesIO(load('textures/' + p['file'].split(':')[-1]))).convert('RGBA')
            rows = p['chars']
            w, h = sheet.width // len(rows[0]), sheet.height // len(rows)
            assert h == p.get('height', 8), 'scaled bitmap fonts are not handled'
            for r, line in enumerate(rows):
                for c, ch in enumerate(line):
                    if ch == '\0' or ord(ch) in glyphs:
                        continue
                    alpha = sheet.crop((c * w, r * h, (c + 1) * w, (r + 1) * h)).getchannel('A').load()
                    on = {(x, p['ascent'] - y - 1) for x in range(w) for y in range(h) if alpha[x, y] > 127}
                    if on:
                        glyphs[ord(ch)] = (on, max(x for x, _ in on) + 2)

    for p in json.loads(load('font/default.json'))['providers']:
        provider(p)
    glyphs.setdefault(32, (set(), 4))
    glyphs.setdefault(0xA0, glyphs[32])
    return glyphs


def outlines(pixels):
    """the borders of a set of pixels as closed loops of corner points, filled side on the right"""
    edges = {}
    for x, y in pixels:
        for a, b, beyond in (((x, y), (x, y + 1), (x - 1, y)), ((x, y + 1), (x + 1, y + 1), (x, y + 1)),
                             ((x + 1, y + 1), (x + 1, y), (x + 1, y)), ((x + 1, y), (x, y), (x, y - 1))):
            if beyond not in pixels:
                edges.setdefault(a, []).append(b)
    while edges:
        start = next(iter(edges))
        loop, at, came = [start], start, (0, 0)
        while True:
            options = edges[at]
            # where two pixels touch only at a corner, turn right so each keeps its own loop
            to = max(options, key=lambda b: came[1] * (b[0] - at[0]) - came[0] * (b[1] - at[1]))
            options.remove(to)
            if not options:
                del edges[at]
            came, at = (to[0] - at[0], to[1] - at[1]), to
            if at == start:
                break
            loop.append(at)
        n = len(loop)
        yield [q for i, q in enumerate(loop)
               if (q[0] - loop[i - 1][0]) * (loop[(i + 1) % n][1] - q[1]) != (q[1] - loop[i - 1][1]) * (loop[(i + 1) % n][0] - q[0])]


def build(glyphs, weight, style):
    names = ['.notdef'] + [f'u{c:04X}' for c in sorted(glyphs)]
    drawn, metrics = {'.notdef': TTGlyphPen(None).glyph()}, {'.notdef': (6 * PX, 0)}
    for c in sorted(glyphs):
        pixels, advance = glyphs[c]
        if style == 'Bold' and pixels:          # the game's bold: the same letter drawn again one pixel to the right
            pixels, advance = pixels | {(x + 1, y) for x, y in pixels}, advance + 1
        pen = TTGlyphPen(None)
        for loop in outlines(pixels):
            pen.moveTo((loop[0][0] * PX, loop[0][1] * PX))
            for x, y in loop[1:]:
                pen.lineTo((x * PX, y * PX))
            pen.closePath()
        drawn[f'u{c:04X}'] = pen.glyph()
        metrics[f'u{c:04X}'] = (int(advance * PX), min((x for x, _ in pixels), default=0) * PX)
    f = FontBuilder(8 * PX, isTTF=True)
    f.setupGlyphOrder(names)
    f.setupCharacterMap({c: f'u{c:04X}' for c in glyphs})
    f.setupGlyf(drawn)
    f.setupHorizontalMetrics(metrics)
    line = dict(ascent=850, descent=-150)       # centres a capital letter in the line
    f.setupHorizontalHeader(**line)
    f.setupOS2(sTypoAscender=850, sTypoDescender=-150, sTypoLineGap=0, usWinAscent=1100, usWinDescent=300,
               version=4, usWeightClass=weight, sxHeight=5 * PX, sCapHeight=7 * PX, fsSelection=(1 << 7) | (32 if style == 'Bold' else 64))
    f.setupNameTable({'familyName': 'Minecraft Web', 'styleName': style})
    f.setupPost()
    f.updateHead(macStyle=1 if style == 'Bold' else 0)
    f.font.flavor = 'woff2'
    OUT.mkdir(exist_ok=True)
    f.save(OUT / f'minecraft-{weight}.woff2')


with zipfile.ZipFile(sys.argv[1]) as jar:
    found = read_glyphs(jar)
build(found, 400, 'Regular')
build(found, 700, 'Bold')
print(len(found), 'characters ->', OUT)
