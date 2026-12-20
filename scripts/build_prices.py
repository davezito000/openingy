#!/usr/bin/env python3
"""Vývoj cen karet pro grafy v Deníku openingů.

python scripts/build_prices.py <složka>                 denní běh: přidá dnešní ceny (Cardmarket, veřejný ceník)
python scripts/build_prices.py <složka> --backfill DIR  jednorázově: rok zpětně z archivu tcgcsv.com (rozbalené dny v DIR)

Výstup: <složka>/en/<sada>.json a <složka>/ja/<sada>.json = {"d": [dny], "r": první den skutečných cen, "c": {číslo karty: [centy EUR | null]}}
Složka je větev `prices` (jediný commit, přepisuje se každý den, aby repozitář nerostl).
Zpětná část: tvar křivky z USA (TCGplayer), výška srovnaná podle 30denního průměru na Cardmarketu."""
import datetime as dt, io, json, os, re, subprocess, sys, tarfile, time, urllib.request
from collections import defaultdict

UA = 'denik-openingu/1.0 (+https://github.com/davezito000/openingy)'
GUIDE = 'https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json'
DB = 'https://codeload.github.com/tcgdex/cards-database/tar.gz/refs/heads/master'
KEYS = ['trend', 'avg7', 'avg30', 'avg', 'low', 'trend-holo', 'avg7-holo', 'avg30-holo', 'avg-holo', 'low-holo']  # same order as pickEur in app.js
DAILY, WEEKLY = 45, 420  # days kept one by one / one a week; older = one in four weeks

def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120) as r: return r.read()
        except Exception as e:
            err = e  # macOS python has no certificates of its own, curl uses the system ones
            r = subprocess.run(['curl', '-sSfL', '-m', '150', '-A', UA, url], capture_output=True)
            if r.returncode == 0 and r.stdout: return r.stdout
            time.sleep(3 + 5 * i)
    raise SystemExit(f'nejde stáhnout {url}: {err}')

def pick(g, keys=KEYS):
    for k in keys:
        v = g and g.get(k)
        if isinstance(v, (int, float)) and v > 0: return v
    return None

def fair(g):
    """price shown by the app: one odd sale moves the trend a lot, so the middle of trend, week and month average (same as fairEur in app.js)"""
    for s in ('', '-holo'):
        v = sorted(x for x in ((g or {}).get(k + s) for k in ('trend', 'avg7', 'avg30')) if isinstance(x, (int, float)) and x > 0)
        if len(v) == 3: return v[1]
        if len(v) == 2: return (v[0] + v[1]) / 2
        if v: return v[0]
    return pick(g)

def cards(blob):
    """(lang, set, number) -> [(type, cardmarket id, tcgplayer id)], first = the one the card service uses"""
    files = {}
    with tarfile.open(fileobj=io.BytesIO(blob), mode='r:gz') as t:
        for m in t:
            p = m.name.split('/')[1:]
            if m.isfile() and p and p[0] in ('data', 'data-asia') and p[-1].endswith('.ts') and len(p) in (3, 4): files['/'.join(p)] = t.extractfile(m).read().decode('utf-8', 'replace')
    sid = {}
    for p, s in files.items():
        if p.count('/') == 2:
            m = re.search(r'^\s*[\'"]?id[\'"]?:\s*[\'"]([^\'"]+)[\'"]', s, re.M)
            if m: sid[p[:-3]] = m.group(1)
    out = {}
    for p, s in files.items():
        if p.count('/') != 3: continue
        folder, num = p[:-3].rsplit('/', 1); st = sid.get(folder)
        if not st or 'thirdParty' not in s: continue
        ids = []
        for m in re.finditer(r'thirdParty:\s*\{([^}]*)\}', s):
            b = m.group(1); cm = re.search(r'cardmarket:\s*(\d+)', b); tp = re.search(r'tcgplayer:\s*(\d+)', b)
            root = re.search(r'\n(\t| {2}| {4})$', s[:m.start()]) is not None
            ty = re.findall(r'type:\s*[\'"](\w+)[\'"]', s[:m.start()])
            ids.append((0 if root else 1, ty[-1] if ty and not root else '', int(cm.group(1)) if cm else None, int(tp.group(1)) if tp else None))
        ids.sort(key=lambda x: x[0])
        out[('ja' if p.startswith('data-asia') else 'en', st, num)] = [x[1:] for x in ids]
    return out

def today_price(lang, ids, G):
    """price shown by the app: English = first product that has a price list entry, Japanese = the dearest version"""
    if lang == 'ja':
        v = [(fair(G.get(c)), G.get(c), ty, tp) for ty, c, tp in ids if c and fair(G.get(c))]
        return max(v, key=lambda x: x[0]) if v else (None, None, None, None)
    for ty, c, tp in ids:
        if c in G: return fair(G[c]), G[c], ty, tp
    return None, None, None, None

def keep(days, today):
    """which days stay: daily for a while, then one a week, then one in four weeks"""
    o, seen = [], set()
    for d in sorted(days, reverse=True):
        a = (today - dt.date.fromisoformat(d)).days; n = dt.date.fromisoformat(d).toordinal()
        k = ('d', n) if a <= DAILY else ('w', n // 7) if a <= WEEKLY else ('m', n // 28)
        if k not in seen: seen.add(k); o.append(d)
    return sorted(o)

def load(path):
    try:
        with open(path, encoding='utf-8') as f: return json.load(f)
    except FileNotFoundError: return None

def dump(path, h):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write('{"d":' + json.dumps(h['d'], separators=(',', ':')) + ',"r":' + json.dumps(h['r']) + ',"c":{\n')
        f.write(',\n'.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, separators=(',', ':')) for k, v in sorted(h['c'].items())) + '\n}}\n')

def tcg_day(folder):
    """product -> market price; the plain / holo print has priority over reverse and first edition"""
    P = {}
    for cat in ('3', '85'):
        base = os.path.join(folder, cat)
        for g in os.listdir(base) if os.path.isdir(base) else []:
            try: rows = json.load(open(os.path.join(base, g, 'prices'), encoding='utf-8'))['results']
            except Exception: continue
            for r in rows:
                v = r.get('marketPrice') or r.get('midPrice')
                if v: P.setdefault(r['productId'], {})[r['subTypeName']] = v
    return P

def sub(p, ty):
    if not p: return None
    for k in (('Reverse Holofoil',) if ty == 'reverse' else ()) + ('Normal', 'Holofoil', 'Unlimited', 'Unlimited Holofoil', '1st Edition', '1st Edition Holofoil'):
        if k in p: return p[k]
    return next(iter(p.values()))

def main():
    out = sys.argv[1]; back = sys.argv[3] if len(sys.argv) > 3 and sys.argv[2] == '--backfill' else None
    g = json.loads(get(GUIDE)); G = {x['idProduct']: x for x in g['priceGuides']}; day = g['createdAt'][:10]; today = dt.date.fromisoformat(day)
    C = cards(get(DB)); had = os.path.isfile(os.path.join(out, 'index.json'))
    print(f'ceník {day}: {len(G)} produktů, {len(C)} karet s číslem produktu')
    if len(G) < 30000 or len(C) < 25000: raise SystemExit('podezřele málo dat, nic neměním')
    if not back and not had: raise SystemExit('chybí dosavadní vývoj cen, nic neměním')
    now = {}; seed = defaultdict(dict)
    for k, ids in C.items():
        e, gd, ty, tp = today_price(k[0], ids, G)
        if e: now[k] = (round(e * 100), gd, ty, tp)
    if len(now) < 20000: raise SystemExit('podezřele málo cen, nic neměním')
    if back:
        days = sorted(x for x in os.listdir(back) if re.fullmatch(r'\d{4}-\d\d-\d\d', x) and x < day); T = {d: tcg_day(os.path.join(back, d)) for d in days}
        a7 = (today - dt.timedelta(days=3)).isoformat(); n = 0
        for k, (c, gd, ty, tp) in now.items():
            m30 = pick(gd, ['avg30', 'avg30-holo']); m7 = pick(gd, ['avg7', 'avg7-holo'])
            if m7: seed[k][a7] = round(m7 * 100)
            s = {d: sub(T[d].get(tp), ty) for d in days} if tp else {}; s = {d: v for d, v in s.items() if v and d < a7}
            last = [v for d, v in s.items() if (today - dt.date.fromisoformat(d)).days <= 32]
            if not last: continue
            r = (m30 or c / 100) / (sum(last) / len(last))
            if not 1 / 6 <= r <= 6: continue  # not the same product
            n += 1
            for d, v in s.items(): seed[k][d] = round(v * r * 100)
        print(f'zpětně {len(days)} dní, {n} karet')
    sets = defaultdict(list)
    for k in now: sets[k[:2]].append(k)
    for (lang, st), ks in sets.items():
        path = os.path.join(out, lang, st + '.json'); h = load(path) or {'d': [], 'r': day, 'c': {}}
        if back: h = {'d': [], 'r': day, 'c': {}}
        H = {n: dict(zip(h['d'], v)) for n, v in h['c'].items()}
        for k in ks:
            x = H.setdefault(k[2], {}); x.update(seed.get(k, {})); x[day] = now[k][0]
        days = keep({d for x in H.values() for d in x}, today)
        dump(path, {'d': days, 'r': h['r'], 'c': {n: [x.get(d) for d in days] for n, x in H.items() if any(x.get(d) for d in days)}})
    with open(os.path.join(out, 'index.json'), 'w') as f: json.dump({'day': day, 'en': sorted(s for l, s in sets if l == 'en'), 'ja': sorted(s for l, s in sets if l == 'ja')}, f, separators=(',', ':'))
    print(f'hotovo: {len(now)} cen, {len(sets)} sad')

if __name__ == '__main__': main()
