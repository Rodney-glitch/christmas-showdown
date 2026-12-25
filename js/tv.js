import {$, api, kv, hydrate, peel, worthNow, snow, confetti, NetError} from './common.js';
import {tv, clock} from './view.js';
const H = new URLSearchParams(location.hash.slice(1)), code = H.get('c'), tok = H.get('t'), prev = H.has('p'); if (prev) document.documentElement.classList.add('still');
let P = null, seen = '', got = 0, base = 0, ver = -1, localAt = 0, answered = 0, body = '';
// a: how old this view already was when it arrived (ms)
function show(p, a = 0) {
  P = p; base = performance.now() - a; const html = tv(p); document.documentElement.classList.toggle('huge', !!p.huge); document.documentElement.classList.toggle('calm', !!p.calm);
  if (html !== body) { body = html; const s = $('stage'); s.innerHTML = html; hydrate(s); peel(s, p, left()); worthNow($('spd'), p, left()); s.classList.remove('hush'); fit(s); const q = $('qr'); if (q && window.QRCode) new QRCode(q, {text: q.dataset.t, width: 380, height: 380, colorDark: '#1c1a14', colorLight: '#f8f0dd'}); if (['lobby', 'final', 'wait'].includes(p.scr)) snow(s) }
  const k = p.scr + (p.party || ''); if (k !== seen) { if (p.party && !prev && seen) confetti(); seen = k }
  count(p.got || 0);
}
// dense screens shrink until everything fits above the bottom edge
function fit(s) { const x = s.querySelector('section'); if (!x) return; x.style.zoom = 1; for (let i = 0, z = 1; i < 6; i++) { const box = x.getBoundingClientRect(), b = Math.max(...[...x.children].map(c => c.getBoundingClientRect().bottom)), t = Math.min(...[...x.children].map(c => c.getBoundingClientRect().top)); if (b <= box.bottom + 2 && t >= box.top - 2) break; z *= Math.max(.8, Math.min(.97, box.height / (b - t))); x.style.zoom = z } }
addEventListener('resize', () => fit($('stage'))); document.fonts?.ready.then(() => fit($('stage')));
function count(n) { answered = n; const c = $('cnt'); if (c) c.textContent = P.exp ? `${Math.min(n, P.exp)} of ${P.exp} answered` : `${n} answered` }
function left() { const t = P?.timer; if (!t) return null; return t.run ? Math.max(0, t.left - (performance.now() - base)) : t.left }
(function tick() { requestAnimationFrame(tick); if (!P) return; const l = left(); clock($('clock'), l, P.timer?.secs, P.timer && !P.timer.run && l > 0); if (P.peel) peel($('stage'), P, l); if (P.speed) worthNow($('spd'), P, l); if (P.scr === 'cups' && P.ph === 'look' && l === 0) $('stage').classList.add('hush') })();
show({scr: 'wait'});
if (code) {
  const ch = new BroadcastChannel('xms:' + code);
  ch.onmessage = e => { if (e.data.P) { localAt = performance.now(); show(e.data.P, Date.now() - e.data.at) } };
  kv.get('pub:' + code).then(x => { if (x && !localAt) { show(x.P, Date.now() - x.at) } ch.postMessage({hello: 1}) });
  if (tok) (async function poll() {
    let wait = 900; try {
      const v = await api('xms_view', {p_code: code, p_token: tok, p_ver: ver}); ver = v.ver; $('net')?.remove();
      // on the host's own computer the direct link is faster, so the server copy is only used when it goes quiet
      if (v.pub && performance.now() - localAt > 4000) show(v.pub, v.age || 0); else if (performance.now() - localAt > 4000) count(Math.max(v.answered, P.got || 0));
    } catch (e) { wait = 2500; if (!(e instanceof NetError) && performance.now() - localAt > 4000) { show({scr: 'wait'}) } else if (!$('net') && performance.now() - localAt > 6000) { const n = document.createElement('div'); n.id = 'net'; n.textContent = 'Reconnecting…'; document.body.append(n) } }
    setTimeout(poll, wait) })();
}
if (!prev) { document.addEventListener('dblclick', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()); document.addEventListener('keydown', e => { if (e.key === 'f') document.documentElement.requestFullscreen?.() }) }
