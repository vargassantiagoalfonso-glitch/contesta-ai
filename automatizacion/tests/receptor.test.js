// node automatizacion/tests/receptor.test.js            (SOLO='Formulario' ejecuta solo las pruebas cuyo nombre lo contiene)
const assert = require('assert');
const { make, retellCall } = require('./harness');
const results = [];
function test(name, fn) { if (!name.includes(process.env.SOLO || '')) return; try { fn(); results.push(['PASA', name]); } catch (e) { results.push(['FALLA', name + ' -> ' + e.message]); } }
const A = 'agent_aaa', B = 'agent_bbb';
const clients = (o = {}) => JSON.stringify(Object.assign({
  [A]: { name: 'Techos Uno', owner_email: 'dueno@techosuno.test', lang: 'es', tz: 'America/Chicago', open: 8, close: 17,
         overage: false, trial: true, trial_start: '2026-12-01', pilot_link: 'https://buy.stripe.test/x' },
  [B]: { name: 'Plumbing Two', owner_email: 'owner@plumbingtwo.test', lang: 'en', tz: 'America/Chicago', overage: true, cap_usd: 45,
         included: 400, period_day: 1, stripe_customer: 'cus_B', trial: false },
}, o));
const T = '2026-12-10T18:00:00Z';

test('Entrega: cada llamada avisa SOLO al email del negocio dueño del agente, en su idioma', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  h.api.onRetell(retellCall(A, 2, {}, T)); h.api.onRetell(retellCall(B, 3, {}, T));
  const toA = h.mails.filter(m => m.to === 'dueno@techosuno.test'), toB = h.mails.filter(m => m.to === 'owner@plumbingtwo.test');
  assert.strictEqual(toA.length, 1); assert.strictEqual(toB.length, 1);
  assert.ok(/^Llamada contestada/.test(toA[0].subject)); assert.ok(/^Call answered/.test(toB[0].subject));
  assert.ok(!toA[0].body.includes('Resumen 2') && !toB[0].body.includes('Resumen 1'), 'datos cruzados');
  assert.ok(!h.mails.some(m => m.to === 'ops@contesta.test'), 'no debe ir al correo interno');
});
test('Aislamiento: agente desconocido nunca va a un cliente, solo al correo interno', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  h.api.onRetell(retellCall('agent_zzz', 1, {}, T));
  assert.deepStrictEqual(h.mails.map(m => m.to), ['ops@contesta.test']);
});
test('Aislamiento: el consumo de A no cuenta para B', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  for (let i = 0; i < 4; i++) h.api.onRetell(retellCall(A, 30, {}, T)); // 120 min de A = 80 % de su prueba
  h.api.onRetell(retellCall(B, 5, {}, T));
  assert.ok(h.mails.some(m => m.to === 'dueno@techosuno.test' && /75 %/.test(m.subject)));
  assert.ok(!h.mails.some(m => m.to === 'owner@plumbingtwo.test' && /%/.test(m.subject)), 'B no debe recibir avisos de consumo');
});
test('Duplicado: el mismo call_id no genera segundo aviso ni segunda fila', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  const c = retellCall(A, 2, {}, T); h.api.onRetell(c); const r = h.api.onRetell(c);
  assert.ok(r.duplicate); assert.strictEqual(h.mails.length, 1); assert.strictEqual(h.db[h.api.DB.llamadas].length, 1);
});
test('Spam: se registra pero no molesta al dueño', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  h.api.onRetell(retellCall(A, 1, { is_spam: true }, T));
  assert.strictEqual(h.mails.length, 0); assert.strictEqual(h.db[h.api.DB.llamadas].length, 1);
});
test('Prueba: avisos 75/90/100 % una sola vez cada uno, sin cargos', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  [60, 55, 25, 15, 10].forEach(m => h.api.onRetell(retellCall(A, m, {}, T))); // 60,115,140,155,165
  const subj = h.mails.filter(m => m.to === 'dueno@techosuno.test' && /%/.test(m.subject)).map(m => m.subject);
  assert.deepStrictEqual(subj, ['Ha usado el 75 % de sus minutos', 'Ha usado el 90 % de sus minutos', 'Ha usado el 100 % de sus minutos']);
  assert.strictEqual(h.stripeCalls.length, 0, 'nunca se cobra en prueba');
});
test('Prueba: al llegar a 150 min se avisa fin + pausa (vuelve su buzón) y se pide pausar en Retell una vez', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  [100, 60, 10].forEach(m => h.api.onRetell(retellCall(A, m, {}, T)));
  const fin = h.mails.find(m => /100 %/.test(m.subject));
  assert.ok(/ha terminado y no se le cobrará nada/.test(fin.body) && /buzón de voz/.test(fin.body) && fin.body.includes('https://buy.stripe.test/x'));
  assert.strictEqual(h.mails.filter(m => /^PAUSAR prueba/.test(m.subject)).length, 1);
});
test('Prueba: los minutos cuentan desde trial_start, no desde el mes anterior', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  h.api.onRetell(retellCall(A, 140, {}, '2026-11-25T18:00:00Z')); // antes de empezar la prueba
  h.api.onRetell(retellCall(A, 10, {}, T));
  assert.ok(!h.mails.some(m => /%/.test(m.subject)), 'no debe contar minutos anteriores a la prueba');
});
test('Prueba por tiempo: avisos a 7 y 2 días y fin a los 30 días, cada uno una vez', () => {
  const h = make({ CLIENTS: clients() }, { now: '2026-12-24T15:00:00Z' }); // día 23
  h.api.revisarPruebas(); h.api.revisarPruebas();
  h.setNow('2026-12-29T15:00:00Z'); h.api.revisarPruebas();             // día 28
  h.setNow('2026-12-31T15:00:00Z'); h.api.revisarPruebas(); h.api.revisarPruebas(); // día 30
  const s = h.mails.map(m => m.to + ' | ' + m.subject);
  assert.deepStrictEqual(s, ['dueno@techosuno.test | Le quedan 7 días de prueba gratis', 'dueno@techosuno.test | Le quedan 2 días de prueba gratis',
    'dueno@techosuno.test | Su prueba gratis ha terminado', 'ops@contesta.test | PAUSAR prueba: Techos Uno']);
});
test('Pago con minutos extra aceptados: cobra $0.30 por minuto completo, con tope $45', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  h.api.onRetell(retellCall(B, 400, {}, T)); h.api.onRetell(retellCall(B, 10.7, {}, T)); // 10 min extra completos
  const ii = h.stripeCalls.filter(c => c.url.endsWith('invoiceitems'));
  assert.strictEqual(ii.length, 1); assert.strictEqual(ii[0].payload.amount, '300'); assert.strictEqual(ii[0].payload.customer, 'cus_B');
  h.api.onRetell(retellCall(B, 500, {}, T)); // muy por encima del tope
  const total = h.stripeCalls.filter(c => c.url.endsWith('invoiceitems')).reduce((s, c) => s + Number(c.payload.amount), 0);
  assert.strictEqual(total, 4500, 'tope $45');
});
test('Pago sin minutos extra: nunca se cobra extra, se sigue contestando y al 150 % avisa internamente (no al cliente)', () => {
  const h = make({ CLIENTS: clients({ [B]: { name: 'Plumbing Two', owner_email: 'owner@plumbingtwo.test', lang: 'en', overage: false, included: 400, period_day: 1, trial: false } }) }, { now: T });
  h.api.onRetell(retellCall(B, 610, {}, T));
  assert.strictEqual(h.stripeCalls.length, 0);
  assert.ok(h.mails.some(m => m.to === 'owner@plumbingtwo.test' && /keep answering your calls at no extra cost/.test(m.body)));
  const g = h.mails.filter(m => /^Revisar costo/.test(m.subject));
  assert.strictEqual(g.length, 1); assert.strictEqual(g[0].to, 'ops@contesta.test');
});
test('Alta: validarClientes detecta destino interno, email compartido, overage sin decidir y prueba sin fecha', () => {
  const h = make({ CLIENTS: JSON.stringify({
    agent_1: { name: 'X', owner_email: 'ops@contesta.test', lang: 'es', overage: false, trial: true, trial_start: '2026-12-01' },
    agent_2: { name: 'Y', owner_email: 'ops@contesta.test', lang: 'es', trial: true },
    nope:    { name: 'Z', owner_email: 'z@z.test', lang: 'fr', overage: true, period_day: 3 } }) });
  const p = h.api.validarClientes().join('\n');
  ['X: owner_email es el correo interno', 'Y: comparte owner_email', 'Y: overage debe ser', 'Y: prueba sin trial_start',
   'Z: la clave debe ser el agent_id', 'Z: lang debe ser', 'Z: overage=true exige stripe_customer'].forEach(x => assert.ok(p.includes(x), 'falta: ' + x));
  const ok = make({ CLIENTS: clients(), ENTRADA_DIRECTA: 'form,stripe' }); assert.strictEqual(ok.api.validarClientes().length, 0);
});
test('Alta: ningún cliente se puede activar mientras se puedan inventar llamadas', () => {
  assert.match(make({ CLIENTS: clients() }).api.validarClientes().join('|'), /^NO ACTIVAR[^|]*$/);
  assert.match(make({ CLIENTS: clients(), RETELL_KEY: 'k' }).api.validarClientes().join('|'), /^NO ACTIVAR/, 'tener la clave no basta: hace falta una llamada real confirmada');
  assert.strictEqual(make({ CLIENTS: clients(), RETELL_KEY: 'k', LLAMADAS_CONFIRMADAS: T }).api.validarClientes().length, 0);
  assert.strictEqual(make({ CLIENTS: '{}' }).api.validarClientes().length, 0);
});
test('Informe semanal: cada dueño recibe solo sus llamadas', () => {
  const h = make({ CLIENTS: clients() }, { now: T });
  h.api.onRetell(retellCall(A, 2, {}, T)); h.api.onRetell(retellCall(A, 3, {}, T)); h.api.onRetell(retellCall(B, 4, {}, T));
  h.mails.length = 0; h.api.informeSemanal();
  const a = h.mails.find(m => m.to === 'dueno@techosuno.test'), b = h.mails.find(m => m.to === 'owner@plumbingtwo.test');
  assert.ok(/Llamadas contestadas: 2/.test(a.body) && /Minutos usados: 5/.test(a.body));
  assert.ok(/Calls answered: 1/.test(b.body) && /Minutes used: 4/.test(b.body));
});
test('Métricas: no cuentan como leads los prospectos de prueba (Descartado)', () => {
  const h = make({ CLIENTS: '{}' }, { now: T });
  h.api.onLead({ business: 'Real', email: 'a@a.test' });
  const real = h.db[h.api.DB.prospectos][0];
  h.db[h.api.DB.prospectos].push({ id: 't', created_time: real.created_time, properties: Object.assign({}, real.properties, { Estado: { status: { name: 'Descartado' } } }) });
  h.api.metricasSemanales();
  const m = h.db[h.api.DB.metricas][0].properties;
  assert.strictEqual(m['Leads nuevos semana'].number, 1);
});

test('Métricas: embudo de ventas (programado no es enviado, etapas acumuladas, por variante, leads Inbound aparte)', () => {
  const h = make({ CLIENTS: '{}' }, { now: T });
  const P = h.db[h.api.DB.prospectos] = [], ct = new Date(T).toISOString();
  const row = (estado, extra) => P.push({ id: 'p' + P.length, created_time: ct, properties: Object.assign({
    Estado: { status: { name: estado } }, Fuente: { select: { name: 'Web' } } }, extra || {}) });
  row('Programado', { Variante: { select: { name: 'A horario' } } });
  row('Contactado', { Variante: { select: { name: 'A horario' } }, 'Coste USD': { number: 0.5 } });
  row('Contactado', { Variante: { select: { name: 'B bilingüe' } }, 'Conversión': { select: { name: 'No interesa' } } });
  row('Respondió', { Variante: { select: { name: 'B bilingüe' } }, 'Conversión': { select: { name: 'Respuesta positiva' } } });
  row('Piloto', { Variante: { select: { name: 'B bilingüe' } }, Demo: { checkbox: true } });
  row('Descartado', { 'Conversión': { select: { name: 'Pago' } } });
  row('Respondió', { Fuente: { select: { name: 'Inbound' } } });
  h.api.metricasSemanales();
  const m = h.db[h.api.DB.metricas][0].properties, n = k => m[k].number;
  assert.deepStrictEqual([n('Programados (no enviados)'), n('Contactados'), n('Respuestas'), n('Respuestas positivas'), n('No interesa'), n('Demos'), n('Pilotos'), n('Pagos'), n('Coste prospección')],
    [1, 4, 3, 2, 1, 1, 1, 0, 0.5]);
  assert.strictEqual(n('Leads nuevos semana'), 1);
  const v = m['Por variante'].rich_text[0].text.content;
  assert.strictEqual(v, 'A horario: 1 contactados, 0 positivas | B bilingüe: 3 contactados, 2 positivas');
});

test('Métricas: embudo por canal, ventanas de 7 y 14 días, aliados y bajas', () => {
  const h = make({ CLIENTS: '{}' }, { now: T });
  const P = h.db[h.api.DB.prospectos] = [], t0 = Date.parse(T), d = n => new Date(t0 - n * 864e5).toISOString();
  const row = (estado, extra, creado) => P.push({ id: 'c' + P.length, created_time: creado || d(1), properties: Object.assign({
    Estado: { status: { name: estado } }, Fuente: { select: { name: 'Web' } } }, extra || {}) });
  const sel = v => ({ select: { name: v } }), dt = v => ({ date: { start: v.slice(0, 10) } });
  row('Contactado', {}, d(30));                                             // correo frío deducido, antiguo
  row('Nuevo', { Fuente: sel('Inbound') }, d(3));                           // autoservicio deducido
  row('Respondió', { Canal: sel('Intención activa'), 'Conversión': sel('Respuesta positiva'), 'Fecha respuesta positiva': dt(d(2)) }, d(10));
  row('Pagando', { Canal: sel('Aliado'), 'Aliado que lo trajo': { rich_text: [] }, 'MRR USD': { number: 197 }, 'Fecha pago': dt(d(12)), 'Fecha prueba': dt(d(40)), 'Coste USD': { number: 21.5 } }, d(45));
  row('Descartado', { Canal: sel('Aliado'), 'Fecha pago': dt(d(60)), 'Fecha baja cliente': dt(d(5)), 'MRR USD': { number: 197 } }, d(70));
  row('Descartado', { Canal: sel('Intención activa') }, d(1));             // prueba: no cuenta
  h.db[h.api.DB.aliados] = [{ id: 'a1', properties: { Estado: { status: { name: 'Investigado' } } } },
    { id: 'a2', properties: { Estado: { status: { name: 'Acuerdo' } }, 'Clientes referidos': { number: 1 } } }];
  h.api.metricasSemanales();
  const m = h.db[h.api.DB.metricas][0].properties, t = k => m[k].rich_text[0].text.content;
  assert.strictEqual(t('Por canal'), 'Intención activa: 1 verificados, 1 positivas, 0 demos, 0 pruebas, 0 pagos, MRR $0, coste $0 | ' +
    'Aliado: 2 verificados, 2 positivas, 2 demos, 2 pruebas, 2 pagos, MRR $197, coste $21.5 | ' +
    'Autoservicio/inbound: 1 verificados, 0 positivas, 0 demos, 0 pruebas, 0 pagos, MRR $0, coste $0 | ' +
    'Correo frío: 1 verificados, 0 positivas, 0 demos, 0 pruebas, 0 pagos, MRR $0, coste $0');
  assert.strictEqual(t('Últimos 7 días'), 'Intención activa: 0 nuevos, 1 positivas, 0 demos, 0 pruebas, 0 pagos | Autoservicio/inbound: 1 nuevos, 0 positivas, 0 demos, 0 pruebas, 0 pagos');
  assert.strictEqual(t('Últimos 14 días'), 'Intención activa: 1 nuevos, 1 positivas, 0 demos, 0 pruebas, 0 pagos | Aliado: 0 nuevos, 0 positivas, 0 demos, 0 pruebas, 1 pagos | Autoservicio/inbound: 1 nuevos, 0 positivas, 0 demos, 0 pruebas, 0 pagos');
  assert.strictEqual(t('Aliados'), 'Investigado 1, Acuerdo 1; clientes referidos 1');
  assert.strictEqual(m['Bajas clientes'].number, 1);
});
test('Métricas: si la base Aliados no es accesible, la fila se escribe igual', () => {
  const h = make({ CLIENTS: '{}' }, { now: T });
  const orig = h.api.DB.aliados; h.api.DB.aliados = 'no-existe';
  h.api.metricasSemanales(); h.api.DB.aliados = orig;
  const m = h.db[h.api.DB.metricas][0].properties;
  assert.ok(m['Aliados'].rich_text[0].text.content.length > 0);
});

test('Pago: la comisión real se anota aunque la factura no traiga charge (API nueva de Stripe)', () => {
  const h = make({ CLIENTS: '{}' }, { now: T, stripeGet: path => {
    if (path.startsWith('invoice_payments?invoice=in_1')) return { data: [{ payment: { type: 'payment_intent', payment_intent: 'pi_1' } }] };
    if (path.startsWith('payment_intents/pi_1')) return { id: 'pi_1', latest_charge: { balance_transaction: { fee: 601 } } };
  } });
  h.api.registrarPago_({ id: 'in_1', customer: 'cus_X', customer_name: 'Techos Uno', amount_paid: 19700, created: 1797905000,
    lines: { data: [{ amount: 19700, price: { recurring: { interval: 'month' } } }] } });
  const movs = (h.db[h.api.DB.movimientos] || []).map(r => r.properties['Categoría'].select.name + ':' + r.properties['Monto'].number);
  assert.ok(movs.includes('Suscripción:197'), movs.join(','));
  assert.ok(movs.includes('Comisiones Stripe:6.01'), movs.join(','));
});

/* ---------- Formulario de la web ---------- */
const lead = (o = {}) => Object.assign({ name: 'Ana Ficticia', business: 'Techos Ficticios', phone: '(210) 555-0100', email: 'ana@ficticia.test', trade: 'Techos', state: 'TX',
  language: 'Español', message: 'Hola, ¿precio?', contact_pref: 'phone', consent: 'yes', lang: 'es', page: '/es/', website: '' }, o);
const enviar = (h, b) => JSON.parse(h.api.doPost({ parameter: { src: 'form' }, postData: { contents: JSON.stringify(b) } }).s);
const pros = h => h.db[h.api.DB.prospectos] || [];
test('Formulario: un prospecto correcto llega al correo y a Notion con consentimiento, idioma y preferencia', () => {
  const h = make(); assert.deepStrictEqual(enviar(h, lead()), { ok: true });
  assert.strictEqual(h.mails.length, 1); assert.ok(/Prefiere: teléfono[\s\S]*Consentimiento: sí, 20/.test(h.mails[0].body));
  const p = pros(h)[0].properties; assert.strictEqual(p.Idioma.select.name, 'ES'); assert.strictEqual(p.Estado.status.name, 'Respondió');
  assert.ok(/por teléfono/.test(p['Próximo paso'].rich_text[0].text.content));
});
test('Formulario: sin consentimiento, incompleto o mal escrito se rechaza en el servidor y no guarda nada', () => {
  const h = make();
  for (const o of [{ consent: 'no' }, { consent: undefined }]) assert.strictEqual(enviar(h, lead(o)).error, 'consentimiento');
  for (const o of [{ name: '' }, { business: ' ' }, { phone: '', email: '' }, { phone: '12' }, { email: 'no-es-email' }, { email: 'a@b.test,c@d.test' }, { name: { a: 1 } }]) assert.strictEqual(enviar(h, lead(o)).error, 'datos', JSON.stringify(o));
  assert.strictEqual(enviar(h, 'texto').ok, false);
  assert.strictEqual(h.mails.length + pros(h).length, 0);
});
test('Formulario: robot ignorado, campos inventados descartados y longitudes limitadas', () => {
  const h = make(); assert.deepStrictEqual(enviar(h, lead({ website: 'x' })), { ok: true }); assert.deepStrictEqual(enviar(h, lead({ _honey: 'x' })), { ok: true });
  assert.strictEqual(h.mails.length, 0);
  enviar(h, lead({ inventado: 'NO-DEBE-SALIR', business: 'A\nBcc: x' + 'z'.repeat(500), message: 'm'.repeat(9000) }));
  assert.ok(!/NO-DEBE-SALIR/.test(JSON.stringify([h.mails, h.db]))); assert.ok(!/\n/.test(h.mails[0].subject)); assert.ok(h.mails[0].body.length < 3000);
});
test('Formulario: el doble envío cuenta una vez y el tope por contacto frena la repetición', () => {
  const h = make(); enviar(h, lead()); assert.strictEqual(enviar(h, lead()).duplicado, true);
  assert.strictEqual(h.mails.length, 1); assert.strictEqual(pros(h).length, 1);
  const r = []; for (let i = 0; i < 8; i++) r.push(enviar(h, lead({ message: 'otro ' + i })).error); assert.strictEqual(r.filter(x => x === 'rate').length, 4);
});
test('Formulario: una avalancha no pierde prospectos ni agota el correo', () => {
  const h = make(); for (let i = 0; i < 60; i++) assert.strictEqual(enviar(h, lead({ phone: '210555' + (1000 + i), email: '' })).ok, true);
  assert.strictEqual(pros(h).length, 60); assert.strictEqual(h.mails.length, 31);
  for (let i = 60; i < 210; i++) enviar(h, lead({ phone: '210555' + (1000 + i), email: '' })); assert.strictEqual(pros(h).length, 200);
});
test('Formulario: el posible spam se aparta sin correo y sin perderse', () => {
  const h = make(); enviar(h, lead({ message: 'http://a.test http://b.test www.c.test' }));
  assert.strictEqual(h.mails.length, 0); assert.strictEqual(pros(h)[0].properties.Prioridad.select.name, 'Baja');
});
test('Formulario: si falla Notion o el correo, se guarda y se reintenta sin repetir lo ya hecho', () => {
  let notion = true, correo = false;
  const h = make({}, { fetch: u => (notion && u.includes('api.notion.com') ? { code: 502, body: '{}' } : null), correoCaido: () => correo });
  assert.deepStrictEqual(enviar(h, lead()), { ok: true, pendiente: true }); assert.strictEqual(h.mails.length, 1);
  assert.strictEqual(enviar(h, lead()).duplicado, true);
  h.api.vigilarReceptor(); assert.ok(h.mails.some(m => /sin entregar/.test(m.body)));
  notion = false; h.mails.length = 0; h.api.vigilarReceptor(); assert.strictEqual(pros(h).length, 1); assert.strictEqual(h.mails.length, 0);
  assert.ok(!Object.keys(h.store).some(k => k.startsWith('lead_')));
  correo = true; assert.strictEqual(enviar(h, lead({ message: 'dos' })).pendiente, true); assert.strictEqual(pros(h).length, 2);
  correo = false; h.api.vigilarReceptor(); assert.strictEqual(h.mails.length, 1); assert.strictEqual(pros(h).length, 2);
});
test('Errores: el registro no guarda correos, teléfonos ni claves', () => {
  const h = make(); const s = h.api.sinDatos_('Notion 400: ana@ficticia.test (210) 555-0100 ntn_abc123');
  assert.ok(!/ana@|555|abc123/.test(s), s);
});

/* ---------- Llamadas confirmadas con Retell (llamadas.gs). Retell simulado: solo conoce las llamadas de "reales". ---------- */
function conRetell(props = {}, opts = {}) {
  const reales = {}, pedidos = [], est = { codigo: 200, notion: true };
  const h = make(Object.assign({ CLIENTS: clients(), RETELL_KEY: 'key_buena' }, props), Object.assign({ now: T, fetch: (u, o) => {
    if (u.startsWith('https://api.notion.com/') && !est.notion) return { code: 500, body: '{}' };
    if (!u.startsWith('https://api.retellai.com/')) return null;
    pedidos.push(u);
    if (est.caido) throw new Error('Address unavailable');
    if (est.codigo !== 200) return { code: est.codigo, body: '{}' };
    if (o.headers.Authorization !== 'Bearer key_buena') return { code: 401, body: '{}' };
    if (u.endsWith('/v3/list-calls')) {
      const f = JSON.parse(o.payload).filter_criteria, [desde, hasta] = f.start_timestamp.value, ag = f.agent.map(x => x.agent_id);
      return { code: 200, body: JSON.stringify({ has_more: false, items: Object.values(reales).filter(c => ag.includes(c.agent_id) && c.start_timestamp >= desde && c.start_timestamp <= hasta) }) };
    }
    const c = reales[decodeURIComponent(u.split('/get-call/')[1])];
    return c ? { code: 200, body: JSON.stringify(c) } : { code: 422, body: '{"status":"error","message":"Cannot find requested asset under given api key."}' };
  } }, opts));
  const nueva = (agente, extra = {}) => { const c = retellCall(agente, 2, {}, T); c.call.call_id = 'call_real_' + Object.keys(reales).length; Object.assign(c.call, extra); reales[c.call.call_id] = c.call; return c; };
  const post = (b, k) => JSON.parse(h.api.doPost({ parameter: Object.assign({ src: 'retell' }, k ? { k } : {}), postData: { contents: JSON.stringify(b) } }).s);
  return Object.assign(h, { reales, pedidos, est, nueva, post, filas: () => h.db[h.api.DB.llamadas] || [] });
}
const falsa = (n, agente = A) => { const c = retellCall(agente, 2, {}, T); c.call.call_id = 'call_falsa_' + n; return c; };

test('Llamadas: una real llega una vez al dueño y a Notion, aunque Retell repita el aviso 20 veces', () => {
  const h = conRetell(), c = h.nueva(A);
  for (let i = 0; i < 20; i++) assert.strictEqual(h.post(c).ok, true);
  assert.strictEqual(h.mails.length, 1); assert.strictEqual(h.mails[0].to, 'dueno@techosuno.test'); assert.strictEqual(h.filas().length, 1);
  assert.strictEqual(h.pedidos.length, 1); assert.ok(h.store.LLAMADAS_CONFIRMADAS);
});
test('Llamadas: 30 inventadas con un agent_id real se rechazan todas, sin correo ni fila', () => {
  const h = conRetell({ WEBHOOK_KEY: 'clave' });
  for (let i = 0; i < 30; i++) assert.strictEqual(h.post(falsa(i), i % 2 ? 'clave' : '').error, 'desconocida');
  assert.strictEqual(h.mails.length, 0); assert.strictEqual(h.filas().length, 0); assert.ok(!h.store.LLAMADAS_CONFIRMADAS);
});
test('Llamadas: del aviso solo se usa el identificador; los datos cambiados no entran', () => {
  const h = conRetell(), c = JSON.parse(JSON.stringify(h.nueva(A)));
  c.call.agent_id = B; c.call.from_number = '+19005550100'; c.call.duration_ms = 9e6; c.call.call_analysis.custom_analysis_data.caller_name = 'Atacante';
  assert.strictEqual(h.post(c).ok, true);
  assert.deepStrictEqual(h.mails.map(m => m.to), ['dueno@techosuno.test']); assert.ok(!/Atacante|900555/.test(JSON.stringify([h.mails, h.filas()])));
  assert.strictEqual(h.filas()[0].properties['Minutos'].number, 2);
});
test('Llamadas: una real de un agente que no es nuestro no entra', () => {
  const h = conRetell(), c = JSON.parse(JSON.stringify(h.nueva('agent_ajeno')));
  assert.strictEqual(h.post(c).ok, false); c.call.agent_id = A; assert.strictEqual(h.post(c).error, 'desconocida'); assert.strictEqual(h.mails.length, 0);
});
test('Llamadas: avisos raros o identificadores manipulados no llegan a consultar a Retell', () => {
  const h = conRetell();
  for (const b of [null, [], {}, { event: 'call_started', call: falsa(1).call }, { event: 'call_analyzed' }, ...['', 'corto', '../../list-agents', 'a'.repeat(101), 7, { x: 1 }].map(id => { const c = falsa(1); c.call.call_id = id; return c; })]) h.post(b);
  assert.strictEqual(h.pedidos.length, 0); assert.strictEqual(h.mails.length, 0); assert.strictEqual(h.filas().length, 0);
});
test('Llamadas: sin clave o con una que no vale no entra ninguna, se avisa una vez y se recuperan al corregirla', () => {
  for (const mala of ['', 'key_mala']) {
    const h = conRetell({ RETELL_KEY: mala }), c = h.nueva(A);
    for (let i = 0; i < 3; i++) assert.strictEqual(h.post(c).error, 'clave');
    assert.deepStrictEqual(h.mails.map(m => m.to), ['ops@contesta.test']); assert.strictEqual(h.filas().length, 0);
    h.store.RETELL_KEY = 'key_buena'; h.api.vigilarReceptor();
    assert.strictEqual(h.filas().length, 1); assert.strictEqual(h.mails.filter(m => m.to === 'dueno@techosuno.test').length, 1);
  }
});
test('Llamadas: si Retell o Notion fallan, vigilarReceptor la recupera sin repetir el correo', () => {
  for (const romper of [e => { e.codigo = 500; }, e => { e.caido = true; }, e => { e.notion = false; }]) {
    const h = conRetell(), c = h.nueva(A); romper(h.est);
    assert.strictEqual(h.post(c).ok, false); assert.strictEqual(h.filas().length, 0);
    Object.assign(h.est, { codigo: 200, caido: false, notion: true });
    h.api.vigilarReceptor(); h.api.vigilarReceptor(); h.post(c);
    assert.strictEqual(h.filas().length, 1); assert.strictEqual(h.mails.filter(m => m.to === 'dueno@techosuno.test').length, 1);
  }
});
test('Llamadas: una avalancha no agota las consultas y la llamada real de esa hora se recupera', () => {
  const h = conRetell();
  for (let i = 0; i < 1000; i++) h.post(falsa(i));
  assert.ok(h.pedidos.length <= 300);
  assert.strictEqual(h.post(h.nueva(A)).error, 'rate');
  h.api.vigilarReceptor();
  assert.strictEqual(h.filas().length, 1); assert.ok(h.mails.some(m => m.to === 'ops@contesta.test' && /no reconoce/.test(m.body)));
});
test('Llamadas: la respuesta y el registro de errores no exponen datos ni la clave', () => {
  const h = conRetell(), c = h.nueva(A); h.est.notion = false;
  const r = JSON.stringify(h.post(c)); assert.strictEqual(r, '{"ok":false,"error":"proceso"}');
  assert.ok(!/key_buena|5550100/.test(JSON.stringify(h.mails.filter(m => m.to === 'ops@contesta.test'))));
});

results.forEach(r => console.log(r[0] + '  ' + r[1]));
const f = results.filter(r => r[0] === 'FALLA').length;
console.log(`\n${results.length - f}/${results.length} pruebas pasan`);
process.exit(f ? 1 : 0);
