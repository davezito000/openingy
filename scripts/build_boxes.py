#!/usr/bin/env python3
"""Data pro poradce boxů a ETB a pro otevírání nanečisto.

python scripts/build_boxes.py <složka>                 denní běh: dnešní ceny (Cardmarket) + hodnota průměrného balíčku
python scripts/build_boxes.py <složka> --backfill DIR  jednorázově: vývoj zpětně z archivu tcgcsv.com (rozbalené dny v DIR)

Výstup: <složka>/boxes.json   ceny zavřených produktů, jejich vývoj, hodnota balíčku, typický vývoj podle stáří sady
        <složka>/open/<sada>.json   karty podle rarity s cenou a šancí (pro simulaci)"""
import datetime as dt, json, math, os, re, sys, tarfile, io
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import DB, GUIDE, get, keep, load, pick

NONS = 'https://downloads.s3.cardmarket.com/productCatalog/productList/products_nonsingles_6.json'
SER = {'Sword & Shield': 'swsh', 'Scarlet & Violet': 'sv', 'Mega Evolution': 'me'}
SUB = {'TG': 'tg', 'GG': 'gg', 'SV': 'sv'}
# names used by the odds -> rarities of the card database
RAR = {'Mega Hyper Rare': ['Mega Hyper Rare'], 'Special Illustration Rare': ['Special illustration rare'], 'Illustration Rare': ['Illustration rare'], 'Ultra Rare': ['Ultra Rare', 'Full Art Trainer'],
       'Double Rare': ['Double rare'], 'Hyper Rare': ['Hyper rare'], 'ACE SPEC Rare': ['ACE SPEC Rare'], 'Mega Attack Rare': ['Mega Attack Rare'], 'Black White Rare': ['Black White Rare'],
       'Shiny Rare': ['Shiny rare'], 'Shiny Ultra Rare': ['Shiny Ultra Rare'], 'Futuristic Rare': ['Futuristic Rare'], 'RGB Secret Rare': ['RGB Rare'], 'Pikachu Rare': ['Pikachu Rare'],
       'Rare Holo V': ['Holo Rare V'], 'Rare Holo VMAX': ['Holo Rare VMAX'], 'Rare Holo VSTAR': ['Holo Rare VSTAR'], 'Radiant Rare': ['Radiant Rare'], 'Amazing Rare': ['Amazing Rare'],
       'Secret Rare': ['Secret Rare'], 'Rainbow Rare': ['Secret Rare'], 'Shiny Rare V': ['Shiny rare V'], 'Shiny Rare VMAX': ['Shiny rare VMAX'], 'Rare Holo': ['Holo Rare', 'Rare Holo', 'Rare']}
# packs inside, where it differs from the usual count
PACKS = {'pack': 1, 'bundle': 6, 'box': 36, 'etb': 9, 'pcetb': 11, 'upc': 16}
ETB = {**{f'swsh{i}': (8, 10) for i in range(1, 13)}, 'swsh3.5': (10, 10), 'swsh4.5': (10, 10), 'swsh12.5': (10, 12), 'swsh10.5': (10, 12)}

def mid(g):
    """the trend jumps after one odd sale, so the middle one of trend, week and month average is used"""
    v = sorted(x for x in ((g or {}).get(k) for k in ('trend', 'avg7', 'avg30')) if isinstance(x, (int, float)) and x > 0)
    return v[len(v) // 2] if len(v) == 3 else pick(g)

def kind(n, cat):
    """product of one set -> kind; only the plain English products"""
    if re.search(r'\bempty\b|\bcase\b|\(18|\(6 cards|\(10 cards|display$|bundle display|blister|combo|set of|sleeved|pokémon center version|us version', n, re.I): return None
    n = re.sub(r'\s*[\[(][^\])]*[\])]$', '', n)  # two versions of the same box: (Zacian), [LUJF]
    if re.search(r'Elite Trainer Box( Plus)?$', n): return 'pcetb' if 'Pokémon Center' in n else 'etb'
    if n.endswith('Ultra-Premium Collection'): return 'upc'
    if 'Display' in cat: return 'box' if re.search(r'Booster Box$', n) else 'bundle' if re.search(r'Booster Bundle$', n) else None
    if cat == 'Pokémon Booster' and n.endswith(' Booster') and 'Classic Collection' not in n: return 'pack'
    return None

def us_kind(n):
    if re.search(r'\bempty\b|\bcase\b|display|code card|half|sleeved|blister|set of|costco|sam\'s|jumbo|art bundle|\[set', n, re.I): return None
    if re.search(r'Elite Trainer Box', n): return 'pcetb' if re.search(r'Pok[eé]mon Center', n) else 'etb'
    if re.search(r'Ultra[- ]Premium Collection', n, re.I): return 'upc'
    if re.search(r'(Enhanced )?Booster Box$', n): return None if 'Enhanced' in n else 'box'
    if re.search(r'Booster Bundle$', n): return 'bundle'
    if re.search(r'Booster Pack$', n): return 'pack'
    return None

def database(blob):
    """sets of the modern series with their cards"""
    files = {}
    with tarfile.open(fileobj=io.BytesIO(blob), mode='r:gz') as t:
        for m in t:
            p = m.name.split('/')[1:]
            if m.isfile() and len(p) in (3, 4) and p[0] == 'data' and p[1] in SER and p[-1].endswith('.ts'): files['/'.join(p)] = t.extractfile(m).read().decode('utf-8', 'replace')
    S = {}
    for p, s in files.items():
        if p.count('/') != 2: continue
        g = lambda r: (lambda m: m and m.group(1))(re.search(r, s, re.M))
        sid = g(r'^\s*[\'"]?id[\'"]?:\s*[\'"]([^\'"]+)')
        if sid: S[p[:-3]] = {'id': sid, 'n': p[:-3].split('/')[-1], 'd': g(r'releaseDate:\s*[\'"]([\d-]+)'), 'cm': g(r'cardmarket:\s*(\d+)'), 'tp': g(r'tcgplayer:\s*(\d+)'), 'cards': []}
    for p, s in files.items():
        if p.count('/') != 3: continue
        f, num = p[:-3].rsplit('/', 1)
        if f not in S: continue
        r = re.search(r'rarity:\s*"([^"]+)"', s); n = re.search(r'name:\s*\{[^}]*?\ben:\s*"((?:[^"\\]|\\.)*)"', s); ids = []
        for m in re.finditer(r'thirdParty:\s*\{([^}]*)\}', s):
            c = re.search(r'cardmarket:\s*(\d+)', m.group(1)); v = s[:m.start()].rfind('type:'); foil = re.search(r'foil:\s*"(\w+)"', s[v:m.start()]) if v >= 0 else None
            if c: ids.append((foil.group(1) if foil else '', int(c.group(1))))
        S[f]['cards'].append({'l': num, 'r': r and r.group(1), 'n': n.group(1).replace('\\"', '"') if n else num, 'ids': ids})
    return {x['id']: x for x in S.values()}

def pools(sid, S, rates, G):
    """[{r: rarity, p: chance per pack, c: [[card id, name, cents]]}]"""
    out = {}
    def price(c, foil=''):
        for f, i in c['ids']:
            if (f == foil if foil else not re.search('ball', f)) and i in G: return mid(G[i])
        return None
    for name, odds in rates.items():
        if name == 'est': continue
        s, n, foil = sid, name, ''
        m = re.match(r'(TG|GG|SV) (.+)', name)
        if m: s, n = sid + SUB[m.group(1)], 'Ultra Rare' if re.search(r' (V|VMAX|VSTAR)$', m.group(2)) else m.group(2)  # the database calls them all Ultra Rare
        m = re.match(r'(Poké|Master) Ball (Rare|Uncommon|Common)', name)
        if name == 'Classic Collection': L = S.get('30th-c', {}).get('cards', []); r = name
        elif m: foil = 'pokeball' if m.group(1) == 'Poké' else 'masterball'; L = [c for c in S[sid]['cards'] if c['r'] == m.group(2) and any(f == foil for f, _ in c['ids'])]; r = m.group(1) + ' Ball'
        else: L = [c for c in (S.get(s) or {'cards': []})['cards'] if c['r'] in RAR[n]]; r = RAR[n][0]
        if not L and not m:  # shiny cards live in a subset of their own
            L = [c for c in S.get(sid + 'sv', {'cards': []})['cards'] if c['r'] in RAR.get(n, [])]; s = sid + 'sv' if L else s
        if not L: print('  ! žádné karty', sid, name); continue
        k = (s, r if not m else name); x = out.setdefault(k, {'r': r, 'p': 0, 'c': []}); x['p'] += 1 / odds
        if not x['c']: x['c'] = [[(S[s]['id'] if name != 'Classic Collection' else '30th-c') + '-' + c['l'], c['n'], round((price(c, foil) or 0) * 100)] for c in L]
    return [dict(x, p=round(x['p'], 6)) for x in out.values()]

def backfill(root, S, P, today):
    """vývoj zavřených produktů z USA, výškou srovnaný na dnešní Cardmarket; a typický růst podle stáří"""
    days = sorted(x for x in os.listdir(root) if re.fullmatch(r'\d{4}-\d\d-\d\d', x)); ids = {}
    def prods(s): return s['id'], json.loads(get(f"https://tcgcsv.com/tcgplayer/3/{s['tp']}/products"))['results']
    with ThreadPoolExecutor(5) as ex:
        for sid, L in ex.map(prods, [s for s in S.values() if s['id'] in P and s['tp']]):
            for x in L:
                k = us_kind(x['name'])
                if k and not any(e.get('name') == 'Number' for e in x.get('extendedData', [])): ids.setdefault((sid, k), []).append((x['productId'], x['name']))
    us = defaultdict(dict)
    for d in days:
        for (sid, k), l in ids.items():
            try: rows = json.load(open(os.path.join(root, d, '3', S[sid]['tp'], 'prices'), encoding='utf-8'))['results']
            except Exception: continue
            pr = {r['productId']: r.get('marketPrice') or r.get('midPrice') for r in rows}; v = [pr[i] for i, _ in l if pr.get(i)]
            if v: us[(sid, k)][d] = min(v)
    hist = {}
    for (sid, k), s in us.items():
        now = P.get(sid, {}).get(k); last = [v for d, v in s.items() if (today - dt.date.fromisoformat(d)).days <= 21]
        if not now or not last: continue
        r = now['p'] / (sum(last) / len(last))
        if 1 / 3 <= r <= 3: hist[(sid, k)] = {d: round(v * r, 2) for d, v in s.items()}
        else: print('  ! nesedí', sid, k, now['p'], last[-1], [n for _, n in ids[(sid, k)]])
    # how much the same kind of product gained in 12 months, by the age of its set; (the growth of one box says nothing about its next year)
    grow, early = defaultdict(list), defaultdict(list)
    for (sid, k), s in us.items():
        rel = dt.date.fromisoformat(S[sid]['d']); D = [(dt.date.fromisoformat(d), v) for d, v in sorted(s.items())]
        for a, va in D:
            age = (a - rel).days / 30.44; b = min(D, key=lambda x: abs((x[0] - a).days - 365))
            if age >= 1 and abs((b[0] - a).days - 365) <= 20: grow[k].append((age, b[1] / va - 1))
        first = next((v for a, v in D if 20 <= (a - rel).days <= 60), None)  # price a month after release = 1
        if first: early[k] += [((a - rel).days / 30.44, v / first) for a, v in D if 1 <= (a - rel).days / 30.44 <= 13]
    qs = lambda v: [round(sorted(v)[len(v) * q // 4], 3) for q in (1, 2, 3)] if len(v) >= 12 else None
    curve = {k: {'y': [qs([g for a, g in L if 12 * y - 4 <= a < 12 * y + 16]) for y in range(6)], 'm': [(qs([x for a, x in early[k] if m - 1.5 <= a <= m + 1.5]) or [None] * 3)[1] for m in range(1, 13)]} for k, L in grow.items() if k != 'upc'}
    return hist, curve

def main():
    out = sys.argv[1]; back = sys.argv[3] if len(sys.argv) > 3 and sys.argv[2] == '--backfill' else None
    g = json.loads(get(GUIDE)); G = {x['idProduct']: x for x in g['priceGuides']}; day = g['createdAt'][:10]; today = dt.date.fromisoformat(day)
    S = database(get(DB)); NS = json.loads(get(NONS))['products']; path = os.path.join(out, 'boxes.json'); old = load(path)
    rates = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pull_rates.json'), encoding='utf-8'))
    if len(S) < 40 or len(NS) < 4000: raise SystemExit('podezřele málo dat, nic neměním')
    if not back and not old: raise SystemExit('chybí dosavadní vývoj cen boxů, nic neměním')
    exp = defaultdict(list)
    for x in NS: exp[x['idExpansion']].append(x)
    for s in S.values():  # a few sets have no expansion number in the database
        if not s['cm'] and s['d']:
            m = next((x for x in NS if x['name'] == s['n'] + ' Booster Box' or x['name'] == s['n'] + ' Elite Trainer Box'), None)
            if m: s['cm'] = str(m['idExpansion'])
    P = {}
    for s in S.values():
        if not s['cm'] or not s['d'] or s['d'] > day or re.search(r'-c$|tg$|gg$|sv$|cc$|p$', s['id']) or s['id'] == 'swsh10.5': continue
        for x in exp[int(s['cm'])]:
            k = kind(x['name'], x['categoryName']); p = k and mid(G.get(x['idProduct'])); lo = k and (G.get(x['idProduct']) or {}).get('low')
            if p and (k not in P.setdefault(s['id'], {}) or p < P[s['id']][k]['p']): P[s['id']][k] = {'p': p, 'lo': lo}
    P = {k: v for k, v in P.items() if v and ('etb' in v or 'box' in v or 'bundle' in v)}
    if len(P) < 30: raise SystemExit('podezřele málo boxů, nic neměním')
    hist, curve = backfill(back, S, P, today) if back else ({}, old['curve'])
    H = {(x['id'], k): dict(zip(old['days'], v['h'])) for x in (old or {'sets': []})['sets'] for k, v in x['k'].items()} if old and not back else hist
    for sid, ks in P.items():
        for k, v in ks.items(): H.setdefault((sid, k), {})[day] = v['p']
    for k in curve:  # how much this kind really gained during the last year
        v = []
        for (sid, kk), h in H.items():
            if kk != k or not h.get(day): continue
            o = [d for d in h if h[d] and abs((today - dt.date.fromisoformat(d)).days - 365) <= 25 and (dt.date.fromisoformat(d) - dt.date.fromisoformat(S[sid]['d'])).days > 30]
            if o: v.append(h[day] / h[min(o, key=lambda d: abs((today - dt.date.fromisoformat(d)).days - 365))] - 1)
        if len(v) >= 8: curve[k]['l'] = [round(sorted(v)[len(v) * q // 4], 3) for q in (1, 2, 3)]
    days = keep({d for x in H.values() for d in x if x[d]}, today); sets = []
    for sid, ks in sorted(P.items(), key=lambda x: S[x[0]]['d'], reverse=True):
        r = rates.get(sid); pl = pools(sid, S, r, G) if r else []; ev = sum(x['p'] * sum(c[2] for c in x['c']) / len(x['c']) for x in pl) / 100
        if pl:
            os.makedirs(os.path.join(out, 'open'), exist_ok=True)
            with open(os.path.join(out, 'open', sid + '.json'), 'w', encoding='utf-8') as f: json.dump(pl, f, separators=(',', ':'), ensure_ascii=False)
        e = ETB.get(sid, (9, 11)); x = {'id': sid, 'n': S[sid]['n'], 'd': S[sid]['d'], 'k': {}}
        if pl: x['ev'] = round(ev, 2)
        if r and r.get('est'): x['est'] = 1
        for k, v in ks.items(): x['k'][k] = {'p': v['p'], 'lo': v['lo'], 'q': e[0] if k == 'etb' else e[1] if k == 'pcetb' else 29 if k == 'upc' and sid == '30th' else PACKS[k], 'h': [H[(sid, k)].get(d) for d in days]}
        sets.append(x)
    with open(path, 'w', encoding='utf-8') as f: json.dump({'day': day, 'r': day if back else old['r'], 'days': days, 'curve': curve, 'sets': sets}, f, separators=(',', ':'), ensure_ascii=False)
    print(f'boxy {day}: {len(sets)} sad, {sum(len(x["k"]) for x in sets)} produktů, {sum("ev" in x for x in sets)} sad se šancemi')

if __name__ == '__main__': main()
