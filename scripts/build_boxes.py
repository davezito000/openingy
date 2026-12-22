#!/usr/bin/env python3
"""Data pro poradce boxů a ETB a pro otevírání nanečisto.

python scripts/build_boxes.py <složka>                 denní běh: dnešní ceny (Cardmarket) + hodnota průměrného balíčku
python scripts/build_boxes.py <složka> --eu DIR        jednorázově: vývoj zpětně ze starších ceníků Cardmarketu (DIR/*.json.gz)

Výstup: <složka>/boxes.json   ceny zavřených produktů, jejich vývoj, hodnota balíčku, typický vývoj podle stáří sady
        <složka>/open/<sada>.json   karty podle rarity s cenou a šancí (pro simulaci)"""
import datetime as dt, json, math, os, re, sys, tarfile, io
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import DB, GUIDE, archive, dense, fair, get, keep, load, pick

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

mid = fair  # the trend jumps after one odd sale, so the middle one of trend, week and month average is used

def kind(n, cat):
    """product of one set -> kind; only the plain English products"""
    if re.search(r'\bempty\b|\bcase\b|\(18|\(6 cards|\(10 cards|display$|bundle display|blister|combo|set of|sleeved|pokémon center version|us version', n, re.I): return None
    n = re.sub(r'\s*[\[(][^\])]*[\])]$', '', n)  # two versions of the same box: (Zacian), [LUJF]
    if re.search(r'Elite Trainer Box( Plus)?$', n): return 'pcetb' if 'Pokémon Center' in n else 'etb'
    if n.endswith('Ultra-Premium Collection'): return 'upc'
    if 'Display' in cat: return 'box' if re.search(r'Booster Box$', n) else 'bundle' if re.search(r'Booster Bundle$', n) else None
    if cat == 'Pokémon Booster' and n.endswith(' Booster') and 'Classic Collection' not in n: return 'pack'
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

def grown(h, day, rel):
    """growth of one product per year: against the price about a year ago, otherwise against the closest older one"""
    t = dt.date.fromisoformat(day); o = [(abs((t - dt.date.fromisoformat(d)).days - 365), (t - dt.date.fromisoformat(d)).days, v) for d, v in h.items() if v and (t - dt.date.fromisoformat(d)).days >= 300 and (dt.date.fromisoformat(d) - rel).days > 30]
    if not o or not h.get(day): return None
    _, n, v = min(o); return (h[day] / v) ** (365 / n) - 1

def main():
    out = sys.argv[1]; back = sys.argv[3] if len(sys.argv) > 3 and sys.argv[2] == '--eu' else None
    g = json.loads(get(GUIDE)); G = {x['idProduct']: x for x in g['priceGuides']}; day = g['createdAt'][:10]; today = dt.date.fromisoformat(day)
    S = database(get(DB)); NS = json.loads(get(NONS))['products']; path = os.path.join(out, 'boxes.json'); old = load(path)
    rates = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pull_rates.json'), encoding='utf-8'))
    if len(S) < 40 or len(NS) < 4000: raise SystemExit('podezřele málo dat, nic neměním')
    if not old: raise SystemExit('chybí dosavadní vývoj cen boxů, nic neměním')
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
            if p and (k not in P.setdefault(s['id'], {}) or p < P[s['id']][k]['p']): P[s['id']][k] = {'p': p, 'lo': lo, 'i': x['idProduct']}
    P = {k: v for k, v in P.items() if v and ('etb' in v or 'box' in v or 'bundle' in v)}
    if len(P) < 30: raise SystemExit('podezřele málo boxů, nic neměním')
    curve = old['curve']; r0 = old['r']  # curve y, m = how the growth of one kind changes with the age of its set, l = how fast it really grew in Europe
    H = {(x['id'], k): {d: v for d, v in zip(old['days'], y['h']) if not back or d >= old['r']} for x in old['sets'] for k, y in x['k'].items()}
    if back:
        A = archive(back, day); r0 = dense(A)
        for sid, ks in P.items():
            for k, v in ks.items():
                x = H.setdefault((sid, k), {})
                for d, L in A:
                    if v['i'] in L and d not in x and d >= S[sid]['d']: x[d] = round(L[v['i']], 2)
    for sid, ks in P.items():
        for k, v in ks.items(): H.setdefault((sid, k), {})[day] = v['p']
    for k in curve:  # how much this kind really gained during the last year
        v = [g for (sid, kk), h in H.items() if kk == k for g in [grown(h, day, dt.date.fromisoformat(S[sid]['d']))] if g is not None]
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
    with open(path, 'w', encoding='utf-8') as f: json.dump({'day': day, 'r': r0, 'days': days, 'curve': curve, 'sets': sets}, f, separators=(',', ':'), ensure_ascii=False)
    print(f'boxy {day}: {len(sets)} sad, {sum(len(x["k"]) for x in sets)} produktů, {sum("ev" in x for x in sets)} sad se šancemi')

if __name__ == '__main__': main()
