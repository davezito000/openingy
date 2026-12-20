#!/usr/bin/env python3
"""Denní data pro Deník openingů: ceny sealed produktů (TCGplayer přes tcgcsv.com),
nejdražší karty a pohyby cen (TCGdex / Cardmarket), novinky (PokeBeach, Google News).
Výstup: data/sealed.json a data/live.json. Spouští GitHub Action jednou denně."""
import json, re, subprocess, sys, time, unicodedata, html, datetime as dt
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from xml.etree import ElementTree as ET
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_prices import fair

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
            with urllib.request.urlopen(req, timeout=40) as r:
                b = r.read()
        except Exception:
            try:
                b = subprocess.run(['curl', '-s', '-L', '-m', '40', '-A', UA, url], capture_output=True, check=True).stdout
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
    d = get('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CZK,USD') or {}
    eur_czk = d.get('rates', {}).get('CZK', 25.0); eur_usd = d.get('rates', {}).get('USD', 1.08)
    return eur_czk, eur_czk / eur_usd

# ---------- sealed products ----------
ALIAS = {'base1': 'Base Set', 'sm1': 'SM Base Set', 'xy1': 'XY Base Set', 'sv01': 'SV01: Scarlet & Violet Base Set', 'swsh1': 'SWSH01: Sword & Shield Base Set',
         'bw1': 'Black and White', 'dp1': 'Diamond and Pearl', 'me01': 'ME01: Mega Evolution', 'hgss1': 'HeartGold SoulSilver', 'pl1': 'Platinum'}
SERIES_WORDS = {'scarlet', 'violet', 'sword', 'shield', 'sun', 'moon', 'xy', 'black', 'white', 'mega', 'evolution', 'sv', 'swsh', 'sm', 'bw', 'me', 'diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver', 'ex', 'set', 'unlimited'}

def classify(name):
    n = name.lower()
    if re.search(r'carton|\bcase\b|\bdisplay\b', n): return None
    if re.search(r'code card|\bcase\b|set of|\[set|bundle of|display(?! box)|sam\'s club|costco|walmart|target|half booster box|\bjumbo\b|sticker|binder|poster|figure|stacking|deck|tech sticker|art bundle|build & battle|prerelease|blister exclusives|international version\)\s*$', n):
        # keep normal tins (international version) – only drop when explicitly multi/retail variants
        if 'tin' in n and 'case' not in n and 'set of' not in n and 'display' not in n and 'code card' not in n and 'mini tin 4-pack' not in n: pass
        else: return None
    if 'pokemon center' in n and 'elite trainer box' in n: return 'pcetb'
    if 'elite trainer box' in n: return 'etb'
    if re.search(r'(enhanced )?booster box', n) and 'collection' not in n: return 'box'
    if 'booster bundle' in n: return 'bundle'
    if 'sleeved booster' in n: return 'sleeved'
    if re.search(r'3[- ]pack blister|three booster|3 booster blister', n): return 'blister3'
    if re.search(r'checklane|1[- ]pack blister|single pack blister', n): return 'checklane'
    if 'mini tin' in n: return 'minitin'
    if re.search(r'ultra[- ]premium collection', n): return 'upc'
    if 'premium collection' in n: return 'premium'
    if re.search(r'\btin\b', n): return 'tin'
    if re.search(r'booster pack\b', n) and 'collection' not in n and 'art' not in n: return 'pack'
    if re.search(r'collection|\bex box\b|\bv box\b|box\b', n): return 'collection'
    return None

def median(v):
    v = sorted(v); n = len(v)
    return None if not n else (v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2)

def build_sealed(tsets, usd_czk):
    groups = (get('https://tcgcsv.com/tcgplayer/3/groups') or {}).get('results', [])
    by_name = []
    for g in groups:
        base = re.sub(r'^[A-Z]{1,4}\d*[a-z]?(\.\d)?\s*[:\-–]\s*', '', g['name'])
        by_name.append((g, toks(base), g['name']))
    out, used = {}, {}
    gname = {g['name']: g for g in groups}
    for s in tsets:
        if s['id'] in CHILD: continue
        if s['id'] in ALIAS:
            g = gname.get(ALIAS[s['id']])
            if g: used.setdefault(g['groupId'], []).append(s['id'])
            continue
        a = toks(s['name'])
        if not a: continue
        best, bs = None, (9, 99)
        allow = toks(s.get('serie') or '') | {'base', 'set', 'expansion', 'unlimited'}
        for g, b, full in by_name:
            if re.search(r'classic collection|trainer gallery|galarian gallery|shiny vault|radiant collection|promo|code card|deck|jumbo|league', full, re.I) and not re.search(r'classic collection|trainer gallery|galarian gallery|shiny vault|radiant collection|promo', s['name'], re.I):
                continue
            if not a <= b: continue
            key = (len(b - a - allow), 0 if b == a else 1, len(b))
            if key < bs: bs, best = key, g
        if best is not None and bs[0] == 0:
            used.setdefault(best['groupId'], []).append(s['id'])
    if '-v' in sys.argv:
        gn = {g['groupId']: g['name'] for g in groups}
        for gid, l in used.items(): print(f"  {', '.join(l):18} <- {gn[gid]}", file=sys.stderr)
    print('sealed: matched', sum(len(v) for v in used.values()), 'of', sum(1 for s in tsets if s['id'] not in CHILD), file=sys.stderr)
    def fetch(gid):
        p = get(f'https://tcgcsv.com/tcgplayer/3/{gid}/products'); r = get(f'https://tcgcsv.com/tcgplayer/3/{gid}/prices')
        return gid, (p or {}).get('results', []), (r or {}).get('results', [])
    with ThreadPoolExecutor(8) as ex:
        res = list(ex.map(fetch, list(used)))
    cards_us = {}
    for gid, prods, prices in res:
        pm = {}
        for x in prices:
            if x.get('marketPrice') or x.get('midPrice'):
                pm.setdefault(x['productId'], x.get('marketPrice') or x.get('midPrice'))
        buckets = {}
        for p in prods:
            if any(e.get('name') == 'Number' for e in p.get('extendedData', [])): continue
            k = classify(p['name'])
            if not k or p['productId'] not in pm: continue
            buckets.setdefault(k, []).append((pm[p['productId']], p['name']))
        if not buckets: continue
        entry = {}
        for k, l in buckets.items():
            vals = sorted(x[0] for x in l); vals = [v for v in vals if v <= vals[0] * 3]  # drop cases/cartons that slipped through
            usd = median(vals)
            if usd and usd > 0.5:
                entry[k] = {'usd': round(usd, 2), 'czk': int(round(usd * usd_czk / 10.0) * 10), 'n': len(l)}
        for sid in used[gid]:
            out[sid] = entry
    return out

# ---------- cards ----------
def card(cid):
    d = get(f'{TCGDEX}/cards/{cid}')
    if not d: return None
    cm = (d.get('pricing') or {}).get('cardmarket') or {}
    tp = (d.get('pricing') or {}).get('tcgplayer') or {}
    usd = None
    for k, v in tp.items():
        if isinstance(v, dict) and v.get('marketPrice'):
            usd = max(usd or 0, v['marketPrice'])
    e = fair(cm)
    return {'id': cid, 'n': d.get('name'), 'img': d.get('image'), 'r': d.get('rarity'), 'l': d.get('localId'),
            'e': e, 'e7': cm.get('avg7') or cm.get('avg7-holo'), 'e30': cm.get('avg30') or cm.get('avg30-holo'), 'usd': usd}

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
    eur_czk, usd_czk = rates()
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
    sealed = build_sealed(sets, usd_czk)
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
    both = [c for c in cards.values() if c['e'] and c['usd'] and c['e'] >= 10]
    for c in both: c['eu_czk'] = round(c['e'] * eur_czk); c['us_czk'] = round(c['usd'] * usd_czk); c['diff'] = round((c['eu_czk'] - c['us_czk']) / c['us_czk'] * 100)
    cheaper_eu = sorted([c for c in both if c['diff'] < -10], key=lambda c: c['diff'])[:8]
    cheaper_us = sorted([c for c in both if c['diff'] > 10], key=lambda c: -c['diff'])[:8]
    top_all = sorted([c for c in cards.values() if c['e']], key=lambda c: -c['e'])[:12]
    setname = {s['id']: s['name'] for s in sets}
    for c in cards.values(): c['s'] = setname.get(c['id'].rsplit('-', 1)[0], '')
    packs = {'pack': 1, 'sleeved': 1, 'blister3': 3, 'bundle': 6, 'etb': 9, 'pcetb': 11, 'box': 36}
    ppp = []
    for s in live_sets:
        for k in ('box', 'bundle', 'etb', 'pack'):
            if k in s['sealed']:
                ppp.append({'id': s['id'], 'name': s['name'], 'via': k, 'czk': round(s['sealed'][k] / packs[k])}); break
    live = {'t': int(time.time()), 'eurCzk': eur_czk, 'usdCzk': usd_czk, 'sets': live_sets, 'top': top_all, 'up': up, 'down': down,
            'cheaperEU': cheaper_eu, 'cheaperUS': cheaper_us, 'perPack': sorted(ppp, key=lambda x: x['czk']), 'upcoming': upcoming[:8], 'news': news()}
    json.dump({'t': int(time.time()), 'usdCzk': usd_czk, 'sets': sealed}, open('data/sealed.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump(live, open('data/live.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print('sealed sets', len(sealed), 'live sets', len(live_sets), 'cards', len(cards), 'news', len(live['news']), 'upcoming', len(live['upcoming']))

if __name__ == '__main__':
    main()
