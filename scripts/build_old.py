#!/usr/bin/env python3
"""Balíčky starších sad pro otevírání nanečisto (denně, po build_boxes.py).

python scripts/build_old.py <složka>

Vstup: scripts/old_sets.json (složení balíčků, dělá make_old.py), dnešní ceník Cardmarketu, ceny 1. edice z tcgcsv.com (Cardmarket ji neodlišuje).
Výstup: <složka>/nc.json          seznam balíčků s cenou, hodnotou průměrného balíčku a nejdražšími kartami
        <složka>/nc/<klíč>.json   co může padnout: [{r rarita, p šance, q kolik karet, s číslo pozice v balíčku, c: [[karta, jméno, centy]]}]"""
import json, os, re, statistics as st, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import GUIDE, fair, get, load, rev

CSV = 'https://tcgcsv.com/tcgplayer/3'; HERE = os.path.dirname(os.path.abspath(__file__))
# prices in USD checked by hand (23. 12. 2026): these are sold so rarely that the price list has nonsense (Charizard 500 $ although the cheapest one on sale costs 100 000 $).
# Pack: ungraded packs on offer 6 000 to 7 500 $; Charizard: 8 250 $ (tcgcharts.com) and 9 556 $ (cardtrack.com)
HAND = {'base1': {'pack': 6700, 'base1-4': 8900}}

def usd():
    """how many euros one dollar is"""
    return 1 / float(re.search(r"currency='USD' rate='([\d.]+)'", get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml').decode()).group(1))

def market(p, first=False):
    """(market, lowest offer) of one product, first edition or the ordinary one"""
    L = [x for x in p or [] if ('1st' in x['subTypeName']) == first and 'Reverse' not in x['subTypeName']]
    x = max(L, key=lambda x: x.get('marketPrice') or 0, default={}); return x.get('marketPrice'), x.get('lowPrice')

def main():
    out = sys.argv[1]; path = os.path.join(out, 'nc.json'); old = load(path) or {}
    D = json.load(open(os.path.join(HERE, 'old_sets.json'), encoding='utf-8')); g = json.loads(get(GUIDE)); G = {x['idProduct']: x for x in g['priceGuides']}
    if len(G) < 30000: raise SystemExit('podezřele málo cen, nic neměním')
    try: fx = usd()
    except (Exception, SystemExit): fx = old.get('fx') or .87
    def us(gid):
        o = {}
        for x in json.loads(get(f'{CSV}/{gid}/prices'))['results']: o.setdefault(x['productId'], []).append(x)
        return gid, o
    need = {s['g1'] for s in D.values() if 'g1' in s} | {s['g'] for s in D.values()} | {2594}
    with ThreadPoolExecutor(3) as ex: U = dict(ex.map(us, sorted(need)))
    UP = {k: v for x in U.values() for k, v in x.items()}
    os.makedirs(os.path.join(out, 'nc'), exist_ok=True); L = []; ratio = []
    def pack_eur(s):
        """price of an ordinary pack: Cardmarket, unless it is an obvious mistake (one sale for two cents)"""
        q = G.get(s['cm']) or {}; e = fair(q); lo = q.get('low'); m, ul = market(UP.get(s['tp'])); u = (m or 0) * fx
        if e and (not lo or e >= lo * .4) and (not u or e >= u * .25 or lo and e >= lo): return e, 0
        if u and (not lo or u >= lo * .3): return u, 1
        return ((e * lo) ** .5, 1) if e and lo and e >= lo * .1 else (lo or e, 1)
    def write(key, sid, s, P, price, est, first, val):
        pool = [{k: v for k, v in dict(x, c=[[i, s['cards'][i][0], round((val(i, x.get('h')) or 0) * 100)] for i in x['c']]).items() if k != 'h'} for x in s['slots']]
        ev = sum(x['p'] * x.get('q', 1) * sum(c[2] for c in x['c']) / len(x['c']) for x in pool) / 100; best = {}
        for x in pool:
            for i, n, c in x['c']: best[i] = max(best.get(i, (0,))[0], c), n
        with open(os.path.join(out, 'nc', key + '.json'), 'w', encoding='utf-8') as f: json.dump(pool, f, ensure_ascii=False, separators=(',', ':'))
        r = {'k': key, 'id': sid, 'n': s['n'], 'd': s['d'], 'p': round(price, 2), 'ev': round(ev, 2), 't': [[i, n, c] for i, (c, n) in sorted(best.items(), key=lambda x: -x[1][0])[:12]]}
        if est: r['e'] = 1
        if first: r['f'] = 1
        if s.get('meas'): r['m'] = 1
        L.append(r)
    for sid, s in D.items():
        both = [fair(G[c]) / (m * fx) for n, c, t, *_ in s['cards'].values() if c in G and fair(G[c]) for m in [market(UP.get(t))[0]] if m and m > 3]
        k = min(1.2, max(.4, st.median(both))) if len(both) > 5 else .8  # Europe is usually cheaper than the USA
        def val(i, reverse=None):
            """Europe first; the USA when Europe has none or when its price is nonsense (one sale for 1 €, swapped products)"""
            n, c, t, *_ = s['cards'][i]; q = G.get(c) or {}; e = (reverse and rev(q)) or fair(q); L = [x for x in UP.get(t) or [] if 'Reverse' in x['subTypeName']] if reverse else None
            m, lo = market([dict(x, subTypeName='x') for x in L]) if L else market(UP.get(t)); u = (m or 0) * fx * k
            if not e or not u: return e or u
            if u / 3 <= e <= u * 3 or max(e, u) < 5: return e
            el = q.get('low-holo' if reverse else 'low') or 0
            if lo and lo * .4 <= m <= lo * 4: return u
            return e if el * .4 <= e <= el * 5 else (e * u) ** .5
        p, est = pack_eur(s)
        if not p: print('  ! bez ceny', sid); continue
        write(sid, sid, s, None, p, est, 0, val)
        if 'g1' not in s: continue
        # first edition
        H = HAND.get(sid, {}); a = U[s['g1']]; base = lambda i: market(a.get(s['cards'][i][3]))[0] or val(i) / fx
        kind = {i: x['r'] for x in s['slots'] for i in x['c']}; R = {}
        for i, r in kind.items():
            m, lo = market(a.get(s['cards'][i][3]), True); b = base(i)
            if m and lo and b > .5 and m >= b and lo <= m * 2: R.setdefault(r, []).append(m / b)
        def val1(i, reverse=None):
            m, lo = market(a.get(s['cards'][i][3]), True); b = base(i)
            if i in H: return H[i] * fx
            if m and m >= b * .95: return m * fx
            e = b * (st.median(R[kind[i]]) if len(R.get(kind[i], [])) > 2 else 2); return max(m or 0, b, min(e, lo) if lo else e) * fx
        m, lo = market(a.get(s['tp1'])); m0 = market(UP.get(s['tp']))[0]; q = H.get('pack') or m
        if m and m0: ratio.append(m / m0)
        write(sid + '-1st', sid, s, None, (q * fx) if q else p * (st.median(ratio) if ratio else 1.9), 1 if not m else 0, 1, val1)
    T = {}
    for f in sorted(os.listdir(os.path.join(out, 'open'))) if os.path.isdir(os.path.join(out, 'open')) else []:
        P = json.load(open(os.path.join(out, 'open', f), encoding='utf-8')); T[f[:-5]] = [c for c in sorted((c for x in P for c in x['c']), key=lambda c: -c[2])[:12]]
    if len(L) < 85: raise SystemExit('podezřele málo balíčků, nic neměním')
    L.sort(key=lambda x: (x['d'], x['k']), reverse=True)
    with open(path, 'w', encoding='utf-8') as f: json.dump({'day': g['createdAt'][:10], 'fx': round(fx, 4), 'sets': L, 'm': T}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'staré balíčky: {len(L)}, z toho 1. edice {sum("f" in x for x in L)}, cena odhadem {sum("e" in x for x in L)}')

if __name__ == '__main__': main()
