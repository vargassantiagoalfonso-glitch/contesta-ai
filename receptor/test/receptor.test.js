import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Response } from 'miniflare';
import { alta, CLIENTES, contacto, deForm, deRetell, deStripe, evento, factura, llamada, montar, ORIGEN, SEC, sobre } from './banco.js';

const prueba = (nombre, fn, o) => test(nombre, async () => { const b = await montar(o); try { await fn(b); } finally { await b.cerrar(); } });
/** Nada pasó: ni sobre al Apps Script, ni correo, ni fila. */
async function sinEfecto(b) { await b.vaciar(); assert.equal(b.sobres.length, 0); assert.equal(b.google.mails.length, 0); assert.deepEqual(b.google.db, {}); }

/* ===== Retell ===== */
prueba('Retell legítimo: avisa solo al dueño correcto, con acentos, y guarda la llamada', async b => {
  assert.equal((await deRetell(b, llamada())).status, 200); await b.vaciar();
  assert.deepEqual(b.google.mails.map(m => m.to), ['dueno@techosuno.test']);
  assert.match(b.google.mails[0].body, /José Núñez 🏠[\s\S]*Gotera en el baño/);
  assert.equal(b.filas('llamadas').length, 1);
});
prueba('Retell: datos mínimos, la transcripción y la grabación no salen del receptor', async b => {
  await deRetell(b, llamada()); await b.vaciar();
  assert.doesNotMatch(b.sobres[0], /PRIVADA/);
});
prueba('Retell: una llamada muy larga (3 MB de transcripción) no se pierde', async b => {
  const c = JSON.parse(llamada()); c.call.transcript = 'palabra '.repeat(400000);
  assert.equal((await deRetell(b, JSON.stringify(c))).status, 200); await b.vaciar(); assert.equal(b.google.mails.length, 1); assert.ok(b.sobres[0].length < 3000);
});
prueba('Retell falso: conocer el agent_id no basta (sin firma, clave ajena, firma inventada)', async b => {
  const c = llamada();
  for (const o of [{ firma: null }, { clave: 'key_de_otra_cuenta_123456' }, { firma: 'v=1,d=00' }, { firma: `v=${Date.now()},d=${'0'.repeat(64)}` }, { firma: 'basura' }])
    assert.equal((await deRetell(b, c, o)).status, 401);
  await sinEfecto(b);
});
prueba('Retell: cuerpo alterado o reescrito tras firmar se rechaza', async b => {
  const c = llamada();
  assert.equal((await deRetell(b, c, { enviado: c.replace('agent_uno', 'agent_dos') })).status, 401);
  assert.equal((await deRetell(b, c, { enviado: JSON.stringify(JSON.parse(c), null, 1) })).status, 401);
  await sinEfecto(b);
});
prueba('Retell anti-repetición: firma correcta pero de hace 6 minutos (o futura) se rechaza', async b => {
  for (const d of [-6, 6]) assert.equal((await deRetell(b, llamada(), { ts: Date.now() + d * 60000 })).status, 401);
  await sinEfecto(b);
});
prueba('Retell duplicado: reenvío y 20 copias a la vez dejan un solo aviso y una sola fila', async b => {
  const c = llamada();
  const r = await Promise.all(Array.from({ length: 20 }, () => deRetell(b, c)));
  assert.ok(r.every(x => x.status === 200)); await b.vaciar();
  assert.equal((await deRetell(b, c)).status, 200); await b.vaciar();
  assert.equal(b.sobres.length, 1); assert.equal(b.google.mails.length, 1); assert.equal(b.filas('llamadas').length, 1);
});
prueba('Retell: otros eventos firmados se confirman y se ignoran', async b => {
  assert.equal((await deRetell(b, llamada({ event: 'call_started' }))).status, 200); await sinEfecto(b);
});
prueba('Aislamiento: dos clientes reciben cada uno lo suyo y un agente desconocido solo va al correo interno', async b => {
  await deRetell(b, llamada({ id: 'c1', datos: { problem: 'SOLO-UNO' } }));
  await deRetell(b, llamada({ id: 'c2', agente: 'agent_dos', datos: { problem: 'SOLO-DOS' } }));
  await deRetell(b, llamada({ id: 'c3', agente: 'agent_raro', datos: { problem: 'RARO' } })); await b.vaciar();
  const a = Object.fromEntries(b.google.mails.map(m => [m.to, m.body]));
  assert.match(a['dueno@techosuno.test'], /SOLO-UNO/); assert.doesNotMatch(a['dueno@techosuno.test'], /SOLO-DOS|RARO/);
  assert.match(a['owner@plumbingtwo.test'], /SOLO-DOS/); assert.doesNotMatch(a['owner@plumbingtwo.test'], /SOLO-UNO|RARO/);
  assert.match(a['ops@contesta.test'], /RARO/);
});

/* ===== Stripe ===== */
prueba('Stripe legítimo: alta crea el cliente y envía una bienvenida', async b => {
  assert.equal((await deStripe(b, evento('checkout.session.completed', alta()))).status, 200); await b.vaciar();
  assert.equal(b.filas('clientes').length, 1);
  assert.deepEqual(b.google.mails.map(m => m.to).sort(), ['ana@techosuno.test', 'ops@contesta.test']);
  assert.match(JSON.stringify(b.filas('clientes')[0]), /ACEPTA \$0\.30/);
  assert.doesNotMatch(b.sobres[0], /PRIVADA/);
});
prueba('Stripe: factura con la API actual separa cuota ($197) y minutos extra ($9)', async b => {
  await deStripe(b, evento('invoice.paid', factura())); await b.vaciar();
  assert.deepEqual(b.filas('movimientos').map(r => [r.properties['Categoría'].select.name, r.properties['Monto'].number]), [['Suscripción', 197], ['Minutos extra', 9]]);
});
prueba('Stripe falso: sin firma, secreto ajeno, cuerpo alterado, firma de hace 6 min o clave antigua en la URL', async b => {
  const c = evento('invoice.paid', factura());
  assert.equal((await deStripe(b, c, { firma: null })).status, 401);
  assert.equal((await deStripe(b, c, { clave: 'whsec_de_otra_cuenta_1234' })).status, 401);
  assert.equal((await deStripe(b, c, { enviado: c.replace('20600', '1') })).status, 401);
  assert.equal((await deStripe(b, c, { ts: Math.floor(Date.now() / 1000) - 360 })).status, 401);
  assert.equal((await b.enviar('/stripe?k=cualquiera&src=stripe', c)).status, 401);
  await sinEfecto(b);
});
prueba('Stripe duplicado: mismo evento repetido y otro evento de la misma factura cuentan una vez', async b => {
  const c = evento('invoice.paid', factura());
  await deStripe(b, c); await deStripe(b, c); await deStripe(b, evento('invoice.paid', factura(), { id: 'evt_2' })); await b.vaciar();
  assert.equal(b.sobres.length, 1); assert.equal(b.filas('movimientos').length, 2);
});
prueba('Stripe: cada intento de cobro fallido avisa, pero cada uno una sola vez', async b => {
  for (const n of [1, 1, 2]) await deStripe(b, evento('invoice.payment_failed', factura({ amount_paid: 0, attempt_count: n }), { id: 'evt_f' + n }));
  await b.vaciar(); assert.equal(b.google.mails.filter(m => /Pago fallido/.test(m.subject)).length, 2);
});
prueba('Stripe: un evento real no entra en el entorno de pruebas', async b => {
  assert.equal((await deStripe(b, evento('invoice.paid', factura(), { livemode: true }))).cuerpo.error, 'modo_equivocado'); await sinEfecto(b);
});
prueba('Stripe: un evento de prueba no entra en producción', async b => {
  assert.equal((await deStripe(b, evento('invoice.paid', factura()))).cuerpo.error, 'modo_equivocado'); await sinEfecto(b);
}, { vars: { STRIPE_LIVEMODE: 'true' } });

/* ===== Formulario ===== */
prueba('Formulario legítimo: llega el correo y el prospecto, sin el token ni campos desconocidos', async b => {
  const r = await deForm(b, contacto({ inventado: 'X-DESCONOCIDO' }));
  assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), ORIGEN); await b.vaciar();
  assert.equal(b.filas('prospectos').length, 1); assert.equal(b.google.mails.length, 1);
  assert.match(b.google.mails[0].body, /Prefiere: teléfono[\s\S]*Consentimiento: sí/);
  assert.doesNotMatch(b.sobres[0], /X-DESCONOCIDO|token-valido/);
});
prueba('Formulario: sin consentimiento se rechaza en el servidor', async b => {
  for (const consent of ['no', undefined]) assert.equal((await deForm(b, contacto({ consent }))).status, 422);
  await sinEfecto(b);
});

prueba('Formulario: basta con email o con teléfono; sin ninguno, o mal escritos, se rechaza', async b => {
  assert.equal((await deForm(b, contacto({ phone: '' }))).status, 200);
  assert.equal((await deForm(b, contacto({ email: '' }))).status, 200);
  for (const m of [{ phone: '', email: '' }, { email: 'no-es-email' }, { phone: '12' }]) assert.equal((await deForm(b, contacto(m))).status, 422);
});
prueba('Formulario: sin token, token falso, de otra web o de otra acción se rechaza', async b => {
  assert.equal((await deForm(b, contacto({ turnstile: undefined }))).status, 403);
  for (const t of [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, { success: true, hostname: 'otra.test', action: 'lead' }, { success: true, hostname: 'contesta-ai.pages.dev', action: 'otra' }]) {
    b.turnstile = t; assert.equal((await deForm(b, contacto())).status, 403);
  }
  await sinEfecto(b);
});
prueba('Formulario: si Turnstile no responde, no se deja pasar', async b => { b.turnstile = 'caido'; assert.equal((await deForm(b, contacto())).status, 503); await sinEfecto(b); });
prueba('Formulario: otra web, sin origen u otro tipo de contenido se rechaza; la preconsulta solo admite la nuestra', async b => {
  assert.equal((await deForm(b, contacto(), { origin: 'https://malo.test' })).status, 403);
  assert.equal((await deForm(b, contacto(), { origin: '' })).status, 403);
  assert.equal((await deForm(b, contacto(), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await b.pedir('/form', { method: 'OPTIONS', headers: { origin: ORIGEN } })).status, 204);
  assert.equal((await b.pedir('/form', { method: 'OPTIONS', headers: { origin: 'https://malo.test' } })).status, 403);
  await sinEfecto(b);
});
prueba('Formulario: el campo trampa responde bien al robot pero no guarda nada', async b => { assert.equal((await deForm(b, contacto({ website: 'http://spam' }))).status, 200); await sinEfecto(b); });
prueba('Formulario: doble clic no duplica el contacto', async b => {
  await Promise.all([deForm(b, contacto()), deForm(b, contacto())]); await b.vaciar(); assert.equal(b.filas('prospectos').length, 1);
});
prueba('Formulario: límite por minuto y por visitante, sin afectar a otros', async b => {
  const r = []; for (let i = 0; i < 8; i++) r.push((await deForm(b, contacto({ message: 'm' + i }))).status);
  assert.deepEqual(r, [200, 200, 200, 200, 200, 429, 429, 429]);
  assert.equal((await deForm(b, contacto(), { 'cf-connecting-ip': '203.0.113.99' })).status, 200);
});
prueba('Formulario: límite por hora aunque se respete el límite por minuto', async b => {
  const r = []; for (let i = 0; i < 7; i++) r.push((await deForm(b, contacto({ message: 'm' + i }))).status);
  assert.deepEqual(r, [200, 200, 200, 200, 200, 429, 429]);
}, { porMinuto: 100 });
prueba('Formulario: cuerpo demasiado grande, JSON roto o texto no válido se rechaza', async b => {
  assert.equal((await deForm(b, contacto({ message: 'x'.repeat(20000) }))).status, 413);
  assert.equal((await deForm(b, '{roto')).status, 400); assert.equal((await deForm(b, '[]')).status, 400); await sinEfecto(b);
});

/* ===== Fallos, reintentos y observabilidad ===== */
prueba('Google caído, página de error y respuesta sin confirmar: reintenta y entrega una sola vez', async b => {
  b.fallo = n => n <= 3 && { res: [new Response('x', { status: 500 }), new Response('<html>Error</html>'), Response.json({ ok: true })][n - 1] };
  assert.equal((await deRetell(b, llamada())).status, 200); const e = await b.vaciar();
  assert.equal(e.entregados, 1); assert.equal(b.sobres.length, 4); assert.equal(b.google.mails.length, 1);
});
prueba('Google procesa pero se pierde la respuesta: el reintento no repite el aviso', async b => {
  b.fallo = n => n === 1 && { antes: c => b.google.api.doPost({ parameter: {}, postData: { contents: c } }), res: new Response('x', { status: 504 }) };
  await deRetell(b, llamada()); await b.vaciar();
  assert.equal(b.sobres.length, 2); assert.equal(b.google.mails.length, 1); assert.equal(b.filas('llamadas').length, 1);
});
prueba('Notion falla después del correo: se reintenta, se guarda la fila y el dueño recibe un solo aviso', async b => {
  let n = 0; b.api = (u, o) => /v1\/pages$/.test(u) && JSON.parse(o.payload).parent.database_id === b.google.api.DB.llamadas && n++ < 2 ? { code: 502, body: 'x' } : null;
  await deRetell(b, llamada()); await b.vaciar();
  assert.equal(b.sobres.length, 3); assert.equal(b.google.mails.filter(m => m.to === 'dueno@techosuno.test').length, 1); assert.equal(b.filas('llamadas').length, 1);
});
prueba('Alta de Stripe a medias: el reintento completa lo que falta sin repetir cliente ni bienvenida', async b => {
  const real = b.google.mails.push.bind(b.google.mails); let falla = true;
  b.google.mails.push = m => { if (falla && /NUEVA ALTA/.test(m.subject)) { falla = false; throw new Error('cuota'); } return real(m); };
  await deStripe(b, evento('checkout.session.completed', alta())); await b.vaciar();
  assert.equal(b.filas('clientes').length, 1); assert.equal(b.google.mails.length, 2);
});
test('Reinicio del receptor con eventos pendientes: no se pierde ninguno', async () => {
  const persistir = mkdtempSync(join(tmpdir(), 'bandeja-'));
  const a = await montar({ persistir, vars: { REINTENTO_UNIDAD_MS: '60000' } });
  try { a.fallo = () => ({ res: new Response('x', { status: 500 }) }); await deRetell(a, llamada()); assert.equal((await a.estado()).pendientes, 1); } finally { await a.cerrar(); }
  const b = await montar({ persistir });
  try {
    assert.equal((await b.estado()).pendientes, 1);
    await b.pedir('/reintentar', { method: 'POST', headers: { authorization: 'Bearer ' + SEC.ADMIN_TOKEN } });
    await b.vaciar(); assert.equal(b.google.mails.length, 1);
  } finally { await b.cerrar(); }
});
prueba('Tras agotar reintentos queda como perdido, vigilarReceptor avisa una vez y /reintentar lo recupera', async b => {
  b.fallo = () => ({ res: new Response('x', { status: 500 }) }); await deRetell(b, llamada());
  const e = await b.vaciar(); assert.equal(e.muertos, 1); assert.equal(b.sobres.length, 11); assert.equal(e.fallos[0].error, 'http_500');
  Object.assign(b.google.store, { RECEPTOR_URL: 'https://receptor.test', RECEPTOR_ADMIN: SEC.ADMIN_TOKEN });
  b.api = u => u === 'https://receptor.test/estado' ? { code: 200, body: JSON.stringify(e) } : null;
  b.google.api.vigilarReceptor(); b.google.api.vigilarReceptor();
  assert.equal(b.google.mails.filter(m => /revisar/.test(m.subject)).length, 1);
  b.fallo = null; await b.pedir('/reintentar', { method: 'POST', headers: { authorization: 'Bearer ' + SEC.ADMIN_TOKEN } });
  assert.equal((await b.vaciar()).entregados, 1); assert.equal(b.google.mails.filter(m => m.to === 'dueno@techosuno.test').length, 1);
}, { vars: { REINTENTO_UNIDAD_MS: '0.01' } });
prueba('Sin secretos configurados todo se rechaza', async b => {
  assert.equal((await deRetell(b, llamada())).status, 503); assert.equal((await deStripe(b, evento('invoice.paid', factura()))).status, 503);
  assert.equal((await deForm(b, contacto())).status, 503); assert.equal((await b.pedir('/estado', { headers: { authorization: 'Bearer ' } })).status, 503);
}, { vars: { RETELL_WEBHOOK_KEY: '', STRIPE_WEBHOOK_SECRET: '', TURNSTILE_SECRET: '', ADMIN_TOKEN: '' } });
prueba('Rutas: lo desconocido da 404, GET en una entrada 405, y /estado y /reintentar exigen la clave', async b => {
  for (const [r, s] of [['/', 404], ['/constructor', 404], ['/retell', 405], ['/estado', 401], ['/salud', 200]]) assert.equal((await b.pedir(r)).status, s, r);
  assert.equal((await b.pedir('/reintentar', { method: 'POST', headers: { authorization: 'Bearer mala' } })).status, 401);
});
prueba('Los registros y el estado no contienen datos personales ni secretos, y cuentan los rechazos', async b => {
  await deRetell(b, llamada()); await deStripe(b, evento('checkout.session.completed', alta())); await deForm(b, contacto()); await deRetell(b, llamada(), { firma: null });
  const e = await b.vaciar(); assert.equal(e.rechazos_24h['retell:sin_firma'], 1);
  const todo = b.registros.join('') + JSON.stringify(e); assert.match(todo, /entregado/);
  for (const x of ['José', '555', 'Ana', 'pena.test', 'techosuno', 'Gotera', '203.0.113', ...Object.values(SEC)]) assert.ok(!todo.includes(x), 'aparece: ' + x);
});

/* ===== Puente dentro del Apps Script ===== */
prueba('Puente: sobre sin firma, alterado, caducado, con otro secreto o de origen raro se rechaza', async b => {
  const p = (s, q = {}) => JSON.parse(b.google.api.doPost({ parameter: q, postData: { contents: JSON.stringify(s) } }).s);
  assert.equal(p(sobre({ firma: '' })).error, 'firma'); assert.equal(p(sobre({ secreto: 'x'.repeat(40) })).error, 'firma');
  assert.equal(p({ ...sobre(), clave: 'otra' }).error, 'firma'); assert.equal(p(sobre({ ts: Date.now() - 6 * 60000 })).error, 'caducado');
  assert.equal(p(sobre({ src: 'raro' })).error, 'origen'); assert.equal(p({ puente: 'v1' }).error, 'formato');
  assert.equal(b.google.mails.length, 0);
  const s = sobre(); assert.equal(p(s).ok, true); assert.equal(p(s).duplicado, true); assert.equal(b.google.mails.length, 1);
});
prueba('Puente: con la entrada directa cerrada, la URL pública antigua ya no acepta nada', async b => {
  for (const src of ['retell', 'form', 'stripe']) assert.equal(JSON.parse(b.google.api.doPost({ parameter: { src }, postData: { contents: src === 'form' ? JSON.stringify(contacto()) : llamada() } }).s).ok, false);
  assert.equal(b.google.mails.length, 0);
});
prueba('Vuelta atrás: con la entrada directa abierta, Retell y el formulario siguen como hoy', async b => {
  b.api = u => (u.startsWith('https://api.retellai.com/v2/get-call/') ? { code: 200, body: JSON.stringify(JSON.parse(llamada({ id: 'call_prueba_1' })).call) } : null);
  for (const src of ['retell', 'form']) assert.equal(JSON.parse(b.google.api.doPost({ parameter: { src }, postData: { contents: src === 'form' ? JSON.stringify(contacto()) : llamada({ id: 'call_prueba_1' }) } }).s).ok, true);
  assert.equal(b.google.mails.length, 2);
}, { props: { ENTRADA_DIRECTA: 'form,retell,stripe', CLIENTS: JSON.stringify(CLIENTES), RETELL_KEY: 'key_prueba' } });
prueba('Puente: sin secreto configurado no se acepta ningún sobre', async b => {
  assert.equal(JSON.parse(b.google.api.doPost({ parameter: {}, postData: { contents: JSON.stringify(sobre()) } }).s).error, 'sin_configurar');
}, { props: { PUENTE_SECRETO: '' } });
