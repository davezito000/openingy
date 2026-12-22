#!/usr/bin/env python3
"""Asijské karty pro hledání, skener a openingy: data/ja.json, data/ko.json, data/zh.json.

Zdroje: TCGdex (japonské id – podle nich jsou i ceny z Cardmarketu) a type-null/PTCG-database (MIT) s údaji
z oficiálních japonských, korejských a tchajwanských stránek, kde jsou i sady, které v TCGdexu chybí.

sady  {id: [název, počet v sadě, pořadí (vyšší = novější), éra, 1 = boostery, 1 = má ceny v TCGdexu, anglický název]}
karty [[id, číslo, jméno, obrázek, číslo v Pokédexu, rarita, id anglické karty, id japonské karty]]
      (anglické id a u karet s ~ japonskou se stejným obrázkem doplní match_en.py)
Stejný tisk má ve všech jazycích stejné id ("SV8a-001"); karta, která je v jazyce jiná než japonská se stejným číslem,
má na konci ~ko / ~zh."""
import collections, glob, json, os, re, shutil, subprocess, sys, tempfile, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get, UA

REPO = 'https://github.com/type-null/PTCG-database.git'
ERAS = ['Starší', 'Black & White', 'XY', 'Sun & Moon', 'Sword & Shield', 'Scarlet & Violet', 'MEGA']
EN = {
 'M6a':'30th Celebration','M6':'Storm Emeralda','M5':'Abyss Eye','M4':'Ninja Spinner','M3':'Munikis Zero','M2a':'Mega Dream ex','M2':'Inferno X','M1L':'Mega Brave','M1S':'Mega Symphonia','MC':'Start Deck 100','M-P':'Mega promo',
 'SV11B':'Black Bolt','SV11W':'White Flare','SV10':'Glory of Team Rocket','SV9a':'Heat Wave Arena','SV9':'Battle Partners','SV8a':'Terastal Festival ex','SV8':'Super Electric Breaker','SV7a':'Paradise Dragona','SV7':'Stellar Miracle','SV6a':'Night Wanderer','SV6':'Mask of Change','SV5a':'Crimson Haze','SV5K':'Wild Force','SV5M':'Cyber Judge','SV4a':'Shiny Treasure ex','SV4K':'Ancient Roar','SV4M':'Future Flash','SV3a':'Raging Surf','SV3':'Ruler of the Black Flame','SV2a':'Pokémon Card 151','SV2P':'Snow Hazard','SV2D':'Clay Burst','SV1a':'Triplet Beat','SV1S':'Scarlet ex','SV1V':'Violet ex','SV-P':'Scarlet & Violet promo',
 'S12a':'VSTAR Universe','S12':'Paradigm Trigger','S11a':'Incandescent Arcana','S11':'Lost Abyss','S10b':'Pokémon GO','S10a':'Dark Phantasma','S10D':'Time Gazer','S10P':'Space Juggler','S9a':'Battle Region','S9':'Star Birth','S8b':'VMAX Climax','S8a':'25th Anniversary Collection','S8a-P':'25th Anniversary promo','S8':'Fusion Arts','S7R':'Blue Sky Stream','S7D':'Skyscraping Perfection','S6a':'Eevee Heroes','S6H':'Silver Lance','S6K':'Jet-Black Spirit','S5a':'Matchless Fighters','S5I':'Single Strike Master','S5R':'Rapid Strike Master','S4a':'Shiny Star V','S4':'Amazing Volt Tackle','S3a':'Legendary Heartbeat','S3':'Infinity Zone','S2a':'Explosive Walker','S2':'Rebellion Crash','S1a':'VMAX Rising','S1W':'Sword','S1H':'Shield','S-P':'Sword & Shield promo',
 'SM12a':'Tag All Stars','SM12':'Alter Genesis','SM11b':'Dream League','SM11a':'Remix Bout','SM11':'Miracle Twin','SM10b':'Sky Legend','SM10a':'GG End','SM10':'Double Blaze','SM9b':'Full Metal Wall','SM9a':'Night Unison','SM9':'Tag Bolt','SM8b':'GX Ultra Shiny','SM8a':'Dark Order','SM8':'Super-Burst Impact','SM7b':'Fairy Rise','SM7a':'Thunderclap Spark','SM7':'Sky-Splitting Charisma','SM6b':'Champion Road','SM6a':'Dragon Storm','SM6':'Forbidden Light','SM5p':'Ultra Force','SM5S':'Ultra Sun','SM5M':'Ultra Moon','SM4p':'GX Battle Boost','SM4S':'Awakened Heroes','SM4A':'Ultradimensional Beasts','SM3p':'Shining Legends','SM3N':'Darkness that Consumes Light','SM3H':'To Have Seen the Battle Rainbow','SM2p':'Facing a New Trial','SM2L':'Alolan Moonlight','SM2K':'Islands Await You','SM1p':'Sun & Moon','SM1M':'Collection Moon','SM1S':'Collection Sun','XY':'The Best of XY',
 'CP6':'20th Anniversary (Evolutions)','CP5':'Mythical & Legendary Dream Holo','CP4':'Premium Champion Pack','CP3':'PokéKyun Collection','CP2':'Legendary Shine','CP1':'Double Crisis','XY11-Bb':'Fever-Burst Fighter','XY11-Br':'Cruel Traitor','XY10-B':'Awakening Psychic King','XY9-B':'Rage of the Broken Heavens','XY8-Bb':'Blue Shock','XY8-Br':'Red Flash','XY7-B':'Bandit Ring','XY6-B':'Emerald Break','XY5-Bg':'Gaia Volcano','XY5-Bt':'Tidal Storm','XY4':'Phantom Gate','XY3':'Rising Fist','XY2':'Wild Blaze','XY1-Bx':'Collection X','XY1-By':'Collection Y',
 'BW10-B':'EX Battle Boost','BW9-B':'Megalo Cannon','BW8-Brn':'Thunder Knuckle','BW8a':'Spiral Force','BW7-B':'Plasma Gale','BW6-Bc':'Cold Flare','BW6-Bf':'Freeze Bolt','BW5-Brn':'Dragon Blade','BW5-Brz':'Dragon Blast','BW4-B':'Dark Rush','BW3-Bh':'Hail Blizzard','BW3-Bp':'Psycho Drive','BW2-B':'Red Collection','BW1-Bb':'Black Collection','BW1-Bw':'White Collection','DS':'Dragon Selection','SC':'Shiny Collection',
 'PMCG1':'Expansion Pack (Base)','PMCG2':'Jungle','PMCG3':'Mystery of the Fossils','PMCG4':'Team Rocket','PMCG5':"Leaders' Stadium",'PMCG6':'Challenge from the Darkness','neo1':'Gold, Silver, to a New World','neo2':'Crossing the Ruins','neo3':'Awakening Legends','neo4':'Darkness, and to Light','VS1':'Pokémon VS','web1':'Pokémon Web','E1':'Base Expansion','E2':'The Town on No Map','E3':'Wind from the Sea','E4':'Split Earth','E5':'Mysterious Mountains','ADV1':'Expansion Pack (ADV)',
 'PCG1':'Flight of Legends','PCG2':'Clash of the Blue Sky','PCG3':'Rocket Gang Strikes Back','PCG4':'Golden Sky, Silvery Ocean','PCG5':'Mirage Forest','PCG6':'Holon Research Tower','PCG7':'Holon Phantom','PCG8':'Miracle Crystal','PCG9':'Offense and Defense of the Furthest Ends',
}
RAR = {'rare_c_c':'C','rare_c':'C','rare_c2':'C','rare_u_c':'U','rare_u':'U','rare_u2':'U','rare_r_c':'R','rare_r':'R','rare_rr':'RR','rare_s':'RRR','rare_sr_c':'SR','rare_ar':'AR','rare_sar':'SAR','rare_s_2':'S','rare_ssr':'SSR',
       'rare_ur_c':'UR','rare_hr':'HR','rare_chr':'CHR','rare_csr':'CSR','rare_tr':'TR','rare_ma':'MA','rare_MUR':'MUR','hikaru':'K','prismstar':'PR','rare_ss':'SR','(빛)':'K','H':'H'}
SAME = {'BW8-Brf':'BW8a'}  # database code -> TCGdex code of the same set
TC = {'SV1s':'SV1S','SV1v':'SV1V','SV2p':'SV2P','SV2d':'SV2D','SV2a F':'SV2a','SV3 F':'SV3','SV9aF':'SV9a','SV11BF':'SV11B','SVP1 F':'SVP1','sval':'SVAL','svam':'SVAM','svaw':'SVAW','svb':'SVB','AS6Dout':'AS6D'}
BOOST = re.compile(r'拡張パック|ハイクラスパック|コンセプトパック|확장팩|하이클래스\s*팩|擴充包')
DECK = re.compile(r'デッキ|セット|牌組|덱|세트')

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

def quoted(s):
    """「テラスタルフェスex」 out of 'ハイクラスパック「テラスタルフェスex」'"""
    s = re.sub(r'\s+', ' ', s or '').strip()
    m = re.search(r'[「『]([^」』]+)[」』]\s*(SET [AB])?', s)
    if m: return (m.group(1) + (' ' + m.group(2) if m.group(2) else '')).strip()
    return re.sub(r'^(ポケモンカードゲーム|포켓몬 카드 게임|소드\s*&\s*실드|썬&문|스칼렛&바이올렛|MEGA|BW|XY|DP)\s*', '', s) or s

def fetch_db():
    d = os.environ.get('PTCG_DB')
    if d: return d, None
    t = tempfile.mkdtemp()
    subprocess.run(['git', 'clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', REPO, t + '/r'], check=True)
    subprocess.run(['git', '-C', t + '/r', 'sparse-checkout', 'set', 'data_jp', 'data_ko', 'data_tc'], check=True)
    return t + '/r', t

def read(db, lang):
    """{set code: [card…]} in number order, one card per number"""
    out = {}
    for d in glob.glob(f'{db}/data_{lang}/*/'):
        code = os.path.basename(d.rstrip('/')); cs = []
        if code in ('no_set', 'none', 'SM-XY'): continue
        for f in sorted(glob.glob(d + '*.json')):  # a fixed order: with equal keys the same card has to win every day
            c = json.load(open(f)); n = str(c.get('number') or '')
            if not n or 'noimage' in (c.get('img') or ''): continue
            key = int(c.get('jp_id') or 0) or int(re.sub(r'\D', '', c.get('ko_id') or '') or 0) or int(re.sub(r'\D', '', c['url'].rstrip('/').rsplit('/', 1)[1]) or 0)
            cs.append((key, n, c))
        cs.sort(key=lambda x: x[0]); seen, keep = set(), []
        for k, n, c in cs:
            if n in seen: continue
            seen.add(n); c['_k'] = k; keep.append(c)
        if keep: out[code] = keep
    return out

def img_code(lang, c):
    u = c.get('img') or ''
    if lang == 'jp':
        m = re.search(r'card_images/large/(.+)\.jpg$', u); return 'p:' + m.group(1) if m else ''
    if lang == 'ko':
        m = re.search(r'wmimages/(.+)\.(?:png|jpg|webp)$', u); return 'k:' + m.group(1) if m else ''
    m = re.search(r'card-img/tw0*(\d+)\.png$', u); return 'z:' + m.group(1) if m else ''

def dexno(c):
    try: return int(c.get('pokedex_number') or 0)
    except ValueError: return 0

def same_author(a, b):
    f = lambda c: re.sub(r'[^a-z0-9ぁ-鿿]', '', ('+'.join(c['author']) if isinstance(c.get('author'), list) else c.get('author') or '').lower()).lstrip('0')
    x, y = f(a), f(b)
    return None if not x or not y else x == y

def rarity(c):
    r = c.get('rarity') or ''
    r = RAR.get(r, r)
    return r if re.fullmatch(r'[A-Z]{1,4}', r) else ''

def official(cs):
    n = collections.Counter(int(c['set_total']) for c in cs if re.fullmatch(r'\d+', str(c.get('set_total') or '')))
    return n.most_common(1)[0][0] if n else 0

def set_name(cs):
    full = collections.Counter((c.get('set_full_name') or ((c.get('sources') or [{}])[0].get('name')) or '') for c in cs if c.get('set_full_name') or c.get('sources'))
    # promos and decks share cards from many products: the product with a pack name wins
    names = [n for n, _ in full.most_common()]
    pick = next((n for n in names[:3] if BOOST.search(n)), names[0] if names else '')
    return pick

def booster(full, n): return 1 if BOOST.search(full) and not re.search(r'セットex|30枚|牌組|덱 세트|확장팩 세트', full) and n >= 20 else 0

TAIL = re.compile(r'\s*(VMAX|VSTAR|V-UNION|V|GX|EX|ex|BREAK|LV\.X|δ|☆|◇|[XY])+$')
def fill_dex(cards, col):
    """old and brand new cards come without a Pokédex number: take it from the name ("カスミのヒトデマン" ends with the species)"""
    sp = {}
    for i, r in enumerate(json.load(open('data/names.json')), 1):
        for x in (r[col] or '').split('|'):
            if len(x) >= 2: sp.setdefault(x, i)
    for c in cards:
        if c[4] or 'エネルギー' in c[2]: continue
        n = TAIL.sub('', c[2].strip())
        n = re.sub(r'[\s　]', '', n)
        for k in range(0, len(n) - 1):
            if n[k:] in sp: c[4] = sp[n[k:]]; break

def fix_dex(src, col):
    """a few local pages have the Pokédex numbers shifted by one card (tw SV6, ko BW9): the printed name decides"""
    sp, n = {}, 0; nf = lambda s: re.sub(r'\s', '', unicodedata.normalize('NFKC', s))
    for i, r in enumerate(json.load(open('data/names.json')), 1):
        for x in (r[col] or '').split('|'):
            if len(x) >= 2: sp.setdefault(nf(x), i)
    for cs in src.values():
        for c in cs:
            d = dexno(c); nm = c.get('name') or ''
            if not d or re.search('[&＆]', nm): continue
            t = nf(TAIL.sub('', re.sub(r'플라스마단$', '', nm.strip()).strip())); t = t if t in sp else nf(nm)
            hit = next((sp[t[k:]] for k in range(0, len(t) - 1) if t[k:] in sp), None)
            if hit and hit != d: c['pokedex_number'] = hit; n += 1
    print('  opravená čísla Pokédexu', n)

def write(path, sets, cards):
    fill_dex(cards, 5 if 'ja' in path else 6 if 'ko' in path else 7)
    json.dump({'sets': sets, 'cards': cards}, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(path, 'sad', len(sets), 'karet', len(cards), 's obrázkem', sum(1 for c in cards if c[3]))

def prev_en(path):
    try: return {c[0]: c[6] for c in json.load(open(path))['cards'] if len(c) > 6 and c[6]}
    except Exception: return {}

def prev_img():
    try: return {c[0]: c[3] for c in json.load(open('data/ja.json'))['cards'] if len(c) > 3 and c[3] not in ('', '?')}
    except Exception: return {}

def main():
    cards = get('https://api.tcgdex.net/v2/ja/cards') or []
    tsets = get('https://api.tcgdex.net/v2/ja/sets') or []
    zht = get('https://api.tcgdex.net/v2/zh-tw/cards') or []
    if len(cards) < 10000:
        print('TCGdex nevrátil japonské karty, nechávám staré soubory'); return
    db, tmp = fetch_db()
    try: jp, ko, tc = read(db, 'jp'), read(db, 'ko'), read(db, 'tc')
    finally:
        if tmp: shutil.rmtree(tmp, ignore_errors=True)
    fix_dex(jp, 5); fix_dex(ko, 6); fix_dex(tc, 7)
    if len(jp) < 100 or len(ko) < 100 or len(tc) < 50:
        print('databáze asijských karet je neúplná, nechávám staré soubory'); return
    jp = {SAME.get(k, k): v for k, v in jp.items()}
    med = lambda cs: cs[len(cs) // 2]['_k']
    mark = [med(jp[x]) - 60 for x in ('BW1-Bb', 'XY1-Bx', 'SM1S', 'S1W', 'SV1S', 'M1L')]
    byd = {(s, c['number']): c for s, cs in jp.items() for c in cs}
    joff = {s: official(cs) for s, cs in jp.items()}
    J_ERA = lambda k: sum(k >= m for m in mark)

    # the Japanese pages leave some rarities out, the Korean ones have them for the same print
    krar = {}
    for s, cs in ko.items():
        for c in cs:
            r = rarity(c); d = byd.get((s, c['number']))
            if r and d and dexno(d) == dexno(c): krar[f"{s}-{c['number']}"] = r
    def rar(i, c, off):
        r = (rarity(c) if c else '') or krar.get(i, ''); n = i.rsplit('-', 1)[1].split('~')[0]
        return r or ('SR' if off and n.isdigit() and int(n) > off else '')

    # ---------------- Japanese ----------------
    old, en, rows, todo = prev_img(), prev_en('data/ja.json'), [], []
    for c in cards:
        sid, l = c['id'].rsplit('-', 1); l = c.get('localId') or l; d = byd.get((sid, l)); img = ''
        if c.get('image'):
            m = re.match(r'https://assets\.tcgdex\.net/ja/([^/]+)/', c['image']); img = 't:' + (m.group(1) if m else 'SV')
        elif old.get(c['id'], '')[:2] == 's:': img = old[c['id']]
        elif d: img = img_code('jp', d)
        elif scrydex_code(sid, l): todo.append((len(rows), scrydex_code(sid, l)))
        rows.append([c['id'], l, c['name'], img, dexno(d) if d else 0, rar(c['id'], d, joff.get(sid, 0)), en.get(c['id'], '')])
    with ThreadPoolExecutor(16) as ex:
        for (i, code), ok in zip(todo, ex.map(lambda t: head_ok(t[1]), todo)):
            if ok: rows[i][3] = 's:' + code
    have = {r[0] for r in rows}; tsid = {r[0].rsplit('-', 1)[0] for r in rows}
    for s, cs in jp.items():
        for c in cs:
            i = f"{s}-{c['number'].replace('-', '')}"
            if i in have: continue
            have.add(i); rows.append([i, c['number'], re.sub(r'\s+', ' ', c['name']).strip(), img_code('jp', c), dexno(c), rar(i, c, joff[s]), en.get(i, '')])
    # rainbow / gold / alternative art cards the official pages do not list (names worked out from the picture)
    for i, (n, d, r, code) in json.load(open(os.path.join(os.path.dirname(__file__), 'asia_extra.json'))).items():
        if i not in have: have.add(i); rows.append([i, i.rsplit('-', 1)[1], n, 's:' + code, d, r, en.get(i, '')])
    used = collections.Counter(r[0].rsplit('-', 1)[0] for r in rows)
    tname = {s['id']: (s['name'], (s.get('cardCount') or {}).get('official') or 0, i) for i, s in enumerate(tsets)}
    rank = {s: i for i, s in enumerate(sorted(jp, key=lambda s: med(jp[s])))}
    jsets = {}
    for s, n in used.items():
        full = set_name(jp[s]) if s in jp else ''
        nm = (tname[s][0] if s in tname and s in tsid else '') or quoted(full) or s
        era = J_ERA(med(jp[s])) if s in jp else 0
        o = era * 100000 + (1000 + rank[s] if s in rank else tname.get(s, (0, 0, 0))[2])
        b = booster(full, n) if s in jp else (1 if n >= 20 else 0)
        if s == 'S8a-P' and 'S8a' in rank: era, o = 4, 401000 + rank['S8a']  # reissued later, its page ids are too new
        jsets[s] = [nm, (tname[s][1] if s in tname and s in tsid else 0) or (official(jp[s]) if s in jp else 0), o, era, b, 1 if s in tsid else 0, EN.get(s, '')]
    write('data/ja.json', jsets, rows)
    jdex = {r[0]: r[4] for r in rows}; jsid = collections.defaultdict(dict); jrar = {r[0]: r[5] for r in rows}
    for r in rows: jsid[r[0].rsplit('-', 1)[0]][r[1]] = r[4]
    low = {s.lower(): s for s in jsets}

    # ---------------- Korean, Chinese ----------------
    def same_set(code, cs):
        """the Japanese set this one was translated from – decided by the Pokémon at every number"""
        if code in jsets: return code
        if code.lower() in low: return low[code.lower()]
        p = re.sub(r'plus$', 'p', code.lower())
        if p in low: return low[p]
        mine = {c['number']: dexno(c) for c in cs if dexno(c)}; best = (0, None)
        if len(mine) < 8: return None
        for s, m in jsid.items():
            com = [n for n in mine if m.get(n)]
            if len(com) >= max(8, len(mine) * 0.7):
                a = sum(mine[n] == m[n] for n in com) / len(com)
                if a > best[0]: best = (a, s)
        return best[1] if best[0] >= 0.85 else None

    species = [None] + json.load(open('data/names.json')); jname = {r[0]: r[2] for r in rows}
    SFX = re.compile(r'(VMAX|VSTAR|V-UNION|V|GX|EX|ex|BREAK)$')
    def build(lang, src, key, path, promo):
        pe, out, sets, seen = prev_en(path), [], {}, set()
        rk = {s: i for i, s in enumerate(sorted(src, key=lambda s: med(src[s])))}; base = {}
        tcgz = {c['id']: c['image'] for c in zht if c.get('image')} if key == 'zh' else {}
        def same_card(c, d, i, mix):
            # is it the Japanese card with this number? Pokémon: same species, trainers: same illustrator
            jd, jc = jdex[i], byd.get(tuple(i.rsplit('-', 1)))
            if d and jd: return d == jd or bool(re.search('[&＆]', c['name']))
            if jc and (c.get('card_type') == 'Pokémon') != (jc.get('card_type') == 'Pokémon'): return False
            if d or jd: return True
            if mix and '에너지' not in c['name']: return False
            return not jc or same_author(c, jc) is not False
        # Korean sets list trainers in the Korean alphabet, so their numbers do not fit the Japanese ones
        mixed = {s for s, cs in src.items() if key == 'ko' and any(not dexno(c) and (s, c['number']) in byd and not dexno(byd[(s, c['number'])]) and same_author(c, byd[(s, c['number'])]) is False for c in cs)}
        for code in sorted(src, key=lambda s: rk[s]):
            cs = src[code]; code2 = TC.get(code, code) if key == 'zh' else code
            sid = same_set(code2, cs) or code2.upper() if key == 'ko' and code2.islower() else same_set(code2, cs) or code2
            full = set_name(cs)
            if sid in jsets: era, b = jsets[sid][3], jsets[sid][4]
            elif key == 'ko':
                y = int(str(cs[0]['_k'])[:4]); era = 0 if y < 2011 else 1 if y < 2014 else 2 if y < 2017 else 3 if y < 2020 else 4 if y < 2023 else 5 if y < 2026 else 6; b = booster(full, len(cs))
            else: era = 3 if re.match(r'A[CS]\d|SM', sid) else 4 if med(cs) < 7560 else 5 if med(cs) < 13900 else 6; b = booster(full, len(cs))
            nm = promo if re.search(r'-P$|PROMO', sid) else quoted(full) or sid
            if sid not in sets: sets[sid] = [nm, official(cs), era * 100000 + 1000 + rk[code], era, b, 0, EN.get(sid, '')]
            for c in cs:
                i = f"{sid}-{c['number'].replace('-', '')}"; d = dexno(c)  # the set id ends at the last dash
                if i not in jdex or not same_card(c, d, i, sid in mixed): i += '~' + key
                if i in seen: continue
                seen.add(i); img = img_code(lang, c)
                u = tcgz.get(f"{sid}-{c['number']}")
                if u: img = 'y:' + u.split('/zh-tw/')[1].split('/')[0]
                out.append([i, c['number'], re.sub(r'\s+', ' ', c['name']).strip(), img, d, rarity(c) or jrar.get(i, '') or rar(i, None, sets[sid][1]), pe.get(i, '')])
        # secret rares the local page does not list, although the set has them: the Japanese print with a local name
        tr = collections.defaultdict(collections.Counter)
        for c in out:
            if '~' not in c[0] and c[0] in jname: tr[jname[c[0]]][c[2]] += 1
        add = 0
        for r in rows:
            s = r[0].rsplit('-', 1)[0]
            if s not in sets or not sets[s][3] or not sets[s][4] or not r[1].isdigit() or not sets[s][1] or int(r[1]) <= sets[s][1] or r[0] in seen or r[0] + '~' + key in seen: continue
            n = tr[r[2]].most_common(1)[0][0] if r[2] in tr else ''
            if not n and r[4]:
                m = SFX.search(r[2]); n = (species[r[4]][6 if key == 'ko' else 7] or '').split('|')[0]; n = n and n + (m.group(1) if m else '')
            seen.add(r[0]); add += 1; out.append([r[0], r[1], n or r[2], r[3], r[4], r[5], pe.get(r[0], '') or r[6]])
        print('  doplněno vzácných karet', add, 'bez místního jména', sum(1 for c in out if re.search('[\u3040-\u30ff]', c[2])))
        if 'S8a-P' in sets and 'S8a' in sets: sets['S8a-P'][2] = sets['S8a'][2]
        for s in sets: sets[s][5] = jsets[s][5] if s in jsets else 0
        write(path, sets, out)
        print('  vlastních tisků (jiné než japonské)', sum(1 for c in out if '~' in c[0]), collections.Counter(c[0].rsplit('-', 1)[0] for c in out if '~' in c[0]).most_common(30))
    build('ko', ko, 'ko', 'data/ko.json', '프로모 카드')
    build('tc', tc, 'zh', 'data/zh.json', '特典卡')

if __name__ == '__main__':
    main()
