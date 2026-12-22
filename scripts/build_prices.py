#!/usr/bin/env python3
"""Vývoj cen karet pro grafy v Deníku openingů.

python scripts/build_prices.py <složka>                 denní běh: přidá dnešní ceny (Cardmarket, veřejný ceník)
python scripts/build_prices.py <složka> --eu DIR        jednorázově: vývoj zpětně ze starších ceníků Cardmarketu (DIR/*.json.gz z web.archive.org)

Výstup: <složka>/en/<sada>.json a <složka>/ja/<sada>.json = {"d": [dny], "r": první den skutečných cen, "c": {číslo karty: [centy EUR | null]}}
Verze karty s vlastní cenou mají klíč číslo~produkt (razítko, Poké Ball…) nebo číslo~r (reverse holo).
Složka je větev `prices` (jediný commit, přepisuje se každý den, aby repozitář nerostl).
Zpětná část: ceníky Cardmarketu uložené ve web.archive.org; před "r" jich je jen pár."""
import datetime as dt, gzip, io, json, os, re, subprocess, sys, tarfile, time, urllib.request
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

def rev(g):
    """price of the reverse holo print: Cardmarket keeps it with the plain card"""
    return fair({k[:-5]: v for k, v in (g or {}).items() if k.endswith('-holo')})

def versions(ids, gd):
    """versions of an English card with a price of their own: (key, product, price function)"""
    b = gd['idProduct']; o = {str(c): (c, fair) for _, c, _ in ids if c and c != b}
    if ids[0][0] != 'reverse' and any(ty == 'reverse' and c == b for ty, c, _ in ids): o['r'] = (b, rev)
    return [(k, c, f) for k, (c, f) in o.items()]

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

def archive(folder, day):
    """older price lists: [(day, {product: price})]; the first list after a long gap also gives the month before it (its 30 day average)"""
    o = {}
    for f in sorted(os.listdir(folder)):
        if not f.endswith('.json.gz'): continue
        g = json.loads(gzip.open(os.path.join(folder, f)).read()); d = g['createdAt'][:10]
        if d < day and len(g['priceGuides']) > 20000: o[d] = g['priceGuides']
    L, last = [], None
    for d in sorted(o):
        a = dt.date.fromisoformat(d)
        if not last or (a - last).days > 30: L.append(((a - dt.timedelta(days=15)).isoformat(), {**{x['idProduct']: v for x in o[d] for v in [pick(x, ['avg30', 'avg30-holo'])] if v}, **{(x['idProduct'], 'r'): x['avg30-holo'] for x in o[d] if x.get('avg30-holo')}}))
        L.append((d, {**{x['idProduct']: v for x in o[d] for v in [fair(x)] if v}, **{(x['idProduct'], 'r'): v for x in o[d] for v in [rev(x)] if v}})); last = a
    return L

def dense(L):
    """the day since which there are prices without a long gap"""
    r = L[-1][0]
    for d, _ in reversed(L):
        if (dt.date.fromisoformat(r) - dt.date.fromisoformat(d)).days > 30: break
        r = d
    return r

def main():
    out = sys.argv[1]; back = sys.argv[3] if len(sys.argv) > 3 and sys.argv[2] == '--eu' else None
    g = json.loads(get(GUIDE)); G = {x['idProduct']: x for x in g['priceGuides']}; day = g['createdAt'][:10]; today = dt.date.fromisoformat(day)
    C = cards(get(DB)); had = os.path.isfile(os.path.join(out, 'index.json'))
    print(f'ceník {day}: {len(G)} produktů, {len(C)} karet s číslem produktu')
    if len(G) < 30000 or len(C) < 25000: raise SystemExit('podezřele málo dat, nic neměním')
    if not back and not had: raise SystemExit('chybí dosavadní vývoj cen, nic neměním')
    now = {}; seed = defaultdict(dict)
    for k, ids in C.items():
        e, gd, ty, tp = today_price(k[0], ids, G)
        if not e: continue
        now[k] = (round(e * 100), gd, ty, tp)
        for v, c, f in versions(ids, gd) if k[0] == 'en' else []:
            x = f(G.get(c))
            if x: now[(k[0], k[1], k[2] + '~' + v)] = (round(x * 100), G[c], 'r' if v == 'r' else '', None)
    if len(now) < 20000: raise SystemExit('podezřele málo cen, nic neměním')
    if back:
        A = archive(back, day); r0 = dense(A); n = 0
        for k, (c, gd, ty, tp) in now.items():
            i = (gd['idProduct'], 'r') if ty == 'r' and '~' in k[2] else gd['idProduct']
            for d, P in A:
                if i in P: seed[k][d] = round(P[i] * 100)
            n += k in seed
        print(f'zpětně {len(A)} dní, souvisle od {r0}, {n} karet')
    sets = defaultdict(list)
    for k in now: sets[k[:2]].append(k)
    for (lang, st), ks in sets.items():
        path = os.path.join(out, lang, st + '.json'); h = load(path) or {'d': [], 'r': day, 'c': {}}
        H = {n: {d: v for d, v in zip(h['d'], x) if not back or d >= h['r']} for n, x in h['c'].items()}  # the older part was only estimated
        if back: h['r'] = r0
        for k in ks:
            x = H.setdefault(k[2], {}); x.update({d: v for d, v in seed.get(k, {}).items() if d not in x}); x[day] = now[k][0]
        days = keep({d for x in H.values() for d in x}, today)
        dump(path, {'d': days, 'r': h['r'], 'c': {n: [x.get(d) for d in days] for n, x in H.items() if any(x.get(d) for d in days)}})
    with open(os.path.join(out, 'index.json'), 'w') as f: json.dump({'day': day, 'en': sorted(s for l, s in sets if l == 'en'), 'ja': sorted(s for l, s in sets if l == 'ja')}, f, separators=(',', ':'))
    print(f'hotovo: {len(now)} cen, {len(sets)} sad')

if __name__ == '__main__': main()
