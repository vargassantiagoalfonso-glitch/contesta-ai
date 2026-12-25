/**
 * Contesta AI – Receptor automático (Google Apps Script, gratis)
 * Un solo endpoint web que recibe:
 *   1) Leads del formulario de la web          -> Notion "Prospectos" + aviso por email
 *   2) Llamadas analizadas de Retell           -> Notion "Llamadas" + resumen al dueño (urgente = asunto URGENTE)
 *   3) Altas/pagos/cancelaciones de Stripe     -> Notion "Clientes" + correo de bienvenida
 * Y una tarea semanal (lunes 7 AM) que envía a cada cliente su informe de llamadas.
 *
 * INSTALACIÓN (una vez):
 *  - script.google.com > Nuevo proyecto > pegar este archivo.
 *  - Configuración del proyecto > Propiedades del script:
 *      NOTION_TOKEN   = token de una integración interna de Notion (compartir "Contesta AI – Centro de operaciones" con ella)
 *      WEBHOOK_KEY    = texto aleatorio largo (se añade a la URL como ?k=...)
 *      STRIPE_KEY     = clave restringida de Stripe: lectura de events, escritura de invoice items
 *      OPS_EMAIL      = correo donde llegan avisos internos
 *      CLIENTS        = JSON {"agent_xxx":{"name":"Negocio","owner_email":"a@b.com","lang":"es","tz":"America/Chicago","open":8,"close":17,
 *                         "included":400,"overage":false,"cap_usd":45,"period_day":19,"stripe_customer":"cus_...",
 *                         "trial":true,"trial_start":"2026-12-22","pilot_link":"https://buy.stripe.com/..."}}
 *                       (validarClientes() revisa que cada cliente tenga lo necesario antes de activarlo)
 *      AUTO_REPLY     = "off" (poner "on" solo cuando Santiago apruebe respuestas automáticas a leads)
 *  - Implementar > Nueva implementación > Aplicación web > Ejecutar como: yo; Acceso: cualquiera.
 *  - Ejecutar instalarTareas() una vez (crea el informe semanal).
 *  - URL resultante + ?k=WEBHOOK_KEY&src=retell  -> Retell (Webhook URL del agente)
 *                    + ?k=WEBHOOK_KEY&src=stripe  -> Stripe (webhook: checkout.session.completed,
 *                                                     customer.subscription.deleted, invoice.paid, invoice.payment_failed)
 *                    + ?src=form (sin clave)      -> FORM_ENDPOINT de la web
 * Apps Script no puede leer cabeceras, así que la firma se sustituye por: clave en la URL + (Stripe) volver a pedir el evento a la API.
 */

const DB = {
  prospectos: '43b9060eec8b816d9e57c4c986a5bc09',
  clientes:   '43b9060eec8b8173bf6cdde569bc5296',
  llamadas:   '43b9060eec8b81dda740df14191d784f',
  registro:   '43b9060eec8b819e8bddd54a7fd3307b',
  movimientos:'43b9060eec8b81348732d06d739d44bc',
  metricas:   '43b9060eec8b81dc99b5d3b88b4524bc',
  aliados:    '4409060eec8b81c39c80f2c8a3eb9461',
};
const P = PropertiesService.getScriptProperties();
const prop = (k, d) => P.getProperty(k) || d;

function doPost(e) {
  // Entrada normal: sobre firmado por el receptor verificado (ver puente.gs).
  const sobre = recibirPuente_(e);
  if (sobre) return out(sobre);
  const src = e.parameter.src;
  if (prop('ENTRADA_DIRECTA', 'form,retell,stripe').split(',').indexOf(src) < 0) return out({ ok: false });
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (_) { body = e.parameter; }
  // El formulario es público (una clave quedaría visible en el HTML): formulario.gs valida, limita y descarta duplicados.
  if (src === 'form') {
    try { return out(recibirFormulario_(body)); } catch (err) { log_('Problema', 'Automatización', 'Error en el formulario', sinDatos_(err)); return out({ ok: false, error: 'proceso' }); }
  }
  // Retell firma en cabeceras y Apps Script no las ve: llamadas.gs confirma cada llamada con la API de Retell.
  if (src === 'retell') {
    try { return out(recibirLlamada_(body)); } catch (err) { log_('Problema', 'Automatización', 'Error en receptor (retell)', sinDatos_(err)); return out({ ok: false, error: 'proceso' }); }
  }
  if ((e.parameter.k || '') !== prop('WEBHOOK_KEY', '__unset__')) return out({ ok: false }, 401);
  try {
    if (src === 'stripe') return out(onStripe(body));
    return out({ ok: false, error: 'src desconocido' });
  } catch (err) {
    log_('Problema', 'Automatización', 'Error en receptor (' + src + ')', sinDatos_(err));
    return out({ ok: false });
  }
}

/* ---------- 1. Leads de la web: ver formulario.gs ---------- */

/* ---------- 2. Llamadas de Retell (evento call_analyzed) ---------- */
function onRetell(b) {
  if (b.event !== 'call_analyzed' || !b.call) return { ok: true, ignored: b.event };
  const c = b.call, a = c.call_analysis || {}, raw = a.custom_analysis_data || {};
  // Acepta los nombres del agente demo (callback_phone, service_address, problem, is_urgent...) y los de la plantilla.
  const d = {
    caller_name: raw.caller_name, callback_number: raw.callback_number || raw.callback_phone,
    address: raw.address || raw.service_address, issue: raw.issue || raw.problem,
    urgent: raw.urgent !== undefined ? raw.urgent : raw.is_urgent, appointment_request: raw.appointment_request,
    language: raw.language, message: raw.message_for_owner, wants_human: truthy(raw.wants_human), spam: truthy(raw.is_spam),
    summary: raw.resumen_para_el_dueno || a.call_summary,
  };
  const cli = (JSON.parse(prop('CLIENTS', '{}')))[c.agent_id] || { name: 'Sin asignar', owner_email: prop('OPS_EMAIL') };
  if (alreadyLogged(c.call_id)) return { ok: true, duplicate: true };
  const start = new Date(c.start_timestamp || Date.now());
  // Minutos con 2 decimales (por segundos). El total del periodo se redondea HACIA ABAJO al facturar: nunca a favor nuestro.
  const mins = Math.round((c.duration_ms || ((c.end_timestamp || 0) - (c.start_timestamp || 0)) || 0) / 600) / 100;
  const urgent = truthy(d.urgent);
  const afterHours = isAfterHours(start, cli);
  const idioma = { es: 'Español', en: 'Inglés', mixed: 'Mixto' }[String(d.language || '').toLowerCase()] || undefined;
  const resumen = ((d.spam ? '[SPAM] ' : '') + (d.summary || 'Llamada')).slice(0, 180);

  // Aviso al dueño (en su idioma). Urgente -> asunto destacado.
  const es = (cli.lang || 'es') === 'es';
  const subj = (urgent ? (es ? '🚨 URGENTE – ' : '🚨 URGENT – ') : '') +
               (es ? 'Llamada contestada: ' : 'Call answered: ') + (d.caller_name || c.from_number || '');
  const lines = es
    ? ['Nombre: ' + (d.caller_name || '-'), 'Teléfono: ' + (d.callback_number || c.from_number || '-'), 'Dirección: ' + (d.address || '-'),
       'Problema: ' + (d.issue || '-'), 'Cita pedida: ' + (d.appointment_request || 'No'), 'Idioma: ' + (idioma || '-'),
       '', 'Resumen: ' + (d.summary || '-')]
    : ['Name: ' + (d.caller_name || '-'), 'Phone: ' + (d.callback_number || c.from_number || '-'), 'Address: ' + (d.address || '-'),
       'Issue: ' + (d.issue || '-'), 'Appointment requested: ' + (d.appointment_request || 'No'), 'Language: ' + (idioma || '-'),
       '', 'Summary: ' + (d.summary || '-')];
  if (d.message) lines.splice(5, 0, (es ? 'Mensaje: ' : 'Message: ') + d.message);
  if (d.wants_human) lines.splice(5, 0, es ? '⚠️ Pidió hablar con una persona' : '⚠️ Asked to talk to a person');
  if (!d.spam) unaVez_('aviso:' + c.call_id, () => MailApp.sendEmail(cli.owner_email, subj, lines.join('\n')));

  notionCreate(DB.llamadas, {
    'Resumen': title(resumen), 'Call ID': text(c.call_id), 'Agent ID': text(c.agent_id), 'Cliente': text(cli.name),
    'Fecha': date(start), 'Minutos': { number: mins }, 'Idioma': idioma ? sel(idioma) : undefined,
    'Urgente': chk(urgent), 'Cita pedida': chk(!!d.appointment_request && !/^no$/i.test(d.appointment_request)),
    'Nombre llamante': text(d.caller_name || ''), 'Teléfono llamante': (d.callback_number || c.from_number) ? { phone_number: String(d.callback_number || c.from_number) } : undefined,
    'Dirección': text(d.address || ''), 'Problema': text(d.issue || ''), 'Fuera de horario': chk(afterHours), 'Aviso enviado': chk(!d.spam),
  });
  checkUsage_(c.agent_id, cli);
  return { ok: true };
}

/* ---------- 3. Stripe ----------
 * verificado = evento cuya Stripe-Signature ya comprobó el receptor (llega por el puente).
 * Sin él (entrada directa antigua) se verifica pidiendo el evento a la API.
 */
function onStripe(b, verificado) {
  if (!b.id) return { ok: false };
  const ev = verificado || stripe('events/' + b.id); // si es falso, la API devuelve error y no seguimos
  if (!ev || !ev.type) return { ok: false };
  const o = ev.data.object;
  if (ev.type === 'checkout.session.completed' && o.mode === 'subscription') {
    const cd = o.customer_details || {};
    const cf = k => (o.custom_fields || []).find(f => f.key === k) || {};
    const oficio = (cf('oficio').text || {}).value;
    const extra = (cf('minutosextra').dropdown || {}).value || 'noextra';
    const fin = new Date(Date.now() + 30 * 864e5);
    unaVez_('alta:' + o.id, () => notionCreate(DB.clientes, {
      'Negocio': title((o.collected_information && o.collected_information.business_name) || cd.name || 'Nuevo cliente'),
      'Etapa': { status: { name: 'Alta recibida' } }, 'Plan': sel('Fundadores $197'),
      'Dueño': text(cd.name || ''), 'Email': cd.email ? { email: cd.email } : undefined,
      'Teléfono dueño': cd.phone ? { phone_number: cd.phone } : undefined,
      'Oficio': oficio ? sel(mapOficio(oficio)) : undefined, 'Stripe customer': text(o.customer || ''),
      'Inicio piloto': date(new Date()), 'Fin piloto': date(fin), 'Minutos incluidos': { number: 150 }, 'Minutos usados': { number: 0 },
      'Notas': text('Minutos extra: ' + (extra === 'extra45' ? 'ACEPTA $0.30/min con tope $45/mes' : 'NO acepta cargos extra')),
    }));
    if (cd.email) unaVez_('bienvenida:' + o.id, () => MailApp.sendEmail(cd.email, 'Bienvenido a Contesta AI – configure su recepcionista',
      'Gracias por activar su piloto. Para dejar su recepcionista lista en menos de 24 h, responda este correo con:\n' +
      '1) Servicios que SÍ hace y los que NO\n2) Ciudades/zonas\n3) Horario\n4) Número para emergencias y para resúmenes\n' +
      '5) ¿Cobra la visita/inspección? ¿Cuánto?\n6) Idioma preferido para sus resúmenes\n\n' +
      'Este correo lo envía nuestro asistente de IA. / This email was sent by our AI assistant.'));
    unaVez_('alta-ops:' + o.id, () => MailApp.sendEmail(prop('OPS_EMAIL'), 'NUEVA ALTA: ' + (cd.name || ''), 'Configurar agente en Retell y añadirlo a CLIENTS con overage=' + (extra === 'extra45') + '. Cliente Stripe: ' + o.customer));
  }
  if (ev.type === 'invoice.paid' && o.amount_paid > 0) registrarPago_(o);
  if (ev.type === 'invoice.payment_failed') {
    unaVez_('fallo:' + o.id + ':' + (o.attempt_count || 0), () => MailApp.sendEmail(prop('OPS_EMAIL'), 'Pago fallido: ' + o.customer_email, 'Stripe reintentará solo (Smart Retries). Revisar si sigue fallando.'));
  }
  if (ev.type === 'customer.subscription.deleted') {
    unaVez_('baja:' + o.id, () => log_('Resultado', 'Finanzas', 'Cancelación: ' + o.customer, 'Suscripción cancelada en Stripe'));
  }
  return { ok: true };
}

/* ---------- Consumo: avisos 75 % / 90 % / 100 % y minutos extra sin sorpresas ----------
 * CLIENTS[agent] admite: included (400), overage (true solo si el cliente lo aceptó al darse de alta),
 * cap_usd (45), period_day (día de renovación 1-28), stripe_customer, trial (true durante el piloto).
 * Reglas: nunca se corta el servicio; sin aceptación expresa no se cobra nada extra; con aceptación,
 * se cobra $0.30 por minuto completo pasado el límite, hasta el tope; superado el tope se sigue contestando gratis.
 * Los cargos se añaden como líneas de la próxima factura de Stripe (el cliente las ve detalladas).
 */
function checkUsage_(agent, cli) {
  if (!cli.stripe_customer && !cli.owner_email) return;
  const included = cli.trial ? TRIAL_MIN : (cli.included || 400);
  // La prueba cuenta desde su primer día (no desde el día de facturación): 30 días o 150 min, lo que llegue antes.
  const start = cli.trial && cli.trial_start ? new Date(cli.trial_start + 'T00:00:00') : periodStart_(cli.period_day || 1, cli.tz);
  const key = agent + '_' + start.toISOString().slice(0, 10);
  const rows = notionQuery(DB.llamadas, { and: [
    { property: 'Agent ID', rich_text: { equals: agent } },
    { property: 'Fecha', date: { on_or_after: start.toISOString() } }] });
  const used = rows.reduce((s, r) => s + (r.properties['Minutos'].number || 0), 0);
  const pct = used / included;
  const es = (cli.lang || 'es') === 'es';
  [0.75, 0.9, 1].forEach(t => {
    const k = 'alert_' + t + '_' + key;
    if (pct >= t && !P.getProperty(k)) {
      P.setProperty(k, '1');
      const p = Math.round(t * 100), left = Math.max(0, Math.floor(included - used));
      const tail = cli.trial
        ? (t < 1
            ? (es ? 'Está en su prueba gratis: no se le cobrará nada.' : 'You are on your free trial: you will not be charged.')
            : finPruebaTexto_(cli, es))
        : cli.overage
          ? (es ? `Pasado el límite, cada minuto extra cuesta $0.30, con un tope de $${cli.cap_usd || 45} este mes. Puede pedir que lo desactivemos respondiendo a este correo.`
                : `Past the limit, each extra minute is $0.30, capped at $${cli.cap_usd || 45} this month. Reply to this email to turn it off.`)
          : (es ? 'No tiene cargos extra activados: seguiremos contestando sus llamadas sin costo adicional este mes.'
                : 'Extra charges are off: we will keep answering your calls at no extra cost this month.');
      MailApp.sendEmail(cli.owner_email,
        es ? `Ha usado el ${p} % de sus minutos` : `You have used ${p}% of your minutes`,
        (es ? `Lleva ${Math.floor(used)} de ${included} minutos este periodo (quedan ${left}). ` : `You have used ${Math.floor(used)} of ${included} minutes this period (${left} left). `) + tail);
      if (t === 1) {
        if (cli.trial) pausarPrueba_(agent, cli, 'minutos', used);
        else MailApp.sendEmail(prop('OPS_EMAIL'), 'Cliente al 100 %: ' + cli.name, `Usados ${used.toFixed(1)} de ${included}. overage=${!!cli.overage}`);
      }
    }
  });
  // Control interno de costo (no cambia nada para el cliente): sin minutos extra seguimos contestando,
  // pero a partir del 150 % el costo de voz se come el margen y hay que revisarlo con él.
  const kGuard = 'guard_' + key;
  if (!cli.trial && !cli.overage && used >= included * 1.5 && !P.getProperty(kGuard)) {
    P.setProperty(kGuard, '1');
    const costo = used * Number(prop('COSTO_MIN', '0.13'));
    MailApp.sendEmail(prop('OPS_EMAIL'), 'Revisar costo: ' + cli.name,
      `Lleva ${used.toFixed(1)} min (${Math.round(used / included * 100)} % de ${included}) sin minutos extra. Costo de voz est. $${costo.toFixed(2)} frente a $197. No se corta nada; proponerle el plan adecuado.`);
    log_('Problema', 'Finanzas', 'Costo alto: ' + cli.name, `${used.toFixed(1)} min, costo est. $${costo.toFixed(2)}`);
  }
  if (cli.trial || !cli.overage || !cli.stripe_customer) return;
  const capMin = Math.floor((cli.cap_usd || 45) / 0.30);
  const billable = Math.min(Math.max(0, Math.floor(used - included)), capMin);
  const billedKey = 'billed_' + key, billed = Number(P.getProperty(billedKey) || 0);
  const add = billable - billed;
  if (add > 0) {
    stripePost('invoiceitems', { customer: cli.stripe_customer, currency: 'usd', amount: String(add * 30),
      description: `Minutos extra: ${add} × $0.30 (periodo desde ${start.toISOString().slice(0, 10)})` }, billedKey + '_' + billed + '_' + billable);
    P.setProperty(billedKey, String(billable));
  }
}
function periodStart_(day, tz) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  let s = new Date(y, m, day);
  if (s > now) s = new Date(y, m - 1, day);
  return s;
}
const TRIAL_MIN = 150, TRIAL_DAYS = 30;
function finPruebaTexto_(cli, es) {
  const link = cli.pilot_link || prop('PILOT_LINK', '');
  return es
    ? 'Su prueba gratis ha terminado y no se le cobrará nada. Pausamos la recepcionista: sus llamadas vuelven a su buzón de voz como antes. ' +
      'Si quiere seguir ($197/mes, 400 minutos, sin permanencia), actívela aquí: ' + link + ' . Si no, no tiene que hacer nada.'
    : 'Your free trial has ended and you will not be charged. We paused your receptionist: your calls go back to your voicemail as before. ' +
      'To keep it ($197/month, 400 minutes, cancel anytime), activate it here: ' + link + ' . Otherwise, you do not need to do anything.';
}
/* Fin de prueba (150 min o 30 días): aviso al dueño UNA vez y tarea para pausar el agente en Retell (vuelve su buzón). */
function pausarPrueba_(agent, cli, motivo, used) {
  const k = 'trial_end_' + agent + '_' + (cli.trial_start || '');
  if (P.getProperty(k)) return false;
  P.setProperty(k, motivo);
  const es = (cli.lang || 'es') === 'es';
  if (motivo === 'dias') MailApp.sendEmail(cli.owner_email, es ? 'Su prueba gratis ha terminado' : 'Your free trial has ended', finPruebaTexto_(cli, es));
  MailApp.sendEmail(prop('OPS_EMAIL'), 'PAUSAR prueba: ' + cli.name,
    `Motivo: ${motivo === 'dias' ? TRIAL_DAYS + ' días' : TRIAL_MIN + ' minutos'} (usados ${Number(used || 0).toFixed(1)}). ` +
    `Quitar el agente ${agent} del número en Retell o poner el agente de pausa, y comprobar que el desvío vuelve al buzón del cliente. No cobrar nada.`);
  log_('Tarea', 'Automatización', 'Pausar prueba: ' + cli.name, `Agente ${agent}. Motivo ${motivo}.`);
  return true;
}
/* Diario: avisos de fin de prueba por tiempo (a 7 días, a 2 días y al terminar). */
function revisarPruebas() {
  const clients = JSON.parse(prop('CLIENTS', '{}')), hoy = new Date();
  Object.keys(clients).forEach(agent => {
    const cli = clients[agent];
    if (!cli.trial || !cli.trial_start) return;
    const dias = Math.floor((hoy - new Date(cli.trial_start + 'T00:00:00')) / 864e5);
    const es = (cli.lang || 'es') === 'es';
    if (dias >= TRIAL_DAYS) return pausarPrueba_(agent, cli, 'dias', 0);
    [[TRIAL_DAYS - 7, 7], [TRIAL_DAYS - 2, 2]].forEach(([d, quedan]) => {
      const k = 'trial_d' + quedan + '_' + agent + '_' + cli.trial_start;
      if (dias >= d && !P.getProperty(k)) {
        P.setProperty(k, '1');
        MailApp.sendEmail(cli.owner_email,
          es ? `Le quedan ${quedan} días de prueba gratis` : `${quedan} days left in your free trial`,
          es ? `Su prueba gratis termina en ${quedan} días (o al llegar a ${TRIAL_MIN} minutos). No le cobraremos nada automáticamente. Si quiere seguir, puede activarla aquí: ${cli.pilot_link || prop('PILOT_LINK', '')}`
             : `Your free trial ends in ${quedan} days (or at ${TRIAL_MIN} minutes). We will not charge you automatically. To keep it, activate it here: ${cli.pilot_link || prop('PILOT_LINK', '')}`);
      }
    });
  });
}
/* Antes de activar un cliente: devuelve la lista de problemas (vacía = listo). */
function validarClientes() {
  const clients = JSON.parse(prop('CLIENTS', '{}')), problemas = [];
  const emails = {};
  Object.keys(clients).forEach(agent => {
    const c = clients[agent], n = c.name || agent;
    if (!/^agent_/.test(agent)) problemas.push(n + ': la clave debe ser el agent_id de Retell');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.owner_email || '')) problemas.push(n + ': falta owner_email válido (destino de sus avisos)');
    if (c.owner_email && c.owner_email === prop('OPS_EMAIL')) problemas.push(n + ': owner_email es el correo interno; debe ser el del negocio');
    if (emails[c.owner_email]) problemas.push(n + ': comparte owner_email con ' + emails[c.owner_email]);
    emails[c.owner_email] = n;
    if (['es', 'en'].indexOf(c.lang) < 0) problemas.push(n + ': lang debe ser es o en');
    if (typeof c.overage !== 'boolean') problemas.push(n + ': overage debe ser true/false según lo que aceptó (por defecto false)');
    if (c.overage && !c.stripe_customer) problemas.push(n + ': overage=true exige stripe_customer');
    if (c.trial && !/^\d{4}-\d{2}-\d{2}$/.test(c.trial_start || '')) problemas.push(n + ': prueba sin trial_start (AAAA-MM-DD)');
    if (!c.trial && !(c.period_day >= 1 && c.period_day <= 28)) problemas.push(n + ': period_day 1-28 = día de renovación en Stripe');
  });
  // Sin confirmar cada llamada (llamadas.gs) o sin firma (receptor verificado), quien conozca un agent_id puede inventar llamadas de ese cliente.
  const directa = prop('ENTRADA_DIRECTA', 'form,retell,stripe').split(',').indexOf('retell') >= 0;
  if (Object.keys(clients).length && directa && !(prop('RETELL_KEY') && prop('LLAMADAS_CONFIRMADAS'))) problemas.push('NO ACTIVAR: la versión publicada aún no ha confirmado ninguna llamada real con Retell (automatizacion/publicacion-v6/README.md)');
  Logger.log(problemas.length ? problemas.join('\n') : 'OK: ' + Object.keys(clients).length + ' cliente(s) listos');
  return problemas;
}
function stripePost(path, params, idem) {
  const r = UrlFetchApp.fetch('https://api.stripe.com/v1/' + path, { method: 'post', payload: params,
    // Con la misma Idempotency-Key, Stripe no crea un segundo cargo aunque la petición se repita.
    headers: Object.assign({ Authorization: 'Bearer ' + prop('STRIPE_KEY') }, idem ? { 'Idempotency-Key': idem } : {}), muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Stripe ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}

/* ---------- Informe semanal para cada cliente ---------- */
function informeSemanal() {
  const clients = JSON.parse(prop('CLIENTS', '{}'));
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  Object.keys(clients).forEach(agent => {
    const cli = clients[agent];
    const rows = notionQuery(DB.llamadas, { and: [
      { property: 'Agent ID', rich_text: { equals: agent } },
      { property: 'Fecha', date: { on_or_after: since } }] });
    const n = rows.length, f = k => rows.filter(r => (r.properties[k] || {}).checkbox).length;
    const es = rows.filter(r => ((r.properties['Idioma'] || {}).select || {}).name === 'Español').length;
    const mins = rows.reduce((s, r) => s + (r.properties['Minutos'].number || 0), 0);
    const spanish = (cli.lang || 'es') === 'es';
    const body = spanish
      ? `Su semana con Contesta AI:\n• Llamadas contestadas: ${n}\n• Fuera de horario: ${f('Fuera de horario')}\n• Urgentes: ${f('Urgente')}\n• Citas pedidas: ${f('Cita pedida')}\n• En español: ${es}\n• Minutos usados: ${mins}\n\nCada una de esas llamadas habría ido al buzón de voz.`
      : `Your week with Contesta AI:\n• Calls answered: ${n}\n• After hours: ${f('Fuera de horario')}\n• Urgent: ${f('Urgente')}\n• Appointments requested: ${f('Cita pedida')}\n• In Spanish: ${es}\n• Minutes used: ${mins}\n\nEvery one of these calls would have gone to voicemail.`;
    MailApp.sendEmail(cli.owner_email, spanish ? 'Su informe semanal – Contesta AI' : 'Your weekly report – Contesta AI', body);
  });
}
function instalarTareas() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('informeSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
  ScriptApp.newTrigger('metricasSemanales').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
  ScriptApp.newTrigger('revisarPruebas').timeBased().everyDays(1).atHour(9).create();
  ScriptApp.newTrigger('vigilarReceptor').timeBased().everyHours(1).create();
}

/* ---------- Finanzas: cobros reales de Stripe -> "Finanzas – Movimientos" ----------
 * Solo datos reales: el ingreso es lo cobrado y la comisión sale del balance_transaction de Stripe.
 */
function registrarPago_(inv) {
  const ref = inv.id;
  // Lo ya registrado se salta línea a línea: si un intento anterior se quedó a medias, este lo completa.
  const hechas = notionQuery(DB.movimientos, { property: 'Referencia', rich_text: { equals: ref } }).map(r => r.properties['Categoría'].select.name);
  const cli = inv.customer ? notionQuery(DB.clientes, { property: 'Stripe customer', rich_text: { equals: inv.customer } })[0] : null;
  const rel = cli ? { relation: [{ id: cli.id }] } : undefined;
  const lines = (inv.lines && inv.lines.data) || [];
  const extra = lines.filter(l => !l.subscription && !l.price?.recurring).reduce((s, l) => s + l.amount, 0) / 100;
  const total = inv.amount_paid / 100, cuando = new Date((inv.status_transitions?.paid_at || inv.created) * 1000);
  const mk = (concepto, tipo, cat, monto, nota) => hechas.indexOf(cat) >= 0 ? null : notionCreate(DB.movimientos, {
    'Concepto': title(concepto), 'Fecha': date(cuando), 'Tipo': sel(tipo), 'Categoría': sel(cat),
    'Monto': { number: Math.round(monto * 100) / 100 }, 'Cliente': rel, 'Origen': sel('Stripe automático'),
    'Referencia': text(ref), 'Notas': nota ? text(nota) : undefined });
  const nombre = inv.customer_name || inv.customer_email || inv.customer;
  if (total - extra > 0) mk('Cuota mensual – ' + nombre, 'Ingreso', 'Suscripción', total - extra);
  if (extra > 0) mk('Minutos extra – ' + nombre, 'Ingreso', 'Minutos extra', extra);
  const fee = comisionStripe_(inv);
  if (fee) mk('Comisión Stripe – ' + nombre, 'Gasto', 'Comisiones Stripe', fee / 100, 'Real, de balance_transaction');
  if (cli) {
    const sub = lines.find(l => l.price?.recurring);
    notion('pages/' + cli.id, 'patch', { properties: { 'Etapa': { status: { name: 'Pagando' } },
      'MRR': sub ? { number: sub.amount / 100 } : undefined } });
  }
}

/* Comisión real (centavos). API nueva de Stripe: la factura ya no trae "charge"; se llega por
 * invoice_payments -> payment_intent -> latest_charge -> balance_transaction. Se mantiene "charge" por compatibilidad. */
function comisionStripe_(inv) {
  let ch = null;
  if (inv.charge) ch = stripe('charges/' + inv.charge + '?expand[]=balance_transaction');
  else {
    const pays = stripe('invoice_payments?invoice=' + inv.id + '&status=paid&limit=10');
    const fees = ((pays && pays.data) || []).map(ip => {
      const pi = ip.payment && ip.payment.payment_intent;
      if (!pi) return 0;
      const p = stripe('payment_intents/' + (pi.id || pi) + '?expand[]=latest_charge.balance_transaction');
      return (p && p.latest_charge && p.latest_charge.balance_transaction && p.latest_charge.balance_transaction.fee) || 0;
    });
    return fees.reduce((a, b) => a + b, 0);
  }
  return (ch && ch.balance_transaction && ch.balance_transaction.fee) || 0;
}

/* ---------- Finanzas: métricas semanales -> "Finanzas – Métricas semanales" (lunes 7 AM) ---------- */
function metricasSemanales() {
  const now = new Date(), mes = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const semana = new Date(now - 7 * 864e5).toISOString();
  const num = (r, k) => (r.properties[k] && r.properties[k].number) || 0;
  const selName = (r, k) => (r.properties[k] && r.properties[k].select || {}).name;
  const movs = notionQuery(DB.movimientos, undefined);
  const enMes = movs.filter(r => (r.properties['Fecha'].date || {}).start >= mes);
  const sum = (rows, tipo, f) => rows.filter(r => selName(r, 'Tipo') === tipo && (!f || f(r))).reduce((s, r) => s + num(r, 'Monto'), 0);
  const clientes = notionQuery(DB.clientes, undefined);
  const etapa = r => (r.properties['Etapa'].status || {}).name;
  const pagando = clientes.filter(r => etapa(r) === 'Pagando');
  const nuevos = pagando.filter(r => r.created_time.slice(0, 10) >= mes).length;
  const llamadasMes = notionQuery(DB.llamadas, { property: 'Fecha', date: { on_or_after: mes } });
  const llamadasSem = llamadasMes.filter(r => (r.properties['Fecha'].date || {}).start >= semana);
  const minMes = llamadasMes.reduce((s, r) => s + num(r, 'Minutos'), 0);
  const minSem = llamadasSem.reduce((s, r) => s + num(r, 'Minutos'), 0);
  const leads = notionQuery(DB.prospectos, { timestamp: 'created_time', created_time: { on_or_after: semana } })
    .filter(r => selName(r, 'Fuente') === 'Inbound' && (r.properties['Estado'].status || {}).name !== 'Descartado').length;
  const r2 = x => Math.round(x * 100) / 100;
  const todos = notionQuery(DB.prospectos, undefined);
  const f = embudo_(todos), c = porCanal_(todos, now);
  let aliados;
  try { aliados = resumenAliados_(notionQuery(DB.aliados, undefined)); }
  catch (e) { aliados = 'Sin acceso a la base Aliados: ' + String(e.message || e).slice(0, 120); }
  notionCreate(DB.metricas, {
    'Semana': title('Semana del ' + Utilities.formatDate(now, 'America/Chicago', 'yyyy-MM-dd')), 'Fecha': date(now),
    'Ingresos mes': { number: r2(sum(enMes, 'Ingreso')) }, 'Gastos mes': { number: r2(sum(enMes, 'Gasto')) },
    'Costo voz est. mes': { number: r2(minMes * Number(prop('COSTO_MIN', '0.13'))) },
    'MRR': { number: pagando.reduce((s, r) => s + num(r, 'MRR'), 0) }, 'Clientes pagando': { number: pagando.length },
    'Pilotos activos': { number: clientes.filter(r => etapa(r) === 'Piloto activo').length }, 'Clientes nuevos mes': { number: nuevos },
    'Gasto adquisición mes': { number: r2(sum(enMes, 'Gasto', r => r.properties['Es adquisición'].checkbox)) },
    'Leads nuevos semana': { number: leads }, 'Llamadas semana': { number: llamadasSem.length }, 'Minutos semana': { number: r2(minSem) },
    'Acumulado ingresos': { number: r2(sum(movs, 'Ingreso')) }, 'Acumulado gastos': { number: r2(sum(movs, 'Gasto')) },
    'Programados (no enviados)': { number: f.programados }, 'Contactados': { number: f.contactados },
    'Respuestas': { number: f.respuestas }, 'Respuestas positivas': { number: f.positivas }, 'No interesa': { number: f.noInteresa },
    'Demos': { number: f.demos }, 'Pilotos': { number: f.pilotos }, 'Pagos': { number: f.pagos },
    'Coste prospección': { number: r2(f.coste) }, 'Por variante': text(f.variantes),
    'Por canal': text(c.acumulado), 'Últimos 7 días': text(c.d7), 'Últimos 14 días': text(c.d14),
    'Aliados': text(aliados), 'Bajas clientes': { number: c.bajas },
    'Notas': text('Costo de voz estimado a $' + prop('COSTO_MIN', '0.13') + '/min (incluye llamadas de prueba del demo). Leads sin los marcados Descartado (pruebas). ' +
      'Embudo acumulado desde el CRM: contactado = confirmado en Enviados; programado no cuenta como enviado; contactados/respuestas/positivas sin leads Inbound; demos/pilotos/pagos de todas las fuentes.'),
  });
}

/* Embudo de ventas acumulado desde Prospectos (fuente única). Excluye Descartado (filas de prueba).
 * Cada etapa cuenta también a quien ya la pasó: un Piloto ya respondió y ya fue contactado.
 * Contactados, respuestas, positivas, no interesa y variantes miden solo la prospección saliente
 * (sin Fuente Inbound: esos leads llegan solos y se cuentan en "Leads nuevos semana").
 * Demos, pilotos y pagos cuentan todas las fuentes. */
function embudo_(rows) {
  const ORDEN = ['Nuevo', 'Programado', 'Contactado', 'Respondió', 'Demo', 'Piloto', 'Pagando'];
  const est = r => ((r.properties['Estado'] || {}).status || {}).name;
  const conv = r => ((r.properties['Conversión'] || {}).select || {}).name;
  const varn = r => ((r.properties['Variante'] || {}).select || {}).name;
  const nivel = r => ORDEN.indexOf(est(r));
  const vivos = rows.filter(r => est(r) !== 'Descartado');
  const salientes = vivos.filter(r => ((r.properties['Fuente'] || {}).select || {}).name !== 'Inbound');
  const desde = e => vivos.filter(r => nivel(r) >= ORDEN.indexOf(e));
  const positiva = r => ['Respuesta positiva', 'Piloto', 'Pago'].includes(conv(r)) || nivel(r) >= ORDEN.indexOf('Demo');
  const contactado = r => nivel(r) >= ORDEN.indexOf('Contactado') || conv(r) === 'No interesa';
  const out = {
    programados: salientes.filter(r => est(r) === 'Programado').length,
    contactados: salientes.filter(contactado).length,
    respuestas: salientes.filter(r => nivel(r) >= ORDEN.indexOf('Respondió') || conv(r) === 'No interesa' || positiva(r)).length,
    positivas: salientes.filter(positiva).length,
    noInteresa: salientes.filter(r => conv(r) === 'No interesa').length,
    demos: vivos.filter(r => (r.properties['Demo'] || {}).checkbox || nivel(r) >= ORDEN.indexOf('Demo')).length,
    pilotos: vivos.filter(r => ['Piloto', 'Pago'].includes(conv(r)) || nivel(r) >= ORDEN.indexOf('Piloto')).length,
    pagos: vivos.filter(r => conv(r) === 'Pago' || est(r) === 'Pagando').length,
    coste: rows.reduce((s, r) => s + (((r.properties['Coste USD'] || {}).number) || 0), 0),
  };
  const vs = {};
  salientes.filter(contactado).forEach(r => { const v = varn(r) || 'sin variante'; vs[v] = vs[v] || [0, 0]; vs[v][0]++; if (positiva(r)) vs[v][1]++; });
  out.variantes = Object.keys(vs).sort().map(v => v + ': ' + vs[v][0] + ' contactados, ' + vs[v][1] + ' positivas').join(' | ') || 'Sin envíos confirmados';
  return out;
}

/* Sprint de 3 canales (desde 24 dic): mismo CRM, partido por Canal.
 * Canal vacío se deduce: Fuente Inbound → Autoservicio/inbound; el resto → Correo frío.
 * Acumulado: verificados (filas vivas), positivas, demos, pruebas, pagos, MRR (pagando sin baja), coste.
 * Ventanas de 7 y 14 días: altas (created_time) y fechas de cada etapa que caen en la ventana. */
const CANALES = ['Intención activa', 'Aliado', 'Autoservicio/inbound', 'Correo frío'];
function canalDe_(r) {
  const c = ((r.properties['Canal'] || {}).select || {}).name;
  if (c) return c;
  return ((r.properties['Fuente'] || {}).select || {}).name === 'Inbound' ? 'Autoservicio/inbound' : 'Correo frío';
}
function porCanal_(rows, now) {
  const ORDEN = ['Nuevo', 'Programado', 'Contactado', 'Respondió', 'Demo', 'Piloto', 'Pagando'];
  const est = r => ((r.properties['Estado'] || {}).status || {}).name;
  const conv = r => ((r.properties['Conversión'] || {}).select || {}).name;
  const fecha = (r, k) => ((r.properties[k] || {}).date || {}).start || '';
  const nivel = r => ORDEN.indexOf(est(r));
  const baja = r => !!fecha(r, 'Fecha baja cliente');
  const vivos = rows.filter(r => est(r) !== 'Descartado' || baja(r));
  // Etapas acumuladas: quien pagó también cuenta como prueba, demo y respuesta positiva.
  const pago = r => conv(r) === 'Pago' || est(r) === 'Pagando' || !!fecha(r, 'Fecha pago');
  const prueba = r => pago(r) || conv(r) === 'Piloto' || nivel(r) >= 5 || !!fecha(r, 'Fecha prueba');
  const demo = r => prueba(r) || (r.properties['Demo'] || {}).checkbox || nivel(r) >= 4 || !!fecha(r, 'Fecha demo');
  const positiva = r => demo(r) || conv(r) === 'Respuesta positiva' || !!fecha(r, 'Fecha respuesta positiva');
  const num = (r, k) => ((r.properties[k] || {}).number) || 0;
  const r2 = x => Math.round(x * 100) / 100;
  const acc = CANALES.map(ch => {
    const g = vivos.filter(r => canalDe_(r) === ch);
    if (!g.length) return null;
    const mrr = g.filter(r => pago(r) && !baja(r)).reduce((s, r) => s + num(r, 'MRR USD'), 0);
    return ch + ': ' + g.length + ' verificados, ' + g.filter(positiva).length + ' positivas, ' + g.filter(demo).length + ' demos, ' +
      g.filter(prueba).length + ' pruebas, ' + g.filter(pago).length + ' pagos, MRR $' + r2(mrr) + ', coste $' + r2(g.reduce((s, r) => s + num(r, 'Coste USD'), 0));
  }).filter(Boolean).join(' | ') || 'Sin prospectos';
  const ventana = dias => {
    const desde = new Date(now - dias * 864e5).toISOString().slice(0, 10);
    const en = v => v && v.slice(0, 10) >= desde;
    return CANALES.map(ch => {
      const g = vivos.filter(r => canalDe_(r) === ch);
      const n = [g.filter(r => en(r.created_time)).length, g.filter(r => en(fecha(r, 'Fecha respuesta positiva'))).length,
        g.filter(r => en(fecha(r, 'Fecha demo'))).length, g.filter(r => en(fecha(r, 'Fecha prueba'))).length, g.filter(r => en(fecha(r, 'Fecha pago'))).length];
      return n.some(Boolean) ? ch + ': ' + n[0] + ' nuevos, ' + n[1] + ' positivas, ' + n[2] + ' demos, ' + n[3] + ' pruebas, ' + n[4] + ' pagos' : null;
    }).filter(Boolean).join(' | ') || 'Sin actividad';
  };
  return { acumulado: acc, d7: ventana(7), d14: ventana(14), bajas: rows.filter(baja).length };
}
function resumenAliados_(rows) {
  const est = r => ((r.properties['Estado'] || {}).status || {}).name || 'Investigado';
  const cuenta = {};
  rows.forEach(r => { cuenta[est(r)] = (cuenta[est(r)] || 0) + 1; });
  const ref = rows.reduce((s, r) => s + (((r.properties['Clientes referidos'] || {}).number) || 0), 0);
  const orden = ['Investigado', 'Contactado', 'Respondió', 'Interesado', 'Acuerdo', 'Descartado'];
  return rows.length ? orden.filter(k => cuenta[k]).map(k => k + ' ' + cuenta[k]).join(', ') + '; clientes referidos ' + ref : 'Sin aliados registrados';
}

/* ---------- Configuración inicial (ejecutar una vez desde el editor) ----------
 * Crea la clave del webhook y los valores no secretos. Los secretos (NOTION_TOKEN, STRIPE_KEY)
 * los pega Santiago a mano en Configuración del proyecto > Propiedades del script.
 */
function configurar() {
  if (!P.getProperty('WEBHOOK_KEY')) P.setProperty('WEBHOOK_KEY', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  if (!P.getProperty('OPS_EMAIL')) P.setProperty('OPS_EMAIL', Session.getEffectiveUser().getEmail());
  if (!P.getProperty('CLIENTS')) P.setProperty('CLIENTS', '{}');
  if (!P.getProperty('AUTO_REPLY')) P.setProperty('AUTO_REPLY', 'off');
  instalarTareas();
  Logger.log('Listo. Falta pegar NOTION_TOKEN (y STRIPE_KEY cuando exista la cuenta real).');
}
/* Prueba sin exponer nada: crea un lead de prueba en Notion y lo marca como Descartado. */
function probarNotion() {
  const r = notionCreate(DB.prospectos, { 'Empresa': title('PRUEBA receptor – borrar'), 'Estado': { status: { name: 'Descartado' } },
    'Fuente': sel('Inbound'), 'Notas': text('Prueba automática del receptor ' + new Date().toISOString()) });
  Logger.log('OK Notion: ' + r.url);
}

/* ---------- utilidades ---------- */
function notion(path, method, payload) {
  const r = UrlFetchApp.fetch('https://api.notion.com/v1/' + path, {
    method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + prop('NOTION_TOKEN'), 'Notion-Version': '2022-06-28' },
    payload: payload ? JSON.stringify(payload) : undefined });
  if (r.getResponseCode() >= 300) throw new Error('Notion ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}
function notionCreate(db, props) {
  Object.keys(props).forEach(k => props[k] === undefined && delete props[k]);
  return notion('pages', 'post', { parent: { database_id: db }, properties: props });
}
function notionQuery(db, filter) {
  let res = [], cursor;
  do { const q = { start_cursor: cursor, page_size: 100 }; if (filter) q.filter = filter;
       const r = notion('databases/' + db + '/query', 'post', q);
       res = res.concat(r.results); cursor = r.has_more ? r.next_cursor : null; } while (cursor);
  return res;
}
function alreadyLogged(callId) {
  return notionQuery(DB.llamadas, { property: 'Call ID', rich_text: { equals: callId } }).length > 0;
}
function stripe(path) {
  const r = UrlFetchApp.fetch('https://api.stripe.com/v1/' + path,
    { headers: { Authorization: 'Bearer ' + prop('STRIPE_KEY') }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
}
/** Quita correos, teléfonos y claves de un error antes de registrarlo. */
function sinDatos_(err) {
  return String(err).replace(/[^\s@"':]+@[^\s@"',]+/g, '[correo]').replace(/\+?\d[\d\s().-]{6,}\d/g, '[número]').replace(/\b(ntn|secret|sk|rk|whsec|key)_\w+/g, '[clave]');
}
function log_(tipo, frente, entrada, detalle) {
  try { notionCreate(DB.registro, { 'Entrada': title(entrada), 'Tipo': sel(tipo), 'Frente': sel(frente), 'Fecha': date(new Date()), 'Detalle': text(detalle.slice(0, 1900)) }); }
  catch (_) { MailApp.sendEmail(prop('OPS_EMAIL'), entrada, detalle); }
}
function isAfterHours(d, cli) {
  const h = Number(Utilities.formatDate(d, cli.tz || 'America/Chicago', 'H'));
  const wd = Utilities.formatDate(d, cli.tz || 'America/Chicago', 'u'); // 6=sáb, 7=dom
  return wd === '7' || h < (cli.open || 8) || h >= (cli.close || 17);
}
function mapOficio(t) {
  t = String(t).toLowerCase();
  if (/roof|techo/.test(t)) return 'Techos'; if (/plumb|plomer/.test(t)) return 'Plomería';
  if (/hvac|air|aire|heat/.test(t)) return 'HVAC'; if (/electr/.test(t)) return 'Electricidad';
  if (/remod/.test(t)) return 'Remodelación'; return 'Otro';
}
const truthy = v => v === true || /^(true|yes|s[ií])$/i.test(String(v));
const title = s => ({ title: [{ text: { content: String(s).slice(0, 1900) } }] });
const text  = s => ({ rich_text: [{ text: { content: String(s).slice(0, 1900) } }] });
const sel   = s => ({ select: { name: s } });
const chk   = v => ({ checkbox: !!v });
const date  = d => ({ date: { start: d.toISOString() } });
function out(o, code) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Ejecútela para ver en el registro las URL de webhook (Retell y Stripe) con su clave. */
function verUrlsWebhook() {
  const base = ScriptApp.getService().getUrl(), k = prop('WEBHOOK_KEY', '');
  Logger.log('Formulario: ' + base + '?src=form');
  Logger.log('Retell:     ' + base + '?k=' + k + '&src=retell');
  Logger.log('Stripe:     ' + base + '?k=' + k + '&src=stripe');
}

function knownAgents_() {
  const demo = prop('DEMO_AGENTS', 'agent_326887c0b553af141fb22fe967').split(',').map(x => x.trim());
  return demo.concat(Object.keys(JSON.parse(prop('CLIENTS', '{}'))));
}

/** Simula una llamada analizada del agente demo (sin HTTP) para probar email + Notion "Llamadas". */
function probarRetell() {
  const now = Date.now();
  Logger.log(JSON.stringify(onRetell({ event: 'call_analyzed', call: {
    call_id: 'PRUEBA_' + now, agent_id: 'agent_326887c0b553af141fb22fe967', from_number: '+12105550147',
    start_timestamp: now - 125000, end_timestamp: now, duration_ms: 125000,
    call_analysis: { custom_analysis_data: {
      caller_name: 'PRUEBA John Martinez', callback_phone: '210-555-0147', service_address: '123 Culebra Rd, San Antonio, TX 78201',
      problem: 'Gotera en el techo tras la tormenta', appointment_request: 'Martes por la mañana', is_urgent: true,
      wants_human: false, is_spam: false, message_for_owner: '', resumen_para_el_dueno: 'PRUEBA: gotera urgente, pide visita el martes.' } } } })));
}

/** Prueba de entrega REAL a un buzón de cliente (no al interno): usa un cliente ficticio con alias +cliente1 del correo
 *  del negocio, deja CLIENTS como estaba y marca la fila de Notion como PRUEBA. */
function probarEntregaCliente() {
  const antes = P.getProperty('CLIENTS'), agent = 'agent_PRUEBA_cliente1', now = Date.now();
  const destino = prop('OPS_EMAIL').replace('@', '+cliente1@');
  try {
    const c = JSON.parse(antes || '{}');
    c[agent] = { name: 'PRUEBA Cliente 1', owner_email: destino, lang: 'en', tz: 'America/Chicago', overage: false, trial: true,
                 trial_start: Utilities.formatDate(new Date(), 'America/Chicago', 'yyyy-MM-dd') };
    P.setProperty('CLIENTS', JSON.stringify(c));
    const r = onRetell({ event: 'call_analyzed', call: { call_id: 'PRUEBA_ENTREGA_' + now, agent_id: agent, from_number: '+12105550199',
      start_timestamp: now - 90000, end_timestamp: now, duration_ms: 90000,
      call_analysis: { custom_analysis_data: { caller_name: 'PRUEBA Mary Lopez', callback_phone: '210-555-0199', problem: 'PRUEBA: AC not cooling',
        is_urgent: false, language: 'mixed', resumen_para_el_dueno: 'PRUEBA de entrega al buzón del cliente.' } } } });
    Logger.log('Enviado a ' + destino + ' -> ' + JSON.stringify(r));
  } finally { if (antes === null) P.deleteProperty('CLIENTS'); else P.setProperty('CLIENTS', antes); }
  Logger.log('CLIENTS restaurado: ' + (P.getProperty('CLIENTS') === antes));
}
