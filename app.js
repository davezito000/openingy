{
'use strict';
const API = 'https://api.tcgdex.net/v2/en';
const LS = {open:'pot.openings.v1', draft:'pot.draft.v2', set:'pot.settings.v1', cache:'pot.cards.v2', rate:'pot.rate.v1', live:'pot.live.v3', rar:'pot.rar.v1', img:'pot.img.v1', owned:'pot.owned.v1', sync:'pot.sync.v1', wish:'pot.wish.v1', boxes:'pot.boxes.v1', trades:'pot.trades.v1', packs:'pot.packs.v1'};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
// full storage: downloaded prices and pictures can be downloaded again, the person's own data cannot – so those go first
const MINE = () => [LS.open, LS.owned, LS.set, LS.wish, LS.boxes, LS.trades, LS.draft, LS.sync];
const store = (k, t) => { try { localStorage.setItem(k, t); return true; } catch { if (!MINE().includes(k) && !k.startsWith('pot.park.')) return false; } for (const c of [LS.img, LS.rar, LS.cache, LS.packs, LS.live]) { try { localStorage.removeItem(c); localStorage.setItem(k, t); return true; } catch {} } return false; };
const save = (k, v) => { if (!store(k, JSON.stringify(v))) return false; if (k === LS.open || k === LS.owned || k === LS.set || k === LS.wish || k === LS.boxes || k === LS.trades) try { scheduleSync(); } catch {} return true; };
const fmtK = new Intl.NumberFormat('cs-CZ', {style:'currency', currency:'CZK', maximumFractionDigits:0});
const kc = n => fmtK.format(Math.round(n || 0));
const kcs = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtK.format(Math.abs(Math.round(n || 0)));
// estimates in millions are written short: 3,2 mil. Kč
const kcE = n => Math.abs(n) >= 1e6 ? `${dec(n / 1e6, Math.abs(n) >= 1e8 ? 0 : 1)} mil. Kč` : kc(n);
const kcsE = n => Math.abs(n) >= 1e6 ? `${n > 0 ? '+' : '−'}${kcE(Math.abs(n))}` : kcs(n);
const dec = (n, d = 1) => Number(n).toLocaleString('cs-CZ', {maximumFractionDigits:d});
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = s => { if (!s) return ''; const [y, m, d] = String(s).split('-').map(Number); return `${d}. ${m}. ${y}`; };
const plural = (n, a, b, c) => n === 1 ? a : (n >= 2 && n <= 4) ? b : c;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const LANGS = [
  {k:'en', c:'EN', n:'Angličtina', f:1.00}, {k:'ja', c:'JP', n:'Japonština', f:0.75}, {k:'de', c:'DE', n:'Němčina', f:0.80},
  {k:'fr', c:'FR', n:'Francouzština', f:0.80}, {k:'it', c:'IT', n:'Italština', f:0.70}, {k:'es', c:'ES', n:'Španělština', f:0.70},
  {k:'pt', c:'PT', n:'Portugalština', f:0.65}, {k:'ko', c:'KR', n:'Korejština', f:0.45}, {k:'zh', c:'CN', n:'Čínština', f:0.40},
];
const PRODUCTS = [
  {k:'pack', n:'Booster', p:1, cz:130}, {k:'sleeved', n:'Sleeved booster', p:1, cz:140}, {k:'blister3', n:'3-pack blister', p:3, cz:450},
  {k:'checklane', n:'Checklane blister', p:1, cz:170}, {k:'bundle', n:'Booster Bundle', p:6, cz:800}, {k:'etb', n:'Elite Trainer Box', p:9, cz:1400},
  {k:'pcetb', n:'Pokémon Center ETB', p:11, cz:2300}, {k:'box', n:'Booster Box', p:36, cz:4200}, {k:'minitin', n:'Mini tin', p:2, cz:330},
  {k:'tin', n:'Tin', p:4, cz:600}, {k:'collection', n:'Kolekce / box', p:4, cz:750}, {k:'premium', n:'Premium Collection', p:6, cz:1300},
  {k:'upc', n:'Ultra Premium Collection', p:16, cz:3600}, {k:'other', n:'Jiné', p:1, cz:0},
];
const JP_PRODUCTS = {pack:{p:1, cz:70}, box:{p:30, cz:2400}};
const RAR = {
  'Common':['Common',0], 'Uncommon':['Uncommon',0], 'Rare':['Rare',1], 'Rare Holo':['Holo Rare',1], 'Holo Rare':['Holo Rare',1], 'Promo':['Promo',1],
  'Double rare':['Double Rare',2], 'ACE SPEC Rare':['ACE SPEC',2], 'Radiant Rare':['Radiant',2], 'Holo Rare V':['V',2], 'Futuristic Rare':['Futuristic',2],
  'Ultra Rare':['Ultra Rare',3], 'Illustration rare':['Illustration Rare',3], 'Shiny rare':['Shiny Rare',3], 'Classic Collection':['Classic Collection',3],
  'Holo Rare VMAX':['VMAX',3], 'Holo Rare VSTAR':['VSTAR',3], 'Amazing Rare':['Amazing Rare',3], 'Full Art Trainer':['Full Art Trainer',3],
  'Rare Holo LV.X':['LV.X',3], 'Rare PRIME':['Prime',3], 'LEGEND':['LEGEND',3], 'Shiny rare V':['Shiny V',3], 'Pikachu Rare':['Pikachu Rare',3],
  'Shiny Ultra Rare':['Shiny Ultra Rare',4], 'Secret Rare':['Secret Rare',4], 'Shiny rare VMAX':['Shiny VMAX',4], 'Mega Attack Rare':['Mega Attack Rare',4],
  'Special illustration rare':['Special Illustration Rare',5], 'Hyper rare':['Hyper Rare',5], 'Black White Rare':['Black White Rare',5], 'Crown':['Crown',5],
  'Mega Hyper Rare':['Mega Hyper Rare',6], 'RGB Rare':['RGB Rare',6], 'Radiant Collection':['Radiant Collection',2],
};
const HIT_RARS = Object.keys(RAR).filter(r => RAR[r][1] >= 2);
const ALL_RARS = Object.keys(RAR).filter(r => r !== 'Radiant Collection');
// subsets that are pulled from the same packs as the main set (TCGdex keeps them as separate sets)
const SUBSETS = {'30th':['30th-c'], 'swsh12.5':['swsh12.5gg'], 'swsh12':['swsh12tg'], 'swsh11':['swsh11tg'], 'swsh10':['swsh10tg'], 'swsh9':['swsh9tg'], 'cel25':['cel25cc'], 'swsh4.5':['swsh4.5sv'], 'sm115':['sma'], 'bw11':['rc']};
const PARENT = Object.fromEntries(Object.entries(SUBSETS).flatMap(([p, l]) => l.map(c => [c, p])));
const POCKET = /^(tcgp|A\d|B\d|P-A|P-B)/i;
const CHASE_RARS = Object.keys(RAR).filter(r => RAR[r][1] >= 4);
// rarities as printed on Japanese, Korean and Chinese cards
const ARAR = {C:0, U:0, R:1, P:1, RR:2, TR:2, PR:2, K:2, H:2, A:2, ACE:2, RRR:3, AR:3, CHR:3, S:3, SR:3, CSR:4, SSR:4, HR:4, MA:4, SAR:5, UR:5, BWR:5, MUR:6};
const OLDR = {'Reverse Holo':['Reverse holo',1], 'Unown':['Unown',2], 'Prism Star':['Prism Star',2], 'BREAK':['BREAK',2], 'Rainbow Rare':['Rainbow Rare',4], 'Gold Star':['Gold Star',5]}; // only in old packs opened for fun
const rarL = r => (RAR[r] || OLDR[r] || [r || '?'])[0];
const rarT = r => (RAR[r] || OLDR[r] || [0, ARAR[r] ?? 1])[1];
const TTL = 12 * 3600e3;
const VINTAGE_SER = new Set(['base', 'gym', 'neo', 'lc', 'ecard', 'ex', 'pop', 'dp', 'pl', 'hgss', 'col', 'tk', 'np', 'misc']);
const STEPS = ['Jazyk', 'Kolekce', 'Produkt', 'Hity', 'Výsledek'];

// ---------------- state ----------------
const DEF_SETTINGS = {bulk:6, coef:{}, rateManual:null, gradeCost:49, gradeShip:150, gv:2};
// Grading through a Czech shop, December 2026: PSA Value EU at Zardo Cards 1 199 Kč with the way to Frankfurt and back; postage to the shop and back comes on top.
// Settings saved before (without gv) still hold the old price of 25 €, also in the account or a backup; a price the person typed in stays.
const setUp = s => !s || s.gv ? s || {} : Object.assign({}, s, {gv:2}, Number(s.gradeCost) === 25 ? {gradeCost:49} : {});
let settings = Object.assign({}, DEF_SETTINGS, setUp(load(LS.set, {})));
let openings = load(LS.open, []);
let rateInfo = load(LS.rate, {rate:24.5, date:null});
let cardCache = load(LS.cache, {});
let live = load(LS.live, null);
const blankDraft = () => ({id:null, step:0, lang:'en', setId:null, setName:'', setLogo:'', product:'etb', packs:9, price:1400, priceTouched:false, date:todayStr(), place:'', hits:[], extra:0, createdAt:null, boxUid:null, gift:false});
let draft = Object.assign(blankDraft(), load(LS.draft, {})); if (!Array.isArray(draft.hits)) draft.hits = [];
let sets = [], setsErr = null, seriesOf = {};
let setQuery = '', eraFilter = 'all';
const setCards = {};
let hitQuery = '', hitScope = 'set', rarFilter = 'all', globalRes = [], globalLoading = false, globalQ = '';
let histQuery = '', histSort = 'date', colSort = 'value';
let view = 'domu', undoFn = null, toastTimer = null, installEvt = null, slideTimer = null;

const rate = () => settings.rateManual || rateInfo.rate || 24.5;
const coef = lang => { const v = settings.coef[lang]; return typeof v === 'number' ? v : (LANGS.find(l => l.k === lang) || LANGS[0]).f; };
const langOf = k => LANGS.find(l => l.k === k) || LANGS[0];
const prodOf = k => PRODUCTS.find(p => p.k === k) || PRODUCTS[PRODUCTS.length - 1];
const prodDefaults = (k, lang, sid) => { const p = prodOf(k), j = lang === 'ja' && JP_PRODUCTS[k], m = !j && lang !== 'ja' && sid && typeof sealedOf === 'function' && sealedOf(sid), x = m && m[k]; return {p: j ? j.p : p.p, cz: j ? j.cz : x ? x.czk : p.cz, market:!!x}; };
const saveDraft = () => save(LS.draft, draft);
const persistOpenings = () => { if (!save(LS.open, openings)) toast('Nepodařilo se uložit – úložiště je plné. Udělej zálohu.'); };
// ---------------- ACCOUNT + CLOUD SYNC (Supabase) ----------------
// everything still lives in localStorage; when signed in, it is merged with the user's row in Supabase
const SB_URL = 'https://phoihnwqioptcspzmbfp.supabase.co', SB_KEY = 'sb_publishable_dtFU1tNNvEWE-h-62frxDQ_-yTbrQD9';
const SB_TOKEN = 'sb-phoihnwqioptcspzmbfp-auth-token';
let sb = null, sbP = null, accUser = null, syncing = false, syncAgain = false, syncErr = null, syncT = null, quietSave = false, accMode = 'in', recovering = false;
const hasSess = () => { try { return !!localStorage.getItem(SB_TOKEN); } catch { return false; } };
function loadSB() {
  return sbP = sbP || (async () => {
    if (!window.supabase) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.min.js'; s.onload = res; s.onerror = () => rej(new Error('sb')); document.head.appendChild(s); });
    sb = window.supabase.createClient(SB_URL, SB_KEY, {auth:{flowType:'pkce', persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}});
    sb.auth.onAuthStateChange((ev, session) => {
      const was = accUser && accUser.id;
      accUser = session ? session.user : null;
      if (ev === 'PASSWORD_RECOVERY') { recovering = true; setTimeout(openAccount, 0); }
      if (!accUser && was && !leaving) setTimeout(() => accLost(was), 0);
      if (accUser && accUser.id !== was) { setTimeout(() => { sync(true); }, 0); }
      accUI();
    });
    const {data} = await sb.auth.getSession();
    accUser = data.session ? data.session.user : null;
    if (accUser && accEnter(accUser.id)) render();
    if (/[?&](code|error_description)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    accUI();
    return sb;
  })().catch(e => { sbP = null; throw e; });
}
// every account keeps its own Pokémon: switching accounts puts the previous one's data aside instead of mixing it in
const ACC_PARK = 'pot.park.', ACC_KEYS = [LS.open, LS.owned, LS.wish, LS.boxes, LS.trades, LS.sync, LS.draft, LS.set, 'pot.wseen.v1', 'pot.bwarn.v1'];
let leaving = false;
const accEmpty = () => !openings.length && !owned.length && !wish.length && !boxes.length && !trades.length;
function accClear() {
  openings = []; owned = []; wish = []; boxes = []; trades = []; draft = blankDraft(); settings = Object.assign({}, DEF_SETTINGS, {coef:{}}); wseen = [];
  ACC_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch {} });
  ownLang = scanLang = 'en';
}
// who: an account id, or 'host' for what was made here without an account
function accPark(who) {
  if (!accEmpty()) {
    if (!store(ACC_PARK + who, JSON.stringify({openings, owned, wish, boxes, trades, settings, draft, wseen, sync:load(LS.sync, null), t:Date.now()})) && who === 'host') return false; // full storage: data made without an account has no other copy, so it stays
  } else try { localStorage.removeItem(ACC_PARK + who); } catch {}
  accClear(); return true;
}
function accUnpark(who) {
  const D = load(ACC_PARK + who, null); if (!D) return false;
  openings = D.openings || []; owned = D.owned || []; wish = D.wish || []; boxes = D.boxes || []; trades = D.trades || [];
  settings = Object.assign({}, DEF_SETTINGS, setUp(D.settings)); draft = Object.assign(blankDraft(), D.draft || {}); wseen = D.wseen || [];
  quietSave = true; save(LS.open, openings); save(LS.owned, owned); save(LS.wish, wish); save(LS.boxes, boxes); save(LS.trades, trades); save(LS.set, settings); save(LS.draft, draft); save('pot.wseen.v1', wseen); quietSave = false;
  if (D.sync) save(LS.sync, D.sync); else try { localStorage.removeItem(LS.sync); } catch {}
  try { localStorage.removeItem(ACC_PARK + who); } catch {}
  ownLang = scanLang = settings.ownLang || 'en'; return true;
}
// make sure the data on this device belongs to this account before it is merged with the cloud
function accEnter(id) {
  const m = load(LS.sync, {}); if (m.uid === id) return false;
  if (m.uid) accPark(m.uid); // somebody else's Pokémon go aside
  if (load(ACC_PARK + id, null)) { if (!accEmpty() && !accPark('host')) return true; accUnpark(id); }
  return true;
}
// the session ended by itself (expired, or signed out in another tab): hide this account's data, bring back what was here before
function accLost(id) {
  if (load(LS.sync, {}).uid === id) { accPark(id); accUnpark('host'); }
  closeSheet(); render(); toast('Byl jsi odhlášen z účtu. Tvoje Pokémony jsou schované a vrátí se, až se znovu přihlásíš.');
}
function hashOf(v) {
  const s = JSON.stringify(v, (k, x) => k === '_t' ? undefined : x) || '';
  let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + s.length.toString(36);
}
// prices refresh by themselves on every device – that is not a change made by the person, so it must not win over one
const hashRec = v => hashOf(JSON.parse(JSON.stringify(v, (k, x) => k === 'eur' || k === 'e' ? undefined : x)));
function mergeList(L, R, key, del) {
  const m = new Map();
  R.forEach(x => { if (x && x[key] != null) m.set(x[key], x); });
  L.forEach(x => { if (!x || x[key] == null) return; const o = m.get(x[key]); if (!o || (x._t || 0) >= (o._t || 0)) m.set(x[key], x); });
  return [...m.values()].filter(x => !(del[key + ':' + x[key]] >= (x._t || 0)));
}
function scheduleSync(ms) { if (!accUser || quietSave) return; clearTimeout(syncT); syncT = setTimeout(() => sync(), ms ?? 1500); }
async function sync(first) {
  if (!sb || !accUser) return;
  if (syncing) { syncAgain = true; return; }
  syncing = true; syncErr = null; accUI();
  const uidNow = accUser.id;
  try {
    if (accEnter(uidNow) && !$('dlg').open) render();
    const {data:row, error} = await sb.from('user_data').select('data').eq('user_id', uidNow).maybeSingle();
    if (error) throw error;
    const R = (row && row.data) || {};
    if (!accUser || accUser.id !== uidNow) return;
    // Pokémon saved here without an account, and the account already has its own: ask before mixing them
    if (!load(LS.sync, {}).uid && !accEmpty() && ['openings', 'owned', 'wish', 'boxes', 'trades'].some(k => (R[k] || []).length)) {
      const n = openings.length, c = owned.length;
      if (!confirm(`V tomhle zařízení máš uložené bez účtu ${n ? `${n} ${plural(n, 'opening', 'openingy', 'openingů')}` : ''}${n && c ? ' a ' : ''}${c ? `${c} ${plural(c, 'kartu', 'karty', 'karet')}` : ''}${!n && !c ? 'pár věcí' : ''}.\n\nPřidat to do účtu ${accUser.email}?\n\nKdyž dáš Zrušit, zůstanou schované v zařízení a vrátí se po odhlášení.`)) { accPark('host'); render(); }
    }
    const now = Date.now(), meta = load(LS.sync, {});
    const known = meta.uid === uidNow ? meta.h || {} : {};
    // what changed or disappeared here since the last sync
    openings.forEach(o => { if (known['id:' + o.id] !== hashRec(o)) o._t = now; });
    [...owned, ...wish, ...boxes, ...trades].forEach(x => { if (known['uid:' + x.uid] !== hashRec(x)) x._t = now; });
    const del = Object.assign({}, meta.uid === uidNow ? meta.del || {} : {});
    const have = new Set([...openings.map(o => 'id:' + o.id), ...[...owned, ...wish, ...boxes, ...trades].map(x => 'uid:' + x.uid)]);
    Object.keys(known).forEach(k => { if (!have.has(k)) del[k] = Math.max(del[k] || 0, now); });
    let sT = meta.uid === uidNow ? meta.sT || 0 : 0;
    if (meta.uid !== uidNow || meta.sh !== hashOf(settings)) sT = now;
    // first sign-in on this device: account settings win over local defaults
    if (meta.uid !== uidNow && R.settings) sT = 0;
    Object.entries(R.del || {}).forEach(([k, v]) => { if (!(del[k] >= v)) del[k] = v; });
    Object.keys(del).forEach(k => { if (now - del[k] > 180 * 864e5) delete del[k]; });
    const before = hashOf([openings, owned, wish, boxes, trades, settings]), nLocal = openings.length;
    const mo = mergeList(openings, R.openings || [], 'id', del), mc = mergeList(owned, R.owned || [], 'uid', del), mw = mergeList(wish, R.wish || [], 'uid', del), mb = mergeList(boxes, R.boxes || [], 'uid', del), mt = mergeList(trades, R.trades || [], 'uid', del);
    let ms = settings;
    if ((R.sT || 0) > sT && R.settings) { ms = Object.assign({}, DEF_SETTINGS, setUp(R.settings)); sT = R.sT; }
    // what goes to the cloud, remembered now: cards added while it is being sent must not disappear
    const rk = (O, U) => { const h = {}; O.forEach(o => h['id:' + o.id] = hashRec(o)); U.forEach(x => h['uid:' + x.uid] = hashRec(x)); return h; };
    const h = rk(mo, [...mc, ...mw, ...mb, ...mt]), sh = hashOf(ms), h0 = rk(openings, [...owned, ...wish, ...boxes, ...trades]), s0 = hashOf(settings);
    const {error:e2} = await sb.from('user_data').upsert({user_id:uidNow, data:{v:1, openings:mo, owned:mc, wish:mw, boxes:mb, trades:mt, settings:ms, sT, del}, updated_at:new Date().toISOString()});
    if (e2) throw e2;
    if (!accUser || accUser.id !== uidNow) return;
    const h1 = rk(openings, [...owned, ...wish, ...boxes, ...trades]), late = Date.now(), gone = {}; let more = false;
    for (const k in h0) if (!(k in h1)) { gone[k] = late; more = true; }
    const keep = (L, M, key) => { const ch = L.filter(x => h1[key + ':' + x[key]] !== h0[key + ':' + x[key]]); if (ch.length) more = true; ch.forEach(x => x._t = late); const C = new Map(ch.map(x => [x[key], x])), old = new Set(M.map(x => x[key])); return [...ch.filter(x => !old.has(x[key])), ...M.map(x => C.get(x[key]) || x).filter(x => !gone[key + ':' + x[key]])]; };
    openings = keep(openings, mo, 'id'); owned = keep(owned, mc, 'uid'); wish = keep(wish, mw, 'uid'); boxes = keep(boxes, mb, 'uid'); trades = keep(trades, mt, 'uid');
    if (hashOf(settings) === s0) settings = ms; else more = true;
    quietSave = true; save(LS.open, openings); save(LS.owned, owned); save(LS.wish, wish); save(LS.boxes, boxes); save(LS.trades, trades); save(LS.set, settings); quietSave = false;
    save(LS.sync, {uid:uidNow, email:accUser.email, hv:2, h, sh, sT, del, last:Date.now()}); if (more) syncAgain = true;
    ownLang = scanLang = settings.ownLang || ownLang;
    if (hashOf([openings, owned, wish, boxes, trades, settings]) !== before) {
      freshAt = 0; setTimeout(freshPrices, 500);
      if (!$('dlg').open) render();
      if (first && openings.length > nLocal) toast(`Načteno z účtu: ${openings.length} ${plural(openings.length, 'opening', 'openingy', 'openingů')}, ${owned.length} ${plural(owned.length, 'karta', 'karty', 'karet')} ve sbírce.`);
    }
  } catch (e) {
    syncErr = !navigator.onLine ? 'Jsi offline – odešle se, až budeš online.' : /user_data|schema cache|PGRST/i.test(String(e && (e.message || e.code))) ? 'Databáze v Supabase ještě není připravená (chybí tabulka).' : 'Synchronizace se nepovedla, zkusím to znovu.';
  } finally {
    syncing = false; accUI();
    if (syncAgain) { syncAgain = false; scheduleSync(300); }
  }
}
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'právě teď' : s < 60 ? `před ${s} s` : s < 3600 ? `před ${Math.round(s / 60)} min` : s < 86400 ? `před ${Math.round(s / 3600)} h` : fmtDate(new Date(t).toISOString().slice(0, 10)); };
function accUI() {
  const b = $('accBtn'); if (b) { b.dataset.ini = accUser ? (accUser.email || '?')[0].toUpperCase() : ''; b.classList.toggle('on', !!accUser); b.classList.toggle('busy', syncing); b.setAttribute('aria-label', accUser ? `Účet – ${accUser.email}` : 'Přihlásit se'); }
  const st = $('accSync'); if (st) st.innerHTML = syncStatus();
  const hb = $('accBox'); if (hb && accUser) hb.remove();
}
function syncStatus() {
  const m = load(LS.sync, {});
  if (syncing) return '<span class="spin"></span> Synchronizuji…';
  if (syncErr) return `<span class="neg">${esc(syncErr)}</span>`;
  return m.last ? `<span class="pos">✓</span> Uloženo v účtu ${ago(m.last)}` : 'Zatím nesynchronizováno';
}
const AUTH_ERR = [
  [/invalid login credentials/i, 'Špatný e-mail nebo heslo.'],
  [/already registered|already been registered|user_already_exists/i, 'Tenhle e-mail už účet má – přihlas se.'],
  [/email not confirmed/i, 'Nejdřív potvrď e-mail – odkaz ti přišel do schránky (mrkni i do spamu).'],
  [/at least 6|password.*(short|weak)|weak_password/i, 'Heslo musí mít aspoň 6 znaků.'],
  [/rate limit|too many|over_email_send_rate/i, 'Moc pokusů za krátkou dobu. Zkus to za chvíli.'],
  [/invalid.*email|email.*invalid|validate email/i, 'Tohle nevypadá jako platný e-mail.'],
  [/same.*password|different from the old/i, 'Nové heslo musí být jiné než staré.'],
  [/fetch|network|load failed/i, 'Nejde se připojit k serveru. Zkontroluj internet.'],
];
const authMsg = e => { const t = String((e && (e.message || e.code)) || e); const f = AUTH_ERR.find(([r]) => r.test(t)); return f ? f[1] : 'Něco se nepovedlo: ' + t; };
function accNote(t, ok) { const n = $('accMsg'); if (!n) return; n.hidden = !t; n.className = ok ? 'amsg' : 'err'; n.innerHTML = t || ''; }
function openAccount() {
  if (recovering) {
    sheet(`<div class="shd"><span class="grab"></span><h3>Nové heslo</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
     <form class="sbd accf" id="pwForm"><p class="mute" style="margin-top:0">Zadej nové heslo k účtu ${esc(accUser ? accUser.email : '')}.</p>
       <div class="field"><label for="aPw2">Nové heslo</label><input type="password" id="aPw2" autocomplete="new-password" minlength="6" required></div>
       <div id="accMsg" hidden></div>
       <button type="submit" class="btn fire block" id="aGo">Uložit heslo</button></form>`);
    return;
  }
  if (accUser) {
    const m = load(LS.sync, {});
    sheet(`<div class="shd"><span class="grab"></span><h3>Účet</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
     <div class="sbd">
       <div class="accme"><span class="av">${esc((accUser.email || '?')[0].toUpperCase())}</span><div><small>Přihlášen jako</small><b>${esc(accUser.email)}</b></div></div>
       <p class="accst" id="accSync">${syncStatus()}</p>
       <p class="mute" style="font-size:14px">Každý účet má svoje vlastní openingy, sbírku, hlídání cen i nastavení. Ukládají se do účtu samy. Přihlas se stejným e-mailem v mobilu i na počítači a všude uvidíš totéž.</p>
       <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button type="button" class="btn sm fire" data-accsync>Synchronizovat teď</button><button type="button" class="btn sm ghost" data-accother>Přihlásit jiný účet</button><button type="button" class="btn sm ghost" data-accout>Odhlásit se</button></div>
       <p class="note">Po odhlášení se tvoje data z tohoto zařízení schovají. V účtu zůstanou a po přihlášení se vrátí. Kdo se tu přihlásí jiným účtem, uvidí jen svoje Pokémony.${m.last ? '' : ' Zatím ale nic synchronizováno nebylo.'}</p>
     </div>`);
    return;
  }
  sheet(`<div class="shd"><span class="grab"></span><h3>${accMode === 'up' ? 'Nový účet' : accMode === 'reset' ? 'Zapomenuté heslo' : 'Přihlášení'}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <form class="sbd accf" id="accForm" novalidate>
     <p class="mute" style="margin-top:0;font-size:14px">${accMode === 'reset' ? 'Pošlu ti e-mail s odkazem na nastavení nového hesla.' : 'S účtem máš openingy a sbírku v mobilu i na počítači a nepřijdeš o ně ani se smazáním prohlížeče. Bez účtu zůstávají jen v tomhle zařízení.'}</p>
     ${accMode !== 'reset' ? `<div class="seg" role="group" aria-label="Přihlášení nebo registrace" style="margin-bottom:14px"><button type="button" data-accmode="in" aria-pressed="${accMode === 'in'}">Přihlásit</button><button type="button" data-accmode="up" aria-pressed="${accMode === 'up'}">Nový účet</button></div>` : ''}
     <div class="field"><label for="aEmail">E-mail</label><input type="email" id="aEmail" autocomplete="email" inputmode="email" required value="${esc(load(LS.sync, {}).email || '')}"></div>
     ${accMode !== 'reset' ? `<div class="field" style="margin-top:12px"><label for="aPw">Heslo${accMode === 'up' ? ' (aspoň 6 znaků)' : ''}</label><input type="password" id="aPw" autocomplete="${accMode === 'up' ? 'new-password' : 'current-password'}" minlength="6" required></div>` : ''}
     <div id="accMsg" hidden style="margin-top:12px"></div>
     <button type="submit" class="btn fire block" id="aGo" style="margin-top:16px">${accMode === 'up' ? 'Vytvořit účet' : accMode === 'reset' ? 'Poslat odkaz' : 'Přihlásit se'}</button>
     <p style="text-align:center;margin:14px 0 0;font-size:14px">${accMode === 'reset' ? '<button type="button" class="lnk" data-accmode="in">Zpět na přihlášení</button>' : accMode === 'in' ? '<button type="button" class="lnk" data-accmode="reset">Zapomenuté heslo?</button>' : '<span class="mute">Data, která už tu máš, se do nového účtu přenesou.</span>'}</p>
   </form>`);
  loadSB().catch(() => accNote('Nepodařilo se načíst přihlašování. Zkontroluj internet.'));
}
async function accSubmit(form) {
  const go = $('aGo'), email = ($('aEmail') || {}).value?.trim(), pw = ($('aPw') || $('aPw2') || {}).value || '';
  if (form.id === 'accForm') {
    if (!/^\S+@\S+\.\S+$/.test(email || '')) return accNote('Zadej e-mail.');
    if (accMode !== 'reset' && pw.length < 6) return accNote('Heslo musí mít aspoň 6 znaků.');
  } else if (pw.length < 6) return accNote('Heslo musí mít aspoň 6 znaků.');
  go.disabled = true; accNote('');
  const back = location.origin + location.pathname;
  try {
    await loadSB();
    if (form.id === 'pwForm') {
      const {error} = await sb.auth.updateUser({password:pw}); if (error) throw error;
      recovering = false; closeSheet(); toast('Heslo změněno, jsi přihlášený.'); return;
    }
    if (accMode === 'reset') {
      const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo:back}); if (error) throw error;
      accNote(`Odkaz jsem poslal na <b>${esc(email)}</b>. Otevři ho v tomhle prohlížeči.`, true); return;
    }
    if (accMode === 'up') {
      const {data, error} = await sb.auth.signUp({email, password:pw, options:{emailRedirectTo:back}}); if (error) throw error;
      if (!data.session) { save(LS.sync, Object.assign(load(LS.sync, {}), {email})); accNote(`Hotovo! Na <b>${esc(email)}</b> ti přišel e-mail – klikni na odkaz pro potvrzení (mrkni i do spamu) a pak se přihlas.`, true); return; }
    } else {
      const {error} = await sb.auth.signInWithPassword({email, password:pw}); if (error) throw error;
    }
    closeSheet(); toast('Přihlášeno – ukládám data do účtu…');
  } catch (e) { accNote(esc(authMsg(e))); }
  finally { if ($('aGo')) $('aGo').disabled = false; }
}
async function accLogout(other) {
  const b = document.querySelector('[data-accout]'); if (b) b.disabled = true;
  leaving = true; clearTimeout(syncT); await sync();
  const id = accUser && accUser.id, lost = !!syncErr;
  try { await sb.auth.signOut(); } catch {}
  accUser = null;
  // saved in the account: nothing of it stays here. Not saved: it waits here for the next sign-in
  if (lost && id) accPark(id); else { accClear(); if (id) try { localStorage.removeItem(ACC_PARK + id); } catch {} }
  accUnpark('host'); leaving = false;
  closeSheet(); accUI(); render();
  if (other) { accMode = 'in'; openAccount(); }
  toast(lost ? 'Odhlášeno. Poslední změny se nestihly uložit – počkají tady a odešlou se, až se znovu přihlásíš.' : other ? 'Odhlášeno. Přihlas se jiným účtem.' : 'Odhlášeno. Tvoje Pokémony jsou v bezpečí v účtu.');
}
document.addEventListener('submit', e => { if (e.target.id === 'accForm' || e.target.id === 'pwForm') { e.preventDefault(); accSubmit(e.target); } });
addEventListener('online', () => scheduleSync(500));
// the app is open in two windows: take over what the other one saved, otherwise the older copy would overwrite it
addEventListener('storage', e => {
  const g = d => { try { return e.newValue ? JSON.parse(e.newValue) : d; } catch { return d; } };
  if (e.key === LS.open) openings = g([]); else if (e.key === LS.owned) owned = g([]); else if (e.key === LS.wish) wish = g([]); else if (e.key === LS.boxes) boxes = g([]); else if (e.key === LS.trades) trades = g([]); else if (e.key === LS.set) settings = Object.assign({}, DEF_SETTINGS, setUp(g({}))); else return;
  clearTimeout(tabT); tabT = setTimeout(() => { if (!$('dlg').open && view !== 'novy') render(); }, 150);
});
let tabT = null;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') freshPrices(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && accUser && Date.now() - (load(LS.sync, {}).last || 0) > 30000) scheduleSync(200); });
const setIdOf = cardId => String(cardId).slice(0, String(cardId).lastIndexOf('-'));

// ---------------- network ----------------
async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); }
const Q = []; let active = 0;
function queue(fn) { return new Promise((res, rej) => { Q.push({fn, res, rej}); pump(); }); }
function pump() { while (active < 6 && Q.length) { const j = Q.shift(); active++; j.fn().then(j.res, j.rej).finally(() => { active--; pump(); }); } }
// one odd sale moves the Cardmarket trend a lot, so the price is the middle of trend, week and month average (same as fair() in scripts/build_prices.py)
function pickEur(cm) {
  if (!cm) return null;
  for (const s of ['', '-holo']) {
    const v = ['trend', 'avg7', 'avg30'].map(k => cm[k + s]).filter(x => typeof x === 'number' && x > 0).sort((a, b) => a - b);
    if (v.length === 3) return v[1]; if (v.length === 2) return (v[0] + v[1]) / 2; if (v.length) return v[0];
  }
  for (const k of ['avg', 'low', 'avg-holo', 'low-holo']) { const v = cm[k]; if (typeof v === 'number' && v > 0) return v; }
  return null;
}
const num = v => typeof v === 'number' && v > 0 ? v : null;
// ---- versions of one card with a price of their own (reverse holo, Poké Ball, stamp of the set, 1st edition…): [{k Cardmarket product or 'r', n name, st stamp of the set, e, tr, e7, e30, lo}]
const VER_N = {'set-logo':'Razítko sady', '1st-edition':'1. edice', staff:'Staff', 'pre-release':'Prerelease', '30th-anniversary':'Razítko 30 let', '25th-celebration':'Razítko 25 let', snowflake:'Sněhová vločka', gamestop:'GameStop', 'eb-games':'EB Games', 'pokemon-center':'Pokémon Center', mcdonalds:'McDonald’s', winner:'Winner', shadowless:'Shadowless', cosmos:'Cosmos Holo', pokeball:'Poké Ball', masterball:'Master Ball', duskball:'Dusk Ball', loveball:'Love Ball', quickball:'Quick Ball', friendball:'Friend Ball', greatball:'Great Ball', energy:'Energy Holo', 'cracked-ice':'Cracked Ice', gold:'Zlatá', rainbow:'Rainbow Holo', firework:'Ohňostroj', league:'League', 'team-rocket':'Team Rocket', normal:'Bez holo', holo:'Holo', reverse:'Reverse Holo'};
const verWord = w => VER_N[w] || String(w).split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
const verPrice = (cm, sfx) => ({tr:num(cm['trend' + sfx]), e7:num(cm['avg7' + sfx]), e30:num(cm['avg30' + sfx]), lo:num(cm['low' + sfx])});
function versOf(d) {
  const V = d.variants_detailed || [], base = d.pricing && d.pricing.cardmarket, out = [], seen = new Set(), names = new Set(); if (!base || !V.length) return null;
  for (const v of V) {
    const cm = v.pricing && v.pricing.cardmarket; if (!cm) continue; let k = String(cm.idProduct), e, p, w = [...(v.stamp || []), ...(v.foil ? [v.foil] : []), ...(v.subtype && v.subtype !== 'unlimited' ? [v.subtype] : [])];
    if (cm.idProduct === base.idProduct) { if (v.type !== 'reverse' || V[0].type === 'reverse') continue; k = 'r'; w = []; p = verPrice(cm, '-holo'); e = pickEur({trend:cm['trend-holo'], avg7:cm['avg7-holo'], avg30:cm['avg30-holo'], avg:cm['avg-holo'], low:cm['low-holo']}); }
    else { e = pickEur(cm); p = verPrice(cm, num(cm.trend) || num(cm.avg7) || num(cm.avg30) ? '' : '-holo'); }
    if (seen.has(k)) { const q = out.find(o => o.k === k); if (q && q.n === '1. edice · Shadowless' && !(v.stamp || []).length) q.n = 'Shadowless nebo 1. edice'; continue; } if (!e) continue; seen.add(k);
    let n = (w.length ? w : [v.type]).map(verWord).join(' · ') + (v.size && v.size !== 'standard' ? ' · ' + verWord(v.size) : ''); if (names.has(n) && w.length) n += ' ' + verWord(v.type); for (let i = 2, m = n; names.has(n); i++) n = m + ' ' + i; names.add(n);
    const o = {k, n, e}; if ((v.stamp || []).join() === 'set-logo') o.st = 1; for (const f in p) if (p[f]) o[f] = p[f]; out.push(o);
  }
  return out.length ? out : null;
}
// shop numbers of TCGplayer: '' the plain card, '1' 1st edition, otherwise by the Cardmarket number of the version
function tpOf(d) {
  const o = {}, V = d.variants_detailed || [], P = (d.pricing && d.pricing.tcgplayer) || {};
  V.forEach((v, i) => { const t = v.thirdParty || {}; if (!t.tcgplayer) return; if (!i) o[''] = t.tcgplayer; if ((v.stamp || []).join() === '1st-edition') o['1'] = o['1'] || t.tcgplayer; if (t.cardmarket && !o[t.cardmarket]) o[t.cardmarket] = t.tcgplayer; });
  if (!o['']) { const q = Object.values(P).find(y => y && y.productId); if (q) o[''] = q.productId; } return o;
}
// a new price of the version this card has; true = it changed
function vrSet(x, i) { const v = x && x.vr && i && i.vs && i.vs.find(q => q.k === x.vr.k); if (!v || (v.e === x.vr.e && v.n === x.vr.n)) return false; x.vr = {k:v.k, n:v.n, e:v.e}; return true; }
const inflight = {};
function cardInfo(id, force) {
  if (isAsiaId(id)) return jaInfo(id.slice(3), force);
  const c = cardCache[id];
  if (!force && c && 'vs' in c && Date.now() - c.t < TTL) return Promise.resolve(c); // without vs = saved before v33, without the versions
  if (inflight[id]) return inflight[id];
  return inflight[id] = queue(() => getJSON(`${API}/cards/${encodeURIComponent(id)}`)).then(d => {
    const cm = d.pricing && d.pricing.cardmarket;
    const v = {t:Date.now(), tr:cm && (num(cm.trend) || num(cm['trend-holo'])), r:d.rarity && d.rarity !== 'None' ? d.rarity : null, e:pickEur(cm), e7:cm && (num(cm.avg7) || num(cm['avg7-holo'])), e30:cm && (num(cm.avg30) || num(cm['avg30-holo'])), lo:cm && (num(cm.low) || num(cm['low-holo'])), n:d.name, img:d.image || null, s:d.set && d.set.name, sid:d.set && d.set.id, pid:(cm && num(cm.idProduct)) || null, l:d.localId, il:d.illustrator || null, vs:versOf(d), tp:tpOf(d)};
    cardCache[id] = v; delete inflight[id]; persistCache(); return v;
  }).catch(err => { delete inflight[id]; throw err; });
}
let cacheT = null;
function persistCache() {
  clearTimeout(cacheT);
  cacheT = setTimeout(() => {
    const keys = Object.keys(cardCache);
    if (keys.length > 3000) keys.sort((a, b) => cardCache[a].t - cardCache[b].t).slice(0, keys.length - 2500).forEach(k => delete cardCache[k]);
    save(LS.cache, cardCache);
  }, 500);
}
async function loadRate() {
  if (rateInfo.date === todayStr() && rateInfo.usd) return;
  try {
    const d = await getJSON('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CZK,USD');
    if (d.rates && d.rates.CZK) { rateInfo = {rate:d.rates.CZK, usd:d.rates.USD || 1.07, date:todayStr(), src:d.date}; save(LS.rate, rateInfo); render(); }
  } catch {}
}
async function loadSets() {
  loadPacks();
  try {
    sets = (await getJSON(`${API}/sets?sort:field=releaseDate&sort:order=DESC`)).filter(s => !POCKET.test(s.id) && !/pocket/i.test(s.name));
    setsErr = null;
  } catch { setsErr = 'Nepodařilo se načíst kolekce. Zkontroluj internet.'; }
  if (view === 'novy') renderWizard(); else if (view === 'sady' && !setSel) renderSets(); else if (['boxy', 'mojeboxy', 'nanecisto', 'penize', 'domu'].includes(view) && !nc) render(); // logos of the sets
  loadLive();
  try {
    const ser = (await getJSON(`${API}/series`)).filter(s => !/pocket/i.test(s.name) && s.id !== 'tcgp');
    const det = await Promise.all(ser.map(s => getJSON(`${API}/series/${encodeURIComponent(s.id)}`).catch(() => null)));
    det.forEach(d => d && (d.sets || []).forEach(x => seriesOf[x.id] = {id:d.id, name:d.name}));
    if (view === 'novy' && draft.step === 1) renderSetGrid(true); else if (view === 'sady' && !setSel && setTab === 'all') renderSetAll(true);
  } catch {}
}
// ---- image fallback: TCGdex lacks pictures for some cards (RGB Mews, Classic Collection…) -> pokemontcg.io
let imgStore = load(LS.img, {});
// prebuilt map of pictures TCGdex is missing (Shiny Vault, Trainer/Galarian Gallery, Classic Collection, RGB Mews…)
let imgStatic = {};
const staticImg = id => { const v = imgStatic[id]; return !v ? null : v.startsWith('p:') ? `https://images.pokemontcg.io/${v.slice(2)}.png` : v.startsWith('http') ? v : `https://images.scrydex.com/pokemon/${v}/small`; };
let ptcgSets = null, ptcgSetsP = null;
const PTCG = 'https://api.pokemontcg.io/v2';
async function retry(fn, n = 5) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= n - 1) throw e; await sleep(900 * (i + 1)); } } }
const toks = x => new Set(norm(x).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean));
function bestPtcgSet(name, date) {
  const a = toks(name), d = String(date || '').replace(/-/g, '/');
  let best = null, bs = 0;
  for (const p of ptcgSets || []) {
    const b = toks(p.name); let inter = 0; a.forEach(t => b.has(t) && inter++);
    let sc = 2 * inter / (a.size + b.size - inter || 1);
    if (d && p.releaseDate === d) sc += 0.5;
    if (sc > bs) { bs = sc; best = p; }
  }
  return bs >= 1 ? best : null;
}
const noZero = x => String(x || '').replace(/^0+(?=.)/, '').toLowerCase();
async function fillImages(name, date, cards) {
  let changed = false;
  cards.forEach(c => { if (!c.image && imgStore[c.id]) { c.image = imgStore[c.id]; changed = true; } });
  const need = cards.filter(c => !c.image);
  if (!need.length) return changed;
  try {
    if (!ptcgSets) { ptcgSetsP = ptcgSetsP || retry(() => getJSON(`${PTCG}/sets?select=id,name,releaseDate&pageSize=250`)).then(d => d.data || []).catch(e => { ptcgSetsP = null; throw e; }); ptcgSets = await ptcgSetsP; }
    const ps = bestPtcgSet(name, date); if (!ps) return changed;
    const list = (await retry(() => getJSON(`${PTCG}/cards?q=set.id:${encodeURIComponent(ps.id)}&select=id,name,number,images&pageSize=250`))).data || [];
    need.forEach(c => {
      const same = list.filter(x => norm(x.name) === norm(c.name));
      const m = (same.length === 1 ? same[0] : null) || same.find(x => noZero(x.number) === noZero(c.localId)) || list.find(x => noZero(x.number) === noZero(c.localId) && norm(x.name).split(' ')[0] === norm(c.name).split(' ')[0]);
      if (m && m.images && m.images.small) { c.image = imgStore[c.id] = m.images.small; changed = true; }
    });
    save(LS.img, imgStore);
  } catch {}
  return changed;
}
const fixing = {};
function fixImage(id) {
  if (isAsiaId(id)) return;
  if (fixing[id]) return fixing[id];
  const sid = setIdOf(id);
  const known = (setCards[PARENT[sid] || sid] || {cards:[]}).cards.find(c => c.id === id) || (cardCache[id] && {name:cardCache[id].n, localId:cardCache[id].l});
  return fixing[id] = (async () => {
    const det = await getJSON(`${API}/sets/${encodeURIComponent(sid)}`).catch(() => null);
    if (!det) return;
    const br = (det.cards || []).filter(c => c.id === id).map(c => ({id, name:c.name, localId:c.localId, image:null}));
    if (!br.length && known) br.push({id, name:known.name, localId:known.localId, image:null});
    delete imgStore[id];
    if (!(await fillImages(det.name, det.releaseDate, br)) || !br[0].image) return;
    document.querySelectorAll(`img[data-cid="${CSS.escape(id)}"]`).forEach(im => { im.src = imgSrc(br[0].image, im.dataset.q || 'low'); im.style.visibility = ''; });
    Object.values(setCards).forEach(e => e.cards && e.cards.forEach(c => { if (c.id === id) c.image = br[0].image; }));
  })().catch(() => {});
}
let rarStore = load(LS.rar, {});
async function setRarities(sid) {
  const c = rarStore[sid];
  if (c && Date.now() - c.t < 30 * 24 * 3600e3) return c.m;
  const lists = await Promise.all(ALL_RARS.map(r => getJSON(`${API}/cards?set.id=eq:${encodeURIComponent(sid)}&rarity=eq:${encodeURIComponent(r)}`).then(l => [r, l]).catch(() => [r, null])));
  const m = {};
  lists.forEach(([r, l]) => Array.isArray(l) && l.forEach(x => m[x.id] = r));
  if (lists.every(([, l]) => l !== null)) { rarStore[sid] = {t:Date.now(), m}; const ks = Object.keys(rarStore); if (ks.length > 60) delete rarStore[ks.sort((a, b) => rarStore[a].t - rarStore[b].t)[0]]; save(LS.rar, rarStore); }
  return m;
}
// a card with no rarity inside a special subset gets the subset's own label
const subsetRarity = name => /classic collection/i.test(name) ? 'Classic Collection' : /radiant collection/i.test(name) ? 'Radiant Collection' : null;
// the second one who asks waits for the same download
const setCardsP = {};
function ensureSetCards(id) { if (!id) return Promise.resolve(); if (setCards[id] && !setCards[id].err) return setCardsP[id] || Promise.resolve(); return setCardsP[id] = loadSetCards(id); }
async function loadSetCards(id) {
  const e = setCards[id] = {cards:[], rar:{}, subs:[], ready:false, err:null}, ak = asiaKey(id);
  if (ak) {
    try { const X = await loadAsia(ak.lang); e.cards = X.cards.filter(c => c.sid === ak.sid && !c.x).map(asiaBrief); e.cards.forEach(c => { if (c._a.r) e.rar[c.id] = c._a.r; }); e.ready = true; }
    catch { e.err = 'Karty této sady se nepodařilo načíst. Zkontroluj internet a otevři krok znovu.'; }
    if (view === 'novy' && draft.step === 3) renderHitsStep();
    return;
  }
  try {
    const ids = [id, ...(SUBSETS[id] || [])];
    const parts = await Promise.all(ids.map(async (sid, i) => {
      const [s, m] = await Promise.all([getJSON(`${API}/sets/${encodeURIComponent(sid)}`), setRarities(sid)]);
      return {sid, main:i === 0, s, m};
    }));
    parts.forEach(({sid, main, s, m}) => {
      const nm = String(s.name || sid), cut = nm.replace((parts[0].s.name || '') + ' ', '').trim();
      const short = main ? null : cut !== nm ? cut : subsetRarity(nm) || nm;
      if (!main) e.subs.push({id:sid, name:short});
      const fb = subsetRarity(s.name || '');
      const mine = [];
      (s.cards || []).forEach(c => {
        const o = main ? c : Object.assign({}, c, {_sub:sid, _subName:short});
        if (staticImg(o.id)) o.image = staticImg(o.id); else if (!o.image && imgStore[o.id]) o.image = imgStore[o.id];
        e.cards.push(o); mine.push(o);
        const r = m[c.id] || fb; if (r) e.rar[c.id] = r;
      });
      if (mine.some(c => !c.image)) fillImages(nm, s.releaseDate, mine).then(ch => { if (ch && view === 'novy' && draft.step === 3) renderGallery(); });
    });
    e.ready = true;
  } catch { e.err = 'Karty této sady se nepodařilo načíst. Zkontroluj internet a otevři krok znovu.'; }
  if (view === 'novy' && draft.step === 3) renderHitsStep();
}
// live banner data: chase cards of the newest sets
async function loadLive() {
  if (live && live.news && Date.now() - live.t < 3 * 3600e3) { renderLiveParts(); return; }
  try {
    const d = await getJSON('data/live.json?d=' + todayStr());
    if (d && d.sets && d.sets.length) { live = Object.assign(d, {t:d.t * 1000}); save(LS.live, live); renderLiveParts(); return; }
  } catch {}
  if (live && Date.now() - live.t < TTL && live.sets && live.sets.length) { renderLiveParts(); return; }
  const cand = sets.filter(s => !/promo|energy|classic|trainer kit|mcdonald|black star/i.test(s.name)).slice(0, 3);
  if (!cand.length) return;
  try {
    const out = [];
    for (const s of cand) {
      const lists = await Promise.all(CHASE_RARS.map(r => getJSON(`${API}/cards?set.id=eq:${encodeURIComponent(s.id)}&rarity=eq:${encodeURIComponent(r)}`).catch(() => [])));
      let cards = lists.flat().filter(Boolean);
      if (cards.length < 3) cards = cards.concat((await getJSON(`${API}/cards?set.id=eq:${encodeURIComponent(s.id)}&rarity=eq:Ultra%20Rare`).catch(() => [])) || []);
      cards = cards.slice(0, 24);
      const infos = await Promise.all(cards.map(c => cardInfo(c.id).then(i => ({id:c.id, n:c.name, img:staticImg(c.id) || imgStore[c.id] || c.image || i.img, e:i.e, e7:i.e7, e30:i.e30, r:i.r})).catch(() => null)));
      const top = infos.filter(x => x && x.e).sort((a, b) => b.e - a.e).slice(0, 8);
      if (top.some(c => !c.img)) {
        const det = await getJSON(`${API}/sets/${encodeURIComponent(s.id)}`).catch(() => null);
        const br = top.filter(c => !c.img).map(c => ({id:c.id, name:c.n, localId:c.id.slice(c.id.lastIndexOf('-') + 1), image:null}));
        if (det) await fillImages(det.name, det.releaseDate, br);
        br.forEach(b => { const t = top.find(c => c.id === b.id); if (t && b.image) t.img = b.image; });
      }
      out.push({id:s.id, name:s.name, logo:s.logo || null, total:s.cardCount && s.cardCount.total, top});
    }
    live = {t:Date.now(), sets:out};
    save(LS.live, live);
    renderLiveParts();
  } catch {}
}

// ---- daily data built by the GitHub Action (data/live.json, data/sealed.json) ----
let sealed = null;
async function loadSealed() {
  try { const d = await getJSON('data/sealed.json'); sealed = d; if (view === 'novy' && draft.step === 2) renderProdStep(); } catch {}
}
const sealedOf = sid => sealed && sealed.sets && (sealed.sets[sid] || sealed.sets[PARENT[sid]]) || null;
const liveCard = id => { if (!live) return null; for (const k of ['top', 'up', 'down', 'cheaperEU', 'cheaperUS']) { const c = (live[k] || []).find(x => x.id === id); if (c) return c; } for (const s of live.sets || []) { const c = (s.top || []).find(x => x.id === id); if (c) return Object.assign({s:s.name}, c); } return null; };
const liveHit = c => ({id:c.id, name:c.n, localId:c.l || c.id.slice(c.id.lastIndexOf('-') + 1), image:staticImg(c.id) || imgStore[c.id] || c.img, rarity:c.r, eur:c.e, setId:setIdOf(c.id), setName:c.s || setNm(setIdOf(c.id))});
const miniCard = (c, extra) => `<button type="button" class="mc" data-lcard="${esc(c.id)}">${(staticImg(c.id) || imgStore[c.id] || c.img) ? `<img src="${esc(imgSrc(staticImg(c.id) || imgStore[c.id] || c.img))}" data-cid="${esc(c.id)}" alt="" loading="lazy">` : '<span class="ni"></span>'}<span class="t"><b>${esc(c.n)}</b><small>${esc(c.s || setNm(setIdOf(c.id)))}</small></span>${extra}</button>`;
const agoTs = ts => { const s = Date.now() / 1000 - ts; return s < 3600 ? `před ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `před ${Math.round(s / 3600)} h` : s < 7 * 86400 ? `před ${Math.round(s / 86400)} d` : fmtDate(new Date(ts * 1000).toISOString().slice(0, 10)); };
function liveMoreHTML() {
  if (!live || !live.news) return '';
  const R = rate(), P = {pack:'balíček', bundle:'bundle', etb:'ETB', box:'box'};
  const days = d => Math.ceil((new Date(d) - new Date(todayStr())) / 864e5);
  const pp = (live.perPack || []).slice(0, 10), maxP = Math.max(...pp.map(x => x.czk), 1);
  return `
  ${live.news.length ? `<div class="sh"><h2>Novinky ze světa sběratelů</h2></div>
  <div class="news">${live.news.slice(0, 14).map(n => `<a class="nw" href="${esc(n.u)}" target="_blank" rel="noopener"><small>${esc(n.s)}${n.ts ? ' · ' + agoTs(n.ts) : ''}</small><b>${esc(n.t)}</b></a>`).join('')}</div>` : ''}
  ${live.upcoming && live.upcoming.length ? `<div class="sh"><h2>Chystá se</h2></div><div class="upc">${live.upcoming.map(u => `<div class="up1">${prodImg(u.id || u.name, 'pack') || prodImg(u.name, 'pack') || (u.logo ? `<img src="${esc(u.logo)}.webp" alt="" loading="lazy">` : '')}<div><b>${esc(u.name)}</b><small>${esc(fmtDate(u.date))}</small></div><span class="cd">${days(u.date) > 0 ? `za ${days(u.date)} ${plural(days(u.date), 'den', 'dny', 'dní')}` : 'vychází'}</span></div>`).join('')}</div>` : ''}
  ${(live.up || []).length || (live.down || []).length ? `<div class="sh"><h2>Jak se hýbou ceny</h2><span class="mute" style="font-size:13px">týden proti měsíci, Cardmarket</span></div>
  <div class="mov"><div><h4 class="pos">▲ Rostou</h4>${(live.up || []).slice(0, 6).map(c => miniCard(c, `<span class="pr"><b>${kc(c.e * R)}</b><em class="pos">+${dec(c.ch)} %</em></span>`)).join('')}</div>
  <div><h4 class="neg">▼ Padají</h4>${(live.down || []).slice(0, 6).map(c => miniCard(c, `<span class="pr"><b>${kc(c.e * R)}</b><em class="neg">${dec(c.ch)} %</em></span>`)).join('')}</div></div>` : ''}
  ${(live.top || []).length ? `<div class="sh"><h2>Nejdražší karty z nových sad</h2></div><div class="hscroll">${live.top.map(c => cardTile(liveHit(c), {act:'lcard', setLabel:c.s})).join('')}</div>` : ''}
  ${(live.sets || []).length > 1 ? `<div class="sh"><h2>Nejlepší hity podle sady</h2></div><div class="bysets">${live.sets.slice(0, 8).map(s => `<div class="bs"><div class="bsh">${s.logo ? `<img src="${esc(s.logo)}.webp" alt="" loading="lazy">` : prodImg(s.id, 'pack')}<div><b>${esc(s.name)}</b><small>10 nejdražších karet: ${kc(s.sum10 * R)}</small></div></div>${s.top.slice(0, 3).map(c => miniCard(Object.assign({s:s.name}, c), `<span class="pr"><b>${kc(c.e * R)}</b></span>`)).join('')}</div>`).join('')}</div>` : ''}
  ${pp.length ? `<div class="sh"><h2>Kolik stojí jeden balíček</h2><span class="mute" style="font-size:13px">z ceny boxu/ETB, Cardmarket</span></div>
  <div class="ppack">${pp.map(x => `<button type="button" class="pp" data-quickset="${esc(x.id)}"><span class="n">${esc(x.name)}</span><span class="bar"><i style="width:${Math.max(8, x.czk / maxP * 100)}%"></i></span><b>${kc(x.czk)}</b><small>z ${P[x.via] || x.via}</small></button>`).join('')}</div>` : ''}
  <p class="note">Data se aktualizují jednou denně (${esc(new Date(live.t).toLocaleString('cs-CZ', {day:'numeric', month:'numeric', hour:'2-digit', minute:'2-digit'}))}). Ceny karet i zavřených produktů: Cardmarket (Evropa), novinky: PokeBeach a Google News.</p>`;
}

// ---------------- how much a price can be trusted, Czech prices ----------------
// sources of one card's price side by side: close together = a price to rely on
function trustBox(i, lang, J, est, K, now) {
  const R = rate(), V = i ? [i.tr, i.e7, i.e30].filter(v => v > 0) : [], why = [];
  let lvl = 2;
  if (V.length < 2) { lvl = 1; why.push('Je k ní jen jeden údaj o ceně, takže se nedá s ničím porovnat.'); }
  else { const sp = Math.max(...V) / Math.min(...V); if (sp > 1.8) { lvl = 0; why.push('Ceny se hodně liší. Karta se buď prodává málo, nebo se její cena teď rychle mění. Než ji prodáš nebo koupíš, podívej se na skutečné nabídky.'); } else if (sp > 1.3) { lvl = 1; why.push('Ceny se trochu liší, ber ji jako přibližnou.'); } }
  if (i && i.lo > 0 && i.e > 0 && i.lo > i.e * 1.6) { lvl = 0; why.push(`Nejlevnější nabídka na Cardmarketu je teď ${kc(i.lo * K * R)}, takže za tuhle cenu ji nejspíš neseženeš.`); }
  if (est) { lvl = 0; why.push(`Pro tuhle kartu cenu nemám, počítám ji z anglické verze × ${dec(coef(lang) * 100, 0)} %.`); }
  else if (J && lang !== 'ja') { lvl = Math.min(lvl, 1); why.push(`Počítám ji z japonské ceny podle poměru jazyků (${langOf(lang).c} ${dec(coef(lang) * 100, 0)} %, JP ${dec(coef('ja') * 100, 0)} %).`); }
  else if (!J && lang !== 'en') { lvl = Math.min(lvl, 1); why.push(`Je to odhad pro ${LANG_ADJ[lang]} karty: ${dec(coef(lang) * 100, 0)} % ceny, kterou má Cardmarket pro všechny jazyky dohromady. Poměr změníš v Nastavení.`); }
  if (lvl === 2) why.push('Trend i průměry z Cardmarketu se shodují.');
  const lo = Math.min(...V) * K * R, hi = Math.max(...V) * K * R;
  return `<div class="ptr p${lvl}"><div><b>${['Jen hrubý odhad', 'Orientační cena', 'Spolehlivá cena'][lvl]}</b>${V.length > 1 && hi - lo >= 1 ? `<span>prodává se za ${kc(lo)} – ${kc(hi)}</span>` : ''}</div><p>${why.join(' ')}</p></div>`;
}
// what the user saw on Czech marketplaces: kept as the card's own price, and from all of them how Czech prices differ from Cardmarket
const CZS = [['cm', 'Cardmarket'], ['vinted', 'Vinted'], ['bazos', 'Bazoš'], ['fb', 'Facebook'], ['jinde', 'jinde']];
const czName = k => (CZS.find(c => c[0] === k) || [0, 'tvoje cena'])[1];
const czK = () => { const k = Number(settings.czK); return k > 0 && k <= 3 ? k : 1; };
function czStats() {
  const R = rate(), L = [], add = (x, lang) => { if (!x || x.override == null || x.override === '' || x.ovs === 'cm' || !CZS.some(c => c[0] === x.ovs)) return; const m = hitEurAdj(x, lang) * R; if (m >= 20) L.push(Number(x.override) / m); };
  owned.forEach(x => add(x, x.lang)); openings.forEach(o => (o.hits || []).forEach(h => add(h, o.lang)));
  if (L.length < 3) return {n:L.length, k:null};
  L.sort((a, b) => a - b); return {n:L.length, k:Math.round(L[L.length >> 1] * 100) / 100};
}
// what cards in one language really cost, from the Cardmarket prices the user wrote down: share of the common price
function lgStats(lang) {
  const R = rate(), L = [], add = (x, l) => { if (l !== lang || !x || x.ovs !== 'cm' || !(Number(x.override) > 0)) return; const m = hitEurAdj(x, l) * R / coef(l); if (m >= 20) L.push(Number(x.override) / m); };
  owned.forEach(x => add(x, x.lang)); openings.forEach(o => (o.hits || []).forEach(h => add(h, o.lang)));
  if (L.length < 3) return {n:L.length, k:null}; L.sort((a, b) => a - b); return {n:L.length, k:Math.round(Math.max(0.1, Math.min(2, L[L.length >> 1])) * 100) / 100};
}
const CM_LID = {en:1, fr:2, de:3, es:4, it:5, ja:7, pt:8}, LANG_ADJ = {en:'anglické', de:'německé', fr:'francouzské', it:'italské', es:'španělské', pt:'portugalské'};
// the page of exactly this card (or its version) on Cardmarket, offers in the language of the card
const cmUrl = (id, lang, vr, q) => { const n = vr && /^\d+$/.test(vr.k) ? vr.k : (cardCache[id] || {}).pid; return n ? `https://www.cardmarket.com/en/Pokemon/Products?idProduct=${n}&language=${CM_LID[lang] || 1}&minCondition=2` : `https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=${encodeURIComponent(q)}`; };
function lgBlock(ref, h, en, lang) {
  if (!EU(lang) && lang !== 'en' || isJaLoc(h.loc)) return ''; if (lang === 'en') return '';
  const r = ref && cgRec(ref), x = r && r.x, st = lgStats(lang), k = coef(lang), A = LANG_ADJ[lang];
  return `<div class="lgb"><b>Kolik stojí ${A} karty</b><p>Cardmarket dává aplikacím jen jednu cenu pro všechny jazyky dohromady. ${A[0].toUpperCase() + A.slice(1)} karty z ní počítám jako <b>${dec(k * 100, 0)} %</b>. Přesnou cenu uvidíš přímo u nabídek, stačí filtr na jazyk.</p>
    <a class="btn sm" href="${esc(cmUrl(h.id, lang, h.vr, en + ' ' + (h.localId || '')))}" target="_blank" rel="noopener">Ukázat ${A} nabídky</a>${x ? '<p class="mute">Zapiš ji pak níž do „Za kolik jsi ji viděl“ a počítám s ní.</p>' : ''}
    ${st.k && Math.abs(st.k - k) >= 0.02 ? `<div class="czhas"><span>Podle ${st.n} cen, které jsi zapsal z Cardmarketu, stojí ${A} karty asi <b>${dec(st.k * 100, 0)} %</b> společné ceny.</span><button type="button" class="btn sm" data-lgon="${lang}|${st.k}">Počítat s tím</button></div>` : ''}</div>`;
}
let czSrc = 'vinted', czPick = false, cardLast = null; // czPick = the place was chosen by hand
function czBlock(ref, h, en, lang, now) {
  if (EU(lang) && !czPick) czSrc = 'cm'; else if (!czPick) czSrc = 'vinted';
  const r = ref && cgRec(ref), x = r && r.x, q = `${en} ${h.localId || ''}`.trim(), k = czK(), st = x ? czStats() : null;
  const has = x && x.override != null && x.override !== '' && CZS.some(c => c[0] === x.ovs);
  const tip = st && st.k && !(settings.czK > 0) ? `<div class="czhas"><span>Podle ${st.n} tvých cen se karty v Česku prodávají asi za <b>${dec(st.k * 100, 0)} %</b> ceny z Cardmarketu.</span><button type="button" class="btn sm" data-czon="${st.k}">Počítat sbírku v českých cenách</button></div>` : '';
  return `<div id="czB"><h3 style="font-size:16px;margin:18px 0 0">Kolik stojí v Česku</h3>
    <p class="note" style="margin:6px 0 0">Ceny nahoře jsou z Cardmarketu. Na Vintedu a Bazoši bývají jiné, podívej se:</p>
    <div class="links"><a href="https://www.vinted.cz/catalog?search_text=${encodeURIComponent(q)}&order=price_low_to_high" target="_blank" rel="noopener">Vinted</a><a href="https://www.bazos.cz/search.php?hledat=${encodeURIComponent(q)}" target="_blank" rel="noopener">Bazoš</a><a href="${esc(isJaLoc(h.loc) ? `https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=${encodeURIComponent(en)}` : cmUrl(h.id, lang, h.vr, en))}" target="_blank" rel="noopener">Cardmarket</a></div>
    ${k !== 1 && !has && now ? `<p class="note" style="margin:8px 0 0">Ve sbírce ji počítám v českých cenách (${dec(k * 100, 0)} % Cardmarketu): <b>${kc(now * k)}</b>. Změníš v Nastavení.</p>` : ''}
    ${!x ? '' : has ? `<div class="czhas"><span>Počítám s tvou cenou <b>${kc(Number(x.override))}</b> (${esc(czName(x.ovs))}${x.ovt ? ', ' + esc(fmtDate(x.ovt)) : ''}).</span><button type="button" class="btn sm ghost" data-czdel="${esc(ref)}">Zrušit</button></div>${tip}` :
    `<p class="note" style="margin:10px 0 0">Viděl jsi ji někde nabízenou nebo prodanou? Zapiš cenu a aplikace bude počítat s ní.</p>
    <div class="chips" style="margin-top:8px">${CZS.map(c => `<button type="button" class="chip" data-czs="${c[0]}" aria-pressed="${c[0] === czSrc}">${c[0] === 'jinde' ? 'Jinde' : c[1]}</button>`).join('')}</div>
    <div class="frow czf"><div class="field money"><label for="czV">Za kolik jsi ji viděl</label><input type="number" id="czV" min="0" step="1" inputmode="numeric" placeholder="${now ? Math.round(now) : ''}"></div><button type="button" class="btn sm" data-czsave="${esc(ref)}">Uložit cenu</button></div>${tip}`}</div>`;
}
// the PSA 10 price the user really saw (eBay, PSA auctions) instead of the estimate
function p10Block(ref, en, no, g) {
  const r = ref && cgRec(ref), x = r && r.x; if (!x) return '';
  return Number(x.p10) > 0 ? `<div class="czhas"><span>PSA 10 počítám s cenou <b>${kc(Number(x.p10))}</b>, kterou jsi zapsal${x.p10t ? ' ' + esc(fmtDate(x.p10t)) : ''}.</span><button type="button" class="btn sm ghost" data-p10del="${esc(ref)}">Zrušit</button></div>`
    : `<div class="frow czf"><div class="field money"><label for="p10V">Skutečná cena PSA 10, kterou jsi viděl</label><input type="number" id="p10V" min="0" step="1" inputmode="numeric" placeholder="odhad ${Math.round(g.psa10 * rate())}"></div><button type="button" class="btn sm" data-p10save="${esc(ref)}">Uložit cenu</button></div>`;
}
function cardAgain() { if (!cardLast || !$('dlg').open) return; const b = document.querySelector('#dlg .sbd'), y = b ? b.scrollTop : 0; openCard(cardLast.h, cardLast.lang, cardLast.ctx); const b2 = document.querySelector('#dlg .sbd'); if (b2) b2.scrollTop = y; }
function czDo(d) {
  if (d.czs) { czSrc = d.czs; czPick = true; document.querySelectorAll('[data-czs]').forEach(b => b.setAttribute('aria-pressed', b.dataset.czs === czSrc)); return true; }
  if (d.lgon) { const [l, k] = d.lgon.split('|'); settings.coef = Object.assign({}, settings.coef, {[l]:Number(k)}); save(LS.set, settings); cardAgain(); render(); toast(`${LANG_ADJ[l][0].toUpperCase() + LANG_ADJ[l].slice(1)} karty teď počítám jako ${dec(k * 100, 0)} % společné ceny.`); return true; }
  if (d.czon) { settings.czK = Number(d.czon); save(LS.set, settings); cardAgain(); render(); return true; }
  const ref = d.czsave || d.czdel || d.p10save || d.p10del; if (!ref) return false;
  const r = cgRec(ref); if (!r) return true; const x = r.x;
  if (d.czsave || d.p10save) { const el = $(d.czsave ? 'czV' : 'p10V'), v = Math.round(Number(el && el.value)); if (!(v > 0)) { if (el) { el.focus(); el.setAttribute('aria-invalid', 'true'); } return true; }
    if (d.czsave) { x.override = v; x.ovs = czSrc; x.ovt = todayStr(); } else { x.p10 = v; x.p10t = todayStr(); } }
  else if (d.czdel) { x.override = null; delete x.ovs; delete x.ovt; }
  else { delete x.p10; delete x.p10t; }
  r.save(); cardAgain(); render(); return true;
}

// ---------------- real sales of graded cards (PokeInvest) ----------------
// Needs the person's own free key. It stays only in this device: it is not part of the settings, so it goes neither to the account nor to a backup.
const PI = {key:String(load('pot.pikey.v1', '') || ''), C:load('pot.pi.v1', {}), use:load('pot.piuse.v1', {}), err:'', busy:new Set(), run:null}, PI_TTL = 14 * 864e5;
// 1st edition of Base Set shares its shop number with Shadowless, so the holos have their own numbers here
const PI1 = {1:4524, 2:4539, 3:4559, 4:4563, 5:4578, 6:4659, 7:4666, 8:4698, 9:4720, 10:4730, 11:4733, 12:4743, 13:4801, 14:4821, 15:4876, 16:4900};
const PI_LINK = '<a href="https://www.pokeinvest.io" target="_blank" rel="noopener">Prices by PokeInvest</a>';
// which printing of the card: '' the plain one, 'r' reverse holo, '1' 1st edition, otherwise the product number of the version. null = cannot be told apart
const piVer = x => isEd1(x) ? '1' : !x || !x.vr ? '' : x.vr.k === 'r' ? 'r' : /Shadowless/.test(x.vr.n || '') ? null : String(x.vr.k);
const piKeyOf = (id, x) => { const v = piVer(x); return !id || isAsiaId(id) || v == null ? null : id + '|' + v; };
const piOk = lang => lang === 'en' || EU(lang);
const piOld = k => { const e = PI.C[k]; return !e || Date.now() - e.t > PI_TTL; };
// prices of a card that are already here, {g:{PSA:{10:[usd, sales, days, last sale only, date, low, high]}}, …} or null
const piGet = (x, lang) => { const k = x && piOk(lang) && !(x.loc && isJaLoc(x.loc)) && piKeyOf(x.id, x), e = k && PI.C[k]; return e && e.g ? e : null; };
const usdEur = v => v / (rateInfo.usd || 1.07);
const piN = g => ({'10B':10.2, '10P':10.1})[g] || parseFloat(g);
const piRow = (P, c, g) => { const q = P && P.g[c]; if (!q) return null; return q[piN(g)] || (g === '10P' && c === 'BGS' && q[10]) || null; }; // Beckett 10 is always Pristine
const piEur = (P, c, g) => { const q = piRow(P, c, g); return q ? usdEur(q[0]) : 0; };
// only what can be trusted: no single sale older than a year, and a higher grade is never cheaper than a lower one (the thinner of the two is left out)
function piClean(L) {
  const G = {}, lim = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  for (const q of L || []) {
    const v = Number(q.median_usd), one = q.basis === 'last' ? 1 : 0, d = (q.newest_sale && q.newest_sale.date) || '', t = String(q.grade || ''), n = /black/i.test(t) ? 10.2 : /pristine/i.test(t) ? 10.1 : parseFloat(t);
    if (!(v > 0) || !(n >= 1) || !q.grader || (one && !(d >= lim))) continue;
    (G[q.grader] = G[q.grader] || {})[n] = [v, Number(q.sales) || 1, Number(q.window_days) || 0, one, d, Number(q.low_usd) || 0, Number(q.high_usd) || 0];
  }
  for (const c in G) for (;;) {
    const K = Object.keys(G[c]).map(Number).sort((a, b) => a - b), i = K.findIndex((k, j) => j && G[c][k][0] < G[c][K[j - 1]][0]); if (i < 0) break;
    const a = G[c][K[i]], b = G[c][K[i - 1]], w = q => (q[3] ? 0 : 1000) + q[1]; delete G[c][w(a) < w(b) ? K[i] : K[i - 1]];
  }
  for (const c in G) if (!Object.keys(G[c]).length) delete G[c];
  return Object.keys(G).length ? G : null;
}
const PI_ERR = {key:'PokeInvest tenhle klíč nepoznal. Zkopíruj ho znovu celý, bez mezer.', limit:'Klíč má na tenhle měsíc vyčerpaná načtení. Další ceny přibudou příští měsíc.', net:'PokeInvest teď neodpovídá. Zkus to za chvíli.'};
async function piCall(card, key = PI.key) {
  let q; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000);
  try {
    try { q = await fetch('https://www.pokeinvest.io/api/prices/' + encodeURIComponent(card), {headers:{'X-API-Key':key}, signal:stop.signal, credentials:'omit'}); } catch { throw new Error('net'); }
    const u = Number(q.headers.get('X-Calls-Used')), l = Number(q.headers.get('X-Calls-Limit')); if (l > 0) { PI.use = {u, l, m:todayStr().slice(0, 7)}; save('pot.piuse.v1', PI.use); }
    if (q.status === 404) return null; if (q.status === 401 || q.status === 403) throw new Error('key'); if (q.status === 429) throw new Error('limit'); if (!q.ok) throw new Error('net');
    try { return await q.json(); } catch { throw new Error('net'); }
  } finally { clearTimeout(t); }
}
// the same card in the database of pokemontcg.io, when the shop number is not known
const piPtcg = id => { const i = id.lastIndexOf('-'), n = id.slice(i + 1).replace(/^0+(?=\d)/, ''); return id.slice(0, i).replace(/^(sv|me)0(\d)/, '$1$2').replace('.5', 'pt5') + '-' + n; };
async function piLoad(x) {
  const id = x.id, ver = piVer(x), k = piKeyOf(id, x); if (!k) return null;
  let c = await cardInfo(id); if (!('tp' in c)) c = await cardInfo(id, true);
  const tp = c.tp || {}, own = ver && ver !== 'r' && ver !== '1', no = v => String(v || '').replace(/\/.*/, '').replace(/\D/g, '').replace(/^0+/, ''), br = n => (/\[([^\]]*)\]/.exec(n || '') || ['', ''])[1];
  const fits = n => ver === 'r' ? /reverse/i.test(br(n)) : ver === '1' ? /1st ed/i.test(br(n)) : own || !/1st ed|reverse|shadowless|error/i.test(br(n));
  let d = null; const put = e => { PI.C[k] = Object.assign({t:Date.now()}, e); piSave(); return PI.C[k]; };
  if (own && (!tp[ver] || tp[ver] === tp[''])) return put({}); // this version is not sold under a number of its own: nothing to ask for
  d = await piCall(own ? tp[ver] : (ver === '1' && tp['1']) || tp[''] || piPtcg(id)); if (!d && !own && tp['']) d = await piCall(piPtcg(id));
  if (d && !fits(d.name)) { const o = (d.other_printings || []).find(q => fits(q.name)), a = o ? o.pokeinvest_id : ver === '1' && /^base1-\d+$/.test(id) && PI1[id.slice(6)] ? 'pi_' + PI1[id.slice(6)] : null; d = a ? await piCall(a) : null; }
  // the right card? its name and number have to agree
  const nm = d && norm(String(d.name || '').replace(/\[.*?\]|#.*/g, '')).replace(/[^a-z0-9]/g, ''), w = norm(c.n || '').split(/[^a-z0-9]+/).filter(q => q.length > 2)[0] || '', num = d && /#\s*(\S+)\s*$/.exec(d.name || '');
  if (!d || !fits(d.name) || (w && !nm.includes(w)) || (num && no(num[1]) && no(c.l) && no(num[1]) !== no(c.l))) return put({});
  const g = piClean(d.graded), P = d.population || {};
  return put(g ? {g, u:/^https:\/\/www\.pokeinvest\.io\//.test(d.page_url || '') ? d.page_url : '', n:d.name, p:P.psa_total ? [P.psa_10 || 0, P.psa_total] : 0} : {});
}
function piSave() { const K = Object.keys(PI.C); if (K.length > 1500) K.sort((a, b) => PI.C[a].t - PI.C[b].t).slice(0, K.length - 1300).forEach(k => delete PI.C[k]); save('pot.pi.v1', PI.C); piFoot(); }
const piFoot = () => { const f = $('piF'); if (f) f.innerHTML = Object.values(PI.C).some(e => e.g) ? ` Skutečné prodeje gradovaných karet: ${PI_LINK}.` : ''; };
const piWants = (x, lang) => { const k = PI.key && x && piOk(lang) && !(x.loc && isJaLoc(x.loc)) && piKeyOf(x.id, x); return k && piOld(k) ? k : null; };
// an open card asks for its own prices
function piCard(x, lang) {
  const k = piWants(x, lang); if (!k || PI.err || PI.busy.has(k)) return; PI.busy.add(k); const me = cardLast;
  piLoad(x).catch(e => { if (PI_ERR[e.message]) { PI.err = e.message; if (e.message === 'net') setTimeout(() => { if (PI.err === 'net') PI.err = ''; }, 60000); } }).finally(() => {
    PI.busy.delete(k); const a = document.activeElement, d = $('dlg');
    if (cardLast !== me || !d.open || !$('piL')) return; // another card, or closed
    if (a && d.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { a.addEventListener('blur', () => setTimeout(() => { if (cardLast === me && d.open && $('piL') && !d.contains(document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) ? document.activeElement : null)) cardAgain(); }, 300), {once:true}); return; }
    cardAgain();
  });
}
// cards of the person that have no prices yet, the dearest first
function piTodo() {
  const m = new Map(); allRecs().filter(q => q.q > 0).forEach(q => { const k = piWants(q.x, q.lang), v = rawValue(q.x, q.lang); if (k && !(m.has(k) && m.get(k).v >= v)) m.set(k, {x:q.x, v}); });
  return [...m.values()].sort((a, b) => b.v - a.v).map(q => q.x);
}
const piLeft = () => PI.use.l && PI.use.m === todayStr().slice(0, 7) ? Math.max(0, PI.use.l - PI.use.u) : 1000;
async function piAll() {
  if (PI.run || !PI.key) return; PI.err = ''; const L = piTodo().slice(0, Math.max(0, Math.floor(piLeft() * .8))), me = PI.run = {n:L.length, i:0, ok:0};
  piBox();
  for (const x of L) { if (PI.run !== me) return; try { const e = await piLoad(x); if (e && e.g) me.ok++; } catch (e) { if (e.message !== 'net' && PI_ERR[e.message]) { PI.err = e.message; break; } if (e.message === 'net' && (me.bad = (me.bad || 0) + 1) > 2) { PI.err = 'net'; break; } } me.i++; piBox(); await sleep(120); }
  if (PI.run !== me) return; PI.run = null; piBox(); if (!$('dlg').open) render(); toast(PI.err ? PI_ERR[PI.err] : `Skutečné prodeje mám u ${me.ok} z ${me.n} ${plural(me.n, 'karty', 'karet', 'karet')}.`); if (PI.err === 'net') PI.err = '';
}
const piHTML = () => {
  const n = PI.key ? piTodo().length : 0, R = PI.run, u = PI.use, have = Object.values(PI.C).filter(e => e.g).length;
  return `<h3 style="font-size:16px;margin-top:22px">Skutečné ceny PSA, CGC a BGS</h3>
    <p class="mute" style="font-size:14px;margin:6px 0 10px">${PI.key ? 'Klíč je uložený. Když otevřeš kartu, načtu k ní skutečné prodeje.' : 'Bez klíče ceny gradovaných karet jen odhaduju. S klíčem od PokeInvest u karet uvidíš, za kolik se opravdu prodaly. Klíč je zdarma, na jejich webu stačí zadat e-mail.'}</p>
    ${PI.key ? '' : '<a class="btn sm" href="https://www.pokeinvest.io/data-api/free" target="_blank" rel="noopener">Získat klíč zdarma</a>'}
    <div class="frow czf"><div class="field"><label for="sPi">Klíč PokeInvest</label><input type="text" id="sPi" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Sem vlož klíč" value="${esc(PI.key)}"></div><button type="button" class="btn sm" data-pisave>${PI.key ? 'Uložit' : 'Ověřit a uložit'}</button></div>
    <p class="note" id="piM" role="status"${PI.err ? ' style="color:var(--bad)"' : ''}>${PI.err ? PI_ERR[PI.err] : PI.key && u.l ? `Tenhle měsíc použito ${u.m === todayStr().slice(0, 7) ? u.u : 0} z ${u.l} načtení. Jedna karta je většinou jedno načtení a platí 14 dní.` : 'Klíč zůstane jen v tomhle zařízení, do zálohy ani do účtu se neukládá.'}</p>
    ${PI.key ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${R ? `<span class="mute" style="font-size:14px;align-self:center"><span class="spin" style="display:inline-block;vertical-align:-4px;margin-right:8px"></span>Načítám ${R.i} z ${R.n}…</span><button type="button" class="btn sm ghost" data-pistop>Zastavit</button>` : n ? `<button type="button" class="btn sm" data-piall>Načíst ceny mých karet (${n})</button>` : ''}<button type="button" class="btn sm ghost" data-pidel>Smazat klíč</button></div>` : ''}
    ${have ? `<p class="note">Ceny mám u ${have} ${plural(have, 'karty', 'karet', 'karet')}. ${PI_LINK}</p>` : ''}`;
};
const piBox = () => { const b = $('piB'); if (b) { const i = $('sPi'), v = i && i.value, f = i && document.activeElement === i; b.innerHTML = piHTML(); if (f) { $('sPi').value = v; $('sPi').focus(); } } };
async function piTry() {
  const v = $('sPi') ? $('sPi').value.replace(/\s+/g, '') : '', m = $('piM'), b = document.querySelector('[data-pisave]'); if (!v) { if (PI.key) piForget(); else if ($('sPi')) $('sPi').focus(); return; }
  if (m) { m.style.color = ''; m.textContent = 'Zkouším klíč…'; } if (b) b.disabled = true;
  let e = ''; try { await piCall('base1-4', v); } catch (q) { e = q.message; }
  if (e === 'key' || (e && e !== 'limit' && e !== 'net')) { if ($('piM')) { $('piM').style.color = 'var(--bad)'; $('piM').textContent = PI_ERR.key; } if (b) b.disabled = false; return; }
  if (e === 'net') { if ($('piM')) { $('piM').style.color = 'var(--bad)'; $('piM').textContent = PI_ERR.net; } if (b) b.disabled = false; return; }
  PI.key = v; PI.err = e; save('pot.pikey.v1', v); piBox(); toast(e ? PI_ERR[e] : 'Klíč funguje.');
}
function piForget() { PI.key = ''; PI.err = ''; PI.run = null; PI.use = {}; ['pot.pikey.v1', 'pot.piuse.v1'].forEach(k => { try { localStorage.removeItem(k); } catch {} }); if ($('sPi')) $('sPi').blur(); piBox(); toast('Klíč je smazaný. Ceny, které už mám, zůstanou.'); }
function piDo(d) {
  if (d.pisave !== undefined) piTry(); else if (d.piall !== undefined) piAll(); else if (d.pidel !== undefined) piForget(); else if (d.pistop !== undefined) { PI.run = null; piBox(); }
  else if (d.piset !== undefined) { openSettings(); const b = $('piB'); if (b) b.scrollIntoView({block:'start'}); } else return false;
  return true;
}
// one line about where the graded prices of an open card come from
function piLine(g, x, lang) {
  if (!piOk(lang) || !x || (x.loc && isJaLoc(x.loc)) || !piKeyOf(x.id, x)) return '';
  const w = piWants(x, lang), P = piGet(x, lang);
  if (w && !PI.err) return '<p class="note" id="piL" role="status"><span class="spin" style="display:inline-block;width:14px;height:14px;vertical-align:-2px;margin-right:6px"></span>Hledám skutečné prodeje…</p>';
  if (P) return `<p class="note" id="piP">${g.en ? `Počítám ze skutečných prodejů anglické verze a z toho, že ${LANG_ADJ[lang]} stojí míň.` : 'Ceny bez vlnovky jsou skutečné prodeje, hlavně z USA.'} ${PI_LINK}</p>`;
  if (PI.key) return `<p class="note">${PI.err ? PI_ERR[PI.err] : 'PokeInvest nemá u téhle karty žádný prodej se známkou, takže ceny jsou odhad.'}</p>`;
  return '<button type="button" class="lnk" data-piset style="margin-top:8px">Chci vidět skutečné prodeje</button>';
}
// everything that was sold with a grade
function piTable(P) {
  if (!P) return ''; const R = Object.entries(P.g).flatMap(([c, q]) => Object.entries(q).map(([n, v]) => ({c, n:+n, v}))).sort((a, b) => (b.c === 'PSA') - (a.c === 'PSA') || a.c.localeCompare(b.c) || b.n - a.n), t = n => n > 10.15 ? '10 Black Label' : n > 10.05 ? '10 Pristine' : dec(n);
  return `<details class="pit"><summary>Všechny prodané známky (${R.length})</summary>${R.map(({c, n, v}) => `<div><span><b>${esc(c)} ${t(n)}</b><small>${v[3] ? `poslední prodej ${esc(fmtDate(v[4]))}` : `${v[1]} ${plural(v[1], 'prodej', 'prodeje', 'prodejů')} za ${v[2]} dní`}</small></span><span><b>${kcE(usdEur(v[0]) * rate())}</b>${!v[3] && v[5] && v[6] > v[5] ? `<small>${kcE(usdEur(v[5]) * rate())} až ${kcE(usdEur(v[6]) * rate())}</small>` : ''}</span></div>`).join('')}${P.p ? `<p class="note">PSA dalo desítku ${P.p[0].toLocaleString('cs-CZ')} z ${P.p[1].toLocaleString('cs-CZ')} ohodnocených kusů.</p>` : ''}${P.u ? `<p class="note"><a href="${esc(P.u)}" target="_blank" rel="noopener">Ukázat prodeje na PokeInvest</a></p>` : ''}</details>`;
}

// ---------------- grading & scoring ----------------
// grading fee and postage for one card, in EUR like the prices
const gradeFee = () => (Number(settings.gradeCost) || 0) + (Number(settings.gradeShip ?? 150) || 0) / rate();
// era of a set: how hard a clean copy is to find decides how much more a PSA 10 costs. v 1996–2003, m EX to Call of Legends, x Black & White and XY, t Sun & Moon, s Sword & Shield, n Scarlet & Violet and later
function grEra(id) {
  id = String(id || '').replace(/^ja:/, '').replace(/~.*/, '');
  if (/^[A-Z]/.test(id) || /^(neo\d|web1|20th)$/.test(id)) { // Asian sets carry their era
    let e = null; for (const l of ['ja', 'ko', 'zh']) { const q = AX(l) && AX(l).setOf.get(id); if (q) { e = q.era; break; } }
    if (/^(PMCG|neo|E\d|VS|web)/.test(id)) return 'v';
    if (e != null) return ['m', 'x', 'x', 't', 's', 'n', 'n'][e] || 'n';
    return /^(SV|M\d)/.test(id) ? 'n' : /^S\d/.test(id) ? 's' : /^(SM|AS|AC)/.test(id) ? 't' : /^(XY|CP|BW)/.test(id) ? 'x' : /^(ADV|PCG|DP|L\d|LL|BS)/.test(id) ? 'm' : 'n';
  }
  if (/^\d{4}/.test(id)) return /(bw|xy)/.test(id) ? 'x' : /swsh/.test(id) ? 's' : /sm/.test(id) ? 't' : 'n';
  if (/^(base|gym|neo|si1|lc|ecard|wp$|sp$|bog)/.test(id)) return 'v';
  if (/^(ex[u\d]|np$|pop|tk-(ex|dp|hs)|dp|pl\d|ru1|hgss|col1)/.test(id)) return 'm';
  if (/^(bw|dv1|rc$|xy|dc1|g1|tk-(bw|xy)|misc|jumbo)/.test(id)) return 'x';
  if (/^(sm|det1|tk-sm)/.test(id)) return 't';
  return /^(swsh|cel25|fut)/.test(id) ? 's' : 'n';
}
// PSA 10 in EUR = k × (price without a grade)^b. Measured in December 2026 on 409 cards of 45 sets (raw price of Cardmarket against sold PSA 10s; m, x and t only from a few dozen sales).
// min = at least this many times the raw price, lo = nobody sells a PSA 10 for less, r9 = how much of it a PSA 9 brings, p = how often a clean looking copy gets 10, 9, 8, sp = most cards are within this many times
const GRM = {v:{k:217, b:.711, min:4, lo:35, r9:1 / 5.6, p:[.02, .15, .3], sp:2.7}, m:{k:217, b:.711, min:4, lo:30, r9:1 / 5.2, p:[.08, .27, .3], sp:3}, x:{k:95, b:.66, min:2.5, lo:20, r9:1 / 5, p:[.18, .4, .27], sp:2.5}, t:{k:45, b:.65, min:2, lo:18, r9:1 / 3.7, p:[.35, .4, .18], sp:2}, s:{k:14.6, b:.637, min:1.8, lo:15, r9:1 / 3, p:[.45, .4, .12], sp:1.7}, n:{k:23.8, b:.595, min:1.8, lo:15, r9:1 / 3, p:[.45, .4, .12], sp:1.8}};
// how much a set differs from its era (same data)
const GRS = {basep:.4, gym1:.6, gym2:.6, neo1:1.8, neo4:.6, ecard1:1.9, ecard2:1.2, ecard3:2.5, swsh1:.85, swsh2:.8, swsh3:.9, swsh8:1.2, swsh11:1.4, sv01:1.6, sv02:1.5, sv03:1.5, 'sv04.5':1.2, sv05:.9, sv06:.85, 'sv06.5':.75, sv07:.75, sv08:.7, sv09:.8, sv10:.7};
// known sale of a card the formula cannot guess: 1st edition Charizard, 990 000 $ (Fanatics Collect, 20. 11. 2026)
const GRX = {'base1-4|1':860000};
const isEd1 = x => !!(x && (x.ed1 || (x.vr && x.vr.n === '1. edice')));
const sig = (v, n) => { if (!(v > 0)) return 0; const p = Math.pow(10, Math.floor(Math.log10(v)) - n + 1); return Math.round(v / p) * p; };
// price of the card without a grade everything graded is counted from: the price the user wrote down, the version he has, his language (EUR)
const gEur = (h, lang) => rawValue(h, lang) / rate();
function graded(eur, setId, ref, lang) {
  if (!(eur > 0)) return null;
  const rc = typeof ref === 'string' ? cgRec(ref) || {} : null, x = rc ? rc.x : ref, R = rate(), p10 = x && Number(x.p10) > 0 ? Number(x.p10) / R : 0; // the PSA 10 price the user saw
  const era = grEra(setId), M = GRM[era], ed1 = isEd1(x), low = (era === 'v' || era === 'm') && x && /^(Common|Uncommon|C|U)$/.test(x.rarity || '');
  let e = M.k * Math.pow(eur, M.b) * (GRS[setId] || 1); if (low) e *= .6; else if (ed1) e *= setId === 'base1' ? 4 : 2;
  if (ed1 && x && GRX[x.id + '|1']) e = GRX[x.id + '|1'];
  // real sales (of the English card, other languages in proportion) go before the formula; the grades without a sale are fitted between them
  const L = lang || (rc && rc.lang), P = L ? piGet(x, L) : null, en = !!P && L !== 'en', f = en ? Math.pow(coef(L), M.b) : 1, rnd = v => sig(v * R, 2) / R, U = n => P ? (en ? rnd(piEur(P, 'PSA', n) * f) : piEur(P, 'PSA', n)) : 0, u10 = U(10), u9 = U(9), low4 = Math.max(U(4), U(3), U(2), U(1)), low6 = Math.max(U(6), U(5), low4), low7 = Math.max(U(7), low6), low8 = Math.max(U(8), low7), low9 = Math.max(u9, low8);
  const est = Math.max(e, eur * M.min, M.lo), two = rnd; // two digits: it is an estimate and should look like one
  const psa10 = p10 || u10 || two(Math.max(u9 ? Math.sqrt(est * u9 / M.r9) : est, low9 * 1.15)), old = era === 'v' || era === 'm';
  const psa9 = Math.min(psa10, u9 || Math.max(low8, eur * (u10 ? 1 : 1.08), two(psa10 * M.r9)));
  const psa8 = Math.min(psa9, U(8) || Math.max(low7, eur, old ? Math.sqrt(eur * psa9) * .9 : 0)), psa7 = Math.min(psa8, U(7) || Math.max(low6, eur * (old ? 1.15 : .8))), psa6 = Math.min(psa7, U(6) || Math.max(low4, eur * (old ? .9 : .6))), psa4 = Math.min(psa6, U(4) || Math.max(low4, eur * (old ? .55 : .45)));
  const [a, b, c] = M.p, ev = a * psa10 + b * psa9 + c * psa8 + (1 - a - b - c) * (old ? Math.min(eur, psa7) : psa7);
  return {psa10, psa9, psa8, psa7, psa6, psa4, real:!!p10, sold:!p10 && !u10 && ed1 && !!GRX[(x || {}).id + '|1'], P, en, r10:!!u10 && !p10 && !en, r9:!!u9 && !en && u9 <= psa10, rb:!en && !!piRow(P, 'BGS', '10P'), rc:!en && !!piRow(P, 'CGC', '10'), bgs10:(en ? rnd(piEur(P, 'BGS', '10P') * f) : piEur(P, 'BGS', '10P')) || (P ? rnd(psa10 * 1.3) : psa10 * 1.3), cgc10:(en ? rnd(piEur(P, 'CGC', '10') * f) : piEur(P, 'CGC', '10')) || (P ? rnd(psa10 * .65) : psa10 * .65), era, old, ed1, clean:a + b, sp:M.sp, w10:M.p[0] / (M.p[0] + M.p[1]), gradeProfit: ev - eur - gradeFee(), psa10Profit: psa10 - eur - gradeFee()};
}
// saved PSA estimates (from Centering): one per measured copy, kept on the card in the collection or on the hit of an opening
const cgList = x => x ? x.cgs || (x.cg ? [x.cg] : []) : [];
const cgEff = c => c.real || c.psa; // the real grade once the card is back
const cgBest = x => cgList(x).reduce((a, c) => !a || cgEff(c) > cgEff(a) ? c : a, null);
const cgPair = v => `${dec(Math.max(v, 100 - v))}/${dec(Math.min(v, 100 - v))}`;
const gradeVal = (n, eur, v) => n >= 10 ? v.psa10 : n >= 9 ? v.psa9 : n >= 8 ? v.psa8 : n >= 7 ? v.psa7 : n >= 5 ? v.psa6 : v.psa4;
function gradeCalc(psa, eur, setId, ref, lang) {
  const v = graded(eur, setId, ref, lang), cost = gradeFee(), val = n => gradeVal(n, eur, v);
  // half the time it ends one grade lower than the photo suggests; a ten is rarer, for old cards much rarer
  const w = psa >= 10 ? Math.min(.5, v.w10) : .5;
  return {val, cost, ev:val(psa) * w + val(psa - 1) * (1 - w) - eur - cost, best:val(psa) - eur - cost};
}
// is it worth sending to PSA: graded prices against the raw card, minus the fee and postage
function psaPanel(eur, setId, ref, lang) {
  const g = graded(eur, setId, ref, lang); if (!g) return '';
  const R = rate(), fee = gradeFee(), p10 = g.psa10 - eur - fee, p9 = g.psa9 - eur - fee, few = p9 > 0 && g.clean < .4, c = p9 > 0 && !few ? 'y' : p10 > 0 ? 'm' : 'n';
  const row = (n, v, p, real) => `<div><span>${n}</span><b>${real ? '' : '~'}${kcE(v * R)}</b>${p != null ? `<small class="${p >= 0 ? 'pos' : 'neg'}">${kcsE(p * R)}</small>` : ''}</div>`;
  return `<div class="psav ${c}"><b>${c === 'y' ? 'Vyplatí se poslat na PSA' : few ? 'Vyplatí se, jen když je opravdu bez vad' : c === 'm' ? 'Vyplatí se, jen když dostane PSA 10' : 'Na PSA se nevyplatí'}</b>
    <p>${c === 'y' ? 'I s PSA 9 jsi po odečtení poplatku a poštovného v plusu.' : few ? `Devítku nebo desítku dostane z takhle starých karet jen malá část, odhadem ${Math.round(g.clean * 100)} ze 100 zachovalých. Změř centering a prohlédni rohy, hrany a povrch.` : c === 'm' ? 'S PSA 9 bys prodělal. Pošli ji, jen když nemá žádnou vadu – změř centering a prohlédni rohy a hrany.' : 'Ani PSA 10 nepokryje poplatek a poštovné. Prodej ji, jak je.'}</p>
    <div class="psag">${row('Bez známky', eur)}${row('PSA 10', g.psa10, p10, g.r10)}${row('PSA 9', g.psa9, p9, g.r9)}<div><span>Grading a poštovné</span><b>−${kc(fee * R)}</b></div></div>
    ${g.psa10 > 450 ? '<p class="note" style="margin:8px 0 0">S PSA 10 by stála přes 450 €, takže nejlevnější služba PSA na ni nestačí a poplatek bude vyšší.</p>' : ''}<p class="note" style="margin:6px 0 0">Zisk je po odečtení ceny karty bez známky. Poplatek a poštovné změníš v Nastavení.</p></div>`;
}
function gradeWorth(psa, eur, setId, ref, lang) {
  const {val, cost, ev, best} = gradeCalc(psa, eur, setId, ref, lang), R = rate();
  return `<div class="verdict-g ${ev > 0 ? 'y' : 'n'}"><b>${ev > 0 ? 'Grading se nejspíš vyplatí.' : best > 0 ? 'Na hraně, vyplatí se jen když známka vyjde.' : 'Grading se nevyplatí.'}</b><br>S PSA ${psa} má karta cenu asi ${kcE(val(psa) * R)}, raw ${kc(eur * R)}. Po odečtení ceny karty a ${kc(cost * R)} za grading a poštovné je to ${kcsE(best * R)}${psa > 1 ? `, při PSA ${psa - 1} ${kcsE((val(psa - 1) - eur - cost) * R)}` : ''}.</div>`;
}
const hitEurAdj = (h, lang) => h.vr && h.vr.e > 0 ? h.vr.e * coef(lang) : h.loc && h.loc.e != null ? h.loc.e : (h.eur || 0) * coef(lang);
const rawValue = (h, lang) => h.override != null && h.override !== '' ? Number(h.override) || 0 : hitEurAdj(h, lang) * rate() * czK();
// value of one piece; when some of the pieces are graded, the average, so that value × number of pieces is right everywhere
function hitValue(h, lang) {
  const v = rawValue(h, lang), S = slabsOf(h); if (!S.length) return v;
  const q = Math.max(1, left(h)), n = Math.min(q, S.length); return (S.slice(0, n).reduce((a, s) => a + (slabVal(s, h, lang) || v), 0) + v * (q - n)) / q;
}
// ---- graded cards (slabs): which company, which grade. h.slabs = [{id, c company, n its name when it is not on the list, g grade, cert, v own price in Kč, d}] ----
const GH = [9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1].map(String), G9 = GH.slice(1), G1 = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];
const GCO = [['PSA', 'PSA', ['10', ...G9]], ['CGC', 'CGC', ['10P', '10', ...GH]], ['BGS', 'Beckett (BGS)', ['10B', '10P', ...GH]], ['SGC', 'SGC', ['10P', '10', ...GH]], ['TAG', 'TAG', ['10P', '10', ...G9]], ['ACE', 'ACE', ['10', ...G1]], ['PCA', 'PCA', ['10', ...GH]], ['X', 'Jiná', ['10', ...GH]]];
const slabsOf = h => h && Array.isArray(h.slabs) ? h.slabs : [], gcoOf = k => GCO.find(c => c[0] === k) || GCO[GCO.length - 1];
const gradeN = g => ({'10P':'10 Pristine', '10B':'10 Black Label'})[g] || String(g).replace('.', ','), slabCo = s => s.c === 'X' ? s.n || 'Slab' : s.c, slabN = s => `${slabCo(s)} ${gradeN(s.g)}`;
// price of a graded card compared with the same card from PSA; a rough estimate, the owner can write the real price
const SLAB_K = {PSA:{10:1, 9:1}, CGC:{'10P':1.05, 10:0.65, 9.5:0.42, 9:0.85}, BGS:{'10B':2.5, '10P':1.3, 9.5:0.55, 9:0.9}, SGC:{'10P':0.9, 10:0.55, 9.5:0.4, 9:0.8}, TAG:{'10P':0.95, 10:0.65, 9:0.8}, X:{10:0.5, 9.5:0.38, 9:0.75}};
const slabReal = (s, h, lang) => lang === 'en' && !(Number(s.v) > 0) ? piRow(piGet(h, lang), s.c, s.g) : null; // sold for this price, not only estimated
const slabT = (s, h, lang) => Number(s.v) > 0 || slabReal(s, h, lang) ? '' : '~';
function slabEst(s, h, lang) {
  const P = lang === 'en' ? piGet(h, lang) : null, y = piRow(P, s.c, s.g); if (y) return usdEur(y[0]) * rate();
  const eur = gEur(h, lang), g = eur ? graded(eur, h.setId || setIdOf(h.id), h, lang) : null; if (!g) return 0;
  const n = parseFloat(s.g), k = (SLAB_K[s.c] || SLAB_K.X)[s.g] ?? SLAB_K.X[s.g], v = n === 9.5 ? Math.max(g.psa9, g.psa10 * k) : n > 9 ? Math.max(g.psa9, g.psa10 * k) : n >= 9 ? Math.max(g.psa8, g.psa9 * k) : gradeVal(n, eur, g);
  const q = P && P.g[s.c]; if (q) { const a = piN(s.g), K = Object.keys(q).map(Number), lo = Math.max(0, ...K.filter(k => k < a).map(k => usdEur(q[k][0]))), hi = Math.min(Infinity, ...K.filter(k => k > a).map(k => usdEur(q[k][0]))); return Math.min(hi, Math.max(lo, v)) * rate(); } // between the grades of this company that were sold
  return v * rate();
}
const slabVal = (s, h, lang) => Number(s.v) > 0 ? Number(s.v) : slabEst(s, h, lang);
const slabBadge = h => { const S = slabsOf(h); return S.length ? `<span class="slab s${esc(S[0].c)}">${esc(slabCo(S[0]))} <b>${esc(gradeN(S[0].g))}</b>${S.length > 1 ? ` <i>+${S.length - 1}</i>` : ''}</span>` : ''; };
let slEd = null; // the form: {ref, id edited slab or null, c, n, g, cert, v}
const SLCERT = {PSA:n => 'https://www.psacard.com/cert/' + n, CGC:n => 'https://www.cgccards.com/certlookup/' + n + '/'};
function slFields(E, est) { const C = gcoOf(E.c); return `<div class="lab">Grading firma</div><div class="chips">${GCO.map(c => `<button type="button" class="chip" data-slco="${c[0]}" aria-pressed="${E.c === c[0]}">${c[1]}</button>`).join('')}</div>
    <div class="frow">${E.c === 'X' ? `<div class="field"><label for="slN">Jméno firmy</label><input type="text" id="slN" maxlength="16" placeholder="Třeba AOG" value="${esc(E.n || '')}"></div>` : ''}
    <div class="field"><label for="slG">Známka</label><select id="slG">${C[2].map(g => `<option value="${g}"${g === E.g ? ' selected' : ''}>${gradeN(g)}</option>`).join('')}</select></div>
    <div class="field"><label for="slC">Číslo certifikátu (nemusíš)</label><input type="text" id="slC" maxlength="20" autocomplete="off" value="${esc(E.cert || '')}"></div>
    <div class="field money"><label for="slV">Cena, když ji znáš</label><input type="number" id="slV" min="0" step="1" inputmode="numeric" placeholder="${Math.round(est) || ''}" value="${E.v || ''}"></div></div>`; }
function slabBlock(ref) {
  const r = ref && cgRec(ref), x = r && r.x; if (!x || (r.own ? x.qty : left(x)) <= 0) return ''; const S = slabsOf(x), q = r.own ? x.qty : left(x), E = slEd && slEd.ref === ref ? slEd : null;
  const row = s => { const u = s.cert && SLCERT[s.c]; return `<div class="slr s${esc(s.c)}"><span class="slg"><small>${esc(slabCo(s))}</small><b>${esc(gradeN(s.g).split(' ')[0])}</b>${/ /.test(gradeN(s.g)) ? `<small>${esc(gradeN(s.g).replace(/^\S+ /, ''))}</small>` : ''}</span><span class="tx"><b>${slabT(s, x, r.lang)}${slabVal(s, x, r.lang) ? kc(slabVal(s, x, r.lang)) : 'cenu neznám'}</b><small>${Number(s.v) > 0 ? 'tvoje cena' : slabReal(s, x, r.lang) ? 'skutečné prodeje' : 'odhad'}${s.cert ? ` · č. ${u ? `<a href="${esc(u(encodeURIComponent(s.cert)))}" target="_blank" rel="noopener">${esc(s.cert)}</a>` : esc(s.cert)}` : ''}</small></span><button type="button" class="btn sm ghost" data-sledit="${esc(s.id)}" data-ref="${esc(ref)}">Upravit</button></div>`; };
  const form = () => `<div class="slf">${slFields(E, slabEst(E, x, r.lang))}
    <div class="slb">${E.id ? '<button type="button" class="btn sm ghost" data-sldel style="color:var(--bad)">Smazat</button>' : ''}<span class="sp"></span><button type="button" class="btn sm ghost" data-slno>Zrušit</button><button type="button" class="btn sm fire" data-slsave>Uložit</button></div></div>`;
  return `<div id="slB"><h3 style="font-size:16px;margin:18px 0 0">Gradovaná karta</h3>${S.filter(s => !E || E.id !== s.id).map(row).join('')}${E ? form() : S.length < q ? `<button type="button" class="btn sm ghost" style="margin-top:10px;width:100%" data-sladd="${esc(ref)}">${S.length ? '+ Přidat další gradovaný kus' : 'Mám ji gradovanou (PSA, CGC, BGS…)'}</button>` : ''}</div>`;
}
const slRead = () => { if (!slEd) return; const v = i => $(i) && $(i).value.trim(); if ($('slG')) slEd.g = v('slG'); if ($('slN')) slEd.n = v('slN'); slEd.cert = v('slC') || ''; slEd.v = v('slV') || ''; };
function slDraw() { if (gs && slEd && slEd.scan) return gsDraw(); const b = $('slB'); if (!b) return; const t = document.createElement('div'); t.innerHTML = slabBlock((slEd && slEd.ref) || b.dataset.ref || (cgLastRef || '')); if (t.firstElementChild) b.replaceWith(t.firstElementChild); }
let cgLastRef = '';
function slDo(d) {
  if (d.versplit) { verSplit(d.versplit); return true; }
  if (d.sladd) { cgLastRef = d.sladd; slEd = {ref:d.sladd, id:null, c:settings.slabCo || 'PSA', n:settings.slabN || '', g:'10', cert:'', v:''}; slDraw(); return true; }
  if (d.sledit) { const r = cgRec(d.ref), s = r && slabsOf(r.x).find(y => y.id === d.sledit); if (s) { cgLastRef = d.ref; slEd = Object.assign({ref:d.ref, n:'', cert:'', v:''}, s); slDraw(); } return true; }
  if (d.slco) { slRead(); slEd.c = d.slco; const L = gcoOf(d.slco)[2]; if (!L.includes(slEd.g)) slEd.g = slEd.g.startsWith('10') ? L.find(g => g.startsWith('10')) : String(Math.floor(parseFloat(slEd.g))); slDraw(); return true; }
  if (d.slno != null) { slEd = null; slDraw(); return true; }
  if (d.slsave == null && d.sldel == null) return false;
  slRead(); const E = slEd, r = E && cgRec(E.ref); slEd = null; if (!r) return true;
  const was = slabsOf(r.x), L = was.filter(s => s.id !== E.id);
  if (d.slsave != null) {
    const s = {id:E.id || uid(), c:E.c, g:E.g, d:E.d || todayStr()}; if (E.c === 'X' && E.n) s.n = E.n.slice(0, 16); if (E.cert) s.cert = E.cert.slice(0, 20); if (Number(E.v) > 0) s.v = Math.round(Number(E.v)); if (E.k) s.k = E.k;
    const i = was.findIndex(y => y.id === E.id); if (i >= 0) L.splice(i, 0, s); else L.push(s); settings.slabCo = E.c; if (E.c === 'X') settings.slabN = E.n; save(LS.set, settings);
  }
  const put = l => { const q = cgRec(E.ref); if (!q) return; if (l.length) q.x.slabs = l; else delete q.x.slabs; q.save(); if (cardLast && $('dlg').open) cardAgain(); render(); };
  put(L); if (d.sldel != null) toast('Gradování smazáno.', () => put(was)); else toast(`Uloženo: ${slabN(L.find(s => s.id === E.id) || L[L.length - 1])}`);
  return true;
}
const isGift = o => !!o.gift || (o.price === 0 && !!o.priceTouched); // 0 typed in the form means a present too
// ---- rating: how good the cards are for a collector. What it cost has no say in it, only the cards have. ----
// An opening is good in two ways: one great card (bestPts), or many hits (haul in evaluate). The better way decides, the other one adds a little.
const OLD_HOLO = /^(base|gym|neo|lc|ecard|ex\d|dp|pl|hgss|col)/; // before 2011 the holo itself was the hit
const isHit = h => rarT(h.rarity) >= 2 || (/^(Holo Rare|Rare Holo)$/.test(h.rarity || '') && OLD_HOLO.test(h.setId || setIdOf(h.id)));
// hits in one pack on average (scripts/pull_rates.json and old_sets.json)
const HPP = {'30th':.61, 'sv04.5':.66, 'sv10.5b':.45, 'sv10.5w':.45, 'swsh4.5':.59, 'swsh12.5':.61, cel25:.86, sm115:.55, bw11:1.18, g1:1.17};
const hitsPer = (sid, lang) => HPP[sid] || (lang === 'ja' ? .3 : OLD_HOLO.test(sid || '') ? .4 : /^(sm|xy|bw|swsh[1-8]$)/.test(sid || '') ? .21 : .37);
// points of one card for the haul: by its rarity, an expensive plain card (an old holo, a promo) counts as a better hit
const hitPts = (h, v) => Math.max([.15, .35, 1, 1.6, 2.2, 4, 6][rarT(h.rarity)] ?? .35, isHit(h) ? 1 : 0, v >= 500 ? 1.6 : 0);
// how good the best card is, 0 to 10: by its value, or by its rarity when that says more. The same card is a bigger joy from one pack than from a box of 36.
const BEST = [[0, 1], [50, 3], [150, 4], [400, 5.3], [800, 6.6], [1500, 7.6], [3000, 8.6], [7000, 9.4], [20000, 10]];
function bestPts(h, v, packs) {
  const k = Math.log2(9 / Math.max(1, Math.min(72, packs || 9))), x = v * 2 ** (k * (k > 0 ? .25 : .45)); let i = 1; while (i < BEST.length - 1 && x > BEST[i][0]) i++;
  const [a, p] = BEST[i - 1], [b, q] = BEST[i], t = Math.min(1, i === 1 ? x / b : Math.log(x / a) / Math.log(b / a)), r = [1, 2.5, 3.6, 4.3, 5, 5.8, 8][rarT(h.rarity)] ?? 2.5;
  return Math.max(p + (q - p) * t, Math.min(10, Math.max(r, isHit(h) ? 3.6 : 0) + k * .2));
}
// when each card came for the first time: Map of card and language -> [day, order within the day, opening]
let firstC = null;
function firstSeen() {
  if (firstC) return firstC; const M = firstC = new Map(), put = (k, v) => { const w = M.get(k); if (!w || v[0] < w[0] || (v[0] === w[0] && v[1] < w[1])) M.set(k, v); }; setTimeout(() => { firstC = null; }, 0);
  owned.forEach(x => put(x.id + '|' + x.lang, [x.added || '', Infinity, '']));
  openings.forEach(o => (o.hits || []).forEach(h => put(h.id + '|' + o.lang, [o.date || '', o.createdAt || 1, o.id]))); return M;
}
function evaluate(o) {
  const packs = Math.max(0, Number(o.packs) || 0), hits = o.hits || [], gift = isGift(o), why = [], q = h => h.qty || 1, sum = (L, f) => L.reduce((a, x) => a + f(x), 0);
  const hitsV = sum(hits, h => hitValue(h, o.lang) * q(h)), bulkV = packs * (Number(settings.bulk) || 0), extra = Number(o.extra) || 0, value = hitsV + bulkV + extra;
  let price = gift ? 0 : Number(o.price) || 0, assumed = false; // money is only information
  if (!gift && !price) { price = prodDefaults(o.product, o.lang, o.setId).cz || packs * 130; assumed = true; }
  const pts = new Map(hits.map(h => [h, hitPts(h, hitValue(h, o.lang))])), nHits = sum(hits.filter(isHit), q), P = sum(hits, h => pts.get(h) * (1 + (q(h) - 1) / 2)); // the second copy is half the joy
  const per = hitsPer(o.setId, o.lang), E = (packs || Math.max(1, nHits * 2.5)) * .45 * (per > .33 ? (per / .33) ** .35 : per / .33), r = (P + .5) / (E + .9);
  const byV = hits.slice().sort((a, b) => hitValue(b, o.lang) - hitValue(a, o.lang)), top = byV[0], B = new Map(hits.map(h => [h, bestPts(h, hitValue(h, o.lang), packs)])), star = byV.slice().sort((a, b) => B.get(b) - B.get(a))[0];
  const haul = 1.6 + 7.9 * (1 - Math.exp(-.6 * r)), best = star ? B.get(star) : 0; let s = Math.max(haul, best) + Math.max(0, Math.min(haul, best) - 4) * .15;
  const exp = packs * per, big = `${nHits} ${plural(nHits, 'hit', 'hity', 'hitů')}`;
  if (packs) why.push(nHits ? {k:nHits >= exp - 1 ? 'p' : 'n', t:`${big} z ${packs} ${plural(packs, 'balíčku', 'balíčků', 'balíčků')}. ${exp < 1 ? 'Hit přitom nebývá v každém balíčku.' : `V téhle sadě jich bývá kolem ${Math.round(exp)}.`}`} : {k:exp > 1.5 ? 'm' : 'n', t:exp > 1.5 ? 'Tentokrát bez hitu.' : 'Tentokrát bez hitu. Když otevřeš jen pár balíčků, stává se to často.'});
  else if (nHits) why.push({k:'p', t:`${big}.`});
  const F = firstSeen(), me = [o.date || '', o.createdAt || Infinity], fresh = hits.filter(h => { const w = F.get(h.id + '|' + o.lang); return !w || w[2] === (o.id || null) || w[0] > me[0] || (w[0] === me[0] && w[1] >= me[1]); }), nNew = fresh.length;
  if (hits.length) { s += Math.min(.3, sum(fresh, h => isHit(h) ? .06 : .02)); why.push(nNew ? {k:'p', t:hits.length === 1 ? 'Tuhle kartu máš ve sbírce poprvé.' : nNew === hits.length ? 'Všechny zapsané karty máš ve sbírce poprvé.' : `Z ${hits.length} zapsaných karet ${plural(nNew, 'je', 'jsou', 'je')} ve sbírce ${nNew} ${plural(nNew, 'nová', 'nové', 'nových')}.`} : {k:'n', t:'Tyhle karty už jsi měl. Hodí se třeba na výměnu.'}); }
  if (star) {
    const v = hitValue(star, o.lang), n = (star.loc && star.loc.n) || star.name, one = best >= 6.5 && best >= haul;
    why[one ? 'unshift' : 'push']({k:best >= 5 ? 'p' : 'n', t:`Nejlepší karta: ${n}${star.rarity ? ` (${rarL(star.rarity)})` : ''}${v ? ` za ${kc(v)}` : ''}.${one ? ' Už jenom s ní je to dobrý opening.' : ''}`});
  }
  why.push({k:'n', t:`Karty mají dnes hodnotu ${kc(value)}${bulkV > 0 ? ` i s bulkem za ${kc(bulkV)}` : ''}. ${gift ? 'Byl to dárek, takže se nepočítá do útraty ani do zisku.' : 'Kolik jsi zaplatil, hodnocení nemění.'}`});
  if (o.lang !== 'en') why.push({k:'n', t:`${langOf(o.lang).n}: ${o.lang === 'ja' ? 'ceny jsou z Cardmarketu (JP), kde chybí, tak' : 'ceny jsou odhad –'} ${dec(coef(o.lang) * 100, 0)} % ${o.lang === 'ja' ? 'anglické ceny' : 'ceny z Cardmarketu'}.`});
  if (hits.some(h => (h.override == null || h.override === '') && !h.eur)) why.push({k:'n', t:'U některých karet chybí cena na Cardmarketu – doplň ji ručně.'});
  return {value, hitsV, bulkV, extra, price, gift, assumed, profit:gift ? 0 : value - price, score:Math.round(Math.max(1, Math.min(10, s)) * 2) / 2, why, nHits, nNew, top};
}
const VERD = [[9, 'Legendární', 'Tohle se vypráví u každého openingu.'], [7.5, 'Parádní', 'Takové karty chceš ve sbírce.'], [6, 'Povedený', 'Pěkné karty do sbírky.'], [4.5, 'Fajn', 'Něco hezkého přibylo.'], [3, 'Slabší', 'Hity se tentokrát schovaly.'], [0, 'Smůla', 'Příště to bude lepší.']];
const verdict = s => VERD.find(v => s >= v[0]);
const scoreCol = s => s >= 9 ? ['#ffd400', '#ff6bcb'] : s >= 7 ? ['#3d8bff', '#33e0ff'] : s >= 4.5 ? ['#ff7a1a', '#ffc400'] : ['#ff2d55', '#ff7a1a'];
const scoreBg = s => { const [a, b] = scoreCol(s); return `linear-gradient(135deg,${a},${b})`; };

// ---------------- UI atoms ----------------
const ICON = {
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
};
const imgOf = h => (h && ((h.loc && h.loc.img) || staticImg(h.id) || imgStore[h.id] || h.image)) || null;
const imgSrc = (base, q = 'low') => !base ? '' : /^https:\/\/(www\.pokemon-card\.com|asia\.pokemon-card\.com|pokemoncard\.co\.kr)\//.test(base) ? `${WSRV}${encodeURIComponent(base)}&w=${q === 'high' ? 600 : 245}` : /^https:\/\/images\.(scrydex|pokemontcg)/.test(base) ? (q === 'high' ? base.replace(/\/small$/, '/large').replace(/\.png$/, '_hires.png') : base) : `${base}/${q}.webp`;
function cardTile(c, o) {
  // c: {id,name,localId,image,rarity,eur,setId,setName}, o: {picked, lang, showGr, info, extra}
  o = o || {};
  const lang = o.lang || 'en';
  if (c.loc) c = Object.assign({}, c, {name:c.loc.n || c.name, localId:c.loc.l || c.localId, rarity:c.rarity || c.loc.r});
  const t = rarT(c.rarity);
  const eur = c.vr && c.vr.e > 0 ? c.vr.e * coef(lang) : c.loc ? (c.loc.e != null ? c.loc.e : c.eur && c.eur * coef(lang)) : c.eur && c.eur * coef(lang);
  const slabs = slabsOf(c), own = c.override != null && c.override !== '', czk = slabs.length ? hitValue(c, lang) || null : own ? Number(c.override) : eur ? eur * rate() * (o.mine ? czK() : 1) : null;
  const geur = own ? Number(c.override) / rate() : (eur || 0) * (o.mine ? czK() : 1), g = geur > 0 && !o.plain ? graded(geur, c.setId || setIdOf(c.id), c, lang) : null, me = cgBest(c), mg = me && cgEff(me), nMe = cgList(c).length;
  return `<div class="ct t${t}${o.picked ? ' on' : ''}" data-tilt>
    ${o.picked ? `<span class="q">${o.picked}</span>` : ''}${o.picked && o.dec ? `<button type="button" class="dec" data-${o.dec}="${esc(c.id)}" aria-label="Ubrat jeden kus ${esc(c.name)}">−</button>` : ''}
    <button type="button" class="cimg" ${o.act ? `data-${o.act}="${esc(o.key ?? c.id)}"` : ''} aria-label="${esc(c.name)} #${esc(c.localId)}">${imgOf(c) ? `<img src="${esc(imgSrc(imgOf(c)))}" data-cid="${esc(c.id)}" alt="" loading="lazy" decoding="async">` : `<span class="ph" data-cid-miss="${esc(c.id)}">${esc(c.name)}</span>`}${o.over || ''}${slabs.length ? slabBadge(c) : me ? `<span class="cgb${me.real ? ' real' : ''}">${me.real ? '' : 'Odhad '}PSA ${mg}${nMe > 1 ? ` <i>+${nMe - 1}</i>` : ''}</span>` : ''}</button>
    ${o.info ? `<button type="button" class="inf" data-cinfo="${esc(c.id)}" aria-label="Detail karty ${esc(c.name)}">i</button>` : ''}
    <div class="nm">${esc(c.name)}${o.qty > 1 ? ` ×${o.qty}` : ''}</div>${o.sub ? `<div class="enn">${esc(o.sub)}</div>` : ''}
    <div class="mt"><span>#${esc(c.localId || '')}${o.setLabel ? ' · ' + esc(o.setLabel) : ''}</span><span class="pr">${czk != null ? kc(czk) : (o.loading ? '…' : '—')}</span></div>
    ${c.vr ? `<span class="rp vrb">${esc(c.vr.n)}</span>` : ''}${c.rarity && c.rarity !== 'None' ? `<span class="rp r${t}">${esc(rarL(c.rarity))}</span>` : o.loading ? '<span class="rp">…</span>' : ''}
    ${slabs.length ? `<div class="gr">${slabs.slice(0, 3).map(s => `<span class="me">${esc(slabN(s))} <b>${slabT(s, c, lang)}${kcE(slabVal(s, c, lang))}</b></span>`).join('')}</div>` : g ? `<div class="gr">${me && mg < 10 ? `<span class="me">PSA ${mg} <b>~${kcE(gradeVal(mg, geur, g) * rate())}</b></span>` : ''}<span${me && mg >= 10 ? ' class="me"' : ''}>PSA 10 <b>${g.r10 ? '' : '~'}${kcE(g.psa10 * rate())}</b></span><span>BGS 10 <b>${g.rb ? '' : '~'}${kcE(g.bgs10 * rate())}</b></span>${g.P && $('dlg').open ? `<small>${PI_LINK}</small>` : ''}</div>` : ''}
    ${o.extra || ''}
  </div>`;
}
const whyHTML = why => `<ul class="why">${why.map((w, i) => `<li class="${w.k}" style="animation-delay:${i * 70}ms"><i>${w.k === 'p' ? '+' : w.k === 'm' ? '−' : '·'}</i><span>${esc(w.t)}</span></li>`).join('')}</ul>`;
function ringSVG(score, id) {
  const c = 2 * Math.PI * 42, [a, b] = scoreCol(score);
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="rg${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><circle cx="50" cy="50" r="42" fill="none" stroke="rgb(255 255 255/.08)" stroke-width="9"/>${score > 0 ? `<circle class="arc" data-arc="${(c * score / 10).toFixed(1)}" cx="50" cy="50" r="42" fill="none" stroke="url(#rg${id})" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 ${c.toFixed(1)}"/>` : ''}</svg>`;
}
function animateIn(root) {
  root = root || document;
  // redrawn with new prices: go on from the number that was there, do not start from zero again
  const N = [...root.querySelectorAll('[data-count]')], K = N.map((el, i) => (root.id || 'x') + i + (el.dataset.kind || 'kc'));
  N.forEach((el, i) => { const v = cntWas[K[i]]; if (v != null && root.id) { el._from = v; el.textContent = cntText(el, v); } cntWas[K[i]] = Number(el.dataset.count); });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll('.arc[data-arc]').forEach(a => { const c = 2 * Math.PI * 42; a.setAttribute('stroke-dasharray', `${a.dataset.arc} ${c.toFixed(1)}`); });
    root.querySelectorAll('[data-count]').forEach(el => countUp(el));
  }));
}
const cntWas = {}, cntText = (el, v) => { const kind = el.dataset.kind || 'kc'; return kind === 'kcs' ? kcs(v) : kind === 'score' ? dec(Math.round(v * 2) / 2) : kind === 'int' ? String(Math.round(v)) : kc(v); };
function countUp(el) {
  const to = Number(el.dataset.count), from = isFinite(el._from) ? el._from : 0, f = v => cntText(el, v);
  if (RM.matches || !isFinite(to) || from === to) { el.textContent = f(to); return; }
  const dur = 1100, t0 = performance.now();
  const step = now => { const p = Math.min(1, (now - t0) / dur), e = 1 - (1 - p) ** 3; el.textContent = f(p < 1 ? from + (to - from) * e : to); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const cnt = (v, kind, cls) => `<span class="num${cls ? ' ' + cls : ''}" data-count="${v}" data-kind="${kind || 'kc'}">${kind === 'kcs' ? kcs(0) : kind === 'int' ? '0' : kind === 'score' ? '0' : kc(0)}</span>`;

// ---------------- HOME ----------------
function totals() {
  const ev = openings.map(o => ({o, e:evaluate(o)}));
  const buy = ev.filter(x => !x.e.gift), add = (L, f) => L.reduce((a, x) => a + f(x), 0), spent = add(buy, x => x.e.price), val = add(buy, x => x.e.value), pk = x => Number(x.o.packs) || 0; // presents stay out of the money
  return {ev, buy, spent, val, gifts:ev.length - buy.length, giftV:add(ev, x => x.e.gift ? x.e.value : 0), paidPacks:add(buy, pk), packs:add(ev, pk), all:add(ev, x => x.e.value), hits:add(ev, x => x.e.nHits), avg:ev.length ? add(ev, x => x.e.score) / ev.length : 0, bal:val - spent};
}
const slideIdx = s => { let best = 0, bd = Infinity; [...s.children].forEach((c, i) => { const dd = Math.abs(c.offsetLeft - s.firstElementChild.offsetLeft - s.scrollLeft); if (dd < bd) { bd = dd; best = i; } }); return best; };
const slideTo = (s, i) => { if (s && s.children[i]) s.scrollTo({left:s.children[i].offsetLeft - s.firstElementChild.offsetLeft, behavior:RM.matches ? 'auto' : 'smooth'}); };
const GIFT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v9h16v-9M2.5 8h19v4h-19zM12 8v13M12 8S10.5 3 7.8 3a2.5 2.5 0 0 0 0 5zM12 8s1.5-5 4.2-5a2.5 2.5 0 0 1 0 5z"/></svg>';
function openingCard(o, e) {
  e = e || evaluate(o);
  const hs = (o.hits || []).slice().sort((a, b) => hitValue(b, o.lang) - hitValue(a, o.lang));
  return `<button type="button" class="oc" data-open="${esc(o.id)}">
    <div class="hd">${CJK(o.lang) ? '' : prodImg(o.setId, o.product, {any:true})}<div class="t"><b>${esc(o.setName)}</b><small>${esc(prodOf(o.product).n)} · ${esc(langOf(o.lang).c)} · ${esc(fmtDate(o.date))}</small></div><span class="sb${e.score >= 9 ? ' leg' : ''}" style="${e.score >= 9 ? '' : `background:${scoreBg(e.score)}`}">${dec(e.score)}</span></div>
    <div class="fan">${hs.length ? hs.slice(0, 3).map(h => imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h)))}" data-cid="${esc(h.id)}" alt="" loading="lazy">` : '<div class="ni"></div>').join('') + (hs.length > 3 ? `<span class="more">+${hs.length - 3}</span>` : '') : '<span class="nohit">Bez hitů</span>'}</div>
    <div class="ft"><span>Hity<b>${e.nHits}</b></span><span>Hodnota karet<b>${kc(e.value)}</b></span>${e.gift ? `<span class="gft">Dostal jsi<b>${GIFT}Dárek</b></span>` : `<span>Zaplaceno<b>${kc(e.price)}</b></span>`}</div>
  </button>`;
}
function allPulls() {
  const out = [];
  openings.forEach(o => (o.hits || []).forEach(h => out.push({h, o, v:hitValue(h, o.lang)})));
  return out;
}
function bestPullsHTML(n) {
  const p = allPulls().sort((a, b) => b.v - a.v).slice(0, n);
  if (!p.length) return '';
  return `<div class="sh"><h2>Nejcennější pully</h2><a href="#sbirka">Sbírka</a></div><div class="cgrid">${p.map(({h, o}) => cardTile(h, {mine:true, lang:o.lang, act:'pull', setLabel:o.setName, qty:h.qty}).replace(`data-pull="${esc(h.id)}"`, `data-pull="${esc(o.id)}|${esc(h.id)}"`)).join('')}</div>`;
}

// ---------------- WIZARD ----------------
function canGo(step) {
  if (step <= 1) return true;
  if (step >= 2 && !draft.setId) return false;
  return true;
}
function liveScorePill() {
  if (!draft.setId) return '';
  const e = evaluate(draft);
  return `<span class="lsc"><i style="background:${scoreBg(e.score)}">${dec(e.score)}</i>${kc(e.value)}</span>`;
}
function renderWizard() {
  const st = draft.step;
  $('v-novy').innerHTML = `<div class="wiz">
    <div class="whead"><h1>${draft.id ? 'Úprava openingu' : 'Nový opening'}</h1><span id="lsc">${liveScorePill()}</span></div>
    <div class="prog">${STEPS.map((s, i) => `<button type="button" data-step="${i}" class="${i < st ? 'done' : ''}${i === st ? ' cur' : ''}" ${canGo(i) ? '' : 'disabled'}>${s}</button>`).join('')}</div>
    <div class="stepb" id="stepb"></div>
    <div class="wfoot" id="wfoot"></div>
  </div>`;
  ({0:renderLangStep, 1:renderSetStep, 2:renderProdStep, 3:renderHitsStep, 4:renderResultStep})[st]();
  renderFoot();
}
function renderFoot() {
  const st = draft.step, f = $('wfoot'); if (!f) return;
  const e = draft.setId ? evaluate(draft) : null;
  const back = st > 0 ? `<button type="button" class="btn ghost" data-go="${st - 1}" aria-label="Zpět">${ICON.back}</button>` : '';
  let main = '';
  if (st === 0) main = `<button type="button" class="btn fire" data-go="1">Pokračovat ${ICON.arrow}</button>`;
  else if (st === 1) main = draft.setId ? `<button type="button" class="btn fire" data-go="2">Pokračovat s ${esc(draft.setName)} ${ICON.arrow}</button>` : `<div class="info"><b>Vyber kolekci</b>Klepni na sadu, kterou jsi otevřel</div>`;
  else if (st === 2) main = `<button type="button" class="btn fire" data-go="3">Vybrat hity ${ICON.arrow}</button>`;
  else if (st === 3) main = `<div class="info"><b>${draft.hits.reduce((a, h) => a + h.qty, 0)} ${plural(draft.hits.reduce((a, h) => a + h.qty, 0), 'karta', 'karty', 'karet')} · ${kc(e ? e.hitsV : 0)}</b>${draft.hits.length ? 'Klepni na další kartu, nebo vyhodnoť' : 'Klepni na karty, které jsi vytáhl'}</div><button type="button" class="btn fire" data-go="4">Vyhodnotit ${ICON.arrow}</button>`;
  else main = `<button type="button" class="btn fire" id="saveBtn">${draft.id ? 'Uložit změny' : 'Uložit do historie'}</button>`;
  f.innerHTML = back + main;
}
function goStep(i) {
  i = Math.max(0, Math.min(4, i));
  if (!canGo(i)) { i = 1; toast('Nejdřív vyber kolekci.'); }
  draft.step = i; saveDraft();
  if (i === 3) ensureSetCards(draft.setId);
  renderWizard();
  scrollTo({top:0, behavior: RM.matches ? 'auto' : 'smooth'});
}
function renderLangStep() {
  $('stepb').innerHTML = `<h2>V jakém jazyce otevíráš?</h2><p class="sub">Podle jazyka ti nabídnu sady a karty. U japonštiny, korejštiny a čínštiny jsou to jejich vlastní sady, ne anglické.</p>
   <div class="ltiles">${LANGS.map(l => `<button type="button" class="lt" data-lang="${l.k}" aria-pressed="${draft.lang === l.k}"><b>${l.c}</b><span>${l.n}</span><small>${l.k === 'en' ? 'Cardmarket cena' : l.k === 'ja' ? 'Cardmarket cena (JP)' : dec(coef(l.k), 2) + '× EN cena'}</small></button>`).join('')}</div>`;
}
function renderSetStep() {
  const A = CJK(draft.lang), nA = A && AX(draft.lang) ? AX(draft.lang).setList.length : 0;
  $('stepb').innerHTML = `<h2>Jakou kolekci jsi otevřel?</h2><p class="sub">${A ? (nA ? `${ASIA_ADJ[draft.lang]} sady, nejnovější nahoře. Decky a menší sady najdeš hledáním.` : 'Načítám kolekce…') : sets.length ? `${sets.length} kolekcí, nejnovější nahoře.` : 'Načítám kolekce…'}</p>
    <div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="setQ" placeholder="${A ? 'Hledej… Terastal, 151, Eevee Heroes, SV8a' : 'Hledej… 30th, Prismatic, 151, Surging'}" value="${esc(setQuery)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips" id="eras" style="margin-top:12px"></div>
    <div class="sgrid" id="sgrid"></div>`;
  renderSetGrid(true);
}
function renderSetGrid(withEras) {
  const g = $('sgrid'); if (!g) return;
  if (CJK(draft.lang)) {
    const L = draft.lang, X = AX(L);
    if (!X) { g.innerHTML = `<div class="load"><span class="spin"></span>Načítám ${ASIA_ADJ[L].toLowerCase()} sady…</div>`; loadAsia(L).then(() => { if (view === 'novy' && draft.step === 1 && draft.lang === L) renderSetStep(); }).catch(() => { if ($('sgrid')) $('sgrid').innerHTML = '<div class="err">Sady se nepodařilo načíst. Zkontroluj internet a zkus to znovu.</div>'; }); return; }
    const base = asiaSetsFor(L), eras = [...new Set(base.map(s => s.era))].sort((a, b) => b - a), q = norm(setQuery), f = /^a\d$/.test(eraFilter) ? +eraFilter[1] : null;
    if (withEras && $('eras')) $('eras').innerHTML = `<button type="button" class="chip" data-era="all" aria-pressed="${f === null}">Vše</button>` + eras.map(e => `<button type="button" class="chip" data-era="a${e}" aria-pressed="${f === e}">${esc(ASIA_ERAS[e])}</button>`).join('');
    let list = asiaSetsFor(L, q); if (f !== null) list = list.filter(s => s.era === f);
    const nw = base.slice(0, 3);
    g.innerHTML = list.length ? list.slice(0, 240).map(s => `<button type="button" class="sc" data-set="${L}:${esc(s.id)}" aria-pressed="${draft.setId === L + ':' + s.id}">${nw.includes(s) ? '<span class="new">NOVÉ</span>' : ''}<div class="lg"><span class="tx">${esc(s.sn)}</span></div><b>${esc(s.name)}</b><small>${esc(s.id)} · ${s.n} ${plural(s.n, 'karta', 'karty', 'karet')}</small></button>`).join('') : `<div class="empty">Nic pro „${esc(setQuery)}“.</div>`;
    return;
  }
  if (withEras && $('eras')) {
    const eras = [];
    for (const s of sets) { const se = seriesOf[s.id]; if (se && !eras.find(e => e.id === se.id)) eras.push(se); }
    $('eras').innerHTML = eras.length ? `<button type="button" class="chip" data-era="all" aria-pressed="${eraFilter === 'all'}">Vše</button>` + eras.slice(0, 10).map(e => `<button type="button" class="chip" data-era="${esc(e.id)}" aria-pressed="${eraFilter === e.id}">${esc(e.name)}</button>`).join('') : '';
  }
  if (setsErr) { g.innerHTML = `<div class="err">${esc(setsErr)}</div>`; return; }
  if (!sets.length) { g.innerHTML = `<div class="load"><span class="spin"></span>Načítám kolekce…</div>`; return; }
  const q = norm(setQuery);
  let list = sets.filter(s => !q || norm(s.name).includes(q) || norm(s.id).includes(q));
  if (eraFilter !== 'all') list = list.filter(s => (seriesOf[s.id] || {}).id === eraFilter);
  const newest = sets.slice(0, 4).map(s => s.id);
  g.innerHTML = list.length ? list.slice(0, 240).map(s => `<button type="button" class="sc" data-set="${esc(s.id)}" aria-pressed="${draft.setId === s.id}">${newest.includes(s.id) ? '<span class="new">NOVÉ</span>' : ''}<div class="lg">${s.logo ? `<img src="${esc(s.logo)}.webp" alt="${esc(s.name)}" loading="lazy">` : prodImg(s.id, 'pack') || `<span class="tx">${esc(s.name)}</span>`}</div><b>${esc(s.name)}</b><small>${PARENT[s.id] ? `součást ${esc((sets.find(x => x.id === PARENT[s.id]) || {}).name || '')}` : esc((seriesOf[s.id] || {}).name || '')}${s.cardCount ? ` · ${s.cardCount.total} karet` : ''}${SUBSETS[s.id] ? ' + ' + SUBSETS[s.id].map(x => (sets.find(y => y.id === x) || {cardCount:{total:0}}).cardCount.total).reduce((a, b) => a + b, 0) : ''}</small></button>`).join('') : `<div class="empty">Nic pro „${esc(setQuery)}“.</div>`;
}
function renderProdStep() {
  const gseg = `<div class="seg gseg" role="group" aria-label="Jak jsi k tomu přišel"><button type="button" data-gift="0" aria-pressed="${!draft.gift}">Koupil jsem</button><button type="button" data-gift="1" aria-pressed="${!!draft.gift}">${GIFT}Dárek</button></div>`;
  $('stepb').innerHTML = `<h2>Co jsi otevřel?</h2><p class="sub">${esc(draft.setName)} · ${esc(langOf(draft.lang).n)}. Hodnotí se jen karty, ne cena.</p>
    ${gseg}
    <div class="ptiles">${PRODUCTS.map(p => ({p, d:prodDefaults(p.k, draft.lang, draft.setId)})).sort((a, b) => (b.d.market - a.d.market) || (a.p.k === 'other') - (b.p.k === 'other')).map(({p, d}) => `<button type="button" class="pt${sealedOf(draft.setId) && !d.market && p.k !== 'other' ? ' dim' : ''}" data-prod="${p.k}" aria-pressed="${draft.product === p.k}">${CJK(draft.lang) ? '' : prodImg(draft.setId, p.k)}<b>${esc(p.n)}</b><small>${p.k === 'other' ? 'vlastní' : `${d.p} ${plural(d.p, 'balíček', 'balíčky', 'balíčků')} · ${d.market ? `teď ~${kc(d.cz)}` : `orientačně ${kc(d.cz)}`}`}</small></button>`).join('')}</div>
    <p class="note" style="margin-top:8px">${CJK(draft.lang) ? `U ${ASIA_LOC[draft.lang]} produktů jsou ceny jen orientační – zadej, kolik jsi dal ty.` : sealedOf(draft.setId) ? `„Teď“ = aktuální tržní cena produktu ${esc(draft.setName)} na evropském Cardmarketu přepočtená na koruny${sealed && sealed.t ? `, data z ${esc(fmtDate(new Date(sealed.t * 1000).toISOString().slice(0, 10)))}` : ''}. V českých obchodech se může lišit – zadej, kolik jsi dal ty.` : 'Pro tuhle sadu nemám tržní ceny produktů – ceny jsou orientační.'}</p>
    <div class="frow" style="margin-top:16px">
      ${draft.gift ? `<p class="note gnote" style="margin:0;grid-column:1/-1">${GIFT}<span>Dárek se nepočítá do útraty ani do zisku. Cenu psát nemusíš.</span></p>` : `<div class="field money big" style="grid-column:1/-1"><label for="fPrice">Za kolik jsi to koupil</label><input type="number" id="fPrice" min="0" step="1" inputmode="numeric" value="${esc(draft.price)}"></div>`}
      ${CJK(draft.lang) ? '' : `<div class="field" style="grid-column:1/-1"><label for="fLang">Jazyk karet</label><select id="fLang">${LANGS.filter(l => !CJK(l.k)).map(l => `<option value="${l.k}"${l.k === draft.lang ? ' selected' : ''}>${l.c} – ${l.n}</option>`).join('')}</select></div>`}
      <div class="field"><label for="fPacks">Počet balíčků</label><input type="number" id="fPacks" min="0" step="1" inputmode="numeric" value="${esc(draft.packs)}"></div>
      <div class="field"><label for="fDate">Datum</label><input type="date" id="fDate" value="${esc(draft.date || todayStr())}"></div>
      <p class="note" id="budN" style="grid-column:1/-1;margin:0"${budHint(draft.gift ? 0 : Number(draft.price) || 0, draft.date, draftOld()) ? '' : ' hidden'}>${budHint(draft.gift ? 0 : Number(draft.price) || 0, draft.date, draftOld())}</p>
      <div class="field" style="grid-column:1/-1"><label for="fPlace">${draft.gift ? 'Od koho nebo k čemu (nepovinné)' : 'Kde koupeno (nepovinné)'}</label><input type="text" id="fPlace" placeholder="${draft.gift ? 'Vánoce, narozeniny, babička…' : 'Alza, Smarty, burza, kamarád…'}" value="${esc(draft.place)}"></div>
    </div>`;
}
function hitFromBrief(c, rar) {
  const i = cardCache[c.id];
  return {id:c.id, name:c.name || (i && i.n) || '', localId:c.localId || (i && i.l) || '', image:staticImg(c.id) || imgStore[c.id] || c.image || (i && i.img) || null, rarity:(i && i.r && i.r !== 'None' && i.r) || rar || c._r || null, eur:i ? i.e : null, setId:setIdOf(c.id), setName:c._set || (i && i.s) || draft.setName};
}
function renderHitsStep() {
  const e = setCards[draft.setId];
  const rars = e && e.ready ? [...new Set(e.cards.filter(c => !c._sub).map(c => e.rar[c.id]).filter(r => r && rarT(r) >= 1))].sort((a, b) => rarT(b) - rarT(a)) : [];
  const subs = e && e.ready ? e.subs : [];
  $('stepb').innerHTML = `<h2>Jaké hity jsi vytáhl?</h2><p class="sub">Napiš jméno Pokémona nebo číslo karty – nabídnu všechny jeho verze z ${esc(draft.setName)}. Bez hledání vidíš hity seřazené od nejdražších.</p>
    <div id="pickedBox"></div>
    <div class="htools"><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="hitQ" placeholder="${hitScope === 'set' ? 'Eevee, Pikachu, Charizard…' : 'Hledej ve všech sadách (promo karty)…'}" value="${esc(hitQuery)}" autocomplete="off" enterkeyhint="search"></div>
      <div class="seg" role="group" aria-label="Kde hledat"><button type="button" data-scope="set" aria-pressed="${hitScope === 'set'}">Tahle sada</button><button type="button" data-scope="all" aria-pressed="${hitScope === 'all'}">Všechny sady</button></div></div>
    ${e && e.err ? `<div class="err">${esc(e.err)}</div>` : ''}
    <div class="chips" id="rfil" style="margin-bottom:14px">${hitScope === 'set' && e && e.ready ? `<button type="button" class="chip" data-rar="all" aria-pressed="${rarFilter === 'all'}">Všechny hity</button>${subs.map(x => `<button type="button" class="chip" data-rar="sub:${esc(x.id)}" aria-pressed="${rarFilter === 'sub:' + x.id}">${esc(x.name)}</button>`).join('')}${rars.map(r => `<button type="button" class="chip" data-rar="${esc(r)}" aria-pressed="${rarFilter === r}">${esc(rarL(r))}</button>`).join('')}<button type="button" class="chip" data-rar="every" aria-pressed="${rarFilter === 'every'}">Celá sada (${e.cards.length})</button>` : ''}</div>
    <div class="cgrid" id="cgal"></div>
    <div class="field money" style="margin-top:22px;max-width:360px"><label for="fExtra">Další hodnota – promo karty, bonusy (nepovinné)</label><input type="number" id="fExtra" min="0" step="1" value="${esc(draft.extra || '')}" placeholder="0"></div>`;
  wizLoad(); renderPicked(); renderGallery();
}
function renderPicked() {
  const b = $('pickedBox'); if (!b) return;
  if (!draft.hits.length) { b.innerHTML = ''; return; }
  b.innerHTML = `<div class="ptitle"><b>Tvoje karty</b><span class="mute" style="font-size:13px">✕ odebere kartu, klepnutím nastavíš počet a cenu</span></div>
    <div class="picked">${draft.hits.map((h, i) => `<div class="pkw"><button type="button" class="pk" data-pedit="${i}">${h.qty > 1 ? `<span class="q">${h.qty}</span>` : ''}${imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h)))}" data-cid="${esc(h.id)}" alt="">` : '<div class="ni"></div>'}<span>${esc(h.loc ? h.loc.n : h.name)}</span><em>${kc(hitValue(h, draft.lang))}</em></button><button type="button" class="pkx" data-pdel="${i}" aria-label="Odebrat ${esc(h.name)}">✕</button></div>`).join('')}</div>`;
}
// names in the language of the opening ("Psiana") and card numbers ("157") work too, once the index is here
function wizSearch(q, sid) { if (!cardIdx) return null; qLang = draft.lang; try { return searchIdx(q, sid); } finally { qLang = null; } }
let wizLd = '';
function wizLoad() { const L = draft.lang; if (CJK(L) || wizLd === L) return; wizLd = L; Promise.all([loadIndex(), loadNames().catch(() => null), EU(L) ? loadLocal(L) : null, EU(L) && draft.setId ? locSet(L, draft.setId) : null]).then(() => { if (view === 'novy' && draft.step === 3) { if (hitScope === 'all') searchGlobal(hitQuery); else renderGallery(); } }).catch(() => { wizLd = ''; }); }
function galleryList() {
  if (hitScope === 'all') return globalLoading ? null : globalRes;
  const e = setCards[draft.setId];
  if (!e || !e.ready) return e && e.err ? [] : null;
  const q = norm(hitQuery);
  let list = e.cards.map(c => Object.assign({}, c, {_r:e.rar[c.id] || (cardCache[c.id] && cardCache[c.id].r), _set:c._subName || c._set}));
  const ak = asiaKey(draft.setId), hit = q && ak ? new Set(searchAsia(hitQuery, ak.lang, ak.sid)) : null, ws = q && !ak ? new Set((wizSearch(hitQuery, draft.setId) || []).map(c => c.id)) : null;
  if (q) list = list.filter(c => c._a ? hit.has(c._a) : norm(c.name).includes(q) || ws.has(c.id));
  else if (rarFilter === 'every') {}
  else if (rarFilter.startsWith('sub:')) list = list.filter(c => c._sub === rarFilter.slice(4));
  else if (rarFilter !== 'all') list = list.filter(c => c._r === rarFilter && !c._sub);
  else {
    const isHit = c => rarT(c._r) >= 2 || !!c._sub;
    let hits = list.filter(isHit);
    // older sets: holo rares are the hits
    if (hits.filter(c => !c._sub).length < 8) hits = list.filter(c => isHit(c) || rarT(c._r) >= 1);
    list = hits.length ? hits : list;
  }
  list.sort((a, b) => {
    const pr = c => (c._a ? asiaEur(c._a, draft.lang) : (cardCache[c.id] || {}).e) || 0, pa = pr(a), pb = pr(b);
    if (!q && pb !== pa) return pb - pa;
    return rarT(b._r) - rarT(a._r) || String(a.localId).localeCompare(String(b.localId), undefined, {numeric:true});
  });
  return list;
}
let galT = null;
function renderGallery() {
  const g = $('cgal'); if (!g) return;
  const list = galleryList();
  if (list === null) { g.innerHTML = `<div class="load"><span class="spin"></span>${hitScope === 'all' ? 'Hledám ve všech sadách…' : 'Načítám karty sady…'}</div>`; return; }
  if (!list.length) { g.innerHTML = `<div class="empty">${hitScope === 'all' ? (norm(hitQuery).length < 2 ? 'Napiš aspoň 2 písmena.' : 'Nic nenalezeno.') : hitQuery ? `V téhle sadě není „${esc(hitQuery)}“. Zkus Všechny sady (promo karty z boxů).` : 'Žádné hity.'}</div>`; return; }
  const shown = list.slice(0, 320);
  g.innerHTML = shown.map(c => {
    const h = c._a ? asiaHit(c._a, draft.lang) : hitFromBrief(c, c._r), p = draft.hits.find(x => x.id === c.id);
    if (c._a) return cardTile(h, {lang:draft.lang, act:'card', info:true, dec:'cdec', picked:p && p.qty, sub:asiaSub(c._a), setLabel:hitScope === 'all' ? c._set : '', loading:!asiaReady(c._a)});
    return cardTile(withLoc(h, draft.lang), {lang:draft.lang, act:'card', info:true, dec:'cdec', picked:p && p.qty, setLabel:c._set, loading:!cardCache[c.id]});
  }).join('');
  shown.slice(0, 90).filter(c => c._a ? !asiaReady(c._a) : !isFresh(c.id)).forEach(c => (c._a ? asiaFetch(c._a) : cardInfo(c.id)).then(() => { clearTimeout(galT); galT = setTimeout(() => { renderGallery(); }, 250); }).catch(() => {}));
}
let gT = null;
function searchGlobal(q) {
  clearTimeout(gT);
  if (norm(q).length < (CJK(draft.lang) && cjkNorm(q) ? 1 : 2)) { globalRes = []; globalLoading = false; renderGallery(); return; }
  globalLoading = true; renderGallery();
  gT = setTimeout(async () => {
    globalQ = q;
    if (CJK(draft.lang)) {
      const L = draft.lang; try { await loadAsia(L); if (globalQ !== q) return; globalRes = searchAsia(q, L).slice(0, 120).map(asiaBrief); } catch { globalRes = []; }
      globalLoading = false; renderGallery(); return;
    }
    const wl = wizSearch(q, ''); if (wl && wl.length) { globalRes = wl.slice(0, 120).map(c => (h => Object.assign(h, {_set:h.setName}))(fromIdx(c))); globalLoading = false; renderGallery(); return; }
    try {
      const l = await getJSON(`${API}/cards?name=${encodeURIComponent(q)}&sort:field=updated&sort:order=DESC&pagination:itemsPerPage=60`);
      if (globalQ !== q) return;
      const nm = Object.fromEntries(sets.map(s => [s.id, s.name]));
      globalRes = l.filter(c => !POCKET.test(c.id)).map(c => Object.assign({}, c, {_set:nm[setIdOf(c.id)] || setIdOf(c.id)}));
    } catch { globalRes = []; }
    globalLoading = false; renderGallery();
  }, 350);
}
async function addHit(id) {
  const ex = draft.hits.find(h => h.id === id);
  const ac = isAsiaId(id) && asiaCard(id, draft.lang);
  if (ex) ex.qty++;
  else if (ac) {
    const h = Object.assign(asiaHit(ac, draft.lang), {qty:1, override:null}), L = draft.lang;
    draft.hits.push(h);
    if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
    asiaFetch(ac).then(() => { const n = asiaHit(ac, L); Object.assign(h, {eur:n.eur, loc:n.loc, rarity:n.rarity}); saveDraft(); if (draft.step === 3) { renderPicked(); renderFoot(); updLsc(); } }).catch(() => {});
  } else {
    const src = (globalRes || []).find(c => c.id === id) || ((setCards[draft.setId] || {}).cards || []).find(c => c.id === id) || {id};
    const h = Object.assign(hitFromBrief(src, (setCards[draft.setId] || {rar:{}}).rar[id]), {qty:1, override:null});
    draft.hits.push(h);
    if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
    cardInfo(id).then(i => { Object.assign(h, {rarity:i.r || h.rarity, eur:i.e, name:h.name || i.n, image:h.image || i.img, localId:h.localId || i.l, setName:i.s || h.setName}); saveDraft(); if (draft.step === 3) { renderPicked(); renderFoot(); updLsc(); } }).catch(() => {});
  }
  { const h = draft.hits.find(x => x.id === id), L = draft.lang; if (h && !ac && EU(L) && !h.loc) locSet(L, setIdOf(id)).catch(() => {}).then(() => loadLocal(L)).then(() => { const l = draft.lang === L && euLoc(h, L); if (l) { h.loc = l; saveDraft(); if (draft.step === 3) renderPicked(); } }).catch(() => {}); }
  saveDraft(); renderPicked(); renderGallery(); renderFoot(); updLsc();
}
function setGift(on) {
  draft.gift = on; if (!on && !(Number(draft.price) > 0)) { draft.price = prodDefaults(draft.product, draft.lang, draft.setId).cz; draft.priceTouched = false; }
  saveDraft(); renderProdStep(); updLsc();
}
// 0 Kč written as the price = a present
document.addEventListener('change', e => { if (e.target.id === 'fPrice' && e.target.value !== '' && Number(e.target.value) === 0) setGift(true); });
const updLsc = () => { const l = $('lsc'); if (l) l.innerHTML = liveScorePill(); };
function renderResultStep() {
  const e = evaluate(draft), v = verdict(e.score), [c1, c2] = scoreCol(e.score);
  const hs = draft.hits.slice().sort((a, b) => hitValue(b, draft.lang) - hitValue(a, draft.lang));
  const topG = hs[0] ? graded(gEur(hs[0], draft.lang), hs[0].setId || setIdOf(hs[0].id), hs[0], draft.lang) : null;
  $('stepb').innerHTML = `<div class="res">
    <div><div class="scard" style="--c1:${c1};--c2:${c2}">
      <div class="lab">${esc(draft.setName)} · ${esc(prodOf(draft.product).n)}</div>
      <div class="ring">${ringSVG(e.score, 'r')}<div class="v"><div><b>${cnt(e.score, 'score')}</b><small>z 10</small></div></div></div>
      <div class="verd">${v[1]}</div><p>${v[2]}</p>
      <div class="nums"><div><span>Hity</span><b>${cnt(e.nHits, 'int')}</b></div><div><span>Nové karty</span><b>${cnt(e.nNew, 'int')}</b></div>
      <div><span>Hodnota karet</span><b>${cnt(e.value)}</b></div><div><span>${e.gift ? 'Dostal jsi' : e.assumed ? 'Běžná cena' : 'Zaplaceno'}</span><b class="gft">${e.gift ? GIFT + 'Dárek' : kc(e.price)}</b></div></div>
    </div></div>
    <div>
      <div class="panel"><h3>Proč ${dec(e.score)} z 10</h3>${whyHTML(e.why)}
      ${topG ? `<div class="gpot"><div><small>Kdyby ${esc(hs[0].name)} dostala PSA 10</small><b>${topG.r10 ? '' : '~'}${kcE(topG.psa10 * rate())}</b><small>BGS 10 ${topG.rb ? '' : '~'}${kcE(topG.bgs10 * rate())}${topG.r10 && topG.rb ? '' : ' · ~ je odhad'}</small></div></div>` : ''}</div>
      ${hs.length ? `<div class="sh" style="margin-top:22px"><h2>Tvoje hity</h2></div><div class="cgrid reveal">${hs.map((h, i) => cardTile(h, {mine:true, lang:draft.lang, act:'hitd', qty:h.qty}).replace('<div class="ct', `<div style="animation-delay:${i * 120}ms" class="ct`)).join('')}</div>` : ''}
    </div></div>`;
  animateIn($('stepb'));
}
function saveOpening() {
  if (!draft.setId) return;
  const o = JSON.parse(JSON.stringify(draft));
  if (isGift(o)) { o.gift = true; o.price = 0; } else delete o.gift; delete o.worth;
  const bu = o.boxUid, su = o.serUids || []; delete o.step; delete o.priceTouched; delete o.boxUid; delete o.serUids;
  o.price = Number(o.price) || 0; o.packs = Number(o.packs) || 0; o.extra = Number(o.extra) || 0;
  o.rate = rate(); o.coef = coef(o.lang);
  const isEdit = !!o.id;
  if (!o.id) { o.id = uid(); o.createdAt = Date.now(); }
  o.updatedAt = Date.now();
  const i = openings.findIndex(x => x.id === o.id);
  if (i >= 0) { o.hits.forEach(h => { const w = cgList((openings[i].hits || []).find(y => y.id === h.id)); if (w.length) h.cgs = w; const sl = slabsOf((openings[i].hits || []).find(y => y.id === h.id)); if (sl.length) h.slabs = sl; }); openings[i] = o; } else openings.push(o);
  persistOpenings(); if (bu) boxTake(bu, 1); su.forEach(undoAdd);
  const sc = evaluate(o).score;
  const keep = {lang:draft.lang, product:draft.product};
  const d = prodDefaults(keep.product, keep.lang);
  draft = Object.assign(blankDraft(), keep, {packs:d.p, price:d.cz}); hitQuery = ''; rarFilter = 'all';
  saveDraft();
  if (sc >= 7.5) confetti();
  toast(isEdit ? 'Změny uloženy.' : 'Opening uložen do historie.');
  location.hash = 'historie';
  setTimeout(() => openDetail(o.id), 80);
}

// ---------------- HISTORY ----------------
function renderHistory() {
  const q = norm(histQuery);
  let list = openings.map(o => ({o, e:evaluate(o)}));
  if (q) list = list.filter(({o}) => norm(o.setName + ' ' + prodOf(o.product).n + ' ' + (o.place || '') + ' ' + (o.hits || []).map(h => h.name).join(' ')).includes(q));
  list.sort((a, b) => histSort === 'score' ? b.e.score - a.e.score : histSort === 'hits' ? b.e.nHits - a.e.nHits || b.e.score - a.e.score : histSort === 'value' ? b.e.value - a.e.value : (b.o.date || '').localeCompare(a.o.date || '') || (b.o.createdAt || 0) - (a.o.createdAt || 0));
  $('v-historie').innerHTML = `<div class="hhead"><h1>Historie</h1><a class="btn fire sm" href="#novy">+ Nový</a></div>
    ${openings.length ? `<div class="htools"><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="histQ" placeholder="Hledej sadu, kartu, obchod…" value="${esc(histQuery)}"></div>
    <select id="histSort" aria-label="Řazení" style="width:auto;flex:none">${[['date', 'Nejnovější'], ['score', 'Nejlepší hodnocení'], ['hits', 'Nejvíc hitů'], ['value', 'Nejvyšší hodnota']].map(([k, n]) => `<option value="${k}" ${histSort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="hlist" id="hlist">${list.length ? list.map(x => openingCard(x.o, x.e)).join('') : '<div class="empty">Nic nenalezeno.</div>'}</div>` :
    `<div class="emptyb"><h3>Historie je prázdná</h3><p>Každý uložený opening se tu objeví a zůstane uložený v zařízení.</p><a class="btn fire" href="#novy">Zapsat první opening</a></div>`}`;
}
// a saved opening turns into a present and back
function giftOf(id) {
  const o = openings.find(x => x.id === id); if (!o) return;
  if (o.gift) { editOpening(id); draft.step = 2; draft.gift = false; draft.price = ''; draft.priceTouched = false; saveDraft(); renderWizard(); return; }
  const was = {price:o.price, gift:o.gift}, put = v => { const x = openings.find(y => y.id === id); if (!x) return; Object.assign(x, v, {updatedAt:Date.now()}); if (!x.gift) delete x.gift; persistOpenings(); render(); if ($('dlg').open) openDetail(id); };
  put({gift:true, price:0}); toast('Uloženo jako dárek.', () => put(was));
}
function openDetail(id) {
  const o = openings.find(x => x.id === id); if (!o) return;
  const e = evaluate(o), v = verdict(e.score), [c1, c2] = scoreCol(e.score);
  const hs = (o.hits || []).slice().sort((a, b) => hitValue(b, o.lang) - hitValue(a, o.lang));
  sheet(`<div class="shd"><span class="grab"></span><h3>${esc(o.setName)}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd">
     <div class="scard srow" style="--c1:${c1};--c2:${c2}">
       <div class="ring">${ringSVG(e.score, 'd')}<div class="v"><div><b style="font-size:38px">${dec(e.score)}</b><small>z 10</small></div></div></div>
       <div style="min-width:0"><div class="verd">${v[1]}</div><p class="mute" style="margin:4px 0 0;font-size:14px">${esc(prodOf(o.product).n)} · ${esc(langOf(o.lang).n)} · ${esc(fmtDate(o.date))}${o.place ? ' · ' + esc(o.place) : ''}</p></div>
     </div>
     <div class="kv" style="margin-top:14px"><div><span>Hity</span><b>${e.nHits}</b></div><div><span>Balíčků</span><b>${esc(o.packs)}</b></div><div><span>Hodnota dnes</span><b>${kc(e.value)}</b></div><div><span>${e.gift ? 'Dostal jsi' : e.assumed ? 'Běžná cena' : 'Zaplaceno'}</span><b class="gft">${e.gift ? GIFT + 'Dárek' : kc(e.price)}</b></div></div>
     <button type="button" class="btn sm ghost" data-giftof="${esc(o.id)}" style="width:100%;margin-top:10px">${e.gift ? 'Nebyl to dárek, doplnit cenu' : GIFT + 'Byl to dárek'}</button>
     <button type="button" class="btn fire shb" data-shareo="${esc(o.id)}">Obrázek na sdílení</button>
     <div class="panel" style="margin-top:14px;padding:16px">${whyHTML(e.why)}</div>
     ${hs.length ? `<div class="sh" style="margin-top:20px"><h2 style="font-size:18px">Hity</h2></div><div class="cgrid">${hs.map(h => cardTile(h, {mine:true, lang:o.lang, act:'ohit', qty:h.qty, extra:h.sold ? `<small class="sold">Prodáno${h.sold < (h.qty || 1) ? ` ${h.sold}×` : ''}</small>` : ''}).replace(`data-ohit="${esc(h.id)}"`, `data-ohit="${esc(o.id)}|${esc(h.id)}"`)).join('')}</div>` : '<p class="mute">Bez hitů.</p>'}
   </div>
   <div class="sft"><button type="button" class="btn sm" data-edit="${esc(o.id)}">Upravit</button><button type="button" class="btn sm" data-refresh="${esc(o.id)}">Obnovit ceny</button><span class="sp"></span><button type="button" class="btn sm ghost" data-del="${esc(o.id)}" style="color:var(--bad)">Smazat</button></div>`);
  animateIn($('dlg'));
}
// ---------------- PICTURE FOR SHARING ----------------
let shP = null; // {id, money, blob, url}
const loadImg = u => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = u; });
const cardPic = async h => { const b = imgOf(h); if (!b) return null; const u = imgSrc(b, 'high'); for (const x of [u, `${WSRV}${encodeURIComponent(u)}&w=600`]) try { return await loadImg(x + (x.includes('?') ? '&' : '?') + 's=1'); } catch {} return null; };
async function drawShare(o, money) {
  const e = evaluate(o), v = verdict(e.score), [c1, c2] = scoreCol(e.score), W = 1080, H = 1350, cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = W; cv.height = H;
  const hs = (o.hits || []).slice().sort((a, b) => hitValue(b, o.lang) - hitValue(a, o.lang)), pr = CJK(o.lang) ? null : prodOfSet(o.setId, o.product) || prodOfSet(o.setId, 'pack');
  const D = '800 60px Unbounded', B = '600 30px Inter', tx = 'ěščřžýáíéůúťďňĚŠČŘŽ0123456789 Kč+−'; await Promise.all([D, B, '700 30px Unbounded'].map(f => document.fonts.load(f, tx))).catch(() => {});
  const [pp, ...cp] = await Promise.all([pr ? loadImg(pr.src).catch(() => null) : null, ...hs.slice(0, 3).map(cardPic)]), cards = cp.filter(Boolean);
  const T = (t, x, y, f, col = '#fff', al = 'left') => { c.font = f; c.fillStyle = col; c.textAlign = al; c.fillText(t, x, y); };
  const fit = (t, w, size, fam, wt) => { let n = size; do { c.font = `${wt} ${n}px ${fam}`; n -= 2; } while (c.measureText(t).width > w && n > 22); return c.font; };
  const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  // background: glow in the colours of the score and rays behind the cards
  c.fillStyle = '#0b0a10'; c.fillRect(0, 0, W, H);
  for (const [x, y, R, col, a] of [[120, 160, 900, c1, '99'], [1000, 760, 900, c2, '66'], [200, 1300, 700, c1, '44']]) { const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, col + a); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  const cx = W / 2, cy = 620; c.save(); c.translate(cx, cy); for (let i = 0; i < 18; i++) { const g = c.createLinearGradient(0, 0, 0, -900); g.addColorStop(0, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(-70, -900); c.lineTo(70, -900); c.fill(); c.rotate(Math.PI / 9); } c.restore();
  T('Deník openingů', 64, 92, '700 30px Unbounded'); T(fmtDate(o.date), W - 64, 92, B, 'rgba(255,255,255,.8)', 'right');
  T(o.setName, 64, 188, fit(o.setName, W - 128, 74, 'Unbounded', 800)); T(`${prodOf(o.product).n}${o.lang !== 'en' ? ` · ${langOf(o.lang).n}` : ''}${e.gift ? ' · dárek' : ''}`, 64, 240, '600 34px Inter', 'rgba(255,255,255,.86)');
  // product behind, the best cards in front
  const put = (im, x, y, h, rot, rad) => { const w = im.naturalWidth / im.naturalHeight * h; c.save(); c.translate(x, y); c.rotate(rot * Math.PI / 180); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 50; c.shadowOffsetY = 26; if (rad) { c.fillStyle = '#000'; rr(-w / 2, -h / 2, w, h, rad); c.fill(); c.shadowColor = 'transparent'; rr(-w / 2, -h / 2, w, h, rad); c.clip(); } c.drawImage(im, -w / 2, -h / 2, w, h); c.restore(); };
  const n = cards.length, isPack = pr && pr.k === 'pack', ph = im => Math.min(isPack ? 560 : 430, (isPack ? 400 : 440) * im.naturalHeight / im.naturalWidth);
  if (!n) { if (pp) { const h = Math.min(680, 760 * pp.naturalHeight / pp.naturalWidth); put(pp, cx, cy, h, 3); } }
  else { const bx0 = pp ? 250 : cx; if (pp) put(pp, bx0, 640, ph(pp), -7);
    const mid = pp ? 676 : cx, L = n === 1 ? [[0, 0, 4, 620]] : n === 2 ? [[130, 16, 10, 520], [-70, 0, -4, 590]] : [[172, 30, 12, 452], [-150, 24, -11, 490], [36, 0, 3, 600]], ord = n === 1 ? [0] : n === 2 ? [1, 0] : [2, 1, 0];
    ord.forEach((k, i) => put(cards[k], mid + L[i][0], cy + L[i][1], L[i][3], L[i][2], 22)); }
  // the result
  rr(48, 1000, W - 96, 268, 40); c.fillStyle = 'rgba(11,10,16,.74)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 2; c.stroke();
  const rx = 178, ry = 1134; c.lineWidth = 16; c.strokeStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(rx, ry, 88, 0, 7); c.stroke(); const g = c.createLinearGradient(90, 1046, 266, 1222); g.addColorStop(0, c1); g.addColorStop(1, c2); c.strokeStyle = g; c.lineCap = 'round'; c.beginPath(); c.arc(rx, ry, 88, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(.9999, e.score / 10)); c.stroke();
  T(dec(e.score), rx, ry + 16, '800 54px Unbounded', '#fff', 'center'); T('z 10', rx, ry + 48, '600 22px Inter', 'rgba(255,255,255,.75)', 'center');
  T(v[1], 310, 1078, '800 42px Unbounded'); const best = hs[0] && ((hs[0].loc && hs[0].loc.n) || hs[0].name);
  { const t = best ? `Nejlepší: ${best}${money ? `, ${kc(hitValue(hs[0], o.lang))}` : ''}` : 'Bez hitů'; T(t, 310, 1124, fit(t, 680, 30, 'Inter', 600), 'rgba(255,255,255,.86)'); }
  [['Balíčků', String(o.packs || 0), '#fff'], ['Hitů', String(e.nHits), '#fff'], ...(money ? [['Hodnota', kc(e.value), '#fff']] : [])].forEach(([l, t, col], i) => { const x = 310 + i * 236; T(l, x, 1186, '600 25px Inter', 'rgba(255,255,255,.72)'); T(t, x, 1230, fit(t, 218, 36, 'Unbounded', 700), col); });
  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('blob')), 'image/png'));
}
async function openShare(id, money = true) {
  const o = openings.find(x => x.id === id); if (!o) return;
  if (shP && shP.url) URL.revokeObjectURL(shP.url); const me = shP = {id, money, blob:null, url:null};
  sheet(`<div class="shd"><span class="grab"></span><h3>Obrázek na sdílení</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
    <div class="sbd"><div class="shpv" id="shPv"><div class="load"><span class="spin"></span>Kreslím obrázek…</div></div>
    <div class="seg" role="group" aria-label="Ceny na obrázku"><button type="button" data-shm="1" aria-pressed="${money}">S cenami</button><button type="button" data-shm="0" aria-pressed="${!money}">Bez cen</button></div></div>
    <div class="sft"><button type="button" class="btn ghost" data-shsave disabled>Uložit</button><span class="sp"></span><button type="button" class="btn fire" data-shgo disabled>Sdílet</button></div>`);
  try {
    me.blob = await drawShare(o, money); if (shP !== me || !$('shPv')) return; me.url = URL.createObjectURL(me.blob);
    $('shPv').innerHTML = `<img src="${me.url}" width="1080" height="1350" alt="Opening ${esc(o.setName)}, hodnocení ${dec(evaluate(o).score)} z 10">`;
    const can = navigator.canShare && navigator.canShare({files:[shFile()]}); document.querySelector('[data-shsave]').disabled = false; const b = document.querySelector('[data-shgo]'); if (can) b.disabled = false; else b.remove();
  } catch { if (shP === me && $('shPv')) $('shPv').innerHTML = '<div class="empty">Obrázek se nepodařilo vytvořit. Zkontroluj internet a zkus to znovu.</div>'; }
}
const shName = () => { const o = openings.find(x => x.id === shP.id); return `opening-${norm(o ? o.setName : '').replace(/[^a-z0-9]+/g, '-') || 'pokemon'}.png`; };
const shFile = () => new File([shP.blob], shName(), {type:'image/png'});
function shSave() { const a = document.createElement('a'); a.href = shP.url; a.download = shName(); document.body.appendChild(a); a.click(); a.remove(); toast('Obrázek uložen.'); }
async function shGo() { try { await navigator.share({files:[shFile()]}); } catch (e) { if (e && e.name !== 'AbortError') toast('Sdílení nevyšlo. Zkus obrázek uložit.'); } }
function editOpening(id) {
  const o = openings.find(x => x.id === id); if (!o) return;
  draft = Object.assign(blankDraft(), JSON.parse(JSON.stringify(o)), {priceTouched:true, step:3});
  if (!o.gift && !Number(o.price)) draft.price = ''; // the price was never filled in, that is not a present
  saveDraft(); ensureSetCards(o.setId); closeSheet(); location.hash = 'novy'; if (view === 'novy') renderWizard();
}
function deleteOpening(id) {
  const i = openings.findIndex(x => x.id === id); if (i < 0) return;
  const [o] = openings.splice(i, 1); persistOpenings(); closeSheet(); render();
  toast(`Smazáno: ${o.setName}`, () => { openings.splice(i, 0, o); persistOpenings(); render(); });
}
async function refreshPrices(list) {
  const ids = [...new Set(list.flatMap(o => (o.hits || []).map(h => h.id)).filter(Boolean))];
  toast(`Aktualizuji ceny ${ids.length} karet…`);
  await Promise.all(ids.filter(id => !isAsiaId(id)).map(id => cardInfo(id, true).catch(() => null)));
  // Japanese / Korean / Chinese hits: their own Cardmarket price, otherwise the English card with the same picture
  await Promise.all(list.flatMap(o => (o.hits || []).filter(h => isJaLoc(h.loc)).map(async h => {
    const i = await jaInfo(h.loc.id, true).catch(() => null); if (i && i.e != null) h.loc.e = i.e * asiaRatio(o.lang);
    else if (h.en) { const j = await cardInfo(h.en, true).catch(() => null); if (j && j.e != null) h.eur = j.e; }
  })));
  list.forEach(o => (o.hits || []).forEach(h => { if (isAsiaId(h.id)) return; const c = cardCache[h.id]; if (c && c.e) h.eur = c.e; vrSet(h, c); if (c && c.r && !h.rarity) h.rarity = c.r; }));
  persistOpenings(); render();
  toast('Ceny aktualizovány podle Cardmarketu.');
}

// ---------------- card detail ----------------
let cgLast = null, scanTop = null;
async function openCard(h, lang, ctx) {
  lang = lang || 'en'; cgLast = {h, lang}; cardLast = {h, lang, ctx}; const h0 = h; const ref = ctx && ctx.own ? 'own:' + ctx.own : ctx && ctx.hit ? 'hit:' + ctx.hit : '', mine = () => cgList((cgRec(ref) || {}).x);
  const L = h.loc, J = isJaLoc(L), enName = h.name, K = J ? asiaRatio(lang) : coef(lang);
  if (L) h = Object.assign({}, h, {name:L.n || h.name, localId:L.l || h.localId, setName:L.sn || h.setName, rarity:h.rarity || L.r});
  const draw = info => {
    const all = info, vx = verRec(ctx), vr = (vx ? vx.x : h0).vr, vv = vr && info && (info.vs || []).find(q => q.k === vr.k); if (vv && vrSet(vx ? vx.x : h0, info) && vx) vx.save();
    if (vr) info = Object.assign({}, info, {tr:null, e7:null, e30:null, lo:null}, vv || {e:vr.e || (info && info.e)});
    const est = J && !(info && info.e) && L.e == null && h.eur ? h.eur * coef(lang) / K : null, eurRaw = info && info.e ? info.e : J ? (L.e != null ? L.e / K : est) : h.eur, adj = (eurRaw || 0) * K;
    const R = rate(), rec = (cgRec(ref) || vx || {}).x, ed1 = ctx && ctx.ed1 != null, own = rec && rec.override != null && rec.override !== '';
    // graded prices come from the price this copy is counted with: 1st edition, a price the user wrote down, Czech prices
    const geur = ed1 ? ctx.ed1 / R : own ? Number(rec.override) / R : adj * (rec ? czK() : 1), gx = ed1 ? {id:h.id, rarity:h.rarity, ed1:true} : rec || {id:h.id, rarity:h.rarity, vr}, sid = h.setId || setIdOf(h.id);
    const g = graded(geur, sid, gx, lang), from = ed1 ? 'ceny 1. edice' : own ? 'tvojí ceny' : vr ? `ceny verze ${(vv || vr).n}` : 'ceny bez známky';
    const ch = info && info.e7 && info.e30 ? (info.e7 - info.e30) / info.e30 * 100 : null;
    const q = encodeURIComponent(`${h.name} ${h.localId || ''}`.trim());
    sheet(`<div class="shd"><span class="grab"></span><h3>${esc(h.name)}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
     <div class="sbd"><div class="cdet">
       <div><div class="ct t${rarT(h.rarity)}" data-tilt><div class="cimg">${imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h), 'high'))}" data-cid="${esc(h.id)}" data-q="high" alt="${esc(h.name)}">` : `<span class="ph">${esc(h.name)}</span>`}</div></div></div>
       <div>
         <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${h.rarity || !J ? `<span class="rp r${rarT(h.rarity)}">${esc(rarL(h.rarity))}</span>` : ''}<span class="mute" style="font-size:14px">#${esc(h.localId || '')} · ${esc(h.setName || (info && info.s) || '')}${info && info.il ? ' · ilustrace ' + esc(info.il) : ''}</span></div>
         ${verBlock(vx, all, K * R)}
         ${ctx && ctx.ed1 != null ? `<p class="note"><b>1. edice: ${kc(ctx.ed1)}</b><br>Tahle cena je z USA. Ceny z Cardmarketu níž patří běžnému vydání stejné karty, gradované ceny 1. edici.</p>` : ''}
         ${eurRaw ? trustBox(info, lang, J, est, K, adj * R) : ''}
         <div class="kv" style="margin-top:14px">
           <div><span>${est ? `Raw (${esc(langOf(lang).c)}) – odhad z anglické` : J ? (lang === 'ja' ? 'Raw (JP) – Cardmarket' : `Raw (${esc(langOf(lang).c)}) – odhad z JP`) : lang === 'en' ? 'Raw (EN) – Cardmarket' : `Raw (${esc(langOf(lang).c)}) – odhad`}</span><b>${eurRaw ? kc(adj * R) : '—'}</b></div>
           ${info && info.tr ? `<div><span>Trend</span><b>${kc(info.tr * K * R)}</b></div>` : ''}
           <div><span>Průměr 7 dní</span><b>${info && info.e7 ? kc(info.e7 * K * R) : '—'}</b></div>
           <div><span>Průměr 30 dní</span><b>${info && info.e30 ? kc(info.e30 * K * R) : '—'}</b></div>
           <div><span>Nejlevnější nabídka</span><b>${info && info.lo ? kc(info.lo * K * R) : '—'}</b></div>
         </div>
         <div class="lc" id="cardCh"></div>
         ${ch != null ? `<p style="margin:10px 0 0;font-size:14px">Trend za týden: <b class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'} ${dec(Math.abs(ch))} %</b> proti 30dennímu průměru</p>` : ''}
         ${slabBlock(ref)}
         ${lgBlock(ref, h, enName, lang)}
         ${czBlock(ref, h, enName, lang, adj * R)}
         ${cgBlock(ref, geur, sid)}
         ${g ? `<h3 style="font-size:16px;margin-top:18px">Gradované${ed1 ? ' v 1. edici' : ''} ${g.P && !g.en ? '' : '(odhad)'}</h3>
         <p class="note" style="margin:4px 0 8px">${g.r10 && g.r9 && g.rb && g.rc ? 'Bez známky' : 'Odhady počítám z ' + esc(from)}: <b>${kc(geur * R)}</b></p>
         <div class="gtable">${[['psa', 'PSA 10', g.psa10, g.r10 && piRow(g.P, 'PSA', '10')], ['bgs', 'BGS 10 Pristine', g.bgs10, g.rb && piRow(g.P, 'BGS', '10P')], ['cgc', 'CGC 10', g.cgc10, g.rc && piRow(g.P, 'CGC', '10')], ['', 'PSA 9', g.psa9, g.r9 && piRow(g.P, 'PSA', '9')]].map(([c, n, v, q]) => `<div class="gt ${c}"><span>${n}</span><b>${q ? '' : '~'}${kcE(v * R)}</b>${g.P && !g.en ? `<small>${q ? (q[3] ? 'prodáno ' + esc(fmtDate(q[4])) : `${q[1]} ${plural(q[1], 'prodej', 'prodeje', 'prodejů')}`) : 'odhad'}</small>` : ''}</div>`).join('')}</div>
         ${piLine(g, gx, lang)}${g.P && !g.en ? piTable(g.P) : ''}
         ${g.real || g.sold || g.P ? '' : `<p class="note" style="margin:8px 0 0">Podobné karty se s PSA 10 prodávají většinou za ${kcE(Math.max(geur * R, sig(g.psa10 * R / g.sp, 2)))} až ${kcE(sig(g.psa10 * R * g.sp, 2))}.</p>`}
         ${mine().length || (rec && slabsOf(rec).length >= (ref.startsWith('own:') ? rec.qty || 1 : Math.max(1, left(rec)))) ? '' : psaPanel(geur, sid, gx, lang)}` : '<p class="mute">Bez ceny karty nejde gradovanou hodnotu odhadnout.</p>'}
         <button type="button" class="btn sm ghost" style="margin-top:12px;width:100%" data-cgown="${esc(ref)}">${mine().length ? 'Změřit centering znovu' : 'Změřit centering a odhadnout PSA'}</button>
         ${ctx && (ctx.own || ctx.hit || ctx.edit != null || ctx.wish) ? '' : `<button type="button" class="btn sm ghost" style="margin-top:8px;width:100%" data-wlast>${wishOf(h0, lang) ? '♥ Ve wishlistu' : '♡ Přidat do wishlistu'}</button>`}
         ${g && (!g.r10 || g.real) ? p10Block(ref, enName, h.localId, g) : ''}
         <div class="links"><a href="https://www.pricecharting.com/search-products?type=prices&q=${encodeURIComponent(`${enName} ${h.localId || ''}`.trim())}" target="_blank" rel="noopener">PriceCharting (PSA)</a><a href="https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(enName + ' ' + (h.localId || '') + ' PSA 10')}&LH_Sold=1&LH_Complete=1" target="_blank" rel="noopener">eBay prodané PSA 10</a><a href="https://www.psacard.com/auctionprices/search?q=${encodeURIComponent(`${enName} ${h.localId || ''}`.trim())}" target="_blank" rel="noopener">PSA aukce</a></div>
         <p class="note">${g && g.real ? 'PSA 10 počítám s cenou, kterou jsi zapsal. PSA 9 a další známky z ní odvozuji.' : g && g.P && !g.en ? 'Známky, které se poslední dobou neprodaly, odhaduji z těch prodaných. ' : (g && g.sold ? 'PSA 10 vychází z prodeje této karty v listopadu 2026 (Fanatics Collect), ostatní známky z ní odvozuji. ' : 'Gradované ceny odhaduji z ceny karty bez známky a z toho, za kolik se v roce 2026 prodávaly karty ze stejné doby, hlavně v USA. ') + (g && g.old && !(g.P && !g.en) ? 'U starých karet je rozdíl mezi kusy obrovský a skutečná cena může být i třikrát jinde. ' : '') + (g && g.P && !g.en ? '' : 'Ověř si skutečné prodeje přes odkazy a zapiš cenu, aplikace pak bude počítat s ní.')}</p>
         ${ctx && ctx.edit != null ? editBlock(ctx.edit) : ctx && ctx.own ? ownBlock(ctx.own) : ctx && ctx.wish ? wishBlock(ctx.wish) : ''}
         ${ctx && (ctx.own || (ctx.hit && left(h0) > 0)) ? sellBlock(ref) : ''}
       </div></div></div>
     ${ctx && ctx.edit != null ? `<div class="sft"><button type="button" class="btn sm ghost" data-prm="${ctx.edit}" style="color:var(--bad)">Odebrat</button><span class="sp"></span><button type="button" class="btn sm fire" data-close>Hotovo</button></div>` : ctx && ctx.own ? `<div class="sft"><button type="button" class="btn sm ghost" data-orm="${esc(ctx.own)}" style="color:var(--bad)">Odebrat</button><span class="sp"></span><button type="button" class="btn sm" data-sell="own:${esc(ctx.own)}">Prodal jsem</button><button type="button" class="btn sm fire" data-close>Hotovo</button></div>` : ctx && ctx.hit && left(h0) > 0 ? `<div class="sft"><button type="button" class="btn sm" data-sell="hit:${esc(ctx.hit)}">Prodal jsem</button><span class="sp"></span><button type="button" class="btn sm fire" data-close>Hotovo</button></div>` : ctx && ctx.wish ? `<div class="sft"><button type="button" class="btn sm ghost" data-wrm="${esc(ctx.wish)}" style="color:var(--bad)">Odebrat z wishlistu</button><span class="sp"></span><button type="button" class="btn sm fire" data-wgot="${esc(ctx.wish)}">Už ji mám</button></div>` : ctx && ctx.back ? `<div class="sft"><button type="button" class="btn sm ghost" data-${ctx.back}>Zpět</button><span class="sp"></span><button type="button" class="btn fire" data-${ctx.back}="${esc(h.id)}">Přidat do sbírky</button></div>` : ctx && ctx.add ? `<div class="sft"><span class="sp"></span><button type="button" class="btn fire" data-addclose="${esc(h.id)}">Přidat do openingu</button></div>` : ''}`);
    cardChart($('cardCh'), h0, lang, adj * R); if (g) piCard(gx, lang);
  };
  if (J) {
    draw(cardCache['ja:' + L.id]);
    try { const i = await jaInfo(L.id), en = h.en || (isAsiaId(h.id) ? null : h.id); if (i.e == null && L.e == null && en) { const j = await cardInfo(en).catch(() => null); if (j) h.eur = j.e; } if ($('dlg').open) draw(i); if (ctx && ctx.own) { const x = owned.find(o => o.uid === ctx.own); if (x && x.loc && i.e != null && x.loc.e !== i.e * K) { x.loc.e = i.e * K; persistOwned(); } } } catch {}
    return;
  }
  draw(cardCache[h.id]);
  const noPid = EU(lang) && cardCache[h.id] && !('pid' in cardCache[h.id]);
  if (h.id && (noPid || !cardCache[h.id] || !('vs' in cardCache[h.id]) || Date.now() - cardCache[h.id].t >= TTL)) { try { const i = await cardInfo(h.id, noPid); if ($('dlg').open) draw(i); } catch {} }
}
// the record whose version can be chosen: own card, hit of an opening, card being added to an opening, wishlist
function verRec(ctx) {
  if (!ctx) return null; if (ctx.own || ctx.hit) return cgRec(ctx.own ? 'own:' + ctx.own : 'hit:' + ctx.hit);
  if (ctx.edit != null) { const x = draft.hits[ctx.edit]; return x ? {x, save:() => { saveDraft(); renderPicked(); renderFoot(); }} : null; }
  const x = ctx.wish && wish.find(o => o.uid === ctx.wish); return x ? {x, save:persistWish} : null;
}
function verBlock(r, info, K) {
  const x = r && r.x, V = info && info.vs; if (!x || isJaLoc(x.loc) || !V) return '';
  const on = x.vr && V.some(v => v.k === x.vr.k) ? x.vr.k : '', opt = (k, n, e) => `<option value="${esc(k)}"${k === on ? ' selected' : ''}>${esc(n)}${e ? ` – ${kc(e * K)}` : ''}</option>`;
  return `<div class="field" style="margin-top:14px"><label for="verS">Verze karty</label><select id="verS">${opt('', 'Obyčejná', info.e)}${V.map(v => opt(v.k, v.n, v.e)).join('')}</select></div>${r.own && x.qty > 1 ? `<p class="note" style="margin:8px 0 0">Platí pro všech ${x.qty} ${plural(x.qty, 'kus', 'kusy', 'kusů')}. <button type="button" class="lnk" data-versplit="${esc(x.uid)}">Oddělit jeden kus</button></p>` : ''}`;
}
function verPick(k) {
  const r = cardLast && verRec(cardLast.ctx); if (!r) return; const v = k && ((cardCache[r.x.id] || {}).vs || []).find(q => q.k === k);
  if (v) r.x.vr = {k:v.k, n:v.n, e:v.e}; else delete r.x.vr; cardLast.h = r.x; r.save(); cardAgain(); render();
}
// two pieces of one card in different versions: one of them becomes a record of its own
function verSplit(u) {
  const x = owned.find(o => o.uid === u); if (!x || x.qty < 2) return; const n = JSON.parse(JSON.stringify(x)); ['ql', 'cgs', 'cg', 'slabs', 'sell', 'tb', '_t'].forEach(f => delete n[f]);
  n.uid = uid(); n.qty = 1; const S = slabsOf(x); if (S.length >= x.qty) { n.slabs = S.slice(-1); x.slabs = S.slice(0, -1); } setQty(x, x.qty - 1); owned.splice(owned.indexOf(x), 0, n); persistOwned(); render(); openCard(n, n.lang, {own:n.uid}); toast('Jeden kus je teď zvlášť. Vyber mu verzi.');
}
function editBlock(i) {
  const h = draft.hits[i]; if (!h) return '';
  const auto = hitEurAdj(h, draft.lang) * rate();
  return `<h3 style="font-size:16px;margin-top:18px">V tomhle openingu</h3><div class="frow" style="margin-top:10px;align-items:end">
    <div class="field"><span class="lab">Počet kusů</span><div class="qty"><button type="button" data-pdec="${i}" aria-label="Ubrat">−</button><span id="pq">${h.qty}</span><button type="button" data-pinc="${i}" aria-label="Přidat">+</button></div></div>
    <div class="field money"><label for="pOvr">Vlastní cena za kus</label><input type="number" id="pOvr" data-ovr="${i}" min="0" step="1" placeholder="${Math.round(auto)}" value="${h.override ?? ''}"></div></div>`;
}

// ---------------- COLLECTION ----------------
// owned = cards the user already had (added by hand or scanned) – kept apart from openings, so balance/stats stay honest
let owned = load(LS.owned, []);
const persistOwned = () => { if (!save(LS.owned, owned)) toast('Nepodařilo se uložit – úložiště je plné. Udělej zálohu.'); };
let wish = load(LS.wish, []);
const persistWish = () => { if (!save(LS.wish, wish)) toast('Nepodařilo se uložit – úložiště je plné. Udělej zálohu.'); wishDot(); watchSoon(); };
// when the number of copies changes, remember the day: the chart of the collection needs it
function setQty(x, q) {
  const t = todayStr(), L = x.ql || [[x.added || t, x.qty]]; x.qty = q;
  if (L[L.length - 1][0] === t) L[L.length - 1][1] = q; else L.push([t, q]);
  if (L.length > 1) x.ql = L; else delete x.ql;
}
const qtyAt = (x, d) => { if (!x.ql) return (x.added || '') <= d ? x.qty : 0; let q = 0; for (const [a, n] of x.ql) if (a <= d) q = n; return q; };
let colSrc = 'all', addQ = '', addSet = '', ownLang = settings.ownLang || 'en', lastAdd = null;
const kk = s => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
const numKey = x => String(x || '').toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
const setNm = sid => (sets.find(s => s.id === sid) || {}).name || '';

// full English card index (~21k cards) for instant search and scan matching, cached in IndexedDB for a week
let cardIdx = null, cardIdxP = null;
const idbOpen = () => new Promise((res, rej) => { const r = indexedDB.open('denik', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbDo = (mode, fn) => idbOpen().then(db => new Promise((res, rej) => { const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); }));
function loadIndex() {
  if (cardIdx) return Promise.resolve(cardIdx);
  return cardIdxP = cardIdxP || (async () => {
    let raw = null;
    try { const c = await idbDo('readonly', s => s.get('cards')); if (c && Date.now() - c.t < 7 * 864e5) raw = c.d; } catch {}
    if (!raw) {
      const l = await getJSON(`${API}/cards`);
      raw = l.filter(c => !POCKET.test(c.id)).map(c => [c.id, c.localId, c.name, c.image || '']);
      try { await idbDo('readwrite', s => s.put({t:Date.now(), d:raw}, 'cards')); } catch {}
    }
    const cards = raw.map(([id, l, n, img]) => ({id, localId:l, name:n, image:img || null, sid:setIdOf(id), k:kk(n), num:numKey(l)}));
    const byK = new Map(); cards.forEach(c => { if (!byK.has(c.k)) byK.set(c.k, []); byK.get(c.k).push(c); });
    const names = [...byK.keys()].map(k => ({k, w:k.split(' ').length, c:k.replace(/ /g, '')}));
    return cardIdx = {cards, byK, names, byId:new Map(cards.map(c => [c.id, c]))};
  })().catch(e => { cardIdxP = null; throw e; });
}
const setRank = () => { const m = {}; sets.forEach((s, i) => m[s.id] = i); return m; };
const officialOf = sid => { const s = sets.find(x => x.id === sid); return s && s.cardCount ? (s.cardCount.official || s.cardCount.total) : null; };
function fromIdx(c) {
  const i = cardCache[c.id];
  return {id:c.id, name:c.name || (i && i.n) || '', localId:c.localId || (i && i.l) || '', image:staticImg(c.id) || imgStore[c.id] || c.image || (i && i.img) || null, rarity:(i && i.r) || null, eur:i ? i.e : null, setId:c.sid || setIdOf(c.id), setName:setNm(c.sid || setIdOf(c.id)) || (i && i.s) || ''};
}
// "pikachu 25/102", "charizard tg05", "4"
function parseQ(q) {
  let name = [], num = null, total = null;
  norm(q).replace(/\s*\/\s*/g, ' / ').replace(/[^a-z0-9/]+/g, ' ').trim().split(' ').forEach((w, i, a) => {
    if (w === '/') return;
    if (/\d/.test(w) && /^[a-z]{0,3}\d{1,3}[a-z]?$/.test(w)) { if (a[i - 1] === '/' && num) total = numKey(w).replace(/^[A-Z]+/, ''); else if (!num) num = numKey(w); else name.push(w); }
    else name.push(w);
  });
  return {name:name.join(' '), num, total};
}
// "Glurak", "リザードン", "피카츄" … -> English name for the search
let qLang = null; // the wizard searches in the language of the opening, everything else in the chosen one
const qL = () => qLang || ownLang;
function translateQ(q) {
  if (!nameRows) { loadNames().then(() => { if ($('addRes')) renderAddRes(); }).catch(() => {}); return q; }
  const cj = cjkNorm(q);
  if (cj.length >= 2) {
    const r = nameRows.find(r => [5, 6, 7, 8].some(i => String(r[i] || '').split('|').some(x => x && cjkNorm(x) === cj))) || nameRows.find(r => [5, 6, 7, 8].some(i => String(r[i] || '').split('|').some(x => x && cjkNorm(x).length >= 2 && cj.includes(cjkNorm(x)))));
    if (r) return r[0] + ' ' + q.replace(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g, ' ');
  }
  const k = kk(q); if (!k) return q;
  if (EU(qL())) {
    if (!localN[qL()]) loadLocal(qL()).then(() => { if ($('addRes')) renderAddRes(); }).catch(() => {});
    else { let b = null, n = 0; for (const en in localN[qL()]) { const a = kk(localN[qL()][en]); if (a.length > n && (k === a || k.startsWith(a + ' '))) { b = en; n = a.length; } } if (b) return b + k.slice(n); }
  }
  for (const r of nameRows) for (let i = 1; i <= 4; i++) { const a = kk(r[i]); if (a && a !== kk(r[0]) && (k === a || k.startsWith(a + ' '))) return r[0] + k.slice(a.length); }
  return q;
}
// words that say which version it is, not which card
const Q_SKIP = new Set('fur sir ir sar ar ur mur holo reverse karta karty card cards karte nemecky nemecka nemecke nemecky anglicky anglicka deutsch de en fr it es pt'.split(' '));
// "Mewtu ex 157", "Sniebel classic collection", "Psiana ex promo": words of the name and of the set together
// the local name can stand anywhere: "classic Sniebel"
function translateIn(q) {
  const t = ' ' + q + ' '; let b = null, f = ''; const see = (a, en) => { if (a.length > f.length && a !== kk(en) && t.includes(' ' + a + ' ')) { f = a; b = en; } };
  if (EU(qL()) && localN[qL()]) for (const en in localN[qL()]) see(kk(localN[qL()][en]), en);
  if (!b && nameRows) nameRows.forEach(r => { for (let i = 1; i <= 4; i++) see(kk(r[i]), r[0]); });
  return b ? t.replace(' ' + f + ' ', ' ' + kk(b) + ' ').trim() : q;
}
function searchLoose(q, setId) {
  const q0 = kk(q).split(' ').filter(w => w && !Q_SKIP.has(w)).join(' '), L = [q0, translateIn(q0)].map(t => t.split(' ')), R = setRank(), sn = new Map(), pre = (h, w) => h.includes(' ' + w);
  for (const W of L[0].join() === L[1].join() ? [L[0]] : L.reverse()) {
    if (W.length < 2 && W[0] === kk(q)) continue;
    const l = cardIdx.cards.filter(c => { if (setId && c.sid !== setId) return false; let h = sn.get(c.sid); if (h == null) sn.set(c.sid, h = ' ' + kk(setNm(c.sid)) + (/p$|^basep/.test(c.sid) ? ' promos' : '') + ' ' + kk(c.sid)); const n = ' ' + c.k; let name = 0; return W.every(w => pre(n, w) ? ++name : /^\d{1,3}$/.test(w) && c.num.replace(/^[A-Z]+/, '') === String(+w) || pre(h, w)) && name; });
    if (l.length) return l.sort((a, b) => (R[a.sid] ?? 999) - (R[b.sid] ?? 999) || a.k.length - b.k.length);
  }
  return [];
}
function searchIdx(q, setId, tr) {
  const l = searchIdx0(q, setId, tr); return l.length || tr || /[^\x00-\u024f]/.test(q) ? l : searchLoose(q, setId);
}
function searchIdx0(q, setId, tr) {
  const {name, num, total} = parseQ(q);
  if (!tr && (name && !cardIdx.cards.some(c => c.k.includes(name)) || cjkNorm(q).length >= 2)) { const t = translateQ(q); if (t !== q) return searchIdx0(t, setId, 1); }
  let l = cardIdx.cards;
  if (setId) l = l.filter(c => c.sid === setId || PARENT[c.sid] === setId);
  if (name) l = l.filter(c => c.k.includes(name));
  if (num) l = l.filter(c => c.num === num);
  if (total) l = l.filter(c => String(officialOf(c.sid)) === total);
  const R = setRank();
  return l.slice().sort((a, b) => (b.k === name) - (a.k === name) || (b.k.startsWith(name)) - (a.k.startsWith(name)) || (setId ? String(a.localId).localeCompare(String(b.localId), undefined, {numeric:true}) : (R[a.sid] ?? 999) - (R[b.sid] ?? 999)));
}
const ownedQty = (id, lang) => owned.filter(x => x.id === id && x.lang === lang).reduce((a, x) => a + x.qty, 0);
function addOwned(id, lang, src, loc, vr) {
  lang = lang || ownLang; if (!vr && src === 'scan' && scanVr && scanVr.id === id) vr = scanVr.vr; const vk = o => o && o.k || '';
  const jk = l => isJaLoc(l) ? l.id : null;
  let x = owned.find(o => o.id === id && o.lang === lang && jk(o.loc) === jk(loc) && vk(o.vr) === vk(vr) && (o.override == null || o.override === ''));
  if (x) setQty(x, x.qty + 1);
  else {
    const c = (cardIdx && cardIdx.byId.get(id)) || {id};
    x = Object.assign(fromIdx(c), {uid:uid(), lang, qty:1, override:null, added:todayStr(), src:src || 'manual'});
    if (!loc && EU(lang)) loc = euLoc(x, lang);
    if (loc) x.loc = loc;
    if (vr) x.vr = Object.assign({}, vr);
    owned.unshift(x);
    cardInfo(id).then(i => { Object.assign(x, {rarity:i.r || x.rarity, eur:i.e, name:x.name || i.n, image:x.image || i.img, localId:x.localId || i.l, setName:x.setName || i.s}); vrSet(x, i); persistOwned(); if (view === 'sbirka' && !$('dlg').open) renderCollection(); if ($('addRes')) renderAddRes(); }).catch(() => {});
  }
  persistOwned();
  if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
  lastAdd = x.uid;
  return x;
}
function undoAdd(u) { const x = owned.find(o => o.uid === u); if (!x) return; if (x.qty > 1) setQty(x, x.qty - 1); else owned.splice(owned.indexOf(x), 1); persistOwned(); }

function renderCollection() {
  const items = [];
  if (colSrc !== 'own') {
    const map = new Map();
    allPulls().forEach(({h, o, v}) => {
      if (left(h) <= 0) return;
      const k = h.id + '|' + o.lang + '|' + (h.override ?? '') + '|' + (h.vr ? h.vr.k : '') + (cgList(h).length || slabsOf(h).length ? '|' + o.id : '');
      const x = map.get(k) || {h:Object.assign({}, h, {qty:0, sold:0}), o:h.loc && h.loc.sn ? Object.assign({}, o, {setName:h.loc.sn}) : o, v, date:o.date, key:`${o.id}|${h.id}`, act:'pull'};
      x.h.qty += left(h); if ((o.date || '') > (x.date || '')) x.date = o.date;
      map.set(k, x);
    });
    items.push(...map.values());
  }
  if (colSrc !== 'open') owned.forEach(x => items.push({h:x, o:{lang:x.lang, setName:x.loc && x.loc.sn || x.setName}, v:hitValue(x, x.lang), date:x.added, key:x.uid, act:'own'}));
  const nOpen = allPulls().filter(p => left(p.h) > 0).length, nOwn = owned.length;
  const tot = items.reduce((a, x) => a + x.v * x.h.qty, 0);
  const psaOf = x => { const g = graded(gEur(x.h, x.o.lang), x.h.setId || setIdOf(x.h.id), x.h, x.o.lang); return g ? g.psa10 * rate() : 0; };
  const psa = items.reduce((a, x) => a + (psaOf(x) || x.v) * x.h.qty, 0);
  items.sort((a, b) => colSort === 'psa' ? psaOf(b) - psaOf(a) : colSort === 'date' ? (b.date || '').localeCompare(a.date || '') : colSort === 'rarity' ? rarT(b.h.rarity) - rarT(a.h.rarity) || b.v - a.v : b.v - a.v);
  const gr = x => cgEff(cgBest(x.h) || {psa:0}), anyGr = items.some(x => gr(x));
  if (colSort === 'grade') { if (anyGr) items.sort((a, b) => gr(b) - gr(a)); else colSort = 'value'; } // stable sort: the dearest first within one grade
  const any = nOpen + nOwn > 0, SL = items.flatMap(x => slabsOf(x.h).slice(0, x.h.qty).map(s => ({s, x}))), byCo = {}; SL.forEach(({s}) => byCo[slabCo(s)] = (byCo[slabCo(s)] || 0) + 1);
  const slabTot = SL.reduce((a, {s, x}) => a + slabVal(s, x.h, x.o.lang), 0); if (colSort === 'slab' && !SL.length) colSort = 'value';
  const shown = colSort === 'slab' ? items.filter(x => slabsOf(x.h).length) : items;
  $('v-sbirka').innerHTML = `<div class="hhead"><h1>Moje karty</h1>${any ? `<button type="button" class="btn sm ghost" data-addopen>+ Přidat kartu</button><button type="button" class="btn sm fire" data-scan>${ICON.cam} Skenovat</button>` : ''}</div>
    ${any ? `<div class="panel lcpanel"><h3>Hodnota sbírky</h3><div class="chips" style="margin-bottom:10px">${[['mine', 'Jak rostla'], ['cards', 'Ceny těchto karet']].map(([k, n]) => `<button type="button" class="chip" data-colm="${k}" aria-pressed="${colMode === k}">${n}</button>`).join('')}</div><div class="lc" id="colCh" style="min-height:262px"></div></div>` : ''}
    ${any ? `<div class="kpis" style="margin:0 0 18px"><div class="kpi"><span>Karet</span><b>${cnt(items.reduce((a, x) => a + x.h.qty, 0), 'int')}</b></div><div class="kpi"><span>${SL.length ? 'Hodnota' : 'Hodnota raw'}</span><b>${cnt(tot)}</b></div>${SL.length ? `<div class="kpi"><span>Gradované (${SL.length})</span><b>${cnt(slabTot)}</b></div>` : ''}<div class="kpi"><span>Kdyby vše PSA 10</span><b>${cnt(psa)}</b></div></div>
    ${dupBar()}
    ${nOpen && nOwn ? `<div class="chips" style="margin-bottom:10px">${[['all', 'Všechno'], ['open', 'Z openingů'], ['own', 'Přidané']].map(([k, n]) => `<button type="button" class="chip" data-csrc="${k}" aria-pressed="${colSrc === k}">${n}</button>`).join('')}</div>` : ''}
    <div class="chips" style="margin-bottom:14px">${[['value', 'Nejcennější'], ...(SL.length ? [['slab', 'Gradované']] : []), ...(anyGr ? [['grade', 'Můj odhad PSA']] : []), ['psa', 'PSA 10'], ['rarity', 'Rarita'], ['date', 'Nejnovější']].map(([k, n]) => `<button type="button" class="chip" data-csort="${k}" aria-pressed="${colSort === k}">${n}</button>`).join('')}</div>
    ${colSort === 'slab' ? `<p class="note" style="margin:0 0 12px">${Object.entries(byCo).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} ${n}×`).join(' · ')}</p>` : ''}${items.length ? `<div class="cgrid">${shown.map(x => cardTile(x.h, {mine:true, lang:x.o.lang, act:x.act, key:x.key, setLabel:(x.o.setName || '') + (x.o.lang !== 'en' ? ' · ' + langOf(x.o.lang).c : ''), qty:x.h.qty})).join('')}</div>` : '<div class="empty">Tady zatím nic není.</div>'}` :
    `<div class="emptyb"><h3>Sbírka je prázdná</h3><p>Přidej karty, které už máš – vyfoť je telefonem, nebo je najdi podle jména. Hity z openingů se sem přidají samy.</p><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn fire" data-scan>${ICON.cam} Naskenovat kartu</button><button type="button" class="btn ghost" data-addopen>Najít podle jména</button></div></div>`}`;
  animateIn($('v-sbirka')); if (any) colChart();
}
function ownBlock(u) {
  const x = owned.find(o => o.uid === u); if (!x) return '';
  return `<h3 style="font-size:16px;margin-top:18px">Ve sbírce</h3><div class="frow" style="margin-top:10px;align-items:end">
    <div class="field"><span class="lab">Počet kusů</span><div class="qty"><button type="button" data-odec="${esc(u)}" aria-label="Ubrat">−</button><span id="oq">${x.qty}</span><button type="button" data-oinc="${esc(u)}" aria-label="Přidat">+</button></div></div>
    <div class="field"><label for="oLang">Jazyk karty</label><select id="oLang" data-olang="${esc(u)}">${LANGS.map(l => `<option value="${l.k}"${l.k === x.lang ? ' selected' : ''}>${l.c} – ${l.n}</option>`).join('')}</select></div>
    <div class="field money"><label for="oOvr">Vlastní cena za kus</label><input type="number" id="oOvr" data-oovr="${esc(u)}" min="0" step="1" placeholder="${Math.round(hitEurAdj(x, x.lang) * rate())}" value="${x.override ?? ''}"></div></div>
    <div class="frow" style="margin-top:10px"><div class="field money"><label for="oBuy">Za kolik jsi ji koupil (za kus)</label><input type="number" id="oBuy" data-obuy="${esc(u)}" min="0" step="1" inputmode="numeric" placeholder="nevyplněno" value="${x.buy ?? ''}"></div></div>
    <p class="note">Přidáno ${esc(fmtDate(x.added))}${x.src === 'scan' ? ' skenem' : ''}.</p>`;
}

// ---- add by name ----
const asiaOn = () => CJK(ownLang) && !addJaOff;
// the sets to choose from belong to the chosen language
function addSetOpts() {
  const opt = (id, n) => `<option value="${esc(id)}"${id === addSet ? ' selected' : ''}>${esc(n)}</option>`, all = '<option value="">Všechny sady</option>';
  if (!asiaOn()) { if (addSet && sets.length && !sets.some(s => s.id === addSet)) addSet = ''; return all + sets.map(s => opt(s.id, s.name)).join(''); }
  const X = AX(ownLang); if (!X) return '<option value="">Načítám sady…</option>';
  if (addSet && !X.setList.some(s => s.id === addSet)) addSet = '';
  const nm = s => `${s.en ? s.en + ' · ' : ''}${s.sn} (${s.id})`, main = X.setList.filter(s => s.b || s.en), rest = X.setList.filter(s => !(s.b || s.en));
  return all + ASIA_ERAS.map((e, i) => [e, main.filter(s => s.era === i)]).reverse().concat([['Decky a menší sady', rest]]).filter(x => x[1].length).map(([e, l]) => `<optgroup label="${esc(e)}">${l.map(s => opt(s.id, nm(s))).join('')}</optgroup>`).join('');
}
const fillAddSets = () => { const s = $('addSet'); if (s) s.innerHTML = addSetOpts(); };
// one language for search and scanner
function setCardLang(l) {
  ownLang = scanLang = settings.ownLang = l; save(LS.set, settings); addJaOff = false;
  const a = $('addLang'), b = $('scanLang'); if (a) a.value = l; if (b) b.value = l;
  fillAddSets();
}
function openAddSheet(q) {
  const pick = picking(), wm = wishing();
  if (q != null) { addQ = q; if (q) addSet = ''; }
  addJaOff = false;
  sheet(`<div class="shd"><span class="grab"></span><h3>${pick ? 'Která karta to je?' : wm ? 'Přidat do wishlistu' : 'Přidat kartu do sbírky'}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd">
     <div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="addQ" placeholder="Třeba Charizard nebo Pikachu 25/102" value="${esc(addQ)}" autocomplete="off" enterkeyhint="search"></div>
     <div class="frow" style="margin-top:10px">
       <div class="field"><label for="addLang">Jazyk karty</label><select id="addLang">${LANGS.map(l => `<option value="${l.k}"${l.k === ownLang ? ' selected' : ''}>${l.c} – ${l.n}</option>`).join('')}</select></div>
       <div class="field"><label for="addSet">Sada</label><select id="addSet">${addSetOpts()}</select></div>
     </div>
     <div id="addMsg" class="amsg" hidden></div>
     <div class="cgrid" id="addRes" style="margin-top:16px"></div>
   </div>
   <div class="sft">${wm ? '<span class="sp"></span><button type="button" class="btn sm fire" data-close>Hotovo</button>' : pick ? '<button type="button" class="btn sm ghost" data-cgpick>Zpět</button><span class="sp"></span>' : `<button type="button" class="btn sm ghost" data-scan>${ICON.cam} Skenovat</button><span class="sp"></span><button type="button" class="btn sm fire" data-close>Hotovo</button>`}</div>`);
  if (pick) $('dlg').classList.add('pick'); if (wm) $('dlg').classList.add('wishm');
  renderAddRes();
  if (matchMedia('(pointer:fine)').matches) setTimeout(() => { const i = $('addQ'); if (i) i.focus(); }, 60);
}
// several cards at once: a list with commas in the search ("Mewtu ex 157, Sniebel classic collection") or a link #pridat=de:30th-157,mep-108~svp-175
let bat = null;
const batSplit = q => q.split(/[,;\n]+/).map(t => t.trim()).filter(t => kk(t).length >= 2);
async function openBatch(rows, lang) {
  bat = {lang, rows:null}; batDraw();
  try { await Promise.all([loadIndex(), loadNames().catch(() => null), EU(lang) ? loadLocal(lang).catch(() => null) : null]); } catch { if (bat && $('batL')) $('batL').innerHTML = '<div class="err">Databázi karet se nepodařilo načíst. Zkontroluj internet a zkus to znovu.</div>'; return; }
  if (!bat || !$('batL')) return;
  bat.rows = rows.map(r => { const L = r.ids ? r.ids.map(i => cardIdx.byId.get(i)).filter(Boolean) : searchIdx(r.q, ''), ok = L.length, one = L.length === 1 && !r.ask; return {q:r.q, ids:L.slice(0, 12).map(c => c.id), n:ok, sel:one ? L[0].id : null}; }).filter(r => r.q || r.ids.length);
  batDraw(); const all = [...new Set(bat.rows.flatMap(r => r.ids))], b = bat; let t = null; const later = () => { clearTimeout(t); t = setTimeout(() => { if (bat === b) batDraw(); }, 250); };
  all.forEach(id => cardInfo(id).then(later).catch(() => {})); if (EU(lang)) [...new Set(all.map(setIdOf))].forEach(sid => locSet(lang, sid).then(later).catch(() => {}));
}
const batOk = () => bat && bat.rows ? bat.rows.filter(r => r.sel) : [];
function batDraw() {
  if (!bat) return; const R = bat.rows, lang = bat.lang, n = batOk().length, C = id => withLoc(fromIdx(cardIdx.byId.get(id) || {id}), lang);
  const pic = (r, i, id) => { const c = C(id), l = c.loc || {}, e = hitEurAdj(c, lang), have = ownedQty(id, lang); return `<button type="button" class="batc" data-batsel="${i}|${esc(id)}" aria-pressed="${r.sel === id}">${imgOf(c) ? `<img src="${esc(imgSrc(imgOf(c)))}" data-cid="${esc(id)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<b>${esc(l.n || c.name)}</b><small>${esc(l.sn || c.setName)} · #${esc(c.localId)}</small><em>${e ? kc(e * rate()) : cardCache[id] ? '—' : '…'}${have ? ` · máš ${have}×` : ''}</em></button>`; };
  const list = !R ? '<div class="load"><span class="spin"></span>Hledám karty…</div>' : R.map((r, i) => `<div class="batr${r.sel ? ' ok' : ''}"><div class="bath"><b>${esc(r.q || (c => (c.loc && c.loc.n) || c.name)(C(r.ids[0])))}</b><span class="${r.sel ? 'pos' : 'mute'}">${r.sel ? '✓ Přidám' : !r.ids.length ? 'Nenašel jsem' : r.ids.length > 1 ? 'Vyber tu svoji' : 'Je to ona? Klepni na ni.'}</span></div>${r.ids.length ? `<div class="batp">${r.ids.map(id => pic(r, i, id)).join('')}</div>${r.n > r.ids.length ? `<p class="note">Ukazuju ${r.ids.length} z ${r.n}. Přidej číslo karty nebo název sady.</p>` : ''}` : '<p class="note">Zkus jméno a číslo karty, třeba „Mewtu ex 157“.</p>'}</div>`).join('');
  if ($('batL')) { const y = [...document.querySelectorAll('.batp')].map(e => e.scrollLeft); $('batL').innerHTML = list; document.querySelectorAll('.batp').forEach((e, i) => { e.scrollLeft = y[i] || 0; }); }
  else sheet(`<div class="shd"><span class="grab"></span><h3>Přidat víc karet</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
    <div class="sbd"><div class="field"><label for="batLang">Jazyk karet</label><select id="batLang">${LANGS.filter(l => !CJK(l.k)).map(l => `<option value="${l.k}"${l.k === lang ? ' selected' : ''}>${l.c} – ${l.n}</option>`).join('')}</select></div><div id="batL">${list}</div></div>
    <div class="sft"><span class="sp"></span><button type="button" class="btn fire" id="batGo" data-batgo></button></div>`);
  const g = $('batGo'); if (g) { g.disabled = !n; g.textContent = n ? `Přidat ${n} ${plural(n, 'kartu', 'karty', 'karet')} do sbírky` : 'Vyber karty'; }
}
function batClick(d) {
  if (d.bat !== undefined) { const L = batSplit(addQ); if (L.length > 1) openBatch(L.slice(0, 60).map(q => ({q})), CJK(ownLang) ? 'en' : ownLang); return true; }
  if (d.batsel) { const i = d.batsel.indexOf('|'), r = bat && bat.rows && bat.rows[+d.batsel.slice(0, i)], id = d.batsel.slice(i + 1); if (r) { r.sel = r.sel === id ? null : id; batDraw(); } return true; }
  if (d.batgo !== undefined) {
    const R = batOk(); if (!R.length) return true; const lang = bat.lang, U = R.map(r => addOwned(r.sel, lang, 'manual').uid); bat = null; addQ = ''; closeSheet(); if (view !== 'sbirka') location.hash = 'sbirka'; else render();
    toast(`${U.length === 1 ? 'Přidána' : U.length < 5 ? 'Přidány' : 'Přidáno'} ${U.length} ${plural(U.length, 'karta', 'karty', 'karet')} (${langOf(lang).c}).`, () => { U.forEach(undoAdd); render(); }); return true;
  }
  return false;
}
function batLink(v) {
  const m = /^(en|de|fr|it|es|pt):(.+)$/.exec(v); if (!m) return; const rows = m[2].split(',').slice(0, 60).map(t => ({ids:t.replace(/!$/, '').split('~').filter(i => /^[\w.-]{3,24}$/.test(i)), ask:/!$/.test(t)})).filter(r => r.ids.length);
  if (rows.length) openBatch(rows, m[1]);
}
let addT = null, addJaOff = false;
function renderAddRes() {
  const g = $('addRes'); if (!g) return;
  const line = t => `<p class="mute" style="grid-column:1/-1;margin:0;font-size:13px">${t}</p>`;
  if (asiaOn()) {
    const L = ownLang, X = AX(L), adj = ASIA_ADJ[L].toLowerCase();
    if (!X) {
      g.innerHTML = `<div class="load"><span class="spin"></span>Načítám ${adj} karty…</div>`;
      loadAsia(L).then(() => { if (ownLang === L) { fillAddSets(); renderAddRes(); } }).catch(() => { if ($('addRes') && ownLang === L) $('addRes').innerHTML = `<div class="err" style="grid-column:1/-1">${ASIA_ADJ[L]} karty se nepodařilo načíst. Zkontroluj internet a otevři hledání znovu.</div>`; });
      return;
    }
    if (kk(addQ).length < 2 && !cjkNorm(addQ) && !addSet && !parseQ(addQ).num) { g.innerHTML = `<div class="empty">Hledám v ${ASIA_LOC[L]} kartách. Napiš jméno anglicky nebo tak, jak je na kartě, případně číslo (217/187). Nebo vyber sadu.</div>`; return; }
    const list = searchAsia(addQ, L, addSet);
    if (!list.length) {
      g.innerHTML = `<div class="empty">V ${ASIA_LOC[L]} kartách ${addSet ? 'téhle sady ' : ''}jsem „${esc(addQ)}“ nenašel.<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">${addSet ? '<button type="button" class="btn sm" data-allsets>Hledat ve všech sadách</button>' : ''}<button type="button" class="btn sm ghost" data-aen>Ukázat anglické karty</button></div></div>`;
      return;
    }
    const max = addSet ? 400 : 120, shown = list.slice(0, max);
    g.innerHTML = line(`${ASIA_ADJ[L]} karty: ${list.length > max ? `${max} z ${list.length}, upřesni hledání nebo vyber sadu` : list.length}${shown.some(c => c.x) ? '. Co nemám v čínské verzi, ukazuju s japonským obrázkem' : ''}.`) + shown.map(c => asiaAddTile(c, L)).join('');
    shown.slice(0, 60).filter(c => !asiaReady(c)).forEach(c => asiaFetch(c).then(() => { clearTimeout(addT); addT = setTimeout(renderAddRes, 300); }).catch(() => {}));
    return;
  }
  if (!cardIdx) {
    g.innerHTML = '<div class="load"><span class="spin"></span>Načítám databázi karet…</div>';
    loadIndex().then(renderAddRes).catch(() => { if ($('addRes')) $('addRes').innerHTML = '<div class="err" style="grid-column:1/-1">Databázi karet se nepodařilo načíst. Zkontroluj internet.</div>'; });
    return;
  }
  if (kk(addQ).length < 2 && cjkNorm(addQ).length < 2 && !addSet && !parseQ(addQ).num) { g.innerHTML = '<div class="empty">Napiš jméno Pokémona (stačí část), případně i číslo karty. Nebo vyber sadu. Víc karet najednou odděl čárkou.</div>'; return; }
  const many = picking() || wishing() ? [] : batSplit(addQ);
  if (many.length > 1) { g.innerHTML = `<div class="empty">Je to seznam ${many.length} karet.<div style="margin-top:12px"><button type="button" class="btn fire" data-bat>Najít všech ${many.length} najednou</button></div></div>`; return; }
  const list = searchIdx(addQ, addSet);
  const jaBack = CJK(ownLang) ? line(`Anglické karty · <button type="button" class="lnk" data-aen>Zpět na ${ASIA_ADJ[ownLang].toLowerCase()}</button>`) : '';
  if (!list.length) { g.innerHTML = jaBack + `<div class="empty">Nic nenalezeno${addSet ? ' v téhle sadě' : ''}.</div>`; return; }
  const shown = list.slice(0, 120);
  g.innerHTML = jaBack + (list.length > shown.length ? line(`Zobrazuji ${shown.length} z ${list.length} – upřesni hledání nebo vyber sadu.`) : '') +
    shown.map(c => cardTile(withLoc(fromIdx(c), ownLang), {lang:ownLang, act:'oadd', info:true, picked:ownedQty(c.id, ownLang), setLabel:setNm(c.sid), loading:!cardCache[c.id]})).join('');
  shown.slice(0, 48).filter(c => !cardCache[c.id] || Date.now() - cardCache[c.id].t >= TTL).forEach(c => cardInfo(c.id).then(() => { clearTimeout(addT); addT = setTimeout(renderAddRes, 300); }).catch(() => {}));
}
function addMsg(x) {
  if (!ser.on) bigHit(x, x.lang);
  const m = $('addMsg') || $('scanMsg'); if (!m) return toast(`Přidáno do sbírky: ${x.name}`, () => { undoAdd(x.uid); render(); });
  m.hidden = false;
  m.innerHTML = `<span>✓ <b>${esc(x.loc ? x.loc.n : x.name)}</b> ${esc(langOf(x.lang).c)} přidána${x.qty > 1 ? ` – máš ${x.qty}×` : ''}</span>${$('scanMsg') && scanShot ? `<button type="button" data-cgadd="${esc(x.uid)}">Odhad PSA</button>` : ''}<button type="button" data-oundo="${esc(x.uid)}">Vrátit</button>`;
  m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop');
}

// ---------------- European prints (DE/FR/ES/IT/PT): same card ids as English, own names and pictures from TCGdex ----------------
const EU = l => l === 'de' || l === 'fr' || l === 'es' || l === 'it' || l === 'pt';
const isJaLoc = l => !!(l && (l.k === 'ja' || /^[A-Z]/.test(l.id || '')));
const locSets = {}, locSetP = {};
function locSet(lang, sid) {
  const k = lang + ':' + sid;
  if (locSets[k]) return Promise.resolve(locSets[k]);
  return locSetP[k] = locSetP[k] || (async () => {
    let d = null;
    try { const c = await idbDo('readonly', s => s.get('loc:' + k)); if (c && Date.now() - c.t < 14 * 864e5) d = c.d; } catch {}
    if (!d) {
      const r = await getJSON(`https://api.tcgdex.net/v2/${lang}/sets/${encodeURIComponent(sid)}`).catch(e => e && e.status === 404 ? {} : null);
      if (!r) { delete locSetP[k]; throw new Error('offline'); }
      d = {sn:r.name || null, c:{}};
      (r.cards || []).forEach(x => d.c[x.id] = [x.name, x.image || '']);
      try { await idbDo('readwrite', s => s.put({t:Date.now(), d}, 'loc:' + k)); } catch {}
    }
    return locSets[k] = d;
  })();
}
// names of all cards in the other languages (data/local_xx.json, English → local): for cards the database does not have in that language yet, and for searching
const localN = {}, localNP = {};
const loadLocal = lang => localN[lang] ? Promise.resolve(localN[lang]) : localNP[lang] = localNP[lang] || getJSON(`data/local_${lang}.json`).then(d => { delete aliasCache[lang]; return localN[lang] = d; }).catch(e => { delete localNP[lang]; throw e; });
function euLoc(h, lang) {
  if (!EU(lang) || !h || !h.id || /^ja:/.test(h.id)) return null;
  const sid = h.setId || setIdOf(h.id), d = locSets[lang + ':' + sid];
  if (!d) { locSet(lang, sid).then(locRefresh).catch(() => {}); return null; }
  const x = d.c[h.id];
  if (!x) { if (!localN[lang]) { loadLocal(lang).then(locRefresh).catch(() => {}); return null; } const n = localN[lang][h.name]; return n ? {id:h.id, n, img:null, sn:d.sn || null, l:h.localId} : null; }
  return {id:h.id, n:x[0], img:x[1] || null, sn:d.sn || null, l:h.localId};
}
const withLoc = (h, lang) => { if (!h || h.loc || !EU(lang)) return h; const l = euLoc(h, lang); return l ? Object.assign({}, h, {loc:l}) : h; };
// fill in the local version for cards saved before (or before the set was loaded)
function locBackfill() {
  let a = false, b = false, c = false;
  owned.forEach(x => { if (EU(x.lang) && (!x.loc || !x.loc.img && !isJaLoc(x.loc))) { const l = euLoc(x, x.lang); if (l && (!x.loc || l.img || l.n !== x.loc.n)) { x.loc = l; a = true; } } });
  openings.forEach(o => { if (EU(o.lang)) (o.hits || []).forEach(h => { if (!h.loc) { const l = euLoc(h, o.lang); if (l) { h.loc = l; b = true; } } }); });
  if (EU(draft.lang)) draft.hits.forEach(h => { if (!h.loc) { const l = euLoc(h, draft.lang); if (l) { h.loc = l; c = true; } } });
  if (a) persistOwned(); if (b) persistOpenings(); if (c) saveDraft();
  return a || b || c;
}
let locT = null, scanRerender = null;
function locRefresh() {
  clearTimeout(locT);
  locT = setTimeout(() => {
    const ch = locBackfill();
    if ($('addRes')) renderAddRes();
    if ($('scanOut') && scanRerender) scanRerender();
    if (view === 'novy' && draft.step === 3) { renderGallery(); renderPicked(); }
    if (ch && !$('dlg').open && (view === 'sbirka' || view === 'historie' || view === 'domu')) render();
  }, 250);
}

// ---------------- Japanese, Korean and Chinese cards: own index per language (data/ja|ko|zh.json, built by scripts/build_asia.py) ----------------
// a print has the same id in every language ("SV8a-217"); prints that only exist in one language end with ~ko / ~zh.
// In the app a card without an English id is stored as "ja:" + id.
const asiaIdx = {}, asiaP = {};
const AX = lang => asiaIdx[lang] || null;
const JA_SFX = /(VMAX|VSTAR|V-UNION|V|GX|EX|ex|BREAK|δ|LV\.X|TAG TEAM)\s*$/;
const ASIA_ADJ = {ja:'Japonské', ko:'Korejské', zh:'Čínské'}, ASIA_ACC = {ja:'japonskou', ko:'korejskou', zh:'čínskou'}, ASIA_LOC = {ja:'japonských', ko:'korejských', zh:'čínských'};
const ASIA_ERAS = ['Starší', 'Black & White', 'XY', 'Sun & Moon', 'Sword & Shield', 'Scarlet & Violet', 'MEGA'];
const WSRV = 'https://wsrv.nl/?output=webp&url=';
// picture codes: t/y TCGdex (ja / zh-tw), s Scrydex, p/k/z the official Japanese, Korean and Taiwanese pages
function asiaImg(code, sid, l) {
  const k = code && code.slice(0, 2), v = code && code.slice(2);
  return k === 't:' ? `https://assets.tcgdex.net/ja/${v}/${sid}/${l}` : k === 'y:' ? `https://assets.tcgdex.net/zh-tw/${v}/${sid}/${l}` : k === 's:' ? `https://images.scrydex.com/pokemon/${v}/small`
    : k === 'p:' ? `https://www.pokemon-card.com/assets/images/card_images/large/${v}.jpg` : k === 'k:' ? `https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/${v}.webp`
    : k === 'z:' ? `https://asia.pokemon-card.com/tw/card-img/tw${v.padStart(8, '0')}.png` : null;
}
function loadAsia(lang) {
  if (asiaIdx[lang]) return Promise.resolve(asiaIdx[lang]);
  return asiaP[lang] = asiaP[lang] || Promise.all([getJSON(`data/${lang}.json`), lang === 'zh' ? getJSON('data/ja.json').catch(() => null) : null, loadNames(), loadIndex()]).then(([d, ja]) => {
    const cards = [], byId = new Map(), bySp = new Map(), byEn = new Map(), byCore = new Map(), setList = [], setOf = new Map();
    const addSets = (src, x) => Object.entries(src).forEach(([id, [sn, off, ord, era, b, px, en]]) => { if (setOf.has(id)) return; const s = {id, sn, off:off || null, ord:x ? ord - 1e6 : ord, era, b, px, en:en || '', name:en || sn, n:0}; setOf.set(id, s); if (!x) setList.push(s); });
    const add = ([id, l, n, img, dex, r, en, jp], x) => {
      const sid = id.slice(0, id.lastIndexOf('-')), s = setOf.get(sid), row = dex ? nameRows[dex - 1] : null, m = JA_SFX.exec(n), sfx = m ? m[1].toLowerCase().replace('lv.x', 'lv x') : ''; if (!s) return;
      if (x && row && row[7]) n = row[7].split('|')[0] + (m ? m[1] : '');
      const sp = row ? kk(row[0]) : '', ek = sp && sfx && cardIdx.byK.has(sp + ' ' + sfx) ? sp + ' ' + sfx : sp, e = en && cardIdx.byId.get(en);
      const c = {id, l, n, sid, s, img:asiaImg(img, sid, l), core:coreOf(n, lang), dex, k:kk(n), sp, ek, en:e ? en : '', enn:e ? e.name : row ? row[0] + (m ? ' ' + m[1] : '') : '', enk:e ? e.k : '', sfx0:m ? m[1] : '', num:numKey(l), r:r || null, jp:jp || (/~/.test(id) ? null : id), x:x ? 1 : 0};
      cards.push(c); byId.set(id, c); if (!x) s.n++;
      const put = (M, k) => { if (!k) return; if (!M.has(k)) M.set(k, []); M.get(k).push(c); };
      put(bySp, sp); put(byEn, c.en); if (c.core.length >= 2) put(byCore, c.core);
    };
    addSets(d.sets); d.cards.forEach(c => add(c));
    // Chinese: the open database is Taiwanese and starts with Sun & Moon – for the rest offer the Japanese print (same picture)
    if (ja) { addSets(ja.sets, 1); ja.cards.forEach(c => { if (!byId.has(c[0])) add(c, 1); }); }
    setList.sort((a, b) => b.ord - a.ord);
    return asiaIdx[lang] = {lang, cards, byId, bySp, byEn, byCore, setList, setOf, low:new Map([...setOf.keys()].map(k => [k.toLowerCase(), k]))};
  }).catch(e => { delete asiaP[lang]; throw e; });
}
const isAsiaId = id => /^ja:/.test(id || '');
const asiaCard = (id, lang) => { id = String(id || '').replace(/^ja:/, ''); const get = k => { for (const l of [lang, 'ja', 'ko', 'zh']) { const c = AX(l) && AX(l).byId.get(k); if (c) return c; } return null; }; return get(id) || (/~/.test(id) ? get(id.replace(/~.*/, '')) : null); }; // ~ = local print; some turned out to be the Japanese one
function jaInfo(id, force) {
  const a = asiaCard(id); if (a && a.jp) id = a.jp; // Korean trainers are numbered differently: price of the matching Japanese card
  const k = 'ja:' + id, c = cardCache[k];
  if (/~/.test(id) || (a && !a.s.px)) return Promise.resolve({t:Date.now(), e:null, r:null}); // not on Cardmarket under this id
  if (!force && c && 'tr' in c && Date.now() - c.t < TTL) return Promise.resolve(c);
  if (inflight[k]) return inflight[k];
  return inflight[k] = queue(() => getJSON(`https://api.tcgdex.net/v2/ja/cards/${encodeURIComponent(id)}`)).catch(e => { if (e && e.status === 404) return {}; throw e; }).then(d => {
    const cms = [d.pricing && d.pricing.cardmarket, ...(d.variants_detailed || []).map(v => v.pricing && v.pricing.cardmarket)].filter(Boolean);
    const cm = cms.sort((a, b) => (pickEur(b) || 0) - (pickEur(a) || 0))[0] || null;
    const v = {t:Date.now(), tr:cm && (num(cm.trend) || num(cm['trend-holo'])), r:d.rarity && d.rarity !== 'None' ? d.rarity : null, e:pickEur(cm), e7:cm && (num(cm.avg7) || num(cm['avg7-holo'])), e30:cm && (num(cm.avg30) || num(cm['avg30-holo'])), lo:cm && (num(cm.low) || num(cm['low-holo'])), n:d.name, il:d.illustrator || null, s:d.set && d.set.name};
    cardCache[k] = v; delete inflight[k]; persistCache(); return v;
  }).catch(err => { delete inflight[k]; throw err; });
}
// price: Japanese Cardmarket price × (language coefficient / Japanese coefficient); where it is missing, the English card with
// the same picture × language coefficient
const asiaRatio = lang => lang === 'ja' ? 1 : coef(lang) / (coef('ja') || 0.75);
const jpKey = c => 'ja:' + (c.jp || c.id), jpEur = c => { const i = cardCache[jpKey(c)]; return i && i.e != null ? i.e : null; };
const enEur = c => { const i = c.en && cardCache[c.en]; return i && i.e != null ? i.e : null; };
const asiaEur = (c, lang) => { const j = jpEur(c), e = enEur(c); return j != null ? j * asiaRatio(lang) : e != null ? e * coef(lang) : null; };
const isFresh = k => cardCache[k] && Date.now() - cardCache[k].t < TTL;
const asiaReady = c => (!c.s.px || !c.jp || isFresh(jpKey(c))) && (jpEur(c) != null || !c.en || isFresh(c.en));
const asiaFetch = c => jaInfo(c.id).catch(() => null).then(() => jpEur(c) == null && c.en ? cardInfo(c.en).catch(() => null) : null);
const asiaRar = c => c.r || (cardCache[jpKey(c)] || {}).r || null;
// card object for a tile (the price is already the right one, so the tile is drawn with lang 'en' = no coefficient)
const asiaTile = (c, lang) => ({id:'ja:' + c.id, name:c.n, localId:c.l, image:c.img, rarity:asiaRar(c), eur:asiaEur(c, lang), setId:c.en ? setIdOf(c.en) : c.sid, setName:c.s.name});
// cn = the same picture printed in mainland China: its own name, number and set
const asiaLoc = (c, lang, cn) => { const j = jpEur(c); return Object.assign({k:'ja', id:c.id, n:c.n, l:c.l, img:c.img, sn:c.s.name, e:j != null ? j * asiaRatio(lang) : null, r:asiaRar(c)}, cn ? {n:cnName(c), l:cn.l, sn:cn.sn, cn:{l:cn.l, sn:cn.sn}} : null); };
// the same card as an opening hit / collection item
const asiaHit = (c, lang, cn) => ({id:'ja:' + c.id, en:c.en || null, name:c.enn || c.n, localId:c.l, image:c.img, rarity:asiaRar(c), eur:enEur(c), setId:c.en ? setIdOf(c.en) : c.sid, setName:c.s.name, loc:asiaLoc(c, lang, cn)});
const asiaBrief = c => ({id:'ja:' + c.id, name:c.n, localId:c.l, image:c.img, _a:c, _set:c.s.name});
const asiaSub = c => c.enn && kk(c.enn) !== c.k ? c.enn : '';
const ownedQtyJa = (id, lang) => owned.filter(x => x.loc && x.loc.id === id && x.lang === lang).reduce((a, x) => a + x.qty, 0);
const asiaAddTile = (c, lang, extra, cn) => cardTile(cn ? Object.assign(asiaTile(c, lang), {name:cnName(c), localId:cn.l}) : asiaTile(c, lang), {lang:'en', act:'jadd', key:c.id, info:true, sub:asiaSub(c), picked:ownedQtyJa(c.id, lang), setLabel:cn ? cn.sn : c.s.name, loading:!asiaReady(c), extra:extra || ''});
// sets in wizard ids: "ja:SV8a"
const asiaKey = id => { const m = /^(ja|ko|zh):(.+)$/.exec(id || ''); return m && {lang:m[1], sid:m[2]}; };
const asiaSetsFor = (lang, q) => {
  const X = AX(lang); if (!X) return [];
  if (!q) return X.setList.filter(s => s.b || s.en);
  const k = norm(q); return X.setList.filter(s => norm(s.en).includes(k) || norm(s.sn).includes(k) || norm(s.id).includes(k));
};
const urlDesc = (key, url) => {
  if (descCache.has(key)) return descCache.get(key);
  const pr = !url ? Promise.resolve(null) : new Promise(res => {
    const im = new Image(); im.crossOrigin = 'anonymous'; const to = setTimeout(() => res(null), 5000);
    im.onload = () => { clearTimeout(to); try { res(artDesc(im)); } catch { res(null); } };
    im.onerror = () => { clearTimeout(to); res(null); };
    im.src = imgSrc(url);
  });
  descCache.set(key, pr); return pr;
};
async function addJa(jid, src, lang, cn) {
  const c = asiaCard(jid, lang); if (!c) return null; if (!cn && src === 'scan' && lang === 'zh') cn = cnFor(scanCn, c);
  const x = addOwned(c.en || 'ja:' + c.id, lang, src, asiaLoc(c, lang, cn));
  if (!x.name) x.name = c.enn || c.n;
  asiaFetch(c).then(() => { if (!x.loc) return; Object.assign(x.loc, asiaLoc(c, lang, cn)); if (!x.rarity) x.rarity = x.loc.r; if (x.eur == null) x.eur = enEur(c); persistOwned(); if (view === 'sbirka' && !$('dlg').open) renderCollection(); }).catch(() => {});
  return x;
}
// cards saved in an Asian language but with the English print (older versions did that): switch them when there is exactly one such print
function asiaBackfill() {
  const own = owned.filter(x => CJK(x.lang) && !x.loc && !isAsiaId(x.id)), hits = openings.flatMap(o => CJK(o.lang) ? (o.hits || []).filter(h => !h.loc && !isAsiaId(h.id)).map(h => ({h, lang:o.lang})) : []);
  const langs = [...new Set(own.map(x => x.lang).concat(hits.map(x => x.lang)))]; if (!langs.length) return;
  Promise.all(langs.map(loadAsia)).then(() => {
    let a = false, b = false; const got = [];
    const one = (id, lang) => { const l = (AX(lang).byEn.get(id) || []).filter(c => !c.x); return l.length === 1 ? l[0] : null; };
    own.forEach(x => { const c = one(x.id, x.lang); if (c) { x.loc = asiaLoc(c, x.lang); if (c.r) x.rarity = c.r; got.push([x, c, x.lang]); a = true; } });
    hits.forEach(({h, lang}) => { const c = one(h.id, lang); if (c) { h.loc = asiaLoc(c, lang); got.push([h, c, lang]); b = true; } });
    const done = () => { if (a) persistOwned(); if (b) persistOpenings(); if ((a || b) && !$('dlg').open && view !== 'novy') render(); };
    done(); if (got.length) return Promise.all(got.map(([x, c, lang]) => asiaFetch(c).then(() => { Object.assign(x.loc, asiaLoc(c, lang)); if (x.eur == null) x.eur = enEur(c); }).catch(() => {}))).then(done);
  }).catch(() => {});
}
// search inside one language: name in its own script, English name, number, set code ("sv8a 217"), also names typed in another language
function searchAsia(q, lang, sid) {
  const X = AX(lang); q = String(q || '').trim(); let l = X.cards;
  q = q.split(/\s+/).filter(t => { const s = /[a-z]/i.test(t) && /\d/.test(t) && X.low.get(t.toLowerCase()); if (!s || (sid && s !== sid)) return true; sid = s; return false; }).join(' ');
  if (sid) l = l.filter(c => c.sid === sid);
  const cj = coreOf(q, lang), {name, num, total} = parseQ(q);
  if (cj) {
    let r = l.filter(c => c.core.includes(cj));
    if (!r.length) { const sp = new Set(nameRows.filter(n => [5, 6, 7, 8].some(i => String(n[i] || '').split('|').some(x => x && coreOf(x, lang).includes(cj)))).map(n => kk(n[0]))); r = l.filter(c => sp.has(c.sp)); }
    l = r;
  }
  if (name) {
    const by = nm => l.filter(c => c.ek.includes(nm) || c.k.includes(nm) || c.enk.includes(nm));
    let r = by(name); if (!r.length) { const t = kk(translateQ(name)); if (t !== name) r = by(t); }
    l = r;
  }
  if (num) l = l.filter(c => c.num === num);
  if (total) l = l.filter(c => String(c.s.off) === total);
  const st = c => name && (c.sp === name || c.ek === name) || cj && c.core === cj ? 1 : 0;
  return l.slice().sort((a, b) => a.x - b.x || (sid ? 0 : st(b) - st(a) || !!b.img - !!a.img || b.s.ord - a.s.ord) || String(a.l).localeCompare(String(b.l), undefined, {numeric:true}));
}
// what was read on the photo -> candidates: species, exact printed names (trainers too), number / set total, promo number, set code
function rankAsia(X, names, nums, raw, texts) {
  const sc = new Map(), base = k => k.replace(/ (ex|v|vmax|vstar|gx|ex δ|lv x|break|prime|legend|star|δ|v union|tag team gx|mega ex|m ex)$/, '');
  const top = [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30), up = (c, v) => { if (v > (sc.get(c) || 0)) sc.set(c, v); };
  top.forEach(([k, s]) => (X.bySp.get(base(k)) || []).forEach(c => up(c, (names.get(c.ek) || s * 0.85) * 3)));
  const lines = [...new Set(texts.map(t => coreOf(t, X.lang)).filter(t => t.length >= 2))], big = t => { const s = new Set(); for (let i = 0; i + 2 <= t.length; i++) s.add(t.substr(i, 2)); return s; }, lb = lines.map(big), best = [];
  X.byCore.forEach((cs, core) => {
    let v = 0;
    for (let i = 0; i < lines.length && v < 1; i++) {
      if (lines[i].includes(core)) v = 1;
      else if (core.length >= 4) {
        let h = 0; for (let j = 0; j + 2 <= core.length; j++) if (lb[i].has(core.substr(j, 2))) h++;
        if (h >= (core.length - 1) * 0.5) for (let L = core.length - 1; L <= core.length + 1; L++) for (let j = 0; j + L <= Math.max(L, lines[i].length); j++) v = Math.max(v, 1 - lev(lines[i].substr(j, L), core) / Math.max(L, core.length));
      }
    }
    if (v >= 0.75) best.push([core, v, cs]);
  });
  // "リザード" sits inside "リザードン" – the longer name counts
  best.filter(([c, v]) => !best.some(o => o[0].length > c.length && o[0].includes(c) && o[1] >= v)).forEach(([c, v, cs]) => cs.forEach(x => up(x, v * (c.length === 2 ? 2.4 : 2.9))));
  // the exact printed name beats longer ones; the suffix decides: name followed by "ex"/"V"/"GX"… only for those prints
  const rl = (X.lang === 'zh' ? cnFold(raw) : String(raw)).normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[一－—―‐ｰ\-](?=[\u30a0-\u30ff]|$)|(?<=[\u30a0-\u30ff])[一－—―‐ｰ\-]/g, 'ー');
  if (cjkNorm(rl).length >= 2) sc.forEach((v, c) => {
    if (!c.core || c.core.length < 2) return;
    const b = coreOf(c.n.replace(JA_SFX, ''), X.lang), sx = (c.sfx0 || '').toLowerCase().replace(/\s+/g, ''); if (b.length < 2) return;
    let i = rl.indexOf(b), hit = 0;
    while (i >= 0) { const f = rl.slice(i + b.length, i + b.length + 6); hit = Math.max(hit, sx ? (f.startsWith(sx) ? 2 : 1) : (/^(vmax|vstar|v|gx|ex|break)/.test(f) ? 1 : 2)); i = rl.indexOf(b, i + 1); }
    if (hit === 2) sc.set(c, v + 0.6 + 0.05 * Math.min(12, b.length)); else if (hit === 1) sc.set(c, v - 0.8);
  });
  const numHit = new Set(), seen = new Set(), mark = (c, tot) => { if (sc.has(c)) sc.set(c, sc.get(c) + (tot ? 3 : 1.2)); else if (tot) sc.set(c, 2.2); else return; numHit.add(c); };
  nums.forEach(({num, total}) => {
    const key = num + '/' + total; if (seen.has(key)) return; seen.add(key);
    X.cards.forEach(c => { if (c.num === num) mark(c, String(c.s.off) === total); });
  });
  // promos: "123/SV-P"
  const pm = /(\d{1,3})\s*[\/|]?\s*(SV|SM|S|M|XY|BW)\s*-?\s*P(?![a-z])/gi; let m;
  const t = texts.join('\n'); while ((m = pm.exec(t))) { const n = numKey(m[1]), p = m[2].toUpperCase(), key = p + n; if (seen.has(key)) continue; seen.add(key); X.cards.forEach(c => { if (c.num === n && (c.sid === p + '-P' || c.sid === p + 'P')) mark(c, true); }); }
  // the set code is printed next to the number
  const codes = new Set((t.match(/(?:sv|sm|s|m|xy|bw)\d{1,2}[a-z]?/gi) || []).map(x => x.toLowerCase()));
  if (codes.size) numHit.forEach(c => { if (codes.has(c.sid.toLowerCase())) sc.set(c, sc.get(c) + 0.8); });
  if (X.lang === 'zh') sc.forEach((v, c) => { if (c.x) sc.set(c, v - 0.5); });
  return [...sc.entries()].map(([c, s]) => ({c, s:s + (c.s.b ? 0.1 : 0), n:numHit.has(c)})).sort((a, b) => b.s - a.s || b.c.s.ord - a.c.s.ord);
}
// visual indexes (8×6 colour fingerprint of every card's artwork, built by the GitHub Action):
// 'en' = English ids (European prints share the artwork), 'ja' = Japanese, 'ko' / 'zh' = prints Japan does not have
const visIdx = {}, visP = {};
const loadVis = k => visIdx[k] ? Promise.resolve(visIdx[k]) : (visP[k] = visP[k] || getJSON(`data/${k}_vis.json`).then(d => {
  const b = atob(d.v), v = new Int8Array(b.length); for (let i = 0; i < b.length; i++) v[i] = (b.charCodeAt(i) << 24) >> 24;
  return visIdx[k] = {ids:d.ids, v, n:d.n || 144};
}).catch(e => { delete visP[k]; throw e; }));
// fingerprints of the cards that exist in one language
const loadVisA = lang => visIdx['a' + lang] ? Promise.resolve(visIdx['a' + lang]) : Promise.all([loadAsia(lang), loadVis('ja'), lang === 'ja' ? null : loadVis(lang).catch(() => null)]).then(([X, a, b]) => {
  const ids = [], parts = [];
  [a, b].forEach(s => s && s.ids.forEach((id, i) => { if (X.byId.has(id)) { ids.push(id); parts.push(s.v.subarray(i * s.n, (i + 1) * s.n)); } }));
  const v = new Int8Array(ids.length * 144); parts.forEach((p, i) => v.set(p, i * 144));
  return visIdx['a' + lang] = {ids, v, n:144};
});
function desc8(v16) {
  const q = new Float32Array(144);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) for (let k = 0; k < 3; k++) {
    let t = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) t += v16[((2 * y + dy) * 16 + 2 * x + dx) * 3 + k];
    q[(y * 8 + x) * 3 + k] = t / 4;
  }
  let m = 0; q.forEach(x => m += x); m /= 144; let sd = 0; q.forEach(x => sd += (x - m) ** 2); sd = Math.sqrt(sd / 144) || 1;
  for (let i = 0; i < 144; i++) q[i] = (q[i] - m) / sd;
  return q;
}
// similarity of the photo to every card of the index: of(id) and the 40 best ids
function visAll(vis, me16) {
  const l = visTop(vis, me16, 40), q = desc8(me16), {ids, v, n} = vis, pos = vis.pos = vis.pos || new Map(ids.map((x, i) => [x, i]));
  const M = visMask(me16);
  return {top:l.map(x => x.id), of:id => { const i = pos.get(id); if (i == null) return null; const o = i * n; if (M) return corrM(q, v, M, o); let s = 0; for (let j = 0; j < n; j++) s += q[j] * v[o + j]; return s / (n * 40); }};
}
function visMask(me16) {
  const M = me16.mask && new Uint8Array(144);
  if (M) for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) if (me16.mask[(y * 16 + x) * 3]) for (let k = 0; k < 3; k++) M[((y >> 1) * 8 + (x >> 1)) * 3 + k] = 1;
  return M;
}
function visTop(vis, me16, k, only) { // only: positions in the index worth comparing
  const q = desc8(me16), {ids, v, n} = vis, out = [], M = visMask(me16), cnt = only ? only.length : ids.length;
  for (let z = 0; z < cnt; z++) { const i = only ? only[z] : z;
    let s = 0; const o = i * n; if (M) s = corrM(q, v, M, o); else { for (let j = 0; j < n; j++) s += q[j] * v[o + j]; s /= n * 40; }
    if (out.length < k || s > out[out.length - 1].s) { out.push({id:ids[i], s, i}); out.sort((a, b) => b.s - a.s); if (out.length > k) out.pop(); }
  }
  return out;
}
// ---------------- SCANNER ----------------
// photo -> OCR (Tesseract, runs on the phone) -> name + collector number -> best matches in the card index
let ocrP = null, ocrLog = null, camStream = null, scanLang = settings.ownLang || 'en', scanBusy = false;
// OCR language per card language; Asian cards need their own script model
const OCR_LANG = {en:'eng', de:'deu', fr:'fra', es:'spa', it:'ita', pt:'por', ja:'jpn', ko:'kor', zh:'chi_tra+chi_sim'};
const CJK = l => l === 'ja' || l === 'ko' || l === 'zh';
let ocrFor = null;
function loadOCR(lang) {
  const code = OCR_LANG[lang] || 'eng';
  if (ocrP && ocrFor !== code) { const old = ocrP; ocrP = null; old.then(w => w.terminate()).catch(() => {}); }
  ocrFor = code;
  return ocrP = ocrP || (async () => {
    if (!window.Tesseract) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js'; s.onload = res; s.onerror = () => rej(new Error('ocr')); document.head.appendChild(s); });
    return Tesseract.createWorker(code.split('+'), 1, {logger:m => ocrLog && ocrLog(m)});
  })().catch(e => { ocrP = null; throw e; });
}
// PaddleOCR (PP-OCRv5 text-line recogniser, ONNX, runs on the phone): reads Japanese/Chinese and Korean far better
// than Tesseract. No text detector needed – the card's name and number sit in known strips, we read several of them.
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const PADDLE = {ja:'cjk', zh:'cjk', ko:'ko', en:'latin', de:'latin', fr:'latin', es:'latin', it:'latin', pt:'latin'}, padP = {};
// ---- heavy work runs in workers, so the buttons answer even on a slow phone (scan-worker.js) ----
const mkWork = () => {
  let w = null, n = 0, ok = false, bad = false; const P = new Map();
  const drop = why => { if (w) w.terminate(); w = null; const L = [...P.values()]; P.clear(); L.forEach(p => { clearTimeout(p.to); p.rej(new Error(why)); }); };
  return {get bad() { return bad; }, drop:() => drop('stop'), call(fn, a, move, ms = 30000) {
    if (bad) return Promise.reject(new Error('worker'));
    if (!w) {
      try { w = new Worker('scan-worker.js'); } catch { bad = true; return Promise.reject(new Error('worker')); }
      w.onmessage = e => { ok = true; const p = P.get(e.data.id); if (!p) return; P.delete(e.data.id); clearTimeout(p.to); if ('e' in e.data) p.rej(new Error(e.data.e)); else p.res(e.data.r); };
      w.onerror = () => { if (!ok) bad = true; drop('worker'); };
    }
    return new Promise((res, rej) => { const id = ++n; P.set(id, {res, rej, to:setTimeout(() => drop('slow'), ms)}); w.postMessage({id, fn, a}, move || []); });
  }};
};
const eye = mkWork(), reader = mkWork();
let camIdle = null; // the models take a lot of memory: let them go when the scanner is not used
const camRest = () => { clearTimeout(camIdle); camIdle = setTimeout(() => { if (camStream || scanBusy) return camRest(); eye.drop(); reader.drop(); Object.keys(padP).forEach(k => delete padP[k]); }, 60000); };
// long loops on the page let taps through every few milliseconds
let brT = 0;
const breathe = async () => { if (performance.now() - brT > 20) { await new Promise(r => setTimeout(r, 0)); brT = performance.now(); } };
// a step of vision.js in the worker, on the page only when the browser has no workers
async function eyeDo(fn, mk, move, local, ms) { if (!eye.bad) try { const a = mk(); return await eye.call(fn, a, move(a), ms); } catch (e) { if (!eye.bad) throw e; } return local(mk()); }
const loadPaddle = lang => {
  const k = PADDLE[lang]; if (!k) return Promise.reject(new Error('no model'));
  return padP[k] = padP[k] || (async () => {
    try { await reader.call('load', {k, ort:ORT}, null, 90000); return {k}; } catch (e) { if (['stop', 'slow'].includes(e.message) || navigator.onLine === false) throw e; }
    if (!window.ort) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = ORT + 'ort.wasm.min.js'; s.onload = res; s.onerror = () => rej(new Error('ort')); document.head.appendChild(s); });
    ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1;
    const [sess, txt] = await Promise.all([ort.InferenceSession.create(`ocr/${k}.onnx`, {executionProviders:['wasm']}), fetch(`ocr/${k}.txt`).then(r => r.text())]);
    return {sess, dict:Vision.dict(txt)};
  })().catch(e => { delete padP[k]; throw e; });
};
let padCv = null;
async function padRead(P, src, x, y, w, h) {
  const W = src.width, H = src.height, sw = W * w, sh = H * h, th = 48, tw = Math.min(1280, Math.max(48, Math.round(sw * th / sh / 8) * 8));
  const c = padCv = padCv || document.createElement('canvas'); c.width = tw; c.height = th;
  const g = c.getContext('2d', {willReadFrequently:true}); g.imageSmoothingQuality = 'high';
  g.drawImage(src, W * x, H * y, sw, sh, 0, 0, tw, th);
  const d = g.getImageData(0, 0, tw, th).data, n = tw * th, f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { f[i] = d[i * 4 + 2] / 127.5 - 1; f[n + i] = d[i * 4 + 1] / 127.5 - 1; f[2 * n + i] = d[i * 4] / 127.5 - 1; }
  if (P.k) return reader.call('read', {k:P.k, f, tw, th}, [f.buffer]);
  await breathe();
  const out = await P.sess.run({[P.sess.inputNames[0]]:new ort.Tensor('float32', f, [1, 3, th, tw])}), o = out[P.sess.outputNames[0]];
  return Vision.ctc(o.data, o.dims, P.dict);
}
// Pokémon names in other languages -> English card names (PokeAPI species names, data/names.json)
const NAME_COLS = {de:1, fr:2, es:3, it:4, ja:5, ko:6, zh:[7, 8]};
let nameRows = null, nameRowsP = null;
const loadNames = () => nameRows ? Promise.resolve(nameRows) : (nameRowsP = nameRowsP || getJSON('data/names.json').then(d => nameRows = d).catch(e => { nameRowsP = null; throw e; }));
const cjkNorm = t => String(t || '').normalize('NFKC').replace(/[一－—―‐ｰ\-](?=[\u30a0-\u30ff]|$)|(?<=[\u30a0-\u30ff])[一－—―‐ｰ\-]/g, 'ー').replace(/[^\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g, '');
// Mainland China prints: simplified characters, their own sets and numbers. Traditional → simplified (pairs) and the sets [code, name, official count, sets the pictures come from]
const T2S = new Map(), S_ONLY = new Set();
'亞亚來来俠侠俱具倖幸倫伦偉伟偵侦偽伪傑杰傘伞備备傳传傷伤優优儷俪兒儿內内冊册凍冻凱凯剛刚劃划劇剧劍剑劑剂勁劲動动務务勝胜勢势勵励匯汇區区厲厉參参員员啞哑啟启喚唤單单噴喷噸吨嚇吓嚮向圍围園园圓圆圖图團团執执堅坚場场塗涂塵尘墜坠壇坛壘垒壞坏壯壮壺壶夠够夢梦夥伙奧奥婦妇婭娅嬰婴學学宮宫實实寶宝將将專专尋寻對对導导層层屬属島岛帥帅師师帶带幣币幫帮幹干幾几庫库廈厦廚厨廠厂廢废廣广強强彈弹後后復复徵征惡恶愛爱慶庆憤愤憲宪憶忆應应懲惩懶懒戀恋戰战捲卷採采揚扬換换揮挥搖摇搗捣撢掸撥拨擊击擔担擬拟擲掷攔拦攪搅敗败斬斩斷断昇升時时晝昼暈晕曉晓書书會会東东梟枭棄弃棗枣楓枫極极槍枪樂乐標标樣样樹树橋桥機机檔档櫻樱歐欧歡欢歷历殺杀殼壳毬球氣气決决涼凉淚泪淨净渦涡渾浑湧涌準准溝沟溫温滾滚滿满漁渔潔洁潛潜潤润澀涩澤泽濃浓濱滨灘滩災灾烏乌無无煙烟熱热熾炽燈灯燒烧燙烫營营燭烛爐炉爺爷爾尔牆墙狀状獅狮獎奖獨独獲获獵猎獸兽獺獭現现瑪玛環环畢毕異异療疗發发盜盗盡尽監监盧卢盪荡碩硕碼码礎础礙碍礦矿祕秘祿禄禍祸禦御禮礼禱祷禿秃稜棱種种窺窥竈灶競竞筆笔節节篤笃簡简籃篮籠笼籤签糰团約约紅红紋纹納纳紐纽紙纸級级細细紳绅組组結结給给絨绒絲丝綠绿維维網网綿绵緊紧線线練练總总繩绳繭茧纏缠缽钵羅罗義义習习聖圣聯联聲声聶聂職职脈脉脫脱腦脑腳脚膠胶膽胆臺台與与舊旧茲兹荊荆華华萊莱萬万葉叶著着蒼苍蓋盖蓮莲蔥葱蕪芜薔蔷薩萨藍蓝藥药蘋苹蘭兰蘿萝虛虚號号蝕蚀蝦虾蝸蜗螢萤蟲虫蟻蚁蠍蝎蠑蝾蠻蛮衝冲補补裝装製制褲裤襲袭視视親亲覺觉觀观觸触訂订計计訓训記记詐诈詛诅試试詭诡誘诱說说調调請请諸诸諾诺謀谋謎谜講讲謝谢證证護护讀读變变讚赞豐丰豔艳豬猪貓猫貝贝負负財财貨货貪贪貫贯貴贵費费貼贴賀贺賊贼賴赖購购賽赛跡迹蹟迹躍跃車车軍军軸轴輕轻輝辉輪轮輸输轉转轍辙轟轰辮辫農农迴回連连進进遊游運运過过達达遠远選选遺遗邁迈邊边邏逻鄧邓醜丑醫医釀酿釘钉針针釣钓鈴铃鉗钳鉤钩銀银銃铳銅铜鋁铝鋸锯鋼钢錄录錘锤錠锭錯错鍊炼鍋锅鍛锻鍬锹鎖锁鎧铠鎬镐鎮镇鏈链鏟铲鏡镜鏢镖鏽锈鐘钟鐮镰鐲镯鐵铁鐸铎鐺铛鑑鉴鑰钥鑼锣鑽钻鑿凿長长門门閃闪開开間间闆板闇暗關关陣阵陳陈陸陆陽阳隊队隕陨隨随險险隱隐雙双雛雏雞鸡離离雲云電电霧雾靂雳靈灵韋韦韌韧響响頂顶預预頑顽頓顿領领頭头頸颈顎颚願愿顧顾顫颤風风飄飘飛飞飯饭飲饮飽饱飾饰餅饼養养餌饵餘余館馆馬马馴驯駒驹駝驼騎骑騰腾驅驱驕骄驗验驚惊驢驴髏髅體体髮发鬥斗鬧闹魚鱼魯鲁魷鱿鮮鲜鯉鲤鯊鲨鯨鲸鯰鲶鰍鳅鰓鳃鰭鳍鰻鳗鱈鳕鱗鳞鱷鳄鱸鲈鳥鸟鳳凤鳴鸣鴉鸦鴕鸵鴨鸭鴿鸽鵝鹅鶘鹕鶴鹤鷗鸥鷹鹰鸚鹦鹽盐麗丽麥麦黃黄點点鼴鼹齒齿龍龙龐庞龜龟'.replace(/(.)(.)/gu, (_, a, b) => { T2S.set(a, b); S_ONLY.add(b); return ''; });
T2S.forEach((_, a) => S_ONLY.delete(a));
const CN_SETS = [
  ['CSM1cC', '横空出世 泽', 151, 'AC1b AC2b'],
  ['CSM1aC', '横空出世 赫', 151, 'AC2b AC1b'],
  ['CSM1bC', '横空出世 苍', 151, 'AC1a AC2a'],
  ['CSM1.5C', '对战精英', 60, 'AC2b AC2a'],
  ['CSM2bC', '交相辉映 魁', 150, 'AS5b AS6a'],
  ['CSM2aC', '交相辉映 沐', 150, 'AS6b AS5a'],
  ['CSM2cC', '交相辉映 唤', 150, 'AS5D AS6a AS5b'],
  ['CSM2.5C', '炫奇争胜', 61, ''],
  ['CS1aC', '极巨争锋 雷', 135, 'SC1A SC1D S4a'],
  ['CS1bC', '极巨争锋 焰', 136, 'SC1B SC1D S4a'],
  ['CS1.5C', '极巨攻防', 55, 'S4a'],
  ['CS2bC', '浓墨重彩 靛', 115, 'S4 SC2A'],
  ['CS2aC', '浓墨重彩 黎', 115, 'SC2B S4 SC2D'],
  ['CS2.5C', '璀璨反击', 59, 'S4'],
  ['CS3aC', '洪荒演武 茂', 125, 'S5I S6K'],
  ['CS3bC', '洪荒演武 激', 122, 'S5R S6H'],
  ['CS3.5C', '怒炎灼天', 66, 'S5a'],
  ['CS4bC', '九彩汇聚 源', 132, 'S8 S7R'],
  ['CS4aC', '九彩汇聚 朋', 132, 'S6a S7D'],
  ['CS4.5C', '终末炎舞', 63, 'S7R S7D'],
  ['CS5aC', '勇魅群星 魅', 127, 'S9 S9a S10P'],
  ['CS5bC', '勇魅群星 勇', 128, 'S10P S10D S9a S9'],
  ['CS5.5C', '暗影夺辉', 66, 'S10a'],
  ['CS6bC', '碧海暗影 逐', 131, 'S11 S12'],
  ['CS6aC', '碧海暗影 啸', 131, 'S12 S11a S11'],
  ['CS6.5C', '胜象星引', 72, 'S11a S12'],
  ['CSV1C', '亘古开来', 127, 'SV1V SV1S'],
  ['CSV2C', '奇迹启程', 128, 'SV1a'],
  ['CSV3C', '无畏太晶', 130, 'SV2D SV2P'],
  ['CSV4C', '嘉奖回合', 129, 'SV3'],
  ['CSV5C', '黑晶炽诚', 129, 'SV3a SV3'],
  ['CSV6C', '真实玄虚', 128, 'SV4M SV4K'],
  ['CSV7C', '利刃猛醒', 204, 'SV5M SV5K SV5a'],
  ['CSV8C', '璀璨诡幻', 207, 'SV6a SV6 SV5a'],
  ['CSV9C', '星彩晶璃', 208, 'SV8 SV7a SV7'],
  ['CSV9.5C', '太晶盛聚', 208, 'SV8a'],
  ['CSV10C', '共逐荣光', 222, 'SV9a SV10 SV9'],
  ['CSV10.5C', '黑雷奔流', 86, 'SV11B'],
  ['CSV10.6C', '白焰迸涌', 86, 'SV11W'],
  ['151C', '收集啦151', 151, 'SV2a'],
  ['30thC', '30周年庆典', 103, 'M6a']
].map(([code, n, off, src]) => ({code, n, off, src:src.split(' ')}));
const cnFold = t => String(t || '').replace(/[\u3400-\u9fff]/g, c => T2S.get(c) || c), coreOf = (t, lang) => lang === 'zh' ? cnFold(cjkNorm(t)) : cjkNorm(t);
// the printed name of a mainland card (a few Pokémon are called differently there)
const cnName = c => { const r = c.dex && nameRows ? nameRows[c.dex - 1] : null, a = r && cnFold(String(r[7] || '').split('|')[0]), b = r && String(r[8] || '').split('|')[0], n = cnFold(c.n).replace(/[<>]/g, ''); return a && b && a !== b ? n.replace(a, b) : n; };
// text of the photo → is it a mainland print, and which number? has(num, total) = a Taiwanese card with that number and this picture exists
function cnRead(texts, has) {
  const t = texts.join('\n'), N = parseNums(t), C = new Map(); if (N.some(n => has(n.num, n.total))) return null;
  const gem = new Map(); for (const m of t.matchAll(/(\d\d)\s?(0[1-9]|1[0-5])\/(05|06|07|09|14|15)(?!\d)/g)) if (+m[2] <= +m[3]) { const k = m[1] + ' ' + m[2] + '/' + m[3]; gem.set(k, (gem.get(k) || 0) + 1); }
  const most = M => { const a = [...M].sort((x, y) => y[1] - x[1])[0]; return a ? a[0] : null; }, g = most(gem);
  for (const m of t.matchAll(/(\d{3})\/(\d{3})/g)) if (+m[1] && +m[1] <= +m[2] * 1.5) C.set(m[0], (C.get(m[0]) || 0) + 1);
  C.forEach((n, k) => { if (!CN_SETS.some(x => x.off === +k.slice(4)) && n < 2) C.delete(k); }); // an unknown total has to be read twice
  let s = 0, z = 0; for (const c of t) if (S_ONLY.has(c)) s++; else if (T2S.has(c)) z++;
  const known = most(new Map([...C].filter(([k]) => CN_SETS.some(x => x.off === +k.slice(4))))), simp = s >= 3 && s >= 3 * z; if (!known && !simp && !(g && (gem.get(g) >= 2 || s > z))) return null;
  const l = known || (g ? null : most(C));
  if (!l && g) return {l:g, code:'CBB', sn:'宝石包 (Gem Pack)', src:[], n:gem.get(g)};
  const L = l ? CN_SETS.filter(x => x.off === +l.split('/')[1]) : [], d = l && new RegExp('(\\d{1,2}(?:\\.\\d)?)[a-c]?C0{0,2}' + l.split('/')[0].replace(/^0+/, '') + '/').exec(t), e = d && L.filter(x => x.code.replace(/^\D+/, '').startsWith(d[1]));
  return {l:l || '', sets:e && e.length ? e : L, n:l ? C.get(l) : 0};
}
// the set of a mainland card: sets with that count, the one that reprints the set of the picture first; old cards never come from a Scarlet & Violet set.
// Sets sold in two or three halves with the same count (CSM1a / 1b / 1c) cannot be told apart by the number, only their common name is shown
const cnFor = (cn, c) => {
  if (!cn) return null; if (cn.sn) return {l:cn.l, sn:cn.sn};
  const L = cn.sets.filter(s => !/^(CSV|151|30)/.test(s.code) || c.s.era >= 5), f = L.filter(s => s.src.includes(c.sid)), P = f.length ? f : L, stem = s => (/^CSM?\d(?=[abc]C)/.exec(s.code) || [s.code])[0], s = P[0];
  const sn = !s || !P.every(x => stem(x) === stem(s)) ? 'Pevninská Čína' : stem(s) !== s.code && L.some(x => x !== s && stem(x) === stem(s)) ? stem(s) + ' ' + s.n.split(' ')[0] : s.code + ' ' + s.n;
  return {l:cn.l, sn};
};
const aliasCache = {};
function aliasesFor(lang) {
  if (!nameRows || !NAME_COLS[lang]) return [];
  if (aliasCache[lang]) return aliasCache[lang];
  const cols = [].concat(NAME_COLS[lang]), out = [], have = cardIdx ? cardIdx.byK : null;
  nameRows.forEach(r => {
    const to = kk(r[0]); if (have && !have.has(to)) return;
    cols.forEach(ci => String(r[ci] || '').split('|').forEach(loc => {
      if (!loc) return;
      if (CJK(lang)) { const c = coreOf(loc, lang); if (c.length >= 2) out.push({c, to}); }
      else { const k = kk(loc); if (k && k !== to) out.push({k, w:k.split(' ').length, c:k.replace(/ /g, ''), to}); }
    }));
  });
  if (localN[lang]) { const seen = new Set(out.map(a => a.k)); for (const en in localN[lang]) { const to = kk(en), k = kk(localN[lang][en]); if (k.length >= 4 && k !== to && !seen.has(k) && (!have || have.has(to) && !have.has(k))) { seen.add(k); out.push({k, w:k.split(' ').length, c:k.replace(/ /g, ''), to}); } } }
  return aliasCache[lang] = out;
}
// Japanese / Korean / Chinese name line: find the species name inside the read characters
function cjkScores(lines, lang, out) {
  const al = aliasesFor(lang);
  lines.forEach(({t, w}) => {
    const flat = coreOf(t, lang); if (flat.length < 2) return;
    const evo = /進化|진화|进化/.test(t) ? 0.45 : 1;
    const suf = /(VMAX|VSTAR|V|GX|ex)\b/i.exec(t.replace(/[^A-Za-z ]/g, ' ')), sfx = suf ? ' ' + suf[1].toLowerCase() : '';
    const hits = [];
    for (const a of al) {
      const c = a.c; let bs = flat.includes(c) ? 1 : 0;
      if (!bs && c.length >= 3) for (let L = c.length - 1; L <= c.length + 1; L++) for (let i = 0; i + L <= flat.length; i++) { const v = 1 - lev(flat.substr(i, L), c) / Math.max(L, c.length); if (v > bs) bs = v; }
      if (bs >= (c.length >= 5 ? 0.75 : c.length >= 3 ? 0.66 : 1)) hits.push({a, bs});
    }
    // "リザード" sits inside "リザードン" – keep only the longer name
    hits.filter(h => !hits.some(o => o !== h && o.a.c.length > h.a.c.length && o.a.c.includes(h.a.c) && o.bs >= h.bs)).forEach(({a, bs}) => {
      const v = bs * w * evo * (0.9 + Math.min(a.c.length, 6) * 0.015);
      if (v > (out.get(a.to) || 0)) out.set(a.to, v);
      if (sfx && cardIdx.byK.has(a.to + sfx) && v > (out.get(a.to + sfx) || 0)) out.set(a.to + sfx, v * 1.01);
    });
  });
  return out;
}
// flashlight: the camera's torch (Chrome on Android, Safari on iOS 18+)
let torchOn = false, torchUsed = false, camPaused = false, camTok = 0;
async function toggleTorch() {
  const t = camStream && camStream.getVideoTracks()[0], b = $('torchB'); if (!t) return;
  const on = !torchOn; torchUsed = true;
  try {
    const caps = (t.getCapabilities && t.getCapabilities()) || {};
    await t.applyConstraints({advanced:[{torch:on}]});
    // "advanced" constraints are best-effort: make sure the torch really switched
    const st = (t.getSettings && t.getSettings()) || {};
    if (!('torch' in caps) && st.torch !== on) throw new Error('no torch');
    if (camStream == null || camStream.getVideoTracks()[0] !== t) { t.applyConstraints({advanced:[{torch:false}]}).catch(() => {}); return; } // closed meanwhile
    torchOn = on; if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  } catch {
    const m = $('scanMsg'); if (m) { m.hidden = false; m.innerHTML = '<span>Tenhle telefon nebo prohlížeč nedovolí zapnout blesk z webové stránky. Posviť si lampičkou, nebo vyfoť kartu fotoaparátem a nahraj ji přes „Fotka“.</span>'; }
  }
}
// switch the light off first – iOS keeps it burning when the track is only stopped
function stopCam() {
  if (lvC) { [lvC.work, lvC.spare, lvC.sm, lvC.pt, lvC.pk, lvC.w && lvC.w.best && lvC.w.best.cv].forEach(c => { if (c) c.width = c.height = 0; }); lvC = null; } // phones have little memory for canvases
  camTok++; const st = camStream, v = $('camV'), tr = st && st.getVideoTracks()[0]; camStream = null; torchOn = false;
  if (!st) return;
  const kill = () => { st.getTracks().forEach(t => t.stop()); if (v && v.srcObject === st) v.srcObject = null; };
  let caps = {}; try { caps = (tr && tr.getCapabilities && tr.getCapabilities()) || {}; } catch {}
  if (tr && ('torch' in caps || torchUsed)) { torchUsed = false; const off = () => tr.applyConstraints({advanced:[{torch:false}]}).catch(() => {}); Promise.race([off(), new Promise(r => setTimeout(r, 500))]).then(kill, kill); } else kill();
}
const torchBtn = () => '<button type="button" class="torch" id="torchB" aria-label="Blesk" aria-pressed="false"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/></svg></button>';
// leaving the app (home screen, another tab) must not leave the camera and the light on
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { camPaused = !!camStream; const b = $('torchB'), c = $('cam'); stopCam(); if (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); } if (c) c.classList.remove('on'); } else if (camPaused && $('camV')) { camPaused = false; if (camMode === 'grade') startCam(3840, 2160); else if (camMode === 'slab') startCam(2560, 1920); else startCam(); } });
addEventListener('pagehide', () => stopCam());
function openScanner(keep, serBack) {
  camMode = 'scan'; if (scanAutoL) { scanLang = ownLang; scanAutoL = false; } if (!keep) liveLast = null; liveWeak = false; if (!serRecs().length) serClear(); else if (!keep) ser.last = null;
  sheet(`<div class="shd"><span class="grab"></span><h3>Skenovat kartu</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd">
     <div class="cam" id="cam"><video id="camV" playsinline muted autoplay></video><div class="frame"><i></i></div>
       ${torchBtn()}${liveUi()}
       <label class="camfb" for="scanF"><b>${ICON.cam}</b><span>Vyfotit kartu</span><small>Karta přes celou fotku, rovně, bez odlesku</small></label></div>
     <div class="scanbar">
       <select id="scanLang" aria-label="Jazyk karty">${LANGS.map(l => `<option value="${l.k}"${l.k === scanLang ? ' selected' : ''}>${l.c}</option>`).join('')}</select>
       <button type="button" class="shutter" id="shot" aria-label="Vyfotit ručně" disabled></button>
       <label class="btn sm ghost" for="scanF">Fotka</label><input type="file" id="scanF" accept="image/*" capture="environment" hidden>
     </div>
     <div class="serrow"><button type="button" class="sertg" data-ser aria-pressed="${ser.on}"><i aria-hidden="true"></i><span><b>Série</b><small>Každou poznanou kartu rovnou přidám</small></span></button></div>
     <div id="scanMsg" class="amsg"${!keep && !serBack && serRecs().length ? '><span>Pokračuješ v rozdělané sérii.</span><button type="button" data-sernew>Začít novou</button>' : ' hidden>'}</div>
     <div id="scanOut"></div>
     <button type="button" class="lnk slk" data-slscan>Mám kartu v krabičce (PSA, CGC…)</button>
     <div id="serBar" class="serbar"${serRecs().length ? '' : ' hidden'}>${serBarHTML()}</div>
   </div>`);
  // the camera first, the models when it already runs
  startCam().then(() => sleep(500)).then(async () => { if (!$('cam')) return; loadPaddle(scanLang).catch(() => {}); await loadIndex(); await sleep(50); if ($('cam')) (CJK(scanLang) ? loadVisA(scanLang) : loadVis('en')).catch(() => {}); }).catch(() => {});
}
const camMsg = t => { const m = $('scanMsg'); if (m) { m.hidden = !t; m.innerHTML = t ? `<span>${t}</span>` : ''; } };
async function startCam(W = 1920, H = 1440) {
  const box = $('cam'); if (!box) return; const tok = ++camTok;
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || !isSecureContext) return;
  try {
    const st = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}, width:{ideal:W}, height:{ideal:H}}, audio:false});
    const v = $('camV');
    if (!$('dlg').open || !v || tok !== camTok || document.visibilityState === 'hidden') { st.getTracks().forEach(t => t.stop()); return; }
    camStream = st; v.srcObject = st; await Promise.race([v.play().catch(() => {}), sleep(4000)]);
    if (tok !== camTok) return; box.classList.add('on'); $('shot').disabled = false; liveStart();
    setTimeout(() => { if (tok !== camTok || v.videoWidth) return; stopCam(); box.classList.remove('on'); $('shot').disabled = true; camMsg('Kamera nedává obraz. Zavři jiné aplikace, které ji používají, nebo kartu vyfoť tlačítkem „Vyfotit kartu“.'); }, 5000);
  } catch (e) { if (tok === camTok && $('cam')) camMsg(e && e.name === 'NotAllowedError' ? 'Nemám povolenou kameru. Povol ji v nastavení prohlížeče, nebo kartu vyfoť tlačítkem „Vyfotit kartu“.' : 'Kameru se nepodařilo spustit. Vyfoť kartu tlačítkem „Vyfotit kartu“.'); }
}
// what is inside the on-screen frame (plus a bit of surroundings), in video pixels
function camRect(pad = 0.08) {
  const v = $('camV'), fr = document.querySelector('#cam .frame i');
  const vr = v.getBoundingClientRect(), r = fr.getBoundingClientRect(), vw = v.videoWidth, vh = v.videoHeight;
  const sc = Math.max(vr.width / vw, vr.height / vh), ox = (vr.width - vw * sc) / 2, oy = (vr.height - vh * sc) / 2, fx = (r.left - vr.left - ox) / sc, fy = (r.top - vr.top - oy) / sc, fw = r.width / sc, fh = r.height / sc;
  const sx = Math.max(0, fx - pad * fw), sy = Math.max(0, fy - pad * fh);
  return {v, sx, sy, sw:Math.min(vw, fx + fw * (1 + pad)) - sx, sh:Math.min(vh, fy + fh * (1 + pad)) - sy, sc, ox, oy};
}
function grabFrame(cv, R) {
  R = R || camRect(); cv = cv || document.createElement('canvas'); const w = Math.round(R.sw), h = Math.round(R.sh);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.getContext('2d').drawImage(R.v, R.sx, R.sy, R.sw, R.sh, 0, 0, w, h);
  return cv;
}

// ---- live capture: nobody presses a button, the best moment of the video is taken ----
// Every frame is rated (edges of the card, sharpness, motion, light, reflections, angle). While the card is held still
// the best full-resolution frame is kept; it is used once it is good and nothing better comes for a moment.
// scan = card recognition, grade = centering (stricter: waits longer and wants a straight view)
// speed = card widths per second: a hand is never still, so only a real sweep stops it; blurred frames are sorted out by their sharpness
const LV = {scan:{hold:450, n:2, quiet:220, max:1500, size:0.3, speed:0.9}, grade:{hold:900, n:4, quiet:400, max:3200, size:0.46, speed:0.4}};
const LV_PATCH = [[0.35, 0.05], [0.5, 0.3], [0.3, 0.5], [0.7, 0.62], [0.5, 0.75], [0.25, 0.94]], LV_P = 96;
const LV_BACK = Float32Array.from(atob('pNX/t94HzewR4Pwf2/ca4Pwd4v0fzO8UrtP3Egng+wAJEg31CQf4GRT9FBIL8wkfpc71DQPjEgjoGhDzCwb4BP3mIw7O4fkYpc304/QYP0JVMhgpHfkNzusSqNQAstoDxegNHCU8QycsBfP4OO7wNOr3zPAZo9UBtNf9KC5DQUJF+f4BP0FBNzI1KS9Dstb8pM30xuQHMjVAGx4fRkhIPD5GKS9DyekNstoCptD6utr/8P4XJyw9QEJR5fEPptH65f4fGgnS9PTnAgH7HRT6EgjsBf3ipNL7+Q4kHxsLJx8ADQn0FxDz/wQKFAnZr9P21Pca8Qss7ggq4/8h4/8jyecNs9f+pNP9'), c => (c.charCodeAt(0) << 24 >> 24) / 40); // fingerprint of the card back
let lvC = null, liveLast = null, liveWeak = false, liveAuto = false, scanFound = false;
const mkCv = (w, h) => { const c = document.createElement('canvas'); if (w) { c.width = w; c.height = h; } return c; };
// fingerprint of a photo: the card and the whole picture
function liveSig(cv, q) { const im = cvData(cv), k = [[0, 0], [im.w - 1, 0], [im.w - 1, im.h - 1], [0, im.h - 1]], all = Vision.look(im, k).sig; return {q:q ? Vision.look(im, q).sig : all, all}; }
function liveStart() {
  if (livePause === 'auto') livePause = ''; liveMiss = 0; pauseDraw();
  if (camMode === 'slab') { slabLive(); return; }
  const o = $('scanOut'), shown = camMode === 'scan' && o && o.innerHTML.trim();
  lvC = {tok:camTok, m:LV[camMode], grade:camMode === 'grade', state:'look', work:mkCv(), sm:mkCv(), pt:mkCv(LV_P * 3, LV_P * 2), w:null, retry:0, t0:performance.now(), seen:performance.now()};
  if (shown) liveHold(); else liveSay(lvC, 'Namiř na kartu', '');
  setTimeout(liveTick, 120);
}
// the user can stop taking pictures; the camera stays on and the round button still works. After several misses in a row it stops by itself
let livePause = '', liveMiss = 0; // '' | 'user' | 'auto'
const PAUSE_T = {user:'Focení je pozastavené', auto:'Nedaří se mi kartu poznat, tak jsem přestal fotit'};
function pauseDraw() {
  const b = $('lvZ'), c = $('cam'); if (!b || !c) return; c.classList.toggle('paused', !!livePause); b.setAttribute('aria-pressed', String(!!livePause));
  b.innerHTML = livePause ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>Pokračovat' : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/></svg>Pozastavit';
}
function pauseSet(v) {
  livePause = v; liveMiss = 0; const L = lvC;
  // only new pictures stop: a card that is already taken is always read to the end
  if (L && L.state === 'busy') liveSay(L, v ? 'Další už nefotím, tuhle kartu dočtu' : 'Mám ji', 'lock', true);
  else if (L && L.state !== 'hold') {
    if (v) { liveOutline(null, null); if (!L.slab) liveDrop(L); liveSay(L, '', '', true); if (L.grade && cgTry && cgTry.best) { L.state = 'busy'; cgDone(cgTry.good.length ? cgMid(cgTry.good) : cgTry.best.p, null, L); } }
    else { if (!(ser.on && scanFound)) liveLast = null; liveResume(false); } // series: the card added last may still lie there
  }
  pauseDraw();
}
async function liveTick() {
  const L = lvC, v = $('camV'); if (!L || L.tok !== camTok || !camStream || !v) return;
  const t = performance.now();
  if (v.currentTime !== L.ct) L.ctT = t; // some browsers do not move the clock of a camera picture: then go by the time
  if (livePause) {} else if (L.state === 'look' && !scanBusy && v.videoWidth && (v.currentTime !== L.ct || t - (L.ctT || 0) > 600)) { L.ct = v.currentTime; try { await liveLook(L, t); } catch (e) { if (lvC === L && location.hostname === 'localhost') console.error(e); } }
  else if (L.state === 'busy' && L.guess && scanBusy && v.videoWidth) try { await livePeek(L); } catch {}
  // at least half of the time is left for everything else, the phone does not heat up
  const d = performance.now() - t; if (lvC === L) setTimeout(liveTick, eye.bad ? Math.max(120, d * 1.5) : Math.max(40, 140 - d, Math.min(400, d * 0.5)));
}
function liveSay(L, txt, cls, now) {
  const c = $('cam'), p = $('lvP'), t = performance.now(); if (!c || !p) return; if (livePause && L.state === 'look') { txt = PAUSE_T[livePause]; cls = ''; now = true; }
  c.classList.toggle('seen', cls === 'seen'); c.classList.toggle('lock', cls === 'lock');
  if (L.txt === txt || (!now && t - (L.sayT || 0) < 550)) return;
  L.txt = txt; L.sayT = t; p.textContent = txt;
}
function liveOutline(R, q) {
  const g = document.querySelector('#lvQ polygon'); if (!g) return;
  g.setAttribute('points', q ? q.map(p => ((R.sx + p[0]) * R.sc + R.ox).toFixed(1) + ',' + ((R.sy + p[1]) * R.sc + R.oy).toFixed(1)).join(' ') : '');
}
// phones have little memory for big canvases: keep the one that is no longer needed
function liveDrop(L) { if (L.w && L.w.best) L.spare = L.w.best.cv; L.w = null; }
async function liveLook(L, t) {
  const R = camRect(), cv = grabFrame(L.work, R), W = cv.width, H = cv.height, k = Math.min(1, 460 / Math.max(W, H)), M = L.m;
  const sw = Math.round(W * k), sh = Math.round(H * k); if (L.sm.width !== sw || L.sm.height !== sh) { L.sm.width = sw; L.sm.height = sh; }
  const sx = L.sm.getContext('2d', {willReadFrequently:false}); sx.imageSmoothingQuality = 'medium'; sx.drawImage(cv, 0, 0, sw, sh);
  const st = {q:L.q, miss:L.miss, tr:L.tr}, o = await eyeDo('live', () => ({im:cvData(L.sm), s:st}), a => [a.im.d.buffer], a => Vision.live(a.im, a.s), 5000);
  if (lvC !== L || L.tok !== camTok || L.state !== 'look' || scanBusy || livePause) return; // closed, paused or taken by hand meanwhile
  const {I, A} = o; let q = o.q; L.miss = o.miss; L.tr = o.tr;
  // edges that are only remembered count while the same card is still inside them; a card that was put away left just the table there
  if (q && !o.miss) L.okSig = I.sig; else if (q && !(L.okSig && Vision.same(I.sig, L.okSig) > 0.7)) { q = null; L.miss = 0; liveDrop(L); }
  const big = q && q.map(p => [(p[0] + 0.5) * W / sw - 0.5, (p[1] + 0.5) * H / sh - 0.5]);
  liveOutline(R, big);
  // movement since the last frame, in card widths per second (a slow phone has longer gaps between the frames)
  const cw = q ? Vision.dist(q[0], q[1]) : sw, dt = Math.max(80, Math.min(1500, t - (L.ft || t - 100))) / 1000; let sp = 0, dif = 1; L.ft = t;
  if (q && L.q) sp = q.reduce((x, p, i) => x + Vision.dist(p, L.q[i]), 0) / 4 / cw / dt;
  if (L.grid) { let d = 0; for (let i = 0; i < A.grid.length; i++) d += Math.abs(A.grid[i] - L.grid[i]); dif = d / A.grid.length / 255; }
  L.q = q; L.grid = A.grid;
  // the card that was just taken has to go away (or be turned over) first. Two different cards can look alike (same frame and colours), so for scanning the match has to be close
  const isBack = q && Vision.same(I.sig, LV_BACK) > 0.55, again = liveLast && !(isBack && L.grade && cgSide === 'back') && (q ? Vision.same(I.sig, liveLast.q) > (L.grade ? 0.7 : 0.88) : Vision.same(A.sig, liveLast.all) > (L.grade ? 0.85 : 0.93));
  if (t < (L.pause || 0)) { liveDrop(L); return; } // a moment to turn the card after a miss
  if (!again && L.retry > 3) L.retry = 0;
  if (again) { liveDrop(L); L.seen = t; L.still = 0; return liveSay(L, L.grade ? 'Otoč kartu na zadní stranu' : L.none ? 'Namiř na kartu' : L.lost ? 'Tuhle nepoznávám, zkus jinou nebo ji najdi podle jména' : 'Ukaž další kartu', ''); }
  if (isBack && (!L.grade || cgSide === 'front')) { liveDrop(L); L.seen = t; return liveSay(L, 'Tohle je zadní strana, otoč kartu', 'seen'); }
  const fast = L.grade && (cgSide === 'back' || (cgTry && cgTry.good.length)) ? 0.5 : 1; // the hand is already there / the next frame of the same card
  // enough frames and a good one among them, or waiting long enough: then the best one so far has to do
  const ready = w => { const b = w && w.best, age = b ? t - w.t : 0; return !!b && w.n >= M.n * fast && ((b.fine && age > M.hold * fast && t - w.up > M.quiet * fast) || age > M.max * fast * (b.sharp < 0.05 ? 2 : 1)); };
  let hard = '', weak = false;
  if (q) {
    L.seen = t; L.still = 0; const out = q.some(p => p[0] < 1.5 || p[1] < 1.5 || p[0] > sw - 2.5 || p[1] > sh - 2.5);
    if (cw / sw < M.size) hard = 'Přibliž telefon ke kartě';
    else if (out && L.grade) hard = 'Oddal telefon, ať je vidět celá karta';
    else if (sp > M.speed) hard = 'Drž telefon klidněji';
  } else if (L.grade) hard = t - L.seen > 2500 ? (A.lum < 40 ? 'Je tu moc tma, rozsviť nebo přisviť lampou' : 'Nevidím hrany karty, zkus podklad jiné barvy') : 'Namiř na kartu';
  else {
    // edges not visible (dark card on a dark table, fingers, a sleeve): a detailed picture that does not run away will do after a while
    const gain = Math.min(4, Math.max(1, 110 / Math.max(A.lum, 1))); // the camera picture is brightened before it is searched
    if (dif > 0.07 || A.std * gain < 14) L.still = 0; else if (!L.still) L.still = t;
    if (!L.still || t - L.still < 1200 || t - L.seen < 1200 || t < (L.weakAt || 0)) hard = t - L.seen > 4000 ? (A.lum < 40 ? 'Je tu moc tma, zapni blesk' : 'Dej kartu celou do rámečku') : 'Namiř na kartu'; else weak = true;
  }
  // a lost edge or a jerk for a moment changes nothing about the good frames already taken
  const held = L.w && L.w.best && !L.w.weak && t - L.w.last < 1000 ? L.w : null;
  if (hard || (weak && held)) {
    if (held) { if (ready(held)) return liveShoot(L, held.best, false); if (hard) return liveSay(L, hard, 'seen'); }
    if (hard) { if (L.w && !held) liveDrop(L); return liveSay(L, hard, q ? 'seen' : ''); }
    return;
  }
  // sharpness on six patches of the card, read at (nearly) full resolution
  const px = L.pt.getContext('2d', {willReadFrequently:false}), Q = big || [[0, 0], [W, 0], [W, H], [0, H]], r = LV_P * Math.max(1, Vision.dist(Q[0], Q[1]) / 900), at = Vision.homog(Q, 1, 1);
  LV_PATCH.forEach(([u, v], i) => { const p = at(u, v); px.drawImage(cv, p[0] - r / 2, p[1] - r / 2, r, r, i % 3 * LV_P, (i / 3 | 0) * LV_P, LV_P, LV_P); });
  const sharp = Vision.sharp(cvData(L.pt), LV_P), dark = I.lum < 48, hot = I.glare > 0.008, blur = sharp < 0.085, skew = L.grade && I.skew > 0.06;
  const s = sharp * (1 - Math.min(0.5, sp * 0.8)) * (1 - Math.min(0.5, I.glare * 12)) * (1 - Math.min(0.5, I.skew * (L.grade ? 4 : 1))) * Math.min(1, 0.3 + I.lum / 80) * (I.lum > 225 ? 0.7 : 1) * (0.75 + 0.25 * Math.min(1, cw / sw / 0.75));
  if (!L.w || L.w.weak !== weak) liveDrop(L), L.w = {t, n:0, best:null, up:t, weak};
  const w = L.w, b = w.best; w.n++; w.last = t;
  if (!b || s > b.s) { if (!b || s > b.s * 1.04) w.up = t; L.work = b ? b.cv : L.spare || mkCv(); if (!b) L.spare = null; w.best = {s, cv, q:big, sig:I.sig, all:A.sig, fine:!dark && !hot && !blur && !skew, sharp, glare:I.glare, t}; }
  if (ready(w)) return liveShoot(L, w.best, weak);
  liveSay(L, blur ? 'Zaostřuji…' : dark ? (L.grade ? 'Málo světla, přisviť si lampou' : 'Málo světla, zapni blesk') : hot ? 'Odlesk, zkus kartu trochu natočit' : skew ? 'Drž telefon rovně nad kartou' : 'Drž, vybírám nejlepší snímek', 'lock');
}
// a picture without clear edges is being read (perhaps just the table): when a real card comes meanwhile, it goes first
async function livePeek(L) {
  const c = L.pk = L.pk || mkCv(), R = camRect(), k = 300 / Math.max(R.sw, R.sh), w = Math.round(R.sw * k), h = Math.round(R.sh * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  c.getContext('2d').drawImage(R.v, R.sx, R.sy, R.sw, R.sh, 0, 0, w, h);
  const o = await eyeDo('live', () => ({im:cvData(c), s:{}}), a => [a.im.d.buffer], a => Vision.live(a.im, a.s), 5000);
  if (lvC !== L || L.state !== 'busy' || !L.guess || !scanBusy) return;
  L.pn = o.q && Vision.dist(o.q[0], o.q[1]) / w > L.m.size && Vision.same(o.I.sig, LV_BACK) <= 0.55 ? (L.pn || 0) + 1 : 0;
  if (L.pn < 2) return;
  L.guess = false; L.pn = 0; scanStop(); liveLast = null; const out = $('scanOut'); if (out) out.innerHTML = ''; L.state = 'look'; L.w = null; L.q = null; L.still = 0; L.seen = performance.now();
}
function liveShoot(L, b, weak) {
  L.w = null; L.guess = weak; L.pn = 0; L.shot = Date.now(); // reading takes a few seconds on a phone: "the same card again" counts from the picture
  L.still = 0; liveLast = {q:b.sig, all:b.all}; if (location.hostname === 'localhost') window.__lastShot = {cv:b.cv, sharp:b.sharp, glare:b.glare, weak, q:b.q, t:b.t};
  const c = $('cam'); if (c) { c.classList.remove('snap'); void c.offsetWidth; c.classList.add('snap'); }
  try { if (navigator.vibrate) navigator.vibrate(35); } catch {}
  if (L.grade) { L.state = 'busy'; liveSay(L, 'Mám ji', 'lock', true); cgTake(b.cv, b.q); } else { liveWeak = weak; liveAuto = true; scanCanvas(b.cv, true, b.q); }
}
// the result is on the screen: wait, so it does not change under the finger
function liveHold() { const L = lvC; if (!L) return; L.state = 'hold'; L.w = null; liveOutline(null, null); liveSay(L, '', '', true); const b = $('lvN'); if (b) b.hidden = false; const c = $('cam'); if (c) c.classList.add('hold'); }
function liveResume(clear) {
  const L = lvC, o = $('scanOut'); if (clear && o) o.innerHTML = '';
  const b = $('lvN'), c = $('cam'); if (b) { b.hidden = true; b.textContent = 'Skenovat další'; } if (c) c.classList.remove('hold');
  if (!L || L.tok !== camTok) return;
  L.state = 'look'; L.w = null; L.q = null; L.still = 0; L.pause = L.weakAt = L.retry = 0; L.lost = L.none = false; L.seen = performance.now(); L.txt = null; if (L.slab) { L.V = []; gs = slEd = null; scanStop(); const t = $('slTips'); if (t) t.hidden = false; } liveSay(L, L.slab ? 'Zarovnej krabičku do rámečku' : 'Namiř na kartu', '', true);
  const sb = document.querySelector('#dlg .sbd'); if (sb) sb.scrollTo({top:0, behavior:'smooth'});
}
function nextBtn() { const o = $('scanOut'); if (o && o.firstElementChild) o.firstElementChild.insertAdjacentHTML('afterend', '<button type="button" class="btn sm ghost" style="margin:0 0 14px;width:100%" data-lvnext>Skenovat další</button>'); }
function liveAfterScan() {
  const L = lvC; if (!L || L.tok !== camTok || !$('camV')) return;
  if (scanFound) liveMiss = 0; else if (!livePause && ++liveMiss >= 4) { L.state = 'look'; L.w = null; scanNone = false; pauseSet('auto'); return; }
  if (scanFound) { L.retry = 0; L.lost = false; if (serAuto()) return; liveHold(); const o = $('scanOut'); nextBtn(); if (o) o.scrollIntoView({block:'start', behavior:'smooth'}); return; }
  // the picture held no card at all: go on looking, only not at the same table every second
  L.none = scanNone; if (scanNone) { scanNone = false; if (livePause && $('scanOut')) $('scanOut').innerHTML = '<div class="err">Na poslední fotce jsem kartu nenašel. Vyfoť ji kulatým tlačítkem, nebo dej Pokračovat.</div>'; L.state = 'look'; L.w = null; L.still = 0; L.weakAt = performance.now() + 3000; liveSay(L, 'Namiř na kartu', '', true); return; }
  // not recognised: one more try at once, two after a pause, then wait for a different picture (nobody has to tap; the same view is not scanned for ever, that only heats the phone)
  const n = ++L.retry; L.state = 'look'; L.w = null; L.still = 0; if (n <= 3) liveLast = null; if (n <= 1) return;
  L.pause = L.weakAt = performance.now() + 4000; L.lost = true; const b = $('lvN'); if (b) { b.hidden = false; b.textContent = 'Zkusit znovu'; }
  liveSay(L, 'Tuhle jsem nepoznal, zkus ji natočit', '', true);
}

// ---- series: scan a whole booster, every card that is surely recognised goes straight into the collection ----
// the list is kept: a closed sheet, a call or a restarted app must not lose half of an opened box
const ser = {on:localStorage.getItem('pot.ser') === '1', L:(l => l && Array.isArray(l.L) && Date.now() - l.t < 432e5 ? l.L : [])(load('pot.serl', null)), last:null, gift:false};
const serKeep = () => { try { if (ser.L.length) localStorage.setItem('pot.serl', JSON.stringify({t:Date.now(), L:ser.L})); else localStorage.removeItem('pot.serl'); } catch {} };
const serClear = () => { ser.L = []; ser.last = null; ser.gift = false; serKeep(); };
let scanSure = false;
const serRecs = () => ser.L.map((e, i) => ({e, i, x:owned.find(o => o.uid === e.uid)})).filter(r => r.x);
const serVal = R => R.reduce((a, r) => a + hitValue(r.x, r.x.lang), 0);
const serBarHTML = () => { const R = serRecs(); return R.length ? `<span><b>${R.length} ${plural(R.length, 'karta', 'karty', 'karet')}</b> · ${kc(serVal(R))}</span><button type="button" class="btn sm fire" data-serdone>Hotovo</button>` : ''; };
function serDraw() { const b = $('serBar'); if (b) { b.innerHTML = serBarHTML(); b.hidden = !serRecs().length; } serKeep(); }
function serPush(x) { if (!x || !ser.on || !$('scanOut')) return; ser.L.push({uid:x.uid}); serKeep(); ser.last = {id:isJaLoc(x.loc) ? x.loc.id : x.id, t:Date.now()}; serDraw(); if (!isJaLoc(x.loc) && !hitValue(x, x.lang)) cardInfo(x.id).then(() => setTimeout(serDraw, 30)).catch(() => {}); } // the price comes a moment later
// called when a scan ends with a sure match: add it and look for the next card
function serAuto() {
  if (!ser.on || camMode !== 'scan' || picking() || wishing() || !scanSure) return false;
  const L = lvC, asia = CJK(scanLang), c = asia ? scanJa && scanJa[0] : scanCands && scanCands[0]; if (!c || !L) return false;
  const id = asia ? c.id : c.id, back = () => setTimeout(() => { if (lvC === L && L.state === 'hold' && $('scanOut')) liveResume(true); }, 900);
  liveHold(); const nb = $('lvN'); if (nb) nb.hidden = true;
  if (ser.last && ser.last.id === id && (L.shot || Date.now()) - ser.last.t < 6000) { // the same card again a moment later: most likely it did not move
    const m = $('scanMsg'); if (m) { m.hidden = false; liveSay(L, 'Tuhle už mám, ukaž další', '', true); m.innerHTML = `<span>Tuhle jsem přidal před chvílí. Ukaž další kartu.</span><button type="button" data-seragain="${esc(id)}">Mám ji 2×</button>`; }
    ser.last.t = Date.now(); back(); return true;
  }
  (asia ? addJa(id, 'scan', scanLang) : Promise.resolve(addOwned(id, scanLang, 'scan'))).then(x => { if (!x) return; serPush(x); addMsg(x); if (lvC === L) liveSay(L, `✓ ${(x.loc && x.loc.n) || x.name}`, 'lock', true); back(); });
  return true;
}
function serDone() {
  const R = serRecs(); if (!R.length) { toast('V sérii zatím nic není.'); return; }
  const V = R.map(r => ({r, v:hitValue(r.x, r.x.lang)})).sort((a, b) => b.v - a.v), tot = V.reduce((a, y) => a + y.v, 0), top = V[0];
  sheet(`<div class="shd"><span class="grab"></span><h3>Série hotová</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd"><div class="sersum">${imgOf(top.r.x) ? `<img src="${esc(imgSrc(imgOf(top.r.x)))}" data-cid="${esc(top.r.x.id)}" alt="">` : ''}<div><small>${R.length} ${plural(R.length, 'karta', 'karty', 'karet')} ve sbírce</small><b>${kc(tot)}</b><span>Nejdražší: ${esc((top.r.x.loc && top.r.x.loc.n) || top.r.x.name)} · ${kc(top.v)}</span></div></div>
     <div class="panel serop"><h3>Byl to opening?</h3><p class="mute">Zapiš ho do historie a dostane hodnocení. Karty se ze sbírky přesunou do něj.</p><div id="serG">${serGift()}</div><button type="button" class="btn fire" data-seropen>Zapsat jako opening</button></div>
     <div class="grl" style="margin-top:16px">${V.map(({r, v}) => `<div class="grw"><button type="button" class="gcard" data-own="${esc(r.x.uid)}">${wPic(r.x)}<span><b>${esc((r.x.loc && r.x.loc.n) || r.x.name)}</b><small>${esc((r.x.loc && r.x.loc.sn) || r.x.setName || '')} · #${esc((r.x.loc && r.x.loc.l) || r.x.localId || '')}</small></span></button><div class="ga"><b>${v ? kc(v) : '—'}</b></div><button type="button" class="ib wx" data-serrm="${r.i}" aria-label="Odebrat ze sbírky: ${esc(r.x.name)}">✕</button></div>`).join('')}</div>
     <p class="note">Hodnota podle dnešních cen z Cardmarketu, jen naskenované karty. Opening v historii k tomu připočítá i bulk.</p></div>
   <div class="sft"><button type="button" class="btn sm ghost" data-serback>Skenovat dál</button><span class="sp"></span><button type="button" class="btn sm" data-serend>Nechat ve sbírce</button></div>`);
}
const serGift = () => `<div class="seg gseg" role="group" aria-label="Jak jsi k tomu přišel"><button type="button" data-sergift="0" aria-pressed="${!ser.gift}">Koupil jsem</button><button type="button" data-sergift="1" aria-pressed="${ser.gift}">${GIFT}Dárek</button></div>${ser.gift ? '' : '<div class="field money"><label for="serP">Kolik tě to stálo (nepovinné)</label><input type="number" id="serP" min="0" step="1" inputmode="numeric" placeholder="třeba 1400"></div>'}`;
// into the opening wizard; the cards leave the collection only when the opening is saved
function serOpening() {
  const R = serRecs(); if (!R.length) return;
  const most = f => { const m = new Map(); R.forEach(r => { const k = f(r.x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const lang = most(x => x.lang) || 'en', A = CJK(lang), H = [];
  R.forEach(({x}) => { const k = x.id + '|' + ((x.loc && x.loc.id) || ''); let h = H.find(y => y._k === k); if (h) { h.qty++; if (slabsOf(x).length) h.slabs = slabsOf(h).concat(slabsOf(x)); return; } h = JSON.parse(JSON.stringify(x)); ['uid', 'qty', 'override', 'added', 'src', 'ql', 'buy', 'sell', 'tb', 'cgs', 'cg', 'lang', '_t'].forEach(f => delete h[f]); h._k = k; h.qty = 1; H.push(h); });
  H.forEach(h => delete h._k);
  let setId, setName, setLogo = '';
  if (A) { const k = most(x => { const c = isJaLoc(x.loc) && asiaCard(x.loc.id, lang); return c ? c.sid : null; }), c = k && R.map(r => isJaLoc(r.x.loc) && asiaCard(r.x.loc.id, lang)).find(c => c && c.sid === k); if (!c) { toast('Sadu se nepodařilo poznat, opening zapiš ručně.'); return; } setId = lang + ':' + c.sid; setName = most(x => x.loc && x.loc.cn && x.loc.sn) || c.s.name; }
  else { setId = most(x => PARENT[x.setId] || x.setId); const s0 = sets.find(q => q.id === setId); setName = (s0 && s0.name) || setNm(setId) || (R.find(r => r.x.setId === setId) || {x:{}}).x.setName || setId; setLogo = (s0 && s0.logo) || ''; }
  const p = ser.gift ? 0 : $('serP') && $('serP').value !== '' ? Math.max(0, Number($('serP').value)) : null, prev = JSON.parse(JSON.stringify(draft)), d0 = prodDefaults(draft.product, lang, setId);
  draft = Object.assign(blankDraft(), {lang, product:draft.product, packs:d0.p, price:p != null ? p : d0.cz, priceTouched:p != null, gift:p === 0, setId, setName, setLogo, hits:H, step:2, serUids:R.map(r => r.e.uid)});
  saveDraft(); ensureSetCards(setId); serClear(); closeSheet(); location.hash = 'novy'; if (view === 'novy') renderWizard();
  toast('Vyber, co jsi otevřel, a ulož. Karty se přesunou ze sbírky do openingu.', prev.setId && prev.hits.length ? () => { draft = prev; saveDraft(); renderWizard(); } : null);
}
function serClick(d) {
  if (d.ser !== undefined) { ser.on = !ser.on; localStorage.setItem('pot.ser', ser.on ? '1' : '0'); document.querySelectorAll('[data-ser]').forEach(b => b.setAttribute('aria-pressed', String(ser.on))); toast(ser.on ? 'Série zapnutá: ukazuj karty jednu po druhé, každou poznanou rovnou přidám.' : 'Série vypnutá: kartu přidáš klepnutím.'); }
  else if (d.scanser !== undefined) { ser.on = true; localStorage.setItem('pot.ser', '1'); openScanner(); } // sheet() swaps the content; closing first would stop the new camera
  else if (d.serdone !== undefined) serDone();
  else if (d.serback !== undefined) openScanner(false, true);
  else if (d.serend !== undefined) { const R = serRecs(), v = serVal(R); serClear(); closeSheet(); render(); toast(`Ve sbírce: ${R.length} ${plural(R.length, 'karta', 'karty', 'karet')} za ${kc(v)}.`); }
  else if (d.serrm != null) { const e = ser.L[+d.serrm]; if (e) { undoAdd(e.uid); ser.L.splice(+d.serrm, 1); serKeep(); } if (serRecs().length) serDone(); else { closeSheet(); render(); toast('Série je prázdná.'); } }
  else if (d.seropen !== undefined) serOpening();
  else if (d.sernew !== undefined) { serClear(); serDraw(); camMsg(''); toast('Nová série. Karty z té předchozí máš ve sbírce.'); }
  else if (d.sergift) { ser.gift = d.sergift === '1'; const b = $('serG'); if (b) b.innerHTML = serGift(); }
  else if (d.seragain) { const asia = CJK(scanLang); (asia ? addJa(d.seragain, 'scan', scanLang) : Promise.resolve(addOwned(d.seragain, scanLang, 'scan'))).then(x => { if (!x) return; serPush(x); addMsg(x); }); }
  else return false;
  return true;
}
const liveUi = () => '<button type="button" class="lvz" id="lvZ" data-lvpause aria-pressed="false"></button><svg class="lvq" id="lvQ" aria-hidden="true"><polygon points=""/></svg><div class="lvp" id="lvP" role="status"></div><button type="button" class="btn fire lvn" id="lvN" data-lvnext hidden>Skenovat další</button>';
async function fileCanvas(f, max = 2200) {
  const url = URL.createObjectURL(f);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
// region of a canvas -> grayscale, contrast-stretched, scaled so text is big enough for OCR
function region(src, x, y, w, h, targetW, inv) {
  const sx = Math.round(src.width * x), sy = Math.round(src.height * y), sw = Math.round(src.width * w), sh = Math.round(src.height * h);
  const k = Math.min(3, Math.max(0.4, targetW / sw));
  const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
  const ctx = cv.getContext('2d', {willReadFrequently:true}); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  const d = ctx.getImageData(0, 0, cv.width, cv.height), p = d.data, hist = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) { const g = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) | 0; p[i] = g; hist[g]++; }
  let lo = 0, hi = 255, acc = 0; const n = p.length / 4;
  for (; lo < 255 && (acc += hist[lo]) < n * 0.02; lo++); acc = 0;
  for (; hi > 0 && (acc += hist[hi]) < n * 0.02; hi--);
  const span = Math.max(1, hi - lo);
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) { const g = Math.max(0, Math.min(255, (p[i] - lo) * 255 / span)); p[i] = g; sum += g; }
  const flip = inv && sum / n < 120;
  for (let i = 0; i < p.length; i += 4) { const g = flip ? 255 - p[i] : p[i]; p[i] = p[i + 1] = p[i + 2] = g; }
  ctx.putImageData(d, 0, 0);
  return cv;
}
const LV1 = new Uint16Array(122), LV2 = new Uint16Array(122);
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m || !n) return m || n;
  if (n > 120) { a = a.slice(0, 120); b = b.slice(0, 120); return lev(a, b); }
  let prev = LV1, cur = LV2;
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) { cur[0] = i; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); [prev, cur] = [cur, prev]; }
  return prev[n];
}
const NOISE = new Set(['hp', 'basic', 'stage', 'stage1', 'stage2', 'evolves', 'from', 'pokemon', 'trainer', 'item', 'supporter', 'stadium', 'tool', 'energy', 'ability', 'weakness', 'resistance', 'retreat', 'illus', 'ex', 'v', 'gx']);
// lines: [{t, w}] -> Map(nameKey -> score 0..1)
// letters used in a name as bits: every letter the other side does not have costs at least one edit, so most names are skipped at once
const bits = s => { let m = 0; for (let i = 0; i < s.length; i++) m |= 1 << (s.charCodeAt(i) & 31); return m; };
const pop = m => { m -= m >>> 1 & 0x55555555; m = (m & 0x33333333) + (m >>> 2 & 0x33333333); return Math.imul(m + (m >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24; };
async function nameScores(lines0, lang, on) {
  const out = new Map(), uq = new Map(); lines0.forEach(l => { const o = uq.get(l.t); if (!o || l.w > o.w) uq.set(l.t, l); });
  const lines = [...uq.values()]; // neighbouring strips often read the same
  if (CJK(lang)) for (const l of lines) { await breathe(); if (on) on(); cjkScores([l], lang, out); }
  const pool = CJK(lang) ? cardIdx.names : cardIdx.names.concat(aliasesFor(lang));
  for (const nm of pool) if (nm.m == null) { nm.m = bits(nm.k.replace(/ /g, '')); const b = nm.k.replace(/ (gx|ex|v|vmax|vstar)$/, ''); nm.b = b !== nm.k && b.length > 8 && !cardIdx.byK.has(b) ? b.replace(/ /g, '') : ''; } // a card that exists only as GX (the logo is rarely read as text)
  for (let {t, w} of lines) {
    await breathe(); if (on) on();
    const evo = /evolves|from|entwickelt|évolution de|evoluciona|evolve da|進化|진화|进化/i.test(t);
    t = t.replace(/(\w)\s*[€£8]\s*[xX]\b/g, '$1 ex').replace(/@/g, 'c');
    const words = kk(t).split(' ').filter(x => x && !/^\d+$/.test(x));
    // name line often comes glued together ("JUmbreonVaaxe") – slide every name over the letters
    if (w >= 0.8 && !evo) {
      const flat = norm(t).replace(/[^a-z]/g, '').slice(0, 40), fm = ~bits(flat); let it = 0;
      for (const nm of pool) {
        if (!(++it & 1023)) { await breathe(); if (on) on(); }
        const c = nm.c; if (c.length < 4 || pop(nm.m & fm) > (c.length + 1) * 0.2 || /\d/.test(c)) continue;
        let bs = nm.b && flat.includes(nm.b) ? 0.98 : 0;
        for (let L = c.length - 1; L <= c.length + 1; L++) for (let i = 0; i + L <= flat.length; i++) { const v = 1 - lev(flat.substr(i, L), c) / Math.max(L, c.length); if (v > bs) bs = v; }
        if (bs >= 0.8) { const key = nm.to || nm.k, v = bs * w * 0.97 + 0.01 * nm.w; if (v > (out.get(key) || 0)) out.set(key, v); }
      }
    }
    for (let k = 1; k <= 4; k++) for (let i = 0; i + k <= words.length; i++) {
      const ph = words.slice(i, i + k).join(' ');
      if (ph.replace(/ /g, '').length < 3 || (k === 1 && NOISE.has(ph))) continue;
      await breathe(); if (on) on(); const pm = bits(ph.replace(/ /g, ''));
      for (const nm of pool) {
        if (nm.w !== k || pop(nm.m & ~pm) > Math.max(ph.length, nm.k.length) * 0.28 + 1e-6 || pop(pm & ~nm.m) > Math.max(ph.length, nm.k.length) * 0.28 + 1e-6 || Math.abs(nm.k.length - ph.length) > Math.max(2, ph.length * 0.3)) continue;
        const s = 1 - lev(ph, nm.k) / Math.max(ph.length, nm.k.length);
        if (s < 0.72) continue;
        const key = nm.to || nm.k, v = s * w * (evo ? 0.45 : 1) + (k > 1 ? 0.02 * k : 0);
        if (v > (out.get(key) || 0)) out.set(key, v);
      }
    }
  }
  // "Pikachu & Zekrom" read: neither Pikachu nor Zekrom alone
  const two = [...out].filter(([k, v]) => v >= 0.85 && k.length > 11).map(([k]) => k.replace(/ (gx|ex|v|vmax|vstar)$/, '').replace(/ /g, ''));
  if (two.length) out.forEach((v, k) => { const f = k.replace(/ /g, ''); if (two.some(t => t.length >= f.length + 4 && t.includes(f))) out.set(k, v * 0.8); });
  // "Charizard" read -> also Charizard ex / V / VMAX / GX…, their logos are rarely readable
  [...out.entries()].forEach(([k, v]) => { if (v < 0.75) return; cardIdx.names.forEach(nm => { if (nm.k.length > k.length && nm.k.startsWith(k + ' ') && /^(ex|v|vmax|vstar|gx|ex δ|lv x|break|prime|legend|star|δ|v union|tag team gx|mega ex|m ex)$/.test(nm.k.slice(k.length + 1)) && (out.get(nm.k) || 0) < v * 0.98) out.set(nm.k, v * 0.98); }); });
  return out;
}
const DIG = {O:'0', D:'0', Q:'0', I:'1', L:'1', T:'1', Z:'2', S:'5', B:'8', G:'6', A:'4'};
const PREF = ['SWSH', 'SV', 'TG', 'GG', 'RC', 'SH', 'H'];
function fixNum(tok) {
  tok = tok.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const p = PREF.find(x => tok.startsWith(x) && /\d/.test(tok.slice(x.length, x.length + 1)));
  const body = (p ? tok.slice(p.length) : tok).replace(/[A-Z]/g, c => DIG[c] || '');
  if (!/^\d{1,3}$/.test(body)) return null;
  return (p || '') + String(Number(body));
}
// black star promos print the set code instead of a total: "MEP EN 101", "SVP 045", "SWSH284", "SM210", "XY121"
function promoIds(t) {
  const u = t.toUpperCase().replace(/[^A-Z0-9]/g, ''), out = []; let m;
  if ((m = /(M[EF]P|SVP)(?:E[NM]|DE|FR|ES|IT|PT)?([0-9OIL]{3})(?!\d)/.exec(u))) { const n = m[2].replace(/O/g, '0').replace(/[IL]/g, '1'); out.push((m[1] === 'SVP' ? 'svp-' : 'mep-') + n); }
  if ((m = /SWSH(\d{2,3})(?!\d)/.exec(u))) out.push('swshp-SWSH' + m[1].padStart(3, '0'));
  if ((m = /(?:^|[^A-Z])SM(\d{2,3})(?!\d)/.exec(u))) out.push('smp-SM' + m[1]);
  if ((m = /(?:^|[^A-Z])XY(\d{2,3})(?!\d)/.exec(u))) out.push('xyp-XY' + m[1]);
  return out;
}
function parseNums(text) {
  const out = [], t = text.replace(/[|\\]/g, '/').replace(/\s*\/[\s,.'`]*/g, '/').replace(/[,.'`]+\//g, '/');
  const re = /([A-Za-z0-9]{1,6})\/([A-Za-z0-9]{1,6})/g; let m;
  while ((m = re.exec(t))) {
    const a = fixNum(m[1].slice(-5)), b = fixNum(m[2].slice(0, 5));
    if (a && b && Number(b.replace(/^[A-Z]+/, '')) >= 5) out.push({num:a, total:b.replace(/^[A-Z]+/, '')});
  }
  return out;
}
function rankCards(names, nums) {
  const R = setRank(), sc = new Map();
  const bump = (c, v) => sc.set(c, (sc.get(c) || 0) + v), numHit = new Set();
  // top 5 species (Charizard, Charizard ex, Charizard V… count as one), plus anything close to the best
  const base = k => k.replace(/ (ex|v|vmax|vstar|gx|ex δ|lv x|break|prime|legend|star|δ|v union|tag team gx|mega ex|m ex)$/, ''), sp = new Set();
  const topNames = [...names.entries()].sort((a, b) => b[1] - a[1]).filter((x, i, a) => { const b = base(x[0]); if (x[1] < a[0][1] * 0.95 && sp.size >= 5 && !sp.has(b)) return false; sp.add(b); return true; }).slice(0, 24);
  topNames.forEach(([k, s]) => (cardIdx.byK.get(k) || []).forEach(c => bump(c, s * 3)));
  const seen = new Set();
  nums.forEach(({num, total}) => {
    const key = num + '/' + total; if (seen.has(key)) return; seen.add(key);
    cardIdx.cards.forEach(c => {
      if (c.num !== num) return;
      const off = officialOf(c.sid), tot = off != null && String(off) === total;
      if (sc.has(c)) { bump(c, tot ? 3 : 1.2); numHit.add(c); }
      else if (tot) { bump(c, 2.2); numHit.add(c); }
    });
  });
  return [...sc.entries()].map(([c, s]) => ({c, s, n:numHit.has(c)})).sort((a, b) => b.s - a.s || (R[a.c.sid] ?? 999) - (R[b.c.sid] ?? 999));
}
// attacks, abilities and HP of every card: they are printed big in the middle, so they can be read even where the picture and the number cannot
const movesP = {};
const loadMoves = lang => movesP[lang] = movesP[lang] || getJSON(`data/moves_${lang}.json`).then(d => {
  const M = d.m.map(n => { const c = norm(n).replace(/[^a-z]/g, ''); return {c, m:bits(c), ids:[]}; }), hp = new Map(), of = new Map();
  for (const s in d.s) for (const l in d.s[s]) { const id = s + '-' + l, [h, ...a] = d.s[s][l]; if (h) hp.set(id, h); of.set(id, a.slice().sort().join()); a.forEach(i => M[i].ids.push(id)); }
  return {M:M.filter(x => x.c.length >= 4), hp, of};
}).catch(e => { delete movesP[lang]; throw e; });
async function moveScores(MV, texts, on) {
  const hit = new Map(), out = new Map();
  for (const f of new Set(texts.map(t => norm(t).replace(/[^a-z]/g, '').slice(0, 60)))) {
    if (f.length < 4) continue; const fm = ~bits(f); await breathe(); on();
    for (const x of MV.M) {
      const c = x.c; if (c.length > f.length + 1 || pop(x.m & fm) > c.length * 0.17) continue;
      let v = f.includes(c) ? 1 : 0;
      if (!v && c.length >= 7) for (let L = c.length - 1; L <= c.length + 1; L++) for (let i = 0; i + L <= f.length; i++) v = Math.max(v, 1 - lev(f.substr(i, L), c) / Math.max(L, c.length));
      if (v < (c.length >= 10 ? 0.8 : 0.84)) continue;
      v *= Math.min(1, 0.3 + 0.9 * c.length / f.length); // a word somewhere in the rules text is not the name of the attack
      if (v > (hit.get(x) || 0)) hit.set(x, v);
    }
  }
  const L = [...hit.keys()];
  hit.forEach((v, x) => { if (v < 0.5 || L.some(o => o.c.length > x.c.length && o.c.includes(x.c) && hit.get(o) >= v * 0.85)) return; const w = v * Math.min(1, 1.2 - 0.25 * Math.log10(x.ids.length)); new Set(x.ids).forEach(id => out.set(id, (out.get(id) || 0) + w)); });
  return out;
}
// "Tapu Koko110", "Archaludon 180": the HP stands behind the name
function hpRead(texts, names) { const m = new Map(), K = [...names].filter(x => x[1] >= 0.7).map(x => x[0].replace(/ (gx|ex|v|vmax|vstar)$/, '').replace(/ /g, '')); texts.forEach(t => { const f = norm(t).replace(/[^a-z]/g, ''); if (!K.some(k => f.length <= k.length + 9 && pop(bits(k) & ~bits(f)) <= k.length * 0.25)) return; const x = /[a-z]{3}\D*?(\d{2,3})\D{0,3}$/i.exec(t), n = x && +x[1]; if (n >= 30 && n <= 400 && n % 10 === 0) m.set(n, (m.get(n) || 0) + 1); }); const a = [...m].sort((x, y) => y[1] - x[1])[0]; return a && (a[1] >= 2 || m.size === 1) ? a[0] : 0; }
// a small picture of a card from the database as pixels
function refPic(c) {
  const u = imgSrc(imgOf(fromIdx(c))); if (!u) return Promise.resolve(null);
  return new Promise(res => { const im = new Image(), to = setTimeout(() => res(null), 3500); im.crossOrigin = 'anonymous'; im.onerror = () => { clearTimeout(to); res(null); };
    im.onload = () => { clearTimeout(to); try { const k = mkCv(SHP_W, Math.round(SHP_W * im.naturalHeight / im.naturalWidth)), x = k.getContext('2d', {willReadFrequently:true}); x.imageSmoothingQuality = 'high'; x.fillStyle = '#888'; x.fillRect(0, 0, k.width, k.height); x.drawImage(im, 0, 0, k.width, k.height); res(cvData(k)); } catch { res(null); } };
    im.src = /pokemontcg\.io|scrydex/.test(u) ? `${WSRV}${encodeURIComponent(u)}&w=245` : u; });
}
const SHP_W = 200;
// Is the logo of the set stamped on the picture? Asked only for cards that exist in such a version (data/stamps.json: set -> number -> Cardmarket product)
let stampsP = null, scanVr = null;
const loadStamps = () => stampsP = stampsP || getJSON('data/stamps.json').catch(e => { stampsP = null; throw e; });
const flatName = t => norm(t).replace(/[^a-z]/g, '');
function hasName(t, n) { const f = flatName(t), N = n.length, lim = Math.floor(N * 0.25); if (f.length < N - lim || pop(bits(n) & ~bits(f)) > lim) return false; for (let i = 0; i + N <= Math.max(N, f.length); i++) if (lev(f.substr(i, N), n) <= lim) return true; return false; }
async function stampOf(P, src, c, texts, on) {
  const S = await loadStamps().catch(() => null), k = S && S[c.sid] && S[c.sid][c.id.slice(c.sid.length + 1)], n = flatName(setNm(c.sid)); if (!k || n.length < 8) return null; on();
  // the logo is often in two lines: then every longer word of the name has to be there
  const W = norm(setNm(c.sid)).split(' ').map(flatName).filter(w => w.length >= 5), T = [], ok = () => T.some(t => hasName(t, n)) || (W.length > 1 && W.every(w => T.some(t => hasName(t, w))));
  let hit = texts.some(t => hasName(t, n));
  for (let y = 0.4; !hit && y <= 0.5; y += 0.0115) { const r = await padRead(P, src, 0.52, y, 0.48, 0.036); on(); if (r.t && r.c > 0.5) { T.push(r.t); hit = ok(); } }
  return hit ? {k:String(k), n:VER_N['set-logo'], e:null} : null;
}
// The second look, when colours, name and number are not enough (holo in the dark, a sleeve, a shadow over the card): attacks, HP and the shapes of the drawing.
// Returns the ranked cards and the place of the card on the photo
async function deepLook({P, cv, card, exact, lang, texts, lines, promo, best, on, stage}) {
  if (exact && !(best[0] && best.some(x => x.v >= 0.7)) && !(await nameScores(lines, lang, on)).size) exact = null; // edges of something else (a toploader, a pocket of the album)
  let src = exact ? card : cv, at = !!exact, last = 0.9; const all = texts.slice(), pics = new Map(), shp = new Map(), sm = mkCv(); let k = 1;
  const small = () => { k = Math.min(1, 700 / Math.max(src.width, src.height)); sm.width = Math.round(src.width * k); sm.height = Math.round(src.height * k); const x = sm.getContext('2d', {willReadFrequently:true}); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, sm.width, sm.height); }; small();
  // how well do the shapes of these cards fit the photo? (every card once)
  const fits = async L => {
    const N = L.filter(c => !shp.has(c)); if (!N.length) return;
    stage('Porovnávám tvary na kartě…'); await Promise.all(N.map(async c => { if (!pics.has(c)) pics.set(c, await refPic(c)); })); on();
    const R = N.filter(c => pics.get(c)); if (!R.length) return;
    const S = await eyeDo('shapes', () => ({im:cvData(sm), refs:R.map(c => pics.get(c)), o:exact ? {from:1, to:0.93} : {}}), a => [a.im.d.buffer], a => Vision.shapes(a.im, a.refs, a.o)).catch(() => null); on();
    if (S) S.forEach((r, i) => shp.set(R[i], r));
  };
  const MV = await loadMoves(OCR_LANG[lang] && !CJK(lang) ? lang : 'en').catch(() => null); on();
  let names = await nameScores(lines, lang, on), nums = parseNums(all.join('\n')), M = new Map(), hp = MV ? hpRead(all, names) : 0, snm = new Map(), flat = [], text = 0;
  const inSet = sid => { // the logo of the set on a stamped promo
    if (!snm.has(sid)) { const n = norm(setNm(sid)).replace(/[^a-z]/g, ''), N = n.length, lim = Math.floor(N * 0.25); snm.set(sid, N >= 8 && flat.some(f => { if (f.length < N - lim || pop(bits(n) & ~bits(f)) > lim) return false; for (let i = 0; i + N <= Math.max(N, f.length); i++) if (lev(f.substr(i, N), n) <= lim) return true; return false; })); }
    return snm.get(sid);
  };
  const score = () => {
    const T = new Map(rankCards(names, nums).map(x => [x.c, {c:x.c, s:x.s, n:x.n}]));
    M.forEach((v, id) => { const c = cardIdx.byId.get(id); if (!c) return; let x = T.get(c); if (!x) T.set(c, x = {c, s:0, n:false}); x.s += Math.min(2.4, v) * 2; });
    new Set(promo).forEach(id => { const c = cardIdx.byId.get(id), x = c && T.get(c); if (x) { x.s += 3; x.n = true; } });
    T.forEach(x => { const h = hp && MV.hp.get(x.c.id); if (h) x.s += h === hp ? 0.8 : -0.8; if (inSet(x.c.sid)) x.s += 1.5; });
    return [...T.values()].sort((a, b) => b.s - a.s);
  };
  const full = pool => {
    const l = score(), h = new Set(l.map(x => x.c)); pool.forEach(c => { if (!h.has(c)) l.push({c, s:0, n:false}); });
    l.forEach(x => { const r = shp.get(x.c); x.f = r ? r.s : null; x.s += r ? Math.max(-1, Math.min(4.2, (r.s - 0.5) * 12)) : -0.5; }); return l.sort((a, b) => b.s - a.s);
  };
  const cutOut = r => { const [x, y, w, h] = r.r.map(v => v / k), c = mkCv(Math.round(w), Math.round(h)); c.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, c.width, c.height); return c; };
  // the name is known and only one of its cards has these shapes: done
  let quick = null, tried = ''; const known = () => { const e = [...names].sort((a, b) => b[1] - a[1])[0]; return e && e[1] >= 0.85 ? e[0] : ''; };
  const byShape = async () => {
    const key = known(); if (!key || key === tried) return; tried = key;
    let L = score(); const t = L[0] ? L[0].s : 0; L = L.filter(x => x.s >= t - 1.7); if (L.length > 40 && hp) L = L.filter(x => MV.hp.get(x.c.id) === hp); text = t; if (!L.length || L.length > 40) return;
    const fit = async () => { await fits(L.map(x => x.c)); return L.map(x => [x.c, (shp.get(x.c) || {s:0}).s]).sort((a, b) => b[1] - a[1]); }; let F = await fit();
    // right name, wrong edges (the toploader around the card): look for the card on the whole photo
    if (exact && F[0][1] < 0.6 && L.some(x => pics.get(x.c))) { const old = new Map(shp); shp.clear(); src = cv; exact = null; small(); const G = await fit(); if (G[0][1] >= Math.max(0.6, F[0][1] + 0.05)) { F = G; at = false; } else { exact = card; src = card; small(); shp.clear(); old.forEach((v, c) => shp.set(c, v)); } }
    if (F[0][1] >= 0.66 && (!F[1] || F[0][1] - F[1][1] >= 0.08) && !L.some(x => !pics.get(x.c))) { quick = full([]); const i = quick.findIndex(x => x.c === F[0][0]); quick.unshift(quick.splice(i, 1)[0]); quick[0].s = Math.max(quick[0].s, 6, (quick[1] ? quick[1].s : 0) + 1.5); }
    else if (F[0][1] >= 0.6) { // several prints with the same drawing: read only inside the card; when their attacks are the same too, only the logo of the set can tell
      if (!at) { src = cutOut(shp.get(F[0][0])); at = true; }
      const mv = c => MV && MV.of.get(c.id), same = F.filter(x => x[1] >= F[0][1] - 0.08); if (mv(F[0][0]) && same.every(x => mv(x[0]) === mv(F[0][0]))) last = 0.66;
    }
  };
  await byShape();
  if (!quick && !at) { // where is the card? The whole photo from the top, until a name comes that fits
    stage('Hledám text na fotce…'); const hb = Math.min(cv.height, cv.width * 1.397) * 0.86 / cv.height; let n = 0;
    for (let y = 0; y + 0.05 * hb <= 1 && !at && !quick; y += 0.026 * hb) {
      const r = await padRead(P, src, 0, y, 1, 0.052 * hb); on(); if (!r.t || r.c <= 0.55 || r.t.length < 4) continue;
      all.push(r.t); lines.push({t:r.t, w:Math.min(1, r.c)}); n++;
      (await nameScores([lines[lines.length - 1]], lang, on)).forEach((v, k) => { if (v > (names.get(k) || 0)) names.set(k, v); }); hp = MV ? hpRead(all, names) : 0; await byShape();
      if (MV && n >= 5) { n = 0; const m = await moveScores(MV, all, on); if ([...m].some(([id, v]) => { const c = v >= 1.75 && cardIdx.byId.get(id); return c && (names.get(c.k) || 0) >= 0.8; })) break; }
    }
  }
  if (!quick) {
    if (at) { stage('Čtu útoky na kartě…'); let n = 0;
      const logo = last < 0.9; // the logo of the set is stamped in the bottom right corner of the picture
      for (let y = logo ? 0.4 : 0.44; y <= (logo ? 0.5 : last - 0.05); y += logo ? 0.0115 : 0.0175) {
        const r = await padRead(P, src, logo ? 0.52 : 0.02, y, logo ? 0.48 : 0.96, logo ? 0.036 : 0.052); on(); if (!r.t || r.c <= 0.55 || r.t.length < 4) continue; all.push(r.t); n++;
        if (MV && !logo && n >= 4) { n = 0; const m = await moveScores(MV, all, on); if ([...m].some(([id, v]) => { const c = v >= 1.75 && cardIdx.byId.get(id); return c && (names.get(c.k) || 0) >= 0.8; })) break; } // the name and two attacks of the same card are enough
      } }
    names = await nameScores(lines, lang, on); if (MV) { M = await moveScores(MV, all, on); hp = hpRead(all, names); } flat = all.map(t => norm(t).replace(/[^a-z]/g, '')); snm.clear(); nums = parseNums(all.join('\n'));
    const L = score(), pool = new Set(); text = L[0] ? L[0].s : 0;
    if (text >= 2.2) L.filter(x => x.s >= text - 2.5).slice(0, 18).forEach(x => pool.add(x.c));
    if (![...pool].some(c => (shp.get(c) || {s:0}).s >= 0.6)) best.filter(x => x.v != null).sort((a, b) => b.v - a.v).slice(0, text >= 4 ? 4 : 14).forEach(x => pool.add(x.c));
    await fits([...pool]); best = full(pool); quick = best;
  }
  best = quick; let cut = null; const r = best[0] && shp.get(best[0].c);
  if (!exact && r && r.s >= 0.6) { // now it is known where the card lies: cut it out and look for its number
    cut = cutOut(r);
    if (best[1] && best[1].s > best[0].s - 1.2) {
      const p0 = promo.length, n0 = nums.length; for (const x0 of [0.02, 0.5]) for (const yy of [0.92, 0.935, 0.905]) { const t = await padRead(P, cut, x0, yy, 0.42, 0.036); on(); if (!t.t || t.c < 0.5 || !/\d/.test(t.t)) continue; all.push(t.t); promo.push(...promoIds(t.t)); }
      nums = parseNums(all.join('\n')); if (promo.length > p0 || nums.length > n0) best = full([]);
    }
  }
  texts.splice(0, texts.length, ...all);
  return {best, names, nums, cut, text, hp, moves:M.size};
}
// find the card in a free photo: pixels that differ from the background around the edges
async function findCard(cv) {
  const k = 360 / Math.max(cv.width, cv.height), w = Math.round(cv.width * k), h = Math.round(cv.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', {willReadFrequently:true}); x.drawImage(cv, 0, 0, w, h);
  const p = x.getImageData(0, 0, w, h).data, px = (i, j) => (j * w + i) * 4;
  const b = Math.max(2, Math.round(Math.min(w, h) * 0.03)), samp = [];
  for (let t = 0; t < 40; t++) {
    const f = t / 40, pts = [[f * (w - 1), b / 2], [f * (w - 1), h - 1 - b / 2], [b / 2, f * (h - 1)], [w - 1 - b / 2, f * (h - 1)]];
    pts.forEach(([i, j]) => { const q = px(i | 0, j | 0); samp.push([p[q], p[q + 1], p[q + 2]]); });
  }
  const dist = (q, s) => Math.hypot(p[q] - s[0], p[q + 1] - s[1], p[q + 2] - s[2]);
  const fg = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) { await breathe(); for (let i = 0; i < w; i++) { const q = px(i, j); let m = 1e9; for (const s of samp) { const d = dist(q, s); if (d < m) { m = d; if (m < 34) break; } } fg[j * w + i] = m >= 34 ? 1 : 0; } }
  // longest stretch of rows/columns that are mostly card, small gaps allowed (silver borders look like the table)
  const run = (cnt, n) => { const mx = Math.max(...cnt), th = mx * 0.3, gap = Math.round(n * 0.04); let best = [0, -1], st = -1, last = -1; for (let i = 0; i <= n; i++) { if (i < n && cnt[i] >= th) { if (st < 0) st = i; last = i; } else if (st >= 0 && (i === n || i - last > gap)) { if (last + 1 - st > best[1] - best[0]) best = [st, last + 1]; st = -1; } } return best; };
  const rows = new Array(h).fill(0), cols = new Array(w).fill(0);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (fg[j * w + i]) { rows[j]++; cols[i]++; }
  let [y0, y1] = run(rows, h), [x0, x1] = run(cols, w);
  let bw = x1 - x0, bh = y1 - y0; const ar = bh / bw;
  if (bw < w * 0.25 || bh < h * 0.25 || ar < 1.15 || ar > 1.65 || (bw > w * 0.97 && bh > h * 0.97)) return null;
  // borders that blended in got trimmed – grow back to a card's 63:88 shape
  if (ar < 1.397) { const nh = bw * 1.397, d = (nh - bh) / 2; y0 = Math.max(0, y0 - d); y1 = Math.min(h, y1 + d); }
  else { const nw = bh / 1.397, d = (nw - bw) / 2; x0 = Math.max(0, x0 - d); x1 = Math.min(w, x1 + d); }
  bw = x1 - x0; bh = y1 - y0;
  const out = document.createElement('canvas'), sx = x0 / k, sy = y0 / k, sw = bw / k, sh = bh / k;
  out.width = Math.round(sw); out.height = Math.round(sh);
  out.getContext('2d').drawImage(cv, sx, sy, sw, sh, 0, 0, out.width, out.height);
  out._r = [sx, sy, sw, sh];
  return out;
}
// tiny colour thumbnail of the artwork, normalised – compares a photo with database pictures
let adA = null, adS = null; // reused: hundreds of pictures are compared in one scan
function artDesc(src, R) {
  const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, [X, Y, w, h] = R || [0, 0, W, H];
  if (!adA) { adA = mkCv(48, 36); adS = mkCv(16, 12); }
  const a = adA, ax = a.getContext('2d', {willReadFrequently:true}); ax.imageSmoothingQuality = 'high'; ax.clearRect(0, 0, 48, 36);
  ax.drawImage(src, X + w * 0.08, Y + h * 0.1, w * 0.84, h * 0.45, 0, 0, 48, 36);
  const s = adS, sx = s.getContext('2d', {willReadFrequently:true}); sx.imageSmoothingQuality = 'high'; sx.clearRect(0, 0, 16, 12); sx.drawImage(a, 0, 0, 16, 12);
  const d = sx.getImageData(0, 0, 16, 12).data, v = new Float32Array(16 * 12 * 3);
  for (let i = 0, j = 0; i < d.length; i += 4) { v[j++] = d[i]; v[j++] = d[i + 1]; v[j++] = d[i + 2]; }
  // cells burnt out by a flash reflection say nothing about the picture
  let mask = null; for (let i = 0; i < v.length; i += 3) if (v[i] > 236 && v[i + 1] > 236 && v[i + 2] > 228) { mask = mask || new Uint8Array(v.length); mask[i] = mask[i + 1] = mask[i + 2] = 1; }
  if (mask && mask.reduce((x, y) => x + y) > v.length * 0.35) mask = null; // a white card, not glare
  let m = 0; v.forEach(x => m += x); m /= v.length; let sd = 0; v.forEach(x => sd += (x - m) ** 2); sd = Math.sqrt(sd / v.length) || 1;
  for (let i = 0; i < v.length; i++) v[i] = (v[i] - m) / sd;
  if (mask) v.mask = mask;
  return v;
}
const corrM = (a, b, M, o = 0) => { let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (let i = 0; i < a.length; i++) if (!M[i]) { const p = a[i], q = b[o + i]; n++; x += p; y += q; xx += p * p; yy += q * q; xy += p * q; } return (n * xy - x * y) / (Math.sqrt((n * xx - x * x) * (n * yy - y * y)) || 1); };
const corr = (a, b) => { if (a.mask) return corrM(a, b, a.mask); let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / a.length; };
const descCache = new Map();
function imgDesc(c) {
  if (descCache.has(c.id)) return descCache.get(c.id);
  const url = imgSrc(imgOf(fromIdx(c)));
  const pr = !url || /pokemontcg\.io/.test(url) ? Promise.resolve(null) : new Promise(res => {
    const im = new Image(); im.crossOrigin = 'anonymous'; const to = setTimeout(() => res(null), 8000);
    im.onload = () => { clearTimeout(to); try { res(artDesc(im)); } catch { res(null); } };
    im.onerror = () => { clearTimeout(to); res(null); };
    im.src = url;
  });
  descCache.set(c.id, pr); return pr;
}
// where exactly is the card? Try the detected box and card-shaped boxes of several sizes/offsets (sleeves, toploaders,
// margins of the on-screen frame) and keep the one whose artwork looks most like a real card in the visual index
async function pickCrop(cv, det, detRect, cropped, vis, on) {
  const W = cv.width, H = cv.height, rects = [];
  const fit = (bx, by, bw, bh) => { const w = Math.min(bw, bh / 1.397), h = w * 1.397; return [bx + (bw - w) / 2, by + (bh - h) / 2, w, h]; };
  const bases = [];
  if (detRect) bases.push(detRect);
  bases.push(fit(0, 0, W, H));
  bases.forEach(([bx, by, bw, bh], bi) => {
    for (const sc of bi === 0 && detRect ? [1.06, 1, 0.95, 0.9] : [1, 0.95, 0.9, 0.85, 0.8, 0.74, 0.66, 0.58])
      for (const dx of [-0.035, 0, 0.035]) for (const dy of [-0.025, 0, 0.025]) {
        const w = bw * sc, h = bh * sc, x = bx + (bw - w) / 2 + dx * bw, y = by + (bh - h) / 2 + dy * bh;
        if (x < -w * 0.02 || y < -h * 0.02 || x + w > W + w * 0.02 || y + h > H + h * 0.02) continue;
        rects.push({r:[Math.max(0, x), Math.max(0, y), Math.min(w, W - Math.max(0, x)), Math.min(h, H - Math.max(0, y))], p:bi === 0 && detRect && sc === 1 && !dx && !dy ? 0.02 : 0, c:!dx && !dy});
      }
  });
  // score on a small copy (fast)
  const k = Math.min(1, 700 / Math.max(W, H)), sm = document.createElement('canvas'); sm.width = Math.round(W * k); sm.height = Math.round(H * k);
  sm.getContext('2d', {willReadFrequently:true}).drawImage(cv, 0, 0, sm.width, sm.height);
  let best = null; const pool = new Set();
  // centred boxes against the whole index, the shifted ones only against the cards that came up
  for (const mid of [true, false]) { const only = mid ? null : [...pool]; for (const {r, p, c} of rects) if (c === mid) {
    await breathe(); on();
    const T = visTop(vis, artDesc(sm, r.map(v => v * k)), mid ? 40 : 1, only), t = T[0], s = t ? t.s + p : 0; if (mid) T.forEach(x => pool.add(x.i));
    if (!best || s > best.s) best = {r, s, id:t && t.id};
  } }
  if (!best) return null;
  const [x, y, w, h] = best.r, out = document.createElement('canvas'); out.width = Math.round(w); out.height = Math.round(h);
  out.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, out.width, out.height);
  return {c:out, s:best.s};
}
const thumbOf = src => { const k = Math.min(1, 300 / src.width), c = mkCv(Math.round(src.width * k), Math.round(src.height * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); };
// a running scan can be stopped any time: closing the window, a new photo
let scanRun = 0, scanNone = false, scanAutoL = false; // scanAutoL = the language was read from this card, the chosen one stays for the next
function scanStop() { scanRun++; scanBusy = false; ocrLog = null; }
async function scanCanvas(cv, cropped, quad) {
  scanStop(); scanCn = scanVr = null; scanSure = scanNone = false; if (scanAutoL) { scanLang = ownLang; scanAutoL = false; } const run = scanRun, on = () => { if (run !== scanRun || !$('scanOut')) throw new Error('stop'); }; scanBusy = true; camRest(); scanFound = false; scanArgs = [cv, cropped, quad]; const weak = liveWeak, auto = liveAuto; liveWeak = liveAuto = false; if (lvC) { lvC.state = 'busy'; liveOutline(null, null); liveSay(lvC, 'Mám ji, hledám kartu…', 'lock', true); }
  let slow = null;
  // taken without clear edges and neither the picture nor the text says "card": it was only a table, no need for a message
  const table = (N, U) => { if (!weak || U.length || [...N.values()].some(v => v >= 0.75)) return false; scanNone = true; const o = $('scanOut'); if (o) o.innerHTML = ''; return true; };
  try {
  { const o = $('scanOut'); if (o) o.innerHTML = '<div class="load"><span class="spin"></span>Hledám kartu na fotce…</div>'; }
  await sleep(30); on();
  // exact: all four edges found, the card is straightened (sleeve, table and perspective are gone)
  const ex0 = await cardFromPhoto(cv, cropped, quad), exact = ex0 && !ex0.full ? ex0 : null; on(); // full = the photo may be the card itself, or a card on a plain table: the picture index decides below
   const det = exact ? exact.cv : await findCard(cv); on(); const detOk = !!exact || (det && (!cropped || det.width >= cv.width * 0.6));
  let card = detOk ? det : cropped ? cv : ex0 ? ex0.cv : null, src = card || cv; scanShot = cv;
  let thumb = thumbOf(src);
  const stage = t => { const o = $('scanOut'); if (o) o.innerHTML = `<div class="scanst"><img src="${thumb}" alt=""><div><span class="spin"></span><b>${t}</b><div class="pbar"><i id="ocrP"></i></div></div></div>`; };
  stage('Připravuji čtení karty…');
  ocrLog = m => { const b = $('ocrP'); if (b && m && typeof m.progress === 'number') b.style.width = Math.round(m.progress * 100) + '%'; if (m && /loading|initializ/i.test(m.status || '') && $('scanOut')) { const s = $('scanOut').querySelector('b'); if (s && m.progress < 1) s.textContent = `Stahuji čtení textu${scanLang !== 'en' ? ' pro ' + langOf(scanLang).n.toLowerCase() : ''} (jen poprvé, ${CJK(scanLang) ? '~10' : '~4'} MB)…`; } };
    let lang = scanLang; const asian = CJK(lang);
    stage(`Připravuji čtení${asian ? ' pro ' + ({ja:'japonštinu', zh:'čínštinu', ko:'korejštinu'})[lang] : ' textu'} (poprvé se stahuje)…`);
    slow = setTimeout(() => { const b = run === scanRun && $('scanOut') && $('scanOut').querySelector('.scanst b'); if (b && /poprvé/.test(b.textContent)) b.textContent = 'Pořád stahuji čtení textu, máš pomalejší internet…'; }, 9000);
    const P = await loadPaddle(lang).catch(() => null); on();
    const [w, , , vis] = await Promise.all([P ? null : loadOCR(lang), loadIndex(), loadNames().catch(() => null), (asian ? loadVisA(lang) : loadVis('en')).catch(() => null), asian ? loadAsia(lang) : null]); clearTimeout(slow); on();
    if (vis && !exact) {
      stage('Hledám kartu na fotce…');
      const p = await pickCrop(cv, det, detOk ? det._r : null, cropped || !det, vis, on); on();
      if (p && (p.s >= 0.45 || !card)) { card = src = p.c; thumb = thumbOf(src); }
    }
    // the picture fits nothing: maybe the cut is wrong, try it exactly where the camera saw the edges
    if (vis && card && quad) {
      const fit = c => (visTop(vis, artDesc(c), 1)[0] || {s:0}).s, s0 = fit(card);
      if (s0 < 0.88) { const a = await cardFromPhoto(cv, cropped, quad, true); on(); if (a && fit(a.cv) > s0 + 0.08) { card = src = a.cv; thumb = thumbOf(src); } }
    }
    stage('Čtu jméno a číslo karty…');
    const lines = [], texts = [], promo = [], lone = []; let quick = null, quickName = '';
    const stamped = async x => { if (!P || !x || !x.c) return; const v = await stampOf(P, src, x.c, texts, on).catch(e => { if (e.message === 'stop') throw e; return null; }); if (v) scanVr = {id:x.c.id, vr:v}; };
    const read = async (c, psm, wt) => {
      await w.setParameters({tessedit_pageseg_mode:String(psm), preserve_interword_spaces:asian ? '1' : '0'});
      const {data} = await w.recognize(c); on();
      texts.push(data.text || '');
      (data.text || '').split('\n').map(s => s.trim()).filter(s => s.length > 2).forEach((t, i) => lines.push({t, w:wt(i)}));
    };
    if (card && P) {
      // two independent proofs are enough: the picture looks like a card of the index and its number (or its unmistakable name) was read. Then the rest is not read at all
      const V = vis ? visTop(vis, artDesc(card), asian ? 40 : 12).map(({id, s}) => ({c:(asian ? AX(lang) : cardIdx).byId.get(id), v:s})).filter(x => x.c && !x.c.x) : [], near = V.filter(x => x.v >= 0.7 && x.v >= V[0].v - 0.15);
      const offOf = c => String(asian ? c.s && c.s.off : officialOf(c.sid)), win = x => { quick = [x, ...V.filter(y => y !== x)]; return true; };
      const byNum = () => {
        if (!near.length) return false;
        const id = !asian && near.find(x => promo.includes(x.c.id)); if (id) return win(id);
        const N = parseNums(texts.join('\n')), m = near.filter(x => N.some(n => n.num === x.c.num)); // the same picture and number in two sets: not that easy
        const f = m.filter(x => N.some(n => n.num === x.c.num && n.total === offOf(x.c)));
        return f.length === 1 && (m.length === 1 || asian) ? win(f[0]) : false; // Asian sets have their own totals, the number with the total is enough
      };
      const byName = t => {
        const a = near[0], k = a && !asian ? a.c.k.replace(/ /g, '') : ''; if (k.length < 5 || a.v < 0.78 || (V[1] && V[1].v > a.v - 0.12)) return false;
        const f = kk(t).replace(/ /g, ''); if (/evolvesfrom/.test(f) || !f.includes(k)) return false;
        quickName = a.c.k; return win(a);
      };
      // mainland China print: other number and set, but the picture and the name are the same; which reprint it was doesn't matter
      const cnHas = (n, tot) => near.some(x => x.c.num === n && offOf(x.c) === tot);
      const byCn = t => {
        const a = near[0]; if (lang !== 'zh' || !a || a.v < 0.85) return false;
        const cn = cnRead(texts, cnHas), k = coreOf(cnName(a.c), 'zh'); if (!cn || k.length < 2 || !coreOf(t, 'zh').includes(k) || V.some(x => x.c.core !== a.c.core && x.v > a.v - 0.08)) return false;
        scanCn = cn; const same = near.filter(x => x.c.core === a.c.core && x.v > a.v - 0.04); return win(same.find(x => (cn.sets || []).some(s => s.src.includes(x.c.sid))) || a);
      };
      // name: strips across the top of the card (the crop may be a bit off), number: strips at the bottom
      const strips = async (cc, q) => {
        const Y = []; for (let y = exact ? 0.9 : 0.84; y <= (exact ? 0.96 : 0.975); y += 0.0125) Y.push(y); Y.sort((a, b) => Math.abs(a - 0.925) - Math.abs(b - 0.925));
        // new cards have the number on the left, old ones on the right: the likelier side first
        const old = V[0] && !asian && !/^(sv|me|swsh|30th)/.test(V[0].c.sid || ''), blind = !exact && !asian && !(V[0] && V[0].v >= 0.8), sides = asian ? [[0, 0.7, 0.04]] : blind ? [] : [[0.02, 0.4, 0.035], [0.5, 0.48, 0.035]]; if (old) sides.reverse(); // blind: neither edges nor a picture that fits, the number will be read when the place of the card is known
        for (const [x0, ww, hh] of sides) for (const y of Y) {
          const r = await padRead(P, cc, x0, y, ww, hh); on();
          if (!r.t || r.c < 0.5 || !/\d/.test(r.t)) continue;
          // "104103" → 104/103; "120/013/172" (damage + number) → both readings, the set total decides
          const t1 = r.t.replace(/(?<!\d)(\d{3})(\d{3})(?!\d)/, '$1/$2'), ms = [...t1.matchAll(/(?=(?<!\d)(\d{1,3})\/(\d{2,3})(?!\d))/g)].map(m => m[1] + '/' + m[2]);
          // "sv8 005/187" read as one word "v8005/187": the number has three digits
          if (asian) { const m = /\d(\d{3})\/(\d{3})/.exec(r.t); if (m) ms.splice(0, ms.length, m[1] + '/' + m[2]); }
          texts.push(...(ms.length ? ms : [t1])); if (asian && ms.length) texts.push(r.t);
          if (!asian) { promo.push(...promoIds(t1)); const m = !ms.length && x0 < 0.1 && /(?:^|\D)(\d{3})\D*$/.exec(t1); if (m) lone.push(m[1]); }
          if (q && byNum()) return; if (q && lang === 'zh') { const cn = cnRead(texts, cnHas); if (cn && cn.l && cn.n >= 2) break; }
        }
        for (let y = exact ? 0.012 : 0; y <= (exact ? 0.075 : 0.15); y += blind ? 0.022 : 0.0125) for (const [x0, ww] of blind ? [[0.02, 0.96]] : [[0.02, 0.96], [0.12, 0.62]]) {
          const r = await padRead(P, cc, x0, y, ww, 0.055); on();
          if (r.t && r.c > 0.5) { texts.push(r.t); lines.push({t:r.t, w:Math.min(1, r.c)}); if (q && (byName(r.t) || byCn(r.t))) return; }
        }
      };
      await strips(card, true);
      // nothing readable: the box was probably only the artwork – try the whole photo as the card
      if (!quick && asian && card !== cv && !(V[0] && V[0].v >= 0.75) && !(await nameScores(lines, lang, on)).size) {
        const W = cv.width, H = cv.height, w2 = Math.min(W, H / 1.397), h2 = w2 * 1.397, c2 = document.createElement('canvas');
        c2.width = Math.round(w2); c2.height = Math.round(h2); c2.getContext('2d').drawImage(cv, (W - w2) / 2, (H - h2) / 2, w2, h2, 0, 0, c2.width, c2.height);
        const n0 = texts.length; await strips(c2);
        if ((await nameScores(lines, lang, on)).size) { card = src = c2; thumb = thumbOf(src); } else texts.length = n0;
      }
    } else if (card && asian) {
      // name bar: wide and tight crops, Asian scripts need a bigger picture
      await read(region(card, 0.02, 0.015, 0.8, 0.13, 1400), 6, () => 0.85);
      await read(region(card, 0.15, 0.025, 0.6, 0.09, 1400), 7, () => 1);
      if (rankCards(await nameScores(lines, lang, on), []).length < 1) await read(region(card, 0.15, 0.025, 0.6, 0.09, 1400), 6, () => 0.95);
      if (asian) {
        // Japanese (and Korean/Chinese) cards have their own numbering – read it for the Japanese index
        await w.setParameters({tessedit_char_whitelist:'0123456789/'});
        // dark digits on a light strip, bottom left ("086/100")
        for (const [x0, y0, ww, hh, sz, inv] of [[0.08, 0.94, 0.3, 0.045, 800, false], [0.03, 0.932, 0.42, 0.058, 900, false], [0, 0.895, 0.5, 0.1, 1300, true]]) {
          await read(region(card, x0, y0, ww, hh, sz, inv), 7, () => 0.3);
          if (parseNums(texts.join('\n')).length) break;
        }
        await w.setParameters({tessedit_char_whitelist:''});
      }
    } else if (card) {
      await read(region(card, 0.02, 0.015, 0.8, 0.13, 900), 6, () => 1);
      // collector number: bottom corners, big, light-on-dark flipped, only number characters
      await w.setParameters({tessedit_char_whitelist:'0123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZ'});
      for (const [x0, y0] of [[0, 0.895], [0.5, 0.895], [0, 0.875]]) {
        await read(region(card, x0, y0, 0.5, 0.1, 1300, true), 6, () => 0.3);
        if (parseNums(texts.join('\n')).length) break;
      }
      await w.setParameters({tessedit_char_whitelist:''});
      if (!parseNums(texts.join('\n')).length) await read(region(card, 0, 0.86, 1, 0.14, 1500), 11, () => 0.6);
    }
    // Asian prints are numbered differently from the English ones – the number would mislead
    // (promos have no total: "MEP 101" – a lone number only supports a name that was read)
    const numsOf = () => { if (asian) return []; const n = parseNums(texts.join('\n')); return n.length ? n : [...new Set(lone)].map(x => ({num:numKey(x), total:null})); };
    const promoUp = l => { const want = new Set(promo); want.forEach(id => { const c = cardIdx.byId.get(id); if (!c) return; let x = l.find(y => y.c === c); if (!x) l.push(x = {c, s:0}); x.s += x.s > 1.5 ? 4.5 : 2; x.n = true; }); return want.size ? l.sort((a, b) => b.s - a.s) : l; };
    // German, French… card while another language is chosen: read it from the card, so the name and the price are right
    const findLang = async () => {
      if (asian || !P) return; stage('Zjišťuji jazyk karty…'); const l = await cardLang(P, card, texts, on); if (location.hostname === 'localhost') window.__lastLang = l;
      if (!l || l === lang) return; lang = scanLang = l; scanAutoL = l !== ownLang; const e = $('scanLang'); if (e) e.value = l; if (l !== 'en') await Promise.race([loadLocal(l).catch(() => null), sleep(2500)]); on();
    };
    const locReady = async c => { if (EU(lang) && c) await Promise.race([locSet(lang, c.sid).catch(() => null), sleep(2000)]); on(); };
    await findLang();
    if (quick) {
      const L = quick.map((x, i) => ({c:x.c, v:x.v, n:!i, s:i ? Math.max(0, x.v) * 2 : 9}));
      if (location.hostname === 'localhost') window.__lastScan = {fast:true, texts, cropped:true, lang, names:[], best:L.slice(0, 5).map(x => [x.c.id, x.s, +x.v.toFixed(2)])};
      if (!asian) { await stamped(L[0]); await locReady(L[0].c); }
      scanFound = true; if (asian) scanResultAsia(thumb, L, lang); else scanResult(thumb, L, new Map(quickName ? [[quickName, 1]] : []), numsOf());
      return;
    }
    let names = await nameScores(lines, lang, on), nums = numsOf();
    let best = promoUp(rankCards(names, nums));
    if (P && !card) {
      stage('Čtu celou kartu…');
      for (let y = 0; y < 0.98; y += 0.03) { const r = await padRead(P, src, 0, y, 1, 0.06); on(); if (r.t && r.c > 0.6) { texts.push(r.t); lines.push({t:r.t, w:Math.min(0.9, r.c)}); } }
      names = await nameScores(lines, lang, on); best = rankCards(names, nums);
    } else if (!P && (!card || !best.length || best[0].s < 2.6)) {
      stage('Čtu celou kartu…');
      const k = Math.min(1, 1600 / Math.max(src.width, src.height));
      await read(region(src, 0, 0, 1, 1, src.width * k), 11, i => Math.max(0.55, 0.95 - i * 0.03));
      names = await nameScores(lines, lang, on); nums = numsOf();
      best = rankCards(names, nums);
    }
    // Japanese / Korean / Chinese card: answer with that print itself – never with the English one
    if (asian) {
      stage(`Hledám ${ASIA_ACC[lang]} kartu…`);
      const X = AX(lang), me = card ? artDesc(card) : null, jn = parseNums(texts.join('\n'));
      const cv0 = lang === 'zh' && me && vis ? visTop(vis, me, 12) : []; scanCn = lang === 'zh' ? cnRead(texts, (n, tot) => cv0.some(({id, s}) => { const c = X.byId.get(id); return s >= 0.6 && c && c.num === n && String(c.s.off) === tot; })) : null;
      let jb = rankAsia(X, names, scanCn ? [] : jn, texts.join(' '), texts); // a mainland number says nothing about our cards
      const have = new Map(jb.map(x => [x.c, x])), vtop = [], vs = me && vis ? visAll(vis, me) : null;
      // the picture alone: closest artworks among all cards of the language (works even when the name is unreadable)
      if (vs) vs.top.forEach(id => { const c = X.byId.get(id); let x = have.get(c); if (!x) { x = {c, s:c.x ? -0.5 : 0, n:false}; have.set(c, x); jb.push(x); } vtop.push(x); });
      if (vs) {
        // same name and number unknown: even a weak picture match should decide
        const add = (x, v) => { const old = x.v == null ? (x.p || 0) : x.p; x.p = v == null ? -0.3 : Math.max(-0.6, (v - 0.3) * 6); x.s += x.p - old; x.v = v; };
        jb.forEach(x => add(x, vs.of(x.c.id)));
        jb.sort((a, b) => b.s - a.s);
        // close race: compare the real pictures of the best few in finer detail
        if (jb[1] && jb[0].s - jb[1].s < 1.2 && !(scanCn && jb[0].v >= 0.9 && jb[0].c.core === jb[1].c.core)) {
          stage(`Porovnávám obrázek s ${({ja:'japonskými', ko:'korejskými', zh:'čínskými'})[lang]} kartami…`);
          const pool = jb.slice(0, 14).filter(x => x.c.img), ds = await Promise.all(pool.map(x => Promise.race([urlDesc('ja:' + x.c.id + (x.c.img || ''), x.c.img), sleep(2500).then(() => null)]))); on(); // a slow picture server must not hold up the answer
          pool.forEach((x, i) => { if (ds[i]) add(x, corr(me, ds[i])); });
          jb.sort((a, b) => b.s - a.s);
        }
      }
      if (scanCn && jb[0]) { const a = jb[0], i = jb.findIndex(x => x.c.core === a.c.core && x.v > (a.v || 0) - 0.04 && (scanCn.sets || []).some(s => s.src.includes(x.c.sid))); if (i > 0) jb.unshift(jb.splice(i, 1)[0]); }
      if (location.hostname === 'localhost') window.__lastScan = {texts, cropped:!!card, lang, names:[...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), best:jb.slice(0, 5).map(x => [x.c.id, x.c.n, +x.s.toFixed(2), x.v != null ? +x.v.toFixed(2) : null])};
      const top = jb[0], oth = top && jb.find(x => x.c.core !== top.c.core);
      // nothing legible supports it: the picture has to stand out (any blurred photo is ~0.8 similar to something)
      const sure = top && (top.s - (top.p || 0) >= 0.5 || (top.v || 0) >= 0.9 || (top.v || 0) - (oth && oth.v || 0) >= 0.06);
      scanFound = !!top && !!sure && top.s >= (weak ? 4 : 1.5);
      if (scanFound) scanResultAsia(thumb, jb, lang); else if (!table(names, jn)) scanMiss(thumb, lang, names, jn);
      return;
    }
    // the picture decides between versions with the same name (30 Charizards…)
    const vtopE = new Map();
    if (card && vis && !asian) {
      const have = new Map(best.map(x => [x.c, x]));
      visTop(vis, artDesc(card), 40).forEach(({id, s}) => { const c = cardIdx.byId.get(id); if (!c) return; let x = have.get(c); if (!x) { x = {c, s:0, n:false}; have.set(c, x); best.push(x); } vtopE.set(x, s); });
    }
    if (card && best.length > 1) {
      stage('Porovnávám obrázek s databází…');
      const me = artDesc(card), pool = [], inP = new Set(), per = {};
      const addP = x => { if (pool.length < (asian ? 160 : 150) && !inP.has(x)) { inP.add(x); pool.push(x); } };
      best.filter(x => x.n).forEach(addP);
      vtopE.forEach((s, x) => addP(x));
      const g0 = best[0].c.k;
      best.forEach(x => { per[x.c.k] = (per[x.c.k] || 0) + 1; if (per[x.c.k] <= (x.c.k === g0 ? 45 : asian ? 30 : 18)) addP(x); });
      const vs = vis ? visAll(vis, me) : null, pre = new Map(pool.map(x => [x, vs ? vs.of(x.c.id) : null])), gain = v => v == null ? 0 : Math.max(-0.6, (v - 0.35) * 6);
      const rs = x => x.s + gain(pre.get(x)), order = pool.slice().sort((a, b) => rs(b) - rs(a)), clear = order[1] && rs(order[0]) >= 7 && rs(order[0]) - rs(order[1]) >= 2; // decided already: no pictures to download
      const near = new Set(clear ? [] : order.filter((x, i) => i < 24 || (pre.get(x) == null && i < 60)));
      const ds = await Promise.all(pool.map(x => near.has(x) ? Promise.race([imgDesc(x.c), sleep(5000).then(() => null)]) : null)); on();
      // pictures we cannot load in the browser (CORS) still have their fingerprint from the index
      pool.forEach((x, i) => { x.v = ds[i] ? corr(me, ds[i]) : pre.get(x) != null ? pre.get(x) - 0.05 : vtopE.has(x) ? vtopE.get(x) - 0.05 : null; x.s += x.v != null ? Math.max(-0.6, (x.v - 0.3) * 6) : 0; });
      best = pool.sort((a, b) => b.s - a.s).concat(best.filter(x => !inP.has(x)));
    }
    // not sure: read the attacks and compare the shapes. Skipped when the picture and the name already agree (then it is only about which of the equal prints it is)
    const clear = best[0] && best[0].s >= 5 && (!best[1] || best[1].s < best[0].s - 1.2), agree = best[0] && best[0].v >= 0.82 && (names.get(best[0].c.k) || 0) >= 0.8; let deep = null;
    if (P && !clear && !agree) {
      deep = await deepLook({P, cv, card, exact, lang, texts, lines, promo, best, on, stage});
      if (deep.best[0] && (deep.text >= 2.2 || deep.best[0].f >= 0.62)) { best = deep.best; names = deep.names; nums = deep.nums.length ? deep.nums : nums; if (deep.cut) { card = src = deep.cut; thumb = thumbOf(src); } } else deep = null;
    }
    if (location.hostname === 'localhost') window.__lastScan = {deep:deep && {text:deep.text, hp:deep.hp, moves:deep.moves, f:best.slice(0, 5).map(x => x.f && +x.f.toFixed(3))}, texts, cropped:!!card, names:[...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), best:best.slice(0, 5).map(x => [x.c.id, +x.s.toFixed(2), x.v != null ? +x.v.toFixed(2) : null])};
    if (weak && best[0] && best[0].s < 4) best = [];
    // taken by itself, nothing legible, and several different cards fit equally well: a plain surface, not a card (a wooden table looks like a gold card)
    if (auto && !(deep && (deep.text >= 4 || best[0].f >= 0.68)) && best[0] && !nums.length && ![...names.values()].some(v => v >= 0.75)) { const x = best.find(y => y.c.k !== best[0].c.k && y.v != null); if (best[0].v == null || (x && best[0].v - x.v < 0.08)) best = []; }
    scanFound = !!best[0]; if (!scanFound && table(names, nums)) return;
    await stamped(best[0]); if (best[0]) await locReady(best[0].c);
    scanResult(thumb, best, names, nums);
  } catch (e) {
    if (run !== scanRun) return;
    const o = $('scanOut'); if (o) o.innerHTML = `<div class="err">${navigator.onLine === false ? 'Poprvé je potřeba internet – stáhne se databáze karet a rozpoznávání textu.' : 'Kartu se nepodařilo přečíst. Zkus to znovu.'}</div>`;
  } finally { clearTimeout(slow); if (run === scanRun) { scanBusy = false; ocrLog = null; liveAfterScan(); } }
}
if (location.hostname === 'localhost') window.__scanCanvas = (c, k, q) => scanCanvas(c, k, q);
// The language of a Western card: new cards print it before the number ("PRE DE 012/131"), on the others the words at the bottom tell (Schwäche, Faiblesse, Debolezza…)
const LANG_W = {en:['weakness', 'retreat', 'evolvesfrom'], de:['schwache', 'ruckzug', 'entwickeltsich', 'unterstutzer'], fr:['faiblesse', 'retraite', 'evolutionde', 'dresseur'], it:['debolezza', 'ritirata', 'sievolveda', 'allenatore'], es:['debilidad', 'retirada', 'evolucionade', 'entrenador', 'partidario'], pt:['fraqueza', 'custoderecuo', 'evoluide', 'treinador', 'apoiador']};
// the rules text, for trainers and cards without that line
const LANG_T = {en:['yourdeck', 'youropponent', 'shuffle', 'discard', 'yourhand', 'duringyour'], de:['deine', 'gegner', 'mische', 'ablagestapel', 'zuges', 'handkarten'], fr:['votre', 'pioche', 'defausse', 'adversaire', 'vouspouvez'], it:['mazzo', 'avversario', 'scarta', 'aggiungi', 'puoi'], es:['baraja', 'turival', 'descarta', 'tuturno', 'puedes', 'enbanca'], pt:['baralho', 'oponente', 'descarte', 'voce', 'suamao', 'seuturno']};
const flatT = t => norm(t).replace(/[^a-z]/g, '');
function langCode(texts) {
  const n = {};
  for (const t of texts) {
    const m = /^[^A-Z0-9]?[A-Z]?[A-Z0-9]{2,4}(EN|DE|FR|IT|ES|PT)[^A-Z0-9]{0,2}([0-9OIZ]{3})(\/?)/.exec(String(t).toUpperCase().replace(/\s+/g, ''));
    if (m && (m[3] || !/0$/.test(m[2]))) n[m[1]] = (n[m[1]] || 0) + 1; // "Lichen 120" is a name with HP
  }
  const a = Object.entries(n).sort((x, y) => y[1] - x[1]); return a[0] && (!a[1] || a[1][1] < a[0][1]) ? a[0][0].toLowerCase() : null;
}
function langWords(texts, D = LANG_W) {
  const n = {}; for (const t of texts) { const f = flatT(t); if (f.length < 5) continue; for (const l in D) for (const w of D[l]) { let v = f.includes(w) ? 1 : 0; if (!v && w.length >= 8 && pop(bits(w) & ~bits(f)) <= 1) for (let i = 0; i + w.length <= f.length && !v; i++) if (lev(f.substr(i, w.length), w) <= 1) v = 0.8; if (v) n[l + w] = Math.max(n[l + w] || 0, v); } }
  const s = {}; for (const k in n) { const l = k.slice(0, 2); s[l] = (s[l] || 0) + n[k]; } const a = Object.entries(s).sort((x, y) => y[1] - x[1]);
  return a[0] && (!a[1] || a[0][1] - a[1][1] >= 0.2) ? a[0] : null;
}
async function cardLang(P, src, texts, on) {
  let l = langCode(texts) || (langWords(texts) || [])[0]; if (l || !P || !src) return l || null;
  const T = [], see = async (L, x, w, h, D, min) => { for (const y of L) { const r = await padRead(P, src, x, y, w, h); on(); if (r.t && r.c > 0.4) { T.push(r.t); const f = langWords(T, D); if (f && f[1] >= min) return f[0]; } } return null; };
  return await see([0.85, 0.865, 0.835, 0.88], 0.03, 0.5, 0.034, LANG_W, 0.8) || await see([0.02, 0.035], 0.02, 0.96, 0.05, LANG_W, 0.8) || await see([0.82, 0.8, 0.785, 0.895], 0.03, 0.5, 0.034, LANG_W, 0.8)
    || await see([0.655, 0.69, 0.72, 0.625, 0.59, 0.75, 0.56, 0.67, 0.705, 0.9, 0.92], 0.05, 0.92, 0.033, LANG_T, 1.8) || ((langWords(T, LANG_T) || [])[0] || null);
}
if (location.hostname === 'localhost') window.__lang = {cardLang, langCode, langWords};
const tapT = () => picking() ? 'Našel jsem ji, klepni na ni.' : 'Našel jsem ji – klepni pro přidání.';
let scanCn = null, scanCands = [], scanJa = [], scanShot = null, scanArgs = null;
// same photo, another language
const langChips = (skip, ask) => `<div class="lchips"><span>${ask}</span>${['ja', 'ko', 'zh', 'en'].filter(l => l !== skip).map(l => `<button type="button" class="chip" data-rescan="${l}">${langOf(l).n}</button>`).join('')}</div>`;
function scanResultAsia(thumb, best, lang) {
  const o = $('scanOut'); if (!o) return;
  const top = best[0], cn = cnFor(scanCn, top.c), oth = cn && best.find(x => x.c.core !== top.c.core), sure = cn ? top.v >= 0.85 && top.s - (top.p || 0) >= 2 && !(oth && (oth.v || 0) > top.v - 0.06) : (top.s >= 5 && (!best[1] || best[1].s < top.s - 1.2)) || (top.v >= 0.75 && (!best[1] || (best[1].v || 0) < top.v - 0.25)); scanSure = !!sure;
  scanJa = (cn && sure ? best.filter(x => x.c.core === top.c.core) : best).slice(0, 12).map(x => x.c); // the number belongs to this card, not to similar pictures
  scanTop = {h:asiaHit(top.c, lang, cn), lang};
  const tile = (c, i) => asiaAddTile(c, lang, i === 0 && sure ? '<span class="sure">Jistá shoda</span>' : '', cnFor(scanCn, c));
  scanRerender = () => { const g = $('scanOut') && $('scanOut').querySelector('.cgrid'); if (g) g.innerHTML = scanJa.map(tile).join(''); };
  const sub = asiaSub(top.c);
  o.innerHTML = `<div class="scanhd"><img src="${thumb}" alt=""><div><small>${sure ? 'Našel jsem' : 'Nejspíš'}</small><b>${esc(cn ? cnName(top.c) : top.c.n)}</b>${sub ? `<span style="font-size:14px">${esc(sub)}</span>` : ''}<span class="mute" style="font-size:13px">${esc(cn ? cn.sn : top.c.s.name)}${cn && !cn.l ? '' : ` · #${esc(cn ? cn.l : top.c.l)}`}</span><span class="${sure ? 'pos' : 'mute'}">${sure ? tapT() : 'Klepni na tu správnou verzi.'}</span></div></div>
    <div class="cgrid">${scanJa.map(tile).join('')}</div>
    ${langChips(lang, 'Je karta v jiném jazyce?')}
    <button type="button" class="btn sm ghost" style="margin:12px 0;width:100%" data-cgscan>Změřit centering z téhle fotky</button>
    <p class="note">${cn ? `Karta z pevninské Číny (zjednodušené znaky). ${(top.v || 0) >= 0.85 ? 'Ukazuju obrázek z jiného asijského tisku, číslo a sada jsou z tvojí karty.' : 'Přesně tenhle obrázek nemám, nabízím nejpodobnější kartu.'} ` : ''}${lang === 'ja' ? 'Japonské karty s cenou z Cardmarketu (JP). Kde chybí, je to odhad podle anglické.' : `Cena ${lang === 'ko' ? 'korejské' : 'čínské'} karty je odhad podle japonské (koeficient v Nastavení).`}${scanJa.some(c => c.x) ? ' Co nemám v čínské verzi, ukazuju s japonským obrázkem.' : ''} Není mezi nimi? <button type="button" class="lnk" data-addopen="${esc(top.c.n)}">Hledat podle jména</button></p>`;
  scanJa.filter(c => !asiaReady(c)).forEach(c => asiaFetch(c).then(() => { if (!$('scanOut') || !scanJa.includes(c)) return; clearTimeout(addT); addT = setTimeout(() => { if (scanRerender) scanRerender(); }, 300); }).catch(() => {}));
}
function scanMiss(thumb, lang, names, nums) {
  const o = $('scanOut'); if (!o) return;
  const k = [...names.entries()].sort((a, b) => b[1] - a[1])[0], nm = k && k[1] >= 0.75 ? (cardIdx.byK.get(k[0]) || [{name:k[0]}])[0].name : '', read = [nm, nums[0] ? nums[0].num + '/' + nums[0].total : ''].filter(Boolean).join(' · ');
  o.innerHTML = `<div class="scanst"><img src="${thumb}" alt=""><div><b>V ${ASIA_LOC[lang]} kartách jsem ji nepoznal</b><p class="mute" style="margin:4px 0 0;font-size:14px">${read ? `Přečetl jsem jen „${esc(read)}“. ` : ''}Zkus víc světla a kartu rovně, nebo ji najdi podle jména.</p><button type="button" class="btn sm ghost" style="margin-top:10px" data-addopen="${esc(nm)}">Najít podle jména</button></div></div>${langChips(lang, 'Je karta v jiném jazyce?')}`;
}
const langHint = () => `<div class="lchips"><span>${scanAutoL ? `Na kartě jsem poznal ${LANG_ACC[scanLang]}. Nesedí?` : 'Jazyk karty'}</span>${LANGS.filter(l => !CJK(l.k)).map(l => `<button type="button" class="chip" data-reslang="${l.k}" aria-pressed="${l.k === scanLang}">${l.c}</button>`).join('')}${['ja', 'ko', 'zh'].map(l => `<button type="button" class="chip" data-rescan="${l}">${langOf(l).c}</button>`).join('')}</div>`;
const LANG_ACC = {en:'angličtinu', de:'němčinu', fr:'francouzštinu', it:'italštinu', es:'španělštinu', pt:'portugalštinu'};
let scanAgain = null;
function scanResult(thumb, best, names, nums) {
  const o = $('scanOut'); if (!o) return;
  scanAgain = () => { scanResult(thumb, best, names, nums); if (lvC && lvC.state === 'hold' && !ser.on) nextBtn(); };
  scanRerender = () => { if (scanTop && EU(scanLang) && !scanTop.h.loc && !scanBusy) scanAgain(); }; // the names in the language of the card came later
  const top = best[0], sure = top && top.s >= 5 && (!best[1] || best[1].s < top.s - 1.2); scanSure = !!sure; const nameK = [...names.entries()].sort((a, b) => b[1] - a[1])[0];
  const read = [nameK ? (cardIdx.byK.get(nameK[0]) || [{name:nameK[0]}])[0].name : null, nums[0] ? nums[0].num + (nums[0].total ? '/' + nums[0].total : '') : null].filter(Boolean).join(' · ');
  scanCands = best.slice(0, 12).map(x => x.c);
  if (!top) {
    o.innerHTML = `<div class="scanst"><img src="${thumb}" alt=""><div><b>Kartu jsem nepoznal</b><p class="mute" style="margin:4px 0 0;font-size:14px">${read ? `Přečetl jsem jen „${esc(read)}“. ` : ''}Zkus víc světla a kartu rovně přes celý rámeček – nebo ji najdi podle jména.</p><button type="button" class="btn sm ghost" style="margin-top:10px" data-addopen>Najít podle jména</button></div></div>${langHint()}`;
    return;
  }
  const vrOf = c => { if (!scanVr || scanVr.id !== c.id) return {}; const v = ((cardCache[c.id] || {}).vs || []).find(q => q.k === scanVr.vr.k); if (v) scanVr.vr = {k:v.k, n:v.n, e:v.e}; return {vr:scanVr.vr}; };
  scanTop = {h:Object.assign({}, withLoc(fromIdx(top.c), scanLang), vrOf(top.c)), lang:scanLang};
  const tile = (c, i) => cardTile(Object.assign({}, withLoc(fromIdx(c), scanLang), vrOf(c)), {lang:scanLang, act:'sadd', info:true, picked:ownedQty(c.id, scanLang), setLabel:setNm(c.sid), loading:!cardCache[c.id], extra:i === 0 && sure ? '<span class="sure">Jistá shoda</span>' : ''});
  o.innerHTML = `<div class="scanhd"><img src="${thumb}" alt=""><div><small>${sure ? 'Našel jsem' : 'Nejspíš'}</small><b>${esc((scanTop.h.loc && scanTop.h.loc.n) || top.c.name)}</b><span class="mute" style="font-size:13px">${esc((scanTop.h.loc && scanTop.h.loc.sn) || setNm(top.c.sid))} · #${esc(top.c.localId)}${read ? ` · přečteno „${esc(read)}“` : ''}${scanVr && scanVr.id === top.c.id ? ' · s razítkem sady' : ''}</span><span class="${sure ? 'pos' : 'mute'}">${sure ? tapT() : best.length > 1 ? 'Klepni na tu správnou verzi.' : picking() ? 'Je to ona? Klepni na ni.' : 'Je to ona? Klepni pro přidání.'}</span></div></div>
    <div class="cgrid">${scanCands.map(tile).join('')}</div>
    <button type="button" class="btn sm ghost" style="margin:12px 0;width:100%" data-cgscan>Změřit centering z téhle fotky</button>
    <p class="note">Není mezi nimi? <button type="button" class="lnk" data-addopen="${esc(nameK ? (cardIdx.byK.get(nameK[0]) || [{name:''}])[0].name : '')}">Hledat podle jména</button></p>${langHint()}`;
  scanCands.slice(0, 12).filter(c => !cardCache[c.id]).forEach(c => cardInfo(c.id).then(() => { if (!$('scanOut') || !scanCands.includes(c)) return; clearTimeout(addT); addT = setTimeout(() => { const g = $('scanOut') && $('scanOut').querySelector('.cgrid'); if (g) g.innerHTML = scanCands.map(tile).join(''); }, 300); }).catch(() => {}));
}

// ---------------- PRICE HISTORY ----------------
// branch `prices` of the repository: one file per set, refilled every day by scripts/build_prices.py
const HIST_URL = 'https://raw.githubusercontent.com/davezito000/openingy/prices/';
let histP = {}, histDay = '';
function histSet(l, sid) {
  if (histDay !== todayStr()) { histP = {}; histDay = todayStr(); }
  const k = l + '/' + sid;
  return histP[k] = histP[k] || getJSON(`${HIST_URL}${l}/${encodeURIComponent(sid)}.json`).catch(e => { if (!/^404/.test(e.message || '')) delete histP[k]; return null; });
}
// prices of one card over time in EUR, already for the given language
async function histOf(h, lang) {
  const row = async (l, id, k) => { const sid = setIdOf(id), f = await histSet(l, sid), c = f && f.c[id.slice(sid.length + 1) + (h.vr ? '~' + h.vr.k : '')]; return c ? {d:f.d, v:c.map(x => x == null ? null : x / 100 * k), r:f.r, l, k} : null; };
  const jk = jaKey(h);
  if (!jk) return h.id && !isAsiaId(h.id) ? row('en', h.id, coef(lang)) : null;
  let jid = jk; if (/~/.test(jk)) { await loadAsia(lang).catch(() => {}); const c = asiaCard(jk, lang); jid = c && c.jp; }
  const en = h.en || (isAsiaId(h.id) ? null : h.id);
  return (jid && await row('ja', jid, asiaRatio(lang))) || (en && await row('en', en, coef(lang))) || null;
}
const dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), isoOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
// everything the prices are kept for: collection, hits of openings, wishlist
const allRecs = () => [...owned.map(x => ({ref:'own:' + x.uid, q:x.qty, x, lang:x.lang, from:x.added, own:true, sn:(x.loc && x.loc.sn) || x.setName || ''})), ...openings.flatMap(o => (o.hits || []).map(h => ({ref:`hit:${o.id}|${h.id}`, q:left(h), x:h, lang:o.lang, from:o.date, own:false, sn:(h.loc && h.loc.sn) || o.setName || ''})))];
// today's prices for all of it – one small file per set instead of one request per card
let freshAt = 0, freshP = null;
function freshPrices() {
  if (freshP) return freshP;
  if (Date.now() - freshAt < 3 * 3600e3) return Promise.resolve();
  const W = wish.map(x => ({x, lang:x.lang, w:true})), now = dayNo(todayStr());
  let o = false, p = false, w = false, ok = 0;
  const rest = [];
  return freshP = Promise.all([...allRecs(), ...W].map(async r => {
    const s = await histOf(r.x, r.lang).catch(() => null), i = s ? s.d.length - 1 : -1, v = i >= 0 && now - dayNo(s.d[i]) <= 5 ? s.v[i] : null;
    if (s) ok++;
    if (v == null) { if (!s && r.x.id && !isAsiaId(r.x.id) && !jaKey(r.x)) rest.push(r); return; }
    const e = Math.round(v / s.k * 100) / 100;
    if (s.l === 'ja') { const n = e * s.k; if (r.x.loc.e === n) return; r.x.loc.e = n; } else if (r.x.vr) { if (r.x.vr.e === e) return; r.x.vr = Object.assign({}, r.x.vr, {e}); } else { if (r.x.eur === e) return; r.x.eur = e; }
    if (r.w) w = true; else if (r.own) o = true; else p = true;
  })).then(() => Promise.all(rest.slice(0, 60).map(r => cardInfo(r.x.id).then(i => { if (r.x.vr ? vrSet(r.x, i) : i.e != null && r.x.eur !== i.e) { if (!r.x.vr) r.x.eur = i.e; if (r.w) w = true; else if (r.own) o = true; else p = true; } }).catch(() => {})))).then(() => {
    if (ok) freshAt = Date.now();
    if (o) persistOwned(); if (p) persistOpenings(); if (w) persistWish();
    if ((o || p || w) && !$('dlg').open && view !== 'novy' && view !== 'centering' && !/^(INPUT|SELECT)$/.test((document.activeElement || {}).tagName || '')) render();
    watchCheck(); // one message for everything watched (wishlist, cards to sell, boxes)
  }).catch(() => {}).finally(() => { freshP = null; });
}

// ---- line chart: one line, range buttons, crosshair ----
const LC_R = [['m', '1M', 31, 'za měsíc'], ['q', '3M', 92, 'za 3 měsíce'], ['y', '1R', 366, 'za rok'], ['a', 'Vše', 1e5, 'celkem']];
const kcShort = v => Math.abs(v) >= 1e6 ? dec(v / 1e6, 1) + ' mil.' : Math.abs(v) >= 1e4 ? dec(v / 1e3, 0) + ' tis.' : dec(v, 0);
const lineAt = (P, n) => { // value on a day between the known ones
  if (n <= P[0].n) return P[0].v; const z = P[P.length - 1]; if (n >= z.n) return z.v;
  let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].n <= n) a = m; else b = m; }
  return P[a].v + (P[b].v - P[a].v) * (n - P[a].n) / (P[b].n - P[a].n);
};
// s: {pts:[{n: day number, v: Kč}], est: before this day the price is estimated}, o: {range, note, added}
const lcState = new WeakMap();
const lcRO = new ResizeObserver(es => es.forEach(e => { const S = lcState.get(e.target); if (S && Math.abs((S.w || 0) - e.contentRect.width) > 1) lcDraw(e.target); }));
function lcMount(el, s, o) { if (!el) return; lcState.set(el, {s, o, r:o.range}); lcDraw(el); lcRO.observe(el); }
function lcDraw(el) {
  const S = lcState.get(el), {s, o} = S, R = LC_R.find(x => x[0] === S.r) || LC_R[2], z = s.pts[s.pts.length - 1], lo = Math.max(s.pts[0].n, z.n - R[2]);
  let P = s.pts.filter(p => p.n > lo); P.unshift({n:lo, v:lineAt(s.pts, lo)});
  const a = P[0], diff = z.v - a.v, pct = a.v > 0 && !o.added ? diff / a.v * 100 : null, W = S.w = Math.max(220, el.clientWidth), H = 190, pad = {l:4, r:10, t:14, b:24};
  const span0 = s.pts[0].n > z.n - R[2];
  let mn = Math.min(...P.map(p => p.v)), mx = Math.max(...P.map(p => p.v)); if (mx - mn < mx * 0.04) { mn = mn * 0.96; mx = mx * 1.04 || 1; }
  const step = (t => { const m = 10 ** Math.floor(Math.log10(t)), k = t / m; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * m; })((mx - mn) / 2.2), y0 = Math.max(0, Math.floor(mn / step) * step), y1 = Math.max(mx, y0 + step);
  const X = n => pad.l + (n - lo) / Math.max(1, z.n - lo) * (W - pad.l - pad.r), Y = v => pad.t + (1 - (v - y0) / (y1 - y0 || 1)) * (H - pad.t - pad.b);
  const path = L => L.map((p, i) => `${i ? 'L' : 'M'}${X(p.n).toFixed(1)},${Y(p.v).toFixed(1)}`).join(''), E = s.est || 0, pe = P.filter(p => p.n < E), pr = P.filter(p => p.n >= E);
  if (pe.length && pr.length) pe.push(pr[0]);
  const ticks = []; for (let v = y0; v <= y1 + step * 0.02; v += step) ticks.push(v);
  const lab = n => { const d = new Date(n * 864e5); return z.n - lo > 300 ? `${d.getUTCMonth() + 1}/${d.getUTCFullYear()}` : `${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`; }, txt = (x, t, an) => `<text x="${x.toFixed(1)}" y="${H - 6}" text-anchor="${an}">${t}</text>`;
  const days = z.n - lo, txtR = span0 || R[0] === 'a' ? `od ${fmtDate(isoOf(lo))}` : R[3];
  el.innerHTML = `<div class="lch"><div><b class="lcn">${kc(z.v)}</b>${days > 0 ? `<span class="${Math.round(diff) > 0 ? 'pos' : Math.round(diff) < 0 ? 'neg' : 'mute'}">${Math.round(diff) > 0 ? '▲ ' : Math.round(diff) < 0 ? '▼ ' : ''}${kcs(diff)}${pct != null ? ` (${pct > 0 ? '+' : pct < 0 ? '−' : ''}${dec(Math.abs(pct))} %)` : ''}</span> <span class="mute">${txtR}</span>` : ''}</div>
    <div class="lcr" role="group" aria-label="Období">${LC_R.map(x => `<button type="button" data-lcr="${x[0]}" aria-pressed="${x[0] === S.r}">${x[1]}</button>`).join('')}</div></div>
    <div class="lcp" tabindex="0" role="img" aria-label="Vývoj ceny ${txtR}: z ${kc(a.v)} na ${kc(z.v)}. Šipkami projdeš jednotlivé dny."><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      ${ticks.map(v => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${pad.l}" y="${(Y(v) - 4).toFixed(1)}">${kcShort(v)}</text>`).join('')}
      ${txt(X(lo), lab(lo), 'start')}${days > 20 && W > 260 ? txt(X((lo + z.n) / 2), lab(Math.round((lo + z.n) / 2)), 'middle') : ''}${days > 0 ? txt(X(z.n), 'dnes', 'end') : ''}
      ${pe.length > 1 ? `<path d="${path(pe)}" class="ln est"/>` : ''}${pr.length > 1 ? `<path d="${path(pr)}" class="ln"/>` : ''}
      <g class="cur" hidden><line y1="${pad.t}" y2="${H - pad.b}"/><circle r="5"/></g><circle class="end" cx="${X(z.n).toFixed(1)}" cy="${Y(z.v).toFixed(1)}" r="5"/></svg><div class="lct" hidden aria-live="polite"><b></b><span></span></div></div>${o.note ? `<p class="lcnote">${o.note}</p>` : ''}`;
  const box = el.querySelector('.lcp'), cur = el.querySelector('.cur'), tip = el.querySelector('.lct'); let at = P.length - 1;
  const show = i => { at = Math.max(0, Math.min(P.length - 1, i)); const p = P[at], x = X(p.n), y = Y(p.v); cur.removeAttribute('hidden'); cur.firstElementChild.setAttribute('x1', x); cur.firstElementChild.setAttribute('x2', x); cur.lastElementChild.setAttribute('cx', x); cur.lastElementChild.setAttribute('cy', y); tip.hidden = false; tip.firstElementChild.textContent = kc(p.v); tip.lastElementChild.textContent = fmtDate(isoOf(p.n)) + (p.n < E ? ' · přibližně' : ''); const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, x - w / 2)) + 'px'; };
  const hide = () => { cur.setAttribute('hidden', ''); tip.hidden = true; };
  const near = ev => { const r = box.getBoundingClientRect(), n = lo + (ev.clientX - r.left - pad.l) / (W - pad.l - pad.r) * (z.n - lo); let b = 0; P.forEach((p, i) => { if (Math.abs(p.n - n) < Math.abs(P[b].n - n)) b = i; }); show(b); };
  box.onpointermove = near; box.onpointerdown = near; box.onpointerleave = hide; box.onblur = hide;
  box.onkeydown = ev => { if (ev.key === 'ArrowLeft') show(at - 1); else if (ev.key === 'ArrowRight') show(at + 1); else return; ev.preventDefault(); };
}
const lcPts = (H, k, last) => { const t = dayNo(todayStr()), P = H.d.map((d, i) => ({n:dayNo(d), v:H.v[i] == null ? null : H.v[i] * k})).filter(p => p.v != null && p.n < t); P.push({n:t, v:last != null ? last : P.length ? P[P.length - 1].v : 0}); return P; };
const LC_EST = r => `Všechny ceny jsou z evropského Cardmarketu. Z doby před ${fmtDate(r)} jich mám jen pár, proto je tam čára tmavší a mezi nimi jen přibližná.`;
let cardR = 'y';
async function cardChart(el, h, lang, price) {
  if (!el) return; el.innerHTML = '<p class="lcnote">Načítám vývoj ceny…</p>';
  const H = await histOf(h, lang).catch(() => null); if (!el.isConnected) return;
  const P = H && lcPts(H, rate(), price || null);
  if (!P || P.length < 2) { el.innerHTML = `<p class="lcnote">${navigator.onLine === false ? 'Vývoj ceny se ukáže, až budeš online.' : 'Vývoj ceny téhle karty zatím nemám.'}</p>`; return; }
  lcMount(el, {pts:P, est:dayNo(H.r)}, {range:cardR, note:P[0].n < dayNo(H.r) ? LC_EST(H.r) : ''});
}
// value of the whole collection: 'mine' = only cards already owned on that day, 'cards' = today's cards all the time
let colMode = 'mine', colR = {mine:'a', cards:'y'}, colTok = 0;
async function colSeries(mode, src = colSrc) {
  const R = allRecs().filter(r => r.q > 0 && (src === 'all' || (src === 'own') === r.own)), t = dayNo(todayStr()), td = todayStr();
  const H = await Promise.all(R.map(r => histOf(r.x, r.lang).catch(() => null))), days = new Set([t]); let est = 0, miss = 0;
  const C = R.map((r, i) => {
    const now = hitValue(r.x, r.lang), fix = r.x.override != null && r.x.override !== '', P = !fix && H[i] ? lcPts(H[i], rate(), now) : [{n:t, v:now}], log = (r.x.ql || [[r.from || td, r.q]]).map(([d, q]) => [Math.min(t, dayNo(d) || t), q]);
    if (H[i] && !fix) { est = Math.max(est, dayNo(H[i].r)); P.forEach(p => days.add(p.n)); } else if (!fix) miss++;
    if (mode === 'mine') log.forEach(([n]) => { days.add(n); days.add(n - 1); });
    return {P, log, q:r.q};
  });
  const first = mode === 'mine' ? Math.min(t, ...C.flatMap(c => c.log.map(l => l[0]))) - 1 : 0;
  const qAt = (c, n) => { if (mode !== 'mine' || n >= t) return c.q; let q = 0; for (const [a, k] of c.log) if (a <= n) q = k; return q; };
  return {pts:[...days].filter(n => n >= first && n <= t).sort((a, b) => a - b).map(n => ({n, v:C.reduce((a, c) => { const q = qAt(c, n); return q ? a + q * lineAt(c.P, n) : a; }, 0)})), est, miss};
}
async function colChart() {
  const el = $('colCh'), tok = ++colTok; if (!el) return;
  if (!el.innerHTML) el.innerHTML = '<p class="lcnote">Načítám vývoj cen…</p>';
  const s = await colSeries(colMode); if (tok !== colTok || !el.isConnected) return;
  if (s.pts.length < 2) { el.innerHTML = '<p class="lcnote">Vývoj cen se ukáže, až budeš online.</p>'; return; }
  const est = s.pts[0].n < s.est && s.est ? ' ' + LC_EST(isoOf(s.est)) : '';
  lcMount(el, s, {range:colR[colMode], added:colMode === 'mine', note:(colMode === 'mine' ? 'Roste, když přidáš kartu, a hýbe se podle cen. Karty, které ze sbírky odebereš, zmizí i z grafu.' : 'Kolik by tyhle karty stály dřív, kdybys je měl celou dobu.') + est});
}

// ---------------- SETS: how complete they are ----------------
let setSel = null, setFil = 'miss', setScope = 'base', setSort = 'num', setFind = '', setLang = settings.ownLang || 'en', setP = null, cardsBySet = null;
const langOk = l => CJK(l) ? !!AX(l) : !!cardIdx;
function setInfo(lang, sid) {
  if (!langOk(lang)) return null;
  if (CJK(lang)) { const s = AX(lang).setOf.get(sid); return s ? {lang, sid, name:s.name, sub:s.sn !== s.name ? s.sn : '', logo:'', off:s.off, cards:AX(lang).cards.filter(c => c.sid === sid && !c.x)} : null; }
  if (!cardsBySet) { cardsBySet = new Map(); cardIdx.cards.forEach(c => { if (!cardsBySet.has(c.sid)) cardsBySet.set(c.sid, []); cardsBySet.get(c.sid).push(c); }); }
  const s = sets.find(x => x.id === sid), cards = cardsBySet.get(sid); return cards ? {lang, sid, name:s ? s.name : sid, sub:'', logo:s && s.logo ? s.logo + '.webp' : '', off:officialOf(sid), cards} : null;
}
const cNo = c => c.localId || c.l, isBaseNo = (S, c) => !S.off || (/^\d+$/.test(cNo(c)) && +cNo(c) <= S.off);
// 'lang|set' -> card -> copies
function haveSets() {
  const M = new Map();
  allRecs().forEach(({x, lang, q}) => { if (q <= 0) return; const id = CJK(lang) ? jaKey(x) : x.id; if (!id || isAsiaId(id)) return; const k = lang + '|' + setIdOf(id); if (!M.has(k)) M.set(k, new Map()); const m = M.get(k); m.set(id, (m.get(id) || 0) + q); });
  return M;
}
const setProg = (S, m) => { const b = S.cards.filter(c => isBaseNo(S, c)), n = l => l.filter(c => m && m.has(c.id)).length; return {b:n(b), B:b.length, a:n(S.cards), A:S.cards.length}; };
function setNeed(langs, again) {
  const L = langs.filter(l => !langOk(l)); if (!L.length && sets.length) return true;
  Promise.all([...L.map(l => CJK(l) ? loadAsia(l) : loadIndex()), sets.length ? null : new Promise(r => { let n = 0; const t = setInterval(() => { if (sets.length || setsErr || ++n > 80) { clearInterval(t); r(); } }, 150); })]).then(() => { if (view === 'sady' && langs.every(langOk)) again(); }).catch(() => { const e = $('setRows'); if (e) e.innerHTML = '<div class="err">Sady se nepodařilo načíst. Zkontroluj internet.</div>'; });
  return false;
}
let setTab = 'all', setEra = 'all', setMax = 60, setView = 'in', setY = 0;
const setHash = k => 'sady/' + k.replace('|', '/');
function renderSets() {
  if (setSel) return renderSetOne();
  $('v-sady').innerHTML = `<div class="hhead"><h1>Sady</h1></div>
    <div class="seg gseg stseg" style="margin:0 0 14px"><button type="button" data-sttab="all" aria-pressed="${setTab === 'all'}">Všechny sady</button><button type="button" data-sttab="mine" aria-pressed="${setTab === 'mine'}">Moje sady</button></div>
    ${setTab === 'all' ? `<div class="htools"><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="setFindQ" placeholder="Hledej… 151, Prismatic" value="${esc(setFind)}" autocomplete="off" enterkeyhint="search" aria-label="Hledat sadu"></div><select id="setLangS" aria-label="Jazyk sady" style="width:auto;flex:none">${LANGS.map(l => `<option value="${l.k}"${l.k === setLang ? ' selected' : ''}>${l.c}</option>`).join('')}</select></div><div class="chips" id="stEra"></div>` : ''}
    <div id="setRows"></div>`;
  setTab === 'all' ? renderSetAll(true) : renderSetRows();
}
// every set there is; a tap shows what is inside
function renderSetAll(eras) {
  const g = $('setRows'); if (!g) return;
  const A = CJK(setLang), q = norm(setFind), spin = t => `<div class="load"><span class="spin"></span>${t}</div>`;
  if (A && !AX(setLang)) { const l = setLang; g.innerHTML = spin(`Načítám ${ASIA_ADJ[l].toLowerCase()} sady…`); loadAsia(l).then(() => { if (view === 'sady' && !setSel && setTab === 'all' && setLang === l) renderSetAll(true); }).catch(() => { if ($('setRows')) $('setRows').innerHTML = '<div class="err">Sady se nepodařilo načíst. Zkontroluj internet.</div>'; }); return; }
  if (!A && !sets.length) { g.innerHTML = setsErr ? `<div class="err">${esc(setsErr)}</div>` : spin('Načítám sady…'); return; }
  const eraOf = x => A ? String(x.era) : (seriesOf[x.id] || {}).id, L0 = A ? asiaSetsFor(setLang, setFind) : sets.filter(x => !q || norm(x.name).includes(q) || norm(x.id).includes(q));
  if (eras && $('stEra')) {
    const E = new Map(); (A ? asiaSetsFor(setLang) : sets).forEach(x => { const e = eraOf(x); if (e && !E.has(e)) E.set(e, A ? ASIA_ERAS[x.era] : seriesOf[x.id].name); });
    const O = A ? [...E].sort((a, b) => b[0] - a[0]) : [...E];
    $('stEra').innerHTML = O.length ? [['all', 'Vše'], ...O].map(([k, n]) => `<button type="button" class="chip" data-stera="${esc(k)}" aria-pressed="${setEra === k}">${esc(n)}</button>`).join('') : '';
  }
  const L = setEra === 'all' || q ? L0 : L0.filter(x => eraOf(x) === setEra), M = haveSets();
  g.innerHTML = L.length ? `<div class="sgrid">${L.slice(0, setMax).map(x => {
    const k = setLang + '|' + x.id, got = M.get(k), n = A ? x.n : x.cardCount ? x.cardCount.total : 0;
    return `<button type="button" class="sc" data-sopen="${esc(k)}"><div class="lg">${!A && x.logo ? `<img src="${esc(x.logo)}.webp" alt="" loading="lazy">` : (!A && prodImg(x.id, 'pack')) || `<span class="tx">${esc(A ? x.sn : x.name)}</span>`}</div><b>${esc(x.name)}</b><small>${A ? esc(x.id) + ' · ' : ''}${n ? `${n} ${plural(n, 'karta', 'karty', 'karet')}` : ''}${got ? `<em>máš ${got.size}</em>` : ''}</small></button>`; }).join('')}</div>${L.length > setMax ? `<button type="button" class="btn ghost" data-stmore style="display:block;margin:18px auto 0">Ukázat další (${L.length - setMax})</button>` : ''}` : `<div class="empty">Sadu „${esc(setFind)}“ neznám. Zkus anglický název${A ? '' : ' nebo jiný jazyk'}.</div>`;
}
function renderSetRows() {
  const g = $('setRows'); if (!g) return;
  const M = haveSets(), langs = [...new Set([...M.keys()].map(k => k.split('|')[0]))];
  if (!M.size) { g.innerHTML = '<div class="emptyb"><h3>Zatím žádná sada</h3><p>Přidej karty do sbírky a uvidíš, kolik ti do které sady chybí. Nebo si ve Všech sadách najdi tu, kterou chceš začít sbírat.</p></div>'; return; }
  if (!setNeed(langs.length ? langs : ['en'], renderSetRows)) { g.innerHTML = '<div class="load"><span class="spin"></span>Načítám sady…</div>'; return; }
  const L = [...M.keys()];
  const R = L.map(k => { const i = k.indexOf('|'), S = setInfo(k.slice(0, i), k.slice(i + 1)); return S && {k, S, p:setProg(S, M.get(k))}; }).filter(Boolean);
  R.sort((a, b) => b.p.b / (b.p.B || 1) - a.p.b / (a.p.B || 1) || b.p.a - a.p.a);
  g.innerHTML = R.length ? R.map(({k, S, p}) => { const pc = p.B ? p.b / p.B * 100 : 0; return `<button type="button" class="setr" data-sopen="${esc(k)}"><span class="lg">${S.logo ? `<img src="${esc(S.logo)}" alt="" loading="lazy">` : (S.lang === 'en' && prodImg(S.sid, 'pack')) || esc(S.sid)}</span><span class="tx"><b>${esc(S.name)}${S.lang !== 'en' ? ` <i>${esc(langOf(S.lang).c)}</i>` : ''}</b><span class="tr"><i style="width:${p.b ? Math.max(2, pc) : 0}%"></i></span><small>${p.b} z ${p.B}${p.A > p.B ? ` · i se secret ${p.a} z ${p.A}` : ''}</small></span><strong>${p.b && pc < 1 ? '<1' : Math.floor(pc)} %</strong></button>`; }).join('') : `<div class="empty">Sadu „${esc(setFind)}“ jsem nenašel.</div>`;
}
const setHit = (c, lang, e) => { if (CJK(lang)) { const h = asiaHit(c, lang); if (e != null) h.loc.e = e; return h; } const h = withLoc(fromIdx(c), lang); if (e != null) h.eur = e; return h; };
// today's prices of the whole set in one file; English price without the language coefficient, Asian ones final
function setPrices(S) {
  const key = S.lang + '|' + S.sid + (S.full ? '+' : ''); if (setP && setP.key === key) return setP;
  const P = setP = {key, m:new Map(), ok:false}, ja = CJK(S.lang), k = ja ? asiaRatio(S.lang) : 1;
  const ids = [...new Set(S.cards.map(c => ja ? c.jp && setIdOf(c.jp) : S.full ? setIdOf(c.id) : S.sid).filter(Boolean))];
  Promise.all(ids.map(async i => [i, await histSet(ja ? 'ja' : 'en', i)])).then(L => {
    const F = new Map(L.filter(x => x[1]));
    S.cards.forEach(c => { const id = ja ? c.jp : c.id; if (!id) return; const f = F.get(setIdOf(id)), r = f && f.c[id.slice(setIdOf(id).length + 1)], v = r && r[r.length - 1]; if (v) P.m.set(c.id, v / 100 * k); });
    P.ok = F.size > 0; P.done = true; if (view === 'sady' && setSel && setP === P) renderSetOne();
  });
  return P;
}
function renderSetOne() {
  const i = setSel.indexOf('|'), lang = setSel.slice(0, i), sid = setSel.slice(i + 1), el = $('v-sady');
  const head = `<button type="button" class="btn sm ghost" data-sback style="margin-bottom:14px">← ${setTab === 'all' ? 'Všechny sady' : 'Moje sady'}</button>`, vseg = `<div class="seg gseg stseg" style="margin:0 0 18px"><button type="button" data-stview="in" aria-pressed="${setView === 'in'}">Co v ní je</button><button type="button" data-stview="miss" aria-pressed="${setView === 'miss'}">Co mi chybí</button></div>`;
  if (!setNeed([lang], renderSetOne)) { el.innerHTML = head + '<div class="load"><span class="spin"></span>Načítám sadu…</div>'; return; }
  const S = setInfo(lang, sid); if (!S) { el.innerHTML = head + '<div class="empty">Tuhle sadu nemám v databázi.</div>'; return; }
  if (setView === 'in') return renderSetIn(S, head, vseg);
  const m = haveSets().get(setSel) || new Map(), p = setProg(S, m), P = setPrices(S), czk = c => { const e = P.m.get(c.id); return e == null ? null : e * (CJK(lang) ? 1 : coef(lang)) * rate(); };
  const inS = S.cards.filter(c => setScope === 'all' || isBaseNo(S, c)), miss = inS.filter(c => !m.has(c.id)), priced = miss.filter(c => czk(c) != null), cost = priced.reduce((a, c) => a + czk(c), 0), got = inS.length - miss.length;
  const num = c => { const x = /^([A-Za-z]*)(\d+)/.exec(cNo(c)); return x ? (x[1] ? 1e5 + x[1].toUpperCase().charCodeAt(0) * 1e3 : 0) + +x[2] : 1e9; };
  const L = (setFil === 'miss' ? miss : setFil === 'have' ? inS.filter(c => m.has(c.id)) : inS).slice().sort(setSort === 'price' ? (a, b) => (czk(a) ?? 1e12) - (czk(b) ?? 1e12) : setSort === 'dear' ? (a, b) => (czk(b) ?? -1) - (czk(a) ?? -1) : (a, b) => num(a) - num(b));
  const chip = (k, v, cur, n) => `<button type="button" class="chip" data-${k}="${v}" aria-pressed="${cur === v}">${n}</button>`, pc = inS.length ? got / inS.length * 100 : 0;
  el.innerHTML = `${head}<div class="hhead"><h1>${esc(S.name)}${lang !== 'en' ? ` <span class="mute" style="font-size:.6em">${esc(langOf(lang).c)}</span>` : ''}</h1></div>${S.sub ? `<p class="mute" style="margin:-10px 0 14px">${esc(S.sub)}</p>` : ''}${vseg}
    ${p.A > p.B && p.B ? `<div class="chips" style="margin-bottom:12px">${chip('sscope', 'base', setScope, `Základní sada (${p.B})`)}${chip('sscope', 'all', setScope, `Celá i se secret (${p.A})`)}</div>` : ''}
    <div class="sprog"><div class="tr"><i style="width:${pc}%"></i></div><b>${got} z ${inS.length}</b><span>${got === inS.length ? 'Máš ji celou!' : `${Math.floor(pc)} % hotovo`}</span></div>
    <div class="kpis" style="margin:0 0 16px"><div class="kpi"><span>Chybí</span><b>${miss.length} ${plural(miss.length, 'karta', 'karty', 'karet')}</b></div><div class="kpi"><span>Dokoupit zbytek</span><b>${!miss.length ? '0 Kč' : P.done ? (priced.length ? '~' + kc(cost) : '—') : '…'}</b>${P.done && priced.length < miss.length ? `<small class="mute">${miss.length - priced.length} bez ceny</small>` : ''}</div></div>
    <div class="htools"><div class="chips">${chip('sfil', 'miss', setFil, 'Chybí')}${chip('sfil', 'have', setFil, 'Mám')}${chip('sfil', 'every', setFil, 'Všechny')}</div><div class="chips">${chip('ssort', 'num', setSort, 'Podle čísla')}${chip('ssort', 'price', setSort, 'Nejlevnější')}${chip('ssort', 'dear', setSort, 'Nejdražší')}</div></div>
    ${L.length ? `<div class="cgrid">${L.slice(0, 400).map(c => { const q = m.get(c.id) || 0, e = P.m.get(c.id), t = CJK(lang) ? Object.assign(asiaTile(c, lang), e != null ? {eur:e} : {}) : setHit(c, lang, e), w = wishOf(setHit(c, lang, e), lang); return cardTile(t, {lang:CJK(lang) ? 'en' : lang, act:'scard', key:c.id, qty:q, sub:CJK(lang) ? asiaSub(c) : '', loading:!P.done, extra:`<div class="setb"><button type="button" data-sadd="${esc(c.id)}">${q ? '+ Další' : '+ Mám ji'}</button>${q ? '' : `<button type="button" data-swish="${esc(c.id)}" aria-pressed="${!!w}" aria-label="${w ? 'Odebrat z wishlistu' : 'Přidat do wishlistu'}">${w ? '♥' : '♡'}</button>`}</div>`}).replace('class="ct ', q ? 'class="ct ' : 'class="ct miss '); }).join('')}</div>` : `<div class="empty">${setFil === 'miss' ? 'Nic nechybí, gratuluju!' : 'Z téhle sady zatím nic nemáš.'}</div>`}
    <p class="note">Počítám každou kartu jednou, bez ohledu na reverse holo a další varianty. Ceny jsou z Cardmarketu (střed trendu a průměrů za týden a měsíc) bez poštovného.</p>`;
 
}

// ---------------- SETS: what is inside ----------------
const RAR_CZ = {'Common':'Nejběžnější karty', 'Uncommon':'Běžné karty', 'Rare':'Lesklé i obyčejné karty s hvězdičkou', 'Holo Rare':'Lesklý obrázek', 'Rare Holo':'Lesklý obrázek', 'Double rare':'Pokémon ex v základní úpravě', 'ACE SPEC Rare':'V decku smí být jen jedna', 'Radiant Rare':'Shiny Pokémon, v decku smí být jen jeden',
  'Holo Rare V':'Pokémon V', 'Holo Rare VMAX':'Pokémon VMAX', 'Holo Rare VSTAR':'Pokémon VSTAR', 'Ultra Rare':'Pokémon nebo trenér přes celou kartu', 'Full Art Trainer':'Trenér přes celou kartu', 'Illustration rare':'Ilustrace přes celou kartu', 'Special illustration rare':'Vyhledávané ilustrace přes celou kartu', 'Hyper rare':'Zlaté karty', 'Mega Hyper Rare':'Zlaté karty Mega Pokémonů',
  'Shiny rare':'Pokémon v shiny barvách', 'Shiny Ultra Rare':'Pokémon ex v shiny barvách', 'Secret Rare':'Číslo vyšší, než má sada', 'Classic Collection':'Nová vydání slavných karet', 'Poké Ball':'Reverse holo se vzorem Poké Ballu', 'Master Ball':'Reverse holo se vzorem Master Ballu',
  SAR:'Vyhledávané ilustrace přes celou kartu', AR:'Ilustrace přes celou kartu', SR:'Pokémon nebo trenér přes celou kartu', UR:'Zlaté karty'};
const isBall = x => / Ball$/.test(x);
let st = null;
const perPack = p => { const n = Math.round(1 / p); return n < 2 ? 'skoro v každém balíčku' : `1 na ${n.toLocaleString('cs-CZ')} ${plural(n, 'balíček', 'balíčky', 'balíčků')}`; };
const chIn = (p, q) => { const c = (1 - (1 - Math.min(p, 1)) ** q) * 100; return c < 0.1 ? '<0,1' : c > 99 ? '>99' : c >= 10 ? Math.round(c) : dec(c); };
const put = (id, h) => { const e = $(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } };
function stLoad(S) {
  const key = S.lang + '|' + S.sid; if (st && st.key === key) return;
  const me = st = {key, R:{}, rar:CJK(S.lang), pool:null, box:null, meta:null, f:'all', q:'', sort:'dear', max:60}, upd = () => { if (st === me && view === 'sady' && setSel === key && setView === 'in') renderSetOne(); };
  if (CJK(S.lang)) return;
  getJSON(`${API}/sets/${encodeURIComponent(S.sid)}`).then(m => { me.meta = {d:m.releaseDate, s:(m.serie || {}).name}; upd(); }).catch(() => {});
  loadPool(PARENT[S.sid] || S.sid).then(p => { me.pool = p; upd(); }).catch(() => {});
  loadBoxes().then(() => { me.box = boxD.by.get(S.sid) || null; upd(); }).catch(() => {});
  Promise.all([S.sid, ...(SUBSETS[S.sid] || [])].map(x => setRarities(x).catch(() => ({})))).then(L => { me.R = Object.assign({}, ...L); me.rar = true; upd(); });
}
// every card that can come out: {c card, r rarity, e EUR, p chance per pack, b ball foil}
function stItems(S, P) {
  const pr = new Map(), B = [], A = CJK(S.lang);
  (st.pool || []).forEach(g => g.c.forEach(([id, , v]) => { const p = g.p / g.c.length; if (isBall(g.r)) { const c = cardIdx.byId.get(id); if (c) B.push({c, r:g.r, e:v ? v / 100 : null, p, b:1}); } else pr.set(id, {r:g.r, p, v}); }));
  return [...S.cards.map(c => { const o = pr.get(c.id), e = P.m.get(c.id); return {c, r:(A ? asiaRar(c) : st.R[c.id] || (o && o.r) || subsetRarity(setNm(setIdOf(c.id)))) || '', e:e != null ? e : o && o.v ? o.v / 100 : null, p:o ? o.p : null}; }), ...B];
}
function renderSetIn(S0, head, vseg) {
  const {lang, sid} = S0, A = CJK(lang), subs = A ? [] : (SUBSETS[sid] || []).map(x => setInfo(lang, x)).filter(Boolean), S = Object.assign({}, S0, {full:true, cards:S0.cards.concat(...subs.map(x => x.cards))});
  stLoad(S); const P = setPrices(S), k = (A ? 1 : coef(lang)) * rate(), I = stItems(S, P), el = $('v-sady');
  if (!$('stHero') || el.dataset.st !== st.key) {
    el.dataset.st = st.key;
    el.innerHTML = `${head}<div id="stHero"></div>${vseg}<div id="stK"></div><div id="stC"></div><div id="stR"></div><div id="stB"></div>
      <div class="sh" id="stAll"><h2>Všechny karty</h2></div><div class="htools"><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="stQ" placeholder="Najít kartu v sadě…" value="" autocomplete="off" aria-label="Najít kartu v sadě"></div><select id="stS" aria-label="Řazení" style="width:auto;flex:none"><option value="dear">Nejdražší</option><option value="num">Podle čísla</option></select></div><div class="chips" id="stF"></div><div id="stG"></div>`;
    $('stQ').value = st.q; $('stS').value = st.sort;
  }
  const V = I.filter(x => x.e > 0).sort((a, b) => b.e - a.e), T = V.filter(x => !x.b), par = !A && PARENT[sid], d = st.meta && st.meta.d, hit = x => Object.assign(setHit(x.c, lang, x.e), x.r ? {rarity:x.r} : {});
  const fan = T.map(hit).filter(h => imgOf(h)).slice(0, 3), sub = subs.reduce((a, x) => a + x.cards.length, 0), fut = d && d > todayStr();
  put('stHero', `<div class="sthero"><div class="tx">${S.logo ? `<img src="${esc(S.logo)}" alt="" class="lg">` : ''}<h1>${esc(S.name)}${lang !== 'en' ? ` <i>${esc(langOf(lang).c)}</i>` : ''}</h1><p>${[A ? S.sub : st.meta && st.meta.s, d && `${fut ? 'vyjde' : 'vyšla'} ${fmtDate(d)}`, `${S0.cards.length} ${plural(S0.cards.length, 'karta', 'karty', 'karet')}${sub ? ` + ${sub} v podsadě` : ''}`].filter(Boolean).map(esc).join(' · ')}</p>${par ? `<button type="button" class="btn sm" data-sopen="${esc(lang + '|' + par)}">Součást sady ${esc(setNm(par))}</button>` : ''}</div>${fan.length ? `<div class="fan n${fan.length}">${fan.map(h => `<img src="${esc(imgSrc(imgOf(h)))}" data-cid="${esc(h.id)}" alt="">`).join('')}</div>` : ''}</div>`);
  const all = T.reduce((a, x) => a + x.e * k, 0), over = T.filter(x => x.e * k >= 500).length;
  put('stK', T.length ? `<div class="kpis st3"><div class="kpi"><span>Karty nad 500 Kč</span><b>${over}</b></div><div class="kpi"><span>Celá sada po jedné</span><b>~${kc(all)}</b></div></div>` : '');
  const ch = x => x.p ? perPack(x.p) : '';
  put('stC', V.length ? `<div class="sh"><h2>Chase karty</h2></div><div class="hscroll stch">${V.slice(0, 12).map((x, i) => cardTile(hit(x), {lang:A ? 'en' : lang, act:'scard', key:x.c.id, sub:A ? asiaSub(x.c) : '', extra:`<div class="stx"><span class="rk">${i + 1}</span>${x.b ? `<em>${esc(x.r)}</em>` : ''}${ch(x) ? `<small>${ch(x)}</small>` : ''}</div>`})).join('')}</div>` : P.done ? '<div class="sh"><h2>Chase karty</h2></div><p class="mute">Ceny karet z téhle sady zatím nemám, takže nevím, které jsou nejcennější.</p>' : '<div class="load"><span class="spin"></span>Načítám ceny karet…</div>');
  const G = new Map(); I.forEach(x => { if (!G.has(x.r)) G.set(x.r, []); G.get(x.r).push(x); });
  const bx1 = st.box && (st.box.k.etb ? 'etb' : st.box.k.box ? 'box' : null), bq = bx1 && st.box.k[bx1].q;
  const rows = [...G].filter(([x]) => x).map(([x, L]) => { const pl = L.filter(y => y.p), v = L.filter(y => y.e > 0).map(y => y.e * k); return {x, n:L.length, t:isBall(x) ? (x === 'Master Ball' ? 3 : 1) : rarT(x), p:pl.length === L.length ? L.reduce((a, y) => a + y.p, 0) : null, hi:v.length ? Math.max(...v) : 0}; }).sort((a, b) => (a.p || 9) - (b.p || 9) || b.t - a.t || (a.x === 'Common') - (b.x === 'Common') || b.hi - a.hi);
  put('stR', rows.length ? `<div class="sh"><h2>Co může padnout</h2></div><div class="rrs">${rows.map(x => `<button type="button" class="rrow q${x.t}" data-strar="${esc(x.x)}"><i></i><span class="t"><b>${esc(rarL(x.x))}</b><small>${x.n} ${plural(x.n, 'karta', 'karty', 'karet')}${RAR_CZ[x.x] ? ' · ' + RAR_CZ[x.x] : ''}</small></span><span class="pr"><b>${x.p ? perPack(x.p) : st.pool && x.t === 0 ? 'v každém balíčku' : x.hi ? 'až ' + kc(x.hi) : ''}</b>${x.p ? `<small>${bq ? `${chIn(x.p, bq)} % v ${bx1 === 'etb' ? 'ETB' : 'booster boxu'}` : ''}${x.hi ? `${bq ? ' · ' : ''}až ${kc(x.hi)}` : ''}</small>` : ''}</span></button>`).join('')}</div><p class="note">${st.pool ? `Šance změřila komunita na tisících balíčků${st.box && st.box.est ? ', u téhle nové sady jsou zatím podle tří předchozích' : ''}. Je to průměr, ne záruka.` : 'Pro tuhle sadu nemám změřené šance, takže ukazuju jen, co v ní je a kolik to stojí.'} Klepni na vzácnost a uvidíš její karty.</p>` : !st.rar ? '<div class="load"><span class="spin"></span>Zjišťuju vzácnosti…</div>' : '');
  const ks = st.box ? BK.filter(([kk]) => st.box.k[kk]) : [];
  put('stB', ks.length ? `<div class="sh"><h2>V čem ji koupíš</h2></div><div class="stbx">${ks.map(([kk, , n]) => { const b = st.box.k[kk]; return `<button type="button" data-box="${esc(sid)}|${kk}"><span class="ph">${prodImg(sid, kk) || NI.boxy}</span><b>${esc(n)}</b><small>${b.q} ${plural(b.q, 'balíček', 'balíčky', 'balíčků')}</small><strong>${kc(b.p * rate())}</strong></button>`; }).join('')}</div>${lang !== 'en' ? '<p class="note">Ceny platí pro anglickou verzi.</p>' : ''}${st.pool ? `<button type="button" class="btn sm" data-ncgo="${esc(sid)}|${st.box.k.etb ? 'etb' : 'pack'}" style="margin-top:14px">Otevřít nanečisto</button>` : ''}` : '');
  st.I = I; st.S = S; st.P = P; st.ro = rows.map(x => x.x); stGrid();
}
function stGrid() {
  const {S, P, I} = st, lang = S.lang, A = CJK(lang), m = new Map(), H = haveSets(), q = norm(st.q), e0 = x => x.e == null ? -1 : x.e;
  new Set(S.cards.map(c => A ? S.sid : setIdOf(c.id))).forEach(x => (H.get(lang + '|' + x) || new Map()).forEach((n, id) => m.set(id, n)));
  put('stF', st.ro.length > 1 ? [['all', 'Vše'], ...st.ro.map(x => [x, rarL(x)])].map(([x, n]) => `<button type="button" class="chip" data-stf="${esc(x)}" aria-pressed="${st.f === x}">${esc(n)}</button>`).join('') : '');
  const num = c => { const x = /^([A-Za-z]*)(\d+)/.exec(cNo(c)); return (setIdOf(c.id) !== S.sid && !A ? 1e7 : 0) + (x ? (x[1] ? 1e5 + x[1].toUpperCase().charCodeAt(0) * 1e3 : 0) + +x[2] : 1e6); };
  const L = I.filter(x => (st.f === 'all' ? !x.b : x.r === st.f) && (!q || norm(x.c.name || x.c.n || '').includes(q) || norm(x.c.enn || '').includes(q) || norm(cNo(x.c)) === q)).sort((a, b) => st.sort === 'num' ? num(a.c) - num(b.c) : e0(b) - e0(a) || num(a.c) - num(b.c));
  put('stG', L.length ? `<div class="cgrid">${L.slice(0, st.max).map(x => { const c = x.c, n = m.get(c.id) || 0, h = setHit(c, lang, x.e), w = wishOf(h, lang), t = Object.assign(A ? asiaTile(c, lang) : h, x.r ? {rarity:x.r} : {}, x.e != null ? {eur:x.e} : {}); return cardTile(t, {lang:A ? 'en' : lang, act:'scard', key:c.id, qty:n, sub:A ? asiaSub(c) : '', loading:!P.done, extra:`${x.p ? `<div class="stx"><small>${perPack(x.p)}</small></div>` : ''}${x.b ? '' : `<div class="setb"><button type="button" data-sadd="${esc(c.id)}">${n ? '+ Další' : '+ Mám ji'}</button>${n ? '' : `<button type="button" data-swish="${esc(c.id)}" aria-pressed="${!!w}" aria-label="${w ? 'Odebrat z wishlistu' : 'Přidat do wishlistu'}">${w ? '♥' : '♡'}</button>`}</div>`}`}); }).join('')}</div>${L.length > st.max ? `<button type="button" class="btn ghost" data-stgm style="display:block;margin:18px auto 0">Ukázat další (${L.length - st.max})</button>` : ''}` : '<div class="empty">Taková karta v sadě není.</div>');
}

// ---------------- WISHLIST ----------------
const wishOf = (h, lang) => wish.find(w => sameCard(w, w.lang, h, lang)) || null;
const wishing = () => $('dlg').classList.contains('wishm');
const wishHits = () => wish.filter(x => { const v = hitValue(x, x.lang); return x.target > 0 && v > 0 && v <= x.target; });
function wishDot() { const on = wishHits().length > 0; document.querySelectorAll('.bnav [data-nav="sbirka"],.side [data-nav="wishlist"],.menu [data-nav="wishlist"],[data-tab="wishlist"]').forEach(a => a.classList.toggle('dot', on)); }
function wAdd(h, lang) {
  if (wishOf(h, lang)) return null;
  const x = {uid:uid(), id:h.id, en:h.en || undefined, name:h.name, localId:h.localId, image:h.image || null, rarity:h.rarity || null, eur:h.eur ?? null, setId:h.setId || setIdOf(h.id), setName:h.setName || '', lang, target:null, added:todayStr()};
  if (h.loc) x.loc = Object.assign({}, h.loc);
  wish.unshift(x); persistWish();
  if (!hitValue(x, lang)) { const jk = jaKey(x), c = jk && asiaCard(jk, lang); (c ? asiaFetch(c).then(() => { const n = asiaHit(c, lang, x.loc && x.loc.cn); x.eur = n.eur; Object.assign(x.loc, n.loc); }) : cardInfo(x.id).then(i => { x.eur = i.e; x.rarity = x.rarity || i.r; x.setName = x.setName || i.s; })).then(() => { persistWish(); if (view === 'wishlist' && !$('dlg').open) renderWish(); }).catch(() => {}); }
  return x;
}
function wRemove(u, quiet) { const i = wish.findIndex(x => x.uid === u); if (i < 0) return null; const [x] = wish.splice(i, 1); persistWish(); if (!quiet) toast(`Odebráno z wishlistu: ${(x.loc && x.loc.n) || x.name}`, () => { wish.splice(i, 0, x); persistWish(); render(); }); return {x, i}; }
async function wGot(u) {
  const r = wRemove(u, true); if (!r) return; const {x, i} = r, o = jaKey(x) ? (await loadAsia(x.lang).catch(() => null), await addJa(jaKey(x), 'manual', x.lang, x.loc && x.loc.cn)) : addOwned(x.id, x.lang, 'manual', null, x.vr);
  if (!o) { wish.splice(i, 0, x); persistWish(); toast('Kartu se nepodařilo přidat do sbírky.'); return; }
  closeSheet(); render(); toast(`Ve sbírce: ${(x.loc && x.loc.n) || x.name}`, () => { undoAdd(o.uid); wish.splice(i, 0, x); persistWish(); render(); });
}
const wState = x => { const v = hitValue(x, x.lang); if (!v) return 'Cenu neznám'; if (!(x.target > 0)) return ''; return v <= x.target ? `<b class="pos">✓ Pod cílem o ${kc(x.target - v)}</b>` : `Nad cílem o ${kc(v - x.target)}`; };
function wishBlock(u) { const x = wish.find(o => o.uid === u); if (!x) return ''; return `<h3 style="font-size:16px;margin-top:18px">Ve wishlistu</h3><div class="frow" style="margin-top:10px"><div class="field money"><label for="wTgt">Cílová cena</label><input type="number" id="wTgt" data-wt="${esc(u)}" min="0" step="1" inputmode="numeric" placeholder="${Math.round(hitValue(x, x.lang))}" value="${x.target ?? ''}"></div></div><p class="note">Až cena klesne na cílovou nebo níž, uvidíš to v Přehledu a u Wishlistu svítí tečka. Přidáno ${esc(fmtDate(x.added))}.</p>`; }
function renderWish() {
  const under = new Set(wishHits().map(x => x.uid)), L = wish.slice().sort((a, b) => under.has(b.uid) - under.has(a.uid)), tot = wish.reduce((a, x) => a + hitValue(x, x.lang), 0);
  $('v-wishlist').innerHTML = `<div class="hhead"><h1>Wishlist</h1>${wish.length ? '<button type="button" class="btn sm fire" data-wopenadd>+ Přidat kartu</button>' : ''}</div>
    ${wish.length ? `<div class="kpis" style="margin:0 0 18px"><div class="kpi"><span>Všechno dohromady</span><b>${kc(tot)}</b></div><div class="kpi"><span>Pod cílovou cenou</span><b class="${under.size ? 'pos' : ''}">${under.size} z ${wish.length}</b></div></div>${ntfBox()}
    <div class="cgrid">${L.map(x => cardTile(x, {mine:true, lang:x.lang, act:'wcard', key:x.uid, setLabel:((x.loc && x.loc.sn) || x.setName || '') + (x.lang !== 'en' ? ' · ' + langOf(x.lang).c : ''), extra:`<div class="wt${under.has(x.uid) ? ' ok' : ''}"><label class="money"><span>Cílová cena</span><input type="number" data-wt="${esc(x.uid)}" min="0" step="1" inputmode="numeric" placeholder="nastavit" value="${x.target ?? ''}"></label>${(t => t ? `<small>${t}</small>` : '')(wState(x))}</div>`})).join('')}</div>` :
    '<div class="emptyb"><h3>Wishlist je prázdný</h3><p>Přidej karty, které chceš, a nastav si cenu, za kterou bys je koupil. Až na ni klesnou, appka ti to ukáže.</p><button type="button" class="btn fire" data-wopenadd>Přidat kartu</button></div>'}`;
}

// ---------------- GRADING LIST ----------------
function cgMod(ref, i, f) { const r = cgRec(ref); if (!r) return; const L = cgList(r.x).map(c => Object.assign({}, c)); if (!L[i]) return; f(L[i]); r.x.cgs = L; delete r.x.cg; r.save(); if (view === 'grading') renderGrading(); }
function renderGrading() {
  const R = allRecs().filter(r => r.q > 0), eurOf = r => gEur(r.x, r.lang), sid = r => r.x.setId || setIdOf(r.x.id), cost = gradeFee(), K = rate();
  const A = R.flatMap(r => cgList(r.x).map((c, i) => { const eur = eurOf(r); return {r, c, i, eur, g:eur ? gradeCalc(c.psa, eur, sid(r), r.x, r.lang) : null}; }));
  const back = A.filter(a => a.c.real), sent = A.filter(a => a.c.sent && !a.c.real), home = A.filter(a => !a.c.sent && !a.c.real && a.g), by = (a, b) => b.g.ev - a.g.ev;
  const yes = home.filter(a => a.g.ev > 0).sort(by), edge = home.filter(a => a.g.ev <= 0 && a.g.best > 0).sort(by), no = home.filter(a => a.g.best <= 0).sort(by), nop = A.filter(a => !a.c.sent && !a.c.real && !a.g);
  const try_ = R.filter(r => !cgList(r.x).length && slabsOf(r.x).length < r.q && eurOf(r)).map(r => ({r, g:graded(eurOf(r), sid(r), r.x, r.lang)})).filter(x => x.g.psa10Profit > 0 && x.g.gradeProfit > 0).sort((a, b) => b.g.gradeProfit - a.g.gradeProfit).slice(0, 8);
  const row = (r, line, val, act) => `<div class="grw"><button type="button" class="gcard" data-cgshow="${esc(r.ref)}">${imgOf(r.x) ? `<img src="${esc(imgSrc(imgOf(r.x)))}" data-cid="${esc(r.x.id)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc((r.x.loc && r.x.loc.n) || r.x.name)}</b><small>${esc(r.sn)} · #${esc((r.x.loc && r.x.loc.l) || r.x.localId || '')}${r.lang !== 'en' ? ' · ' + esc(langOf(r.lang).c) : ''}</small><small>${line}</small></span></button><div class="ga">${val}${act}</div></div>`;
  const est = a => `Odhad PSA ${a.c.psa}${a.eur ? ` · raw ${kc(a.eur * K)} → ~${kcE(a.g.val(a.c.psa) * K)}` : ''}`, ev = a => `<b class="${a.g.ev > 0 ? 'pos' : 'neg'}">${kcs(a.g.ev * K)}</b>`;
  const send = a => `<button type="button" class="btn sm ghost" data-gsent="${esc(a.r.ref)}" data-i="${a.i}">Odesláno</button>`;
  const sel = a => `<select data-greal="${esc(a.r.ref)}" data-i="${a.i}" aria-label="Skutečná známka"><option value="">Známka…</option>${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}"${a.c.real === n ? ' selected' : ''}>PSA ${n}</option>`).join('')}</select>`;
  const part = (t, sub, L, f) => L.length ? `<div class="sh" style="margin-top:24px"><h2 style="font-size:18px">${t}</h2></div>${sub ? `<p class="mute" style="margin:-6px 0 10px;font-size:14px">${sub}</p>` : ''}<div class="grl">${L.map(f).join('')}</div>` : '';
  const hit = back.filter(a => a.c.real === a.c.psa).length, off = back.length ? back.reduce((s, a) => s + Math.abs(a.c.real - a.c.psa), 0) / back.length : 0;
  $('v-grading').innerHTML = `<div class="hhead"><h1>Vyplatí se poslat na PSA?</h1></div>
    ${A.length ? `<div class="kpis" style="margin:0 0 8px"><div class="kpi"><span>Vyplatí se poslat</span><b>${yes.length} ${plural(yes.length, 'karta', 'karty', 'karet')}</b></div><div class="kpi"><span>Grading a poštovné</span><b>${kc(yes.length * cost * K)}</b></div><div class="kpi"><span>Očekávaný zisk</span><b class="${yes.length ? 'pos' : ''}">${kcs(yes.reduce((s, a) => s + a.g.ev, 0) * K)}</b></div></div>` : '<div class="emptyb"><h3>Zatím nic změřeného</h3><p>Změř centering u karet ze sbírky a tady uvidíš, které se vyplatí poslat na grading a kolik by to stálo.</p><a class="btn fire" href="#centering">Změřit kartu</a></div>'}
    ${part('Poslat na grading', 'Zisk je po odečtení ceny karty bez známky i gradingu a počítá s tím, že známka často vyjde o stupeň níž.', yes, a => row(a.r, est(a), ev(a), send(a)))}
    ${part('Na hraně', 'Vyplatí se, jen když odhadnutá známka opravdu vyjde.', edge, a => row(a.r, est(a), ev(a), send(a)))}
    ${part('U gradera', 'Až se karta vrátí, zapiš skutečnou známku.', sent, a => row(a.r, `Odhad PSA ${a.c.psa} · odesláno ${fmtDate(a.c.sent)}`, sel(a), `<button type="button" class="lnk" data-gback="${esc(a.r.ref)}" data-i="${a.i}">Neodesláno</button>`))}
    ${part('Vrácené', `Odhad seděl přesně u ${hit} z ${back.length}${off ? `, průměrně byl vedle o ${dec(off)} ${off === 1 ? 'stupeň' : 'stupně'}` : ''}.`, back, a => row(a.r, `Odhad PSA ${a.c.psa} · skutečně PSA ${a.c.real}${a.eur ? ` · ~${kc(a.g.val(a.c.real) * K)}` : ''}`, `<b class="gr${a.c.real}">PSA ${a.c.real}</b>`, sel(a)))}
    ${part('Stojí za změření', 'Tyhle karty by se s dobrou známkou mohly vyplatit, ale ještě nemají odhad.', try_, x => row(x.r, `raw ${kc(eurOf(x.r) * K)} → PSA 10 ${x.g.r10 ? '' : '~'}${kcE(x.g.psa10 * K)}`, '', `<button type="button" class="btn sm ghost" data-cgown="${esc(x.r.ref)}">Změřit</button>`))}
    ${part('Nevyplatí se', '', no, a => row(a.r, est(a), ev(a), send(a)))}
    ${part('Bez ceny', 'U těchhle karet neznám cenu, takže výhodnost nespočítám.', nop, a => row(a.r, est(a), '', send(a)))}
    ${A.length || try_.length ? `<p class="note">Ceny gradovaných karet jsou odhad z ceny karty bez známky. Grading a poštovné ${kc(cost * K)} za kartu jde změnit v Nastavení.</p>` : ''}`;
}

function colClick(d, t) {
  const top = () => scrollTo(0, 0);
  const setCard = id => { const i = setSel.indexOf('|'), lang = setSel.slice(0, i), c = CJK(lang) ? AX(lang).byId.get(id) : cardIdx.byId.get(id); return c && {lang, c, h:setHit(c, lang, setP && setP.m.get(id))}; };
  if (d.lcr) { const box = t.closest('.lc'), S = box && lcState.get(box); if (S) { S.r = d.lcr; if (box.id === 'cardCh') cardR = d.lcr; else colR[colMode] = d.lcr; lcDraw(box); } }
  else if (d.colm) { colMode = d.colm; document.querySelectorAll('[data-colm]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.colm === colMode))); colChart(); }
  else if (d.sopen) { if (!setSel) setY = scrollY; setView = setTab === 'mine' && view === 'sady' && !setSel ? 'miss' : 'in'; setFil = 'miss'; setScope = 'base'; setSort = 'num'; location.hash = setHash(d.sopen); }
  else if (d.sback !== undefined) location.hash = 'sady';
  else if (d.sttab) { setTab = d.sttab; renderSets(); }
  else if (d.stera) { setEra = d.stera; setMax = 60; setFind = ''; if ($('setFindQ')) $('setFindQ').value = ''; renderSetAll(true); }
  else if (d.stmore !== undefined) { setMax += 120; renderSetAll(); }
  else if (d.stview) { setView = d.stview; $('v-sady').dataset.st = ''; renderSetOne(); }
  else if (d.strar) { st.f = d.strar; st.max = 60; st.q = ''; $('stQ').value = ''; stGrid(); $('stAll').scrollIntoView({behavior:RM.matches ? 'auto' : 'smooth', block:'start'}); }
  else if (d.stf) { st.f = d.stf; st.max = 60; stGrid(); }
  else if (d.stgm !== undefined) { st.max += 120; stGrid(); }
  else if (d.sfil) { setFil = d.sfil; renderSetOne(); }
  else if (d.sscope) { setScope = d.sscope; renderSetOne(); }
  else if (d.ssort) { setSort = d.ssort; renderSetOne(); }
  else if (d.scard && setSel) { const x = setCard(d.scard); if (x) openCard(x.h, x.lang); }
  else if (d.sadd && view === 'sady' && setSel && !$('scanOut')) { const x = setCard(d.sadd); if (!x) return true; (async () => { const o = CJK(x.lang) ? await addJa(d.sadd, 'manual', x.lang) : addOwned(d.sadd, x.lang, 'manual'); if (!o) return; const w = wishOf(x.h, x.lang), r = w && wRemove(w.uid, true); if (view === 'sady') renderSets(); toast(`Ve sbírce: ${(x.h.loc && x.h.loc.n) || x.h.name}`, () => { undoAdd(o.uid); if (r) { wish.splice(r.i, 0, r.x); persistWish(); } render(); }); })(); }
  else if (d.swish && setSel) { const x = setCard(d.swish); if (x) { const w = wishOf(x.h, x.lang); if (w) wRemove(w.uid); else { wAdd(x.h, x.lang); toast(`Ve wishlistu: ${(x.h.loc && x.h.loc.n) || x.h.name}`); } renderSetOne(); } }
  else if (d.wlast !== undefined) { if (!cgLast) return true; const w = wishOf(cgLast.h, cgLast.lang), b = document.querySelector('[data-wlast]'); if (w) wRemove(w.uid, true); else wAdd(cgLast.h, cgLast.lang); if (b) b.textContent = w ? '♡ Přidat do wishlistu' : '♥ Ve wishlistu'; }
  else if (d.wopenadd !== undefined) { sheet(''); $('dlg').classList.add('wishm'); openAddSheet(''); }
  else if (d.wcard) { const x = wish.find(o => o.uid === d.wcard); if (x) openCard(x, x.lang, {wish:x.uid}); }
  else if (d.wrm) { closeSheet(); wRemove(d.wrm); render(); }
  else if (d.wgot) wGot(d.wgot);
  else if (d.stsort) { statSort = d.stsort; document.querySelectorAll('[data-stsort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.stsort === statSort))); statTable(); }
  else if (d.gsent) cgMod(d.gsent, +d.i, c => { c.sent = todayStr(); });
  else if (d.gback) cgMod(d.gback, +d.i, c => { delete c.sent; });
  else return false;
  return true;
}


// ---------------- PRICE WATCH ----------------
// buy: cards in the wishlist with a target, boxes in settings.bw · sell: cards (x.sell) and boxes (b.sell) the user has
let wseen = load('pot.wseen.v1', []);
const bwList = () => settings.bw || (settings.bw = []);
const wPic = x => imgOf(x) ? `<img src="${esc(imgSrc(imgOf(x)))}" data-cid="${esc(x.id)}" alt="" loading="lazy">` : '<i></i>';
function watchItems() {
  const L = [], nm = x => (x.loc && x.loc.n) || x.name; let fix = false;
  wish.forEach(w => { const now = hitValue(w, w.lang); if (w.wpend && now > 0) { w.target = Math.round(now * 0.9); w.tb = now; delete w.wpend; fix = true; } if (w.target > 0) L.push({key:'w:' + w.uid, side:'buy', name:nm(w), sub:`Karta · ${(w.loc && w.loc.sn) || w.setName || ''}`, pic:wPic(w), now, t:w.target, tb:w.tb, act:`data-wcard="${esc(w.uid)}"`}); });
  if (fix) persistWish();
  allRecs().filter(r => r.q > 0 && r.x.sell > 0).forEach(r => L.push({key:'s:' + r.ref, side:'sell', name:nm(r.x), sub:`Karta · ${r.sn}${r.q > 1 ? ` · máš ${r.q}×` : ''}`, pic:wPic(r.x), now:hitValue(r.x, r.lang), t:r.x.sell, tb:r.x.tb, act:r.own ? `data-own="${esc(r.x.uid)}"` : `data-ohit="${esc(r.ref.slice(4))}"`}));
  boxes.filter(b => b.sell > 0).forEach(b => L.push({key:'b:' + b.uid, side:'sell', box:1, name:b.setName, sub:`${bkN(b.kind)}${b.qty > 1 ? ` · máš ${b.qty}×` : ''}`, pic:`<span class="bp">${rowPic(b.setId, b.kind, b.setName)}</span>`, now:boxD ? boxVal(b) : 0, t:b.sell, tb:b.tb, act:`data-mybox="${esc(b.uid)}"`}));
  bwList().forEach(w => { const b = boxD && boxCalc(w.sid, w.k); L.push({key:'k:' + w.uid, side:'buy', box:1, name:b ? b.s.n : w.n || w.sid, sub:bkN(w.k), pic:`<span class="bp">${rowPic(w.sid, w.k, w.n || '')}</span>`, now:b ? b.S : 0, t:w.t, tb:w.tb, act:`data-box="${esc(w.sid)}|${w.k}"`}); });
  L.forEach(x => { x.hit = x.now > 0 && (x.side === 'buy' ? x.now <= x.t : x.now >= x.t); x.gap = x.now > 0 ? (x.side === 'buy' ? x.now - x.t : x.t - x.now) / x.t : 9; });
  return L;
}
// one place to change any target; v = null stops watching
function setTarget(key, v) {
  const k = key.slice(0, 1), id = key.slice(2); v = v > 0 ? Math.round(v) : null;
  if (k === 'w') { const x = wish.find(o => o.uid === id); if (!x) return; if (v && !x.target) x.tb = hitValue(x, x.lang); x.target = v; delete x.wpend; persistWish(); }
  else if (k === 's') { const r = cgRec(id); if (!r) return; if (v) { if (!r.x.sell) r.x.tb = hitValue(r.x, r.lang); r.x.sell = v; } else { delete r.x.sell; delete r.x.tb; } r.save(); }
  else if (k === 'b') { const x = boxes.find(o => o.uid === id); if (!x) return; if (v) { if (!x.sell) x.tb = boxD ? boxVal(x) : null; x.sell = v; } else { delete x.sell; delete x.tb; } persistBoxes(); }
  else if (k === 'k') { const L = bwList(), i = L.findIndex(o => o.uid === id); if (i < 0) return; if (v) L[i].t = v; else L.splice(i, 1); save(LS.set, settings); }
  watchDot();
}
// a box someone wants to buy: one watch per set and product
function boxWatch(sid, k, v) {
  const L = bwList(), w = L.find(o => o.sid === sid && o.k === k), b = boxD && boxCalc(sid, k);
  if (w) return setTarget('k:' + w.uid, v);
  if (!(v > 0)) return; L.unshift({uid:uid(), sid, k, n:b ? b.s.n : sid, t:Math.round(v), tb:b ? b.S : null, added:todayStr()}); save(LS.set, settings); watchDot();
}
function watchDot() { const on = watchItems().some(x => x.hit); document.querySelectorAll('.side [data-nav="hlidani"],.menu [data-nav="hlidani"],[data-tab="hlidani"],.bnav [data-menu]').forEach(a => a.classList.toggle('dot', on)); }
const wCount = n => n === 1 ? 'hlídaná cena dosáhla' : n < 5 ? `${n} hlídané ceny dosáhly` : `${n} hlídaných cen dosáhlo`;
// after the prices are fresh: say once what newly crossed its line
async function watchCheck() {
  let L = watchItems(); if (!L.length) return watchDot();
  if (L.some(x => x.box) && !boxD) { try { await loadBoxes(); } catch {} L = watchItems(); }
  watchDot();
  const H = L.filter(x => x.hit).map(x => x.key), nw = H.filter(k => !wseen.includes(k));
  if (nw.length && view !== 'hlidani' && !$('dlg').open) toast(`${wCount(nw.length).replace(/^h/, 'H')} tvé hranice.`, () => { location.hash = 'hlidani'; }, 'Ukázat');
  wseen = H; save('pot.wseen.v1', wseen); if (view === 'domu' && nw.length) renderHome();
}
function wRow(x) {
  const d = x.now ? Math.abs(x.now - x.t) : 0, ch = x.tb > 0 && x.now ? (x.now - x.tb) / x.tb * 100 : null, buy = x.side === 'buy';
  const pct = x.now ? Math.max(4, Math.min(100, buy ? x.t / x.now * 100 : x.now / x.t * 100)) : 0;
  const line = !x.now ? 'Cenu zatím neznám' : x.hit ? `<b class="pos">✓ ${buy ? 'Pod' : 'Nad'} hranicí o ${kc(d)}</b>` : `${buy ? 'Musí zlevnit' : 'Musí zdražit'} o ${kc(d)} (${dec(d / x.now * 100, 0)} %)`;
  return `<div class="wrw${x.hit ? ' ok' : ''}"><button type="button" class="gcard" ${x.act}>${x.pic}<span><b>${esc(x.name)}</b><small>${esc(x.sub)}</small><small>Teď ${x.now ? kc(x.now) : '—'}${ch != null && Math.abs(ch) >= 0.5 ? ` · <em class="${(ch >= 0) === !buy ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'} ${dec(Math.abs(ch), 0)} % od nastavení</em>` : ''}</small></span></button>
    <div class="wside"><label class="money wtg"><span>${buy ? 'Koupit nejvýš za' : 'Prodat aspoň za'}</span><input type="number" min="0" step="1" inputmode="numeric" data-wtg="${esc(x.key)}" value="${Math.round(x.t)}"></label><small>${line}</small><i class="wbar"><i style="width:${pct}%"></i></i></div>
    ${x.side === 'sell' && x.hit ? `<button type="button" class="btn sm fire wsl" data-lst="${esc(x.key[0] === 'b' ? 'box:' + x.key.slice(2) : x.key.slice(2))}">Prodat</button>` : ''}<button type="button" class="ib wx" data-wrmv="${esc(x.key)}" aria-label="Přestat hlídat: ${esc(x.name)}">✕</button></div>`;
}
const wOpts = () => {
  const row = (act, ico, n, s, c) => `<button type="button" class="qa" ${act} style="--ac:${c}"><i>${ico}</i><span><b>${n}</b><small>${s}</small></span></button>`;
  return `${row('data-wpk="card"', NI.sbirka, 'Kartu ze sbírky, kterou chci prodat', 'Ozvu se, až zdraží na tvoji cenu', '#35d07f')}${row('data-wbuyc', NI.wishlist, 'Kartu, kterou chci koupit', 'Přidáš ji do wishlistu, ozvu se, až zlevní', '#3d8bff')}${row('data-wpk="buybox"', NI.boxy, 'ETB nebo box, který chci koupit', 'Ozvu se, až bude levnější', '#a06bff')}${boxes.length ? row('data-wpk="mybox"', NI.mojeboxy, 'Box, který mám doma a chci prodat', 'Ozvu se, až zdraží', '#ffc400') : ''}`;
};
function renderWatch() {
  const L = watchItems(), H = L.filter(x => x.hit), by = (a, b) => a.gap - b.gap, B = L.filter(x => !x.hit && x.side === 'buy').sort(by), S = L.filter(x => !x.hit && x.side === 'sell').sort(by), el = $('v-hlidani');
  if (L.some(x => x.box) && !boxD) loadBoxes().then(() => { if (view === 'hlidani' && !$('dlg').open) renderWatch(); }).catch(() => {});
  wseen = H.map(x => x.key); save('pot.wseen.v1', wseen); watchDot();
  const part = (t, sub, X) => X.length ? `<div class="sh" style="margin-top:22px"><h2 style="font-size:18px">${t}</h2><span class="mute" style="font-size:13px">${X.length}</span></div>${sub ? `<p class="mute" style="margin:-6px 0 10px;font-size:14px">${sub}</p>` : ''}<div class="grl">${X.map(wRow).join('')}</div>` : '';
  el.innerHTML = `<div class="hhead"><h1>Hlídání cen</h1>${L.length ? '<button type="button" class="btn sm fire" data-wadd>+ Hlídat</button>' : ''}</div>
    ${L.length ? `<div class="kpis" style="margin:0 0 4px"><div class="kpi"><span>Hlídáš</span><b>${L.length}</b></div><div class="kpi"><span>Dosáhlo hranice</span><b class="${H.length ? 'pos' : ''}">${H.length}</b></div></div>
      ${part('Dosáhlo hranice', 'Teď je ta správná chvíle.', H)}${part('Chci koupit', 'Nejblíž hranici nahoře.', B)}${part('Chci prodat', 'Nejblíž hranici nahoře.', S)}
      <p class="note">Ceny z Cardmarketu se obnovují jednou denně. Co dosáhne tvé hranice, uvidíš tady, v Přehledu a hned po otevření appky. Hranici změníš přepsáním čísla.</p>`
    : `<div class="emptyb"><h3>Zatím nic nehlídáš</h3><p>Řekni, za kolik chceš kartu nebo box koupit nebo prodat. Až na tu cenu dojde, appka ti to ukáže hned po otevření.</p><div class="qas" style="max-width:460px;margin:0 auto;text-align:left">${wOpts()}</div></div>`}`;
  animateIn(el);
}
function openWatchAdd() { sheet(`<div class="shd"><span class="grab"></span><h3>Co chceš hlídat?</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd qas">${wOpts()}</div>`); }
let wpK = 'card', wpQ = '';
function openWatchPick(k) {
  wpK = k; wpQ = '';
  sheet(`<div class="shd"><span class="grab"></span><h3>${k === 'card' ? 'Kterou kartu chceš prodat?' : k === 'buybox' ? 'Jaký box chceš koupit?' : 'Který box chceš prodat?'}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
    <div class="sbd">${k === 'mybox' ? '' : `<div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="wpQ" placeholder="${k === 'card' ? 'Hledej ve sbírce…' : 'Hledej sadu… 151, Prismatic, 30th'}" autocomplete="off"></div>`}<div id="wpL" class="grl" style="margin-top:12px"></div></div>`);
  renderWatchPick();
}
function renderWatchPick() {
  const el = $('wpL'); if (!el) return; const q = norm(wpQ), R = rate(), price = v => `<div class="ga"><b>${v ? kc(v) : '—'}</b></div>`;
  if (wpK === 'card') {
    const L = allRecs().filter(r => r.q > 0 && !(r.x.sell > 0) && (!q || norm(((r.x.loc && r.x.loc.n) || r.x.name) + ' ' + r.sn).includes(q))).map(r => ({r, v:hitValue(r.x, r.lang)})).sort((a, b) => b.v - a.v).slice(0, 60);
    el.innerHTML = L.length ? L.map(({r, v}) => `<div class="grw"><button type="button" class="gcard" data-wpick="${esc('s:' + r.ref)}">${wPic(r.x)}<span><b>${esc((r.x.loc && r.x.loc.n) || r.x.name)}</b><small>${esc(r.sn)}${r.q > 1 ? ` · ${r.q}×` : ''}</small></span></button>${price(v)}</div>`).join('') : `<div class="empty">${allRecs().some(r => r.q > 0) ? 'Nic takového ve sbírce nemáš.' : 'Sbírka je prázdná.'}</div>`;
  } else if (wpK === 'mybox') {
    if (!boxWait('wpL', renderWatchPick)) return;
    const L = boxes.filter(b => !(b.sell > 0));
    el.innerHTML = L.length ? L.map(b => `<div class="grw"><button type="button" class="gcard" data-wpick="${esc('b:' + b.uid)}"><span class="bp">${rowPic(b.setId, b.kind, b.setName)}</span><span><b>${esc(b.setName)}</b><small>${esc(bkN(b.kind))}</small></span></button>${price(boxVal(b))}</div>`).join('') : '<div class="empty">Všechny tvoje boxy už hlídáš.</div>';
  } else {
    if (!boxWait('wpL', renderWatchPick)) return;
    const have = new Set(bwList().map(w => w.sid + '|' + w.k)), L = boxD.sets.slice().sort((a, b) => (b.d || '').localeCompare(a.d || '')).filter(x => !q || norm(x.n).includes(q)).flatMap(x => BK.filter(([k]) => x.k[k] && !have.has(x.id + '|' + k)).map(([k]) => ({x, k}))).slice(0, 80);
    el.innerHTML = L.length ? L.map(({x, k}) => `<div class="grw"><button type="button" class="gcard" data-wpick="${esc('n:' + x.id + '|' + k)}"><span class="bp">${rowPic(x.id, k, x.n)}</span><span><b>${esc(x.n)}</b><small>${esc(bkN(k))}</small></span></button>${price(x.k[k].p * R)}</div>`).join('') : '<div class="empty">Taková sada tu není.</div>';
  }
}
// picked: a sensible first line, the user changes it right away
function watchPicked(key) {
  let name = '', now = 0, k2 = key;
  if (key.startsWith('n:')) { const [sid, k] = key.slice(2).split('|'), b = boxCalc(sid, k); if (!b) return; now = b.S; name = `${b.s.n} ${bkS(k)}`; boxWatch(sid, k, now * 0.9); k2 = 'k:' + bwList()[0].uid; }
  else if (key.startsWith('s:')) { const r = cgRec(key.slice(2)); if (!r) return; now = hitValue(r.x, r.lang); name = (r.x.loc && r.x.loc.n) || r.x.name; if (!now) { toast('U téhle karty neznám cenu, hranici napiš sám.'); } setTarget(key, now ? now * 1.15 : 1); }
  else if (key.startsWith('b:')) { const x = boxes.find(o => o.uid === key.slice(2)); if (!x) return; now = boxVal(x); name = `${x.setName} ${bkS(x.kind)}`; setTarget(key, now * 1.15); }
  closeSheet(); if (view !== 'hlidani') location.hash = 'hlidani'; else renderWatch();
  toast(`Hlídám: ${name}. Hranici uprav podle sebe.`);
  setTimeout(() => { const i = document.querySelector(`[data-wtg="${CSS.escape(k2)}"]`); if (i) { i.scrollIntoView({block:'center', behavior:RM.matches ? 'auto' : 'smooth'}); i.focus({preventScroll:true}); i.select(); } }, 350);
}
// in a card's detail (collection or opening) and in a box's detail
const sellBlock = ref => { const r = cgRec(ref); if (!r) return ''; const now = hitValue(r.x, r.lang); return `<div class="wblk"><div class="field money"><label for="wSell">Hlídat prodej: dej mi vědět, až bude stát aspoň</label><input type="number" id="wSell" min="0" step="1" inputmode="numeric" data-wtg="${esc('s:' + ref)}" placeholder="${now ? Math.round(now * 1.15) : 'cena'}" value="${r.x.sell || ''}"></div><button type="button" class="btn sm ghost" data-lst="${esc(ref)}" style="margin-top:10px;width:100%">Chci ji prodat: cena a hotový inzerát</button></div>`; };
function watchClick(d) {
  if (d.wadd !== undefined) { if (view !== 'hlidani') location.hash = 'hlidani'; openWatchAdd(); }
  else if (d.wpk) openWatchPick(d.wpk);
  else if (d.wpick) watchPicked(d.wpick);
  else if (d.wbuyc !== undefined) { sheet(''); $('dlg').classList.add('wishm', 'watchm'); openAddSheet(''); }
  else if (d.wrmv) {
    const L = watchItems(), x = L.find(o => o.key === d.wrmv); if (!x) return true; const t = x.t;
    setTarget(x.key, null); renderWatch(); toast(`Už nehlídám: ${x.name}`, () => { if (x.key.startsWith('k:')) { const [sid, k] = x.act.match(/data-box="([^"]+)"/)[1].split('|'); boxWatch(sid, k, t); } else setTarget(x.key, t); renderWatch(); });
  }
  else return false;
  return true;
}

// ---------------- STATS ----------------
function renderStats() {
  const T = totals();
  if (!openings.length) { $('v-statistiky').innerHTML = `<div class="hhead"><h1>Statistiky</h1></div><div class="emptyb"><h3>Zatím nic k měření</h3><p>Po prvních openingách tu uvidíš vývoj bilance, utrácení po měsících a nejvýnosnější sady.</p><a class="btn fire" href="#novy">Zapsat opening</a></div>`; return; }
  const bySet = {}, byProd = {}, byMonth = {};
  T.ev.forEach(({o, e}) => {
    const s = bySet[o.setName] = bySet[o.setName] || {spent:0, val:0, all:0, sc:0, n:0, paid:0, packs:0, sid:o.setId, prod:o.product, lang:o.lang}; const pk = Number(o.packs) || 0; s.n++; s.packs += pk; s.all += e.value; s.sc += e.score; if (!e.gift) { s.spent += e.price; s.val += e.value; s.paid += pk; }
    const p = byProd[o.product] = byProd[o.product] || {sc:0, n:0}; p.sc += e.score; p.n++;
    const m = (o.date || '').slice(0, 7); if (m) byMonth[m] = (byMonth[m] || 0) + e.price;
  });
  const sets_ = Object.entries(bySet).map(([n, s]) => ({n, sc:s.sc / s.n, roi:s.spent ? s.val / s.spent : null, bal:s.spent ? s.val - s.spent : null, cnt:s.n, all:s.all, paid:s.spent, packs:s.packs, sid:s.sid, prod:s.prod, lang:s.lang, pv:s.packs ? s.all / s.packs : null, pc:s.paid ? s.spent / s.paid : null})).sort((a, b) => b.sc - a.sc);
  statSets = sets_;
  const months = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  const maxM = Math.max(1, ...months.map(m => byMonth[m] || 0));
  const sorted = T.ev.slice().sort((a, b) => b.e.score - a.e.score);
  const prods = Object.entries(byProd).map(([k, p]) => ({n:prodOf(k).n, avg:p.sc / p.n, cnt:p.n})).sort((a, b) => b.avg - a.avg);
  const best = sets_[0], worst = sets_.length > 1 ? sets_[sets_.length - 1] : null, gifts = T.gifts;
  const sc = (x, lbl, c) => `<div class="stx2 ${c}"><small>${lbl}</small><div class="h">${CJK(x.lang) ? '' : prodImg(x.sid, x.prod, {any:true}) || (setLogo(x.sid) ? `<img src="${esc(setLogo(x.sid))}" alt="" class="logo">` : '')}<b>${esc(x.n)}</b></div><p>Hodnocení <b>${dec(Math.round(x.sc * 10) / 10)}</b> · karty za ${kc(x.all)}</p><small>${x.cnt} ${plural(x.cnt, 'opening', 'openingy', 'openingů')} · ${x.packs} ${plural(x.packs, 'balíček', 'balíčky', 'balíčků')}${x.pv != null ? ` · ${kc(x.pv)} na balíček` : ''}</small></div>`;
  $('v-statistiky').innerHTML = `<div class="hhead"><h1>Statistiky</h1><span class="mute" style="font-size:14px">${openings.length} ${plural(openings.length, 'opening', 'openingy', 'openingů')}</span></div>
    <div class="stmon"><div><small>Utratil jsi</small><b>${cnt(T.spent)}</b>${gifts ? `<span>a ${gifts} ${plural(gifts, 'opening', 'openingy', 'openingů')} jsi dostal</span>` : ''}</div><i aria-hidden="true">→</i><div><small>Vypadlo ti za</small><b>${cnt(T.val)}</b><span>${gifts ? `z dárků navíc karty za ${kc(T.giftV)}` : 'podle dnešních cen, i s bulkem'}</span></div><div class="r">${T.spent ? `<small>${T.bal >= 0 ? 'Jsi v plusu' : 'Jsi v minusu'}</small><b class="${T.bal >= 0 ? 'pos' : 'neg'}">${cnt(T.bal, 'kcs')}</b><span>${gifts ? 'dárky se nepočítají' : `vrátilo se ${Math.round(T.val / T.spent * 100)} %`}</span>` : '<small>Bilance</small><b>—</b><span>dárky se nepočítají</span>'}</div></div>
    <div class="kpis" style="margin:0 0 16px">
      <div class="kpi"><span>Balíček tě stál</span><b>${T.paidPacks ? kc(T.spent / T.paidPacks) : '—'}</b></div>
      <div class="kpi"><span>Z balíčku vypadne</span><b>${kc(T.all / Math.max(1, T.packs))}</b></div>
      <div class="kpi"><span>Průměrné hodnocení</span><b>${dec(Math.round(T.avg * 10) / 10)}</b></div>
      <div class="kpi"><span>Hitů celkem</span><b>${T.hits}</b></div>
    </div>
    ${best ? `<div class="g2 stbw" style="margin-bottom:16px">${sc(best, worst ? 'Nejlepší sada' : 'Tvoje sada', 'b')}${worst ? sc(worst, 'Nejhorší sada', 'w') : ''}</div>` : ''}
    ${T.buy.length ? '<div class="panel"><h3>Vývoj bilance</h3><svg class="chart" id="balChart" role="img" aria-label="Vývoj kumulativní bilance"></svg></div>' : ''}
    <div class="g2" style="margin-top:16px">
      <div class="panel"><h3>Utraceno po měsících</h3><div class="mbars">${months.map(m => `<div title="${kc(byMonth[m] || 0)}"><i style="height:${Math.max(2, (byMonth[m] || 0) / maxM * 100)}%;${byMonth[m] ? '' : 'background:var(--s3)'}"></i>${Number(m.slice(5))}.</div>`).join('')}</div></div>
      <div class="panel"><h3>Průměrné hodnocení podle produktu</h3><div class="bars">${prods.map(p => `<div class="bar"><span>${esc(p.n)}</span><div class="tr"><i style="width:${p.avg * 10}%"></i></div><b>${dec(p.avg)}</b></div>`).join('')}</div></div>
      <div class="panel"><h3>Nejlepší a nejhorší opening</h3><div style="display:grid;gap:12px">${openingCard(sorted[0].o, sorted[0].e)}${sorted.length > 1 ? openingCard(sorted[sorted.length - 1].o, sorted[sorted.length - 1].e) : ''}</div></div>
    </div>
    <div class="panel" style="margin-top:16px"><h3>Podle sady</h3><div class="chips" style="margin:-4px 0 12px">${ST_SORT.map(([k, n]) => `<button type="button" class="chip" data-stsort="${k}" aria-pressed="${statSort === k}">${n}</button>`).join('')}</div><div id="stTab"></div><p class="note">Na balíček: kolik v průměru vypadlo proti tomu, kolik tě balíček stál. Dárky se do bilance nepočítají.</p></div>`;
  statTable();
  animateIn($('v-statistiky'));
  drawChart(T.buy);
}
let statSets = [], statSort = 'sc';
const ST_SORT = [['sc', 'Hodnocení'], ['roi', 'Návratnost'], ['bal', 'Bilance'], ['pv', 'Na balíček'], ['paid', 'Utraceno'], ['cnt', 'Počet']];
function statTable() {
  const el = $('stTab'); if (!el) return; const k = statSort, L = statSets.slice().sort((a, b) => (b[k] ?? -1e9) - (a[k] ?? -1e9));
  el.innerHTML = `<div class="sttab">${L.map((x, i) => `<div class="str"><span class="rk">${i + 1}</span><span class="n"><b>${esc(x.n)}</b><small>${x.cnt}× · ${x.packs} ${plural(x.packs, 'balíček', 'balíčky', 'balíčků')} · ${x.paid ? `utraceno ${kc(x.paid)}` : 'dárek'}</small></span><span class="spp">${x.pv != null ? `<b>${kc(x.pv)}</b><small>${x.pc != null ? `za ${kc(x.pc)}` : 'dárek'}</small>` : '<small>—</small>'}</span><span class="sbl">${k === 'sc' ? `<b>${dec(Math.round(x.sc * 10) / 10)}</b><small>z 10</small>` : x.bal == null ? '<b>—</b><small>dárek</small>' : `<b class="${x.bal >= 0 ? 'pos' : 'neg'}">${kcs(x.bal)}</b><small>${Math.round(x.roi * 100)} %</small>`}</span></div>`).join('')}</div>`;
}
let chartRO = null;
function drawChart(ev) {
  const svg = $('balChart'); if (!svg) return;
  const pts = ev.slice().sort((a, b) => (a.o.date || '').localeCompare(b.o.date || '') || (a.o.createdAt || 0) - (b.o.createdAt || 0));
  let acc = 0; const data = [{v:0, d:''}].concat(pts.map(x => ({v:acc += x.e.profit, d:x.o.date, n:x.o.setName})));
  const draw = () => {
    const W = svg.clientWidth || 600, H = svg.clientHeight || 240, pad = {l:8, r:8, t:20, b:24};
    const min = Math.min(0, ...data.map(d => d.v)), max = Math.max(0, ...data.map(d => d.v)), span = max - min || 1;
    const x = i => pad.l + (data.length < 2 ? 0 : i / (data.length - 1)) * (W - pad.l - pad.r);
    const y = v => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);
    const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
    const area = `${line}L${x(data.length - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;
    const last = data[data.length - 1];
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><linearGradient id="cl" x1="0" x2="1"><stop offset="0" stop-color="#ff2d55"/><stop offset=".5" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ffc400"/></linearGradient><linearGradient id="ca" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff7a1a" stop-opacity=".35"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></linearGradient></defs>
      <line x1="${pad.l}" x2="${W - pad.r}" y1="${y(0)}" y2="${y(0)}" stroke="rgb(255 255 255/.15)" stroke-dasharray="4 5"/>
      <text x="${W - pad.r}" y="${y(0) - 6}" fill="#a19bad" font-size="11" text-anchor="end">0 Kč</text>
      <path d="${area}" fill="url(#ca)"/><path d="${line}" fill="none" stroke="url(#cl)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      ${data.map((d, i) => i ? `<circle cx="${x(i)}" cy="${y(d.v)}" r="4" fill="#0b0a10" stroke="#ff7a1a" stroke-width="2"><title>${esc(fmtDate(d.d))} · ${esc(d.n)} · ${kcs(d.v)}</title></circle>` : '').join('')}
      <text x="${x(data.length - 1) - 6}" y="${Math.max(14, y(last.v) - 10)}" fill="#f6f4f8" font-size="13" font-weight="700" text-anchor="end">${esc(kcs(last.v))}</text>`;
  };
  if (chartRO) chartRO.disconnect();
  chartRO = new ResizeObserver(draw); chartRO.observe(svg);
}

// ---------------- settings ----------------
function openSettings() {
  sheet(`<div class="shd"><span class="grab"></span><h3>Nastavení</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd settings">
    <h3 style="font-size:16px">Záloha historie</h3><p class="mute" style="font-size:14px;margin:6px 0 10px">Historie je uložená v tomto zařízení (${openings.length} ${plural(openings.length, 'opening', 'openingy', 'openingů')}). Zálohou ji přeneseš do jiného telefonu nebo prohlížeče.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm fire" id="exportBtn">Zálohovat</button><label class="btn sm" for="importF" style="cursor:pointer">Obnovit ze zálohy</label><input type="file" id="importF" accept="application/json,.json" hidden></div>
    <h3 style="font-size:16px;margin-top:22px">Koeficient ceny podle jazyka</h3><p class="mute" style="font-size:14px;margin:6px 0 0">Cena anglické karty × koeficient. Uprav podle toho, co vidíš na Cardmarketu.</p>
    <div class="frow">${LANGS.filter(l => l.k !== 'en').map(l => `<div class="field"><label for="co_${l.k}">${l.n}</label><input type="number" step="0.05" min="0" id="co_${l.k}" value="${coef(l.k)}"></div>`).join('')}</div>
    <h3 style="font-size:16px;margin-top:22px">Výpočty</h3>
    <div class="frow">
      <div class="field money"><label for="sBulk">Bulk za balíček</label><input type="number" id="sBulk" min="0" step="1" value="${settings.bulk}"></div>
      <div class="field"><label for="sGrade">Cena gradingu za kartu (EUR)</label><input type="number" id="sGrade" min="0" step="1" value="${settings.gradeCost}"></div>
      <div class="field money"><label for="sShip">Poštovné za kartu, tam i zpátky</label><input type="number" id="sShip" min="0" step="10" value="${settings.gradeShip ?? 150}"></div>
      <div class="field money"><label for="sBud">Měsíční rozpočet (prázdné = vypnuto)</label><input type="number" id="sBud" min="0" step="50" value="${budget() || ''}"></div>
      <div class="field"><label for="sCz">České ceny v % Cardmarketu (prázdné = vypnuto)</label><input type="number" id="sCz" min="10" max="300" step="1" inputmode="numeric" value="${settings.czK > 0 ? Math.round(settings.czK * 100) : ''}" placeholder="${(czStats().k && Math.round(czStats().k * 100)) || 'třeba 85'}"></div>
      <div class="field"><label for="sRate">Kurz Kč/EUR (prázdné = ECB ${dec(rateInfo.rate, 3)})</label><input type="number" id="sRate" min="0" step="0.01" value="${settings.rateManual || ''}"></div>
    </div>
    <p class="note">Grading: 49 € odpovídá službě <a href="https://www.zardo.cards/p/psa-value-eu-asistovany-grading" target="_blank" rel="noopener">PSA Value EU přes Zardo Cards</a> (1 199 Kč i s cestou do Frankfurtu a zpět, prosinec 2026). Poštovné je balík k nim a od nich.</p>
    <p class="note">${(st => st.k ? `České ceny: podle ${st.n} cen z Vintedu a Bazoše, které jsi u karet zapsal, se karty v Česku prodávají asi za ${dec(st.k * 100, 0)} % ceny z Cardmarketu.` : `České ceny: u karty v části „Kolik stojí v Česku“ zapiš, za kolik ji vidíš na Vintedu nebo Bazoši. Od tří cen ti aplikace spočítá, jak se české ceny liší od Cardmarketu${st.n ? ` (zatím ${st.n})` : ''}.`)(czStats())} Karty, u kterých máš vlastní cenu, se počítají vždy s ní.</p>
    <div id="piB">${piHTML()}</div>
   </div>
   <div class="sft"><button type="button" class="btn sm ghost" id="sReset">Výchozí</button><span class="sp"></span><button type="button" class="btn sm fire" id="sSave">Uložit</button></div>`);
}
async function exportData() {
  const json = JSON.stringify({app:'denik-openingu', v:3, exported:new Date().toISOString(), openings, owned, wish, boxes, trades, settings}, null, 2);
  const name = `openingy-${todayStr()}.json`;
  try {
    const file = new File([json], name, {type:'application/json'});
    if (navigator.canShare && navigator.canShare({files:[file]}) && /iphone|ipad|android/i.test(navigator.userAgent)) { await navigator.share({files:[file], title:'Záloha openingů'}); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = Object.assign(document.createElement('a'), {href:URL.createObjectURL(new Blob([json], {type:'application/json'})), download:name});
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('Záloha stažena.');
}

// ---------------- sheet, toast, confetti, tilt ----------------
const camMode2 = on => document.documentElement.classList.toggle('cams', on); // nothing is drawn behind the camera
function sheet(html) { const d = $('dlg'); if (gs) gs = slEd = null; stopCam(); scanStop(); camMode2(html.includes('id="cam"')); if (html.includes('id="cam"')) clearTimeout(camIdle); d.classList.remove('pick', 'wishm'); d.innerHTML = html; if (!d.open) d.showModal(); }
function closeSheet() { const d = $('dlg'); stopCam(); if (d.open) d.close(); }
function toast(t, undo, label) {
  $('toastT').textContent = t; undoFn = undo || null; $('toastU').hidden = !undo; $('toastU').textContent = label || 'Zpět';
  const el = $('toast'); el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, undo ? 6000 : 3000);
}
function confetti(on) {
  if (RM.matches) return;
  const cv = on || $('confetti'), ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = ['#ff2d55', '#ff7a1a', '#ffc400', '#33e0ff', '#6bff95', '#ff6bcb', '#ffffff'];
  const P = Array.from({length:160}, () => ({x:innerWidth / 2 + (Math.random() - .5) * 120, y:innerHeight * .45, vx:(Math.random() - .5) * 16, vy:-Math.random() * 16 - 6, s:Math.random() * 7 + 4, r:Math.random() * 6, vr:(Math.random() - .5) * .4, c:cols[Math.random() * cols.length | 0]}));
  const t0 = performance.now();
  const f = now => {
    const t = now - t0; ctx.clearRect(0, 0, innerWidth, innerHeight);
    P.forEach(p => { p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - t / 2400); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
    if (t < 2400) requestAnimationFrame(f); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(f);
}
// ---- living backgrounds: one small canvas engine for banners, the big hit and the welcome screen ----
// kind: ember, bolt, stars, snow, rain, rise. Runs at 30 pictures a second, only while it can be seen
const FX_C = {ember:[18, 32, 46], bolt:[190, 265, 50], stars:[285, 190, 45], snow:[205, 215, 225], rain:[215, 255, 200], rise:[140, 95, 165]};
function fxRun(cv, o) {
  if (!cv || RM.matches) return () => {}; const c = cv.getContext('2d'), dpr = Math.min(1.5, devicePixelRatio || 1), R = Math.random; let W = 0, H = 0, kind = '', P = [], B = [], next = 0, last = 0, seen = true, dead = false;
  const fit = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const hue = () => { const h = FX_C[kind] || FX_C.stars; return h[R() * h.length | 0] + R() * 12 - 6; };
  const mk = first => {
    if (kind === 'stars') { const a = R() * 6.283; return {a, d:first ? R() * W * .6 : 6 + R() * 30, s:1.012 + R() * .02, h:hue(), r:R() * 1.4 + .6}; }
    if (kind === 'snow') return {x:R() * W, y:first ? R() * H : -8, s:R() * .9 + .35, r:R() * 2.4 + .9, w:R() * 6, h:hue()};
    if (kind === 'rain') return {x:R() * (W + 60), y:first ? R() * H : -30, s:R() * 5 + 5, l:R() * 16 + 10, h:hue()};
    return {x:R() * W, y:first ? R() * H : H + 8, s:R() * (kind === 'rise' ? 2.6 : 1.2) + .5, r:R() * 2 + .7, l:R() * 26 + 10, w:R() * 6, h:hue()};
  };
  const dot = (x, y, r, h, a) => { c.fillStyle = `hsl(${h} 100% 65% / ${a * .25})`; c.beginPath(); c.arc(x, y, r * 3.4, 0, 7); c.fill(); c.fillStyle = `hsl(${h} 100% 86% / ${a})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  const line = (x, y, X, Y, w, h, a) => { c.lineWidth = w; c.strokeStyle = `hsl(${h} 100% 75% / ${a})`; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); };
  // lightning: a broken line with a few branches
  const bolt = () => { const L = [], go = (x, y, X, Y, k) => { const n = 9, p = [[x, y]]; for (let i = 1; i <= n; i++) p.push([x + (X - x) * i / n + (i < n ? (R() - .5) * 34 / k : 0), y + (Y - y) * i / n + (i < n ? (R() - .5) * 14 / k : 0)]); L.push({p, k}); if (k < 2) for (let i = 2; i < n; i++) if (R() < .3) go(p[i][0], p[i][1], p[i][0] + (R() - .5) * 130, p[i][1] + R() * 90 + 20, k + 1); }; const x = W * (.35 + R() * .6); go(x, -5, x + (R() - .5) * W * .35, H * (.6 + R() * .45), 1); return {L, t:1, h:hue()}; };
  const f = t => {
    if (dead || !cv.isConnected) { io.disconnect(); return; } requestAnimationFrame(f); if (t - last < 31 || !seen || document.hidden || (o.pause && o.pause())) return; last = t;
    const k = o.kind(); if (k !== kind) { kind = k; const n = Math.round(Math.min(W * H / 2600, 90) * ({bolt:.35, stars:1, snow:.8, rain:.55, rise:.6, ember:.6}[k] || 1)); P = Array.from({length:Math.max(10, n)}, () => mk(true)); B = []; next = t + 250; }
    if (cv.clientWidth !== W || cv.clientHeight !== H) fit(); if (!W) return;
    c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; const cx = W * (o.cx ?? .78), cy = H * .5;
    P.forEach((p, i) => {
      if (kind === 'stars') { const d = p.d; p.d = p.d * p.s + .5; const x = cx + Math.cos(p.a) * p.d, y = cy + Math.sin(p.a) * p.d; line(cx + Math.cos(p.a) * d * .97, cy + Math.sin(p.a) * d * .97, x, y, p.r, p.h, Math.min(.85, p.d / 130)); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) P[i] = mk(); }
      else if (kind === 'snow') { p.y += p.s; p.x += Math.sin(t / 1400 + p.w) * .45; dot(p.x, p.y, p.r, p.h, .75); if (p.y > H + 8) P[i] = mk(); }
      else if (kind === 'rain') { p.y += p.s; p.x -= p.s * .22; line(p.x, p.y, p.x + p.l * .22, p.y - p.l, 1.5, p.h, .5); if (p.y > H + 30) P[i] = mk(); }
      else if (kind === 'rise') { p.y -= p.s * 1.5; line(p.x, p.y, p.x, p.y + p.l, 2, p.h, .5 * Math.min(1, p.y / (H * .4))); if (p.y < -30) P[i] = mk(); }
      else { p.y -= p.s; p.x += Math.sin(t / 700 + p.w) * .7; dot(p.x, p.y, p.r, p.h, Math.max(0, Math.min(1, p.y / (H * .6)) * (.55 + .35 * Math.sin(t / 160 + p.w)))); if (p.y < -8) P[i] = mk(); }
    });
    if (kind === 'bolt') { if (t > next) { B.push(bolt()); next = t + (R() < .3 ? 90 : 900 + R() * 1500); } B = B.filter(b => (b.t -= .09) > 0); B.forEach(b => { if (b.t > .85) { c.fillStyle = `hsl(${b.h} 100% 75% / .07)`; c.fillRect(0, 0, W, H); } b.L.forEach(({p, k}) => { for (const [w, a] of [[9 / k, .13], [3.6 / k, .4], [1.3, 1]]) { c.lineWidth = w; c.strokeStyle = `hsl(${b.h} 100% ${w < 2 ? 95 : 70}% / ${a * b.t})`; c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); } }); }); }
  };
  const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }); io.observe(cv); requestAnimationFrame(f); return () => { dead = true; };
}
// numbers that run up to their value
function runUp(el, v, ms = 900, fmt = kc) { if (!el) return; if (RM.matches) { el.textContent = fmt(v); return; } const t0 = performance.now(), f = t => { if (!el.isConnected) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)), q = 1 - (1 - k) ** 4; el.textContent = fmt(v * q); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
// sparks from under the finger on the main buttons
if (!RM.matches) document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.btn.fire,.qk,.bn .btn,.bnav [data-plus],.shutter'); if (!b || b.disabled || !b.animate) return;
  const host = b.closest('dialog') || document.body, box = document.createElement('div'); box.className = 'spk'; box.style.left = e.clientX + 'px'; box.style.top = e.clientY + 'px'; host.append(box);
  for (let i = 0; i < 12; i++) { const s = document.createElement('i'), a = i / 12 * 6.283 + Math.random() * .4, d = 34 + Math.random() * 46; s.style.background = ['#ffc400', '#ff7a1a', '#ff2d55', '#fff'][i % 4]; box.append(s); s.animate([{transform:`rotate(${a}rad) translateX(6px) scaleX(1)`, opacity:1}, {transform:`rotate(${a}rad) translateX(${d}px) scaleX(.2)`, opacity:0}], {duration:380 + Math.random() * 240, easing:'cubic-bezier(.1,.8,.3,1)', fill:'forwards'}); }
  setTimeout(() => box.remove(), 700);
}, {passive:true});
// an expensive card was added: the whole screen celebrates for a moment, a tap ends it
const hitSeen = new Set();
async function bigHit(h, lang, v0, note) {
  const key = (h.loc && h.loc.id || h.id) + '|' + (note || ''); if (RM.matches || hitSeen.has(key)) return; let v = v0 || hitValue(h, lang);
  if (!v && h.id && !isAsiaId(h.id)) { await cardInfo(h.id).catch(() => {}); await sleep(30); v = hitValue(h, lang); } if (!(v >= 500) || hitSeen.has(key) || document.querySelector('.hitd')) return; hitSeen.add(key);
  const d = document.createElement('dialog'); d.className = 'hitd'; d.setAttribute('aria-label', 'Velký hit'); d.innerHTML = `<canvas class="hfx" aria-hidden="true"></canvas><div class="ray" aria-hidden="true"></div><div class="hc">${imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h), 'high'))}" alt="">` : ''}<i class="foil"></i></div><b class="ht">${v >= 5000 ? 'OBŘÍ HIT!' : v >= 1500 ? 'MEGA HIT!' : 'PECKA!'}</b><span class="hn">${esc(note ? note + ' ' : '')}${esc(isJaLoc(h.loc) ? h.name : (h.loc && h.loc.n) || h.name)}</span><b class="hp"></b><canvas class="hcf" aria-hidden="true"></canvas>`;
  document.body.append(d); const end = () => { if (!d.isConnected || d.classList.contains('out')) return; d.classList.add('out'); setTimeout(() => { d.close(); d.remove(); }, 260); };
  d.addEventListener('click', end); d.addEventListener('cancel', e => { e.preventDefault(); end(); }); d.showModal(); fxRun(d.querySelector('.hfx'), {kind:() => v >= 1500 ? 'bolt' : 'ember', cx:.5}); runUp(d.querySelector('.hp'), v, 1300); setTimeout(() => { if (d.isConnected) confetti(d.querySelector('.hcf')); }, 420); setTimeout(end, 3200);
  if (navigator.vibrate) try { navigator.vibrate([30, 40, 80]); } catch {}
}
if (location.hostname === 'localhost') { window.__hit = bigHit; window.__ev = evaluate; window.__gr = {PI, openCard, piGet, piClean, piLoad, piAll, piTodo, gradeVal, AX, setIdOf, rate}; }

// the hero cards and banners lean after the phone (Android gives the tilt without asking) or the mouse
if (!RM.matches) {
  let tl = 0; const lean = (x, y) => { const n = performance.now(); if (n - tl < 33) return; tl = n; document.querySelectorAll('#heroFan,.bn.on').forEach(e => { e.style.setProperty('--gx', x.toFixed(3)); e.style.setProperty('--gy', y.toFixed(3)); }); }, c1 = v => Math.max(-1, Math.min(1, v));
  if (matchMedia('(pointer:coarse)').matches && window.DeviceOrientationEvent && !DeviceOrientationEvent.requestPermission) { let b0 = null; addEventListener('deviceorientation', e => { if (view !== 'domu' || e.gamma == null) return; b0 = b0 == null ? e.beta : b0 * .98 + e.beta * .02; lean(c1(e.gamma / 25), c1((e.beta - b0) / 25)); }, {passive:true}); }
  else addEventListener('pointermove', e => { if (view === 'domu') lean(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, {passive:true});
}
if (matchMedia('(hover:hover) and (pointer:fine)').matches && !RM.matches) {
  document.addEventListener('pointermove', e => {
    const ct = e.target.closest && e.target.closest('[data-tilt]'); if (!ct) return;
    const im = ct.querySelector('.cimg'); if (!im) return;
    const r = im.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    im.style.setProperty('--rx', `${(px - .5) * 18}deg`); im.style.setProperty('--ry', `${(.5 - py) * 18}deg`);
    im.style.setProperty('--px', `${px * 100}%`); im.style.setProperty('--py', `${py * 100}%`);
  }, {passive:true});
  document.addEventListener('pointerout', e => {
    const ct = e.target.closest && e.target.closest('[data-tilt]'); if (!ct || ct.contains(e.relatedTarget)) return;
    const im = ct.querySelector('.cimg'); if (im) { im.style.setProperty('--rx', '0deg'); im.style.setProperty('--ry', '0deg'); }
  });
}
document.addEventListener('error', e => {
  const im = e.target; if (!(im instanceof HTMLImageElement)) return;
  if (im.closest('.lg')) { const s = document.createElement('span'); s.className = 'tx'; s.textContent = im.alt || ''; im.replaceWith(s); }
  else if (im.classList.contains('logo')) im.remove();
  else if (im.src.startsWith(WSRV) && !im.dataset.dir) { im.dataset.dir = 1; im.src = decodeURIComponent(im.src.slice(WSRV.length).replace(/&w=\d+$/, '')); } // the resizing proxy is down: take the original
  else { im.style.visibility = 'hidden'; if (im.dataset.cid && !im.dataset.fb) { im.dataset.fb = 1; fixImage(im.dataset.cid); } }
}, true);

// ---------------- CENTERING ----------------
// measures the printed borders of a straightened card, looks for whitening along edges and corners
// and turns it into a PSA/BGS estimate
const CG_S = 12, CG_M = 24, CG_W = 63 * CG_S, CG_H = 88 * CG_S; // px per mm, margin around the card
let cg = {card:null, front:null, back:null, side:'front', surf:0, sel:null, corners:false, busy:false}, cgSide = 'front', camMode = 'scan', cgNew = false, cgFlow = false, cgTry = null;

// PSA: official grading standards (front / back, worse axis). BGS: Beckett scale.
const PSA_C = [[10, 55, 75], [9, 60, 90], [8, 65, 90], [7, 70, 90], [6, 80, 90], [5, 85, 90], [3, 90, 90]];
const BGS_C = [[10, 51.5, 55], [9.5, 55, 60], [9, 55, 70], [8.5, 57.5, 75], [8, 60, 80], [7.5, 62.5, 85], [7, 65, 90], [6, 70, 95], [5, 75, 95], [4, 80, 100], [3, 85, 100]];
const cgTab = (T, v, back, low) => { const r = T.find(x => v <= x[back ? 2 : 1] + 0.05); return r ? r[0] : low; };
const CG_SURF = [['Čistý', 10, 9.5], ['Drobné škrábance', 9, 9], ['Viditelné škrábance', 7, 7.5], ['Ohyb, prasklina', 4, 4.5]];
const CG_PART = {t:'horní hrana', r:'pravá hrana', b:'dolní hrana', l:'levá hrana', tl:'levý horní roh', tr:'pravý horní roh', br:'pravý dolní roh', bl:'levý dolní roh'};
const CG_LINE = {ol:'Levá hrana karty', or:'Pravá hrana karty', ot:'Horní hrana karty', ob:'Dolní hrana karty', il:'Levý okraj tisku', ir:'Pravý okraj tisku', it:'Horní okraj tisku', ib:'Dolní okraj tisku'};

const cvData = cv => { const c = cv.getContext('2d', {willReadFrequently:true}).getImageData(0, 0, cv.width, cv.height); return {w:cv.width, h:cv.height, d:c.data}; };
const dataCv = im => { const c = document.createElement('canvas'); c.width = im.w; c.height = im.h; c.getContext('2d', {willReadFrequently:true}).putImageData(new ImageData(im.d, im.w, im.h), 0, 0); return c; };
// scanner: the card on a photo, straightened (null when its edges are not clear)
async function cardFromPhoto(cv, cam, quad, own) {
  try { const r = await eyeDo('card', () => ({im:cvData(cv), cam, quad, W:CG_W, H:CG_H, own}), a => [a.im.d.buffer], a => Vision.card(a.im, a.cam, a.quad, a.W, a.H, a.own)); return r && {cv:dataCv(r.im), q:r.q, full:r.full}; } catch { return null; }
}

// ---- measuring ----
// hand: corners set by the finger
async function cgMeasure(src, quad, cam, hand) {
  const {q, ok, c, b, wear, glare, noise} = await eyeDo('measure', () => ({im:cvData(src), quad, cam, o:{W:CG_W, H:CG_H, M:CG_M, q:hand}}), a => [a.im.d.buffer], a => Vision.measure(a.im, a.quad, a.cam, a.o)), dm = 2.5 * CG_S, k = {};
  // a side counts only when the end of the border was really seen; otherwise its line is just a starting point for the finger
  for (const x of 'lrtb') k[x] = ok && b[x].v != null && b[x].conf >= 0.3 && b[x].v > 0.6 * CG_S && b[x].v < 7.5 * CG_S;
  const g = x => k[x] ? b[x].v : dm;
  return {src, q, ok, noise:noise || 0, cv:dataCv(c), L:{ol:0, or:0, ot:0, ob:0, il:g('l'), ir:g('r'), it:g('t'), ib:g('b')}, k, sure:{}, wear, glare,
    ppm:(Vision.dist(q[0], q[1]) + Vision.dist(q[3], q[2])) / 126, tilt:Math.abs((b.l.slope - b.r.slope) / 2) * 180 / Math.PI};
}
// the frame whose centering lies in the middle of all of them, and how far the frames were apart
function cgMid(F) {
  const R = F.map(cgRatios), m = k => [...R.map(r => r[k])].sort((a, b) => a - b)[R.length >> 1], lr = m('lr'), tb = m('tb');
  let i = 0; R.forEach((r, j) => { if (Math.abs(r.lr - lr) + Math.abs(r.tb - tb) < Math.abs(R[i].lr - lr) + Math.abs(R[i].tb - tb)) i = j; });
  const sp = Math.max(Math.max(...R.map(r => r.lr)) - Math.min(...R.map(r => r.lr)), Math.max(...R.map(r => r.tb)) - Math.min(...R.map(r => r.tb)));
  return Object.assign(F[i], {multi:{n:F.length, sp}});
}
function cgRatios(p) {
  const L = p.L, l = Math.max(0.1, L.il - L.ol), r = Math.max(0.1, L.ir - L.or), t = Math.max(0.1, L.it - L.ot), b = Math.max(0.1, L.ib - L.ob), lr = 100 * l / (l + r), tb = 100 * t / (t + b);
  // measuring error: ~0.35 source pixel on each side
  const u = 35 / (Math.max(3, p.ppm) * Math.min(l + r, t + b) / CG_S), off = v => Math.max(v, 100 - v);
  // 'odd' = so far off that a wrong line is likelier than such a miscut: the person confirms it first
  const ax = (a, c, v, n) => !p.k[a] || !p.k[c] ? 'no' : off(v) > 72 && !p.sure[n] ? 'odd' : 'ok', A = {lr:ax('l', 'r', lr, 'lr'), tb:ax('t', 'b', tb, 'tb')};
  const good = [A.lr === 'ok' ? off(lr) : 0, A.tb === 'ok' ? off(tb) : 0], worst = Math.max(...good);
  return {l:l / CG_S, r:r / CG_S, t:t / CG_S, b:b / CG_S, lr, tb, A, worst:worst || null, all:good[0] > 0 && good[1] > 0, u};
}
// whitening seen on corners/edges -> sub-grades; a photo never proves more than 9.5
function cgWear(p) {
  const out = {corners:0, edges:0, list:[], blind:[], off:!p.ok};
  if (p.ok) for (const [k, v] of Object.entries(p.wear.parts)) {
    if (!v.seen) { out.blind.push(k); continue; }
    if (!v.bad || (v.worst < 45 && v.bad < 0.8)) continue;
    out[k.length === 2 ? 'corners' : 'edges'] += v.bad * (v.worst < 55 ? 0.5 : 1);
    out.list.push({k, mm:v.bad, strong:v.worst >= 55});
  }
  const c = out.corners, e = out.edges;
  out.cs = c <= 0.4 ? 9.5 : c < 1.2 ? 9 : c < 2.2 ? 8.5 : c < 4 ? 8 : c < 8 ? 7 : 6;
  out.es = e <= 0.5 ? 9.5 : e < 2 ? 9 : e < 4 ? 8.5 : e < 7 ? 8 : e < 14 ? 7 : e < 30 ? 6 : 5;
  return out;
}
function cgGrade() {
  const F = cg.front, B = cg.back; if (!F) return null;
  const rf = cgRatios(F), rb = B && cgRatios(B), wf = cgWear(F), wb = B && cgWear(B), sf = CG_SURF[cg.surf];
  // an axis that was not measured does not lower the grade (the result says so)
  const ct = (T, r, back) => r && r.worst ? cgTab(T, r.worst, back, 2) : 10, psaC = Math.min(ct(PSA_C, rf, 0), ct(PSA_C, rb, 1)), bgsC = Math.min(ct(BGS_C, rf, 0), ct(BGS_C, rb, 1));
  const cs = Math.min(wf.cs, wb ? wb.cs : 10), es = Math.min(wf.es, wb ? wb.es : 10), p = s => s >= 9.5 ? 10 : Math.floor(s);
  const psa = Math.min(psaC, p(cs), p(es), sf[1]);
  const sub = [bgsC, cs, es, sf[2]], s = sub.slice().sort((a, b) => a - b);
  // the lowest sub-grade decides; the final grade is at most half a point above it
  const bgs = s[0] === s[1] ? s[0] : Math.min(s[0] + 0.5, s[1]);
  const why = [['centering', psaC], ['rohy', p(cs)], ['hrany', p(es)], ['povrch', sf[1]]].filter(x => x[1] === psa && psa < 10).map(x => x[0]);
  // with the measuring error taken into account: could the centering grade be a different one?
  const edge = rf.worst ? [cgTab(PSA_C, Math.max(50, rf.worst - rf.u), 0, 2), cgTab(PSA_C, rf.worst + rf.u, 0, 2)] : [0, 0];
  return {psa, bgs, sub, psaC, why, off:wf.off || !!(wb && wb.off), blind:wf.blind.length + (wb ? wb.blind.length : 0), open:!rf.all || !!(rb && !rb.all), rf, rb, wf, wb, edge, low:Math.max(1, psa - 1)};
}

// ---- view ----
const d1 = v => v.toLocaleString('cs-CZ', {minimumFractionDigits:1, maximumFractionDigits:1});
const d2 = v => v.toLocaleString('cs-CZ', {minimumFractionDigits:2, maximumFractionDigits:2});
function renderCentering() {
  const el = $('v-centering'), P = cg[cg.side], C = cg.card;
  const slot = (k, n, s) => { const p = cg[k]; return `<button type="button" class="cgslot${cg.side === k && p ? ' on' : ''}" ${p ? `data-cgside="${k}"` : `data-cgshot="${k}"`}>${p ? `<img src="${p.thumb || (p.thumb = p.cv.toDataURL('image/jpeg', 0.6))}" alt="">` : `<i>${ICON.cam}</i>`}<span><b>${n}</b><small>${p ? (() => { const r = cgRatios(p); return r.A.lr === 'ok' ? `${d1(Math.max(r.lr, 100 - r.lr))} / ${d1(Math.min(r.lr, 100 - r.lr))}` : 'Zkontroluj čáry'; })() : s}</small></span></button>`; };
  el.innerHTML = `<div class="hhead"><h1>Centering</h1></div>
    ${C ? `<div class="cgcard">${C.img ? `<img src="${esc(imgSrc(C.img))}" alt="">` : ''}<div><b>${esc(C.name)}</b><small>${esc([C.set, C.no ? '#' + C.no : ''].filter(Boolean).join(' · '))}${C.eur ? ` · raw ${kc(C.eur * rate())}` : ''}</small></div><button type="button" class="ib" data-cgclear aria-label="Zrušit kartu">✕</button></div>` : ''}
    ${!cg.front && !cg.back ? '<p class="mute cgintro">Ukaž kartu kameře a spočítám šířku okrajů na všech stranách, podívám se na hrany a rohy a odhadnu známku PSA a BGS. Polož ji na jednobarevný podklad, který má jinou barvu než okraj karty, bez blesku a nejlíp bez obalu.</p>' : ''}
    <div class="cgslots">${slot('front', 'Přední strana', 'Spustit kameru')}${slot('back', 'Zadní strana', 'Přidat – kvůli hranám')}</div>
    ${P ? `<div class="cggrid"><div id="cgEdW">${cgEditor(P)}</div><div id="cgRes">${cgResult()}</div></div>` : cg.back || cg.front ? `<div id="cgRes">${cgResult()}</div>` : ''}`;
  if (P) cgBind();
}
const CG_POS = {ol:[0, .3], or:[1, .3], ot:[.3, 0], ob:[.3, 1], il:[0, .62], ir:[1, .62], it:[.62, 0], ib:[.62, 1]};
// position of a line in % of the picture
function cgPct(k, v) { const x = k[1] === 'l' || k[1] === 'r', T = (x ? CG_W : CG_H) + 2 * CG_M, o = CG_M + (k[1] === 'l' || k[1] === 't' ? v : (x ? CG_W : CG_H) - v); return 100 * o / T; }
function cgEditor(P) {
  if (cg.corners) return `<div class="cged free" id="cgEd"><canvas id="cgC"></canvas>${[0, 1, 2, 3].map(i => `<span class="cgq" data-q="${i}"></span>`).join('')}<canvas class="cgloupe" id="cgLo" width="240" height="240" hidden></canvas></div>
    <p class="note">Přetáhni čtyři body přesně na rohy karty (tam, kde by se hrany potkaly, kdyby roh nebyl kulatý).</p>
    <div class="cgbtns"><button type="button" class="btn sm ghost" data-cgcancel>Zrušit</button><button type="button" class="btn sm fire" data-cgapply>Hotovo</button></div>`;
  const w = cgWear(P), bad = new Set(w.list.map(x => x.k));
  return `<div class="cged" id="cgEd"><canvas id="cgC"></canvas>
      ${Object.keys(CG_POS).map(k => `<span class="cgl ${k[0] === 'o' ? 'out' : 'inn'} ${'lr'.includes(k[1]) ? 'v' : 'h'}" data-l="${k}"></span><span class="cgh ${k[0] === 'o' ? 'out' : 'inn'} ${'lr'.includes(k[1]) ? 'v' : 'h'}${cg.sel === k ? ' on' : ''}" data-h="${k}" aria-label="${CG_LINE[k]}"></span>`).join('')}
      ${P.wear.spots.filter(s => bad.has(s.part)).map(s => `<i class="cgs" style="left:${100 * s.x / (CG_W + 2 * CG_M)}%;top:${100 * s.y / (CG_H + 2 * CG_M)}%"></i>`).join('')}
      <canvas class="cgloupe" id="cgLo" width="240" height="240" hidden></canvas></div>
    <div class="cgnudge" id="cgNu">${cgNudge()}</div>
    <div class="cgbtns"><button type="button" class="btn sm ghost" data-cgshot="${cg.side}">Vyfotit znovu</button><button type="button" class="btn sm ghost" data-cgcorners>Upravit rohy</button><button type="button" class="btn sm ghost" data-cgnext>Další karta</button></div>`;
}
const cgNudge = () => cg.sel ? `<button type="button" data-cgn="-1" aria-label="Ven">−</button><span>${CG_LINE[cg.sel]}</span><button type="button" data-cgn="1" aria-label="Dovnitř">+</button>` : '<span class="mute">Modré čáry = hrana karty, žluté = konec okraje. Když některá nesedí, chyť ji a posuň.</span>';
function cgResult() {
  const P = cg[cg.side], g = cgGrade(); let h = '';
  if (P) {
    const r = cgRatios(P), back = cg.side === 'back', row = (ax, n1, v1, n2, v2, m1, m2) => {
      const st = r.A[ax], w = Math.max(v1, v2), gr = cgTab(PSA_C, w, back, 2), a = ax === 'lr';
      if (st === 'no') return `<div class="cgax no"><b>${a ? 'Vlevo a vpravo' : 'Nahoře a dole'}: nezměřeno</b><p>Konec okraje ${['l', 'r', 't', 'b'].filter(x => (a ? 'lr' : 'tb').includes(x) && !P.k[x]).map(x => ({l:'vlevo', r:'vpravo', t:'nahoře', b:'dole'})[x]).join(' a ')} na fotce nevidím. Posuň tam žlutou čáru, nebo vyfoť znovu. Do známky to zatím nepočítám.</p></div>`;
      return `<div class="cgax"><div><span>${n1}<b>${d1(v1)} %</b><small>${d2(m1)} mm</small></span><span>${n2}<b>${d1(v2)} %</b><small>${d2(m2)} mm</small></span></div><div class="cgbar"><i style="left:${v1}%"></i></div>${st === 'odd' ? `<p>Tohle vychází podezřele mimo, nejspíš nesedí některá čára. Do známky to nepočítám.</p><button type="button" class="btn sm ghost" style="margin-top:10px" data-cgsure="${ax}">Čáry sedí, započítat</button>` : `<p>${w < 51 ? 'Skoro dokonalé' : `Posunuté ${v1 > v2 ? (a ? 'doprava' : 'dolů') : (a ? 'doleva' : 'nahoru')}`} · stačí na PSA ${gr}</p>`}</div>`; };
    h += row('lr', 'Vlevo', r.lr, 'Vpravo', 100 - r.lr, r.l, r.r) + row('tb', 'Nahoře', r.tb, 'Dole', 100 - r.tb, r.t, r.b);
    const warn = [];
    if (!P.ok) warn.push('Hrany karty jsem na fotce nenašel. Klepni na „Upravit rohy“ a nastav je ručně.');
    if (P.ppm < 9) warn.push(`Karta je na fotce malá, takže měření může být vedle až o ${d1(r.u)} %. Vyfoť ji zblízka.`);
    if (P.glare > 0.006) warn.push('Na kartě je odlesk světla. Pod ním vady nevidím, zkus to bez blesku.');
    if (P.noise > 12) warn.push('Fotka je zrnitá, je na ni málo světla. Okraje proto můžou vyjít o 1–2 % vedle a drobné bělení nepoznám. Přisviť si lampou a změř znovu.');
    if (P.multi && P.multi.n > 1 && P.multi.sp > 1.5 && r.all) warn.push(`Snímky se lišily až o ${d1(P.multi.sp)} %, nejspíš kvůli odlesku nebo pohybu. Ukazuju ten prostřední, ale zkontroluj čáry.`);
    if (P.tilt > 0.35 && r.all) warn.push(`Tisk je vůči kartě pootočený asi o ${d1(P.tilt)}°.`);
    if (warn.length) h += `<ul class="cgwarn">${warn.map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (P.multi && P.multi.n > 1 && r.all && P.multi.sp <= 1.5) h += `<p class="note">Změřeno ze ${P.multi.n} snímků, lišily se nejvýš o ${d1(P.multi.sp)} %.</p>`;
  }
  if (!g) return h + '<p class="note">Pro odhad známky vyfoť i přední stranu.</p>';
  const list = [...g.wf.list.map(x => ['Vpředu', x]), ...(g.wb ? g.wb.list.map(x => ['Vzadu', x]) : [])];
  h += `<h3 class="cgh3">Stav karty</h3>${list.length ? `<ul class="cgfind">${list.map(([s, x]) => `<li class="${x.strong ? 'bad' : ''}"><b>${s}: ${CG_PART[x.k]}</b><span>${x.strong ? 'bělení' : 'možné lehké bělení'}, asi ${d1(x.mm)} mm</span></li>`).join('')}</ul>` : g.off ? '<p class="cglab">Hrany a rohy jsem z téhle fotky nedokázal posoudit. Známka níž s nimi počítá jako s bezvadnými.</p>' : `<p class="cgok">Na hranách a rozích ${cg.back ? '' : 'přední strany '}nevidím bělení.</p>`}
    ${!g.off && g.blind ? '<p class="cglab">Na světlém nebo stříbrném okraji a pod odleskem bělení z fotky poznat nejde, tam se podívej sám. Známku to nesnižuje.</p>' : ''}
    <p class="cglab">Povrch z jedné fotky spolehlivě nepoznám. Nakloň kartu pod lampou a vyber, co vidíš:</p>
    <div class="chips cgsurf">${CG_SURF.map((s, i) => `<button type="button" class="chip" data-cgsurf="${i}" aria-pressed="${cg.surf === i}">${s[0]}</button>`).join('')}</div>
    <h3 class="cgh3">Odhad známky</h3>
    ${!g.rf.worst ? '<p class="cglab">Nejdřív potřebuju změřený centering přední strany. Posuň čáry na konec okrajů, nebo ji vyfoť znovu.</p>' : `<div class="gtable"><div class="gt psa"><span>PSA</span><b>${g.psa}</b><small>${g.psa > 1 ? `reálně ${g.low}–${g.psa}` : ''}</small></div><div class="gt bgs"><span>BGS</span><b>${dec(g.bgs)}</b><small>${['Cent.', 'Rohy', 'Hrany', 'Povrch'].map((n, i) => `${n} ${dec(g.sub[i])}`).join(' · ')}</small></div></div>
    ${g.open ? '<p class="cglab">Centering není změřený celý, takže známka může být nižší.</p>' : ''}
    ${g.why.length ? `<p class="cglab">Známku sráží ${g.why.join(' a ')}.</p>` : ''}
    ${g.edge[0] !== g.edge[1] ? `<p class="cglab">Centering je na hraně mezi PSA ${g.edge[1]} a ${g.edge[0]}. PSA u hezké karty dovoluje vpředu toleranci 5 %.</p>` : ''}
    ${cg.back ? '' : '<p class="cglab">Bez zadní strany je odhad optimistický, bělení hran bývá hlavně vzadu.</p>'}
    ${cgWorth(g)}`}
    ${g.rf.worst ? cgSaveUI(g) : ''}
    <p class="note">Je to odhad z fotky, ne posudek. Škrábance, vady lesku a tisku může grader vidět i tam, kde je fotka neukáže. Limity centeringu: PSA podle oficiálních pravidel (10 = 55/45 vpředu, 75/25 vzadu), BGS jen orientačně, zdroje se v nich mírně liší.</p>`;
  return h;
}
function cgWorth(g) {
  const C = cg.card;
  if (!C || !C.eur) return `<div class="verdict-g ${g.psa >= 10 ? 'y' : 'n'}">${g.psa >= 10 ? 'Kandidát na PSA 10.' : g.psa >= 9 ? 'Na PSA 9 se grading vyplatí jen u dražších karet.' : 'S touhle známkou se grading většinou nevyplatí.'} ${C ? 'Cenu téhle karty neznám, takže výhodnost v penězích nespočítám.' : 'Jestli se vyplatí i v penězích, spočítám, až vybereš, která karta to je.'}</div>`;
  return gradeWorth(g.psa, C.eur, C.setId, C.ref || C.h, C.lang);
}

// ---- editor: draggable lines with a magnifier ----
function cgDraw() {
  const P = cg[cg.side], c = $('cgC'); if (!P || !c) return;
  if (cg.corners) {
    const k = Math.min(1, 1100 / Math.max(P.src.width, P.src.height)); c.width = Math.round(P.src.width * k); c.height = Math.round(P.src.height * k); c.getContext('2d').drawImage(P.src, 0, 0, c.width, c.height);
    document.querySelectorAll('.cgq').forEach(e => { const p = cg.q[+e.dataset.q]; e.style.left = 100 * p[0] / P.src.width + '%'; e.style.top = 100 * p[1] / P.src.height + '%'; });
    return;
  }
  if (c.width !== P.cv.width) { c.width = P.cv.width; c.height = P.cv.height; } c.getContext('2d').drawImage(P.cv, 0, 0);
  cgLines();
}
function cgLines() {
  const P = cg[cg.side];
  document.querySelectorAll('#cgEd [data-l],#cgEd [data-h]').forEach(e => { const k = e.dataset.l || e.dataset.h, p = cgPct(k, P.L[k]), x = 'lr'.includes(k[1]); e.style[x ? 'left' : 'top'] = p + '%'; if (e.dataset.h) e.style[x ? 'top' : 'left'] = 100 * CG_POS[k][x ? 1 : 0] + '%'; });
}
function cgLoupe(cv, x, y, k) { // x, y in picture pixels
  const l = $('cgLo'), ed = $('cgEd'); if (!l) return; l.hidden = false;
  const g = l.getContext('2d'), z = 240 / (cg.corners ? cv.width * 0.09 : 5 * CG_S), s = 240 / z; g.fillStyle = '#000'; g.fillRect(0, 0, 240, 240); g.imageSmoothingEnabled = z < 5; g.drawImage(cv, x - s / 2, y - s / 2, s, s, 0, 0, 240, 240);
  g.strokeStyle = k && k[0] === 'i' ? '#ffd400' : '#33e0ff'; g.lineWidth = 2; g.beginPath();
  if (!k || 'lr'.includes(k[1])) { g.moveTo(120, 0); g.lineTo(120, 240); } if (!k || 'tb'.includes(k[1])) { g.moveTo(0, 120); g.lineTo(240, 120); } g.stroke();
  l.style.left = x > cv.width / 2 ? '10px' : 'auto'; l.style.right = x > cv.width / 2 ? 'auto' : '10px'; l.style.top = y > cv.height / 2 ? '10px' : 'auto'; l.style.bottom = y > cv.height / 2 ? 'auto' : '10px'; ed.classList.add('drag');
}
function cgSet(k, v) { const P = cg[cg.side], x = 'lr'.includes(k[1]); P.L[k] = Math.max(-CG_M + 2, Math.min((x ? CG_W : CG_H) * 0.3, v)); if (k[0] === 'i') P.k[k[1]] = true; P.sure[x ? 'lr' : 'tb'] = true; cgLines(); }
function cgBind() {
  cgDraw();
  const ed = $('cgEd'); let drag = null;
  ed.addEventListener('pointerdown', e => {
    const h = e.target.closest('.cgh,.cgq'); if (!h) return; e.preventDefault(); h.setPointerCapture(e.pointerId);
    const r = ed.getBoundingClientRect(), P = cg[cg.side];
    if (h.dataset.q) { const i = +h.dataset.q; drag = {h, i, x:e.clientX, y:e.clientY, p:cg.q[i].slice(), kx:P.src.width / r.width, ky:P.src.height / r.height}; cgLoupe(P.src, ...cg.q[i]); }
    else { const k = h.dataset.h; cg.sel = k; document.querySelectorAll('.cgh').forEach(o => o.classList.toggle('on', o === h)); $('cgNu').innerHTML = cgNudge(); drag = {h, k, x:e.clientX, y:e.clientY, v:P.L[k], kx:P.cv.width / r.width}; cgLoupeLine(k); }
  });
  ed.addEventListener('pointermove', e => {
    if (!drag) return; const P = cg[cg.side];
    if (drag.k) { const x = 'lr'.includes(drag.k[1]), d = (x ? e.clientX - drag.x : e.clientY - drag.y) * drag.kx * ('lt'.includes(drag.k[1]) ? 1 : -1); cgSet(drag.k, drag.v + d * 0.5); cgLoupeLine(drag.k); }
    else { cg.q[drag.i] = [Math.max(0, Math.min(P.src.width, drag.p[0] + (e.clientX - drag.x) * drag.kx)), Math.max(0, Math.min(P.src.height, drag.p[1] + (e.clientY - drag.y) * drag.ky))]; drag.h.style.left = 100 * cg.q[drag.i][0] / P.src.width + '%'; drag.h.style.top = 100 * cg.q[drag.i][1] / P.src.height + '%'; cgLoupe(P.src, ...cg.q[drag.i]); }
  });
  const end = () => { if (!drag) return; const k = drag.k; drag = null; $('cgLo').hidden = true; ed.classList.remove('drag'); if (k) $('cgRes').innerHTML = cgResult(); };
  ed.addEventListener('pointerup', end); ed.addEventListener('pointercancel', end);
}
function cgLoupeLine(k) { const P = cg[cg.side], p = CG_POS[k], x = 'lr'.includes(k[1]), at = cgPct(k, P.L[k]) / 100; cgLoupe(P.cv, (x ? at : p[0]) * P.cv.width, (x ? p[1] : at) * P.cv.height, k); }

// ---- camera / photo ----
function openCentering(card, shot) {
  cg = {card:card || null, front:null, back:null, side:'front', surf:0, sel:null, corners:false, at:null};
  closeSheet();
  const me = cg; if (shot) cgMeasure(shot).then(p => { if (cg !== me || cg.front) return; cg.front = p; if (view === 'centering') renderCentering(); }).catch(() => {});
  if (location.hash === '#centering') { if (view === 'centering') renderCentering(); } else location.hash = 'centering';
}
function openCgCam(side) {
  cgSide = side; camMode = 'grade'; liveLast = null; cgFlow = false; cgTry = null;
  const n = side === 'back' ? 'zadní stranu' : 'přední stranu';
  sheet(`<div class="shd"><span class="grab"></span><h3>Ukaž ${n}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd"><div class="cam" id="cam"><video id="camV" playsinline muted autoplay></video><div class="frame"><i></i></div>${torchBtn()}${liveUi()}
       <label class="camfb" for="cgF"><b>${ICON.cam}</b><span>Vyfotit kartu</span><small>Celá karta i s kouskem podkladu</small></label></div>
     <div class="scanbar"><span></span><button type="button" class="shutter" id="shot" aria-label="Vyfotit ručně" disabled></button><label class="btn sm ghost" for="cgF">Fotka</label><input type="file" id="cgF" accept="image/*" hidden></div>
     <div id="scanMsg" class="amsg" hidden></div><div id="scanOut"></div>
     <ul class="cgtips"><li>Jednobarevný podklad jiné barvy, než je okraj karty.</li><li>Drž telefon rovně nad kartou, snímek se vezme sám.</li><li>Nejpřesnější je ostrá fotka z foťáku nahraná přes „Fotka“.</li></ul></div>`);
  startCam(3840, 2160);
}
async function cgTake(cv, quad) {
  const o = $('scanOut'); if (o) o.innerHTML = '<div class="load"><span class="spin"></span>Měřím okraje a hledám vady…</div>';
  await new Promise(r => setTimeout(r, 40));
  const L = lvC && lvC.tok === camTok && camStream ? lvC : null;
  try {
    let p = await cgMeasure(cv, null, !!camStream); if (!p.ok && quad) p = await cgMeasure(cv, quad); if (!$('scanOut') || (L && lvC !== L)) return;
    const sc = (p.ok ? 2 : 0) + (cgRatios(p).all ? 2 : 0) + Object.values(p.k).filter(Boolean).length / 4;
    if (L && quad) {
      // live video: up to three good frames (five tries), the one in the middle of them is kept, so one bad frame does not decide
      cgTry = cgTry || {n:0, good:[], best:null};
      if (!cgTry.best || sc > cgTry.best.sc) cgTry.best = {p, sc};
      if (sc >= 4) cgTry.good.push(p);
      if (!livePause && cgTry.good.length < 3 && ++cgTry.n < 5) { if (o) o.innerHTML = ''; liveLast = cgFlow ? liveSig(cg.front.src, cg.front.q) : null; L.state = 'look'; L.w = null; liveSay(L, cgTry.good.length ? `Mám ${cgTry.good.length} ze 3 snímků, drž` : 'Ještě jeden snímek, drž', 'lock', true); return; }
      p = cgTry.good.length ? cgMid(cgTry.good) : cgTry.best.p;
    }
    cgDone(p, cv, L);
  } catch { if (o) o.innerHTML = '<div class="err">Fotku se nepodařilo změřit. Zkus to znovu.</div>'; if (L) { liveLast = null; L.state = 'look'; } }
}
// one side is measured (also when the camera was paused before all three pictures were taken)
function cgDone(p, cv, L) {
  const o = $('scanOut'); cgTry = null;
  cg[cgSide] = p; cg.side = cgSide; cg.sel = null; cg.corners = false; cgNew = true;
  if (!L || cgSide === 'back' || cg.back) { closeSheet(); return; }
  // front done – the camera stays on and waits for the back
  const r = cgRatios(cg.front); cgSide = 'back'; liveLast = null;
  if (!liveLast) liveLast = liveSig(cv || cg.front.src, cg.front.q);
  cgFlow = true;
  const h = document.querySelector('#dlg h3'); if (h) h.textContent = 'Teď otoč kartu';
  if (o) o.innerHTML = `<div class="cgnext"><img src="${cg.front.thumb || (cg.front.thumb = cg.front.cv.toDataURL('image/jpeg', 0.6))}" alt=""><div><b>Přední strana hotová</b><span>${r.all ? `${d1(Math.max(r.lr, 100 - r.lr))}/${d1(Math.min(r.lr, 100 - r.lr))} a ${d1(Math.max(r.tb, 100 - r.tb))}/${d1(Math.min(r.tb, 100 - r.tb))}` : 'Čáry pak zkontroluj'}</span></div><button type="button" class="btn sm ghost" data-cgdone>Přeskočit</button></div>`;
  liveResume(false);
}
// ---- saving the estimate to a card ----
const jaKey = h => h && isJaLoc(h.loc) ? h.loc.id : null;
const sameCard = (a, la, b, lb) => la === lb && (jaKey(a) || jaKey(b) ? jaKey(a) === jaKey(b) : a.id === b.id);
// 'own:uid' = card in the collection, 'hit:opening|card' = hit of an opening
function cgRec(ref) {
  const i = String(ref || '').indexOf(':'), k = ref ? ref.slice(0, i) : '', id = ref ? ref.slice(i + 1) : '';
  if (k === 'own') { const x = owned.find(o => o.uid === id); return x ? {ref, x, lang:x.lang, own:true, where:'ve sbírce', save:persistOwned} : null; }
  if (k === 'hit') { const f = findHit(id); return f && f.h ? {ref, x:f.h, lang:f.o.lang, where:`z openingu ${f.o.setName} (${fmtDate(f.o.date)})`, save:persistOpenings} : null; }
  return null;
}
const cgRecord = g => ({lr:+g.rf.lr.toFixed(1), tb:+g.rf.tb.toFixed(1), lrOk:g.rf.A.lr === 'ok', tbOk:g.rf.A.tb === 'ok', bk:g.rb && g.rb.worst ? +g.rb.worst.toFixed(1) : null, psa:g.psa, low:g.low, bgs:g.bgs, sub:g.sub, why:g.why, surf:cg.surf, back:!!cg.back, d:todayStr()});
const cgKeep = (c, o) => { if (o.sent) c.sent = o.sent; if (o.real) c.real = o.real; if (o.k) c.k = o.k; return c; }; // a new photo does not erase what the grader said
const cgDay = c => `PSA ${c.psa} z ${fmtDate(c.d)}`;
// where the estimate can go: the measured card itself, the same card already saved, or a new one
function cgTargets() {
  const C = cg.card, o = []; if (!C) return o;
  const known = cgRec(C.ref), recs = known ? [known] : [...owned.filter(x => sameCard(x, x.lang, C.h, C.lang)).map(x => cgRec('own:' + x.uid)), ...openings.flatMap(q => (q.hits || []).filter(h => sameCard(h, q.lang, C.h, C.lang)).map(h => cgRec(`hit:${q.id}|${h.id}`)))].filter(Boolean);
  for (const r of recs) {
    const L = cgList(r.x), n = Math.max(r.x.qty || 1, L.length), w = known ? '' : ' ' + r.where, at = known && cg.at != null && L[cg.at] ? cg.at : null;
    if (at != null) o.push({ref:r.ref, at, t:'Uložit změny'});
    if (L.length < n) o.push({ref:r.ref, at:-1, t:n > 1 ? `Uložit k ${L.length ? 'dalšímu' : 'jednomu'} z ${n} kusů${w}` : `Uložit odhad ke kartě${w}`});
    L.forEach((c, i) => { if (i !== at) o.push({ref:r.ref, at:i, t:L.length === 1 && n === 1 ? `Nahradit odhad ${cgDay(c)}${w}` : `Nahradit ${i + 1}. kus (${cgDay(c)})${w}`}); });
  }
  if (!known) o.push({ref:'new', at:-1, t:recs.length ? 'Přidat do sbírky jako další kus' : 'Přidat do sbírky i s odhadem'});
  return o;
}
function cgSaveUI(g) {
  const C = cg.card;
  if (!C) return '<div class="cgto"><b>Uložit odhad ke kartě</b><p>Řekni mi, která karta to je, a odhad PSA u ní uvidíš ve sbírce.</p><button type="button" class="btn fire" data-cgpick>Vybrat kartu</button></div>';
  const T = cgTargets(), r = cgRec(C.ref), was = r && cg.at != null && cgList(r.x)[cg.at];
  if (was && JSON.stringify(was) === JSON.stringify(cgKeep(cgRecord(g), was))) return `<div class="cgto ok"><b>✓ Uloženo ke kartě ${esc(C.name)}</b><div class="cgbtns"><button type="button" class="btn sm ghost" data-cgshow="${esc(C.ref)}">Zobrazit kartu</button><button type="button" class="btn sm ghost" data-cgnext>Změřit další</button></div></div>`;
  return `<div class="cgto">${T.length > 1 ? '<b>Uložit odhad</b>' : ''}${T.map((x, i) => `<button type="button" class="btn ${i ? 'ghost' : 'fire'}" data-cgsave="${esc(x.at)}" data-ref="${esc(x.ref)}">${esc(x.t)}</button>`).join('')}</div>`;
}
async function cgSave(ref, at) {
  const C = cg.card, g = cgGrade(); if (!C || !g || !g.rf.worst) return;
  let undoNew = null;
  if (ref === 'new') {
    const x = jaKey(C.h) ? await addJa(jaKey(C.h), 'scan', C.lang, C.h.loc.cn) : addOwned(C.h.id, C.lang, 'scan'); if (!x) { toast('Kartu se nepodařilo přidat do sbírky.'); return; }
    ref = 'own:' + x.uid; undoNew = x.uid;
  }
  const r = cgRec(ref); if (!r) { toast('Tahle karta už ve sbírce není.'); cg.card = Object.assign({}, C, {ref:null}); cg.at = null; $('cgRes').innerHTML = cgResult(); return; }
  const before = cgList(r.x).slice(), L = before.slice(), c = cgRecord(g); let i = at;
  if (i >= 0 && L[i]) L[i] = cgKeep(c, L[i]); else i = L.push(c) - 1;
  r.x.cgs = L; delete r.x.cg; r.save();
  cg.card = Object.assign({}, C, {ref}); cg.at = i; const card = cg.card;
  if ($('cgRes')) $('cgRes').innerHTML = cgResult();
  toast(`${undoNew ? 'Přidáno do sbírky' : 'Uloženo'}: ${C.name}, odhad PSA ${c.psa}`, () => {
    const q = cgRec(ref); if (q) { if (before.length) q.x.cgs = before; else delete q.x.cgs; q.save(); } if (undoNew) undoAdd(undoNew);
    if (cg.card === card) { cg.card = C; cg.at = null; } render();
  });
}
// estimates in the card detail
function cgBlock(ref, eur, setId) {
  const r = cgRec(ref), L = cgList(r && r.x); if (!L.length) return '';
  const n = Math.max(r.x.qty || 1, L.length), v = eur ? graded(eur, setId, ref, r.lang) : null;
  return `<h3 style="font-size:16px;margin-top:18px">Odhad PSA tvé karty</h3>${L.map((c, i) => {
    const part = c.lrOk === false || c.tbOk === false, cen = [c.lrOk === false ? '' : cgPair(c.lr), c.tbOk === false ? '' : cgPair(c.tb)].filter(Boolean).join(' a ');
    return `<div class="cgme"><div class="n"><small>PSA</small><b>${c.psa}</b>${c.psa > 1 ? `<small>reálně ${c.low || c.psa - 1}–${c.psa}</small>` : ''}</div><div class="i">${n > 1 ? `<b>${i + 1}. kus z ${n}</b>` : ''}${c.real ? `<b>Skutečná známka: PSA ${c.real}</b>` : c.sent ? `<b>U gradera od ${esc(fmtDate(c.sent))}</b>` : ''}<span>Centering vpředu ${cen}${part ? ' (změřený jen částečně)' : ''}${c.bk ? `, vzadu ${cgPair(c.bk)}` : ''}</span><span>BGS ${dec(c.bgs)}${c.why && c.why.length ? ` · sráží ${esc(c.why.join(' a '))}` : ''}</span>${v ? `<span>Cena s PSA ${c.psa}: <strong>~${kcE(gradeVal(c.psa, eur, v) * rate())}</strong></span>` : ''}<span class="d">${esc(fmtDate(c.d))}${c.back ? '' : ' · bez zadní strany, odhad je optimistický'}</span></div><button type="button" class="x" data-cgrm="${i}" data-ref="${esc(ref)}" aria-label="Smazat odhad PSA ${c.psa}">✕</button></div>`; }).join('')}
    ${n > L.length ? `<p class="note">Změřeno ${L.length} z ${n} kusů.</p>` : ''}${v ? gradeWorth(cgBest(r.x).psa, eur, setId, ref, r.lang) : ''}`;
}
const cgReopen = ref => { const r = cgRec(ref); if (r) openCard(r.x, r.lang, r.own ? {own:r.x.uid} : {hit:ref.slice(4)}); };
function cgRemove(ref, i) {
  const r = cgRec(ref); if (!r) return; const before = cgList(r.x).slice(), L = before.filter((c, j) => j !== i);
  if (L.length) r.x.cgs = L; else delete r.x.cgs; delete r.x.cg; r.save(); if (cg.card && cg.card.ref === ref) cg.at = null; cgReopen(ref);
  toast('Odhad smazán.', () => { const q = cgRec(ref); if (!q) return; q.x.cgs = before; q.save(); if ($('dlg').open) cgReopen(ref); else render(); });
}
// ---- which card is it? recognised from the measured photo, or chosen from the collection ----
const picking = () => $('dlg').classList.contains('pick');
let pickQ = '';
function openCgPick() {
  pickQ = ''; const P = cg.front;
  sheet(`<div class="shd"><span class="grab"></span><h3>Která karta to je?</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd">${P ? '<div id="scanOut"></div>' : ''}
     ${allPulls().length + owned.length ? `<h3 style="font-size:16px;margin:18px 0 10px">Vybrat ze sbírky</h3><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="pickQ" placeholder="Jméno, číslo nebo sada" autocomplete="off"></div><div class="cgrid" id="pickRes" style="margin-top:14px"></div>` : ''}
   </div><div class="sft"><button type="button" class="btn sm ghost" data-addopen>Najít podle jména</button><span class="sp"></span><button type="button" class="btn sm" data-close>Zavřít</button></div>`);
  $('dlg').classList.add('pick'); renderPick();
  if (P) { liveWeak = false; scanCanvas(P.src, false, P.ok ? P.q : null); }
}
function renderPick() {
  const g = $('pickRes'); if (!g) return;
  const all = [...owned.map(x => ({h:x, lang:x.lang, sn:(x.loc && x.loc.sn) || x.setName, ref:'own:' + x.uid, v:hitValue(x, x.lang)})), ...allPulls().filter(p => left(p.h) > 0).map(({h, o, v}) => ({h, lang:o.lang, sn:o.setName, ref:`hit:${o.id}|${h.id}`, v}))].sort((a, b) => b.v - a.v);
  const q = norm(pickQ).trim().split(/\s+/).filter(Boolean), hay = x => norm([x.h.name, x.h.loc && x.h.loc.n, x.h.localId, x.h.loc && x.h.loc.l, x.sn].filter(Boolean).join(' '));
  const L = q.length ? all.filter(x => { const t = hay(x); return q.every(w => t.includes(w)); }) : all;
  g.innerHTML = L.length ? L.slice(0, 60).map(x => cardTile(x.h, {mine:true, lang:x.lang, act:'cgref', key:x.ref, setLabel:(x.sn || '') + (x.lang !== 'en' ? ' · ' + langOf(x.lang).c : ''), qty:x.h.qty})).join('') : '<div class="empty">Takovou kartu ve sbírce nemáš.</div>';
}
function cgPicked(h, lang, ref) {
  cg.card = cgCardOf(h, lang, ref); cg.at = null; const C = cg.card; closeSheet(); renderCentering();
  const t = $('cgRes') && $('cgRes').querySelector('.cgto'); if (t) t.scrollIntoView({block:'center'});
  if (C.eur) return;
  // the price was not downloaded yet
  const jk = jaKey(h), c = jk && asiaCard(jk, lang);
  (c ? asiaFetch(c).then(() => asiaHit(c, lang, h.loc && h.loc.cn)) : cardInfo(h.id).then(i => Object.assign({}, h, {eur:i.e}))).then(n => { if (!cg.card || cg.card.h !== C.h) return; const e = cgCardOf(n, lang, cg.card.ref); if (e.eur) { cg.card = Object.assign({}, cg.card, {eur:e.eur}); if (view === 'centering') renderCentering(); } }).catch(() => {});
}
function cgCardOf(h, lang, ref) {
  const J = isJaLoc(h.loc), e = (ref ? gEur : hitEurAdj)(Object.assign({}, h, {eur:h.eur != null ? h.eur : (cardCache[h.id] || {}).e}), lang);
  return {name:(h.loc && h.loc.n) || h.name, set:(h.loc && h.loc.sn) || h.setName, no:(h.loc && h.loc.l) || h.localId, img:imgOf(h), eur:e || 0, setId:J ? setIdOf(h.id) : h.setId || setIdOf(h.id), ref:ref || null, h, lang};
}
function cgClick(d) {
  if (d.cgshot) openCgCam(d.cgshot);
  else if (d.cgnext != null) { openCentering(null); openCgCam('front'); }
  else if (d.cgside) { cg.side = d.cgside; cg.sel = null; cg.corners = false; renderCentering(); }
  else if (d.cgclear != null) { cg.card = null; cg.at = null; renderCentering(); }
  else if (d.cgsure) { cg[cg.side].sure[d.cgsure] = true; renderCentering(); }
  else if (d.cgsurf) { cg.surf = +d.cgsurf; $('cgRes').innerHTML = cgResult(); }
  else if (d.cgn) { cgSet(cg.sel, cg[cg.side].L[cg.sel] + Number(d.cgn) * 0.5); $('cgRes').innerHTML = cgResult(); cgLoupeLine(cg.sel); clearTimeout(cgClick.t); cgClick.t = setTimeout(() => { const l = $('cgLo'); if (l) l.hidden = true; }, 1200); }
  else if (d.cgcorners != null) { cg.corners = true; cg.q = cg[cg.side].q.map(p => p.slice()); renderCentering(); }
  else if (d.cgcancel != null) { cg.corners = false; renderCentering(); }
  else if (d.cgapply != null) { const P = cg[cg.side]; cg.corners = false; 
    // a finger is less exact than the edge itself: snap to it when it is right there
    const me = cg, sd = cg.side; cgMeasure(P.src, null, false, cg.q).then(p => { if (cg !== me || cg[sd] !== P) return; cg[sd] = p; renderCentering(); }).catch(() => { if (cg === me) renderCentering(); }); }
  else if (d.cgsave != null) cgSave(d.ref, +d.cgsave);
  else if (d.cgpick != null) openCgPick();
  else if (d.cgref) { const r = cgRec(d.cgref); if (r) cgPicked(r.x, r.lang, r.ref); }
  else if (d.cgshow) cgReopen(d.cgshow);
  else if (d.cgrm != null) cgRemove(d.ref, +d.cgrm);
  else if (d.cgadd) { const r = cgRec('own:' + d.cgadd); if (r) openCentering(cgCardOf(r.x, r.lang, r.ref), scanShot); }
  else return false;
  return true;
}

// ---------------- events ----------------
const findHit = key => { const [oid, hid] = String(key).split('|'); const o = openings.find(x => x.id === oid); return o && {o, h:(o.hits || []).find(h => h.id === hid)}; };
document.addEventListener('click', async ev => {
  const t = ev.target.closest('button,a,[data-close]'); if (!t) return;
  const d = t.dataset;
  if (navClick(d, t) || cgClick(d) || colClick(d, t) || watchClick(d) || serClick(d) || budDo(d) || dupDo(d) || lstDo(d) || czDo(d) || gsDo(d) || slDo(d)) return;
  if (d.cgown != null) { const r = cgRec(d.cgown), x = r ? {h:r.x, lang:r.lang} : cgLast; if (x) openCentering(cgCardOf(x.h, x.lang, r && r.ref)); return; }
  if (d.cgscan != null) { const top = scanTop; openCentering(top && cgCardOf(top.h, top.lang), scanShot); return; }
  if (d.lang) {
    // every Asian language has its own sets and cards – a set chosen for another language does not fit
    const k = asiaKey(draft.setId), was = CJK(draft.lang), prev = JSON.parse(JSON.stringify(draft));
    if (d.lang !== draft.lang && (was || CJK(d.lang)) && draft.setId) {
      const same = k && CJK(d.lang) && AX(d.lang) && AX(d.lang).setOf.get(k.sid), keep = !draft.hits.length && same && AX(d.lang).setList.includes(same);
      Object.assign(draft, {setId:keep ? d.lang + ':' + k.sid : null, setName:keep ? same.name : '', setLogo:'', hits:[]});
      if (prev.hits.length) toast('Jiný jazyk má jiné karty – kolekci a hity jsem vyprázdnil.', () => { draft = prev; saveDraft(); renderWizard(); });
    }
    eraFilter = 'all'; if (d.lang !== draft.lang) setQuery = '';
    draft.lang = d.lang; const p = prodDefaults(draft.product, draft.lang, draft.setId); draft.packs = p.p; if (!draft.priceTouched) draft.price = p.cz; saveDraft(); goStep(1); }
  else if (d.set) { const k = asiaKey(d.set), s = k ? (x => x && {id:d.set, name:x.name})(AX(k.lang) && AX(k.lang).setOf.get(k.sid)) : sets.find(x => x.id === d.set); if (!s) return; if (draft.setId !== s.id) { draft.boxUid = null; rarFilter = 'all'; hitQuery = ''; } Object.assign(draft, {setId:s.id, setName:s.name, setLogo:s.logo || ''}); hitScope = 'set'; { const p = prodDefaults(draft.product, draft.lang, s.id); if (!draft.priceTouched) draft.price = p.cz; } saveDraft(); ensureSetCards(s.id); goStep(2); }
  else if (d.lcard) { const c = liveCard(d.lcard); if (c) openCard(liveHit(c), 'en'); }
  else if (d.quickset) { const s = (sets.find(x => x.id === d.quickset)) || (live.sets.find(x => x.id === d.quickset)); if (!s) return; Object.assign(draft, blankDraft(), {lang:CJK(draft.lang) ? 'en' : draft.lang || 'en', setId:s.id, setName:s.name, setLogo:s.logo || '', step:2}); { const p = prodDefaults(draft.product, draft.lang, s.id); draft.packs = p.p; draft.price = p.cz; } saveDraft(); ensureSetCards(s.id); location.hash = 'novy'; if (view === 'novy') renderWizard(); }
  else if (d.era) { eraFilter = d.era; renderSetGrid(true); }
  else if (d.step != null) goStep(+d.step);
  else if (d.go != null) goStep(+d.go);
  else if (d.gift) setGift(d.gift === '1');
  else if (d.giftof) giftOf(d.giftof);
  else if (d.prod) { draft.product = d.prod; const p = prodDefaults(d.prod, draft.lang, draft.setId); draft.packs = p.p; if (!draft.priceTouched) draft.price = p.cz; saveDraft(); renderProdStep(); updLsc(); }
  else if (d.scope) { hitScope = d.scope; if (hitScope === 'all') searchGlobal(hitQuery); renderHitsStep(); }
  else if (d.rar) { rarFilter = d.rar; document.querySelectorAll('#rfil .chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.rar === rarFilter)); renderGallery(); }
  else if (d.card) addHit(d.card);
  else if (isAsiaId(d.cinfo) && asiaCard(d.cinfo, ownLang)) { const w = !$('addRes') && !$('scanOut'), L = w ? draft.lang : ownLang, back = $('addRes') ? 'oaddback' : 'saddback'; if (!w) stopCam(); openCard(asiaHit(asiaCard(d.cinfo, L), L, back === 'saddback' ? cnFor(scanCn, asiaCard(d.cinfo, L)) : null), L, w ? {add:true} : {back}); }
  else if (d.cinfo && ($('addRes') || $('scanOut'))) { const back = $('addRes') ? 'oaddback' : 'saddback'; const c = (cardIdx && cardIdx.byId.get(d.cinfo)) || {id:d.cinfo}; stopCam(); openCard(fromIdx(c), $('addRes') ? ownLang : scanLang, {back}); }
  else if (d.oaddback !== undefined) { const en = addJaOff; if (d.oaddback) { if (isAsiaId(d.oaddback)) await addJa(d.oaddback, 'manual', ownLang); else addOwned(d.oaddback, ownLang, 'manual'); } openAddSheet(); if (en) { addJaOff = true; fillAddSets(); renderAddRes(); } if (d.oaddback) { const x = owned.find(o => o.uid === lastAdd); if (x) addMsg(x); } }
  else if (d.saddback !== undefined) { if (d.saddback) { if (isAsiaId(d.saddback)) await addJa(d.saddback, 'scan', scanLang); else addOwned(d.saddback, scanLang, 'scan'); } openScanner(!!d.saddback); if (d.saddback) { const x = owned.find(o => o.uid === lastAdd); if (x) addMsg(x); } }
  else if (d.cinfo) { const src = (globalRes || []).find(c => c.id === d.cinfo) || ((setCards[draft.setId] || {}).cards || []).find(c => c.id === d.cinfo) || {id:d.cinfo}; openCard(hitFromBrief(src, (setCards[draft.setId] || {rar:{}}).rar[d.cinfo]), draft.lang, {add:true}); }
  else if (d.addclose) { addHit(d.addclose); closeSheet(); }
  else if (d.pedit != null) { const h = draft.hits[+d.pedit]; if (h) openCard(h, draft.lang, {edit:+d.pedit}); }
  else if (d.hitd) { const h = draft.hits.find(x => x.id === d.hitd); if (h) openCard(h, draft.lang); }
  else if (d.pinc != null) { const h = draft.hits[+d.pinc]; h.qty++; saveDraft(); $('pq').textContent = h.qty; renderPicked(); renderGallery(); renderFoot(); updLsc(); }
  else if (d.pdec != null) { const h = draft.hits[+d.pdec]; if (h.qty > 1) { h.qty--; $('pq').textContent = h.qty; } saveDraft(); renderPicked(); renderGallery(); renderFoot(); updLsc(); }
  else if (d.pdel != null || d.cdec) {
    const i = d.cdec ? draft.hits.findIndex(h => h.id === d.cdec) : +d.pdel, h = draft.hits[i]; if (!h) return;
    if (d.cdec && h.qty > 1) { h.qty--; saveDraft(); renderPicked(); renderGallery(); renderFoot(); updLsc(); return; }
    draft.hits.splice(i, 1); saveDraft(); renderPicked(); renderGallery(); renderFoot(); updLsc();
    toast(`Odebráno: ${h.name}`, () => { draft.hits.splice(i, 0, h); saveDraft(); if (draft.step === 3) { renderPicked(); renderGallery(); } renderFoot(); updLsc(); });
  }
  else if (d.prm != null) { const i = +d.prm, [h] = draft.hits.splice(i, 1); saveDraft(); closeSheet(); renderPicked(); renderGallery(); renderFoot(); updLsc(); toast(`Odebráno: ${h.name}`, () => { draft.hits.splice(i, 0, h); saveDraft(); if (draft.step === 3) renderHitsStep(); renderFoot(); updLsc(); }); }
  else if (t.id === 'saveBtn') saveOpening();
  else if (d.open) openDetail(d.open);
  else if (d.ohit || d.pull) { const x = findHit(d.ohit || d.pull); if (x && x.h) openCard(x.h, x.o.lang, {hit:d.ohit || d.pull}); }
  else if (d.close !== undefined) { closeSheet(); if (view === 'novy' && draft.step === 3) { renderPicked(); renderGallery(); renderFoot(); } }
  else if (d.edit) editOpening(d.edit);
  else if (d.del) deleteOpening(d.del);
  else if (d.refresh) { const o = openings.find(x => x.id === d.refresh); refreshPrices([o]).then(() => openDetail(o.id)); }
  else if (d.csort) { colSort = d.csort; renderCollection(); }
  else if (d.csrc) { colSrc = d.csrc; renderCollection(); }
  else if (d.addopen !== undefined) openAddSheet(d.addopen || null);
  else if (d.scan !== undefined) openScanner();
  else if (batClick(d) || piDo(d)) {}
  else if (d.lvnext !== undefined) { if (livePause) pauseSet(''); liveResume(true); }
  else if (d.lvpause !== undefined) pauseSet(livePause ? '' : 'user');
  else if (d.cgdone !== undefined) closeSheet();
  else if (wishing() && (d.oadd || d.jadd)) { const id = d.oadd || d.jadd, c = d.jadd && asiaCard(id, ownLang), h = c ? asiaHit(c, ownLang) : withLoc(fromIdx(cardIdx.byId.get(id) || {id}), ownLang), x = wAdd(h, ownLang), m = $('addMsg'); if (x && $('dlg').classList.contains('watchm')) { const v = hitValue(x, x.lang); if (v > 0) { x.target = Math.round(v * 0.9); x.tb = v; } else x.wpend = true; persistWish(); } if (m) { m.hidden = false; m.innerHTML = `<span>${x ? '♥ ' : ''}<b>${esc((h.loc && h.loc.n) || h.name)}</b> ${x ? ($('dlg').classList.contains('watchm') ? 'je ve wishlistu, hlídám ji' : 'je ve wishlistu') : 'už ve wishlistu je'}</span>`; } }
  else if (picking() && (d.oadd || d.sadd)) { const id = d.oadd || d.sadd, L = d.oadd ? ownLang : scanLang; cgPicked(withLoc(fromIdx(cardIdx.byId.get(id) || {id}), L), L); }
  else if (picking() && d.jadd) { const L = $('scanOut') ? scanLang : ownLang, c = asiaCard(d.jadd, L); if (c) cgPicked(asiaHit(c, L, $('scanOut') ? cnFor(scanCn, c) : null), L); }
  else if (d.oadd) { addMsg(addOwned(d.oadd, ownLang, 'manual')); renderAddRes(); }
  else if (d.jadd) {
    const src = $('scanOut') ? 'scan' : 'manual';
    addJa(d.jadd, src, src === 'scan' ? scanLang : ownLang).then(x => { if (!x) return; if (src === 'scan') serPush(x); addMsg(x); if ($('addRes')) renderAddRes(); if ($('scanOut')) liveResume(true); });
  }
  else if (d.aen !== undefined) { addJaOff = !addJaOff; fillAddSets(); renderAddRes(); }
  else if (d.allsets !== undefined) { addSet = ''; fillAddSets(); renderAddRes(); }
  else if (d.reslang) { setCardLang(d.reslang); scanAutoL = false; const go = () => { if ($('scanOut') && !scanBusy && scanAgain) { scanAgain(); } }, c = scanCands && scanCands[0]; go(); if (c && EU(d.reslang)) Promise.all([loadLocal(d.reslang), locSet(d.reslang, c.sid)]).then(() => { if (scanLang === d.reslang) go(); }).catch(() => {}); }
  else if (d.rescan) { setCardLang(d.rescan); if (scanArgs && !scanBusy) scanCanvas(...scanArgs); }
  else if (d.sadd) { const x = addOwned(d.sadd, scanLang, 'scan'); serPush(x); addMsg(x); liveResume(true); }
  else if (d.oundo) { undoAdd(d.oundo); { let i = -1; ser.L.forEach((e, j) => { if (e.uid === d.oundo) i = j; }); if (i >= 0) { ser.L.splice(i, 1); serDraw(); } } const m = $('addMsg') || $('scanMsg'); if (m) m.hidden = true; renderAddRes(); }
  else if (d.own) { const x = owned.find(o => o.uid === d.own); if (x) openCard(x, x.lang, {own:x.uid}); }
  else if (d.oinc) { const x = owned.find(o => o.uid === d.oinc); if (x) { setQty(x, x.qty + 1); persistOwned(); $('oq').textContent = x.qty; } }
  else if (d.odec) { const x = owned.find(o => o.uid === d.odec); if (x && x.qty > 1) { setQty(x, x.qty - 1); persistOwned(); $('oq').textContent = x.qty; } }
  else if (d.orm) { const i = owned.findIndex(o => o.uid === d.orm); if (i < 0) return; const [x] = owned.splice(i, 1); persistOwned(); closeSheet(); renderCollection(); toast(`Odebráno ze sbírky: ${x.name}`, () => { owned.splice(i, 0, x); persistOwned(); renderCollection(); }); }
  else if (t.closest && t.closest('#torchB')) toggleTorch();
  else if (t.id === 'shot') { if ($('camV') && $('camV').videoWidth) { if (camMode === 'grade') { if (lvC) lvC.state = 'busy'; liveLast = null; cgTake(grabFrame()); } else if (camMode === 'slab') slabScan(grabFrame()); else { const cv = grabFrame(); scanStop(); liveResume(true); liveLast = liveSig(cv); scanCanvas(cv, true); } } }
  else if (d.dot != null) slideTo($('slides'), +d.dot);
  else if (t.id === 'setBtn') openSettings();
  else if (t.id === 'accBtn' || d.acc !== undefined) openAccount();
  else if (d.accmode) { accMode = d.accmode; openAccount(); }
  else if (d.accsync !== undefined) { loadSB().then(() => sync()); }
  else if (d.accout !== undefined) accLogout();
  else if (d.accother !== undefined) accLogout(true);
  else if (t.id === 'exportBtn') exportData();
  else if (t.id === 'installBtn' && installEvt) { Promise.resolve(installEvt.prompt()).catch(() => {}); installEvt.userChoice.finally(() => { installEvt = null; render(); }); }
  else if (t.id === 'sSave') {
    LANGS.forEach(l => { const i = $('co_' + l.k); if (i) { const v = parseFloat(i.value); if (!isNaN(v)) settings.coef[l.k] = v; } });
    settings.bulk = Math.max(0, parseFloat($('sBulk').value) || 0);
    settings.gradeCost = Math.max(0, parseFloat($('sGrade').value) || 0); settings.gradeShip = Math.max(0, parseFloat($('sShip').value) || 0); { const v = Math.round(parseFloat($('sBud').value) || 0); if (v > 0) settings.budget = v; else delete settings.budget; } { const v = parseFloat($('sCz').value); if (v >= 10 && v <= 300) settings.czK = Math.round(v) / 100; else delete settings.czK; }
    const r = parseFloat($('sRate').value); settings.rateManual = r > 0 ? r : null;
    { const v = $('sPi') ? $('sPi').value.replace(/\s+/g, '') : PI.key; if (v && v !== PI.key) { PI.key = v; PI.err = ''; save('pot.pikey.v1', v); } }
    save(LS.set, settings); closeSheet(); render(); toast('Nastavení uloženo.');
  }
  else if (t.id === 'sReset') { const keep = {}; ['bw', 'budget', 'ownLang', 'lpf', 'lcond', 'czK'].forEach(k => { if (settings[k] != null) keep[k] = settings[k]; }); settings = Object.assign({}, DEF_SETTINGS, {coef:{}}, keep); save(LS.set, settings); openSettings(); render(); }
  else if (t.id === 'toastU') { if (undoFn) undoFn(); undoFn = null; $('toast').hidden = true; }
});
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) { closeSheet(); if (view === 'novy' && draft.step === 3) { renderPicked(); renderGallery(); renderFoot(); } } });
$('dlg').addEventListener('close', () => { slEd = gs = null; stopCam(); scanStop(); camMode2(false); camRest(); if (['sbirka', 'sady', 'wishlist', 'grading', 'slaby', 'mojeboxy', 'penize'].includes(view)) render(); if (cgNew && view === 'centering') { cgNew = false; if (cgFlow && cg.front) cg.side = 'front'; renderCentering(); scrollTo(0, 0); } });
$('dlg').addEventListener('close', () => { if (view === 'novy' && draft.step === 3) { renderPicked(); renderFoot(); updLsc(); } });
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.classList.contains('fnin')) return fnShow(t);
  if (t.id === 'gsQ' && gs) return gsSearch(t.value);
  if (t.id === 'setFindQ') { setFind = t.value; setMax = 60; renderSetAll(); }
  else if (t.id === 'stQ') { st.q = t.value; st.max = 60; stGrid(); }
  else if (t.dataset.wt) { const x = wish.find(o => o.uid === t.dataset.wt); if (x) { x.target = t.value === '' ? null : Math.max(0, Number(t.value)); persistWish(); } }
  else if (t.id === 'pickQ') { pickQ = t.value; renderPick(); }
  else if (t.id === 'setQ') { setQuery = t.value; renderSetGrid(false); }
  else if (t.id === 'hitQ') { hitQuery = t.value; if (hitScope === 'all') searchGlobal(hitQuery); else { const rf = $('rfil'); if (rf) rf.style.display = hitQuery ? 'none' : ''; renderGallery(); } }
  else if (t.id === 'histQ') { histQuery = t.value; const keep = t.selectionStart; renderHistory(); const n = $('histQ'); n.focus(); n.setSelectionRange(keep, keep); }
  else if (t.id === 'fPrice') { draft.price = t.value === '' ? '' : Number(t.value); draft.priceTouched = true; saveDraft(); updLsc(); budUpd(draft.gift ? 0 : Number(draft.price) || 0, draft.date, draftOld()); }
  else if (t.id === 'fPacks') { draft.packs = t.value === '' ? '' : Number(t.value); saveDraft(); updLsc(); }
  else if (t.id === 'fDate') { draft.date = t.value; saveDraft(); budUpd(draft.gift ? 0 : Number(draft.price) || 0, draft.date, draftOld()); }
  else if (t.id === 'fPlace') { draft.place = t.value; saveDraft(); }
  else if (t.id === 'fExtra') { draft.extra = t.value === '' ? 0 : Number(t.value); saveDraft(); renderFoot(); updLsc(); }
  else if (t.id === 'addQ') { addQ = t.value; renderAddRes(); }
  else if (t.dataset.obuy) { const x = owned.find(o => o.uid === t.dataset.obuy); if (x) { if (t.value === '') delete x.buy; else x.buy = Math.max(0, Number(t.value)); persistOwned(); } }
  else if (t.dataset.trc) { const x = trades.find(o => o.uid === t.dataset.trc); if (x) { x.cost = t.value === '' ? null : Math.max(0, Number(t.value)); persistTrades(); } }
  else if (t.id === 'bxQ') { bxQ = t.value; renderBoxRows(); }
  else if (t.id === 'ncQ') { ncQ = t.value; renderNcList(); }
  else if (t.id === 'dupP' && dup) { dup.price = Math.max(0, Number(t.value) || 0); if (!dup.edited) $('dupT').value = dup.txt = dupText(); }
  else if (t.id === 'dupT' && dup) dup.edited = true;
  else if (lstInput(t)) {}
  else if (t.id === 'sfP' && sale && sale.kind === 'buy') budUpd(Number(t.value) || 0, ($('sfD') || {}).value);
  else if (t.id === 'bxP') { if (bx.mode === 'have' && !bx.rec) budUpd(Number(t.value) || 0, todayStr()); bx.price = t.value === '' ? null : Math.max(0, Number(t.value)); const x = bx.rec && boxes.find(o => o.uid === bx.rec); if (x) { x.buy = bx.price; persistBoxes(); } boxVerdict(); clearTimeout(bxT); bxT = setTimeout(() => { const b = bx && boxCalc(bx.sid, bx.k); if (b && b.ev != null && $('bxO')) loadPool(bx.sid).then(P => { if ($('bxO')) boxOpenInfo(P, b); }).catch(() => {}); }, 350); }
  else if (t.id === 'sellQ') { sellQ = t.value; renderSellList(); }
  else if (t.id === 'wpQ') { wpQ = t.value; renderWatchPick(); }
  else if (t.dataset.oovr != null) { const x = owned.find(o => o.uid === t.dataset.oovr); if (x) { x.override = t.value === '' ? null : Number(t.value); delete x.ovs; delete x.ovt; persistOwned(); } }
  else if (t.dataset.ovr != null) { const h = draft.hits[+t.dataset.ovr]; if (h) { h.override = t.value === '' ? null : Number(t.value); delete h.ovs; delete h.ovt; saveDraft(); updLsc(); } }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.dataset.wt) { if (view === 'wishlist' && !$('dlg').open) renderWish(); }
  else if (t.id === 'bxS') { bxSort = t.value; renderBoxRows(); }
  else if (t.id === 'ncO') { ncSort = t.value; renderNcList(); }
  else if (t.id === 'setLangS') { setLang = t.value; setFind = ''; setEra = 'all'; setMax = 60; renderSets(); }
  else if (t.id === 'stS') { st.sort = t.value; stGrid(); }
  else if (t.id === 'verS') verPick(t.value);
  else if (t.id === 'slG' && slEd) { slRead(); slDraw(); const g = $('slG'); if (g) g.focus(); }
  else if (t.dataset.greal) { const ref = t.dataset.greal; let k = '';
    cgMod(ref, +t.dataset.i, c => { if (t.value) { c.real = +t.value; k = c.k = c.k || uid(); } else { delete c.real; k = c.k || ''; } });
    const r = k && cgRec(ref); if (r) { const L = slabsOf(r.x).slice(), i = L.findIndex(s => s.k === k); if (t.value) { if (i >= 0) L[i] = Object.assign({}, L[i], {g:String(+t.value)}); else L.push({id:uid(), c:'PSA', g:String(+t.value), d:todayStr(), k}); } else if (i >= 0) L.splice(i, 1); if (L.length) r.x.slabs = L; else delete r.x.slabs; r.save(); } }
  else if (t.id === 'histSort') { histSort = t.value; renderHistory(); }
  else if (t.id === 'addSet') { addSet = t.value; renderAddRes(); }
  else if (t.id === 'fLang') { draft.lang = t.value; draft.hits.forEach(h => { delete h.loc; const l = EU(draft.lang) && euLoc(h, draft.lang); if (l) h.loc = l; }); saveDraft(); renderProdStep(); updLsc(); }
  else if (t.id === 'batLang') { if (bat && bat.rows) { bat.lang = t.value; const R = bat.rows, b = bat; batDraw(); if (EU(b.lang)) [...new Set(R.flatMap(r => r.ids).map(setIdOf))].forEach(sid => locSet(b.lang, sid).then(() => { if (bat === b) batDraw(); }).catch(() => {})); } }
  else if (t.id === 'addLang' || t.id === 'scanLang') { setCardLang(t.value); renderAddRes(); if (t.id === 'scanLang') { loadPaddle(scanLang).catch(() => {}); if (CJK(scanLang)) loadVisA(scanLang).catch(() => {}); } if (t.id === 'scanLang' && lvC && lvC.state !== 'busy') { liveLast = null; liveResume(true); } }
  else if (t.dataset.wtg) { setTarget(t.dataset.wtg, t.value === '' ? null : Number(t.value)); if (view === 'hlidani' && !$('dlg').open) renderWatch(); }
  else if (t.dataset.wbox) { const [sid, k] = t.dataset.wbox.split('|'); boxWatch(sid, k, t.value === '' ? null : Number(t.value)); }
  else if (t.dataset.olang) { const x = owned.find(o => o.uid === t.dataset.olang); if (x) {
    const old = x.loc && x.loc.id, L = x.lang = t.value; let c = null;
    if (CJK(L)) { try { const X = await loadAsia(L); c = (isJaLoc(x.loc) && X.byId.get(old)) || (X.byEn.get(x.id) || []).slice().sort((a, b) => a.x - b.x || b.s.b - a.s.b)[0] || null; } catch {} }
    if (c) { x.loc = asiaLoc(c, L); asiaFetch(c).then(() => { if (x.loc) { x.loc.e = asiaLoc(c, L).e; persistOwned(); } }); } else if (!isAsiaId(x.id)) delete x.loc;
    locBackfill(); persistOwned(); openCard(x, x.lang, {own:x.uid});
  } }
  else if (t.id === 'slF') { const f = t.files[0]; t.value = ''; if (f) try { slabScan(await fileCanvas(f, 3000)); } catch { const o = $('scanOut'); if (o) o.innerHTML = '<div class="err">Tuhle fotku neumím otevřít.</div>'; } }
  else if (gs && t.id === 'gsLang') gsLang(t.value);
  else if (gs && t.id === 'gsVr') { const v = (gs.vs || []).find(q => q.k === t.value); slRead(); gs.vr = v ? {k:v.k, n:v.n, e:v.e} : null; gsDraw(); }
  else if (gs && (t.id === 'slG' || t.id === 'slC')) { slRead(); gsDraw(); }
  else if (t.id === 'cgF') { const f = t.files[0]; t.value = ''; if (f) try { stopCam(); cgTake(await fileCanvas(f, 3200)); } catch { const o = $('scanOut'); if (o) o.innerHTML = '<div class="err">Tuhle fotku neumím otevřít.</div>'; } }
  else if (t.id === 'scanF') { const f = t.files[0]; t.value = ''; if (!f) return; try { const cv = await fileCanvas(f); scanCanvas(cv, false); } catch { const o = $('scanOut'); if (o) o.innerHTML = '<div class="err">Tuhle fotku neumím otevřít.</div>'; } }
  else if (t.id === 'importF') {
    const f = t.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); const list = Array.isArray(d) ? d : d.openings;
      if (!Array.isArray(list)) throw 0;
      let no = 0;
      if (Array.isArray(d.owned)) { const us = new Set(owned.map(x => x.uid)); d.owned.forEach(x => { if (x && x.uid && x.id && !us.has(x.uid)) { owned.push(x); no++; } }); persistOwned(); }
      if (Array.isArray(d.wish)) { const us = new Set(wish.map(x => x.uid)); d.wish.forEach(x => { if (x && x.uid && x.id && !us.has(x.uid)) wish.push(x); }); persistWish(); }
      for (const [L, list, put] of [[d.boxes, boxes, persistBoxes], [d.trades, trades, persistTrades]]) if (Array.isArray(L)) { const us = new Set(list.map(x => x.uid)); L.forEach(x => { if (x && x.uid && !us.has(x.uid)) list.push(x); }); put(); }
      const ids = new Set(openings.map(o => o.id)); let n = 0;
      list.forEach(o => { if (o && o.id && o.setName && !ids.has(o.id)) { o = Object.assign({}, o); if (!Array.isArray(o.hits)) o.hits = []; openings.push(o); n++; } });
      if (d.settings && typeof d.settings === 'object') { settings = Object.assign({}, DEF_SETTINGS, settings, setUp(d.settings)); save(LS.set, settings); }
      persistOpenings(); closeSheet(); render(); toast(`Načteno ${n} ${plural(n, 'opening', 'openingy', 'openingů')}${no ? ` a ${no} ${plural(no, 'karta', 'karty', 'karet')} sbírky` : ''} ze zálohy.`);
    } catch { toast('Soubor není platná záloha.'); }
    t.value = '';
  }
});
// ---------------- NAVIGATION ----------------
const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const NI = {
  domu:I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  sbirka:I('<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M17 7.5 20 8.6a1 1 0 0 1 .6 1.3l-3.4 9.4"/>'),
  sady:I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>'),
  wishlist:I('<path d="M12 20s-7.5-4.6-9-9.3C1.8 6.9 4.3 4 7.3 4c2 0 3.6 1.1 4.7 2.8C13.100 5.1 14.700 4 16.700 4c3 0 5.500 2.900 4.300 6.700C19.500 15.400 12 20 12 20z"/>'),
  historie:I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  statistiky:I('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  novy:I('<path d="M12 5v14M5 12h14"/>'),
  boxy:I('<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  mojeboxy:I('<path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4"/>'),
  nanecisto:I('<path d="M6 3h12v18H6zM6 7h12"/><path d="m12 10 1.200 2.500 2.800.4-2 1.900.5 2.700-2.500-1.300-2.500 1.300.5-2.700-2-1.900 2.800-.4z"/>'),
  centering:I('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 7v10M8.500 12h7"/>'),
  grading:I('<path d="M12 3l2.600 2 3.300-.1.900 3.200 2.700 1.900-1.200 3.100 1.200 3.100-2.700 1.900-.9 3.200-3.300-.1L12 23l-2.600-1.800-3.300.1-.9-3.200-2.700-1.900 1.200-3.100L2.500 10l2.700-1.900.9-3.200 3.300.1z" transform="scale(.92) translate(1 -.6)"/><path d="m9 12 2 2 4-4"/>'),
  slaby:I('<rect x="5" y="2.500" width="14" height="19" rx="2"/><path d="M5 8h14M8 5.250h5M15.500 5.250h.5"/><rect x="8" y="10.500" width="8" height="8.500" rx="1"/>'),
  penize:I('<path d="M3 7h18v12H3zM3 7l3-3h12l3 3"/><circle cx="12" cy="13" r="2.500"/>'),
  trh:I('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  hlidani:I('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 7h-17S6 15 6 9M10 20h4"/><path d="M19 3l2 2M5 3 3 5"/>'),
  menu:I('<rect x="4" y="4" width="6" height="6" rx="1.500"/><rect x="14" y="4" width="6" height="6" rx="1.500"/><rect x="4" y="14" width="6" height="6" rx="1.500"/><rect x="14" y="14" width="6" height="6" rx="1.500"/>'),
};
// every place of the app, once: the side panel, the phone menu and the tabs are all drawn from this
const NAV = [
  {k:'prehled', n:'Přehled', c:'#ff7a1a', c2:'#ff2d55', v:[['domu', 'Přehled', 'Co je nového']]},
  {k:'sbirka', n:'Sbírka', c:'#3d8bff', c2:'#33e0ff', v:[['sbirka', 'Moje karty', 'Co máš a kolik to stojí'], ['sady', 'Sady', 'Co v nich je a co ti chybí'], ['wishlist', 'Wishlist', 'Karty, které chceš']]},
  {k:'boxy', n:'Boxy a ETB', c:'#a06bff', c2:'#ff6bcb', v:[['boxy', 'Poradce', 'Koupit, otevřít, prodat?'], ['mojeboxy', 'Moje boxy', 'Co máš doma zavřené'], ['nanecisto', 'Nanečisto', 'Otevři si box zadarmo']]},
  {k:'openingy', n:'Openingy', c:'#ff4d6d', c2:'#ff9d3c', v:[['historie', 'Historie', 'Všechno, co jsi otevřel'], ['statistiky', 'Statistiky', 'Bilance a nejlepší sady'], ['novy', 'Nový opening', 'Zapsat otevření']]},
  {k:'penize', n:'Peníze a trh', c:'#35d07f', c2:'#b6ff5c', v:[['penize', 'Nákupy a prodeje', 'Kolik jsi opravdu vydělal'], ['hlidani', 'Hlídání cen', 'Co zlevnilo a zdražilo'], ['trh', 'Trh', 'Co roste, padá a vychází']]},
  {k:'grading', n:'Grading', c:'#ffc400', c2:'#ff7a1a', v:[['centering', 'Centering', 'Změř okraje a odhadni PSA'], ['grading', 'Vyplatí se PSA?', 'Které karty poslat na grading'], ['slaby', 'V krabičce', 'Naskenuj kartu od PSA, CGC nebo BGS']]},
];
const VIEWS = NAV.flatMap(g => g.v.map(x => x[0])), grpOf = v => NAV.find(g => g.v.some(x => x[0] === v)) || NAV[0];
const navLink = ([v, n, d], long) => `<a href="#${v}" data-nav="${v}"><i>${NI[v]}</i><span><b>${n}</b>${long ? `<small>${d}</small>` : ''}</span></a>`;
// "what do you want to do?": every page and the most used actions, found by any word (no diacritics needed)
const KW = {domu:'domu home start prehled', sbirka:'karty sbirka hodnota moje graf', sady:'sada sady set kolekce chase co je uvnitr chybi', wishlist:'chci prani wishlist', boxy:'etb box booster bundle vyplati koupit otevrit prodat poradce', mojeboxy:'moje boxy doma zavrene sealed', nanecisto:'simulace zadarmo otevrit nanecisto zkusit balicky stare balicky 1. edice first edition 1st edition charizard base set 1999', historie:'historie openingy otevrene seznam', statistiky:'statistiky bilance navratnost utraceno utratil vratilo nejlepsi nejhorsi sada graf balicek prumer opening', novy:'novy opening zapsat otevrel', penize:'penize nakup prodej vydelal utratil plus minus rozpocet', trh:'trh ceny roste pada novinky vychazi', hlidani:'hlidat hlidani cena ceny cil upozorneni alert zlevnilo zdrazilo prodat koupit hranice etb box karta', centering:'centering okraje zmerit psa odhad znamka', grading:'psa grading gradovat vyplati poslat bgs cgc znamka poplatek postovne', slaby:'slab slaby krabicka krabicce gradovane karty psa cgc bgs beckett sgc tag ace certifikat stitek znamka'};
const FN_ACT = [['scan', 'Skenovat kartu', 'Vyfoť kartu a přidej ji do sbírky', 'sken skenovat foto kamera vyfotit pridat kartu', 'cam'],
  ['scanser', 'Skenovat víc karet za sebou', 'Série: každou poznanou kartu rovnou přidám', 'serie hromadne vic karet booster otevrel naskenovat vsechny najednou', 'cam'],
  ['slscan', 'Skenovat kartu v krabičce', 'PSA, CGC, BGS: známku i certifikát přečtu ze štítku', 'slab krabicka gradovana karta psa cgc bgs beckett stitek certifikat znamka naskenovat skenovat', 'cam'],
  ['addopen', 'Najít kartu podle jména', 'A přidat ji do sbírky', 'najit hledat pridat jmeno rucne karta', 'search'],
  ['buyopen', 'Koupil jsem', 'Kartu, box nebo něco dalšího', 'koupil nakup zaplatil', 'novy'],
  ['sellopen', 'Prodal jsem', 'Kartu nebo box', 'prodal prodej', 'penize'],
  ['dupopen', 'Duplikáty', 'Karty, které máš víckrát', 'duplikaty duplikat dvakrat vickrat navic vymena vymenit prodat', 'sbirka'],
  ['lstpick', 'Chci prodat', 'Cena a hotový inzerát na Vinted nebo Bazoš', 'prodat prodam inzerat vinted bazos cardmarket facebook marketplace cena kartu karty box', 'penize'],
  ['budset', 'Měsíční rozpočet', 'Kolik chci za měsíc utratit', 'rozpocet limit utrata mesic mesicne utratit kapesne setrit', 'penize'],
  ['wadd', 'Hlídat cenu', 'Až karta nebo box zlevní či zdraží', 'hlidat cenu cena cil alert upozornit zlevni zdrazi etb box karta', 'hlidani'],
  ['cfg', 'Nastavení', 'Kurz, bulk, poplatek a poštovné za grading', 'nastaveni kurz bulk poplatek postovne koeficient grading', 'menu'],
  ['cfg', 'Záloha dat', 'Přenos do jiného telefonu', 'zaloha export import prenos obnovit soubor', 'menu'],
  ['acc', 'Účet', 'Přihlášení a synchronizace', 'ucet prihlasit synchronizace cloud odhlasit', 'menu']];
const FN_STOP = new Set('a i v ve na do se si je jsem jsi mam muj moje co jak kde kolik chci chtel bych to ten ta ty za od pro po k s z u o mi me muzu muze potrebuju chtela bys nejak'.split(' '));
function fnFind(q) {
  const W0 = norm(q).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(Boolean), W = W0.filter(w => !FN_STOP.has(w)); if (!W0.length) return []; if (!W.length) W.push(...W0);
  const all = [...NAV.flatMap(g => g.v.map(([v, n, d]) => ({v, n, d, k:KW[v] || '', g:g.n, c:g.c, c2:g.c2, ico:NI[v]}))), ...FN_ACT.map(([a, n, d, k, ic]) => ({a, n, d, k, ico:ic === 'cam' ? ICON.cam : ic === 'search' ? ICON.search : NI[ic], c:'#ff7a1a', c2:'#ffc400'}))];
  const need = Math.max(1, Math.round(W.length * 0.5));
  return all.map(x => { const nm = norm(x.n).split(/[^a-z0-9]+/), rest = norm(x.d + ' ' + x.k + ' ' + (x.g || '')).split(/[^a-z0-9]+/); let sc = 0, hit = 0; for (const w of W) { const a = nm.some(t => t.startsWith(w)) ? 3 : rest.some(t => t.startsWith(w)) ? 1 : w.length > 3 && [...nm, ...rest].some(t => t.includes(w)) ? 0.5 : 0; if (a) { hit++; sc += a; } } if (hit < need) return null; return Object.assign(x, {sc}); }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 8);
}
const fnHTML = q => { const L = fnFind(q); return L.length ? L.map(x => `${x.v ? `<a href="#${x.v}" data-nav="${x.v}"` : `<button type="button" data-fn="${x.a}"`} class="fnx" style="--ac:${x.c};--ac2:${x.c2}"><i>${x.ico}</i><span><b>${esc(x.n)}</b><small>${esc(x.d)}${x.g && x.g !== x.n ? ` · ${esc(x.g)}` : ''}</small></span>${x.v ? '</a>' : '</button>'}`).join('') : `<p class="mute fn0">Nic takového jsem nenašel. Zkus jiné slovo, třeba „cena“, „ETB“ nebo „PSA“.</p>`; };
function fnShow(inp) { const box = inp.closest('.side,.menu'), q = inp.value.trim(); box.classList.toggle('q', !!q); box.querySelector('.fnr').innerHTML = q ? fnHTML(q) : ''; }
// actions run through the same buttons the rest of the app uses
function fnRun(a) {
  if ($('menuD').open) $('menuD').close(); document.querySelectorAll('.fnin').forEach(i => { i.value = ''; fnShow(i); });
  if (a === 'cfg') return openSettings(); if (a === 'acc') return openAccount();
  const b = document.createElement('button'); b.type = 'button'; b.hidden = true; b.setAttribute('data-' + a, ''); document.body.appendChild(b); b.click(); b.remove();
}
const fnBox = id => `<div class="srch fns">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" class="fnin" id="${id}" placeholder="${id === 'fnQs' ? 'Najít funkci…  /' : 'Co chceš udělat? Třeba „PSA“'}" autocomplete="off" enterkeyhint="go" aria-label="Najít funkci"></div><div class="fnr" role="list"></div>`;
function drawNav() {
  $('side').querySelector('.brand').insertAdjacentHTML('afterend', fnBox('fnQs'));
  $('side').insertAdjacentHTML('beforeend', NAV.map(g => `<div class="sg" style="--ac:${g.c};--ac2:${g.c2}">${g.v.length > 1 ? `<h4>${g.n}</h4>` : ''}${g.v.map(x => navLink(x)).join('')}</div>`).join(''));
  $('menuD').innerHTML = `<div class="mh"><b>Menu</b><button type="button" class="ib" data-menux aria-label="Zavřít menu">✕</button></div>${fnBox('fnQ')}<div class="mg">${NAV.slice(1).map((g, i) => `<section style="--ac:${g.c};--ac2:${g.c2};--i:${i}"><h4>${g.n}</h4><div>${g.v.map(x => navLink(x, true)).join('')}</div></section>`).join('')}</div><div class="mf"><button type="button" class="btn sm" data-acc>Účet</button><button type="button" class="btn sm" data-cfg>Nastavení</button></div>`;
}
function openMenu() { const d = $('menuD'); if (!d.open) { d.classList.remove('out'); d.showModal(); } }
function closeMenu() { const d = $('menuD'); if (!d.open) return; if (RM.matches) { d.close(); return; } d.classList.add('out'); setTimeout(() => { d.classList.remove('out'); if (d.open) d.close(); }, 180); }
let tabGrp = null;
function drawTabs() {
  const g = grpOf(view), T = $('tabs'), show = g.v.length > 1 && view !== 'novy';
  T.hidden = !show; if (!show) { tabGrp = null; return; }
  if (tabGrp !== g.k) { tabGrp = g.k; T.innerHTML = `<div class="tb" role="navigation" aria-label="${g.n}"><i class="ind"></i>${g.v.map(([v, n]) => `<a href="#${v}" data-tab="${v}">${NI[v]}${n}</a>`).join('')}</div>`; }
  const b = T.firstElementChild, a = b.querySelector(`[data-tab="${view}"]`), ind = b.firstElementChild;
  b.querySelectorAll('a').forEach(x => x === a ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  if (a) { ind.style.width = a.offsetWidth + 'px'; ind.style.transform = `translateX(${a.offsetLeft}px)`; b.scrollTo({left:a.offsetLeft - (b.clientWidth - a.offsetWidth) / 2, behavior:RM.matches ? 'auto' : 'smooth'}); }
}
function openPlus() {
  const row = (act, ico, n, s, c) => `<button type="button" class="qa" ${act} style="--ac:${c}"><i>${ico}</i><span><b>${n}</b><small>${s}</small></span></button>`;
  sheet(`<div class="shd"><span class="grab"></span><h3>Co chceš přidat?</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd qas">
    ${row('data-goto="novy"', NI.boxy, 'Nový opening', 'Otevřel jsem balíček, ETB nebo box', '#ff4d6d')}${row('data-scan', ICON.cam, 'Naskenovat kartu', 'Vyfoť kartu a přidej ji do sbírky', '#3d8bff')}${row('data-scanser', ICON.cam, 'Naskenovat víc karet', 'Třeba celý booster: každou kartu rovnou přidám', '#33e0ff')}${row('data-slscan', NI.slaby, 'Karta v krabičce', 'PSA, CGC, BGS: známku přečtu ze štítku', '#ffc400')}${row('data-buyopen', NI.novy, 'Koupil jsem', 'Kartu, box nebo něco dalšího', '#a06bff')}${row('data-lstpick', NI.penize, 'Chci prodat', 'Cena a hotový inzerát na Vinted nebo Bazoš', '#33e0ff')}${row('data-sellopen', NI.penize, 'Prodal jsem', 'Kartu nebo box', '#35d07f')}${row('data-goto="centering"', NI.centering, 'Změřit centering', 'A odhadnout známku PSA', '#ffc400')}</div>`);
}

// ---------------- GRADED CARDS: reading the label of a slab ----------------
// own camera and own page: the label is read (company, grade, certificate, card), the picture of the card only decides when the label is not enough
if (location.hostname === 'localhost') window.__slab = {slabText, slabFind, slabLook, slabScan, get idx() { return cardIdx; }, get sets() { return sets; }, setNm, officialOf, loadPaddle, loadYears:() => loadYears(), AX, sure:l => slabSure(l), imgSrc, get gs() { return gs; }};
let gs = null; // what was read and what will be saved: {thumb, lang, L found cards, i chosen, vr, to, lab label, chk, find}
const SLAB_X = /^\W*(AOG|GMA|HGA|ISA|RCG|MNT|EGS|CCC|ARS|BRG|GRAAD)\W*$/;
const SLAB_W = [[/PRISTINE/, '10P'], [/BLACK\s*LABEL/, '10B'], [/G[EF]M\W*M(IN)?T/, 'gem'], [/N(EA)?[MR]\W*M(IN)?T\W*M(IN)?T\s*\+|\bNM\W*M(IN)?T\s*\+/, '8.5'], [/NEAR\s*MINT\W*MINT|\bNM\W*M(IN)?T\b/, '8'], [/NEAR\s*MINT\s*\+|\bNM\s*\+/, '7.5'], [/\bEX\W?NM\s*\+/, '6.5'], [/\bEX\W?(MT|NM|MINT)\b/, '6'], [/NEAR\s*MINT|^\W*NM\b/, '7'], [/\bMINT\s*\+/, '9.5'], [/\bMINT\b/, '9'],
  [/^\W*VG\W?EX\s*\+/, '4.5'], [/^\W*VG\W?EX\b/, '4'], [/^\W*(EX|EXCELLENT)\s*\+/, '5.5'], [/^\W*(EX|EXCELLENT)\W*\d?\W*$/, '5'], [/^\W*(VG|VERY GOOD)\s*\+/, '3.5'], [/^\W*(VG|VERY GOOD)\W*\d?\W*$/, '3'], [/^\W*GOOD\s*\+/, '2.5'], [/^\W*GOOD\W*\d?\W*$/, '2'], [/^\W*(FR|FAIR)\W*[\d.]*\W*$/, '1.5'], [/^\W*(PR|POOR)\W*\d?\W*$/, '1']];
const SLAB_LANG = [['ja', /JAPA|PANESE|\bANESE|\bJPN\b/], ['ko', /KOREA/], ['zh', /CHINESE|\bCHN\b/], ['de', /GERMAN|DEUTSCH/], ['fr', /FRENCH|FRAN[CÇ]AIS/], ['it', /ITALIAN/], ['es', /SPANISH|ESPA[NÑ]OL/], ['pt', /PORTUGUESE/]];
const SLAB_VR = {'Poké Ball':/POK[EÉ]\W*BALL/, 'Master Ball':/MASTER\W*BALL/, '1. edice':/1ST\W*ED|FIRST\W*ED/, Shadowless:/SHADOWLESS/, Staff:/\bSTAFF\b/, Prerelease:/PRE\W?RELEASE/, 'Cosmos Holo':/COSMOS/, GameStop:/GAME\s*STOP/, 'EB Games':/EB\s*GAMES/, 'Pokémon Center':/POK[EÉ]MON\s*CENTER/, 'Cracked Ice':/CRACKED/, League:/\bLEAGUE\b/, 'Razítko sady':/STAMP/};
// lines of text of one part of the picture, straightened and read: [{t, c sureness, x, y, w, h}] in pixels of the picture
async function slabText(P, src, R, on, max = 24, min = 0) {
  const W = 1000, k = W / R[2], H = Math.max(60, Math.min(1500, Math.round(R[3] * k))), c = mkCv(W, H), x = c.getContext('2d', {willReadFrequently:true}); x.imageSmoothingQuality = 'high';
  const draw = a => { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#777'; x.fillRect(0, 0, W, H); x.translate(W / 2, H / 2); x.rotate(-a * Math.PI / 180); x.translate(-W / 2, -H / 2); x.drawImage(src, R[0], R[1], R[2], R[3], 0, 0, W, H); x.setTransform(1, 0, 0, 1, 0, 0); };
  const pix = () => { const d = x.getImageData(0, 0, W, H); return {w:W, h:H, d:d.data}; }, run = sk => eyeDo('text', () => ({im:pix(), sk}), a => [a.im.d.buffer], a => Vision.text(a.im, a.sk));
  draw(0); const {a} = await run(true); on(); if (a) draw(a); const {boxes} = await run(false); on();
  let red = 0; { const d = pix().d; for (let i = 0; i < d.length; i += 64) if (d[i] > 130 && d[i + 1] < d[i] * 0.45 && d[i + 2] < d[i] * 0.5) red++; red /= d.length / 64; }
  const mid = l => l.map(b => b.h).sort((p, q) => p - q)[l.length >> 1], B0 = boxes.filter(b => !b.bar && b.h > 9), med = mid(B0.filter(b => b.w > b.h * 2.5)) || mid(B0) || 1, B = B0.filter(b => b.w > b.h * 0.8 || b.h > med * 0.85), out = []; out.red = red; out.n = B.length; out.a = a;
  if (B.length < min) { c.width = c.height = 0; return out; }
  B.sort((p, q) => (q.w * Math.min(q.h, med * 2)) - (p.w * Math.min(p.h, med * 2))); // the longest lines first, little specks last
  for (const b of B.slice(0, max)) {
    const px = b.h * 0.35, py = b.h * 0.16, X = Math.max(0, b.x - px), Y = Math.max(0, b.y - py), w = Math.min(W - X, b.w + 2 * px), h = Math.min(H - Y, b.h + 2 * py), r = await padRead(P, c, X / W, Y / H, w / W, h / H); on();
    if (r.t && r.c > 0.45) out.push({t:r.t, c:r.c, x:R[0] + b.x / k, y:R[1] + b.y / k, w:b.w / k, h:b.h / k});
  }
  c.width = c.height = 0;
  return out.sort((p, q) => p.y - q.y || p.x - q.x), out;
}
const slabDig = t => t.replace(/[OQD]/gi, '0').replace(/[Il|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2');
// what the label says; every company prints the same things in a different place, so the words decide, not the position
function slabParse(L) {
  const U = L.map(l => Object.assign({u:l.t.toUpperCase().replace(/\s+/g, ' ').trim()}, l)), hs = (U.some(l => l.u.length > 5) ? U.filter(l => l.u.length > 5) : U).map(l => l.h).sort((a, b) => a - b), med = hs[hs.length >> 1] || 1, sc = {}, up = (k, v) => sc[k] = (sc[k] || 0) + v, r = {c:null, g:null, cert:'', year:0, nums:[], info:[], all:U.map(l => l.u).join(' | ')};
  // certificate: the longest number
  const cs = [];
  U.forEach(l => { const s = l.u.replace(/[\s.\-]/g, ''), d = s.replace(/[^0-9]/g, '').length; if (d < 5 || l.u.includes('/')) return; const m = d >= s.length * 0.7 && s.length <= 16 ? [slabDig(s).replace(/[^0-9]/g, '')] : /\d{7,13}/.exec(s); if (m && m[0].length >= 6 && !(m[0].length < 7 && /#/.test(l.u))) { cs.push({v:m[0], c:l.c, l, tag:/^[A-Z]\d{7}$/.test(s) ? s : ''}); } });
  cs.sort((a, b) => (b.v.length >= 7) - (a.v.length >= 7) || b.c - a.c); if (cs[0]) { r.cert = cs[0].v; r.certC = cs[0].c; }
  const N = r.cert.length;
  let sub = [];
  U.forEach(l => {
    const u = l.u;
    if (/\bC[GC6]C\b|CGC/.test(u)) { up('CGC', 3); l.co = 1; } if (hasName(u, 'certifiedguaranty') || hasName(u, 'guarantycompany')) { up('CGC', 3); l.co = 1; }
    if (hasName(u, 'beckett') || /\bB[GV]S\b/.test(u)) { up('BGS', 3); l.co = 1; } if (/\bSGC\b/.test(u)) { up('SGC', 3); l.co = 1; } if (/\bPSA\b/.test(u)) { up('PSA', 2.5); l.co = 1; }
    if (/^\W*TAG\W*$/.test(u) || hasName(u, 'taggrading')) { up('TAG', 2); l.co = 1; } if (/^\W*ACE\W*$/.test(u) || hasName(u, 'acegrading')) { up('ACE', 2); l.co = 1; } if (/^\W*PCA\W*$/.test(u) || hasName(u, 'professionalcardauth')) { up('PCA', 2); l.co = 1; }
    const o = SLAB_X.exec(u); if (o) { up('X', 1.6); r.n = o[1]; l.co = 1; }
    if (/GEM\W*MT\b|\bNM\W?MT\b(?!\s*\+)|\bEX\W?MT\b/.test(u)) up('PSA', 1.5);
    if (/CENTERING|CORNERS|EDGES|SURFACE/.test(u)) { l.sub = 1; up('BGS', 0.5); const m = /(10|\d(?:[.,]5)?)\b/.exec(u); if (m) sub.push(m[1]); }
  });
  if (L.red > 0.03) up('PSA', 1.5); if (N === 8 || N === 9) up('PSA', 0.4); if (N === 10) up('CGC', 0.4); if (N === 13) up('CGC', 1.5); if (cs[0] && cs[0].tag) up('TAG', 0.5);
  const top = Object.entries(sc).sort((a, b) => b[1] - a[1])[0]; if (top && top[1] >= 1.5) { r.c = top[0]; r.cS = top[1]; } else r.n = '';
  if (r.c === 'TAG' && cs[0] && cs[0].tag) r.cert = cs[0].tag;
  // grade: the biggest number and the words next to it have to agree
  let w = null; const nm = [];
  for (const l of U) {
    if (cs[0] && l.t === cs[0].l.t && l.y === cs[0].l.y) { l.cert = 1; continue; } if (l.sub) continue;
    if (!/#|\d\s*\/|POK[EÉ]MON/.test(l.u)) { const a = SLAB_W.find(x => x[0].test(l.u)); if (a) { l.gw = 1; w = !w || SLAB_W.indexOf(a) < SLAB_W.findIndex(x => x[1] === w) ? a[1] : w; const m = /(?:^|\s)(10|1O|IO|[1-9](?:[.,]\s?5)?)\W*$|^\W*(10|[1-9](?:[.,]\s?5)?)\s/.exec(l.u); if (m) nm.push({v:(m[1] || m[2]).replace(/[OI]/g, c => c === 'O' ? '0' : '1').replace(/,\s?|\.\s/, '.'), s:l.h / med + 1, l}); } }
    const s = l.u.replace(/^[^0-9A-Z]+|[^0-9A-Z]+$/g, '').replace(/^[IL|1][O0Q]$/, '10'), m = /^(10|[1-9])$/.exec(s) || /^([1-9])\s?[.,·]?\s?5$/.exec(s); if (m && (l.h > med * 1.25 || !/#/.test(l.u))) { l.num = 1; nm.push({v:m[0] === s && /5$/.test(s) && s.length > 1 ? m[1] + '.5' : m[1], s:l.h / med, l}); }
  }
  const K = gcoOf(r.c || 'X')[2], gem = r.c === 'BGS' ? '9.5' : '10', wv = w === 'gem' ? gem : w, fits = v => !!wv && (parseFloat(wv) === parseFloat(v) || (w === 'gem' && parseFloat(v) >= 9.5));
  nm.sort((a, b) => fits(b.v) - fits(a.v) || b.s - a.s); const big = nm[0];
  if (big && (big.s >= 1.15 || fits(big.v))) { r.g = big.v; r.gs = fits(big.v) || (!wv && big.s >= 1.8 && r.c === 'BGS'); if (big.v === '10' && (w === '10P' || w === '10B')) r.g = w; }
  else if (wv) { r.g = wv; r.gs = false; }
  if (r.g && parseFloat(r.g) === 10 && r.c === 'BGS') r.g = r.g === '10B' || (sub.length === 4 && sub.every(x => x === '10')) ? '10B' : '10P';
  if (r.g && !K.includes(r.g)) { const b = r.g.startsWith('10') ? K.find(g => g.startsWith('10')) : K.includes(String(Math.floor(parseFloat(r.g)))) ? String(Math.floor(parseFloat(r.g))) : null; r.g = b; r.gs = r.gs && !!b && b.startsWith('10'); }
  r.auth = !r.g && /AUTHENTIC|\bAUTH\b|ALTERED/.test(r.all);
  // the rest is about the card
  U.forEach(l => {
    if (l.co || l.cert || l.sub) return; const u = l.u; let y = /(?:^|\D)(19[89]\d|20[0-4]\d)(?!\d)/.exec(u); if (y && !/\/\s*20[0-4]\d/.test(u)) r.year = r.year || +y[1];
    let m, k = 0; const pn = parseNums(u); pn.forEach(n => { r.nums.push(Object.assign({w:1}, n)); k = 1; });
    if (!pn.length && (m = /[#№]\s*([A-Z]{0,5}[\s-]?\d{1,3})(?![\d])/.exec(u))) { r.nums.push({num:numKey(m[1].replace(/[\s-]/g, '')), total:null, w:1}); k = 1; }
    else if (!pn.length && !l.num && !l.gw && (m = /(?:^|[-–:]\s*|\bNO\.?\s*|\s)([A-Z]{0,5}\d{1,3})\W*$/.exec(u)) && !/^(SV|SM|XY|BW|DP)\d{1,2}$/.test(m[1])) r.nums.push({num:numKey(m[1]), total:null, w:0.6});
    if (!l.num && !(l.gw && u.length < 16)) r.info.push({t:l.t, w:/POK[EÉ]MON|PROMO/.test(u) || y || k ? 0.7 : 1});
  });
  r.lang = (SLAB_LANG.find(x => x[1].test(r.all)) || ['en'])[0];
  r.q = (r.c ? 1 : 0) + (r.g ? 1 : 0) + (r.gs ? 0.5 : 0) + (N >= 7 ? 1 : 0) + Math.min(1, r.nums.length * 0.4 + r.info.length * 0.15);
  return r;
}
let yearsP = null; const loadYears = () => yearsP = yearsP || getJSON('data/years.json').catch(() => { yearsP = null; return {}; });
// cards that fit the text of the label: [{c, s}] from the best
async function slabFind(r, lang, on) {
  const ja = CJK(lang), Y = await loadYears(); await (ja ? loadAsia(lang) : loadIndex()); on();
  const names = await nameScores(r.info, 'en', on); on();
  const flat = r.info.map(l => l.t), all = r.all, code = new Set((all.match(/[A-Z]{1,4}\d{0,2}[A-Z]?/g) || [])), S = new Map(), base = /POK[EÉ]MON\s+GAME|BASE\s+SET/.test(all), promo = /PROMO/.test(all);
  const list = ja ? AX(lang).setList.concat() : sets; let long = 0;
  for (const s of list) {
    await breathe(); on(); const nm = ja ? s.en : s.name, n = flatName(nm); let v = 0;
    if (n.length >= 7 ? flat.some(t => hasName(t, n)) : n.length >= 2 && new RegExp('(^|[^A-Z])' + n.toUpperCase() + '([^A-Z]|$)').test(all)) v = n.length;
    if (/^\d+$/.test(String(nm)) && new RegExp('(^|[^\\d/#])' + nm + '([^\\d/]|$)').test(all)) v = 9;
    if (!ja && s.id === 'base1' && base) v = 12; if (ja && code.has(s.id.toUpperCase())) v = 30;
    if (!ja && promo && ((s.id === 'svp' && /\bSVP|\bSV\b|SCARLET/.test(all)) || (s.id === 'swshp' && /SWSH|SWORD/.test(all)) || (s.id === 'smp' && /\bSMP?\b|\bSUN\b/.test(all)) || (s.id === 'xyp' && /\bXYP?\b/.test(all)) || (s.id === 'mep' && /\bMEP?\b|MEGA EVOL/.test(all)) || (s.id === 'basep' && /BLACK STAR/.test(all) && r.year < 2004))) v = 25;
    if (v) { S.set(s.id, v); long = Math.max(long, v); }
  }
  const out = [], P = ja ? AX(lang).cards : cardIdx.cards;
  for (const c of P) {
    if (c.x) continue; const n = Math.max(names.get(ja ? c.enk : c.k) || 0, ja ? names.get(c.ek) || 0 : 0, ja ? (names.get(c.sp) || 0) * 0.96 : 0), sv = S.get(c.sid) || (!ja && S.get(PARENT[c.sid])) || 0; if (n < 0.7 && !(sv && sv >= long)) continue;
    let q = 0; const bare = c.num.replace(/^[A-Z]+/, ''), off = ja ? c.s.off : officialOf(c.sid);
    for (const x of r.nums) { const same = x.num === c.num, dg = !same && x.num.replace(/^[A-Z]+/, '') === bare && (!/^[A-Z]/.test(x.num) || !/^[A-Z]/.test(c.num)); if (!same && !dg) continue; const v = same ? (x.total && off != null && String(off) === x.total ? 3 : 2.3 * x.w) : 1.7 * x.w; if (v > q) q = v; }
    if (n < 0.7 && !q) continue;
    const y = Y[(ja ? 'ja:' : '') + c.sid], yd = r.year && y ? Math.abs(y - r.year) : null, s = (n < 0.7 ? 0 : n * 3) + q + (sv ? (sv >= long * 0.98 ? 2.4 : 0.8) : 0) + (yd == null ? 0 : yd === 0 ? 1 : yd === 1 ? 0.3 : -1.5);
    if (s > 2) out.push({c, s, n, q});
  }
  const R = setRank(); return out.sort((a, b) => b.s - a.s || (R[a.c.sid] ?? 999) - (R[b.c.sid] ?? 999)).slice(0, 40);
}
const slabSure = L => !!L[0] && L[0].s >= 6 && L[0].q > 0 && L[0].n >= 0.7 && (!L[1] || L[1].s < L[0].s - 0.9);
// the label alone was not enough: compare the picture of the card under it
async function slabLook(cv, R, L, lang, on) {
  const vis = await (CJK(lang) ? loadVisA(lang) : loadVis('en')).catch(() => null); on(); if (!vis) return L;
  const [x, y, w, h] = R.map(Math.round), c = mkCv(Math.max(20, w), Math.max(20, h)); c.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, c.width, c.height);
  const p = await pickCrop(c, null, null, true, vis, on); on(); c.width = 0; if (!p) return L;
  const me = artDesc(p.c), all = visAll(vis, me), by = (CJK(lang) ? AX(lang) : cardIdx).byId, out = L.map(o => { const v = all.of(o.c.id); return Object.assign({}, o, {v, s:o.s + (v == null ? 0 : Math.max(-0.6, (v - 0.4) * 6))}); });
  visTop(vis, me, 6).forEach(t => { const k = by.get(t.id); if (k && t.s >= 0.72 && !out.some(o => o.c === k)) out.push({c:k, s:(t.s - 0.4) * 6 + (L.length ? 0 : 3), n:0, q:0, v:t.s}); });
  return out.sort((a, b) => b.s - a.s).slice(0, 40);
}

// ---- the camera for slabs: reads the label again and again until two frames say the same ----
const SLAB_R = cv => [cv.width * 0.05, cv.height * 0.03, cv.width * 0.9, cv.height * 0.38];
function openSlabCam() {
  camMode = 'slab'; liveLast = null; gs = slEd = null;
  sheet(`<div class="shd"><span class="grab"></span><h3>Karta v krabičce</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd"><div class="cam slabc" id="cam"><video id="camV" playsinline muted autoplay></video><div class="frame"><i></i></div>${torchBtn()}${liveUi()}
       <label class="camfb" for="slF"><b>${ICON.cam}</b><span>Vyfotit krabičku</span><small>Celá krabička i se štítkem nahoře</small></label></div>
     <div class="scanbar"><span></span><button type="button" class="shutter" id="shot" aria-label="Vyfotit ručně" disabled></button><label class="btn sm ghost" for="slF">Fotka</label><input type="file" id="slF" accept="image/*" hidden></div>
     <div id="scanMsg" class="amsg" hidden></div>
     <div id="scanOut"></div>
     <ul class="cgtips" id="slTips"><li>Štítek patří nahoru, do vyznačeného pruhu.</li><li>Přečtu firmu, známku, číslo certifikátu i kartu.</li><li>Když se štítek leskne, krabičku trochu nakloň.</li></ul></div>`);
  startCam(2560, 1920).then(() => sleep(300)).then(() => { if (!$('cam')) return; loadPaddle('en').catch(() => {}); return loadIndex(); }).then(() => loadYears()).catch(() => {});
}
async function slabLive() {
  const L = lvC = {tok:camTok, state:'look', slab:1, V:[], seen:performance.now()}, o = $('scanOut'), live = () => lvC === L && L.tok === camTok && camStream && $('camV');
  if (o && o.innerHTML.trim()) liveHold(); else liveSay(L, 'Připravuji čtení…', '', true);
  let P = null; while (live() && !P) { P = await loadPaddle('en').catch(() => null); if (!P && live()) { camMsg('Nejde stáhnout čtení textu. Zkontroluj internet.'); await sleep(4000); } } if (!live()) return; camMsg('');
  if (L.state === 'look') liveSay(L, 'Zarovnej krabičku do rámečku', '', true);
  while (live()) {
    // paused in the middle of reading: what was read so far has to do
    if (livePause && L.state === 'look' && L.V.length) { const V = L.V, r = V[V.length - 1], R = slabVote(V, r), key = q => [q.c, q.g, q.cert].join('|'); R.two = V.filter(q => key(q) === key(R)).length >= 2; await slabScan(L.vcv, R); continue; }
    if (livePause || L.state !== 'look' || !$('camV').videoWidth) { await sleep(250); continue; }
    const run = scanRun, V = L.V, on = () => { if (!live() || L.state !== 'look' || run !== scanRun || L.V !== V) throw new Error('stop'); };
    try {
      const cv = grabFrame(), T = await slabText(P, cv, SLAB_R(cv), on, 24, 5), r = T.length ? slabParse(T) : null; on();
      if (!r || !(r.c && r.g) || (!r.nums.length && !r.cert)) { liveSay(L, r && (r.c || r.g || r.cert) ? 'Čtu štítek, podrž ho v klidu' : 'Zarovnej krabičku do rámečku', r && (r.c || r.g) ? 'seen' : ''); if (!r) await sleep(200); continue; }
      V.push(r); L.vcv = cv; if (livePause) continue; liveSay(L, 'Čtu štítek, podrž ho v klidu', 'seen'); const key = q => [q.c, q.g, q.cert].join('|'), same = V.filter(q => key(q) === key(r)).length;
      if (!(r.cert && same >= 2) && V.length < 5) continue;
      if (navigator.vibrate) try { navigator.vibrate(35); } catch {}
      const R = same >= 2 ? r : slabVote(V, r); R.two = same >= 2; await slabScan(cv, R);
    } catch (e) { if (e.message !== 'stop') { await sleep(400); if (live() && !padP.latin) P = await loadPaddle('en').catch(() => P); } else await sleep(60); }
  }
}
// several frames that do not agree: the most frequent reading of every part
function slabVote(V, r) {
  const most = f => { const m = new Map(); V.forEach(q => { const v = f(q); if (v) m.set(v, (m.get(v) || 0) + 1 + (q.certC || 0) * 0.1); }); return [...m].sort((a, b) => b[1] - a[1])[0]; };
  const c = most(q => q.c), g = most(q => q.g), n = most(q => q.cert), out = Object.assign({}, r, {nums:V.flatMap(q => q.nums), info:V.flatMap(q => q.info), all:V.map(q => q.all).join(' | ')});
  if (c) out.c = c[0]; if (g) { out.g = g[0]; out.gs = g[1] >= 2 && V.some(q => q.g === g[0] && q.gs); } if (n) out.cert = n[0]; return out;
}
// a photo: the label can be anywhere, so look at the likely place first, then wider, then closer to what was found
async function slabFromPhoto(P, cv, framed, on) {
  const W = cv.width, H = cv.height, w = Math.min(W, H * 0.61), h = w / 0.61, X = (W - w) / 2, Y = (H - h) / 2, Z = framed ? [SLAB_R(cv)] : [];
  Z.push([X, Math.max(0, Y), w, h * 0.42], [0, 0, W, Math.min(H, W * 1.2)]); if (H > W * 1.1) Z.push([0, H * 0.3, W, Math.min(H * 0.7, W)]);
  let best = null; const good = r => r.c && r.gs && r.cert.length >= 7;
  const look = async R => { const T = await slabText(P, cv, R, on, 26); if (!T.length) return null; const r = slabParse(T); r.T = T; r.R = R; if (!best || r.q > best.q) best = r; return r; };
  for (const R of Z) {
    const r = await look(R); if (r && good(r)) break;
    if (r && r.q >= 1.5) { const K = r.T.filter(l => l.t.length > 2), x0 = Math.min(...K.map(l => l.x)), x1 = Math.max(...K.map(l => l.x + l.w)), y0 = Math.min(...K.map(l => l.y)), cw = x1 - x0; if (cw > 40 && cw < R[2] * 0.75) { const a = Math.max(0, x0 - cw * 0.15), b = Math.max(0, y0 - cw * 0.12), q = await look([a, b, Math.min(W - a, cw * 1.3), Math.min(H - b, cw * 0.62)]); if (q && good(q)) break; } }
  }
  return best;
}
async function slabScan(cv, r) {
  scanStop(); const run = scanRun, on = () => { if (run !== scanRun || !$('scanOut')) throw new Error('stop'); }, live = !!r, L = lvC, framed = live || !!(L && L.slab); scanBusy = true; camRest(); gs = slEd = null;
  if (L) { L.state = 'busy'; liveSay(L, r ? 'Přečteno, hledám kartu…' : 'Čtu štítek…', 'lock', true); }
  const say = t => { const o = $('scanOut'); if (o) o.innerHTML = `<div class="load"><span class="spin"></span>${t}</div>`; }; say(r ? 'Hledám kartu…' : 'Čtu štítek…');
  try {
    await sleep(30); const P = await loadPaddle('en').catch(e => { if (e.message === 'stop') throw e; return null; }); on();
    if (!P) { $('scanOut').innerHTML = '<div class="err">Čtení textu se nepodařilo stáhnout. Zkontroluj internet a zkus to znovu.</div>'; return; }
    if (!r) r = await slabFromPhoto(P, cv, framed, on);
    if (!r || r.q < 1.2) { $('scanOut').innerHTML = `<div class="scanst"><img src="${thumbOf(cv)}" alt=""><div><b>Štítek jsem nepřečetl</b><p class="mute" style="margin:4px 0 0;font-size:14px">Zkus víc světla, bez odlesku a štítek přes celou šířku fotky.</p><button type="button" class="btn sm ghost" style="margin-top:10px" data-gsman>Vyplnit ručně</button></div></div>`; $('scanOut').scrollIntoView({block:'nearest'}); return; }
    // the number is read twice from slightly different cuts; no check digit on it, so a difference is shown to the person
    if (!r.two && r.T && r.cert) { const c = r.T.find(l => l.t.replace(/\D/g, '').length >= 6 && slabDig(l.t.toUpperCase().replace(/[\s.\-]/g, '')).replace(/\D/g, '').includes(r.cert.replace(/\D/g, ''))); if (c) { const q = await padRead(P, cv, Math.max(0, c.x - c.h * 0.6) / cv.width, Math.max(0, c.y - c.h * 0.3) / cv.height, (c.w + c.h * 1.2) / cv.width, c.h * 1.6 / cv.height); on(); r.two = slabDig(q.t.toUpperCase()).replace(/\D/g, '').includes(r.cert.replace(/\D/g, '')); } }
    say('Hledám kartu…'); const lang = r.lang; let F = await slabFind(r, lang, on), sure = slabSure(F);
    if (!sure) {
      const K = !framed && r.T ? r.T.filter(l => l.t.length > 2) : [], x0 = Math.min(...K.map(l => l.x)), cw = Math.max(...K.map(l => l.x + l.w)) - x0, yb = Math.min(...K.map(l => l.y)) + cw * 0.3;
      const R = K.length ? [Math.max(0, x0 - cw * 0.12), Math.min(cv.height * 0.7, yb), 0, 0] : [cv.width * 0.07, cv.height * 0.3, cv.width * 0.86, cv.height * 0.66]; if (K.length) { R[2] = Math.min(cv.width - R[0], cw * 1.24); R[3] = Math.min(cv.height - R[1], cw * 1.6); }
      F = await slabLook(cv, R, F, lang, on); sure = !!F[0] && (F[0].v || 0) >= 0.7 && F[0].s >= 6 && (!F[1] || F[1].s < F[0].s - 1);
    }
    const chk = [!r.c && 'firmu', !(r.g && r.gs) && 'známku', r.cert && !r.two && 'číslo certifikátu', F.length && !sure && 'kartu'].filter(Boolean);
    gsOpen({thumb:thumbOf(cv), lang, L:F.slice(0, 12), i:F.length ? 0 : -1, r, chk, auth:r.auth}, {c:r.c || settings.slabCo || 'PSA', n:r.n || '', g:r.g || '10', cert:r.cert});
  } catch (e) { if (e.message !== 'stop' && run === scanRun && $('scanOut')) $('scanOut').innerHTML = '<div class="err">Čtení se nepovedlo. Zkus to prosím znovu.</div>'; }
  finally { if (run === scanRun) { scanBusy = false; if (lvC && lvC === L) { if (gs) { liveHold(); const o = $('scanOut'); if (o) o.scrollIntoView({block:'start', behavior:'smooth'}); } else liveHold(); } } }
}
// ---- the form with what was read ----
function gsOpen(g, e) { gs = Object.assign({to:null, vr:null, vs:null, find:!g.L.length}, g); slEd = Object.assign({scan:1, ref:'', id:null, v:''}, e); const t = $('slTips'); if (t) t.hidden = true; gsPick(gs.i); }
const gsCard = () => gs && gs.L[gs.i] && gs.L[gs.i].c;
const gsName = x => isJaLoc(x.loc) ? x.name : (x.loc && x.loc.n) || x.name; // the English name of Asian cards: that is what the label says too
function gsHit() { const c = gsCard(); if (!c) return null; const h = CJK(gs.lang) ? asiaHit(c, gs.lang) : Object.assign({}, withLoc(fromIdx(c), gs.lang)); if (gs.vr) h.vr = gs.vr; return h; }
// pieces of this card the person already has and that are not graded yet
function gsFree() { const c = gsCard(); return c ? allRecs().filter(r => r.lang === gs.lang && r.q > slabsOf(r.x).length && (CJK(gs.lang) ? r.x.loc && r.x.loc.id === c.id : r.x.id === c.id)) : []; }
function gsPick(i) {
  gs.i = i; gs.vr = gs.vs = null; const c = gsCard(), me = gs; if (i >= 0) { const f = gsFree(); gs.to = f[0] ? f[0].ref : 'new'; } gsDraw(); if (!c) return;
  (CJK(gs.lang) ? asiaFetch(c) : cardInfo(c.id)).then(d => { if (gs !== me || gsCard() !== c) return; if (!CJK(gs.lang) && d && d.vs) { gs.vs = d.vs; const t = gs.r ? gs.r.all : '', v = d.vs.find(q => q.k !== 'r' && Object.keys(SLAB_VR).some(k => q.n.includes(k) && SLAB_VR[k].test(t))) || (/REVERSE|\bREV\b/.test(t) && d.vs.find(q => q.k === 'r' || /Reverse/.test(q.n))); if (v) gs.vr = {k:v.k, n:v.n, e:v.e}; } slRead(); gsDraw(); }).catch(() => {});
}
function gsStrip() {
  const ja = CJK(gs.lang); if (!gs.L.length) return `<p class="mute" style="margin:8px 0 0;font-size:14px">${gs.q ? 'Nic takového jsem nenašel.' : 'Kartu jsem nepoznal, najdi ji podle jména.'}</p>`;
  return `<div class="gscs">${gs.L.map((o, i) => { const c = o.c, h = ja ? {id:'ja:' + c.id, image:c.img} : fromIdx(c); return `<button type="button" class="gsc" data-gsi="${i}" aria-pressed="${i === gs.i}">${imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h)))}" data-cid="${esc(h.id)}" alt="" loading="lazy">` : '<i></i>'}<b>${esc(ja ? c.enn || c.n : c.name)}</b><small>#${esc(ja ? c.l : c.localId)} · ${esc(ja ? c.s.name : setNm(c.sid))}</small></button>`; }).join('')}</div>`;
}
function gsDraw() {
  const o = $('scanOut'); if (!o || !gs || !slEd) return; const E = slEd, h = gsHit(), est = h ? slabEst(E, h, gs.lang) : 0, F = gsFree(), st = o.querySelector('.gscs'), sx = st ? st.scrollLeft : 0;
  const dup = E.cert && allRecs().find(r => slabsOf(r.x).some(s => s.cert === E.cert && s.c === E.c)), dq = document.activeElement && document.activeElement.id, lab = `${E.c === 'X' ? E.n || 'Slab' : E.c} ${gradeN(E.g)}`;
  o.innerHTML = `<div class="gsf"><div class="scanhd">${gs.thumb ? `<img src="${gs.thumb}" alt="">` : ''}<div><small>${gs.r ? 'Přečetl jsem' : 'Vyplň ručně'}</small><b>${gs.r ? esc(lab) : 'Karta v krabičce'}</b>${h ? `<span style="font-size:14px">${esc(gsName(h))}</span>` : ''}${gs.r ? `<span class="${gs.chk.length ? 'mute' : 'pos'}">${gs.chk.length ? `Zkontroluj ${esc(gs.chk.join(' a '))}.` : 'Všechno sedí, stačí uložit.'}</span>` : ''}</div></div>
    ${gs.auth ? '<p class="note">Na štítku je jen „Authentic“, bez známky. Vyber ji ručně, nebo ulož kartu jako obyčejnou.</p>' : ''}
    <div class="gsh"><div class="lab">Karta</div><select id="gsLang" aria-label="Jazyk karty">${LANGS.map(l => `<option value="${l.k}"${l.k === gs.lang ? ' selected' : ''}>${l.c}</option>`).join('')}</select></div>
    <div id="gsCs">${gsStrip()}</div>
    ${gs.find ? `<input type="search" id="gsQ" placeholder="Jméno nebo číslo, třeba charizard 4/102" autocomplete="off" aria-label="Najít kartu" value="${esc(gs.q || '')}">` : '<button type="button" class="lnk" data-gsfind>Je to jiná karta</button>'}
    ${gs.vs && gs.vs.length ? `<div class="field"><label for="gsVr">Verze karty</label><select id="gsVr"><option value="">Obyčejná</option>${gs.vs.map(v => `<option value="${esc(v.k)}"${gs.vr && gs.vr.k === v.k ? ' selected' : ''}>${esc(v.n)}</option>`).join('')}</select></div>` : ''}
    ${slFields(E, est)}
    ${F.length ? `<div class="lab" style="margin-top:14px">Který kus to je?</div><div class="chips" style="flex-wrap:wrap;margin-top:8px">${F.slice(0, 3).map(r => `<button type="button" class="chip" data-gsto="${esc(r.ref)}" aria-pressed="${gs.to === r.ref}">${r.own ? 'Už ho mám ve sbírce' : `Z openingu ${fmtDate(r.from)}`}</button>`).join('')}<button type="button" class="chip" data-gsto="new" aria-pressed="${gs.to === 'new'}">Nový kus</button></div>` : ''}
    ${dup ? '<p class="note" style="color:var(--yel)">Kartu s tímhle číslem certifikátu už ve sbírce máš.</p>' : ''}
    <button type="button" class="btn fire" style="width:100%;margin-top:14px" data-gssave${h ? '' : ' disabled'}>${h ? 'Uložit do sbírky' : 'Nejdřív vyber kartu'}</button>
    ${lvC ? '<button type="button" class="btn sm ghost" style="width:100%;margin-top:10px" data-lvnext>Naskenovat znovu</button>' : ''}</div>`;
  const s2 = o.querySelector('.gscs'); if (s2) s2.scrollLeft = sx; if (dq && $(dq) && dq !== 'gsLang' && dq !== 'gsVr') $(dq).focus({preventScroll:true});
}
let gsT = null;
function gsSearch(q) {
  gs.q = q; clearTimeout(gsT); const me = gs; gsT = setTimeout(async () => {
    try { await (CJK(me.lang) ? loadAsia(me.lang) : loadIndex()); } catch { return; } if (gs !== me || me.q !== q) return;
    const l = kk(q).length < 2 && cjkNorm(q).length < 2 && !parseQ(q).num ? [] : CJK(me.lang) ? searchAsia(q, me.lang) : searchIdx(q);
    gs.L = l.filter(c => !c.x).slice(0, 24).map(c => ({c, s:0})); slRead(); gs.i = -1; gsDraw(); const i = $('gsQ'); if (i) { i.focus({preventScroll:true}); i.setSelectionRange(q.length, q.length); }
  }, 250);
}
async function gsLang(l) {
  const me = gs; slRead(); gs.lang = l; if (gs.q) return gsSearch(gs.q); if (!gs.r) return gsDraw(); const run = scanRun;
  try { const F = await slabFind(gs.r, l, () => { if (gs !== me || run !== scanRun) throw new Error('stop'); }); gs.L = F.slice(0, 12); gs.find = !F.length; gsPick(F.length ? 0 : -1); } catch {}
}
async function gsSave() {
  slRead(); const E = slEd, c = gsCard(), G = gs, h = gsHit(); if (!E || !c) return;
  const s = {id:uid(), c:E.c, g:E.g, d:todayStr()}; if (E.c === 'X' && E.n) s.n = E.n.slice(0, 16); if (E.cert) s.cert = E.cert.slice(0, 20); if (Number(E.v) > 0) s.v = Math.round(Number(E.v));
  let ref = G.to, undo; const r = ref && ref !== 'new' ? cgRec(ref) : null; gs = slEd = null;
  if (r) { const was = slabsOf(r.x), v0 = r.x.vr; r.x.slabs = was.concat(s); if (G.vr && !v0 && (r.own ? r.x.qty : left(r.x)) === 1) r.x.vr = G.vr; r.save(); undo = () => { const q = cgRec(ref); if (!q) return; const l = slabsOf(q.x).filter(y => y.id !== s.id); if (l.length) q.x.slabs = l; else delete q.x.slabs; if (!v0) delete q.x.vr; q.save(); render(); }; }
  else { const x = CJK(G.lang) ? await addJa(c.id, 'slab', G.lang) : addOwned(c.id, G.lang, 'slab', null, G.vr); if (!x) return; ref = 'own:' + x.uid; x.slabs = slabsOf(x).concat(s); persistOwned(); undo = () => { const q = owned.find(y => y.uid === x.uid); if (!q) return; q.slabs = slabsOf(q).filter(y => y.id !== s.id); if (!q.slabs.length) delete q.slabs; undoAdd(x.uid); render(); }; }
  settings.slabCo = E.c; if (E.c === 'X') settings.slabN = E.n; save(LS.set, settings);
  const v = slabVal(s, h, G.lang), nm = gsName(h), o = $('scanOut');
  if (o) o.innerHTML = `<div class="scanhd">${imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h)))}" alt="">` : ''}<div><small>Uloženo do sbírky</small><b>${esc(slabN(s))}</b><span style="font-size:14px">${esc(nm)}</span>${v ? `<span class="pos">${slabT(s, h, G.lang)}${kc(v)}</span>` : ''}</div></div><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn fire" style="flex:1" ${lvC ? 'data-lvnext' : 'data-slscan'}>Skenovat další</button><button type="button" class="btn ghost" data-close>Hotovo</button></div>`;
  bigHit(h, G.lang, v, slabN(s)); toast(`Uloženo: ${slabN(s)} ${nm}`, undo); if (view === 'slaby') renderSlabs();
}
function gsDo(d) {
  if (d.slscan !== undefined) { openSlabCam(); return true; }
  if (d.slman !== undefined) { camMode = 'slab'; sheet('<div class="shd"><span class="grab"></span><h3>Karta v krabičce</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd"><div id="scanOut"></div></div>'); d = {gsman:''}; }
  if (d.gsman !== undefined) { scanStop(); gsOpen({thumb:'', lang:'en', L:[], i:-1, r:null, chk:[]}, {c:settings.slabCo || 'PSA', n:settings.slabN || '', g:'10', cert:''}); return true; }
  if (!gs) return false;
  if (d.gsi != null) { slRead(); gsPick(+d.gsi); return true; }
  if (d.gsfind !== undefined) { slRead(); gs.find = true; gsDraw(); const i = $('gsQ'); if (i) i.focus(); return true; }
  if (d.gsto) { slRead(); gs.to = d.gsto; gsDraw(); return true; }
  if (d.gssave !== undefined) { gsSave(); return true; }
  return false;
}
// ---- the page: everything in slabs ----
function renderSlabs() {
  const A = allRecs().flatMap(r => slabsOf(r.x).slice(0, Math.max(0, r.q)).map(s => ({r, s, v:slabVal(s, r.x, r.lang)}))).sort((a, b) => b.v - a.v), n = A.length, sum = A.reduce((t, a) => t + a.v, 0), by = {}; A.forEach(a => by[slabCo(a.s)] = (by[slabCo(a.s)] || 0) + 1);
  const raw = A.reduce((t, a) => t + (rawValue(a.r.x, a.r.lang) || 0), 0), btn = `<button type="button" class="btn fire" data-slscan>${ICON.cam} Naskenovat krabičku</button>`;
  $('v-slaby').innerHTML = `<div class="hhead"><h1>Gradované karty</h1>${n ? btn : ''}</div>
    ${n ? `<div class="kpis" style="margin:0 0 18px"><div class="kpi"><span>Hodnota</span><b>~${kc(sum)}</b></div><div class="kpi"><span>Bez krabiček by stály</span><b>${kc(raw)}</b></div></div>
      ${`<p class="mute" style="margin:0 0 12px;font-size:14px">${n} ${plural(n, 'karta', 'karty', 'karet')} v krabičce: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${esc(k)} ${c}`).join(' · ')}</p>`}
      <div class="grl">${A.map(({r, s, v}) => { const x = r.x; return `<div class="grw"><button type="button" class="gcard" data-cgshow="${esc(r.ref)}">${imgOf(x) ? `<img src="${esc(imgSrc(imgOf(x)))}" data-cid="${esc(x.id)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(gsName(x))}</b><small>${esc(r.sn)} · #${esc((x.loc && x.loc.l) || x.localId || '')}${r.lang !== 'en' ? ' · ' + esc(langOf(r.lang).c) : ''}</small><small>${Number(s.v) > 0 ? 'tvoje cena' : slabReal(s, x, r.lang) ? 'skutečné prodeje' : 'odhad'}${s.cert ? ` · č. ${esc(s.cert)}` : ''}</small></span></button><div class="ga"><span class="slt s${esc(s.c)}">${esc(slabCo(s))} <b>${esc(gradeN(s.g))}</b></span><b>${v ? slabT(s, x, r.lang) + kc(v) : '–'}</b></div></div>`; }).join('')}</div>
      <p class="note">Ceny s vlnovkou jsou odhad z ceny karty bez krabičky. Přesnou cenu si zapíšeš v detailu karty.</p>`
    : `<div class="emptyb"><h3>Zatím žádná karta v krabičce</h3><p>Vyfoť kartu od PSA, CGC, Beckettu nebo jiné firmy. Ze štítku přečtu známku, číslo certifikátu i to, která karta to je.</p>${btn}<p style="margin:14px 0 0"><button type="button" class="lnk" data-slman>Vyplnit ručně</button></p></div>`}`;
}

// ---------------- BOXES: buy, open, keep or sell ----------------
// prices, history and odds are prepared every day by scripts/build_boxes.py (branch `prices`)
const BK = [['etb', 'ETB', 'Elite Trainer Box'], ['box', 'Booster box', 'Booster Box'], ['bundle', 'Bundle', 'Booster Bundle'], ['pcetb', 'PC ETB', 'Pokémon Center ETB'], ['upc', 'UPC', 'Ultra Premium Collection'], ['pack', 'Balíček', 'Booster']];
const bkN = k => (BK.find(x => x[0] === k) || ['', k, k])[2], bkS = k => (BK.find(x => x[0] === k) || ['', k])[1];
const SELL_FEE = 0.05; // Cardmarket
let boxD = null, boxP = null, boxes = load(LS.boxes, []), trades = load(LS.trades, []);
const persistBoxes = () => { if (!save(LS.boxes, boxes)) toast('Nepodařilo se uložit – úložiště je plné. Udělej zálohu.'); };
const persistTrades = () => { if (!save(LS.trades, trades)) toast('Nepodařilo se uložit – úložiště je plné. Udělej zálohu.'); };
const loadBoxes = () => boxD ? Promise.resolve(boxD) : boxP = boxP || getJSON(HIST_URL + 'boxes.json').then(d => { d.by = new Map(d.sets.map(s => [s.id, s])); return boxD = d; }).catch(e => { boxP = null; throw e; });
const poolP = {};
const loadPool = sid => poolP[sid] = poolP[sid] || getJSON(`${HIST_URL}open/${encodeURIComponent(sid)}.json`).then(L => L.sort((a, b) => rarT(a.r) - rarT(b.r))).catch(e => { delete poolP[sid]; throw e; });
// photos of the real products: data/packs.json = {set (or the name of a set that is not out yet): {product: [width, height]}}, made by scripts/build_packs.py
let packsD = load(LS.packs, {});
const PKIND = {sleeved:'pack', blister3:'pack', checklane:'pack'};
const prodOfSet = (sid, k) => { const p = sid && packsD[sid]; k = PKIND[k] || k; return p && p[k] ? {k, w:p[k][0], h:p[k][1], src:`img/p/${String(sid).toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '')}-${k}.webp`} : null; };
const prodImg = (sid, k, o = {}) => { const p = prodOfSet(sid, k) || (o.any ? prodOfSet(sid, 'pack') : null); return p ? `<img src="${esc(p.src)}" width="${p.w}" height="${p.h}" alt="${esc(o.alt || '')}" class="pim ${o.cls || ''}"${o.i != null ? ` style="--i:${o.i}"` : ''}${o.now ? '' : ' loading="lazy"'}>` : ''; };
// one product with its shadow and a light running over the foil
const prodShow = (sid, k, cls = '') => { const p = prodOfSet(sid, k) || prodOfSet(sid, 'pack'); return p ? `<span class="prd ${p.k === 'pack' ? 'isp' : 'isb'} ${cls}" style="--m:url('${esc(p.src)}');aspect-ratio:${p.w}/${p.h}"><img src="${esc(p.src)}" width="${p.w}" height="${p.h}" alt=""></span>` : ''; };
const drawnPack = (sid, n, cls = '') => `<div class="pack ${cls}" style="${packStyle(sid)}"><i class="crimp"></i>${setLogo(sid) ? `<img src="${esc(setLogo(sid))}" alt="" class="logo">` : `<b>${esc(n)}</b>`}<i class="crimp b"></i></div>`; // only for a set without a photo
const rowPic = (sid, k, n) => prodImg(sid, k, {any:true}) || (setLogo(sid) ? `<img src="${esc(setLogo(sid))}" alt="${esc(n)}" loading="lazy">` : esc(sid));
async function loadPacks() {
  try { const d = await getJSON('data/packs.json?d=' + todayStr()); if (JSON.stringify(d) === JSON.stringify(packsD)) return; packsD = d; save(LS.packs, d); } catch { return; }
  if (view === 'novy') renderWizard(); else if (view === 'sady' && !setSel) renderSets(); else if (['boxy', 'mojeboxy', 'nanecisto', 'penize', 'domu', 'trh', 'historie'].includes(view) && !nc) render();
}
const setLogo = sid => { const s = sets.find(x => x.id === sid); return s && s.logo ? s.logo + '.webp' : ''; };
const monthY = iso => { const [y, m] = iso.split('-').map(Number); return `${['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'][m - 1]} ${y}`; };
function boxCalc(sid, k) {
  const s = boxD && boxD.by.get(sid), x = s && s.k[k]; if (!x) return null;
  const R = rate(), S = x.p * R, C = boxD.curve[k], age = Math.max(0, (dayNo(todayStr()) - dayNo(s.d)) / 30.44), b = {sid, k, s, x, q:x.q, S, age, per:S / x.q, ev:s.ev != null ? x.q * (s.ev * R + (Number(settings.bulk) || 0)) : null};
  const D = boxD.days, at = n => { const t = dayNo(boxD.day) - n; let j = -1; D.forEach((d, i) => { if (x.h[i] != null && d >= s.d && Math.abs(dayNo(d) - t) <= n * 0.12 + 4 && (j < 0 || Math.abs(dayNo(d) - t) < Math.abs(dayNo(D[j]) - t))) j = i; }); return j < 0 ? null : x.p / x.h[j] - 1; };
  b.y1 = at(365); b.m3 = at(91);
  if (C && C.l) {
    const Y = C.y.filter(Boolean).map(v => v[1]), top = Math.max(...Y), yi = Math.min(Math.floor(age / 12), Y.length - 1);
    b.fast = C.l[1] * Y[yi] / (Y.reduce((a, v) => a + v, 0) / Y.length); b.slow = b.fast / 2;
    let e = Y.findIndex((v, i) => i > 0 && v < top * 0.75); if (e < 0) e = Y.length; b.peak = e; // age (years) when boxes of this kind stop growing fast
    b.until = isoOf(dayNo(s.d) + Math.round(e * 365.25)); b.late = age >= e * 12;
    const now = C.m[Math.max(0, Math.min(11, Math.round(age) - 1))], i = C.m.findIndex((v, j) => j + 1 > age && v >= now * 1.1);
    if (age < 8 && now && i > 0 && i + 1 - age >= 2) b.wait = isoOf(dayNo(s.d) + Math.round((i + 0.5) * 30.44)); // young sets stand still for a few months
  }
  return b;
}
// c: y = good, m = so-so, n = bad
function boxAdvice(b, price) {
  const P = price > 0 ? price : b.S, r = P / b.S, A = {}, pc = v => Math.round(Math.abs(v) * 100);
  A.buy = r <= 0.9 ? {c:'y', v:'Kup', s:`Je o ${kc(b.S - P)} levnější, než za kolik se běžně prodává.`} : r <= 1.05 ? (b.wait ? {c:'m', v:'Nespěchej', s:`Cena je běžná, ale nové sady první měsíce skoro nezdražují. Stačí koupit kolem ${monthY(b.wait)}, do té doby můžeš chytit slevu.`} : b.slow >= 0.1 ? {c:'y', v:'Klidně ano', s:`Cena je běžná a ${bkS(b.k)} v tomhle stáří ještě rostou. Ber ho na schování, ne na otevření.`} : {c:'m', v:'Jen s rezervou', s:'Cena je běžná, ale růst už je pomalý. Počkej si na slevu aspoň 10 %.'}) : {c:'n', v:'Nekupuj', s:`Je o ${kc(P - b.S)} dražší než běžná cena ${kc(b.S)}.`};
  if (b.ev != null) { const d = b.ev - P; A.open = d >= 0 ? {c:'y', v:'Vyplatí se', s:`Karty uvnitř mají v průměru hodnotu ${kc(b.ev)}, tedy víc než cena.`} : b.ev >= P * 0.65 ? {c:'m', v:'Na hraně', s:`V průměru tě to bude stát ${kc(-d)}, ale při štěstí jsi v plusu.`} : {c:'n', v:'Jen pro radost', s:`Karty uvnitř mají v průměru hodnotu ${kc(b.ev)}. Otevřením tedy v průměru přijdeš o ${kc(-d)}.`}; }
  else A.open = {c:'m', v:'Nevím', s:'Pro tuhle sadu nemám šance na hity.'};
  if (b.fast == null) A.keep = {c:'m', v:'Málo dat', s:'Těchhle boxů se prodává málo, vývoj neodhadnu.'};
  else if (b.late) A.keep = b.slow >= 0.12 ? {c:'m', v:'Můžeš', s:`Nejrychlejší růst už má za sebou. Dál bývá kolem ${pc(b.slow)} až ${pc(b.fast)} % za rok.`} : {c:'n', v:'Spíš ne', s:`Růst už je pomalý, kolem ${pc(b.slow)} až ${pc(b.fast)} % za rok.`};
  else A.keep = b.slow >= 0.1 ? {c:'y', v:'Ano', s:`Za rok může stát ${kc(b.S * (1 + b.slow))} až ${kc(b.S * (1 + b.fast))}.`} : {c:'m', v:'Nic moc', s:`Za rok čekám jen ${kc(b.S * (1 + b.slow))} až ${kc(b.S * (1 + b.fast))}. Po poplatcích skoro nic nezbyde.`};
  const net = b.S * (1 - SELL_FEE);
  if (b.fast == null) A.sell = {c:'m', v:'Podle tebe', s:`Teď po poplatku dostaneš asi ${kc(net)}.`};
  else if (b.late || b.slow < 0.1) A.sell = {c:'y', v:'Klidně teď', s:`Po poplatku dostaneš asi ${kc(net)}. Čekáním už moc nezískáš.`};
  else A.sell = {c:'n', v:'Ještě ne', s:`Nejlepší doba bývá kolem ${monthY(b.until)}, kdy sadě ${b.peak === 1 ? 'bude 1 rok' : b.peak < 5 ? `budou ${b.peak} roky` : `bude ${b.peak} let`}. Pak růst zpomaluje.`};
  return A;
}
// short result for lists
function boxPill(b) { if (b.ev != null && b.ev >= b.S) return ['y', 'Vyplatí se otevřít']; if (b.fast == null) return ['m', 'Málo dat']; if (b.wait) return ['m', 'Nespěchej s koupí']; if (b.late || b.slow < 0.1) return ['m', 'Roste pomalu']; return ['y', `Drž do ${b.until.slice(0, 4)}`]; }
let bxT = null, bxK = 'etb', bxSort = 'new', bxQ = '', bx = null;
const boxWait = (id, again) => { const el = $(id); if (boxD) return true; el.innerHTML = '<div class="load"><span class="spin"></span>Načítám ceny boxů…</div>'; loadBoxes().then(() => { if ($(id) === el && el.isConnected) again(); }).catch(() => { if (el.isConnected) el.innerHTML = '<div class="err">Ceny boxů se nepodařilo načíst. Zkontroluj internet a otevři stránku znovu.</div>'; }); return false; };
function renderBoxy() {
  $('v-boxy').innerHTML = `<div class="hhead"><h1>Koupit, otevřít, nebo prodat?</h1></div><div id="bxTop"></div>
    <div class="htools"><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="bxQ" placeholder="Hledej sadu…" value="${esc(bxQ)}" autocomplete="off"></div><select id="bxS" aria-label="Řazení" style="width:auto;flex:none">${[['new', 'Nejnovější'], ['open', 'Nejlepší na otevření'], ['keep', 'Nejlepší na schování'], ['per', 'Nejlevnější balíček'], ['price', 'Nejlevnější box']].map(([k, n]) => `<option value="${k}"${bxSort === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="chips" style="margin-bottom:14px">${BK.map(([k, n]) => `<button type="button" class="chip" data-bxk="${k}" aria-pressed="${bxK === k}">${n}</button>`).join('')}</div><div id="bxL" class="bxl"></div>`;
  renderBoxRows();
}
const boxAll = k => boxD.sets.map(s => boxCalc(s.id, k)).filter(Boolean);
function renderBoxRows() {
  if (!$('bxL') || !boxWait('bxL', renderBoxRows)) return;
  const q = norm(bxQ), O = {open:(a, b) => (b.ev || 0) / b.S - (a.ev || 0) / a.S, keep:(a, b) => (b.late ? 0 : b.slow || 0) - (a.late ? 0 : a.slow || 0), per:(a, b) => a.per - b.per, price:(a, b) => a.S - b.S};
  let L = boxAll(bxK).filter(b => !q || norm(b.s.n).includes(q)); if (O[bxSort]) L.sort(O[bxSort]);
  const all = boxAll(bxK).filter(b => b.ev != null), best = all.slice().sort(O.open)[0], cheap = all.slice().sort(O.per)[0], T = $('bxTop');
  if (T) T.innerHTML = best ? `<div class="bxh"><button type="button" class="bxc" data-box="${esc(best.sid)}|${best.k}" style="--ac:#ff4d6d;--ac2:#ffc400"><small>Na otevření bolí nejmíň</small><b>${esc(best.s.n)}</b><span>Z každé stovky se v průměru vrátí ${Math.round(best.ev / best.S * 100)} Kč</span>${prodImg(best.sid, best.k, {any:true, cls:'bxp'}) || (setLogo(best.sid) ? `<img src="${esc(setLogo(best.sid))}" alt="" class="logo">` : '')}</button><button type="button" class="bxc" data-box="${esc(cheap.sid)}|${cheap.k}" style="--ac:#3d8bff;--ac2:#33e0ff"><small>Nejlevnější balíček</small><b>${esc(cheap.s.n)}</b><span>${kc(cheap.per)} za balíček, ${esc(bkS(cheap.k))} za ${kc(cheap.S)}</span>${prodImg(cheap.sid, cheap.k, {any:true, cls:'bxp'}) || (setLogo(cheap.sid) ? `<img src="${esc(setLogo(cheap.sid))}" alt="" class="logo">` : '')}</button></div>` : '';
  $('bxL').innerHTML = L.length ? L.map(boxRow).join('') + '<p class="note" style="grid-column:1/-1">Ceny jsou z Cardmarketu (střed trendu a průměrů za týden a měsíc), aktualizují se jednou denně. Výhled je odhad podle toho, jak zdražovaly starší boxy. Není to jistota, ceny můžou i klesnout.</p>' : '<div class="empty">Takovou sadu v téhle kategorii nemám.</div>';
}
function boxRow(b) {
  const [c, t] = boxPill(b), d = b.ev != null ? b.ev - b.S : null;
  return `<button type="button" class="bxr" data-box="${esc(b.sid)}|${b.k}"><span class="lg">${rowPic(b.sid, b.k, b.s.n)}</span><span class="tx"><b>${esc(b.s.n)}</b><small>${kc(b.per)} za balíček${d != null ? ` · otevřením ${kcs(d)}` : ''}</small><em class="pill ${c}">${t}</em></span><span class="pr"><b>${kc(b.S)}</b>${b.m3 != null ? Math.abs(b.m3) < 0.005 ? '<small class="mute">beze změny za 3 měs.</small>' : `<small class="${b.m3 >= 0 ? 'pos' : 'neg'}">${b.m3 >= 0 ? '▲' : '▼'} ${dec(Math.abs(b.m3) * 100, 0)} % za 3 měs.</small>` : ''}</span></button>`;
}
// what the cards inside are worth, 4000 boxes opened by the computer
function packValue(pool) {
  let v = 0, s = 0, u = 0;
  for (const p of pool) { let n = 0; if (p.s) { if (p.s !== s) { s = p.s; u = Math.random(); } if (u >= 0 && (u -= p.p) < 0) n = 1; } else if (Math.random() < p.p) n = p.q || 1; while (n--) v += p.c[Math.random() * p.c.length | 0][2]; }
  return v / 100;
}
const distC = {};
function boxDist(pool, b) { const key = `${b.sid}|${b.k}|${rate()}|${settings.bulk}`; if (distC[key]) return distC[key]; const n = 4000, o = new Float64Array(n), R = rate(), bulk = b.old ? 0 : b.q * (Number(settings.bulk) || 0); for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < b.q; j++) v += packValue(pool); o[i] = v * R + bulk; } return distC[key] = o.sort(); }
const below = (D, v) => { let a = 0, z = D.length; while (a < z) { const m = (a + z) >> 1; if (D[m] < v) a = m + 1; else z = m; } return a / D.length; };
function openBox(sid, k, o) {
  const b = boxCalc(sid, k); if (!b) return;
  bx = Object.assign({sid, k, mode:'want', price:null, rec:null}, o || {});
  const rec = bx.rec && boxes.find(x => x.uid === bx.rec); if (rec) { bx.mode = 'have'; bx.price = rec.buy; }
  const g = setLogo(sid), ks = BK.filter(([kk]) => b.s.k[kk]);
  sheet(`<div class="shd"><span class="grab"></span><h3>${esc(b.s.n)}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd bxd"><div class="bxhead">${prodShow(sid, k) || (g ? `<img src="${esc(g)}" alt="" class="logo">` : '')}<div><small>${esc(bkN(k))} · ${b.q} ${plural(b.q, 'balíček', 'balíčky', 'balíčků')}</small><b>${kc(b.S)}</b><small>běžná cena na Cardmarketu</small></div></div>
     ${rec ? '' : `<div class="chips" style="margin:12px 0">${ks.map(([kk, n]) => `<button type="button" class="chip" data-box="${esc(sid)}|${kk}" aria-pressed="${kk === k}">${n}</button>`).join('')}</div>`}
     <div class="bxq">${rec ? '' : `<div class="seg"><button type="button" data-bxm="want" aria-pressed="${bx.mode === 'want'}">Chci ho koupit</button><button type="button" data-bxm="have" aria-pressed="${bx.mode === 'have'}">Mám ho doma</button></div>`}
       <div class="field money"><label for="bxP">${bx.mode === 'want' ? 'Za kolik ho nabízejí?' : 'Za kolik jsi ho koupil?'}</label><input type="number" id="bxP" min="0" step="1" inputmode="numeric" placeholder="${Math.round(b.S)}" value="${bx.price ?? ''}"></div>${rec ? '' : `<p class="note" id="budN" style="margin:8px 0 0"${bx.mode === 'have' && budHint(bx.price, todayStr()) ? '' : ' hidden'}>${bx.mode === 'have' ? budHint(bx.price, todayStr()) : ''}</p>`}${bx.mode === 'have' ? '<p class="note" style="margin:8px 0 0">Dostal jsi ho? Napiš 0.</p>' : ''}
       ${rec ? `<div class="field money" style="margin-top:10px"><label for="bxW">Hlídat prodej: dej mi vědět, až bude stát aspoň</label><input type="number" id="bxW" min="0" step="1" inputmode="numeric" data-wtg="${esc('b:' + rec.uid)}" placeholder="${Math.round(b.S * 1.15)}" value="${rec.sell || ''}"></div>` : bx.mode === 'want' ? (w => `<div class="field money" style="margin-top:10px"><label for="bxW">Hlídat cenu: dej mi vědět, až bude stát nejvýš</label><input type="number" id="bxW" min="0" step="1" inputmode="numeric" data-wbox="${esc(sid + '|' + k)}" placeholder="${Math.round(b.S * 0.9)}" value="${w ? w.t : ''}"></div>`)(bwList().find(x => x.sid === sid && x.k === k)) : ''}</div>
     <div id="bxV"></div>
     <div class="sh" style="margin-top:22px"><h2 style="font-size:18px">Kdyby sis ho otevřel</h2></div><div id="bxO">${b.ev == null ? '<p class="mute">Pro tuhle sadu nemám šance na hity.</p>' : '<div class="load"><span class="spin"></span>Otevírám 4 000 boxů nanečisto…</div>'}</div>
     <button type="button" class="btn sm" data-goto="${esc(setHash('en|' + sid))}" style="margin-top:14px">Celá sada a chase karty</button>
     <div class="sh" style="margin-top:22px"><h2 style="font-size:18px">Jak se vyvíjí cena</h2></div><div class="lc" id="bxCh"></div>
     <p class="note">Průměr je spočítaný ze šancí na hity, které změřila komunita na tisících balíčků${b.s.est ? ' (u téhle nové sady zatím podle tří předchozích)' : ''}, a z dnešních cen karet. Promo karty a doplňky z krabice v něm nejsou. Horní odhad za rok počítá s růstem jako loni, dolní s polovinou. Ceny můžou i klesnout.</p></div>
   <div class="sft">${rec ? `<button type="button" class="btn sm ghost" data-mbrm="${esc(rec.uid)}" style="color:var(--bad)">Odebrat</button><span class="sp"></span><button type="button" class="btn sm" data-lst="box:${esc(rec.uid)}">Chci prodat</button><button type="button" class="btn sm fire" data-mbopen="${esc(rec.uid)}">Otevřel jsem</button>` : `${b.ev != null ? `<button type="button" class="btn sm ghost" data-ncgo="${esc(sid)}|${k}">Otevřít nanečisto</button>` : ''}<span class="sp"></span><button type="button" class="btn sm fire" data-mbadd>Přidat do mých boxů</button>`}</div>`);
  boxVerdict();
  const P = boxD.days.map((d, i) => ({n:dayNo(d), v:b.x.h[i] == null ? null : b.x.h[i] * rate()})).filter(p => p.v != null), t = dayNo(todayStr()); if (P.length && P[P.length - 1].n < t) P.push({n:t, v:b.S});
  if (P.length > 2) lcMount($('bxCh'), {pts:P, est:dayNo(boxD.r)}, {range:'y', note:P[0].n < dayNo(boxD.r) ? LC_EST(boxD.r) : ''}); else $('bxCh').innerHTML = '<p class="lcnote">Vývoj ceny se teprve sbírá.</p>';
  if (b.ev != null) loadPool(sid).then(pool => { setTimeout(() => { if (bx && bx.sid === sid && bx.k === k && $('bxO')) boxOpenInfo(pool, b); }, 60); }).catch(() => { if ($('bxO')) $('bxO').innerHTML = '<p class="mute">Šance se nepodařilo načíst. Zkontroluj internet.</p>'; });
}
function boxVerdict() {
  const el = $('bxV'); if (!el || !bx) return; const b = boxCalc(bx.sid, bx.k), want = bx.mode === 'want', A = boxAdvice(b, want ? bx.price : b.S);
  const R = want ? [['buy', 'Koupit?'], ['open', 'Otevřít?'], ['keep', 'Nechat zavřený?']] : [['keep', 'Nechat zavřený?'], ['sell', 'Prodat?'], ['open', 'Otevřít?']], m = {y:'✓', m:'~', n:'✕'};
  el.innerHTML = `<div class="vds">${R.map(([k, n], i) => `<div class="vd ${A[k].c}" style="--i:${i}"><i>${m[A[k].c]}</i><div><small>${n}</small><b>${A[k].v}</b><p>${A[k].s}</p></div></div>`).join('')}</div>${!want && bx.price > 0 ? `<p class="bxgain">Koupil jsi za ${kc(bx.price)}, teď jsi ${b.S * (1 - SELL_FEE) >= bx.price ? 'v plusu' : 'v minusu'} <b class="${b.S * (1 - SELL_FEE) >= bx.price ? 'pos' : 'neg'}">${kcs(b.S * (1 - SELL_FEE) - bx.price)}</b> po poplatku.</p>` : ''}`;
}
function boxOpenInfo(pool, b) {
  const D = boxDist(pool, b), P = bx.price > 0 ? bx.price : b.S, win = 1 - below(D, P), med = D[D.length >> 1], hi = D[Math.floor(D.length * 0.9)], mx = Math.max(D[Math.floor(D.length * 0.97)], P * 1.15), n = 26, B = Array(n).fill(0); D.forEach(v => B[Math.min(n - 1, v / mx * n | 0)]++);
  const W = 320, H = 110, bw = W / n, top = Math.max(...B), px = Math.min(W - 2, P / mx * W), w100 = win * 100;
  const chase = pool.flatMap(p => p.c.map(c => ({c, p:p.p / p.c.length, r:p.r}))).sort((x, y) => y.c[2] - x.c[2]).slice(0, 5);
  $('bxO').innerHTML = `<p class="bxwin"><b>${w100 < 1 ? '<1' : Math.round(w100)} %</b><span>šance, že karty uvnitř budou mít větší cenu než ${kc(P)}</span></p>
    <svg class="hist" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Rozložení hodnoty karet: polovina boxů do ${kc(med)}, desetina přes ${kc(hi)}">${B.map((v, i) => v ? `<rect x="${(i * bw + 1).toFixed(1)}" width="${(bw - 2).toFixed(1)}" y="${(H - Math.max(2, v / top * (H - 14))).toFixed(1)}" height="${Math.max(2, v / top * (H - 14)).toFixed(1)}" rx="2" class="${(i + 0.5) * bw > px ? 'w' : ''}" style="--i:${i}"><title>${kc(i / n * mx)} až ${kc((i + 1) / n * mx)}: ${dec(v / D.length * 100)} % boxů</title></rect>` : '').join('')}<line x1="${px}" x2="${px}" y1="0" y2="${H}"/><text x="${px > W * 0.6 ? px - 5 : px + 5}" y="10" text-anchor="${px > W * 0.6 ? 'end' : 'start'}">cena ${kc(P)}</text><text x="0" y="${H + 14}">0 Kč</text><text x="${W}" y="${H + 14}" text-anchor="end">${kc(mx)} a víc</text></svg>
    <div class="kv" style="margin-top:12px"><div><span>V průměru</span><b>${kc(b.ev)}</b></div><div><span>Polovina boxů do</span><b>${kc(med)}</b></div><div><span>Každý desátý přes</span><b>${kc(hi)}</b></div></div>
    <h3 style="font-size:16px;margin:18px 0 8px">Na co se loví</h3><div class="chs">${chase.map(({c, p, r}) => { const ch = 1 - (1 - p) ** b.q; return `<button type="button" class="mc" data-pcard="${esc(c[0])}"><span class="ni" data-pimg="${esc(c[0])}"></span><span class="t"><b>${esc(c[1])}</b><small>${esc(rarL(r))} · 1 z ${Math.round(1 / p).toLocaleString('cs-CZ')} balíčků</small></span><span class="pr"><b>${kc(c[2] / 100 * rate())}</b><em>${ch < 0.001 ? '<0,1' : dec(ch * 100)} % v boxu</em></span></button>`; }).join('')}</div>`;
  loadIndex().then(() => document.querySelectorAll('[data-pimg]').forEach(e => { const h = fromIdx(cardIdx.byId.get(e.dataset.pimg) || {id:e.dataset.pimg}), u = imgOf(h); if (u) e.outerHTML = `<img src="${esc(imgSrc(u))}" data-cid="${esc(h.id)}" alt="" loading="lazy">`; })).catch(() => {});
}
// ---- boxes at home ----
const boxVal = x => { const b = boxCalc(x.setId, x.kind); return b ? b.S : x.buy || 0; };
function renderMyBoxes() {
  const el = $('v-mojeboxy');
  if (!boxes.length) { el.innerHTML = '<div class="hhead"><h1>Moje boxy</h1></div><div class="emptyb"><h3>Zatím žádný zavřený box</h3><p>Přidej ETB a boxy, které máš doma zavřené. Uvidíš, kolik mají dneska cenu a kdy je prodat.</p><button type="button" class="btn fire" data-goto="boxy">Vybrat box</button></div>'; return; }
  if (!boxD) { el.innerHTML = '<div class="hhead"><h1>Moje boxy</h1></div><div id="mbL"></div>'; boxWait('mbL', () => { if (view === 'mojeboxy') renderMyBoxes(); }); return; }
  const val = boxes.reduce((a, x) => a + boxVal(x) * x.qty, 0), P = boxes.filter(x => x.buy > 0), cost = P.reduce((a, x) => a + x.buy * x.qty, 0), pv = P.reduce((a, x) => a + boxVal(x) * x.qty, 0);
  el.innerHTML = `<div class="hhead"><h1>Moje boxy</h1><button type="button" class="btn sm fire" data-goto="boxy">+ Přidat box</button></div>
    <div class="kpis" style="margin:0 0 16px"><div class="kpi"><span>Hodnota dnes</span><b>${cnt(val)}</b></div><div class="kpi"><span>Boxů doma</span><b>${boxes.reduce((a, x) => a + x.qty, 0)}</b></div>${P.length ? `<div class="kpi"><span>Proti nákupu</span><b class="${pv >= cost ? 'pos' : 'neg'}">${cnt(pv - cost, 'kcs')}</b></div>` : ''}</div>
    <div class="bxl">${boxes.slice().sort((a, b) => boxVal(b) * b.qty - boxVal(a) * a.qty).map(x => { const b = boxCalc(x.setId, x.kind), [c, t] = b ? boxPill(b) : ['m', 'Bez ceny'], v = boxVal(x) * x.qty; return `<button type="button" class="bxr" data-mybox="${esc(x.uid)}"><span class="lg">${rowPic(x.setId, x.kind, x.setName)}</span><span class="tx"><b>${esc(x.setName)}${x.qty > 1 ? ` ×${x.qty}` : ''}</b><small>${esc(bkN(x.kind))}${x.buy != null ? x.buy === 0 ? ' · dárek' : ` · koupeno za ${kc(x.buy)}` : ''}</small><em class="pill ${c}">${t === 'Nespěchej s koupí' ? 'Drž' : t}</em></span><span class="pr"><b>${kc(v)}</b>${x.buy > 0 ? `<small class="${v >= x.buy * x.qty ? 'pos' : 'neg'}">${kcs(v - x.buy * x.qty)}</small>` : ''}</span></button>`; }).join('')}</div>`;
  animateIn(el);
}
function boxAdd() {
  const b = boxCalc(bx.sid, bx.k), buy = bx.price != null && bx.price !== '' ? Number(bx.price) : null;
  let x = boxes.find(o => o.setId === bx.sid && o.kind === bx.k && o.buy === buy);
  if (x) x.qty++; else boxes.unshift(x = {uid:uid(), setId:bx.sid, setName:b.s.n, kind:bx.k, qty:1, buy, added:todayStr()});
  persistBoxes(); closeSheet(); if (view === 'mojeboxy') render(); else location.hash = 'mojeboxy';
  toast(`V tvých boxech: ${b.s.n} ${bkS(bx.k)}${buy == null ? '. Cenu nákupu doplníš klepnutím na box.' : ''}`, () => boxTake(x.uid, 1));
}
function boxTake(u, n) { const x = boxes.find(o => o.uid === u); if (!x) return null; const s = Object.assign({}, x, {qty:n}); x.qty -= n; if (x.qty <= 0) boxes.splice(boxes.indexOf(x), 1); persistBoxes(); if (view === 'mojeboxy' || view === 'penize') render(); return s; }
function boxBack(s) { const x = boxes.find(o => o.uid === s.uid); if (x) x.qty += s.qty; else boxes.unshift(Object.assign({}, s)); persistBoxes(); render(); }
function boxOpened(u) { // really opened: goes to the opening wizard, the box leaves the shelf when it is saved
  const x = boxes.find(o => o.uid === u); if (!x) return; const s = sets.find(q => q.id === x.setId), b = boxCalc(x.setId, x.kind), p = prodDefaults(x.kind, 'en', x.setId);
  draft = Object.assign(blankDraft(), {setId:x.setId, setName:x.setName, setLogo:s && s.logo || '', product:x.kind, packs:b ? b.q : p.p, price:x.buy != null ? x.buy : p.cz, priceTouched:true, step:2, boxUid:u, gift:x.buy === 0});
  saveDraft(); ensureSetCards(x.setId); closeSheet(); location.hash = 'novy'; if (view === 'novy') renderWizard();
}

// ---------------- OPENING FOR FUN ----------------
// new sets come from boxes.json and open/, older ones (1999 to 2019 and first editions) from nc.json and nc/, both made every day by scripts/build_boxes.py and build_old.py
let nc = null, ncSid = null, ncK = 'etb', ncQ = '', ncSort = 'new', ncF = '', ncD = null, ncP = null;
const loadNc = () => ncD ? Promise.resolve(ncD) : ncP = ncP || getJSON(HIST_URL + 'nc.json').then(d => { d.by = new Map(d.sets.map(s => [s.k, s])); return ncD = d; }).catch(() => { ncP = null; return null; });
const ncSets = () => boxD.sets.filter(s => s.ev != null), ncOld = key => ncD && ncD.by.get(key), ncReal = key => (ncOld(key) || {id:key}).id;
const oldP = {}, ncPool = key => !ncOld(key) ? loadPool(key) : oldP[key] = oldP[key] || getJSON(`${HIST_URL}nc/${encodeURIComponent(key)}.json`).then(L => L.sort((a, b) => (a.s || 0) - (b.s || 0))).catch(e => { delete oldP[key]; throw e; });
const NCQ = [['q1', '1 balíček', 1], ['q10', '10 balíčků', 10], ['q36', '36 balíčků', 36]];
// what is being opened: a product of a new set or some packs of an old one
function ncBox(key, k) { const o = ncOld(key); if (!o) return boxCalc(key, k); const q = (NCQ.find(x => x[0] === k) || NCQ[0])[2], S = o.p * rate() * q; return {sid:key, k, q, S, per:S / q, ev:o.ev * rate() * q, s:{n:o.n + (o.f ? ' 1. edice' : ''), id:o.id}, old:o}; }
const ncKN = b => b.old ? `${b.q} ${plural(b.q, 'balíček', 'balíčky', 'balíčků')}` : bkN(b.k);
function ncAll() {
  const L = ncSets().map(s => ({key:s.id, n:s.n, d:s.d, p:s.k.pack ? s.k.pack.p : Math.min(...Object.values(s.k).map(x => x.p / x.q)), ev:s.ev, t:ncD && ncD.m[s.id] || [], tx:''}));
  if (ncD) { const has = new Set(L.map(x => x.key)); ncD.sets.forEach(o => { if (!has.has(o.k)) L.push({key:o.k, n:o.n, d:o.d, p:o.p, ev:o.ev, t:o.t, f:o.f, est:o.e, tx:o.f ? '1. edice 1 edice prvni edice 1st edition first edition' : ''}); }); }
  L.forEach(x => { x.y = x.d.slice(0, 4); x.h = norm(`${x.n} ${x.y} ${x.tx}`); }); return L;
}
const NCF = [['', 'Všechny'], ['f', '1. edice'], ['1999', '1999–2002'], ['2003', '2003–2010'], ['2011', '2011–2019'], ['2020', '2020 a novější']];
const NCS = [['new', 'Nejnovější'], ['old', 'Nejstarší'], ['hi', 'Nejdražší balíček'], ['lo', 'Nejlevnější balíček'], ['ev', 'Nejvíc se vrátí']];
function renderNc() {
  const el = $('v-nanecisto');
  if (nc) return renderNcStage();
  if (!boxD || !ncD && ncP !== false) {
    el.innerHTML = '<div class="hhead"><h1>Otevřít nanečisto</h1></div><div id="ncS"><div class="load"><span class="spin"></span>Načítám balíčky…</div></div>'; const w = $('ncS');
    Promise.all([loadBoxes(), loadNc()]).then(([, d]) => { if (!d) ncP = false; if (w.isConnected && !nc) renderNc(); }).catch(() => { if (w.isConnected) w.innerHTML = '<div class="err">Balíčky se nepodařilo načíst. Zkontroluj internet a otevři stránku znovu.</div>'; }); return;
  }
  const n = ncAll().length, F = ncOld('base1-1st'), ch = F && F.t.find(c => c[0] === 'base1-4'); if (ncP === false) ncP = null;
  el.innerHTML = `<div class="hhead"><h1>Otevřít nanečisto</h1></div><p class="mute" style="margin:-8px 0 16px">${n} druhů balíčků, obvyklé šance a dnešní ceny. Nic neplatíš.</p>
    ${F ? `<button type="button" class="nchero" data-ncopen="base1-1st"><canvas aria-hidden="true"></canvas>${prodShow('base1-1st', 'pack')}<span><small>Rok 1999, 1. edice</small><b>Base Set</b><em>Vytáhneš nejslavnějšího Charizarda${ch ? ` za ${kc(ch[2] / 100 * rate())}` : ''}?</em><i class="btn fire sm">Zkusit štěstí</i></span></button>` : '<p class="note">Starší balíčky se teď nepodařilo načíst. Zkontroluj internet a otevři stránku znovu.</p>'}
    <div class="htools nctl"><div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="ncQ" placeholder="Sada nebo karta" aria-label="Hledat balíček" value="${esc(ncQ)}" autocomplete="off" enterkeyhint="search"></div><select id="ncO" aria-label="Řazení">${NCS.map(([k, t]) => `<option value="${k}"${ncSort === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="chips ncf" role="group" aria-label="Období">${NCF.map(([k, t]) => `<button type="button" class="chip" data-ncf="${k}" aria-pressed="${ncF === k}">${t}</button>`).join('')}</div><div id="ncL"></div>`;
  renderNcList(); const cv = el.querySelector('.nchero canvas'); if (cv) fxRun(cv, {kind:() => 'ember', cx:.3});
}
function renderNcList() {
  const el = $('ncL'); if (!el) return; const R = rate(), Q = norm(ncQ).split(/\s+/).filter(Boolean), per = {1999:['1999', '2003-05-31'], 2003:['2003-06-01', '2011-03-31'], 2011:['2011-04-01', '2019-12-31'], 2020:['2020', '2999']}[ncF];
  let L = ncAll().filter(x => (ncF !== 'f' || x.f) && (!per || (x.d >= per[0] && x.d <= per[1])));
  if (Q.length) L = L.filter(x => { x.m = null; if (Q.every(w => x.h.includes(w))) return true; x.m = x.t.find(c => { const n = norm(c[1]); return Q.every(w => n.includes(w) || x.h.includes(w)); }); return !!x.m; });
  const O = {new:(a, b) => b.d.localeCompare(a.d) || (b.f || 0) - (a.f || 0), old:(a, b) => a.d.localeCompare(b.d) || (b.f || 0) - (a.f || 0), hi:(a, b) => b.p - a.p, lo:(a, b) => a.p - b.p, ev:(a, b) => b.ev / b.p - a.ev / a.p}; L.sort(O[ncSort]);
  el.innerHTML = `<p class="mute ncn" role="status">${L.length ? `${L.length} ${plural(L.length, 'balíček', 'balíčky', 'balíčků')}` : ''}</p>` + (L.length ? `<div class="ncg">${L.map(x => `<button type="button" data-ncopen="${esc(x.key)}"${x.f ? ' class="f1"' : ''}><span class="pw">${prodImg(x.key, 'pack') || (setLogo(x.key) ? `<img src="${esc(setLogo(x.key))}" alt="" loading="lazy" class="lg">` : '')}${x.f ? '<i class="ed1">1. edice</i>' : ''}</span><b>${esc(x.n)}</b><small>${x.y}${ncSort === 'ev' ? ` · vrátí se ${Math.round(x.ev / x.p * 100)} %` : ''}</small><strong>${x.est ? '~' : ''}${kc(x.p * R)}</strong>${x.m ? `<small class="hitc">${esc(x.m[1])} ${kc(x.m[2] / 100 * R)}</small>` : ''}</button>`).join('')}</div>`
    : '<div class="empty"><h2>Nic takového tu není</h2><p>Zkus anglický název sady, rok nebo jméno Pokémona.</p></div>');
}
const oneIn = p => p >= .95 ? 'v každém balíčku' : p >= .3 ? `${Math.round(p * 100)} % na balíček` : `1 z ${Math.round(1 / p).toLocaleString('cs-CZ')} balíčků`;
function ncOpen(key, k) { // one pack: price, how many, the best cards and the chance of each
  const o = ncOld(key), s = o || boxD && boxD.by.get(key); if (!s) return; const K = o ? NCQ : BK.filter(([x]) => s.k[x]); k = K.some(x => x[0] === k) ? k : K.some(x => x[0] === ncK) ? ncK : o ? 'q1' : s.k.pack ? 'pack' : K[0][0]; ncSid = key; ncK = k;
  const b = ncBox(key, k), R = rate(), T = (o ? o.t : ncD && ncD.m[key] || []).slice(0, 6), img = id => { const c = ((setCards[ncReal(key)] || {}).cards || []).find(x => x.id === id); return imgOf({id, image:c && c.image}); };
  sheet(`<div class="shd"><span class="grab"></span><h3>${esc(b.s.n)}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd nco"><div class="bxhead">${prodShow(key, o ? 'pack' : k) || drawnPack(key, s.n)}<div><small>${esc(ncKN(b))}${o || b.q === 1 ? '' : ` · ${b.q} ${plural(b.q, 'balíček', 'balíčky', 'balíčků')}`} · ${s.d.slice(0, 4)}</small><b>${o && o.e ? '~' : ''}${kc(b.S)}</b><small>tolik by ${b.q === 1 || !o ? 'stál' : 'stálo'} doopravdy${b.ev != null ? `, v kartách se v průměru vrátí ${kc(b.ev)}` : ''}</small></div></div>
     <div class="chips" style="margin:14px 0">${K.map(([x, n]) => `<button type="button" class="chip" data-nck="${x}" aria-pressed="${x === k}">${n}</button>`).join('')}</div>
     <button type="button" class="btn fire block" data-ncstart>Otevřít</button>
     ${T.length ? `<div class="sh" style="margin-top:22px"><h2 style="font-size:18px">Nejdražší karty uvnitř</h2></div><div class="ncc">${T.map(c => `<div><span class="pi" data-nci="${esc(c[0])}">${img(c[0]) ? `<img src="${esc(imgSrc(img(c[0])))}" data-cid="${esc(c[0])}" alt="">` : ''}${o && o.f ? '<i class="ed1">1. edice</i>' : ''}</span><b>${esc(c[1])}</b><strong>${kc(c[2] / 100 * R)}</strong><small data-ncp="${esc(c[0])}">&nbsp;</small></div>`).join('')}</div>` : ''}
     <p class="note" style="margin-top:16px">${o && o.f ? 'Cardmarket ceny 1. edice neuvádí zvlášť, proto jsou tady výjimečně z USA. ' : ''}${o && o.e ? 'Cena balíčku je odhad, protože se skoro neprodává. ' : ''}${!o || o.m ? 'Šance vycházejí z tisíců otevřených balíčků.' : 'Výrobce šance nezveřejnil, počítám s obvyklým počtem na box.'} Ceny jsou za karty bez známky.</p></div>`);
  const D = $('dlg').querySelector('.nco'), sid = ncReal(key);
  ncPool(key).then(P => { if (!D.isConnected) return; D.querySelectorAll('[data-ncp]').forEach(e => { // the chance of the very version whose price is shown (a reverse holo has its own)
    const L = P.flatMap(p => p.c.filter(c => c[0] === e.dataset.ncp).map(c => ({c, p:p.p * (p.q || 1) / p.c.length, r:p.r}))), m = Math.max(...L.map(x => x.c[2])), B = L.filter(x => x.c[2] === m), v = B.reduce((a, x) => a + x.p, 0); if (v) e.textContent = (B.every(x => x.r === 'Reverse Holo') ? 'Reverse, ' : '') + oneIn(v); }); }).catch(() => {});
  ensureSetCards(sid).then(() => { if (D.isConnected) D.querySelectorAll('[data-nci]').forEach(e => { const u = !e.querySelector('img') && img(e.dataset.nci); if (u) e.insertAdjacentHTML('afterbegin', `<img src="${esc(imgSrc(u))}" data-cid="${esc(e.dataset.nci)}" alt="">`); }); }).catch(() => {});
}
const packStyle = sid => { let h = 0; for (const c of sid) h = (h * 31 + c.charCodeAt(0)) % 360; return `--h:${h}`; };
async function ncStart(sid, k) {
  ncSid = sid; ncK = k; nc = {sid, k, i:0, hits:[], sum:0, cards:null, phase:'load'}; if (view !== 'nanecisto') location.hash = 'nanecisto'; else renderNc();
  try {
    await Promise.all([loadBoxes(), loadNc()]); const real = ncReal(sid), [pool] = await Promise.all([ncPool(sid), ensureSetCards(real)]); if (!nc || nc.sid !== sid) return;
    const b = ncBox(sid, k), S = setCards[real] || {cards:[], rar:{}}, img = new Map(S.cards.map(c => [c.id, c.image]));
    Object.assign(nc, {b, pool, img, low:S.cards.filter(c => /^(Common|Uncommon)$/.test(S.rar[c.id] || '')), mid:S.cards.filter(c => /^(Rare|Holo Rare|Rare Holo)$/.test(S.rar[c.id] || '')), phase:'pack'});
  } catch { nc = null; toast('Sadu se nepodařilo načíst. Zkontroluj internet.'); }
  if (view === 'nanecisto') renderNc();
}
const pickOf = L => L[Math.random() * L.length | 0];
if (location.hostname === 'localhost') { window.__nc = () => nc; window.__img = imgOf; }
// millions would not fit on a phone
const kcM = (n, f = kc) => Math.abs(n) >= 1e6 ? `${n < 0 ? '−' : f === kcs ? '+' : ''}${(Math.abs(n) / 1e6).toLocaleString('cs-CZ', {minimumFractionDigits:2, maximumFractionDigits:2})} mil. Kč` : f(n);
const ncHit = (c, r) => ({id:c[0], name:c[1], localId:c[0].slice(c[0].lastIndexOf('-') + 1), eur:c[2] / 100, rarity:r, image:nc.img.get(c[0]) || null, setId:setIdOf(c[0]), setName:nc.b.s.n, v:c[2] / 100 * rate(), ...(nc.b.old && nc.b.old.f ? {ed1:true} : {})});
// how much a card shines: the holo was the best card in packs of the first years
const ncT = h => h.low ? 0 : Math.max(rarT(h.rarity), nc.b.old && nc.b.old.d < '2003-06' && h.rarity === 'Holo Rare' ? 3 : 0);
function ncDrawOld() {
  const L = [], H = []; let s = 0, u = 0;
  for (const p of nc.pool) {
    let n = 0; if (p.s) { if (p.s !== s) { s = p.s; u = Math.random(); } if (u >= 0 && (u -= p.p) < 0) n = 1; } else if (Math.random() < p.p) n = p.q || 1;
    const G = new Set(); while (G.size < Math.min(n, p.c.length)) G.add(pickOf(p.c)); G.forEach(c => (/^(Common|Uncommon)$/.test(p.r) ? L : H).push(ncHit(c, p.r)));
  }
  return {L:L.sort((a, b) => a.v - b.v), H:H.sort((a, b) => ncT(a) - ncT(b) || a.v - b.v), old:true};
}
function ncDraw() { // one pack: a few ordinary cards and whatever the odds bring
  if (nc.b.old) return ncDrawOld();
  const H = [];
  for (const p of nc.pool) if (Math.random() < p.p) H.push(ncHit(pickOf(p.c), p.r));
  const L = []; while (L.length < 3 && nc.low.length > 3) { const c = pickOf(nc.low); if (!L.includes(c)) L.push(c); }
  if (!H.length && nc.mid.length) { const c = pickOf(nc.mid); H.push({id:c.id, name:c.name, localId:c.localId, image:c.image, rarity:'Rare', low:true, v:0}); }
  return {L, H:H.sort((a, b) => rarT(a.rarity) - rarT(b.rarity) || a.v - b.v)};
}
function ncTake(P) {
  if (P.old) { const A = P.L.concat(P.H); nc.sum += A.reduce((a, x) => a + x.v, 0); nc.hits.push(...A.filter(x => ncT(x) >= 2 || x.v >= 100)); return; }
  const h = P.H.filter(x => !x.low); nc.hits.push(...h); nc.sum += h.reduce((a, x) => a + x.v, 0) + (Number(settings.bulk) || 0); }
function renderNcStage() {
  const el = $('v-nanecisto'), b = nc.b;
  if (nc.phase === 'load') { el.innerHTML = '<div class="load"><span class="spin"></span>Chystám balíčky…</div>'; return; }
  if (nc.phase === 'end') return renderNcEnd();
  el.innerHTML = `<div class="nch"><button type="button" class="btn sm ghost" data-ncquit>← Zpět</button><div><b>Balíček ${Math.min(nc.i + 1, b.q)} z ${b.q}</b><div class="tr"><i style="width:${nc.i / b.q * 100}%"></i></div></div><button type="button" class="btn sm ghost" data-ncrest>Zbytek najednou</button></div>
    <div class="stage" id="stage" style="${packStyle(nc.sid)}"><div class="rays"></div>${(q => q ? `<button type="button" class="prd isp big" data-nctear aria-label="Roztrhnout balíček" style="--m:url('${esc(q.src)}');aspect-ratio:${q.w}/${q.h}"><img src="${esc(q.src)}" alt="" class="up"><img src="${esc(q.src)}" alt="" class="dw"></button>` : `<button type="button" class="pack big" data-nctear aria-label="Roztrhnout balíček"><i class="crimp"></i>${setLogo(ncReal(nc.sid)) ? `<img src="${esc(setLogo(ncReal(nc.sid)))}" alt="" class="logo">` : `<b>${esc(b.s.n)}</b>`}<i class="crimp b"></i></button>`)(prodOfSet(nc.sid, 'pack'))}<p class="hint" id="ncHint">Klepni a roztrhni balíček</p></div>
    <div class="nct${b.S >= 2e4 ? ' lng' : ''}"><div><span>Vytáhl jsi</span><b id="ncSum">${kcM(nc.sum)}</b></div><div><span>${b.old && b.q > 1 ? 'Stálo by' : 'Stál by'}</span><b>${kcM(b.S)}</b></div><div><span>Zatím</span><b class="${nc.sum >= b.S ? 'pos' : 'neg'}" id="ncBal">${kcM(nc.sum - b.S, kcs)}</b></div></div>
    <div class="ncl" id="ncHits">${ncStrip()}</div>`;
}
const ed1 = () => nc && nc.b && nc.b.old && nc.b.old.f ? '<i class="ed1">1. edice</i>' : '';
const ncStrip = () => nc.hits.filter(h => nc.b.old || rarT(h.rarity) >= 2).slice().sort((a, b) => b.v - a.v).slice(0, 12).map(h => `<button type="button" data-pcard="${esc(h.id)}" aria-label="${esc(h.name)} ${kc(h.v)}">${imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h)))}" data-cid="${esc(h.id)}" alt="">` : '<i></i>'}<small>${kc(h.v)}</small></button>`).join('');
const faceOf = h => imgOf(h) ? `<img src="${esc(imgSrc(imgOf(h)))}" data-cid="${esc(h.id)}" alt="${esc(h.name)}">` : `<span class="ph">${esc(h.name)}</span>`;
function ncTear(btn) {
  if (nc.phase !== 'pack') return; nc.phase = 'tear'; const P = nc.cards = ncDraw(), st = $('stage'), n = P.L.length + P.H.length;
  btn.classList.add('tear'); if (navigator.vibrate) try { navigator.vibrate([15, 40, 25]); } catch {}
  [...P.L, ...P.H].forEach(h => { const u = imgOf(h); if (u) new Image().src = imgSrc(u); });
  setTimeout(() => {
    if (!nc || nc.cards !== P || !st.isConnected) return; nc.phase = 'flip'; nc.left = P.H.length;
    btn.remove(); $('ncHint').textContent = P.H.length > 1 ? 'Klepni na karty a otoč je' : 'Klepni na kartu a otoč ji';
    st.insertAdjacentHTML('beforeend', `${P.old && P.L.length ? `<div class="lowr">${P.L.map((h, i) => `<span style="--i:${i}" title="${esc(h.name)}">${faceOf(h)}${ed1()}${h.v >= 100 ? `<em>${kc(h.v)}</em>` : ''}</span>`).join('')}</div>` : ''}<div class="spread" style="--n:${n}">${P.old ? '' : P.L.map((c, i) => `<div class="sc3 up" style="--i:${i}"><div class="f">${faceOf(c)}</div></div>`).join('')}${P.H.map((h, j) => `<button type="button" class="sc3 dn t${ncT(h)}" style="--i:${P.L.length + j}" data-ncflip="${j}" aria-label="Otočit kartu"><div class="in"><div class="bk"><i></i></div><div class="f">${faceOf(h)}${ed1()}</div></div></button>`).join('')}</div>`);
  }, RM.matches ? 0 : 620);
}
function ncFlip(btn, j) {
  if (!nc || nc.phase !== 'flip' || btn.classList.contains('fl')) return; const h = nc.cards.H[j], t = ncT(h); btn.classList.add('fl'); btn.setAttribute('aria-label', h.name);
  if (t >= 3) { btn.classList.add('glow'); if (navigator.vibrate) try { navigator.vibrate(t >= 5 ? [30, 50, 30, 50, 80] : 30); } catch {} }
  if (h.v >= 2000 && h.v > nc.b.S / nc.b.q) { $('stage').classList.add('boom'); hitSeen.delete(h.id + '|'); setTimeout(() => bigHit(h, 'en', h.v), RM.matches ? 0 : 750); } else if (t >= 5 || h.v >= 1000 && (!nc.b.old || h.v > nc.b.S / nc.b.q / 4)) { $('stage').classList.add('boom'); confetti(); }
  btn.insertAdjacentHTML('beforeend', `<span class="tag">${h.low ? 'Běžná karta' : `${esc(rarL(h.rarity))}<b>${kc(h.v)}</b>`}</span>`);
  if (--nc.left) return;
  ncTake(nc.cards); nc.i++; nc.phase = 'done'; const s = $('ncSum'), z = $('ncBal'); s.textContent = kcM(nc.sum); s.parentNode.classList.add('bump'); z.textContent = kcM(nc.sum - nc.b.S, kcs); z.className = nc.sum >= nc.b.S ? 'pos' : 'neg'; $('ncHits').innerHTML = ncStrip();
  $('ncHint').innerHTML = `<button type="button" class="btn fire" data-ncnext>${nc.i >= nc.b.q ? 'Jak to dopadlo' : 'Další balíček'}</button>`;
}
function ncRest() { if (!nc || !nc.pool) return; if (nc.phase === 'tear' || nc.phase === 'flip') { ncTake(nc.cards); nc.i++; } while (nc.i < nc.b.q) { ncTake(ncDraw()); nc.i++; } nc.phase = 'end'; renderNc(); scrollTo(0, 0); }
function renderNcEnd() {
  const b = nc.b, D = boxDist(nc.pool, b), better = below(D, nc.sum), bal = nc.sum - b.S, H = nc.hits.slice().sort((x, y) => y.v - x.v), win = bal >= 0;
  $('v-nanecisto').innerHTML = `<div class="hhead"><h1>${win ? 'Jsi v plusu!' : better > 0.7 ? 'Slušný výsledek' : better > 0.35 ? 'Průměrný výsledek' : 'Tentokrát nic moc'}</h1></div>
    <div class="scard" style="--c1:${win ? '#35d07f' : '#ff2d55'};--c2:${win ? '#33e0ff' : '#ff7a1a'}"><div class="lbl">${esc(b.s.n)} · ${esc(ncKN(b))}</div><div class="verd" style="font-size:clamp(30px,9vw,48px);margin:8px 0">${cnt(bal, 'kcs')}</div><p>Karty za ${kc(nc.sum)}, ${b.old ? b.q > 1 ? 'balíčky by stály' : 'balíček by stál' : b.k === 'pack' ? 'balíček by stál' : 'box by stál'} ${kc(b.S)}.</p><p>Líp než ${Math.round(better * 100)} % takových otevření.</p></div>
    <div class="ncbtn"><button type="button" class="btn fire" data-ncagain>Znovu</button><button type="button" class="btn ghost" data-ncquit>Jiný balíček</button>${b.old ? '' : `<button type="button" class="btn ghost" data-box="${esc(b.sid)}|${b.k}">Vyplatí se doopravdy?</button>`}</div>
    <div class="sh"><h2>Co padlo</h2><span class="mute" style="font-size:13px">${b.old ? H.length ? H.length > 40 ? `40 nejlepších z ${H.length}` : `${H.length} ${plural(H.length, 'karta', 'karty', 'karet')} od ${kc(100)}` : '' : `${H.length} ${plural(H.length, 'hit', 'hity', 'hitů')}`}</span></div>${H.length ? `<div class="cgrid reveal">${H.slice(0, 40).map(h => cardTile(h, {act:'pcard', plain:!!b.old, over:ed1()})).join('')}</div>` : '<p class="mute">Jen obyčejné karty. Příště to vyjde.</p>'}`;
  if (win && !nc.cheered) { nc.cheered = true; confetti(); } animateIn($('v-nanecisto'));
}

// ---------------- MONEY: purchases, sales, real profit ----------------
const left = h => (h.qty || 1) - (h.sold || 0);
function ledger() {
  const L = [], nm = x => (x.loc && x.loc.n) || x.name;
  openings.forEach(o => { if (o.gift) L.push({d:o.date, czk:0, n:o.setName, s:`Dárek · ${prodOf(o.product).n}`, t:'open', act:`data-open="${esc(o.id)}"`, sid:o.setId, k:o.product, gift:true}); else if (Number(o.price) > 0) L.push({d:o.date, czk:-Number(o.price), n:o.setName, s:`Opening · ${prodOf(o.product).n}`, t:'open', act:`data-open="${esc(o.id)}"`, sid:o.setId, k:o.product}); });
  owned.forEach(x => { if (x.buy != null) L.push({d:x.added, czk:x.buy ? -x.buy * x.qty : 0, gift:x.buy === 0, n:nm(x), s:`Karta · ${x.buy === 0 ? 'dárek' : 'koupeno'}${x.qty > 1 ? ` ${x.qty}×` : ''}`, t:'buy', act:`data-own="${esc(x.uid)}"`, img:imgOf(x)}); });
  boxes.forEach(x => { if (x.buy != null) L.push({d:x.added, czk:x.buy ? -x.buy * x.qty : 0, gift:x.buy === 0, n:x.setName, s:`${bkN(x.kind)} · ${x.buy === 0 ? 'dárek' : 'koupeno'}${x.qty > 1 ? ` ${x.qty}×` : ''}`, t:'buy', act:`data-mybox="${esc(x.uid)}"`, sid:x.setId, k:x.kind}); });
  trades.forEach(t => {
    if (t.t === 'buy') { L.push({d:t.d, czk:-t.czk, n:t.name, s:'Nákup', t:'buy', act:`data-trade="${esc(t.uid)}"`}); return; }
    if (t.cost != null) L.push({d:(t.x && t.x.added) || t.d, czk:-t.cost, n:t.name, s:`${t.kind === 'box' ? t.sub : 'Karta'} · koupeno`, t:'buy', act:`data-trade="${esc(t.uid)}"`, img:t.img, sid:t.sid, k:t.x && t.x.kind});
    const net = t.czk - (t.fee || 0); L.push({d:t.d, czk:net, n:t.name, s:`${t.swap ? 'Výměna' : 'Prodej'}${t.qty > 1 ? ` ${t.qty}×` : ''}${t.from ? ' · z openingu' : ''}`, t:'sell', act:`data-trade="${esc(t.uid)}"`, img:t.img, sid:t.sid, k:t.x && t.x.kind, gain:!t.swap && t.cost != null ? net - t.cost : null, nc:!t.swap && !!t.x && t.cost == null});
  });
  return L.sort((a, b) => (b.d || '').localeCompare(a.d || '') || (b.t === 'sell') - (a.t === 'sell'));
}
function money() {
  const L = ledger(), spent = -L.reduce((a, x) => a + Math.min(0, x.czk), 0), got = L.reduce((a, x) => a + (x.nc ? 0 : Math.max(0, x.czk)), 0), odd = L.filter(x => x.nc);
  const hv = o => (o.hits || []).reduce((s, h) => s + hitValue(h, o.lang) * Math.max(0, left(h)), 0) + (Number(o.extra) || 0), paid = o => Number(o.price) > 0, unpaid = openings.filter(o => !o.gift && !paid(o) && hv(o) > 0), hits = openings.filter(paid).reduce((a, o) => a + hv(o), 0), ownB = owned.filter(x => x.buy > 0).reduce((a, x) => a + hitValue(x, x.lang) * x.qty, 0), free = owned.filter(x => x.buy == null), boxB = boxes.filter(x => x.buy > 0).reduce((a, x) => a + boxVal(x) * x.qty, 0), boxF = boxes.filter(x => x.buy == null);
  const home = hits + ownB + boxB, freeV = free.reduce((a, x) => a + hitValue(x, x.lang) * x.qty, 0) + boxF.reduce((a, x) => a + boxVal(x) * x.qty, 0) + unpaid.reduce((a, o) => a + hv(o), 0);
  const giftV = openings.filter(o => o.gift).reduce((a, o) => a + hv(o), 0) + owned.filter(x => x.buy === 0).reduce((a, x) => a + hitValue(x, x.lang) * x.qty, 0) + boxes.filter(x => x.buy === 0).reduce((a, x) => a + boxVal(x) * x.qty, 0);
  return {L, spent, got, home, giftV, odd:odd.length, oddV:odd.reduce((a, x) => a + x.czk, 0), free:free.length + boxF.length + unpaid.length, freeV, total:got + home - spent, cards:openings.reduce((a, o) => a + (o.hits || []).reduce((s, h) => s + hitValue(h, o.lang) * Math.max(0, left(h)), 0), 0) + owned.reduce((a, x) => a + hitValue(x, x.lang) * x.qty, 0), boxes:boxes.reduce((a, x) => a + boxVal(x) * x.qty, 0)};
}
let monF = 'all';
function renderMoney() {
  if (boxes.length && !boxD) loadBoxes().then(() => { if (view === 'penize') renderMoney(); }).catch(() => {});
  const M = money(), el = $('v-penize'), L = M.L.filter(x => monF === 'all' || (monF === 'sell') === (x.t === 'sell')), mx = Math.max(M.spent, M.got + M.home, 1);
  const G = []; L.slice(0, 400).forEach(x => { const m = (x.d || '').slice(0, 7); if (!G.length || G[G.length - 1].m !== m) G.push({m, L:[]}); G[G.length - 1].L.push(x); });
  el.innerHTML = `<div class="hhead"><h1>Nákupy a prodeje</h1><button type="button" class="btn sm ghost" data-buyopen>+ Koupil jsem</button><button type="button" class="btn sm fire" data-sellopen>+ Prodal jsem</button></div>
    ${M.L.length ? `<div class="monh"><small>${M.total >= 0 ? 'Celkem jsi v plusu' : 'Celkem jsi v minusu'}</small><div class="bal ${M.total >= 0 ? 'pos' : 'neg'}">${cnt(M.total, 'kcs')}</div>
      <div class="flow"><span>Utratil jsi</span><div class="tr"><i class="out" style="width:${M.spent / mx * 100}%"></i></div><b>${kc(M.spent)}</b><span>Prodal jsi a máš doma</span><div class="tr"><i class="in" style="width:${M.got / mx * 100}%"></i><i class="hm" style="width:${M.home / mx * 100}%"></i></div><b>${kc(M.got + M.home)}</b></div>
      <p class="lg2"><span><i class="in"></i>Prodeje po poplatcích ${kc(M.got)}</span><span><i class="hm"></i>Co máš doma ${kc(M.home)}</span></p>
      ${M.giftV ? `<p class="note">Dárky máš za ${kc(M.giftV)}. Do zisku se nepočítají.</p>` : ''}
      ${M.free ? `<p class="note">${M.free} ${plural(M.free, 'věc nemá', 'věci nemají', 'věcí nemá')} nákupní cenu (${kc(M.freeV)}), proto v zisku ${plural(M.free, 'není', 'nejsou', 'nejsou')}. Doplníš ji v detailu karty, boxu nebo openingu.</p>` : ''}${M.odd ? `<p class="note">Chybí i u ${M.odd} ${plural(M.odd, 'prodeje', 'prodejů', 'prodejů')} za ${kc(M.oddV)}. Klepni na prodej a doplň ji.</p>` : ''}</div>
    ${budgetBox(false)}
    <div class="chips" style="margin:16px 0 4px">${[['all', 'Všechno'], ['buy', 'Nákupy'], ['sell', 'Prodeje']].map(([k, n]) => `<button type="button" class="chip" data-monf="${k}" aria-pressed="${monF === k}">${n}</button>`).join('')}</div>
    ${G.map(g => `<div class="mgr"><h3>${g.m ? monthY(g.m) : 'Bez data'}</h3><b class="${g.L.reduce((a, x) => a + x.czk, 0) >= 0 ? 'pos' : 'mute'}">${kcs(g.L.reduce((a, x) => a + x.czk, 0))}</b></div><div class="led">${g.L.map(x => { const lg = !x.img && x.sid && setLogo(x.sid), pi = !x.img && x.sid && prodImg(x.sid, x.k, {any:true}); return `<button type="button" class="ler ${x.t}" ${x.act}><span class="im">${x.img ? `<img src="${esc(imgSrc(x.img))}" alt="" loading="lazy">` : pi ? pi : lg ? `<img class="lo" src="${esc(lg)}" alt="" loading="lazy">` : NI[x.t === 'open' ? 'boxy' : 'penize']}</span><span class="tx"><b>${esc(x.n)}</b><small>${esc(x.s)} · ${esc(fmtDate(x.d))}</small></span><span class="pr"><b class="${x.czk > 0 ? 'pos' : ''}">${x.gift ? 'Dárek' : kcs(x.czk)}</b>${x.gain != null ? `<small class="${x.gain >= 0 ? 'pos' : 'neg'}">zisk ${kcs(x.gain)}</small>` : ''}</span></button>`; }).join('')}</div>`).join('') || '<div class="empty">Tady zatím nic není.</div>'}` :
    '<div class="emptyb"><h3>Zatím žádné nákupy ani prodeje</h3><p>Zapiš, za kolik jsi karty a boxy koupil a prodal, a uvidíš skutečný zisk. Openingy s cenou se sem počítají samy.</p><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn fire" data-sellopen>Zapsat prodej</button><button type="button" class="btn ghost" data-buyopen>Zapsat nákup</button></div></div>'}`;
  animateIn(el);
}
let sellQ = '', sellMode = 'sold';
function openSell(mode) {
  sellQ = ''; sellMode = mode === 'lst' ? 'lst' : 'sold'; const any = owned.length + boxes.length + allPulls().some(p => left(p.h) > 0);
  sheet(`<div class="shd"><span class="grab"></span><h3>${sellMode === 'lst' ? 'Co chceš prodat?' : 'Co jsi prodal?'}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd">${sellMode === 'lst' ? dupBar() : ''}${any ? `<div class="srch">${ICON.search}<input type="search" autocorrect="off" autocapitalize="off" spellcheck="false" id="sellQ" placeholder="Hledej kartu nebo box" autocomplete="off"></div><div id="sellR"></div>` : '<p class="mute">Ve sbírce ani v boxech nic nemáš. Můžeš ale zapsat prodej čehokoli jiného.</p>'}</div>${sellMode === 'lst' ? '' : '<div class="sft"><button type="button" class="btn sm ghost" data-sell="other">Něco jiného</button></div>'}`);
  if (any) renderSellList();
}
function renderSellList() {
  const g = $('sellR'); if (!g) return; const q = norm(sellQ).split(/\s+/).filter(Boolean), ok = t => { const n = norm(t); return q.every(w => n.includes(w)); };
  const B = boxes.filter(x => ok(`${x.setName} ${bkN(x.kind)}`)), C = [...owned.map(x => ({h:x, lang:x.lang, sn:(x.loc && x.loc.sn) || x.setName, ref:'own:' + x.uid, n:x.qty})), ...allPulls().filter(p => left(p.h) > 0).map(({h, o}) => ({h, lang:o.lang, sn:o.setName, ref:`hit:${o.id}|${h.id}`, n:left(h)}))].filter(x => ok([x.h.name, x.h.loc && x.h.loc.n, x.h.localId, x.sn].filter(Boolean).join(' '))).sort((a, b) => hitValue(b.h, b.lang) - hitValue(a.h, a.lang));
  g.innerHTML = `${B.length ? `<div class="bxl" style="margin-top:14px">${B.map(x => `<button type="button" class="bxr" data-sell="box:${esc(x.uid)}"><span class="lg">${rowPic(x.setId, x.kind, x.setName)}</span><span class="tx"><b>${esc(x.setName)}</b><small>${esc(bkN(x.kind))}${x.qty > 1 ? ` · máš ${x.qty}×` : ''}</small></span><span class="pr"><b>${kc(boxVal(x))}</b></span></button>`).join('')}</div>` : ''}<div class="cgrid" style="margin-top:14px">${C.slice(0, 60).map(x => cardTile(x.h, {lang:x.lang, act:'sell', key:x.ref, setLabel:x.sn, qty:x.n})).join('')}</div>${!B.length && !C.length ? '<div class="empty">Nic takového nemáš.</div>' : ''}`;
}
let sale = null;
function sellInfo(ref) {
  const i = ref.indexOf(':'), k = i < 0 ? ref : ref.slice(0, i), id = ref.slice(i + 1);
  if (k === 'box') { const x = boxes.find(o => o.uid === id); return x && {ref, kind:'box', name:x.setName, sub:bkN(x.kind), max:x.qty, v:boxVal(x), buy:x.buy, sid:x.setId}; }
  if (k === 'own' || k === 'hit') { const r = cgRec(ref); return r && {ref, kind:'card', name:((r.x.loc && r.x.loc.n) || r.x.name) + (slabsOf(r.x).length && (k === 'own' ? r.x.qty : left(r.x)) === 1 ? ' ' + slabN(slabsOf(r.x)[0]) : ''), sub:r.sn || (r.x.loc && r.x.loc.sn) || r.x.setName || '', max:k === 'own' ? r.x.qty : left(r.x), v:hitValue(r.x, r.lang), buy:k === 'own' ? r.x.buy : null, img:imgOf(r.x), from:k === 'hit'}; }
  return {ref:'other', kind:'other', name:'', sub:'', max:99, v:0, buy:null};
}
function openSellForm(ref, buy) {
  const s = sale = buy ? {ref:'other', kind:'buy'} : sellInfo(ref); if (!s) return; const o = s.ref === 'other';
  sheet(`<div class="shd"><span class="grab"></span><h3>${buy ? 'Zapsat nákup' : o ? 'Zapsat prodej' : `Prodej: ${esc(s.name)}`}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd">${o ? '' : `<p class="mute" style="margin:0 0 12px">${esc(s.sub)} · běžná cena ${kc(s.v)}</p>`}<div class="frow" style="margin-top:0">
    ${o ? `<div class="field"><label for="sfN">Co to bylo?</label><input type="text" id="sfN" placeholder="${buy ? 'Třeba obaly na karty' : 'Třeba balík běžných karet'}" maxlength="80"></div>` : ''}
    <div class="field money"><label for="sfP">${buy ? 'Kolik jsi zaplatil' : s.max > 1 && !o ? 'Cena celkem' : 'Za kolik'}</label><input type="number" id="sfP" min="0" step="1" inputmode="numeric" placeholder="${s.v ? Math.round(s.v) : ''}"></div>
    ${!o && s.max > 1 ? `<div class="field"><label for="sfQ">Kolik kusů (máš ${s.max})</label><input type="number" id="sfQ" min="1" max="${s.max}" step="1" inputmode="numeric" value="1"></div>` : ''}
    ${buy ? '<p class="note" id="budN" hidden style="grid-column:1/-1;margin:0"></p>' : '<div class="field money"><label for="sfF">Poplatky a poštovné</label><input type="number" id="sfF" min="0" step="1" inputmode="numeric" placeholder="0"></div>'}
    <div class="field"><label for="sfD">Datum</label><input type="date" id="sfD" value="${todayStr()}" max="${todayStr()}"></div></div>
    ${s.from ? '<p class="note">Karta je z openingu. V openingu zůstane, ale ze sbírky zmizí.</p>' : !o && s.buy == null ? '<p class="note">Nákupní cenu tu nemáš, takže prodej nepočítám do zisku. Můžeš ji doplnit později.</p>' : ''}<p class="err" id="sfE" hidden></p></div>
   <div class="sft"><button type="button" class="btn sm ghost" ${buy ? 'data-buyopen' : 'data-sellopen'}>Zpět</button><span class="sp"></span><button type="button" class="btn sm fire" data-selldo>Uložit</button></div>`);
}
function sellSave() {
  const v = id => { const e = $(id); return e ? e.value.trim() : ''; }, czk = v('sfP') === '' ? NaN : Number(v('sfP')), qty = v('sfQ') === '' ? 1 : Math.round(Number(v('sfQ'))), fee = Math.max(0, Number(v('sfF')) || 0), d = v('sfD') || todayStr(), s = sale, err = t => { $('sfE').textContent = t; $('sfE').hidden = false; };
  if (s.ref === 'other' && !v('sfN')) return err('Napiš, co to bylo.'); if (!(czk >= 0)) return err('Napiš částku.'); if (!(qty >= 1 && qty <= s.max) && s.kind !== 'buy') return err(`Máš jen ${s.max} ${plural(s.max, 'kus', 'kusy', 'kusů')}.`);
  const t = tradeOut(s.name ? s : Object.assign({}, s, {name:v('sfN')}), qty, czk, fee, d); if (!t) return;
  persistTrades(); closeSheet(); render();
  if (t.t === 'sell' && t.cost != null && czk - fee > t.cost) confetti();
  toast(t.t === 'buy' ? 'Nákup zapsaný.' : `Prodáno: ${t.name} za ${kc(czk)}${t.cost != null ? `, zisk ${kcs(czk - fee - t.cost)}` : ''}`, () => tradeRemove(t.uid));
}
// takes the thing out of the collection and writes it down; whoever calls it saves the trades and draws
function tradeOut(s, qty, czk, fee, d, swap) {
  const t = {uid:uid(), t:s.kind === 'buy' ? 'buy' : 'sell', kind:s.kind === 'buy' ? 'other' : s.kind, name:s.name, sub:s.sub || '', img:s.img || null, sid:s.sid || null, qty, czk, fee, d, cost:s.buy != null ? s.buy * qty : null, ref:s.ref, from:s.from || undefined}, id = s.ref.slice(4); if (swap) t.swap = true;
  if (/^own:/.test(s.ref)) { const x = owned.find(o => o.uid === id); if (!x) return null; t.x = JSON.parse(JSON.stringify(Object.assign({}, x, {qty}))); delete t.x.ql; if (x.qty > qty) setQty(x, x.qty - qty); else owned.splice(owned.indexOf(x), 1); persistOwned(); }
  else if (/^hit:/.test(s.ref)) { const f = findHit(id); if (!f || !f.h) return null; f.h.sold = (f.h.sold || 0) + qty; persistOpenings(); }
  else if (/^box:/.test(s.ref)) t.x = boxTake(id, qty);
  trades.unshift(t); return t;
}
function tradeRemove(u, quiet) { // the sold thing comes back
  const i = trades.findIndex(t => t.uid === u); if (i < 0) return null; const [t] = trades.splice(i, 1); persistTrades();
  if (/^own:/.test(t.ref) && t.x) { const x = owned.find(o => o.uid === t.x.uid); if (x) setQty(x, x.qty + t.qty); else owned.unshift(t.x); persistOwned(); }
  else if (/^hit:/.test(t.ref)) { const f = findHit(t.ref.slice(4)); if (f && f.h) { f.h.sold = Math.max(0, (f.h.sold || 0) - t.qty); if (!f.h.sold) delete f.h.sold; persistOpenings(); } }
  else if (/^box:/.test(t.ref) && t.x) boxBack(t.x);
  if (!quiet) render(); return t;
}
function openTrade(u) {
  const t = trades.find(x => x.uid === u); if (!t) return; const net = t.czk - (t.fee || 0);
  sheet(`<div class="shd"><span class="grab"></span><h3>${esc(t.name)}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd"><p class="mute" style="margin:0 0 12px">${t.t === 'buy' ? 'Nákup' : t.swap ? 'Výměna' : 'Prodej'} · ${esc(fmtDate(t.d))}${t.sub ? ' · ' + esc(t.sub) : ''}${t.qty > 1 ? ` · ${t.qty} kusů` : ''}</p><div class="kv"${t.swap ? ' hidden' : ''}><div><span>${t.t === 'buy' ? 'Zaplaceno' : 'Prodáno za'}</span><b>${kc(t.czk)}</b></div>${t.fee ? `<div><span>Poplatky</span><b>${kc(t.fee)}</b></div>` : ''}${t.cost != null ? `<div><span>Koupeno za</span><b>${kc(t.cost)}</b></div><div><span>Zisk</span><b class="${net >= t.cost ? 'pos' : 'neg'}">${kcs(net - t.cost)}</b></div>` : ''}</div>${t.x && !t.swap ? `<div class="frow"><div class="field money"><label for="trC">Za kolik jsi ${t.qty > 1 ? 'je koupil celkem' : 'to koupil'}</label><input type="number" id="trC" data-trc="${esc(t.uid)}" min="0" step="1" inputmode="numeric" placeholder="nevyplněno" value="${t.cost ?? ''}"></div></div>` : ''}${t.t === 'sell' && t.ref !== 'other' ? '<p class="note">Když záznam smažeš, věc se ti vrátí do sbírky.</p>' : ''}</div><div class="sft"><button type="button" class="btn sm ghost" data-trrm="${esc(t.uid)}" style="color:var(--bad)">Smazat záznam</button><span class="sp"></span><button type="button" class="btn sm fire" data-close>Hotovo</button></div>`);
}
function openBuy() {
  const row = (act, ico, n, s, c) => `<button type="button" class="qa" ${act} style="--ac:${c}"><i>${ico}</i><span><b>${n}</b><small>${s}</small></span></button>`;
  sheet(`<div class="shd"><span class="grab"></span><h3>Co jsi koupil?</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd qas">${row('data-goto="boxy"', NI.boxy, 'Box nebo ETB', 'Vyber sadu a přidej ho do svých boxů', '#a06bff')}${row('data-addopen', ICON.search, 'Kartu', 'Najdi ji podle jména a napiš cenu', '#3d8bff')}${row('data-scan', ICON.cam, 'Kartu – naskenovat', 'Vyfoť ji a napiš cenu', '#ff7a1a')}${row('data-buyother', NI.penize, 'Něco jiného', 'Obaly, alba, grading, poštovné', '#35d07f')}</div>`);
}

// ---------------- SELL HELPER: the right price, what is left after fees, a ready listing ----------------
const LPF = [
  ['vinted', 'Vinted', 0, 'Na Vintedu prodávající nic neplatí, poplatek za ochranu platí kupující.'],
  ['bazos', 'Bazoš', 0, 'Inzerát na Bazoši je zdarma.'],
  ['fb', 'Facebook', 0, 'Skupiny a Marketplace jsou zdarma.'],
  ['cm', 'Cardmarket', 5, 'Cardmarket si u soukromých prodejců bere asi 5 % z ceny. Před prodejem si to ověř u sebe v účtu.'],
];
const LCOND = {
  card:[['nm', 'Jako nová', 'Near Mint', 'bez škrábanců a ohnutí'], ['ex', 'Výborná', 'Excellent', 'drobné stopy na hranách'], ['gd', 'Dobrá', 'Good', 'viditelné opotřebení hran a rohů'], ['pl', 'Hraná', 'Played', 'hraná, ohlazené hrany, bez trhlin']],
  box:[['new', 'Nový, zatavený', 'Sealed', 'originálně zatavený, neotevřený'], ['open', 'Otevřený', 'Opened', 'otevřený, ale kompletní']],
};
const CM_LANG = {en:'English', ja:'Japanese', de:'German', fr:'French', it:'Italian', es:'Spanish', pt:'Portuguese', ko:'Korean', zh:'S-Chinese'};
const eurF = v => (v || 0).toLocaleString('cs-CZ', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' €';
const niceP = v => !(v > 0) ? 0 : v < 30 ? Math.max(1, Math.round(v)) : v < 100 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 50) * 50;
let lst = null;
function lstInfo(ref) {
  const s = sellInfo(ref); if (!s || s.kind === 'other') return null;
  const o = Object.assign({}, s, {avg:[]});
  if (s.kind === 'card') {
    const r = cgRec(ref), x = r.x, L = x.loc, c = !isJaLoc(L) && x.id && cardCache[x.id], K = coef(r.lang), R = rate();
    Object.assign(o, {lang:r.lang, num:(L && L.l) || x.localId || '', set:r.sn || (L && L.sn) || x.setName || '', rar:x.rarity ? rarL(x.rarity) : '', en:x.name, ver:x.vr && x.vr.n});
    if (slabsOf(x).length && s.max === 1) o.slab = slabsOf(x)[0]; else if (c) (v => v ? [v.e7, v.e30] : [])(x.vr ? (c.vs || []).find(v => v.k === x.vr.k) : c).forEach(e => { if (e) o.avg.push(e * K * R); });
  } else { const x = boxes.find(b => b.uid === ref.slice(4)); if (!x) return null; Object.assign(o, {lang:'en', set:x.setName, kindN:bkN(x.kind)}); }
  const v = o.v || 0, lo = Math.min(v, ...o.avg), hi = Math.max(v, ...o.avg);
  o.tiers = v ? [['quick', 'Prodat rychle', niceP(Math.min(v * 0.9, Math.max(v * 0.8, lo * 0.95))), 'Levnější než ostatní, zmizí do pár dní'], ['fair', 'Běžná cena', niceP(v), 'Kolik se za ni teď platí'], ['max', 'Zkusit víc', niceP(Math.min(v * 1.3, Math.max(v * 1.1, hi * 1.05))), 'Může trvat, než se někdo ozve']].filter((t, i, A) => t[0] === 'fair' || !A.some((u, j) => j !== i && u[2] === t[2] && (u[0] === 'fair' || j < i))) : [];
  o.cheap = v > 0 && v < 60;
  return o;
}
function openListing(ref) {
  const o = lstInfo(ref); if (!o) return;
  const cs = LCOND[o.kind === 'box' ? 'box' : 'card'], fair = o.tiers[1];
  lst = {ref, o, pf:settings.lpf || 'vinted', cond:cs.some(c => c[0] === settings.lcond) ? settings.lcond : cs[0][0], tier:fair ? 'fair' : null, price:fair ? fair[2] : 0, ship:0, txt:null};
  sheet(`<div class="shd"><span class="grab"></span><h3>Prodat: ${esc(o.name)}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd" id="lstB"></div>
   <div class="sft"><button type="button" class="btn sm ghost" data-lpsold>Prodal jsem</button><span class="sp"></span>${navigator.share ? '<button type="button" class="btn sm" data-lpshare>Sdílet</button>' : ''}<button type="button" class="btn sm fire" data-lpcopy>Zkopírovat inzerát</button></div>`);
  lstDraw();
}
function lstNet() { const L = lst, f = LPF.find(x => x[0] === L.pf), fee = Math.round(L.price * f[2] / 100); return {f, fee, net:L.price - fee - (L.ship || 0)}; }
function lstText() {
  const L = lst, o = L.o, lg = langOf(o.lang), c = LCOND[o.kind === 'box' ? 'box' : 'card'].find(x => x[0] === L.cond), pr = kc(L.price), cmp = !o.slab && o.v && L.price <= o.v * 1.02 ? `\nPro srovnání: na Cardmarketu se teď prodává kolem ${kc(o.v)}.` : '';
  if (o.kind === 'box') return `Pokémon ${o.kindN} ${o.set} – ${c[1].toLowerCase()}\n\nProdám Pokémon ${o.kindN} ${o.set}, ${c[3]}.\nCena: ${pr}.\nPošlu dobře zabalený přes Zásilkovnu nebo Balíkovnu, poštovné platí kupující. Osobní předání po domluvě.${cmp}`;
  return `Pokémon karta ${o.name}${o.num ? ' ' + o.num : ''} – ${o.set} (${lg.c})\n\nProdám Pokémon kartu ${o.name}${o.en && o.en !== o.name ? ` (${o.en})` : ''} ze sady ${o.set}${o.num ? `, číslo ${o.num}` : ''}${o.rar ? `, ${o.rar}` : ''}${o.ver ? `, verze ${o.ver}` : ''}.\nJazyk: ${lg.n.toLowerCase()}${o.slab ? `.\nGradovaná: ${slabN(o.slab)}${o.slab.cert ? `, číslo certifikátu ${o.slab.cert}` : ''}.\nCena: ${pr}.\nPošlu dobře zabalenou v krabičce.` : `.\nStav: ${c[1].toLowerCase()} (${c[2]}), ${c[3]}.\nCena: ${pr}.\nPošlu v obalu a toploaderu, aby se neohnula.`} Poštovné platí kupující, osobní předání po domluvě.${cmp}`;
}
function lstDraw() {
  const b = $('lstB'), L = lst; if (!b || !L) return; const o = L.o, N = lstNet(), cs = LCOND[o.kind === 'box' ? 'box' : 'card'], cm = L.pf === 'cm', gain = o.buy != null ? N.net - o.buy : null;
  if (!L.txt || !L.edited) L.txt = lstText();
  const cmName = cs.find(c => c[0] === L.cond)[2], q = encodeURIComponent(o.kind === 'box' ? `${o.set} ${o.kindN}` : `${o.en || o.name} ${o.num || ''}`.trim());
  b.innerHTML = `<p class="mute" style="margin:0 0 12px">${esc(o.sub)}${o.v ? ` · teď kolem ${kc(o.v)}` : ''}${o.max > 1 ? ` · máš ${o.max}×` : ''}</p>
    <div class="lbl2">Kde budeš prodávat</div><div class="chips">${LPF.map(([k, n]) => `<button type="button" class="chip" data-lpf="${k}" aria-pressed="${L.pf === k}">${n}</button>`).join('')}</div>
    <div class="lbl2">Za kolik</div>${o.tiers.length ? `<div class="lpt">${o.tiers.map(([k, n, v, d]) => `<button type="button" data-lpp="${k}" aria-pressed="${L.tier === k}"><small>${n}</small><b>${cm ? eurF(v / rate()) : kc(v)}</b><em>${d}</em></button>`).join('')}</div>` : '<p class="mute" style="margin:0">Cenu na Cardmarketu neznám, napiš svoji.</p>'}
    ${o.cheap ? '<p class="note" style="margin:8px 0 0">Karty za pár korun se samy skoro neprodají a poštovné by bylo dražší než karta. Vyplatí se je prodat v balíku s dalšími.</p>' : ''}
    <div class="frow" style="margin-top:10px"><div class="field money"><label for="lpP">Tvoje cena</label><input type="number" id="lpP" min="0" step="1" inputmode="numeric" value="${L.price || ''}" placeholder="cena"></div><div class="field money"><label for="lpS">Poštovné, které platíš ty</label><input type="number" id="lpS" min="0" step="1" inputmode="numeric" value="${L.ship || ''}" placeholder="0"></div></div>
    <div class="lbl2">Stav</div><div class="chips">${cs.map(([k, n]) => `<button type="button" class="chip" data-lcond="${k}" aria-pressed="${L.cond === k}">${n}</button>`).join('')}</div>
    <div class="lpr"><div><small>Zůstane ti</small><b class="${N.net > 0 ? 'pos' : ''}">${kc(N.net)}</b></div><p>${kc(L.price)}${N.fee ? ` − poplatek ${kc(N.fee)}` : ''}${L.ship ? ` − poštovné ${kc(L.ship)}` : ''}${gain != null ? `<br>Koupil jsi za ${kc(o.buy)}, takže <b class="${gain >= 0 ? 'pos' : 'neg'}">${gain >= 0 ? 'vyděláš' : 'proděláš'} ${kc(Math.abs(gain))}</b>` : ''}</p><small class="mute">${esc(N.f[3])}</small></div>
    ${cm ? `<div class="lbl2">Na Cardmarketu</div><ol class="lsteps"><li><a href="https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=${q}" target="_blank" rel="noopener">Najdi ${o.kind === 'box' ? 'produkt' : 'kartu'} na Cardmarketu</a>${o.kind === 'box' ? '' : ` (${esc(o.set)}${o.num ? ' #' + esc(o.num) : ''})`}</li><li>Klepni na <b>Sell</b></li>${o.kind === 'box' ? '' : `<li>Language: <b>${CM_LANG[o.lang] || 'English'}</b></li><li>Condition: <b>${cmName}</b></li>`}<li>Price: <b>${eurF(L.price / rate())}</b></li></ol>`
    : `<div class="lbl2">Hotový inzerát <span class="mute">(můžeš ho upravit)</span></div><textarea id="lpT" rows="9" spellcheck="false">${esc(L.txt)}</textarea>`}`;
}
// a sheet covers toasts, so the button itself says it worked
function copyBtn(btn, txt, ta) {
  if (!btn) return; const lab = btn.dataset.lab = btn.dataset.lab || btn.textContent, say = (t, ok) => { btn.textContent = t; btn.classList.toggle('ok', !!ok); clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = lab; btn.classList.remove('ok'); }, 2200); };
  const manual = () => { if (!ta) return say('Zkopíruj ručně'); ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} say(ok ? '✓ Zkopírováno' : 'Označ text a zkopíruj', ok); };
  (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => say('✓ Zkopírováno', true)).catch(manual);
}
function lstDo(d) {
  if (!lst) return false;
  if (d.lpf) { lst.pf = settings.lpf = d.lpf; save(LS.set, settings); lstDraw(); return true; }
  if (d.lcond) { lst.cond = settings.lcond = d.lcond; save(LS.set, settings); lst.edited = false; lstDraw(); return true; }
  if (d.lpp) { const t = lst.o.tiers.find(x => x[0] === d.lpp); if (t) { lst.tier = t[0]; lst.price = t[2]; lst.edited = false; lstDraw(); } return true; }
  if (d.lpcopy !== undefined || d.lpshare !== undefined) {
    const txt = lst.pf === 'cm' ? `${lst.o.name}${lst.o.num ? ' #' + lst.o.num : ''} · ${eurF(lst.price / rate())}` : ($('lpT') ? $('lpT').value : lst.txt);
    if (d.lpshare !== undefined) { navigator.share({text:txt}).catch(() => {}); return true; }
    copyBtn(document.querySelector('[data-lpcopy]'), txt, $('lpT'));
    return true;
  }
  if (d.lpsold !== undefined) { const L = lst, N = lstNet(); openSellForm(L.ref); const p = $('sfP'), f = $('sfF'); if (p && L.price) p.value = L.price; if (f && (N.fee || L.ship)) f.value = N.fee + (L.ship || 0); return true; }
  return false;
}
function lstInput(t) {
  if (!lst) return false;
  if (t.id === 'lpP') { lst.price = Math.max(0, Number(t.value) || 0); lst.tier = (lst.o.tiers.find(x => x[2] === lst.price) || [null])[0]; lst.edited = false; const T = $('lpT'), N = lstNet(); lst.txt = lstText(); if (T) T.value = lst.txt; lstPart(); return true; }
  if (t.id === 'lpS') { lst.ship = Math.max(0, Number(t.value) || 0); lstPart(); return true; }
  if (t.id === 'lpT') { lst.txt = t.value; lst.edited = true; return true; }
  return false;
}
// typing a price must not rebuild the fields being typed into
function lstPart() { const b = $('lstB'); if (!b) return; const keep = document.activeElement && document.activeElement.id, pos = keep && document.activeElement.selectionStart; lstDraw(); const e = keep && $(keep); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch {} } }

// ---------------- DUPLICATES: what is there more than once, a text for selling or swapping all of it ----------------
let dup = null; // {G groups, off: groups that stay, min, mode, cond, price, txt}
function dupGroups() {
  const M = new Map();
  allRecs().forEach(r => { if (r.q <= 0) return; const id = jaKey(r.x) || r.x.id; if (!id) return; const k = `${r.lang}|${id}|${r.x.vr ? r.x.vr.k : ''}`, g = M.get(k) || {k, lang:r.lang, R:[], n:0}; g.R.push(Object.assign({}, r, {free:Math.max(0, r.q - slabsOf(r.x).length)})); g.n += r.q; M.set(k, g); });
  return [...M.values()].map(g => {
    g.spare = Math.min(g.n - 1, g.R.reduce((a, r) => a + r.free, 0)); // one always stays, a graded card is never a spare
    // goes away first: added by hand before a hit of an opening, a card without a measured centering before a measured one
    g.R.sort((a, b) => (cgList(a.x).length > 0) - (cgList(b.x).length > 0) || b.own - a.own); const r = g.R.find(r => r.free) || g.R[0]; g.x = withLoc(r.x, g.lang); g.sn = (g.x.loc && g.x.loc.sn) || r.sn; g.v = hitValue(slabsOf(r.x).length ? Object.assign({}, r.x, {slabs:[]}) : r.x, g.lang); return g;
  }).filter(g => g.spare > 0).sort((a, b) => b.v * b.spare - a.v * a.spare);
}
const dupN = L => L.reduce((a, g) => a + g.spare, 0), dupV = L => L.reduce((a, g) => a + g.v * g.spare, 0), dupNm = g => (g.x.loc && g.x.loc.n) || g.x.name, kart = n => `${n} ${plural(n, 'karta', 'karty', 'karet')}`;
const dupSeen = () => dup.G.filter(g => g.v >= dup.min), dupSel = () => dupSeen().filter(g => !dup.off.has(g.k));
function dupBar() { const G = dupGroups(); return G.length ? `<button type="button" class="dupb" data-dupopen><span><b>Duplikáty</b><small>${kart(dupN(G))} navíc za ${kc(dupV(G))}</small></span>${ICON.arrow}</button>` : ''; }
function openDup() { dup = {G:dupGroups(), off:new Set(), min:0, mode:'sell', cond:LCOND.card.some(c => c[0] === settings.lcond) ? settings.lcond : 'nm', price:null, txt:null}; dupList();
  const D = dup; [...new Set(D.G.filter(g => EU(g.lang) && !g.x.loc).map(g => g.lang + '|' + setIdOf(g.x.id)))].forEach(k => { const [l, sid] = k.split('|'); locSet(l, sid).then(() => { if (dup !== D) return; D.G = dupGroups(); dupRows(); }).catch(() => {}); }); // names in the language of the card
}
function dupList() {
  const G = dup.G, big = G.filter(g => g.v >= 20).length;
  sheet(`<div class="shd"><span class="grab"></span><h3>Duplikáty</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd">${G.length ? `<p class="mute" style="margin:0 0 12px">Karty, které máš víckrát. Jedna od každé ti vždycky zůstane.</p>
    ${big && big < G.length ? `<div class="chips" style="margin-bottom:12px">${[[0, `Všechny (${G.length})`], [20, `Od 20 Kč (${big})`]].map(([v, n]) => `<button type="button" class="chip" data-dupmin="${v}" aria-pressed="${dup.min === v}">${n}</button>`).join('')}</div>` : ''}<div class="grl" id="dupL"></div>` : '<div class="empty">Žádnou kartu nemáš dvakrát. Až ti nějaká padne znovu, najdeš ji tady.</div>'}</div>
    ${G.length ? '<div class="sft"><span id="dupS" class="dups"></span><span class="sp"></span><button type="button" class="btn sm fire" id="dupN" data-dupnext>Připravit text</button></div>' : ''}`);
  dupRows();
}
function dupRows() {
  const el = $('dupL'); if (!el) return; const S = dupSel();
  el.innerHTML = dupSeen().map(g => { const on = !dup.off.has(g.k), num = (g.x.loc && g.x.loc.l) || g.x.localId || ''; return `<div class="grw dupr"><button type="button" class="gcard" data-duptog="${esc(g.k)}" aria-pressed="${on}"><i class="tick" aria-hidden="true">${on ? '✓' : ''}</i>${wPic(g.x)}<span><b>${esc(dupNm(g))}</b><small>${esc(g.sn)}${num ? ' · #' + esc(num) : ''} · ${langOf(g.lang).c}${g.x.vr ? ' · ' + esc(g.x.vr.n) : ''}</small></span></button><div class="ga"><b>${g.v ? kc(g.v * g.spare) : '—'}</b><small class="mute">${g.spare}× navíc</small></div></div>`; }).join('');
  $('dupS').innerHTML = `<b>${kart(dupN(S))}</b><small>${kc(dupV(S))}</small>`; $('dupN').disabled = !S.length;
}
function dupText() {
  const S = dupSel(), sell = dup.mode === 'sell', c = LCOND.card.find(x => x[0] === dup.cond), nm = (n, en) => en && en !== n ? `${n} (${en})` : n;
  const line = g => { const num = (g.x.loc && g.x.loc.l) || g.x.localId, p = g.v >= 5 ? kc(niceP(g.v)) : ''; return `• ${nm(dupNm(g), g.x.name)}${num ? ' ' + num : ''}, ${g.sn} (${langOf(g.lang).c}${g.x.vr ? ', ' + g.x.vr.n : ''})${g.spare > 1 ? ` – ${g.spare} ks` : ''}${p ? ` – ${sell ? '' : 'kolem '}${p}${g.spare > 1 ? '/ks' : ''}` : ''}`; };
  const L = S.map(line).join('\n'), st = `Stav: ${c[1].toLowerCase()} (${c[2]}), ${c[3]}.`;
  if (sell) return `Pokémon karty – ${kart(dupN(S))}\n\nProdám Pokémon karty, které mám dvakrát:\n${L}\n\n${st}\n${dup.price > 0 ? `Všechno dohromady: ${kc(dup.price)}.\n` : ''}Pošlu dobře zabalené přes Zásilkovnu nebo Balíkovnu, poštovné platí kupující. Osobní předání po domluvě.`;
  const W = wish.slice(0, 15).map(w => `• ${nm((w.loc && w.loc.n) || w.name, w.en || w.name)}${w.localId ? ' ' + ((w.loc && w.loc.l) || w.localId) : ''}, ${(w.loc && w.loc.sn) || w.setName || ''} (${langOf(w.lang).c})`).join('\n');
  return `Vyměním Pokémon karty\n\nMám navíc:\n${L}\n\n${W ? `Hledám:\n${W}\n\n` : ''}${st}\nCeny jsou orientační podle Cardmarketu, aby výměna byla férová. Napiš, co nabízíš.`;
}
function dupOffer() {
  const S = dupSel(); if (!S.length) return; if (dup.price == null) dup.price = niceP(dupV(S));
  sheet(`<div class="shd"><span class="grab"></span><h3>${kart(dupN(S))} navíc</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd" id="dupO"></div>
    <div class="sft"><button type="button" class="btn sm ghost" data-dupback aria-label="Zpět na výběr">${ICON.back}</button><button type="button" class="btn sm" id="dupR" data-duprec></button><span class="sp"></span>${navigator.share ? '<button type="button" class="btn sm" data-dupshare>Sdílet</button>' : ''}<button type="button" class="btn sm fire" data-dupcopy>Zkopírovat</button></div>`);
  dupDraw();
}
function dupDraw() {
  const el = $('dupO'); if (!el) return; const sell = dup.mode === 'sell', v = dupV(dupSel()); dup.txt = dupText(); dup.edited = false;
  el.innerHTML = `<div class="seg gseg" role="group" aria-label="Co s nimi">${[['sell', 'Prodat'], ['swap', 'Vyměnit']].map(([k, n]) => `<button type="button" data-dupmode="${k}" aria-pressed="${dup.mode === k}">${n}</button>`).join('')}</div>
    ${sell ? `<div class="field money"><label for="dupP">Cena za všechno dohromady</label><input type="number" id="dupP" min="0" step="1" inputmode="numeric" value="${dup.price || ''}"></div><p class="note" style="margin:8px 0 0">Na Cardmarketu stojí dohromady kolem ${kc(v)}. Za celý balík lidi většinou čekají slevu.</p>` : wish.length ? '' : '<p class="note" style="margin:0">Do textu umím přidat i karty, které hledáš. Stačí je mít ve wishlistu.</p>'}
    <div class="lbl2">Stav karet</div><div class="chips">${LCOND.card.map(([k, n]) => `<button type="button" class="chip" data-dupcond="${k}" aria-pressed="${dup.cond === k}">${n}</button>`).join('')}</div>
    <div class="lbl2">Hotový text <span class="mute">(můžeš ho upravit)</span></div><textarea id="dupT" rows="12" spellcheck="false">${esc(dup.txt)}</textarea>`;
  $('dupR').textContent = sell ? 'Prodal jsem' : 'Vyměnil jsem';
}
function dupRecord() {
  const S = dupSel(), sell = dup.mode === 'sell', n = dupN(S); if (!n) return;
  sheet(`<div class="shd"><span class="grab"></span><h3>${sell ? 'Zapsat prodej' : 'Zapsat výměnu'}</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div><div class="sbd">
    <p class="mute" style="margin:0 0 12px">${kart(n)} zmizí ze sbírky. Jedna od každé ti zůstane.${sell ? '' : ' Karty, které jsi dostal, si pak přidej skenerem.'}</p>
    <div class="frow" style="margin-top:0">${sell ? `<div class="field money"><label for="dsP">Za kolik dohromady</label><input type="number" id="dsP" min="0" step="1" inputmode="numeric" value="${dup.price || ''}"></div><div class="field money"><label for="dsF">Poplatky a poštovné</label><input type="number" id="dsF" min="0" step="1" inputmode="numeric" placeholder="0"></div>` : ''}<div class="field"><label for="dsD">Datum</label><input type="date" id="dsD" value="${todayStr()}" max="${todayStr()}"></div></div>
    <p class="note">${S.slice(0, 6).map(g => esc(dupNm(g)) + (g.spare > 1 ? ` ${g.spare}×` : '')).join(', ')}${S.length > 6 ? ` a ${S.length - 6} ${plural(S.length - 6, 'další', 'další', 'dalších')}` : ''}</p><p class="err" id="dsE" hidden></p></div>
    <div class="sft"><button type="button" class="btn sm ghost" data-dupnext>Zpět</button><span class="sp"></span><button type="button" class="btn sm fire" data-dupsave>${sell ? 'Uložit prodej' : 'Uložit výměnu'}</button></div>`);
}
function dupSave() {
  const sell = dup.mode === 'sell', S = dupSel(), P = $('dsP') ? $('dsP').value : '0', tot = P === '' ? NaN : Number(P), fee = Math.max(0, Number(($('dsF') || {}).value) || 0), d = $('dsD').value || todayStr();
  if (!(tot >= 0)) { $('dsE').textContent = 'Napiš částku.'; $('dsE').hidden = false; return; }
  // from which records the cards go
  const J = []; S.forEach(g => { let n = g.spare; for (const r of g.R) { const q = Math.min(n, r.free); if (q > 0) { J.push({ref:r.ref, q, w:Math.max(g.v, .01) * q}); n -= q; } } });
  // the price is shared by value, whole crowns, the first one takes the rest
  const W = J.reduce((a, j) => a + j.w, 0), part = t => { const L = J.map(j => Math.floor(t * j.w / W)); L[0] += Math.round((t - L.reduce((a, x) => a + x, 0)) * 100) / 100; return L; }, C = part(tot), F = part(fee);
  const T = J.map((j, i) => { const s = sellInfo(j.ref); return s && tradeOut(s, j.q, C[i], F[i], d, !sell); }).filter(Boolean), n = T.reduce((a, t) => a + t.qty, 0);
  persistTrades(); dup = null; closeSheet(); render(); toast(sell ? `Prodáno: ${kart(n)} za ${kc(tot)}.` : `Vyměněno: ${kart(n)}.`, () => { T.forEach(t => tradeRemove(t.uid, true)); render(); });
}
function dupDo(d) {
  if (d.dupopen !== undefined) { openDup(); return true; }
  if (!dup) return false;
  if (d.duptog) { if (!dup.off.delete(d.duptog)) dup.off.add(d.duptog); dup.price = null; dupRows(); }
  else if (d.dupmin) { dup.min = +d.dupmin; dup.price = null; document.querySelectorAll('[data-dupmin]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.dupmin === dup.min))); dupRows(); }
  else if (d.dupnext !== undefined) dupOffer();
  else if (d.dupback !== undefined) dupList();
  else if (d.dupmode) { dup.mode = d.dupmode; dupDraw(); }
  else if (d.dupcond) { dup.cond = settings.lcond = d.dupcond; save(LS.set, settings); dupDraw(); }
  else if (d.dupcopy !== undefined) copyBtn(document.querySelector('[data-dupcopy]'), $('dupT').value, $('dupT'));
  else if (d.dupshare !== undefined) navigator.share({text:$('dupT').value}).catch(() => {});
  else if (d.duprec !== undefined) dupRecord();
  else if (d.dupsave !== undefined) dupSave();
  else return false;
  return true;
}

// ---------------- BUDGET: how much to spend on Pokémon in a month ----------------
const monthNow = () => todayStr().slice(0, 7);
const budget = () => Math.max(0, Number(settings.budget) || 0);
const spentIn = m => -ledger().reduce((a, x) => a + ((x.d || '').startsWith(m) ? Math.min(0, x.czk) : 0), 0);
const monN = m => monthY(m).split(' ')[0];
function budgetBox(home) {
  const B = budget();
  if (!B) return home ? '' : `<div class="bud off"><div><b>Měsíční rozpočet</b><small>Nastav si, kolik chceš za měsíc utratit, a uvidíš, kolik ti zbývá.</small></div><button type="button" class="btn sm" data-budset>Nastavit</button></div>`;
  const m = monthNow(), sp = spentIn(m), lf = B - sp, st = sp > B ? 'over' : sp >= B * 0.8 ? 'warn' : 'ok', tag = home ? 'a' : 'div';
  const hist = home ? '' : (() => { const M = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); M.push(d.toISOString().slice(0, 7)); } const V = M.map(spentIn), mx = Math.max(B, ...V, 1); return `<div class="bhist" aria-label="Útrata za posledních 6 měsíců">${M.map((k, i) => `<div title="${monthY(k)}: ${kc(V[i])}"><i class="${V[i] > B ? 'over' : ''}" style="height:max(3px,calc((100% - 18px) * ${(V[i] / mx).toFixed(3)}))"></i><small>${monN(k).slice(0, 3)}</small></div>`).join('')}<span class="bl" style="bottom:calc((100% - 18px) * ${(B / mx).toFixed(3)} + 18px)" title="Rozpočet ${kc(B)}"></span></div>`; })();
  return `<${tag} class="bud ${st}"${home ? ' href="#penize"' : ''}><div class="bh"><small>Rozpočet na ${monN(m)}</small><b>${lf >= 0 ? `Zbývá ${kc(lf)}` : `Přetaženo o ${kc(-lf)}`}</b></div><i class="bbar"><i style="width:${Math.min(100, sp / B * 100)}%"></i></i><div class="bf"><small>Utraceno ${kc(sp)} z ${kc(B)}</small>${home ? '' : '<button type="button" class="lnk" data-budset>Změnit</button>'}</div>${hist}</${tag}>`;
}
// before spending: what the budget will look like afterwards (only for this month)
function budHint(extra, date, minus) {
  const B = budget(), m = monthNow(); if (!B || !(extra > 0) || (date && date.slice(0, 7) !== m)) return '';
  const lf = B - (spentIn(m) - (minus || 0)) - extra;
  return lf >= 0 ? `Z rozpočtu na ${monN(m)} ti pak zbude ${kc(lf)}.` : `<b class="neg">Tímhle přetáhneš rozpočet na ${monN(m)} o ${kc(-lf)}.</b>`;
}
function budUpd(extra, date, minus) { const n = $('budN'); if (!n) return; const t = budHint(extra, date, minus); n.innerHTML = t; n.hidden = !t; }
const draftOld = () => { const o = draft.id && openings.find(x => x.id === draft.id); return o && !o.gift && (o.date || '').startsWith(monthNow()) ? Number(o.price) || 0 : 0; };
function openBudget() {
  const B = budget();
  sheet(`<div class="shd"><span class="grab"></span><h3>Měsíční rozpočet</h3><button type="button" class="ib" data-close aria-label="Zavřít">✕</button></div>
   <div class="sbd"><p class="mute" style="margin-top:0">Kolik chceš za měsíc dát za Pokémony? Na Přehledu pak uvidíš, kolik ti zbývá, a když budeš zapisovat opening nebo nákup, řeknu ti, jestli se do rozpočtu vejde.</p>
     <div class="field money big"><label for="budV">Rozpočet na měsíc</label><input type="number" id="budV" min="0" step="50" inputmode="numeric" value="${B || ''}" placeholder="třeba 1500"></div>
     <div class="chips" style="margin-top:10px">${[500, 1000, 1500, 2000, 3000].map(v => `<button type="button" class="chip" data-budp="${v}">${kc(v)}</button>`).join('')}</div>
     <p class="note">Počítá se všechno, co v appce zapíšeš jako útratu: openingy, koupené karty, boxy i ostatní nákupy. Dárky ne. Prodeje rozpočet nenavyšují.</p></div>
   <div class="sft">${B ? '<button type="button" class="btn sm ghost" data-budoff>Vypnout</button>' : ''}<span class="sp"></span><button type="button" class="btn sm fire" data-budsave>Uložit</button></div>`);
}
function budDo(d) {
  if (d.budset !== undefined) { openBudget(); return true; }
  if (d.budp) { const i = $('budV'); if (i) i.value = d.budp; return true; }
  if (d.budsave !== undefined || d.budoff !== undefined) {
    const v = d.budoff !== undefined ? 0 : Math.max(0, Math.round(Number(($('budV') || {}).value) || 0));
    settings.budget = v || undefined; if (!v) delete settings.budget; save(LS.set, settings); closeSheet(); render();
    { const lf = v - spentIn(monthNow()); toast(!v ? 'Rozpočet vypnutý.' : lf >= 0 ? `Rozpočet ${kc(v)} na měsíc. Tenhle měsíc ti zbývá ${kc(lf)}.` : `Rozpočet ${kc(v)} na měsíc. Tenhle měsíc už je přetažený o ${kc(-lf)}.`); } return true;
  }
  return false;
}

// ---------------- NOTIFICATIONS ----------------
// the service worker checks the wishlist by itself (installed app on Android); the list lives in IndexedDB where it can read it
async function watchSave() {
  try { const W = (await Promise.all(wish.filter(x => x.target > 0).map(async x => { const s = await histOf(x, x.lang).catch(() => null); if (!s) return null; const id = s.l === 'ja' ? (/~/.test(jaKey(x)) ? (asiaCard(jaKey(x), x.lang) || {}).jp : jaKey(x)) : x.en || x.id; if (!id) return null; const sid = setIdOf(id); return {uid:x.uid, n:(x.loc && x.loc.n) || x.name, f:`${s.l}/${encodeURIComponent(sid)}.json`, c:id.slice(sid.length + 1), k:s.k * rate(), t:x.target}; }))).filter(Boolean); await idbDo('readwrite', s => s.put({L:W, url:HIST_URL}, 'watch')); } catch {}
}
let watchT = null; const watchSoon = () => { clearTimeout(watchT); watchT = setTimeout(watchSave, 1200); };
let ntf = 'no'; // no = this browser cannot, off, on, denied
async function ntfState() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return ntf = 'no';
  const r = await Promise.race([navigator.serviceWorker.ready, sleep(1500)]).catch(() => null); if (!r || !r.periodicSync) return ntf = 'no';
  const pm = await navigator.permissions.query({name:'periodic-background-sync'}).catch(() => null); if (!pm || pm.state !== 'granted') return ntf = 'no';
  if (Notification.permission === 'denied') return ntf = 'denied';
  const t = await r.periodicSync.getTags().catch(() => []); return ntf = Notification.permission === 'granted' && t.includes('ceny') ? 'on' : 'off';
}
async function ntfToggle() {
  const r = await navigator.serviceWorker.ready;
  if (ntf === 'on') { await r.periodicSync.unregister('ceny'); ntf = 'off'; renderWish(); toast('Upozornění vypnutá.'); return; }
  if (await Notification.requestPermission() !== 'granted') { ntf = Notification.permission === 'denied' ? 'denied' : 'off'; renderWish(); toast('Bez povolení ti upozornění poslat nemůžu.'); return; }
  try { await r.periodicSync.register('ceny', {minInterval:12 * 3600e3}); ntf = 'on'; await watchSave(); toast('Zapnuto. Ozvu se, až karta klesne na tvoji cenu.'); } catch { ntf = 'no'; toast('Upozornění fungují jen v appce přidané na plochu telefonu.'); }
  renderWish();
}
const ntfBox = () => wish.some(x => x.target > 0) ? `<div class="ntf"><i>${I('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 7h-17S6 15 6 9M10 20h4"/>')}</i><p><b>Upozornění na mobil</b>${ntf === 'on' ? 'Zapnutá. Ceny kontroluju asi jednou denně.' : ntf === 'denied' ? 'Máš je zakázaná v nastavení telefonu. Povol je tam a vrať se sem.' : ntf === 'off' ? 'Ozvu se, až karta klesne na tvoji cílovou cenu.' : 'Tenhle prohlížeč je neumí. Fungují v Chromu na Androidu, když máš appku na ploše. Jinak cenu uvidíš v Přehledu.'}</p>${ntf === 'on' || ntf === 'off' ? `<button type="button" class="btn sm ${ntf === 'on' ? 'ghost' : 'fire'}" data-ntf>${ntf === 'on' ? 'Vypnout' : 'Zapnout'}</button>` : ''}</div>` : '';

// ---------------- HOME ----------------
let bnT = null, cdT = null;
function renderHome() {
  const T = totals(), M = money(), val = M.cards + M.boxes, any = openings.length + owned.length + boxes.length > 0, WH = watchItems().filter(x => x.hit);
  const recent = T.ev.slice().sort((a, b) => (b.o.date || '').localeCompare(a.o.date || '') || (b.o.createdAt || 0) - (a.o.createdAt || 0)).slice(0, 8);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const qa = (act, ico, n, c, c2) => `<button type="button" class="qk" ${act} style="--ac:${c};--ac2:${c2}"><i>${ico}</i><b>${n}</b></button>`;
  $('v-domu').innerHTML = `
    <div class="hero2"><canvas id="heroFx" aria-hidden="true"></canvas>
      <div class="htx"><div class="lbl">${any ? 'Tvoje sbírka má dnes hodnotu' : 'Vítej v deníku openingů'}</div><div class="bal${any ? '' : ' txt'}">${any ? cnt(val) : 'Otevři první balíček'}</div><p id="heroCh">${any ? '' : 'Naskenuj karty, zapisuj openingy a uvidíš, kolik to všechno stojí.'}</p>${any ? '<div class="spark" id="heroSp"></div>' : ''}
        ${any ? `<div class="hst"><a href="#sbirka"><span>Karty</span><b>${kc(M.cards)}</b></a><a href="#mojeboxy"><span>Boxy</span><b>${kc(M.boxes)}</b></a><a href="#penize"><span>${M.total >= 0 ? 'V plusu' : 'V minusu'}</span><b class="${M.total >= 0 ? 'pos' : 'neg'}">${kcs(M.total)}</b></a></div>` : '<button type="button" class="btn fire" data-plus>Začít</button>'}</div>
      <div class="hfan" id="heroFan" aria-hidden="true"></div></div>
    <div class="qks">${qa('data-scan', ICON.cam, 'Skenovat', '#3d8bff', '#33e0ff')}${qa('data-goto="novy"', NI.novy, 'Opening', '#ff2d55', '#ff9d3c')}${qa('data-goto="boxy"', NI.boxy, 'Vyplatí se box?', '#8a4dff', '#ff6bcb')}${qa('data-goto="nanecisto"', NI.nanecisto, 'Nanečisto', '#ff7a1a', '#ffc400')}</div>
    ${budget() && any ? budgetBox(true) : ''}
    ${WH.length ? `<a class="up1 wnote" href="#hlidani"><div><b>${WH.length === 1 ? `${esc(WH[0].name)}: cena ${WH[0].side === 'buy' ? 'klesla' : 'stoupla'} na tvoji hranici` : `${wCount(WH.length).replace(/^h/, 'H')} tvé hranice`}</b><small>${WH.slice(0, 3).map(x => `${esc(x.name)} ${kc(x.now)}`).join(' · ')}</small></div><span class="cd">Otevřít</span></a>` : ''}
    <div id="liveBox"><div class="load"><span class="spin"></span>Načítám novinky…</div></div>
    <div class="sh"><h2>Poslední openingy</h2>${openings.length ? '<a href="#historie">Všechny</a>' : ''}</div>
    ${recent.length ? `<div class="hrow">${recent.map(x => openingCard(x.o, x.e)).join('')}</div>` : `<div class="emptyb"><h3>Zatím prázdno</h3><p>Tvoje openingy se ukážou tady.</p><a class="btn fire" href="#novy">Zapsat opening</a></div>`}
    ${bestPullsHTML(6)}
    ${!accUser && !hasSess() ? `<div class="install acc" id="accBox"><svg viewBox="0 0 24 24" fill="none" stroke="#33e0ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 12a3.5 3.5 0 0 0 1 6.9z"/><path d="m9 14 2 2 4-4"/></svg><p><b>Ulož si data do účtu</b>Openingy a sbírka pak budou v mobilu i na počítači.</p><button type="button" class="btn sm fire" data-acc>Přihlásit</button></div>` : ''}
    ${!standalone ? `<div class="install" id="installBox"><svg viewBox="0 0 24 24" fill="none" stroke="#ff7a1a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg><p><b>Měj appku na ploše telefonu</b>${ios ? 'V Safari klepni na Sdílet a pak na Přidat na plochu.' : installEvt ? 'Nainstaluj si ji jedním klepnutím.' : 'V prohlížeči v telefonu zvol Přidat na plochu / Nainstalovat aplikaci.'}</p>${installEvt ? '<button type="button" class="btn sm fire" id="installBtn">Nainstalovat</button>' : ''}</div>` : ''}`;
  renderLiveParts(); heroExtra(val); heroFx($('heroFx')); animateIn($('v-domu'));
  if (!boxD || !ncD && ncP !== false) Promise.all([loadBoxes(), loadNc()]).then(([, d]) => { if (!d) ncP = false; if (view !== 'domu') return; if (boxes.length) renderHome(); else renderLiveParts(); }).catch(() => {});
}
// the best cards in the hero, the line behind them and how the month went
async function heroExtra(val) {
  const top = [...owned.map(x => ({h:x, v:hitValue(x, x.lang)})), ...allPulls().filter(p => left(p.h) > 0).map(p => ({h:p.h, v:p.v}))].sort((a, b) => b.v - a.v).map(x => x.h).filter(h => imgOf(h)), f = $('heroFan');
  const show = L => { if (f && f.isConnected) f.innerHTML = L.slice(0, 3).map((u, i) => `<img src="${esc(u)}" alt="" style="--i:${i}">`).join(''); };
  const np = top.length ? [] : ((live && live.sets) || []).map(x => prodImg(x.id, 'pack', {now:true})).filter(Boolean).slice(0, 3).map((x, i) => x.replace('<img ', `<img style="--i:${i}" `));
  if (top.length) show(top.map(h => imgSrc(imgOf(h)))); else if (np.length === 3) { if (f && f.isConnected) f.innerHTML = np.join(''); } else if (live && live.top) show(live.top.map(c => staticImg(c.id) || imgStore[c.id] || c.img).filter(Boolean).map(u => imgSrc(u)));
  const el = $('heroCh'), sp = $('heroSp'); if (!el || !sp) return;
  // the same line as "Jak rostla" in the collection, plus boxes; it ends exactly at the number above it
  const s = await colSeries('mine', 'all').catch(() => null); if (!s || !sp.isConnected) return;
  const t = dayNo(todayStr()), B = boxes.map(x => { const b = boxCalc(x.setId, x.kind), P = b ? boxD.days.map((d, i) => ({n:dayNo(d), v:b.x.h[i] == null ? null : b.x.h[i] * rate()})).filter(p => p.v != null && p.n < t) : []; P.push({n:t, v:boxVal(x)}); return {P, q:x.qty, from:Math.min(t, dayNo(x.added) || t)}; });
  const start = Math.min(t, ...allRecs().filter(r => r.q > 0).map(r => Math.min(t, dayNo(r.from) || t)), ...B.map(b => b.from)) - 1, lo = Math.max(start, t - 30), first = s.pts[0].n;
  const N = [...new Set([lo, t, ...s.pts.map(p => p.n), ...B.flatMap(b => [b.from - 1, b.from, ...b.P.map(p => p.n)])])].filter(n => n >= lo && n <= t).sort((a, b) => a - b);
  const P = N.map(n => ({n, v:(n < first ? 0 : lineAt(s.pts, n)) + B.reduce((a, b) => n >= b.from ? a + b.q * lineAt(b.P, n) : a, 0)})); P[P.length - 1].v = val;
  if (P.length < 2 || !(val > 0)) return;
  const d = val - P[0].v, mn = Math.min(...P.map(p => p.v)), mx = Math.max(...P.map(p => p.v)), X = p => (p.n - lo) / (t - lo) * 100, Y = p => mx - mn < 1 ? 20 : 36 - (p.v - mn) / (mx - mn) * 32, l = P.map((p, i) => `${i ? 'L' : 'M'}${X(p).toFixed(2)},${Y(p).toFixed(2)}`).join('');
  const fresh = allRecs().some(r => r.q > 0 && (dayNo(r.from) || t) > lo) || B.some(b => b.from > lo);
  const since = lo > start ? 'za měsíc' : `od ${fmtDate(isoOf(lo))}`;
  el.innerHTML = Math.abs(d) >= 1 ? `<b class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${kcs(d)}</b> ${since}${fresh ? ' i s tím, co jsi přidal' : ''}` : `Beze změny ${since}`;
  sp.innerHTML = `<div><svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Vývoj hodnoty sbírky ${since}: z ${kc(P[0].v)} na ${kc(val)}"><path class="a" d="${l}L100,40L0,40Z"/><path class="l" d="${l}"/></svg><i style="top:${Y(P[P.length - 1]) / 40 * 100}%"></i></div><p><span>${fmtDate(isoOf(lo)).replace(/ \d{4}$/, '')} · ${kc(P[0].v)}</span><span>dnes · ${kc(val)}</span></p>`;
}
function heroFx(cv) { // sparks rising behind the number
  if (!cv || RM.matches) return; const c = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1); let W = 0, H = 0;
  const fit = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); }; fit();
  const N = W > 700 ? 46 : 26, mk = y => ({x:Math.random() * W, y:y ?? H + 10, r:Math.random() * 2 + .7, s:Math.random() * .5 + .18, w:Math.random() * 6, h:[18, 35, 48, 330, 200][Math.random() * 5 | 0]}), P = Array.from({length:N}, () => mk(Math.random() * H));
  let last = 0, seen = true; const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(cv);
  const f = t => { if (!cv.isConnected) { io.disconnect(); return; } requestAnimationFrame(f); if (!seen || t - last < 30) return; last = t; if (cv.clientWidth !== W) fit();
    c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; P.forEach((p, i) => { p.y -= p.s * 1.6; p.x += Math.sin(t / 900 + p.w) * .25; if (p.y < -10) P[i] = mk(); const a = Math.min(1, p.y / (H * .5)) * (.45 + .35 * Math.sin(t / 420 + p.w)); c.fillStyle = `hsl(${p.h} 100% 70% / ${Math.max(0, a * .28)})`; c.beginPath(); c.arc(p.x, p.y, p.r * 3.2, 0, 7); c.fill(); c.fillStyle = `hsl(${p.h} 100% 82% / ${Math.max(0, a)})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); }); };
  requestAnimationFrame(f);
}
const liveImg = c => staticImg(c.id) || imgStore[c.id] || c.img;
function banners() {
  const B = [], R = rate(), one = (h, x) => `<div class="one"><div class="c3">${h}<i class="foil"></i></div>${x || ''}</div>`, art = c => c && liveImg(c) ? imgSrc(liveImg(c)) : '', num = v => `<b class="bct" data-v="${Math.round(v)}">${kc(v)}</b>`, img = (c, i) => liveImg(c) ? `<img src="${esc(imgSrc(liveImg(c)))}" data-cid="${esc(c.id)}" alt="" loading="lazy" style="--i:${i}">` : '';
  const u = (live.upcoming || []).filter(x => x.date > todayStr())[0], up = (live.up || []).filter(liveImg)[0], dn = (live.down || []).filter(liveImg)[0], s = live.sets[0];
  if (s) B.push({f:'aurora', fx:'ember', bg:art(s.top.find(liveImg)), c:['#ff2d55', '#ff9d3c', '#7a1fff'], tag:'Nejnovější sada', h:s.name, p:`${s.top[0] ? `Nejdražší je ${esc(s.top[0].n)} za ${num(s.top[0].e * R)}.` : ''}${s.sealed && s.sealed.etb ? ` ETB stojí kolem ${kc(s.sealed.etb)}.` : ''}`, a:`data-goto="${esc(setHash('en|' + s.id))}"`, b:'Co v ní je', art:`<div class="fan3">${prodImg(s.id, 'pack', {i:0})}${s.top.filter(liveImg).slice(0, prodOfSet(s.id, 'pack') ? 2 : 3).map(img).join('')}</div>`, logo:s.logo});
  let me = allRecs().filter(r => r.q > 0).map(r => ({r, v:hitValue(r.x, r.lang)})).sort((a, b) => b.v - a.v)[0]; if (me && !imgOf(me.r.x)) me = null;
  if (me && me.v > 0) { const x = me.r.x, SL = slabsOf(x)[0]; B.push({f:'rays', fx:'bolt', bg:imgSrc(imgOf(x)), me:me.r, c:['#d97b00', '#ffd84d', '#ff2d55'], tag:'Hvězda tvé sbírky', h:isJaLoc(x.loc) ? x.name : (x.loc && x.loc.n) || x.name, p:`Tvoje nejcennější karta${SL ? ` (${esc(slabN(SL))})` : ''} má hodnotu ${num(me.v)}.`, a:`data-cgshow="${esc(me.r.ref)}"`, b:'Ukázat kartu', art:one(`<img src="${esc(imgSrc(imgOf(x)))}" data-cid="${esc(x.id)}" alt="" loading="lazy">`)}); }
  if (up) B.push({f:'rise', fx:'rise', bg:art(up), hist:up.id, c:['#00b36b', '#9dff5c', '#00c2ff'], tag:'Skokan týdne', h:up.n, p:`Průměr za týden je o <b>${dec(up.ch)} %</b> nad měsíčním. Teď stojí ${num(up.e * R)}.`, a:`data-lcard="${esc(up.id)}"`, b:'Ukázat kartu', art:one(img(up, 0), `<em class="chg up">▲ ${dec(up.ch)} %</em>`)});
  if (boxD) {
    const L = boxAll('etb').filter(b => b.ev != null), o = L.slice().sort((a, b) => b.ev / b.S - a.ev / a.S)[0], w = L.slice().sort((a, b) => a.ev / a.S - b.ev / b.S)[0];
    if (o) B.push({f:'rays', fx:'stars', c:['#7a2cff', '#ff4dc4', '#33e0ff'], tag:'Poradce boxů', h:`${o.s.n} ETB`, p:`Na otevření teď bolí nejmíň. Z ceny ${kc(o.S)} se v průměru vrátí ${num(o.ev)}.`, a:`data-box="${esc(o.sid)}|etb"`, b:'Vyplatí se?', art:`<div class="pk3">${prodShow(o.sid, 'etb') || drawnPack(o.sid, o.s.n)}</div>`});
    const n = ncSets().find(x => x.id === 'sv08.5') || ncSets()[0], F = ncOld('base1-1st'), ch = F && F.t.find(c => c[0] === 'base1-4');
    if (ch) B.push({f:'grid', fx:'ember', c:['#ff5a1f', '#ffc400', '#ff2d55'], tag:'Zadarmo', h:'Otevři balíček z roku 1999', p:`Base Set 1. edice a v něm Charizard za ${num(ch[2] / 100 * R)}. K tomu dalších ${ncAll().length - 1} balíčků nanečisto.`, a:'data-ncopen="base1-1st"', b:'Roztrhnout', art:`<div class="fan3">${['base1-1st', 'neo1-1st', 'base5-1st'].map((x, i) => prodImg(x, 'pack', {i})).join('')}</div>`});
    else if (n) B.push({f:'grid', fx:'stars', c:['#ff5a1f', '#ffc400', '#ff2d55'], tag:'Zadarmo', h:'Otevři si box nanečisto', p:`${esc(n.n)} a dalších ${ncSets().length - 1} sad se skutečnými šancemi.`, a:`data-ncgo="${esc(n.id)}|${n.k.etb ? 'etb' : 'pack'}"`, b:'Roztrhnout', art:(L => L.length === 3 ? `<div class="fan3">${L.map((x, i) => prodImg(x, 'pack', {i})).join('')}</div>` : `<div class="pk3">${prodShow(n.id, 'pack') || drawnPack(n.id, n.n)}</div>`)([n.id, 'sv03.5', 'sv08', '30th'].filter((x, i, A) => A.indexOf(x) === i && prodOfSet(x, 'pack') && boxD.by.get(x)).slice(0, 3))});
  }
  if (u) B.push({f:'aurora', fx:[10, 11, 0, 1].includes(new Date().getMonth()) ? 'snow' : 'stars', c:['#2f6bff', '#00e0ff', '#7a1fff'], tag:'Odpočet', h:u.name, p:`<span class="cdn" data-cd="${esc(u.date)}"></span>`, a:'data-goto="trh"', b:'Co se chystá', art:(x => x ? `<div class="pk3">${prodShow(x, 'pack')}</div>` : u.logo ? `<div class="big"><img src="${esc(u.logo)}.webp" alt="" class="logo" loading="lazy"></div>` : '')([u.id, u.name].find(x => x && prodOfSet(x, 'pack')))});
  if (dn) B.push({f:'fall', fx:'rain', bg:art(dn), hist:dn.id, c:['#1d4ed8', '#7c3aed', '#ff3b6b'], tag:'Zlevňuje', h:dn.n, p:`Průměr za týden je o <b>${dec(Math.abs(dn.ch))} %</b> pod měsíčním. Teď stojí ${num(dn.e * R)}.`, a:`data-lcard="${esc(dn.id)}"`, b:'Ukázat kartu', art:one(img(dn, 0), `<em class="chg down">▼ ${dec(Math.abs(dn.ch))} %</em>`)});
  return B;
}
const tickerHTML = () => { const R = rate(), L = (live.up && live.up.length ? [...live.up, ...(live.down || [])].map(c => Object.assign({}, c, {set:c.s})) : live.sets.flatMap(s => s.top.map(c => Object.assign({}, c, {set:s.name}))).sort((a, b) => b.e - a.e)).slice(0, 16), t = L.map(c => { const ch = c.e7 && c.e30 ? (c.e7 - c.e30) / c.e30 * 100 : null; return `<button type="button" class="ti" data-lcard="${esc(c.id)}"><b>${esc(c.n)}</b><span class="mute">${esc(c.set)}</span><span>${kc(c.e * R)}</span>${ch != null && Math.abs(ch) >= 0.5 ? `<em class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'} ${dec(Math.abs(ch))} %</em>` : ''}</button>`; }).join(''); return L.length ? `<div class="ticker"><div class="tl"><i></i>Živě</div><div class="tt">${t}<span aria-hidden="true" class="tw">${t.replace(/<button type="button"/g, '<button type="button" tabindex="-1"')}</span></div></div>` : ''; };
// the last month of the price as a thin line that draws itself
async function bnLine(el, h, lang) {
  const s = await histOf(h, lang).catch(() => null); if (!s || !el.isConnected) return; const t = dayNo(todayStr()), P = s.d.map((d, i) => ({n:dayNo(d), v:s.v[i]})).filter(p => p.v != null && p.n >= t - 45); if (P.length < 5) return;
  const a = P[0].n, z = P[P.length - 1].n, mn = Math.min(...P.map(p => p.v)), mx = Math.max(...P.map(p => p.v)); if (z <= a || mx - mn < 1e-6) return;
  const l = P.map((p, i) => `${i ? 'L' : 'M'}${((p.n - a) / (z - a) * 100).toFixed(1)},${(27 - (p.v - mn) / (mx - mn) * 24).toFixed(1)}`).join('');
  el.innerHTML = `<svg viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label="Vývoj ceny za ${z - a} dní"><path class="a" d="${l}L100,30L0,30Z"/><path class="l" pathLength="1" d="${l}"/></svg><small>${z - a} dní</small>`;
}
let fxStop = null;
function renderLiveParts() {
  if (view === 'trh') return renderTrh();
  const box = $('liveBox'); if (!box || !live || !live.sets || !live.sets.length) return;
  const B = banners(), at = box.querySelector('.bns') ? slideIdx($('slides')) : 0;
  box.innerHTML = `<div class="bns" id="slides">${B.map((b, i) => `<div class="bnw"><div class="bn ${b.f}${b.bg ? ' pic' : ''}" data-slide="${i}" style="--c1:${b.c[0]};--c2:${b.c[1]};--c3:${b.c[2]}">${b.bg ? `<div class="bgi"><i style="background-image:url('${esc(b.bg)}')"></i></div>` : ''}<div class="fx"><i></i><i></i><i></i></div><div class="tx"><span class="tag"><i></i>${b.tag}</span><h3>${esc(b.h)}</h3><p>${b.p}</p>${b.me || b.hist ? '<div class="bsp"></div>' : ''}<button type="button" class="btn sm" ${b.a}>${b.b}</button></div>${b.art}</div></div>`).join('')}</div>
    <div class="dots" id="dots">${B.map((s, i) => `<button type="button" data-dot="${i}" aria-label="Banner ${i + 1}" aria-current="${i === at}"><i></i></button>`).join('')}</div>${tickerHTML()}`;
  const sl = $('slides'); if (at) sl.scrollLeft = sl.children[Math.min(at, sl.children.length - 1)].offsetLeft - sl.firstElementChild.offsetLeft;
  const S = [...sl.querySelectorAll('.bn')], fx = document.createElement('canvas'); let cur = -1; fx.className = 'bfx'; fx.setAttribute('aria-hidden', 'true'); if (fxStop) fxStop();
  S.forEach((e, i) => { const b = B[i], q = e.querySelector('.bsp'); if (q) bnLine(q, b.me ? b.me.x : {id:b.hist}, b.me ? b.me.lang : 'en'); });
  const mark = () => { const i = slideIdx(sl); if (i === cur) return; const first = cur < 0 && at; cur = i; S.forEach((b, j) => b.classList.toggle('on', i === j)); if (S[i]) { S[i].querySelector('.fx').after(fx); if (!first) S[i].querySelectorAll('.bct').forEach(e => runUp(e, +e.dataset.v)); } document.querySelectorAll('#dots button').forEach((d, j) => d.setAttribute('aria-current', i === j)); };
  sl.addEventListener('scroll', mark, {passive:true}); mark();
  fxStop = fxRun(fx, {kind:() => (B[cur] || B[0]).fx || 'stars', pause:() => $('dlg').open || view !== 'domu'});
  let touched = 0; sl.addEventListener('pointerdown', () => { touched = Date.now(); }, {passive:true}); $('dots').addEventListener('click', () => { touched = Date.now(); });
  clearInterval(slideTimer); if (!RM.matches) slideTimer = setInterval(() => { const s = $('slides'); if (!s || s.matches(':hover') || document.hidden || Date.now() - touched < 12000) return; slideTo(s, (slideIdx(s) + 1) % s.children.length); }, 6000);
  clearInterval(cdT); const cd = () => { const e = document.querySelector('[data-cd]'); if (!e) return clearInterval(cdT); const t = Math.max(0, new Date(e.dataset.cd + 'T00:00:00') - Date.now()), d = t / 864e5 | 0, p = (v, n) => `<span><b>${String(v).padStart(2, '0')}</b>${n}</span>`; e.innerHTML = p(d, plural(d, 'den', 'dny', 'dní')) + p(t / 36e5 % 24 | 0, 'hod') + p(t / 6e4 % 60 | 0, 'min') + p(t / 1e3 % 60 | 0, 's'); }; cd(); if (document.querySelector('[data-cd]')) cdT = setInterval(cd, 1000);
  if (!owned.length && !openings.length && $('heroFan') && !$('heroFan').innerHTML) heroExtra();
}
function renderTrh() {
  const el = $('v-trh'); if (!live || !live.sets || !live.sets.length) { el.innerHTML = '<div class="hhead"><h1>Trh</h1></div><div class="load"><span class="spin"></span>Načítám ceny a novinky…</div>'; return; }
  el.innerHTML = `<div class="hhead"><h1>Trh</h1><span class="mute" style="font-size:13px">Aktualizováno ${new Date(live.t).toLocaleString('cs-CZ', {day:'numeric', month:'numeric', hour:'2-digit', minute:'2-digit'})}</span></div>${tickerHTML()}${liveMoreHTML()}`;
}

// clicks of everything above
function navClick(d, t) {
  if (d.fn) { fnRun(d.fn); return true; }
  if (d.nav !== undefined && t.classList.contains('fnx')) document.querySelectorAll('.fnin').forEach(i => { i.value = ''; fnShow(i); });
  if ((d.acc !== undefined || d.cfg !== undefined) && $('menuD').open) { $('menuD').close(); if (d.cfg !== undefined) openSettings(); else openAccount(); return true; }
  if (d.nav !== undefined || d.tab !== undefined) { if ($('menuD').open) closeMenu(); return false; }
  if (d.menu !== undefined) openMenu();
  else if (d.menux !== undefined) closeMenu();
  else if (d.plus !== undefined) openPlus();
  else if (d.goto) { closeSheet(); location.hash = d.goto; }
  else if (d.bxk) { bxK = d.bxk; document.querySelectorAll('[data-bxk]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bxk === bxK))); renderBoxRows(); }
  else if (d.box) { const i = d.box.lastIndexOf('|'), keep = bx && $('dlg').open ? {mode:bx.mode} : null; openBox(d.box.slice(0, i), d.box.slice(i + 1), keep); }
  else if (d.shareo) openShare(d.shareo);
  else if (d.shm) { if (shP) openShare(shP.id, d.shm === '1'); }
  else if (d.shsave !== undefined) shSave();
  else if (d.shgo !== undefined) shGo();
  else if (d.bxm) openBox(bx.sid, bx.k, {mode:d.bxm, price:bx.price});
  else if (d.mybox) { const x = boxes.find(o => o.uid === d.mybox); if (x) { if (boxCalc(x.setId, x.kind)) openBox(x.setId, x.kind, {rec:x.uid}); else if (!boxD) loadBoxes().then(() => openBox(x.setId, x.kind, {rec:x.uid})).catch(() => toast('Ceny boxů se nepodařilo načíst.')); else toast('Pro tenhle box teď nemám cenu.'); } }
  else if (d.mbadd !== undefined) boxAdd();
  else if (d.mbrm) { const s = boxTake(d.mbrm, 1); closeSheet(); render(); if (s) toast(`Odebráno: ${s.setName}`, () => boxBack(s)); }
  else if (d.mbopen) boxOpened(d.mbopen);
  else if (d.pcard) { const id = d.pcard, p = nc && nc.hits && nc.hits.find(h => h.id === id); if (p && view === 'nanecisto') openCard(p, 'en', nc.b.old && nc.b.old.f ? {ed1:p.v} : undefined); else loadIndex().then(() => openCard(fromIdx(cardIdx.byId.get(id) || {id}), 'en')).catch(() => {}); }
  else if (d.ncopen) { if (boxD) Promise.resolve(ncOld(d.ncopen) || loadNc()).then(() => ncOpen(d.ncopen)); }
  else if (d.nck) ncOpen(ncSid, d.nck);
  else if (d.ncf !== undefined) { ncF = d.ncf; document.querySelectorAll('[data-ncf]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ncf === ncF)); renderNcList(); }
  else if (d.ncstart !== undefined) { closeSheet(); ncStart(ncSid, ncK); }
  else if (d.ncgo) { const i = d.ncgo.lastIndexOf('|'); closeSheet(); ncStart(d.ncgo.slice(0, i), d.ncgo.slice(i + 1)); }
  else if (d.nctear !== undefined) ncTear(t);
  else if (d.ncflip !== undefined) ncFlip(t, +d.ncflip);
  else if (d.ncnext !== undefined) { if (nc.i >= nc.b.q) nc.phase = 'end'; else nc.phase = 'pack'; renderNc(); if (nc.phase === 'end') scrollTo(0, 0); }
  else if (d.ncrest !== undefined) ncRest();
  else if (d.ncagain !== undefined) ncStart(nc.sid, nc.k);
  else if (d.ncquit !== undefined) { nc = null; renderNc(); scrollTo(0, 0); }
  else if (d.sellopen !== undefined) openSell();
  else if (d.sell) { if (sellMode === 'lst') openListing(d.sell); else openSellForm(d.sell); }
  else if (d.lst) openListing(d.lst);
  else if (d.lstpick !== undefined) openSell('lst');
  else if (d.selldo !== undefined) sellSave();
  else if (d.buyopen !== undefined) openBuy();
  else if (d.buyother !== undefined) openSellForm('other', true);
  else if (d.trade) openTrade(d.trade);
  else if (d.trrm) { closeSheet(); const s = trades.find(x => x.uid === d.trrm), i = JSON.parse(JSON.stringify([owned, openings, boxes, trades])); if (!s) return true; tradeRemove(d.trrm); toast('Záznam smazaný.', () => { [owned, openings, boxes, trades] = i; persistOwned(); persistOpenings(); persistBoxes(); persistTrades(); render(); }); }
  else if (d.monf) { monF = d.monf; renderMoney(); }
  else if (d.ntf !== undefined) ntfToggle();
  else return false;
  return true;
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'domu') renderHome(); });

// ---------------- routing ----------------
function render() {
  if (view === 'domu') renderHome();
  else if (view === 'novy') renderWizard();
  else if (view === 'historie') renderHistory();
  else if (view === 'sbirka') renderCollection();
  else if (view === 'centering') renderCentering();
  else if (view === 'sady') renderSets();
  else if (view === 'wishlist') renderWish();
  else if (view === 'grading') renderGrading();
  else if (view === 'slaby') renderSlabs();
  else if (view === 'statistiky') renderStats();
  else if (view === 'boxy') renderBoxy();
  else if (view === 'mojeboxy') renderMyBoxes();
  else if (view === 'nanecisto') renderNc();
  else if (view === 'penize') renderMoney();
  else if (view === 'trh') renderTrh();
  else if (view === 'hlidani') renderWatch();
}
let entT = null, ntfWas = 'no';
// a list copied from notes has lines, a search field would glue them together
document.addEventListener('paste', e => { const t = e.target, x = t && t.id === 'addQ' && e.clipboardData && e.clipboardData.getData('text'); if (!x || !/\n/.test(x.trim())) return; e.preventDefault(); t.value = addQ = x.trim().split(/\n+/).map(l => l.trim()).filter(Boolean).join(', '); renderAddRes(); });
function route() {
  if (/^#pridat=/.test(location.hash)) { let v = location.hash.slice(8); try { v = decodeURIComponent(v); } catch {} history.replaceState(null, '', '#sbirka'); batLink(v); }
  const h = location.hash.slice(1);
  const [h0, hl, hs] = h.split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } }), nv = VIEWS.includes(h0) ? h0 : 'domu', was = setSel;
  const changed = nv !== view; view = nv;
  if (view === 'sady') setSel = hl && hs && LANGS.some(l => l.k === hl) ? hl + '|' + hs : null;
  if (view === 'sady' && (changed || !setSel)) setView = 'in';
  document.body.dataset.view = view;
  VIEWS.forEach(v => { const el = $('v-' + v); el.hidden = v !== view; });
  const g = grpOf(view), cur = (a, on) => on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.documentElement.style.setProperty('--ac', g.c); document.documentElement.style.setProperty('--ac2', g.c2);
  document.querySelectorAll('.side [data-nav],.menu [data-nav]').forEach(a => cur(a, a.dataset.nav === view));
  const bn = {prehled:'domu', sbirka:'sbirka', boxy:'boxy'}[g.k] || 'menu'; document.querySelectorAll('.bnav>a,.bnav>button').forEach(a => cur(a, (a.dataset.nav || 'menu') === bn && a.dataset.plus === undefined));
  $('bInd').style.transform = `translateX(${({domu:0, sbirka:1, boxy:3, menu:4})[bn] * 100}%)`;
  if (view !== 'domu') clearInterval(slideTimer);
  if (view === 'novy' && draft.setId) ensureSetCards(draft.setId);
  render();
  if (changed) scrollTo(0, 0); else if (view === 'sady' && was !== setSel) scrollTo(0, setSel ? 0 : setY);
  wishDot(); watchDot(); drawTabs();
  if (view === 'wishlist') ntfState().then(x => { if (view === 'wishlist' && x !== ntfWas) { ntfWas = x; if (!$('dlg').open) renderWish(); } }).catch(() => {});
  if (!changed) return;
  const el = $('v-' + view); el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); clearTimeout(entT); entT = setTimeout(() => el.classList.remove('enter'), 1100);
}
addEventListener('hashchange', route);
// the search: Enter opens the first result, "/" jumps into it, Esc empties it
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t.classList && t.classList.contains('fnin')) {
    if (e.key === 'Enter') { const f = t.closest('.side,.menu').querySelector('.fnr .fnx'); if (f) { e.preventDefault(); f.click(); } }
    else if (e.key === 'Escape' && t.value) { e.preventDefault(); e.stopPropagation(); t.value = ''; fnShow(t); }
    return;
  }
  // on a phone the search key only hides the keyboard, so the results are not covered (the list already updates while typing)
  if (e.key === 'Enter' && t.type === 'search' && matchMedia('(pointer: coarse)').matches) { e.preventDefault(); t.blur(); return; }
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') && !$('dlg').open) {
    e.preventDefault(); const sd = $('fnQs'); if (sd && sd.offsetParent) sd.focus(); else { openMenu(); setTimeout(() => $('fnQ') && $('fnQ').focus(), 60); }
  }
});

// ---------------- boot ----------------
{ // one-time: known states of records for the sync, without prices
  const m = load(LS.sync, null); if (m && m.hv !== 2 && m.h) { const fix = (k, o) => { if (m.h[k] && m.h[k] === hashOf(o)) m.h[k] = hashRec(o); }; openings.forEach(o => fix('id:' + o.id, o)); owned.forEach(x => fix('uid:' + x.uid, x)); m.hv = 2; save(LS.sync, m); }
}
drawNav();
view = '';
route();
piFoot(); loadSets(); loadRate(); loadSealed(); setTimeout(asiaBackfill, 2500); setTimeout(freshPrices, 3500); setTimeout(watchSave, 9000); setTimeout(() => { if (!freshP) watchCheck(); }, 12000);
if (hasSess() || /[?&](code|error_description)=/.test(location.search)) loadSB().catch(() => {});
Promise.resolve(window.IMG_FALLBACK || {}).then(d => {
  imgStatic = d || {};
  Object.values(setCards).forEach(e => e.cards && e.cards.forEach(c => { const u = staticImg(c.id); if (u) c.image = u; }));
  if (view === 'novy' && draft.step === 3) renderGallery(); else if (view !== 'novy') render();
}).catch(() => {});
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
