#!/usr/bin/env python3
"""Denní data pro Deník openingů: ceny zavřených produktů (Cardmarket, veřejný ceník),
nejdražší karty a pohyby cen (TCGdex / Cardmarket), novinky (PokeBeach, Google News).
Výstup: data/sealed.json a data/live.json. Spouští GitHub Action jednou denně."""
import io, json, re, subprocess, sys, tarfile, time, unicodedata, html, datetime as dt
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from xml.etree import ElementTree as ET
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import DB, GUIDE, fair
from build_boxes import NONS

UA = 'denik-openingu/1.0 (+https://github.com/davezito000/openingy)'
TCGDEX = 'https://api.tcgdex.net/v2/en'
POCKET = re.compile(r'^(tcgp|A\d|B\d|P-A|P-B)', re.I)
SUBSETS = {'30th': ['30th-c'], 'swsh12.5': ['swsh12.5gg'], 'swsh12': ['swsh12tg'], 'swsh11': ['swsh11tg'], 'swsh10': ['swsh10tg'], 'swsh9': ['swsh9tg'], 'cel25': ['cel25cc'], 'swsh4.5': ['swsh4.5sv'], 'sm115': ['sma'], 'bw11': ['rc']}
CHILD = {c for l in SUBSETS.values() for c in l}
CHASE = ['Special illustration rare', 'Hyper rare', 'Mega Hyper Rare', 'RGB Rare', 'Secret Rare', 'Shiny Ultra Rare', 'Mega Attack Rare', 'Illustration rare', 'Ultra Rare', 'Black White Rare', 'Crown', 'Shiny rare VMAX', 'Classic Collection', 'Pikachu Rare']
SKIP_SET = re.compile(r'promo|energy|trainer kit|mcdonald|black star|classic collection|gallery|vault|my first battle|best of game|poké card creator|pop series|futsal|kalos starter|rumble|southern islands|legendary collection', re.I)

def get(url, tries=4, raw=False):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=90) as r:
                b = r.read()
        except Exception:
            try:
                b = subprocess.run(['curl', '-s', '-L', '-m', '90', '-A', UA, url], capture_output=True, check=True).stdout
            except Exception:
                b = b''
        if b:
            if raw: return b
            try: return json.loads(b)
            except Exception: pass
        time.sleep(1 + i * 2)
    return None

def norm(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

def toks(s):
    stop = {'the', 'and', 'of', 'pokemon', 'tcg', 'set', 'expansion'}
    return {t for t in norm(s).split() if t not in stop}

# ---------- rates ----------
def rates():
    d = get('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CZK') or {}
    return d.get('rates', {}).get('CZK', 25.0)

# ---------- sealed products ----------
def classify(x):
    """product of one set in the Cardmarket catalogue -> kind used in the app; None = not something with packs of this set"""
    n, c = x['name'], x['categoryName']
    if re.search(r"\bempty\b|\bcase\b|\bdisplay$|combo|\bset of\b|us version|pokémon center version|\((3|5|6|10|18) |fun pack|sampling|dollar tree|sam's club|costco|\d-pack mini tin|mini tin bundle|build & battle|jumbo|\bcoin\b", n, re.I): return None
    n = re.sub(r'\s*[\[(][^\])]*[\])]$', '', n)
    if re.search(r'Elite Trainer Box( Plus)?$', n): return 'pcetb' if 'Pokémon Center' in n else 'etb'
    if c == 'Pokémon Display': return 'box' if n.endswith('Booster Box') else 'bundle' if n.endswith('Booster Bundle') else None
    if c == 'Pokémon Booster': return None if 'Classic Collection' in n else 'sleeved' if n.endswith('Sleeved Booster') else 'pack' if n.endswith(' Booster') else None
    if c == 'Pokémon Blisters': return 'blister3' if re.search(r'3-Pack', n) else 'checklane' if re.search(r'Checklane|1-Pack', n) else 'collection' if n.endswith('Collection') else None
    if c == 'Pokémon Tins': return 'minitin' if n.endswith('Mini Tin') else 'tin' if n.endswith('Tin') else None
    if c == 'Pokémon Box Set':
        if re.search(r'Ultra[- ]Premium Collection$', n): return 'upc'
        if re.search(r'Premium (\w+ ){0,2}Collection$', n): return 'premium'
        return 'collection' if re.search(r'(Collection|\b(ex|EX|GX|V|VMAX|VSTAR|Surprise) Box)$', n) else None
    return None

def median(v):
    v = sorted(v); n = len(v)
    return None if not n else (v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2)

def expansions():
    """set id -> number of its expansion on Cardmarket"""
    out = {}
    with tarfile.open(fileobj=io.BytesIO(get(DB, raw=True)), mode='r:gz') as t:
        for m in t:
            p = m.name.split('/')[1:]
            if not (m.isfile() and len(p) == 3 and p[0] == 'data' and p[2].endswith('.ts')): continue
            s = t.extractfile(m).read().decode('utf-8', 'replace')
            i = re.search(r'^\s*[\'"]?id[\'"]?:\s*[\'"]([^\'"]+)', s, re.M); c = re.search(r'cardmarket:\s*(\d+)', s)
            if i and c: out[i.group(1)] = int(c.group(1))
    return out

def build_sealed(tsets, eur_czk):
    X = expansions(); N = (get(NONS) or {}).get('products', []); G = {g['idProduct']: g for g in (get(GUIDE) or {}).get('priceGuides', [])}
    if len(N) < 4000 or len(G) < 30000: raise SystemExit('ceník Cardmarketu je podezřele malý, nic neměním')
    by, name = {}, {}
    for x in N: by.setdefault(x['idExpansion'], []).append(x); name[norm(x['name'])] = x['idExpansion']
    out = {}
    for s in tsets:
        if s['id'] in CHILD: continue
        e = X.get(s['id']) or name.get(norm(s['name'] + ' Booster')) or name.get(norm(s['name'] + ' Booster Box')); buckets = {}
        for x in by.get(e, []):
            k = classify(x); v = k and fair(G.get(x['idProduct']))
            if v: buckets.setdefault(k, []).append(v)
        entry = {}
        for k, l in buckets.items():
            l = sorted(l); v = median([y for y in l if y <= l[0] * 3])
            if v > 0.5: entry[k] = {'eur': round(v, 2), 'czk': int(round(v * eur_czk / 10.0) * 10), 'n': len(l)}
        if 'sleeved' in entry and 'pack' in entry and not 0.7 <= entry['sleeved']['eur'] / entry['pack']['eur'] <= 2: del entry['sleeved']  # one odd sale
        if entry: out[s['id']] = entry
    print('sealed:', len(out), 'of', sum(1 for s in tsets if s['id'] not in CHILD), file=sys.stderr)
    return out

# ---------- cards ----------
def card(cid):
    d = get(f'{TCGDEX}/cards/{cid}')
    if not d: return None
    cm = (d.get('pricing') or {}).get('cardmarket') or {}
    e = fair(cm)
    return {'id': cid, 'n': d.get('name'), 'img': d.get('image'), 'r': d.get('rarity'), 'l': d.get('localId'),
            'e': e, 'e7': cm.get('avg7') or cm.get('avg7-holo'), 'e30': cm.get('avg30') or cm.get('avg30-holo')}

def set_cards(sid):
    ids = set()
    for r in CHASE:
        l = get(f'{TCGDEX}/cards?set.id=eq:{sid}&rarity=eq:{urllib.request.quote(r)}') or []
        ids.update(c['id'] for c in l if isinstance(c, dict))
    for c in SUBSETS.get(sid, []):
        d = get(f'{TCGDEX}/sets/{c}') or {}
        ids.update(x['id'] for x in d.get('cards', [])[:40])
    return list(ids)[:60]

# ---------- news ----------
def news():
    items = []
    def rss(url, src, limit):
        b = get(url, raw=True)
        if not b: return
        try: root = ET.fromstring(b)
        except Exception: return
        for it in root.iter('item'):
            t = html.unescape((it.findtext('title') or '').strip())
            link = (it.findtext('link') or '').strip()
            pd = it.findtext('pubDate') or ''
            if not t or not link: continue
            s = src
            if src == 'google':
                m = re.match(r'^(.*) - ([^-]+)$', t)
                if m: t, s = m.group(1).strip(), m.group(2).strip()
            try: ts = int(dt.datetime.strptime(pd[:25].strip(), '%a, %d %b %Y %H:%M:%S').timestamp())
            except Exception: ts = 0
            if src == 'PokeBeach' and (re.search(r'\(post\)|\?$', t) or not re.search(r'!$|reveal|releas|announc|leak|first look|set list|preorder|exclusive|officially', t, re.I)): continue
            items.append({'t': t, 'u': link, 's': s, 'ts': ts})
            if sum(1 for x in items if x.get('_src', src) == src) >= limit: break
    rss('https://www.pokebeach.com/forums/forums/-/index.rss', 'PokeBeach', 12)
    rss('https://news.google.com/rss/search?q=Pok%C3%A9mon+karty&hl=cs&gl=CZ&ceid=CZ:cs', 'google', 8)
    rss('https://news.google.com/rss/search?q=Pok%C3%A9mon+TCG+cards&hl=en-US&gl=US&ceid=US:en', 'google', 10)
    seen, out = set(), []
    for x in sorted(items, key=lambda x: -x['ts']):
        k = norm(x['t'])[:60]
        if k in seen: continue
        seen.add(k); out.append(x)
    return out[:24]

def main():
    eur_czk = rates()
    sets = get(f'{TCGDEX}/sets?sort:field=releaseDate&sort:order=DESC') or []
    sets = [s for s in sets if not POCKET.match(s['id'])]
    info = {}
    def det(s):
        d = get(f"{TCGDEX}/sets/{s['id']}") or {}
        return s['id'], d.get('releaseDate'), (d.get('serie') or {}).get('name')
    with ThreadPoolExecutor(10) as ex:
        for sid, rd, ser in ex.map(det, sets): info[sid] = (rd, ser)
    for s in sets: s['releaseDate'], s['serie'] = info.get(s['id'], (None, None))
    sets.sort(key=lambda s: s.get('releaseDate') or '', reverse=True)
    sealed = build_sealed(sets, eur_czk)
    today = dt.date.today().isoformat()
    main_sets = [s for s in sets if s['id'] not in CHILD and not SKIP_SET.search(s['name']) and (s.get('releaseDate') or '') <= today][:12]
    upcoming = [{'id': s['id'], 'name': s['name'], 'date': s['releaseDate'], 'logo': s.get('logo')} for s in sets if (s.get('releaseDate') or '') > today]
    groups = (get('https://tcgcsv.com/tcgplayer/3/groups') or {}).get('results', [])
    known = {norm(s['name']) for s in sets}
    for g in groups:
        d = (g.get('publishedOn') or '')[:10]
        nm = re.sub(r'^[A-Z]{1,4}\d+[a-z]?\s*:\s*', '', g['name'])
        if d > today and re.match(r'^(ME|SV|SWSH)\d', g['name']) and norm(nm) not in known:
            upcoming.append({'id': None, 'name': nm, 'date': d, 'logo': None})
    upcoming.sort(key=lambda x: x['date'])
    with ThreadPoolExecutor(6) as ex:
        id_lists = list(ex.map(lambda s: set_cards(s['id']), main_sets))
    all_ids = sorted({i for l in id_lists for i in l})
    with ThreadPoolExecutor(12) as ex:
        cards = {c['id']: c for c in ex.map(card, all_ids) if c}
    live_sets = []
    for s, ids in zip(main_sets, id_lists):
        top = sorted([cards[i] for i in ids if i in cards and cards[i]['e']], key=lambda c: -c['e'])[:10]
        if not top: continue
        se = sealed.get(s['id'], {})
        live_sets.append({'id': s['id'], 'name': s['name'], 'logo': s.get('logo'), 'date': s.get('releaseDate'), 'total': (s.get('cardCount') or {}).get('total'),
                          'top': top, 'sum10': round(sum(c['e'] for c in top), 2), 'sealed': {k: v['czk'] for k, v in se.items()}})
    pool = [c for c in cards.values() if c['e'] and c['e7'] and c['e30'] and c['e30'] >= 15]
    for c in pool: c['ch'] = round((c['e7'] - c['e30']) / c['e30'] * 100, 1)
    up = sorted([c for c in pool if c['ch'] > 3], key=lambda c: -c['ch'])[:8]
    down = sorted([c for c in pool if c['ch'] < -3], key=lambda c: c['ch'])[:8]
    top_all = sorted([c for c in cards.values() if c['e']], key=lambda c: -c['e'])[:12]
    setname = {s['id']: s['name'] for s in sets}
    for c in cards.values(): c['s'] = setname.get(c['id'].rsplit('-', 1)[0], '')
    packs = {'pack': 1, 'sleeved': 1, 'blister3': 3, 'bundle': 6, 'etb': 9, 'pcetb': 11, 'box': 36}
    ppp = []
    for s in live_sets:
        for k in ('box', 'bundle', 'etb', 'pack'):
            if k in s['sealed']:
                ppp.append({'id': s['id'], 'name': s['name'], 'via': k, 'czk': round(s['sealed'][k] / packs[k])}); break
    live = {'t': int(time.time()), 'eurCzk': eur_czk, 'sets': live_sets, 'top': top_all, 'up': up, 'down': down,
            'perPack': sorted(ppp, key=lambda x: x['czk']), 'upcoming': upcoming[:8], 'news': news()}
    json.dump({'t': int(time.time()), 'sets': sealed}, open('data/sealed.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump(live, open('data/live.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print('sealed sets', len(sealed), 'live sets', len(live_sets), 'cards', len(cards), 'news', len(live['news']), 'upcoming', len(live['upcoming']))

if __name__ == '__main__':
    main()
