#!/usr/bin/env python3
"""Jména karet v evropských jazycích -> data/local_{de,fr,it,es,pt}.json: {anglické jméno: místní jméno} (jen kde se liší).
Z karet, které TCGdex v daném jazyce má. Aplikace tak pojmenuje i karty, které tam v tom jazyce zatím chybí (nové promo karty)
a podle místního jména umí hledat, i trenéry."""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get, POCKET

def main():
    en = {c['id']: c['name'] for c in get('https://api.tcgdex.net/v2/en/cards') or [] if not POCKET.match(c['id'])}
    if len(en) < 15000: print('Málo anglických karet, nechávám staré soubory.'); return
    for l in ('de', 'fr', 'it', 'es', 'pt'):
        cnt = collections.defaultdict(collections.Counter)
        for c in get(f'https://api.tcgdex.net/v2/{l}/cards') or []:
            n = en.get(c['id'])
            if n and c.get('name'): cnt[n][c['name'].strip()] += 1
        if sum(sum(v.values()) for v in cnt.values()) < 10000: print(l, 'málo karet, nechávám starý soubor'); continue
        # the newest spelling is not known, the most frequent one is; ties go to the longer one ("Mewtu-ex" is complete)
        out = {n: max(v.items(), key=lambda x: (x[1], len(x[0])))[0] for n, v in cnt.items()}
        out = {n: v for n, v in sorted(out.items()) if v != n}
        p = f'data/local_{l}.json'; s = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
        open(p, 'w', encoding='utf-8').write(s); print(l, len(out), 'jmen', len(s.encode()) // 1024, 'kB')

if __name__ == '__main__': main()
