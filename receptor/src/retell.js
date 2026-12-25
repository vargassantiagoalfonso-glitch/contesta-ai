import { verify } from 'retell-sdk/lib/webhook_auth';
import { cuerpoCrudo, leerJson, limpio, Rechazo, secreto } from './util.js';

const MAX = 8 * 1024 * 1024; // una llamada larga trae la transcripción varias veces; aquí no se guarda

/** Verifica x-retell-signature (HMAC del cuerpo crudo + marca de tiempo, 5 min) con el SDK oficial. */
export async function deRetell(request, env) {
  const clave = secreto(env, 'RETELL_WEBHOOK_KEY');
  const firma = request.headers.get('x-retell-signature');
  if (!firma) throw new Rechazo(401, 'sin_firma');
  const crudo = await cuerpoCrudo(request, MAX);
  if (!await verify(crudo, clave, firma)) throw new Rechazo(401, 'firma_invalida');

  const b = leerJson(crudo);
  if (b.event !== 'call_analyzed') return { ignorado: limpio(b.event, 40) };
  const c = b.call;
  if (!c || !/^[\w-]{1,100}$/.test(c.call_id || '') || !/^[\w-]{1,100}$/.test(c.agent_id || '')) throw new Rechazo(400, 'faltan_datos');

  // Datos mínimos: sin transcripción, grabación, variables ni latencias.
  const a = c.call_analysis || {}, extra = {};
  for (const [k, v] of Object.entries(a.custom_analysis_data || {}).slice(0, 40)) {
    if (!/^\w{1,60}$/.test(k)) continue;
    if (typeof v === 'boolean' || typeof v === 'number') extra[k] = v;
    else if (typeof v === 'string') extra[k] = limpio(v, 2000, true);
  }
  const num = v => (Number.isFinite(v) ? v : undefined);
  return {
    clave: `retell:call_analyzed:${c.call_id}`,
    id: c.call_id,
    datos: { event: 'call_analyzed', call: {
      call_id: c.call_id, agent_id: c.agent_id, from_number: limpio(c.from_number, 30) || undefined,
      start_timestamp: num(c.start_timestamp), end_timestamp: num(c.end_timestamp), duration_ms: num(c.duration_ms),
      call_analysis: { call_summary: limpio(a.call_summary, 2000, true) || undefined, custom_analysis_data: extra },
    } },
  };
}
