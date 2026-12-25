// Renders the public view (what the TV shows). It only ever receives what the host has published.
import {esc, num, pl} from './common.js';
import {MODE, CATS, CUPS} from './modes.js';
export const LET = 'ABCDEF';
const badge = i => `<span class="bdg b${i % 6}">${LET[i]}</span>`;
const team = (P, id) => P.teams.find(t => t.id === id) || {name: '', color: '#888'};
export const chipT = (P, id, x = '') => { const t = team(P, id); return `<span class="tchip" style="--tc:${esc(t.color)}">${esc(t.name)}${x}</span>` };
const pic = (ref, credit) => ref ? `<figure class="pic"><img data-ref="${esc(ref)}" alt="Picture clue">${credit ? `<figcaption>${esc(credit)}</figcaption>` : ''}</figure>` : '';
const cup = (c, i) => { const [n, k] = CUPS[c]; return `<span class="cup cu${c}" role="img" aria-label="${i + 1}: ${n}"><b>${k}</b><i>${n}</i></span>` };
export const cups = (s, cls = '') => `<div class="cups ${cls}" style="--n:${s.length}">${[...s].map(cup).join('')}</div>`;

export function head(P) {
  const m = P.mode && MODE[P.mode];
  return `<header class="top"><div class="tt">${m ? `<b>${esc(m.t)}</b>${P.total ? `<span>${esc(P.label || 'Question')} ${P.n} of ${P.total}</span>` : ''}` : `<b>${esc(P.event)}</b>`}</div><div class="clock" id="clock" role="timer" aria-live="off"></div>${P.online ? `<div class="jc"><span>Join</span><b>${esc(P.code)}</b></div>` : ''}</header>`;
}

function options(P) {
  const r = P.res, tot = r ? Object.values(r.counts).reduce((a, b) => a + b, 0) : 0, max = r ? Math.max(0, ...Object.values(r.counts)) : 0, poll = r && !r.ok.length;
  return `<div class="opts n${P.opts.length} ${P.opts.some(o => o[1].length > 34) ? 'long' : ''}">${P.opts.map(([id, t], i) => {
    const n = r ? r.counts[id] || 0 : 0, pct = tot ? Math.round(n / tot * 100) : 0, ok = r && (r.ok.includes(id) || (poll && n === max && max > 0));
    return `<div class="opt ${r ? (ok ? 'ok' : 'dim') : ''}"><span class="fill" style="width:${r ? pct : 0}%"></span>${badge(i)}<span class="ot">${esc(t)}${r && r.ok.includes(id) ? ' <em>✓ Correct</em>' : ''}</span>${r && tot ? `<span class="pc"><b>${pct}%</b>${pl(n, "vote")}</span>` : ''}</div>`;
  }).join('')}</div>`;
}
function winners(P) {
  const w = P.res?.win; if (!w) return '';
  if (!w.length) return `<p class="who">Nobody scored on this one.</p>`;
  return `<p class="who">${w.slice(0, 12).map(x => `<span class="wchip" ${x.color ? `style="--tc:${esc(x.color)}"` : ''}>${esc(x.name)} <b>+${num(x.p)}</b></span>`).join('')}${w.length > 12 ? `<span class="wchip">and ${w.length - 12} more</span>` : ''}</p>`;
}
const answered = P => P.online && P.ph === 'open' ? `<p class="cnt" id="cnt"></p>` : '';

const V = {
  wait: () => `<section class="mid"><h1 class="big">Christmas Showdown</h1><p class="sub">Waiting for the host…</p></section>`,
  lobby: P => `<section class="lob"><div><h1 class="big">${esc(P.event)}</h1>${P.online ? `<p class="sub">Scan the code, or go to<br><b>${esc(P.join.replace(/^https?:\/\//, '').replace(/\?.*/, ''))}</b></p><div class="code">${esc(P.code.slice(0, 3))} ${esc(P.code.slice(3))}</div>` : `<p class="sub">Find a seat. We’re about to start!</p>`}</div>${P.online ? `<div class="qr" id="qr" data-t="${esc(P.join)}" role="img" aria-label="QR code to join"></div>` : ''}
    <div class="crowd">${P.players.length ? P.players.map(p => `<span class="wchip" ${p.team ? `style="--tc:${esc(team(P, p.team).color)}"` : ''}>${esc(p.name)}</span>`).join('') : P.online ? '<span class="sub">Players appear here as they join</span>' : ''}</div></section>`,
  hub: P => `<section class="hub"><h2>${P.list.some(x => x.st === 'done') ? 'What’s next?' : 'Tonight’s games'}</h2><div class="hubg">${P.list.map(x => { const m = MODE[x.id]; return `<div class="hc ${x.st}"><span>${m.ic}</span><b>${esc(m.t)}</b><i>${x.st === 'done' ? 'Played ✓' : x.st === 'on' ? 'In progress' : CATS[m.cat]}</i></div>` }).join('')}</div></section>`,
  rules: P => { const m = MODE[P.mode]; return `<section class="rul"><div class="ic">${m.ic}</div><h1 class="big">${esc(m.t)}</h1>${m.sub ? `<p class="sub">${esc(m.sub)}</p>` : ''}<ul>${m.how.map(h => `<li>${esc(h)}</li>`).join('')}</ul></section>` },
  ask: P => {
    if (P.ph === 'ready') return `<section class="mid"><div class="ic">${MODE[P.mode].ic}</div><h1 class="big">${esc(P.label || 'Question')} ${P.n}</h1><p class="sub">${P.sub ? esc(P.sub) + '. ' : ''}Get ready…</p></section>`;
    const r = P.res;
    return `<section class="ask ${P.img ? 'withpic' : ''} k-${P.kind}">${P.sub ? `<p class="kick">${esc(P.sub)}</p>` : ''}${P.img ? pic(P.img, r && P.credit) : ''}<h1 class="q ${P.emoji ? 'emo' : ''} ${P.t.length > 90 ? 'lq' : ''}">${esc(P.t)}</h1>${P.clue ? `<p class="clue">${esc(P.clue)}</p>` : ''}${P.pts ? `<p class="worth">For ${num(P.pts)} points</p>` : ''}
    ${P.opts ? options(P) : ''}${P.items ? `<ol class="cards ${r ? 'done' : ''}">${(r ? r.order : P.items).map(([, t], i) => `<li><span class="bdg ${r ? 'num' : 'b' + i}">${r ? i + 1 : LET[i]}</span>${esc(t)}</li>`).join('')}</ol>` : ''}
    ${r?.a ? `<div class="ans"><span>Answer</span><b>${esc(r.a)}</b>${r.bonus ? `<i>${esc(r.bonus)}</i>` : ''}</div>` : ''}${r?.x ? `<p class="note">${esc(r.x)}</p>` : ''}${winners(P)}${P.ph === 'closed' ? '<p class="shut">Answers are closed</p>' : ''}${answered(P)}</section>`;
  },
  bee: P => `<section class="mid"><p class="kick">${esc(P.round)}</p>${P.champ ? `<div class="ic">🏆</div><h1 class="big">${esc(P.champ)}</h1><p class="sub">Spelling Bee champion</p>` : `<h1 class="big">${esc(P.who || 'Get ready')}</h1><p class="sub">${P.who ? P.word ? P.right ? 'Correct!' : 'Not quite' : 'Listen to the host, then spell it out loud' : 'The first speller is up soon'}</p>${P.word ? `<div class="word ${P.right ? 'good' : 'miss'}">${esc(P.word)}</div>` : ''}`}
    <div class="crowd">${P.roster.map(x => `<span class="wchip ${x.out ? 'out' : ''} ${x.now ? 'now' : ''}">${esc(x.name)}</span>`).join('')}</div></section>`,
  survey: P => `<section class="srv"><h1 class="q">${esc(P.t)}</h1><p class="kick">Host-selected answers</p><ol class="rows">${P.rows.map((r, i) => `<li class="${r ? 'op' : ''} ${r?.late ? 'late' : ''}"><span class="bdg num">${i + 1}</span>${r ? `<b>${esc(r.a)}</b><i>${r.p}</i>` : '<b class="hid" aria-label="Hidden"></b>'}</li>`).join('')}</ol>
    <div class="sbar"><div class="${P.turn === P.act ? 'on' : ''}">${chipT(P, P.act)}</div><div class="bank"><span>Bank</span><b>${P.bank}</b></div><div class="${P.turn === P.opp ? 'on' : ''}">${chipT(P, P.opp)}</div></div><p class="strk" aria-label="${pl(P.strikes, 'strike')}">${[0, 1, 2].map(i => `<span class="${i < P.strikes ? 'x' : ''}">✕</span>`).join('')}</p><p class="msg">${esc(P.msg || '')}</p></section>`,
  cups: P => `<section class="mid cupv"><p class="kick">${esc(P.lvl)}. ${num(P.max)} points</p>${P.ph === 'look' && P.pat ? `<h1 class="q">Memorize the order!</h1>${cups(P.pat, 'live')}<p class="cover">Time’s up. No peeking!</p>` : P.ph === 'reveal' ? `<h1 class="q">Here it is!</h1>${cups(P.pat)}<div class="cres">${P.res.map(r => `<div>${chipT(P, r.t)}${r.a ? cups(r.a, 'mini') : ''}<b>${r.n} of ${P.len}</b><i>+${num(r.p)}</i></div>`).join('')}</div>` : `<h1 class="q">${P.ph === 'ready' ? `${P.len} cups. Eyes on the screen!` : P.ph === 'closed' ? 'Hands off the cups!' : 'Rebuild it, left to right!'}</h1><div class="cups blank" style="--n:${P.len}">${'<span class="cup"><b>?</b></span>'.repeat(P.len)}</div>${P.relay ? '<p class="sub">Relay: one player places one cup at a time</p>' : ''}${answered(P)}`}</section>`,
  ladder: P => `<section class="lad"><div class="stg">${P.stages.map((s, i) => `<div class="${i === P.stage ? 'on' : i < P.stage ? 'past' : ''}"><span>${esc(s[0])}</span><b>${num(s[1])}</b></div>`).join('')}</div>
    ${P.clues ? `<ol class="clues">${P.clues.map((c, i) => `<li class="${i === P.clues.length - 1 && !P.ans ? 'new' : ''}">${esc(c)}</li>`).join('')}</ol>` : `<div class="note8 ${P.playing ? 'play' : ''}" aria-hidden="true">${'<i></i>'.repeat(9)}</div><h1 class="q">${P.ans ? '' : P.playing ? 'Listen…' : P.ph === 'open' ? 'Name that song!' : 'Ears ready?'}</h1>`}
    ${P.ans ? `<div class="ans"><span>Answer</span><b>${esc(P.ans)}</b>${P.artist ? `<i>${esc(P.artist)}</i>` : ''}</div>${winners(P)}` : `<p class="lk">${P.locked.map(t => chipT(P, t, ' missed this one')).join('')}</p>${answered(P)}`}</section>`,
  gifts: P => P.tb ? `<section class="mid"><p class="kick">Tiebreaker</p><h1 class="q">${esc(P.tb.t)}</h1>${P.tb.a ? `<div class="ans"><span>Answer</span><b>${esc(P.tb.a)}</b></div>` : ''}</section>` : P.fin ? `<section class="mid"><p class="kick">Final challenge. 500 points</p><h1 class="q">Name all twelve gifts, in order!</h1>${P.fin.list ? `<ol class="twelve">${P.fin.list.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : `<div class="ic">🎁</div>`}${winners(P)}</section>`
    : `<section class="gft"><div class="tiles">${P.tiles.map((t, i) => `<div class="tile ${t.st}"><b>${i + 1}</b>${t.a ? `<span>${esc(t.a)}</span>` : ''}</div>`).join('')}</div><p class="msg">${P.turn ? chipT(P, P.turn) : ''} ${esc(P.msg)}</p>${P.res ? winners(P) : ''}</section>`,
  board: P => {
    if (P.f) { const f = P.f; return `<section class="mid"><p class="kick">Final wager: ${esc(f.cat)}</p>${f.ph === 'wager' ? `<h1 class="q">How much will you risk?</h1><p class="sub">Every team secretly picks a wager, up to its score.</p>` : `<h1 class="q ${f.t.length > 90 ? 'lq' : ''}">${esc(f.t)}</h1>`}${f.a ? `<div class="ans"><span>Answer</span><b>${esc(f.a)}</b></div>${f.x ? `<p class="note">${esc(f.x)}</p>` : ''}` : ''}<div class="cres">${f.teams.map(t => `<div class="${t.ok === true ? 'yes' : t.ok === false ? 'no' : ''}">${chipT(P, t.id)}<b>${t.w != null ? 'Wagered ' + num(t.w) : t.in ? 'Ready ✓' : 'Thinking…'}</b>${t.tot != null ? `<i>${num(t.tot)}</i>` : ''}</div>`).join('')}</div></section>` }
    if (P.sel) { const s = P.sel; return `<section class="mid"><p class="kick">${esc(s.cat)} for ${num(s.val)}</p>${s.dbl ? '<div class="dbl">Double value!</div>' : ''}<h1 class="q ${s.t.length > 90 ? 'lq' : ''}">${esc(s.t)}</h1>${s.a ? `<div class="ans"><span>Answer</span><b>${esc(s.a)}</b></div>${winners(P)}` : `<p class="msg">${chipT(P, s.turn)} ${esc(s.msg || '')}</p>`}</section>` }
    return `<section class="brd"><div class="grid" style="--c:${P.cats.length}">${P.cats.map(c => `<div class="ch">${esc(c)}</div>`).join('')}${P.vals.map(v => P.cats.map((c, i) => `<div class="cell ${P.used.includes(i + ':' + v) ? 'used' : ''}">${P.used.includes(i + ':' + v) ? '' : v}</div>`).join('')).join('')}</div><p class="msg">${chipT(P, P.turn)} picks next</p></section>` },
  climb: P => `<section class="clm"><div class="cq"><p class="kick">${esc(P.who)}${P.lv != null ? `, playing for ${num(P.ladder[P.lv])}` : ''}</p>${P.ph === 'over' ? `<div class="ic">${P.prize >= 1000000 ? '🏆' : '🎉'}</div><h1 class="big">${num(P.prize)}</h1><p class="sub">${esc(P.msg)}</p>` : P.t ? `<h1 class="q ${P.t.length > 90 ? 'lq' : ''}">${esc(P.t)}</h1><div class="opts n4">${P.opts.map(([id, t], i) => t == null ? `<div class="opt gone">${badge(i)}</div>` : `<div class="opt ${P.right ? id === P.right ? 'ok' : id === P.pick ? 'miss' : 'dim' : id === P.pick ? 'pick' : ''}">${P.aud ? `<span class="fill" style="width:${P.aud[id] || 0}%"></span>` : ''}${badge(i)}<span class="ot">${esc(t)}${P.right === id ? ' <em>✓ Correct</em>' : ''}</span>${P.aud ? `<span class="pc"><b>${P.aud[id] || 0}%</b></span>` : ''}</div>`).join('')}</div><p class="msg">${esc(P.msg || '')}</p>${P.poll && P.online ? '<p class="cnt" id="cnt"></p>' : ''}` : `<h1 class="big">Ready to climb?</h1><p class="sub">Ten questions to the top</p>`}
    <div class="helps">${[['nar', '✂️ Narrow it down'], ['aud', '🙋 Ask the audience'], ['ask', '🤝 Ask a friend']].map(([k, t]) => `<span class="${P.used.includes(k) ? 'used' : ''}">${t}</span>`).join('')}</div></div>
    <ol class="ldr" reversed>${[...P.ladder].map((v, i) => `<li class="${P.lv === i && P.ph !== 'over' ? 'on' : ''} ${i < P.done ? 'got' : ''} ${P.safe.includes(i) ? 'safe' : ''}"><span>${i + 1}</span>${num(v)}</li>`).reverse().join('')}</ol></section>`,
  boxes: P => `<section class="bxs"><ul class="vals">${P.vals.slice(0, 8).map(v => `<li class="${v.g ? 'gone' : ''}">${num(v.v)}</li>`).join('')}</ul><div class="bxm"><p class="kick">${esc(P.who)}</p>${P.offer != null ? `<div class="offer"><span>The offer</span><b>${num(P.offer)}</b><i>Accept, or keep playing?</i></div>` : ''}${P.result ? `<div class="offer win"><span>${esc(P.result.t)}</span><b>${num(P.result.v)}</b><i>${esc(P.result.x)}</i></div>` : ''}<div class="bgrid">${P.boxes.map((b, i) => `<div class="bx ${b.st}"><b>${b.v != null ? num(b.v) : i + 1}</b>${b.st === 'mine' ? '<i>Kept</i>' : ''}</div>`).join('')}</div><p class="msg">${esc(P.msg)}</p></div><ul class="vals r">${P.vals.slice(8).map(v => `<li class="${v.g ? 'gone' : ''}">${num(v.v)}</li>`).join('')}</ul></section>`,
  scores: P => `<section class="scr"><h2>${esc(P.title)}</h2><div class="cols">${P.tables.map(t => `<div><h3>${esc(t.t)}</h3>${t.rows.length ? `<ol>${t.rows.map((r, i) => `<li class="r${r.none ? 0 : r.rank}" style="--i:${i}${r.color ? ';--tc:' + esc(r.color) : ''}"><span>${r.none ? '–' : r.rank}</span><b>${esc(r.name)}${r.tie ? ' <small>Tied</small>' : ''}</b><i>${num(r.p)}</i></li>`).join('')}</ol>` : '<p class="sub">No scores yet</p>'}</div>`).join('')}</div></section>`,
  final: P => `<section class="fin"><p class="kick">${esc(P.event)}</p><h1 class="big">${P.champs.length ? 'Your champions!' : 'That’s a wrap!'}</h1><div class="ch2">${P.champs.map(c => `<div><span>${esc(c.t)}</span><b>${c.n.map(esc).join(' & ')}</b><i>${c.p != null ? num(c.p) + ' points' : ''}</i></div>`).join('')}</div><p class="sub">Merry Christmas, everyone!</p></section>`
};
export const tv = P => (['lobby', 'wait', 'final'].includes(P.scr) ? '' : head(P)) + (V[P.scr] || V.wait)(P);
export const BULBS = 24;
// the clock is a string of lights that go out as time passes, with the seconds next to it
export function clock(el, left, total, paused) {
  if (!el) return; if (left == null || !total) { if (el.firstChild) el.innerHTML = ''; return }
  if (!el.firstChild) el.innerHTML = `<div class="bulbs" aria-hidden="true">${'<i></i>'.repeat(BULBS)}</div><b></b>`;
  const s = Math.ceil(left / 1000), lit = Math.ceil(left / (total * 1000) * BULBS); el.lastChild.textContent = paused ? '⏸ ' + s : s; el.classList.toggle('low', s <= 5);
  [...el.firstChild.children].forEach((b, i) => b.classList.toggle('off', i >= lit));
}
