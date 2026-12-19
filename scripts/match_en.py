#!/usr/bin/env python3
"""Ke každé asijské kartě najde anglickou se stejným obrázkem (podle otisků) a zapíše její id do 7. sloupce data/{ja,ko,zh}.json.
Slouží pro anglické jméno, hledání trenérů anglicky, grading a odhad ceny tam, kde japonská cena chybí."""
import base64, json, os, re, sys, unicodedata
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from build_data import get, POCKET

def vis(path):
    try: d = json.load(open(path))
    except Exception: return [], np.zeros((0, 144), np.float32)
    v = np.frombuffer(base64.b64decode(d['v']), np.int8).reshape(-1, 144).astype(np.float32)
    v = v - v.mean(1, keepdims=True); v /= np.linalg.norm(v, axis=1, keepdims=True) + 1e-9
    return d['ids'], v

kk = lambda s: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower()).strip()
SFX = re.compile(r'(VMAX|VSTAR|V-UNION|V|GX|EX|ex|BREAK|LV\.X)\s*$')
KANA = re.compile('[\u3041-\u30ff]')
def kind(n):
    m = SFX.search(n.strip()); return m.group(1).lower() if m else ''

def match(ids, V, meta, en_ids, E, en_name, species):
    """meta: id -> (name, dex). Returns id -> English id"""
    by = {}
    toks = [' ' + kk(en_name[i]) + ' ' for i in en_ids]; kinds = np.array([kind(en_name[i]) for i in en_ids])
    poke = np.zeros(len(en_ids), bool); cand = {}
    for d, s in enumerate(species, 1):
        k = ' ' + kk(s) + ' '; idx = np.array([i for i, t in enumerate(toks) if k in t], int)
        cand[d] = idx; poke[idx] = True
    tr = np.nonzero(~poke)[0]; out = {}; groups = {}
    for i, cid in enumerate(ids):
        if cid in meta: groups.setdefault(meta[cid][1] if meta[cid][1] in cand else 0, []).append(i)
    for d, rows in groups.items():
        c = cand[d] if d else tr
        if not len(c): continue
        S = V[rows] @ E[c].T
        for r, i in enumerate(rows):
            s = S[r]; n = meta[ids[i]][0]
            if d: s = s - 0.25 * (kinds[c] != kind(n))
            j = int(s.argmax())
            out[ids[i]] = (en_ids[c[j]], float(s[j]), bool(d))
    return out

def main():
    cards = [c for c in (get('https://api.tcgdex.net/v2/en/cards') or []) if not POCKET.match(c['id'])]
    if len(cards) < 10000: print('anglické karty nejsou, nechávám staré dvojice'); return
    name = {c['id']: c['name'] for c in cards}
    eid, E = vis('data/en_vis.json'); keep = [i for i, x in enumerate(eid) if x in name]; eid = [eid[i] for i in keep]; E = E[keep]
    species = [r[0] for r in json.load(open('data/names.json'))]
    jid, J = vis('data/ja_vis.json'); res, jset = {}, {}
    for i, x in enumerate(jid): jset.setdefault(x.rsplit('-', 1)[0], []).append(i)
    jcard = {c[0]: c for c in json.load(open('data/ja.json'))['cards']}
    for l in ('ja', 'ko', 'zh'):
        d = json.load(open(f'data/{l}.json')); meta = {c[0]: (c[2], c[4]) for c in d['cards']}
        ids, V = (jid, J) if l == 'ja' else vis(f'data/{l}_vis.json')
        for k, v in match(ids, V, meta, eid, E, name, species).items(): res[k] = v
        n = 0
        for c in d['cards']:
            m = res.get(c[0]); ok = m and m[1] >= (0.8 if m[2] else 0.9)
            c[6] = m[0] if ok else ''; n += bool(ok)
        # local numbering (~ko, ~zh): the Japanese card of the same set with the same picture – for its price
        if l != 'ja':
            pos = {x: i for i, x in enumerate(ids)}; q = 0
            for c in d['cards']:
                del c[7:]; s = c[0].rsplit('-', 1)[0]
                if '~' not in c[0] or c[0] not in pos or s not in jset: continue
                S = J[jset[s]] @ V[pos[c[0]]]; j = int(S.argmax()); jc = jcard.get(jid[jset[s][j]])
                if S[j] >= 0.93 and jc and (not c[4] or not jc[4] or c[4] == jc[4]): c.append(jc[0]); q += 1
            print(l, 'vlastní číslování spárováno s japonskou', q)
        # names still in Japanese: take the local name from another card with the same English one
        if l != 'ja':
            loc = {}
            for c in d['cards']:
                if c[6] and not KANA.search(c[2]): t = loc.setdefault(name[c[6]], {}); t[c[2]] = t.get(c[2], 0) + 1
            for c in d['cards']:
                if KANA.search(c[2]) and c[6] and name[c[6]] in loc: t = loc[name[c[6]]]; c[2] = max(t, key=t.get)
            print(l, 'japonských jmen zbývá', sum(bool(KANA.search(c[2])) for c in d['cards']))
        json.dump(d, open(f'data/{l}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
        print(l, 's anglickou dvojicí', n, 'z', len(d['cards']))
    return res
if __name__ == '__main__': main()
