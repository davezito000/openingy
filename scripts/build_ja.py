#!/usr/bin/env python3
"""Japonský index karet pro skener a sbírku: data/ja.json.
Karty z TCGdex (ja), obrázek z TCGdex, jinak ze Scrydexu (ověřeno HEAD dotazem, aby nešlo o zástupný rub karty).
Už ověřené obrázky se berou z minulého běhu, takže denní běh kontroluje jen nové karty."""
import json, os, re, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get, UA

OUT = 'data/ja.json'
PLACEHOLDER_LEN = {'53687'}  # Scrydex "card back" for unknown Japanese ids (small size)

def scrydex_code(sid, local):
    s = sid.lower()
    if s.startswith('sv') or s.startswith('sm') or s.startswith('m'):
        code = s
    elif re.match(r'^s\d', s):
        code = 'swsh' + s[1:]
    else:
        return None
    n = str(int(local)) if local.isdigit() else local.lower()
    return f'{code}_ja-{n}'

def head_ok(code):
    url = f'https://images.scrydex.com/pokemon/{code}/small'
    for _ in range(3):
        try:
            req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status == 200 and r.headers.get('Content-Length') not in PLACEHOLDER_LEN
        except Exception:
            try:  # e.g. local Python without CA certificates
                h = subprocess.run(['curl', '-sI', '-m', '20', '-A', UA, url], capture_output=True, text=True).stdout
                if h.startswith('HTTP'):
                    ln = re.search(r'(?im)^content-length:\s*(\d+)', h)
                    return ' 200' in h.split('\n')[0] and (not ln or ln.group(1) not in PLACEHOLDER_LEN)
            except Exception:
                pass
    return None  # unknown – try again next run

def main():
    prev = {}
    try:
        for c in json.load(open(OUT))['cards']:
            if len(c) > 3: prev[c[0]] = c[3]
    except Exception:
        pass
    cards = get('https://api.tcgdex.net/v2/ja/cards') or []
    sets = get('https://api.tcgdex.net/v2/ja/sets') or []
    if len(cards) < 1000:
        print('ja: TCGdex nevrátil karty, nechávám starý soubor'); return
    out, todo = [], []
    for c in cards:
        sid, l = c['id'].rsplit('-', 1)[0], c.get('localId') or c['id'].rsplit('-', 1)[1]
        img = ''
        if c.get('image'):
            m = re.match(r'https://assets\.tcgdex\.net/ja/([^/]+)/', c['image'])
            img = 't:' + (m.group(1) if m else 'SV')
        elif c['id'] in prev and prev[c['id']] != '?':
            img = prev[c['id']]
        else:
            code = scrydex_code(sid, l)
            if code: todo.append((len(out), code))
        out.append([c['id'], l, c['name'], img])
    print('ja: karet', len(out), 'ověřuji Scrydex', len(todo))
    with ThreadPoolExecutor(24) as ex:
        for (i, code), ok in zip(todo, ex.map(lambda t: head_ok(t[1]), todo)):
            out[i][3] = 's:' + code if ok else ('' if ok is False else '?')
    for c in out:
        if c[3] == '': c.pop()
    # newest first: series rank (Mega > Scarlet&Violet > Sword&Shield > Sun&Moon > …), then the API order
    def srank(sid):
        for r, pat in ((9, r'^M(\d|C|-P)'), (8, r'^SV'), (6, r'^SM'), (7, r'^S(\d|[A-LN-UW-Z])'), (5, r'^XY'), (4, r'^BW')):
            if re.match(pat, sid): return r
        return 1
    order = {s['id']: srank(s['id']) * 1000 + i for i, s in enumerate(sets)}
    js = {s['id']: [s['name'], (s.get('cardCount') or {}).get('official') or 0, order[s['id']]] for s in sets}
    json.dump({'sets': js, 'cards': out}, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    # Chinese (traditional) and Korean prints of the same Japanese sets: own names, Chinese pictures where TCGdex has them
    ids = {c[0] for c in out}
    asia = {'zh': {}, 'ko': {}}
    for c in get('https://api.tcgdex.net/v2/zh-tw/cards') or []:
        if c['id'] not in ids: continue
        m = re.match(r'https://assets\.tcgdex\.net/zh-tw/([^/]+)/', c.get('image') or '')
        asia['zh'][c['id']] = [c['name'], m.group(1) if m else '']
    for c in get('https://api.tcgdex.net/v2/ko/cards') or []:
        if c['id'] in ids: asia['ko'][c['id']] = c['name']
    if asia['zh']:
        json.dump(asia, open('data/asia.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print('asia: zh', len(asia['zh']), 'ko', len(asia['ko']))
    print('ja: s obrázkem', sum(1 for c in out if len(c) > 3 and c[3] != '?'))

if __name__ == '__main__':
    main()
