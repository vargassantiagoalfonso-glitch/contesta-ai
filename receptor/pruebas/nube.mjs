// Prueba el receptor en un entorno aislado, con datos inventados y secretos aleatorios que solo existen durante la prueba.
//   node pruebas/nube.mjs --local      en este equipo (wrangler dev)
//   node pruebas/nube.mjs --temporal   en una cuenta temporal de Cloudflare, sin usuario ni tarjeta, que se borra al terminar
// La opción temporal implica aceptar los términos de Cloudflare: exige ACEPTO_TERMINOS_CLOUDFLARE=si, que decide el titular.
import { execFileSync, spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sign as firmarRetell } from 'retell-sdk/lib/webhook_auth';
import Stripe from 'stripe';

const temporal = process.argv.includes('--temporal');
if (!temporal && !process.argv.includes('--local')) { console.error('Indica --local o --temporal'); process.exit(2); }
if (temporal && process.env.ACEPTO_TERMINOS_CLOUDFLARE !== 'si') { console.error('Falta la autorización: ACEPTO_TERMINOS_CLOUDFLARE=si'); process.exit(2); }

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CONF = ['--config', 'pruebas/nube/wrangler.toml'];
const WRANGLER = join(RAIZ, 'node_modules/wrangler/bin/wrangler.js');
const azar = () => randomBytes(24).toString('hex');
const SEC = {
  RETELL_WEBHOOK_KEY: 'key_' + azar(), STRIPE_WEBHOOK_SECRET: 'whsec_' + azar(), BRIDGE_SECRET: azar(), ADMIN_TOKEN: azar(),
  TURNSTILE_SECRET: '1x0000000000000000000000000000000AA', // clave pública de pruebas de Cloudflare
  BRIDGE_URL: 'https://script.google.com/macros/s/SANDBOX/exec', // nunca se llama: la atiende el puente simulado
};
const carpeta = mkdtempSync(join(tmpdir(), 'sandbox-'));
const archivo = join(carpeta, 'secretos.env');
writeFileSync(archivo, Object.entries(SEC).map(([k, v]) => `${k}=${v}`).join('\n'), { mode: 0o600 });
// La salida de wrangler incluye un enlace para quedarse con la cuenta: nunca se muestra entera.
const ocultar = s => String(s).replace(/https?:\/\/\S+/g, '[enlace oculto]').replace(/[\w-]{32,}/g, '[oculto]');
const espera = ms => new Promise(r => setTimeout(r, ms));

let base, dev;
async function encender() {
  if (temporal) {
    let salida;
    try { salida = execFileSync(process.execPath, [WRANGLER, 'deploy', '--temporary', ...CONF, '--secrets-file', archivo], { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { throw new Error('No se pudo desplegar: ' + ocultar(`${e.stdout}\n${e.stderr}`).slice(-1500)); }
    base = salida.match(/https:\/\/contesta-ai-sandbox-receptor\.[\w.-]+\.workers\.dev/)?.[0];
    if (!base) throw new Error('El despliegue no devolvió una dirección: ' + ocultar(salida).slice(-1500));
  } else {
    base = 'http://127.0.0.1:8791';
    dev = spawn(process.execPath, [WRANGLER, 'dev', ...CONF, '--port', '8791', '--env-file', archivo, '--persist-to', join(carpeta, 'estado')], { cwd: RAIZ, stdio: 'ignore' });
  }
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/salud')).status === 200) return; } catch { /* aún arrancando */ } await espera(1000); }
  throw new Error('El receptor no arrancó');
}
function apagar() {
  if (dev) dev.kill('SIGTERM');
  rmSync(carpeta, { recursive: true, force: true });
  if (!temporal || !base) return;
  try { execFileSync(process.execPath, [WRANGLER, 'delete', '--temporary', '--force', ...CONF], { cwd: RAIZ, stdio: 'ignore' }); anotar('El Worker temporal se borró al terminar.'); }
  catch { anotar('No se pudo borrar el Worker temporal: Cloudflare lo elimina solo antes de 60 minutos.'); }
}

/* ---------- emisores: datos inventados, firmados con los SDK oficiales ---------- */
const admin = { authorization: 'Bearer ' + SEC.ADMIN_TOKEN };
const enviar = async (ruta, body, headers = {}) => (await fetch(base + ruta, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } })).status;
const llamada = (id, extra = {}) => JSON.stringify({ event: 'call_analyzed', call: { call_id: id, agent_id: 'agent_sandbox', from_number: '+12105550100', duration_ms: 1000, transcript: 'NO-DEBE-SALIR', call_analysis: { custom_analysis_data: { caller_name: 'José Núñez 🏠' } }, ...extra } });
const retell = async (cuerpo, o = {}) => enviar('/retell', o.enviado ?? cuerpo, { 'x-retell-signature': o.firma ?? await firmarRetell(cuerpo, SEC.RETELL_WEBHOOK_KEY) });
const factura = (evento, o = {}) => JSON.stringify({ id: evento, object: 'event', livemode: false, type: 'invoice.paid', created: 1, data: { object: { id: o.id || 'in_sandbox', customer: 'cus_sandbox', amount_paid: 19700, currency: 'usd', lines: { data: [] } } }, ...o.evento });
const stripe = async (cuerpo, clave = SEC.STRIPE_WEBHOOK_SECRET) => enviar('/stripe', cuerpo, { 'stripe-signature': await Stripe.webhooks.generateTestHeaderStringAsync({ payload: cuerpo, secret: clave }) });
const form = (datos, origin = 'https://contesta-ai.pages.dev') => enviar('/form', JSON.stringify({ name: 'Prueba', business: 'Sandbox', phone: '2105550100', turnstile: 'XXXX.DUMMY.TOKEN.XXXX', ...datos }), { origin });
const entregas = async () => (await fetch(base + '/sandbox/entregas', { headers: admin })).json();
async function entregado(clave, segundos = 20) {
  for (let i = 0; i < segundos; i++) { const v = (await entregas()).find(x => x.clave === clave); if (v?.entregas) return v; await espera(1000); }
  throw new Error('No se entregó ' + clave);
}

/* ---------- pruebas ---------- */
const lineas = []; let fallos = 0;
const anotar = s => { lineas.push(s); console.log(s); };
const igual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`se obtuvo ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`); };
async function prueba(nombre, hacer) {
  try { await hacer(); anotar('- ✅ ' + nombre); } catch (e) { fallos++; anotar(`- ❌ ${nombre}: ${ocultar(e.message)}`); }
}

async function probar() {
  // Se envía primero porque su reintento tarda un minuto; se comprueba al final, mientras corre lo demás.
  const conFallo = await retell(llamada('call_falla'));
  await prueba('Retell falso rechazado: sin firma, firma inventada, cuerpo alterado y firma de hace 10 minutos', async () => {
    const c = llamada('call_falsa'), ts = Date.now() - 600_000;
    const vieja = `v=${ts},d=${createHmac('sha256', SEC.RETELL_WEBHOOK_KEY).update(c + ts).digest('hex')}`;
    igual([await enviar('/retell', c), await retell(c, { firma: `v=${Date.now()},d=${'0'.repeat(64)}` }), await retell(c, { enviado: c.replace('1000', '9000') }), await retell(c, { firma: vieja })], [401, 401, 401, 401]);
  });
  await prueba('Retell legítimo entregado con firma correcta, acentos intactos y sin transcripción', async () => {
    igual(await retell(llamada('call_buena')), 200);
    const v = await entregado('retell:call_analyzed:call_buena');
    igual([JSON.parse(v.datos).call.call_analysis.custom_analysis_data.caller_name, v.datos.includes('NO-DEBE-SALIR')], ['José Núñez 🏠', false]);
  });
  await prueba('Duplicados: 10 envíos a la vez de la misma llamada se entregan una sola vez', async () => {
    igual(await Promise.all(Array.from({ length: 10 }, () => retell(llamada('call_repetida')))), Array(10).fill(200));
    await entregado('retell:call_analyzed:call_repetida'); await espera(3000);
    igual((await entregas()).find(x => x.clave.endsWith('call_repetida')).intentos, 1);
  });
  await prueba('Stripe falso o de modo real rechazado', async () => {
    igual([await enviar('/stripe', factura('evt_1')), await stripe(factura('evt_1'), 'whsec_otra'), await stripe(factura('evt_1', { evento: { livemode: true } }))], [401, 401, 400]);
  });
  await prueba('Stripe legítimo: dos eventos de la misma factura cuentan una vez', async () => {
    igual([await stripe(factura('evt_a')), await stripe(factura('evt_b'))], [200, 200]);
    await entregado('stripe:invoice.paid:in_sandbox'); await espera(3000);
    igual((await entregas()).filter(x => x.src === 'stripe').map(x => x.intentos), [1]);
  });
  await prueba('Llamada de 3 MB aceptada y de 9 MB rechazada', async () => {
    igual([await retell(llamada('call_larga', { transcript: 'x'.repeat(3e6) })), await retell(llamada('call_enorme', { transcript: 'x'.repeat(9e6) }))], [200, 413]);
  });
  await prueba('Formulario: otro origen rechazado y robot ignorado', async () => {
    igual([await form({}, 'https://otra-web.test'), await form({ website: 'http://spam.test' })], [403, 200]);
  });
  // Con Turnstile real responde 403 (válido, pero no es de nuestra web); sin conexión con Turnstile, 503. Nunca deja pasar.
  const conToken = await form({});
  await prueba(conToken === 503 && !temporal ? 'Formulario: sin conexión con Turnstile, rechaza' : 'Formulario: Turnstile real consultado y token que no es de nuestra web rechazado',
    async () => igual(conToken, temporal ? 403 : conToken === 503 ? 503 : 403));
  await prueba('Formulario: límite de envíos por visitante', async () => {
    const r = []; for (let i = 0; i < 40 && !r.includes(429); i++) r.push(await form({ website: 'x' }));
    igual(r.includes(429), true);
  });
  await prueba('Estado y entregas exigen la clave de administración', async () => {
    igual([(await fetch(base + '/estado')).status, (await fetch(base + '/sandbox/entregas')).status, (await fetch(base + '/estado', { headers: admin })).status], [401, 401, 200]);
  });
  await prueba('Si Google falla, se reintenta solo al minuto y se entrega una vez', async () => {
    igual(conFallo, 200);
    const v = await entregado('retell:call_analyzed:call_falla', 100);
    igual([v.intentos, v.entregas], [2, 1]);
  });
  await prueba('Al final no queda nada pendiente ni perdido, y nada falso llegó a entregarse', async () => {
    const e = await (await fetch(base + '/estado', { headers: admin })).json();
    igual([e.pendientes, e.muertos], [0, 0]);
    igual((await entregas()).map(x => x.clave).sort(), ['retell:call_analyzed:call_buena', 'retell:call_analyzed:call_falla', 'retell:call_analyzed:call_larga', 'retell:call_analyzed:call_repetida', 'stripe:invoice.paid:in_sandbox']);
  });
}

try { await encender(); anotar(`## Receptor en entorno ${temporal ? 'temporal de Cloudflare' : 'local'}`); await probar(); }
catch (e) { fallos++; anotar('❌ ' + ocultar(e.message)); }
finally { apagar(); }
anotar(fallos ? `**${fallos} con fallo**` : '**Todo pasó**');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lineas.join('\n') + '\n');
// Una anotación permite leer el resultado sin abrir el registro.
if (process.env.GITHUB_ACTIONS) console.log(`::${fallos ? 'error' : 'notice'} title=Sandbox::${lineas.join('%0A')}`);
process.exit(fallos ? 1 : 0);
