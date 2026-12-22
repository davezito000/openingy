"""Názvy útoků a schopností + HP každé karty -> data/moves_<jazyk>.json (skener podle nich pozná kartu, když obrázek zakrývá odlesk nebo tma)

python scripts/build_moves.py [archiv.tar.gz]
Zdroj: tcgdex/cards-database (MIT). Formát: {"m": [názvy], "s": {sada: {číslo karty: [HP, index, index…]}}}
"""
import collections, io, json, os, re, sys, tarfile, urllib.request

DB = 'https://codeload.github.com/tcgdex/cards-database/tar.gz/refs/heads/master'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
LANGS = ['en', 'de', 'fr', 'es', 'it', 'pt']
STR = r'"((?:[^"\\]|\\.)*)"|\'((?:[^\'\\]|\\.)*)\''


def block(s, key):
    """text inside the brackets of `key: [ … ]` on the top level of the card"""
    m = re.search(r'^(?:\t| {2,4})"?' + key + r'"?:\s*\[', s, re.M)
    if not m: return ''
    i = m.end(); d = 1; q = None
    while i < len(s) and d:
        c = s[i]
        if q:
            if c == '\\': i += 1
            elif c == q: q = None
        elif c in '"\'`': q = c
        elif c == '[': d += 1
        elif c == ']': d -= 1
        i += 1
    return s[m.end():i - 1]


def names(b):
    out = []
    for m in re.finditer(r'\bname"?:\s*\{([^}]*)\}', b):
        out.append({k: (a or z).replace('\\"', '"').replace("\\'", "'").strip() for k, a, z in re.findall(r'"?([a-z]{2})(?:-[a-z]+)?"?:\s*(?:' + STR + ')', m.group(1))})
    return out


def main():
    blob = open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else urllib.request.urlopen(urllib.request.Request(DB, headers={'User-Agent': 'opening-tracker'}), timeout=180).read()
    files = {}; Y = {}  # Y: rok vydání sady (na štítku gradované karty je rok); japonské sady mají předponu ja:
    with tarfile.open(fileobj=io.BytesIO(blob), mode='r:gz') as t:
        for m in t:
            p = m.name.split('/')[1:]
            if m.isfile() and len(p) == 3 and p[0] in ('data', 'data-asia') and 'Pocket' not in p[1] and p[2].endswith('.ts'):
                s = t.extractfile(m).read().decode('utf-8', 'replace'); i = re.search(r'^\s*[\'"]?id[\'"]?:\s*[\'"]([^\'"]+)', s, re.M); r = re.search(r'releaseDate[\'"]?:\s*(?:\{[^}]*?ja[\'"]?:\s*)?[\'"](\d{4})', s)
                if i and r: Y[('ja:' if p[0] == 'data-asia' else '') + i.group(1)] = int(r.group(1))
            if m.isfile() and len(p) in (3, 4) and p[0] == 'data' and 'Pocket' not in p[1] and p[-1].endswith('.ts'): files['/'.join(p)] = t.extractfile(m).read().decode('utf-8', 'replace')
    sid = {}
    for p, s in files.items():
        if p.count('/') == 2:
            m = re.search(r'^\s*[\'"]?id[\'"]?:\s*[\'"]([^\'"]+)', s, re.M)
            if m: sid[p[:-3]] = m.group(1)
    # cards that also exist with the logo of the set stamped on the picture, and the Cardmarket number of that version
    ST = collections.defaultdict(dict)
    for p, s in sorted(files.items()):
        if p.count('/') != 3 or 'set-logo' not in s: continue
        f, num = p[:-3].rsplit('/', 1); base = re.search(r'cardmarket:\s*(\d+)', s)
        for m in re.finditer(r'stamp:\s*\[\s*[\'"]set-logo[\'"]\s*\]', s):
            c = re.search(r'cardmarket:\s*(\d+)', s[m.end():s.find('type:', m.end()) if 'type:' in s[m.end():] else None])
            if f in sid and c and c.group(1) != base.group(1): ST[sid[f]].setdefault(num, int(c.group(1)))
    json.dump(ST, open(os.path.join(OUT, 'stamps.json'), 'w', encoding='utf-8'), separators=(',', ':')); print('razítka', sum(len(x) for x in ST.values()))
    json.dump(Y, open(os.path.join(OUT, 'years.json'), 'w', encoding='utf-8'), separators=(',', ':'), sort_keys=True); print('roky', len(Y))
    L = {k: collections.defaultdict(dict) for k in LANGS}
    for p, s in sorted(files.items()):
        if p.count('/') != 3: continue
        f, num = p[:-3].rsplit('/', 1)
        if f not in sid: continue
        h = re.search(r'^\s*"?hp"?:\s*(\d+)', s, re.M); mv = names(block(s, 'abilities')) + names(block(s, 'attacks'))
        if not h and not mv: continue
        for k in LANGS:
            n = [x[k] for x in mv if x.get(k)]
            if n or (h and k == 'en'): L[k][sid[f]][num] = (int(h.group(1)) if h else 0, n)
    for k, S in L.items():
        ix = {n: i for i, n in enumerate(sorted({n for c in S.values() for _, ns in c.values() for n in ns}))}
        d = {'m': list(ix), 's': {s: {l: [hp] + [ix[n] for n in ns] for l, (hp, ns) in sorted(c.items())} for s, c in sorted(S.items())}}
        cnt = sum(len(c) for c in S.values())
        if k == 'en' and cnt < 15000: sys.exit(f'jen {cnt} karet, nic neukládám')
        json.dump(d, open(os.path.join(OUT, f'moves_{k}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print(k, cnt, 'karet', len(ix), 'názvů')


if __name__ == '__main__': main()
