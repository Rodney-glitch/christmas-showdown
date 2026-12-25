export const API = 'https://vnafkpzdvjtfvzlqqjjv.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_8NtWj45gUTyhOxQP3wLoHQ_Ym9rtUPc';
export const VERSION = '1';
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const num = n => Number(n || 0).toLocaleString('en-US');
export const pl = (n, w, ws) => n + ' ' + (n === 1 ? w : ws || w + 's');
export const load = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } };
export const save = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} };
export const clone = o => JSON.parse(JSON.stringify(o));
export const uid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
// unbiased integer in [0, n) and Fisher-Yates shuffle, both from the browser's secure random source
export const rnd = n => { const lim = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n };
export const shuffle = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a };

export class NetError extends Error {}
export async function api(fn, args = {}, ms = 9000) {
  let r; try { r = await fetch(API + fn, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args), signal: AbortSignal.timeout(ms)}) }
  catch { throw new NetError('No connection. Check the internet and try again.') }
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null } catch {}
  if (r.status >= 500) throw new NetError('The server is not answering right now.');
  if (!r.ok) throw Error(j?.message || 'Something went wrong. Try again.');
  if (j && j.error) throw Error(j.error);
  return j;
}

// small key-value store (IndexedDB) for the event itself, which can outgrow localStorage
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('xms', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) });
export const kv = {
  async get(k) { try { const d = await db(); return await new Promise((ok, no) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }) } catch { return undefined } },
  async set(k, v) { try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); v === undefined ? t.objectStore('kv').delete(k) : t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error) }) } catch {} },
  async keys() { try { const d = await db(); return await new Promise((ok, no) => { const q = d.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }) } catch { return [] } }
};

let tt; export function toast(m, bad = true) { let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t) } t.textContent = m; t.className = bad ? 'bad on' : 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 4500) }

// answer matching: ignores case, accents, punctuation, extra spaces and a leading article
export const norm = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’‘`´]/g, '').replace(/[^\p{L}\p{N}$.]+/gu, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|a|an) (?=.)/, '');
const lev = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c } return p[b.length] };
export function match(text, list) { // 'yes' | 'close' | 'no'
  const t = norm(text); if (!t) return 'no'; let best = 'no';
  for (const x of list) { const n = norm(x); if (!n) continue; if (n === t || n.replace(/ /g, '') === t.replace(/ /g, '')) return 'yes'; if (n.length > 4 && (lev(n, t) <= (n.length > 9 ? 2 : 1) || (t.length > 4 && (` ${n} `.includes(` ${t} `) || ` ${t} `.includes(` ${n} `))))) best = 'close' }
  return best;
}

// original short sound effects, generated in the browser
export const Snd = {on: load('xms-sound', true), ctx: null,
  init() { if (!this.on) return; try { this.ctx ||= new AudioContext(); this.ctx.resume() } catch {} },
  tone(f, at, d, type = 'triangle', g = .12) { const c = this.ctx, o = c.createOscillator(), v = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .01); v.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(v).connect(c.destination); o.start(t); o.stop(t + d + .05) },
  play(n) { if (!this.on || !this.ctx) return; const T = (...a) => this.tone(...a); ({
    tick: () => T(1050, 0, .06, 'square', .025), open: () => { T(520, 0, .12); T(780, .09, .2) }, close: () => { T(420, 0, .15); T(300, .13, .28) },
    reveal: () => [392, 494, 587].forEach((f, i) => T(f, i * .09, .35)), good: () => [660, 880, 1320].forEach((f, i) => T(f, i * .07, .3)),
    bad: () => { T(190, 0, .28, 'sawtooth', .07); T(140, .2, .4, 'sawtooth', .07) }, win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => T(f, i * .13, .4)), pop: () => T(700, 0, .08) }[n] || (() => {}))() }};

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
export function snow(el, n = 34) { if (calm() || el.querySelector('.snow')) return; const d = document.createElement('div'); d.className = 'snow'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = Array.from({length: n}, (_, i) => `<i style="left:${(i * 37) % 100}%;--s:${3 + i % 4 * 2}px;--d:${11 + i * 7 % 12}s;--w:${-(i * 13 % 23)}s;--x:${(i % 5 - 2) * 26}px"></i>`).join(''); el.append(d) }
export function confetti(n = 90) { if (calm()) return; const d = document.createElement('div'); d.className = 'conf'; d.innerHTML = Array.from({length: n}, () => `<i style="left:${Math.random() * 100}%;--r:${Math.random() * 720 - 360}deg;--d:${2 + Math.random() * 2}s;--w:${Math.random() * .7}s;--c:var(--k${1 + rnd(5)})"></i>`).join(''); document.body.append(d); setTimeout(() => d.remove(), 5000) }
const mc = new Map(); export async function media(ref) { if (!ref) return ''; if (!ref.startsWith('up:')) return ref; if (!mc.has(ref)) mc.set(ref, api('xms_media_get', {p_id: ref.slice(3)}).catch(() => { mc.delete(ref); return '' })); return mc.get(ref) }
// a gift-wrapped picture: 24 pieces of paper, a ribbon and a bow
const BOW = '<svg class="bow" viewBox="0 0 120 80" aria-hidden="true"><path d="M56 44 34 78l13-3 7 5 10-32zM64 44l22 34-13-3-7 5-10-32z" fill="#c8932b"/><path d="M58 36C44 8 12 2 8 18s8 40 50 24zM62 36C76 8 108 2 112 18s-8 40-50 24z" fill="#e8b94a"/><path d="M54 36C42 20 24 14 20 22s12 20 34 16zM66 36c12-16 30-22 34-14s-12 20-34 16z" fill="#b57f1f"/><rect x="49" y="27" width="22" height="23" rx="8" fill="#f6d57c"/></svg>';
export const wrapped = ref => `<div class="pw"><img data-ref="${esc(ref)}" alt="A gift-wrapped picture"><div class="peel" aria-hidden="true">${Array.from({length: 24}, (_, i) => { const c = i % 6, r = i / 6 | 0; return `<i class="${(c + r) % 2 ? 'g' : 'r'}${c === 2 ? ' vr' : c === 3 ? ' vl' : ''}${r === 1 ? ' hb' : r === 2 ? ' ht' : ''}" style="--s:${i % 3 - 1 || 1.4}"></i>` }).join('')}</div>${BOW}</div>`;
export function peel(root, P, left) { const b = root?.querySelector('.peel'); if (!b || !P.peel) return; const s = P.timer?.secs, auto = left == null || !s ? 0 : Math.floor(24 * Math.min(1, Math.max(0, s - left / 1000) / (s * .85))), n = Math.min(24, Math.max(P.peel.n, auto + P.peel.more)), was = b.dataset.n;
  if (was != null && +was >= n) return; const c = was == null ? 'gone' : 'off'; P.peel.o.slice(+was || 0, n).forEach(t => b.children[t].classList.add(c)); if (n) b.parentNode.querySelector('.bow')?.classList.add(c); b.dataset.n = n }
// what a right answer is worth at this moment, ticking down with the clock
export function worthNow(el, P, left) { const s = P?.speed; if (!el || !s?.win) return; const t = s.at + (left != null && P.timer?.run ? Math.max(0, P.timer.left - left) : 0), x = `Worth ${num(s.p + Math.round(s.p * Math.max(0, 1 - t / s.win) / 10) * 10)} now`; if (el.textContent !== x) el.textContent = x }
export function hydrate(root) { root.querySelectorAll('img[data-ref]').forEach(async i => { const r = i.dataset.ref; i.removeAttribute('data-ref'); const u = await media(r); const fail = () => i.closest('.pic')?.classList.add('nopic'); if (u) { i.onerror = fail; i.src = u } else fail() }) }
