import {$, api, esc, num, load, save, toast, hydrate, wrapped, peel, worthNow, NetError, confetti} from './common.js';
import {MODE, CUPS, rulesOf} from './modes.js';
import {clock} from './view.js';
const app = $('app'), LET = 'ABCDEF', tabKey = 'xms-me'; let me = load(tabKey, null), P = null, V = null, ver = -1, sig = '', at = 0, draft = {}, busy = false, fails = 0, done = '', run = 0;
const badge = i => `<span class="bdg b${i % 6}">${LET[i]}</span>`, team = id => P?.teams?.find(t => t.id === id);

/* join -------------------------------------------------------------------- */
function join(msg = '') {
  run++; P = V = null; sig = ''; const q = new URLSearchParams(location.search).get('c') || me?.code || '';
  app.innerHTML = `<h1>Christmas Showdown</h1><p class="sub">Join the games from your phone. The code is on the TV.</p>${msg ? `<div class="sayb no"><b>${esc(msg)}</b></div>` : ''}
  <form class="f" id="jf"><label for="room">Room code</label><input id="room" inputmode="numeric" autocomplete="off" maxlength="7" required value="${esc(q)}" placeholder="123456"><label for="nick">Your nickname</label><input id="nick" autocomplete="nickname" maxlength="24" required value="${esc(me?.name || '')}" placeholder="Shown on the TV"><p style="margin-top:18px"><button class="btn">Join the party</button></p></form>
  <p class="sub">Running the party? <a href="host.html" style="color:var(--gold);font-weight:600">Host an event</a></p>`;
  $('jf').onsubmit = async e => { e.preventDefault(); if (busy) return; busy = true; const b = e.target.querySelector('button'); b.disabled = true; const name = $('nick').value.trim(), code = $('room').value.replace(/\D/g, '');
    try { const r = await api('xms_join', {p_code: code, p_name: name}); me = {code: r.code, token: r.token, name}; save(tabKey, me); if (r.back) toast('Welcome back! Your score is still here.', false); start() } catch (x) { toast(x.message) } busy = false; b.disabled = false };
}
function start() { ver = -1; sig = ''; fails = 0; app.innerHTML = '<h1>Joining…</h1>'; poll(++run) }
async function poll(id) {
  if (id !== run) return; let wait = document.hidden ? 4000 : 1000;
  try { const v = await api('xms_view', {p_code: me.code, p_token: me.token, p_ver: ver}); if (id !== run) return; fails = 0; $('net')?.remove(); at = performance.now(); ver = v.ver; if (v.pub) P = v.pub; V = v; draw() }
  catch (e) { if (id !== run) return; if (e instanceof NetError) { wait = 2500; if (++fails > 1 && !$('net')) { const n = document.createElement('div'); n.id = 'net'; n.textContent = 'Reconnecting… your place is saved'; document.body.append(n) } } else { $('net')?.remove(); return join(e.message) } }
  setTimeout(() => poll(id), wait);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && P) poll(++run) });
const left = () => V?.left == null ? null : Math.max(0, V.left - (performance.now() - at));

/* play -------------------------------------------------------------------- */
const say = (b, s = '', c = '') => `<div class="sayb ${c}" role="status"><b>${b}</b>${s}</div>`;
const label = a => { const v = P.vote; if (a == null) return ''; if (v.kind === 'mc') return P.opts?.find(o => o[0] === a)?.[1] || ''; if (v.kind === 'cups') return ''; if (v.kind === 'order') return a.map(k => P.items.find(x => x[0] === k)?.[1]).join(', '); return num0(a) };
const num0 = a => typeof a === 'number' && P.scr === 'board' ? num(a) : String(a);
const mine = () => P.vote?.by === 't' ? 't:' + V.me.team : 'p:' + V.me.id;
function controls() {
  const v = P.vote, k = v.key, m = V.mine, who = mine();
  if (!V.me.active) return say('You’re on the sidelines', 'Your host will bring you in soon.');
  if (v.by === 't' && !V.me.team) return say('Pick a team to answer', 'Choose your team below.');
  if (v.only && !v.only.includes(who)) return say(v.by === 't' ? 'Your team is waiting' : 'You’re sitting this one out', 'Watch the TV.');
  if (v.by === 't' && v.spokes?.[V.me.team] && v.spokes[V.me.team] !== V.me.id) return m != null ? say('Your team has answered', esc(label(m))) : say('Help your spokesperson', 'One person answers for your team this time.');
  if (m != null && (!v.edit || !V.open)) return say(v.by === 't' ? 'Your team’s answer is in' : 'Your answer is in', esc(label(m)) + (v.kind === 'cups' ? cupRow(m) : ''));
  if (!V.open) return say('Answers are closed', 'Watch the TV for the answer.');
  const team1 = v.by === 't' ? '<p class="sub">One answer per team. Agree before you send it.</p>' : '';
  if (draft.k !== k) draft = {k, a: v.kind === 'order' ? P.items.map(x => x[0]) : m ?? ''};
  if (v.kind === 'mc') return `${v.by === 't' && m == null ? '<p class="sub">Agree first, then one of you taps.</p>' : ''}<div class="vo ${P.clue || P.peel ? 'two' : ''}">${P.opts.map(([id, t], i) => t == null ? '' : `<button data-v="${esc(id)}" class="${m === id ? 'on' : ''}">${badge(i)}<span>${esc(t)}</span></button>`).join('')}</div>${m != null ? '<p class="sub">You can change your answer until time runs out.</p>' : ''}`;
  const send = `<button class="btn" data-send>${m != null ? 'Change answer' : 'Lock it in'}</button>`;
  if (v.kind === 'order') return `<ol class="ordr">${draft.a.map((id, i) => `<li><span>${i + 1}. ${esc(P.items.find(x => x[0] === id)?.[1])}</span><button data-mv="${i},-1" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button data-mv="${i},1" ${i < draft.a.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></li>`).join('')}</ol>${send}`;
  if (v.kind === 'cups') return `${cupRow(draft.a, v.len)}<div class="pal">${Object.entries(CUPS).map(([c, [n, j]]) => `<button data-cup="${c}" aria-label="${n}"><span class="cup cu${c}"><b>${j}</b><i>${n}</i></span></button>`).join('')}</div><button class="btn alt" data-cup="">Remove the last cup</button>${team1}<button class="btn" data-send ${draft.a.length === v.len ? '' : 'disabled'}>Lock it in</button>`;
  const max = v.max?.[who];
  return `${v.label ? `<h2>${esc(v.label)}</h2>` : ''}<input class="ans-in" id="ans" ${v.kind === 'num' ? `inputmode="numeric" maxlength="${max != null ? 7 : 4}" placeholder="${max != null ? '0 to ' + num(max) : 'Year, like 1999'}"` : 'maxlength="160" placeholder="Type your answer" autocapitalize="off" autocomplete="off" spellcheck="false"'} aria-label="Your answer" value="${esc(draft.a)}">${max > 0 ? `<div class="vo wq">${[...new Set([0, Math.floor(max / 2), max])].map(n => `<button data-w="${n}">${n === max ? 'All ' : ''}${num(n)}</button>`).join('')}</div>` : ''}${team1}${send}`;
}
const cupRow = (s, n = s.length) => `<div class="cups">${Array.from({length: n}, (_, i) => s[i] ? `<span class="cup cu${s[i]}"><b>${CUPS[s[i]][1]}</b><i>${CUPS[s[i]][0]}</i></span>` : `<span class="cup" style="--cc:#17402f"><b>${i + 1}</b></span>`).join('')}</div>`;
const teams = () => !P.pick || !P.teams.length ? '' : `<details ${V.me.team ? '' : 'open'} data-t><summary>${V.me.team ? 'Change team' : 'Pick your team'}</summary><div class="vo teamp" style="margin-top:12px">${P.teams.map(t => `<button data-team="${t.id}" class="${V.me.team === t.id ? 'on' : ''}"><i style="--tc:${esc(t.color)}"></i>${esc(t.name)}</button>`).join('')}</div></details>`;
function result() {
  const r = P.res, p = r?.pts?.[mine2()]; if (!r) return ''; const right = P.kind === 'mc' ? (r.ok || []).map(k => P.opts.find(o => o[0] === k)?.[1]).join('') : r.a || '';
  const c = right ? `The answer: ${esc(right)}` : r.order ? 'The right order is on the TV.' : '';
  if (!r.win) return say('Look at the TV!', 'See how the room voted.');
  return p > 0 ? say(`+${num(p)} points!`, c, 'yes') : p < 0 ? say(`${num(p)} points`, c, 'no') : say(r.win.length ? 'No points this time' : 'Nobody got that one', c);
}
const mine2 = () => (MODE[P.mode]?.by === 't' ? 't:' + V.me.team : 'p:' + V.me.id);
function body() {
  const m = P.mode && MODE[P.mode], s = P.scr, h = m ? `<p class="kick">${m.ic} ${esc(m.t)}${P.speed?.win && V.mine == null ? '<b id="spd"></b>' : ''}</p>` : '';
  if (s === 'lobby') return `<h1>You’re in!</h1><p class="sub">Watch the TV. The games start soon.</p>${teams()}`;
  if (s === 'hub') return `<h1>Next game coming up</h1><p class="sub">The host is choosing.</p>${teams()}`;
  if (s === 'rules') return `${h}<h1>${esc(m.t)}</h1><ul class="sub">${rulesOf(m, P.tap, P.wrap, P.speed, P.ask4).map(x => `<li style="margin-bottom:10px">${esc(x)}</li>`).join('')}</ul>${m.by === 't' ? teams() : ''}`;
  if (s === 'scores' || s === 'final') { const f = P.tables?.flatMap(t => t.rows) || [], mineR = f.find(r => r.name === V.me.name), t = f.find(r => r.name === team(V.me.team)?.name); return `<h1>${s === 'final' ? 'That’s the show!' : esc(P.title)}</h1>${mineR ? say(`${num(mineR.p)} points`, mineR.none ? 'No points yet' : `You’re ${mineR.tie ? 'tied for ' : ''}number ${mineR.rank}`) : ''}${t ? say(`${esc(t.name)}: ${num(t.p)}`, t.none ? 'No points yet' : `${t.tie ? 'Tied for number' : 'Number'} ${t.rank}`) : ''}<p class="sub">${s === 'final' ? 'Merry Christmas!' : 'The full board is on the TV.'}</p>` }
  if (P.online === false) return h + say('Play out loud', 'Phones are off right now. Watch the TV and tell the host your answer.');
  if (P.say) return h + say('Look at the TV!', 'Talk it over with your team, then say your answer out loud.') + (V.me.team ? '' : teams());
  const q = P.t && s !== 'survey' ? `${P.sub ? `<p class="kick">${esc(P.sub)}</p>` : ''}${MODE[P.mode]?.emoji ? `<p class="emo2">${esc(P.t)}</p>` : `<h2>${esc(P.t)}</h2>`}${P.clue ? `<p class="clue">${esc(P.clue)}</p>` : ''}` : '';
  if (P.vote) return h + (P.img ? `<figure class="pic">${P.peel ? wrapped(P.img) : `<img data-ref="${esc(P.img)}" alt="Picture clue">`}</figure>` : '') + (P.f?.t ? `<h2>${esc(P.f.t)}</h2>` : '') + q + `<div class="clock" id="clock"></div>` + controls() + (P.vote.by === 't' && !V.me.team ? teams() : '');
  if (s === 'ask' && P.ph === 'reveal') return h + q + result() + (P.res.x ? `<p class="note">${esc(P.res.x)}</p>` : '');
  if (s === 'ask' || (s === 'cups' && P.ph === 'ready')) return `${h}<h1>Get ready…</h1><p class="sub">${s === 'cups' ? 'Eyes on the TV! The cups only show for a few seconds.' : 'The next question is coming.'}</p>${m.by === 't' && !V.me.team ? teams() : ''}`;
  if (s === 'cups') { if (P.ph === 'look') return `${h}<h1>Look at the TV!</h1><p class="sub">Memorize the cups, left to right.</p>`; const r = P.res?.find(x => x.t === V.me.team); return h + (r ? say(`${r.n} of ${P.len} cups`, `+${num(r.p)} points`, r.p ? 'yes' : '') : say('Look at the TV!')) }
  if (P.res) return h + result();
  if (s === 'survey') return `${h}<h2>${esc(P.t)}</h2>${say(P.turn === V.me.team ? 'Your team is up!' : 'Watch the board', P.turn === V.me.team ? 'Say your answer out loud.' : 'Listen in. You may get to steal.')}`;
  if (s === 'gifts' || s === 'board') { const t = P.sel?.turn || P.turn; return `${h}${P.sel ? `<h2>${esc(P.sel.t)}</h2>` : ''}${t === V.me.team && V.me.team ? say('Your team is up!', 'Talk it over and answer out loud.') : say('Watch the TV', 'Be ready to steal.')}` }
  if (s === 'climb') return `${h}${q}${say('Watch the climb', P.who ? 'You may be asked to help.' : '')}`;
  return `${h}${say('Eyes on the TV!')}`;
}
function draw() {
  if (!P || !V.me) return; const k = P.vote?.key || '', s = JSON.stringify([V.ver, V.open, V.mine, V.me, k === draft.k ? draft.a : 0].map((x, i) => i === 4 && ['text', 'num'].includes(P.vote?.kind) ? 0 : x)); if (s === sig) return; sig = s;
  const foc = document.activeElement?.id === 'ans', open = app.querySelector('details[data-t]')?.open, cur = foc ? $('ans').selectionStart : 0;
  app.innerHTML = `<div class="bar">${V.me.team && team(V.me.team) ? `<span class="tchip" style="--tc:${esc(team(V.me.team).color)}">${esc(team(V.me.team).name)}</span>` : ''}<b>${esc(V.me.name)}</b><button data-leave>Leave</button></div>${body()}`; hydrate(app); peel(app, P, V.open ? left() : null); worthNow($('spd'), P, V.open ? left() : null);
  const d = app.querySelector('details[data-t]'); if (d && open) d.open = true; if (foc && $('ans')) { $('ans').focus(); try { $('ans').setSelectionRange(cur, cur) } catch {} }
  const p = P.res?.pts?.[mine2()], c = P.mode + P.n + P.party; if (P.party && p > 0 && done !== c) { done = c; confetti(50) }
}
const redraw = () => { sig = ''; draw() };
async function vote(a) {
  if (busy) return; busy = true; const k = P.vote.key, was = V.mine; V.mine = a; redraw();
  try { await api('xms_vote', {p_code: me.code, p_token: me.token, p_key: k, p_answer: a}); navigator.vibrate?.(30) } catch (e) { if (P.vote?.key === k) V.mine = was; redraw(); toast(e.message) } busy = false;
}
function send(auto) { const v = P.vote; let a = draft.a; if (v.kind === 'num') { a = String(a).replace(/\D/g, ''); if (a === '') return auto || toast('Enter a number.'); a = +a } else if (v.kind === 'text') { a = a.trim(); if (!a) return auto || toast('Type an answer first.') } else if (v.kind === 'cups' && a.length !== v.len) return; vote(a) }
app.addEventListener('input', e => { if (e.target.id === 'ans') draft.a = e.target.value });
app.addEventListener('keydown', e => { if (e.target.id === 'ans' && e.key === 'Enter') send() });
app.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !P) return; const d = b.dataset;
  if (d.v != null) vote(d.v); else if (d.w != null) { draft.a = d.w; redraw() } else if ('send' in d) send();
  else if (d.mv) { const [i, n] = d.mv.split(',').map(Number), a = draft.a; [a[i], a[i + n]] = [a[i + n], a[i]]; draft.a = [...a]; draft.touched = true; redraw() }
  else if (d.cup != null) { draft.a = d.cup ? (draft.a.length < P.vote.len ? draft.a + d.cup : draft.a) : draft.a.slice(0, -1); redraw() }
  else if (d.team) { try { await api('xms_team', {p_code: me.code, p_token: me.token, p_team: d.team}); V.me.team = d.team; redraw() } catch (x) { toast(x.message) } }
  else if ('leave' in d) { if (d.sure) { run++; try { await api('xms_leave', {p_code: me.code, p_token: me.token}) } catch {} me = {name: me.name}; save(tabKey, me); join() } else { d.sure = 1; b.textContent = 'Tap again to leave'; setTimeout(() => { if (b.isConnected) { delete d.sure; b.textContent = 'Leave' } }, 3500) } }
});
// send what someone has typed if time is about to run out
let autok = ''; setInterval(() => { if (!P?.vote || !V?.me) return; const l = left(); if (P.peel) peel(app, P, V.open ? l : null); if (P.speed) worthNow($('spd'), P, V.open ? l : null); clock($('clock'), V.open ? l : null, Math.max(P.timer?.secs || 0, 1), false); if (V.open && l != null && l < 500 && V.mine == null && autok !== P.vote.key && draft.k === P.vote.key && (['text', 'num', 'cups'].includes(P.vote.kind) || draft.touched)) { autok = P.vote.key; if (app.querySelector('[data-send]')) send(true) } }, 150);
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
const qc = new URLSearchParams(location.search).get('c'); if (me?.token && (!qc || qc === me.code)) start(); else join();
