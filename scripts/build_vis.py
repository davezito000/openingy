#!/usr/bin/env python3
"""Vizuální indexy pro skener: 8×6 barevný otisk ilustrace každé karty.
Skener podle nich najde kartu i tam, kde OCR nepřečte jméno (holo, obal, odlesk, cizí písmo).
data/ja_vis.json – japonské karty (z data/ja.json), data/ko_vis.json a data/zh_vis.json – tisky, které Japonsko nemá,
data/en_vis.json – anglické (TCGdex + img-fallback.js). Podle otisků pak ke každé asijské kartě najde anglickou se stejným obrázkem.
Počítá jen karty, které v minulém běhu chyběly."""
import base64, json, os, sys, warnings
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get, POCKET
from vis import art_raw, small8
warnings.filterwarnings('ignore')

def build(out, items, par=8):
    prev = {}
    try:
        d = json.load(open(out)); raw = base64.b64decode(d['v'])
        for i, cid in enumerate(d['ids']): prev[cid] = raw[i * 144:(i + 1) * 144]
    except Exception:
        pass
    todo = [(cid, u) for cid, u in items if u and cid not in prev]
    print(out, 'hotovo', len(prev), 'počítám', len(todo))
    def one(t):
        b = get(t[1], tries=2, raw=True)
        if not b: return t[0], None
        try: return t[0], small8(art_raw(b))
        except Exception: return t[0], None
    with ThreadPoolExecutor(par) as ex:
        for n, (cid, v) in enumerate(ex.map(one, todo), 1):
            if v: prev[cid] = v
            if n % 2000 == 0: print('  ', n, file=sys.stderr)
    order = [cid for cid, _ in items if cid in prev]
    json.dump({'n': 144, 'ids': order, 'v': base64.b64encode(b''.join(prev[i] for i in order)).decode()}, open(out, 'w'), separators=(',', ':'))
    print(out, 'karet s otiskem', len(order))

WS = 'https://wsrv.nl/?w=245&output=webp&url='  # resizing proxy – the official sites only have big pictures
def asia_url(cid, l, code):
    """the same as asiaImg() in app.js"""
    sid, k, v = cid.rsplit('-', 1)[0], code[:2], code[2:]
    if k == 't:': return f'https://assets.tcgdex.net/ja/{v}/{sid}/{l}/low.webp'
    if k == 'y:': return f'https://assets.tcgdex.net/zh-tw/{v}/{sid}/{l}/low.webp'
    if k == 's:': return f'https://images.scrydex.com/pokemon/{v}/small'
    if k == 'p:': return f'https://www.pokemon-card.com/assets/images/card_images/large/{v}.jpg'
    if k == 'k:': return f'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/{v}.webp'
    if k == 'z:': return f'{WS}asia.pokemon-card.com/tw/card-img/tw{v.zfill(8)}.png'

def asia_items(lang):
    return [(c[0], asia_url(c[0], c[1], c[3])) for c in json.load(open(f'data/{lang}.json'))['cards'] if c[3] and (lang == 'ja' or '~' in c[0])]

def en_items():
    s = open('img-fallback.js').read(); fb = json.loads(s[s.index('{'):s.rindex('}') + 1])
    def url(c):
        v = fb.get(c['id'])
        if v: return f'https://images.pokemontcg.io/{v[2:]}.png' if v.startswith('p:') else v if v.startswith('http') else f'https://images.scrydex.com/pokemon/{v}/small'
        if c.get('image'): return c['image'] + '/low.webp'
    return [(c['id'], url(c)) for c in (get('https://api.tcgdex.net/v2/en/cards') or []) if not POCKET.match(c['id'])]

if __name__ == '__main__':
    only = sys.argv[1:]
    for l in ('ja', 'ko', 'zh'):
        if not only or l in only: build(f'data/{l}_vis.json', asia_items(l), 4 if l == 'zh' else 8)
    if not only or 'en' in only:
        en = en_items()
        if len(en) > 10000: build('data/en_vis.json', en, 24)
