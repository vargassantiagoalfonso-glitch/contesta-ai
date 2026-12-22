const enc = new TextEncoder();

/** Error que se responde al emisor con un código corto, sin detalles internos. */
export class Rechazo extends Error {
  constructor(status, motivo) { super(motivo); this.status = status; this.motivo = motivo; }
}

/** Un secreto ausente o demasiado corto cuenta como no configurado: se rechaza, nunca se deja pasar. */
export function secreto(env, nombre, min = 16) {
  const v = env[nombre];
  if (typeof v !== 'string' || v.length < min) throw new Rechazo(503, 'sin_configurar');
  return v;
}

/** Lee el cuerpo exacto con un tope real de bytes (Content-Length puede faltar o mentir). */
export async function cuerpoCrudo(request, max) {
  if (Number(request.headers.get('content-length')) > max) throw new Rechazo(413, 'demasiado_grande');
  const trozos = []; let total = 0;
  if (request.body) for await (const t of request.body) {
    total += t.byteLength;
    if (total > max) throw new Rechazo(413, 'demasiado_grande');
    trozos.push(t);
  }
  const bytes = new Uint8Array(total); let i = 0;
  for (const t of trozos) { bytes.set(t, i); i += t.byteLength; }
  // fatal + ignoreBOM: el texto vuelve a dar exactamente los mismos bytes que firmó el emisor.
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Rechazo(400, 'cuerpo_invalido'); }
}

export function leerJson(texto) {
  let v; try { v = JSON.parse(texto); } catch { throw new Rechazo(400, 'json_invalido'); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Rechazo(400, 'json_invalido');
  return v;
}

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export async function hmac(clave, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s)));
}
export async function iguales(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

/** Texto de una línea o varias, sin caracteres de control y con longitud máxima. */
export function limpio(v, max, lineas = false) {
  if (v === undefined || v === null || typeof v === 'object') return '';
  const s = String(v).replace(lineas ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f\u2028\u2029]/g, ' ');
  return s.trim().slice(0, max);
}

/** Registro para Workers Logs. Solo identificadores y motivos: nunca nombres, teléfonos, correos ni secretos. */
export const registrar = (evento, datos = {}) => console.log(JSON.stringify({ evento, ...datos }));
