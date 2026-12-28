"""Vyrobí logo Steel Bounce z předloh v tools/logo. Nápisy převede na křivky, hra tedy písma loga nepotřebuje.
  nadpis.svg          nápis s odraženou střelou -> src/assets/logo/steel-bounce.svg (menu)
  hlavni-obrazek.svg  tank, od kterého se střela odráží -> src/assets/logo/steel-bounce-art.webp (načítání), průhledné pozadí
Spuštění: pip install fonttools brotli pillow playwright && python3 tools/make-logo.py [složka pro PNG]"""
import base64, io, re, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent; SRC = ROOT / 'tools/logo'; OUT = ROOT / 'src/assets/logo'; NAME = 'Steel Bounce'
FONTS = {'Anton': 'anton-latin-400-normal.woff2', 'Teko': 'teko-latin-700-normal.woff2'}

def outline(svg):
    """Nahradí každý <text> křivkami se stejnou šířkou, velikostí a barvou."""
    family = re.search(r'font-family="(\w+)"', svg)[1]; f = TTFont(SRC / FONTS[family]); gs, cmap = f.getGlyphSet(), f.getBestCmap(); em = f['head'].unitsPerEm
    size = [float(v) for v in re.findall(r'<g[^>]*font-size="(\d+)"', svg)]
    def one(m):
        at = dict(re.findall(r'([\w-]+)="([^"]*)"', m[1])); px = float(at.pop('font-size', size[0] if size else 0)); w = float(at.pop('textLength')); at.pop('lengthAdjust')
        x, y = float(at.pop('x', 0)), float(at.pop('y', 0)); sy = px / em; names = [cmap[ord(c)] for c in m[2]]; sx = w / sum(gs[n].width for n in names)
        if 'text-anchor="middle"' in svg: x -= w / 2
        d = []
        for n in names:
            p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); gs[n].draw(TransformPen(p, (sx, 0, 0, -sy, x, y))); d.append(p.getCommands()); x += gs[n].width * sx
        return '<path ' + ' '.join(f'{k}="{v}"' for k, v in at.items()) + f' d="{"".join(d)}"/>'
    svg = re.sub(r'<text([^>]*)>([^<]*)</text>', one, svg)
    svg = re.sub(r' (font-family|font-size|text-anchor)="[^"]*"', '', svg)
    return re.sub(r'<svg ([^>]*)>', rf'<svg \1 role="img" aria-label="{NAME}"><title>{NAME}</title>', svg, count=1)

head = outline((SRC / 'nadpis.svg').read_text())
art = outline((SRC / 'hlavni-obrazek.svg').read_text()).replace('tank.webp', 'data:image/webp;base64,' + base64.b64encode((SRC / 'tank.webp').read_bytes()).decode())
# průhledná verze: pozadí pryč, spodek tanku se vytratí maskou místo tmavého přechodu
clear = re.sub(r'<rect width="1200" height="700"[^>]*/>', '', art); clear = re.sub(r'<rect y="300"[^>]*/>', '', clear)
clear = clear.replace('<image ', '<defs><linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="500"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="700"><rect width="1200" height="700" fill="url(#fade)"/></mask></defs><image mask="url(#m)" ')
# ikona: jen jiskra a odražená střela, poznat musí být i v 16 bodech
def star(n, r1, r2, turn=0):
    from math import cos, sin, pi
    return ' '.join(f'{150 + cos(turn + i * pi / n) * (r2 if i % 2 else r1):.0f},{262 + sin(turn + i * pi / n) * (r2 if i % 2 else r1):.0f}' for i in range(2 * n))
icon = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="{NAME}"><title>{NAME}</title><rect width="400" height="400" rx="72" fill="#1c2731"/><path d="M400 372L156 246L144 278L400 392Z" fill="#ff8a24" opacity=".85"/><path d="M150 262L274 116L306 146Z" fill="#fff6de"/><g transform="translate(294 126) rotate(-47) scale(1.75)"><path d="M-40 -23H8Q38 -19 58 0Q38 19 8 23H-40Z" fill="#c9963c"/><path d="M-40 -23H8Q38 -19 58 0H-40Z" fill="#f3cf7c"/><path d="M-28 -23H-17V23H-28Z" fill="#7d5420"/></g><polygon points="{star(8, 126, 50, .2)}" fill="#ff8a24"/><polygon points="{star(8, 72, 28, .2)}" fill="#fffbe9"/></svg>\n'''
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'steel-bounce.svg').write_text(head + '\n'); (OUT / 'icon.svg').write_text(icon)
with sync_playwright() as p:
    b = p.chromium.launch()
    def png(svg, w, h):
        g = b.new_page(viewport={'width': w, 'height': h}); g.set_content(f'<style>body{{margin:0;background:transparent}}svg{{display:block;width:{w}px;height:{h}px}}</style>{svg}'); g.wait_for_timeout(400); r = g.screenshot(omit_background=True); g.close(); return r
    Image.open(io.BytesIO(png(clear, 1440, 840))).save(OUT / 'steel-bounce-art.webp', quality=86, method=6)
    if len(sys.argv) > 1:
        d = Path(sys.argv[1]); d.mkdir(parents=True, exist_ok=True)
        for n, s, w, h in (('Steel Bounce hlavni obrazek', art, 2400, 1400), ('Steel Bounce hlavni obrazek pruhledny', clear, 2400, 1400), ('Steel Bounce nadpis pruhledny', head, 2260, 1300), ('Steel Bounce ikona', icon, 1024, 1024)): (d / f'{n}.png').write_bytes(png(s, w, h))
