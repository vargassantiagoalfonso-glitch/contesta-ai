// Envoltorio SOLO para el entorno de pruebas: ejecuta el receptor real y, en lugar de Google, contesta un puente simulado
// que comprueba el sobre igual que automatizacion/puente.gs. Así nada llega al Apps Script, al correo ni a Notion.
import { DurableObject, env as entorno } from 'cloudflare:workers';
import receptor from '../../src/index.js';
import { hmac, iguales } from '../../src/util.js';

export { Bandeja } from '../../src/index.js';

const puente = () => entorno.PUENTE_SIMULADO.get(entorno.PUENTE_SIMULADO.idFromName('principal'));
const salir = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (new URL(url).hostname === 'script.google.com') return Response.json(await puente().recibir(init.body));
  return salir(url, init);
};

export class PuenteSimulado extends DurableObject {
  async recibir(texto) {
    const s = JSON.parse(texto), no = error => ({ ok: false, error });
    if (!await iguales(await hmac(this.env.BRIDGE_SECRET, ['v1', s.ts, s.src, s.clave, s.datos].join('\n')), s.firma)) return no('firma');
    if (Math.abs(Date.now() - s.ts) > 5 * 60_000) return no('caducado');
    const v = await this.ctx.storage.get(s.clave) || { clave: s.clave, src: s.src, intentos: 0, entregas: 0 };
    v.intentos++;
    // Los identificadores con "falla" simulan que Google no responde la primera vez.
    const falla = s.clave.includes('falla') && v.intentos === 1;
    if (!falla) { v.entregas++; v.datos = s.datos; }
    await this.ctx.storage.put(s.clave, v);
    return falla ? no('proceso') : { ok: true, clave: s.clave };
  }
  async lista() { return [...(await this.ctx.storage.list()).values()]; }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/sandbox/entregas') return receptor.fetch(request, env);
    if (!await iguales(request.headers.get('authorization') || '', `Bearer ${env.ADMIN_TOKEN}`)) return new Response(null, { status: 401 });
    return Response.json(await puente().lista());
  },
};
