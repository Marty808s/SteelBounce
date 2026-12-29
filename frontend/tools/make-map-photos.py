#!/usr/bin/env python3
"""Vyfotí mapy do nabídek (src/assets/maps/*.webp). Po změně mapy: npm run dev, pak python3 tools/make-map-photos.py [adresa] [mapa,mapa]  (potřebuje playwright a pillow)"""
import sys, os, io
from playwright.sync_api import sync_playwright
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'maps')
# kamera [x, výška nad terénem, z] a bod, na který se dívá [x, výška, z]
VIEW = {
    'udoli': ([-34, 9, -44], [60, 6, 26]), 'pevnost': ([-78, 8, -54], [10, 6, 8]), 'zima': ([-34, 7, -44], [-190, 7, 14]),
    'mesto': ([-88, 6, -8], [40, 8, -14]), 'pristav': ([-30, 14, 62], [18, 7, 140]), 'hvozd': ([-92, 5, 30], [-14, 6, 22]),
}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'])
    g = b.new_page(viewport={'width': 1280, 'height': 720}); g.set_default_timeout(280000)
    g.add_init_script("localStorage.setItem('tankbattle.settings.v1', JSON.stringify({ quality: 'high', weather: 'clear', mode: 'destroy', enemies: 1, allies: 0 }))")
    g.goto(sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173/'); g.wait_for_function("window.game&&game.state==='menu'&&game.showroom"); g.evaluate("game.renderer.setAnimationLoop(null)")
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(VIEW); done = {}
    for m in only:
        g.evaluate("async m=>{game.toMenu();game.settings.map=m;await game.startMatch();game.menu.hide();game.hudEl.hidden=true;for(const v of game.views.values())v.setVisible(false)}", m)
        g.evaluate("([a,b])=>{const k=game.camera,H=(x,z)=>game.data.field.heightAt(x,z);k.fov=52;k.updateProjectionMatrix();k.position.set(a[0],H(a[0],a[2])+a[1],a[2]);k.lookAt(b[0],Math.max(H(b[0],b[2]),0)+b[1],b[2]);k.updateMatrixWorld();const f=k.position.clone().set((a[0]*2+b[0])/3,0,(a[2]*2+b[2])/3);for(let i=0;i<4;i++)game.mapView.update(.2,k,f);game.life.update(.2,k.position);game.draw(game.scene)}", list(VIEW[m]))
        done[m] = Image.open(io.BytesIO(g.screenshot())).convert('RGB').resize((640, 360), Image.LANCZOS)
    b.close()
os.makedirs(OUT, exist_ok=True)
for m, q in done.items(): q.save(os.path.join(OUT, m + '.webp'), quality=80, method=6)
