#!/usr/bin/env python3
"""Jednorázově: složení balíčků starších sad (Base Set až Cosmic Eclipse, Celebrations, Pokémon GO) -> scripts/old_sets.json.

python scripts/make_old.py <složka na stažené soubory>

Rarity: tcgcsv.com (TCGplayer), karty a čísla produktů: databáze TCGdex, balíčky: seznam produktů Cardmarketu.
Šance: Sun & Moon = tisíce balíčků spočítaných na elitefourum.com/t/25220, ostatní = obvyklé poměry na box o 36 balíčcích (pokepatch.com/pull-rates)."""
import glob, io, json, os, re, sys, tarfile
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import DB, get
from build_boxes import NONS

CSV = 'https://tcgcsv.com/tcgplayer/3'
TMP = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
def cached(name, url):
    p = os.path.join(TMP, name)
    if not os.path.exists(p) or not os.path.getsize(p): open(p, 'wb').write(get(url))
    return open(p, 'rb').read()

# set: groups of TCGplayer; the second one of base1 is the first print run
GR = {'base1': [604], 'base2': [635], 'base3': [630], 'base4': [605], 'base5': [1373], 'gym1': [1441], 'gym2': [1440], 'neo1': [1396], 'neo2': [1434], 'neo3': [1389], 'neo4': [1444], 'lc': [1374],
      'ecard1': [1375], 'ecard2': [1397], 'ecard3': [1372], 'ex1': [1393], 'ex2': [1392], 'ex3': [1376], 'ex4': [1377], 'ex5': [1416], 'ex6': [1419], 'ex7': [1428], 'ex8': [1404], 'ex9': [1410], 'ex10': [1398],
      'ex11': [1429], 'ex12': [1378], 'ex13': [1379], 'ex14': [1395], 'ex15': [1411], 'ex16': [1383], 'dp1': [1430], 'dp2': [1368], 'dp3': [1380], 'dp4': [1405], 'dp5': [1390], 'dp6': [1417], 'dp7': [1369],
      'pl1': [1406], 'pl2': [1367], 'pl3': [1384], 'pl4': [1391], 'hgss1': [1402], 'hgss2': [1399], 'hgss3': [1403], 'hgss4': [1381], 'col1': [1415], 'bw1': [1400], 'bw2': [1424], 'bw3': [1385], 'bw4': [1412],
      'bw5': [1386], 'bw6': [1394], 'dv1': [1426], 'bw7': [1408], 'bw8': [1413], 'bw9': [1382], 'bw10': [1370], 'bw11': [1409, 1465], 'xy1': [1387], 'xy2': [1464], 'xy3': [1481], 'xy4': [1494], 'xy5': [1509],
      'dc1': [1525], 'xy6': [1534], 'xy7': [1576], 'xy8': [1661], 'xy9': [1701], 'g1': [1728, 1729], 'xy10': [1780], 'xy11': [1815], 'xy12': [1842], 'sm1': [1863], 'sm2': [1919], 'sm3': [1957], 'sm3.5': [2054],
      'sm4': [2071], 'sm5': [2178], 'sm6': [2209], 'sm7': [2278], 'sm7.5': [2295], 'sm8': [2328], 'sm9': [2377], 'det1': [2409], 'sm10': [2420], 'sm11': [2464], 'sm115': [2480, 2594], 'sm12': [2534],
      'cel25': [2867, 2931], 'swsh10.5': [3064]}
FIRST = {'base1': 1663, 'base2': 635, 'base3': 630, 'base5': 1373, 'gym1': 1441, 'gym2': 1440, 'neo1': 1396, 'neo2': 1434, 'neo3': 1389, 'neo4': 1444}
ALSO = {'ex10': ['exu'], 'sm115': ['sma'], 'cel25': ['cel25cc'], 'bw11': ['rc']}
ERA = lambda s: re.match(r'[a-z]+', s).group(0)

# chance of one kind of card in one pack
R3 = 1 / 3
def odds(s):
    e = ERA(s)
    if e in ('base', 'gym', 'neo', 'lc'): o = {'holo': R3, 'secret': {'base5': 1 / 36, 'neo3': 1 / 18, 'neo4': 1 / 12}.get(s, 0)}
    elif e == 'ecard': o = {'holo': R3, 'secret': 0 if s == 'ecard1' else 1 / 18}
    elif e == 'ex': o = {'holo': R3, 'ex': 1 / 12, 'star': 1 / 72, 'secret': 1 / 72, 'unown': 1 / 6}
    elif e in ('dp', 'pl'): o = {'holo': R3, 'lvx': 1 / 18, 'secret': 1 / 72 if s == 'dp2' else 1 / 36, 'ar': 1 / 6}
    elif e == 'hgss': o = {'holo': R3, 'prime': 1 / 9, 'legend': 1 / 18, 'secret': 1 / 72}
    elif e == 'col': o = {'holo': R3, 'shiny': 1 / 18}
    elif s in ('bw1', 'bw2', 'bw3'): o = {'holo': R3, 'full': 1 / 18, 'secret': 1 / 72}
    elif s == 'bw11': o = {'holo': R3, 'ex': 1 / 6, 'secret': 1 / 72}
    elif e == 'bw': o = {'holo': R3, 'ex': 1 / 10, 'ace': 1 / 18, 'full': 1 / 24, 'secret': 1 / 72}
    elif s == 'xy12': o = {'holo': .2, 'ex': 1 / 8, 'break': 1 / 12, 'full': 1 / 18, 'secret': 1 / 12}
    elif s == 'xy11': o = {'holo': .2, 'ex': 1 / 10, 'break': 1 / 15, 'full': 1 / 18, 'secret': 1 / 72}
    elif s in ('xy8', 'xy9', 'xy10'): o = {'holo': .2, 'ex': 1 / 8, 'break': 1 / 12, 'full': 1 / 20, 'secret': 1 / 72}
    elif e == 'xy': o = {'holo': .2, 'ex': 1 / 7, 'full': 1 / 24, 'secret': 1 / 72}
    elif s == 'g1': o = {'holo': .2, 'ex': 1 / 6}
    elif s in SM:
        a = SM[s]; o = {'holo': .2, 'ex': a[0], 'fullp': a[1], 'fullt': a[2], 'rainbow': a[3], 'gold': a[4]}
        if len(a) > 5: o['prism'] = a[5]
        if s == 'sm3.5': o['shiny'] = .0872; o['holo'] = .5
        if s == 'sm7.5': o['holo'] = .5
        if s == 'sm12': o['char'] = .1011
    else: o = {}
    return o
# Sun & Moon: GX, full art Pokémon, full art trainer, rainbow, gold, Prism Star (measured)
SM = {'sm1': (.1115, .0282, .0140, .0147, .0081), 'sm2': (.1111, .0287, .0072, .0129, .0081), 'sm3': (.1095, .0269, .0124, .0159, .0095), 'sm3.5': (.1185, .0280, .0117, .0150, .0091),
      'sm4': (.0830, .0327, .0118, .0111, .0111), 'sm5': (.0800, .0233, .0197, .0149, .0078, .0872), 'sm6': (.0744, .0229, .0127, .0134, .0071, .0791), 'sm7': (.1034, .0209, .0169, .0122, .0088, .0547),
      'sm7.5': (.1542, .0308, .0386, .0231, .0077, .108), 'sm8': (.1028, .0314, .0126, .0133, .0102, .1217), 'sm9': (.0929, .0241, .0241, .0103, .0069, .0596), 'sm10': (.0988, .0311, .0100, .0139, .0090),
      'sm11': (.1272, .0319, .0117, .0144, .0090), 'sm115': (.1506, .0146, .0342, .0171, .0177), 'sm12': (.1193, .0268, .0099, .0150, .0089)}
LAB = {'holo': 'Holo Rare', 'secret': 'Secret Rare', 'ex': 'Double rare', 'star': 'Gold Star', 'unown': 'Unown', 'lvx': 'Rare Holo LV.X', 'ar': 'Holo Rare', 'prime': 'Rare PRIME', 'legend': 'LEGEND', 'shiny': 'Shiny rare',
       'full': 'Ultra Rare', 'fullp': 'Ultra Rare', 'fullt': 'Full Art Trainer', 'ace': 'ACE SPEC Rare', 'break': 'BREAK', 'rainbow': 'Rainbow Rare', 'gold': 'Secret Rare', 'prism': 'Prism Star', 'char': 'Secret Rare', 'rare': 'Rare'}
# common and uncommon cards in one pack
def plain(s):
    e = ERA(s)
    if s in ('base1', 'base4'): return {'c': 5, 'e': 2, 'u': 3}
    if e in ('base', 'gym', 'neo'): return {'c': 7, 'u': 3}
    if e == 'lc': return {'c': 6, 'u': 3}
    if e in ('ecard', 'ex'): return {'c': 5, 'u': 2}
    if s in ('g1', 'bw11'): return {'c': 4, 'u': 3}
    return {'c': 5, 'u': 3}
REV = lambda s: ERA(s) in ('lc', 'ecard', 'ex', 'dp', 'pl', 'hgss', 'col', 'bw', 'xy', 'sm') and s not in ('dv1',)

def main():
    F = {}
    with tarfile.open(fileobj=io.BytesIO(cached('db.tgz', DB)), mode='r:gz') as t:
        for m in t:
            p = m.name.split('/')[1:]
            if m.isfile() and p and p[0] == 'data' and p[-1].endswith('.ts') and len(p) in (3, 4): F['/'.join(p)] = t.extractfile(m).read().decode('utf-8', 'replace')
    SET = {}
    for p, s in F.items():
        if p.count('/') != 2: continue
        g = lambda r: (lambda m: m and m.group(1))(re.search(r, s, re.M)); i = g(r'^\s*[\'"]?id[\'"]?:\s*[\'"]([^\'"]+)')
        if i: SET[i] = {'n': p[:-3].split('/')[-1], 'd': g(r'releaseDate:\s*[\'"]([\d-]+)'), 'cm': g(r'cardmarket:\s*(\d+)'), 'off': int(g(r'official:\s*(\d+)') or 0), 'f': p[:-3], 'c': []}
    by = {x['f']: x for x in SET.values()}
    for p, s in F.items():
        if p.count('/') != 3: continue
        f, num = p[:-3].rsplit('/', 1); x = by.get(f)
        if not x: continue
        n = re.search(r'name:\s*\{[^}]*?\ben:\s*"((?:[^"\\]|\\.)*)"', s); r = re.search(r'rarity:\s*"([^"]+)"', s); cat = re.search(r'category:\s*"(\w+)"', s)
        x['c'].append({'l': num, 'n': n.group(1).replace('\\"', '"') if n else num, 'r': r and r.group(1), 'k': cat and cat.group(1), 'cm': [int(v) for v in re.findall(r'cardmarket:\s*(\d+)', s)], 'tp': [int(v) for v in re.findall(r'tcgplayer:\s*(\d+)', s)]})
    NS = json.loads(cached('ns.json', NONS))['products']; out = {}
    key = lambda l: (re.sub(r'\d.*', '', l), int(re.search(r'\d+', l).group(0)) if re.search(r'\d', l) else 0, l)
    for sid, groups in GR.items():
        S = SET[sid]; T, byNum = {}, {}
        def group(g, T, byNum):
            pk = None
            for x in json.loads(cached(f'{g}.products.json', f'{CSV}/{g}/products'))['results']:
                e = {v['name']: v['value'] for v in x.get('extendedData', [])}
                if e.get('Number'): T[x['productId']] = e.get('Rarity'); byNum.setdefault(re.sub(r'^0+(?=\w)', '', e['Number'].split('/')[0]).upper(), (x['productId'], e.get('Rarity')))
                elif re.search(r'Booster Pack( \[[^\]]+\])?$', x['name']) and not re.search(r'Code Card|Sleeved|Blister|Set of|Bundle|Case|\d[- ]Card|Dollar|Fun Pack|Sampl|Mini|Promo', x['name'], re.I): pk = {**(pk or {}), '1' if '1st Edition' in x['name'] else 'u': x['productId']}
            return pk or {}
        pks = {}
        for g in groups: pks.update(group(g, T, byNum))
        T1, N1, pk1 = {}, {}, {}
        if sid in FIRST: pk1 = group(FIRST[sid], T1, N1) if FIRST[sid] not in groups else pks
        if FIRST.get(sid) in groups: T1, N1 = T, byNum
        cards, cat = {}, defaultdict(list); miss = []
        main_ = [c for c in S['c']]
        # full arts are the last ultra rares before the end of the official numbering
        fa = set(); L = sorted((c for c in main_ if c['l'].isdigit() and int(c['l']) <= S['off']), key=lambda c: -int(c['l']))
        for c in L:
            tr = next((T[t] for t in c['tp'] if t in T), None) or (byNum.get(re.sub(r'^0+(?=\w)', '', c['l']).upper()) or (0, None))[1]
            if tr == 'Ultra Rare' or (c['r'] == 'Ultra Rare' and tr != 'Rare BREAK'): fa.add(c['l'])
            else: break
        for s2 in [sid] + ALSO.get(sid, []):
            for c in sorted((SET.get(s2) or {'c': []})['c'], key=lambda c: key(c['l'])):
                num = re.sub(r'^0+(?=\w)', '', c['l']).upper(); tp = next((t for t in c['tp'] if t in T), None) or (byNum.get(num) or (None,))[0]; r = T.get(tp) or c['r']; e = ERA(sid); n = c['n']; i = f'{s2}-{c["l"]}'
                if not T.get(tp) and s2 not in ('exu', 'rc'): miss.append(i + ' ' + n)
                if re.search(r'\d[a-z]$', c['l']) and ERA(sid) in ('xy', 'sm', 'g') or sid == 'pl3' and c['l'].startswith('AR'): miss[-1:] = [] if miss and miss[-1].startswith(i + ' ') else miss[-1:]; continue  # reprints from collections, never in packs
                if sid in ('base1',) and c['l'] == '8': continue  # Machamp was only in the starter deck, never in packs
                gx = bool(re.search(r'(-| )?(GX|EX)$', n)); digit = c['l'].isdigit(); over = digit and S['off'] and int(c['l']) > S['off']
                if s2 == 'exu': k = 'unown'
                elif s2 == 'cel25cc': k = 'classic'
                elif s2 == 'sma': v = int(re.search(r'\d+', c['l']).group(0)); k = 'gold' if v > 86 else 'fullt' if v > 80 and not gx else 'sgx' if gx else 'sbaby'
                elif s2 == 'rc' or c['l'].upper().startswith('RC'): k = 'rcf' if r == 'Ultra Rare' else 'rc'
                elif sid == 'pl4' and c['l'].upper().startswith('AR'): k = 'ar'
                elif r in ('Common', 'Uncommon'): k = 'e' if sid in ('base1', 'base4') and c['k'] == 'Energy' and r == 'Common' else r[0].lower()
                elif r == 'Rare' and c['r'] not in ('Rare Holo LV.X', 'LEGEND', 'Rare PRIME'): k = 'rare'
                elif r == 'Promo' and sid in ('g1', 'hgss4'): k = 'secret' if sid == 'hgss4' else 'rare'
                elif sid == 'cel25': k = 'secret' if r == 'Secret Rare' else 'ufull' if r == 'Ultra Rare' and c['k'] == 'Trainer' else 'vmax' if n.endswith('VMAX') else 'v' if r == 'Ultra Rare' else 'holo'
                elif sid == 'swsh10.5': k = {'Radiant Rare': 'radiant', 'Secret Rare': 'secret'}.get(c['r']) or ('holo' if r == 'Holo Rare' else 'vmax' if re.search('VMAX|VSTAR', c['r'] or '') else 'v' if (c['r'] or '').endswith(' V') else 'ufull')
                elif r == 'Holo Rare': k = 'holo'
                elif r == 'Rare BREAK': k = 'break'
                elif r == 'Rare Ace': k = 'ace'
                elif r == 'Prism Rare': k = 'prism'
                elif e in ('dp', 'pl') and c['r'] == 'Rare Holo LV.X': k = 'lvx'
                elif e in ('dp', 'pl'): k = 'secret'
                elif e == 'hgss': k = {'LEGEND': 'legend', 'Rare PRIME': 'prime'}.get(c['r'], 'secret')
                elif i == 'sm3.5-78': k = 'gold'  # the golden Mewtwo, not one of the shining ones
                elif e == 'col' or r == 'Shiny Holo Rare': k = 'shiny'
                elif e == 'ex': k = 'star' if '☆' in n else 'secret' if r == 'Secret Rare' else 'ex'
                elif r in ('Secret Rare', 'Rainbow Rare') or over:
                    if e != 'sm': k = 'secret'
                    elif sid == 'sm12' and r == 'Secret Rare' and c['k'] == 'Pokemon' and int(c['l']) <= 248: k = 'char'
                    elif sid == 'sm3.5' and not n.endswith('GX'): k = 'gold'
                    else: k = 'rainbow' if r == 'Rainbow Rare' or n.endswith('GX') else 'gold'
                elif r == 'Ultra Rare' or c['r'] == 'Ultra Rare':
                    k = 'ex' if c['l'] not in fa else 'full' if e != 'sm' else 'fullp' if n.endswith('GX') else 'fullt'
                    if e == 'bw' and sid in ('bw1', 'bw2', 'bw3'): k = 'full'
                else: k = 'rare'
                cat[k].append(i); t1 = None
                if sid in FIRST: t1 = next((t for t in c['tp'] if t in T1), None) or (N1.get(num) or (None,))[0]
                cards[i] = [n, c['cm'][0] if c['cm'] else None, tp] + ([t1] if sid in FIRST else [])
        o = odds(sid); slot, plains, left = [], [], 1.0
        if sid == 'cel25':
            slot = [['Holo Rare', 1, 'holo', {'q': 2}], ['Classic Collection', .4, 'classic', {'s': 2}], ['Holo Rare', .6, 'holo', {'s': 2}], ['Holo Rare V', R3, 'v', {'s': 1}], ['Holo Rare VMAX', 1 / 13, 'vmax', {'s': 1}], ['Full Art Trainer', .04, 'ufull', {'s': 1}], ['Secret Rare', 1 / 150, 'secret', {'s': 1}], ['Holo Rare', 1 - R3 - 1 / 13 - .04 - 1 / 150, 'holo', {'s': 1}]]
        elif sid == 'dv1': slot = [['Holo Rare', 1, 'holo', {'q': 4}], ['Secret Rare', 1 / 12, 'last', {'s': 1}], ['Holo Rare', 11 / 12, 'holo', {'s': 1}]]; cat['last'] = [cat['holo'].pop()]
        elif sid == 'dc1': slot = [['Common', 1, 'c', {'q': 4}], ['Uncommon', 1, 'u', {'q': 2}], ['Double rare', 1 / 6, 'ex', {'s': 1}], ['Holo Rare', 5 / 6, 'holo', {'s': 1}]]; cat['ex'] += cat.pop('full', [])
        elif sid == 'det1': slot = [['Common', 1, 'c', {'q': 2}], ['Rare', 1, 'rare', {'s': 2}], ['Holo Rare', .3708, 'holo', {'s': 1}], ['Common', .6292, 'c', {'s': 1}]]
        elif sid == 'swsh10.5':
            z = {'v': .2, 'radiant': 1 / 19, 'vmax': .05, 'ufull': R3 / 10, 'secret': 1 / 55 + 1 / 95, 'holo': .3}; lab = {'v': 'Holo Rare V', 'radiant': 'Radiant Rare', 'vmax': 'Holo Rare VMAX', 'ufull': 'Ultra Rare', 'secret': 'Secret Rare', 'holo': 'Holo Rare'}
            slot = [['Common', 1, 'c', {'q': 5}], ['Uncommon', 1, 'u', {'q': 3}]] + [[lab[k], p, k, {'s': 1}] for k, p in z.items() if cat[k]]; next(x for x in slot if x[2] == 'holo')[1] += 1 - sum(x[1] for x in slot[2:])
        else:
            for k, q in plain(sid).items():
                if cat[k]: slot.append(['Uncommon' if k == 'u' else 'Common', 1, k, {'q': q}])
            if cat['rc']: slot += [['Ultra Rare', 1 / 12, 'rcf', {'s': 2}], ['Radiant Collection', 11 / 12, 'rc', {'s': 2}]]
            elif REV(sid): slot.append(['Reverse Holo', 1, 'rev', {'s': 2, 'h': 1}]); cat['rev'] = [i for k in ('c', 'u', 'rare', 'holo') for i in cat[k] if not re.search(r'-H\d', i)]
            if sid == 'sm115': slot[-1][1] = 1 - .212 - .1019; slot += [['Shiny rare', .212, 'sbaby', {'s': 2}], ['Shiny Ultra Rare', .1019, 'sgx', {'s': 2}]]
            if cat['unown']: slot[-1][1] -= o['unown']; slot.append(['Unown', o['unown'], 'unown', {'s': 2}])
            for k, p in o.items():
                if k != 'unown' and p and cat[k]: slot.append([LAB[k], p, k, {'s': 1}]); left -= p
            if not cat['rare']: next(x for x in slot if x[2] == 'holo')[1] += left
            slot.append(['Rare', left, 'rare', {'s': 1}])
        used = {x[2] for x in slot}; lost = {k: len(v) for k, v in cat.items() if v and k not in used}
        P = [x for x in NS if S['cm'] and x['idExpansion'] == int(S['cm']) and x['categoryName'] == 'Pokémon Booster' and x['name'].endswith(' Booster') and 'Sleeved' not in x['name'] and 'Dollar' not in x['name']]
        n = {'base1': 'Base Set', 'xy1': 'XY', 'ecard1': 'Expedition', 'hgss1': 'HeartGold & SoulSilver', 'cel25': 'Celebrations'}.get(sid, S['n'])
        x = out[sid] = {'n': ('EX ' if ERA(sid) == 'ex' else '') + n, 'd': S['d'], 'cm': P[0]['idProduct'] if P else None, 'tp': pks.get('u'), 'meas': 1 if sid in SM else 0,
                        'slots': [dict({'r': r, 'p': round(p, 5), 'c': cat[k]}, **z) for r, p, k, z in slot if cat[k]], 'cards': cards}
        if sid in FIRST: x['g1'] = FIRST[sid]; x['tp1'] = pk1.get('1')
        x['g'] = groups[0]
        print(sid, x['n'], S['d'], 'cm', x['cm'], 'tp', x['tp'], x.get('tp1'), '|', ' '.join(f'{k}:{len(v)}' for k, v in cat.items() if v), '| zbylo', lost, '| bez rarity', len(miss), miss[:4], '| součet', round(sum(y['p'] for y in x['slots'] if y.get('s') == 1), 3), '| bez cm', sum(1 for v in cards.values() if not v[1]))
    with open(os.path.join(HERE, 'old_sets.json'), 'w', encoding='utf-8') as f: f.write('{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in out.items()) + '\n}\n')

if __name__ == '__main__': main()
