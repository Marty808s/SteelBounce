#!/usr/bin/env python3
"""Vyfotí tanky do výzkumu (src/assets/thumbs/*.webp), aby se nemusely vykreslovat ve hře.
Po změně nebo přidání modelu: npm run dev, pak python3 tools/make-thumbs.py [adresa] [jen tyhle tanky, třeba grobian,condor]  (potřebuje playwright a pillow)"""
import sys, os, io, base64
from playwright.sync_api import sync_playwright
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'thumbs')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    g = b.new_page(viewport={'width': 1000, 'height': 700}); g.set_default_timeout(180000); g.add_init_script("localStorage.setItem('tankbattle.settings.v1', JSON.stringify({ quality: 'high' }))"); g.goto(sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173/')
    g.wait_for_function("window.game&&game.thumbs&&game.state==='menu'"); g.evaluate("game.renderer.setAnimationLoop(null)"); os.makedirs(OUT, exist_ok=True)
    done = {}
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
    for i in g.evaluate("import('/src/tank/TankRegistry.js').then(m=>m.TANKS.map(t=>t.id))"):
        if only and i not in only: continue
        d = g.evaluate("i=>game.thumbs.draw(i).toDataURL('image/png')", i); done[i] = Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB').resize((400, 183), Image.LANCZOS)
    b.close()
for i, q in done.items(): q.save(os.path.join(OUT, i + '.webp'), quality=82, method=6)   # až nakonec: zápis do src obnoví stránku
