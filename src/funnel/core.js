/* Contesta AI · self-serve funnel, rules only (no DOM, no network). Runs in the browser and in Node.
   Everything that decides something lives here so it can be tested: fit, estimate, trial, charges, follow-up, help.

   STAGING: there is no adapter that sends, charges or activates anything. `gates` start closed and only
   the simulator on the staging page can open them, for the session of whoever is looking at it. */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Funnel = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* The offer in force. Same numbers as the pricing section of the site; test/core.test.js checks both match. */
const OFFER = Object.freeze({
  price: 197, included: 400, trialDays: 30, trialMinutes: 150, extraPrice: 0.30, extraLimits: [15, 30, 45],
  alerts: [75, 90, 100], founders: 5, terms: '2026-12-24', periodDays: 30
});
const WEEKS = 52 / 12;

class Blocked extends Error { constructor(code, detail) { super(code); this.code = code; this.detail = detail || [] } }

/* ---------- 1. does it fit? ---------- */
/* Says no when the answer is no: selling a trial that can't work costs $21.50 and a bad review. */
const MISSING = { transfer: 'no_transfer', calendar: 'no_calendar', prices: 'no_prices', sms: 'no_sms' };
function qualify(a) {
  const stop = [], check = [];
  if (a.country === 'other') stop.push('outside_us');
  if (a.trade === 'health') stop.push('health');
  (a.needs || []).forEach(n => { if (MISSING[n]) stop.push(MISSING[n]) });
  if (a.missed === '0') check.push('few_missed');
  if (a.volume === 'high') check.push('over_minutes');
  if (a.forward === 'unsure') check.push('forwarding');
  if (a.forward === 'no') stop.push('cannot_forward');
  return { result: stop.length ? 'not_yet' : check.length ? 'review' : 'fit', reasons: stop.concat(check) };
}
const FIT_FIELDS = ['trade', 'country', 'missed', 'volume', 'forward'];
const missingFit = a => FIT_FIELDS.filter(k => !a[k]);

/* ---------- 2. estimate ---------- */
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo };
function estimate(i) {
  const missed = num(i.missed, 0, 500), rate = num(i.rate, 0, 100) / 100, value = num(i.value, 0, 1e6),
    margin = num(i.margin, 0, 100) / 100, minutes = num(i.minutes, 0, 60);
  const calls = missed * WEEKS, jobs = calls * rate, revenue = jobs * value, profit = revenue * margin, perJob = value * margin;
  const used = calls * minutes, over = Math.max(0, Math.ceil(used - OFFER.included));
  return {
    calls, jobs, revenue, profit, net: profit - OFFER.price,
    breakEven: perJob > 0 ? OFFER.price / perJob : Infinity,
    used, over, overCost: over * OFFER.extraPrice, worth: profit > OFFER.price
  };
}

/* ---------- 3. sign-up ---------- */
const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;
function checkLead(l, only) {
  const bad = [];
  const t = k => String(l[k] || '').trim(), tel = t('phone').replace(/\D/g, '');
  if (!only) { if (!t('name')) bad.push('name'); if (!t('business')) bad.push('business') }
  if (!EMAIL.test(t('email'))) bad.push('email');
  if (t('phone') && (tel.length < 10 || tel.length > 15)) bad.push('phone');
  if (l.contact_pref === 'phone' && !t('phone')) bad.push('phone');
  if (l.consent !== true) bad.push('consent');
  if (!only && l.terms !== true) bad.push('terms');
  return [...new Set(bad)];
}

/* ---------- 4. where people come from ---------- */
/* ?src=partner:name, ?src=intent:site, ?src=directory:name. Anything else is self-serve/inbound. */
const CHANNELS = { intent: 'Intención activa', partner: 'Aliado', directory: 'Autoservicio/inbound', inbound: 'Autoservicio/inbound' };
function source(search) {
  const raw = (new URLSearchParams(search || '').get('src') || '').toLowerCase().replace(/[^a-z0-9:_-]/g, '').slice(0, 60);
  const [kind, name] = raw.split(':');
  return CHANNELS[kind] ? { kind, name: name || '', channel: CHANNELS[kind] } : { kind: 'inbound', name: raw && !CHANNELS[raw] ? raw : '', channel: CHANNELS.inbound };
}

/* ---------- 5. lifecycle ---------- */
/* What must be true before a real call can be answered. All closed by default; none is opened by a customer. */
const GATES = ['voice', 'receiver', 'number', 'authorized'];
const STAGES = ['requested', 'setup', 'testing', 'trial', 'checkout', 'active'];
const CLOSED = ['declined', 'waitlist', 'paused', 'cancelled'];

function start(lang, src) {
  return { v: 1, lang: lang === 'es' ? 'es' : 'en', source: src || source(''), stage: null, day: 0, fit: null, lead: null, terms: null,
    setup: null, trial: null, plan: null, wants: false, payFails: 0, resumeStage: null, gates: { voice: false, receiver: false, number: false, authorized: false, payments: false },
    dates: {}, charges: [], messages: [], tickets: [], log: [], waitingSince: 0, nudges: 0, optedOut: false };
}
const clone = s => JSON.parse(JSON.stringify(s));
const say = (s, id, data) => s.messages.push({ id, day: s.day, data: data || {} });
const need = (s, stages) => { if (!stages.includes(s.stage)) throw new Blocked('wrong_stage', [s.stage]) };
const wait = s => { s.waitingSince = s.day; s.nudges = 0 };

const EVENTS = {
  demo(s) { s.dates.demo = s.dates.demo || s.day + 1 },

  submit(s, p) {
    if (s.stage) throw new Blocked('wrong_stage', [s.stage]);
    if (missingFit(p.fit).length) throw new Blocked('incomplete', missingFit(p.fit));
    const q = qualify(p.fit); if (q.result === 'not_yet') throw new Blocked('not_yet', q.reasons);
    const bad = checkLead(p.lead); if (bad.length) throw new Blocked('invalid', bad);
    s.fit = Object.assign({}, p.fit, q);
    const { terms, ...lead } = p.lead; s.lead = lead;
    const limit = OFFER.extraLimits.includes(Number(p.extra)) ? Number(p.extra) : 0;
    s.terms = { version: OFFER.terms, acceptedDay: s.day, extraLimit: limit };
    s.stage = 'requested'; s.dates.positive = s.day + 1; say(s, 'received');
    if (q.result === 'review') ticket(s, 'fit_review', q.reasons);
  },
  waitlist(s, p) {
    if (s.stage) throw new Blocked('wrong_stage', [s.stage]);
    const bad = checkLead(p.lead, true); if (bad.length) throw new Blocked('invalid', bad);
    s.fit = Object.assign({}, p.fit, qualify(p.fit)); s.lead = { email: p.lead.email, consent: true }; s.stage = 'waitlist'; say(s, 'waitlist');
  },
  available(s) { need(s, ['requested']); s.stage = 'setup'; wait(s); say(s, 'available') },
  decline(s) { need(s, ['requested']); s.stage = 'declined'; say(s, 'declined') },
  setup(s, p) {
    need(s, ['setup', 'testing']);
    const miss = ['services', 'area', 'hours', 'urgent'].filter(k => !String(p[k] || '').trim());
    if (miss.length) throw new Blocked('invalid', miss);
    s.setup = { services: p.services, area: p.area, hours: p.hours, urgent: p.urgent, avoid: p.avoid || '', summary: p.summary === 'en' ? 'en' : 'es' };
    s.stage = 'testing'; wait(s); say(s, 'test_ready');
  },
  /* The customer approves the test; the system still refuses while a gate is closed. */
  activate(s) {
    need(s, ['testing']);
    const shut = GATES.filter(g => !s.gates[g]);
    if (shut.length) throw new Blocked('gates_closed', shut);
    s.stage = 'trial'; s.trial = { startDay: s.day, minutes: 0, alerted: [] }; s.dates.trial = s.day + 1; say(s, 'activated');
  },
  minutes(s, n) {
    n = num(n, 0, 5000);
    if (s.stage === 'trial') { s.trial.minutes += n; if (s.trial.minutes >= OFFER.trialMinutes) endTrial(s, 'minutes'); else alerts(s, s.trial, OFFER.trialMinutes, 'trial_usage') }
    else if (s.stage === 'active') { s.plan.minutes += n; alerts(s, s.plan, OFFER.included, 'plan_usage') }
    else throw new Blocked('wrong_stage', [s.stage]);
  },
  days(s, n) { for (let i = 0; i < num(n, 1, 120); i++) oneDay(s) },
  wants(s, yes) { need(s, ['trial']); s.wants = !!yes },
  /* After the trial. Nothing here charges: it only opens the checkout. */
  continue(s) { need(s, ['paused']); s.stage = 'checkout'; wait(s) },
  pay(s, p) {
    need(s, ['checkout']);
    if (!s.gates.payments) throw new Blocked('payments_closed');
    if (!p || p.accept !== true) throw new Blocked('invalid', ['accept']);
    if (!p.ok) { s.payFails++; say(s, 'pay_failed'); if (s.payFails === 3) ticket(s, 'pay_failed', []); return }
    s.payFails = 0; s.stage = 'active'; s.plan = { startDay: s.day, periodStart: s.day, minutes: 0, alerted: [], extraLimit: s.terms.extraLimit, cancelAtEnd: false };
    charge(s, OFFER.price, 'plan'); s.dates.paid = s.dates.paid || s.day + 1; say(s, 'paid', { amount: OFFER.price });
  },
  extra(s, limit) {
    limit = OFFER.extraLimits.includes(Number(limit)) ? Number(limit) : 0;
    s.terms.extraLimit = limit; if (s.plan) s.plan.extraLimit = limit; say(s, 'extra_changed', { limit });
  },
  cancel(s) {
    if (s.stage === 'active') { if (s.plan.cancelAtEnd) return; s.plan.cancelAtEnd = true; say(s, 'cancel_end', { days: OFFER.periodDays - (s.day - s.plan.periodStart) }); return }
    if (!s.stage || ['cancelled', 'declined'].includes(s.stage)) throw new Blocked('wrong_stage', [s.stage]);
    s.stage = 'cancelled'; s.dates.left = s.day + 1; say(s, 'cancelled');
  },
  keep(s) { need(s, ['active']); s.plan.cancelAtEnd = false },
  help(s, p) { const r = route(p.topic); if (r === 'person') ticket(s, p.topic, [String(p.note || '').slice(0, 500)]); return r },
  optout(s) { s.optedOut = true; if (s.lead) s.lead.followup = false },
  gate(s, p) { if (!(p.name in s.gates)) throw new Blocked('invalid', [p.name]); s.gates[p.name] = !!p.open }
};
function step(state, event, payload) {
  if (!EVENTS[event]) throw new Blocked('unknown_event', [event]);
  const s = clone(state); EVENTS[event](s, payload); s.log.push({ day: s.day, event, stage: s.stage }); return s;
}

function alerts(s, box, total, id) {
  const pct = box.minutes / total * 100;
  const hit = OFFER.alerts.filter(a => pct >= a && !box.alerted.includes(a) && !(id === 'trial_usage' && a === 100));
  if (hit.length) { box.alerted.push(...hit); say(s, id, { pct: hit[hit.length - 1], used: Math.floor(box.minutes), total }) }
}
function endTrial(s, why) { s.stage = s.wants ? 'checkout' : 'paused'; wait(s); say(s, 'trial_ended', { why, used: Math.floor(s.trial.minutes) }) }
function charge(s, amount, what) { s.charges.push({ day: s.day, amount: Math.round(amount * 100) / 100, what, simulated: true }) }
/* Extra minutes: only whole minutes, only if approved, never above the limit the customer set. */
function extraDue(minutes, limit) { return Math.min(limit || 0, Math.round(Math.floor(Math.max(0, minutes - OFFER.included)) * OFFER.extraPrice * 100) / 100) }

function oneDay(s) {
  s.day++;
  if (s.stage === 'trial' && s.day - s.trial.startDay >= OFFER.trialDays) return endTrial(s, 'days');
  if (s.stage === 'active' && s.day - s.plan.periodStart >= OFFER.periodDays) {
    const extra = extraDue(s.plan.minutes, s.plan.extraLimit);
    if (extra) charge(s, extra, 'extra');
    if (s.plan.cancelAtEnd) { s.stage = 'cancelled'; s.dates.left = s.day + 1; return say(s, 'cancelled') }
    s.plan.periodStart = s.day; s.plan.minutes = 0; s.plan.alerted = []; charge(s, OFFER.price, 'plan'); say(s, 'renewed', { amount: OFFER.price + extra });
  }
  nudge(s);
}
/* Follow-up: two reminders at most, only with the optional box ticked, only while we wait on the customer. */
const NUDGE_DAYS = [3, 7];
function nudge(s) {
  if (!['setup', 'testing', 'checkout', 'paused'].includes(s.stage) || s.optedOut || !s.lead || s.lead.followup !== true) return;
  if (s.nudges < NUDGE_DAYS.length && s.day - s.waitingSince >= NUDGE_DAYS[s.nudges]) { s.nudges++; say(s, 'nudge', { stage: s.stage, last: s.nudges === NUDGE_DAYS.length }) }
}

/* ---------- 6. help ---------- */
/* What the page can answer alone, and what always goes to a person. */
const ANSWERS = ['forwarding', 'change_info', 'minutes', 'stop'];
const PERSON = ['calls_failing', 'wrong_info', 'billing', 'refund', 'complaint', 'privacy', 'discount', 'person', 'other'];
function route(topic) { return ANSWERS.includes(topic) ? 'answer' : 'person' }
function ticket(s, topic, detail) { s.tickets.push({ day: s.day, topic, detail, urgent: ['calls_failing', 'wrong_info'].includes(topic) }); say(s, 'ticket', { topic }) }

/* ---------- 7. hand-over to the rest of the system (used only once publishing is authorized) ---------- */
/* Exactly the fields the form receiver v5 accepts; it drops anything else, so the source travels in `page`. */
function formPayload(s, path) {
  const l = s.lead, src = s.source, f = s.fit || {};
  const brief = ['fit: ' + f.result + (f.reasons && f.reasons.length ? ' (' + f.reasons.join(', ') + ')' : ''), 'missed/week: ' + f.missed, 'volume: ' + f.volume, 'forwarding: ' + f.forward,
    'terms: ' + (s.terms ? s.terms.version : '-'), 'extra limit: $' + (s.terms ? s.terms.extraLimit : 0), 'reminders: ' + (l.followup ? 'yes' : 'no')];
  return { name: l.name, business: l.business, phone: l.phone || '', email: l.email, contact_pref: l.contact_pref || 'email', trade: f.trade || '', state: l.state || '',
    language: l.language === 'es' ? 'Español' : 'English', lang: s.lang, consent: l.consent ? 'yes' : 'no', page: path + '?src=' + src.kind + (src.name ? ':' + src.name : ''), message: brief.join('\n') };
}
/* Same names as the Notion "Prospectos" base. `date` turns a day of the lifecycle into a real date. */
function crm(s, date) {
  const d = k => (s.dates[k] ? date(s.dates[k] - 1) : null), src = s.source;
  const status = CLOSED.includes(s.stage) && s.stage !== 'paused' && s.stage !== 'waitlist' ? 'Descartado' : s.stage === 'active' ? 'Pagando'
    : s.dates.trial ? 'Piloto' : s.dates.positive ? (s.dates.demo ? 'Demo' : 'Respondió') : 'Nuevo';
  const result = s.dates.paid ? 'Pago' : s.stage === 'cancelled' ? 'No interesa' : s.dates.trial ? 'Piloto' : s.dates.positive ? 'Respuesta positiva' : null;
  return { 'Canal': src.channel, 'Fuente': src.channel === CHANNELS.inbound ? 'Inbound' : null, 'Aliado que lo trajo': src.kind === 'partner' ? src.name || null : null,
    'Estado': status, 'Conversión': result, 'Fecha respuesta positiva': d('positive'), 'Fecha demo': d('demo'), 'Fecha prueba': d('trial'), 'Fecha pago': d('paid'),
    'MRR USD': s.stage === 'active' ? OFFER.price : 0, 'Fecha baja cliente': s.dates.paid ? d('left') : null };
}

return { OFFER, GATES, STAGES, CLOSED, ANSWERS, PERSON, NUDGE_DAYS, Blocked, qualify, missingFit, estimate, checkLead, source, start, step, route, extraDue, formPayload, crm };
});
