// Game logic for all 27 modes. No screen code here: the host page calls these actions, and pub() builds
// the only thing the TV and phones ever see. Anything private (answers, patterns, box values) stays in S.
import {MODES, MODE, LADDER, SAFE, BOXES, OFFERS} from './modes.js';
import {uid, rnd, shuffle, match, num} from './common.js';
export const COLORS = ['#e0ad45', '#d2546b', '#4fae7c', '#6f97e6', '#b884dc', '#ef8c4a', '#4fb9c4', '#c9d06a'];
export const newState = (name, code) => ({v: 1, name, code, players: [], teams: [{id: 't1', name: 'Team Holly', color: COLORS[0]}, {id: 't2', name: 'Team Ivy', color: COLORS[2]}], led: [], ops: [], M: {}, cfg: {}, cur: null, scr: 'lobby', show: null, timer: null,
  set: {phones: true, pick: true, autoin: true, edit: false, huge: false, calm: false}, plan: null, log: []});
const sum = a => a.reduce((x, y) => x + y, 0), last = a => a[a.length - 1];

export function engine(S, bank, o = {}) {
  const now = o.now || Date.now, E = {S, bank}; let G = null;
  const op = f => (...a) => { G = uid(); const n = S.led.length, r = f(...a); if (S.led.length > n || S.led.some(e => e.x === G)) S.ops.push(G); G = null; return r };
  /* people ------------------------------------------------------------------ */
  const pl = id => S.players.find(p => p.id === id), tm = id => S.teams.find(t => t.id === id);
  E.who = w => w[0] === 't' ? tm(w.slice(2)) : pl(w.slice(2)); E.name = w => E.who(w)?.name || 'Someone who left';
  const actP = () => S.players.filter(p => p.active !== false).map(p => 'p:' + p.id), actT = () => S.teams.map(t => 't:' + t.id);
  E.elig = id => MODE[id].by === 't' ? actT() : MODE[id].by === 'x' ? [...actP(), ...actT()] : actP();
  E.sv = w => w[0] === 'p' ? 'p:' + (pl(w.slice(2))?.pid || w.slice(2)) : w; // id used by the server for this voter
  const fromSv = w => w[0] === 'p' ? 'p:' + (S.players.find(p => p.pid === w.slice(2))?.id || '') : w;
  E.addPlayer = (name, team = null) => { name = name.trim().slice(0, 24); if (!name || S.players.some(p => p.name.toLowerCase() === name.toLowerCase())) return null; const p = {id: uid(), name, team, active: true}; S.players.push(p); return p };
  E.addTeam = name => { if (S.teams.length >= 8) return null; let n = 1; while (tm('t' + n)) n++; const t = {id: 't' + n, name: name || 'Team ' + n, color: COLORS.find(c => !S.teams.some(t => t.color === c)) || COLORS[0]}; S.teams.push(t); return t };
  E.syncPlayers = list => { let ch = false; const ids = new Set(list.map(x => x.id));
    for (const x of list) { let p = S.players.find(p => p.pid === x.id);
      if (!p) { p = S.players.find(p => !p.pid && p.name.toLowerCase() === x.name.toLowerCase()); if (p) { p.pid = x.id; delete p.left; ch = true } else { p = {id: x.id, pid: x.id, name: x.name, team: x.team || null, active: x.active}; S.players.push(p); ch = true } }
      p.ago = x.ago; for (const k of ['name', 'team', 'active']) if ((p[k] ?? null) !== (x[k] ?? null)) { p[k] = x[k] ?? null; ch = true } }
    for (const p of S.players) if (p.pid && !ids.has(p.pid)) { p.left = true; p.active = false; delete p.pid; delete p.ago; ch = true }
    return ch };
  /* clock ------------------------------------------------------------------- */
  E.left = () => { const t = S.timer; return !t ? null : t.run ? Math.max(0, t.left - (now() - t.at)) : t.left };
  const tset = s => { S.timer = s > 0 ? {secs: s, left: s * 1000, at: now(), run: true} : null };
  E.tset = tset; E.pause = () => { const t = S.timer; if (t?.run) { t.left = E.left(); t.run = false; spRun(false) } }; E.resume = () => { const t = S.timer; if (t && !t.run && t.left > 0) { t.at = now(); t.run = true; spRun(true) } };
  E.extend = n => { const t = S.timer; if (!t) return; E.peelN?.(true); const l = E.left(); t.left = Math.max(0, l + n * 1000); t.at = now(); t.secs = Math.max(t.secs, Math.ceil(t.left / 1000)); if (l === 0) t.run = true; if (t.run) spRun(true) };
  // speed bonus: counts only the time a question was really open. runs = stretches of play, o = when the server's own clock for these votes began
  const spD = () => { const m = S.cur && S.scr === 'mode' && S.M[S.cur]; return m && MODE[S.cur].mech === 'ask' ? m.d?.[m.q?.[m.i]]?.sp : null };
  const spRun = on => { const s = spD(); if (!s) return; const l = s.runs.at(-1), live = l && l[1] == null; if (on && !live) { s.runs.push([now(), null]); s.o ??= now() } if (!on && live) l[1] = now() };
  const spAt = (s, t) => s.runs.reduce((a, [b, e]) => a + Math.max(0, Math.min(e ?? t, t) - b), 0);
  const spLeave = () => { spRun(false); const s = spD(); if (s) s.o = null };
  const tstop = () => { spRun(false); S.timer = null };
  /* scores ------------------------------------------------------------------ */
  const live = () => S.led.filter(e => !e.x);
  const award = (key, w, p, r) => { p = Math.round(p); const cur = S.led.find(e => e.key === key && e.w === w && !e.x); if (cur && cur.p === p) return; if (cur) cur.x = G || uid(); if (p) S.led.push({id: uid(), key, m: key.split('.')[0], w, p, r, at: now(), g: G}) };
  E.given = (key, w) => S.led.find(e => e.key === key && e.w === w && !e.x)?.p || 0;
  E.manual = op((w, p, r) => award('man.' + uid(), w, p, r || 'Host adjustment'));
  E.undo = () => { if (S.last && S.ops.at(-1) === S.last.g) return E.unreset(); const g = S.ops.pop(); if (!g) return false; S.led.forEach(e => { if (e.g === g && !e.x) e.x = 'undo'; else if (e.x === g) e.x = null }); return true };
  E.flip = id => { const e = S.led.find(e => e.id === id); if (e) e.x = e.x ? null : 'host' };
  const total = (w, m, run) => sum(live().filter(e => e.w === w && (!m || e.m === m) && (run == null || e.key.startsWith(m + '.' + run + '.'))).map(e => e.p)); E.total = total;
  const rank = rows => { rows = rows.sort((a, b) => b.p - a.p || a.name.localeCompare(b.name)); let r = 0, pv = null; rows.forEach(x => { if (x.p !== pv) { r++; pv = x.p } x.rank = r }); const neg = rows.some(x => x.p < 0); rows.forEach(x => { x.none = x.p === 0 && !neg; x.tie = !x.none && rows.filter(y => y.p === x.p).length > 1 }); return rows };
  const row = (w, p) => ({w, name: E.name(w), p, color: w[0] === 't' ? tm(w.slice(2))?.color : tm(pl(w.slice(2))?.team)?.color});
  E.table = (k, m) => { const ws = new Set((k === 't' ? S.teams.map(t => 't:' + t.id) : S.players.filter(p => !p.left).map(p => 'p:' + p.id))); live().forEach(e => { if (e.w[0] === k && E.who(e.w)) ws.add(e.w) });
    if (m === 'X02' || m === 'X03') { const best = {}; (S.M[m]?.runs || []).forEach(r => { if (r.who[0] === k) best[r.who] = Math.max(best[r.who] ?? 0, r.prize) }); return rank(Object.entries(best).filter(([w]) => E.who(w)).map(([w, p]) => row(w, p))) }
    return rank([...ws].map(w => row(w, total(w, m)))) };
  E.places = k => { const pts = {}; for (const m of MODES) { if (m.cat === 'social' || !S.M[m.id]) continue; E.table(k, m.id).filter(r => r.p > 0).forEach(r => { pts[r.w] = (pts[r.w] || 0) + ([10, 5, 3, 1][r.rank - 1] || 0) }) } return rank((k === 't' ? S.teams.map(t => 't:' + t.id) : S.players.filter(p => !p.left).map(p => 'p:' + p.id)).map(w => row(w, pts[w] || 0))) };
  /* running a mode ---------------------------------------------------------- */
  E.cfg = id => ({peel: id === 'I04', speed: id === 'I04', secs: MODE[id].secs, pts: MODE[id].pts, n: 0, mix: false, sel: null, shuf: true, clue: true, pics: id !== 'T06', choice: MODE[id].cat !== 'team', full: false, neg: false, dbl: true, swap: true, first: false, partial: true, ...(S.cfg[id] || {})});
  E.speedy = id => MODE[id].mech === 'ask' && MODE[id].cat !== 'social' && E.cfg(id).speed && E.cfg(id).secs > 0 && !E.say(id);
  E.wraps = id => MODE[id].mech === 'ask' && E.cfg(id).peel && (bank[id] || []).some(q => q.img?.f && (E.cfg(id).pics || !q.fb));
  E.pool = id => { const c = E.cfg(id), all = (bank[id] || []).filter(q => !q.final && !q.off); return c.sel ? all.filter(q => c.sel.includes(q.id)) : all };
  const M = () => S.M[S.cur], K = (q, tag) => `${S.cur}.${M().run}.${q}${tag ? '.' + tag : ''}`, Q = id => (bank[S.cur] || []).find(q => q.id === id) || M().extra?.find(q => q.id === id);
  E.m = M; E.K = K; E.q = () => { const m = S.cur && M(); return m ? Q(m.q?.[m.i]) : null }; E.Q = Q;
  const D = (id = M().q[M().i]) => (M().d[id] ||= {ans: {}, hand: {}}); E.D = D;
  // once a new game starts, a reset is final: "Undo last score" must not bring its points back
  const keepReset = () => { const l = S.last; if (!l) return; const gone = new Set([l.g, ...S.led.filter(e => e.x === l.g).map(e => e.g)]); S.ops = S.ops.filter(g => !gone.has(g)); delete S.last };
  E.start = id => { spLeave(); keepReset(); S.show = null; S.cur = id; S.scr = 'mode'; tstop(); if (S.M[id] && S.M[id].st !== 'done') return; if (S.M[id]) return E.restart(id); begin(id, (S.runs?.[id] || 0) + 1) };
  const begin = (id, run) => { const c = E.cfg(id), mech = MODE[id].mech; let q = E.pool(id); if (c.mix || (c.n && c.n < q.length && !c.sel)) q = mech === 'climb' || mech === 'board' || mech === 'gifts' ? q : shuffle(q); if (c.n && mech !== 'bee' && mech !== 'climb') q = q.slice(0, c.n);
    const m = S.M[id] = {run, st: 'on', ph: 'rules', q: q.map(x => x.id), i: 0, d: {}, extra: []}; if (mech === 'climb' || mech === 'boxes') m.runs = []; if (mech === 'gifts' || mech === 'board') { m.turn = S.teams[0]?.id; m.used = [] } if (mech === 'board') m.dbl = c.dbl ? shuffle(q.map(x => x.id)).slice(0, 2) : [] };
  // questions were switched on or off, added or deleted: update a game that is already running, without touching what was played
  // questions written or reworded since this event was made. Each batch is taken once; anything the host deleted or edited is left alone
  E.takeNew = r => { const out = {added: {}, changed: {}}, from = S.nq || 0, same = (x, y) => JSON.stringify(x) === JSON.stringify(y); if (!(r?.n > from)) return null;
    for (const {m, q} of r.l) { if (!MODE[m] || !(q.nw > from)) continue; const l = bank[m] ||= [], mine = l.find(x => x.id === q.id), {was, ...now} = q; if (!was) { if (!mine) { l.push(now); (out.added[m] ||= []).push(q.id) } continue }
      if (mine && Object.keys(was).every(f => (f === 'w' && !mine.w) || same(mine[f], was[f]))) { Object.assign(mine, now); (out.changed[m] ||= []).push(q.id) } }
    S.nq = r.n; for (const m in out.added) E.sync(m, out.added[m]); return out };
  E.sync = (id, added = []) => { const m = S.M[id], mech = MODE[id].mech; if (!m || m.st === 'done') return;
    if (mech === 'bee') { if (m.b?.word && !(bank[id] || []).some(q => q.id === m.b.word)) { m.b.word = null; m.ph = 'ready'; if (S.cur === id) tstop() } return }
    if (mech === 'board') { const on = E.pool(id).map(q => q.id), real = (bank[id] || []).map(q => q.id); if (m.sel && !real.includes(m.sel)) { m.sel = null; m.ph = 'board'; if (S.cur === id) tstop() } m.q = [...m.q.filter(q => real.includes(q) && (on.includes(q) || m.used.includes(q) || m.sel === q)), ...added.filter(q => on.includes(q) && !m.q.includes(q))]; return }
    if (!['ask', 'cups', 'survey', 'ladder'].includes(mech)) return; if (m.ph === 'rules') { if (E.pool(id).length) begin(id, m.run); return }
    const c = E.cfg(id), l = bank[id] || [], at = q => l.findIndex(x => x.id === q), on = new Set(E.pool(id).map(q => q.id)), cur = m.q[m.i], has = q => at(q) >= 0 || m.extra?.some(x => x.id === q);
    const past = m.q.slice(0, m.i).filter(has); let later = m.q.slice(m.i + 1).filter(q => has(q) && (on.has(q) || m.d[q]?.rev || at(q) < 0));
    for (const q of added) { if (!on.has(q) || m.q.includes(q) || (c.n && past.length + 1 + later.length >= c.n)) continue; let i = c.mix ? -1 : later.findIndex(x => at(x) > at(q)); if (i < 0) i = later.length; later.splice(i, 0, q) }
    const keep = has(cur) && (on.has(cur) || at(cur) < 0 || m.ph !== 'ready' || m.d[cur]?.rev || !later.length);
    m.q = [...past, ...(keep ? [cur] : []), ...later]; if (keep) { m.i = past.length; return }
    if (!m.q.length) { delete S.M[id]; if (S.cur === id) { S.cur = null; tstop(); if (S.scr === 'mode') S.scr = 'hub' } return }
    m.i = Math.min(past.length, m.q.length - 1); if (S.cur !== id) { const was = S.cur, scr = S.scr; if (['survey', 'ladder'].includes(MODE[id].mech)) { S.cur = id; E.go(m.i); S.cur = was; S.scr = scr } else m.ph = m.d[m.q[m.i]]?.rev ? 'reveal' : 'ready' } else E.go(m.i) };
  E.restart = op(id => { const run = (S.M[id]?.run || 0) + 1; live().filter(e => e.m === id).forEach(e => e.x = G); S.cur = id; S.scr = 'mode'; S.show = null; tstop(); begin(id, run) });
  // back to "not played": one game, or every game with no id. S.runs keeps old phone answers from matching a new round, S.last lets the host change their mind
  E.reset = op(id => { const ids = id ? [id] : Object.keys(S.M); spLeave(); keepReset(); S.last = {g: G, M: {}}; for (const i of ids) if (S.M[i]) { S.last.M[i] = S.M[i]; (S.runs ||= {})[i] = S.M[i].run; delete S.M[i] }
    live().filter(e => !id || e.m === id).forEach(e => e.x = G); if (!id || S.cur === id) { S.cur = null; S.show = null; tstop(); if (S.scr !== 'lobby') S.scr = 'hub' } });
  E.unreset = () => { const l = S.last; if (!l) return false; S.led.forEach(e => { if (e.x === l.g) e.x = null }); S.ops = S.ops.filter(g => g !== l.g); for (const i in l.M) S.M[i] ||= l.M[i]; delete S.last; return true };
  E.resetAll = () => { for (const i in S.M) (S.runs ||= {})[i] = S.M[i].run; delete S.last; S.led = []; S.ops = []; S.M = {}; S.cur = null; S.scr = 'lobby'; S.show = null; tstop() };
  E.finish = () => { if (S.cur) M().st = 'done'; tstop(); S.scr = 'scores'; S.show = {k: 'mode', m: S.cur} };
  E.hub = () => { E.pause(); spLeave(); S.scr = 'hub'; S.show = null }; E.lobby = () => { E.pause(); spLeave(); S.scr = 'lobby'; S.show = null }; E.back = () => { S.scr = S.cur ? 'mode' : 'hub'; S.show = null };
  E.scores = (k = 'all') => { E.pause(); spLeave(); S.scr = 'scores'; S.show = {k, m: S.cur} }; E.final = () => { spLeave(); tstop(); S.scr = 'final'; S.show = null };
  E.play = () => { const m = M(), k = MODE[S.cur].mech; if (m.ph !== 'rules') return; ({ask: () => m.ph = 'ready', cups: () => m.ph = 'ready', bee: () => m.ph = 'pick', survey: () => svInit(), ladder: () => ladInit(), gifts: () => m.ph = 'pick', board: () => m.ph = 'board', climb: () => m.ph = 'who', boxes: () => m.ph = 'who'})[k]() };
  E.go = i => { const m = M(); if (i < 0) return; if (i >= m.q.length) return E.finish(); spLeave(); m.i = i; tstop(); const k = MODE[S.cur].mech, d = m.d[m.q[i]]; if (k === 'survey') svInit(); else if (k === 'ladder') ladInit(); else m.ph = d?.rev ? 'reveal' : 'ready' };
  E.next = () => E.go(M().i + 1); E.prev = () => E.go(M().i - 1);
  E.again = op(() => { const m = M(), id = m.q[m.i], k = K(id); live().filter(e => e.key === k || e.key.startsWith(k + '.')).forEach(e => e.x = G); const att = (m.d[id]?.att || 0) + 1; delete m.d[id]; D(id).att = att; tstop(); const mech = MODE[S.cur].mech; if (mech === 'survey') svInit(); else if (mech === 'ladder') ladInit(); else m.ph = 'ready' });
  /* shared question flow (18 modes) ----------------------------------------- */
  const kind = () => MODE[S.cur].kind;
  // answer choices for the typed games: the right answer plus three wrong ones. Letters are dealt at random, so a letter never gives the answer away
  const short = a => String(a).split(' / ')[0].replace(/ \(\d{4}\)$/, ''), LT = 'abcd';
  const deal = (q, id = S.cur, force) => { if (!force && !E.cfg(id).choice) return null; const same = (x, y) => x.toLowerCase() === y.toLowerCase(), num = MODE[id].kind === 'num', right = short(num ? q.c : q.a), out = [], ok = x => x && !same(x, right) && !out.some(y => same(x, y)) && (num || match(x, [q.a, ...(q.al || [])]) !== 'yes'), add = l => { for (const x of l) { const t = short(x).trim(); if (out.length < 3 && ok(t)) out.push(t) } };
    if (Array.isArray(q.w)) add(shuffle(q.w));
    if (num) { const top = new Date(now()).getFullYear(), later = rnd(4); let up = q.c, dn = q.c; for (let i = 0; i < 40 && out.length < 3; i++) { const g = 1 + rnd(3); if (out.length < later && up + g <= top) add([up += g]); else add([dn -= g]) } }
    else if (MODE[id].mech !== 'board') add(shuffle(bank[id].filter(x => x.id !== q.id).map(x => x.a)));
    if (out.length < (MODE[id].mech === 'board' ? 1 : 3)) return null; const all = num ? [right, ...out].sort((a, b) => a - b) : shuffle([right, ...out]); return {ch: all.map((t, i) => [LT[i], t]), cc: LT[all.indexOf(right)]} };
  // gift-wrapped pictures: the pieces come off in a set order, in step with the timer, and never go back on
  const PN = 24, picOf = q => q.img?.f && (E.cfg(S.cur).pics || !q.fb) ? q.img.f : null; E.picOf = picOf;
  E.peelN = keep => { const m = S.cur && S.scr === 'mode' && M(), d = m && MODE[S.cur].mech === 'ask' && E.q() && m.d[E.q().id]; if (!d?.peel) return PN; const t = m.ph === 'open' && S.timer, n = Math.max(d.pa || 0, t ? Math.floor(PN * Math.min(1, Math.max(0, t.secs - E.left() / 1000) / (t.secs * .85))) : 0); if (keep) d.pa = n; return Math.min(PN, n + (d.px || 0)) };
  E.peel = n => { const d = D(); if (d.peel) d.px = Math.min(PN, (d.px || 0) + n) };
  // team games: everyone watches the TV, teams say the answer out loud and the host taps who got it. Choices only show if the host switches them on
  E.say = id => MODE[id].cat === 'team' && !!MODE[id].howC && !E.cfg(id).choice;
  const sayNow = () => MODE[S.cur].cat === 'team' && !!MODE[S.cur].howC && !D().ch; E.sayNow = sayNow;
  E.unpick = () => { for (const id in S.M) if (MODE[id] && E.say(id)) for (const d of Object.values(S.M[id].d || {})) if (d.ch && !d.rev && !Object.keys(d.ans || d.a || {}).length) { delete d.ch; delete d.cc; delete d.o; delete d.sp } };
  // stuck? the host can put four options on the TV, and the question is then worth half. A second tap takes them away again
  const half = n => Math.round(n / 20) * 10; E.half = half;
  E.help = () => { const d = D(), m = M(); if (!['ask', 'ladder'].includes(MODE[S.cur].mech) || !sayNow() || d.rev || d.won?.length || !['open', 'closed'].includes(m.ph)) return false; if (d.help) { delete d.help; return true } const x = deal(E.q(), S.cur, true); if (!x) return false; d.help = x; return true };
  E.ladPts = () => { const d = D(), n = MODE[S.cur].stages[d.stage][1]; return d.help ? half(n) : n };
  E.got = op(w => { const m = M(), d = D(); if (MODE[S.cur].mech !== 'ask' || !['open', 'closed'].includes(m.ph)) return; d.mark = w ? {[w]: true} : {}; d.ans = {}; if (w) award(K(E.q().id), w, E.worth(E.q()), 'Correct answer'); d.rev = true; m.ph = 'reveal'; tstop() });
  E.kd = q => q && M()?.d[q.id]?.ch ? 'mc' : kind();
  E.cc = q => M()?.d[q.id]?.ch ? M().d[q.id].cc : q.c;
  E.opts = q => M()?.d[q.id]?.ch || MODE[S.cur].fixed || q.o || [];
  E.full = q => q.pts || E.cfg(S.cur).pts; E.worth = q => M()?.d?.[q.id]?.help ? half(E.full(q)) : E.full(q);
  E.open = () => { const m = M(), q = E.q(), d = D(), c = E.cfg(S.cur); if (MODE[S.cur].mech === 'cups') return cupOpen();
    if (['text', 'num'].includes(kind()) && !d.ch && !d.rev && !Object.keys(d.ans).length && !d.mark) { const x = deal(q); if (x) { Object.assign(d, x); d.o = x.ch.map(y => y[0]) } }
    if (kind() === 'mc' && !d.o) { const ids = E.opts(q).map(x => x[0]); d.o = MODE[S.cur].mix && c.shuf ? shuffle(ids) : ids }
    if (kind() === 'order' && !d.o) { do d.o = shuffle(q.items.map(x => x[0])); while (d.o.join() === q.ord.join()) }
    if (c.peel && picOf(q) && !d.peel && !d.rev && !Object.keys(d.ans).length) { const mid = i => [1, 2].includes(i / 6 | 0) && i % 6 > 0 && i % 6 < 5, k = shuffle([...Array(PN).keys()]).map((i, j) => [i, j + (mid(i) ? 11 : 0)]); d.peel = k.sort((a, b) => a[1] - b[1]).map(x => x[0]) } // edges tend to go first, the middle last
    if (E.speedy(S.cur) && !(MODE[S.cur].cat === 'team' && kind() === 'text' && !d.ch) && !d.sp && !d.rev && !Object.keys(d.ans).length) d.sp = {win: c.secs * 1000, runs: [], o: null};
    m.ph = 'open'; tset(c.secs); spRun(true) };
  E.close = () => { const m = M(); if (['open', 'look', 'play'].includes(m.ph)) { E.peelN(true); m.ph = 'closed'; tstop() } };
  E.setAns = (w, a, ms = null) => { const d = D(); if (a == null || a === '') delete d.ans[w]; else d.ans[w] = {a, ms, src: 'host'} };
  E.setHand = (k, n) => { D().hand[k] = Math.max(0, n | 0) };
  E.counts = (q, d) => Object.fromEntries(E.opts(q).map(([k]) => [k, (d.hand[k] || 0) + Object.values(d.ans).filter(x => x.a === k).length]));
  E.judge = (q, d, w) => { const j = judge1(q, d, w), x = d.ans[w]; if (j.v === 'yes' && d.sp && x?.el != null && judge1(q, {...d, mark: null}, w).v === 'yes') j.p += E.bonusAt(j.p, d.sp, x.el); return j };
  E.bonusAt = (p, s, el) => Math.round(p * Math.max(0, 1 - el / s.win) / 10) * 10;
  const judge1 = (q, d, w) => { const x = d.ans[w], c = E.cfg(S.cur), P = E.worth(q); if (d.mark?.[w] != null) return {p: d.mark[w] ? P : 0, v: d.mark[w] ? 'yes' : 'no'}; if (!x) return {p: 0, v: 'none'};
    if (MODE[S.cur].plural) { const n = E.counts(q, d), mx = Math.max(...Object.values(n)); return n[x.a] === mx && mx > 0 ? {p: P, v: 'yes'} : {p: 0, v: 'no'} }
    if (MODE[S.cur].cat === 'social') return {p: 0, v: 'poll'};
    if (E.kd(q) === 'mc') return x.a === E.cc(q) ? {p: P, v: 'yes'} : {p: 0, v: 'no'};
    if (kind() === 'num') { const df = Math.abs(x.a - q.c); return df > 2 ? {p: 0, v: 'no'} : {p: Math.round(P * (3 - df) / 3), v: df ? 'close' : 'yes'} }
    if (kind() === 'order') { const h = q.ord.filter((k, i) => x.a[i] === k).length; return h === q.ord.length ? {p: P, v: 'yes'} : h === 2 && q.ord.length === 4 && c.partial ? {p: P / 2, v: 'close'} : {p: 0, v: 'no'} }
    const v = match(x.a, [q.a, ...(q.al || [])]); return {p: v === 'yes' ? P : 0, v} };
  E.reveal = op(() => { const m = M(), q = E.q(), d = D(); if (MODE[S.cur].mech === 'cups') return cupReveal(); if (d.rev) { m.ph = 'reveal'; return } let ws = E.elig(S.cur).filter(w => d.ans[w] || d.mark?.[w]);
    if (MODE[S.cur].cat !== 'social' || MODE[S.cur].plural) { let r = ws.map(w => [w, E.judge(q, d, w)]).filter(x => x[1].p > 0); if (E.cfg(S.cur).first && r.length > 1) r = [r.sort((a, b) => (a[1].v === 'close') - (b[1].v === 'close') || (d.ans[a[0]]?.ms ?? 1e9) - (d.ans[b[0]]?.ms ?? 1e9))[0]]; r.forEach(([w, j]) => award(K(q.id), w, j.p, 'Correct answer')) }
    d.rev = true; m.ph = 'reveal'; tstop() });
  // the host marks a spoken answer right or wrong before the reveal
  E.mark = (w, v) => { const d = D(); d.mark ||= {}; if (v == null || d.mark[w] === v) delete d.mark[w]; else d.mark[w] = v };
  E.give = op((w, p, tag, r) => award(K(M().q[M().i], tag), w, p, r || 'Host award'));
  E.clue = () => { const d = D(); d.clue = !d.clue };
  /* votes from phones ------------------------------------------------------- */
  E.vote = () => { if (S.scr !== 'mode' || !S.cur) return null; const m = M(), md = MODE[S.cur], k = md.mech, L = E.left(), secs = L == null ? null : L / 1000, spokes = Object.fromEntries(S.teams.filter(t => t.spoke).map(t => [t.id, pl(t.spoke)?.pid]).filter(x => x[1])), paused = S.timer && !S.timer.run;
    const mk = (key, open, x) => ({key, open: open && !paused && S.set.phones !== false, secs, edit: !!S.set.edit, ...(x.by === 't' ? {spokes} : {}), ...x});
    if (['ask', 'ladder'].includes(k) && ['open', 'closed'].includes(m.ph) && sayNow()) return null;
    if (k === 'ask' && ['open', 'closed'].includes(m.ph)) { const q = E.q(), d = D(); return mk(K(q.id, 'v' + (d.att || 0)), m.ph === 'open', {kind: E.kd(q), by: md.by, ...(d.o ? {opts: d.o} : {}), ...(E.kd(q) === 'num' ? {top: 2100} : {})}) }
    if (k === 'cups' && ['open', 'closed'].includes(m.ph)) return mk(K(E.q().id, 'v' + (D().att || 0)), m.ph === 'open', {kind: 'cups', by: 't', len: E.q().pat.length});
    if (k === 'ladder' && ['open', 'closed'].includes(m.ph)) { const d = D(); return mk(K(E.q().id, `v${d.att || 0}s${d.stage}`), m.ph === 'open', {...(d.ch ? {kind: 'mc', opts: d.ch.map(x => x[0])} : {kind: 'text'}), by: 't', only: actT().filter(w => !d.lock[w] && !d.won.includes(w))}) }
    if (k === 'board' && m.ph === 'wager') return mk(K(m.f.id, 'w'), true, {kind: 'num', by: 't', secs: null, max: Object.fromEntries(actT().map(w => [w, E.maxWager(w)])), only: actT().filter(w => m.f.w[w] == null)});
    if (k === 'board' && m.ph === 'final') return mk(K(m.f.id, 'a'), !m.f.shut, {...(m.f.ch ? {kind: 'mc', opts: m.f.ch.map(x => x[0])} : {kind: 'text'}), by: 't'});
    if (k === 'climb' && m.r?.poll) return mk(K(m.r.qid, `${m.runs.length}aud`), m.r.poll === 'open', {kind: 'mc', by: 'p', opts: m.r.o.filter(x => !m.r.rem.includes(x)), only: actP().filter(w => w !== m.r.who).map(E.sv)});
    return null };
  E.syncVotes = (key, votes) => { const v = E.vote(); if (!v || v.key !== key) return false; const m = M(), k = MODE[S.cur].mech; let ch = false;
    for (const x of votes) { const w = fromSv(x.w); if (!E.who(w)) continue; const sp = k === 'ask' && D().sp, val = {a: x.a, ms: x.ms, src: 'phone', ...(sp?.o != null && x.ms != null ? {el: Math.round(spAt(sp, sp.o + x.ms))} : {})};
      const box = k === 'ladder' ? D().a : k === 'climb' ? m.r.av : k === 'board' ? (m.ph === 'wager' ? m.f.w : m.f.ans) : D().ans;
      if (k === 'board' && m.ph === 'wager') { if (box[w] == null) { box[w] = Math.min(x.a, E.maxWager(w)); ch = true } continue }
      if (!box[w] || (box[w].src === 'phone' && JSON.stringify(box[w].a) !== JSON.stringify(x.a))) { box[w] = val; ch = true } } return ch };
  /* T02 cups ---------------------------------------------------------------- */
  const cupSecs = q => E.cfg('T02').secs === 30 ? (q.pat.length >= 10 ? 45 : 30) : E.cfg('T02').secs;
  const cupOpen = () => { const m = M(), q = E.q(); if (m.ph === 'ready') { m.ph = 'look'; tset(q.look) } else if (['look', 'closed'].includes(m.ph)) { m.ph = 'open'; tset(cupSecs(q)) } };
  E.cupScore = (q, x) => { if (!x) return {n: 0, p: 0}; const n = typeof x.a === 'number' ? Math.min(x.a, q.pat.length) : [...q.pat].filter((c, i) => x.a[i] === c).length; return {n, p: E.cfg('T02').full ? (n === q.pat.length ? q.max : 0) : Math.floor(q.max * n / q.pat.length)} };
  const cupReveal = () => { const m = M(), q = E.q(), d = D(); if (!d.rev) actT().forEach(w => { const r = E.cupScore(q, d.ans[w]); if (r.p) award(K(q.id), w, r.p, `${r.n} of ${q.pat.length} cups`) }); d.rev = true; m.ph = 'reveal'; tstop() };
  E.cupNew = (len = 8) => { const m = M(); let pat; do pat = Array.from({length: len}, () => 'RGBYP'[rnd(5)]).join(''); while (new Set(pat).size < 3); const [lv, max, look] = len <= 6 ? ['Easy', 100, 10] : len <= 8 ? ['Medium', 200, 10] : len <= 10 ? ['Hard', 300, 15] : ['Expert', 500, 15]; const id = 'T02-R' + uid().slice(0, 6); m.extra.push({id, t: `${lv} (${len})`, look, max, pat}); m.q.splice(m.i + 1, 0, id) };
  /* I10 spelling bee -------------------------------------------------------- */
  const LV = ['easy', 'intermediate', 'hard', 'sudden'];
  E.beeStart = (ws, practice) => { const m = M(); if (ws.length < (practice ? 1 : 2)) return false; m.b = {start: [...ws], alive: [...ws], all: [...ws], out: [], miss: [], n: 0, round: practice ? 0 : 1, lv: 0, practice, words: m.b?.words || []}; m.ph = 'ready'; tstop(); return true };
  const draw = b => { const pool = E.pool('I10'); for (let k = 0; k < 4; k++) { const c = pool.filter(q => q.lv === LV[(b.lv + k) % 4] && !b.words.includes(q.id)); if (c.length) return c[rnd(c.length)].id } b.words = []; return pool.length ? pool[rnd(pool.length)].id : null };
  E.beeWord = () => { const m = M(), b = m.b; if (m.ph !== 'ready') return; const w = draw(b); if (!w) return; b.word = w; b.words.push(b.word); b.right = null; m.ph = 'spell'; tset(E.cfg('I10').secs) };
  E.beeSwap = () => { const m = M(), b = m.b; if (m.ph === 'spell') { const w = draw(b); if (!w) return; b.word = w; b.words.push(b.word); tset(E.cfg('I10').secs) } };
  E.beeJudge = ok => { const m = M(), b = m.b, w = b.start[b.n]; if (!['spell', 'judged'].includes(m.ph)) return; b.miss = b.miss.filter(x => x !== w); if (!ok) b.miss.push(w); b.right = ok; m.ph = 'judged'; tstop() };
  E.beeNext = op(() => { const m = M(), b = m.b; if (m.ph !== 'judged') return; b.word = null; b.right = null; b.n++; b.msg = '';
    while (b.n < b.start.length && !E.who(b.start[b.n])) { b.miss.push(b.start[b.n]); b.n++ }
    if (b.n >= b.start.length) { if (b.practice) { m.ph = 'pick'; m.b = {words: b.words}; return } let left = b.start.filter(w => !b.miss.includes(w)); if (!left.length) { left = b.start.filter(w => E.who(w)); b.msg = 'Everyone missed, so everyone from this round is back in.' } else b.out.push(...b.start.filter(w => b.miss.includes(w)));
      b.alive = left; if (left.length === 1 && b.start.length > 1) { b.champ = left[0]; award(K('champ'), left[0], E.cfg('I10').pts, 'Spelling champion'); m.ph = 'champ'; return } b.start = [...left]; b.miss = []; b.n = 0; b.round++; b.lv = Math.min(3, b.round - 1) }
    m.ph = 'ready' });
  /* T01 survey -------------------------------------------------------------- */
  const svInit = () => { const m = M(), n = S.teams.length, d = D(); m.ph = 'play'; tstop(); if (!d.act) Object.assign(d, {open: [], late: [], strikes: 0, st: 'play', act: S.teams[m.i % n]?.id, opp: S.teams[(m.i + 1) % n]?.id, msg: ''}) };
  E.svBank = () => { const d = D(); return sum(E.q().rows.filter(r => d.open.includes(r.id) && !d.late.includes(r.id)).map(r => r.p)) };
  E.svTeams = (a, b) => { const d = D(); if (a === b || d.st !== 'play') return false; d.act = a; d.opp = b; return true };
  const svWin = (t, why) => { const d = D(); d.st = 'done'; d.won = t; d.msg = `${tm(t).name} ${why} ${E.svBank()} points!`; award(K(E.q().id), 't:' + t, E.svBank(), 'Survey bank'); tstop() };
  E.svOpen = op(id => { const d = D(); if (d.open.includes(id)) return; d.open.push(id); d.msg = ''; if (d.st === 'done') return void d.late.push(id); if (d.st === 'steal') return svWin(d.opp, 'steals the bank for'); if (d.open.length === E.q().rows.length) svWin(d.act, 'clears the board for') });
  E.svMiss = op(() => { const d = D(); if (d.st === 'steal') return svWin(d.act, 'keeps the bank for'); if (d.st !== 'play') return; d.strikes++; if (d.strikes >= 3) { d.st = 'steal'; d.msg = `${tm(d.opp).name}, one chance to steal!` } });
  E.svUnstrike = () => { const d = D(); if (d.st !== 'done' && d.strikes) { d.strikes--; d.st = 'play'; d.msg = '' } };
  E.svRest = () => { const d = D(); E.q().rows.forEach(r => { if (!d.open.includes(r.id)) { d.open.push(r.id); d.late.push(r.id) } }) };
  /* T08 songs, T10 mysteries ------------------------------------------------ */
  const ladInit = () => { const m = M(), d = D(); tstop(); if (!d.lock) Object.assign(d, {stage: 0, lock: {}, a: {}, won: []}, deal(E.q())); if (d.rev) m.ph = 'reveal'; else if (S.cur === 'T10') { m.ph = 'open'; tset(E.cfg(S.cur).secs) } else m.ph = 'ready' };
  E.ladPlay = () => { M().ph = 'play'; tstop() }; E.ladGuess = () => { M().ph = 'open'; tset(E.cfg(S.cur).secs) };
  E.ladRight = op(w => { const d = D(), s = MODE[S.cur].stages[d.stage]; if (!d.won.includes(w)) d.won.push(w); delete d.lock[w]; award(K(E.q().id), w, E.ladPts(), 'Solved at ' + s[0].toLowerCase()); M().ph = 'closed'; tstop() });
  E.ladWrong = op(w => { const d = D(); d.won = d.won.filter(x => x !== w); award(K(E.q().id), w, 0); d.lock[w] = 1 });
  // marks every tapped answer at once
  E.ladTodo = () => { const d = D(); return d.ch ? Object.keys(d.a).filter(w => E.who(w) && !d.won.includes(w) && !d.lock[w]) : [] };
  E.ladCheck = op(() => { const d = D(), s = MODE[S.cur].stages[d.stage]; for (const w of E.ladTodo()) if (d.a[w].a === d.cc) { d.won.push(w); award(K(E.q().id), w, s[1], 'Solved at ' + s[0].toLowerCase()) } else d.lock[w] = 1; M().ph = 'closed'; tstop() });
  E.ladStage = () => { const d = D(), m = M(); if (d.stage + 1 >= MODE[S.cur].stages.length || d.won.length) return false; d.stage++; d.lock = {}; d.a = {}; if (S.cur === 'T10') { m.ph = 'open'; tset(E.cfg(S.cur).secs) } else { m.ph = 'ready'; tstop() } return true };
  E.ladArtist = op(w => award(K(E.q().id, 'artist'), w, E.given(K(E.q().id, 'artist'), w) ? 0 : 100, 'Named the artist'));
  E.ladReveal = () => { D().rev = true; M().ph = 'reveal'; tstop() };
  /* T09 gifts --------------------------------------------------------------- */
  const rot = () => { const m = M(), i = S.teams.findIndex(t => t.id === m.turn); m.turn = S.teams[(i + 1) % S.teams.length]?.id };
  E.turn = t => { M().turn = t };
  E.gPick = id => { const m = M(); if (m.ph !== 'pick' || m.used.includes(id)) return; m.sel = id; m.ph = 'ask'; tset(E.cfg('T09').secs) }; E.gCancel = () => { const m = M(); m.sel = null; m.ph = 'pick'; tstop() };
  E.gRight = op(() => { const m = M(); if (m.ph !== 'ask') return; award(K(m.sel), 't:' + m.turn, E.cfg('T09').pts, 'Named the gift'); m.used.push(m.sel); m.ph = 'shown'; tstop() });
  E.gWrong = () => { const m = M(); if (m.ph === 'ask') { m.ph = 'steal'; tstop() } };
  E.gSteal = op(w => { const m = M(); if (m.ph !== 'steal') return; if (w) award(K(m.sel), w, E.cfg('T09').pts, 'Stole the gift'); m.used.push(m.sel); m.ph = 'shown' });
  E.gBack = () => { const m = M(); m.sel = null; m.tb = null; if (m.ph === 'shown') rot(); m.ph = 'pick'; tstop() };
  E.gSing = op((w, id) => { const k = K(id, 'sing'); award(k, w, E.given(k, w) ? 0 : 50, 'Singing bonus') });
  E.gFinal = () => { const m = M(); m.sel = null; m.ph = 'fin'; tset(60) }; E.gFinalShow = () => { M().ph = 'finshow'; tstop() }; E.gFinalGive = op(w => award(K('final'), w, E.given(K('final'), w) ? 0 : 500, 'All twelve gifts'));
  E.TB = [['On the fifth day alone, how many gifts arrive if every earlier gift repeats?', '15'], ['How many gifts arrive on the twelfth day alone?', '78'], ['How many gifts arrive in total over all twelve days?', '364'], ['How many gold rings arrive across days 5 to 12?', '40'], ['How many turtle doves arrive across days 2 to 12?', '22']];
  E.gTb = i => { const m = M(); m.tb = {i, show: false}; m.ph = 'tb'; tstop() }; E.gTbShow = () => { M().tb.show = true };
  /* X01 board --------------------------------------------------------------- */
  E.bPick = id => { const m = M(); if (m.ph !== 'board' || m.used.includes(id)) return; m.sel = id; m.ph = 'ask'; tset(E.cfg('X01').secs) }; E.bCancel = () => { const m = M(); m.sel = null; m.ph = 'board'; tstop() };
  const bv = () => { const q = Q(M().sel); return q.val * (M().dbl.includes(q.id) ? 2 : 1) };
  E.bRight = op(() => { const m = M(); if (m.ph !== 'ask') return; award(K(m.sel), 't:' + m.turn, bv(), 'Correct answer'); m.used.push(m.sel); m.ph = 'shown'; tstop() });
  E.bWrong = op(() => { const m = M(); if (m.ph !== 'ask') return; if (E.cfg('X01').neg) award(K(m.sel), 't:' + m.turn, -bv(), 'Wrong answer'); m.ph = 'steal'; tstop() });
  E.bSteal = op((w, ok) => { const m = M(), q = Q(m.sel); if (m.ph !== 'steal') return; if (w) { if (ok) award(K(m.sel, 'st'), w, q.val, 'Steal'); else if (E.cfg('X01').neg) award(K(m.sel, 'st'), w, -q.val, 'Missed steal') } m.used.push(m.sel); m.ph = 'shown' });
  E.bBack = () => { const m = M(); if (m.ph === 'shown') rot(); m.sel = null; m.ph = 'board'; tstop() };
  E.maxWager = w => { const t = total(w, 'X01', M().run) - E.given(K(M().f?.id || '-'), w); return Math.max(0, t) };
  E.bFinal = id => { const m = M(); m.sel = null; m.f = {id, w: {}, ans: {}, ok: {}, ...deal(Q(id))}; m.ph = 'wager'; tstop(); actT().forEach(w => { if (!E.maxWager(w)) m.f.w[w] = 0 }) };
  E.bWager = (w, n) => { const f = M().f; if (n == null) delete f.w[w]; else f.w[w] = Math.max(0, Math.min(E.maxWager(w), Math.floor(n) || 0)) };
  E.bFAsk = () => { const m = M(); actT().forEach(w => { m.f.w[w] ??= 0 }); m.ph = 'final'; tset(30) };
  E.bFReveal = op(() => { const m = M(), q = Q(m.f.id); m.f.shut = true; m.ph = 'freveal'; tstop(); actT().forEach(w => { const a = m.f.ans[w]; if (a) bj(w, m.f.ch ? a.a === m.f.cc : match(a.a, [q.a, ...(q.al || [])]) === 'yes') }) });
  const bj = (w, ok) => { const f = M().f; f.ok[w] = ok; award(K(f.id), w, ok ? f.w[w] : -f.w[w], ok ? 'Won the wager' : 'Lost the wager') }; E.bFJudge = op(bj);
  /* X02 climb --------------------------------------------------------------- */
  E.banks = () => { const m = M(), used = m.runs.map(r => r.bank).concat(m.r ? [m.r.bank] : []); return ['A', 'B', 'C', 'D'].map(b => ({b, used: used.includes(b), ok: (bank.X02 || []).filter(q => q.bank === b).length === 10})) };
  const cq = (r = M().r) => bank.X02.find(q => q.bank === r.bank && q.lv === r.lv + 1); E.cq = cq;
  E.cStart = (who, b) => { const m = M(); m.r = {who, bank: b, lv: 0, done: 0, used: [], prize: 0}; m.ph = 'q'; cLoad() };
  const cLoad = () => { const r = M().r, q = cq(r); Object.assign(r, {qid: q.id, o: E.cfg('X02').shuf ? shuffle(q.o.map(x => x[0])) : q.o.map(x => x[0]), rem: [], pick: null, st: 'q', aud: null, poll: null, av: {}, hand: {}, msg: ''}); tset(E.cfg('X02').secs) };
  E.cPick = k => { const r = M().r; if (r.st === 'q' && !r.rem.includes(k)) r.pick = r.pick === k ? null : k }; E.cLock = () => { const r = M().r; if (r.pick && r.st === 'q') { r.st = 'lock'; r.msg = 'Locked in!'; r.poll = null; tstop() } }; E.cUnlock = () => { const r = M().r; if (r.st === 'lock') { r.st = 'q'; r.msg = '' } };
  const cOver = (prize, msg) => { const m = M(), r = m.r; r.prize = prize; r.msg = msg; r.st = 'over'; m.runs.push({who: r.who, bank: r.bank, prize, id: uid()}); tstop() };
  E.cReveal = () => { const r = M().r; if (r.st !== 'lock') return; r.ok = r.pick === cq().c; r.st = 'shown'; if (r.ok) { r.done = r.lv + 1; r.prize = LADDER[r.lv]; r.msg = `Correct! ${num(r.prize)} points${SAFE.includes(r.lv) ? ', and that’s a safe level' : ''}.` } else r.msg = 'Not this time.' };
  E.cNext = () => { const r = M().r; if (r.st !== 'shown') return; if (!r.ok) return cOver(LADDER[last(SAFE.filter(s => s < r.done))] || 0, 'What a climb!'); if (r.lv === 9) return cOver(LADDER[9], 'All the way to the top!'); r.lv++; cLoad() };
  E.cWalk = () => { const r = M().r; if (r.st === 'q') cOver(r.done ? LADDER[r.done - 1] : 0, 'Walked away with the points!') };
  E.cNar = () => { const r = M().r; if (r.used.includes('nar') || r.st !== 'q') return; r.used.push('nar'); r.rem = shuffle(r.o.filter(k => k !== cq().c)).slice(0, 2); if (r.rem.includes(r.pick)) r.pick = null };
  E.cAud = () => { const r = M().r; if (r.used.includes('aud') || r.st !== 'q') return; r.used.push('aud'); r.poll = 'open'; r.msg = 'Audience, vote now!'; tset(20) };
  E.cAudShow = () => { const r = M().r, n = Object.fromEntries(r.o.map(k => [k, (r.hand[k] || 0) + Object.values(r.av).filter(x => x.a === k).length])), t = sum(Object.values(n)); r.aud = Object.fromEntries(r.o.map(k => [k, t ? Math.round(n[k] / t * 100) : 0])); r.poll = null; r.msg = t ? 'The audience has spoken.' : 'No votes came in.'; tstop() };
  E.cHand = (k, n) => { M().r.hand[k] = Math.max(0, n | 0) };
  E.cAsk = () => { const r = M().r; if (r.used.includes('ask') || r.st !== 'q') return; r.used.push('ask'); r.msg = '20 seconds with a friend. Go!'; tset(20) };
  E.newRun = () => { const m = M(); m.r = null; m.b = null; m.ph = 'who'; tstop() };
  E.bonus = op((w, p) => award(K('bonus' + M().runs.length), w, Math.min(500, Math.max(0, p)), 'Bonus from ' + MODE[S.cur].t));
  /* X03 boxes --------------------------------------------------------------- */
  E.xStart = (who, perm) => { const m = M(), idx = Array.isArray(perm) && perm.length === 15 && new Set(perm).size === 15 ? perm : shuffle([...BOXES.keys()]); m.b = {who, vals: idx.map(i => BOXES[i]), mine: null, open: [], stage: 0, left: OFFERS[0][0], offer: null}; m.ph = 'pick' };
  const xLeft = b => b.vals.filter((_, i) => !b.open.includes(i));
  E.xOffer = b => { const v = xLeft(b); return Math.max(0, Math.min(Math.max(...v), Math.floor(sum(v) / v.length * OFFERS[b.stage][1] / 10) * 10)) };
  E.xPick = i => { const m = M(), b = m.b; if (m.ph === 'pick') { b.mine = i; m.ph = 'open' } else if (m.ph === 'open' && i !== b.mine && !b.open.includes(i)) { b.open.push(i); if (!--b.left) { b.offer = E.xOffer(b); m.ph = 'offer' } } };
  E.xOverride = n => { const m = M(), b = m.b; if (m.ph !== 'offer') return; const v = Math.max(0, Math.min(Math.max(...xLeft(b)), Math.floor(n) || 0)); S.log.push({at: now(), t: `Mystery Box offer changed from ${num(b.offer)} to ${num(v)}`}); b.offer = v };
  const xOver = (v, t, x) => { const m = M(), b = m.b; b.result = {v, t, x}; m.ph = 'over'; m.runs.push({who: b.who, prize: v, id: uid()}) };
  E.xAccept = () => { const m = M(), b = m.b; if (m.ph === 'offer') xOver(b.offer, 'Offer accepted', `Box ${b.mine + 1} was hiding ${num(b.vals[b.mine])}`) };
  E.xKeep = () => { const m = M(), b = m.b; if (m.ph !== 'offer') return; b.offer = null; if (b.stage < 4) { b.stage++; b.left = OFFERS[b.stage][0]; m.ph = 'open' } else if (E.cfg('X03').swap) m.ph = 'swap'; else E.xSwap(false) };
  E.xSwap = sw => { const m = M(), b = m.b, other = b.vals.findIndex((_, i) => i !== b.mine && !b.open.includes(i)); if (sw) { b.was = b.mine; b.mine = other } const o = sw ? b.was : other; xOver(b.vals[b.mine], sw ? 'Swapped and won' : 'Kept the box and won', `Box ${o + 1} was hiding ${num(b.vals[o])}`) };
  /* clock runs out ---------------------------------------------------------- */
  E.timeUp = () => { const m = S.cur && M(); if (!m || S.scr !== 'mode') return tstop(); const k = MODE[S.cur].mech; if (k === 'cups' && m.ph === 'look') return cupOpen(); if (['ask', 'cups', 'ladder'].includes(k)) { E.close(); return tstop() } if (k === 'climb' && m.r?.poll === 'open') { m.r.poll = 'shut'; m.r.msg = 'Voting is closed.'; return tstop() } if (k === 'board' && m.ph === 'final') m.f.shut = true; S.timer.run = false; S.timer.left = 0 };

  /* the public view --------------------------------------------------------- */
  const winp = (q, tags = ['']) => { const by = {}; live().filter(e => tags.some(t => e.key === K(q, t))).forEach(e => by[e.w] = (by[e.w] || 0) + e.p); return by };
  const winl = by => Object.entries(by).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([w, p]) => ({name: E.name(w), p, ...(w[0] === 't' ? {color: tm(w.slice(2))?.color} : {})}));
  const pts = by => Object.fromEntries(Object.entries(by).map(([w, p]) => [E.sv(w), p]));
  E.pub = () => { const L = E.left(), P = {scr: S.scr, event: S.name, code: S.code, online: S.set.phones !== false, join: o.join?.() || '', teams: S.teams.map(({id, name, color}) => ({id, name, color})), pick: S.set.pick, autoin: S.set.autoin, huge: S.set.huge, calm: S.set.calm, ...(S.timer ? {timer: {secs: S.timer.secs, left: Math.round(L), run: S.timer.run}} : {})};
    if (S.scr === 'lobby') P.players = S.players.filter(p => !p.left).map(p => ({name: p.name, ...(p.team ? {team: p.team} : {})}));
    else if (S.scr === 'hub') P.list = (S.plan?.length ? S.plan : MODES.map(m => m.id)).map(id => ({id, st: S.M[id]?.st || 'new'}));
    else if (S.scr === 'scores') { const k = S.show?.k, m = S.show?.m, tb = f => [['p', 'Individual'], ['t', 'Teams']].map(([w, t]) => ({t, rows: f(w).filter(r => r.p !== 0 || w === 't').slice(0, 10)}));
      if (k === 'mode' && m) { P.mode = m; P.title = MODE[m].t; P.tables = tb(w => E.table(w, m)).filter((t, i) => MODE[m].by === 'x' ? t.rows.length : i === (MODE[m].by === 't' ? 1 : 0)); if (MODE[m].cat === 'social' && !MODE[m].plural) { P.title = 'Thanks for voting!'; P.tables = tb(w => E.table(w)) } } else if (k === 'place') { P.title = 'Event points'; P.tables = tb(w => E.places(w)) } else { P.title = 'Leaderboard'; P.tables = tb(w => E.table(w)) } P.party = 's' + S.led.length }
    else if (S.scr === 'final') { const top = (k, t) => { const r = E.table(k).filter(x => x.p > 0 && x.rank === 1); return r.length ? [{t: r.length > 1 ? t + 's' : t, n: r.map(x => x.name), p: r[0].p}] : [] }; P.champs = [...top('p', 'Individual champion'), ...top('t', 'Team champion'), ...(S.awards || []).map(a => ({t: a.t, n: [a.n]}))]; P.party = 'f' }
    else if (S.scr === 'mode' && S.cur) { P.mode = S.cur; const m = M(), md = MODE[S.cur]; if (m.ph === 'rules' || (md.mech === 'bee' && m.ph === 'pick')) { P.scr = 'rules'; if (md.howC && E.cfg(S.cur).choice) P.tap = true; if (E.say(S.cur)) P.ask4 = true; if (E.wraps(S.cur)) P.wrap = true; if (E.speedy(S.cur)) P.speed = true } else Object.assign(P, V[md.mech](m, md)); const v = E.vote(); if (v) P.vote = {key: v.key, kind: v.kind, by: v.by, open: v.open, edit: v.edit, ...(v.len ? {len: v.len} : {}), ...(v.max ? {max: v.max} : {}), ...(v.only ? {only: v.only} : {}), ...(v.spokes ? {spokes: v.spokes} : {}), ...(md.mech === 'board' ? {label: m.ph === 'wager' ? 'Your team’s wager' : 'Your team’s answer'} : {})} }
    return P };
  const V = {
    ask: (m, md) => { const q = E.q(), d = D(), c = E.cfg(S.cur), P = {scr: 'ask', ph: m.ph, n: m.i + 1, total: m.q.length, kind: E.kd(q), label: S.cur === 'S01' ? 'Case' : 'Question', ...(q.sub ? {sub: q.sub} : {})}; if (m.ph === 'ready') return P;
      const pic = picOf(q); Object.assign(P, {t: q.t, ...(sayNow() && m.ph !== 'reveal' ? {say: true} : {}), got: Object.keys(d.ans).length, exp: E.elig(S.cur).filter(w => md.by === 't' || E.who(w).pid).length, ...(md.emoji ? {emoji: true} : {}), ...(pic ? {img: pic} : {}), ...(pic && d.peel && m.ph !== 'reveal' ? {peel: {o: d.peel, n: E.peelN(), more: d.px || 0}} : {}), ...(d.sp && m.ph === 'open' ? {speed: {p: E.worth(q), win: d.sp.win, at: Math.round(spAt(d.sp, now()))}} : {}), ...(q.fb && (!pic || d.clue || (md.cat === 'team' && c.clue)) ? {clue: q.fb} : {}), ...(d.help ? {pts: E.worth(q)} : q.pts && q.pts !== md.pts ? {pts: q.pts} : {})}); if (d.help && m.ph !== 'reveal') { P.help = true; P.opts = d.help.ch }
      if (E.kd(q) === 'mc') { const L = Object.fromEntries(E.opts(q)); P.opts = (d.o || Object.keys(L)).map(k => [k, L[k]]) } if (md.kind === 'order') { const L = Object.fromEntries(q.items); P.items = d.o.map(k => [k, L[k]]) }
      if (m.ph === 'reveal') { const by = winp(q.id, ['', 'b', 'sing']), scored = md.cat !== 'social' || md.plural; if (pic && q.img.cr) P.credit = q.img.cr;
        const r = P.res = {counts: E.kd(q) === 'mc' ? E.counts(q, d) : {}, ok: E.kd(q) === 'mc' && E.cc(q) ? [E.cc(q)] : [], ...(scored ? {win: winl(by), pts: pts(by)} : {}), ...(q.x ? {x: q.x} : {})};
        if (md.kind === 'text') { if (!d.ch) r.a = q.a; if (q.bonus) r.bonus = `${q.bonus.label}: ${q.bonus.a}` } if (md.kind === 'num' && !d.ch) r.a = String(q.c); if (md.kind === 'order') { const L = Object.fromEntries(q.items); r.order = q.ord.map(k => [k, L[k]]) } if (r.win?.length) P.party = q.id } return P },
    cups: m => { const q = E.q(), d = D(), P = {scr: 'cups', ph: m.ph, n: m.i + 1, total: m.q.length, label: 'Row', lvl: q.t.replace(/ \(.*/, ''), max: q.max, len: q.pat.length, relay: !!E.cfg('T02').relay, got: Object.keys(d.ans).length, exp: S.teams.length}; if (m.ph === 'look' || m.ph === 'reveal') P.pat = q.pat; if (m.ph === 'reveal') { P.res = S.teams.map(t => { const x = d.ans['t:' + t.id], r = E.cupScore(q, x); return {t: t.id, n: r.n, p: E.given(K(q.id), 't:' + t.id), ...(typeof x?.a === 'string' ? {a: x.a} : {})} }); P.party = q.id } return P },
    bee: m => { const b = m.b, w = b.start[b.n], P = {scr: 'bee', round: b.practice ? 'Practice round' : m.ph === 'champ' ? 'Last one standing' : `Round ${b.round}${b.lv === 3 ? ': sudden death' : ''}`, roster: b.all.map(x => ({name: E.name(x), ...(b.out.includes(x) || (b.miss.includes(x) && !b.practice) ? {out: true} : {}), ...(x === w && m.ph !== 'champ' ? {now: true} : {})}))}; if (m.ph === 'champ') { P.champ = E.name(b.champ); P.party = 'bee' } else { P.who = E.name(w); if (m.ph === 'judged') { P.word = Q(b.word).t; P.right = !!b.right } } return P },
    survey: m => { const q = E.q(), d = D(); return {scr: 'survey', n: m.i + 1, total: m.q.length, label: 'Board', t: q.t, rows: q.rows.map(r => d.open.includes(r.id) ? {a: r.a, p: r.p, ...(d.late.includes(r.id) ? {late: true} : {})} : null), strikes: d.strikes, bank: E.svBank(), act: d.act, opp: d.opp, turn: d.st === 'steal' ? d.opp : d.st === 'done' ? d.won : d.act, msg: d.msg, ...(d.st === 'done' ? {party: q.id} : {})} },
    ladder: (m, md) => { const q = E.q(), d = D(), P = {scr: 'ladder', ph: m.ph, n: m.i + 1, total: m.q.length, label: S.cur === 'T08' ? 'Song' : 'Mystery', stages: d.help ? md.stages.map(([t, n]) => [t, half(n)]) : md.stages, stage: d.stage, playing: m.ph === 'play', locked: Object.keys(d.lock).map(w => w.slice(2)), got: Object.keys(d.a).length, exp: S.teams.length, ...(sayNow() && !d.rev ? {say: true} : {})}; if (d.ch && !d.rev && (d.stage || ['open', 'closed'].includes(m.ph))) P.opts = d.ch; if (d.help && !d.rev && (d.stage || ['open', 'closed'].includes(m.ph))) { P.opts = d.help.ch; P.help = true } if (q.clues) P.clues = q.clues.slice(0, d.rev ? 3 : d.stage + 1); if (d.rev) { P.ans = q.a; if (q.artist) P.artist = q.artist; const by = winp(q.id, ['', 'artist']); P.res = {win: winl(by), pts: pts(by)}; if (P.res.win.length) P.party = q.id } return P },
    gifts: m => { const P = {scr: 'gifts'}; if (m.ph === 'tb') { const [t, a] = E.TB[m.tb.i]; P.tb = {t, ...(m.tb.show ? {a} : {})}; return P } if (m.ph === 'fin' || m.ph === 'finshow') { P.fin = m.ph === 'finshow' ? {list: bank.T09.map(q => q.a)} : {}; if (m.ph === 'finshow') { P.res = {win: winl(winp('final'))}; if (P.res.win.length) P.party = 'fin' } return P }
      const all = bank.T09; P.tiles = all.map(q => ({st: m.used.includes(q.id) ? 'open' + (m.sel === q.id ? ' sel' : ' past') : m.sel === q.id ? 'sel' : m.q.includes(q.id) ? '' : 'past', ...(m.used.includes(q.id) ? {a: q.a} : {})})); const day = m.sel && Q(m.sel).day; P.turn = m.ph === 'steal' ? null : m.turn; P.msg = {pick: m.used.length >= m.q.length ? 'Every gift is open!' : 'choose a day', ask: `what is the gift for day ${day}?`, steal: `Day ${day}: who can steal it?`, shown: ''}[m.ph]; if (m.ph === 'shown') { P.turn = null; const by = winp(m.sel, ['', 'sing']); P.res = {win: winl(by), pts: pts(by)}; if (P.res.win.length) P.party = m.sel } return P },
    board: m => { const P = {scr: 'board', turn: m.turn}, all = bank.X01.filter(q => !q.final); if (m.f && ['wager', 'final', 'freveal'].includes(m.ph)) { const q = Q(m.f.id), show = m.ph === 'freveal'; P.f = {ph: m.ph, cat: q.cat, ...(m.ph !== 'wager' ? {t: q.t} : {}), ...(show ? {a: q.a, x: q.x || ''} : {}), teams: S.teams.map(t => { const w = 't:' + t.id; return {id: t.id, in: m.ph === 'wager' ? m.f.w[w] != null : !!m.f.ans[w], ...(show ? {w: m.f.w[w] ?? 0, tot: total(w, 'X01', m.run)} : {}), ...(show && m.f.ok[w] != null ? {ok: m.f.ok[w]} : {})} })}; if (show) P.party = 'final'; if (m.ph === 'final' && m.f.ch) P.opts = m.f.ch; return P }
      if (m.sel) { const q = Q(m.sel), dbl = m.dbl.includes(q.id); P.sel = {cat: q.cat, val: q.val, t: q.t, turn: m.turn, ...(dbl ? {dbl: true} : {}), msg: m.ph === 'steal' ? 'missed. Who can steal it?' : 'talk it over, then answer'}; if (m.ph === 'shown') { P.sel.a = q.a; const by = winp(q.id, ['', 'st']); P.res = {win: winl(by), pts: pts(by)}; if (P.res.win.length) P.party = q.id } return P }
      P.cats = [...new Set(all.map(q => q.cat))]; P.vals = [...new Set(all.map(q => q.val))].sort((a, b) => a - b); P.used = all.filter(q => m.used.includes(q.id) || !m.q.includes(q.id)).map(q => P.cats.indexOf(q.cat) + ':' + q.val); return P },
    climb: m => { const r = m.r, P = {scr: 'climb', ladder: LADDER, safe: SAFE, used: r?.used || [], done: r?.done || 0, who: r ? E.name(r.who) : '', ph: r?.st || 'who', msg: r?.msg || ''}; if (!r) return P; if (r.st === 'over') { P.prize = r.prize; P.party = 'c' + m.runs.length; return P } const q = cq(), L = Object.fromEntries(q.o); Object.assign(P, {lv: r.lv, t: q.t, opts: r.o.map(k => [k, r.rem.includes(k) ? null : L[k]]), pick: r.pick || '', poll: r.poll === 'open', got: Object.keys(r.av).length, exp: actP().filter(w => w !== r.who && E.who(w).pid).length, ...(r.aud ? {aud: r.aud} : {})}); if (r.st === 'shown') { P.right = q.c; if (r.ok) P.party = r.qid } return P },
    boxes: m => { const b = m.b, P = {scr: 'boxes', who: b ? E.name(b.who) : 'Who’s playing?', vals: BOXES.map(v => ({v, ...(b && b.open.some(i => b.vals[i] === v) ? {g: true} : {})})), boxes: Array.from({length: 15}, (_, i) => ({st: '', ...(b?.mine === i ? {st: 'mine'} : {}), ...(b && (b.open.includes(i) || m.ph === 'over') ? {st: b.mine === i ? 'mine' : 'open', v: b.vals[i]} : {})})), msg: !b ? '' : {pick: 'Choose a box to keep', open: `Open ${b.left} more ${b.left === 1 ? 'box' : 'boxes'}`, offer: 'Take the offer, or keep playing?', swap: 'Two boxes left. Keep yours, or swap?', over: ''}[m.ph]}; if (b?.offer != null && m.ph === 'offer') P.offer = b.offer; if (m.ph === 'over') { P.result = b.result; P.party = 'x' + m.runs.length } return P }
  };
  return E;
}
