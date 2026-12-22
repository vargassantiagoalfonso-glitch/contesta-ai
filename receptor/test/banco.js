// Banco de pruebas: ejecuta el Worker compilado en workerd (el motor real de Cloudflare) y, detrás, el código real
// del Apps Script con Google, Notion y Stripe simulados. Nada sale a internet ni toca producción.
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { convertV4MiniflareOptions, Log, LogLevel, Miniflare, Response } from 'miniflare';
import { sign as firmarRetell } from 'retell-sdk/lib/webhook_auth';
import Stripe from 'stripe';

const { make } = createRequire(import.meta.url)('../../automatizacion/tests/harness.js');
const DIST = fileURLToPath(new URL('../dist/index.js', import.meta.url));

export const SEC = {
  RETELL_WEBHOOK_KEY: 'key_prueba_retell_0123456789', STRIPE_WEBHOOK_SECRET: 'whsec_prueba_0123456789abcdef',
  TURNSTILE_SECRET: '1x0000000000000000000000000000000AA', BRIDGE_SECRET: 'puente-de-prueba-0123456789-0123456789',
  ADMIN_TOKEN: 'admin-de-prueba-0123456789-0123456789', BRIDGE_URL: 'https://script.google.com/macros/s/PRUEBA/exec',
};
export const ORIGEN = 'https://contesta-ai.pages.dev';
export const CLIENTES = {
  agent_uno: { name: 'Techos Uno', owner_email: 'dueno@techosuno.test', lang: 'es', trial: true, trial_start: new Date().toISOString().slice(0, 10) },
  agent_dos: { name: 'Plumbing Two', owner_email: 'owner@plumbingtwo.test', lang: 'en', trial: true, trial_start: new Date().toISOString().slice(0, 10) },
};

/** o.vars: variables del Worker; o.props: propiedades del Apps Script; o.persistir: carpeta para sobrevivir a un reinicio. */
export async function montar(o = {}) {
  const b = { sobres: [], registros: [], fallo: null, google: null, turnstile: { success: true, hostname: 'contesta-ai.pages.dev', action: 'lead' }, verificaciones: [] };
  b.google = o.google || make({ CLIENTS: JSON.stringify(CLIENTES), PUENTE_SECRETO: SEC.BRIDGE_SECRET, ENTRADA_DIRECTA: 'no', ...o.props }, { fetch: (u, x) => b.api?.(u, x) });
  const respuestas = new Map();
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: DIST, compatibilityDate: '2026-12-01',
    bindings: { STRIPE_LIVEMODE: 'false', FORM_ORIGINS: ORIGEN, REINTENTO_UNIDAD_MS: '20', ...SEC, ...o.vars },
    durableObjects: { BANDEJA: { className: 'Bandeja', useSQLite: true } }, resourcePersistencePath: o.persistir,
    ratelimits: { LIMITE_FORM: { namespace_id: '1', simple: { limit: o.porMinuto || 5, period: 60 } }, LIMITE_RECHAZOS: { namespace_id: '2', simple: { limit: 10, period: 60 } } },
    log: new Log(LogLevel.NONE), handleRuntimeStdio: (out, err) => { for (const s of [out, err]) s.on('data', d => b.registros.push(String(d))); },
    async outboundService(req) {
      const u = new URL(req.url);
      if (u.hostname === 'challenges.cloudflare.com') {
        b.verificaciones.push(await req.json());
        return b.turnstile === 'caido' ? new Response('x', { status: 502 }) : Response.json(b.turnstile);
      }
      if (u.hostname === 'script.google.com') {
        const cuerpo = await req.text(); b.sobres.push(cuerpo);
        const fallo = b.fallo?.(b.sobres.length); if (fallo) { if (fallo.antes) fallo.antes(cuerpo); return fallo.res; }
        const clave = String(respuestas.size);
        respuestas.set(clave, b.google.api.doPost({ parameter: {}, postData: { contents: cuerpo } }).s);
        // Google contesta con una redirección a googleusercontent, igual que en la realidad.
        return new Response(null, { status: 302, headers: { location: 'https://script.googleusercontent.com/r?k=' + clave } });
      }
      if (u.hostname === 'script.googleusercontent.com') return new Response(respuestas.get(u.searchParams.get('k')), { headers: { 'content-type': 'application/json' } });
      throw new Error('Salida no prevista: ' + req.url);
    },
  }));
  await mf.ready;
  b.pedir = (ruta, init = {}) => mf.dispatchFetch('https://receptor.test' + ruta, { redirect: 'manual', ...init });
  b.enviar = async (ruta, body, headers = {}) => { const r = await b.pedir(ruta, { method: 'POST', body, headers }); return { status: r.status, cuerpo: await r.json(), headers: r.headers }; };
  b.estado = async () => (await b.pedir('/estado', { headers: { authorization: 'Bearer ' + SEC.ADMIN_TOKEN } })).json();
  /** Espera a que la bandeja quede vacía (todo entregado o dado por perdido). */
  b.vaciar = async () => { for (let i = 0; i < 200; i++) { const e = await b.estado(); if (!e.pendientes) return e; await new Promise(r => setTimeout(r, 25)); } throw new Error('La bandeja no se vació: ' + JSON.stringify(await b.estado())); };
  b.filas = nombre => b.google.db[b.google.api.DB[nombre]] || [];
  b.mf = mf; b.cerrar = () => mf.dispose();
  return b;
}

/* ---------- emisores: firman como Retell y Stripe de verdad (con sus SDK) ---------- */
export function llamada(o = {}) {
  const fin = Date.now();
  return JSON.stringify({ event: o.event || 'call_analyzed', call: {
    call_id: o.id || 'call_1', agent_id: o.agente || 'agent_uno', from_number: '+12105550100', to_number: '+12105550199',
    start_timestamp: fin - 120000, end_timestamp: fin, duration_ms: 120000,
    transcript: 'TRANSCRIPCION-PRIVADA', recording_url: 'https://grabacion.test/PRIVADA.wav',
    call_analysis: { call_summary: 'Resumen', custom_analysis_data: { caller_name: 'José Núñez 🏠', problem: 'Gotera en el baño', is_urgent: true, resumen_para_el_dueno: 'Pide visita mañana', ...o.datos } },
  } });
}
export const deRetell = async (b, cuerpo, o = {}) => b.enviar('/retell', o.enviado ?? cuerpo, {
  'content-type': 'application/json',
  ...(o.firma === null ? {} : { 'x-retell-signature': o.firma ?? (o.ts ? `v=${o.ts},d=${createHmac('sha256', SEC.RETELL_WEBHOOK_KEY).update(cuerpo + o.ts).digest('hex')}` : await firmarRetell(cuerpo, o.clave || SEC.RETELL_WEBHOOK_KEY)) }),
});

export const evento = (type, object, o = {}) => JSON.stringify({ id: o.id || 'evt_1', object: 'event', api_version: '2026-11-18.endive', created: 1797640374, livemode: o.livemode ?? false, type, data: { object } });
/** Factura con la forma de la API que usa la cuenta (2026-11-18): sin charge, price ni subscription en la línea. */
export const factura = (o = {}) => ({
  id: 'in_1', object: 'invoice', customer: 'cus_1', customer_name: 'Techos Uno', customer_email: 'dueno@techosuno.test', currency: 'usd',
  amount_paid: 20600, amount_due: 20600, attempt_count: 1, created: 1797640374, status_transitions: { paid_at: 1797640400 },
  lines: { has_more: false, data: [
    { amount: 19700, description: 'Suscripción', parent: { type: 'subscription_item_details', subscription_item_details: { subscription: 'sub_1', subscription_item: 'si_1' } }, pricing: { type: 'price_details', price_details: { price: 'price_1', product: 'prod_1' } } },
    { amount: 900, description: 'Minutos extra', parent: { type: 'invoice_item_details', invoice_item_details: { invoice_item: 'ii_1' } } },
  ] }, ...o });
export const alta = (o = {}) => ({
  id: 'cs_1', object: 'checkout.session', mode: 'subscription', customer: 'cus_1', subscription: 'sub_1', payment_status: 'no_payment_required',
  customer_details: { name: 'Ana Ruiz', email: 'ana@techosuno.test', phone: '+12105550111', address: { line1: 'DIRECCION-PRIVADA' } },
  collected_information: { business_name: 'Techos Uno' },
  custom_fields: [{ key: 'oficio', type: 'text', text: { value: 'Techos' } }, { key: 'minutosextra', type: 'dropdown', dropdown: { value: 'extra45' } }], ...o });
export const deStripe = async (b, cuerpo, o = {}) => b.enviar('/stripe', o.enviado ?? cuerpo, {
  'content-type': 'application/json',
  ...(o.firma === null ? {} : { 'stripe-signature': o.firma ?? await Stripe.webhooks.generateTestHeaderStringAsync({ payload: cuerpo, secret: o.clave || SEC.STRIPE_WEBHOOK_SECRET, timestamp: o.ts }) }),
});

export const contacto = (o = {}) => ({ name: 'Luis Peña', business: 'Peña Roofing', phone: '(210) 555-0100', email: 'luis@pena.test', trade: 'Techos', state: 'TX', language: 'Español', lang: 'es', page: '/es/techos/', contact_pref: 'phone', consent: 'yes', message: 'Hola\n¿precio?', website: '', turnstile: 'token-valido', ...o });
export const deForm = (b, datos, h = {}) => b.enviar('/form', typeof datos === 'string' ? datos : JSON.stringify(datos), { 'content-type': 'application/json', origin: ORIGEN, 'cf-connecting-ip': '203.0.113.7', ...h });

export function sobre(o = {}) {
  const s = { puente: 'v1', ts: Date.now(), src: 'retell', clave: 'retell:call_analyzed:call_1', datos: llamada(), ...o };
  s.firma ??= createHmac('sha256', o.secreto || SEC.BRIDGE_SECRET).update(['v1', s.ts, s.src, s.clave, s.datos].join('\n')).digest('hex');
  delete s.secreto; return s;
}
