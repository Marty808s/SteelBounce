#!/usr/bin/env python3
"""Vyrobí zvuky hry fyzikálně inspirovanou syntézou (numpy) a uloží je do src/assets/audio/*.mp3.
Každý soubor jde nahradit vlastní nahrávkou stejného jména. Spuštění: python3 tools/make-sounds.py  (potřebuje numpy a ffmpeg)"""
import numpy as np, subprocess, os, sys
SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'audio')
R = np.random.default_rng(7)
n_ = lambda s: int(s * SR)
tt = lambda s: np.arange(n_(s)) / SR
noise = lambda s: R.standard_normal(n_(s))

def eq(x, pts, circ=False):
    """Filtr zadaný body (Hz, dB); circ = kruhově, aby smyčka navazovala"""
    N = len(x) if circ else len(x) * 2
    f = np.fft.rfftfreq(N, 1 / SR); lf = np.log2(np.maximum(f, 1)); p = np.array(pts, float)
    H = 10 ** (np.interp(lf, np.log2(p[:, 0]), p[:, 1]) / 20)
    return np.fft.irfft(np.fft.rfft(x, N) * H, N)[:len(x)]
lp = lambda x, f, o=12, c=False: eq(x, [(1, 0), (f * .7, 0), (f * 1.4, -o), (SR / 2, -o - o * np.log2(SR / 2 / (f * 1.4)))], c)
hp = lambda x, f, o=12, c=False: eq(x, [(1, -o * np.log2(f / 1.4) if f > 2 else 0), (f / 1.4, -o * .5), (f * 1.4, 0), (SR / 2, 0)], c)
bp = lambda x, a, b, o=14, c=False: lp(hp(x, a, o, c), b, o, c)
def sweep(x, f0, f1, tau):
    """Dolní propust s klesající mezní frekvencí (vzduch a ozvěna pohlcují výšky)"""
    y = 0; bands = np.geomspace(f0, f1, 9); t = np.arange(len(x)) / SR; pos = np.clip((1 - np.exp(-t / tau)) * 8, 0, 8)
    for i, f in enumerate(bands): y = y + lp(x, f, 10) * np.clip(1 - np.abs(pos - i), 0, 1)
    return y
def put(y, x, t, g=1.0):
    i = n_(t); m = min(len(x), len(y) - i)
    if m > 0: y[i:i + m] += x[:m] * g
norm = lambda x, p=0.9: x * p / (np.max(np.abs(x)) + 1e-9)
sat = lambda x, d: np.tanh(x * d) / np.tanh(d)
def fade(x, a=0.0005, b=0.05):
    x = x.copy(); i, j = max(1, n_(a)), n_(b); x[:i] *= np.linspace(0, 1, i); x[-j:] *= np.linspace(1, 0, j) ** 1.5; return x

def modal(s, f0, f1, count, dec, damp=.8, hit=.002, tilt=.5):
    """Úder do tuhého tělesa: mnoho nesouzvučných, rychle tlumených vidů"""
    t = tt(s); y = np.zeros(len(t))
    for f in np.exp(R.uniform(np.log(f0), np.log(f1), count)):
        d = dec * (f0 / f) ** damp * R.uniform(.6, 1.4); y += np.sin(2 * np.pi * f * t * (1 + .002 * np.exp(-t / .02)) + R.uniform(0, 6.28)) * np.exp(-t / d) * (f0 / f) ** tilt * R.uniform(.3, 1)
    e = noise(s) * np.exp(-t / hit); return norm(y) + lp(e, 6000) * .5
# ---------- stavební kameny: všechno budí šum, ne čisté tóny ----------
def st(f):
    """Stereo: dva nezávislé průběhy"""
    return np.stack([f(), f()])
def each(x, f): return np.stack([f(c) for c in x]) if np.ndim(x) == 2 else f(x)
def burst(L, a, b, d, at=.0008, o=14): t = tt(L); return norm(bp(noise(L), a, b, o) * np.exp(-t / d) * np.clip(t / at, 0, 1))
def chunk(f0, f1, count, d0, d1, hard=.0012):
    """Kus hmoty: krátký šumový úder rozezní silně tlumené, široké rezonance (kámen, dřevo, článek pásu)"""
    L = max(.03, d1 * 7); t = tt(L); x = np.zeros(len(t)); m = n_(hard * 6); x[:m] = R.standard_normal(m) * np.exp(-np.arange(m) / SR / hard); X = np.fft.rfft(x, 2 * len(x)); f = np.fft.rfftfreq(2 * len(x), 1 / SR); H = np.full(len(f), .05 + 0j)
    for q in np.exp(R.uniform(np.log(f0), np.log(f1), count)):
        d = np.exp(R.uniform(np.log(d0), np.log(d1))) * (f0 / q) ** .35; H += R.uniform(.3, 1) * np.exp(1j * R.uniform(0, 6.28)) / (1 + 1j * (f - q) * 2 * np.pi * d)
    y = norm(np.fft.irfft(X * H)[:len(x)]); y[-n_(.004):] *= np.linspace(1, 0, n_(.004)); return y
def scatter(L, bank, times, gains, spread=.8):
    """Rozhází kusy z banky v čase a do stran"""
    y = np.zeros((2, n_(L)))
    for t, g in zip(times, gains):
        if not 0 <= t < L: continue
        x = bank[R.integers(len(bank))]; r = R.uniform(.75, 1.35); x = np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x); p = R.uniform(-spread, spread); put(y[0], x, t, g * np.sqrt((1 - p) / 2)); put(y[1], x, t + abs(p) * .0004, g * np.sqrt((1 + p) / 2))
    return y
def debris(L, bank, count, when, size=1.):
    """Kusy dopadají a odskakují: rozestupy i síla odskoků se krátí"""
    T, G = [], []
    for _ in range(count):
        t = when(); g = min(R.pareto(1.7) * .3 + .08, 2) * size; gap = R.uniform(.05, .2)
        for _ in range(R.integers(1, 6)): T.append(t); G.append(g); t += gap; gap *= R.uniform(.5, .75); g *= R.uniform(.3, .6)
    return scatter(L, bank, T, G)
STONE = [chunk(420, 4200, 9, .0012, .007) for _ in range(40)]; BRICK = [chunk(190, 2300, 9, .002, .012) for _ in range(30)]
GLASS = [chunk(2600, 9500, 9, .004, .035, .0004) for _ in range(24)]; DIRT = [chunk(180, 1500, 6, .001, .005, .003) for _ in range(40)]; STEELBIT = [chunk(700, 6500, 16, .008, .06, .0006) for _ in range(20)]

def land(L, dec, bright, near=.0, echoes=26, open_=1.):
    """Odezva krajiny: jednotlivé odrazy od svahů a stromů, k nim rozptýlený dozvuk; pozdější odrazy ztrácejí výšky"""
    out = []
    for _ in range(2):
        y = np.zeros(n_(L)); t = tt(L)
        for k in range(echoes):
            c = near + .02 + R.beta(1.1, 2.6) * dec * 2.4; w = R.uniform(.004, .05) * (1 + c * 2); x = noise(w) * np.hanning(n_(w)); x = lp(x, max(260, bright * np.exp(-c / dec * 1.5)), 14); put(y, x / (np.sqrt(np.sum(x * x)) + 1e-9), c, R.uniform(.35, 1) * np.exp(-c / dec))
        d = sweep(noise(L), bright, 170, dec * .5) * np.exp(-t / dec) * np.clip((t - near) / .06, 0, 1); d /= np.sqrt(np.sum(d * d)); out.append(y / np.sqrt(np.sum(y * y)) * open_ + d)
    return np.stack(out)
def conv(x, ir):
    n = x.shape[-1]; F = lambda v: np.fft.rfft(v, 2 * n); return np.fft.irfft(F(x) * F(ir), 2 * n)[..., :n]
def rms_to(x, ref, db): return x * np.sqrt(np.mean(ref ** 2) / (np.mean(x ** 2) + 1e-12)) * 10 ** (db / 20)
mix = lambda x: each(x, lambda v: eq(v, [(1, -50), (24, -18), (42, -4), (80, 0), (160, 0), (400, 2), (1000, 6), (3000, 8), (7000, 6), (13000, -2), (20000, -20)]))
dense = lambda x, d=2.4: each(norm(x, 1), lambda v: sat(v, d))                  # zkrotí špičku, rána pak zní plně i potichu
def blast(L, tau, gas, boom, bright):
    """Přímý zvuk výstřelu: rázová vlna, výtok plynů a tlakové dunění. Bez jediného tónu."""
    t = tt(L); y = np.zeros(len(t)); w = (1 - t / tau) * np.exp(-t / tau)
    for d, g, c in ((0, 1, 16000), (.0031, .75, 6500), (.0074, .5, 3200), (.0135, .35, 1800)): put(y, lp(w, c), .001 + d, g * 2.6)                                                   # přímá vlna a odrazy od země a korby
    y += norm(sweep(noise(L), bright, 380, gas * 1.1) * (np.exp(-t / gas) + .22 * np.exp(-t / (gas * 4)))) * 2.3
    am = 1 + .5 * norm(lp(noise(L), 18)); y += norm(bp(noise(L), 32, 135, 16) * np.clip(t / .006, 0, 1) * np.exp(-t / boom) * am) * 1.05; y += norm(bp(noise(L), 110, 420, 12) * np.clip(t / .003, 0, 1) * np.exp(-t / (boom * .5))) * 1.1
    return y
def cannon(size, close=True):
    """size 0 malá ráže … 1 velká houfnice"""
    L = 3.2 + size * 1.6; d = blast(L, .0016 + size * .0032, .028 + size * .04, .16 + size * .26, 15000 - size * 5500); d = sat(d, 3.2 + size)                # mikrofon u děla je vždy přebuzený
    ir = land(L, .42 + size * .4, 4200 - size * 1700, .03); tail = conv(d, ir); y = np.stack([d, d]) + rms_to(tail, d, -6 + size * 2); y = dense(mix(y), 3)
    if close:                                                                # zákluz, vyhozená nábojnice
        p = np.max(np.abs(y)); y += scatter(L, [chunk(160, 1500, 14, .006, .025, .002) for _ in range(4)], [.16 + size * .06, .33 + size * .1], [.1 * p, .07 * p], .3) + scatter(L, STEELBIT, [.62 + size * .2, .74 + size * .2, .81 + size * .2], [.05 * p, .03 * p, .02 * p], .5)
    return each(y, lambda v: fade(v, .0002, .7))
def cannon_far(size):
    """Z dálky: nejdřív tupá rána, potom dlouhé převalování po kopcích"""
    L = 5.; d = lp(blast(L, .004 + size * .004, .05, .22 + size * .2, 2500), 620, 10); d = sat(norm(d), 1.8); y = np.stack([d, d]) * .8 + rms_to(conv(d, land(L, 1.05 + size * .3, 800, .05, 34, 1.5)), d, 1.5); return each(y, lambda v: fade(sat(norm(v), 1.2), .003, 1.2))
def explosion(v):
    L = 5.5; t = tt(L); d = blast(L, .006, .1, .38, 9000); turb = 1 + .8 * norm(lp(noise(L), 11)); d += norm(bp(noise(L), 45, 900, 9) * np.clip(t / .06, 0, 1) * np.exp(-t / .5) * np.maximum(turb, .1)) * 1.1; d = sat(d, 2.2)      # hořící munice
    y = np.stack([d, d]) + rms_to(conv(d, land(L, 1.1, 2200, .04)), d, -4); y = dense(mix(y), 3); p = np.max(np.abs(y))
    y += debris(L, DIRT + STONE, 130, lambda: .3 + R.gamma(2.2, .42)) * p * .16 + debris(L, STEELBIT, 14, lambda: .45 + R.gamma(2, .4)) * p * .2 + scatter(L, [chunk(110, 1500, 30, .03, .12, .002)], [.55 + v * .25, .95 + v * .3], [.3 * p, .2 * p]); return each(y, lambda q: fade(q, .0002, 1.1))
def armor_hit(kind):
    """Náraz do tlustého plátu: prásknutí a krátké, temné zazvonění celé korby"""
    L = 1.7; t = tt(L); y = burst(L, 900, 12000, .0035, .0001) * 1.5 + burst(L, 70, 420, .055, .0005) * 1.2
    hull = norm(sum(chunk(85, 1500, 26, .035, .11, .002)[:n_(.7)] for _ in range(2))); z = np.zeros(len(t)); put(z, hull, 0); plate = np.zeros(len(t)); put(plate, chunk(420, 5200, 34, .02, .1, .0008), 0)
    if kind == 'pen': y += burst(L, 200, 5000, .05) * 1.7 + burst(L, 35, 160, .14, .004) * 1.4 + z * 1.2 + plate * .4; y = np.stack([y, y]) * 1.; y = each(y, lambda v: sat(v, 2.4)); y += debris(L, STEELBIT, 26, lambda: .04 + R.exponential(.18)) * .22
    else: y += z * 1.5 + plate * 1.0; y = each(np.stack([y, y]), lambda v: sat(v, 1.8)); y += debris(L, STEELBIT, 5, lambda: .05 + R.exponential(.12)) * .12
    y = dense(mix(y), 2.6 if kind == 'pen' else 2); return each(y + rms_to(conv(y[0], land(L, .3, 2600, .015)), y, -13), lambda v: fade(v, .0001, .4))
def ricochet():
    """Odražený granát odlétá, převaluje se a vrčí"""
    y = armor_hit('no') * .8; L = 1.7; t = tt(L); spin = 2 * np.pi * np.cumsum(24 + 70 * np.exp(-t / .35)) / SR; f = 480 + 2100 * np.exp(-t / .42) * R.uniform(.85, 1.15) + 45 * np.sin(spin) + 30 * norm(lp(noise(L), 60)); ph = 2 * np.pi * np.cumsum(f) / SR
    w = np.sin(ph + 1.1 * np.sin(ph * .5)) * (1 + .7 * norm(lp(noise(L), 500))) + .8 * norm(bp(noise(L), 600, 3500)); w = w * (.55 + .45 * np.sin(spin)) * np.exp(-t / .3) * np.clip(t / .025, 0, 1); pan = np.clip(t / .9, 0, 1)
    k = .24 * np.max(np.abs(y)); put(y[0], norm(w) * (1 - pan * .7), .03, k); put(y[1], norm(w) * (.6 + pan * .4), .03, k); return each(y, lambda v: fade(v, .0001, .4))
def ground_hit(v):
    """Granát do země: tupá rána, sloupec hlíny, hroudy padají zpět"""
    L = 2.3; t = tt(L); d = burst(L, 36, 170, .15, .002) * 1.8 + burst(L, 150, 2600, .055, .0006) * 1.6 + burst(L, 1500, 9000, .012, .0002) * .7; d = sat(d, 2.4); y = np.stack([d, d]) + st(lambda: norm(bp(noise(L), 500, 5200, 8) * np.clip(t / .05, 0, 1) * np.exp(-t / .2))) * .3
    y = dense(mix(y)); y = y + rms_to(conv(d, land(L, .4, 1700, .02)), y, -11); return each(y + debris(L, DIRT, 330, lambda: .2 + R.gamma(3, .17)) * .3, lambda q: fade(q, .0002, .5))
def wall_hit(v):
    """Granát do zdi: ostrý náraz, cihly a omítka"""
    L = 2.2; d = burst(L, 45, 330, .09, .0008) * 1.5 + burst(L, 300, 6500, .04, .0002) * 1.9; d = sat(d, 2.6); y = dense(mix(np.stack([d, d]))); y = y + rms_to(conv(d, land(L, .3, 2800, .012)), y, -10)
    return each(y + debris(L, BRICK, 55, lambda: .03 + R.gamma(2, .16)) * .42 + debris(L, STONE, 150, lambda: .05 + R.gamma(2.2, .19)) * .26 + st(lambda: norm(bp(noise(L), 1800, 9000, 8) * np.exp(-tt(L) / .35))) * .07, lambda q: fade(q, .0002, .5))
def collapse(v):
    """Dům: praskají trámy, zeď se utrhne, hlavní masa dopadne, suť se sype a dozní"""
    L = 5.8; t = tt(L); fall = .55 + v * .2; env = np.clip((t - .1) / fall, 0, 1) ** 2 * np.exp(-np.maximum(0, t - fall - .7) / .75)
    y = st(lambda: norm(bp(noise(L), 30, 190, 14) * env * (1 + .6 * norm(lp(noise(L), 9))))) * 1.5 + st(lambda: norm(bp(noise(L), 180, 1500, 9) * env * np.maximum(.1, 1 + .8 * norm(lp(noise(L), 25))))) * .9
    for _ in range(11): q = .25 + R.beta(2, 3) * 2.4; x = burst(.9, 34, 420, R.uniform(.06, .17), .003) * R.uniform(.5, 1.5); put(y[0], x, q, R.uniform(.6, 1)); put(y[1], x, q, R.uniform(.6, 1))
    y = each(y, lambda q: sat(q, 1.9)); y += norm(body(fibres(L, lambda q: 3500 * np.exp(-q / .5), lambda q: np.exp(-q / .45)), [(170, .008, 1.4), (390, .005, 1), (900, .0025, .8), (1900, .0012, .5)]), 1) * .8 + snap(L, 0, .9) + snap(L, .21, .6) + snap(L, .47, .5) + debris(L, BRICK, 300, lambda: .15 + R.gamma(3.6, .33)) * .5 + debris(L, STONE, 480, lambda: .3 + R.gamma(3.2, .5)) * .2 + scatter(L, GLASS, .1 + R.gamma(2, .22, 60), R.uniform(.02, .16, 60))
    y += st(lambda: norm(bp(noise(L), 1500, 8000, 7) * np.clip(t / 1., 0, 1) * np.exp(-np.maximum(0, t - 1.4) / .9))) * .11; return each(mix(y) + rms_to(conv(y[0], land(L, .6, 1500, .03)), y, -12), lambda q: fade(q, .004, 1.4))
def body(x, modes, dry=.35):
    """Jeden kus dřeva: všechno praskání prochází stejnými tlumenými rezonancemi, proto drží pohromadě a neťuká"""
    n = x.shape[-1]; f = np.fft.rfftfreq(2 * n, 1 / SR); H = np.full(len(f), dry + 0j)
    for q, d, g in modes: H += g / (1 + 1j * (f - q) * 2 * np.pi * d)
    return np.fft.irfft(np.fft.rfft(x, 2 * n) * H, 2 * n)[..., :n]
def fibres(L, rate, amp, seed_w=.00035):
    """Trhání vláken: stovky až tisíce drobných lupnutí za sekundu; slyšet je praskot, ne jednotlivé údery"""
    N = n_(L); t = np.arange(N) / SR; out = []; hits = R.random(N) < np.clip(rate(t), 0, 9000) / SR; g = np.zeros(N); k = np.flatnonzero(hits); g[k] = np.minimum(R.pareto(1.6, len(k)) * .25 + .05, 1.6) * R.choice((-1, 1), len(k)) * amp(t[k])
    w = R.standard_normal(n_(seed_w * 5)) * np.exp(-np.arange(n_(seed_w * 5)) / SR / seed_w)
    for sh in (0, 11): out.append(np.convolve(np.roll(g, sh), w)[:N] + .35 * R.standard_normal(N) * lp(np.abs(g), 90, 12) * 6)
    return np.stack(out)
def snap(L, at, g, low=90):
    """Rána při prasknutí: široké prásknutí a krátký dřevěný dut, žádný tón"""
    y = np.zeros((2, n_(L))); x = burst(.4, 500, 9000, .007, .0001) * 1.2 + burst(.4, 160, 1500, .022, .0003) * 1.3 + burst(.4, low, 330, .045, .001) * .8; put(y[0], x, at, g); put(y[1], x, at + .0002, g); return y
def tree(v):
    """Kmen se zlomí, vlákna se trhají, koruna prosviští vzduchem a dopadne (pád ve hře trvá asi 1,6 s)"""
    L = 3.6; t = tt(L); hit = 1.5; k = R.uniform(.9, 1.12); trunk = [(190 * k, .006, 1.2), (410 * k, .004, 1.1), (760 * k, .0028, .9), (1350 * k, .0018, .7), (2300 * k, .001, .5)]
    tear = fibres(L, lambda q: 5200 * np.exp(-q / .16) + 1500 * np.exp(-((q - .62) / .34) ** 2), lambda q: 1.1 * np.exp(-q / .13) + .3 * np.exp(-((q - .62) / .36) ** 2))
    # sténání: vlákna drhnou o sebe, souvislé vrzání s kolísavou rychlostí
    f = 70 + 75 * np.clip(t / 1.2, 0, 1) + 16 * norm(lp(noise(L), 7)); ph = np.cumsum(f) / SR; pulse = np.exp(-(ph % 1) * 9) * (1 + .7 * norm(lp(noise(L), 90))); groan = pulse * R.standard_normal(len(t)) * np.clip((t - .1) / .25, 0, 1) * np.clip((1.45 - t) / .45, 0, 1)
    y = norm(body(tear + np.stack([groan, groan]) * .16, trunk), 1) * 1.5 + snap(L, .0, 1.5, 70) + snap(L, R.uniform(.07, .11), .5, 110) + snap(L, R.uniform(.2, .28), .2, 130)
    leaf = lambda: norm(bp(noise(L), 1100, 9000, 8) * (np.clip((t - .2) / (hit - .2), 0, 1) ** 2 * (t < hit) + np.exp(-np.maximum(0, t - hit) / .33) * 1.6 * (t >= hit)) * np.maximum(.25, 1 + .5 * norm(lp(noise(L), 28)))); y += st(leaf) * .8
    x = burst(1.4, 34, 210, .15, .012) * 1.3 + burst(1.4, 200, 900, .06, .008) * .5; put(y[0], x, hit, 1.1); put(y[1], x, hit, 1.1)
    y += norm(body(fibres(L, lambda q: np.where(q > hit, 2600 * np.exp(-(q - hit) / .2), 0), lambda q: np.exp(-np.maximum(0, q - hit) / .24)), [(900 * k, .0015, .8), (2100, .0009, .8), (3600, .0006, .6)]), 1) * .55     # větve se polámou o zem
    return each(mix(each(y, lambda q: sat(q, 1.5))), lambda q: fade(q, .0001, .9))
def wood(v):
    """Bedny, plot, vrata: pásy je rozmačkají, prkna se lámou a drtí"""
    L = 1.5; t = tt(L); k = R.uniform(.9, 1.15); box = [(150 * k, .009, 1.5), (285 * k, .006, 1.3), (520 * k, .004, 1.), (980 * k, .0025, .8), (1900 * k, .0013, .6)]; c = (0, R.uniform(.1, .14), R.uniform(.24, .3), R.uniform(.42, .5)); g = (1, .75, .55, .3)      # dutá bedna povolí ve čtyřech vlnách
    crush = lambda q, d: sum(a * np.where(q >= s, np.exp(-np.maximum(0, q - s) / d), 0) * (1 if s == 0 else np.clip((q - s) / .045, 0, 1)) for s, a in zip(c, g))
    y = norm(body(fibres(L, lambda q: 6000 * crush(q, .13), lambda q: crush(q, .12)), box), 1) * 1.8
    y += snap(L, 0, 1.1, 80) + snap(L, c[1] + .03, .4, 120) + snap(L, c[2] + .03, .22, 140)
    y += np.stack([burst(L, 45, 240, .09, .003)] * 2) * .8 + st(lambda: norm(bp(noise(L), 1200, 7000, 8) * crush(t, .16) * np.maximum(.2, 1 + .6 * norm(lp(noise(L), 60))))) * .35
    return each(mix(each(y, lambda q: sat(q, 1.7))), lambda q: fade(q, .0001, .5))
def metalcrash(v):
    """Plech se mačká: temné rány, chvění plátu a skřípění"""
    L = 1.9; t = tt(L); sheet = [chunk(90, 3200, 44, .02, .13, .0018) for _ in range(5)]; T = np.r_[0, R.exponential(.16, 13)]; y = scatter(L, sheet, T, np.r_[1.3, R.uniform(.15, .8, 13)], .5) + np.stack([burst(L, 60, 700, .06)] * 2) * 1.1
    scr = norm(bp(noise(L), 900, 5200, 8) * np.maximum(0, norm(lp(noise(L), 70))) * np.clip(t / .05, 0, 1) * np.exp(-t / .35)); y += np.stack([scr, np.roll(scr, 30)]) * .4; return each(mix(each(y, lambda q: sat(q, 1.9)) + debris(L, STEELBIT, 16, lambda: .1 + R.gamma(2, .2)) * .3), lambda q: fade(q, .0002, .4))
def glasscrash():
    """Lampa a okna: sklo se rozletí a dosype"""
    L = 1.6; y = np.stack([burst(L, 2500, 14000, .012, .0002)] * 2) * .8 + scatter(L, GLASS, R.gamma(1.2, .06, 60), R.uniform(.15, .9, 60)) + debris(L, GLASS, 45, lambda: .2 + R.gamma(2.2, .13)) * .4; return each(y, lambda q: fade(q, .0002, .3))
def reload(size):
    """Granát do hlavně, dovření závěru, zajištění"""
    L = 1.15; y = np.zeros(n_(L)); s = norm(bp(noise(.3), 700, 4200) * np.hanning(n_(.3)) * (1 + .6 * lp(noise(.3), 60))); put(y, s, 0, .22); put(y, modal(.4, 260, 3000, 30, .05), .25, .4); put(y, modal(.6, 120, 2500, 44, .1), .52, 1); put(y, modal(.3, 700, 5500, 26, .035), .6, .35); return fade(norm(y), .002, .2)
def repair():
    L = 1.5; y = np.zeros(n_(L))
    for i in range(9): put(y, modal(.12, 1500, 7000, 14, .012, .4), .02 + i * .055 + R.uniform(0, .006), .45)     # ráčna
    for i, q in enumerate((.68, .95)): put(y, modal(.5, 380, 5200, 34, .08), q, 1 - i * .2)
    return fade(norm(y), .001, .2)
def click(big):
    L = .5 if big else .16; y = np.zeros(n_(L)); put(y, modal(.12, 900 if not big else 260, 5200, 22, .012), 0, .8); put(y, modal(.1, 1500, 6500, 14, .007), .035 if not big else .07, .4)
    if big: put(y, norm(bp(noise(.4), 45, 220) * np.exp(-tt(.4) / .07)), .07, .9)
    return fade(norm(y), .0005, .03)
def timp(f, L=2.2):
    t = tt(L); y = sum(np.sin(2 * np.pi * f * m * t * (1 + .012 * np.exp(-t / .05))) * np.exp(-t / d) * g for m, d, g in ((1, .75, 1), (1.5, .5, .6), (1.98, .36, .4), (2.44, .24, .25), (2.9, .16, .15))); return norm(y + lp(noise(L), 700) * np.exp(-t / .02) * 2)
def brass(fs, L, bright):
    t = tt(L); e = np.clip(t / .11, 0, 1) * np.where(t > L - .7, np.clip((L - t) / .7, 0, 1) ** 1.6, 1); y = np.zeros(len(t))
    for f in fs:
        for _ in range(4):                                                  # čtyři mírně rozladění hráči
            q = f * (1 + R.normal(0, .0025)); v = 1 + .003 * np.sin(2 * np.pi * R.uniform(4.6, 5.6) * t + R.uniform(0, 6)) * np.clip(t - .4, 0, 1); ph = 2 * np.pi * np.cumsum(q * v) / SR + R.uniform(0, 6)
            for h in range(1, 15): y += np.sin(ph * h) * np.exp(-h * q / (bright * (.35 + .65 * e))) * e / h ** .35
    return norm(y)
def music(won):
    L = 4.4; y = np.zeros(n_(L)); seq = [(0, .42, (98, 147, 196)), (.4, .3, (98, 147, 196)), (.66, .34, (110, 165, 220)), (.98, 2.9, (98, 147, 196, 247, 294))] if won else [(0, .95, (110, 131, 165)), (.9, .95, (98, 117, 147)), (1.8, 2.4, (73.4, 110, 147, 174.6))]
    for t, l, c in seq: put(y, brass(c, l + .5, 900 if won else 520), t, .75); put(y, timp(c[0] if c[0] < 90 else c[0] / 2 * (1 if won else 1)), t, .7)
    return fade(sat(norm(y), 1.1), .002, .5)

# ---------- smyčky: vše počítané kruhově, konec navazuje na začátek ----------
def ceq(x, pts): return each(x, lambda v: eq(v, pts, True))
def engine(rpm, cyl, load, seed, L=6.0):
    """Vznětový motor. Spaliny z každého válce letí svým svodem do sběrného potrubí a tlumiče; přenos trubek
    s odrazy se počítá přesně ve frekvenci, smyčka proto navazuje bez švu. Dvě řady válců = levý a pravý výfuk."""
    r = np.random.default_rng(seed); N = n_(L); cyc = round(L * rpm / 120); f = np.fft.rfftfreq(N, 1 / SR); w = 2j * np.pi * f; banks = 2 if cyl == 12 else 1; per = N / cyc
    drift = np.zeros(cyc + 1)                                                # regulátor otáčky nikdy neudrží úplně přesně
    for h in range(1, 9): drift += r.normal(0, .5 / h) * np.sin(2 * np.pi * h * np.arange(cyc + 1) / cyc + r.uniform(0, 6.28))
    dur = 1 + drift[:cyc] * (.012 if load else .02); T = np.r_[0, np.cumsum(dur)] / np.sum(dur) * N
    strong = 1 + r.normal(0, .17, cyl); late = r.normal(0, .035, cyl) / cyl; runner = r.uniform(.45, 1.15, cyl); knock = [chunk(620, 3600, 12, .0012, .004, .0007) for _ in range(6)]
    pipes = np.zeros((banks, N)); block = np.zeros((2, N)); open_ = per / 4 * 1.15; m = int(open_); u = np.arange(m) / m; blow = (np.minimum(1, u / .05) * np.exp(-u / .17) + .22 * np.sin(np.pi * u)) ; blow -= blow.mean() * np.sin(np.pi * u) ** .5
    hiss = np.minimum(1, u / .06) * np.exp(-u / .22)
    for k in range(cyl):
        one = np.zeros(N)
        for c in range(cyc):
            p = T[c] + (k / cyl + late[k] + r.normal(0, .012) / cyl) * (T[c + 1] - T[c]); g = strong[k] * (1 + r.normal(0, .1 if load else .16)); j = (int(p) + np.arange(m)) % N; one[j] += g * (blow + r.standard_normal(m) * hiss * (.9 if load else .5)); q = knock[r.integers(6)]; a = abs(g) * r.uniform(.5, 1); j = (int(p) - int(per * .06) + np.arange(len(q))) % N; side = k % 2; block[side, j] += q * a; block[1 - side, j] += q * a * .55
        d = runner[k] / 480; loss = np.exp(-f / 2600) * .62; H = np.exp(-w * d) / (1 + loss * np.exp(-w * 2 * d)); pipes[k % banks] += np.fft.irfft(np.fft.rfft(one) * H, N)          # zvuk ve spalinách ~480 m/s
    out = []
    for i in range(banks):
        X = np.fft.rfft(pipes[i]); d1, d2 = (2.3 + i * .23) / 470, .74 / 440; loss = np.exp(-f / 900) * .72; X = X * np.exp(-w * d1) / (1 + loss * np.exp(-w * 2 * d1)); X = X * (1 + .5 * np.exp(-f / 1500) * np.exp(-w * 2 * d2)) / (1 + (f / 1500) ** 2) ** .5; out.append(np.fft.irfft(X, N))
    y = np.stack([out[0] + .45 * out[1], out[1] + .45 * out[0]]) if banks == 2 else np.stack([out[0], np.roll(out[0], 23)])
    y = norm(ceq(y, [(1, -60), (25, -26), (45, -8), (75, -1), (160, 0), (420, 3), (1000, 4), (2600, 1), (6000, -10), (20000, -45)])); y = each(y, lambda v: sat(v, 2.3 if load else 1.5))
    block = norm(ceq(block, [(1, -60), (300, -18), (800, -3), (2000, 0), (3800, -3), (8000, -16), (20000, -40)])); fan = st(lambda: norm(bp(r.standard_normal(N), 260, 2400, 8, True))); hz = round(rpm / 60 * L) / L; tw = np.arange(N) / SR
    fan = fan * (1 + .25 * np.sin(2 * np.pi * round(hz * 9 * L) / L * tw)); mesh = round(hz * 23 * L) / L; whine = norm(bp(r.standard_normal(N), mesh * .985, mesh * 1.015, 60, True)) + .5 * norm(bp(r.standard_normal(N), mesh * 1.97, mesh * 2.03, 60, True))
    y = y + block * (.42 if load else .6) + fan * (.2 if load else .09) + whine * (.05 if load else .012); return norm(y, .85)
def tracks(v, L=5.0):
    """Pás o rychlosti v m/s, článek 15 cm. Každý pás je jeden kanál. Zuby hnacího kola zabírají do čepů, pojezdová kola
    přejíždějí spáry, horní větev se třepe o kladky a pod tím drtí hlínu. Článek má svůj zvuk, vrací se po 84 kusech."""
    N = n_(L); links = round(v / .15 * L); y = np.zeros((2, N)); fast = min(1, v / 8)
    for ch in range(2):
        clank = [chunk(330, 4300, 22, .004 - .001 * fast, .026 - .01 * fast, .0009) for _ in range(28)]; thud = [chunk(75, 620, 10, .004, .016, .003) for _ in range(16)]; tick = [chunk(1100, 7000, 14, .003, .02, .0005) for _ in range(16)]; own = R.uniform(.3, 1, 84) * np.where(R.random(84) < .1, 1.6, 1); a = np.zeros(N); lift = 1 + .35 * np.interp(np.arange(links), np.linspace(0, links, 24), np.r_[(q := R.normal(0, 1, 23)), q[0]])
        def add(x, pos, g): a[(int(pos) + np.arange(len(x))) % N] += x * g
        for i in range(links):
            p = i / links * N; j = R.normal(0, .07) * N / links; g = own[i % 84] * max(.2, lift[i]); add(clank[(i * 5) % 28], p + j, g * R.uniform(.6, 1)); add(thud[R.integers(16)], p + .4 * N / links + j, R.uniform(.4, 1) * (.55 + .5 * fast))
            if R.random() < .15 + .4 * fast: add(thud[R.integers(16)], p + R.random() * N / links, R.uniform(.2, .7))
            if R.random() < .3 + .3 * fast: add(tick[R.integers(16)], p + R.random() * N / links, min(R.pareto(2) * .25, 1))
        e = 1 + .45 * np.cos(2 * np.pi * links * np.arange(N) / N); roll = norm(bp(R.standard_normal(N), 45, 240, 10, True) * (1 + .4 * norm(lp(R.standard_normal(N), 7, 12, True)))); dirt = norm(bp(R.standard_normal(N), 350, 4800, 6, True) * e * np.maximum(.1, 1 + .5 * norm(lp(R.standard_normal(N), 22, 12, True)))); y[ch] = norm(a) + roll * (.1 + fast * .5) + dirt * (.05 + fast * .2)
    y = y + .3 * y[::-1]; y = ceq(y, [(1, -60), (30, -14), (60, 0), (300, 1), (900, 0), (2500, -1), (5000, -5), (10000, -14), (20000, -40)]); return norm(each(y, lambda q: sat(q / np.max(np.abs(q)), 1.5 + fast)), .85)
def squeal(L=5.0):
    """Suché čepy při zatáčení: krátké skřípnutí v rytmu článků, čep drhne a poskakuje"""
    N = n_(L); y = np.zeros((2, N)); pos = 0.
    while pos < L:
        l = R.uniform(.05, .2); t = tt(l); f0 = (880, 1310, 1720, 2350)[R.choice(4, p=(.35, .3, .22, .13))] * R.uniform(.96, 1.04); f = f0 * (1 + .05 * np.sin(np.pi * t / l) + .02 * norm(lp(noise(l), 160))); ph = 2 * np.pi * np.cumsum(f) / SR; saw = sum(np.sin(ph * h) / h ** .8 for h in range(1, 6))
        x = saw * (1 + .9 * norm(lp(noise(l), 380))) + 1.2 * norm(bp(noise(l), f0 * .8, f0 * 2.4)); x = norm(x * np.sin(np.pi * t / l) ** .6) * min(R.pareto(1.8) * .3 + .08, .8); ch = R.integers(2); j = (n_(pos) + np.arange(len(x))) % N; y[ch, j] += x; y[1 - ch, j] += x * .4; pos += R.uniform(.05, .24)
    return norm(ceq(y, [(1, -40), (500, -10), (900, 0), (2500, -1), (5000, -9), (20000, -40)]), .8)
def turret(L=2.0):
    N = n_(L); t = np.arange(N) / SR; y = sum(np.sin(2 * np.pi * round(f * L) / L * t + p) * g for f, p, g in ((118, 0, .5), (236, 1, .5), (472, 2, .22), (711, 3, .16), (1420, 1, .05))) * (1 + .15 * np.sin(2 * np.pi * 9 * t)); return norm(y + norm(bp(R.standard_normal(N), 300, 2600, 10, True)) * .7, .8)
def wind(lo, hi, L=9.0):
    N = n_(L); t = np.arange(N) / N * 2 * np.pi; g = .55 + .25 * np.sin(t * 2 + 1) + .2 * np.sin(t * 5) * np.sin(t); return norm(bp(R.standard_normal(N), lo, hi, 9, True) * g + bp(R.standard_normal(N), hi, hi * 3, 9, True) * np.maximum(0, g - .5) * .7, .8)
def rain(L=7.0):
    """Hustý déšť: šum vzdálených kapek a blízké kapky do hlíny a plechu"""
    N = n_(L); y = st(lambda: norm(bp(R.standard_normal(N), 900, 9000, 6, True) * (1 + .12 * norm(lp(R.standard_normal(N), 1.5, 12, True)))) * .5 + norm(bp(R.standard_normal(N), 180, 900, 8, True)) * .2)
    drops = [chunk(900, 7000, 5, .0008, .004, .0005) for _ in range(30)]
    for _ in range(2600): x = drops[R.integers(30)] * min(R.pareto(2.2) * .16, .8); ch = R.integers(2); j = (R.integers(N) + np.arange(len(x))) % N; y[ch, j] += x; y[1 - ch, j] += x * .3
    return norm(y, .7)
def night(L=8.0):
    """Cvrčci: každý má svoji výšku, tempo a místo"""
    N = n_(L); y = np.zeros((2, N))
    for f, rate, pan, g in ((4350, 2.25, -.6, 1), (4720, 1.875, .5, .7), (3980, 2.625, .1, .45), (5100, 1.5, -.2, .35)):
        k = round(rate * L)
        for i in range(k):
            for p in range(3): t = tt(.017); x = np.sin(2 * np.pi * f * (1 + R.normal(0, .002)) * t) * np.sin(np.pi * t / .017) * g * R.uniform(.7, 1); j = (int(i / k * N) + n_(p * .031 + R.uniform(0, .004)) + np.arange(len(x))) % N; y[0, j] += x * np.sqrt((1 - pan) / 2); y[1, j] += x * np.sqrt((1 + pan) / 2)
    return norm(y + st(lambda: norm(bp(R.standard_normal(N), 2500, 7000, 8, True))) * .03, .7)
def bird(v):
    """Krátká fráze: rychlé klouzavé tóny s dechem, ne čisté pípání"""
    L = 1.7; y = np.zeros(n_(L)); x = .05; base = (3300, 4300, 2600)[v]
    for i in range((7, 11, 4)[v]):
        l = (.09, .05, .22)[v] * R.uniform(.7, 1.3); t = tt(l); u = t / l; f = base * (1 + (.22 * np.sin(np.pi * u * 1.4 + i) if v != 1 else .3 * (1 - u)) + R.uniform(-.06, .06)); ph = 2 * np.pi * np.cumsum(f) / SR; put(y, (np.sin(ph) + .12 * np.sin(2 * ph)) * np.sin(np.pi * u) ** 1.3 * (1 + .15 * R.standard_normal(len(t))), x, R.uniform(.4, 1)); x += l + R.uniform(.02, .09)
    return fade(norm(y), .001, .1)

def zip_(v):
    """Granát proletí kolem: ostré lupnutí rázové vlny a za ním klesající svist"""
    L = .9; t = tt(L); at = .06; u = t - at; f = 700 + (3000, 2400, 3600)[v] * np.exp(-np.clip(u, 0, 9) / .1) * R.uniform(.9, 1.1); x = noise(L); y = sum(bp(x, q * .75, q * 1.35, 12) * np.exp(-((np.log2(f / q)) / .42) ** 2) for q in np.geomspace(500, 5200, 9))
    y = norm(y * np.where(u < 0, np.exp(u / .012), np.exp(-u / .16))) * .75; c = burst(.05, 700, 11000, .0016, .0001); put(y, c, at - .001, .9); put(y, burst(.2, 70, 500, .03, .001), at, .5); a = np.clip(.5 + u * (3.2 if v % 2 else -3.2), .12, .88); return np.stack([fade(y * np.sqrt(1 - a), .002, .2), fade(y * np.sqrt(a), .002, .2)])
def hull(v):
    """Zásah vlastního tanku slyšený zevnitř: temná rána, dunění korby a drnčení vybavení"""
    L = 1.6; t = tt(L); y = burst(L, 34, 190, .11, .0006) * 1.7 + burst(L, 300, 2600, .012, .0002) * .8; put(y, norm(chunk(62, 620, 24, .06, .2, .003)), 0, 1.5); y = sat(y, 2.1); y = np.stack([y, y]); p = np.max(np.abs(y))
    y += scatter(L, [chunk(900, 4200, 8, .006, .03, .0008) for _ in range(12)], np.sort(R.exponential(.16, 26)) + .03, R.uniform(.05, .2, 26) * p, .5); return each(mix(y) * .6 + y * .4, lambda q: fade(q, .0002, .5))
def sea(L=9.0):
    """Klidné moře u nábřeží: pomalé převalování a drobné šplouchání o zeď"""
    N = n_(L); t = np.arange(N) / N * 2 * np.pi; ch = []
    for k in (0, 1):
        g = np.clip(.42 + .34 * np.sin(t * 2 + k * 1.1) + .2 * np.sin(t * 3 + 2 + k), .08, 1) ** 1.6; y = norm(bp(R.standard_normal(N), 160, 900, 8, True)) * (.35 + g * .5) + norm(bp(R.standard_normal(N), 900, 4200, 8, True)) * g * .4
        for _ in range(46): l = R.uniform(.05, .22); u = tt(l); f0 = R.uniform(320, 1100); x = np.sin(2 * np.pi * np.cumsum(f0 * (1 + .5 * u / l)) / SR) * np.sin(np.pi * u / l) ** 2 * np.exp(-u / l * 2) * R.uniform(.03, .16) + bp(noise(l), 500, 3500) * np.sin(np.pi * u / l) * .03; j = (R.integers(N) + np.arange(len(x))) % N; y[j] += x
        ch.append(y)
    return norm(np.stack(ch), .8)
def gull(v):
    """Racek: řada chraplavých, klesajících výkřiků"""
    k = (5, 2, 3)[v]; L = (2.6, 1.7, 1.9)[v]; y = np.zeros(n_(L)); x = .04
    for i in range(k):
        l = ((.2, .55, .34)[v]) * R.uniform(.85, 1.2); u = tt(l) / l; f = (1180, 980, 1320)[v] * (1 + .42 * np.sin(np.pi * np.clip(u * 1.25, 0, 1)) - .28 * u) * R.uniform(.96, 1.04) * (1 + .012 * norm(lp(noise(l), 90))); ph = 2 * np.pi * np.cumsum(f) / SR
        s = sum(np.sin(ph * q) * g for q, g in ((1, .5), (2, 1), (3, .7), (4, .32), (5, .16))) * (1 + .35 * norm(lp(noise(l), 260))) + .25 * norm(bp(noise(l), 1800, 5200)); put(y, s * np.clip(u / .08, 0, 1) * (1 - u) ** .7, x, R.uniform(.6, 1)); x += l + ((.1, .16, .12)[v]) * R.uniform(.7, 1.4)
    y = eq(y, [(1, -40), (700, -12), (1500, 0), (3500, 0), (7000, -12), (20000, -40)]); return fade(norm(y), .001, .15)

# ---------- hudba: vlastní skladba, žádné vzorky ----------
def menu_music(L=48.0):
    """Pomalý pochod v d moll, 80 dob za minutu, 16 taktů. Kruhově složený, takže se bez švu opakuje."""
    N = n_(L); beat = L / 64; y = np.zeros((2, N)); hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    def add(x, t, pan=0., g=1.):
        j = (n_(t) + np.arange(len(x))) % N; np.add.at(y[0], j, x * g * np.sqrt((1 - pan) / 2)); np.add.at(y[1], j, x * g * np.sqrt((1 + pan) / 2))
    def strings(m, d, bright=1100, n=7):
        """Sekce smyčců: několik lehce rozladěných pil s vlastním vibratem"""
        t = tt(d + 1.1); x = np.zeros(len(t))
        for _ in range(n):
            f = hz(m) * 2 ** (R.normal(0, .06) / 12); v = R.uniform(4.6, 5.8); ph = f * (t + .0011 * np.sin(2 * np.pi * v * t + R.uniform(0, 6.28)) * np.clip(t / .8, 0, 1)) + R.uniform(0, 1); k = np.arange(1, max(2, min(26, int(5200 / f)))); x += sum(np.sin(2 * np.pi * ph * q) / q for q in k)
        e = np.clip(t / .5, 0, 1) * np.clip((d + 1.1 - t) / 1.1, 0, 1); return lp(x / n, bright, 14) * e
    def horn(m, d):
        t = tt(d + .35); f = hz(m); e = np.clip(t / .09, 0, 1) * np.clip((d + .35 - t) / .35, 0, 1) * (.8 + .2 * np.exp(-t * 3)); ph = 2 * np.pi * f * (t + .0006 * np.sin(2 * np.pi * 5 * t) * np.clip(t - .4, 0, 1)); x = sum(np.sin(ph * k) * np.exp(-k * (.62 - .22 * e)) for k in range(1, 11)); return x * e
    def piano(m, d=2.6, v=1.):
        t = tt(d); f = hz(m); x = sum(np.sin(2 * np.pi * f * k * np.sqrt(1 + .0004 * k * k) * t + k) * np.exp(-t * (.9 + .55 * k)) / k ** 1.25 for k in range(1, 9)); return fade((x + lp(noise(d), 1800) * np.exp(-t / .006) * .25) * v, .002, .3)
    def drum(f, d, n=.25): t = tt(d); return fade((np.sin(2 * np.pi * f * (t + .02 * (1 - np.exp(-t / .03)))) * np.exp(-t / (d * .22)) + lp(noise(d), 420) * np.exp(-t / .05) * n * 3), .001, .1)
    def snare(d=.16, g=1.): t = tt(d); return fade(bp(noise(d), 900, 6500) * np.exp(-t / .035) * g + np.sin(2 * np.pi * 190 * t) * np.exp(-t / .03) * .4 * g, .0006, .03)
    # akordy po taktech (noty MIDI): Dm, B, F, C | Dm, Gm, B, A | Dm, B, F, C | Gm, Dm, A, Dm
    CH = [[50, 57, 62, 65], [46, 58, 62, 65], [41, 57, 60, 65], [48, 55, 60, 64], [50, 57, 62, 65], [43, 58, 62, 67], [46, 58, 62, 65], [45, 57, 61, 64]] + [[50, 57, 62, 69], [46, 58, 65, 70], [41, 57, 65, 69], [48, 60, 64, 67], [43, 58, 62, 70], [50, 57, 62, 65], [45, 57, 61, 64], [50, 57, 62, 62]]
    for b, c in enumerate(CH):
        t0 = b * 4 * beat; loud = .8 if b < 4 else 1.
        add(strings(c[0] - 12, 4 * beat, 420, 5), t0, 0, .20 * loud); add(strings(c[0], 4 * beat, 700, 5), t0, .1, .13 * loud)
        for i, m in enumerate(c[1:]): add(strings(m, 4 * beat, 900 + 90 * (b % 8)), t0, (-.55, .15, .6)[i], .062 * loud)
        for i, q in enumerate((0, 2, 3, 2, 1, 2, 3, 2)):   # rozložený klavír po osminách
            if b < 8 or b >= 12: add(piano(c[q] + 12, v=.8 + .2 * (i % 4 == 0)), t0 + i * beat / 2, (-.35, .35)[i % 2], .075)
        add(drum(55, 1.2), t0, 0, .30 * loud)
        if b >= 4: add(drum(62, .9), t0 + 2 * beat, 0, .17); add(drum(62, .7), t0 + 3.5 * beat, 0, .12)
        if b >= 8:                                          # tichý vojenský bubínek
            for i in range(16):
                g = {0: 1, 3: .55, 4: .8, 6: .5, 8: .95, 11: .55, 12: .8, 14: .6, 15: .7}.get(i, 0)
                if g: add(snare(g=g), t0 + i * beat / 4 + R.normal(0, .003), .2, .050)
    # nápěv lesních rohů: (takt, doba, nota, délka v dobách)
    for b, q, m, d in [(4, 0, 62, 1.5), (4, 1.5, 65, .5), (4, 2, 69, 2), (5, 0, 70, 1.5), (5, 1.5, 69, .5), (5, 2, 67, 2), (6, 0, 65, 1.5), (6, 1.5, 67, .5), (6, 2, 65, 1), (6, 3, 62, 1), (7, 0, 64, 3),
                       (8, 0, 69, 1.5), (8, 1.5, 74, .5), (8, 2, 74, 2), (9, 0, 77, 1), (9, 1, 74, 1), (9, 2, 70, 2), (10, 0, 72, 1.5), (10, 1.5, 69, .5), (10, 2, 65, 2), (11, 0, 67, 1.5), (11, 1.5, 65, .5), (11, 2, 64, 2), (12, 0, 70, 1.5), (12, 1.5, 69, .5), (12, 2, 67, 2), (13, 0, 69, 1), (13, 1, 65, 1), (13, 2, 62, 2), (14, 0, 64, 1.5), (14, 1.5, 65, .5), (14, 2, 64, 1), (14, 3, 61, 1), (15, 0, 62, 3.4)]:
        for k, (dt, p) in enumerate(((0, -.25), (.012, .2))): add(horn(m + (0 if k == 0 or b < 8 else -12), d * beat * .96), (b * 4 + q) * beat + dt, p, .085)
    # sál: kruhová konvoluce s krátkým řídnoucím šumem
    out = []
    for ch in range(2):
        ir = np.zeros(N); m = n_(2.6); ir[:m] = lp(R.standard_normal(m), 3200) * np.exp(-np.arange(m) / SR / .62); ir /= np.sqrt(np.sum(ir ** 2)); w = np.fft.irfft(np.fft.rfft(y[ch] * .7 + y[1 - ch] * .3) * np.fft.rfft(ir), N); out.append(hp(y[ch], 32, 12, True) + w * .33)
    return sat(norm(np.stack(out), .9), 1.3)

ONE = {**{f'shot-{k}{v}': (lambda s=s: cannon(s)) for k, s in (('s', .1), ('m', .42), ('l', .78), ('h', 1.0)) for v in (1, 2)}, 'shot-far1': lambda: cannon_far(.4), 'shot-far2': lambda: cannon_far(.9),
  'boom1': lambda: explosion(0), 'boom2': lambda: explosion(1), 'pen1': lambda: armor_hit('pen'), 'pen2': lambda: armor_hit('pen'), 'clang1': lambda: armor_hit('no'), 'clang2': lambda: armor_hit('no'), 'clang3': lambda: armor_hit('no'), 'rico1': ricochet, 'rico2': ricochet,
  'dirt1': lambda: ground_hit(0), 'dirt2': lambda: ground_hit(1), 'wall1': lambda: wall_hit(0), 'wall2': lambda: wall_hit(1), 'collapse1': lambda: collapse(0), 'collapse2': lambda: collapse(1), **{f'tree{i}': (lambda i=i: tree(i)) for i in (1, 2, 3)}, 'wood1': lambda: wood(0), 'wood2': lambda: wood(1), 'metal1': lambda: metalcrash(0), 'metal2': lambda: metalcrash(1), 'glass': glasscrash, 'reload': lambda: reload(.5), 'repair': repair, 'click': lambda: click(False), 'start': lambda: click(True), 'won': lambda: music(True), 'lost': lambda: music(False), 'bird1': lambda: bird(0), 'bird2': lambda: bird(1), 'bird3': lambda: bird(2), **{f'zip{i + 1}': (lambda i=i: zip_(i)) for i in range(3)}, 'hull1': lambda: hull(0), 'hull2': lambda: hull(1), **{f'gull{i + 1}': (lambda i=i: gull(i)) for i in range(3)}}
LOOP = {**{f'{n}-{k}': (lambda q=q, c=c, n=n, sd=sd: engine(q, c, n != 'idle', sd)) for k, c, sd, v in (('a', 6, 3, (760, 1500, 2350)), ('b', 12, 5, (620, 1250, 2000))) for n, q in zip(('idle', 'mid', 'high'), v)},
  'tracks-slow': lambda: tracks(2.6), 'tracks-fast': lambda: tracks(8.5), 'squeal': squeal, 'turret': turret, 'wind': lambda: wind(120, 520), 'wind-cold': lambda: wind(220, 900), 'rain': rain, 'sea': sea, 'night': night, 'menu-music': menu_music}
def save(name, x, loop):
    x = np.atleast_2d(np.asarray(x)); assert np.isfinite(x).all(), name; ch = len(x)
    if loop: x = np.concatenate([x[:, -n_(.1):], x, x[:, :n_(.1)]], 1)       # přesah: smyčka se pak vyřízne uvnitř, výplň MP3 nevadí
    pcm = (np.clip(norm(x, .92), -1, 1).T * 32767).astype('<i2').tobytes(); rate = '96k' if name == 'menu-music' else '112k' if ch == 2 else '80k' if loop or name[0] != 'b' else '72k'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', '-write_xing', '0', os.path.join(OUT, name + '.mp3')], input=pcm, check=True)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); only = sys.argv[1:]
    for d, l in ((ONE, False), (LOOP, True)):
        for k, f in d.items():
            if not only or k in only: save(k, f(), l)
