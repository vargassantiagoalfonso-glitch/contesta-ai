/* Contesta AI · self-serve funnel UI (staging). Rules in core.js, copy in text.js, sample calls in calls.js.
   This file never talks to a server: the page's CSP blocks connections and form posts, and the state
   lives only in this browser tab (sessionStorage). */
(() => {
const F = window.Funnel, KEY = 'ca_funnel', O = F.OFFER;
const lang = () => (document.documentElement.lang === 'es' ? 'es' : 'en');
let T = FunnelText[lang()];
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {} } catch (_) { return {} } };
const mem = Object.assign({ step: 0, fit: { needs: [] }, lead: {}, roi: null, state: null, demo: false }, load());
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(mem)) } catch (_) {} };
if (!mem.src || /[?&]src=/.test(location.search)) { mem.src = F.source(location.search); save() }

const h = (tag, at, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(9).forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : String(c)) });
  return e;
};
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const btn = (label, on, cls = 'sig', at = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick: on, ...at }, label);
const mounts = [];
const mount = (id, draw) => { const el = document.getElementById(id); if (el) { const run = focus => { el.replaceChildren(...[draw(run)].flat(9).filter(Boolean)); if (focus) { const t = el.querySelector('[data-focus]') || el.querySelector('h2,h3'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' }) } } }; mounts.push(run); run() } };
new MutationObserver(() => { T = FunnelText[lang()]; mounts.forEach(r => r()) }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

/* ---------- sample calls ---------- */
const player = document.getElementById('player');
if (player) {
  const CALLS = window.FunnelCalls, audio = new Audio(); audio.preload = 'none';
  let call = CALLS.find(c => c.trade === 'roofing' && c.caller === lang()), chosen = false, at = -1, failed = false, ui = {};
  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const pick = (trade, caller) => { chosen = true; const on = !audio.paused; audio.pause(); call = CALLS.find(c => c.trade === trade && c.caller === caller); audio.removeAttribute('src'); at = -1; failed = false; draws.forEach(d => d()); if (on) toggle() };
  const toggle = () => { if (!audio.paused) return audio.pause(); if (!audio.getAttribute('src')) audio.src = 'BASE/assets/try/' + call.id + '.mp3?v=VERSION'; if (audio.ended) audio.currentTime = 0; audio.play().catch(() => {}) };
  const go = t => { if (!audio.getAttribute('src')) { audio.src = 'BASE/assets/try/' + call.id + '.mp3?v=VERSION'; audio.addEventListener('loadedmetadata', () => { audio.currentTime = t }, { once: true }); audio.play().catch(() => {}); return } audio.currentTime = t; if (audio.paused) audio.play().catch(() => {}) };
  const seg = (name, opts, cur, on) => h('div', { class: 'seg', role: 'group', 'aria-label': name }, opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => on(v) }, t)));
  const drawPick = () => document.getElementById('picker').replaceChildren(
    seg('trade', Object.entries(T.trades), call.trade, v => pick(v, call.caller)), seg('language', Object.entries(T.callers), call.caller, v => pick(call.trade, v)),
    h('p', { class: 'fnote' }, call.tested ? T.tested : T.untested));
  const drawDevice = () => {
    ui = {};
    const bars = h('div', { class: 'bars', 'aria-hidden': 'true' }, Array.from({ length: 34 }, (_, i) => h('i', { style: `--h:${14 + Math.round(Math.abs(Math.sin(i * 1.7) * Math.cos(i * .4)) * 30)}px;animation-delay:-${(i % 7) * .13}s` })));
    ui.chip = h('span', { class: 'chip' }, 'EN'); ui.who = h('span', { class: 'who' }); ui.time = h('span', {}, '0:00 / ' + clock(call.seconds));
    ui.wave = h('div', { class: 'wave' }, h('div', { class: 'wtop' }, h('span', {}, T.langNow, ui.chip), ui.who), bars);
    ui.lines = call.lines.map((l, i) => h('button', { type: 'button', class: 'msg ' + l.who, lang: l.lang, onclick: () => go(l.t[0]) }, h('small', {}, l.who === 'a' ? 'Contesta AI' : T.caller), h('span', {}, l.text)));
    ui.log = h('div', { class: 'log flog', tabindex: '0' }, ui.lines);
    ui.range = h('input', { type: 'range', min: 0, max: call.seconds, step: .1, 'aria-label': T.seek, oninput: e => go(+e.target.value) }); ui.range.value = 0;
    ui.play = h('button', { type: 'button', class: 'btn sig playbtn', onclick: toggle });
    ui.err = h('p', { class: 'fnote', role: 'status' });
    player.replaceChildren(h('div', { class: 'dhead' }, h('span', { class: 'avatar mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), h('div', { class: 'dmeta' }, h('b', {}, call.biz), h('span', {}, call.lines.find(l => l.who !== 'a').lang === call.caller ? T.callers[call.caller] : T.switches)), h('span', { class: 'timer' }, ui.time)),
      ui.wave, ui.log, ui.range, ui.play, ui.err);
    tick(true); label();
  };
  const label = () => { if (!ui.play) return; ui.play.textContent = audio.paused ? (audio.ended ? T.again : T.play) : T.pause; ui.err.textContent = failed ? T.audio_err : ''; if (audio.paused) ui.wave.className = 'wave' };
  const tick = force => {
    const t = audio.getAttribute('src') ? audio.currentTime : 0; ui.range.value = t; ui.range.setAttribute('aria-valuetext', clock(t)); ui.time.textContent = clock(t) + ' / ' + clock(call.seconds);
    let i = -1; call.lines.forEach((l, k) => { if (t >= l.t[0] - .05) i = k });
    if (!t) i = -1;
    if (i !== at || force) {
      at = i; ui.lines.forEach((e, k) => { e.classList.toggle('now', k === i); e.classList.toggle('past', k < i) });
      const l = call.lines[Math.max(i, 0)]; ui.chip.textContent = l.lang.toUpperCase(); ui.who.textContent = i < 0 ? '' : l.who === 'a' ? 'Contesta AI' : T.caller;
      if (i >= 0) { const e = ui.lines[i]; ui.log.scrollTo({ top: e.offsetTop - ui.log.clientHeight / 2 + e.offsetHeight / 2, behavior: 'smooth' }) } else ui.log.scrollTop = 0;
    }
    if (!audio.paused) ui.wave.className = 'wave ' + (i >= 0 && t <= call.lines[i].t[1] + .05 ? call.lines[i].who : '');
  };
  const drawMail = () => { const n = call.note[lang()]; document.getElementById('callmail').replaceChildren(h('p', { class: 'fnote' }, T.mail_sub), h('div', { class: 'mailhead' }, h('b', {}, n.title), h('span', {}, T.mail_from)), h('dl', {}, n.rows.map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))) };
  const draws = [drawPick, drawDevice, drawMail];
  audio.addEventListener('timeupdate', () => tick()); ['play', 'pause', 'ended'].forEach(e => audio.addEventListener(e, label));
  audio.addEventListener('ended', () => { if (!mem.demo) { mem.demo = true; save() } });
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) { failed = true; label() } });
  draws.forEach(d => d());
  new MutationObserver(() => { if (!chosen && audio.paused) call = CALLS.find(c => c.trade === call.trade && c.caller === lang()); draws.forEach(d => d()) }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}

/* ---------- estimate ---------- */
mount('estimate', () => {
  const R = T.roi, v = mem.roi || (mem.roi = { missed: 5, rate: 10, value: 600, margin: 40, minutes: 3 }), out = h('div', { class: 'result', role: 'status' });
  const show = () => {
    const e = F.estimate(v), row = (a, b, c) => h('div', { class: 'rrow' + (c ? ' ' + c : '') }, h('span', {}, a), h('b', {}, b));
    out.replaceChildren(h('p', {}, e.worth ? R.head : R.head_no), h('div', { class: 'big' }, money(e.net)), h('p', {}, R.month),
      h('div', { class: 'rrows' }, row(R.jobs, e.jobs.toFixed(1)), row(R.rev, money(e.revenue)), row(R.profit, money(e.profit)), row(R.plan, '-$' + O.price)),
      h('p', {}, h('b', {}, R.be(e.breakEven))), h('p', {}, R.used(Math.round(e.used), O.included), e.over ? ' ' + R.over(e.over, money(e.overCost)) : ''));
    save();
  };
  const field = (k, min, max, step, pre, suf) => {
    const n = h('input', { type: 'number', inputmode: 'decimal', min, max, step, value: v[k], id: 'r-' + k }), r = h('input', { type: 'range', min, max, step, value: v[k], tabindex: '-1', 'aria-hidden': 'true' }); r.value = v[k];
    const set = (x, from) => { const y = Math.min(k === 'value' ? 1e6 : k === 'missed' ? 500 : max, Math.max(0, Number(x) || 0)); v[k] = y; if (from !== n) n.value = y; if (from !== r) r.value = y; show() };
    n.addEventListener('input', () => set(n.value, n)); n.addEventListener('blur', () => set(n.value)); r.addEventListener('input', () => set(r.value, r));
    return h('div', { class: 'efield' }, h('label', { for: 'r-' + k }, R[k]), h('span', { class: 'num' }, pre && h('i', {}, pre), n, suf && h('i', {}, suf)), r);
  };
  show();
  return [h('div', {}, field('missed', 0, 40, 1), field('rate', 0, 60, 1, '', '%'), field('value', 0, 12000, 50, '$'),
    h('details', { class: 'more', open: mem.more, ontoggle: e => { mem.more = e.target.open; save() } }, h('summary', {}, R.more, h('i')), field('margin', 0, 100, 5, '', '%'), field('minutes', 0, 15, .5, '', R.min)), h('p', { class: 'fnote' }, R.note)), out];
});

/* ---------- form pieces ---------- */
const errs = new Set();
const problem = k => errs.has(k) && h('span', { class: 'err', id: 'e-' + k }, T.errors[k] || T.required);
const pills = (name, title, opts, val, on, multi, hint) => h('fieldset', { class: 'how' + (errs.has(name) ? ' bad' : '') }, h('legend', {}, title), hint && h('span', { class: 'hint' }, hint),
  opts.map(([v, t]) => {
    const i = h('input', { type: multi ? 'checkbox' : 'radio', name, value: v }); i.checked = multi ? val.includes(v) : String(val) === String(v);
    i.addEventListener('change', () => { val = multi ? (i.checked ? [...val, v] : val.filter(x => x !== v)) : v; on(val) });
    return h('label', { class: 'pill' }, i, h('span', {}, t));
  }), problem(name));
const input = (name, label, val, on, at = {}, opt) => { const el = h(at.rows ? 'textarea' : 'input', { name, id: 'i-' + name, 'aria-invalid': errs.has(name) ? 'true' : null, 'aria-describedby': errs.has(name) ? 'e-' + name : null, ...at }); el.value = val || ''; el.addEventListener('input', () => on(el.value)); return h('label', { class: errs.has(name) ? 'bad' : '' }, h('span', {}, label, opt && h('em', {}, ' (' + T.lead.opt + ')')), el, problem(name)) };
const tick = (name, label, val, on) => { const i = h('input', { type: 'checkbox', name }); i.checked = !!val; i.addEventListener('change', () => on(i.checked)); return h('label', { class: 'consent' + (errs.has(name) ? ' bad' : '') }, i, h('span', {}, label, problem(name))) };
const focusError = id => { const e = document.querySelector(`#${id} .bad input, #${id} .bad textarea, #${id} .bad select`); if (e) e.focus() };
const mail = (m, s) => { const [sub, body] = T.mail[m.id]; const d = m.data; return h('details', { class: 'mail' }, h('summary', {}, h('span', {}, h('small', {}, T.trial.dayN(m.day)), typeof sub === 'function' ? sub(d) : sub), h('i')), h('p', {}, body(s.lead || {}, d, s.terms && s.terms.extraLimit)), h('p', { class: 'fnote' }, T.mail.foot)) };

/* ---------- sign-up ---------- */
mount('signup', redraw => {
  const S = mem.step, L = mem.lead, go = n => { errs.clear(); mem.step = n; save(); redraw(true) };
  const bar = h('ol', { class: 'fsteps', 'aria-label': T.stepOf(Math.min(S + 1, 4), 4) }, T.steps.map((t, i) => h('li', { class: i < S ? 'past' : i === S ? 'now' : '', 'aria-current': i === S ? 'step' : null }, t)));
  const nav = (...b) => h('div', { class: 'fnav' }, S > 0 && S < 3 && btn(T.back, () => go(S - 1), 'line'), ...b);
  const set = (o, k) => v => { o[k] = v; save() };

  if (S === 0) {
    const q = T.fit, f = mem.fit, sel = h('select', { name: 'trade', id: 'i-trade', 'aria-invalid': errs.has('trade') ? 'true' : null }, h('option', { value: '' }, T.choose), q.tradeOpts.map(([v, t]) => h('option', { value: v }, t)));
    sel.value = f.trade || ''; sel.addEventListener('change', () => set(f, 'trade')(sel.value));
    return [bar, h('h3', {}, q.h), h('p', { class: 'fsub' }, q.p), h('label', { class: errs.has('trade') ? 'bad' : '' }, h('span', {}, q.trade), sel, problem('trade')),
      pills('country', q.country, q.countryOpts, f.country, set(f, 'country')), pills('missed', q.missed, q.missedOpts, f.missed, set(f, 'missed')), pills('volume', q.volume, q.volumeOpts, f.volume, set(f, 'volume')),
      pills('forward', q.forward, q.forwardOpts, f.forward, set(f, 'forward')), pills('needs', q.needs, q.needsOpts, f.needs, set(f, 'needs'), true, q.needsHint),
      nav(btn(T.next, () => { const m = F.missingFit(f); errs.clear(); m.forEach(k => errs.add(k)); if (m.length) { redraw(); return focusError('signup') } go(1) }))];
  }
  const v = F.qualify(mem.fit);
  if (S === 1) {
    const [a, b] = T.verdict[v.result], box = h('div', { class: 'verdict ' + v.result, 'data-focus': true }, h('b', {}, a), h('p', {}, b), v.reasons.length > 0 && h('ul', {}, v.reasons.map(r => h('li', {}, T.reasons[r]))));
    if (v.result === 'not_yet') {
      const W = T.wait, done = mem.state && mem.state.stage === 'waitlist';
      return [bar, box, done ? h('p', { class: 'ok good show', role: 'status' }, W.done) : [h('p', { class: 'fsub' }, W.p), input('email', T.lead.email, L.email, set(L, 'email'), { type: 'email', autocomplete: 'email' }), tick('consent', W.consent, L.consent, set(L, 'consent'))],
        nav(!done && btn(W.send, () => { try { mem.state = F.step(F.start(lang(), mem.src), 'waitlist', { fit: mem.fit, lead: { email: L.email, consent: L.consent === true } }); errs.clear(); save(); redraw(true) } catch (e) { errs.clear(); e.detail.forEach(k => errs.add(k)); redraw(); focusError('signup') } }))];
    }
    L.contact_pref = L.contact_pref || 'email'; L.language = L.language || lang();
    const Q = T.lead;
    return [bar, box, h('h3', {}, Q.h), h('p', { class: 'fsub' }, Q.p), h('div', { class: 'two' }, input('name', Q.name, L.name, set(L, 'name'), { autocomplete: 'name' }), input('business', Q.business, L.business, set(L, 'business'), { autocomplete: 'organization' })),
      h('div', { class: 'two' }, input('email', Q.email, L.email, set(L, 'email'), { type: 'email', autocomplete: 'email' }), input('phone', Q.phone, L.phone, set(L, 'phone'), { type: 'tel', autocomplete: 'tel' }, true)),
      pills('contact_pref', Q.pref, Q.prefs, L.contact_pref, set(L, 'contact_pref')), h('div', { class: 'two' }, pills('language', Q.language, Q.languages, L.language, set(L, 'language')), input('state', Q.state, L.state, set(L, 'state'), { autocomplete: 'address-level1', placeholder: 'TX' }, true)),
      tick('consent', Q.consent, L.consent, set(L, 'consent')), tick('followup', Q.followup, L.followup, set(L, 'followup')),
      nav(btn(T.next, () => { const m = F.checkLead({ ...L, terms: true }); errs.clear(); m.forEach(k => errs.add(k)); if (m.length) { redraw(); return focusError('signup') } go(2) }))];
  }
  if (S === 2) {
    const C = T.terms;
    return [bar, h('h3', {}, C.h), h('p', { class: 'fsub' }, C.p), h('dl', { class: 'terms' }, C.rows.map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])),
      pills('extra', C.extra, C.extraOpts, mem.extra || 0, x => { mem.extra = Number(x); save() }), tick('terms', C.accept, L.terms, set(L, 'terms')),
      nav(btn(C.send, () => { try { let s = F.start(lang(), mem.src); if (mem.demo) s = F.step(s, 'demo'); mem.state = F.step(s, 'submit', { fit: mem.fit, lead: L, extra: mem.extra || 0 }); go(3) } catch (e) { errs.clear(); (e.detail || []).forEach(k => errs.add(k)); redraw(); focusError('signup') } }))];
  }
  const D = T.done;
  if (!mem.state) { mem.step = 0; save(); return redraw() }
  const m = mail(mem.state.messages[0], mem.state); m.open = true;
  return [bar, h('h3', {}, D.h), h('p', { class: 'fsub' }, D.p), m, h('b', {}, D.what), h('ol', { class: 'next' }, D.list.map(x => h('li', {}, x))),
    h('div', { class: 'fnav' }, btn(D.restart, () => { Object.assign(mem, { step: 0, fit: { needs: [] }, lead: {}, extra: 0, state: null }); go(0) }, 'line'), h('a', { class: 'btn sig', href: document.getElementById('signup').dataset[lang()] }, D.go))];
});

/* ---------- my trial ---------- */
let flash = '';
const act = (ev, p, redraw) => { flash = ''; try { mem.state = F.step(mem.state, ev, p); save() } catch (e) { if (!(e instanceof F.Blocked)) throw e; if (e.code === 'invalid') { errs.clear(); e.detail.forEach(k => errs.add(k)) } else flash = e.code === 'gates_closed' ? { gates: e.detail } : T.lab.err[e.code] || T.lab.err.wrong_stage; mounts.forEach(r => r()); return false } errs.clear(); mounts.forEach(r => r()); return true };
let helpTopic = '', helpSent = false, editing = false, payOk = false, payFailed = false;
mount('trial', () => {
  const s = mem.state, R = T.trial;
  if (!s || !s.stage) return [h('h1', {}, R.h), h('p', { class: 'lead' }, R.none), h('a', { class: 'btn sig', href: document.getElementById('trial').dataset[lang()] }, R.noneGo)];
  const order = F.STAGES, idx = order.indexOf(s.stage === 'paused' ? 'checkout' : s.stage), [a, b] = R.now[s.stage], extra = s.terms ? s.terms.extraLimit : 0, body = [];
  const meter = (label, used, total) => h('div', { class: 'meter' }, h('span', {}, label, h('b', {}, `${Math.floor(used)} / ${total}`)), h('div', { class: 'track' }, h('i', { style: `width:${Math.min(100, used / total * 100)}%` })));
  const setupForm = () => { const d = mem.setup || (mem.setup = { summary: s.lead.language || lang() }), P = R.setup, set = k => v => { d[k] = v; save() };
    return h('div', { class: 'fform' }, input('services', P.services, d.services, set('services'), { rows: 2 }), h('div', { class: 'two' }, input('area', P.area, d.area, set('area')), input('hours', P.hours, d.hours, set('hours'))), input('urgent', P.urgent, d.urgent, set('urgent'), { rows: 2 }), input('avoid', P.avoid, d.avoid, set('avoid'), { rows: 2 }, true), pills('summary', P.summary, T.lead.languages, d.summary, set('summary')),
      h('div', { class: 'fnav' }, btn(P.save, () => { if (act('setup', d)) editing = false; mounts.forEach(r => r()) }))) };
  if (s.stage === 'setup' || (s.stage === 'testing' && editing)) body.push(setupForm());
  else if (s.stage === 'testing') body.push(h('div', { class: 'fnav' }, btn(R.edit, () => { editing = true; mounts.forEach(r => r()) }, 'line'), btn(R.approve, () => act('activate'))),
    flash && flash.gates && h('div', { class: 'verdict review', role: 'alert' }, h('b', {}, R.blocked), h('ul', {}, flash.gates.map(g => h('li', {}, R.gates[g])))));
  else if (s.stage === 'trial') { const d = s.day - s.trial.startDay; body.push(h('div', { class: 'two' }, meter(R.day, d, O.trialDays), meter(R.mins, s.trial.minutes, O.trialMinutes)), h('p', {}, R.left(O.trialDays - d, Math.max(0, Math.ceil(O.trialMinutes - s.trial.minutes)))), tick('wants', R.wants, s.wants, x => act('wants', x)), h('div', { class: 'fnav' }, btn(R.cancelTrial, () => act('cancel'), 'line'))) }
  else if (s.stage === 'paused') body.push(h('div', { class: 'fnav' }, btn(R.leave, () => act('cancel'), 'line'), btn(R.cont, () => act('continue'))));
  else if (s.stage === 'checkout') { const ready = s.gates.payments;
    body.push(h('div', { class: 'bill' }, R.sum.map(([x, y]) => h('div', {}, h('span', {}, x), h('b', {}, y))), h('div', { class: 'tot' }, h('span', {}, R.total), h('b', {}, '$197.00')), h('p', { class: 'fnote' }, R.tax, ' ', R.extraNow(extra))), tick('accept', R.accept, payOk, x => { payOk = x }),
      h('p', { class: 'fnote' }, ready ? R.noCard : R.payClosed), payFailed && h('p', { class: 'ok show', role: 'alert' }, R.failed),
      h('div', { class: 'fnav' }, btn(R.leave, () => act('cancel'), 'line'), ready && btn(R.payFail, () => { if (act('pay', { accept: payOk, ok: false })) payFailed = true; mounts.forEach(r => r()) }, 'line'), btn(R.pay, () => { if (act('pay', { accept: payOk, ok: true })) { payOk = payFailed = false; mounts.forEach(r => r()) } }, 'sig', { disabled: !ready }))) }
  else if (s.stage === 'active') { const left = O.periodDays - (s.day - s.plan.periodStart); body.push(h('p', { class: 'fsub' }, s.plan.cancelAtEnd ? R.ends(left) : R.renews(left)), meter(R.period + ' · ' + R.mins, s.plan.minutes, O.included), pills('extra2', T.terms.extra, T.terms.extraOpts, extra, x => act('extra', x)),
    h('div', { class: 'fnav' }, s.plan.cancelAtEnd ? btn(R.undo, () => act('keep')) : btn(R.cancel, () => act('cancel'), 'line'))) }
  return [h('h1', {}, s.lead.business || R.h), idx >= 0 && h('ol', { class: 'fsteps' }, order.map((k, i) => h('li', { class: i < idx ? 'past' : i === idx ? 'now' : '', 'aria-current': i === idx ? 'step' : null }, R.stages[k]))),
    h('div', { class: 'panelbox' }, h('h2', { class: 'fh' }, a), b && h('p', { class: 'fsub' }, b), body),
    h('div', { class: 'two boxes' },
      h('div', { class: 'panelbox' }, h('h3', {}, R.inbox), s.messages.length ? s.messages.slice().reverse().map(m => mail(m, s)) : h('p', {}, R.noMail)),
      h('div', {}, s.charges.length > 0 && h('div', { class: 'panelbox' }, h('h3', {}, R.charges), h('div', { class: 'bill' }, s.charges.map(c => h('div', {}, h('span', {}, `${R.dayN(c.day)} · ${R.chargeNames[c.what]} (${R.simulated})`), h('b', {}, '$' + c.amount.toFixed(2)))))),
        help()))];
  function help() { const H = T.help, ans = helpTopic && F.route(helpTopic) === 'answer';
    const sel = h('select', { 'aria-label': H.p }, h('option', { value: '' }, T.choose), Object.entries(H.topics).map(([k, t]) => h('option', { value: k }, t))); sel.value = helpTopic; sel.addEventListener('change', () => { helpTopic = sel.value; helpSent = false; mounts.forEach(r => r()) });
    const note = h('textarea', { rows: 3, 'aria-label': H.note, placeholder: H.note });
    return h('div', { class: 'panelbox' }, h('h3', {}, H.h), h('p', { class: 'fsub' }, H.p), sel, ans && h('p', { role: 'status' }, H.answers[helpTopic]), ['calls_failing', 'wrong_info'].includes(helpTopic) && h('p', { class: 'verdict review' }, H.urgent),
      helpTopic && !ans && (helpSent ? h('p', { class: 'ok good show', role: 'status' }, H.sent) : [note, h('div', { class: 'fnav' }, btn(H.send, () => { helpSent = true; act('help', { topic: helpTopic, note: note.value }) }, 'ink'))])) }
});

/* ---------- simulator (staging only) ---------- */
mount('lab', () => {
  const s = mem.state, B = T.lab; if (!s || !s.stage) return null;
  const b = (t, ev, p, ok) => btn(t, () => act(ev, p), 'line sm', { disabled: !ok }), live = ['trial', 'active'].includes(s.stage), real = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10) };
  return [h('h3', {}, B.h), h('p', { class: 'fnote' }, B.p), h('div', { class: 'labrow' }, b(B.available, 'available', null, s.stage === 'requested'), b(B.decline, 'decline', null, s.stage === 'requested'), b(B.d1, 'days', 1, true), b(B.d7, 'days', 7, true), b(B.d30, 'days', 30, true), b(B.m25, 'minutes', 25, live), b(B.m100, 'minutes', 100, live)),
    typeof flash === 'string' && flash && h('p', { class: 'ok show', role: 'alert' }, flash),
    h('details', { class: 'more', open: mem.gatesOpen, ontoggle: e => { mem.gatesOpen = e.target.open; save() } }, h('summary', {}, B.gates, h('i')), h('p', { class: 'fnote' }, B.gatesP), Object.keys(s.gates).map(g => tick('g-' + g, T.trial.gates[g], s.gates[g], x => act('gate', { name: g, open: x })))),
    h('details', { class: 'more', open: mem.crmOpen, ontoggle: e => { mem.crmOpen = e.target.open; save() } }, h('summary', {}, B.crm, h('i')), h('dl', { class: 'terms' }, Object.entries(F.crm(s, real)).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v == null ? '-' : v)])), s.tickets.length > 0 && [h('b', {}, B.tickets), h('ul', {}, s.tickets.map(t => h('li', {}, T.trial.dayN(t.day) + ' · ' + (T.help.topics[t.topic] || t.topic))))]),
    btn(B.reset, () => { sessionStorage.removeItem(KEY); location.reload() }, 'line sm')];
});
})();
