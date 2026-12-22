import { cuerpoCrudo, hmac, leerJson, limpio, Rechazo, secreto, sha256 } from './util.js';

const MAX = 16 * 1024;
const CAMPOS = { name: 120, business: 160, phone: 40, email: 200, trade: 80, state: 40, language: 20, lang: 5, page: 200, contact_pref: 10, consent: 10 };

export function origenPermitido(request, env) {
  const o = request.headers.get('origin');
  return o && (env.FORM_ORIGINS || '').split(',').map(s => s.trim()).includes(o) ? o : null;
}

export async function deFormulario(request, env) {
  const claveTurnstile = secreto(env, 'TURNSTILE_SECRET');
  const origen = origenPermitido(request, env);
  if (!origen) throw new Rechazo(403, 'origen');
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) throw new Rechazo(415, 'tipo');
  const ip = request.headers.get('cf-connecting-ip') || 'sin-ip';
  if (!(await env.LIMITE_FORM.limit({ key: ip })).success) throw new Rechazo(429, 'limite');

  const b = leerJson(await cuerpoCrudo(request, MAX));
  // Campo trampa: al robot se le responde como si todo hubiera ido bien.
  if (b.website || b._honey) return { ignorado: 'trampa' };

  const datos = {};
  for (const [k, max] of Object.entries(CAMPOS)) { const v = limpio(b[k], max); if (v) datos[k] = v; }
  const mensaje = limpio(b.message, 2000, true); if (mensaje) datos.message = mensaje;
  if (datos.consent !== 'yes') throw new Rechazo(422, 'consentimiento');
  if (datos.email && !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/.test(datos.email)) throw new Rechazo(422, 'email');
  if (datos.phone && datos.phone.replace(/\D/g, '').length < 7) throw new Rechazo(422, 'telefono');
  if (!datos.name || !datos.business || !(datos.email || datos.phone)) throw new Rechazo(422, 'faltan_datos');

  await turnstile(b.turnstile, claveTurnstile, ip, new URL(origen).hostname);

  // El mismo formulario enviado dos veces el mismo día es un solo contacto.
  const dia = new Date().toISOString().slice(0, 10);
  const huella = (await sha256(JSON.stringify([dia, datos.business, datos.phone, datos.email, datos.message]).toLowerCase())).slice(0, 32);
  return { clave: `form:${huella}`, id: huella, datos, quien: (await hmac(claveTurnstile, ip)).slice(0, 24) };
}

async function turnstile(token, clave, ip, host) {
  if (typeof token !== 'string' || !token || token.length > 2048) throw new Rechazo(403, 'turnstile');
  let r;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: clave, response: token, remoteip: ip }), signal: AbortSignal.timeout(8000),
    });
    r = await res.json();
  } catch { throw new Rechazo(503, 'turnstile_caido'); }
  if (r.success !== true || r.hostname !== host || r.action !== 'lead') throw new Rechazo(403, 'turnstile');
}
