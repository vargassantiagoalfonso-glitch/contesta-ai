/**
 * Contesta AI – Llamadas de Retell confirmadas en origen
 *
 * Apps Script no ve las cabeceras, así que no puede comprobar x-retell-signature. Por eso el aviso (?src=retell) no se
 * cree: de él solo se usa el call_id. Los datos se piden a la API de Retell con nuestra clave, y si Retell no conoce esa
 * llamada, o no es de un agente nuestro, se rechaza sin correo ni fila. Sin clave no entra ninguna.
 *
 * Lo que falle (Retell o Google caídos, tope por hora) lo recoge recuperarLlamadas_ cada hora desde vigilarReceptor.
 *
 * Propiedades del script:
 *   RETELL_KEY            = clave de API de Retell (secreto: solo aquí, nunca en el código, el chat ni una URL)
 *   LLAMADAS_CONFIRMADAS  = la pone el código al confirmar la primera llamada real; validarClientes() la exige
 */
const LLAMADA_TOPE_HORA = 300;       // consultas a Retell por avisos recibidos; protege la cuota diaria de Google
const LLAMADA_VENTANA_MS = 72 * 36e5;
const LLAMADA_POR_PASADA = 40;

function recibirLlamada_(b) {
  const c = b && b.call;
  if (!b || b.event !== 'call_analyzed') return { ok: true, ignored: true };
  if (!c || typeof c.call_id !== 'string' || !/^[\w-]{8,100}$/.test(c.call_id) || knownAgents_().indexOf(c.agent_id) < 0) return { ok: false, error: 'datos' };
  if (contar_('llamadas') > LLAMADA_TOPE_HORA) return { ok: false, error: 'rate' };
  const r = confirmarLlamada_(c.call_id);
  if (r.ok && !prop('LLAMADAS_CONFIRMADAS')) P.setProperty('LLAMADAS_CONFIRMADAS', new Date().toISOString());
  if (r.error === 'clave') avisarClaveRetell_();
  return r;
}

/** Pide la llamada a Retell y, si es auténtica, la procesa una sola vez. */
function confirmarLlamada_(id) {
  const clave = 'retell:' + id;
  if (/^hecho/.test(P.getProperty('pu_' + clave) || '')) return { ok: true, duplicado: true };
  if (!prop('RETELL_KEY')) return { ok: false, error: 'clave' };
  const r = retell_('get', '/v2/get-call/' + encodeURIComponent(id));
  if (r.codigo === 401 || r.codigo === 403) return { ok: false, error: 'clave' };
  if ([400, 404, 422].indexOf(r.codigo) >= 0) { contar_('llamadas_falsas'); return { ok: false, error: 'desconocida' }; }
  const c = r.datos;
  if (r.codigo !== 200 || !c) return { ok: false, error: 'retell' };
  if (c.call_id !== id || knownAgents_().indexOf(c.agent_id) < 0) { contar_('llamadas_falsas'); return { ok: false, error: 'desconocida' }; }
  if (!c.call_analysis) return { ok: false, error: 'sin_analisis' };
  const p = procesarUnaVez_(clave, () => onRetell({ event: 'call_analyzed', call: c }));
  if (p.error === 'proceso') unaVez_('error:' + clave, () => log_('Problema', 'Automatización', 'Error al procesar una llamada', id + ': ' + sinDatos_(p.causa)));
  return p.ok ? p : { ok: false, error: p.error };
}

/** Cada hora: busca en Retell las llamadas de los últimos 3 días que no llegaron a procesarse. Devuelve problemas para el aviso. */
function recuperarLlamadas_() {
  const problemas = [], falsas = rechazadas_();
  if (falsas >= 5) problemas.push(['llamadas_falsas', falsas + ' avisos de llamadas que Retell no reconoce en la última hora. Se rechazaron sin correo ni fila.']);
  if (!prop('RETELL_KEY')) return problemas;
  const ahora = Date.now();
  const r = retell_('post', '/v3/list-calls', { limit: 1000, sort_order: 'ascending', filter_criteria: {
    agent: knownAgents_().map(a => ({ agent_id: a })),
    start_timestamp: { type: 'range', op: 'bt', value: [ahora - LLAMADA_VENTANA_MS, ahora] },
  } });
  if (r.codigo !== 200 || !r.datos || !Array.isArray(r.datos.items)) {
    problemas.push(['retell', 'Retell respondió HTTP ' + r.codigo + ' al revisar las llamadas. Si es 401, la propiedad RETELL_KEY no vale.']);
    return problemas;
  }
  const faltan = r.datos.items.filter(c => c.call_analysis && !/^hecho/.test(P.getProperty('pu_retell:' + c.call_id) || ''));
  const fallos = faltan.slice(0, LLAMADA_POR_PASADA).filter(c => !confirmarLlamada_(c.call_id).ok).length;
  if (fallos) problemas.push(['llamadas', fallos + ' llamada(s) reales sin registrar. Se reintenta cada hora.']);
  return problemas;
}

function retell_(metodo, ruta, cuerpo) {
  const o = { method: metodo, headers: { Authorization: 'Bearer ' + prop('RETELL_KEY') }, muteHttpExceptions: true };
  if (cuerpo) { o.contentType = 'application/json'; o.payload = JSON.stringify(cuerpo); }
  try {
    const r = UrlFetchApp.fetch('https://api.retellai.com' + ruta, o), codigo = r.getResponseCode();
    let datos = null; try { datos = JSON.parse(r.getContentText()); } catch (_) { /* respuesta sin JSON */ }
    return { codigo: codigo, datos: datos };
  } catch (_) { return { codigo: 0, datos: null }; }
}
function rechazadas_() {
  const c = CacheService.getScriptCache(), h = t => new Date(t).toISOString().slice(0, 13);
  return [Date.now(), Date.now() - 36e5].reduce((s, t) => s + Number(c.get('form:llamadas_falsas:' + h(t)) || 0), 0);
}
function avisarClaveRetell_() {
  unaVez_('alerta:retell_clave:' + new Date().toISOString().slice(0, 10), () => MailApp.sendEmail(prop('OPS_EMAIL'), 'Receptor Contesta AI: revisar',
    'No se puede confirmar ninguna llamada: falta la propiedad RETELL_KEY o Retell no la acepta. Las llamadas se recuperan solas al corregirla (hasta 3 días atrás).'));
}
