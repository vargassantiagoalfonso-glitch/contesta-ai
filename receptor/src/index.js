import { deFormulario, origenPermitido } from './formulario.js';
import { deRetell } from './retell.js';
import { deStripe } from './stripe.js';
import { iguales, Rechazo, registrar, secreto } from './util.js';

export { Bandeja } from './bandeja.js';

const ENTRADAS = { '/retell': deRetell, '/stripe': deStripe, '/form': deFormulario };

export default {
  async fetch(request, env) {
    const ruta = new URL(request.url).pathname, src = ruta.slice(1);
    const bandeja = env.BANDEJA.get(env.BANDEJA.idFromName('principal'));
    const cors = ruta === '/form' ? cabecerasCors(request, env) : {};
    const responder = (status, cuerpo) => Response.json(cuerpo, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...cors } });
    try {
      if (ruta === '/salud' && request.method === 'GET') return responder(200, { ok: true });
      if (ruta === '/estado' && request.method === 'GET') { await admin(request, env); return responder(200, await bandeja.estado()); }
      if (ruta === '/reintentar' && request.method === 'POST') { await admin(request, env); return responder(200, await bandeja.reintentar()); }

      const leer = Object.hasOwn(ENTRADAS, ruta) && ENTRADAS[ruta];
      if (!leer) return responder(404, { ok: false });
      if (ruta === '/form' && request.method === 'OPTIONS') return new Response(null, { status: cors['access-control-allow-origin'] ? 204 : 403, headers: cors });
      if (request.method !== 'POST') return responder(405, { ok: false });

      const e = await leer(request, env);
      if (e.ignorado !== undefined) { registrar('ignorado', { src, tipo: e.ignorado }); return responder(200, { ok: true }); }
      // Solo se confirma al emisor cuando el evento ya está guardado. Si esto falla, responde 500 y él reintenta.
      const r = await bandeja.recibir({ ...e, src });
      registrar(r, { src, id: e.id });
      if (r === 'limite') throw new Rechazo(429, 'limite');
      return responder(200, { ok: true });
    } catch (err) {
      if (!(err instanceof Rechazo)) { registrar('error', { src, error: String(err?.name) }); return responder(500, { ok: false }); }
      registrar('rechazado', { src, motivo: err.motivo });
      await anotarRechazo(env, bandeja, src, err.motivo);
      return responder(err.status, { ok: false, error: err.motivo });
    }
  },
};

async function admin(request, env) {
  const clave = secreto(env, 'ADMIN_TOKEN', 32);
  if (!await iguales(request.headers.get('authorization') || '', `Bearer ${clave}`)) throw new Rechazo(401, 'no_autorizado');
}

/** Cuenta rechazos para detectar una clave mal puesta, con tope para que un ataque no gaste la cuota gratis. */
async function anotarRechazo(env, bandeja, src, motivo) {
  try { if ((await env.LIMITE_RECHAZOS.limit({ key: src })).success) await bandeja.rechazo(src, motivo); } catch { /* no debe cambiar la respuesta */ }
}

function cabecerasCors(request, env) {
  const origen = origenPermitido(request, env);
  return origen ? { 'access-control-allow-origin': origen, vary: 'Origin', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } : { vary: 'Origin' };
}
