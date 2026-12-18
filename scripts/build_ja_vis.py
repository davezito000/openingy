#!/usr/bin/env python3
"""Vizuální index japonských karet (data/ja_vis.json): 8×6 barevný otisk ilustrace každé karty,
aby skener našel japonskou kartu i tam, kde OCR nepřečte jméno (holo, duhové pozadí).
Počítá jen karty, které v minulém běhu chyběly."""
import base64, json, os, sys, warnings
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get
from vis import art_raw, small8
warnings.filterwarnings('ignore')

OUT = 'data/ja_vis.json'

def url_of(cid, l, code):
    sid = cid.rsplit('-', 1)[0]
    if code.startswith('t:'): return f'https://assets.tcgdex.net/ja/{code[2:]}/{sid}/{l}/low.webp'
    if code.startswith('s:'): return f'https://images.scrydex.com/pokemon/{code[2:]}/small'
    return None

def main():
    ja = json.load(open('data/ja.json'))
    prev = {}
    try:
        d = json.load(open(OUT)); raw = base64.b64decode(d['v'])
        for i, cid in enumerate(d['ids']): prev[cid] = raw[i * 144:(i + 1) * 144]
    except Exception:
        pass
    todo = [(c[0], url_of(c[0], c[1], c[3])) for c in ja['cards'] if len(c) > 3 and c[0] not in prev and url_of(c[0], c[1], c[3])]
    print('ja_vis: hotovo', len(prev), 'počítám', len(todo))
    def one(t):
        b = get(t[1], tries=2, raw=True)
        if not b: return t[0], None
        try: return t[0], small8(art_raw(b))
        except Exception: return t[0], None
    done = 0
    with ThreadPoolExecutor(24) as ex:
        for cid, v in ex.map(one, todo):
            if v: prev[cid] = v
            done += 1
            if done % 1000 == 0: print('  ', done, file=sys.stderr)
    order = [c[0] for c in ja['cards'] if c[0] in prev]
    json.dump({'n': 144, 'ids': order, 'v': base64.b64encode(b''.join(prev[i] for i in order)).decode()}, open(OUT, 'w'), separators=(',', ':'))
    print('ja_vis: karet s otiskem', len(order))

if __name__ == '__main__':
    main()
