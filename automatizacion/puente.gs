/**
 * Contesta AI – Puente con el receptor verificado (Cloudflare Worker, carpeta receptor/).
 *
 * El Worker comprueba las firmas oficiales de Retell y Stripe y el formulario, y envía aquí cada evento en un
 * sobre firmado: { puente:'v1', ts, src, clave, datos, firma }. Aquí se comprueba la firma, la hora y que no se
 * haya procesado ya, y se llama a onRetell / onStripe / onLead.
 *
 * Propiedades del script (secretos: solo aquí, nunca en el código, el chat ni una URL):
 *   PUENTE_SECRETO   = mismo valor que BRIDGE_SECRET en el Worker (32 caracteres o más). Sin él no se acepta ningún sobre.
 *   ENTRADA_DIRECTA  = orígenes que aún pueden llegar sin sobre: "form,retell,stripe" (por defecto). Se quitan uno a uno
 *                      al pasarlos al Worker; con "no" solo se aceptan sobres firmados. Volver atrás = poner el origen otra vez.
 *   RECEPTOR_URL     = https://….workers.dev (para vigilarReceptor)
 *   RECEPTOR_ADMIN   = mismo valor que ADMIN_TOKEN en el Worker
 */
const PUENTE_VIGENCIA_MS = 5 * 60 * 1000;
const PUENTE_EN_CURSO_MS = 7 * 60 * 1000;   // una ejecución de Apps Script dura como máximo 6 min
const PUENTE_MEMORIA_MS = 8 * 864e5;        // el Worker reintenta unos 5 días

/** Devuelve null si la petición no es un sobre; si lo es, la respuesta para el Worker. */
function recibirPuente_(e) {
  let s;
  try { s = JSON.parse(e.postData.contents); } catch (_) { return null; }
  if (!s || s.puente === undefined) return null;
  const no = error => ({ ok: false, error: error });
  const secreto = prop('PUENTE_SECRETO', '');
  if (secreto.length < 32) return no('sin_configurar');
  if (s.puente !== 'v1' || typeof s.ts !== 'number' || ['src', 'clave', 'datos', 'firma'].some(k => typeof s[k] !== 'string')) return no('formato');
  const esperada = hmacHex_(['v1', s.ts, s.src, s.clave, s.datos].join('\n'), secreto);
  if (!iguales_(esperada, s.firma)) return no('firma');
  if (Math.abs(Date.now() - s.ts) > PUENTE_VIGENCIA_MS) return no('caducado');
  const manejar = { retell: onRetell, stripe: b => onStripe(b, b), form: b => onLead(b, s.clave) }[s.src];
  if (!manejar) return no('origen');

  const r = procesarUnaVez_(s.clave, () => manejar(JSON.parse(s.datos)));
  if (r.error === 'proceso') unaVez_('error:' + s.clave, () => log_('Problema', 'Automatización', 'Error en receptor (' + s.src + ')', s.clave + ': ' + sinDatos_(r.causa)));
  return r.ok ? Object.assign({ clave: s.clave }, r) : no(r.error);
}

/** Procesa una clave una sola vez, aunque lleguen dos a la vez. Si falla, se podrá repetir. */
function procesarUnaVez_(clave, manejar) {
  const marca = 'pu_' + clave, lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'ocupado' };
  try {
    const [estado, desde] = (P.getProperty(marca) || '').split(':');
    if (estado === 'hecho') return { ok: true, duplicado: true };
    if (estado === 'curso' && Date.now() - Number(desde) < PUENTE_EN_CURSO_MS) return { ok: false, error: 'en_curso' };
    P.setProperty(marca, 'curso:' + Date.now());
  } finally { lock.releaseLock(); }
  try {
    const r = manejar();
    if (!r || r.ok !== true) throw new Error('El manejador no confirmó');
    P.setProperty(marca, 'hecho:' + Date.now());
    return { ok: true };
  } catch (err) {
    P.deleteProperty(marca); // se reintentará
    return { ok: false, error: 'proceso', causa: err };
  }
}

/** Hace algo una sola vez por clave, aunque el evento se reintente (correos y altas). Si falla, se podrá repetir. */
function unaVez_(clave, hacer) {
  const k = 'uv_' + clave;
  if (P.getProperty(k)) return false;
  hacer();
  P.setProperty(k, 'hecho:' + Date.now());
  return true;
}

function hmacHex_(texto, clave) {
  return Utilities.computeHmacSha256Signature(texto, clave, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
function iguales_(a, b) {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

/** Cada hora: reintenta prospectos pendientes, recupera llamadas de Retell sin registrar, borra marcas viejas y avisa a OPS_EMAIL (una vez al día por problema) si el receptor no está sano. */
function vigilarReceptor() {
  const todas = P.getProperties(), ahora = Date.now();
  Object.keys(todas).forEach(k => {
    if (/^(pu|uv)_/.test(k) && ahora - Number(todas[k].split(':')[1]) > PUENTE_MEMORIA_MS) P.deleteProperty(k);
  });
  const problemas = [], quedan = reintentarLeads_();
  if (quedan) problemas.push(['leads', quedan + ' prospecto(s) de la web guardados pero sin entregar a Notion o al correo. Se reintenta cada hora.']);
  try { recuperarLlamadas_().forEach(x => problemas.push(x)); } catch (err) { problemas.push(['llamadas', 'No se pudieron revisar las llamadas: ' + sinDatos_(err)]); }
  const url = prop('RECEPTOR_URL', '');
  if (url) try {
    const r = UrlFetchApp.fetch(url.replace(/\/$/, '') + '/estado', { headers: { Authorization: 'Bearer ' + prop('RECEPTOR_ADMIN', '') }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) problemas.push(['caido', 'El receptor respondió HTTP ' + r.getResponseCode()]);
    else {
      const s = JSON.parse(r.getContentText());
      if (s.muertos) problemas.push(['muertos', s.muertos + ' evento(s) sin entregar tras todos los reintentos. Corregir la causa y llamar a /reintentar.']);
      if (s.pendiente_mas_viejo_min >= 60) problemas.push(['atasco', s.pendientes + ' evento(s) en espera; el más viejo lleva ' + s.pendiente_mas_viejo_min + ' min.']);
      Object.keys(s.rechazos_24h).forEach(k => {
        if (/^(retell|stripe):/.test(k) && s.rechazos_24h[k] >= 5) problemas.push(['rechazos_' + k, s.rechazos_24h[k] + ' rechazos "' + k + '" en 24 h: ¿clave mal puesta o alguien probando?']);
      });
    }
  } catch (err) { problemas.push(['caido', 'No se pudo consultar el receptor: ' + sinDatos_(err)]); }
  const dia = new Date().toISOString().slice(0, 10);
  problemas.forEach(([tipo, detalle]) => unaVez_('alerta:' + tipo + ':' + dia, () => MailApp.sendEmail(prop('OPS_EMAIL'), 'Receptor Contesta AI: revisar', detalle)));
  return problemas;
}
