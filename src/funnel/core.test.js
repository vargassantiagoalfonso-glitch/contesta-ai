/* node --test src/funnel/core.test.js   ·  rules of the self-serve funnel. No network, nothing sent. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const F = require('./core.js');
const ROOT = path.join(__dirname, '..', '..');
const FIT = { trade: 'roofing', country: 'us', missed: '2-5', volume: 'low', forward: 'yes', needs: [] };
const LEAD = { name: 'Ana Prueba', business: 'Techos Ficticios', email: 'ana@example.com', phone: '', contact_pref: 'email', state: 'TX', language: 'es', consent: true, followup: false, terms: true };
const blocked = (fn, code, detail) => assert.throws(fn, e => e instanceof F.Blocked && e.code === code && (!detail || detail.every(d => e.detail.includes(d))));
const run = (s, ...ev) => ev.reduce((x, [e, p]) => F.step(x, e, p), s);
const submitted = (o = {}) => run(F.start('es', F.source(o.search)), ['submit', { fit: { ...FIT, ...o.fit }, lead: { ...LEAD, ...o.lead }, extra: o.extra }]);
const SETUP = { services: 'techos', area: 'San Antonio', hours: 'L-V 8-5', urgent: 'goteras' };
const open = s => F.GATES.reduce((x, name) => F.step(x, 'gate', { name, open: true }), s);
const trial = o => run(open(run(submitted(o), ['available'], ['setup', SETUP])), ['activate']);
const active = o => run(trial(o), ['days', 30], ['continue'], ['gate', { name: 'payments', open: true }], ['pay', { accept: true, ok: true }]);
const ids = s => s.messages.map(m => m.id);

test('offer matches the published pricing copy', () => {
  const b = fs.readFileSync(path.join(ROOT, 'src/build.py'), 'utf8');
  assert.ok(b.includes('30 days or 150 minutes free, from activation')); assert.ok(b.includes('400 minutes of calls included every month'));
  assert.ok(b.includes('Extra minutes $0.30')); assert.ok(b.includes('Stay at $197 a month'));
  assert.deepEqual([F.OFFER.trialDays, F.OFFER.trialMinutes, F.OFFER.included, F.OFFER.price, F.OFFER.extraPrice], [30, 150, 400, 197, .3]);
});

test('fit: says no when a must-have does not exist today', () => {
  assert.equal(F.qualify(FIT).result, 'fit');
  for (const [n, r] of [['transfer', 'no_transfer'], ['calendar', 'no_calendar'], ['prices', 'no_prices'], ['sms', 'no_sms']])
    assert.deepEqual(F.qualify({ ...FIT, needs: [n] }), { result: 'not_yet', reasons: [r] });
  assert.equal(F.qualify({ ...FIT, trade: 'health' }).result, 'not_yet');
  assert.equal(F.qualify({ ...FIT, country: 'other' }).result, 'not_yet');
  assert.equal(F.qualify({ ...FIT, volume: 'high' }).result, 'review');
  blocked(() => submitted({ fit: { needs: ['calendar'] } }), 'not_yet', ['no_calendar']);
  assert.equal(submitted({ fit: { volume: 'high' } }).tickets[0].topic, 'fit_review');
});

test('estimate: arithmetic, break-even and an honest "not worth it"', () => {
  const r = F.estimate({ missed: 6, rate: 10, value: 500, margin: 40, minutes: 3 });
  assert.equal(Math.round(r.calls), 26); assert.equal(+r.jobs.toFixed(2), 2.6); assert.equal(Math.round(r.revenue), 1300); assert.equal(Math.round(r.net), 323);
  assert.equal(+r.breakEven.toFixed(3), .985); assert.equal(r.over, 0);
  const no = F.estimate({ missed: 1, rate: 5, value: 200, margin: 30, minutes: 3 }); assert.equal(no.worth, false); assert.ok(no.net < 0);
  assert.equal(F.estimate({ missed: 5, rate: 10, value: 0, margin: 40, minutes: 3 }).breakEven, Infinity);
  assert.ok(F.estimate({ missed: 60, rate: 10, value: 500, margin: 40, minutes: 3 }).over > 0);
  assert.ok(Object.values(F.estimate({ missed: 'x', rate: -4, value: null, margin: NaN })).every(v => !Number.isNaN(v)));
});

test('sign-up: minimum data, consent and conditions are required; reminders are optional', () => {
  blocked(() => submitted({ lead: { consent: false } }), 'invalid', ['consent']);
  blocked(() => submitted({ lead: { terms: false } }), 'invalid', ['terms']);
  blocked(() => submitted({ lead: { email: 'nope' } }), 'invalid', ['email']);
  blocked(() => submitted({ lead: { contact_pref: 'phone' } }), 'invalid', ['phone']);
  const s = submitted(); assert.equal(s.stage, 'requested'); assert.equal(s.terms.version, F.OFFER.terms); assert.equal(s.terms.extraLimit, 0); assert.equal(s.charges.length, 0);
  assert.equal(submitted({ extra: 999 }).terms.extraLimit, 0);
  blocked(() => F.step(s, 'submit', { fit: FIT, lead: LEAD }), 'wrong_stage');
});

test('activation is refused while any gate is closed, one by one', () => {
  const ready = run(submitted(), ['available'], ['setup', SETUP]);
  blocked(() => F.step(ready, 'activate'), 'gates_closed', F.GATES);
  for (const g of F.GATES) blocked(() => F.step(F.step(open(ready), 'gate', { name: g, open: false }), 'activate'), 'gates_closed', [g]);
  assert.equal(F.step(open(ready), 'activate').stage, 'trial');
  blocked(() => F.step(submitted(), 'activate'), 'wrong_stage');
});

test('trial ends at 30 days or 150 minutes, whichever comes first, and never charges', () => {
  assert.equal(run(trial(), ['days', 29]).stage, 'trial');
  const byDays = run(trial(), ['days', 30]); assert.equal(byDays.stage, 'paused'); assert.equal(byDays.messages.at(-1).data.why, 'days');
  const byMin = run(trial(), ['minutes', 149]); assert.equal(byMin.stage, 'trial');
  const m = F.step(byMin, 'minutes', 1); assert.equal(m.stage, 'paused'); assert.equal(m.messages.at(-1).data.why, 'minutes');
  assert.equal(run(m, ['days', 100]).charges.length, 0);
  assert.equal(run(trial(), ['wants', true], ['days', 30]).stage, 'checkout');
});

test('payment: closed by default, needs an explicit yes, failed payments never activate', () => {
  const c = run(trial(), ['days', 30], ['continue']);
  blocked(() => F.step(c, 'pay', { accept: true, ok: true }), 'payments_closed');
  const o = F.step(c, 'gate', { name: 'payments', open: true });
  blocked(() => F.step(o, 'pay', { ok: true }), 'invalid', ['accept']);
  const bad = run(o, ['pay', { accept: true, ok: false }], ['pay', { accept: true, ok: false }], ['pay', { accept: true, ok: false }]);
  assert.equal(bad.stage, 'checkout'); assert.equal(bad.charges.length, 0); assert.equal(bad.tickets.at(-1).topic, 'pay_failed');
  const ok = F.step(o, 'pay', { accept: true, ok: true }); assert.equal(ok.stage, 'active'); assert.deepEqual(ok.charges.map(x => [x.amount, x.simulated]), [[197, true]]);
  blocked(() => F.step(ok, 'pay', { accept: true, ok: true }), 'wrong_stage');
});

test('extra minutes: nothing without approval, whole minutes only, never above the limit', () => {
  assert.equal(F.extraDue(900, 0), 0); assert.equal(F.extraDue(400.9, 45), 0); assert.equal(F.extraDue(410.9, 45), 3); assert.equal(F.extraDue(5000, 15), 15);
  const none = run(active(), ['minutes', 600], ['days', 30]); assert.deepEqual(none.charges.map(c => c.amount), [197, 197]);
  const some = run(active({ extra: 30 }), ['minutes', 450], ['days', 30]); assert.deepEqual(some.charges.map(c => c.amount), [197, 15, 197]);
});

test('usage notices go out once each at 75, 90 and 100 %', () => {
  const s = run(active(), ['minutes', 299], ['minutes', 1], ['minutes', 10], ['minutes', 50], ['minutes', 40], ['minutes', 40]);
  assert.deepEqual(s.messages.filter(m => m.id === 'plan_usage').map(m => m.data.pct), [75, 90, 100]);
});

test('cancelling: at the end of the paid month, no renewal, no later charge', () => {
  const s = run(active(), ['days', 10], ['cancel'], ['days', 19]); assert.equal(s.stage, 'active');
  const e = run(s, ['days', 60]); assert.equal(e.stage, 'cancelled'); assert.equal(e.charges.length, 1);
  assert.equal(run(trial(), ['cancel']).stage, 'cancelled');
});

test('follow-up: only opted-in, two at most, stops on opt-out', () => {
  const wait = o => run(submitted(o), ['available']);
  assert.equal(ids(run(wait(), ['days', 60])).filter(x => x === 'nudge').length, 0);
  const yes = { lead: { followup: true } };
  assert.equal(ids(run(wait(yes), ['days', 2])).filter(x => x === 'nudge').length, 0);
  assert.equal(ids(run(wait(yes), ['days', 60])).filter(x => x === 'nudge').length, 2);
  assert.equal(ids(run(wait(yes), ['days', 4], ['optout'], ['days', 60])).filter(x => x === 'nudge').length, 1);
});

test('help: exceptions always reach a person', () => {
  for (const t of F.PERSON) { assert.equal(F.route(t), 'person'); assert.equal(F.step(submitted(), 'help', { topic: t }).tickets.length, 1) }
  assert.equal(F.route('made-up topic'), 'person'); assert.equal(F.step(submitted(), 'help', { topic: 'minutes' }).tickets.length, 0);
});

test('source and CRM fields', () => {
  assert.equal(F.source('?src=partner:acme-seo').channel, 'Aliado'); assert.equal(F.source('?src=intent:reddit').channel, 'Intención activa');
  assert.equal(F.source('').channel, 'Autoservicio/inbound'); assert.equal(F.source('?src=<script>').name, 'script');
  const day = n => 'd' + n, s = active({ search: '?src=partner:acme' });
  assert.deepEqual(F.crm(s, day), { 'Canal': 'Aliado', 'Fuente': null, 'Aliado que lo trajo': 'acme', 'Estado': 'Pagando', 'Conversión': 'Pago', 'Fecha respuesta positiva': 'd0', 'Fecha demo': null, 'Fecha prueba': 'd0', 'Fecha pago': 'd30', 'MRR USD': 197, 'Fecha baja cliente': null });
  assert.equal(F.crm(submitted(), day)['MRR USD'], 0);
  const row = st => { const c = F.crm(st, day); return [c.Fuente, c.Estado, c['Conversión']] };
  assert.deepEqual(row(F.start('es')), ['Inbound', 'Nuevo', null]);
  assert.deepEqual(row(submitted()), ['Inbound', 'Respondió', 'Respuesta positiva']);
  assert.deepEqual(row(F.step(submitted(), 'demo')), ['Inbound', 'Demo', 'Respuesta positiva']);
  assert.deepEqual(row(trial()), ['Inbound', 'Piloto', 'Piloto']);
  assert.deepEqual(row(run(trial(), ['days', 40])), ['Inbound', 'Piloto', 'Piloto']);
  assert.deepEqual(row(run(trial(), ['cancel'])), ['Inbound', 'Descartado', 'No interesa']);
  assert.deepEqual(row(run(active(), ['cancel'], ['days', 40])), ['Inbound', 'Descartado', 'Pago']);
});

/* The real code prepared for form v5, in its own simulated Google + Notion. Skipped if that branch is not fetched. */
test('hand-over is accepted by the form receiver v5', t => {
  const ref = 'origin/claude/project-thread-gvgiz0:automatizacion/', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v5-'));
  try {
    fs.mkdirSync(path.join(dir, 'tests')); fs.mkdirSync(path.join(dir, 'publicacion-v5'));
    for (const f of ['tests/harness.js', 'publicacion-v5/Codigo.gs', 'puente.gs', 'formulario.gs']) fs.writeFileSync(path.join(dir, f), execFileSync('git', ['show', ref + f], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch (_) { return t.skip('receiver branch not available') }
  process.env.CODIGO = 'publicacion-v5/Codigo.gs';
  const g = require(path.join(dir, 'tests/harness.js')).make({ WEBHOOK_KEY: 'k' });
  const post = b => JSON.parse(g.api.doPost({ parameter: { src: 'form' }, postData: { contents: JSON.stringify(b) } }).s);
  const body = F.formPayload(submitted({ search: '?src=partner:acme' }), '/es/probar/');
  assert.equal(post(body).ok, true);
  const row = Object.values(g.db).flat().find(r => r.properties['Empresa']); const note = JSON.stringify(row.properties);
  assert.ok(note.includes('Techos Ficticios')); assert.ok(note.includes('src=partner:acme')); assert.ok(note.includes('missed/week: 2-5')); assert.equal(g.mails.length, 1);
  assert.equal(post({ ...body, consent: 'no' }).ok, false);
});
