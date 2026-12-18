#!/usr/bin/env python3
"""Záložní obrázky (img-fallback.js) pro anglické karty, které TCGdex nemá – hlavně nové promo karty.
Zkouší Scrydex (id sady + číslo); co už v souboru je, zůstává."""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get, UA, POCKET

OUT = 'img-fallback.js'
PLACEHOLDER = {45551, 53687}

def size(url):
    try:
        r = subprocess.run(['curl', '-sI', '-m', '20', '-A', UA, url], capture_output=True, text=True).stdout
        m = re.search(r'content-length:\s*(\d+)', r, re.I)
        return int(m.group(1)) if m and ' 200' in r.split('\n')[0] else 0
    except Exception:
        return 0

def main():
    s = open(OUT).read()
    fb = json.loads(s[s.index('{'):s.rindex('}') + 1])
    cards = get('https://api.tcgdex.net/v2/en/cards') or []
    todo = [c for c in cards if not c.get('image') and not POCKET.match(c['id']) and c['id'] not in fb]
    def one(c):
        sid, l = c['id'].rsplit('-', 1)
        for n in dict.fromkeys([l, l.lstrip('0') or '0']):
            code = f'{sid}-{n}'
            z = size(f'https://images.scrydex.com/pokemon/{code}/small')
            if z and z not in PLACEHOLDER: return c['id'], code
        return c['id'], None
    with ThreadPoolExecutor(24) as ex:
        found = {i: v for i, v in ex.map(one, todo) if v}
    fb.update(found)
    open(OUT, 'w').write('// Obrázky karet, které chybí v TCGdex (generováno).\nwindow.IMG_FALLBACK=' + json.dumps(fb, separators=(',', ':')) + ';\n')
    print('img: bez obrázku', len(todo), 'nově nalezeno', len(found), 'celkem', len(fb))

if __name__ == '__main__':
    main()
