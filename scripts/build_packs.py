#!/usr/bin/env python3
"""Obrázky skutečných balíčků a boxů (img/p/*.webp) a jejich seznam data/packs.json.

python scripts/build_packs.py          doplní jen to, co chybí (denní běh, nové sady)
python scripts/build_packs.py --all    udělá všechno znovu

Seznam produktů: tcgcsv.com, fotky: TCGplayer. Bílé pozadí se vyřízne, aby obrázek seděl na tmavý vzhled."""
import io, json, os, re, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import get

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, LIST = os.path.join(ROOT, 'img', 'p'), os.path.join(ROOT, 'data', 'packs.json')
BOXES = 'https://raw.githubusercontent.com/davezito000/openingy/prices/boxes.json'
CSV = 'https://tcgcsv.com/tcgplayer/3'
IMG = 'https://tcgplayer-cdn.tcgplayer.com/product/%d_in_1000x1000.jpg'
ALIAS = {'151': 'Scarlet & Violet 151', 'Scarlet & Violet': 'Scarlet & Violet Base Set', 'Sword & Shield': 'Sword & Shield Base Set'}
SIZE = {'pack': (400, 740)}  # the pack is shown big in the opening game, boxes are smaller

def us_kind(n):
    """product of TCGplayer -> kind"""
    if re.search(r'\bempty\b|\bcase\b|display|code card|half|sleeved|blister|set of|costco|sam\'s|jumbo|art bundle|\[set', n, re.I): return None
    if re.search(r'Elite Trainer Box', n): return 'pcetb' if re.search(r'Pok[eé]mon Center', n) else 'etb'
    if re.search(r'Ultra[- ]Premium Collection', n, re.I): return 'upc'
    if re.search(r'(Enhanced )?Booster Box$', n): return None if 'Enhanced' in n else 'box'
    if re.search(r'Booster Bundle$', n): return 'bundle'
    if re.search(r'Booster Pack$', n): return 'pack'
    return None

def hull(pts):
    pts = sorted(set(pts))
    def half(P):
        h = []
        for p in P:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0: h.pop()
            h.append(p)
        return h[:-1]
    return half(pts) + half(pts[::-1])

# photos with a soft shadow or a light frame: what counts as background there
LIGHT = {'cel25/upc': 205, 'sv06/bundle': 190, 'swsh3.5/pack': 225, 'swsh9/pack': 225, 'swsh10/pack': 225, 'swsh11/pack': 225, 'swsh12/pack': 225}

def cut(im, k, light=244):
    """picture without its white background; boxes are white too, so their outline is the convex shape around everything that is not white"""
    im = im.convert('RGB'); W, H = im.size
    dark = np.asarray(im.filter(ImageFilter.MedianFilter(3))).min(axis=2) < light
    ys, xs = np.nonzero(dark)
    if not len(xs): return None
    if k == 'box':  # a display has an open lid: follow the real outline
        S = 2; m = Image.fromarray(np.where(dark, 0, 255).astype('uint8')).resize((W // S, H // S), Image.BILINEAR).point(lambda v: 255 if v > 200 else 0)
        m2 = Image.new('L', (m.width + 2, m.height + 2), 255); m2.paste(m, (1, 1)); ImageDraw.floodfill(m2, (0, 0), 128)
        a = m2.crop((1, 1, m.width + 1, m.height + 1)).point(lambda v: 0 if v == 128 else 255).resize((W, H), Image.BICUBIC)
        a = a.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1))
    else:
        P = []
        for y in range(H):
            r = np.nonzero(dark[y])[0]
            if len(r): P += [(int(r[0]), y), (int(r[-1]) + 1, y), (int(r[0]), y + 1), (int(r[-1]) + 1, y + 1)]
        h = hull(P); z = 3; a = Image.new('L', (W * z, H * z), 0)
        ImageDraw.Draw(a).polygon([(x * z, y * z) for x, y in h], fill=255); a = a.resize((W, H), Image.LANCZOS).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.6))
        if k == 'pack':  # the sealed ends are wider than the pack itself: take away the white strip beside it
            px = np.asarray(im).min(axis=2); t, b = int(H * .07), int(H * .93); lim = int(W * .03)
            def strip(side):
                o = []
                for y in range(t, b):
                    if not any(q[1] == y for q in P): continue
                    r = px[y] if side < 0 else px[y][::-1]; e = min(q[0] for q in P if q[1] == y) if side < 0 else W - max(q[0] for q in P if q[1] == y)
                    n = np.nonzero(r[e:e + lim] < 236)[0]; o.append(e + int(n[0]) if len(n) else e)
                return int(np.median(o))
            l, r = strip(-1), strip(1); d = ImageDraw.Draw(a)
            if l > 1: d.rectangle([0, t, l, b], fill=0)
            if r > 1: d.rectangle([W - 1 - r, t, W, b], fill=0)
            a = a.filter(ImageFilter.GaussianBlur(.6))
    im = im.convert('RGBA'); im.putalpha(a)
    im = im.crop(a.point(lambda v: 255 if v > 40 else 0).getbbox()); im.thumbnail(SIZE.get(k, (480, 480)), Image.LANCZOS)
    return im

def slug(s): return re.sub(r'[^a-z0-9.]+', '-', s.lower()).strip('-')

def main():
    redo = '--all' in sys.argv
    have = {} if redo or not os.path.exists(LIST) else json.load(open(LIST))
    want = {s['id']: (s['n'], set(s['k']) | {'pack'}) for s in json.loads(get(BOXES))['sets']}
    live = json.load(open(os.path.join(ROOT, 'data', 'live.json')))
    for u in live.get('upcoming') or []:
        if u.get('name') and not (u.get('id') and u['id'] in want): want[u.get('id') or u['name']] = (u['name'], {'pack', 'etb'})
    need = {i: (n, k - set(have.get(i, {}))) for i, (n, k) in want.items() if k - set(have.get(i, {}))}
    # older sets: the product number of the pack is known, the first edition has a photo of its own
    old = {k: v for i, s in json.load(open(os.path.join(ROOT, 'scripts', 'old_sets.json'), encoding='utf-8')).items() for k, v in ((i, s.get('tp')), (i + '-1st', s.get('tp1'))) if v}
    more = [(k, 'pack', v) for k, v in old.items() if 'pack' not in have.get(k, {}) and k not in want]
    if not need and not more: print('packs: nic nechybí'); return
    groups = {re.sub(r'^[A-Z0-9.]+: ', '', g['name']).lower(): g['groupId'] for g in reversed(json.loads(get(CSV + '/groups'))['results'])}
    os.makedirs(OUT, exist_ok=True); jobs = []
    def products(it):
        sid, (n, kinds) = it; g = groups.get(ALIAS.get(n, n).lower())
        if not g: return []
        R = {}
        for x in sorted(json.loads(get(f'{CSV}/{g}/products'))['results'], key=lambda x: x['productId']):
            if x.get('imageCount') == 0 or any(e['name'] == 'Number' for e in x['extendedData']) or 'Sword & Shield Elite Trainer Box Plus' in x['name']: continue
            k = us_kind(re.sub(r' \((LGS|Retail)\)$', '', x['name']))
            if k in kinds: R.setdefault(k, x['productId'])
        return [(sid, k, p) for k, p in R.items()]
    with ThreadPoolExecutor(4) as ex: jobs = [j for L in ex.map(products, need.items()) for j in L] + more
    def make(j):
        sid, k, p = j
        try: im = cut(Image.open(io.BytesIO(get(IMG % p))), k, LIGHT.get(f'{sid}/{k}', 244))
        except (Exception, SystemExit) as e: print('packs:', sid, k, p, e); return None
        if not im or min(im.size) < 60: return None
        im.save(os.path.join(OUT, f'{slug(sid)}-{k}.webp'), quality=84, method=6); return sid, k, im.size
    with ThreadPoolExecutor(6) as ex: done = [d for d in ex.map(make, jobs) if d]
    for sid, k, s in done: have.setdefault(sid, {})[k] = list(s)
    json.dump(have, open(LIST, 'w'), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    miss = [f'{i}/{k}' for i, (n, ks) in need.items() for k in sorted(ks) if k not in have.get(i, {})]
    print(f'packs: {len(done)} nových obrázků, {sum(len(v) for v in have.values())} celkem' + (f', chybí {", ".join(miss)}' if miss else ''))

if __name__ == '__main__': main()
